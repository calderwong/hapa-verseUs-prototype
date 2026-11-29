#!/usr/bin/env node
/**
 * AI competition CLI (Addendum 13 / issue #9) — the same service the API and the viewer use.
 *
 *   npm run compete -- create --seeds 3,5 [--pairs alpha:beta] [--agents alpha=model:versus-competitor:alpha-1,beta=model:versus-competitor:beta-1[@capsule.json]]
 *                             [--ticks 80] [--decision-calls 200] [--review-calls 4] [--games 4] [--wall-min 240] [--plan-ms 90000] [--review-ms 240000]
 *                             [--purpose evaluation|development] [--label text] [--owner harness|fixture]
 *   npm run compete -- run <runId> [--gen G]   start or resume (Ctrl-C or `stop` ends it cleanly; partial games are kept). The API passes the
 *                                         start generation it recorded; a stop for that generation (even one recorded before this process began) wins
 *   npm run compete -- stop <runId>       ask a running run to stop at the next safe point
 *   npm run compete -- status <runId> | list
 *   npm run compete -- verify <runId>     recompute every replay from the journal (no owner, no controller)
 *   npm run compete -- export <runId> <matchId> <out.json>
 *   npm run compete -- review-retry <runId> <matchId> <A|B> [--grant N --reason text] [--structured]   a new linked review attempt for one seat (never replays the game); --structured asks for review v2 claims
 *   npm run compete -- audit <runId>      append review audits and lesson-eligibility records under the current checks (nothing rewritten)
 *   npm run compete -- interpret <runId> [--record] [--out verdict.json]   apply the run's pre-registered plan (experiment-verdict/1); --record appends one experiment_interpreted record
 *   create also takes [--tokens-in N] [--tokens-out N] [--storage-mb N] (finite ceilings; unknown usage is never counted as zero)
 *
 * Runs live under $HAPA_COMPETITION_DIR (default ~/.hapa-versus-competition): one Hypercore journal and
 * its ndjson projection per run. The inference owner is Hapa Harness on loopback (HAPA_HARNESS_URL,
 * token read host-side from HAPA_HARNESS_VERSUS_STATE/operator.token); `--owner fixture` is the
 * labelled deterministic test owner, never a model.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { execSync } from 'node:child_process';
import { HypercoreJournal } from '../../src/hapa/competition/journal.js';
import { HarnessClient } from '../../src/hapa/competition/harness.js';
import { FixtureHarness } from '../../src/hapa/competition/fixture-harness.js';
import { createRun, runSchedule, status, exportMatch, manifestOf, finalizeMatch, auditRun, grantReviews } from '../../src/hapa/competition/run.js';
import { sourceDigest } from '../../src/hapa/competition/behavior.js';
import { readControl, requestStart, requestStop, stopFor } from '../../src/hapa/competition/control.js';
import { CompetitionAgent } from '../../src/hapa/competition/agent.js';
import { Budget } from '../../src/hapa/competition/budget.js';
import { replayFromJournal } from '../../src/hapa/competition/coordinator.js';
import { verifyMatch } from '../../src/hapa/competition/verify.js';
import { DEFAULT_PROFILE_ID } from '../../fixtures/hapa/profiles.js';
import { measureExperiment, interpretExperiment, recordInterpretation, interpretationsOf } from '../../src/hapa/competition/experiment.js';
import { planFor } from '../../src/hapa/competition/plans.js';

const ROOT = resolve(process.env.HAPA_COMPETITION_DIR ?? join(homedir(), '.hapa-versus-competition'));
const [cmd, ...rest] = process.argv.slice(2);
const flag = (n, d) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : d; };
const runDir = (id) => join(ROOT, 'runs', id);
const open = (id) => new HypercoreJournal(join(runDir(id), 'journal'), join(runDir(id), 'records.ndjson')).open();
const owner = (kind) => {
  if (kind === 'fixture') return new FixtureHarness();
  const url = process.env.HAPA_HARNESS_URL ?? 'http://127.0.0.1:61290';
  const state = resolve(process.env.HAPA_HARNESS_VERSUS_STATE ?? join(homedir(), '.hapa-harness-versus'));
  const token = existsSync(join(state, 'operator.token')) ? readFileSync(join(state, 'operator.token'), 'utf8').trim() : '';
  return new HarnessClient({ url, token });
};
const REPO = resolve(import.meta.dirname, '../..');
const source = () => { try { return { commit: execSync('git rev-parse HEAD', { cwd: resolve(import.meta.dirname, '../..') }).toString().trim(), dirty: execSync('git status --porcelain -- src fixtures', { cwd: resolve(import.meta.dirname, '../..') }).toString().trim().length > 0 }; } catch { return { commit: null, dirty: null }; } };
const print = (x) => console.log(JSON.stringify(x, null, 2));

if (cmd === 'create') {
  // key=mode:participant:revision[@capsule.json] — a capsule file holds { id, revision, text, lessonId } (strategy-capsule/1)
  const agents = Object.fromEntries((flag('agents', 'alpha=model:versus-competitor:alpha-1,beta=model:versus-competitor:beta-1')).split(',').map((s) => { const [k, v] = s.split('='); const [spec, capsuleFile] = v.split('@'); const [mode, participantId, participantRevision] = spec.split(':'); return [k, { mode, participantId, participantRevision, ...(capsuleFile ? { capsule: JSON.parse(readFileSync(capsuleFile, 'utf8')) } : {}) }]; }));
  const ownerKind = flag('owner', 'harness');
  const harness = owner(ownerKind);
  const tmp = join(ROOT, 'runs', `creating-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  const j = await new HypercoreJournal(join(tmp, 'journal')).open();
  let m;
  try {
    m = await createRun({ journal: j, harness, source: { ...source(), owner: ownerKind }, profileId: flag('profile', DEFAULT_PROFILE_ID), agents, pairs: flag('pairs', 'alpha:beta').split(',').map((p) => p.split(':')),
      scenarios: flag('seeds', '3').split(',').map((s) => ({ gameSeed: Number(s) })), purpose: flag('purpose', 'evaluation'), label: flag('label', null),
      sourceDigest: await sourceDigest(REPO),
      limits: { ticksPerGame: Number(flag('ticks', 80)), decisionCalls: Number(flag('decision-calls', 200)), reviewCalls: Number(flag('review-calls', 4)), games: Number(flag('games', 99)), wallMs: Number(flag('wall-min', 240)) * 60e3, concurrency: 1,
        tokensIn: Number(flag('tokens-in', 400000)), tokensOut: Number(flag('tokens-out', 120000)), storageBytes: Number(flag('storage-mb', 64)) * 1e6 },
      deadlines: { plan: Number(flag('plan-ms', 90000)), response: Number(flag('response-ms', 45000)), review: Number(flag('review-ms', 240000)) } });
  } catch (e) { await j.close(); rmSync(tmp, { recursive: true, force: true }); console.error(`not created: ${e.message}`); process.exit(2); }
  await j.close();
  mkdirSync(join(ROOT, 'runs'), { recursive: true });
  execSync(`mv "${tmp}" "${runDir(m.runId)}"`);
  writeFileSync(join(runDir(m.runId), 'owner'), ownerKind);
  const k = await open(m.runId); await k.close(); // write the projection
  print({ runId: m.runId, dir: runDir(m.runId), schedule: m.schedule.map((s) => ({ matchId: s.matchId, pairId: s.pairId, seats: s.seats, seed: s.scenario.gameSeed })), agents: Object.fromEntries(Object.entries(m.agents).map(([k2, a]) => [k2, { instanceId: a.instanceId, configHash: a.configHash, mode: a.mode }])), limits: m.limits });
} else if (cmd === 'run') {
  const id = rest[0], dir = runDir(id);
  const gen = flag('gen', null) != null ? Number(flag('gen')) : requestStart(dir, 'cli');
  // test hook (AI-R05 reproduction): delay between the start intent and the first check
  if (process.env.HAPA_COMPETE_START_DELAY_MS) await new Promise((r) => setTimeout(r, Number(process.env.HAPA_COMPETE_START_DELAY_MS)));
  const stopped = stopFor(dir, gen);
  const j = await open(id);
  if (j.mirrorRebuilt) console.error(`records.ndjson was ${j.mirrorRebuilt}; rebuilt from the primary core`);
  if (stopped()) { await j.append('run_stopped', { runId: id, reason: 'stop requested before this run began', gen }); print({ state: 'stopped before start', gen }); await j.close(); process.exit(0); }
  const harness = owner(readFileSync(join(dir, 'owner'), 'utf8').trim());
  let sigint = false; process.on('SIGINT', () => { sigint = true; console.error('stopping at the next safe point…'); });
  writeFileSync(join(dir, 'RUNNING'), JSON.stringify({ pid: process.pid, gen }));
  try {
    const st = await runSchedule({ journal: j, harness, source: { ...source(), gen }, sourceDigest: await sourceDigest(REPO), stopRequested: () => sigint || stopped(), log: (s) => console.error(`[${new Date().toISOString().slice(11, 19)}] ${s}`) });
    print({ state: st.state, refused: st.refused ?? null, diff: st.diff ?? null, summary: st.summary, budget: st.budget });
  } finally { rmSync(join(dir, 'RUNNING'), { force: true }); await j.close(); }
} else if (cmd === 'stop') {
  print({ stopRequested: true, gen: requestStop(runDir(rest[0]), 'cli'), note: 'requested; the journal confirms when the run has stopped' });
} else if (cmd === 'status') {
  const j = await open(rest[0]); print({ ...status(j), control: readControl(runDir(rest[0])) }); await j.close();
} else if (cmd === 'audit') {
  const j = await open(rest[0]); print(await auditRun(j)); await j.close();
} else if (cmd === 'interpret') {
  const j = await open(rest[0]);
  try {
    const found = planFor(REPO, rest[0]);
    if (!found) throw new Error('no pre-registered plan names this run (tools/hapa/experiments/*.json)');
    const integ = j.integrity();
    if (!integ.ok) throw new Error(`quarantined: journal integrity fault (${integ.faults[0].fault}); not interpreted`);
    const out = rest.includes('--record') ? await recordInterpretation(j, found.plan, found.registration) : { appended: false, verdict: interpretExperiment(found.plan, measureExperiment(j.all(), found.plan)) };
    if (flag('out', null)) writeFileSync(flag('out'), JSON.stringify({ registration: found.registration, verdict: out.verdict }, null, 1));
    print({ registration: found.registration, appended: out.appended, record: out.record ? { seq: out.record.seq, type: out.record.type, verdictHash: out.record.verdictHash } : null, interpretations: interpretationsOf(j.all()).length, h1: out.verdict.h1, h2: { status: out.verdict.h2.status, result: out.verdict.h2.result, descriptive: out.verdict.h2.descriptive }, completeness: out.verdict.completeness, statements: out.verdict.statements });
  } catch (e) { console.error(e.message); process.exitCode = 3; }
  await j.close();
} else if (cmd === 'list') {
  const dir = join(ROOT, 'runs'); print(existsSync(dir) ? readdirSync(dir).filter((d) => d.startsWith('run-')) : []);
} else if (cmd === 'verify') {
  const j = await open(rest[0]);
  const m = manifestOf(j);
  const integ = j.integrity();
  if (!integ.ok) { print({ integrity: integ, note: 'journal integrity fault: replays are not reported as verified' }); await j.close(); process.exit(3); }
  print(m.schedule.map((s) => { const r = replayFromJournal(j.all(), s.matchId); if (!r || !r.outcome) return { matchId: s.matchId, replay: r ? 'in progress' : 'none' }; const v = verifyMatch(r); return { matchId: s.matchId, ok: v.ok, status: v.status, problem: v.problem, ticks: v.ticks, outcome: v.outcome, finalFingerprint: v.finalFingerprint }; }));
  await j.close();
} else if (cmd === 'export') {
  const j = await open(rest[0]);
  try { writeFileSync(rest[2], JSON.stringify(exportMatch(j.all(), rest[1]), null, 1)); console.log(`wrote ${rest[2]}`); } catch (e) { console.error(e.message); process.exitCode = 3; }
  await j.close();
} else if (cmd === 'review-retry') {
  const [id, matchId, seat] = rest; const j = await open(id);
  const m = manifestOf(j), harness = owner(readFileSync(join(runDir(id), 'owner'), 'utf8').trim());
  if (!m.schedule.some((s) => s.matchId === matchId) || !j.all().some((r) => r.type === 'match_terminated' && r.matchId === matchId)) { console.error('review-retry needs a completed match of this run'); process.exit(2); }
  if (flag('grant', null)) await grantReviews(j, Number(flag('grant')), flag('reason', `explicit review retry of ${matchId} ${seat}`));
  const agents = Object.fromEntries(Object.entries(m.agents).map(([k, a]) => [k, new CompetitionAgent({ key: k, instanceId: a.instanceId, mode: a.mode, participantId: a.participantId, participantRevision: a.participantRevision, caps: m.owner?.capabilities ?? null, deadlines: m.deadlines })]));
  const budget = Budget.fromJournal(m.limits, j.all());
  const before = j.all().filter((r) => r.matchId === matchId && ['decision_intent', 'decision_admitted', 'tick_resolved'].includes(r.type)).length;
  await finalizeMatch({ journal: j, manifest: m, match: m.schedule.find((s) => s.matchId === matchId), agents, harness, budget, retrySeat: seat, structured: rest.includes('--structured') ? true : null, log: (s) => console.error(s) });
  const after = j.all().filter((r) => r.matchId === matchId && ['decision_intent', 'decision_admitted', 'tick_resolved'].includes(r.type)).length;
  const last = j.all().filter((r) => r.type === 'review_settled' && r.matchId === matchId && r.seat === seat).at(-1);
  print({ matchId, seat, newAttempt: { reviewId: last.reviewId, predecessor: last.predecessor, status: last.status, acceptance: last.acceptance ?? null, flags: last.check?.flags ?? null, reason: last.reason }, gameRecordsUnchanged: before === after, artifacts: status(j).matches.find((s) => s.matchId === matchId).artifacts });
  await j.close();
} else {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(2, 20).join('\n'));
}
