#!/usr/bin/env node
/**
 * Analysis for the pre-registered avatar model benchmark (avatar-models-benchmark-plan.md).
 * Reads competition run journals (records.ndjson); never writes to them.
 *
 *   node tools/hapa/experiments/avatar-benchmark.mjs <runId> [<runId> …] [--json out.json]
 *
 * Scores: win 1, Tick-limit draw ½, loss 0. Head-to-head pairs and a Bradley–Terry fit (draws as half
 * wins) over every finished game, each with a 90% interval from a bootstrap that resamples seeds (both
 * seat orders of a seed move together). Games that did not finish by rules or the Tick limit (stopped,
 * budget) are reported and left out of the scores.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';

const ROOT = resolve(process.env.HAPA_COMPETITION_DIR ?? join(homedir(), '.hapa-versus-competition'));
const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const runIds = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--json');
if (!runIds.length) { console.error('usage: avatar-benchmark.mjs <runId> [<runId> …] [--json out.json]'); process.exit(2); }

const games = [], decisions = [], reviews = [], style = [];
const models = {};
for (const id of runIds) {
  const recs = readFileSync(join(ROOT, 'runs', id, 'records.ndjson'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const man = recs.find((r) => r.type === 'run_created').manifest;
  for (const [k, a] of Object.entries(man.agents)) models[k] = a.config?.model?.provider?.model ?? (a.mode === 'heuristic' ? 'heuristic-bot (stock)' : null);
  const term = new Map(recs.filter((r) => r.type === 'match_terminated').map((r) => [r.matchId, r]));
  const verified = new Set(recs.filter((r) => r.type === 'replay_verified' && r.ok !== false).map((r) => r.matchId));
  for (const s of man.schedule) {
    const t = term.get(s.matchId);
    const o = t?.outcome ?? null;
    let points = null, status = 'not played';
    if (o?.result === 'win') { status = 'win'; points = { [s.seats[o.winner]]: 1, [s.seats[o.loser]]: 0 }; }
    else if (t && t.reason === 'rules' && o?.result === 'draw') { status = 'draw'; points = { [s.seats.A]: 0.5, [s.seats.B]: 0.5 }; }
    else if (t && /tick/i.test(`${o?.reason ?? ''} ${t.reason ?? ''} ${t.note ?? ''}`) && (t.ticks ?? 0) >= man.limits.ticksPerGame) { status = 'tick-limit draw'; points = { [s.seats.A]: 0.5, [s.seats.B]: 0.5 }; }
    else if (t) status = `incomplete (${t.note ?? t.reason})`;
    games.push({ run: id, matchId: s.matchId, seed: s.scenario.gameSeed, A: s.seats.A, B: s.seats.B, status, points, ticks: t?.ticks ?? null,
      winner: o?.result === 'win' ? s.seats[o.winner] : null, winnerSeat: o?.winner ?? null, reason: o?.reasons?.[0]?.reason ?? null, verified: verified.has(s.matchId) });
  }
  const settled = new Map(recs.filter((r) => r.type === 'decision_settled').map((r) => [r.decisionId, r]));
  // play style: for each offered plan decision a model answered, what it chose. The shortlist is sorted by
  // the stock bot's own score, so o1 is the move the stock bot would have played there.
  for (const r of recs.filter((x) => x.type === 'decision_admitted' && x.producer === 'model' && x.kind === 'plan')) {
    const chosen = Object.fromEntries((settled.get(r.decisionId)?.result?.proposal?.choices ?? []).map((c) => [c.decision, c.option]));
    for (const d of r.offered ?? []) {
      const o = chosen[d.id];
      style.push({ agent: r.agentKey, pick: o == null ? 'omitted' : o === 'o1' ? 'stock' : o === 'hold' ? 'hold' : 'lower' });
    }
  }
  for (const r of recs.filter((x) => x.type === 'decision_admitted')) {
    const st = settled.get(r.decisionId)?.result;
    decisions.push({ agent: r.agentKey, producer: r.producer, outcome: r.outcome, status: st?.status ?? null, ms: st?.ms ?? null,
      out: st?.receipt?.usage?.completion_tokens ?? null, inp: st?.receipt?.usage?.prompt_tokens ?? null });
  }
  const last = new Map();
  for (const r of recs.filter((x) => x.type === 'review_settled')) last.set(`${r.matchId}:${r.seat}`, { agent: r.agentKey, result: r.acceptance ?? r.status });
  reviews.push(...last.values());
}

const scored = games.filter((g) => g.points);
const players = Object.keys(models).sort();
const seeds = [...new Set(scored.map((g) => g.seed))].sort((a, b) => a - b);

function pairTable(gs) {
  const t = {};
  for (const g of gs) {
    const [x, y] = [g.A, g.B].sort(); const k = `${x}:${y}`;
    t[k] ??= { n: 0, [x]: 0, [y]: 0 }; t[k].n++; t[k][x] += g.points[x]; t[k][y] += g.points[y];
  }
  return t;
}
function bradleyTerry(gs) {
  const ps = [...new Set(gs.flatMap((g) => [g.A, g.B]))];
  const w = Object.fromEntries(ps.map((p) => [p, 0])), n = {};
  for (const g of gs) { w[g.A] += g.points[g.A]; w[g.B] += g.points[g.B]; const k = [g.A, g.B].sort().join(':'); n[k] = (n[k] ?? 0) + 1; }
  let s = Object.fromEntries(ps.map((p) => [p, 1]));
  for (let it = 0; it < 500; it++) {
    const next = {};
    for (const p of ps) {
      let d = 0;
      for (const q of ps) if (q !== p) { const c = n[[p, q].sort().join(':')] ?? 0; if (c) d += c / (s[p] + s[q]); }
      // one virtual draw against a reference player of strength 1 (½ win, 1 game): keeps all-win/all-loss finite
      next[p] = Math.max(1e-6, (w[p] + 0.5) / (d + 1 / (s[p] + 1)));
    }
    const g = Math.exp(ps.reduce((a, p) => a + Math.log(next[p]), 0) / ps.length);
    s = Object.fromEntries(ps.map((p) => [p, next[p] / g]));
  }
  return Object.fromEntries(ps.map((p) => [p, 400 * Math.log10(s[p])])); // Elo-like scale, mean 0
}
let rng = 0x9e3779b9;
const rand = () => { rng ^= rng << 13; rng >>>= 0; rng ^= rng >>> 17; rng ^= rng << 5; rng >>>= 0; return rng / 2 ** 32; };
function bootstrap(fn, B = 2000) {
  const out = [];
  for (let b = 0; b < B; b++) {
    const pick = seeds.map(() => seeds[Math.floor(rand() * seeds.length)]);
    const gs = pick.flatMap((sd) => scored.filter((g) => g.seed === sd));
    out.push(fn(gs));
  }
  return out;
}
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))]; };

const pairs = pairTable(scored);
const pairBoot = bootstrap((gs) => pairTable(gs));
const pairRows = Object.entries(pairs).map(([k, v]) => {
  const [x, y] = k.split(':');
  const shares = pairBoot.map((t) => (t[k] ? t[k][x] / t[k].n : null)).filter((v2) => v2 != null);
  const share = v[x] / v.n, lo = q(shares, 0.05), hi = q(shares, 0.95);
  const verdict = seeds.length < 3 ? 'not separated (fewer than 3 seeds)' : lo > 0.5 ? `${x} stronger` : hi < 0.5 ? `${y} stronger` : 'not separated';
  return { pair: k, games: v.n, [x]: v[x], [y]: v[y], share: { [x]: share }, interval90: [lo, hi], verdict };
});
const bt = bradleyTerry(scored);
const btBoot = bootstrap((gs) => bradleyTerry(gs));
const btRows = Object.entries(bt).sort((a, b) => b[1] - a[1]).map(([p, v]) => ({ player: p, model: models[p], rating: Math.round(v),
  interval90: [Math.round(q(btBoot.map((r) => r[p] ?? NaN).filter(Number.isFinite), 0.05)), Math.round(q(btBoot.map((r) => r[p] ?? NaN).filter(Number.isFinite), 0.95))] }));

const seat = { A: 0, B: 0, draws: 0 };
for (const g of scored) { if (g.winnerSeat) seat[g.winnerSeat]++; else seat.draws++; }
const rel = players.filter((p) => models[p] && !/heuristic/.test(models[p])).map((p) => {
  const asked = decisions.filter((d) => d.agent === p && d.status);
  const acc = asked.filter((d) => d.producer === 'model' && d.outcome === 'admitted');
  const ms = asked.map((d) => d.ms).filter(Boolean);
  const notAdmitted = asked.length - acc.length;
  const kinds = {}; for (const d of asked) if (!(d.producer === 'model' && d.outcome === 'admitted')) kinds[d.outcome] = (kinds[d.outcome] ?? 0) + 1;
  // model errors: a reply that arrived but could not be played (invalid shape, choices not realizable together);
  // infrastructure: no usable reply arrived (deadline, unavailable, unknown); fenced: arrived after its game moved on
  const modelErrors = asked.filter((d) => d.status === 'arrived' && d.producer !== 'model' && !/fenced/.test(d.outcome)).length;
  const infra = asked.filter((d) => d.status !== 'arrived').length;
  const rv = {}; for (const r of reviews.filter((r2) => r2.agent === p)) rv[r.result] = (rv[r.result] ?? 0) + 1;
  return { player: p, model: models[p], asked: asked.length, accepted: acc.length, modelErrors, infra, notAdmittedShare: asked.length ? notAdmitted / asked.length : null, notAdmitted: kinds,
    medianS: ms.length ? q(ms, 0.5) / 1000 : null, p95S: ms.length ? q(ms, 0.95) / 1000 : null, flagged: asked.length ? notAdmitted / asked.length > 0.05 : null, reviews: rv };
});

const pct = (x) => `${Math.round(x * 100)}%`;
const styleRows = players.filter((p) => style.some((x) => x.agent === p)).map((p) => {
  const mine = style.filter((x) => x.agent === p), n = mine.length, share = (k) => mine.filter((x) => x.pick === k).length / n;
  return { player: p, model: models[p], decisions: n, stock: share('stock'), lower: share('lower'), hold: share('hold'), omitted: share('omitted') };
});
console.log(`# Avatar model benchmark — ${runIds.join(', ')}\n`);
console.log(`Scored games: ${scored.length} of ${games.length} (seeds ${seeds.join(', ')}). Seat wins: A ${seat.A}, B ${seat.B}, draws ${seat.draws}.\n`);
console.log('| Pair | Games | Score | First player\'s share | 90% interval | Verdict |\n| --- | --- | --- | --- | --- | --- |');
for (const r of pairRows) { const [x, y] = r.pair.split(':'); console.log(`| ${x} vs ${y} | ${r.games} | ${r[x]}–${r[y]} | ${pct(r.share[x])} | ${pct(r.interval90[0])}–${pct(r.interval90[1])} | ${r.verdict} |`); }
console.log('\n| Rank | Player | Model | Rating (Elo-like, mean 0) | 90% interval |\n| --- | --- | --- | --- | --- |');
btRows.forEach((r, i) => console.log(`| ${i + 1} | ${r.player} | ${r.model} | ${r.rating} | ${r.interval90[0]} to ${r.interval90[1]} |`));
console.log('\n| Player | Asked | Accepted | Model replies not played (errors, abstentions) | Infrastructure | Not admitted (by kind) | Median / p95 s | Reviews (latest per game seat) |\n| --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of rel) console.log(`| ${r.player} (${r.model}) | ${r.asked} | ${r.accepted} | ${r.modelErrors} | ${r.infra} | ${r.asked - r.accepted} ${Object.keys(r.notAdmitted).length ? JSON.stringify(r.notAdmitted) : ''}${r.flagged ? ' **over 5%**' : ''} | ${r.medianS?.toFixed(1)} / ${r.p95S?.toFixed(1)} | ${JSON.stringify(r.reviews)} |`);
console.log('\n| Player | Plan decisions answered | Stock bot\'s pick (o1) | Lower-ranked option | Hold | Left to the stock bot |\n| --- | --- | --- | --- | --- | --- |');
for (const r of styleRows) console.log(`| ${r.player} (${r.model}) | ${r.decisions} | ${pct(r.stock)} | ${pct(r.lower)} | ${pct(r.hold)} | ${pct(r.omitted)} |`);
console.log('\n| Run | Seed | A | B | Result | Ticks | Replay |\n| --- | --- | --- | --- | --- | --- | --- |');
for (const g of games) console.log(`| ${g.run.slice(4, 12)} | ${g.seed} | ${g.A} | ${g.B} | ${g.winner ? `${g.winner} (${g.reason?.replace(/_/g, ' ')})` : g.status} | ${g.ticks ?? ''} | ${g.verified ? 'verified' : '—'} |`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ runs: runIds, models, seeds, seatWins: seat, pairs: pairRows, ratings: btRows, reliability: rel, style: styleRows, games }, null, 1));
