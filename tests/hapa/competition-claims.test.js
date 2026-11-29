/**
 * AI competition assignment 02: structured review claims (N-AI02-01) and the strategy-capsule
 * contestant extension (N-AI02-03). Owner: the labelled FixtureHarness (not a model), offering the
 * proposed review v2 and decision v3 contracts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryJournal } from '../../src/hapa/competition/journal.js';
import { FixtureHarness } from '../../src/hapa/competition/fixture-harness.js';
import { createRun, runSchedule, finalizeMatch, manifestOf, grantReviews, exportMatch } from '../../src/hapa/competition/run.js';
import { reviewState, lessonStates } from '../../src/hapa/competition/trust.js';
import { CompetitionAgent } from '../../src/hapa/competition/agent.js';
import { Budget } from '../../src/hapa/competition/budget.js';
import { replayFromJournal } from '../../src/hapa/competition/coordinator.js';
import { verifyMatch } from '../../src/hapa/competition/verify.js';
import { hashOf } from '../../src/hapa/competition/contract.js';

const MODEL = (rev, capsule) => ({ mode: 'model', participantId: 'versus-competitor', participantRevision: rev, ...(capsule ? { capsule } : {}) });
const make = async (o) => {
  const journal = await new MemoryJournal().open();
  const manifest = await createRun({ journal, harness: o.harness, source: { commit: 'test' }, sourceDigest: 's', profileId: 'hapa_open_10x9_v3_07', agents: o.agents ?? { alpha: MODEL('a'), beta: MODEL('b') }, pairs: o.pairs ?? [['alpha', 'beta']], scenarios: [{ gameSeed: o.seed ?? 3 }],
    limits: { games: 2, ticksPerGame: 10, decisionCalls: 1000, reviewCalls: 8 } });
  return { journal, manifest };
};
const go = (x, h, stop) => runSchedule({ journal: x.journal, harness: h, sourceDigest: 's', stopRequested: stop ?? (() => false), reconcile: { tries: 1, intervalMs: 1 } });

/** Seat A's structured review: one false funding claim, one wrong-side subject, one correct model destination. */
const mixed = (request) => {
  const ev = request.evidence, seat = request.ref.seat, enemy = seat === 'A' ? 'B' : 'A';
  const funding = ev.events.find((e) => e.type === 'supply_loaded' && e.owner === seat && e.by === 'heuristic');
  const dest = ev.your_decisions.find((d) => d.producer === 'model');
  return { strategy: 'advance', outcome: 'cut short by the Tick limit',
    claims: [
      { kind: 'worked', statement: 'I loaded Supply into the Castle', subject: 'Castle', owner: seat, producer: 'model', action: 'load_supply', refs: [funding.ref] },
      { kind: 'decisive', statement: 'my party held the centre', subject: `${enemy}.mount.C3`, owner: seat, producer: 'model', action: 'set_destination', refs: [dest.ref] },
      { kind: 'decisive', statement: 'I chose the forward destination', subject: 'Castle', owner: seat, producer: 'model', action: 'set_destination', refs: [dest.ref] },
    ],
    interpretations: [{ note: 'the forward route probably mattered (not verifiable)', refs: [] }], changes: [],
    axioms: [{ claim: 'fund early', when: 'always', action: 'outside_model_scope', suggested: 'load Supply first', refs: [funding.ref] }], uncertainties: [] };
};

test('N-AI02-01: structured claims are checked against the record — false funding credit and wrong-side subject fail, a correct model destination is supported', async () => {
  const h = new FixtureHarness({ structured: true, reviewer: (r) => (r.ref.seat === 'A' ? mixed(r) : undefined) });
  h.reviewer = (r) => (r.ref.seat === 'A' ? mixed(r) : null);
  const real = h.review.bind(h);
  h.review = async (request) => { if (request.ref.seat === 'B') { const save = h.reviewer; h.reviewer = null; try { return await real(request); } finally { h.reviewer = save; } } return real(request); };
  const x = await make({ harness: h });
  await go(x, h);
  const m1 = x.manifest.schedule[0].matchId;
  assert.equal(h.lastReviewRequest.schema, 'hapa.versus.game-review-request/v2');
  const a = reviewState(x.journal.all(), m1, 'A').latest, b = reviewState(x.journal.all(), m1, 'B').latest;
  assert.equal(a.check.revision, 'claims-check/1');
  const [funding, wrongSide, good] = a.check.claims;
  assert.equal(funding.ok, false); assert.deepEqual(funding.supported, []); assert.equal(funding.contradicted.length, 1, 'the record shows that funding as heuristic');
  assert.equal(wrongSide.ok, false);
  assert.ok(a.check.flags.some((f) => f.category === 'ownership' && f.claim === 1));
  assert.equal(good.ok, true); assert.equal(good.supported.length, 1, 'a correct model-chosen destination is supported');
  assert.equal(a.acceptance, 'flagged');
  assert.equal(a.check.interpretations, 1, 'interpretation is kept, not validated as fact');
  assert.equal(b.acceptance, 'accepted', JSON.stringify(b.check.flags));
  // citations still resolve to their moments
  const ex = exportMatch(x.journal.all(), m1);
  const r = ex.reviews.A.at(-1);
  assert.ok(r.review.claims.every((c) => c.refs.every((ref) => r.index[ref]?.tick != null)));
  // lessons: the flagged review's are quarantined; the accepted one's in-scope axiom is an eligible hypothesis
  const ls = lessonStates(x.journal.all(), m1);
  assert.ok(ls.filter((l) => l.seat === 'A').every((l) => l.eligibility === 'quarantined'));
  const bl = ls.filter((l) => l.seat === 'B');
  assert.ok(bl.length && bl.every((l) => l.eligibility === 'eligible-hypothesis' && l.action_kind === 'set_destination' && l.status === 'hypothesis'));
  assert.ok(verifyMatch(replayFromJournal(x.journal.all(), m1)).ok);
});

test('N-AI02-01: an accepted review whose axiom is outside the model scope yields a quarantined lesson; earlier lessons keep their eligibility', async () => {
  const h = new FixtureHarness({ structured: true });
  const x = await make({ harness: h });
  await go(x, h);
  const m = manifestOf(x.journal), match = m.schedule[0];
  const before = lessonStates(x.journal.all(), match.matchId).map((l) => [l.lessonId, l.eligibility]);
  const out = (request) => { const r = h.lastReviewRequest = request; const own = r.evidence.your_decisions.find((d) => d.producer === 'model'); return { strategy: 's', outcome: 'o', claims: [{ kind: 'decisive', statement: 'I chose a destination', subject: 'a party', owner: r.ref.seat, producer: 'model', action: 'set_destination', refs: [own.ref] }], interpretations: [], changes: [], axioms: [{ claim: 'cards win', when: 'always', action: 'outside_model_scope', suggested: 'play more cards', refs: [own.ref] }], uncertainties: [] }; };
  await grantReviews(x.journal, 1, 'test');
  const agents = Object.fromEntries(Object.entries(m.agents).map(([k, a]) => [k, new CompetitionAgent({ key: k, instanceId: a.instanceId, mode: a.mode, participantId: a.participantId, participantRevision: a.participantRevision, caps: m.owner.capabilities, deadlines: m.deadlines })]));
  await finalizeMatch({ journal: x.journal, manifest: m, match, agents, harness: new FixtureHarness({ structured: true, reviewer: out }), budget: Budget.fromJournal(m.limits, x.journal.all()), retrySeat: 'A' });
  const st = reviewState(x.journal.all(), match.matchId, 'A');
  assert.equal(st.latest.acceptance, 'accepted');
  const fresh = lessonStates(x.journal.all(), match.matchId).filter((l) => l.source.reviewId === st.latest.reviewId);
  assert.deepEqual(fresh.map((l) => l.eligibility), ['quarantined']); assert.match(fresh[0].eligibilityReason, /outside the contestant's action scope/);
  assert.deepEqual(lessonStates(x.journal.all(), match.matchId).filter((l) => before.some(([id]) => id === l.lessonId)).map((l) => [l.lessonId, l.eligibility]), before, 'no earlier lesson changed eligibility');
});

test('N-AI02-03: a strategy capsule is a distinct, owner-approved contestant revision; an unapproved capsule never starts', async () => {
  const capsule = { id: 'queen-advance', revision: '1', text: 'Hypothesis: prioritize the Queen\'s advance toward the enemy Capital.', lessonId: 'lesson-x' };
  await assert.rejects(make({ harness: new FixtureHarness({ capsules: [] }), agents: { control: MODEL('control-1'), capsule: MODEL('capsule-1', capsule) }, pairs: [['capsule', 'control']] }), /not on the owner's approved list/);
  await assert.rejects(make({ harness: new FixtureHarness(), agents: { capsule: MODEL('capsule-1', capsule), control: MODEL('control-1') }, pairs: [['capsule', 'control']] }), /offers no capsule decision/);
  const h = new FixtureHarness({ capsules: [hashOf(capsule.text)] });
  const x = await make({ harness: h, agents: { control: MODEL('control-1'), capsule: MODEL('capsule-1', capsule), baseline: { mode: 'heuristic', participantId: 'heuristic-baseline', participantRevision: 'h' } }, pairs: [['capsule', 'baseline']] });
  const ag = x.manifest.agents;
  assert.notEqual(ag.capsule.configHash, ag.control.configHash);
  assert.equal(ag.capsule.config.extension, 'strategy-capsule/1'); assert.equal(ag.capsule.config.capsule.hash, hashOf(capsule.text));
  assert.equal(ag.control.config.capsule, undefined);
  await go(x, h, () => x.journal.all().filter((r) => r.type === 'tick_resolved').length >= 6);
  const settled = x.journal.all().filter((r) => r.type === 'decision_settled');
  assert.ok(settled.length && settled.every((r) => r.result.request.schema === 'hapa.versus.decision-request/v3' && r.receipt.capsule.hash === hashOf(capsule.text)));
  assert.ok(x.journal.all().filter((r) => r.type === 'decision_admitted' && r.producer === 'model').every((d) => d.explanation.kind === 'declared'));
});
