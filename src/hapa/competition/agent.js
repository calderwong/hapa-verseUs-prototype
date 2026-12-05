/**
 * One competition player instance (design §3). Two instances may share one loaded model while
 * owning different seats, heuristic streams and request histories; swapping the seat does not
 * change the contestant. An instance is frozen for a run: its configuration hash covers everything
 * that would change its behavior (adapter and action scope, observation, schedule, heuristic,
 * participant identity, owner model profile and policy, memory, deadlines and fallback policy).
 */
import { HeuristicBot } from '../controllers/heuristic-bot.js';
import { seatView, planPacket, realizePlanChoice, responsePacket, proposalShape } from '../controllers/model-decider.js';
import { stateFingerprint } from '../rules/state.js';
import { ADAPTER_REVISION, ACTION_SCOPE, OBSERVATION_REVISION, PLANNING_SCHEDULE, HEURISTIC_REVISION, hashOf } from './contract.js';
import { DECISION_V1, DECISION_V2, DECISION_V3, capsForParticipant } from './harness.js';

export class CompetitionAgent {
  /**
   * @param {{ key: string, instanceId: string, mode: 'model'|'heuristic', participantId: string, participantRevision: string,
   *           caps?: any, deadlines: { plan: number, response: number }, memory?: null, capsule?: { id: string, revision: string, text: string, lessonId?: string } | null }} o
   */
  constructor(o) {
    Object.assign(this, { key: o.key, instanceId: o.instanceId, mode: o.mode, participantId: o.participantId, participantRevision: o.participantRevision, deadlines: o.deadlines });
    this.caps = this.mode === 'model' ? capsForParticipant(o.caps ?? null, o.participantId) : (o.caps ?? null); // its own model when the owner binds one
    this.memory = o.memory ?? null; // initial evaluation: explicitly empty strategy memory
    // strategy-capsule/1: one host-supplied, owner-approved lesson capsule (a separate contestant revision)
    this.capsule = o.capsule ? { id: o.capsule.id, revision: o.capsule.revision, text: o.capsule.text, hash: hashOf(o.capsule.text), lessonId: o.capsule.lessonId ?? null } : null;
    this.config = {
      adapter: this.mode === 'model' ? ADAPTER_REVISION : HEURISTIC_REVISION,
      action_scope: this.mode === 'model' ? ACTION_SCOPE : 'heuristic baseline: every command and answer',
      observation: OBSERVATION_REVISION, planning_schedule: PLANNING_SCHEDULE, heuristic: HEURISTIC_REVISION,
      participant: { id: this.participantId, revision: this.participantRevision },
      model: this.mode === 'model' ? { provider: this.caps?.provider ?? null, view_digest: this.caps?.viewDigest ?? null, request_schema: this.capsule ? DECISION_V3 : this.caps?.explained ? DECISION_V2 : DECISION_V1,
        policy_hash: this.caps?.limits?.decision?.policy_hash ?? null, sampling: 'owner-declared (temperature 0)' } : null,
      memory: this.memory ? { hash: hashOf(this.memory) } : 'empty',
      ...(this.capsule ? { extension: 'strategy-capsule/1', capsule: { id: this.capsule.id, revision: this.capsule.revision, hash: this.capsule.hash, lessonId: this.capsule.lessonId } } : {}),
      deadlines_ms: this.deadlines, fallback: 'stored heuristic plan; no repair loop; one request per decision',
    };
    this.configHash = hashOf(this.config);
  }

  /** A fresh heuristic stream for one match seat (its seed is part of the match record). */
  bind(seat, seed) { this.bot = new HeuristicBot({ seat, seed }); this.bot.revision = HEURISTIC_REVISION; this.seat = seat; return this; }

  /** The bounded plan packet at the planning boundary, or null when nothing is model-eligible. */
  planPacket(state, ctx) { return planPacket(state, ctx, this.bot); }

  request(kind, ref, state, ctx, decisions) {
    const view = seatView(state, ctx, this.seat);
    const input = { view, decisions };
    const base = { match_id: ref.matchId, session_epoch: ref.epoch, seat: this.seat, controller_binding_revision: ADAPTER_REVISION.replace('/', '.'), tick: state.tick, phase_id: ref.phaseId, kind,
      request_id: ref.requestId, choice_id: ref.choiceId ?? null, decision_state_hash: stateFingerprint(state).replace(/^sha256:/, ''), input_hash: hashOf(input) };
    if (this.capsule) return { schema: DECISION_V3, ref: { run_id: ref.runId, ...base, participant_id: this.participantId, participant_revision: this.participantRevision, agent_instance_id: this.instanceId, agent_config_hash: this.configHash }, view, decisions, capsule: { id: this.capsule.id, revision: this.capsule.revision, text: this.capsule.text, hash: this.capsule.hash } };
    if (this.caps?.explained) return { schema: DECISION_V2, ref: { run_id: ref.runId, ...base, participant_id: this.participantId, participant_revision: this.participantRevision, agent_instance_id: this.instanceId, agent_config_hash: this.configHash }, view, decisions };
    return { schema: DECISION_V1, ref: { ...base, avatar_id: this.participantId, avatar_identity_revision: this.participantRevision }, view, decisions };
  }

  /**
   * Admit a plan reply faithfully or not at all (the shared validator decides). Returns
   * { commands, choice } or { outcome, reason } — never a partial application.
   */
  admitPlan(state, ctx, packet, res, request) {
    if (res.status !== 'arrived') return { outcome: `${res.status}-fallback`, reason: res.error ?? null };
    if (res.receipt?.request_id !== request.ref.request_id || res.receipt?.input_hash !== request.ref.input_hash) return { outcome: 'rejected-mismatched-receipt' };
    if (res.receipt?.outcome !== 'proposal' || !res.proposal) return { outcome: `rejected-${res.receipt?.outcome ?? 'empty'}`, reason: res.receipt?.error ?? null };
    const shape = proposalShape(res.proposal, packet.decisions.length);
    if (shape) return { outcome: 'rejected-malformed', reason: shape };
    if (!res.proposal.choices.length) return { outcome: 'abstained' };
    return realizePlanChoice(state, ctx, this.seat, this.bot, packet, res.proposal.choices);
  }

  responseDecisions(state, ctx, req, prepared) { return responsePacket(state, ctx, req, prepared); }
}

/** Declared explanation of one admitted or attempted proposal, bound to the packet's own subjects. */
export function explanationOf(proposal, packet, schema) {
  if (!proposal) return null;
  const subject = (d) => packet.decisions.find((x) => x.id === d)?.subject ?? d;
  const option = (d, o) => packet.decisions.find((x) => x.id === d)?.options.find((x) => x.key === o)?.text ?? o;
  if (schema === DECISION_V2 || schema === DECISION_V3) {
    return { kind: 'declared', summary: proposal.summary ?? '', alternative: proposal.alternative ?? '',
      choices: proposal.choices.map((c) => ({ decision: c.decision, option: c.option, subject: subject(c.decision), chosen: option(c.decision, c.option), why: c.why ?? '', expect: c.expect ?? '', risk: c.risk ?? '' })) };
  }
  // v1 owners return only a choice and an optional remark: no per-choice reason exists
  return { kind: 'remark-only', summary: proposal.remark ?? '', alternative: '', missing: 'per-choice reasons (the owner offers decision-request/v1 only)',
    choices: proposal.choices.map((c) => ({ decision: c.decision, option: c.option, subject: subject(c.decision), chosen: option(c.decision, c.option), why: null, expect: null, risk: null })) };
}
