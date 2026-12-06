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
import { COMPETITION_SCHEMA, ADAPTER_REVISION, ACTION_SCOPE, PLANNING_SCHEDULE, OBSERVATION_REVISION, HEURISTIC_REVISION, hashOf, newId } from './contract.js';
import { CompetitionAgent } from './agent.js';
import { Budget } from './budget.js';
import { capabilitiesOf } from './harness.js';
import { playMatch, replayFromJournal } from './coordinator.js';
import { verifyMatch } from './verify.js';
import { matchStats, runStats } from './stats.js';
import { evidencePack, reviewRequest, lessonsFrom, EVIDENCE_REVISION } from './review.js';
import { attribution, lookupFor, checkReview2, checkStructured, lessonEligibility, auditRecords, reviewState, lessonStates, CHECKS_REVISION, CLAIMS_REVISION } from './trust.js';
import { behaviorOf, behaviorDiff, ownerBehavior, modelParticipants, BEHAVIOR_REVISION } from './behavior.js';
import { integrityOf } from './journal.js';
import { truthLabels } from './truth.js';
import { sendSummary } from './summary.js';

export const DEFAULT_DEADLINES = Object.freeze({ plan: 90000, response: 45000, review: 240000 });

/** Build the agent instances a run manifest declares (the same frozen configuration on every reopen). */
function agentsOf(manifest) {
  const out = {};
  for (const [key, a] of Object.entries(manifest.agents)) {
    const ag = new CompetitionAgent({ key, instanceId: a.instanceId, mode: a.mode, participantId: a.participantId, participantRevision: a.participantRevision, caps: manifest.owner?.capabilities ?? null, deadlines: manifest.deadlines, capsule: a.capsule ?? null });
    if (ag.configHash !== a.configHash) throw new Error(`agent ${key}'s configuration hash changed (${a.configHash} → ${ag.configHash}); a frozen run cannot continue with a different contestant`);
    out[key] = ag;
  }
  return out;
}

/**
 * Create and freeze a run. The schedule plays each scenario twice with the contestants' seats
 * reversed; game seed, heuristic seeds and replicate identity are separate fields.
 * @param {{ journal: any, harness?: any, source: any, sourceDigest?: string|null, profileId: string, agents: Record<string, { mode: 'model'|'heuristic', participantId: string, participantRevision: string }>, pairs: [string, string][], scenarios: { gameSeed: number, botSeeds?: { A: number, B: number } }[], limits: any, deadlines?: any, purpose?: 'evaluation'|'development', label?: string }} o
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
    if (a.capsule) {
      if (!caps.capsules) throw new Error(`agent ${key} carries a strategy capsule, but the inference owner offers no capsule decision (decision-request/v3)`);
      if (!caps.capsules.approved.includes(hashOf(a.capsule.text))) throw new Error(`agent ${key}'s strategy capsule (${hashOf(a.capsule.text).slice(0, 16)}…) is not on the owner's approved list; the owner admits capsules, not this host`);
    }
  }
  const runId = newId('run');
  const manifest = { schema: COMPETITION_SCHEMA, runId, label: o.label ?? null, purpose: o.purpose ?? 'evaluation', frozen: true, source: o.source, createdAt: new Date().toISOString(),
    game: { profileId: o.profileId, profileFingerprint: hashOf(profile), rulesVersion: profile.rulesVersion, catalogFingerprint: hashOf(CATALOG), agreementPolicy: agreementPolicy(profile) },
    adapter: ADAPTER_REVISION, actionScope: ACTION_SCOPE, observation: OBSERVATION_REVISION, planningSchedule: PLANNING_SCHEDULE,
    owner: caps ? { capabilities: caps, statusDigest: hashOf(status) } : null, deadlines, limits: { ...o.limits, games: Math.min(o.limits.games ?? Infinity, o.scenarios.length * o.pairs.length * 2) },
    agents: {}, schedule: [] };
  for (const [key, a] of Object.entries(o.agents)) {
    const ag = new CompetitionAgent({ key, instanceId: newId(`agent-${key}`), mode: a.mode, participantId: a.participantId, participantRevision: a.participantRevision, caps, deadlines, capsule: a.capsule ?? null });
    manifest.agents[key] = { instanceId: ag.instanceId, mode: a.mode, participantId: a.participantId, participantRevision: a.participantRevision, config: ag.config, configHash: ag.configHash, ...(a.capsule ? { capsule: { ...a.capsule } } : {}) };
  }
  let replicate = 0;
  for (const [x, y] of o.pairs) for (const sc of o.scenarios) {
    const pairId = newId('pair');
    const scenario = { scenarioId: `seed-${sc.gameSeed}`, gameSeed: sc.gameSeed, botSeeds: sc.botSeeds ?? { A: sc.gameSeed * 2 + 1, B: sc.gameSeed * 2 + 2 } };
    for (const [a, b] of [[x, y], [y, x]]) manifest.schedule.push({ matchId: newId('match'), pairId, replicate: replicate++, scenario, seats: { A: a, B: b } });
  }
  manifest.limits.games = Math.min(manifest.limits.games, manifest.schedule.length);
  manifest.behavior = behaviorOf({ profileId: o.profileId, agents: manifest.agents, ownerCaps: caps, sourceDigest: o.sourceDigest ?? null });
  manifest.manifestHash = hashOf({ ...manifest, createdAt: undefined });
  await o.journal.append('run_created', { runId, manifest });
  return manifest;
}

export const manifestOf = (journal) => journal.all().find((r) => r.type === 'run_created')?.manifest;

/**
 * Play the schedule (or continue it) until done, stopped or out of budget; finalize each match
 * (verify, stats, two independent reviews, lessons). Returns the run status.
 */
export async function runSchedule({ journal, harness, stopRequested = () => false, log = () => {}, source = null, sourceDigest = null, reconcile = undefined }) {
  // integrity first: no inference proceeds from a broken or mismatched record (AI-R06)
  const integ = integrityOf(journal.all());
  if (!integ.ok) return { ...status(journal), refused: `journal integrity fault: ${integ.faults[0].fault} (record ${integ.faults[0].at})` };
  const manifest = manifestOf(journal);
  const agents = agentsOf(manifest);
  const budget = Budget.fromJournal(manifest.limits, journal.all());
  const profile = profileById(manifest.game.profileId);
  // frozen evaluation: the behavior fingerprint (game, action space, source, owner policy/serving) must match (AI-R03)
  const gate = async (when) => {
    const b = await behaviorCheck(manifest, harness, sourceDigest);
    if (b.ok) return null;
    await journal.append('run_refused', { runId: manifest.runId, when, reason: b.reason, diff: b.diff, frozenDigest: b.frozen?.digest ?? null, currentDigest: b.current?.digest ?? null });
    return { ...status(journal), refused: b.reason, diff: b.diff };
  };
  const refusedAtStart = await gate('start');
  if (refusedAtStart) return refusedAtStart;
  await journal.append('run_started', { runId: manifest.runId, budget: budget.snapshot(), source, frozenSource: manifest.source?.commit ?? null, behaviorDigest: manifest.behavior?.digest ?? null });
  for (const m of manifest.schedule) {
    if (stopRequested()) { await journal.append('run_stopped', { runId: manifest.runId, reason: 'stop requested', budget: budget.snapshot() }); return status(journal); }
    const recs = journal.all().filter((r) => r.matchId === m.matchId);
    const terminated = recs.some((r) => r.type === 'match_terminated');
    if (!terminated) { const refused = await gate(recs.some((r) => r.type === 'match_admitted') ? `resume ${m.matchId}` : `admit ${m.matchId}`); if (refused) return refused; }
    if (!recs.some((r) => r.type === 'match_admitted')) {
      budget.bytes = journal.bytes?.() ?? budget.bytes;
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
      const r = await playMatch({ journal, run: manifest, match: { ...m, replayManifestHash: adm.replayManifestHash }, agents: { A: agents[m.seats.A], B: agents[m.seats.B] }, harness, budget, profile, catalog: CATALOG, stopRequested, log, reconcile });
      log(`${m.matchId}: ${r.status} ${JSON.stringify(r.outcome ?? {})}`);
      if (r.status === 'unfinished' && r.reason === 'stopped') { await journal.append('run_stopped', { runId: manifest.runId, reason: 'stop requested mid-game', matchId: m.matchId, budget: budget.snapshot() }); return status(journal); }
    }
    await finalizeMatch({ journal, manifest, match: m, agents, harness, budget, log });
  }
  await journal.append('run_finished', { runId: manifest.runId, budget: budget.snapshot() });
  return status(journal);
}

/** Verify, project stats, and (once) ask each seat for its own review; idempotent per artifact. */
export async function finalizeMatch({ journal, manifest, match, agents, harness, budget, log = () => {}, retrySeat = null, structured: o_structured = null }) {
  const mine = (type) => journal.all().filter((r) => r.matchId === match.matchId && r.type === type);
  const replay = replayFromJournal(journal.all(), match.matchId);
  const termination = mine('match_terminated')[0];
  const verification = verifyMatch(replay);
  if (!mine('replay_verified').length) await journal.append('replay_verified', { runId: manifest.runId, matchId: match.matchId, ok: verification.ok, status: verification.status, problem: verification.problem, ticks: verification.ticks, finalFingerprint: verification.finalFingerprint, outcome: verification.outcome ?? null });
  const seatAgents = { A: agents[match.seats.A], B: agents[match.seats.B] };
  const decisions = mine('decision_admitted');
  const stats = matchStats({ replay, verification, decisions, seats: seatAgents, termination });
  if (!mine('stats_projected').length) await journal.append('stats_projected', { runId: manifest.runId, matchId: match.matchId, statsHash: hashOf(stats), stats });
  // two independent reviews: each sees only its own pack; a failure leaves the verified game intact.
  // Without `retrySeat`, a seat is reviewed once (a pending reservation is dispatched when the slot
  // frees). With `retrySeat`, an explicit new attempt is made for that seat: a new review ID linked
  // to its predecessor, the current evidence/check revisions, a finite budget — never a replay.
  const attrib = attribution(decisions);
  for (const seat of ['A', 'B']) {
    if (retrySeat && retrySeat !== seat) continue;
    const done = mine('review_settled').filter((r) => r.seat === seat);
    const latest = done.at(-1);
    if (!retrySeat && latest && latest.status !== 'pending') continue;
    const agent = seatAgents[seat];
    const retry = !!retrySeat;
    const ticket = latest?.status === 'pending' && !retry ? latest.ticket : retry ? `review:${match.matchId}:${seat}:retry${done.length}` : `review:${match.matchId}:${seat}`;
    const pack = evidencePack({ seat, stats, decisions, events: verification.events, manifest: replay.manifest, agents: seatAgents, termination, attrib });
    const reviewId = newId('review');
    const base = { runId: manifest.runId, matchId: match.matchId, seat, reviewId, ticket, retry, agentKey: agent.key, agentInstanceId: agent.instanceId, agentConfigHash: agent.configHash,
      predecessor: [...done].reverse().find((r) => r.review)?.reviewId ?? latest?.reviewId ?? null, evidenceRevision: EVIDENCE_REVISION, checksRevision: CHECKS_REVISION,
      evidenceHash: hashOf(pack.evidence), selection: pack.selection, citations: pack.citations.length, index: pack.index };
    let why = null;
    if (agent.mode !== 'model') why = 'not-applicable: a heuristic contestant has no reviewer';
    else if (!manifest.owner?.capabilities?.review) why = 'unavailable: the inference owner offers no completed-game review operation';
    else if (!verification.ok) why = 'not-requested: the replay did not verify';
    if (why) { budget.settle(ticket, 'released'); await journal.append('review_settled', { ...base, status: why.split(':')[0], reason: why, ledger: 'released', review: null, receipt: null, evidence: pack.evidence }); continue; }
    if (retry) {
      // a post-hoc artifact: the owner's current review policy is recorded beside the frozen one
      const st = await harness?.status?.().catch(() => null);
      base.reviewerNow = st ? ownerBehavior(capabilitiesOf(st))?.reviewOp ?? null : null;
      base.reviewerFrozen = ownerBehavior(manifest.owner?.capabilities)?.reviewOp ?? null;
      const res = budget.reserveReview(ticket);
      if (!res.ok) { await journal.append('review_settled', { ...base, status: 'not-requested', reason: res.reason, ledger: 'released', review: null, receipt: null, evidence: pack.evidence }); continue; }
      await journal.append('review_reserved', { runId: manifest.runId, matchId: match.matchId, seat, ticket, reviewId });
    }
    const disp = budget.dispatchReview(ticket);
    if (!disp.ok) { await journal.append('review_settled', { ...base, status: 'pending', reason: disp.reason, ledger: 'reserved', review: null, receipt: null, evidence: pack.evidence }); continue; }
    // review v2 (structured claims) when the owner offers it now; a retry can opt in with `structured`
    const structured = !!(o_structured ?? manifest.owner?.capabilities?.structuredReview);
    const request = reviewRequest({ runId: manifest.runId, matchId: match.matchId, seat, agent, pack, verification, reviewId, structured });
    await journal.append('review_dispatched', { ...base });
    log(`review ${match.matchId} ${seat}${retry ? ' (retry)' : ''}…`);
    const res = await harness.review(request, manifest.deadlines.review);
    const ledger = res.status === 'arrived' ? 'settled' : res.status === 'refused' ? 'released' : res.status === 'unknown' || res.receipt?.outcome === 'deadline' ? 'unknown' : 'settled';
    budget.settle(ticket, ledger, res.receipt?.usage ?? null);
    const review = res.status === 'arrived' && res.receipt?.outcome === 'review' && res.receipt?.review_id === reviewId && res.receipt?.evidence_hash === base.evidenceHash ? res.review : null;
    const lookup = lookupFor({ decisions, events: verification.events, seat });
    const check = review ? (structured ? checkStructured(review, { seat, lookup, outcome: verification.outcome }) : checkReview2(review, { seat, lookup, outcome: verification.outcome })) : null;
    const acceptance = check?.acceptance ?? null;
    await journal.append('review_settled', { ...base, requestSchema: request.schema, ...(structured ? { checksRevision: CLAIMS_REVISION } : {}), status: review ? 'received' : 'failed', acceptance, reason: review ? null : (res.receipt?.outcome ?? res.status) + (res.error ? ` (${res.error})` : ''), ledger, review, check, receipt: res.receipt ?? null, ms: Math.round(res.ms ?? 0), evidence: pack.evidence });
    if (review) for (const l of lessonsFrom(review, { runId: manifest.runId, matchId: match.matchId, seat, agent, reviewId, index: pack.index, profileId: manifest.game.profileId, structured })) {
      const e = lessonEligibility(acceptance, l, check);
      await journal.append('lesson_proposed', { runId: manifest.runId, matchId: match.matchId, lesson: { ...l, eligibility: e.eligibility, eligibilityReason: e.reason } });
    }
  }
  // one Second Brain summary per game, through the Harness (never a condition of play)
  await sendSummary({ journal, harness, manifest, match, agents, verification, replay, termination, log });
  return { verification, stats };
}

/** Status for the CLI, the API and the viewer (a projection of the journal). */
export function status(journal) {
  const all = journal.all();
  const manifest = manifestOf(journal);
  const integrity = integrityOf(all);
  const stats = all.filter((r) => r.type === 'stats_projected').map((r) => r.stats);
  const budget = Budget.fromJournal(manifest.limits, all).snapshot();
  const last = [...all].reverse().find((r) => ['run_started', 'run_stopped', 'run_finished', 'run_refused'].includes(r.type));
  const starts = all.filter((r) => r.type === 'run_started');
  const sources = [...new Set(starts.map((r) => r.source?.commit).filter(Boolean))];
  const frozen = manifest.source?.commit ?? null;
  const lessons = lessonStates(all);
  return { runId: manifest.runId, label: manifest.label, purpose: manifest.purpose,
    state: last?.type === 'run_finished' ? 'finished' : last?.type === 'run_stopped' ? 'stopped' : last?.type === 'run_refused' ? `refused: ${last.reason}` : last?.type === 'run_started' ? 'started (or interrupted)' : 'created',
    records: all.length, chainBreak: integrity.firstFault, integrity, budget, behavior: manifest.behavior ? { revision: manifest.behavior.revision, digest: manifest.behavior.digest } : { revision: 'legacy (recorded before behavior fingerprints)', digest: null },
    cohort: sources.some((c) => c !== frozen) ? `cross-version: resumed on ${sources.filter((c) => c !== frozen).join(', ')} (frozen ${frozen}); not one pristine evaluation cohort` : 'single source',
    lessons: { total: lessons.length, eligible: lessons.filter((l) => l.eligibility === 'eligible-hypothesis').length, quarantined: lessons.filter((l) => l.eligibility === 'quarantined').length, unassessed: lessons.filter((l) => l.eligibility === 'unassessed').length },
    summary: runStats(stats, manifest.schedule),
    matches: manifest.schedule.map((m) => ({ ...m, artifacts: artifacts(all, m.matchId) })) };
}

/** Which of the four artifacts exist for a match (complete / missing / unavailable / failed). */
export function artifacts(records, matchId) {
  const r = (t) => records.filter((x) => x.matchId === matchId && x.type === t);
  const term = r('match_terminated')[0], ver = r('replay_verified')[0];
  const rev = (s) => { const st = reviewState(records, matchId, s); return st.label ?? (term ? 'pending' : 'not yet'); };
  const ls = lessonStates(records, matchId);
  return { decisions: r('decision_admitted').length, replay: term ? (ver ? (ver.ok ? `verified (${ver.status})` : `failed: ${ver.problem ?? ver.reason}`) : 'unverified') : r('tick_resolved').length ? 'in progress' : 'not started',
    stats: r('stats_projected').length ? 'projected' : 'missing', reviewA: rev('A'), reviewB: rev('B'), lessons: ls.length, eligibleLessons: ls.filter((l) => l.eligibility === 'eligible-hypothesis').length };
}

/**
 * A portable match export: manifest, replay, decisions, stats, every review attempt with its
 * acceptance, lessons with eligibility, audits and an index. Refuses a projection whose integrity
 * check fails (AI-R06): a broken record is never exported as verified.
 */
export function exportMatch(records, matchId) {
  const integrity = integrityOf(records);
  if (!integrity.ok) throw Object.assign(new Error(`quarantined: journal integrity fault (${integrity.faults[0].fault}, record ${integrity.faults[0].at})`), { code: 'integrity', integrity });
  const manifest = records.find((r) => r.type === 'run_created').manifest;
  const sched = manifest.schedule.find((m) => m.matchId === matchId);
  const r = (t) => records.filter((x) => x.matchId === matchId && x.type === t);
  const reviews = Object.fromEntries(['A', 'B'].map((s) => [s, r('review_settled').filter((x) => x.seat === s)]));
  const reviewStates = Object.fromEntries(['A', 'B'].map((s) => [s, reviewState(records, matchId, s)]));
  const replay = replayFromJournal(records, matchId);
  // derived truth labels (truth-labels/1) per attempt: never stored, never changing the record
  const truth = Object.fromEntries(['A', 'B'].map((s) => [s, reviews[s].filter((x) => x.review).map((x) => { const a = reviewStates[s].attempts.find((y) => y.reviewId === x.reviewId); return { reviewId: x.reviewId, ...truthLabels(x.review, a?.check ?? null, a?.acceptance ?? null) }; })]));
  return { schema: 'hapa.versus.competition-match-export/v2', integrity, run: { runId: manifest.runId, manifestHash: manifest.manifestHash, adapter: manifest.adapter, actionScope: manifest.actionScope, planningSchedule: manifest.planningSchedule, game: manifest.game, owner: manifest.owner, agents: manifest.agents, limits: manifest.limits, deadlines: manifest.deadlines, behavior: manifest.behavior ?? null },
    match: sched, replay, replayHash: replay ? hashOf(replay) : null, decisions: r('decision_admitted'), intents: r('decision_intent').length, settled: r('decision_settled').map((x) => ({ decisionId: x.decisionId, ledger: x.ledger, status: x.result?.status, receiptOutcome: x.receipt?.outcome ?? null })),
    reconciliations: [...r('call_reconciled'), ...r('call_unreconciled')], verification: r('replay_verified').at(-1) ?? null, stats: r('stats_projected').at(-1)?.stats ?? null,
    reviews, reviewStates, truth, audits: r('review_audit'), lessons: lessonStates(records, matchId), termination: r('match_terminated')[0] ?? null, artifacts: artifacts(records, matchId), opened: r('match_opened').length };
}

/** The frozen behavior fingerprint (or, for a legacy run, the parts its manifest recorded). */
export function frozenBehavior(manifest) {
  if (manifest.behavior) return manifest.behavior;
  const parts = { game: { profileId: manifest.game.profileId, profile: manifest.game.profileFingerprint, content: manifest.game.catalogFingerprint, rules: manifest.game.rulesVersion, agreement: manifest.game.agreementPolicy },
    action: { adapter: manifest.adapter, scope: hashOf(manifest.actionScope), observation: manifest.observation, planning: manifest.planningSchedule, heuristic: HEURISTIC_REVISION },
    agents: Object.fromEntries(Object.entries(manifest.agents).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, a]) => [k, a.configHash])),
    owner: Object.values(manifest.agents).some((a) => a.mode === 'model') ? ownerBehavior(manifest.owner?.capabilities, modelParticipants(manifest.agents)) : null, source: null };
  return { revision: `${BEHAVIOR_REVISION} (reconstructed for a legacy run; source not recorded)`, parts, digest: hashOf(parts) };
}

/**
 * Compare the current behavior with the frozen one. `sourceDigestNow` is the current digest of the
 * behavior source files (null skips the source part for legacy runs that never recorded one).
 */
export async function behaviorCheck(manifest, harness, sourceDigestNow) {
  const frozen = frozenBehavior(manifest);
  const needsOwner = Object.values(manifest.agents).some((a) => a.mode === 'model');
  let caps = null;
  if (needsOwner) {
    const st = await harness?.status?.().catch((e) => ({ error: e.code ?? e.message }));
    if (!st || st.error) return { ok: false, reason: `the inference owner is unavailable (${st?.error ?? 'none'})`, diff: ['owner'], frozen };
    caps = capabilitiesOf(st);
  }
  const current = behaviorOf({ profileId: manifest.game.profileId, agents: manifest.agents, ownerCaps: caps, sourceDigest: frozen.parts.source == null ? null : sourceDigestNow ?? null });
  const diff = behaviorDiff(frozen.parts, current.parts);
  return diff.length ? { ok: false, reason: `behavior differs from the frozen run (${diff.join(', ')}); start a new run for a new configuration`, diff, frozen, current } : { ok: true, frozen, current };
}

/** Append audit and lesson-eligibility records for historical reviews (nothing is rewritten). */
export async function auditRun(journal) {
  const all = journal.all();
  const cache = new Map();
  const verifyOf = (mid) => { if (!cache.has(mid)) cache.set(mid, verifyMatch(replayFromJournal(all, mid))); return cache.get(mid); };
  const out = auditRecords(all, verifyOf);
  for (const r of out) await journal.append(r.type, r.body);
  return { appended: out.length, audits: out.filter((r) => r.type === 'review_audit').map((r) => ({ matchId: r.body.matchId, seat: r.body.seat, acceptance: r.body.acceptance, flags: r.body.check.flags.length })), lessons: out.filter((r) => r.type === 'lesson_eligibility').length };
}

/** An explicit, journaled grant of extra review capacity (finite; for retries). */
export async function grantReviews(journal, grant, reason) {
  if (!Number.isSafeInteger(grant) || grant < 1 || grant > 20) throw new Error('a grant is a small positive whole number (1–20)');
  return journal.append('review_budget_granted', { runId: manifestOf(journal).runId, grant, reason: String(reason ?? 'explicit review retry') });
}
