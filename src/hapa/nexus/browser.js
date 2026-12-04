/**
 * The browser half of the Silicon Nexus demo connection (NEX-02/03/06/12, TEL-01/04).
 *
 * Discovery: the signed rendezvous pointer (the host's current HTTPS address) is read from the public
 * topic pinned in the build, and verified against the pinned host key. Availability: the browser then
 * asks the host itself for a fresh signed offer (≤30 s old) and classifies it; a pointer alone is not
 * availability. Play: a reservation returns a capability bound to one session, seat and expiry; the
 * NexusHost adapter gives the page's existing online seat the same `call`/`onEvent` surface the
 * desktop bridge offers, over HTTPS (one long-poll reader with bounded backoff).
 */
import { classify, verifyRecord, NEXUS_PROTOCOL, POINTER_SCHEMA, HEARTBEAT_MS } from './protocol.js';
import { rulesHash } from './compat.js';
import { EVENT_WAIT_MS, EVENT_TIMEOUT_MS, ConnectionDiagnostics } from './transport.js';

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
/** The pinned public configuration (demo-nexus.json), or null when the build has none. */
export const NEXUS_CONFIG = (() => { try { return env.VITE_HAPA_NEXUS ? JSON.parse(env.VITE_HAPA_NEXUS) : null; } catch { return null; } })();
const RESUME_KEY = 'hapa-versus.nexus-session.v1';
const timeout = (ms) => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

const pointerCache = new Map();
const pointerKey = cfg => JSON.stringify([cfg?.rendezvous,cfg?.topic,cfg?.hostId,cfg?.publicKey]);
/** A cached authenticated host locator, or the newest valid signed rendezvous pointer. */
export async function discover(cfg = NEXUS_CONFIG) {
  if (!cfg) return null;
  const cached = pointerCache.get(pointerKey(cfg)); if (cached && Date.now()-cached.at < 600000) return cached.pointer;
  const r = await fetch(`${cfg.rendezvous}/${cfg.topic}/json?poll=1&since=12h`, { signal: timeout(8000), cache: 'no-store' });
  if (!r.ok) throw Error(`rendezvous ${r.status}`);
  const lines = (await r.text()).split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((x) => x?.event === 'message');
  for (const m of lines.reverse()) {
    let p; try { p = JSON.parse(m.message); } catch { continue; }
    if (p?.schema === POINTER_SCHEMA && p.hostId === cfg.hostId && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(p.endpoint) && await verifyRecord(p, cfg.publicKey)) { pointerCache.set(pointerKey(cfg), { at: Date.now(), pointer: p }); return p; }
  }
  return null;
}

/** One status check: pointer → fresh signed offer → classification (never throws). */
const statusCache = new Map();
export function nexusStatus(cfg = NEXUS_CONFIG) {
  const key = JSON.stringify(cfg), entry = statusCache.get(key);
  if (entry && (entry.pending || Date.now() - entry.at < 5000)) return entry.promise;
  const next = { at: Date.now(), pending: true };
  next.promise = readNexusStatus(cfg).finally(() => { next.pending = false; next.at = Date.now(); });
  statusCache.set(key, next); return next.promise;
}
async function readNexusStatus(cfg = NEXUS_CONFIG) {
  if (!cfg) return { ...classify({}), endpoint: null };
  let pointer = null;
  try { pointer = await discover(cfg); } catch (e) { if (!cfg.bootstrapEndpoint) return { ...classify({}), why: `the rendezvous could not be read (${e.message})`, endpoint: null }; }
  // A public last-known endpoint is only a locator: its offer must still verify against the pinned key.
  if (!pointer && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(cfg.bootstrapEndpoint ?? '')) pointer = { endpoint: cfg.bootstrapEndpoint };
  if (!pointer) return { ...classify({}), endpoint: null };
  try {
    const r = await fetch(`${pointer.endpoint}/v1/offer`, { signal: timeout(6000), cache: 'no-store' });
    if (!r.ok) throw Error(`offer ${r.status}`);
    const offer = await r.json();
    const verified = offer.hostId === cfg.hostId && await verifyRecord(offer, cfg.publicKey);
    if (verified && Date.parse(offer.expiresAt) > Date.now()) pointerCache.set(pointerKey(cfg), { at: Date.now(), pointer });
    return { ...classify({ offer, verified, fetched: 'ok', pointer, expect: { protocol: NEXUS_PROTOCOL, rulesHash: rulesHash() } }), offer: verified && Date.parse(offer.expiresAt) > Date.now() ? offer : null, endpoint: pointer.endpoint, checkedAt: Date.now() };
  } catch (e) { pointerCache.delete(pointerKey(cfg)); return { ...classify({ pointer, fetched: 'failed' }), endpoint: pointer.endpoint, error: e.message }; }
}

/** Reserve a game slot for an agent (the host re-checks policy, readiness and capacity atomically). */
export async function reserve(endpoint, agentId, { testerEmail = null, testerNotice = null } = {}) {
  const r = await fetch(`${endpoint}/v1/reserve`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agentId, protocol: NEXUS_PROTOCOL, rulesHash: rulesHash(), ...(testerEmail ? { testerEmail, testerNotice } : {}) }), signal: timeout(10000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(j.error ?? `reservation ${r.status}`), { reason: j.reason ?? null, status: r.status });
  return { ...j, endpoint };
}

// The host owns expiry. An actively polled game may be older than the original save timestamp.
export const savedSession = () => { try { const s = JSON.parse(sessionStorage.getItem(RESUME_KEY) ?? 'null'); return s && typeof s.endpoint === 'string' && typeof s.sessionId === 'string' && typeof s.token === 'string' ? s : null; } catch { return null; } };
const saveSession = (s) => { try { if (s) sessionStorage.setItem(RESUME_KEY, JSON.stringify({ ...s, savedAt: new Date().toISOString() })); else sessionStorage.removeItem(RESUME_KEY); } catch { /* storage unavailable */ } };

/**
 * The page's host bridge for a Nexus session: `call(op, args)` and `onEvent(fn)`, like the desktop
 * bridge. Connection loss is reported as `connection` events (reconnecting → lost after the grace
 * period); the reader keeps trying with bounded backoff and resumes the same session.
 */
export class NexusHost {
  constructor(res) {
    Object.assign(this, { kind: 'nexus', endpoint: res.endpoint, sessionId: res.sessionId, token: res.token, agent: res.agent, fallback: res.fallback, graceMs: res.graceMs ?? 60_000 });
    this.diagnostics = new ConnectionDiagnostics(); this._readyForEvents = false;
    this.listeners = new Set(); this.after = 0; this.failures = 0; this.closed = false; this.connection = 'connected'; this.lastOk = Date.now(); this.lastEventAt = Date.now();
    saveSession({ endpoint: this.endpoint, sessionId: this.sessionId, token: this.token, agent: this.agent, fallback: this.fallback });
  }
  onEvent(fn) { this.listeners.add(fn); if (this._readyForEvents && !this._reading && !this.closed) this._read(); return () => this.listeners.delete(fn); }
  _emit(e) { for (const fn of this.listeners) { try { fn(e); } catch (err) { console.error(err); } } }
  _setConnection(state) {
    if (state === this.connection) return;
    this.diagnostics.record('browser-connection', { state, source: 'browser' });
    this.connection = state;
    this._emit({ type: 'match', matchId: this.sessionId, kind: 'connection', state: state === 'connected' ? 'connected' : 'reconnecting', local: state });
    this._emit({ type: 'nexus', kind: 'connection', state });
  }
  connectionReport() {
    return { ...this.diagnostics.report(), connection: this.connection, pollWaitMs: EVENT_WAIT_MS, pollTimeoutMs: EVENT_TIMEOUT_MS, lastSuccessAt: new Date(this.lastOk).toISOString() };
  }
  async call(op, args = {}) {
    const started = Date.now(); let status = 0;
    try {
      const r = await fetch(`${this.endpoint}/v1/session/${this.sessionId}/call`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` }, body: JSON.stringify({ op, args }), signal: timeout(op === 'match.get' ? 20000 : 15000) });
      status = r.status;
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { if (r.status === 404 || r.status === 410) saveSession(null); throw Object.assign(Error(j.error ?? `${op} ${r.status}`), { code: j.code ?? `http_${r.status}` }); }
      this.lastOk = Date.now();
      this.diagnostics.record('call-ok', { op, status, elapsedMs: Date.now() - started });
      // No pre-match empty-poll spin or replay of historical connection warnings on Resume.
      // The snapshot supplies prior game state; the reader starts at that exact cursor.
      if (op === 'match.get' && !this._readyForEvents && j.result) {
        this.after = j.result.seq ?? 0; this.boot = j.result.boot;
        this._readyForEvents = true;
        if (this.listeners.size && !this.closed) this._read();
      }
      if (op === 'match.leave') saveSession(null);
      return j.result;
    } catch (e) {
      this.diagnostics.record('call-failed', { op, status, elapsedMs: Date.now() - started, cause: status >= 400 ? 'http' : e.name === 'TimeoutError' ? 'timeout' : 'network' });
      throw e; // never automatically replay a mutation with an ambiguous reply
    }
  }
  async _poll() {
    const started = Date.now(), controller = new AbortController();
    this._pollController = controller;
    let status = 0, timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, EVENT_TIMEOUT_MS);
    try {
      const r = await fetch(`${this.endpoint}/v1/session/${this.sessionId}/events?after=${this.after}&wait=${EVENT_WAIT_MS}`, { headers: { Authorization: `Bearer ${this.token}` }, signal: controller.signal, cache: 'no-store' });
      status = r.status;
      if (!r.ok) throw Object.assign(Error(`events ${r.status}`), { status });
      const result = await r.json();
      if (!Array.isArray(result.events)) throw new SyntaxError('Invalid event response');
      if (!this.closed) this.diagnostics.record('poll-ok', { status, elapsedMs: Date.now() - started, events: result.events.length, after: this.after, seq: result.seq, completion: result.transport?.completion });
      return result;
    } catch (e) {
      if (!this.closed) this.diagnostics.record('poll-failed', { status, elapsedMs: Date.now() - started, cause: timedOut ? 'timeout' : status >= 400 ? 'http' : e instanceof SyntaxError ? 'invalid-response' : 'network', visibility: typeof document === 'undefined' ? 'unknown' : document.visibilityState });
      throw e;
    } finally {
      clearTimeout(timer);
      if (this._pollController === controller) this._pollController = null;
    }
  }
  async _read() {
    if (this._reading || this.closed || !this._readyForEvents) return;
    this._reading = true;
    let delay = 1000;
    try {
      while (!this.closed) {
        try {
          const { events, boot, seq, telemetry } = await this._poll();
          if (this.closed) return;
          this.lastOk = Date.now(); delay = 1000; this.failures = 0;
          if (boot && this.boot && boot !== this.boot) { this.boot = boot; this.after = 0; this.diagnostics.record('host-restarted'); this._emit({ type: 'nexus', kind: 'resumed', boot }); continue; }
          if (boot) this.boot = boot;
          if (seq != null && seq < this.after) { this.after = 0; this.diagnostics.record('cursor-reset'); continue; }
          this._setConnection('connected');
          for (const e of events) {
            if (this.closed) return;
            this.after = Math.max(this.after, e.seq); this.lastEventAt = Date.now();
            if (e.kind === 'connection') this.diagnostics.record('host-connection', { state: e.state, source: 'host', seq: e.seq });
            this._emit(e);
            if (e.kind === 'complete' || e.kind === 'disputed') saveSession(null);
          }
          if (telemetry) this._emit({ type: 'nexus', kind: 'telemetry', telemetry });
        } catch (e) {
          if (this.closed) return;
          if (e.status === 404 || e.status === 410) { this._setConnection('ended'); saveSession(null); return; }
          this._setConnection(Date.now() - this.lastOk > this.graceMs ? 'lost' : 'reconnecting');
          if (++this.failures % 3 === 0) {
            try {
              pointerCache.delete(pointerKey(NEXUS_CONFIG));
              const p = await discover();
              if (this.closed) return;
              if (p?.endpoint && p.endpoint !== this.endpoint) {
                this.endpoint = p.endpoint; this.diagnostics.record('endpoint-changed');
                saveSession({ endpoint: this.endpoint, sessionId: this.sessionId, token: this.token, agent: this.agent, fallback: this.fallback });
                continue;
              }
            } catch { if (!this.closed) this.diagnostics.record('discovery-failed'); }
          }
          if (this.closed) return;
          this.diagnostics.record('retry', { retryMs: delay });
          await new Promise((resolve) => {
            this._wake = resolve; this._retryTimer = setTimeout(resolve, delay);
          });
          this._wake = null; this._retryTimer = null;
          delay = Math.min(15000, delay * 2);
        }
      }
    } finally { this._reading = false; }
  }
  close() {
    this.closed = true; this._pollController?.abort();
    clearTimeout(this._retryTimer); this._wake?.(); this.listeners.clear();
  }
}

export { HEARTBEAT_MS };
