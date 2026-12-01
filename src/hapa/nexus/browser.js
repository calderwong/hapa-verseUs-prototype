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

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
/** The pinned public configuration (demo-nexus.json), or null when the build has none. */
export const NEXUS_CONFIG = (() => { try { return env.VITE_HAPA_NEXUS ? JSON.parse(env.VITE_HAPA_NEXUS) : null; } catch { return null; } })();
const RESUME_KEY = 'hapa-versus.nexus-session.v1';
const timeout = (ms) => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

/** The newest valid signed pointer on the rendezvous topic, or null. */
export async function discover(cfg = NEXUS_CONFIG) {
  if (!cfg) return null;
  const r = await fetch(`${cfg.rendezvous}/${cfg.topic}/json?poll=1&since=12h`, { signal: timeout(8000), cache: 'no-store' });
  if (!r.ok) throw Error(`rendezvous ${r.status}`);
  const lines = (await r.text()).split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((x) => x?.event === 'message');
  for (const m of lines.reverse()) {
    let p; try { p = JSON.parse(m.message); } catch { continue; }
    if (p?.schema === POINTER_SCHEMA && p.hostId === cfg.hostId && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(p.endpoint) && await verifyRecord(p, cfg.publicKey)) return p;
  }
  return null;
}

/** One status check: pointer → fresh signed offer → classification (never throws). */
export async function nexusStatus(cfg = NEXUS_CONFIG) {
  if (!cfg) return { ...classify({}), endpoint: null };
  let pointer = null;
  try { pointer = await discover(cfg); } catch (e) { return { ...classify({}), why: `the rendezvous could not be read (${e.message})`, endpoint: null }; }
  if (!pointer) return { ...classify({}), endpoint: null };
  try {
    const r = await fetch(`${pointer.endpoint}/v1/offer`, { signal: timeout(6000), cache: 'no-store' });
    if (!r.ok) throw Error(`offer ${r.status}`);
    const offer = await r.json();
    const verified = offer.hostId === cfg.hostId && await verifyRecord(offer, cfg.publicKey);
    return { ...classify({ offer, verified, fetched: 'ok', pointer, expect: { protocol: NEXUS_PROTOCOL, rulesHash: rulesHash() } }), offer, endpoint: pointer.endpoint, checkedAt: Date.now() };
  } catch (e) { return { ...classify({ pointer, fetched: 'failed' }), endpoint: pointer.endpoint, error: e.message }; }
}

/** Reserve the one seat for an agent (the host re-checks policy, readiness and capacity atomically). */
export async function reserve(endpoint, agentId) {
  const r = await fetch(`${endpoint}/v1/reserve`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agentId, protocol: NEXUS_PROTOCOL, rulesHash: rulesHash() }), signal: timeout(10000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(j.error ?? `reservation ${r.status}`), { reason: j.reason ?? null, status: r.status });
  return { ...j, endpoint };
}

export const savedSession = () => { try { const s = JSON.parse(sessionStorage.getItem(RESUME_KEY) ?? 'null'); return s && Date.parse(s.savedAt) > Date.now() - 15 * 60_000 ? s : null; } catch { return null; } };
const saveSession = (s) => { try { if (s) sessionStorage.setItem(RESUME_KEY, JSON.stringify({ ...s, savedAt: new Date().toISOString() })); else sessionStorage.removeItem(RESUME_KEY); } catch { /* storage unavailable */ } };

/**
 * The page's host bridge for a Nexus session: `call(op, args)` and `onEvent(fn)`, like the desktop
 * bridge. Connection loss is reported as `connection` events (reconnecting → lost after the grace
 * period); the reader keeps trying with bounded backoff and resumes the same session.
 */
export class NexusHost {
  constructor(res) {
    Object.assign(this, { kind: 'nexus', endpoint: res.endpoint, sessionId: res.sessionId, token: res.token, agent: res.agent, fallback: res.fallback, graceMs: res.graceMs ?? 60_000 });
    this.listeners = new Set(); this.after = 0; this.failures = 0; this.closed = false; this.connection = 'connected'; this.lastOk = Date.now(); this.lastEventAt = Date.now();
    saveSession({ endpoint: this.endpoint, sessionId: this.sessionId, token: this.token, agent: this.agent, fallback: this.fallback });
  }
  onEvent(fn) { this.listeners.add(fn); if (!this._reading) this._read(); return () => this.listeners.delete(fn); }
  _emit(e) { for (const fn of this.listeners) { try { fn(e); } catch (err) { console.error(err); } } }
  _setConnection(state) {
    if (state === this.connection) return;
    this.connection = state;
    this._emit({ type: 'match', matchId: this.sessionId, kind: 'connection', state: state === 'connected' ? 'connected' : 'reconnecting', local: state });
    this._emit({ type: 'nexus', kind: 'connection', state });
  }
  async call(op, args = {}) {
    const r = await fetch(`${this.endpoint}/v1/session/${this.sessionId}/call`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` }, body: JSON.stringify({ op, args }), signal: timeout(op === 'match.get' ? 20000 : 15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { if (r.status === 404 || r.status === 410) saveSession(null); throw Object.assign(Error(j.error ?? `${op} ${r.status}`), { code: j.code ?? `http_${r.status}` }); }
    this.lastOk = Date.now();
    if (op === 'match.leave') saveSession(null);
    return j.result;
  }
  async _read() {
    this._reading = true;
    let delay = 1000;
    while (!this.closed) {
      try {
        const r = await fetch(`${this.endpoint}/v1/session/${this.sessionId}/events?after=${this.after}&wait=20000`, { headers: { Authorization: `Bearer ${this.token}` }, signal: timeout(30000), cache: 'no-store' });
        if (r.status === 404 || r.status === 410) { this._setConnection('ended'); saveSession(null); return; }
        if (!r.ok) throw Error(`events ${r.status}`);
        const { events, boot, seq } = await r.json();
        this.lastOk = Date.now(); delay = 1000; this.failures = 0;
        // a restarted host resumes the same match under a new boot with its own sequence: read it from the start
        if (boot && this.boot && boot !== this.boot) { this.boot = boot; this.after = 0; this._emit({ type: 'nexus', kind: 'resumed', boot }); continue; }
        if (boot) this.boot = boot;
        if (seq != null && seq < this.after) { this.after = 0; continue; }
        this._setConnection('connected');
        for (const e of events) { this.after = Math.max(this.after, e.seq); this.lastEventAt = Date.now(); this._emit(e); if (e.kind === 'complete' || e.kind === 'disputed') saveSession(null); }
      } catch {
        this._setConnection(Date.now() - this.lastOk > this.graceMs ? 'lost' : 'reconnecting');
        // the host's public address changes when it restarts: look it up again through the signed pointer
        if (++this.failures % 3 === 0) { try { const p = await discover(); if (p?.endpoint && p.endpoint !== this.endpoint) { this.endpoint = p.endpoint; saveSession({ endpoint: this.endpoint, sessionId: this.sessionId, token: this.token, agent: this.agent, fallback: this.fallback }); continue; } } catch { /* keep trying */ } }
        await new Promise((res) => setTimeout(res, delay));
        delay = Math.min(15000, delay * 2);
      }
    }
  }
  close() { this.closed = true; }
}

export { HEARTBEAT_MS };
