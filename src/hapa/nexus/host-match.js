/**
 * One Silicon Nexus demo match: the host is the authority (NEX-07/08/09/11, TEL-01/03).
 *
 * Seat A is a public browser visitor; seat B is an admitted local agent. The shared headless rules
 * run here: every visitor plan is checked by `validatePlan` against this host's state before it is
 * committed, every agent proposal is admitted by the same validator (`CompetitionAgent.admitPlan`),
 * and each Tick resolves once through `resolveTick`, asking the visitor for seat A's responses and
 * the agent for seat B's. The visitor never supplies a board or a prompt.
 *
 * The browser talks to this object through the same small surface the desktop runtime offers the
 * page (`match.get`, `match.draft`, `match.ready`, `match.choice`, `match.leave` and match events:
 * remotePlan, remoteReady, ownCommitted/ownRefused, locked, choice, tickAgreed, connection,
 * complete), so the page's existing online seat replays and verifies each Tick against the host's
 * agreed hash. Extra `agent` events carry per-decision receipts for the telemetry UI.
 *
 * The agent is model-assisted (the shared `model-assisted-shortlist` adapter): the local model
 * chooses among legal destinations and counter/pass; the heuristic bot plays everything else and
 * every decision's fallback. Each decision records its actual producer. A request whose reply is
 * ambiguous is recovered through Harness `game-result` (by request ID and input digest), never sent
 * again. Results for an old match, epoch, Tick or state are rejected.
 */
import { createSession, openTick } from '../rules/session.js';
import { validatePlan, resolveTick, responseOptions } from '../rules/match.js';
import { stateFingerprint } from '../rules/state.js';
import { clone } from '../rules/encoding.js';
import { hashOf } from '../competition/contract.js';
import { explanationOf } from '../competition/agent.js';
import { latencySummary } from './decision-queue.js';

const PLAN_LIMIT = 64; // commands per plan (bounded payload)
const PRODUCER = { model: 'model', heuristic: 'heuristic', fallback: 'heuristic-fallback', forced: 'rule-forced' };

export class NexusMatch {
  /**
   * @param {{ matchId: string, seed: number, profile: any, catalog: any, decks?: any, agent: any, harness: any|null, slot: { acquire: (options: any) => any },
   *           agentInfo: { id: string, label: string, controller: any, model: any }, deadlines?: { plan: number, response: number }, limits?: { ticks: number, decisionCalls: number },
   *           save?: (record: any) => void, now?: () => number, recovered?: any }} o
   */
  constructor(o) {
    Object.assign(this, { matchId: o.matchId, agent: o.agent, harness: o.harness, slot: o.slot, agentInfo: o.agentInfo, save: o.save ?? (() => {}), now: o.now ?? (() => Date.now()) });
    if (!Number.isSafeInteger(o.seed) || o.seed < 1) throw Error(`invalid match seed ${o.seed}`); // a seed must survive JSON and replay exactly
    this.deadlines = o.deadlines ?? { plan: 60000, response: 30000 };
    this.limits = o.limits ?? { ticks: 80, decisionCalls: 160 };
    this.session = createSession({ matchId: o.matchId, profile: o.profile, catalog: o.catalog, ...(o.decks ? { decks: o.decks } : {}), seed: o.seed,
      participants: { A: { participantId: 'visitor', identityKind: 'anonymous_visitor', label: 'Visitor' }, B: { participantId: this.agentInfo.participant.id, identityKind: 'local_agent', label: this.agentInfo.label } },
      controllers: { A: { type: 'remote', revision: 'browser-human/1' }, B: { type: 'bot', revision: `${this.agentInfo.controller.adapter}+${this.agentInfo.controller.heuristic}` } } });
    this.agent.bind('B', o.seed * 2 + 2);
    this.epoch = (o.recovered?.epoch ?? 0) + 1;
    this.boot = `${this.matchId}#${this.epoch}`;
    this.seq = 0;
    this.status = 'active';
    this.connection = 'connected';
    this.history = []; // agreed Ticks: { tick, plans, choices, fingerprint }
    this.decisions = []; // per-decision receipts (TEL-03)
    this.events = []; // bounded event log for long-poll readers
    this.listeners = new Set();
    this.calls = 0;
    this.current = null;
    if (o.recovered) this._recover(o.recovered); else this._open();
  }

  // --- events --------------------------------------------------------------------------------------
  _emit(kind, data = {}) {
    const e = { type: 'match', matchId: this.matchId, kind, boot: this.boot, seq: ++this.seq, ...data };
    this.events.push(e);
    if (this.events.length > 400) this.events.splice(0, this.events.length - 400);
    for (const fn of this.listeners) { try { fn(e); } catch { /* a reader's failure never stops the match */ } }
    return e;
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  eventsAfter(seq) { return this.events.filter((e) => e.seq > seq); }

  get state() { return this.session.state; }

  // --- the Tick cycle ------------------------------------------------------------------------------
  _open() {
    openTick(this.session);
    const count = this.state.tick;
    this.current = { count, plans: { A: { revision: 0, commands: [] }, B: { revision: 0, commands: [] } }, ready: {}, locked: null, choices: [], pendingChoice: null, readyIntent: null };
    this._persist();
    this._planAgent(count).catch((e) => this._emit('agent', { error: `agent planning failed: ${e.message}` }));
  }

  async _planAgent(count) {
    const { state, session } = this, ctx = session.ctx;
    const fp = stateFingerprint(state);
    const queued = this.pendingQueued?.kind === 'plan' && this.pendingQueued.count === count ? this.pendingQueued : null;
    const fallback = queued?.fallback ?? this.pendingRecovery?.fallback ?? this.agent.bot.plan(state, ctx); // stored before any request
    // a request in flight when the host restarted is looked up, never sent again (NEX-11)
    const recovered = this.pendingRecovery?.kind === 'plan' && this.pendingRecovery.count === count ? this.pendingRecovery : null;
    if (recovered) this.pendingRecovery = null;
    const packet = queued?.packet ?? recovered?.packet ?? this.agent.planPacket(state, ctx);
    this._emit('agent', { phase: 'thinking', count, eligible: !!packet });
    const rec = await this._decide({ kind: 'plan', count, fp, packet, fallback, recovered,
      buildRequest: (ref) => this.agent.request('plan', ref, state, ctx, packet.decisions),
      admit: (res, request) => this.agent.admitPlan(state, ctx, packet, res, request) });
    if (this.current?.count !== count || this.status !== 'active' || stateFingerprint(state) !== fp) return; // fenced: an old Tick, state or match
    const v = validatePlan(state, ctx, 'B', rec.answer);
    this.current.plans.B = { revision: 1, commands: v.accepted };
    this.current.ready.B = true;
    this._emit('remotePlan', { count, revision: 1, commands: v.accepted });
    this._emit('remoteReady', { count, revision: 1, commands: v.accepted });
    this._persist();
    this._tryLock();
  }

  /**
   * One agent decision with a stored fallback, one request at most, durable request identity and
   * recovery. Returns the receipt record (its `answer` is what plays).
   */
  async _decide({ kind, count, fp, packet, fallback, buildRequest, admit, choiceId = null, recovered = null }) {
    const base = { matchId: this.matchId, epoch: this.epoch, seat: 'B', tick: count, kind, choiceId, priorStateHash: fp, agent: { id: this.agentInfo.id, participant: this.agentInfo.participant, controller: this.agentInfo.controller.adapter } };
    const queued = this.pendingQueued?.kind === kind && this.pendingQueued.count === count && this.pendingQueued.choiceId === choiceId ? this.pendingQueued : null;
    if (queued) { packet = queued.packet; fallback = queued.fallback; this.pendingQueued = null; }
    if (!recovered && this.pendingRecovery?.kind === kind && this.pendingRecovery.count === count && this.pendingRecovery.choiceId === choiceId) { recovered = this.pendingRecovery; this.pendingRecovery = null; }
    const t0 = queued?.queuedAt ?? this.now();
    let queueMs = null, modelMs = null;
    let producer, outcome, reason = null, answer = fallback, explanation = null, execution = null, requestId = null, digest = null;
    if (recovered) {
      // the original request's retained result, admitted under the same fences (no second inference)
      requestId = recovered.requestId; digest = recovered.digest;
      let res = await this._recoverResult(requestId, digest, { status: 'unknown', ms: 0 });
      res = { ...res, request: { ref: recovered.request.ref, schema: recovered.request.schema } };
      execution = { status: res.status, ms: 0, receiptOutcome: res.receipt?.outcome ?? null, usage: res.receipt?.usage ?? null, served: res.receipt?.served?.model ?? null, recovered: true, requestDigest: digest };
      const a = res.status === 'arrived' && this.current?.count === count && stateFingerprint(this.state) === fp ? admit(res, recovered.request) : { outcome: 'interrupted', reason: 'the host restarted while this request was in flight and the owner holds no completed result; it is not re-sent' };
      if (a.commands || a.answer !== undefined) { producer = PRODUCER.model; outcome = 'admitted-after-recovery'; answer = a.commands ?? a.answer; explanation = explanationOf(res.proposal, packet, res.request.schema); }
      else { producer = PRODUCER.fallback; outcome = a.outcome; reason = a.reason ?? null; }
    } else if (packet?.forced) { producer = PRODUCER.forced; outcome = 'rule-forced'; reason = packet.forced; }
    else if (!packet) { producer = PRODUCER.heuristic; outcome = kind === 'plan' ? 'no-model-decision' : 'no-prepared-counter'; reason = kind === 'plan' ? 'no party had a destination choice this Tick' : 'no counter was prepared'; }
    else if (!this.harness) { producer = PRODUCER.fallback; outcome = 'model-unavailable'; reason = 'the local model owner is not attached'; }
    else if (this.calls >= this.limits.decisionCalls) { producer = PRODUCER.fallback; outcome = 'budget'; reason = `this game's ${this.limits.decisionCalls} model requests are used`; }
    else {
      const controller = this.decisionController = new AbortController();
      this.queued = { kind, count, choiceId, fp, packet, fallback, queuedAt: t0 };
      this._persist(); // queued but not dispatched: safe to resume without replaying an inference
      let lease;
      try {
        lease = await this.slot.acquire({ key: this.matchId, signal: controller.signal, queuedAt: t0, onState: (state) => {
          this.decisionState = { ...state, kind, count };
          this._emit('agent', { ...state, count, decisionKind: kind });
        } });
        // Older embedders may still supply a synchronous semaphore.
        if (lease === false) throw Object.assign(Error('the model request slot is busy'), { code: 'capacity' });
        if (controller.signal.aborted || this.status !== 'active' || this.current?.count !== count || stateFingerprint(this.state) !== fp) throw Object.assign(Error('decision no longer belongs to the current game state'), { code: 'queue-cancelled' });
        queueMs = lease?.queueMs ?? Math.max(0, this.now() - t0);
        this.queued = null;
        this.calls++;
        requestId = globalThis.crypto.randomUUID();
        const phaseId = kind === 'plan' ? 'plan' : String(choiceId).replace(/[^A-Za-z0-9:._-]/g, '.');
        const request = buildRequest({ runId: `nexus-${this.matchId}`, matchId: this.matchId, epoch: this.epoch, phaseId, requestId, choiceId: kind === 'plan' ? null : choiceId });
        const deadline = this.deadlines[kind === 'plan' ? 'plan' : 'response'];
        digest = hashOf({ request, deadline_ms: deadline });
        this.inflight = { requestId, digest, kind, count, choiceId, at: new Date(this.now()).toISOString(), queuedAt: t0, request, packet, fallback };
        this._persist(); // the request identity and digest are durable before dispatch
        this._emit('agent', { ...this.decisionState, phase: 'requesting', count, decisionKind: kind, requestId });
        const started = this.now();
        let res = await this.harness.decide(request, deadline);
        if (res.status === 'unknown') res = await this._recoverResult(requestId, digest, res);
        modelMs = Math.max(0, this.now() - started);
        res = { ...res, request: { ref: request.ref, schema: request.schema } };
        execution = { status: res.status, ms: Math.round(res.ms ?? 0), receiptOutcome: res.receipt?.outcome ?? null, usage: res.receipt?.usage ?? null, served: res.receipt?.served?.model ?? null, recovered: !!res.recovered, requestDigest: res.receipt?.request_digest ?? digest };
        if (this.status !== 'active' || this.current?.count !== count || stateFingerprint(this.state) !== fp) { producer = PRODUCER.fallback; outcome = 'rejected-fenced'; reason = 'the reply arrived for an earlier Tick or state'; }
        else {
          const a = admit(res, request);
          if (a.commands || a.answer !== undefined) { producer = PRODUCER.model; outcome = 'admitted'; answer = a.commands ?? a.answer; explanation = explanationOf(res.proposal, packet, res.request.schema); }
          else { producer = PRODUCER.fallback; outcome = a.outcome; reason = a.reason ?? (a.errors ? a.errors.join('; ') : null); }
        }
      } catch (e) {
        producer = PRODUCER.fallback; outcome = e.code ?? 'model-error'; reason = e.message;
      } finally {
        if (lease) { if (typeof lease.release === 'function') lease.release(); else this.slot.release(); }
        this.inflight = null; this.queued = null;
        if (this.decisionController === controller) this.decisionController = null;
      }
    }
    this.decisionState = { phase: 'idle', position: null, queuedAt: null, startedAt: null };
    const rec = { ...base, seq: this.decisions.length + 1, requestId, requestDigest: digest, producer, outcome, reason, answer, answerHash: hashOf(answer), explanation, execution, queueMs, modelMs, elapsedMs: Math.max(0, this.now() - t0) };
    this.decisions.push(rec);
    this._emit('agent', { phase: 'decided', count, decisionKind: kind, decision: { seq: rec.seq, producer, outcome, reason, elapsedMs: rec.elapsedMs, queueMs, modelMs, requestId, model: execution?.served ?? null, summary: explanation?.summary ?? null } });
    this._persist();
    return rec;
  }

  /** An ambiguous reply: ask the owner's durable record (no second inference), bounded. */
  async _recoverResult(requestId, digest, first) {
    for (let i = 0; i < 6; i++) {
      const r = await this.harness.result?.('decision', requestId, digest).catch((e) => ({ state: 'lookup-failed', error: e.message }));
      if (r?.state === 'completed' && r.result) return { status: 'arrived', proposal: r.result.proposal ?? null, receipt: r.result.receipt ?? null, ms: first.ms, recovered: true };
      if (r?.state !== 'in_progress') break;
      await new Promise((res) => setTimeout(res, 2000));
    }
    return { ...first, status: 'unknown', error: 'no reply and no retained result: treated as unknown (not re-sent)' };
  }

  // --- visitor intents -----------------------------------------------------------------------------
  _commands(commands) {
    if (!Array.isArray(commands) || commands.length > PLAN_LIMIT) throw Object.assign(Error('a plan is a list of at most 64 commands'), { code: 'PLAN_SHAPE' });
    return clone(commands);
  }

  draft({ count, commands }) {
    if (this.status !== 'active' || count !== this.current?.count || this.current.ready.A) return { ok: false };
    this.current.plans.A = { revision: this.current.plans.A.revision + 1, commands: this._commands(commands) };
    return { ok: true, revision: this.current.plans.A.revision };
  }

  ready({ count, commands }) {
    if (this.status !== 'active') throw Object.assign(Error(`the match is ${this.status}`), { code: 'NOT_ACTIVE' });
    const cur = this.current;
    const done = this.history.find((t) => t.tick === count);
    if (done) return { commands: done.plans.A, revision: null, hash: hashOf(done.plans.A), resolved: true }; // a repeated Ready after its Tick resolved
    if (!cur || count !== cur.count) throw Object.assign(Error(`Tick ${count} is not open (the host is at Tick ${cur?.count})`), { code: 'STALE_TICK' });
    if (cur.ready.A) return { commands: cur.plans.A.commands, revision: cur.plans.A.revision, hash: hashOf(cur.plans.A.commands) }; // idempotent
    const cmds = this._commands(commands);
    const v = validatePlan(this.state, this.session.ctx, 'A', cmds);
    if (v.errors.length) { this._emit('ownRefused', { count, reason: v.errors[0].error, code: 'INVALID_PLAN' }); throw Object.assign(Error(`refused by the rules: ${v.errors[0].error}`), { code: 'INVALID_PLAN' }); }
    cur.plans.A = { revision: cur.plans.A.revision + 1, commands: cmds };
    cur.ready.A = true;
    const hash = hashOf(cmds);
    this._emit('ownCommitted', { count, commands: cmds, revision: cur.plans.A.revision, hash });
    this._persist();
    this._tryLock();
    return { commands: cmds, revision: cur.plans.A.revision, hash };
  }

  choice({ count, choiceId, answer }) {
    const cur = this.current, p = cur?.pendingChoice;
    const done = cur?.choices.find((c) => c.choiceId === choiceId && c.seat === 'A');
    if (done) return { recorded: done }; // idempotent (a lost reply)
    if (!p || count !== cur.count || p.req.choiceId !== choiceId) throw Object.assign(Error('no such open response window'), { code: 'NO_CHOICE' });
    // only the seat's own legal response cards; the rules check the rest when the answer is applied
    const legal = responseOptions(this.state, this.session.ctx, 'A');
    const pick = answer && answer.pass !== true && legal.cards.includes(answer.cardId) ? { cardId: answer.cardId, actorPartyId: answer.actorPartyId ?? null, target: answer.target ?? null, burns: Array.isArray(answer.burns) ? answer.burns.slice(0, 16) : answer.burns ?? null } : null;
    const final = pick ?? { pass: true };
    p.resolve(final);
    return { recorded: { seat: 'A', choiceId, answer: final, index: p.index } };
  }

  leave() {
    if (this.status !== 'active') return { status: this.status };
    this._finish('left', null, 'the visitor left; the game is unfinished (not a concession)');
    return { status: this.status };
  }

  /** The visitor's connection state as the host sees it (NEX-12; driven by the server's reader timer). */
  setConnection(state) { if (state !== this.connection) { this.connection = state; this._emit('connection', { state }); } }

  // --- resolution ----------------------------------------------------------------------------------
  _tryLock() {
    const cur = this.current;
    if (!cur || cur.locked || !cur.ready.A || !cur.ready.B) return;
    cur.locked = { A: cur.plans.A.commands, B: cur.plans.B.commands, hashes: { A: hashOf(cur.plans.A.commands), B: hashOf(cur.plans.B.commands) } };
    this._emit('locked', { count: cur.count, plans: { A: cur.locked.A, B: cur.locked.B }, hashes: cur.locked.hashes });
    this._persist();
    this._resolve(cur).catch((e) => this._finish('error', null, `resolution failed: ${e.message}`));
  }

  async _resolve(cur) {
    const { state } = this, ctx = this.session.ctx, count = cur.count;
    const accepted = { A: validatePlan(state, ctx, 'A', cur.locked.A).accepted, B: validatePlan(state, ctx, 'B', cur.locked.B).accepted };
    const gen = resolveTick(state, ctx, accepted);
    let step = gen.next();
    while (!step.done) {
      const req = step.value, index = cur.choices.length;
      let answer;
      const replayed = cur.replayChoices?.[index];
      if (replayed && replayed.choiceId === req.choiceId) answer = replayed.answer; // recovered: recorded before the restart, never asked again
      else if (req.seat === 'A') {
        answer = await new Promise((resolve) => { cur.pendingChoice = { index, req, resolve }; this._persist(); });
        cur.pendingChoice = null;
      } else {
        const fp = stateFingerprint(state);
        const retained = [this.pendingQueued, this.pendingRecovery].find((r) => r?.kind === 'response' && r.count === count && r.choiceId === req.choiceId);
        const prepared = retained?.fallback ?? retained?.packet?.prepared ?? this.agent.bot.choose(req, state, ctx);
        const forced = req.kind === 'response' && !req.options?.cards?.length;
        const decisions = forced ? null : this.agent.responseDecisions(state, ctx, req, prepared);
        const packet = retained?.packet ?? (forced ? { forced: 'the seat holds no response card: Pass is the only answer' } : decisions ? { decisions, prepared } : null);
        const rec = await this._decide({ kind: 'response', count, fp, packet, fallback: prepared, choiceId: req.choiceId,
          buildRequest: (ref) => this.agent.request('response', ref, state, ctx, packet.decisions),
          admit: (res) => {
            if (res.status !== 'arrived') return { outcome: `${res.status}-fallback`, reason: res.error ?? null };
            if (res.receipt?.request_id !== res.request.ref.request_id || res.receipt?.input_hash !== res.request.ref.input_hash) return { outcome: 'rejected-mismatched-receipt' };
            const cs = res.proposal?.choices;
            if (!Array.isArray(cs) || cs.length !== 1 || cs[0].decision !== 'd1' || !['pass', 'counter'].includes(cs[0].option)) return { outcome: 'rejected-invalid-choice' };
            return { answer: cs[0].option === 'pass' ? { pass: true } : packet.prepared };
          } });
        answer = rec.answer ?? { pass: true };
      }
      if (this.status !== 'active') return;
      const c = { seat: req.seat, choiceId: req.choiceId, answer: answer ?? { pass: true }, index };
      cur.choices.push(c);
      this._emit('choice', { count, index, seat: c.seat, choiceId: c.choiceId, answer: c.answer });
      step = gen.next(c.answer);
    }
    this.session.events.push(...step.value);
    const fingerprint = stateFingerprint(state);
    const tick = { tick: count, plans: clone(accepted), choices: cur.choices.map((c) => c.answer), fingerprint };
    this.history.push(tick);
    this.session.replay.ticks.push(tick);
    this._emit('tickAgreed', { count, hash: fingerprint, outcome: state.outcome ?? null });
    if (state.outcome) return this._finish('rules', state.outcome, null);
    if (state.tick >= this.limits.ticks) return this._finish('tick-limit', null, `Tick limit ${this.limits.ticks} reached: unfinished, not a draw`);
    this._open();
  }

  _finish(reason, outcome, note) {
    if (this.status !== 'active') return;
    this.decisionController?.abort();
    this.status = reason === 'error' ? 'disputed' : 'complete';
    this.result = { reason, outcome: outcome ?? { result: 'unfinished', reason, tick: this.state.tick }, note, at: new Date(this.now()).toISOString(), counts: this.counts() };
    this.current?.pendingChoice?.resolve({ pass: true });
    this._emit(this.status === 'disputed' ? 'disputed' : 'complete', { result: this.result, ...(this.status === 'disputed' ? { reason: note } : {}) });
    this._persist();
  }

  /** Decision counts with separate denominators (TEL-04/05). */
  counts() {
    const c = { decisions: this.decisions.length, modelEligible: 0, model: 0, heuristic: 0, fallback: 0, forced: 0, requests: this.calls, reasons: {} };
    for (const d of this.decisions) {
      if (d.producer === 'model') c.model++; else if (d.producer === 'heuristic') c.heuristic++; else if (d.producer === 'rule-forced') c.forced++; else { c.fallback++; c.reasons[d.outcome] = (c.reasons[d.outcome] ?? 0) + 1; }
      if (d.producer === 'model' || d.producer === 'heuristic-fallback') c.modelEligible++;
    }
    return c;
  }

  telemetry() { return { pending: this.decisionState ?? null, latency: latencySummary(this.decisions) }; }

  // --- the page's snapshot (the desktop runtime's shape) -------------------------------------------
  snapshot() {
    const cur = this.current;
    return {
      matchId: this.matchId, seat: 'A', status: this.status, disputed: this.status === 'disputed' ? this.result?.note : null, connection: this.connection, boot: this.boot, seq: this.seq,
      manifest: this.session.manifest, opponent: { participantId: this.agentInfo.participant.id, label: this.agentInfo.label }, controllers: this.session.manifest.controllers,
      agent: this.agentInfo, telemetry: this.telemetry(), history: this.history, result: this.result ?? null, counts: this.counts(),
      current: cur ? {
        count: cur.count, own: { revision: cur.plans.A.revision, commands: cur.plans.A.commands, ready: !!cur.ready.A }, remote: { revision: cur.plans.B.revision, commands: cur.plans.B.commands, ready: !!cur.ready.B },
        locked: cur.locked ? { plans: { A: cur.locked.A, B: cur.locked.B }, hashes: cur.locked.hashes } : null, choices: cur.choices,
        pendingChoice: cur.pendingChoice ? { index: cur.pendingChoice.index, request: cur.pendingChoice.req } : null,
        ownReady: cur.ready.A ? { revision: cur.plans.A.revision, hash: hashOf(cur.plans.A.commands) } : null, readyState: cur.ready.A ? 'committed' : 'none',
      } : null,
    };
  }

  // --- durability (NEX-11) -------------------------------------------------------------------------
  record() {
    const cur = this.current;
    return { schema: 'hapa.versus.nexus-match/1', matchId: this.matchId, epoch: this.epoch, seed: this.session.manifest.randomStream?.seed ?? null, status: this.status, result: this.result ?? null,
      replayBase: { schemaVersion: 1, kind: 'hapa-versus-replay', manifest: this.session.manifest, initialFingerprint: this.session.replay.initialFingerprint }, agentInfo: this.agentInfo,
      history: this.history, decisions: this.decisions, calls: this.calls, botRng: this.agent.bot.rng, inflight: this.inflight ?? null, queued: this.queued ?? null,
      current: cur ? { count: cur.count, plans: cur.plans, ready: cur.ready, locked: cur.locked, choices: cur.choices } : null, savedAt: new Date(this.now()).toISOString() };
  }
  _persist() { if (this.suspending) return; try { this.save(this.record()); } catch { /* persistence is reported by the server's storage check */ } }

  /** Rebuild from a saved record: replay agreed Ticks through the rules; never re-request inference. */
  _recover(r) {
    const { session } = this;
    for (const t of r.history) {
      openTick(session);
      const gen = resolveTick(session.state, session.ctx, t.plans);
      let step = gen.next(), i = 0;
      while (!step.done) step = gen.next(t.choices[i++] ?? { pass: true });
      session.events.push(...step.value);
      if (stateFingerprint(session.state) !== t.fingerprint) throw Error(`recovery diverged at Tick ${t.tick}`);
      this.history.push(t); session.replay.ticks.push(t);
    }
    this.decisions = r.decisions ?? []; this.calls = r.calls ?? 0; if (r.botRng != null) this.agent.bot.rng = r.botRng;
    if (r.status !== 'active') { this.status = r.status; this.result = r.result; return; }
    // an in-flight request at the interruption is never re-sent: its result is looked up by ID and digest
    if (r.inflight?.request) this.pendingRecovery = r.inflight;
    this.pendingQueued = r.queued ?? null;
    openTick(session);
    const cur = r.current && r.current.count === this.state.tick ? r.current : null;
    this.current = { count: this.state.tick, plans: cur?.plans ?? { A: { revision: 0, commands: [] }, B: { revision: 0, commands: [] } }, ready: cur?.ready ?? {}, locked: null, choices: [], pendingChoice: null, replayChoices: cur?.choices ?? [] };
    if (this.current.ready.B && this.current.plans.B.revision) this._tryLock();
    else { this.current.ready.B = false; this._planAgent(this.current.count).catch(() => {}); }
  }
}
