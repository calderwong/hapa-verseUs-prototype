/** Replay-linked playtest commentary. No rule mutations; email lives in private credit events. */
import { initializeMatch, stateFingerprint } from '../rules/state.js';
import { createContext } from '../rules/context.js';
import { openTick } from '../rules/session.js';
import { resolveTick } from '../rules/match.js';
import { clone } from '../rules/encoding.js';
import { hashOf } from '../competition/contract.js';
export const CREDIT_REMINDER = 'You can play anonymously. If you would like credit for your playtesting feedback, use Add email on the left. It is optional and stays private with this game.';
export const emptyPlaytest = () => ({ schema: 'hapa.versus.playtest/1', anchors: [], messages: [], credits: [], pending: null });
const refuse = (text, status = 400) => { throw Object.assign(Error(text), { status }); };
export function pieceMentions(state) {
 return Object.values(state.parties).filter(p => p.alive && !p.retired).map(p => ({ id: p.id, label: `${p.owner} ${p.mount || 'Pawn'} · ${p.id}`, owner: p.owner, position: p.region ?? null }));
}
export function replayBoard(replay, anchor) {
 const session = { manifest: replay.manifest, ctx: createContext(replay.manifest), state: initializeMatch(replay.manifest), events: [] };
 if (!Number.isSafeInteger(anchor.historyCount) || anchor.historyCount < 0 || anchor.historyCount > replay.ticks.length) throw Error('Invalid chat replay position');
 for (const tick of replay.ticks.slice(0, anchor.historyCount)) {
  openTick(session); const gen = resolveTick(session.state, session.ctx, tick.plans); let step = gen.next(), i = 0;
  while (!step.done) { if (i >= tick.choices.length) throw Error('Missing replay choice'); step = gen.next(tick.choices[i++]); }
  if (stateFingerprint(session.state) !== tick.fingerprint) throw Error('Replay checkpoint differs');
 }
 if (anchor.open) openTick(session);
 if (anchor.locked) { const gen = resolveTick(session.state, session.ctx, anchor.locked); let step = gen.next(); for (const c of anchor.choices) { if (step.done) throw Error('Invalid chat choice position'); step = gen.next(c); } }
 if (stateFingerprint(session.state) !== anchor.stateHash) throw Error('Chat board fingerprint differs');
 return session.state;
}
export class PlaytestJournal {
 constructor(match, data = emptyPlaytest(), { persist, flush, emit, credit, reply, queue }) {
  Object.assign(this, { match, data, persist, flush, emit, credit, reply, queue });
 }
 snapshot() { return { schema: this.data.schema, anchors: this.data.anchors, messages: this.data.messages, pending: this.data.pending ? { messageId: this.data.pending.messageId } : null }; }
 _save() { if (JSON.stringify(this.data).length > 900000) refuse('This game’s feedback storage is full.', 413); this.persist(); }
 anchor() {
  const m = this.match, stateHash = stateFingerprint(m.state), last = m.history.at(-1);
  const recipe = { historyCount: m.history.length, tick: m.state.tick, stateHash, plans: clone(m.current?.plans ?? {}), open: m.state.tick > (last?.tick ?? 0), locked: m.current?.locked && last?.tick !== m.state.tick ? { A: m.current.locked.A, B: m.current.locked.B } : null, choices: m.current?.locked && last?.tick !== m.state.tick ? m.current.choices.map(c => c.answer) : [] };
  const id = hashOf(recipe); let a = this.data.anchors.find(a => a.id === id);
  if (!a) { if (this.data.anchors.length >= 256 || JSON.stringify(this.data).length > 850000) refuse('This game’s feedback storage is full.', 413); a = { id, ...clone(recipe) }; replayBoard(m.session.replay, a); this.data.anchors.push(a); this._save(); }
  return { anchor: a, pieces: pieceMentions(m.state) };
 }
 board(id) { const a = this.data.anchors.find(a => a.id === id); if (!a) refuse('Unknown comment position'); return replayBoard(this.match.session.replay, a); }
 async intro() {
  if (this.credit() || this.data.messages.length) return;
  const { anchor } = this.anchor(); this.data.messages.push({ id: 'credit-reminder', role: 'avatar', producer: 'host-notice', text: CREDIT_REMINDER, anchorId: anchor.id, mentions: [], at: new Date().toISOString() }); this._save(); await this.flush();
 }
 async send({ id, text, anchorId, mentions = [] }) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(id) || typeof text !== 'string' || !text.trim() || text.length > 2000 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) refuse('Write a message of 1–2000 characters.');
  const prior = this.data.messages.find(m => m.id === id);
  if (prior) { if (prior.text !== text.trim() || prior.anchorId !== anchorId || JSON.stringify(prior.mentions.map(m=>m.id)) !== JSON.stringify(mentions)) refuse('Message ID already used.', 409); return this.snapshot(); }
  if (this.data.pending) refuse('Wait for the avatar’s current reply before sending another message.', 409);
  if (this.data.messages.filter(m => m.role === 'user').length >= 128 || JSON.stringify(this.data).length > 840000) refuse('This game’s feedback storage is full.', 413);
  const board = this.board(anchorId), pieces = pieceMentions(board), allowed = new Map(pieces.map(p => [p.id,p]));
  if (!Array.isArray(mentions) || mentions.length > 8 || new Set(mentions).size !== mentions.length || mentions.some(id => !allowed.has(id))) refuse('Choose pieces from this message’s board position.');
  const message = { id, role: 'user', producer: 'player', text: text.trim(), anchorId, mentions: mentions.map(id => allowed.get(id)), at: new Date().toISOString() };
  this.data.messages.push(message); this.data.pending = { messageId: id, dispatched: false }; this._save(); await this.flush(); this.emit('playtest', { playtest: this.snapshot() });
  this._respond(message, board).catch(() => {}); return this.snapshot();
 }
 async _respond(message, board) {
  let lease, text, producer = 'model'; const started = Date.now();
  try {
   lease = await this.queue.acquire({ key: `${this.match.matchId}:chat:${message.id}` });
   if (this.match.suspending) return;
   this.data.pending.dispatched = true; this._save(); await this.flush();
   const result = await this.reply({ message, board, messages: this.data.messages.filter(m => m.producer !== 'host-notice').slice(-12) });
   text = result.reply; if (!text) throw Error('unavailable');
  } catch { producer = 'host-notice'; text = 'Your comment and its board position are saved. My model reply is unavailable right now; you can keep playing.'; }
  finally { lease?.release(); }
  if (this.match.suspending) return;
  this.data.messages.push({ id: `${message.id}-reply`, role: 'avatar', producer, text, anchorId: message.anchorId, mentions: message.mentions, at: new Date().toISOString(), latencyMs: Date.now() - started });
  this.data.pending = null; this._save(); await this.flush(); this.emit('playtest', { playtest: this.snapshot() });
 }
 async recover() {
  if (!this.data.pending) return;
  const m = this.data.messages.find(m => m.id === this.data.pending.messageId);
  if (m) this.data.messages.push({ id: `${m.id}-reply`, role: 'avatar', producer: 'host-notice', text: 'Your feedback is saved. The host restarted before my reply was committed; I have not sent the model request again.', anchorId: m.anchorId, mentions: m.mentions, at: new Date().toISOString() });
  this.data.pending = null; this._save(); await this.flush();
 }
}
