import test from 'node:test';
import assert from 'node:assert/strict';
import { DecisionQueue, latencySummary } from '../../src/hapa/nexus/decision-queue.js';
import { NexusMatch } from '../../src/hapa/nexus/host-match.js';
import { bindAgent, NEXUS_AGENTS } from '../../src/hapa/nexus/agent-binding.js';
import { FixtureHarness } from '../../src/hapa/competition/fixture-harness.js';
import { profileById, DEFAULT_PROFILE_ID } from '../../fixtures/hapa/profiles.js';
import { CATALOG } from '../../fixtures/hapa/content.js';
const tick = () => new Promise((r) => setTimeout(r, 0));
async function until(fn) { for (let i = 0; i < 300; i++) { if (fn()) return; await tick(); } assert.fail('condition did not settle'); }
async function match(id, harness, queue, recovered) {
  const b = bindAgent(NEXUS_AGENTS['red-local'], await harness.status(), { plan: 5000, response: 5000 });
  const records = [];
  const m = new NexusMatch({ matchId: id, seed: 3, profile: profileById(DEFAULT_PROFILE_ID), catalog: CATALOG,
    agent: b.agent, agentInfo: b.info, harness, slot: queue, recovered, save: (r) => records.push(structuredClone(r)) });
  return { m, records };
}

test('shared FIFO queue grants one lease, updates positions, and never releases twice', async () => {
  let now = 10; const q = new DecisionQueue({ now: () => now });
  const a = await q.acquire({ key: 'a' });
  const positions = [];
  const b = q.acquire({ key: 'b', onState: (s) => positions.push(['b', s.phase, s.position]) });
  const c = q.acquire({ key: 'c', onState: (s) => positions.push(['c', s.phase, s.position]) });
  assert.deepEqual(q.snapshot(), { running: 1, queued: 2, concurrency: 1, maxWaitMs: 600000 });
  now = 30; a.release(); const lb = await b; a.release();
  assert.equal(lb.queueMs, 20); assert.equal(q.snapshot().running, 1); assert.equal(q.snapshot().queued, 1);
  assert.ok(positions.some(([k, phase, pos]) => k === 'c' && phase === 'queued' && pos === 1));
  now = 50; lb.release(); const lc = await c; assert.equal(lc.queueMs, 40); lc.release(); q.close();
  assert.equal(q.snapshot().running, 0);
});

test('queued cancellation, expiry, full queue and shutdown settle without leaking slots', async () => {
  const q = new DecisionQueue({ maxQueued: 2, maxWaitMs: 30 }); const a = await q.acquire({ key: 'a' });
  const abort = new AbortController(); const b = q.acquire({ key: 'b', signal: abort.signal });
  const expired = assert.rejects(q.acquire({ key: 'c' }), { code: 'queue-timeout' });
  await assert.rejects(q.acquire({ key: 'd' }), { code: 'queue-full' });
  abort.abort(); await assert.rejects(b, { code: 'queue-cancelled' }); await expired;
  const pending = q.acquire({ key: 'e' }); q.close(); await assert.rejects(pending, { code: 'queue-cancelled' });
  a.release(); assert.equal(q.snapshot().running, 0); assert.equal(q.snapshot().queued, 0);
});

test('two real match authorities queue inference instead of capacity fallback; receipt latency survives resume', async () => {
  const q = new DecisionQueue(); const harness = new FixtureHarness({ participants: ['versus-red', 'versus-thor', 'versus-leo'] });
  let active = 0, peak = 0; const releases = [];
  const decide = harness.decide.bind(harness);
  harness.decide = async (...args) => { active++; peak = Math.max(peak, active); await new Promise((r) => releases.push(r)); try { return await decide(...args); } finally { active--; } };
  const a = await match('queue-a', harness, q); const b = await match('queue-b', harness, q);
  await until(() => releases.length === 1 && b.m.decisionState?.phase === 'queued');
  assert.equal(b.m.calls, 0); assert.equal(b.m.decisionState.position, 1);
  assert.ok(b.records.at(-1).queued); assert.equal(b.records.at(-1).inflight, null);
  releases.shift()(); await until(() => releases.length === 1 && a.m.current.ready.B);
  releases.shift()(); await until(() => b.m.current.ready.B);
  assert.equal(peak, 1); assert.equal(a.m.counts().model, 1); assert.equal(b.m.counts().model, 1);
  assert.equal(b.m.counts().fallback, 0);
  assert.ok(b.m.decisions[0].queueMs >= 0); assert.ok(b.m.decisions[0].modelMs >= 0);
  const resumed = await match('queue-b', harness, q, b.records.at(-1));
  assert.deepEqual(resumed.m.telemetry().latency, b.m.telemetry().latency); assert.equal(harness.calls, 2);
  a.m.leave(); b.m.leave(); resumed.m.leave(); q.close();
});

test('leaving a queued game cancels its undispatched inference', async () => {
  const q = new DecisionQueue(); const blocker = await q.acquire({ key: 'blocker' });
  const h = new FixtureHarness({ participants: ['versus-red', 'versus-thor', 'versus-leo'] }); const { m } = await match('cancel-match', h, q);
  assert.equal(q.snapshot().queued, 1); m.leave(); await tick(); blocker.release(); await tick();
  assert.equal(h.calls, 0); assert.equal(m.calls, 0); assert.equal(q.snapshot().queued, 0); q.close();
});

test('a thrown model call frees the worker for the next match and records failure', async () => {
  const q = new DecisionQueue(); const h = new FixtureHarness({ participants: ['versus-red', 'versus-thor', 'versus-leo'] }); const decide = h.decide.bind(h); let n = 0;
  h.decide = (...args) => { if (++n === 1) throw Error('fixture transport failed'); return decide(...args); };
  const a = await match('fail-a', h, q), b = await match('fail-b', h, q);
  await until(() => a.m.current.ready.B && b.m.current.ready.B);
  assert.equal(a.m.decisions[0].outcome, 'model-error'); assert.equal(b.m.counts().model, 1); assert.equal(q.snapshot().running, 0);
  a.m.leave(); b.m.leave(); q.close();
});

test('twice interrupted queued work retains original wait age and dispatches only once', async () => {
  const h = new FixtureHarness({ participants: ['versus-red', 'versus-thor', 'versus-leo'] }); const q = new DecisionQueue(); const block = await q.acquire({ key: 'block' });
  const first = await match('resume-queued', h, q); const rec1 = first.records.at(-1);
  first.m.suspending = true; first.m.leave(); await tick();
  const second = await match('resume-queued', h, q, rec1); const rec2 = second.records.at(-1);
  assert.equal(rec2.queued.queuedAt, rec1.queued.queuedAt);
  second.m.suspending = true; second.m.leave(); await tick();
  const third = await match('resume-queued', h, q, rec2); block.release();
  await until(() => third.m.current.ready.B);
  assert.equal(h.calls, 1); assert.equal(third.m.counts().model, 1); third.m.leave(); q.close();
});

test('latency summary bounds the sample, excludes heuristic-only decisions, preserves unknown old components', () => {
  assert.equal(latencySummary([]).last, null);
  const old = latencySummary([{ requestId: 'old', elapsedMs: 123 }]); assert.equal(old.last.queueMs, null);
  const values = Array.from({ length: 50 }, (_, i) => ({ requestId: String(i), elapsedMs: i, queueMs: 1, modelMs: i - 1 }));
  values.push({ elapsedMs: 99999 });
  const result = latencySummary(values); assert.equal(result.samples, 32); assert.equal(result.last.totalMs, 49); assert.equal(result.p95Ms, 48);
});
