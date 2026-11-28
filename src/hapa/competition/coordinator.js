/**
 * The presentation-free async match coordinator (design §2 "Async driver and recovery boundary").
 *
 * It drives the shared rules exactly as the table does: `beginCount`, the shared validator, and the
 * `resolveTick` generator, awaiting the responsible agent for each yielded choice and advancing the
 * generator exactly once per recorded answer. It never passes a Promise into the synchronous rules,
 * never duplicates resolution, and keeps the replay's Tick shape `{tick, plans, choices, fingerprint}`.
 *
 * Durability: a decision's intent (with its budget reservation and the heuristic stream before it)
 * is journaled before dispatch; its reply and admission are journaled before they are applied.
 * Reopening a match replays its resolved Ticks through the rules (no controller or model is called),
 * reuses every admitted decision, and treats a dispatched-but-unsettled call as unknown: it is never
 * silently re-issued; that decision plays the stored heuristic fallback, attributed as interrupted,
 * and the call keeps its reservation until reconciled.
 */
import { createSession, openTick } from '../rules/session.js';
import { beginCount, validatePlan, resolveTick, runTick, replayChooser } from '../rules/match.js';
import { stateFingerprint } from '../rules/state.js';
import { clone, fingerprint } from '../rules/encoding.js';
import { PhaseAgreement, agreementPolicy } from '../protocol/agreement.js';
import { PRODUCERS, hashOf, newId } from './contract.js';
import { explanationOf } from './agent.js';
import { DECISION_V2 } from './harness.js';

/** Which commands the model controlled: destinations for the parties it chose; everything else is heuristic. */
function commandProducers(commands, choice, decisionId) {
  return commands.map((c, i) => ({ index: i, type: c.type, partyId: c.partyId ?? null,
    producer: choice && c.type === 'set_destination' && c.partyId in choice ? PRODUCERS.model : PRODUCERS.heuristic, decision: choice && c.type === 'set_destination' && c.partyId in choice ? decisionId : null }));
}

/**
 * Play (or resume) one match. Returns { status: 'terminal'|'unfinished', outcome, reason }.
 * @param {{ journal: any, run: any, match: any, agents: { A: any, B: any }, harness: any|null, budget: any, stopRequested: () => boolean, profile: any, catalog: any, log?: (s: string) => void, reconcile?: { tries: number, intervalMs: number } }} o
 */
export async function playMatch(o) {
  const { journal, run, match, agents, harness, budget, profile, catalog } = o;
  const log = o.log ?? (() => {});
  const mine = (type) => journal.all().filter((r) => r.matchId === match.matchId && r.type === type);
  if (mine('match_terminated').length) return { status: 'already-terminated' };
  const session = createSession({ matchId: match.matchId, profile, catalog, seed: match.scenario.gameSeed,
    participants: Object.fromEntries(['A', 'B'].map((s) => [s, { participantId: agents[s].participantId, identityKind: 'competition_agent', label: `${agents[s].key} (${agents[s].instanceId})` }])),
    controllers: Object.fromEntries(['A', 'B'].map((s) => [s, { type: 'bot', revision: agents[s].config.adapter === agents[s].config.heuristic ? agents[s].config.heuristic : `${agents[s].config.adapter}+${agents[s].config.heuristic}` }])) });
  const { state, ctx } = session;
  for (const s of ['A', 'B']) agents[s].bind(s, match.scenario.botSeeds[s]);
  if (match.replayManifestHash && hashOf(session.manifest) !== match.replayManifestHash) throw new Error('the match manifest differs from the admitted one (rules/content changed); refusing to continue');
  // reopen: recompute resolved Ticks from the record (no controller, no model), restore the streams
  const resolved = mine('tick_resolved');
  for (const t of resolved) {
    const minted = beginCount(state, ctx);
    const r = runTick(state, ctx, t.replayTick.plans, replayChooser(t.replayTick.choices));
    session.events.push(...minted, ...r.events);
    if (stateFingerprint(state) !== t.replayTick.fingerprint) throw new Error(`reopen diverged at Tick ${t.replayTick.tick}`);
    session.replay.ticks.push(t.replayTick);
  }
  if (resolved.length) { const last = resolved.at(-1); for (const s of ['A', 'B']) agents[s].bot.rng = last.botRng[s]; log(`reopened ${match.matchId} at Tick ${state.tick}`); }
  const decided = new Map(mine('decision_admitted').map((r) => [r.decisionId, r]));
  const intents = new Map(mine('decision_intent').map((r) => [r.decisionId, r]));
  const settled = new Map(mine('decision_settled').map((r) => [r.decisionId, r]));
  const epoch = (mine('match_opened').length) + 1;
  await journal.append('match_opened', { runId: run.runId, matchId: match.matchId, epoch, fromTick: state.tick });
  const live = () => !o.stopRequested();

  /** One decision, journaled: reuse an admitted record; otherwise intent → dispatch → settle → admit. */
  const decide = async (seat, kind, did, makeFallback, packetOf, buildRequest, admit) => {
    const agent = agents[seat], bot = agent.bot;
    const prior = decided.get(did);
    if (prior) { bot.rng = prior.botRngAfter; return prior; }
    const intent = intents.get(did);
    if (intent) bot.rng = intent.botRngBefore;
    const rngBefore = bot.rng, fp = stateFingerprint(state);
    const fallback = makeFallback(); // stored before any request
    const packet = packetOf(fallback);
    const base = { runId: run.runId, matchId: match.matchId, decisionId: did, tick: state.tick, kind, seat, agentKey: agent.key, agentInstanceId: agent.instanceId, agentConfigHash: agent.configHash, stateFingerprint: fp, epoch };
    let producer, outcome, reason = null, answer = fallback, choice = null, explanation = null, attempted = null, exec = null, requestId = null, packetHash = packet ? hashOf(packet.decisions ?? packet) : null;
    if (packet?.forced) { producer = PRODUCERS.forced; outcome = 'rule-forced'; reason = packet.forced; }
    else if (!packet) { producer = PRODUCERS.heuristic; outcome = kind === 'plan' ? 'no-model-decision' : 'no-prepared-counter'; reason = kind === 'plan' ? 'no party had a destination choice this Tick' : 'the heuristic prepared no counter (outside the model scope)'; }
    else if (agent.mode !== 'model') { producer = PRODUCERS.heuristic; outcome = 'heuristic-contestant'; }
    else if (intent && !settled.has(did)) {
      // dispatched before an interruption with no recorded reply: never re-issued
      producer = PRODUCERS.interrupted; outcome = 'dispatch-unknown'; reason = 'the run stopped after this request was sent; its reply was never recorded'; requestId = intent.requestId;
      // its reservation is held (unknown) until the owner reports the request is no longer active
      if (budget.tickets.get(did)?.state === 'unknown') await reconcile(did, intent.requestId);
    } else {
      const res0 = settled.get(did);
      let res;
      if (res0) { res = res0.result; requestId = intent.requestId; }
      else {
        const ok = budget.reserve(did);
        if (!ok.ok) { producer = PRODUCERS.held; outcome = 'inference-not-dispatched'; reason = ok.reason; }
        else {
          requestId = globalThis.crypto.randomUUID();
          const request = buildRequest(packet, { runId: run.runId, matchId: match.matchId, epoch, phaseId: kind === 'plan' ? 'plan' : did.split('.').at(-1).replace(/[^A-Za-z0-9:._-]/g, '.'), requestId, choiceId: kind === 'plan' ? null : did.split('.').at(-1) });
          await journal.append('decision_intent', { ...base, requestId, ticket: did, packetHash, inputHash: request.ref.input_hash, requestSchema: request.schema, botRngBefore: rngBefore });
          res = await harness.decide(request, agent.deadlines[kind]);
          const ledger = res.status === 'arrived' ? 'settled' : res.status === 'refused' ? 'released' : res.status === 'unknown' || res.receipt?.outcome === 'deadline' || res.receipt?.outcome === 'cancelled' ? 'unknown' : 'settled';
          res = { ...res, request: { ref: request.ref, schema: request.schema } };
          budget.settle(did, ledger, res.receipt?.usage ?? null);
          await journal.append('decision_settled', { ...base, requestId, ticket: did, ledger, result: res, receipt: res.receipt ?? null });
          if (ledger === 'unknown') await reconcile(did, requestId);
        }
      }
      if (res && !producer) {
        // fenced after the await: the same match, epoch, Tick and state
        if (stateFingerprint(state) !== fp || state.tick !== base.tick || !live()) { producer = PRODUCERS.fallback; outcome = 'rejected-fenced'; }
        else {
          const a = admit(packet, res);
          attempted = explanationOf(res.proposal, packet, res.request?.schema);
          exec = { status: res.status, ms: Math.round(res.ms ?? 0), receiptOutcome: res.receipt?.outcome ?? null, latencyMs: res.receipt?.latency_ms ?? null, usage: res.receipt?.usage ?? null, served: res.receipt?.served ?? null, provider: res.receipt?.provider ?? null, outputHash: res.receipt?.output_hash ?? null, policyHash: res.receipt?.policy_hash ?? null };
          if (a.answer !== undefined || a.commands) { producer = PRODUCERS.model; outcome = 'admitted'; answer = a.commands ?? a.answer; choice = a.choice ?? null; explanation = attempted; attempted = null; }
          else { producer = PRODUCERS.fallback; outcome = a.outcome; reason = a.reason ?? (a.errors ? a.errors.join('; ') : null); }
        }
      }
    }
    if (!explanation) explanation = { kind: 'none', reason: producer === PRODUCERS.forced ? 'rule-forced: only one legal answer' : producer === PRODUCERS.heuristic ? 'heuristic decision (no model rationale exists)' : 'the model\'s proposal was not executed; the stored heuristic fallback played', attempted };
    const rec = await journal.append('decision_admitted', { ...base, requestId, packetHash, producer, outcome, reason, answer, answerHash: fingerprint(answer), choice, explanation, execution: exec,
      commandProducers: kind === 'plan' ? commandProducers(answer, producer === PRODUCERS.model ? choice : null, did) : null, offered: packet && !packet.forced ? (packet.decisions ?? packet) : null,
      botRngBefore: rngBefore, botRngAfter: bot.rng, explanationSchema: schemaOf(agent) });
    decided.set(did, rec);
    return rec;
  };
  const schemaOf = (agent) => (agent.mode === 'model' ? (agent.caps?.explained ? DECISION_V2 : 'hapa.versus.decision-request/v1') : null);

  /** Wait (bounded) for the owner to release an unknown call; the slot stays held otherwise. */
  const reconcile = async (ticket, requestId) => {
    await harness.cancel?.(requestId);
    const rc = o.reconcile ?? { tries: 30, intervalMs: 2000 };
    for (let i = 0; i < rc.tries; i++) {
      const st = await harness.status?.().catch(() => null);
      if (st && st.active === 0) {
        budget.settle(ticket, 'settled');
        await journal.append('call_reconciled', { runId: run.runId, matchId: match.matchId, ticket, requestId, ledger: 'settled', note: 'the owner reports no active request; backend compute stop is not proven' });
        return true;
      }
      await new Promise((r) => setTimeout(r, rc.intervalMs));
    }
    await journal.append('call_unreconciled', { runId: run.runId, matchId: match.matchId, ticket, requestId, note: `still active after ${Math.round((rc.tries * rc.intervalMs) / 1000)} s; the slot stays held` });
    return false;
  };

  while (!state.outcome && state.tick < run.limits.ticksPerGame) {
    if (!live()) return await terminate('stopped', 'stop requested; the game is incomplete');
    if (budget.wallExceeded()) return await terminate('budget', 'wall-time limit reached');
    budget.bytes = journal.bytes?.() ?? budget.bytes;
    const storage = budget.storageRefusal(0);
    if (storage) return await terminate('budget', storage);
    const minted = openTick(session);
    const tick = state.tick;
    // one-pass planning: both observations come from this same boundary (the state does not change while planning)
    const plans = {};
    for (const seat of ['A', 'B']) {
      const agent = agents[seat];
      const rec = await decide(seat, 'plan', `${match.matchId}.T${tick}.${seat}.plan`,
        () => agent.bot.plan(state, ctx),
        () => agent.planPacket(state, ctx),
        (packet, ref) => agent.request('plan', ref, state, ctx, packet.decisions),
        (packet, res) => agent.admitPlan(state, ctx, packet, res, res.request));
      plans[seat] = rec.answer;
      if (state.tick !== tick) throw new Error('state advanced during planning');
    }
    // publish and commit through the profile's recorded agreement policy (public plans)
    const agreement = new PhaseAgreement({ matchId: match.matchId, count: tick, phaseId: 'plan', priorStateHash: stateFingerprint(state), policy: agreementPolicy(profile) });
    let seq = 0;
    const rec = (seat, type, payload) => agreement.receive(seat, { matchId: match.matchId, count: tick, phaseId: 'plan', priorStateHash: stateFingerprint(state), authorId: agents[seat].instanceId, authorSequence: ++seq, type, payload });
    for (const s of ['A', 'B']) rec(s, 'plan', { planRevision: 1, commands: plans[s] });
    for (const s of ['A', 'B']) rec(s, 'ready', agreement.readyPayload(s));
    if (!agreement.locked) throw new Error(`agreement did not lock (${agreement.errors.join('; ') || agreement.policy})`);
    const accepted = {};
    for (const s of ['A', 'B']) accepted[s] = validatePlan(state, ctx, s, agreement.locked[s]).accepted;
    // resolve: await each yielded choice from its owning seat, advance the generator once per answer
    const gen = resolveTick(state, ctx, accepted);
    const answers = [];
    let step = gen.next();
    while (!step.done) {
      const req = step.value, agent = agents[req.seat];
      const r = await decide(req.seat, 'response', `${match.matchId}.T${tick}.${req.choiceId}`,
        () => agent.bot.choose(req, state, ctx),
        (prepared) => (req.kind === 'response' && !req.options?.cards?.length ? { forced: 'the seat holds no response card: Pass is the only answer' } : (() => { const d = agent.responseDecisions(state, ctx, req, prepared); return d ? { decisions: d, prepared } : null; })()),
        (packet, ref) => agent.request('response', ref, state, ctx, packet.decisions),
        (packet, res) => {
          if (res.status !== 'arrived') return { outcome: `${res.status}-fallback`, reason: res.error ?? null };
          if (res.receipt?.request_id !== res.request.ref.request_id || res.receipt?.input_hash !== res.request.ref.input_hash) return { outcome: 'rejected-mismatched-receipt' };
          const cs = res.proposal?.choices;
          if (!Array.isArray(cs) || cs.length !== 1 || cs[0].decision !== 'd1' || !['pass', 'counter'].includes(cs[0].option)) return { outcome: 'rejected-invalid-choice' };
          return { answer: cs[0].option === 'pass' ? { pass: true } : packet.prepared };
        });
      answers.push(r.answer ?? { pass: true });
      step = gen.next(r.answer ?? { pass: true });
    }
    session.events.push(...minted, ...step.value);
    const replayTick = { tick, plans: clone(accepted), choices: answers, fingerprint: stateFingerprint(state) };
    session.replay.ticks.push(replayTick);
    await journal.append('tick_resolved', { runId: run.runId, matchId: match.matchId, replayTick, botRng: { A: agents.A.bot.rng, B: agents.B.bot.rng }, events: step.value.length + minted.length, budget: budget.snapshot() });
    log(`${match.matchId} Tick ${tick} resolved`);
  }
  return await terminate(state.outcome ? 'rules' : 'tick_budget', state.outcome ? null : `Tick limit ${run.limits.ticksPerGame} reached`);

  async function terminate(reason, note) {
    const outcome = state.outcome ?? { result: 'unfinished', reason, tick: state.tick };
    session.replay.outcome = outcome;
    session.replay.finalFingerprint = stateFingerprint(state);
    await journal.append('match_terminated', { runId: run.runId, matchId: match.matchId, pairId: match.pairId, reason, note, terminal: !!state.outcome, outcome, finalFingerprint: session.replay.finalFingerprint, ticks: state.tick, budget: budget.snapshot() });
    return { status: state.outcome ? 'terminal' : 'unfinished', outcome, reason, session };
  }
}

/** The authoritative replay of a match, assembled from its journal records (existing wire shape). */
export function replayFromJournal(records, matchId) {
  const adm = records.find((r) => r.type === 'match_admitted' && r.matchId === matchId);
  if (!adm) return null;
  const term = records.find((r) => r.type === 'match_terminated' && r.matchId === matchId);
  return { schemaVersion: 1, kind: 'hapa-versus-replay', manifest: adm.replayManifest, initialFingerprint: adm.initialFingerprint,
    ticks: records.filter((r) => r.type === 'tick_resolved' && r.matchId === matchId).map((r) => r.replayTick),
    ...(term ? { outcome: term.outcome, finalFingerprint: term.finalFingerprint } : {}) };
}

export { newId };
