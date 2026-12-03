/** Bounded FIFO leases shared by all Nexus games. A busy model waits; it is not a fallback. */
export class DecisionQueue {
  constructor({ concurrency = 1, maxQueued = 8, maxWaitMs = 600_000, now = Date.now } = {}) {
    if (!Number.isSafeInteger(concurrency) || concurrency < 1 || !Number.isSafeInteger(maxQueued) || maxQueued < 0 || !Number.isFinite(maxWaitMs) || maxWaitMs <= 0) throw Error('invalid queue bounds');
    Object.assign(this, { concurrency, maxQueued, maxWaitMs, now });
    this.running = new Map(); this.pending = []; this.closed = false;
  }
  acquire({ key, signal, onState = () => {}, queuedAt = this.now() }) {
    if (this.closed || signal?.aborted) return Promise.reject(Object.assign(Error('decision cancelled'), { code: 'queue-cancelled' }));
    if (this.running.has(key) || this.pending.some((x) => x.key === key)) return Promise.reject(Object.assign(Error('duplicate queued decision'), { code: 'queue-duplicate' }));
    if (this.running.size >= this.concurrency && this.pending.length >= this.maxQueued) return Promise.reject(Object.assign(Error('decision queue is full'), { code: 'queue-full' }));
    return new Promise((resolve, reject) => {
      const item = { key, signal, onState, queuedAt, resolve, reject };
      item.cancel = () => this._remove(item, 'queue-cancelled');
      signal?.addEventListener('abort', item.cancel, { once: true });
      item.timer = setTimeout(() => this._remove(item, 'queue-timeout'), Math.max(0, this.maxWaitMs - (this.now() - queuedAt)));
      this.pending.push(item); this._pump();
    });
  }
  _clean(item) { clearTimeout(item.timer); item.signal?.removeEventListener('abort', item.cancel); }
  _remove(item, code) {
    const i = this.pending.indexOf(item); if (i < 0) return;
    this.pending.splice(i, 1); this._clean(item);
    item.reject(Object.assign(Error(code === 'queue-timeout' ? 'decision waited too long in the queue' : 'decision cancelled'), { code }));
    this._pump();
  }
  _notify(item, state) { try { item.onState(state); } catch { /* observers never own queue progress */ } }
  _pump() {
    while (!this.closed && this.running.size < this.concurrency && this.pending.length) {
      const item = this.pending.shift(); this._clean(item);
      if (item.signal?.aborted || this.now() - item.queuedAt >= this.maxWaitMs) {
        item.reject(Object.assign(Error('queued decision expired or cancelled'), { code: item.signal?.aborted ? 'queue-cancelled' : 'queue-timeout' })); continue;
      }
      const startedAt = this.now(); this.running.set(item.key, item);
      this._notify(item, { phase: 'requesting', queuedAt: item.queuedAt, startedAt, position: 0 });
      let released = false;
      item.resolve({ queueMs: Math.max(0, startedAt - item.queuedAt), release: () => {
        if (released) return; released = true; this.running.delete(item.key); this._pump();
      } });
    }
    this.pending.forEach((item, i) => this._notify(item, { phase: 'queued', position: i + 1, queuedAt: item.queuedAt, startedAt: null }));
  }
  snapshot() { return { running: this.running.size, queued: this.pending.length, concurrency: this.concurrency, maxWaitMs: this.maxWaitMs }; }
  close() { this.closed = true; for (const item of [...this.pending]) this._remove(item, 'queue-cancelled'); }
}

/** Only inference-eligible receipts contribute; absent historical timings stay unknown. */
export function latencySummary(decisions) {
  const samples = decisions.filter((d) => d.requestId && Number.isFinite(d.elapsedMs)).slice(-32);
  const totals = samples.map((d) => d.elapsedMs).sort((a, b) => a - b);
  const last = samples.at(-1);
  return { samples: samples.length, last: last ? { totalMs: last.elapsedMs, queueMs: last.queueMs ?? null, modelMs: last.modelMs ?? null } : null,
    p50Ms: totals.length ? totals[Math.ceil(totals.length * .5) - 1] : null, p95Ms: totals.length ? totals[Math.ceil(totals.length * .95) - 1] : null };
}
