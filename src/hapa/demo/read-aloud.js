/** Optional device speech. Never selects a remote voice or stores generated audio. */
export class ReadAloud {
  constructor({ synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance, onState = () => {}, onSpeaking = () => {} } = {}) {
    Object.assign(this, { synth, Utterance, onState, onSpeaking, generation: 0, active: false, closed: false });
  }
  voices() { return this.synth?.getVoices().filter(v => v.localService === true) ?? []; }
  stop(label = 'Stopped') {
    this.generation++; clearTimeout(this.timer);
    if (this.active) this.synth.cancel();
    this.active = false; this.utterance = null; this.onSpeaking(false); this.onState(label);
  }
  read(text, voiceURI) {
    if (this.closed) return false;
    this.stop('');
    const voices = this.voices(), voice = voices.find(v => v.voiceURI === voiceURI) ?? voices.find(v => /^en\b/i.test(v.lang)) ?? voices[0];
    if (!voice || !this.Utterance) { this.onState('No device voice available. You can still read the full answer.'); return false; }
    // Short chunks avoid platform limits on a single long utterance. No retries or queued answers.
    const chunks = String(text).slice(0, 1200).match(/.{1,180}(?:\s|$)|\S{1,180}/gs) ?? [];
    const gen = this.generation; let index = 0;
    const live = () => !this.closed && this.active && this.generation === gen;
    this.active = true;
    this.timer = setTimeout(() => { if (live()) this.stop('Read-aloud timed out. Press Read aloud to try again.'); }, 120000);
    const next = () => {
      if (!live()) return;
      if (index === chunks.length) { this.active = false; clearTimeout(this.timer); this.utterance = null; this.onSpeaking(false); this.onState('Finished reading'); return; }
      const utterance = this.utterance = new this.Utterance(chunks[index++]);
      utterance.voice = voice; utterance.lang = voice.lang; utterance.rate = 1;
      this.onState(`Preparing device voice · ${index}/${chunks.length}`);
      utterance.onstart = () => { if (live()) { this.onSpeaking(true); this.onState(`Reading aloud · ${index}/${chunks.length}`); } };
      utterance.onend = () => { if (live()) next(); };
      utterance.onerror = () => { if (live()) this.stop('Could not read aloud. The full answer is still available.'); };
      try { this.synth.speak(utterance); } catch { this.stop('Read-aloud is unavailable in this browser.'); }
    };
    next(); return this.active;
  }
  dispose() { this.stop(''); this.closed = true; }
}
