// Silicon Nexus demo host (NEX-06/07/09/11, TEL-01/03): the host-side authority for a visitor (A)
// against an admitted agent (B). Owner: the labelled FixtureHarness (not a model), wrapped with a
// durable result lookup. This proves the session scaffolding and fences only — not real-model play.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NexusMatch } from '../../src/hapa/nexus/host-match.js';
import { bindAgent, modelHealthOf, NEXUS_AGENTS } from '../../src/hapa/nexus/agent-binding.js';
import { classify, signRecord, verifyRecord, OFFER_SCHEMA, NEXUS_PROTOCOL } from '../../src/hapa/nexus/protocol.js';
import { FixtureHarness } from '../../src/hapa/competition/fixture-harness.js';
import { HeuristicBot } from '../../src/hapa/controllers/heuristic-bot.js';
import { sessionFromManifest, replayHistory } from '../../src/hapa/presentation/online.js';
import { stateFingerprint } from '../../src/hapa/rules/state.js';
import { profileById, DEFAULT_PROFILE_ID } from '../../fixtures/hapa/profiles.js';
import { CATALOG } from '../../fixtures/hapa/content.js';

/** A fixture owner with a durable result store (what Harness game-result returns). */
class RecordingHarness extends FixtureHarness {
  // admits the per-avatar Nexus participants (docs/integrations/nexus-avatar-models.md)
  constructor(o) { super({ participants: ['versus-red', 'versus-thor', 'versus-leo'], ...o }); this.results = new Map(); this.dropReplyAt = o?.dropReplyAt ?? null; }
  async decide(request, deadline) {
    const res = await super.decide(request, deadline);
    if (res.status === 'arrived') this.results.set(request.ref.request_id, { proposal: res.proposal, receipt: res.receipt });
    if (this.calls === this.dropReplyAt) return { status: 'unknown', error: 'fixture: reply lost after the owner retained it', ms: deadline };
    return res;
  }
  async result(kind, id) { const r = this.results.get(id); return r ? { state: 'completed', result: r } : { state: 'outcome_unknown' }; }
}

const slot = () => { let busy = 0; return { acquire: () => (busy ? false : (busy = 1, true)), release: () => { busy = 0; }, get busy() { return busy; } }; };
async function makeMatch(harness, o = {}) {
  const b = bindAgent(NEXUS_AGENTS[o.agentId ?? 'red-local'], await harness.status(), { plan: 5000, response: 5000 });
  assert.ok(b, 'the fixture owner admits the demo participant');
  const saved = [];
  const m = new NexusMatch({ matchId: o.matchId ?? 'nexus-test-1', seed: o.seed ?? 3, profile: profileById(DEFAULT_PROFILE_ID), catalog: CATALOG, agent: b.agent, harness, slot: o.slot ?? slot(), agentInfo: b.info, limits: o.limits ?? { ticks: 80, decisionCalls: 400 }, save: (r) => saved.push(JSON.parse(JSON.stringify(r))), recovered: o.recovered });
  return { m, saved, binding: b };
}
const settle = () => new Promise((r) => setTimeout(r, 0));
async function untilOpen(m, count) { for (let i = 0; i < 2000 && m.status === 'active' && !(m.current?.count === count && m.current.ready.B); i++) await settle(); }

/** A scripted visitor: the heuristic plans seat A through the public intents (draft, ready, choice). */
async function playVisitor(m, { maxTicks = 80, onTick } = {}) {
  const bot = new HeuristicBot({ seat: 'A', seed: 11 });
  m.on((e) => { if (e.kind === 'locked') queueMicrotask(answer); });
  const answer = () => { const p = m.current?.pendingChoice; if (p) m.choice({ count: m.current.count, choiceId: p.req.choiceId, answer: { pass: true } }); };
  const iv = setInterval(answer, 1);
  try {
    while (m.status === 'active' && m.state.tick <= maxTicks) {
      const count = m.current.count;
      await untilOpen(m, count);
      if (m.status !== 'active') break;
      const cmds = bot.plan(m.state, m.session.ctx);
      m.draft({ count, commands: cmds });
      m.ready({ count, commands: cmds });
      onTick?.(count);
      for (let i = 0; i < 4000 && m.status === 'active' && m.current.count === count; i++) { answer(); await settle(); }
    }
  } finally { clearInterval(iv); }
}

test('NEX-07/09: a full visitor-vs-agent game; the host validates both seats; decisions carry actual producers; the page replay agrees', async () => {
  const h = new RecordingHarness();
  const { m } = await makeMatch(h);
  const events = []; m.on((e) => events.push(e));
  await playVisitor(m);
  assert.equal(m.status, 'complete');
  assert.ok(m.result.outcome.result, 'a rules result or an explicit unfinished outcome');
  const c = m.counts();
  assert.ok(c.model > 0, 'the agent made accepted model-produced choices');
  assert.ok(c.heuristic + c.forced >= 0 && c.decisions === m.decisions.length);
  assert.ok(m.decisions.every((d) => ['model', 'heuristic', 'heuristic-fallback', 'rule-forced'].includes(d.producer) && d.epoch === m.epoch));
  // the browser's own replay of the agreed history reaches every agreed hash (NEX-07; replay determinism)
  const view = sessionFromManifest(m.snapshot().manifest);
  replayHistory(view, m.history);
  assert.equal(stateFingerprint(view.state), m.history.at(-1).fingerprint);
  assert.ok(events.some((e) => e.kind === 'tickAgreed') && events.some((e) => e.kind === 'complete'));
});

test('NEX-07: an invalid visitor plan is refused by the rules and nothing is committed; Ready is idempotent; a stale Tick is refused', async () => {
  const { m } = await makeMatch(new RecordingHarness(), { matchId: 'nexus-test-2' });
  await untilOpen(m, m.current.count);
  const count = m.current.count;
  assert.throws(() => m.ready({ count, commands: [{ type: 'set_destination', partyId: 'B.mount.C1', target: { column: 1, row: 1 } }] }), /refused by the rules/);
  assert.equal(m.current.ready.A, undefined);
  assert.throws(() => m.ready({ count: count + 1, commands: [] }), /not open/);
  assert.throws(() => m.ready({ count, commands: new Array(65).fill({ type: 'noop' }) }), /at most 64/);
  const a = m.ready({ count, commands: [] }), b = m.ready({ count, commands: [{ type: 'whatever' }] });
  assert.deepEqual(a.commands, b.commands, 'a repeated Ready returns the one recorded commitment (even after its Tick resolved)');
});

test('NEX-11: an ambiguous model reply is recovered from the owner record by request ID and digest — not sent again', async () => {
  const h = new RecordingHarness({ dropReplyAt: 1 });
  const { m } = await makeMatch(h, { matchId: 'nexus-test-3' });
  await untilOpen(m, m.current.count);
  const d = m.decisions.find((x) => x.requestId);
  assert.ok(d, 'one model request was made');
  assert.equal(d.execution.recovered, true, 'recovered through game-result');
  assert.equal(d.producer, 'model');
  assert.equal(h.calls, 1, 'no second inference for that decision');
  assert.match(d.requestDigest, /^[0-9a-f]{64}$/);
});

test('NEX-04: with the single model slot taken, the agent plays the stored heuristic, attributed as fallback with its reason', async () => {
  const s = slot(); s.acquire();
  const { m } = await makeMatch(new RecordingHarness(), { matchId: 'nexus-test-4', slot: s });
  await untilOpen(m, m.current.count);
  const d = m.decisions.at(-1);
  if (d.outcome === 'no-model-decision') return; // nothing model-eligible this Tick: no request either way
  assert.equal(d.producer, 'heuristic-fallback'); assert.equal(d.outcome, 'capacity'); assert.match(d.reason, /slot/);
});

test('NEX-11: a host restart mid-game recovers from the saved record without re-sending inference and the game continues to its end', async () => {
  const h = new RecordingHarness();
  const first = await makeMatch(h, { matchId: 'nexus-test-5', seed: 5 });
  await playVisitor(first.m, { maxTicks: 4 });
  const rec = first.saved.at(-1);
  assert.ok(rec.history.length >= 3);
  const callsBefore = h.calls;
  const second = await makeMatch(h, { matchId: 'nexus-test-5', seed: 5, recovered: rec });
  assert.equal(second.m.epoch, rec.epoch + 1, 'a new host epoch fences old replies');
  assert.equal(stateFingerprint(second.m.state) === rec.history.at(-1).fingerprint || second.m.state.tick === rec.history.length + 1, true);
  const replayed = second.m.history.length;
  assert.equal(replayed, rec.history.length, 'agreed Ticks were recomputed from the record (no inference)');
  assert.ok(h.calls - callsBefore <= 1, 'at most the new open Tick asks the agent');
  await playVisitor(second.m);
  assert.equal(second.m.status, 'complete');
});

test('NEX-02/03: availability is fresh, signed and separated by cause; a pointer or an old offer is not "available"', async () => {
  const keys = await globalThis.crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = await globalThis.crypto.subtle.exportKey('jwk', keys.publicKey);
  const now = Date.parse('2026-12-01T12:00:00Z');
  const base = { schema: OFFER_SCHEMA, protocol: NEXUS_PROTOCOL, hostId: 'h', hostEpoch: 1, receivedAt: new Date(now).toISOString(), expiresAt: new Date(now + 30000).toISOString(), accepting: true, state: 'accepting', freeSlots: 1, rulesHash: 'r', agents: [{ id: 'red-local', ready: true }] };
  const offer = await signRecord(base, keys.privateKey);
  assert.equal(await verifyRecord(offer, pub), true);
  assert.equal(await verifyRecord({ ...offer, freeSlots: 9 }, pub), false, 'a changed offer fails its signature');
  const v = (o, extra = {}) => classify({ offer: o, verified: true, fetched: 'ok', now, pointer: {}, ...extra }).state;
  assert.equal(v(offer), 'available');
  assert.equal(classify({ pointer: {}, fetched: 'failed', now }).state, 'not-connected');
  assert.equal(classify({ now }).state, 'unavailable');
  assert.equal(v({ ...base, expiresAt: new Date(now - 1).toISOString() }), 'unavailable', 'a stale lease is not availability');
  assert.equal(v({ ...base, freeSlots: 0 }), 'busy');
  assert.equal(v({ ...base, accepting: false, reason: 'host-paused' }), 'not-accepting');
  assert.equal(v({ ...base, accepting: false, reason: 'model-not-ready' }), 'not-ready');
  assert.equal(v({ ...base, state: 'draining', accepting: false }), 'draining');
  assert.equal(v({ ...base, protocol: 'other/1' }, { expect: { protocol: NEXUS_PROTOCOL } }), 'incompatible');
  assert.equal(classify({ offer, verified: false, fetched: 'ok', now, pointer: {} }).state, 'error');
});

// One fixture decision per avatar, followed by durable recovery: identity must never become Red.
for (const id of ['red-local', 'thor-local', 'leo-local']) {
  test(`Nexus avatar ${id} survives a durable match resume with the same controller`, async () => {
    const h = new RecordingHarness();
    const { m, saved, binding } = await makeMatch(h, { agentId: id, matchId: `identity-${id}` });
    await untilOpen(m, m.current.count);
    assert.equal(m.snapshot().agent.id, id);
    assert.equal(m.snapshot().agent.avatarId, NEXUS_AGENTS[id].avatarId);
    assert.equal(binding.info.participant.id, NEXUS_AGENTS[id].participant.id, 'each avatar is its own participant (its own model)');
    const record = saved.at(-1), calls = h.calls;
    const recovered = await makeMatch(h, { agentId: id, matchId: `identity-${id}`, recovered: record });
    assert.equal(recovered.m.snapshot().agent.id, id);
    assert.equal(recovered.m.snapshot().agent.avatarId, NEXUS_AGENTS[id].avatarId);
    assert.equal(recovered.m.snapshot().agent.configHash, binding.info.configHash);
    assert.equal(h.calls, calls, 'already committed bot plan must not request another inference');
    m.leave(); recovered.m.leave();
  });
}

test('an avatar whose model host does not answer the owner health check is not offered', async () => {
  const h = new RecordingHarness();
  const st = { ...(await h.status()), participant_models: { 'versus-red': { provider: 'qwen4', model: 'q', digest: 'a' }, 'versus-thor': { provider: 'ornith', model: 'o', digest: 'b' }, 'versus-leo': { provider: 'inkling', model: 'i', digest: 'c' } },
    provider_health: { qwen4: { ok: true }, ornith: { ok: false, error: 'unreachable' }, default: { ok: true } } };
  assert.deepEqual(modelHealthOf(st, 'versus-red'), { ok: true });
  assert.deepEqual(modelHealthOf(st, 'versus-thor'), { ok: false, error: 'unreachable' });
  assert.equal(modelHealthOf(st, 'versus-leo'), null, 'no report for that model: readiness is not decided by health');
  assert.equal(modelHealthOf({ ...st, provider_health: undefined }, 'versus-red'), null, 'an owner without health reports changes nothing');
});

test('each Nexus avatar is its own participant bound to the model its owner reports', async () => {
  const h = new RecordingHarness();
  const st = { ...(await h.status()), participant_models: { 'versus-red': { provider: 'qwen4', model: 'qwen4-35b-a3b-4bit', digest: 'a'.repeat(64) }, 'versus-thor': { provider: 'ornith', model: 'ornith-1.5-35b-a3b-4bit', digest: 'b'.repeat(64) }, 'versus-leo': { provider: 'inkling', model: 'inkling-2-mini-4bit', digest: 'c'.repeat(64) } } };
  const b = Object.fromEntries(['red-local', 'thor-local', 'leo-local'].map((id) => [id, bindAgent(NEXUS_AGENTS[id], st, { plan: 5000, response: 5000 })]));
  assert.deepEqual(Object.values(b).map((x) => x.info.participant.id), ['versus-red', 'versus-thor', 'versus-leo']);
  assert.deepEqual(Object.values(b).map((x) => x.info.model.model), ['qwen4-35b-a3b-4bit', 'ornith-1.5-35b-a3b-4bit', 'inkling-2-mini-4bit']);
  assert.equal(new Set(Object.values(b).map((x) => x.info.configHash)).size, 3, 'a different model is a different agent configuration');
  // an owner that admits none of them binds nothing (never a substitute)
  assert.equal(bindAgent(NEXUS_AGENTS['red-local'], await new FixtureHarness().status(), { plan: 5000, response: 5000 }), null);
});
