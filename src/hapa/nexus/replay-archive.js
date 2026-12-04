/** Private Nexus replay Hypercore. One writer; no swarm, public route or replicated contact data.
 * JSON session records are a crash-recovery outbox. Incremental core records are deduplicated on
 * reopen; heartbeat/checkpoint rewrites do not append copies. Metadata + ticks reconstruct replay.
 */
import Hypercore from 'hypercore';
import { mkdirSync, readdirSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { hashOf } from '../competition/contract.js';
export const NEXUS_STORAGE_CAP = 128 * 1024 * 1024;
const BLOCK_CAP = 512 * 1024, SNAPSHOT_CAP = 2 * 1024 * 1024;
export function directoryBytes(dir) {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isDirectory()) n += directoryBytes(p); else if (e.isFile()) n += statSync(p).size; }
  return n;
}
export class NexusReplayArchive {
  constructor(dir, { capacity = NEXUS_STORAGE_CAP, usedBytes = () => directoryBytes(dir) } = {}) {
    Object.assign(this, { dir, capacity, usedBytes }); this.matches = new Map(); this.pending = new Map(); this.error = null; this.worker = null;
  }
  async open() {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    this.core = new Hypercore(join(this.dir, 'core'), { valueEncoding: 'json' });
    await this.core.ready();
    try { for (let i = 0; i < this.core.length; i++) this._index(await this.core.get(i), i); this._writeIndex(); }
    catch (e) { await this.core.close(); throw e; }
    return this;
  }
  _index(r, seq) {
    if (r.schema !== 'hapa.versus.nexus-replay-event/1') throw Error('Unknown Nexus replay archive schema');
    let m = this.matches.get(r.matchId);
    if (r.type === 'match_opened') {
      if (m) throw Error('Duplicate archive opening');
      m = { opening: seq, openingHash: hashOf(r.body), ticks: [], decisions: [], anchors: [], messages: [], credits: [], finish: null, finishHash: null }; this.matches.set(r.matchId, m);
    } else {
      if (!m) throw Error('Archive record lacks its match opening');
      if (r.type === 'tick_recorded') m.ticks.push({ seq, hash: hashOf(r.body) });
      else if (r.type === 'decision_recorded') m.decisions.push({ seq, hash: hashOf(r.body) });
      else if (r.type === 'board_anchored') m.anchors.push({ seq, hash: hashOf(r.body) });
      else if (r.type === 'chat_recorded') m.messages.push({ seq, hash: hashOf(r.body) });
      else if (r.type === 'tester_attached') m.credits.push({ seq, hash: hashOf(r.body) });
      else if (r.type === 'match_finished') { m.finish = seq; m.finishHash = hashOf(r.body); }
      else throw Error('Unknown Nexus replay event');
    }
  }
  _writeIndex() {
    if (this.indexedLength === this.core.length) return;
    const p = join(this.dir, 'index.json'), data = JSON.stringify({ schema: 'hapa.versus.nexus-replay-index/1', coreKey: this.core.key.toString('hex'), length: this.core.length, matches: Object.fromEntries(this.matches) });
    writeFileSync(`${p}.tmp`, data, { mode: 0o600 }); renameSync(`${p}.tmp`, p); this.indexedLength = this.core.length;
  }
  async _append(matchId, type, body) {
    const record = { schema: 'hapa.versus.nexus-replay-event/1', matchId, type, at: new Date().toISOString(), body };
    const bytes = Buffer.byteLength(JSON.stringify(record));
    // Shared cap covers core data/tree/WAL, JSON outbox and index+atomic-write overlap.
    if (bytes > BLOCK_CAP || this.usedBytes() + bytes * 2 + 1024 * 1024 > this.capacity) throw Error('Nexus replay storage limit reached');
    await this.core.append(record); this._index(record, this.core.length - 1);
  }
  enqueue(record) {
    if (this.error) return;
    const data = JSON.stringify(record);
    if (Buffer.byteLength(data) > SNAPSHOT_CAP || (!this.pending.has(record.matchId) && this.pending.size >= 16)) { this.error = Error('Nexus replay outbox limit reached'); return; }
    this.pending.set(record.matchId, JSON.parse(data));
    this._kick();
  }
  _kick() {
    if (!this.worker && this.pending.size && !this.error) this.worker = this._drain().catch(e => { this.error = e; }).finally(() => { this.worker = null; this._kick(); });
  }
  async _drain() {
    while (this.pending.size) {
      const [id, r] = this.pending.entries().next().value; this.pending.delete(id);
      if (!r.replayBase) throw Error('Nexus replay is missing its manifest');
      const opening = { replay: r.replayBase, agent: r.agentInfo, tester: Object.hasOwn(r, 'initialTester') ? r.initialTester : r.tester ?? null };
      let m = this.matches.get(id);
      if (!m) { await this._append(id, 'match_opened', opening); m = this.matches.get(id); }
      if (m.openingHash !== hashOf(opening)) throw Error('Nexus replay identity changed');
      for (const [field, type, list] of [['history', 'tick_recorded', m.ticks], ['decisions', 'decision_recorded', m.decisions], ['anchors', 'board_anchored', m.anchors], ['messages', 'chat_recorded', m.messages], ['credits', 'tester_attached', m.credits]]) {
        const rows = r[field] ?? r.playtest?.[field] ?? [];
        if (rows.length < list.length) throw Error('Nexus replay checkpoint regressed');
        for (let i = 0; i < rows.length; i++) {
          if (list[i]) { if (list[i].hash !== hashOf(rows[i])) throw Error('Nexus replay checkpoint changed'); }
          else await this._append(id, type, rows[i]);
        }
      }
      if (r.status !== 'active') {
        const result = { status: r.status, result: r.result };
        if (m.finish === null) await this._append(id, 'match_finished', result);
        else if (m.finishHash !== hashOf(result)) throw Error('Nexus replay result changed');
      }
      this._writeIndex();
    }
  }
  async flush() { while (this.worker) await this.worker; if (this.error) throw this.error; }
  reference(id) { const m = this.matches.get(id); return m ? { coreKey: this.core.key.toString('hex'), openingSeq: m.opening, ticks: m.ticks.length, decisions: m.decisions.length, finished: m.finish !== null } : null; }
  async replay(id, { includeTester = false } = {}) {
    await this.flush(); const m = this.matches.get(id); if (!m) return null;
    const start = (await this.core.get(m.opening)).body;
    const replay = { ...start.replay, ticks: [] };
    for (const t of m.ticks) replay.ticks.push((await this.core.get(t.seq)).body);
    if (m.finish !== null) replay.outcome = (await this.core.get(m.finish)).body.result?.outcome;
    replay.playtest = { schema: 'hapa.versus.playtest/1', anchors: [], messages: [] };
    for (const t of m.anchors) replay.playtest.anchors.push((await this.core.get(t.seq)).body);
    for (const t of m.messages) replay.playtest.messages.push((await this.core.get(t.seq)).body);
    if (includeTester) { replay.tester = start.tester; replay.credits = []; for (const t of m.credits) { const credit = (await this.core.get(t.seq)).body; replay.credits.push(credit); replay.tester = credit.tester; } }
    return replay;
  }
  async close() { try { await this.flush(); } finally { await this.core?.close(); } }
}
