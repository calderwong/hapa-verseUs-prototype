/**
 * Browser demo surface: the lobby, persistent opponent identity and the guided first turn
 * (WEB-02/03/07, RED-05, TEL-02/04/05). Everything here presents the existing game; the match runs
 * through the same rules, controllers and replay as the local app.
 */
import { h } from '../presentation/dom.js';
import { BUILD, assetUrl } from './surface.js';
import { bundledPlaylist } from './bundled-music.js';

export const REPO_URL = 'https://github.com/calderwong/hapa-verseUs-prototype';

/** The bundled opponent's identity, in the words RED-05 requires. */
export const RED_HEURISTIC = Object.freeze({
  mode: 'red-heuristic', name: 'Red', controller: 'Heuristic bot', location: 'In your browser',
  title: 'Red · Heuristic bot · Runs in your browser',
  explain: "Red's moves come from programmed tactical rules running in this page. No connection to Calder's agents is needed.",
});

/** The opponent mode chip shown in the match bar for the whole match (never only at setup). */
export function opponentChip(mode) {
  if (!mode) return null;
  const extra = mode.status ? h('span', { class: `opp-status ${mode.statusKind ?? ''}` }, ` · ${mode.status}`) : null;
  return h('div', { class: `opp-mode ${mode.mode}`, role: 'note', title: mode.explain ?? '' }, 'vs ', h('b', {}, mode.name), ` · ${mode.controller} · ${mode.location}`, extra);
}

/** Credits for the three bundled recordings (MUS-02), as a details element. */
function creditsBlock() {
  const list = h('ul', { class: 'demo-credits' }, h('li', { class: 'dim' }, 'Loading credits…'));
  bundledPlaylist().then((pl) => list.replaceChildren(...pl.tracks.map((t) => h('li', {},
    h('b', {}, t.title), ` — ${t.album}, track ${t.trackNumber}. By ${t.credits.author}; made with ${t.credits.generator.name} (${t.credits.generator.model} ${t.credits.generator.version}). `,
    h('span', { class: 'dim' }, `Recording ${t.recordingId}. ${t.terms.distribution}`))))).catch((e) => list.replaceChildren(h('li', { class: 'warn' }, `Credits unavailable: ${e.message}`)));
  return h('details', { class: 'demo-music' }, h('summary', {}, 'Music: three songs from Calder’s Echo Album'), h('p', { class: 'small dim' }, 'They ship with this page and play without any music service. Sound starts only when you choose Sound on.'), list);
}

/**
 * The demo lobby. `nexus` is the Silicon Nexus panel element (or null when the relay is not part of
 * this build); the heuristic Start never depends on it.
 */
export function demoSetup(app, { nexus = null } = {}) {
  let guided = true;
  try { guided = localStorage.getItem('hapa-versus.demo.guided') !== 'off'; } catch { /* storage unavailable */ }
  const guide = h('input', { type: 'checkbox', checked: guided, 'aria-label': 'Show the guided first turn', onchange: (e) => { try { localStorage.setItem('hapa-versus.demo.guided', e.target.checked ? 'on' : 'off'); } catch { /* ignore */ } } });
  const start = () => app.startDemoMatch({ guided: guide.checked });
  return h('div', { class: 'card-sheet setup demo-setup' },
    h('h1', {}, 'Hapa Versus'),
    h('p', { class: 'lede' }, 'Two armies, one table. Hold territory to mint public Cards, then spend each Card on movement, Mana or its ability. Take the enemy Capital or defeat its Commander.'),
    h('p', { class: 'small center' }, h('button', { class: 'linkish', onclick: () => app._help() }, 'How to play'), ' · ', h('a', { href: REPO_URL, target: '_blank', rel: 'noopener' }, 'Source and docs')),
    h('section', { class: 'local-panel demo-play', 'aria-label': 'Play Red in your browser' },
      h('h2', { class: 'local-heading' }, 'Play Red'),
      h('div', { class: 'opp-card' },
        h('img', { class: 'opp-card-face', src: assetUrl('red/projects/red-motion-20261015-v8/source.png'), alt: 'Red, a Hapa Avatar', width: 84, height: 105, loading: 'eager' }),
        h('div', {}, h('b', { class: 'opp-card-title' }, RED_HEURISTIC.title), h('p', { class: 'small' }, RED_HEURISTIC.explain), h('p', { class: 'small dim' }, 'Red is shown by the actual Hapa Mesh Avatar renderer, bundled with this page. Red reacts to the game in captions; there is no live voice in the demo.'))),
      h('div', { class: 'row' }, h('button', { class: 'primary', 'data-autofocus': true, onclick: start }, 'Start match'), h('label', { class: 'inline small' }, guide, ' Guide my first turn')),
      h('p', { class: 'small dim' }, 'You play seat A (the near side). A match takes 15–30 minutes; you can start another at any time.')),
    nexus ?? h('section', { class: 'nexus-panel', 'aria-label': 'Silicon Nexus agents' }, h('h2', { class: 'local-heading' }, 'Calder’s local agents'), h('p', { class: 'small dim', role: 'status' }, 'Nexus status unavailable: this build has no relay configured. Red in your browser is always available.')),
    creditsBlock(),
    h('details', {}, h('summary', {}, 'Controls'), h('div', { class: 'keys' },
      ...[['Left click', 'select a party, member, territory or Card'], ['Right click', 'set the selected party’s destination'], ['M', 'show the selected party’s legal destinations'], ['1–9', 'your Card in that home column'], ['U / B / C', 'Supply, Burn or Ability with the selected Card'], ['Ctrl/⌘ + Enter', 'Ready'], ['Left-drag · Right-drag', 'pan · orbit'], ['Wheel', 'zoom'], ['Esc', 'cancel / close'], ['?', 'help in a match']].map(([k, v]) => h('div', {}, h('kbd', {}, k), ' ', v)))),
    h('p', { class: 'small dim demo-foot' }, `Laptop or desktop browser with WebGL 2 (current Chrome, Edge, Firefox or Safari). Phones are not supported yet. Build ${String(BUILD.revision).slice(0, 7)}${BUILD.builtAt ? ` · ${BUILD.builtAt.slice(0, 10)}` : ''}.`));
}

const STEPS = [
  { id: 'win', title: 'How to win', text: 'Take the enemy Capital (the gold square on the far edge) with a party, or defeat the enemy Commander (★). You are seat A, on the near side.', next: 'Next' },
  { id: 'mint', title: 'Territory mints Cards', text: 'Each Tick, the active columns you hold mint public Cards into the banks along the edge. Hover a Card to read it.', next: 'Next' },
  { id: 'use', title: 'Give one Card one use', text: 'A Card has three uses, and you choose one: Supply (fuel a party’s move), Burn (Mana in your Fire Pit) or its Ability. Select a Card (1–9 or click it), then press U for Supply. A refused choice says why.', done: (p) => p.some((c) => ['load_supply', 'burn_card', 'play_ability'].includes(c.type)) },
  { id: 'move', title: 'Move a party', text: 'Click one of your parties, then right-click a highlighted territory (or press M to show where its Supply can reach). One destination per party.', done: (p) => p.some((c) => c.type === 'set_destination') },
  { id: 'ready', title: 'Press Ready', text: 'Ready (top bar, or Ctrl/⌘ + Enter) commits your plan. Red plans at the same time; when both are Ready the Tick resolves and plays back.', done: (_p, app) => !!app.agreement?.current(app.viewSeat) || app.state.tick > 1 },
];

/** A short, dismissible guided first turn that advances on the player's actual plan (WEB-03). */
export class GuidedTurn {
  constructor(app) {
    this.app = app;
    this.i = 0;
    this.el = h('section', { class: 'guide', role: 'dialog', 'aria-label': 'Guided first turn', 'aria-live': 'polite' });
    app.el.world.append(this.el);
    for (const t of ['pointerdown', 'wheel', 'contextmenu']) this.el.addEventListener(t, (e) => e.stopPropagation());
    this.render();
  }
  get step() { return STEPS[this.i]; }
  update() {
    if (this.disposed || !this.app.session) return;
    // every step the player's actual plan already satisfies is done (they may do several at once)
    while (this.step?.done && this.step.done(this.app.plans?.[this.app.viewSeat] ?? [], this.app)) this.i++;
    if (this.i >= STEPS.length) { this.finish(); return; }
    if (this.app.state.tick > 1 && this.i < STEPS.length) { this.finish(); return; }
    this.render();
  }
  render() {
    const s = this.step;
    if (!s) return;
    const key = `${this.i}`;
    if (this._key === key) return;
    this._key = key;
    this.el.replaceChildren(
      h('div', { class: 'guide-head' }, h('b', {}, `${this.i + 1}/${STEPS.length} · ${s.title}`), h('button', { class: 'linkish', 'aria-label': 'Close the guide', onclick: () => this.finish(true) }, 'Skip')),
      h('p', {}, s.text),
      h('div', { class: 'row' }, this.i > 0 ? h('button', { onclick: () => { this.i--; this._key = null; this.render(); } }, 'Back') : null,
        s.next ? h('button', { class: 'primary', onclick: () => { this.i++; this._key = null; this.render(); } }, s.next) : h('span', { class: 'dim small' }, 'Do it on the board to continue')));
  }
  finish(skipped = false) {
    if (this.disposed) return;
    this.disposed = true;
    this.el.remove();
    if (!skipped) this.app._toast?.('First turn done. Help (?) is always in the top bar.');
  }
  dispose() { this.disposed = true; this.el.remove(); }
}
