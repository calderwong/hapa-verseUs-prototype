/**
 * AI competition review 03 (issue #11): the deterministic experiment verdict (VAI-03-A), truth labels
 * for reviewer statements (VAI-03-B) and the inspector's data (VAI-03-C). Owner: the labelled
 * FixtureHarness (not a model), plus the published, frozen journal of the queen-advance experiment.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { MemoryJournal } from '../../src/hapa/competition/journal.js';
import { FixtureHarness } from '../../src/hapa/competition/fixture-harness.js';
import { createRun, runSchedule, exportMatch } from '../../src/hapa/competition/run.js';
import { checkStructured, lessonStates, reviewState } from '../../src/hapa/competition/trust.js';
import { truthLabels, segments, MEANING } from '../../src/hapa/competition/truth.js';
import { measureExperiment, interpretExperiment, recordInterpretation, interpretationsOf, VERDICT_REVISION } from '../../src/hapa/competition/experiment.js';
import { planFor } from '../../src/hapa/competition/plans.js';
import { hashOf } from '../../src/hapa/competition/contract.js';

const REPO = new URL('../../', import.meta.url).pathname;
const PLAN = JSON.parse(readFileSync(new URL('../../tools/hapa/experiments/queen-advance-plan.v1.json', import.meta.url), 'utf8'));
const FROZEN = new URL('../../docs/reviews/evidence/2026-11-28/ai-competition-experiment/experiment/journal-records.ndjson.gz', import.meta.url);

// ---- VAI-03-A: the verdict follows the frozen rule exactly --------------------------------------

/** A synthetic measurement: mechanism counts and four cells per arm. */
const ms = ({ c, t, cw, tw }) => {
  const arm = (num, den, outs) => ({ games: 4, wins: outs.filter((o) => o === 'win').length, losses: outs.filter((o) => o === 'loss').length, unfinished: outs.filter((o) => o === 'unfinished').length, mechanism: { numerator: num, denominator: den, held: 0 } });
  const games = [];
  for (const [k, outs] of [['control', cw], ['capsule', tw]]) outs.forEach((o, i) => games.push({ matchId: `${k}-${i}`, seed: [7, 7, 8, 8][i], armSeat: ['A', 'B', 'A', 'B'][i], arm: k, outcome: o, ticks: 20 }));
  return { runId: PLAN.runId, games, perArm: { control: arm(c[0], c[1], cw), capsule: arm(t[0], t[1], tw) }, resources: {}, completeness: { scheduled: 8, played: 8, rulesTerminal: 8, unfinished: 0 } };
};

test('VAI-03-A: H1 fails while H2 counts look positive — H2 is not interpreted, and the counts stay descriptive', () => {
  const v = interpretExperiment(PLAN, ms({ c: [10, 40], t: [12, 40], cw: ['loss', 'loss', 'loss', 'win'], tw: ['win', 'win', 'win', 'loss'] }));
  assert.equal(v.revision, VERDICT_REVISION);
  assert.equal(v.h1.result, 'failed');
  assert.equal(v.h2.result, null, 'no H2 verdict when the manipulation check fails');
  assert.match(v.h2.status, /^not evaluated/);
  assert.deepEqual([v.h2.descriptive.treatmentWins, v.h2.descriptive.controlWins], [3, 1]);
  assert.ok(v.statements.some((s) => /not evidence that the underlying strategy is wrong/.test(s)), 'an instruction that misses its target is not a disproof of the strategy');
  assert.ok(!v.statements.some((s) => /supported|falsified/i.test(s)));
});

test('VAI-03-A: H1 passes and H2 ties — not supported; H1 passes and H2 is better — supported', () => {
  const tied = interpretExperiment(PLAN, ms({ c: [10, 40], t: [30, 40], cw: ['win', 'loss', 'loss', 'loss'], tw: ['win', 'loss', 'loss', 'loss'] }));
  assert.equal(tied.h1.result, 'passed'); assert.equal(tied.h2.status, 'evaluated'); assert.equal(tied.h2.result, 'not supported');
  const better = interpretExperiment(PLAN, ms({ c: [10, 40], t: [30, 40], cw: ['win', 'loss', 'loss', 'loss'], tw: ['win', 'win', 'loss', 'loss'] }));
  assert.equal(better.h2.result, 'supported');
  // exactly at the threshold passes (>= +20 points)
  assert.equal(interpretExperiment(PLAN, ms({ c: [8, 40], t: [16, 40], cw: ['win', 'loss', 'loss', 'loss'], tw: ['win', 'loss', 'loss', 'loss'] })).h1.result, 'passed');
  assert.equal(interpretExperiment(PLAN, ms({ c: [0, 0], t: [3, 10], cw: ['win', 'loss', 'loss', 'loss'], tw: ['win', 'loss', 'loss', 'loss'] })).h1.result, 'not evaluable (no opportunities)');
});

test('VAI-03-A: the frozen queen-advance journal yields H1 failed 5/34 vs 16/40, H2 not evaluated, 1–1 descriptively, 4 of 8 censored', () => {
  const recs = gunzipSync(readFileSync(FROZEN)).toString().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const found = planFor(REPO, PLAN.runId);
  assert.ok(found.registration.matches, 'the Markdown pre-registration still hashes to the pinned sha256');
  const m = measureExperiment(recs, PLAN), v = interpretExperiment(PLAN, m);
  assert.deepEqual([v.h1.treatment.numerator, v.h1.treatment.denominator, v.h1.control.numerator, v.h1.control.denominator], [5, 34, 16, 40]);
  assert.equal(v.h1.result, 'failed'); assert.equal(v.h2.result, null);
  assert.deepEqual([v.h2.descriptive.controlWins, v.h2.descriptive.treatmentWins], [1, 1]);
  assert.deepEqual([v.completeness.rulesTerminal, v.completeness.unfinished, v.completeness.censored], [4, 4, 4]);
  const cell = (seed, seat) => v.cells.find((c) => c.seed === seed && c.seat === seat);
  assert.deepEqual([cell(7, 'A').control.outcome, cell(7, 'A').treatment.outcome], ['win', 'win']);
  assert.deepEqual([cell(7, 'B').control.outcome, cell(7, 'B').treatment.outcome], ['loss', 'unfinished']);
  assert.deepEqual([cell(8, 'A').control.outcome, cell(8, 'A').treatment.outcome], ['unfinished', 'unfinished']);
  assert.deepEqual([cell(8, 'B').control.outcome, cell(8, 'B').treatment.outcome], ['loss', 'unfinished']);
  assert.ok(m.games.every((g) => g.outcome !== 'draw'), 'a Tick-limit stop is unfinished, never a draw');
  assert.equal(m.resources.decisionCalls, 203); assert.equal(m.resources.reviewCalls, 8);
  assert.equal(hashOf(interpretExperiment(PLAN, measureExperiment(recs, PLAN))), hashOf(v), 'deterministic');
});

const MODEL = (rev, capsule) => ({ mode: 'model', participantId: 'versus-competitor', participantRevision: rev, ...(capsule ? { capsule } : {}) });
async function fixtureExperiment(reviewer) {
  const capsule = { id: 'queen-advance', revision: '1', text: 'Hypothesis: prioritize the Queen\'s advance toward the enemy Capital.', lessonId: 'lesson-x' };
  const h = new FixtureHarness({ structured: true, capsules: [hashOf(capsule.text)], ...(reviewer ? { reviewer } : {}) });
  const journal = await new MemoryJournal().open();
  const manifest = await createRun({ journal, harness: h, source: { commit: 'test' }, sourceDigest: 's', profileId: 'hapa_open_10x9_v3_07',
    agents: { control: MODEL('control-1'), capsule: MODEL('capsule-1', capsule), baseline: { mode: 'heuristic', participantId: 'heuristic-baseline', participantRevision: 'h' } },
    pairs: [['control', 'baseline'], ['capsule', 'baseline']], scenarios: [{ gameSeed: 3 }], limits: { games: 4, ticksPerGame: 6, decisionCalls: 1000, reviewCalls: 8 } });
  await runSchedule({ journal, harness: h, sourceDigest: 's', reconcile: { tries: 1, intervalMs: 1 } });
  return { journal, manifest, plan: { ...PLAN, runId: manifest.runId, cells: { seeds: [3], seats: ['A', 'B'], tickLimit: 6 } } };
}

test('VAI-03-A: the interpretation is one append-only record behind the integrity gate (idempotent; a stale pin or a fault refuses)', async () => {
  const x = await fixtureExperiment();
  const before = x.journal.all().map((r) => hashOf(r));
  await assert.rejects(recordInterpretation(x.journal, x.plan, { sha256: 'x', matches: false }), /does not match the hash pinned/);
  const one = await recordInterpretation(x.journal, x.plan, { sha256: PLAN.registration.sha256, matches: true });
  assert.equal(one.appended, true); assert.equal(one.record.type, 'experiment_interpreted');
  assert.equal(one.record.verdictHash, hashOf(one.verdict)); assert.equal(one.record.planHash, hashOf(x.plan));
  assert.deepEqual(x.journal.all().slice(0, before.length).map((r) => hashOf(r)), before, 'nothing before it changed');
  const again = await recordInterpretation(x.journal, x.plan, { sha256: PLAN.registration.sha256, matches: true });
  assert.equal(again.appended, false); assert.equal(interpretationsOf(x.journal.all()).length, 1);
  // the record does not disturb the run's own projections
  assert.ok(exportMatch(x.journal.all(), x.manifest.schedule[0].matchId).verification.ok);
  await assert.rejects(recordInterpretation(x.journal, { ...x.plan, runId: 'run-other' }, { sha256: 'y', matches: true }), /not this run/);
  x.journal.cache[3] = { ...x.journal.cache[3], at: 'tampered' };
  await assert.rejects(recordInterpretation(x.journal, x.plan, { sha256: PLAN.registration.sha256, matches: true }), /quarantined/);
});

test('VAI-03-C: the measurement links every cell to its match, mechanism decisions and model/heuristic coverage', async () => {
  const x = await fixtureExperiment();
  const m = measureExperiment(x.journal.all(), x.plan);
  assert.equal(m.games.length, 4);
  for (const g of m.games) {
    assert.ok(x.manifest.schedule.some((s) => s.matchId === g.matchId));
    assert.ok(['win', 'loss', 'unfinished', 'draw'].includes(g.outcome));
    if (g.outcome === 'unfinished') assert.match(g.censored, /Tick limit 6/);
    assert.ok(g.coverage.modelDecisions + g.coverage.heuristicDecisions > 0);
    const ids = new Set(exportMatch(x.journal.all(), g.matchId).decisions.map((d) => d.decisionId));
    assert.ok(g.mechanism.decisions.every((d) => ids.has(d.decisionId)), 'mechanism decisions are real recorded decisions');
  }
  assert.ok(Number.isFinite(m.resources.elapsedMs)); assert.equal(m.completeness.played, 4);
});

// ---- VAI-03-B: a correct action citation does not verify an unrelated statement -----------------

test('VAI-03-B: a correctly cited action followed by an unrelated causal claim — the fields pass, the statement is not shown as verified', () => {
  const lookup = (ref) => ({ 'D-T4-A': { kind: 'decision', tick: 4, producer: 'model', owner: 'A', action: 'plan' } })[ref] ?? null;
  const review = { strategy: 's', outcome: 'o', interpretations: [{ note: 'the Queen push probably decided the game', refs: [] }], changes: [{ change: 'I would have held the Castle', assumption: 'a', action: 'hold', refs: [] }],
    axioms: [{ claim: 'advance the Queen', when: 'lane open', action: 'set_destination', suggested: 'forward', refs: ['D-T4-A'] }], uncertainties: [],
    claims: [{ kind: 'decisive', statement: 'I moved the Queen to R3C5, which forced the enemy Commander to retreat, but the enemy Queen was not defeated', subject: 'Queen', owner: 'A', producer: 'model', action: 'set_destination', refs: ['D-T4-A'] }] };
  const check = checkStructured(review, { seat: 'A', lookup, outcome: { result: 'win', winner: 'A' } });
  assert.equal(check.claims[0].ok, true, 'the structured action check passes'); assert.equal(check.acceptance, 'accepted');
  const t = truthLabels(review, check, check.acceptance);
  const c = t.claims[0];
  assert.equal(c.fields, 'fields supported by record');
  assert.equal(c.fact.label, 'verified action fact'); assert.equal(c.fact.text, "A's Queen: set destination by model", 'the verified fact is rendered from the fields, never the prose');
  assert.deepEqual(c.statement.map((s) => s.label), ['action wording', 'interpretation', 'unverified aside']);
  assert.ok(c.statement.every((s) => s.label !== 'verified action fact'), 'no statement prose is labelled verified');
  assert.equal(t.interpretations[0].label, 'interpretation'); assert.equal(t.changes[0].label, 'counterfactual');
  assert.match(t.axioms[0].label, /eligible for testing, not endorsed/);
  assert.equal(t.meaning, MEANING.accepted);
  assert.deepEqual(segments('The Queen at R2C5 moved to R1C5 to attack the enemy Commander, but the Commander died and the match ended in a loss for B'),
    ['The Queen at R2C5 moved to R1C5', 'to attack the enemy Commander', 'but the Commander died', 'and the match ended in a loss for B']);
});

test('VAI-03-B: exports carry derived truth labels; recorded reviews, acceptance and lesson eligibility are unchanged', async () => {
  const reviewer = (r) => { const own = r.evidence.your_decisions.find((d) => d.producer === 'model'); if (!own) return null;
    return { strategy: 's', outcome: 'o', claims: [{ kind: 'decisive', statement: 'I chose a forward destination, because the enemy Capital was undefended', subject: 'a party', owner: r.ref.seat, producer: 'model', action: 'set_destination', refs: [own.ref] }],
      interpretations: [], changes: [], axioms: [{ claim: 'push forward', when: 'lane open', action: 'set_destination', suggested: 'forward', refs: [own.ref] }], uncertainties: [] }; };
  const x = await fixtureExperiment(reviewer);
  const mid = x.manifest.schedule[0].matchId, seat = x.manifest.schedule[0].seats.A === 'control' ? 'A' : 'B';
  const recBefore = x.journal.all().filter((r) => r.type === 'review_settled').map((r) => hashOf(r));
  const lessonsBefore = lessonStates(x.journal.all(), mid).map((l) => [l.lessonId, l.eligibility]);
  const ex = exportMatch(x.journal.all(), mid);
  const st = reviewState(x.journal.all(), mid, seat);
  const t = ex.truth[seat].at(-1);
  assert.equal(t.revision, 'truth-labels/1'); assert.equal(t.reviewId, st.latest.reviewId);
  assert.equal(st.latest.acceptance, 'accepted');
  assert.deepEqual(t.claims[0].statement.map((s) => s.label), ['action wording', 'interpretation']);
  assert.equal(t.counts.verifiedActionFacts, 1); assert.equal(t.counts.interpretations, 1);
  assert.deepEqual(x.journal.all().filter((r) => r.type === 'review_settled').map((r) => hashOf(r)), recBefore, 'no review record changed');
  assert.deepEqual(lessonStates(x.journal.all(), mid).map((l) => [l.lessonId, l.eligibility]), lessonsBefore, 'no lesson promoted or re-judged');
  assert.ok(!x.journal.all().some((r) => r.type === 'truth_labels'), 'labels are derived, not stored');
});
