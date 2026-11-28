/**
 * The competition journal: append-only primary records for one run (design §5).
 *
 * Each record carries its sequence and the hash of the previous record, so a reader can check that
 * nothing was rewritten or dropped. Records are never edited; a correction is a new record. A hash
 * proves integrity and provenance, not that an explanation or a strategic claim is true.
 *
 * `HypercoreJournal` is the durable store (one Hypercore per run, the same primitive the online
 * runtime uses); `MemoryJournal` has the same interface for tests. The ndjson mirror and JSON
 * exports are rebuildable projections for readers that cannot open the locked core.
 */
import { hashOf } from './contract.js';

class Base {
  constructor() { this.cache = []; this.head = null; }
  _make(type, body) {
    const seq = this.cache.length;
    const rec = { v: 1, seq, type, at: new Date().toISOString(), prev: this.head, ...body };
    return rec;
  }
  /** Every record so far, oldest first. */
  all() { return this.cache; }
  of(type) { return this.cache.filter((r) => r.type === type); }
  /** Verify the hash chain; returns the first broken sequence or null. */
  checkChain() {
    let prev = null;
    for (const r of this.cache) { if (r.prev !== prev) return r.seq; prev = hashOf(r); }
    return null;
  }
}

export class MemoryJournal extends Base {
  async open() { return this; }
  async append(type, body = {}) { const r = this._make(type, body); this.cache.push(r); this.head = hashOf(r); return r; }
  async close() {}
}

export class HypercoreJournal extends Base {
  /** @param {string} dir the Hypercore directory; @param {string|null} mirror an ndjson export rewritten from the core on open and appended after each record */
  constructor(dir, mirror = null) { super(); this.dir = dir; this.mirror = mirror; }
  async open() {
    const { default: Hypercore } = await import('hypercore');
    this.core = new Hypercore(this.dir, { valueEncoding: 'json' });
    await this.core.ready();
    for (let i = 0; i < this.core.length; i++) this.cache.push(await this.core.get(i));
    this.head = this.cache.length ? hashOf(this.cache.at(-1)) : null;
    if (this.mirror) { const fs = await import('node:fs'); this._fs = fs; fs.writeFileSync(this.mirror, this.cache.map((r) => JSON.stringify(r)).join('\n') + (this.cache.length ? '\n' : '')); }
    return this;
  }
  get key() { return this.core?.key?.toString('hex') ?? null; }
  async append(type, body = {}) {
    const r = this._make(type, body);
    await this.core.append(r); // durable before the caller acts on it
    this.cache.push(r); this.head = hashOf(r);
    if (this.mirror) this._fs.appendFileSync(this.mirror, `${JSON.stringify(r)}\n`); // a rebuildable projection
    return r;
  }
  async close() { await this.core?.close(); }
}
