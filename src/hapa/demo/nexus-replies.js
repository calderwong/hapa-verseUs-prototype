import { h } from '../presentation/dom.js';
import { ReadAloud } from './read-aloud.js';

/** Persistent reply reader beside the avatar. Ambient game captions cannot replace it. */
export class NexusReplies {
  constructor(opponent) {
    this.opponent = opponent; this.expanded = true;
    this.title = h('strong', {}, 'Silicon Nexus chat');
    this.toggle = h('button', { 'aria-label': 'Collapse avatar answer', onclick: () => this.setExpanded(!this.expanded) }, '−');
    this.pending = h('p', { class: 'small', role: 'status' });
    this.text = h('div', { class: 'nexus-answer-text', tabindex: 0, 'aria-label': 'Full avatar answer' });
    this.status = h('p', { class: 'small', role: 'status' });
    this.voice = h('select', { 'aria-label': 'Device voice' });
    this.auto = h('input', { type: 'checkbox', onchange: () => { if (this.auto.checked && this.message) this.read(); else if (!this.auto.checked) this.speech.stop(); } });
    this.readButton = h('button', { onclick: () => this.read() }, 'Read aloud');
    this.stopButton = h('button', { onclick: () => this.speech.stop() }, 'Stop reading');
    this.speech = new ReadAloud({ onState: text => { this.status.textContent = text; this.stopButton.disabled = !this.speech.active; }, onSpeaking: on => { opponent._setSpeaking(on); } });
    this.body = h('div', { class: 'nexus-answer-body' }, this.text,
      h('div', { class: 'row' }, this.readButton, this.stopButton),
      h('details', {}, h('summary', {}, 'Read-aloud options'),
        h('p', { class: 'small' }, 'Uses a voice on your device, not the avatar’s own voice.'), this.voice,
        h('label', {}, this.auto, ' Read new replies automatically this match')), this.status);
    this.el = h('section', { class: 'nexus-answer', 'aria-label': 'Avatar answer', hidden: true },
      h('div', { class: 'chat-title' }, this.title, this.toggle), this.pending, this.body);
    opponent.el.append(this.el); opponent.nexusReplies = this;
    this.refreshVoices = () => {
      const selected = this.voice.value, voices = this.speech.voices();
      this.voice.replaceChildren(...voices.map(v => h('option', { value: v.voiceURI }, `${v.name} · ${v.lang}`)));
      if (voices.some(v => v.voiceURI === selected)) this.voice.value = selected;
      else this.voice.value = (voices.find(v => /^en\b/i.test(v.lang)) ?? voices[0])?.voiceURI ?? '';
      this.readButton.disabled = !voices.length; this.auto.disabled = !voices.length;
      if (!voices.length) this.status.textContent = 'No device voice available. Text remains available.';
      else if (!this.speech.active) this.status.textContent = 'Optional read-aloud · device voice';
    };
    this.speech.synth?.addEventListener('voiceschanged', this.refreshVoices); this.refreshVoices();
    this.stopButton.disabled = true;
    this.pageHide = () => this.speech.stop(); window.addEventListener('pagehide', this.pageHide);
  }
  setExpanded(open = !this.expanded, { quiet = true } = {}) {
    this.expanded = !!open; this.body.hidden = !open;
    this.toggle.textContent = open ? '−' : '+';
    this.toggle.setAttribute('aria-label', open ? 'Collapse avatar answer' : 'Expand avatar answer');
    this.toggle.setAttribute('aria-expanded', String(!!open));
    this.opponent.expanded = !!open; this.opponent._render();
    if (!quiet && open) this.text.focus({ preventScroll: true });
    this.opponent.dispatchEvent(new CustomEvent('expanded', { detail: { open: !!open } }));
  }
  show(message, { fresh = false } = {}) {
    if (this.closed || !message) return;
    if (this.message?.id !== message.id) this.speech.stop('');
    this.message = message; this.el.hidden = false;
    this.title.textContent = `${this.opponent.binding.avatar.label} · ${message.producer === 'model' ? 'Nexus reply' : 'notice'}${message.latencyMs ? ` · ${(message.latencyMs / 1000).toFixed(1)}s` : ''}`;
    this.text.textContent = message.text; this.text.scrollTop = 0;
    this.setExpanded(true);
    if (fresh && message.producer === 'model' && this.auto.checked) this.read();
  }
  setPending(pending) { this.pending.textContent = pending ? 'Message saved · waiting for Silicon Nexus…' : ''; if (pending) this.el.hidden = false; }
  read() { if (this.message) { this.opponent.stop(); this.speech.read(this.message.text, this.voice.value); } }
  dispose() {
    if (this.closed) return; this.closed = true; this.speech.dispose();
    this.speech.synth?.removeEventListener('voiceschanged', this.refreshVoices);
    window.removeEventListener('pagehide', this.pageHide); this.el.remove();
    if (this.opponent.nexusReplies === this) this.opponent.nexusReplies = null;
  }
}
