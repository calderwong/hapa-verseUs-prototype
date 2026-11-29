/**
 * A FIXTURE inference owner for tests and pipeline demonstrations only — not a model. It implements
 * the proposed participant-game v2 / game-review contract (docs/integrations/
 * ai-competition-harness-capabilities.md) in-process with a deterministic chooser and templated
 * text, plus fault injection. Everything it produces is labelled `fixture`; it is never presented
 * as model play, a model explanation or a model post-mortem.
 */
import { hashOf, canonical } from './contract.js';
import { DECISION_V1, DECISION_V2, DECISION_V3, REVIEW_V1, REVIEW_V2 } from './harness.js';

export class FixtureHarness {
  /**
   * @param {{ explained?: boolean, review?: boolean, participants?: string[], faults?: Record<number, 'unknown'|'invalid'|'unavailable'|'deadline'>,
   *           policy?: string, view?: string, maxTokens?: number, reviewPolicy?: string, reviewer?: (request: any) => any, reviewFault?: 'unavailable'|null }} o
   */
  constructor(o = {}) {
    this.explained = o.explained ?? true; this.reviews = o.review ?? true; this.participants = o.participants ?? ['versus-competitor'];
    this.faults = o.faults ?? {}; this.calls = 0; this.reviewCalls = 0; this.consumed = new Set(); this.active = 0; this.log = [];
    this.policy = o.policy ?? 'fixture'; this.view = o.view ?? 'fixture'; this.maxTokens = o.maxTokens ?? 700; this.reviewPolicy = o.reviewPolicy ?? 'fixture-review';
    this.reviewer = o.reviewer ?? null; this.reviewFault = o.reviewFault ?? null;
    this.capsules = o.capsules ?? null; // approved capsule hashes (decision v3 offered when set)
    this.structured = o.structured ?? false; // review v2 offered
  }
  async status() {
    return { configured: true, view_digest: this.view, provider: { kind: 'fixture', model: 'fixture-chooser (not a model)', digest: 'fixture' }, avatars: [], participants: this.participants, active: this.active, consumed: this.consumed.size,
      operations: { 'game-decision': { schemas: this.explained ? [DECISION_V1, DECISION_V2, ...(this.capsules ? [DECISION_V3] : [])] : [DECISION_V1], policy_hash: { v2: this.policy }, max_tokens: { v2: this.maxTokens }, ...(this.capsules ? { capsules: { approved: [...this.capsules] } } : {}) },
        ...(this.reviews ? { 'game-review': { schema: REVIEW_V1, schemas: this.structured ? [REVIEW_V1, REVIEW_V2] : [REVIEW_V1], policy_hash: this.reviewPolicy, max_tokens: 2400 } } : {}) } };
  }
  async decide(request, deadline) {
    const n = ++this.calls, fault = this.faults[n];
    if (request.schema === DECISION_V3) { this.capsuleSeen = (this.capsuleSeen ?? 0) + 1; if (!this.capsules?.includes(request.capsule?.hash)) return { status: 'refused', error: 'capsule_not_admitted', ms: 0 }; }
    this.log.push({ n, kind: request.ref.kind, tick: request.ref.tick, fault: fault ?? null });
    if (this.consumed.has(request.ref.request_id)) return { status: 'refused', error: 'decision_duplicate', ms: 0 };
    this.consumed.add(request.ref.request_id);
    if (fault === 'unknown') return { status: 'unknown', error: 'fixture: no reply', ms: deadline };
    if (fault === 'unavailable') return { status: 'unavailable', error: 'fixture: provider_unavailable', ms: 1 };
    const explained = request.schema === DECISION_V2 || request.schema === DECISION_V3;
    const receipt = { schema: explained ? 'hapa.game-decision-receipt/v2' : 'hapa.game-decision-receipt/v1', ...(request.capsule ? { capsule: { id: request.capsule.id, hash: request.capsule.hash } } : {}), request_id: request.ref.request_id, input_hash: hashOf({ view: request.view, decisions: request.decisions }),
      outcome: fault === 'deadline' ? 'deadline' : fault === 'invalid' ? 'invalid_output' : 'proposal', latency_ms: 3, usage: { prompt_tokens: canonical(request).length >> 2, completion_tokens: 40 }, provider: { kind: 'fixture', model: 'fixture-chooser (not a model)' }, served: { model: 'fixture' }, policy_hash: 'fixture' };
    if (receipt.outcome !== 'proposal') return { status: 'arrived', proposal: null, receipt, ms: 3 };
    const choices = request.decisions.map((d, i) => { const o = d.options.find((x) => x.key !== 'hold' && x.key !== 'pass') ?? d.options[0]; return { decision: d.id, option: i % 3 === 2 ? d.options[0].key : o.key }; });
    const proposal = explained
      ? { summary: `fixture plan for Tick ${request.ref.tick}`, alternative: 'fixture: no alternative weighed', choices: choices.map((c) => ({ ...c, why: `fixture reason for ${c.decision}`, expect: 'fixture expectation', risk: 'fixture risk' })) }
      : { choices, remark: 'fixture remark' };
    return { status: 'arrived', proposal, receipt, ms: 3 };
  }
  async review(request) {
    if (this.consumed.has(request.ref.review_id)) return { status: 'refused', error: 'review_duplicate', ms: 0 };
    this.consumed.add(request.ref.review_id);
    this.reviewCalls++; this.lastReviewRequest = request;
    if (this.reviewFault === 'unavailable') return { status: 'unavailable', error: 'fixture: provider_unavailable', ms: 1 };
    const c = request.citations;
    const review = this.reviewer ? this.reviewer(request) : request.schema === REVIEW_V2 ? structuredFixture(request) : { strategy: 'fixture strategy text', outcome: `fixture: verified result ${request.ref.verified_result}`, decisive_moments: [{ ref: c[0], note: 'fixture moment' }],
      worked: [{ claim: 'fixture claim', refs: [c[0]] }], failed: [], expectation_gaps: [], changes: [{ change: 'fixture change', assumption: 'fixture assumption', refs: [c.at(-1)] }],
      axioms: [{ claim: 'fixture axiom', when: 'fixture condition', action: 'fixture action', refs: [c[0]] }], uncertainties: ['fixture: not a model'] };
    return { status: 'arrived', review, receipt: { schema: 'hapa.game-review-receipt/v1', review_id: request.ref.review_id, evidence_hash: request.ref.evidence_hash, outcome: 'review', usage: { prompt_tokens: canonical(request.evidence).length >> 2, completion_tokens: 200 }, provider: { kind: 'fixture' } }, ms: 5 };
  }
  async cancel() { return { cancelled: false }; }
}

/** A deterministic structured review (fixture): claims copied from the pack's own labels. */
function structuredFixture(request) {
  const ev = request.evidence, seat = request.ref.seat;
  const own = ev.your_decisions.find((d) => d.producer === 'model') ?? ev.your_decisions[0];
  const end = ev.events.find((e) => e.type === 'match_ended') ?? ev.events.at(-1);
  return { strategy: 'fixture strategy', outcome: `fixture: ${request.ref.verified_result}`,
    claims: [{ kind: 'decisive', statement: 'I chose a destination', subject: 'a party', owner: seat, producer: own?.producer ?? 'model', action: 'set_destination', refs: [own.ref] },
      ...(end ? [{ kind: 'decisive', statement: 'the game ended', subject: 'match', owner: end.owner ?? seat, producer: 'rules', action: 'outcome', refs: [end.ref] }] : [])],
    interpretations: [{ note: 'fixture interpretation (not verified)', refs: [] }], changes: [], axioms: [{ claim: 'fixture axiom', when: 'always', action: 'set_destination', suggested: 'pick the forward destination', refs: [own.ref] }], uncertainties: ['fixture: not a model'] };
}

