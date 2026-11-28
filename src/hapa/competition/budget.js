/**
 * Finite budgets and retained reservations (design §8; AI competition review 01, AI-R04).
 *
 * Every model call is reserved before dispatch and settled from its reply. A call whose outcome is
 * unknown (no reply, or a deadline whose backend may still be running) keeps both its budget and
 * the single inference slot until it is reconciled; HTTP cancellation alone never frees the slot.
 * Two review reservations are taken when a match is admitted, and every live review reservation
 * (reserved, pending, dispatched, unknown or settled) counts against review capacity, so a pending
 * review from an earlier match can never be overbooked. Extra review capacity exists only through
 * an explicit journaled grant.
 *
 * Token and storage ceilings (optional; absent in runs created before them): reported usage counts
 * as reported; a call that reported no usage, and every call still in flight, counts at the
 * declared conservative estimate for limit purposes while its usage stays `unknown`, never zero.
 * Storage counts the journal's bytes plus a per-match estimate before a new admission. The ledger
 * is rebuilt from the journal, so a reopened run sees exactly the reservations it left.
 */
export const DEFAULT_LIMITS = Object.freeze({ games: 2, ticksPerGame: 80, decisionCalls: 400, reviewCalls: 4, wallMs: 4 * 3600e3, concurrency: 1 });
/** Conservative per-call usage assumed for unreported or in-flight calls (limits only). */
export const UNKNOWN_CALL = Object.freeze({ decision: { input: 2000, output: 700 }, review: { input: 8000, output: 2400 } });
export const MATCH_STORAGE_ESTIMATE = 800_000;

export class Budget {
  constructor(limits, startedAt = Date.now()) {
    this.limits = { ...DEFAULT_LIMITS, ...limits };
    this.startedAt = startedAt;
    this.games = 0;
    this.granted = { review: 0 };
    this.tickets = new Map(); // id → { kind, state: 'reserved'|'dispatched'|'settled'|'unknown'|'released', usage }
    this.tokens = { input: 0, output: 0, callsWithoutUsage: 0 };
    this.bytes = 0; // the journal's size, set by the caller
  }

  count(kind, states) { let n = 0; for (const t of this.tickets.values()) if (t.kind === kind && states.includes(t.state)) n++; return n; }
  /** Calls charged to the budget: every live reservation (unknown is never refunded as zero). */
  charged(kind) { return this.count(kind, ['reserved', 'dispatched', 'settled', 'unknown']); }
  /** Calls holding the inference slot now. */
  holding() { return this.count('decision', ['reserved', 'unknown']) + this.count('review', ['dispatched', 'unknown']); }
  remaining(kind) { return (kind === 'decision' ? this.limits.decisionCalls : this.limits.reviewCalls + this.granted.review) - this.charged(kind); }
  wallExceeded(now = Date.now()) { return now - this.startedAt > this.limits.wallMs; }

  /** Tokens counted against the ceilings: reported, plus estimates for unreported and in-flight calls. */
  tokenLoad() {
    let input = this.tokens.input, output = this.tokens.output;
    for (const t of this.tickets.values()) {
      const est = UNKNOWN_CALL[t.kind];
      const inflight = (t.kind === 'decision' && ['reserved', 'unknown'].includes(t.state)) || (t.kind === 'review' && ['dispatched', 'unknown'].includes(t.state));
      if (inflight || (t.state === 'settled' && !t.usage)) { input += est.input; output += est.output; }
    }
    return { input, output };
  }
  /** Why one more call of this kind would exceed a token ceiling (null when it fits). */
  tokenRefusal(kind) {
    const { input, output } = this.tokenLoad(), est = UNKNOWN_CALL[kind];
    if (this.limits.tokensIn != null && input + est.input > this.limits.tokensIn) return `token ceiling: input ${input} + ~${est.input} > ${this.limits.tokensIn}`;
    if (this.limits.tokensOut != null && output + est.output > this.limits.tokensOut) return `token ceiling: output ${output} + ~${est.output} > ${this.limits.tokensOut}`;
    return null;
  }
  storageRefusal(extra = 0) {
    if (this.limits.storageBytes != null && this.bytes + extra > this.limits.storageBytes) return `storage ceiling: ${this.bytes} + ${extra} bytes > ${this.limits.storageBytes}`;
    return null;
  }

  /** Admit a match: a game slot and two review reservations, or a reason it cannot start. */
  admitMatch(matchId) {
    if (this.games >= this.limits.games) return { ok: false, reason: 'game limit reached' };
    if (this.remaining('review') < 2) return { ok: false, reason: `not enough review budget to reserve both post-mortems (${this.remaining('review')} left; live reservations count)` };
    if (this.wallExceeded()) return { ok: false, reason: 'wall-time limit reached' };
    const tok = this.tokenRefusal('review') ?? this.tokenRefusal('decision');
    if (tok) return { ok: false, reason: tok };
    const st = this.storageRefusal(this.limits.matchStorageEstimate ?? MATCH_STORAGE_ESTIMATE);
    if (st) return { ok: false, reason: st };
    this.games++;
    const ids = ['A', 'B'].map((s) => `review:${matchId}:${s}`);
    for (const id of ids) this.tickets.set(id, { kind: 'review', state: 'reserved' });
    return { ok: true, reviewTickets: ids };
  }

  /** Reserve one decision call; denied when over budget or while another call holds the slot. */
  reserve(id) {
    if (this.remaining('decision') <= 0) return { ok: false, reason: 'decision-call budget exhausted' };
    if (this.holding() >= this.limits.concurrency) return { ok: false, reason: 'the inference slot is held by an unreconciled call' };
    if (this.wallExceeded()) return { ok: false, reason: 'wall-time limit reached' };
    const tok = this.tokenRefusal('decision'); if (tok) return { ok: false, reason: tok };
    const st = this.storageRefusal(0); if (st) return { ok: false, reason: st };
    this.tickets.set(id, { kind: 'decision', state: 'reserved' });
    return { ok: true };
  }
  /** Reserve a review attempt outside admission (an explicit retry); needs remaining capacity. */
  reserveReview(id) {
    if (this.tickets.has(id)) return { ok: true };
    if (this.remaining('review') <= 0) return { ok: false, reason: 'review budget exhausted (an explicit grant adds capacity)' };
    this.tickets.set(id, { kind: 'review', state: 'reserved' });
    return { ok: true };
  }
  dispatchReview(id) {
    const t = this.tickets.get(id);
    if (!t) return { ok: false, reason: 'no reservation for this review' };
    if (this.holding() >= this.limits.concurrency) return { ok: false, reason: 'the inference slot is held by an unreconciled call' };
    const tok = this.tokenRefusal('review'); if (tok) return { ok: false, reason: tok };
    t.state = 'dispatched';
    return { ok: true };
  }

  /** Settle from the reply: 'settled' (the owner answered), 'unknown' (kept), 'reserved' (still pending) or 'released' (no model request was made). */
  settle(id, state, usage = null) {
    const t = this.tickets.get(id);
    if (!t) return;
    t.state = state; t.usage = usage;
    if (state === 'settled') {
      if (usage && Number.isFinite(usage.prompt_tokens)) { this.tokens.input += usage.prompt_tokens; this.tokens.output += usage.completion_tokens ?? 0; }
      else this.tokens.callsWithoutUsage++;
    }
  }

  snapshot() {
    return { limits: this.limits, games: this.games, decisionCalls: { charged: this.charged('decision'), unknown: this.count('decision', ['unknown']), released: this.count('decision', ['released']) },
      reviewCalls: { charged: this.charged('review'), used: this.count('review', ['dispatched', 'settled', 'unknown']), reserved: this.count('review', ['reserved']), unknown: this.count('review', ['unknown']), granted: this.granted.review, remaining: this.remaining('review') },
      holding: this.holding(), tokens: { ...this.tokens }, tokenLoad: this.tokenLoad(), bytes: this.bytes, wallMs: Date.now() - this.startedAt };
  }

  /** Rebuild the ledger from journal records (a reopened run keeps its reservations). */
  static fromJournal(limits, records) {
    const created = records.find((r) => r.type === 'run_created');
    const b = new Budget(limits, created ? Date.parse(created.at) : Date.now());
    for (const r of records) {
      b.bytes += JSON.stringify(r).length + 1;
      if (r.type === 'match_admitted') { b.games++; for (const id of r.reviewTickets ?? []) b.tickets.set(id, { kind: 'review', state: 'reserved' }); }
      else if (r.type === 'decision_intent' && r.ticket) b.tickets.set(r.ticket, { kind: 'decision', state: 'reserved' });
      else if (r.type === 'decision_settled' && r.ticket) b.settle(r.ticket, r.ledger, r.receipt?.usage ?? null);
      else if (r.type === 'review_reserved') b.tickets.set(r.ticket, { kind: 'review', state: 'reserved' });
      else if (r.type === 'review_dispatched') { const t = b.tickets.get(r.ticket) ?? { kind: 'review' }; t.state = 'dispatched'; b.tickets.set(r.ticket, t); }
      else if (r.type === 'review_settled') { if (!b.tickets.has(r.ticket) && r.ledger !== 'released') b.tickets.set(r.ticket, { kind: 'review', state: 'reserved' }); b.settle(r.ticket, r.ledger, r.receipt?.usage ?? null); }
      else if (r.type === 'review_budget_granted') b.granted.review += r.grant;
      else if (r.type === 'call_reconciled') { const t = b.tickets.get(r.ticket); if (t) t.state = r.ledger; }
    }
    // a reservation whose dispatch was recorded but never settled is unknown after a restart
    for (const t of b.tickets.values()) if (t.state === 'reserved' && t.kind === 'decision') t.state = 'unknown';
    for (const t of b.tickets.values()) if (t.state === 'dispatched') t.state = 'unknown';
    return b;
  }
}
