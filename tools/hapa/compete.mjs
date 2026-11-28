#!/usr/bin/env node
/**
 * AI competition CLI (Addendum 13 / issue #9) — the same service the API and the viewer use.
 *
 *   npm run compete -- create --seeds 3,5 [--pairs alpha:beta] [--agents alpha=model:versus-competitor:alpha-1,beta=model:versus-competitor:beta-1]
 *                             [--ticks 80] [--decision-calls 200] [--review-calls 4] [--games 4] [--wall-min 240] [--plan-ms 90000] [--review-ms 240000]
 *                             [--purpose evaluation|development] [--label text] [--owner harness|fixture]
 *   npm run compete -- run <runId>        start or resume (Ctrl-C or `stop` ends it cleanly; partial games are kept)
 *   npm run compete -- stop <runId>       ask a running run to stop at the next safe point
 *   npm run compete -- status <runId> | list
 *   npm run compete -- verify <runId>     recompute every replay from the journal (no owner, no controller)
 *   npm run compete -- export <runId> <matchId> <out.json>
 *   npm run compete -- review-retry <runId> <matchId> <A|B>   a new review attempt for one seat (new ID, predecessor kept)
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
import { createRun, runSchedule, status, exportMatch, manifestOf, finalizeMatch } from '../../src/hapa/competition/run.js';
import { CompetitionAgent } from '../../src/hapa/competition/agent.js';
import { Budget } from '../../src/hapa/competition/budget.js';
import { replayFromJournal } from '../../src/hapa/competition/coordinator.js';
import { verifyMatch } from '../../src/hapa/competition/verify.js';
import { DEFAULT_PROFILE_ID } from '../../fixtures/hapa/profiles.js';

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
const source = () => { try { return { commit: execSync('git rev-parse HEAD', { cwd: resolve(import.meta.dirname, '../..') }).toString().trim(), dirty: execSync('git status --porcelain -- src fixtures', { cwd: resolve(import.meta.dirname, '../..') }).toString().trim().length > 0 }; } catch { return { commit: null, dirty: null }; } };
const print = (x) => console.log(JSON.stringify(x, null, 2));

if (cmd === 'create') {
  const agents = Object.fromEntries((flag('agents', 'alpha=model:versus-competitor:alpha-1,beta=model:versus-competitor:beta-1')).split(',').map((s) => { const [k, v] = s.split('='); const [mode, participantId, participantRevision] = v.split(':'); return [k, { mode, participantId, participantRevision }]; }));
  const ownerKind = flag('owner', 'harness');
  const harness = owner(ownerKind);
  const tmp = join(ROOT, 'runs', `creating-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  const j = await new HypercoreJournal(join(tmp, 'journal')).open();
  let m;
  try {
    m = await createRun({ journal: j, harness, source: { ...source(), owner: ownerKind }, profileId: flag('profile', DEFAULT_PROFILE_ID), agents, pairs: flag('pairs', 'alpha:beta').split(',').map((p) => p.split(':')),
      scenarios: flag('seeds', '3').split(',').map((s) => ({ gameSeed: Number(s) })), purpose: flag('purpose', 'evaluation'), label: flag('label', null),
      limits: { ticksPerGame: Number(flag('ticks', 80)), decisionCalls: Number(flag('decision-calls', 200)), reviewCalls: Number(flag('review-calls', 4)), games: Number(flag('games', 99)), wallMs: Number(flag('wall-min', 240)) * 60e3, concurrency: 1 },
      deadlines: { plan: Number(flag('plan-ms', 90000)), response: Number(flag('response-ms', 45000)), review: Number(flag('review-ms', 240000)) } });
  } catch (e) { await j.close(); rmSync(tmp, { recursive: true, force: true }); console.error(`not created: ${e.message}`); process.exit(2); }
  await j.close();
  mkdirSync(join(ROOT, 'runs'), { recursive: true });
  execSync(`mv "${tmp}" "${runDir(m.runId)}"`);
  writeFileSync(join(runDir(m.runId), 'owner'), ownerKind);
  const k = await open(m.runId); await k.close(); // write the projection
  print({ runId: m.runId, dir: runDir(m.runId), schedule: m.schedule.map((s) => ({ matchId: s.matchId, pairId: s.pairId, seats: s.seats, seed: s.scenario.gameSeed })), agents: Object.fromEntries(Object.entries(m.agents).map(([k2, a]) => [k2, { instanceId: a.instanceId, configHash: a.configHash, mode: a.mode }])), limits: m.limits });
} else if (cmd === 'run') {
  const id = rest[0], j = await open(id);
  const harness = owner(readFileSync(join(runDir(id), 'owner'), 'utf8').trim());
  const stopFile = join(runDir(id), 'STOP');
  rmSync(stopFile, { force: true });
  let sigint = false; process.on('SIGINT', () => { sigint = true; console.error('stopping at the next safe point…'); });
  writeFileSync(join(runDir(id), 'RUNNING'), String(process.pid));
  try {
    const st = await runSchedule({ journal: j, harness, source: source(), stopRequested: () => sigint || existsSync(stopFile), log: (s) => console.error(`[${new Date().toISOString().slice(11, 19)}] ${s}`) });
    print({ state: st.state, summary: st.summary, budget: st.budget });
  } finally { rmSync(join(runDir(id), 'RUNNING'), { force: true }); await j.close(); }
} else if (cmd === 'stop') {
  writeFileSync(join(runDir(rest[0]), 'STOP'), new Date().toISOString()); console.log('stop requested');
} else if (cmd === 'status') {
  const j = await open(rest[0]); print(status(j)); await j.close();
} else if (cmd === 'list') {
  const dir = join(ROOT, 'runs'); print(existsSync(dir) ? readdirSync(dir).filter((d) => d.startsWith('run-')) : []);
} else if (cmd === 'verify') {
  const j = await open(rest[0]);
  const m = manifestOf(j);
  print(m.schedule.map((s) => { const r = replayFromJournal(j.all(), s.matchId); if (!r || !r.outcome) return { matchId: s.matchId, replay: r ? 'in progress' : 'none' }; const v = verifyMatch(r); return { matchId: s.matchId, ok: v.ok, status: v.status, problem: v.problem, ticks: v.ticks, outcome: v.outcome, finalFingerprint: v.finalFingerprint }; }));
  await j.close();
} else if (cmd === 'export') {
  const j = await open(rest[0]); writeFileSync(rest[2], JSON.stringify(exportMatch(j.all(), rest[1]), null, 1)); await j.close(); console.log(`wrote ${rest[2]}`);
} else if (cmd === 'review-retry') {
  const [id, matchId, seat] = rest; const j = await open(id);
  const m = manifestOf(j), harness = owner(readFileSync(join(runDir(id), 'owner'), 'utf8').trim());
  const agents = Object.fromEntries(Object.entries(m.agents).map(([k, a]) => [k, new CompetitionAgent({ key: k, instanceId: a.instanceId, mode: a.mode, participantId: a.participantId, participantRevision: a.participantRevision, caps: m.owner?.capabilities ?? null, deadlines: m.deadlines })]));
  const budget = Budget.fromJournal(m.limits, j.all());
  await finalizeMatch({ journal: j, manifest: m, match: m.schedule.find((s) => s.matchId === matchId), agents, harness, budget, retrySeat: seat });
  print(status(j).matches.find((s) => s.matchId === matchId).artifacts); await j.close();
} else {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(2, 20).join('\n'));
}
