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

/**
 * Integrity of a record sequence (AI-R06): contiguous sequence numbers, each record naming the hash
 * of its predecessor, one run (every runId equals the manifest's), and match records belonging to
 * the frozen schedule. A self-contained chain proves the projection was not edited, dropped or
 * reordered; it does not by itself prove external provenance.
 */
export function integrityOf(records) {
  const faults = [];
  let prev = null;
  const manifest = records[0]?.type === 'run_created' ? records[0].manifest : null;
  if (records.length && !manifest) faults.push({ seq: records[0]?.seq ?? 0, fault: 'the first record is not run_created' });
  const scheduled = new Set((manifest?.schedule ?? []).map((m) => m.matchId));
  records.forEach((r, i) => {
    if (r.seq !== i) faults.push({ seq: r.seq ?? null, at: i, fault: `sequence ${r.seq} at position ${i}` });
    if (r.prev !== prev) faults.push({ seq: r.seq ?? null, at: i, fault: 'previous-record hash does not match' });
    if (manifest?.runId && r.runId && r.runId !== manifest.runId) faults.push({ seq: r.seq, at: i, fault: `record for another run (${r.runId})` });
    if (manifest && r.matchId && !scheduled.has(r.matchId)) faults.push({ seq: r.seq, at: i, fault: `record for an unscheduled match (${r.matchId})` });
    prev = hashOf(r);
  });
  return { ok: faults.length === 0, records: records.length, firstFault: faults[0]?.at ?? null, faults: faults.slice(0, 20) };
}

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
  checkChain() { return integrityOf(this.cache).firstFault; }
  integrity() { return integrityOf(this.cache); }
  /** Approximate stored bytes (the projection's size; the core adds its own tree overhead). */
  bytes() { let n = 0; for (const r of this.cache) n += JSON.stringify(r).length + 1; return n; }
}

export class MemoryJournal extends Base {
  async open() { return this; }
  // records are snapshots, as in durable storage: later changes to an object passed in never alter history
  async append(type, body = {}) { const r = JSON.parse(JSON.stringify(this._make(type, body))); this.cache.push(r); this.head = hashOf(r); return r; }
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
    if (this.mirror) {
      const fs = await import('node:fs'); this._fs = fs;
      const want = this.cache.map((r) => JSON.stringify(r)).join('\n') + (this.cache.length ? '\n' : '');
      const had = fs.existsSync(this.mirror) ? fs.readFileSync(this.mirror, 'utf8') : null;
      this.mirrorRebuilt = had !== want ? (had == null ? 'missing' : 'diverged from the primary core') : null;
      fs.writeFileSync(this.mirror, want); // the projection is rebuilt from the primary core
    }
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
