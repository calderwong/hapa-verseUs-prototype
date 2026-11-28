/**
 * Finite budgets and retained reservations (design §8).
 *
 * Every model call is reserved before dispatch and settled from its reply. A call whose outcome is
 * unknown (no reply, or a deadline whose backend may still be running) keeps both its budget and
 * the single inference slot until it is reconciled; HTTP cancellation alone never frees the slot.
 * Two review reservations are taken when a match is admitted. The ledger is rebuilt from the
 * journal, so a reopened run sees exactly the reservations it left.
 */
export const DEFAULT_LIMITS = Object.freeze({ games: 2, ticksPerGame: 80, decisionCalls: 400, reviewCalls: 4, wallMs: 4 * 3600e3, concurrency: 1 });

export class Budget {
  constructor(limits, startedAt = Date.now()) {
    this.limits = { ...DEFAULT_LIMITS, ...limits };
    this.startedAt = startedAt;
    this.games = 0;
    this.tickets = new Map(); // id → { kind, state: 'reserved'|'settled'|'unknown'|'released', usage }
    this.tokens = { input: 0, output: 0, callsWithoutUsage: 0 };
  }

  count(kind, states) { let n = 0; for (const t of this.tickets.values()) if (t.kind === kind && states.includes(t.state)) n++; return n; }
  /** Calls charged to the budget: settled, reserved or unknown (unknown is never refunded as zero). */
  charged(kind) { return this.count(kind, ['reserved', 'settled', 'unknown']); }
  /** Calls holding the inference slot now. */
  holding() { return this.count('decision', ['reserved', 'unknown']) + this.count('review', ['dispatched', 'unknown']); }
  remaining(kind) { return (kind === 'decision' ? this.limits.decisionCalls : this.limits.reviewCalls) - this.charged(kind); }
  wallExceeded(now = Date.now()) { return now - this.startedAt > this.limits.wallMs; }

  /** Admit a match: a game slot and two review reservations, or a reason it cannot start. */
  admitMatch(matchId) {
    if (this.games >= this.limits.games) return { ok: false, reason: 'game limit reached' };
    if (this.remaining('review') < 2) return { ok: false, reason: 'not enough review budget to reserve both post-mortems' };
    if (this.wallExceeded()) return { ok: false, reason: 'wall-time limit reached' };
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
    this.tickets.set(id, { kind: 'decision', state: 'reserved' });
    return { ok: true };
  }
  dispatchReview(id) {
    const t = this.tickets.get(id);
    if (!t) return { ok: false, reason: 'no reservation for this review' };
    if (this.holding() >= this.limits.concurrency) return { ok: false, reason: 'the inference slot is held by an unreconciled call' };
    t.state = 'dispatched';
    return { ok: true };
  }

  /** Settle from the reply: 'settled' (the owner answered), 'unknown' (kept) or 'released' (no model request was made). */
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
      reviewCalls: { charged: this.count('review', ['dispatched', 'settled', 'unknown']), reserved: this.count('review', ['reserved']), unknown: this.count('review', ['unknown']) },
      holding: this.holding(), tokens: { ...this.tokens }, wallMs: Date.now() - this.startedAt };
  }

  /** Rebuild the ledger from journal records (a reopened run keeps its reservations). */
  static fromJournal(limits, records) {
    const created = records.find((r) => r.type === 'run_created');
    const b = new Budget(limits, created ? Date.parse(created.at) : Date.now());
    for (const r of records) {
      if (r.type === 'match_admitted') { b.games++; for (const id of r.reviewTickets ?? []) b.tickets.set(id, { kind: 'review', state: 'reserved' }); }
      else if (r.type === 'decision_intent' && r.ticket) b.tickets.set(r.ticket, { kind: 'decision', state: 'reserved' });
      else if (r.type === 'decision_settled' && r.ticket) b.settle(r.ticket, r.ledger, r.receipt?.usage ?? null);
      else if (r.type === 'review_dispatched') { const t = b.tickets.get(r.ticket); if (t) t.state = 'dispatched'; }
      else if (r.type === 'review_settled') b.settle(r.ticket, r.ledger, r.receipt?.usage ?? null);
      else if (r.type === 'call_reconciled') { const t = b.tickets.get(r.ticket); if (t) t.state = r.ledger; }
    }
    // a reservation whose dispatch was recorded but never settled is unknown after a restart
    for (const t of b.tickets.values()) if (t.state === 'reserved' && t.kind === 'decision') t.state = 'unknown';
    for (const t of b.tickets.values()) if (t.state === 'dispatched') t.state = 'unknown';
    return b;
  }
}
