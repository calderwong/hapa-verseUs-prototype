/**
 * The inference owner, as the competition sees it (design §7). Host-side only: the bearer token is
 * read by the Node host from the Harness's own state root and never reaches page code or records.
 *
 * Capabilities are negotiated from `game-status`, never assumed:
 * - `decision.explained`  — the owner offers `hapa.versus.decision-request/v2` (a declared reason per
 *   choice, written with the choice, and an exact agent/profile identity in the receipt);
 * - `review`              — the owner offers a separate completed-game review operation;
 * - `structuredReview`    — the owner offers review v2 (structured claims beside interpretation);
 * - `capsules`            — the owner offers decision v3 and lists the capsule hashes it approved;
 * - `admits(participant)` — the owner's private configuration admits that participant identity;
 * - `participantModels`   — participants the owner binds to their own local model (Harness
 *   `participant_models`, docs/integrations/nexus-avatar-models.md). Only bindings other than the
 *   default model are listed, so a single-model owner's capabilities are unchanged.
 * An absent capability is reported as such; the competition never substitutes a different producer.
 */
export const DECISION_V1 = 'hapa.versus.decision-request/v1';
export const DECISION_V2 = 'hapa.versus.decision-request/v2';
export const REVIEW_V1 = 'hapa.versus.game-review-request/v1';
export const DECISION_V3 = 'hapa.versus.decision-request/v3'; // v2 + one owner-approved strategy capsule
export const REVIEW_V2 = 'hapa.versus.game-review-request/v2'; // structured claims beside interpretation

/** What an owner status says it can do (pure; also used for fixtures and the viewer). */
export function capabilitiesOf(status) {
  const ops = status?.operations ?? {};
  return {
    configured: !!status?.configured,
    provider: status?.provider ?? null,
    viewDigest: status?.view_digest ?? null,
    explained: !!ops['game-decision']?.schemas?.includes(DECISION_V2),
    review: !!ops['game-review'],
    capsules: ops['game-decision']?.schemas?.includes(DECISION_V3) ? { approved: [...(ops['game-decision'].capsules?.approved ?? [])] } : null,
    structuredReview: !!ops['game-review']?.schemas?.includes(REVIEW_V2),
    limits: { decision: ops['game-decision'] ?? null, review: ops['game-review'] ?? null },
    participants: [...(status?.avatars ?? []), ...(status?.participants ?? [])],
    ...participantModelsOf(status),
  };
}

function participantModelsOf(status) {
  const own = Object.entries(status?.participant_models ?? {}).filter(([, m]) => m && m.provider && m.provider !== 'default' && m.model);
  return own.length ? { participantModels: Object.fromEntries(own.sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, m]) => [id, { provider: m.provider, model: m.model, digest: m.digest ?? null }])) } : {};
}

/**
 * The capabilities one participant plays with: its own model when the owner binds one, otherwise the
 * owner's default model. A different model is part of the agent's configuration (a different hash).
 */
export function capsForParticipant(caps, participantId) {
  const pm = caps?.participantModels?.[participantId];
  return pm ? { ...caps, provider: { kind: caps.provider?.kind ?? 'openai-compatible', model: pm.model, digest: pm.digest, name: pm.provider } } : caps;
}

export class HarnessClient {
  /** @param {{ url: string, token: string, fetchImpl?: typeof fetch }} o */
  constructor(o) { this.url = o.url.replace(/\/$/, ''); this.token = o.token; this.fetch = o.fetchImpl ?? globalThis.fetch; }
  async _post(op, body, timeoutMs) {
    const ctl = new AbortController();
    const timer = timeoutMs ? setTimeout(() => ctl.abort(), timeoutMs) : null;
    try {
      const r = await this.fetch(`${this.url}/v1/harness/${op}`, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` }, body: JSON.stringify(body) });
      const raw = await r.json().catch(() => undefined);
      const j = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
      if (!r.ok) throw Object.assign(Error(j?.error?.message ?? j?.error ?? j?.code ?? `harness ${r.status}`), { code: j?.error?.code ?? j?.code ?? `http_${r.status}` });
      if (!j) throw Object.assign(Error('malformed harness reply'), { code: 'malformed-reply' });
      return j;
    } finally { clearTimeout(timer); }
  }
  status() { return this._post('game-status', {}, 5000); }
  /**
   * One decision. Settles as { status: 'arrived'|'deadline'|'unavailable'|'malformed'|'refused', proposal, receipt, ms, error }.
   * The owner's own deadline is the authority; the host waits a little longer before treating the
   * call as unknown (an unknown call keeps its reservation until reconciled).
   */
  async decide(request, deadlineMs) { return this._call('game-decision', { request, deadline_ms: deadlineMs }, deadlineMs, 'proposal'); }
  async review(request, deadlineMs) { return this._call('game-review', { request, deadline_ms: deadlineMs }, deadlineMs, 'review'); }
  chat(request, deadlineMs = 60000) { return this._post('game-chat', { request, deadline_ms: deadlineMs }, deadlineMs + 5000); }
  cancel(requestId) { return this._post('game-decision-cancel', { request_id: requestId }, 5000).catch(() => null); }
  /**
   * The owner's durable record of one request (Harness `game-result`, read-only): the retained
   * proposal and receipt when `completed`, or `in_progress` / `outcome_unknown`. Used after an
   * ambiguous acknowledgment instead of re-running inference. `digest` is sha256(canonical input).
   */
  result(kind, requestId, digest) { return this._post('game-result', { kind, request_id: requestId, request_digest: digest }, 8000); }
  /** One game's summary for Second Brain (Harness `game-summary`); raw game events stay with the owner. */
  summary(body) { return this._post('game-summary', body, 8000); }
  /** Deliver the owner's oldest queued capture event (Harness `sync`, one event per call). */
  sync() { return this._post('sync', {}, 20000); }
  async _call(op, body, deadlineMs, field) {
    const t0 = performance.now();
    try {
      const j = await this._post(op, body, deadlineMs + 5000);
      return { status: 'arrived', [field]: j[field] ?? null, receipt: j.receipt ?? null, ms: performance.now() - t0 };
    } catch (e) {
      const ms = performance.now() - t0;
      if (e.name === 'AbortError') return { status: 'unknown', error: 'no reply within the owner deadline + 5 s', ms };
      if (e.code === 'malformed-reply') return { status: 'malformed', error: e.message, ms };
      if (/^(http_4|participant_|decision_|review_|invalid_)/.test(e.code ?? '')) return { status: 'refused', error: e.code, ms };
      return { status: 'unavailable', error: e.code ?? e.message, ms };
    }
  }
}
