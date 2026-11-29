#!/usr/bin/env node
/**
 * Measure a capped strategy experiment from its journal (no model, no controller): per game the
 * verified result, seats, producer coverage, model calls/tokens, review acceptance; per contestant
 * the mechanism metric for the Queen-advance capsule — of the model's own Queen decisions, how
 * often it chose the shortlisted option closest to the enemy Capital (Chebyshev distance), and how
 * often it held. Usage: node measure.mjs <runId>  (reads ~/.hapa-versus-competition)
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { MemoryJournal } from '../../../src/hapa/competition/journal.js';
import { exportMatch } from '../../../src/hapa/competition/run.js';
import { reviewState } from '../../../src/hapa/competition/trust.js';

const id = process.argv[2];
const recs = readFileSync(join(process.env.HAPA_COMPETITION_DIR ?? join(homedir(), '.hapa-versus-competition'), 'runs', id, 'records.ndjson'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const m = recs[0].manifest;
const at = (t) => { const x = /R(\d+)C(\d+)/.exec(t ?? ''); return x ? { r: +x[1], c: +x[2] } : null; };
const capital = (seat) => ({ r: seat === 'A' ? 10 : 1, c: m.game?.capitalColumn ?? 5 });
const dist = (p, q) => Math.max(Math.abs(p.r - q.r), Math.abs(p.c - q.c));
const per = {}, games = [];
for (const s of m.schedule) {
  if (!recs.some((r) => r.type === 'match_terminated' && r.matchId === s.matchId)) { games.push({ matchId: s.matchId, seed: s.scenario.gameSeed, seats: s.seats, status: recs.some((r) => r.type === 'match_not_admitted' && r.matchId === s.matchId) ? 'not admitted' : 'not played' }); continue; }
  const ex = exportMatch(recs, s.matchId);
  const g = { matchId: s.matchId, seed: s.scenario.gameSeed, seats: s.seats, result: ex.stats.result, ticks: ex.stats.ticks, verified: ex.verification?.ok, termination: ex.termination.reason,
    winnerKey: ex.stats.result?.winner ? s.seats[ex.stats.result.winner] : null, reviews: {} };
  for (const seat of ['A', 'B']) {
    const key = s.seats[seat], a = ex.stats.agent[seat];
    const st = reviewState(recs, s.matchId, seat);
    g.reviews[seat] = st.latest ? `${st.latest.acceptance ?? st.latest.status}` : 'none';
    const p = per[key] ??= { games: 0, wins: 0, losses: 0, unfinished: 0, asA: [0, 0], asB: [0, 0], modelDecisions: 0, heuristicDecisions: 0, fallbacks: 0, commandsModel: 0, commandsHeuristic: 0, queen: { decisions: 0, mostForward: 0, held: 0, distGain: 0 }, calls: 0, tokensIn: 0, tokensOut: 0 };
    p.games++; p[`as${seat}`][0]++;
    if (!ex.stats.result || ex.stats.result.result === 'unfinished') p.unfinished++; else if (ex.stats.result.winner === seat) { p.wins++; p[`as${seat}`][1]++; } else p.losses++;
    p.modelDecisions += a.producers.model; p.heuristicDecisions += a.producers.heuristic + a.producers.ruleForced; p.fallbacks += a.producers.heuristicFallback + a.producers.interrupted + a.producers.inferenceHeld;
    p.commandsModel += a.commands.model; p.commandsHeuristic += a.commands.heuristic; p.calls += a.requested; p.tokensIn += a.tokens?.input ?? 0; p.tokensOut += a.tokens?.output ?? 0;
    for (const d of ex.decisions.filter((x) => x.seat === seat && x.producer === 'model' && x.kind === 'plan')) {
      for (const c of d.explanation?.choices ?? []) {
        if (!/^Queen/.test(c.subject)) continue;
        const offered = (d.offered ?? []).find((o) => o.id === c.decision); if (!offered) continue;
        const here = at(c.subject), goal = capital(seat);
        const ds = offered.options.map((o) => ({ key: o.key, d: o.key === 'hold' ? dist(here, goal) : dist(at(o.text), goal) }));
        const best = Math.min(...ds.map((x) => x.d)), mine = ds.find((x) => x.key === c.option);
        p.queen.decisions++; if (c.option === 'hold') p.queen.held++; if (mine.d === best) p.queen.mostForward++; p.queen.distGain += dist(here, goal) - mine.d;
      }
    }
  }
  games.push(g);
}
for (const p of Object.values(per)) p.queen.mostForwardShare = p.queen.decisions ? +(p.queen.mostForward / p.queen.decisions).toFixed(3) : null;
console.log(JSON.stringify({ runId: id, label: m.label, agents: Object.fromEntries(Object.entries(m.agents).map(([k, a]) => [k, { mode: a.mode, configHash: a.configHash, capsule: a.capsule ? { id: a.capsule.id, revision: a.capsule.revision, lessonId: a.capsule.lessonId } : null }])), games, contestants: per }, null, 1));
