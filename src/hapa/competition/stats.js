/**
 * Competition statistics (design §4.3): game facts from verified events (the shared `summarize`
 * reducer), agent reliability and resource use from the journal's decision records and receipts.
 * Never from player narration. Unknown values stay null, never zero.
 */
import { summarize } from '../rules/stats.js';
import { createContext } from '../rules/context.js';
import { initializeMatch } from '../rules/state.js';
import { beginCount, runTick, replayChooser } from '../rules/match.js';

export const STATS_REVISION = 'competition-stats/1';

const pct = (xs, p) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

/** Final state of a verified replay (to resolve member owners etc. for the shared reducer). */
function finalState(replay) {
  const ctx = createContext(replay.manifest), state = initializeMatch(replay.manifest);
  for (const t of replay.ticks) { beginCount(state, ctx); runTick(state, ctx, t.plans, replayChooser(t.choices)); }
  return state;
}

/**
 * @param {{ replay: any, verification: any, decisions: any[], seats: { A: any, B: any }, termination: any }} o
 */
export function matchStats(o) {
  const { replay, verification, decisions, seats, termination } = o;
  const state = finalState(replay);
  const game = summarize(verification.events, state);
  const outcome = verification.outcome ?? null;
  const agent = {};
  for (const seat of ['A', 'B']) {
    const ds = decisions.filter((d) => d.seat === seat);
    const by = (k) => ds.filter((d) => d.producer === k).length;
    const asked = ds.filter((d) => d.execution);
    const lat = asked.map((d) => d.execution.latencyMs ?? d.execution.ms).filter((x) => Number.isFinite(x));
    const tokens = asked.map((d) => d.execution.usage).filter(Boolean);
    const cmds = ds.flatMap((d) => d.commandProducers ?? []);
    agent[seat] = {
      agentKey: seats[seat].key, agentInstanceId: seats[seat].instanceId, agentConfigHash: seats[seat].configHash,
      decisions: ds.length, planDecisions: ds.filter((d) => d.kind === 'plan').length, responseDecisions: ds.filter((d) => d.kind === 'response').length,
      modelEligible: ds.filter((d) => d.offered).length, requested: asked.length,
      producers: { model: by('model'), heuristic: by('heuristic'), heuristicFallback: by('heuristic-fallback'), ruleForced: by('rule-forced'), interrupted: by('interrupted-fallback'), inferenceHeld: by('inference-held') },
      outcomes: Object.fromEntries([...new Set(ds.map((d) => d.outcome))].map((k) => [k, ds.filter((d) => d.outcome === k).length])),
      fallbackRate: asked.length ? +(asked.filter((d) => d.producer !== 'model').length / asked.length).toFixed(3) : null,
      commands: { total: cmds.length, model: cmds.filter((c) => c.producer === 'model').length, heuristic: cmds.filter((c) => c.producer === 'heuristic').length },
      latencyMs: lat.length ? { n: lat.length, p50: pct(lat, 0.5), p90: pct(lat, 0.9), max: Math.max(...lat) } : null,
      tokens: asked.length ? { reportedCalls: tokens.length, input: tokens.reduce((a, u) => a + (u.prompt_tokens ?? 0), 0), output: tokens.reduce((a, u) => a + (u.completion_tokens ?? 0), 0), unreportedCalls: asked.length - tokens.length } : null,
      explanations: { declared: ds.filter((d) => d.explanation?.kind === 'declared').length, remarkOnly: ds.filter((d) => d.explanation?.kind === 'remark-only').length, none: ds.filter((d) => d.explanation?.kind === 'none').length },
    };
  }
  return {
    revision: STATS_REVISION, matchId: replay.manifest.matchId,
    verification: { ok: verification.ok, status: verification.status, problem: verification.problem ?? null, finalFingerprint: verification.finalFingerprint },
    result: outcome ? { result: outcome.result, winner: outcome.winner ?? null, reason: outcome.reason ?? null } : null,
    termination: { reason: termination?.reason ?? null, terminal: !!termination?.terminal, note: termination?.note ?? null },
    ticks: replay.ticks.length,
    game, agent,
  };
}

/** Run-level aggregate: every scheduled attempt stays visible with its denominator. */
export function runStats(matches, schedule) {
  const rows = schedule.map((m) => { const s = matches.find((x) => x.matchId === m.matchId); return { matchId: m.matchId, pairId: m.pairId, seats: m.seats, scenario: m.scenario, status: s ? (s.termination.terminal ? 'completed' : `unfinished (${s.termination.reason})`) : 'not started', result: s?.result ?? null, verified: s?.verification.ok ?? null, ticks: s?.ticks ?? null }; });
  const agents = {};
  for (const r of rows) for (const seat of ['A', 'B']) {
    const k = r.seats[seat];
    const a = agents[k] ??= { games: 0, completed: 0, wins: 0, losses: 0, draws: 0, unfinished: 0, asA: { games: 0, wins: 0 }, asB: { games: 0, wins: 0 } };
    if (r.status === 'not started') continue;
    a.games++; a[`as${seat}`].games++;
    if (!r.result || r.result.result === 'unfinished') { a.unfinished++; continue; }
    a.completed++;
    if (r.result.result === 'draw') a.draws++;
    else if (r.result.winner === seat) { a.wins++; a[`as${seat}`].wins++; } else a.losses++;
  }
  return { scheduled: rows.length, started: rows.filter((r) => r.status !== 'not started').length, completed: rows.filter((r) => r.status === 'completed').length, verified: rows.filter((r) => r.verified).length, rows, agents,
    note: 'Experiment results: not human or online standings. A small pilot shows the pipeline works, not reliable strength or balance.' };
}
