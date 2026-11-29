/**
 * AI competition integrity pass (review 01 / assignment 01, AI-R01…R06): trustworthy reviews and
 * lessons, explicit review retries, frozen behavior, reservation and resource ceilings, the
 * start/stop race, and journal integrity. The owner is the labelled FixtureHarness (not a model).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { MemoryJournal, HypercoreJournal, integrityOf } from '../../src/hapa/competition/journal.js';
import { FixtureHarness } from '../../src/hapa/competition/fixture-harness.js';
import { createRun, runSchedule, status, exportMatch, finalizeMatch, auditRun, grantReviews, manifestOf } from '../../src/hapa/competition/run.js';
import { replayFromJournal } from '../../src/hapa/competition/coordinator.js';
import { verifyMatch } from '../../src/hapa/competition/verify.js';
import { reviewState, lessonStates } from '../../src/hapa/competition/trust.js';
import { CompetitionAgent } from '../../src/hapa/competition/agent.js';
import { Budget } from '../../src/hapa/competition/budget.js';
import { requestStart, requestStop } from '../../src/hapa/competition/control.js';
import { competitionApi } from '../../src/hapa/host/competition-api.js';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { hashOf } from '../../src/hapa/competition/contract.js';

const REPO = new URL('../..', import.meta.url).pathname;
const AGENTS = { alpha: { mode: 'model', participantId: 'versus-competitor', participantRevision: 'alpha-1' }, beta: { mode: 'model', participantId: 'versus-competitor', participantRevision: 'beta-1' } };
const make = async (o = {}) => {
  const journal = await new MemoryJournal().open(), harness = o.harness ?? new FixtureHarness(o.fixture ?? {});
  const manifest = await createRun({ journal, harness, source: { commit: 'test' }, sourceDigest: o.sourceDigest ?? 'src-1', profileId: 'hapa_open_10x9_v3_07', agents: AGENTS, pairs: [['alpha', 'beta']], scenarios: [{ gameSeed: 3 }],
    limits: { games: 2, ticksPerGame: 10, decisionCalls: 1000, reviewCalls: 4, ...(o.limits ?? {}) } });
  return { journal, harness, manifest };
};
const run = (x, o = {}) => runSchedule({ journal: x.journal, harness: o.harness ?? x.harness, sourceDigest: o.sourceDigest ?? 'src-1', stopRequested: o.stop ?? (() => false), reconcile: { tries: 1, intervalMs: 1 } });
const agentsOf = (m) => Object.fromEntries(Object.entries(m.agents).map(([k, a]) => [k, new CompetitionAgent({ key: k, instanceId: a.instanceId, mode: a.mode, participantId: a.participantId, participantRevision: a.participantRevision, caps: m.owner?.capabilities ?? null, deadlines: m.deadlines })]));
const gameRecords = (j, mid) => j.all().filter((r) => r.matchId === mid && ['decision_intent', 'decision_settled', 'decision_admitted', 'tick_resolved', 'match_terminated', 'replay_verified', 'stats_projected'].includes(r.type)).map((r) => hashOf(r));

/** A reviewer whose seat-A review falsely credits itself with a heuristic funding action and an enemy party; seat B's is clean. */
const lyingA = (request) => {
  const ev = request.evidence, seat = request.ref.seat;
  const funding = ev.events.find((e) => e.type === 'supply_loaded' && e.owner === seat && e.by === 'heuristic');
  const enemy = seat === 'A' ? 'B' : 'A';
  const ownModel = ev.your_decisions.find((d) => d.producer === 'model');
  const base = { strategy: 'advance on the lanes', outcome: 'the game was cut short by the Tick limit', failed: [], expectation_gaps: [], uncertainties: ['one short game'] };
  if (seat === 'A') return { ...base, decisive_moments: [{ ref: funding.ref, note: `I chose to load Supply into the Castle; that model-chosen funding decided the game` }],
    worked: [{ claim: `My ${enemy}.mount.C3 held the centre`, refs: [ownModel.ref] }], changes: [], axioms: [{ claim: 'fund early', when: 'always', action: 'load Supply first', refs: [funding.ref] }] };
  return { ...base, decisive_moments: [{ ref: ownModel.ref, note: 'I moved toward the enemy Capital' }], worked: [{ claim: 'the destination choice advanced the attack', refs: [ownModel.ref] }], changes: [],
    axioms: [{ claim: 'advance the shortlisted piece', when: 'a lane is open', action: 'pick the forward destination', refs: [ownModel.ref] }] };
};
const clean = (request) => lyingA({ ...request, ref: { ...request.ref, seat: 'B' }, evidence: request.evidence });

test('AI-R01: false self-attribution and enemy ownership are flagged; flagged reviews yield only quarantined lessons; replay and stats are untouched', async () => {
  const x = await make({ fixture: { reviewer: lyingA } });
  await run(x);
  const m1 = x.manifest.schedule[0].matchId;
  // the evidence pack says who produced each event and whose it is
  const req = x.harness.lastReviewRequest;
  assert.ok(req.evidence.events.every((e) => 'by' in e), 'every event carries its producer');
  assert.ok(req.evidence.you.your_actions && req.evidence.you.attribution, 'own actions are tallied by producer');
  assert.ok(req.evidence.your_decisions.some((d) => d.commands_by?.includes('heuristic:')), 'decision rows show which commands the heuristic produced');
  const a = reviewState(x.journal.all(), m1, 'A'), b = reviewState(x.journal.all(), m1, 'B');
  assert.equal(a.latest.status, 'received'); assert.equal(a.latest.acceptance, 'flagged');
  const cats = a.latest.check.flags.map((f) => f.category);
  assert.ok(cats.includes('producer') && cats.includes('ownership'), cats.join());
  assert.ok(a.latest.check.flags.some((f) => f.ref?.startsWith('E-') && /heuristic load_supply/.test(f.detail)), 'the false model credit for a real funding action is caught by its producer');
  assert.equal(a.latest.check.semantic, 'not verified beyond these structured checks');
  assert.equal(b.latest.acceptance, 'accepted'); assert.equal(b.accepted.reviewId, b.latest.reviewId);
  const ls = lessonStates(x.journal.all(), m1);
  assert.ok(ls.filter((l) => l.seat === 'A').every((l) => l.eligibility === 'quarantined'));
  assert.ok(ls.filter((l) => l.seat === 'B').every((l) => l.eligibility === 'eligible-hypothesis'));
  assert.equal(status(x.journal).matches[0].artifacts.reviewA, 'flagged');
  assert.equal(status(x.journal).matches[0].artifacts.reviewB, 'accepted');
  const v = verifyMatch(replayFromJournal(x.journal.all(), m1));
  assert.ok(v.ok); assert.equal(x.journal.all().filter((r) => r.type === 'stats_projected' && r.matchId === m1).length, 1);
});

test('AI-R02: an explicit retry of a flagged review makes a new linked attempt without replaying; budgets and failures are honest', async () => {
  const x = await make({ fixture: { reviewer: lyingA } });
  await run(x);
  const m = manifestOf(x.journal), match = m.schedule[0], agents = agentsOf(m);
  const before = gameRecords(x.journal, match.matchId), flagged = reviewState(x.journal.all(), match.matchId, 'A').latest;
  const oldRecord = JSON.stringify(x.journal.all().find((r) => r.type === 'review_settled' && r.reviewId === flagged.reviewId));
  const retry = async (h) => finalizeMatch({ journal: x.journal, manifest: m, match, agents, harness: h, budget: Budget.fromJournal(m.limits, x.journal.all()), retrySeat: 'A' });
  // the run's 4 reviews are used: no capacity without an explicit grant
  await retry(x.harness);
  assert.equal(reviewState(x.journal.all(), match.matchId, 'A').latest.status, 'not-requested');
  // owner unavailable: a failed attempt, no invented content
  await grantReviews(x.journal, 1, 'test: retry');
  await retry(new FixtureHarness({ reviewFault: 'unavailable' }));
  let st = reviewState(x.journal.all(), match.matchId, 'A');
  assert.equal(st.latest.status, 'failed'); assert.equal(st.accepted, null);
  // a granted retry with a clean reviewer: new ID, linked predecessor, accepted, eligible lessons
  await grantReviews(x.journal, 1, 'test: retry');
  await retry(new FixtureHarness({ reviewer: clean }));
  st = reviewState(x.journal.all(), match.matchId, 'A');
  assert.equal(st.latest.acceptance, 'accepted'); assert.notEqual(st.latest.reviewId, flagged.reviewId);
  assert.equal(st.latest.predecessor, flagged.reviewId, 'linked to the last generated review');
  assert.equal(st.attempts.length, 4);
  assert.deepEqual(gameRecords(x.journal, match.matchId), before, 'no game record was added: the match was not replayed');
  assert.equal(JSON.stringify(x.journal.all().find((r) => r.type === 'review_settled' && r.reviewId === flagged.reviewId)), oldRecord, 'the flagged original is unchanged');
  const ls = lessonStates(x.journal.all(), match.matchId).filter((l) => l.seat === 'A');
  assert.ok(ls.some((l) => l.eligibility === 'quarantined' && l.source.reviewId === flagged.reviewId) && ls.some((l) => l.eligibility === 'eligible-hypothesis' && l.source.reviewId === st.latest.reviewId));
  // a later flagged retry does not hide the earlier accepted one
  await grantReviews(x.journal, 1, 'test: retry');
  await retry(new FixtureHarness({ reviewer: lyingA }));
  st = reviewState(x.journal.all(), match.matchId, 'A');
  assert.equal(st.latest.acceptance, 'flagged'); assert.equal(st.accepted.acceptance, 'accepted'); assert.match(st.label, /earlier attempt is accepted/);
  assert.equal(x.journal.checkChain(), null);
});

test('AI-R01: historical reviews are audited by appending records; archived records are not rewritten', async () => {
  const x = await make({ fixture: { reviewer: lyingA } });
  await run(x);
  // rebuild the run as a legacy one (reviews recorded before acceptance/eligibility existed)
  const legacy = await new MemoryJournal().open();
  for (const r of x.journal.all()) {
    const { v, seq, at, prev, type, ...body } = r;
    if (type === 'review_settled') { delete body.acceptance; delete body.evidenceRevision; delete body.checksRevision; body.status = body.review ? 'reviewed' : body.status; body.check = body.check ? { refs: body.check.refs, unresolved: [], flags: [], ok: true } : null; }
    if (type === 'lesson_proposed') { delete body.lesson.eligibility; delete body.lesson.eligibilityReason; }
    await legacy.append(type, body);
  }
  const archived = legacy.all().map((r) => hashOf(r));
  const m1 = manifestOf(legacy).schedule[0].matchId;
  assert.equal(reviewState(legacy.all(), m1, 'A').latest.acceptance, 'unassessed');
  const out = await auditRun(legacy);
  assert.ok(out.appended > 0);
  assert.deepEqual(legacy.all().slice(0, archived.length).map((r) => hashOf(r)), archived, 'every archived record is byte-identical');
  assert.equal(legacy.checkChain(), null);
  const a = reviewState(legacy.all(), m1, 'A');
  assert.equal(a.latest.acceptance, 'flagged'); assert.ok(a.latest.audited); assert.deepEqual(a.latest.legacyCheck.flags, [], 'the original (weaker) check stays visible');
  assert.ok(lessonStates(legacy.all(), m1).filter((l) => l.seat === 'A').every((l) => l.eligibility === 'quarantined'));
  assert.equal((await auditRun(legacy)).appended, 0, 'an audit at the same revision is not repeated');
});

test('AI-R03: same model digest but a changed owner policy, view, admission or token profile — or drifted content or source — cannot resume the frozen run', async () => {
  const x = await make();
  const stopAfterFirst = () => x.journal.all().some((r) => r.type === 'match_terminated');
  await run(x, { stop: stopAfterFirst });
  const m1 = x.manifest.schedule[0].matchId;
  const intents = () => x.journal.all().filter((r) => r.type === 'decision_intent').length;
  const n = intents();
  for (const [opts, path] of [[{ policy: 'changed' }, 'owner.decision.policy'], [{ view: 'other-view' }, 'owner.view'], [{ participants: ['versus-competitor', 'someone-else'] }, 'owner.participants'], [{ maxTokens: 1500 }, 'owner.decision.maxTokens'], [{ reviewPolicy: 'other-review' }, 'owner.reviewOp.policy']]) {
    const r = await run(x, { harness: new FixtureHarness(opts) });
    assert.ok(r.refused && r.diff.some((d) => d.startsWith(path)), `${path}: ${r.refused}`);
  }
  CATALOG.__probe = 1;
  try { const r = await run(x); assert.ok(r.diff?.includes('game.content'), JSON.stringify(r.refused)); } finally { delete CATALOG.__probe; }
  const r2 = await run(x, { sourceDigest: 'src-2' });
  assert.ok(r2.diff.includes('source'));
  assert.equal(intents(), n, 'no inference after any refusal');
  assert.ok(x.journal.all().filter((r) => r.type === 'run_refused').length >= 7);
  assert.ok(verifyMatch(replayFromJournal(x.journal.all(), m1)).ok, 'the recorded game still replays offline');
  // a change between matches stops the next admission, not just a restart
  const y = await make();
  let flips = 0; const h = new FixtureHarness(); const real = h.status.bind(h);
  h.status = async () => { const s = await real(); if (y.journal.all().some((r) => r.type === 'match_terminated')) { flips++; s.operations['game-decision'].policy_hash = { v2: 'drifted' }; } return s; };
  const r3 = await run(y, { harness: h });
  assert.match(r3.refused, /owner\.decision\.policy/); assert.ok(flips > 0);
  assert.equal(y.journal.all().filter((r) => r.type === 'match_admitted').length, 1, 'the second match was never admitted');
  // unchanged resumes normally
  const r4 = await run(x);
  assert.equal(r4.refused, undefined); assert.ok(x.journal.all().filter((r) => r.type === 'match_terminated').length === 2);
});

test('AI-R04: pending review reservations count against capacity across admissions and restarts; token and storage ceilings stop new work without erasing anything', async () => {
  // the first call never returns and the owner keeps reporting it active: the slot stays held,
  // so both reviews of match 1 remain pending reservations
  const h = new FixtureHarness({ faults: { 1: 'unknown' } }); h.active = 1;
  const x = await make({ harness: h, limits: { reviewCalls: 3 } });
  await run(x);
  const all = x.journal.all();
  assert.equal(all.filter((r) => r.type === 'review_settled' && r.status === 'pending').length, 2);
  assert.match(all.find((r) => r.type === 'match_not_admitted').reason, /reserve both post-mortems \(1 left/);
  assert.equal(all.filter((r) => r.type === 'match_admitted').length, 1);
  const again = Budget.fromJournal(x.manifest.limits, all);
  assert.equal(again.remaining('review'), 1, 'a restart rebuilds the same accounting');
  assert.ok(again.tokenLoad().input > again.tokens.input, 'the unknown call is charged at an estimate, never zero');
  // a token ceiling refuses further calls and admissions with a clear reason
  const t = await make({ limits: { tokensIn: 26000 } });
  await run(t);
  const held = t.journal.all().filter((r) => r.type === 'decision_admitted' && r.producer === 'inference-held');
  assert.ok(held.length && held.every((d) => /token ceiling/.test(d.reason)));
  assert.match(t.journal.all().find((r) => r.type === 'match_not_admitted')?.reason ?? '', /token ceiling/);
  // a storage ceiling stops the run at a Tick boundary and refuses new matches; nothing is erased
  const big = await make({ limits: { storageBytes: 150_000 } });
  await run(big);
  assert.match(big.journal.all().find((r) => r.type === 'match_not_admitted').reason, /storage ceiling/, 'a match whose estimated size does not fit is not admitted');
  const s = await make({ limits: { storageBytes: 60_000, matchStorageEstimate: 1000 } });
  await run(s);
  const term = s.journal.all().find((r) => r.type === 'match_terminated');
  assert.equal(term.reason, 'budget'); assert.match(term.note, /storage ceiling/);
  assert.ok(verifyMatch(replayFromJournal(s.journal.all(), term.matchId)).ok, 'the partial game still verifies (nonterminal)');
  assert.match(s.journal.all().find((r) => r.type === 'match_not_admitted').reason, /storage ceiling/);
});

test('AI-R05: a Stop recorded before a delayed child starts prevents any inference; a later Resume runs', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hapa-race-'));
  const env = { ...process.env, HAPA_COMPETITION_DIR: root };
  try {
    const created = JSON.parse(execFileSync(process.execPath, [join(REPO, 'tools/hapa/compete.mjs'), 'create', '--owner', 'fixture', '--seeds', '3', '--ticks', '3', '--games', '1', '--review-calls', '2'], { cwd: REPO, env }).toString());
    const dir = join(root, 'runs', created.runId), nd = join(dir, 'records.ndjson');
    // what the API does: record the start intent, spawn the child with that generation, return
    const gen = requestStart(dir, 'test');
    const child = spawn(process.execPath, [join(REPO, 'tools/hapa/compete.mjs'), 'run', created.runId, '--gen', String(gen)], { cwd: REPO, env: { ...env, HAPA_COMPETE_START_DELAY_MS: '1200' }, stdio: 'ignore' });
    requestStop(dir, 'test'); // an immediate Stop, before the child has looked
    await new Promise((r) => child.on('exit', r));
    let recs = readFileSync(nd, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.equal(recs.at(-1).type, 'run_stopped'); assert.match(recs.at(-1).reason, /before this run began/);
    assert.equal(recs.filter((r) => r.type === 'decision_intent' || r.type === 'run_started').length, 0, 'no dispatch, no start');
    // an explicit Resume takes a newer generation and runs
    execFileSync(process.execPath, [join(REPO, 'tools/hapa/compete.mjs'), 'run', created.runId], { cwd: REPO, env });
    recs = readFileSync(nd, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.ok(recs.some((r) => r.type === 'decision_intent') && recs.some((r) => r.type === 'match_terminated'));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('AI-R06: an edited, dropped or reordered projection is detected; exports and inference refuse it; an intact core rebuilds its mirror', async () => {
  const x = await make();
  await run(x);
  const recs = x.journal.all(), m1 = x.manifest.schedule[0].matchId;
  assert.ok(integrityOf(recs).ok);
  const edited = recs.map((r) => (r.type === 'match_terminated' ? { ...r, outcome: { result: 'win', winner: 'A' } } : r));
  const dropped = recs.filter((_, i) => i !== 5);
  const reordered = [...recs]; [reordered[6], reordered[7]] = [reordered[7], reordered[6]];
  for (const bad of [edited, dropped, reordered]) {
    const i = integrityOf(bad);
    assert.equal(i.ok, false);
    assert.throws(() => exportMatch(bad, m1), /quarantined: journal integrity fault/);
    const j = await new MemoryJournal().open(); j.cache = bad;
    const n = bad.length;
    const r = await runSchedule({ journal: j, harness: new FixtureHarness(), sourceDigest: 'src-1' });
    assert.match(r.refused, /integrity fault/); assert.equal(j.all().length, n, 'nothing appended to a faulty record');
  }
  // the API reads the projection: a corrupted line is quarantined, not shown as verified
  const root = mkdtempSync(join(tmpdir(), 'hapa-api-'));
  const prev = process.env.HAPA_COMPETITION_DIR; process.env.HAPA_COMPETITION_DIR = root;
  try {
    const dir = join(root, 'runs', x.manifest.runId);
    const hc = await new HypercoreJournal(join(dir, 'journal'), join(dir, 'records.ndjson')).open();
    for (const r of recs) { const { v, seq, at, prev: p, type, ...body } = r; await hc.append(type, body); }
    await hc.close();
    const lines = readFileSync(join(dir, 'records.ndjson'), 'utf8').split('\n').filter(Boolean);
    [lines[6], lines[7]] = [lines[7], lines[6]];
    writeFileSync(join(dir, 'records.ndjson'), lines.join('\n') + '\n');
    const call = (url) => new Promise((resolve) => { const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ code: this.statusCode, body: JSON.parse(b) }); } }; competitionApi(REPO, () => false)({ url, method: 'GET', headers: {} }, res, () => resolve({ code: 404 })); });
    const st = await call(`/competition-api/runs/${x.manifest.runId}`);
    assert.equal(st.body.integrity.ok, false);
    const ex = await call(`/competition-api/runs/${x.manifest.runId}/matches/${m1}`);
    assert.equal(ex.code, 409); assert.match(ex.body.error, /quarantined/);
    // reopening the primary core rebuilds the projection from it
    const again = await new HypercoreJournal(join(dir, 'journal'), join(dir, 'records.ndjson')).open();
    assert.match(again.mirrorRebuilt, /diverged/); assert.ok(again.integrity().ok);
    await again.close();
    assert.equal((await call(`/competition-api/runs/${x.manifest.runId}/matches/${m1}`)).code, 200);
  } finally { if (prev === undefined) delete process.env.HAPA_COMPETITION_DIR; else process.env.HAPA_COMPETITION_DIR = prev; rmSync(root, { recursive: true, force: true }); }
});

test('checks revision 3: counterfactuals, capability nouns and heuristic-named clauses do not block; agentive misattribution does; out-of-scope advice quarantines its lesson', async () => {
  const { checkReview2, lessonEligibility } = await import('../../src/hapa/competition/trust.js');
  const lookup = (ref) => ({ 'E-1': { kind: 'event', tick: 3, type: 'ability_announced', owner: 'A', producer: 'heuristic', action: 'play_ability' }, 'D-T2-A': { kind: 'decision', tick: 2, type: 'plan', owner: 'A', producer: 'model', action: 'plan' } })[ref] ?? null;
  const base = { strategy: 'advance', outcome: 'won', decisive_moments: [{ ref: 'D-T2-A', note: 'I moved my Queen forward' }], failed: [], expectation_gaps: [], uncertainties: [], axioms: [] };
  const ok = checkReview2({ ...base, worked: [{ claim: 'it limited my ability to defend, while the heuristic cast Ember Strike', refs: ['E-1'] }], changes: [{ change: 'I should have used the Ember Strike ability earlier', assumption: 'x', refs: ['E-1'] }] }, { seat: 'A', lookup, outcome: { winner: 'A' } });
  assert.equal(ok.acceptance, 'accepted', JSON.stringify(ok.flags));
  assert.equal(ok.advisories.length, 1, 'the advice is recorded as a scope advisory');
  const bad = checkReview2({ ...base, worked: [{ claim: 'I announced the Ember Strike ability to clear the lane', refs: ['E-1'] }], changes: [] }, { seat: 'A', lookup, outcome: { winner: 'A' } });
  assert.equal(bad.acceptance, 'flagged'); assert.ok(bad.flags.some((f) => f.ref === 'E-1' && f.category === 'producer'));
  assert.equal(lessonEligibility('accepted', { claim: 'abilities win games', suggested_action: 'use Ember Strike early' }, ok).eligibility, 'quarantined');
  assert.equal(lessonEligibility('accepted', { claim: 'open lanes', suggested_action: 'pick the forward destination' }, ok).eligibility, 'eligible-hypothesis');
});

test('VAI-02-B: near a token ceiling, decisions cannot spend the headroom reserved for both post-mortems; both reviews dispatch; restart keeps it', async () => {
  // room for both reviews (2 × 9,000) plus three decisions (3 × 2,000) of input
  const x = await make({ limits: { tokensIn: 24000 } });
  await run(x, { stop: () => x.journal.all().some((r) => r.type === 'review_settled' && r.seat === 'B') });
  const all = x.journal.all(), m1 = x.manifest.schedule[0].matchId;
  const held = all.filter((r) => r.type === 'decision_admitted' && r.producer === 'inference-held');
  assert.ok(held.length > 0 && held.every((d) => /token ceiling/.test(d.reason)), 'decisions stop at the reserved headroom');
  const reviews = all.filter((r) => r.type === 'review_settled' && r.matchId === m1);
  assert.deepEqual(reviews.map((r) => r.status), ['received', 'received'], 'both post-mortems were generated');
  // a match is admitted only when both reviews and one decision fit
  const tiny = await make({ limits: { tokensIn: 19000 } });
  await run(tiny);
  assert.match(tiny.journal.all().find((r) => r.type === 'match_not_admitted').reason, /two reviews and one decision/);
  assert.equal(tiny.journal.all().filter((r) => r.type === 'match_admitted').length, 0);
  // the reserved headroom survives a restart (rebuilt from the journal before the reviews dispatch)
  const mid = all.filter((r) => r.seq < reviews[0].seq);
  const b = Budget.fromJournal(x.manifest.limits, mid);
  assert.ok(b.tokenLoad().input - b.tokens.input >= 18000, 'two reserved reviews still hold 2 × 9,000');
});
