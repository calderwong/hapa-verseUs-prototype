/**
 * AI competition workflow (Addendum 13 / issue #9): the presentation-free coordinator over the
 * shared rules, the append-only journal, budgets and reservations, recovery, and the four
 * artifacts. The inference owner here is the labelled FixtureHarness (a deterministic chooser, not a
 * model): these tests prove the pipeline's contracts, not model play.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MemoryJournal, HypercoreJournal } from '../../src/hapa/competition/journal.js';
import { FixtureHarness } from '../../src/hapa/competition/fixture-harness.js';
import { createRun, runSchedule, status, exportMatch } from '../../src/hapa/competition/run.js';
import { replayFromJournal } from '../../src/hapa/competition/coordinator.js';
import { verifyReplay } from '../../src/hapa/rules/session.js';
import { hashOf } from '../../src/hapa/competition/contract.js';

const AGENTS = { alpha: { mode: 'model', participantId: 'versus-competitor', participantRevision: 'alpha-1' }, beta: { mode: 'model', participantId: 'versus-competitor', participantRevision: 'beta-1' } };
const LIMITS = { games: 2, ticksPerGame: 80, decisionCalls: 1000, reviewCalls: 4 };
const make = async (o = {}) => {
  const journal = await new MemoryJournal().open(), harness = o.harness ?? new FixtureHarness();
  const manifest = await createRun({ journal, harness, source: { commit: 'test' }, profileId: 'hapa_open_10x9_v3_07', agents: o.agents ?? AGENTS, pairs: [['alpha', 'beta']], scenarios: [{ gameSeed: o.seed ?? 3 }], limits: { ...LIMITS, ...(o.limits ?? {}) } });
  return { journal, harness, manifest };
};
/** A journal that lost everything after record `k` (a crash between two appends). */
const truncated = async (journal, k) => { const j = await new MemoryJournal().open(); j.cache = journal.all().slice(0, k); j.head = hashOf(j.cache.at(-1)); return j; };

test('HF13: a same-scenario seat-swapped pair produces all four artifacts; the replay verifies without any controller', async () => {
  const { journal, harness, manifest } = await make();
  const st = await runSchedule({ journal, harness });
  assert.equal(journal.checkChain(), null, 'the hash chain is intact');
  const [m1, m2] = manifest.schedule;
  assert.equal(m1.pairId, m2.pairId); assert.deepEqual(m1.scenario, m2.scenario);
  assert.deepEqual([m1.seats, m2.seats], [{ A: 'alpha', B: 'beta' }, { A: 'beta', B: 'alpha' }], 'contestants swap seats; the scenario is the same');
  assert.equal(new Set([manifest.runId, m1.matchId, m2.matchId, m1.pairId]).size, 4, 'unique run/match/pair identities');
  assert.ok(!m1.matchId.includes('seed'), 'match identity is independent of the seed');
  for (const m of st.matches) assert.deepEqual([m.artifacts.replay, m.artifacts.stats, m.artifacts.reviewA, m.artifacts.reviewB], ['verified (terminal)', 'projected', 'accepted', 'accepted']);
  // the replay is the existing wire shape and the ordinary verifier recomputes it with no owner at all
  const replay = replayFromJournal(journal.all(), m1.matchId);
  assert.deepEqual(Object.keys(replay.ticks[0]).sort(), ['choices', 'fingerprint', 'plans', 'tick']);
  const v = verifyReplay(JSON.parse(JSON.stringify(replay)));
  assert.ok(v.ok); assert.equal(v.finalFingerprint, replay.finalFingerprint); assert.deepEqual(v.outcome, replay.outcome);
  // decisions: model, heuristic and forced producers are distinct; commands keep their producer
  const ex = exportMatch(journal.all(), m1.matchId);
  const model = ex.decisions.find((d) => d.producer === 'model');
  assert.equal(model.explanation.kind, 'declared');
  assert.ok(model.explanation.choices.every((c) => c.why && c.subject && c.chosen));
  assert.ok(model.commandProducers.some((c) => c.producer === 'model') && model.commandProducers.some((c) => c.producer === 'heuristic'), 'a model plan still has heuristic funding commands, attributed as such');
  assert.ok(ex.decisions.filter((d) => d.producer === 'heuristic').every((d) => d.explanation.kind === 'none'), 'no invented rationale for heuristic decisions');
  // statistics come from events and receipts; experiments stay out of human standings
  assert.equal(ex.stats.result.winner, ex.verification.outcome.winner);
  assert.ok(ex.stats.agent.A.tokens.input > 0);
  assert.match(st.summary.note, /not human or online standings/);
  // two independent reviews: each pack is its own seat's, every citation resolves, lessons are hypotheses
  const [ra, rb] = [ex.reviews.A.at(-1), ex.reviews.B.at(-1)];
  assert.equal(ra.evidence.seat, 'A'); assert.equal(rb.evidence.seat, 'B');
  assert.ok(ra.evidence.your_decisions.every((d) => /^D-T\d+-A(-|$)/.test(d.ref)), 'A\'s pack holds only A\'s decisions');
  assert.notEqual(ra.evidenceHash, rb.evidenceHash);
  assert.deepEqual([ra.acceptance, rb.acceptance], ['accepted', 'accepted']);
  assert.ok(ex.lessons.length && ex.lessons.every((l) => l.status === 'hypothesis' && l.eligibility === 'eligible-hypothesis' && l.supporting_refs.every((r) => r.tick)));
});

test('HF13-02: rejected or unavailable proposals play the stored fallback, attributed; the attempt is kept, not attached', async () => {
  const { journal, harness } = await make({ harness: new FixtureHarness({ faults: { 1: 'invalid', 2: 'unavailable' } }) });
  await runSchedule({ journal, harness, stopRequested: () => journal.all().filter((r) => r.type === 'tick_resolved').length >= 12 });
  const ds = journal.all().filter((r) => r.type === 'decision_admitted' && r.execution);
  const [first, second] = ds;
  assert.equal(first.producer, 'heuristic-fallback'); assert.equal(first.outcome, 'rejected-invalid_output');
  assert.equal(second.producer, 'heuristic-fallback'); assert.equal(second.outcome, 'unavailable-fallback');
  for (const d of [first, second]) { assert.equal(d.explanation.kind, 'none'); assert.ok(d.commandProducers.every((c) => c.producer === 'heuristic')); }
});

test('design §8: an unknown call keeps its reservation and the single slot until the owner reports it released', async () => {
  const harness = new FixtureHarness({ faults: { 1: 'unknown' } });
  harness.active = 1; // the owner still reports the request active
  let polls = 0; const real = harness.status.bind(harness); harness.status = async () => { if (++polls > 2) harness.active = 0; return real(); };
  const { journal } = await make({ harness });
  await runSchedule({ journal, harness, stopRequested: () => journal.all().filter((r) => r.type === 'tick_resolved').length >= 6 });
  const settled = journal.all().find((r) => r.type === 'decision_settled');
  assert.equal(settled.ledger, 'unknown');
  const rec = journal.all().find((r) => r.type === 'call_reconciled');
  assert.ok(rec, 'reconciled only after the owner reported no active request');
  assert.match(rec.note, /not proven/);
  // the first decision played the fallback; nothing was re-issued for it
  const first = journal.all().find((r) => r.type === 'decision_admitted' && r.decisionId === settled.decisionId);
  assert.equal(first.producer, 'heuristic-fallback');
  assert.equal(journal.all().filter((r) => r.type === 'decision_intent' && r.decisionId === settled.decisionId).length, 1);
}, { timeout: 30000 });

test('C13-03: a crash after dispatch reopens without re-inference; admitted decisions are reused and the result is unchanged', async () => {
  const ref = await make();
  await runSchedule({ journal: ref.journal, harness: ref.harness, stopRequested: () => ref.journal.all().some((r) => r.type === 'match_terminated') });
  const all = ref.journal.all();
  const m1 = ref.manifest.schedule[0].matchId;
  // cut right after the 5th dispatch intent (its reply was never recorded)
  const intents = all.filter((r) => r.type === 'decision_intent');
  const cut = intents[4].seq + 1;
  const journal = await truncated(ref.journal, cut);
  const harness = new FixtureHarness();
  await runSchedule({ journal, harness, stopRequested: () => journal.all().filter((r) => r.type === 'match_terminated').length >= 1 });
  const interrupted = journal.all().find((r) => r.type === 'decision_admitted' && r.decisionId === intents[4].decisionId);
  assert.equal(interrupted.producer, 'interrupted-fallback');
  assert.ok(journal.all().some((r) => r.type === 'call_reconciled' && r.ticket === intents[4].decisionId), 'the interrupted call was reconciled with the owner before its slot was released');
  assert.ok(!journal.all().some((r) => r.type === 'decision_admitted' && r.producer === 'inference-held'), 'later decisions were not starved by a stale reservation');
  assert.equal(harness.log.filter((c) => c.tick < intents[4].tick).length, 0, 'no earlier decision was asked again');
  assert.equal(journal.all().filter((r) => r.type === 'decision_intent' && r.decisionId === intents[4].decisionId).length, 1, 'the unknown request was not re-issued');
  assert.ok(journal.all().some((r) => r.type === 'match_opened' && r.epoch === 2), 'a reopened match has a new epoch');
  const replay = replayFromJournal(journal.all(), m1);
  assert.ok(verifyReplay(JSON.parse(JSON.stringify(replay))).ok);
});

test('capabilities are negotiated, never substituted: no review operation → reviews unavailable; an unadmitted identity is refused', async () => {
  const { journal, harness } = await make({ harness: new FixtureHarness({ review: false }) });
  const st = await runSchedule({ journal, harness, stopRequested: () => journal.all().some((r) => r.type === 'review_settled' && r.seat === 'B') });
  assert.equal(st.matches[0].artifacts.reviewA, 'unavailable');
  assert.equal(st.matches[0].artifacts.replay, 'verified (terminal)', 'a missing review never erases the verified game');
  await assert.rejects(make({ harness: new FixtureHarness({ participants: ['red-reaper'] }) }), /does not admit participant "versus-competitor"/);
  // a v1-only owner: remark-only notes, with the missing per-choice reasons stated
  const v1 = await make({ harness: new FixtureHarness({ explained: false }) });
  await runSchedule({ journal: v1.journal, harness: v1.harness, stopRequested: () => v1.journal.all().filter((r) => r.type === 'tick_resolved').length >= 4 });
  const d = v1.journal.all().find((r) => r.type === 'decision_admitted' && r.producer === 'model');
  assert.equal(d.explanation.kind, 'remark-only'); assert.match(d.explanation.missing, /per-choice reasons/);
});

test('budgets: both post-mortems are reserved before a match starts; a heuristic baseline has no reviewer', async () => {
  const short = await make({ limits: { reviewCalls: 3 } });
  const st = await runSchedule({ journal: short.journal, harness: short.harness, stopRequested: () => false });
  assert.equal(short.journal.all().filter((r) => r.type === 'match_admitted').length, 1, 'only one match could reserve two reviews');
  assert.match(short.journal.all().find((r) => r.type === 'match_not_admitted').reason, /reserve both post-mortems/);
  assert.equal(st.summary.started, 1); assert.equal(st.summary.scheduled, 2);
  const base = await make({ agents: { alpha: { mode: 'heuristic', participantId: 'heuristic-baseline', participantRevision: 'h' }, beta: { mode: 'heuristic', participantId: 'heuristic-baseline', participantRevision: 'h' } } });
  const s2 = await runSchedule({ journal: base.journal, harness: base.harness });
  assert.equal(s2.matches[0].artifacts.reviewA, 'not-applicable');
  assert.equal(base.harness.calls, 0, 'heuristic contestants never call the owner');
});

test('the Hypercore journal is durable: reopened records and chain are identical', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hapa-comp-'));
  try {
    const j = await new HypercoreJournal(dir).open();
    await j.append('run_created', { runId: 'r', manifest: { x: 1 } }); await j.append('note', { n: 2 });
    const before = JSON.stringify(j.all()); await j.close();
    const k = await new HypercoreJournal(dir).open();
    assert.equal(JSON.stringify(k.all()), before); assert.equal(k.checkChain(), null);
    await k.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
