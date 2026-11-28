/**
 * A FIXTURE inference owner for tests and pipeline demonstrations only — not a model. It implements
 * the proposed participant-game v2 / game-review contract (docs/integrations/
 * ai-competition-harness-capabilities.md) in-process with a deterministic chooser and templated
 * text, plus fault injection. Everything it produces is labelled `fixture`; it is never presented
 * as model play, a model explanation or a model post-mortem.
 */
import { hashOf, canonical } from './contract.js';
import { DECISION_V1, DECISION_V2, REVIEW_V1 } from './harness.js';

export class FixtureHarness {
  /** @param {{ explained?: boolean, review?: boolean, participants?: string[], faults?: Record<number, 'unknown'|'invalid'|'unavailable'|'deadline'> }} o */
  constructor(o = {}) {
    this.explained = o.explained ?? true; this.reviews = o.review ?? true; this.participants = o.participants ?? ['versus-competitor'];
    this.faults = o.faults ?? {}; this.calls = 0; this.consumed = new Set(); this.active = 0; this.log = [];
  }
  async status() {
    return { configured: true, view_digest: 'fixture', provider: { kind: 'fixture', model: 'fixture-chooser (not a model)', digest: 'fixture' }, avatars: [], participants: this.participants, active: this.active,
      operations: { 'game-decision': { schemas: this.explained ? [DECISION_V1, DECISION_V2] : [DECISION_V1], policy_hash: { v2: 'fixture' } }, ...(this.reviews ? { 'game-review': { schema: REVIEW_V1 } } : {}) } };
  }
  async decide(request, deadline) {
    const n = ++this.calls, fault = this.faults[n];
    this.log.push({ n, kind: request.ref.kind, tick: request.ref.tick, fault: fault ?? null });
    if (this.consumed.has(request.ref.request_id)) return { status: 'refused', error: 'decision_duplicate', ms: 0 };
    this.consumed.add(request.ref.request_id);
    if (fault === 'unknown') return { status: 'unknown', error: 'fixture: no reply', ms: deadline };
    if (fault === 'unavailable') return { status: 'unavailable', error: 'fixture: provider_unavailable', ms: 1 };
    const receipt = { schema: request.schema === DECISION_V2 ? 'hapa.game-decision-receipt/v2' : 'hapa.game-decision-receipt/v1', request_id: request.ref.request_id, input_hash: hashOf({ view: request.view, decisions: request.decisions }),
      outcome: fault === 'deadline' ? 'deadline' : fault === 'invalid' ? 'invalid_output' : 'proposal', latency_ms: 3, usage: { prompt_tokens: canonical(request).length >> 2, completion_tokens: 40 }, provider: { kind: 'fixture', model: 'fixture-chooser (not a model)' }, served: { model: 'fixture' }, policy_hash: 'fixture' };
    if (receipt.outcome !== 'proposal') return { status: 'arrived', proposal: null, receipt, ms: 3 };
    const choices = request.decisions.map((d, i) => { const o = d.options.find((x) => x.key !== 'hold' && x.key !== 'pass') ?? d.options[0]; return { decision: d.id, option: i % 3 === 2 ? d.options[0].key : o.key }; });
    const proposal = request.schema === DECISION_V2
      ? { summary: `fixture plan for Tick ${request.ref.tick}`, alternative: 'fixture: no alternative weighed', choices: choices.map((c) => ({ ...c, why: `fixture reason for ${c.decision}`, expect: 'fixture expectation', risk: 'fixture risk' })) }
      : { choices, remark: 'fixture remark' };
    return { status: 'arrived', proposal, receipt, ms: 3 };
  }
  async review(request) {
    if (this.consumed.has(request.ref.review_id)) return { status: 'refused', error: 'review_duplicate', ms: 0 };
    this.consumed.add(request.ref.review_id);
    const c = request.citations;
    const review = { strategy: 'fixture strategy text', outcome: `fixture: verified result ${request.ref.verified_result}`, decisive_moments: [{ ref: c[0], note: 'fixture moment' }],
      worked: [{ claim: 'fixture claim', refs: [c[0]] }], failed: [], expectation_gaps: [], changes: [{ change: 'fixture change', assumption: 'fixture assumption', refs: [c.at(-1)] }],
      axioms: [{ claim: 'fixture axiom', when: 'fixture condition', action: 'fixture action', refs: [c[0]] }], uncertainties: ['fixture: not a model'] };
    return { status: 'arrived', review, receipt: { schema: 'hapa.game-review-receipt/v1', review_id: request.ref.review_id, evidence_hash: request.ref.evidence_hash, outcome: 'review', usage: { prompt_tokens: canonical(request.evidence).length >> 2, completion_tokens: 200 }, provider: { kind: 'fixture' } }, ms: 5 };
  }
  async cancel() { return { cancelled: false }; }
}
