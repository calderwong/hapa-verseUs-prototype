#!/usr/bin/env node
/**
 * Silicon Nexus demo host (docs/requirements/2026-12-01-browser-demo-and-nexus-agents.md §3).
 *
 * One supervised process on Calder's computer offers explicitly admitted local agents to public
 * browser visitors of the GitHub Pages demo:
 *
 *   browser ──HTTPS──▶ Cloudflare quick tunnel ──▶ this service (127.0.0.1 only) ──▶ Hapa Harness ──▶ local model
 *                       (one outbound cloudflared child)        shared rules authority    (participant-game ops only)
 *
 *   node tools/hapa/nexus-host.mjs init             create the host key and demo-nexus.json (public key + rendezvous topic)
 *   node tools/hapa/nexus-host.mjs serve [--tunnel] run the service (foreground; one process; Ctrl-C stops it)
 *   node tools/hapa/nexus-host.mjs offer on|off     host policy: offer demo games (off by default)
 *   node tools/hapa/nexus-host.mjs pause|resume|drain|stop|status
 *
 * Boundaries:
 *  - Policy lives here (~/.hapa-versus-nexus/policy.json); visitors cannot enable hosting, pick
 *    providers, load models or resume paused work. Pause/drain/stop persist across restarts.
 *  - Only these routes exist: GET /v1/offer, POST /v1/reserve, POST /v1/session/:id/call
 *    (match.get/draft/ready/choice/leave), GET /v1/session/:id/events. No general Harness, shell,
 *    filesystem, memory or authoring API is reachable; the Harness token never leaves this process.
 *  - Admission needs: policy accepting, a fresh owner check (Harness admits the participant and the
 *    model is already loaded — never loaded here), a compatible build, storage headroom and a free
 *    slot reserved atomically. Eight active games share one FIFO model worker by default.
 *  - Availability is a signed offer with a 30 s expiry; the rendezvous pointer (ntfy.sh topic) only
 *    says where the host can be asked. Heartbeats, requests and retries reuse this one process and its
 *    one tunnel child (bounded restarts); nothing opens a window or a process per poll.
 *  - Storage: session records under the state directory, capped at 128 MiB in aggregate; at the cap
 *    the host stops accepting (no automatic deletion). Logs are bounded.
 */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createHash, randomBytes, webcrypto } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, renameSync, chmodSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { PlaytestJournal, emptyPlaytest, pieceMentions } from '../../src/hapa/nexus/playtest.js';
import { testerCredit } from '../../src/hapa/nexus/tester-credit.js';
import { NexusReplayArchive, directoryBytes, NEXUS_STORAGE_CAP } from '../../src/hapa/nexus/replay-archive.js';
import { DecisionQueue } from '../../src/hapa/nexus/decision-queue.js';
import { NexusMatch } from '../../src/hapa/nexus/host-match.js';
import { bindAgent, modelHealthOf, NEXUS_AGENTS } from '../../src/hapa/nexus/agent-binding.js';
import { signRecord, keyId, publicAgent, NEXUS_PROTOCOL, OFFER_SCHEMA, POINTER_SCHEMA, OFFER_TTL_MS, HEARTBEAT_MS, RECONNECT_GRACE_MS } from '../../src/hapa/nexus/protocol.js';
import { rulesHash, DEMO_PROFILE_ID } from '../../src/hapa/nexus/compat.js';
import { HarnessClient } from '../../src/hapa/competition/harness.js';
import { profileById } from '../../fixtures/hapa/profiles.js';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { EVENT_WAIT_MS, MAX_EVENT_WAIT_MS, connectionState, waitForEvents, ConnectionDiagnostics } from '../../src/hapa/nexus/transport.js';

const REPO = resolve(import.meta.dirname, '../..');
const DIR = resolve(process.env.HAPA_NEXUS_STATE ?? join(homedir(), '.hapa-versus-nexus'));
const PORT = Number(process.env.HAPA_NEXUS_PORT ?? 5310);
const HARNESS_URL = process.env.HAPA_HARNESS_URL ?? 'http://127.0.0.1:61290';
const HARNESS_STATE = resolve(process.env.HAPA_HARNESS_VERSUS_STATE ?? join(homedir(), '.hapa-harness-versus'));
const LMSTUDIO = process.env.HAPA_LMSTUDIO_URL ?? 'http://127.0.0.1:1234';
const ORIGINS = new Set(['https://calderwong.github.io', 'http://127.0.0.1:5201', 'http://localhost:5201', ...(process.env.HAPA_NEXUS_ORIGINS ?? '').split(',').filter(Boolean)]);
const STORAGE_CAP = NEXUS_STORAGE_CAP, BODY_MAX = 64 * 1024, ABANDON_MS = 15 * 60_000, RESERVE_MS = 60_000;
const DEFAULT_POLICY = { schema: 'hapa.versus.nexus-policy/1', offer: false, state: 'accepting', agents: ['red-local', 'thor-local', 'leo-local'], maxGames: 8, maxModelInFlight: 1, decisionCallsPerGame: 160, ticksPerGame: 80,
  deadlines: { plan: 60000, response: 30000 }, perVisitorReservationsPerHour: 3, windows: null, fallback: 'heuristic per decision (enabled)' };

const [cmd, arg] = process.argv.slice(2);
mkdirSync(join(DIR, 'sessions'), { recursive: true, mode: 0o700 });
const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const writeJson = (f, v, mode = 0o600) => { const tmp = `${f}.tmp`; writeFileSync(tmp, `${JSON.stringify(v, null, 1)}\n`, { mode }); renameSync(tmp, f); };
const policyFile = join(DIR, 'policy.json');
const policy = () => { const p = { ...DEFAULT_POLICY, ...readJson(policyFile, {}) }; p.maxGames = Number.isSafeInteger(p.maxGames) ? Math.max(1, Math.min(8, p.maxGames)) : 8; delete p.gamesPerDay; return p; };
const setPolicy = (patch) => { const p = { ...policy(), ...patch, updatedAt: new Date().toISOString() }; writeJson(policyFile, p); return p; };
const transportDiagnostics = new ConnectionDiagnostics();
const log = (...a) => console.error(`[nexus ${new Date().toISOString().slice(11, 19)}]`, ...a);

// --- control commands (write the persisted policy; a running service applies it at its next heartbeat) ---
if (cmd === 'init') {
  const keyFile = join(DIR, 'host-key.json');
  if (!existsSync(keyFile)) {
    const k = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    writeJson(keyFile, { privateKey: await webcrypto.subtle.exportKey('jwk', k.privateKey), publicKey: await webcrypto.subtle.exportKey('jwk', k.publicKey), createdAt: new Date().toISOString() });
  }
  const { publicKey } = readJson(keyFile);
  const cfgFile = join(REPO, 'demo-nexus.json');
  const cfg = readJson(cfgFile, null) ?? { topic: `hapa-versus-nexus-${randomBytes(12).toString('hex')}` };
  writeJson(cfgFile, { schema: 'hapa.versus.demo-nexus/1', note: 'Public: the Nexus host public key and rendezvous topic the demo build pins. No secret.', hostId: await keyId(publicKey), topic: cfg.topic, rendezvous: 'https://ntfy.sh', publicKey: { kty: publicKey.kty, crv: publicKey.crv, x: publicKey.x, y: publicKey.y } }, 0o644);
  if (!existsSync(policyFile)) writeJson(policyFile, DEFAULT_POLICY);
  console.log(JSON.stringify({ stateDir: '~/.hapa-versus-nexus', config: 'demo-nexus.json', hostId: await keyId(publicKey), offer: policy().offer }));
  process.exit(0);
}
if (cmd === 'offer') { console.log(JSON.stringify(setPolicy({ offer: arg === 'on' }))); process.exit(0); }
if (['pause', 'resume', 'drain', 'stop'].includes(cmd)) { console.log(JSON.stringify(setPolicy({ state: cmd === 'resume' ? 'accepting' : cmd === 'pause' ? 'paused' : cmd === 'drain' ? 'draining' : 'stopped' }))); process.exit(0); }
if (cmd === 'status') { console.log(JSON.stringify({ policy: policy(), live: readJson(join(DIR, 'live.json'), null) }, null, 1)); process.exit(0); }
if (cmd !== 'serve') { console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(2, 16).join('\n')); process.exit(cmd ? 2 : 0); }

// --- the service --------------------------------------------------------------------------------------
const key = readJson(join(DIR, 'host-key.json'), null);
const cfg = readJson(join(REPO, 'demo-nexus.json'), null);
if (!key || !cfg) { console.error('run `node tools/hapa/nexus-host.mjs init` first'); process.exit(2); }
const privateKey = await webcrypto.subtle.importKey('jwk', key.privateKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
const hostId = await keyId(key.publicKey);
const live = readJson(join(DIR, 'live.json'), {});
const hostEpoch = (live.hostEpoch ?? 0) + 1;
const RULES = rulesHash();
const token = () => { try { return readFileSync(join(HARNESS_STATE, 'operator.token'), 'utf8').trim(); } catch { return ''; } };
const harness = new HarnessClient({ url: HARNESS_URL, token: token() });
const slots = new DecisionQueue({ concurrency: 1, maxQueued: 16, maxWaitMs: 600_000 });

/** Owner readiness (NEX-02): connectivity to Harness, the participant admitted, the model already loaded. */
let ready = { at: 0, ok: false, reason: 'checking', status: null, model: null };
async function checkReady() {
  try {
    const st = await harness.status();
    // each offered avatar is its own participant with its own model (per-agent readiness)
    const bindings = Object.fromEntries(policy().agents.filter((id) => NEXUS_AGENTS[id]).map((id) => [id, bindAgent(NEXUS_AGENTS[id], st, policy().deadlines)?.info ?? null]));
    const b = Object.values(bindings).find(Boolean);
    if (!b) { ready = { at: Date.now(), ok: false, reason: 'agent-not-ready', text: 'the local model owner does not admit the demo agents', status: st, bindings }; return; }
    // an LM Studio model must already be loaded (never loaded for a visitor); MLX-hosted models are
    // checked by their first request, and a host that is down shows as a heuristic fallback with its reason
    let lm = null;
    try { const r = await fetch(`${LMSTUDIO}/api/v0/models`, { signal: AbortSignal.timeout(3000) }); lm = (await r.json()).data ?? null; } catch { lm = null; }
    for (const [id, info] of Object.entries(bindings)) { const state = info && lm?.find((m) => m.id === info.model?.model)?.state; if (info && state && state !== 'loaded') bindings[id] = null; }
    // a model host that does not answer the owner's health check (stopped, crashed) is not offered
    for (const [id, info] of Object.entries(bindings)) { if (info && modelHealthOf(st, NEXUS_AGENTS[id].participant.id)?.ok === false) bindings[id] = null; }
    if (!Object.values(bindings).some(Boolean)) { ready = { at: Date.now(), ok: false, reason: 'model-not-ready', text: 'no offered agent has its local model loaded (models are never loaded for a visitor)', status: st, bindings }; return; }
    ready = { at: Date.now(), ok: true, reason: null, status: st, model: b.model?.model ?? null, binding: b, bindings };
  } catch (e) { ready = { at: Date.now(), ok: false, reason: 'agent-not-ready', text: `the local model owner is not answering (${e.code ?? e.message})` }; }
}

const archive = await new NexusReplayArchive(join(DIR, 'replays'), { usedBytes: () => directoryBytes(DIR) }).open();
let persistenceError = null;
const reservations = new Map(); // sessionId → { token, visitor, agentId, createdAt, expiresAt, match, lastSeen }
const visitorLog = new Map(); // visitor key → [timestamps]
const day = { date: new Date().toISOString().slice(0, 10), games: 0 };
const activeGames = () => [...reservations.values()].filter((r) => (!r.match && r.expiresAt > Date.now()) || r.match?.status === 'active').length + recoverable.size; // a resumable game keeps its seat
function storageBytes() { return directoryBytes(DIR); }

function decision() {
  const p = policy(), used = storageBytes();
  if (archive.error || persistenceError) return { accepting: false, state: 'accepting', reason: 'storage', reasonText: 'The replay archive needs attention; new games are held.' };
  if (!p.offer) return { accepting: false, state: 'off', reason: 'host-off', reasonText: 'Calder has not turned on demo games' };
  if (p.state === 'stopped') return { accepting: false, state: 'stopped', reason: 'host-stopped', reasonText: 'demo hosting is stopped' };
  if (p.state === 'paused') return { accepting: false, state: 'paused', reason: 'host-paused', reasonText: 'demo hosting is paused' };
  if (p.state === 'draining') return { accepting: false, state: 'draining', reason: 'draining', reasonText: 'finishing the current game; no new games' };
  if (used > STORAGE_CAP * 0.9) return { accepting: false, state: 'accepting', reason: 'storage', reasonText: 'the host has reached its session storage limit' };
  if (!ready.ok || Date.now() - ready.at > 90_000) return { accepting: false, state: 'accepting', reason: ready.reason ?? 'agent-not-ready', reasonText: ready.text ?? 'checking the local agent' };
  return { accepting: true, state: 'accepting', reason: null, reasonText: null };
}

async function offer() {
  const p = policy(), d = decision(), now = Date.now();
  const agents = p.agents.map((id) => NEXUS_AGENTS[id]).filter(Boolean).map((a) => { const info = ready.bindings?.[a.id]; return publicAgent({ ...a, controller: info?.controller ?? { kind: 'model-assisted' }, model: info?.model ?? null, ready: ready.ok && !!info }); });
  return signRecord({ schema: OFFER_SCHEMA, protocol: NEXUS_PROTOCOL, hostId, hostEpoch, receivedAt: new Date(now).toISOString(), expiresAt: new Date(now + OFFER_TTL_MS).toISOString(), ...d,
    freeSlots: d.accepting ? Math.max(0, p.maxGames - activeGames()) : 0, capacity: p.maxGames, activity: activity(), rulesHash: RULES, profileId: DEMO_PROFILE_ID, agents,
    limits: { decisionCallsPerGame: p.decisionCallsPerGame, ticksPerGame: p.ticksPerGame, planDeadlineMs: p.deadlines.plan }, fallback: p.fallback }, privateKey);
}

// --- HTTP ---------------------------------------------------------------------------------------------
const visitorKey = (req) => createHash('sha256').update(`${req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress}|${hostEpoch}`).digest('hex').slice(0, 16);
function rate(key, limit, windowMs) { const now = Date.now(), xs = (visitorLog.get(key) ?? []).filter((t) => now - t < windowMs); if (xs.length >= limit) return false; xs.push(now); visitorLog.set(key, xs); if (visitorLog.size > 5000) visitorLog.delete(visitorLog.keys().next().value); return true; }
function send(req, res, code, body) {
  if (res.destroyed || res.writableEnded) return;
  if (code >= 400) transportDiagnostics.record('http-error', { status: code });
  const origin = req.headers.origin;
  if (origin && ORIGINS.has(origin)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}
async function body(req) { let b = ''; for await (const c of req) { b += c; if (b.length > BODY_MAX) throw Object.assign(Error('too large'), { status: 413 }); } return b ? JSON.parse(b) : {}; }
const sha = (v) => createHash('sha256').update(v).digest('hex');
// saved active sessions from before a restart: resumable only with their original token (NEX-11)
const recoverable = new Map();
const recoveryExpiresAt = Date.now() + ABANDON_MS;
for (const f of readdirSync(join(DIR, 'sessions'))) { const rec = readJson(join(DIR, 'sessions', f), null); if (rec?.status === 'active' && rec.tokenHash && rec.seed && Date.parse(rec.lastSeenAt ?? rec.savedAt) > Date.now() - ABANDON_MS) recoverable.set(rec.matchId, rec); }
// Aggregate activity is public; credentials, visitor identity, moves and prompts never are.
function activity() {
  const games = [...reservations.values()].filter((r) => r.match?.status === 'active' || (!r.match && r.expiresAt > Date.now())).map((r) => {
    const mt = r.match, pending = mt?.decisionState;
    return { label: `Game ${sha(r.id).slice(0, 6)}`, agent: NEXUS_AGENTS[r.agentId]?.label ?? 'Local agent', avatarId: NEXUS_AGENTS[r.agentId]?.avatarId ?? null, tick: mt?.state.tick ?? null,
      phase: !mt ? 'reserved' : pending?.phase === 'queued' ? 'queued' : pending?.phase === 'requesting' ? 'thinking' : mt.current?.pendingChoice ? 'waiting for player response' : 'planning',
      position: pending?.phase === 'queued' ? pending.position : null,
      queuedAt: pending?.queuedAt ?? null, startedAt: pending?.startedAt ?? null,
      latency: mt?.telemetry().latency ?? null };
  });
  for (const rec of recoverable.values()) games.push({ label: `Game ${sha(rec.matchId).slice(0, 6)}`, agent: NEXUS_AGENTS[rec.agentId]?.label ?? 'Local agent', avatarId: NEXUS_AGENTS[rec.agentId]?.avatarId ?? null, tick: rec.current?.count ?? null, phase: 'awaiting resume', position: null, latency: null });
  return { at: new Date().toISOString(), capacity: policy().maxGames, activeGames: games.length, ...slots.snapshot(), games };
}
function session(req, id) {
  const auth = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
  let r = reservations.get(id);
  if (!r && recoverable.has(id) && auth && sha(auth) === recoverable.get(id).tokenHash) r = recoverMatch(recoverable.get(id), auth);
  if (!r || !auth || auth.length !== r.token.length || sha(auth) !== sha(r.token)) throw Object.assign(Error('unknown or expired session'), { status: 404 });
  return r;
}
function recoverMatch(rec, auth) {
  const p = policy();
  if (!ready.ok) throw Object.assign(Error('the local agent is not ready yet; try resuming again shortly'), { status: 503 });
  const b = bindAgent(NEXUS_AGENTS[rec.agentId], ready.status, p.deadlines);
  if (!b) throw Object.assign(Error('the agent binding changed; this game cannot resume'), { status: 409 });
  const r = { id: rec.matchId, token: auth, visitor: rec.visitor, agentId: rec.agentId, tester: rec.tester ?? null, initialTester: Object.hasOwn(rec, 'initialTester') ? rec.initialTester : rec.tester ?? null, playtest: rec.playtest ?? emptyPlaytest(), createdAt: Date.now(), expiresAt: 0, lastSeen: Date.now(), match: null };
  r.match = new NexusMatch({ matchId: rec.matchId, seed: rec.seed, profile: profileById(DEMO_PROFILE_ID), catalog: CATALOG, agent: b.agent, harness, slot: slots, agentInfo: b.info,
    deadlines: p.deadlines, limits: { ticks: p.ticksPerGame, decisionCalls: p.decisionCallsPerGame }, save: saver(r), recovered: rec });
  r.match.on((e) => { if (e.kind === 'complete' || e.kind === 'disputed') log(`match ${r.id} ${e.kind}: ${JSON.stringify(e.result?.outcome ?? e.reason)} · ${JSON.stringify(e.result?.counts ?? {})}`); });
  feedback(r).recover().catch(() => {});
  recoverable.delete(rec.matchId);
  reservations.set(r.id, r);
  log(`match ${r.id} resumed after a host restart at Tick ${r.match.state.tick} (epoch ${r.match.epoch}; nothing re-sent)`);
  return r;
}
const saver = (r) => (rec) => {
  const record = { ...rec, tester: r.tester ?? null, initialTester: r.initialTester, playtest: r.playtest, lastSeenAt: new Date(r.lastSeen).toISOString(), visitor: r.visitor, agentId: r.agentId, tokenHash: sha(r.token) };
  try {
    const bytes = Buffer.byteLength(JSON.stringify(record));
    if (bytes > 2 * 1024 * 1024 || storageBytes() + bytes + 1024 * 1024 > STORAGE_CAP) throw Error('Nexus session storage limit reached');
    writeJson(join(DIR, 'sessions', `${r.id}.json`), record); // durable outbox before any async archive work
    archive.enqueue(record);
  } catch (e) { persistenceError = e; throw e; }
};
async function flushArchive() {
  if (persistenceError) throw Object.assign(Error('The game replay could not be saved. Please try again later.'), { status: 503 });
  try { await archive.flush(); } catch { throw Object.assign(Error('The game replay archive could not be saved. Please try again later.'), { status: 503 }); }
}
// Only records produced with replayBase are eligible. Older JSON games stay untouched; a resumed
// old game supplies its manifest through the normal owner replay path, with no invented email.
for (const f of readdirSync(join(DIR, 'sessions'))) {
  const r = readJson(join(DIR, 'sessions', f), null);
  if (r?.replayBase) { archive.enqueue(r); await flushArchive(); }
}


function feedback(r) {
 if (r.feedback) return r.feedback;
 r.feedback = new PlaytestJournal(r.match, r.playtest, { persist: () => r.match._persist(), flush: flushArchive,
  emit: (kind, data) => r.match._emit(kind, data), credit: () => r.tester, queue: slots,
  reply: async ({ message, board, messages }) => {
   if (!ready.status?.operations?.['game-chat']) throw Error('Chat owner unavailable');
   return harness.chat({ schema: 'hapa.versus.playtest-chat/1', ref: { request_id: `${r.id}-${message.id}`, participant_id: r.match.agentInfo.participant.id, match_id: r.id },
    avatar: NEXUS_AGENTS[r.agentId].label.split(' ')[0], board: { tick: board.tick, phase: board.phase ?? null, pieces: pieceMentions(board), tagged: message.mentions },
    messages: messages.map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', text: m.text })) });
  } });
 return r.feedback;
}
async function playtestCall(r, op, args) {
 const f = feedback(r);
 if (op === 'playtest.get') { await f.intro(); return f.snapshot(); }
 if (op === 'playtest.anchor') return f.anchor();
 if (op === 'playtest.board') return { state: f.board(args.anchorId) };
 if (op === 'playtest.send') { if (policy().state !== 'accepting') throw Object.assign(Error('Chat is paused by the host.'), { status: 503 }); return f.send(args); }
 if (op === 'playtest.email') {
  const tester = testerCredit(args.email, args.notice); if (!tester) throw Object.assign(Error('Enter an email to attach.'), {status:400});
  if (r.tester && r.tester.email !== tester.email) throw Object.assign(Error('An email is already attached to this game.'), {status:409});
  if (!r.tester) { const { anchor } = f.anchor(); r.playtest.credits.push({ tester, anchorId: anchor.id, appliesTo: 'whole-game', at: new Date().toISOString() }); r.tester = tester; r.match._persist(); }
  await flushArchive(); const creditStatus = { captured: true, saved: true }; r.match._emit('testerCredit', { testerCredit: creditStatus }); return creditStatus;
 }
 return null;
}
function startMatch(r) {
  const p = policy();
  const b = bindAgent(NEXUS_AGENTS[r.agentId], ready.status, p.deadlines);
  if (!b || !ready.ok) throw Object.assign(Error('the local agent is not ready any more; your seat was released'), { status: 503 });
  const seed = 1 + (parseInt(r.id.slice(3, 9), 16) % 99999); // from the session's random hex (after "nx-")
  r.match = new NexusMatch({ matchId: r.id, seed, profile: profileById(DEMO_PROFILE_ID), catalog: CATALOG, agent: b.agent, harness, slot: slots, agentInfo: b.info,
    deadlines: p.deadlines, limits: { ticks: p.ticksPerGame, decisionCalls: p.decisionCallsPerGame }, save: saver(r) });
  r.match.on((e) => { if (e.kind === 'complete' || e.kind === 'disputed') log(`match ${r.id} ${e.kind}: ${JSON.stringify(e.result?.outcome ?? e.reason)} · ${JSON.stringify(e.result?.counts ?? {})}`); });
  day.games++;
  log(`match ${r.id} started for visitor ${r.visitor} (seed ${seed}, agent ${b.info.configHash.slice(0, 12)})`);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://local');
    const origin = req.headers.origin;
    if (req.method === 'OPTIONS') {
      if (!origin || !ORIGINS.has(origin)) return send(req, res, 403, { error: 'origin not allowed' });
      res.writeHead(204, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '600', Vary: 'Origin' });
      return res.end();
    }
    if (origin && !ORIGINS.has(origin)) return send(req, res, 403, { error: 'origin not allowed' });
    const vk = visitorKey(req);
    if (!rate(`req:${vk}`, 120, 10_000)) return send(req, res, 429, { error: 'too many requests' });
    if (req.method === 'GET' && url.pathname === '/v1/offer') return send(req, res, 200, await offer());
    if (req.method === 'POST' && url.pathname === '/v1/reserve') {
      if (req.headers['content-type'] !== 'application/json') return send(req, res, 415, { error: 'json only' });
      const b = await body(req);
      const credit = testerCredit(b.testerEmail, b.testerNotice);
      const d = decision(), p = policy();
      if (!d.accepting) return send(req, res, 503, { error: d.reasonText, reason: d.reason });
      if (!p.agents.includes(b.agentId) || !NEXUS_AGENTS[b.agentId]) return send(req, res, 400, { error: 'that agent is not offered' });
      if (!ready.bindings?.[b.agentId]) return send(req, res, 503, { error: `${NEXUS_AGENTS[b.agentId].label} is not ready (its local model is not available)`, reason: 'agent-not-ready' });
      if (b.protocol !== NEXUS_PROTOCOL || b.rulesHash !== RULES) return send(req, res, 409, { error: 'this page plays a different version than the host', reason: 'incompatible' });
      if (!rate(`reserve:${vk}`, p.perVisitorReservationsPerHour, 3_600_000)) return send(req, res, 429, { error: 'too many games from this connection in the last hour' });
      // atomic: the check and the insert happen in one synchronous turn
      if (activeGames() >= p.maxGames) return send(req, res, 409, { error: 'busy: all game slots are occupied', reason: 'busy' });
      const id = `nx-${randomBytes(12).toString('hex')}`;
      const r = { id, token: randomBytes(32).toString('base64url'), visitor: vk, agentId: b.agentId, tester: credit, initialTester: credit, playtest: emptyPlaytest(), createdAt: Date.now(), expiresAt: Date.now() + RESERVE_MS, lastSeen: Date.now(), match: null };
      reservations.set(id, r);
      log(`reservation ${id} for visitor ${vk}`);
      return send(req, res, 200, { sessionId: id, token: r.token, expiresAt: new Date(r.expiresAt).toISOString(), hostEpoch, agent: publicAgent({ ...NEXUS_AGENTS[b.agentId], controller: ready.bindings?.[b.agentId]?.controller ?? ready.binding?.controller, model: ready.bindings?.[b.agentId]?.model ?? null, ready: true }), fallback: p.fallback, graceMs: RECONNECT_GRACE_MS });
    }
    const m = /^\/v1\/session\/(nx-[0-9a-f]{24})\/(call|events)$/.exec(url.pathname);
    if (m) {
      const r = session(req, m[1]);
      r.lastSeen = Date.now();
      res.once('finish', () => { r.lastSeen = Date.now(); });
      if (r.match?.connection === 'reconnecting' || r.match?.connection === 'lost') {
        transportDiagnostics.record('host-connection', { state: 'connected', source: 'host', cause: 'request-received' });
        r.match.setConnection('connected');
      }
      if (m[2] === 'events' && req.method === 'GET') {
        if (!r.match) return send(req, res, 200, { events: [], boot: null, seq: 0 });
        const after = Number(url.searchParams.get('after') ?? 0), requestedWait = Number(url.searchParams.get('wait') ?? EVENT_WAIT_MS);
        if (!Number.isSafeInteger(after) || after < 0 || !Number.isFinite(requestedWait) || requestedWait < 0) return send(req, res, 400, { error: 'invalid event cursor or wait' });
        const wait = Math.min(MAX_EVENT_WAIT_MS, requestedWait), started = Date.now();
        const { events, completion } = await waitForEvents(r.match, after, wait, res);
        const elapsedMs = Date.now() - started;
        transportDiagnostics.record('poll', { elapsedMs, events: events.length, after, seq: r.match.seq, completion });
        if (completion === 'aborted') return;
        return send(req, res, 200, { events, boot: r.match.boot, seq: r.match.seq, transport: { elapsedMs, completion }, telemetry: r.match.telemetry() });
      }
      if (m[2] === 'call' && req.method === 'POST') {
        const b = await body(req);
        if (!r.match) { if (r.expiresAt < Date.now()) { reservations.delete(r.id); return send(req, res, 410, { error: 'the reservation expired; your seat was released' }); } startMatch(r); }
        const mt = r.match;
        const out = b.op?.startsWith('playtest.') ? await playtestCall(r, b.op, b.args ?? {}) : b.op === 'match.get' ? mt.snapshot() : b.op === 'match.draft' ? mt.draft(b.args ?? {}) : b.op === 'match.ready' ? mt.ready(b.args ?? {}) : b.op === 'match.choice' ? mt.choice(b.args ?? {}) : b.op === 'match.leave' ? mt.leave() : null;
        if (out === null) return send(req, res, 400, { error: 'unknown operation' });
        await flushArchive();
        if (b.op === 'match.get') { out.playtest = feedback(r).snapshot(); out.testerCredit = { captured: !!r.tester, saved: !!archive.reference(r.id) }; }
        return send(req, res, 200, { result: out });
      }
    }
    return send(req, res, 404, { error: 'not found' });
  } catch (e) { send(req, res, e.status ?? (e.code ? 409 : 500), { error: e.message, code: e.code ?? null }); }
});

// --- heartbeat, connection timers, tunnel, rendezvous ----------------------------------------------------------
let tunnel = { url: null, child: null, restarts: [], state: 'off' };
function startTunnel() {
  if (!process.argv.includes('--tunnel')) return;
  const now = Date.now();
  tunnel.restarts = tunnel.restarts.filter((t) => now - t < 3_600_000);
  if (tunnel.restarts.length >= 6) { tunnel.state = 'gave-up'; log('tunnel: 6 restarts in an hour; not restarting (offer stays unreachable until the service restarts)'); return; }
  tunnel.restarts.push(now);
  tunnel.state = 'starting';
  const child = tunnel.child = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${PORT}`], { stdio: ['ignore', 'ignore', 'pipe'] });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (s) => {
    // Classify tunnel evidence without retaining raw stderr (may contain addresses/request URLs).
    const cause = /Registered tunnel connection/i.test(s) ? 'registered' : /connection.*closed|reconnect|retrying connection/i.test(s) ? 'reconnecting' : /timeout|timed out/i.test(s) ? 'timeout' : /ERR|error/i.test(s) ? 'error' : null;
    if (cause) transportDiagnostics.record('tunnel-signal', { cause });
    const u = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(s)?.[0]; if (u && u !== tunnel.url) { tunnel.url = u; tunnel.state = 'up'; log(`tunnel up at ${u}`); publishPointer(true); } });
  child.on('exit', (code) => { tunnel.child = null; tunnel.url = null; tunnel.state = 'down'; if (shuttingDown) return; const wait = Math.min(60_000, 5000 * 2 ** (tunnel.restarts.length - 1)); log(`tunnel exited (${code}); restarting in ${wait / 1000} s`); setTimeout(startTunnel, wait); });
}
let lastPointer = { url: null, at: 0 };
async function publishPointer(force = false) {
  if (!tunnel.url || (!force && lastPointer.url === tunnel.url && Date.now() - lastPointer.at < 15 * 60_000)) return;
  const pointer = await signRecord({ schema: POINTER_SCHEMA, protocol: NEXUS_PROTOCOL, hostId, hostEpoch, endpoint: tunnel.url, publishedAt: new Date().toISOString() }, privateKey);
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(`${cfg.rendezvous}/${cfg.topic}`, { method: 'POST', body: JSON.stringify(pointer), headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10_000) }); if (r.ok) { lastPointer = { url: tunnel.url, at: Date.now() }; log('rendezvous pointer published'); return; } } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
  }
  log('rendezvous publish failed after 3 attempts; retrying at the next heartbeat');
}
function heartbeat() {
  const now = Date.now(), today = new Date().toISOString().slice(0, 10);
  if (today !== day.date) { day.date = today; day.games = 0; }
  if (now - ready.at > 30_000) checkReady();
  for (const [id, r] of reservations) {
    if (!r.match && r.expiresAt < now) { reservations.delete(id); log(`reservation ${id} expired unused`); continue; }
    const mt = r.match;
    if (!mt) continue;
    if (mt.status !== 'active') { if (now - r.lastSeen > ABANDON_MS) reservations.delete(id); continue; }
    // Persist observed presence separately from last move time: active thinking games survive a restart.
    mt._persist();
    const idle = now - r.lastSeen;
    if (idle > ABANDON_MS) { mt.leave(); log(`match ${id}: no visitor for 15 min; unfinished (abandoned, not a concession)`); }
    else {
      const state = connectionState(r.lastSeen, now, RECONNECT_GRACE_MS);
      if (state !== mt.connection) {
        transportDiagnostics.record('host-connection', { state, source: 'host', cause: 'request-idle', elapsedMs: idle });
        mt.setConnection(state);
      }
    }
  }
  if (now > recoveryExpiresAt) recoverable.clear();
  if (policy().state === 'stopped' && activeGames() === 0 && tunnel.child) { log('policy is stopped and no game is active: closing the tunnel'); tunnel.child.kill(); }
  publishPointer();
  writeJson(join(DIR, 'live.json'), { hostEpoch, hostId, pid: process.pid, at: new Date().toISOString(), tunnel: { state: tunnel.state, url: tunnel.url }, ready: { ok: ready.ok, reason: ready.reason, model: ready.model ?? null }, decision: decision(), games: activeGames(), activity: activity(), today: day.games, storageBytes: storageBytes(), transport: transportDiagnostics.report() });
}

let shuttingDown = false;
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { shuttingDown = true; log('stopping'); for (const r of reservations.values()) { r.match?._persist(); if (r.match) r.match.suspending = true; } slots.close(); tunnel.child?.kill(); server.close(); const deadline = setTimeout(() => process.exit(1), 5000); archive.close().then(() => { clearTimeout(deadline); process.exit(0); }, () => process.exit(1)); });
await checkReady();
server.listen(PORT, '127.0.0.1', () => { log(`listening on 127.0.0.1:${PORT} (host ${hostId}, epoch ${hostEpoch}, policy offer=${policy().offer} state=${policy().state}, owner ${ready.ok ? 'ready' : ready.reason})`); heartbeat(); startTunnel(); });
setInterval(heartbeat, HEARTBEAT_MS);
