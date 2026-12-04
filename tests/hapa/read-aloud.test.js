import test from 'node:test';
import assert from 'node:assert/strict';
import { ReadAloud } from '../../src/hapa/demo/read-aloud.js';

const fixture = (voices = [{ voiceURI: 'local', name: 'Device voice', lang: 'en-US', localService: true }]) => {
  const spoken = [], states = [], speaking = []; let cancels = 0;
  const synth = { getVoices: () => voices, speak: u => spoken.push(u), cancel: () => cancels++ };
  class Utterance { constructor(text) { this.text = text; } }
  const reader = new ReadAloud({ synth, Utterance, onState: s => states.push(s), onSpeaking: s => speaking.push(s) });
  return { reader, spoken, states, speaking, get cancels() { return cancels; } };
};
test('read-aloud refuses remote voices and preserves text-only fallback', () => {
  const f = fixture([{ voiceURI: 'remote', lang: 'en-US', localService: false }]);
  assert.equal(f.reader.read('Private playtesting comment'), false);
  assert.equal(f.spoken.length, 0); assert.match(f.states.at(-1), /No device voice/); f.reader.dispose();
});
test('long answers speak sequentially, preserve all text and finish without queueing multiple utterances', () => {
  const f = fixture(); const text = 'This is a long answer with enough detail to test readable speech. '.repeat(15).trim();
  assert.equal(f.reader.read(text), true); assert.equal(f.spoken.length, 1);
  for (let i = 0; i < f.spoken.length; i++) { assert.ok(i < 12); f.spoken[i].onstart(); f.spoken[i].onend(); }
  assert.equal(f.spoken.map(u => u.text).join(''), text);
  assert.equal(f.reader.active, false); assert.equal(f.states.at(-1), 'Finished reading');
  assert.equal(f.speaking.at(-1), false); f.reader.dispose();
});
test('stop, replacement and disposal fence late speech callbacks and do not repeat inference or speech', () => {
  const f = fixture(); f.reader.read('First '.repeat(60)); const old = f.spoken[0];
  f.reader.read('Replacement answer'); assert.equal(f.cancels, 1);
  old.onstart(); old.onend(); old.onerror(); assert.equal(f.spoken.length, 2); assert.equal(f.reader.active, true);
  const current = f.spoken[1]; f.reader.stop(); current.onend(); assert.equal(f.cancels, 2); assert.equal(f.reader.active, false);
  f.reader.dispose(); assert.equal(f.reader.read('Should never play'), false); assert.equal(f.spoken.length, 2);
});
