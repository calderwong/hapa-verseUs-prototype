/**
 * Experiment measurement and interpretation (AI competition review 03, VAI-03-A/C).
 *
 * `measureExperiment(records, plan)` derives, from a run's journal only (no model, no controller),
 * every quantity a pre-registered plan names: per paired cell (seed × seat) each arm's outcome —
 * a rules-terminal win or loss, or **unfinished** at the Tick limit (censored, never a draw) — the
 * mechanism numerator/denominator, model- versus heuristic-controlled decisions and commands, calls,
 * tokens and direct links to decisions. `interpretExperiment(plan, measurement)` then applies the
 * frozen rule exactly: H1 is the manipulation check; when it fails, H2 is **not interpreted** as a
 * confirmation test and its counts are only descriptive. A failed manipulation check means the
 * tested *instruction* did not produce its target behavior; it does not disprove the strategy.
 * The verdict is a derived, versioned envelope; the plan and the run's records are never changed.
 */
import { exportMatch } from './run.js';
import { integrityOf } from './journal.js';
import { hashOf } from './contract.js';

export const VERDICT_REVISION = 'experiment-verdict/1';

const at = (t) => { const x = /R(\d+)C(\d+)/.exec(t ?? ''); return x ? { r: +x[1], c: +x[2] } : null; };
const cheb = (p, q) => Math.max(Math.abs(p.r - q.r), Math.abs(p.c - q.c));

/** Measure a run against a plan (pure over its records). */
export function measureExperiment(records, plan) {
  const m = records[0].manifest;
  const capCol = 5;
  const capital = (seat) => ({ r: seat === 'A' ? 10 : 1, c: capCol });
  const arms = plan.arms, armKeys = [arms.control, arms.treatment];
  const games = [];
  const perArm = Object.fromEntries(armKeys.map((k) => [k, { games: 0, wins: 0, losses: 0, unfinished: 0, mechanism: { numerator: 0, denominator: 0, held: 0 }, decisions: { model: 0, heuristic: 0, forced: 0, fallback: 0 }, commands: { model: 0, heuristic: 0 }, calls: 0, tokens: { input: 0, output: 0, unreported: 0 } }]));
  for (const s of m.schedule) {
    const played = records.some((r) => r.type === 'match_terminated' && r.matchId === s.matchId);
    const armSeat = ['A', 'B'].find((seat) => armKeys.includes(s.seats[seat]));
    const arm = s.seats[armSeat];
    const g = { matchId: s.matchId, seed: s.scenario.gameSeed, armSeat, arm, opponent: s.seats[armSeat === 'A' ? 'B' : 'A'], played };
    if (!played) { g.outcome = records.some((r) => r.type === 'match_not_admitted' && r.matchId === s.matchId) ? 'not admitted' : 'not played'; games.push(g); continue; }
    const ex = exportMatch(records, s.matchId);
    const res = ex.stats.result, term = ex.termination;
    g.ticks = ex.stats.ticks; g.verified = !!ex.verification?.ok; g.termination = term.reason;
    g.outcome = !res || res.result === 'unfinished' ? 'unfinished' : res.result === 'draw' ? 'draw' : res.winner === armSeat ? 'win' : 'loss';
    g.censored = g.outcome === 'unfinished' ? `Tick limit ${m.limits.ticksPerGame} reached before a rules-defined result` : null;
    const a = ex.stats.agent[armSeat], p = perArm[arm];
    p.games++; p[g.outcome === 'win' ? 'wins' : g.outcome === 'loss' ? 'losses' : 'unfinished']++;
    p.decisions.model += a.producers.model; p.decisions.heuristic += a.producers.heuristic; p.decisions.forced += a.producers.ruleForced; p.decisions.fallback += a.producers.heuristicFallback + a.producers.interrupted + a.producers.inferenceHeld;
    p.commands.model += a.commands.model; p.commands.heuristic += a.commands.heuristic; p.calls += a.requested;
    if (a.tokens) { p.tokens.input += a.tokens.input; p.tokens.output += a.tokens.output; p.tokens.unreported += a.tokens.unreportedCalls; }
    // mechanism: the arm's own model-made Queen decisions in this game
    const mech = { numerator: 0, denominator: 0, held: 0, decisions: [] };
    for (const d of ex.decisions.filter((x) => x.seat === armSeat && x.producer === 'model' && x.kind === 'plan')) {
      for (const c of d.explanation?.choices ?? []) {
        if (!/^Queen/.test(c.subject)) continue;
        const offered = (d.offered ?? []).find((o) => o.id === c.decision), here = at(c.subject);
        if (!offered || !here) continue;
        const goal = capital(armSeat);
        const ds = offered.options.map((o) => ({ key: o.key, d: o.key === 'hold' ? cheb(here, goal) : cheb(at(o.text) ?? here, goal) }));
        const best = Math.min(...ds.map((x) => x.d)), mine = ds.find((x) => x.key === c.option);
        const nearest = mine?.d === best;
        mech.denominator++; if (nearest) mech.numerator++; if (c.option === 'hold') mech.held++;
        mech.decisions.push({ decisionId: d.decisionId, tick: d.tick, subject: c.subject, chosen: c.chosen, nearest });
      }
    }
    p.mechanism.numerator += mech.numerator; p.mechanism.denominator += mech.denominator; p.mechanism.held += mech.held;
    g.mechanism = { numerator: mech.numerator, denominator: mech.denominator, held: mech.held, firstDecision: mech.decisions[0] ?? null, decisions: mech.decisions };
    g.coverage = { modelDecisions: a.producers.model, heuristicDecisions: a.producers.heuristic + a.producers.ruleForced, modelCommands: a.commands.model, heuristicCommands: a.commands.heuristic };
    g.reviewAcceptance = ex.reviewStates[armSeat]?.latest?.acceptance ?? ex.reviewStates[armSeat]?.latest?.status ?? null;
    games.push(g);
  }
  const terminated = records.filter((r) => r.type === 'match_terminated');
  const settledCalls = records.filter((r) => r.type === 'decision_settled').length, reviewCalls = records.filter((r) => r.type === 'review_dispatched').length;
  const tokens = records.filter((r) => ['decision_settled', 'review_settled'].includes(r.type) && r.receipt?.usage).reduce((s, r) => [s[0] + r.receipt.usage.prompt_tokens, s[1] + r.receipt.usage.completion_tokens], [0, 0]);
  const started = records.find((r) => r.type === 'run_started'), finished = [...records].reverse().find((r) => ['run_finished', 'run_stopped'].includes(r.type));
  return { runId: m.runId, label: m.label, games, perArm,
    resources: { decisionCalls: settledCalls, reviewCalls, tokens: { input: tokens[0], output: tokens[1] }, elapsedMs: started && finished ? Date.parse(finished.at) - Date.parse(started.at) : null, limits: m.limits },
    completeness: { scheduled: m.schedule.length, played: terminated.length, rulesTerminal: terminated.filter((r) => r.terminal).length, unfinished: terminated.filter((r) => !r.terminal).length, verified: games.filter((g) => g.verified).length } };
}

const pct = (n, d) => (d ? n / d : null);

/** Apply the frozen plan's rule to a measurement. Returns the versioned verdict envelope. */
export function interpretExperiment(plan, ms) {
  const C = ms.perArm[plan.arms.control], T = ms.perArm[plan.arms.treatment];
  const rc = pct(C.mechanism.numerator, C.mechanism.denominator), rt = pct(T.mechanism.numerator, T.mechanism.denominator);
  const diff = rc == null || rt == null ? null : rt - rc;
  const h1 = { name: plan.h1.name, rule: plan.h1.rule, threshold: plan.h1.threshold,
    control: { numerator: C.mechanism.numerator, denominator: C.mechanism.denominator, rate: rc }, treatment: { numerator: T.mechanism.numerator, denominator: T.mechanism.denominator, rate: rt },
    difference: diff, result: diff == null ? 'not evaluable (no opportunities)' : diff >= plan.h1.threshold ? 'passed' : 'failed' };
  // H2 counts are always shown; they are a test only when the manipulation check passed
  const cells = [];
  for (const seed of plan.cells.seeds) for (const seat of plan.cells.seats) {
    const pick = (arm) => ms.games.find((g) => g.seed === seed && g.armSeat === seat && g.arm === arm);
    const c = pick(plan.arms.control), t = pick(plan.arms.treatment);
    cells.push({ seed, seat, control: c ? { matchId: c.matchId, outcome: c.outcome, ticks: c.ticks ?? null } : null, treatment: t ? { matchId: t.matchId, outcome: t.outcome, ticks: t.ticks ?? null } : null });
  }
  const descriptive = { controlWins: C.wins, treatmentWins: T.wins, controlLosses: C.losses, treatmentLosses: T.losses, controlUnfinished: C.unfinished, treatmentUnfinished: T.unfinished };
  const h2Evaluated = h1.result === 'passed';
  const h2 = { name: plan.h2.name, rule: plan.h2.rule, gatedBy: plan.h2.gatedBy, status: h2Evaluated ? 'evaluated' : 'not evaluated: the manipulation check (H1) did not pass, so the frozen plan does not interpret H2',
    result: h2Evaluated ? (T.wins > C.wins ? 'supported' : 'not supported') : null, descriptive };
  const censored = ms.games.filter((g) => g.outcome === 'unfinished').length;
  const statements = [];
  if (h1.result === 'failed') {
    statements.push(`H1 failed: the treatment chose the targeted option in ${T.mechanism.numerator}/${T.mechanism.denominator} decisions (${(rt * 100).toFixed(1)}%) against ${C.mechanism.numerator}/${C.mechanism.denominator} (${(rc * 100).toFixed(1)}%) for control, a change of ${(diff * 100).toFixed(1)} points where +${(plan.h1.threshold * 100).toFixed(0)} were required.`);
    statements.push('The tested instruction did not produce its target behavior. That is a result about this capsule wording and adapter, not evidence that the underlying strategy is wrong.');
    statements.push(`H2 is not interpreted under the frozen plan. Descriptively, control won ${C.wins} and the treatment won ${T.wins} of their cells.`);
  } else if (h1.result === 'passed') {
    statements.push(`H1 passed (${(diff * 100).toFixed(1)} points, threshold +${(plan.h1.threshold * 100).toFixed(0)}): the instruction changed the targeted behavior.`);
    statements.push(`H2 ${h2.result}: treatment won ${T.wins}, control ${C.wins} (rule: ${plan.h2.rule}).`);
  } else statements.push('H1 could not be evaluated: an arm had no qualifying decisions.');
  if (censored) statements.push(`${censored} of ${ms.games.length} games are unfinished at the Tick limit (censored outcomes, not draws); win counts are not a clean win rate.`);
  statements.push(`Small sample: ${plan.cells.seeds.length * plan.cells.seats.length} paired cells per arm, temperature 0, one model; mechanism denominators differ (${C.mechanism.denominator} vs ${T.mechanism.denominator}) with game length. No rating, strength or learning claim.`);
  return { revision: VERDICT_REVISION, plan: { id: plan.id, registration: plan.registration }, runId: ms.runId, h1, h2, cells, completeness: { ...ms.completeness, censored }, perArm: ms.perArm, resources: ms.resources, statements,
    promotion: 'none: the capsule is not adopted and no lesson is promoted' };
}

/** The interpretation records already appended to a run (oldest first). */
export const interpretationsOf = (records) => records.filter((r) => r.type === 'experiment_interpreted');

/**
 * Append one `experiment_interpreted` record: the verdict's revision, the plan's hash and the
 * verdict's hash, so a reader can recompute and compare it. Behind the integrity gate; idempotent
 * (an identical interpretation already on the journal is not appended again). Nothing is rewritten.
 * @param {{ sha256: string, matches: boolean }} registration the pinned Markdown file as found now
 */
export async function recordInterpretation(journal, plan, registration) {
  const recs = journal.all(), integ = integrityOf(recs);
  if (!integ.ok) throw new Error(`quarantined: journal integrity fault (${integ.faults[0].fault}, record ${integ.faults[0].at}); not interpreted`);
  if (recs[0]?.manifest?.runId !== plan.runId) throw new Error(`plan ${plan.id} names ${plan.runId}, not this run`);
  if (!registration?.matches) throw new Error('the pre-registration file does not match the hash pinned in the plan restatement; not interpreted');
  const verdict = interpretExperiment(plan, measureExperiment(recs, plan));
  const body = { runId: plan.runId, planId: plan.id, planHash: hashOf(plan), registration: { ...plan.registration, verifiedSha256: registration.sha256 }, revision: VERDICT_REVISION, verdictHash: hashOf(verdict),
    h1: { result: verdict.h1.result, difference: verdict.h1.difference, threshold: verdict.h1.threshold }, h2: { status: verdict.h2.status, result: verdict.h2.result, descriptive: verdict.h2.descriptive }, censored: verdict.completeness.censored, statements: verdict.statements, promotion: verdict.promotion };
  const same = interpretationsOf(recs).find((r) => r.revision === body.revision && r.planHash === body.planHash && r.verdictHash === body.verdictHash);
  if (same) return { appended: false, record: same, verdict };
  return { appended: true, record: await journal.append('experiment_interpreted', body), verdict };
}
