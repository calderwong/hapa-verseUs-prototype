/**
 * The competition service (design §6, §8): one application service behind the CLI, the API and the
 * viewer. A run is a frozen, finite schedule of same-scenario seat-swapped pairs between explicitly
 * identified agent instances. Creation freezes the configuration in the journal; nothing (prompt,
 * memory, observation, budget, owner profile) changes inside a run. Start, stop and resume act on
 * the journal: a stopped run keeps every partial game, and resuming reopens from the record.
 */
import { profileById } from '../../../fixtures/hapa/profiles.js';
import { CATALOG } from '../../../fixtures/hapa/content.js';
import { createSession } from '../rules/session.js';
import { agreementPolicy } from '../protocol/agreement.js';
import { COMPETITION_SCHEMA, ADAPTER_REVISION, ACTION_SCOPE, PLANNING_SCHEDULE, OBSERVATION_REVISION, hashOf, newId } from './contract.js';
import { CompetitionAgent } from './agent.js';
import { Budget } from './budget.js';
import { capabilitiesOf } from './harness.js';
import { playMatch, replayFromJournal } from './coordinator.js';
import { verifyMatch } from './verify.js';
import { matchStats, runStats } from './stats.js';
import { evidencePack, reviewRequest, checkReview, lessonsFrom } from './review.js';

export const DEFAULT_DEADLINES = Object.freeze({ plan: 90000, response: 45000, review: 240000 });

/** Build the agent instances a run manifest declares (the same frozen configuration on every reopen). */
function agentsOf(manifest) {
  const out = {};
  for (const [key, a] of Object.entries(manifest.agents)) {
    const ag = new CompetitionAgent({ key, instanceId: a.instanceId, mode: a.mode, participantId: a.participantId, participantRevision: a.participantRevision, caps: manifest.owner?.capabilities ?? null, deadlines: manifest.deadlines });
    if (ag.configHash !== a.configHash) throw new Error(`agent ${key}'s configuration hash changed (${a.configHash} → ${ag.configHash}); a frozen run cannot continue with a different contestant`);
    out[key] = ag;
  }
  return out;
}

/**
 * Create and freeze a run. The schedule plays each scenario twice with the contestants' seats
 * reversed; game seed, heuristic seeds and replicate identity are separate fields.
 * @param {{ journal: any, harness?: any, source: any, profileId: string, agents: Record<string, { mode: 'model'|'heuristic', participantId: string, participantRevision: string }>, pairs: [string, string][], scenarios: { gameSeed: number, botSeeds?: { A: number, B: number } }[], limits: any, deadlines?: any, purpose?: 'evaluation'|'development', label?: string }} o
 */
export async function createRun(o) {
  const profile = profileById(o.profileId);
  const status = o.harness ? await o.harness.status().catch((e) => ({ error: e.code ?? e.message })) : null;
  const caps = status && !status.error ? capabilitiesOf(status) : null;
  const deadlines = { ...DEFAULT_DEADLINES, ...(o.deadlines ?? {}) };
  for (const [key, a] of Object.entries(o.agents)) {
    if (a.mode !== 'model') continue;
    if (!caps?.configured) throw new Error(`agent ${key} needs the inference owner, which is unavailable (${status?.error ?? 'no owner configured'})`);
    if (!caps.participants.includes(a.participantId)) throw new Error(`the inference owner does not admit participant "${a.participantId}" (admitted: ${caps.participants.join(', ') || 'none'}); no other identity is substituted`);
  }
  const runId = newId('run');
  const manifest = { schema: COMPETITION_SCHEMA, runId, label: o.label ?? null, purpose: o.purpose ?? 'evaluation', frozen: true, source: o.source, createdAt: new Date().toISOString(),
    game: { profileId: o.profileId, profileFingerprint: hashOf(profile), rulesVersion: profile.rulesVersion, catalogFingerprint: hashOf(CATALOG), agreementPolicy: agreementPolicy(profile) },
    adapter: ADAPTER_REVISION, actionScope: ACTION_SCOPE, observation: OBSERVATION_REVISION, planningSchedule: PLANNING_SCHEDULE,
    owner: caps ? { capabilities: caps, statusDigest: hashOf(status) } : null, deadlines, limits: { ...o.limits, games: Math.min(o.limits.games ?? Infinity, o.scenarios.length * o.pairs.length * 2) },
    agents: {}, schedule: [] };
  for (const [key, a] of Object.entries(o.agents)) {
    const ag = new CompetitionAgent({ key, instanceId: newId(`agent-${key}`), mode: a.mode, participantId: a.participantId, participantRevision: a.participantRevision, caps, deadlines });
    manifest.agents[key] = { instanceId: ag.instanceId, mode: a.mode, participantId: a.participantId, participantRevision: a.participantRevision, config: ag.config, configHash: ag.configHash };
  }
  let replicate = 0;
  for (const [x, y] of o.pairs) for (const sc of o.scenarios) {
    const pairId = newId('pair');
    const scenario = { scenarioId: `seed-${sc.gameSeed}`, gameSeed: sc.gameSeed, botSeeds: sc.botSeeds ?? { A: sc.gameSeed * 2 + 1, B: sc.gameSeed * 2 + 2 } };
    for (const [a, b] of [[x, y], [y, x]]) manifest.schedule.push({ matchId: newId('match'), pairId, replicate: replicate++, scenario, seats: { A: a, B: b } });
  }
  manifest.limits.games = Math.min(manifest.limits.games, manifest.schedule.length);
  manifest.manifestHash = hashOf({ ...manifest, createdAt: undefined });
  await o.journal.append('run_created', { runId, manifest });
  return manifest;
}

export const manifestOf = (journal) => journal.all().find((r) => r.type === 'run_created')?.manifest;

/**
 * Play the schedule (or continue it) until done, stopped or out of budget; finalize each match
 * (verify, stats, two independent reviews, lessons). Returns the run status.
 */
export async function runSchedule({ journal, harness, stopRequested = () => false, log = () => {}, source = null }) {
  const manifest = manifestOf(journal);
  const agents = agentsOf(manifest);
  const budget = Budget.fromJournal(manifest.limits, journal.all());
  const profile = profileById(manifest.game.profileId);
  // frozen evaluation: the owner's model profile and capabilities must be the ones the run recorded
  if (Object.values(manifest.agents).some((a) => a.mode === 'model')) {
    const st = await harness?.status().catch((e) => ({ error: e.code ?? e.message }));
    const caps = st && !st.error ? capabilitiesOf(st) : null;
    const was = manifest.owner?.capabilities;
    const why = !caps ? `the inference owner is unavailable (${st?.error ?? 'none'})` : caps.provider?.digest !== was?.provider?.digest ? 'the owner\'s model profile differs from the one this run froze'
      : caps.explained !== was?.explained || caps.review !== was?.review ? 'the owner\'s capabilities differ from the ones this run froze' : null;
    if (why) { await journal.append('run_not_started', { runId: manifest.runId, reason: why }); return { ...status(journal), refused: why }; }
  }
  await journal.append('run_started', { runId: manifest.runId, budget: budget.snapshot(), source, frozenSource: manifest.source?.commit ?? null });
  for (const m of manifest.schedule) {
    if (stopRequested()) { await journal.append('run_stopped', { runId: manifest.runId, reason: 'stop requested', budget: budget.snapshot() }); return status(journal); }
    const recs = journal.all().filter((r) => r.matchId === m.matchId);
    if (!recs.some((r) => r.type === 'match_admitted')) {
      const ok = budget.admitMatch(m.matchId);
      if (!ok.ok) { await journal.append('match_not_admitted', { runId: manifest.runId, matchId: m.matchId, reason: ok.reason }); continue; }
      const s = createSession({ matchId: m.matchId, profile, catalog: CATALOG, seed: m.scenario.gameSeed,
        participants: Object.fromEntries(['A', 'B'].map((seat) => [seat, { participantId: agents[m.seats[seat]].participantId, identityKind: 'competition_agent', label: `${m.seats[seat]} (${agents[m.seats[seat]].instanceId})` }])),
        controllers: Object.fromEntries(['A', 'B'].map((seat) => { const c = agents[m.seats[seat]].config; return [seat, { type: 'bot', revision: c.adapter === c.heuristic ? c.heuristic : `${c.adapter}+${c.heuristic}` }]; })) });
      await journal.append('match_admitted', { runId: manifest.runId, matchId: m.matchId, pairId: m.pairId, replicate: m.replicate, scenario: m.scenario, seats: m.seats,
        agentInstances: { A: agents[m.seats.A].instanceId, B: agents[m.seats.B].instanceId }, reviewTickets: ok.reviewTickets, replayManifest: s.manifest, replayManifestHash: hashOf(s.manifest), initialFingerprint: s.replay.initialFingerprint });
    }
    if (!journal.all().some((r) => r.matchId === m.matchId && r.type === 'match_terminated')) {
      const adm = journal.all().find((r) => r.matchId === m.matchId && r.type === 'match_admitted');
      const r = await playMatch({ journal, run: manifest, match: { ...m, replayManifestHash: adm.replayManifestHash }, agents: { A: agents[m.seats.A], B: agents[m.seats.B] }, harness, budget, profile, catalog: CATALOG, stopRequested, log });
      log(`${m.matchId}: ${r.status} ${JSON.stringify(r.outcome ?? {})}`);
      if (r.status === 'unfinished' && r.reason === 'stopped') { await journal.append('run_stopped', { runId: manifest.runId, reason: 'stop requested mid-game', matchId: m.matchId, budget: budget.snapshot() }); return status(journal); }
    }
    await finalizeMatch({ journal, manifest, match: m, agents, harness, budget, log });
  }
  await journal.append('run_finished', { runId: manifest.runId, budget: budget.snapshot() });
  return status(journal);
}

/** Verify, project stats, and (once) ask each seat for its own review; idempotent per artifact. */
export async function finalizeMatch({ journal, manifest, match, agents, harness, budget, log = () => {}, retrySeat = null }) {
  const mine = (type) => journal.all().filter((r) => r.matchId === match.matchId && r.type === type);
  const replay = replayFromJournal(journal.all(), match.matchId);
  const termination = mine('match_terminated')[0];
  const verification = verifyMatch(replay);
  if (!mine('replay_verified').length) await journal.append('replay_verified', { runId: manifest.runId, matchId: match.matchId, ok: verification.ok, status: verification.status, problem: verification.problem, ticks: verification.ticks, finalFingerprint: verification.finalFingerprint, outcome: verification.outcome ?? null });
  const seatAgents = { A: agents[match.seats.A], B: agents[match.seats.B] };
  const decisions = mine('decision_admitted');
  const stats = matchStats({ replay, verification, decisions, seats: seatAgents, termination });
  if (!mine('stats_projected').length) await journal.append('stats_projected', { runId: manifest.runId, matchId: match.matchId, statsHash: hashOf(stats), stats });
  // two independent reviews: each sees only its own pack; a failure leaves the verified game intact
  for (const seat of ['A', 'B']) {
    if (retrySeat && retrySeat !== seat) continue;
    const done = mine('review_settled').filter((r) => r.seat === seat);
    if (done.some((r) => r.status === 'reviewed') || (done.length && !retrySeat)) continue;
    const agent = seatAgents[seat];
    const ticket = retrySeat ? `review:${match.matchId}:${seat}:retry${done.length}` : `review:${match.matchId}:${seat}`;
    const pack = evidencePack({ seat, stats, decisions, events: verification.events, manifest: replay.manifest, agents: seatAgents, termination });
    const reviewId = newId('review');
    const base = { runId: manifest.runId, matchId: match.matchId, seat, reviewId, ticket, agentKey: agent.key, agentInstanceId: agent.instanceId, agentConfigHash: agent.configHash, predecessor: done.at(-1)?.reviewId ?? null,
      evidenceHash: hashOf(pack.evidence), selection: pack.selection, citations: pack.citations.length, index: pack.index };
    let why = null;
    if (agent.mode !== 'model') why = 'not applicable: a heuristic contestant has no reviewer';
    else if (!manifest.owner?.capabilities?.review) why = 'unavailable: the inference owner offers no completed-game review operation';
    else if (!verification.ok) why = 'not requested: the replay did not verify';
    if (why) { budget.settle(ticket, 'released'); await journal.append('review_settled', { ...base, status: why.split(':')[0].replace(' ', '-'), reason: why, ledger: 'released', review: null, receipt: null, evidence: pack.evidence }); continue; }
    if (retrySeat && !budget.tickets.has(ticket)) { if (budget.remaining('review') <= 0) { await journal.append('review_settled', { ...base, status: 'not-requested', reason: 'review budget exhausted', ledger: 'released', review: null, receipt: null, evidence: pack.evidence }); continue; } budget.tickets.set(ticket, { kind: 'review', state: 'reserved' }); }
    const disp = budget.dispatchReview(ticket);
    if (!disp.ok) { await journal.append('review_settled', { ...base, status: 'pending', reason: disp.reason, ledger: 'reserved', review: null, receipt: null, evidence: pack.evidence }); continue; }
    const request = reviewRequest({ runId: manifest.runId, matchId: match.matchId, seat, agent, pack, verification, reviewId });
    await journal.append('review_dispatched', { ...base });
    log(`review ${match.matchId} ${seat}…`);
    const res = await harness.review(request, manifest.deadlines.review);
    const ledger = res.status === 'arrived' ? 'settled' : res.status === 'refused' ? 'released' : res.status === 'unknown' || res.receipt?.outcome === 'deadline' ? 'unknown' : 'settled';
    budget.settle(ticket, ledger, res.receipt?.usage ?? null);
    const review = res.status === 'arrived' && res.receipt?.outcome === 'review' && res.receipt?.review_id === reviewId && res.receipt?.evidence_hash === base.evidenceHash ? res.review : null;
    const check = review ? checkReview(review, pack, seat, verification) : null;
    await journal.append('review_settled', { ...base, status: review ? 'reviewed' : 'failed', reason: review ? null : (res.receipt?.outcome ?? res.status) + (res.error ? ` (${res.error})` : ''), ledger, review, check, receipt: res.receipt ?? null, ms: Math.round(res.ms ?? 0), evidence: pack.evidence });
    if (review) for (const l of lessonsFrom(review, { runId: manifest.runId, matchId: match.matchId, seat, agent, reviewId, index: pack.index, profileId: manifest.game.profileId })) await journal.append('lesson_proposed', { runId: manifest.runId, matchId: match.matchId, lesson: l });
  }
  return { verification, stats };
}

/** Status for the CLI, the API and the viewer (a projection of the journal). */
export function status(journal) {
  const all = journal.all();
  const manifest = manifestOf(journal);
  const stats = all.filter((r) => r.type === 'stats_projected').map((r) => r.stats);
  const budget = Budget.fromJournal(manifest.limits, all).snapshot();
  const last = [...all].reverse().find((r) => ['run_started', 'run_stopped', 'run_finished'].includes(r.type));
  return { runId: manifest.runId, label: manifest.label, purpose: manifest.purpose, state: last?.type === 'run_finished' ? 'finished' : last?.type === 'run_stopped' ? 'stopped' : last?.type === 'run_started' ? 'started (or interrupted)' : 'created',
    records: all.length, chainBreak: journal.checkChain?.() ?? null, budget, summary: runStats(stats, manifest.schedule),
    matches: manifest.schedule.map((m) => ({ ...m, artifacts: artifacts(all, m.matchId) })) };
}

/** Which of the four artifacts exist for a match (complete / missing / unavailable / failed). */
export function artifacts(records, matchId) {
  const r = (t) => records.filter((x) => x.matchId === matchId && x.type === t);
  const term = r('match_terminated')[0], ver = r('replay_verified')[0];
  const rev = (s) => { const x = r('review_settled').filter((y) => y.seat === s).at(-1); return x ? x.status : term ? 'pending' : 'not yet'; };
  return { decisions: r('decision_admitted').length, replay: term ? (ver ? (ver.ok ? `verified (${ver.status})` : `failed: ${ver.problem ?? ver.reason}`) : 'unverified') : r('tick_resolved').length ? 'in progress' : 'not started',
    stats: r('stats_projected').length ? 'projected' : 'missing', reviewA: rev('A'), reviewB: rev('B'), lessons: records.filter((x) => x.type === 'lesson_proposed' && x.matchId === matchId).length };
}

/** A portable match export: manifest, replay, decisions, stats, both reviews, lessons and an index. */
export function exportMatch(records, matchId) {
  const manifest = records.find((r) => r.type === 'run_created').manifest;
  const sched = manifest.schedule.find((m) => m.matchId === matchId);
  const r = (t) => records.filter((x) => x.matchId === matchId && x.type === t);
  const reviews = Object.fromEntries(['A', 'B'].map((s) => [s, r('review_settled').filter((x) => x.seat === s)]));
  const replay = replayFromJournal(records, matchId);
  return { schema: 'hapa.versus.competition-match-export/v1', run: { runId: manifest.runId, manifestHash: manifest.manifestHash, adapter: manifest.adapter, actionScope: manifest.actionScope, planningSchedule: manifest.planningSchedule, game: manifest.game, owner: manifest.owner, agents: manifest.agents, limits: manifest.limits, deadlines: manifest.deadlines },
    match: sched, replay, replayHash: replay ? hashOf(replay) : null, decisions: r('decision_admitted'), intents: r('decision_intent').length, settled: r('decision_settled').map((x) => ({ decisionId: x.decisionId, ledger: x.ledger, status: x.result?.status, receiptOutcome: x.receipt?.outcome ?? null })),
    reconciliations: [...r('call_reconciled'), ...r('call_unreconciled')], verification: r('replay_verified').at(-1) ?? null, stats: r('stats_projected').at(-1)?.stats ?? null,
    reviews, lessons: r('lesson_proposed').map((x) => x.lesson), termination: r('match_terminated')[0] ?? null, artifacts: artifacts(records, matchId), opened: r('match_opened').length };
}
