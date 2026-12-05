/**
 * Browser demo surface: the lobby, persistent opponent identity and the guided first turn
 * (WEB-02/03/07, RED-05, TEL-02/04/05). Everything here presents the existing game; the match runs
 * through the same rules, controllers and replay as the local app.
 */
import { replayReview } from './playtest-ui.js';
import { h } from '../presentation/dom.js';
import { BUILD, assetUrl } from './surface.js';
import { DEMO_AVATARS, demoAvatar, heuristicMode } from './avatars.js';
import { normalizeTesterEmail, TESTER_CREDIT_NOTICE } from '../nexus/tester-credit.js';
import { readTesterCookie, rememberTesterEmail } from './tester-cookie.js';
import { bundledPlaylist } from './bundled-music.js';

export const REPO_URL = 'https://github.com/calderwong/hapa-verseUs-prototype';

/** The bundled opponent's identity, in the words RED-05 requires. */
export const RED_HEURISTIC = Object.freeze(heuristicMode('red-reaper'));

/** The opponent mode chip shown in the match bar for the whole match (never only at setup). */
export function opponentChip(mode) {
  if (!mode) return null;
  // compact in the bar (it truncates first, so Ready and the menu always stay on screen); the full
  // identity is in the tooltip, the accessible name and Details
  const full = `vs ${mode.name} · ${mode.controller} · ${mode.location}${mode.status ? ` · ${mode.status}` : ''}`;
  const extra = mode.status ? h('span', { class: `opp-status ${mode.statusKind ?? ''}` }, ` · ${mode.status}`) : null;
  return h('div', { class: `opp-mode ${mode.mode}`, role: 'note', 'aria-label': full, title: `${full}${mode.explain ? `\n${mode.explain}` : ''}` },
    h('span', { class: 'opp-mode-text' }, 'vs ', h('b', {}, mode.name), ` · ${mode.short ?? `${mode.controller} · ${mode.location}`}`, extra),
    mode.details ? h('button', { class: 'linkish', 'aria-label': 'Who is playing: details', onclick: mode.details }, 'Details') : null);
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
 * The demo lobby offers Red, Thor and Leo with browser heuristic or the same hosted controller.
 * An unavailable reservation falls back explicitly to the selected avatar's browser bot.
 * `nexus` is { status, reserve, saved } (or null when this build pins no Nexus host).
 */
export function demoSetup(app, { nexus = null } = {}) {
  let guided = true, avatarId = 'red-reaper';
  try { guided = localStorage.getItem('hapa-versus.demo.guided') !== 'off'; avatarId = localStorage.getItem('hapa-versus.demo.avatar') ?? avatarId; } catch { /* optional preferences */ }
  if (!demoAvatar(avatarId)) avatarId = 'red-reaper';
  const selected = () => demoAvatar(avatarId);
  const guide = h('input', { type: 'checkbox', checked: guided, 'aria-label': 'Show the guided first turn', onchange: (e) => { try { localStorage.setItem('hapa-versus.demo.guided', e.target.checked ? 'on' : 'off'); } catch { /* optional */ } } });
  let choice = 'stock', st = null, gen = 0, timer = null;
  const nexusStatus = h('span', { class: 'small nexus-dim', role: 'status' }, 'Checking Silicon Nexus…');
  const why = h('p', { class: 'small dim' });
  const stockName = h('b'), nexusName = h('b');
  const stockRadio = h('input', { type: 'radio', name: 'demo-controller', 'aria-label': 'Stock bot in your browser', checked: true, onchange: () => { choice = 'stock'; draw(); } });
  const nexusRadio = h('input', { type: 'radio', name: 'demo-controller', 'aria-label': 'Local agent on Silicon Nexus', onchange: () => { choice = 'nexus'; draw(); } });
  const start = h('button', { class: 'primary', 'data-autofocus': true, onclick: () => go() }, 'Start match');
  const note = h('p', { class: 'small', role: 'status' });
  const resume = h('span');
  const email = h('input', { type: 'email', id: 'tester-email', maxlength: 254, autocomplete: 'email', placeholder: 'you@example.com', value: readTesterCookie(), 'aria-describedby': 'tester-credit-notice' });
  const remember = h('input', { type: 'checkbox', checked: true, 'aria-label': 'Remember my email on this browser', onchange: () => { if (!remember.checked) rememberTesterEmail('', false); } });
  const cookieStatus = h('span', { class: 'small', role: 'status' });
  const credit = h('fieldset', { class: 'tester-credit' }, h('legend', {}, 'Email capture · optional tester credit'),
    h('label', { for: 'tester-email' }, 'Email (optional)'), email,
    h('p', { id: 'tester-credit-notice', class: 'small dim' }, 'For Silicon Nexus games only. By providing your email and starting a game, you let Calder keep it privately with that game’s replay to recognize your testing contributions later. It is not a verified identity, mailing-list signup or public credit. Leave blank to play anonymously.'),
    h('div', { class: 'row small' }, h('label', { class: 'inline' }, remember, ' Remember on this browser for 180 days'),
      h('button', { type: 'button', class: 'linkish', onclick: () => { email.value = ''; rememberTesterEmail('', false); cookieStatus.textContent = 'Forgotten on this browser. Previously submitted game records are unchanged.'; } }, 'Forget saved email')), cookieStatus);

  const portraits = DEMO_AVATARS.map((a) => h('label', { class: 'demo-avatar-option' },
    h('input', { type: 'radio', name: 'demo-avatar', value: a.id, checked: a.id === avatarId, 'aria-label': `Play against ${a.name}`, onchange: () => {
      avatarId = a.id; try { localStorage.setItem('hapa-versus.demo.avatar', avatarId); } catch { /* optional */ } draw();
    } }), h('img', { src: assetUrl(a.portrait), alt: '', width: 76, height: 86 }), h('b', {}, a.name)));
  const draw = () => {
    const a = selected(), offered = st?.agents?.find((x) => x.id === a.agentId && x.avatarId === a.id && x.ready);
    const available = st?.state === 'available' && !!offered;
    nexusRadio.disabled = !available;
    if (!available && choice === 'nexus') choice = 'stock';
    email.disabled = choice !== 'nexus'; remember.disabled = choice !== 'nexus';
    nexusRadio.checked = choice === 'nexus'; stockRadio.checked = choice === 'stock';
    stockName.textContent = `${a.name} · Stock bot`; nexusName.textContent = `${a.name} · Silicon Nexus`;
    nexusStatus.textContent = !st ? 'Checking…' : available ? 'Available now' : st.state === 'available' ? `${a.name} is not currently offered` : st.text;
    nexusStatus.className = `small nexus-${available ? 'ok' : NEXUS_KIND[st?.state] ?? 'dim'}`;
    why.textContent = available ? `${a.name} plays with its own local model: ${modelName(offered.model?.model)}. Decisions share one queue on Calder’s computer.` : st?.why ?? `${a.name} can always play using the stock bot in your browser.`;
    start.textContent = choice === 'nexus' ? `Start match · ${a.name} on Silicon Nexus` : `Start match · ${a.name}’s stock bot`;
    resume.replaceChildren(...(nexus?.saved() ? [h('button', { onclick: async () => {
      const saved = nexus.saved(); if (!saved) return;
      try { await app.startNexusMatch({ ...saved, endpoint: st?.endpoint ?? saved.endpoint }); } catch (err) { note.textContent = `Could not resume: ${err.message}`; }
    } }, 'Resume my Silicon Nexus game')] : []));
  };
  const refresh = async () => {
    if (!nexus) return;
    const g = ++gen, result = await nexus.status();
    if (g !== gen || !start.isConnected) return;
    const first = !st; st = result;
    if (first && st.state === 'available') choice = 'nexus';
    draw(); clearTimeout(timer); timer = setTimeout(refresh, 10000);
  };
  const go = async () => {
    const a = selected(), opts = { guided: guide.checked, avatarId: a.id };
    if (choice !== 'nexus') return app.startDemoMatch(opts);
    let testerEmail;
    try { testerEmail = normalizeTesterEmail(email.value); if (!email.reportValidity()) return; }
    catch (e) { note.textContent = e.message; email.focus(); return; }
    try { const saved = rememberTesterEmail(testerEmail, remember.checked); if (testerEmail && remember.checked && !saved) cookieStatus.textContent = 'This browser did not retain the cookie. Your email can still be attached to this game.'; }
    catch { cookieStatus.textContent = 'Cookie storage is unavailable; your email can still be attached to this game.'; }
    start.disabled = true; note.textContent = `Reserving a game with ${a.name} on Silicon Nexus…`;
    try { await app.startNexusMatch(await nexus.reserve(st.endpoint, a.agentId, testerEmail ? { testerEmail, testerNotice: TESTER_CREDIT_NOTICE } : {}), opts); }
    catch (err) { app.startDemoMatch({ ...opts, notice: `${a.name} on Silicon Nexus is unavailable (${err.message}). Playing ${a.name}’s stock bot in your browser instead.` }); }
  };
  draw(); refresh();
  return h('div', { class: 'card-sheet setup demo-setup' },
    h('h1', {}, 'Hapa Versus'),
    h('p', { class: 'lede' }, 'Two armies, one table. Hold territory to mint public Cards, then spend each Card on movement, Mana or its ability. Take the enemy Capital or defeat its Commander.'),
    h('p', { class: 'small center demo-links' }, h('button', { class: 'linkish', onclick: () => app._help() }, 'How to play'), ' · ', h('a', { class: 'github-badge', href: REPO_URL, target: '_blank', rel: 'noopener noreferrer' }, 'View on GitHub')),
    h('section', { class: 'local-panel demo-play', 'aria-label': 'Choose your opponent' },
      h('h2', { class: 'local-heading' }, 'Choose your opponent'),
      h('div', { class: 'demo-avatar-choices', role: 'radiogroup', 'aria-label': 'Opponent avatar' }, ...portraits),
      h('p', { class: 'small dim' }, 'Red, Thor and Leo each bring their own animated avatar and captions. Choose who makes their moves:'),
      h('div', { class: 'controller-choice', role: 'radiogroup', 'aria-label': 'Opponent controller' },
        h('label', { class: 'choice-row' }, nexusRadio, h('span', {}, nexusName, ' · model-assisted · ', nexusStatus, why)),
        h('label', { class: 'choice-row' }, stockRadio, h('span', {}, stockName, ' · heuristic · runs in your browser · always available', h('span', { class: 'small dim block' }, 'Programmed tactical rules; no connection to Silicon Nexus needed.')))),
      h('p', { class: 'small dim' }, 'On Silicon Nexus each avatar has its own local model (Red: Qwen4 35B-A3B, Thor: Ornith 1.5 35B-A3B, Leo: Inkling 2 Mini, as reported by the host). The model chooses legal movement and counter options; the stock bot handles the rest and any model failure, always labelled.'),
      credit,
      h('div', { class: 'row' }, start, resume, h('label', { class: 'inline small' }, guide, ' Guide my first turn')), note,
      h('p', { class: 'small dim' }, 'You play seat A (the near side). A match takes 15–30 minutes.')),
    h('label', {class:'small'}, 'Review a downloaded playtest replay ', h('input', {type:'file',accept:'.json', 'aria-label':'Open playtest replay',onchange:async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>4*1024*1024)throw Error('Replay file is too large.');replayReview(app,JSON.parse(await file.text()));}catch(err){note.textContent=err.message;}}})),
    creditsBlock(),
    h('details', {}, h('summary', {}, 'Controls'), h('div', { class: 'keys' },
      ...[['Left click', 'select a party, member, territory or Card'], ['Right click', 'set the selected party’s destination'], ['M', 'show legal destinations'], ['1–9', 'your Card in that home column'], ['U / B / C', 'Supply, Burn or Ability'], ['Ctrl/⌘ + Enter', 'Ready'], ['Left-drag · Right-drag', 'pan · orbit'], ['Wheel', 'zoom'], ['?', 'help in a match']].map(([k, v]) => h('div', {}, h('kbd', {}, k), ' ', v)))),
    h('p', { class: 'small dim demo-foot' }, `Laptop or desktop browser with WebGL 2. Phones are not supported yet. Build ${String(BUILD.revision).slice(0, 7)}${BUILD.builtAt ? ` · ${BUILD.builtAt.slice(0, 10)}` : ''}.`));
}

const STEPS = [
  { id: 'win', title: 'How to win', text: 'Take the enemy Capital (the gold square on the far edge) with a party, or defeat the enemy Commander (★). You are seat A, on the near side.', next: 'Next' },
  { id: 'mint', title: 'Territory mints Cards', text: 'Each Tick, the active columns you hold mint public Cards into the banks along the edge. Hover a Card to read it.', next: 'Next' },
  { id: 'use', title: 'Give one Card one use', text: 'A Card has three uses, and you choose one: Supply (fuel a party’s move), Burn (Mana in your Fire Pit) or its Ability. Select a Card (1–9 or click it), then press U for Supply. A refused choice says why.', done: (p) => p.some((c) => ['load_supply', 'burn_card', 'play_ability'].includes(c.type)) },
  { id: 'move', title: 'Move a party', text: 'Click one of your parties, then right-click a highlighted territory (or press M to show where its Supply can reach). One destination per party.', done: (p) => p.some((c) => c.type === 'set_destination') },
  { id: 'ready', title: 'Press Ready', text: 'Ready (top bar, or Ctrl/⌘ + Enter) commits your plan. Your opponent plans at the same time; when both are Ready the Tick resolves and plays back.', done: (_p, app) => !!app.agreement?.current(app.viewSeat) || app.state.tick > 1 },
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

// --- Silicon Nexus (NEX-02/06/12, TEL-01..05) ------------------------------------------------------------
const NEXUS_KIND = { available: 'ok', busy: 'warn', draining: 'warn', 'not-ready': 'warn', 'not-accepting': 'dim', 'not-connected': 'dim', unavailable: 'dim', checking: 'dim', incompatible: 'warn', error: 'bad' };

/** Readable names for the local models the owner reports (the exact ID stays in Details). */
const MODEL_NAMES = { 'qwen4-35b-a3b-4bit': 'Qwen4 35B-A3B', 'ornith-1.5-35b-a3b-4bit': 'Ornith 1.5 35B-A3B', 'inkling-2-mini-4bit': 'Inkling 2 Mini', 'qwen/qwen3.8-27b': 'Qwen3.8 27B' };
export const modelName = (m) => (m ? MODEL_NAMES[m] ?? m : 'a local model');

/** The opponent identity for a live Nexus agent (TEL-02: avatar, agent, controller and location kept apart). */
export function nexusMode(agent, status = 'Connected') {
  return { mode: 'nexus-agent', name: demoAvatar(agent.avatarId)?.name ?? agent.label, avatarId: agent.avatarId, controller: `Local agent · ${modelName(agent.model?.model)}`, location: 'Local agent on Calder’s Silicon Nexus', short: `${modelName(agent.model?.model)} · Silicon Nexus`, status, statusKind: '',
    explain: `${agent.label} runs on Calder's computer with its own local model, ${modelName(agent.model?.model)}. The model chooses among legal destinations and counter/pass; the heuristic bot plays funding, cards, formations and every fallback.` };
}

/**
 * The lobby's Nexus panel: a status line refreshed while the lobby is open, and a Play button only
 * for a fresh, verified, available offer. Red in the browser stays available whatever this says.
 */
export function nexusLobbyPanel(app, api) {
  const line = h('p', { class: 'small', role: 'status' }, 'Checking whether Calder’s computer is offering a local agent…');
  const why = h('p', { class: 'small dim' });
  const actions = h('div', { class: 'row' });
  const fallback = h('input', { type: 'checkbox', checked: true, disabled: true, 'aria-label': 'Heuristic fallback per decision (always on in the demo)' });
  const panel = h('section', { class: 'nexus-panel', 'aria-label': 'Calder’s local agents' },
    h('h2', { class: 'local-heading' }, 'Play Calder’s local agent'),
    line, why, actions,
    h('details', { class: 'small' }, h('summary', {}, 'What this is'),
      h('p', {}, 'Calder’s Silicon Nexus shares its local agent across simultaneous visitor games, with model decisions queued in order. It plays on Calder’s computer through a narrow game service; only public agent identity, availability and the game’s moves cross the connection.'),
      h('p', {}, 'The agent is model-assisted: its local model chooses among legal movement destinations and counter/pass in response windows; the heuristic bot plays funding, cards, formations and any decision the model does not answer in time. Each heuristic fallback is shown with its reason during the game.'),
      h('label', { class: 'inline' }, fallback, ' Heuristic fallback per decision: always on, always shown')));
  let gen = 0, timer = null;
  const refresh = async () => {
    const g = ++gen;
    const st = await api.status();
    if (g !== gen || !panel.isConnected) return;
    line.textContent = st.state === 'available' ? `${st.text} · Hosted on Silicon Nexus` : st.text;
    line.className = `small nexus-${NEXUS_KIND[st.state] ?? 'dim'}`;
    why.textContent = st.why ? `${st.why[0].toUpperCase()}${st.why.slice(1)}.` : '';
    actions.replaceChildren(...(st.state === 'available' ? st.agents.filter((a) => a.ready).map((a) => h('button', { class: 'primary', onclick: async (e) => {
      e.currentTarget.disabled = true; line.textContent = 'Reserving the seat…';
      try { await app.startNexusMatch(await api.reserve(st.endpoint, a.id)); } catch (err) { line.textContent = err.reason === 'busy' ? 'Busy — someone just took the seat. Red in your browser is free.' : `Could not start: ${err.message}`; e.currentTarget.disabled = false; }
    } }, `Play ${a.label} · Hosted on Silicon Nexus (model-assisted)`)) : []),
    ...(api.saved() ? [h('button', { onclick: async () => { try { await app.startNexusMatch({ ...api.saved(), endpoint: st.endpoint ?? api.saved().endpoint }, { resume: true }); } catch (err) { line.textContent = `Could not resume: ${err.message}`; } } }, 'Resume my Nexus game')] : []));
    clearTimeout(timer); timer = setTimeout(refresh, st.state === 'available' || st.state === 'busy' ? 10_000 : 20_000);
  };
  refresh();
  return panel;
}

/** The in-match telemetry: status words, fallback notices, decision counts (TEL-01/03/04). */
export class NexusTelemetry {
  constructor(app, host, agent) {
    Object.assign(this, { app, host, agent });
    this.decisions = []; this.status = 'Connected'; this.lastHeartbeat = Date.now();
    this.off = host.onEvent((e) => this._on(e));
  }
  _set(status, kind = '') { this.status = status; if (this.app.opponentMode?.mode === 'nexus-agent') { this.app.opponentMode.status = status; this.app.opponentMode.statusKind = kind; if (this.app.session && this.app.onlineMatch) this.app._renderMatchBar?.(); } }
  _on(e) {
    if (e.type === 'nexus' && e.kind === 'telemetry') { this.timing = e.telemetry; this.app.nexusActivity?.renderOwn(); return; }
    if (e.type === 'nexus' && e.kind === 'connection') {
      if (e.state === 'connected') this._set('Connected');
      else if (e.state === 'reconnecting') this._set('Reconnecting…', 'warn');
      else if (e.state === 'lost') { this._set('Agent connection lost — game paused', 'bad'); this.app._toast?.('Agent connection lost — game paused. It keeps trying; your committed plan is saved on the host.', true); }
      else if (e.state === 'ended') this._set('Session ended', 'bad');
      return;
    }
    if (e.type !== 'match') return;
    if (e.kind === 'connection') {
      this._set(e.state === 'connected' ? 'Connected' : e.state === 'lost' ? 'Host has not heard from this browser' : 'Host checking browser connection', e.state === 'connected' ? '' : 'warn');
      return;
    }
    this.lastHeartbeat = Date.now();
    if (e.kind === 'agent') {
      if (e.phase === 'queued') this._set(`Queued · #${e.position}`);
      if (e.phase === 'queued' || e.phase === 'requesting') { this.timing ??= {}; this.timing.pending = { ...e }; this.app.nexusActivity?.renderOwn(); }
      if (e.phase === 'thinking' || e.phase === 'requesting') this._set('Thinking');
      if (e.phase === 'decided') {
        this.decisions.push({ ...e.decision, count: e.count, kind: e.decisionKind });
        if (e.decision.producer === 'heuristic-fallback') this.app._toast?.(`Heuristic fallback this turn — ${e.decision.reason ?? e.decision.outcome}`, true);
        this._set(e.decisionKind === 'plan' ? 'Waiting for you' : 'Connected');
      }
    } else if (e.kind === 'remoteReady') this._set('Waiting for you');
    else if (e.kind === 'complete') { this._set('Game over'); if (e.result?.counts) this.hostCounts = e.result.counts; }
  }
  /** The host's own record wins (TEL-03): it holds every decision, including any before a reload or resume. */
  counts() {
    const hc = this.hostCounts ?? this.baseline;
    if (this.hostCounts && hc) return { model: hc.model, heuristic: hc.heuristic, fallback: hc.fallback, forced: hc.forced, eligible: hc.modelEligible, reasons: hc.reasons ?? {}, source: 'host record' };
    const c = { model: hc?.model ?? 0, heuristic: hc?.heuristic ?? 0, fallback: hc?.fallback ?? 0, forced: hc?.forced ?? 0, eligible: hc?.modelEligible ?? 0, reasons: { ...(hc?.reasons ?? {}) }, source: hc ? 'host record at join + this page' : 'this page' };
    for (const d of this.decisions) { if (d.producer === 'model') c.model++; else if (d.producer === 'heuristic') c.heuristic++; else if (d.producer === 'rule-forced') c.forced++; else { c.fallback++; c.reasons[d.outcome] = (c.reasons[d.outcome] ?? 0) + 1; } if (d.producer === 'model' || d.producer === 'heuristic-fallback') c.eligible++; }
    return c;
  }
  tally() {
    const c = this.counts();
    return `${this.agent.label}'s decisions: ${c.model} by the local model of ${c.eligible} model opportunities${c.fallback ? ` (${c.fallback} heuristic fallback: ${Object.entries(c.reasons).map(([k, n]) => `${k} ${n}`).join(', ')})` : ''}; ${c.heuristic} heuristic with nothing for the model to choose; ${c.forced} rule-forced. Result attested by the Nexus host (not peer-verified).`;
  }
  details() {
    const a = this.agent, c = this.counts(), last = this.decisions.at(-1);
    return h('div', { class: 'card-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Who is playing' },
      h('h2', {}, 'Who is playing'),
      h('dl', { class: 'small nexus-details' },
        ...[['Agent', `${a.label} · ${a.id}`], ['Participant', `${a.participant?.id} @ ${a.participant?.revision}`], ['Controller', `${a.controller?.kind ?? 'model-assisted'} · ${a.controller?.adapter ?? ''} + ${a.controller?.heuristic ?? ''}`],
          ['The model chooses', (a.controller?.model ?? []).join('; ')], ['The heuristic plays', (a.controller?.heuristic_controls ?? []).join('; ')], ['Model', a.model ? `${a.model.model ?? ''} (${a.model.kind ?? ''})` : 'not reported'],
          ['Runs on', 'Calder’s Silicon Nexus (host-attested)'], ['Tester credit', this.testerCredit?.captured ? 'Your optional email is saved privately with this game’s Hypercore replay.' : 'No email attached to this game.'], ['Connection', `${this.status} · last host event ${Math.round((Date.now() - this.lastHeartbeat) / 1000)} s ago`],
          ['Decisions', `model ${c.model} of ${c.eligible} model opportunities · heuristic fallback ${c.fallback} · heuristic (no model choice) ${c.heuristic} · rule-forced ${c.forced}`],
          ['Response latency', latencyText(this.timing?.latency)], ['Queue / model time', latencyParts(this.timing?.latency?.last)],
          ['Fallback reasons', Object.entries(c.reasons).map(([k, n]) => `${k} × ${n}`).join(', ') || 'none'], ['Last decision', last ? `Tick ${last.count}: ${last.producer}${last.elapsedMs != null ? ` in ${(last.elapsedMs / 1000).toFixed(1)} s` : ''}${last.summary ? ` — “${last.summary}”` : ''}` : 'none yet']]
          .flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v ?? ''))])),
      this.connectionDetails(),
      h('div', { class: 'row' }, h('button', { 'data-autofocus': true, onclick: () => this.app._closeSheet() }, 'Close')));
  }
  connectionDetails() {
    const report = h('pre', { class: 'small', style: 'white-space: pre-wrap; overflow-wrap: anywhere; max-height: 240px; overflow: auto;' });
    const refresh = () => { report.textContent = JSON.stringify(this.host.connectionReport?.() ?? { status: 'not available in this build' }, null, 2); };
    refresh();
    return h('details', {}, h('summary', {}, 'Connection diagnostics'),
      h('p', { class: 'small dim' }, 'Request timings, HTTP failures, timeouts, and browser versus host connection changes. Last 64 entries in this tab only; no credentials, network addresses, moves or prompts. Refresh to capture current evidence.'),
      h('div', { class: 'row' }, h('button', { onclick: refresh }, 'Refresh diagnostics'),
        h('button', { onclick: async (e) => {
          refresh(); const button = e.currentTarget;
          try { await navigator.clipboard.writeText(report.textContent); button.textContent = 'Copied'; }
          catch { button.textContent = 'Select the report below to copy'; }
        } }, 'Copy diagnostics')), report);
  }
  dispose() { this.off?.(); }
}


const seconds = (ms) => Number.isFinite(ms) ? `${(ms / 1000).toFixed(1)} s` : 'unknown';
export function latencyText(latency) {
  if (!latency?.last) return 'No measured model response yet';
  return `Last ${seconds(latency.last.totalMs)} · median ${seconds(latency.p50Ms)} · p95 ${seconds(latency.p95Ms)} (${latency.samples} recent decisions)`;
}
function latencyParts(last) { return last ? `Queue ${seconds(last.queueMs)} · model service ${seconds(last.modelMs)}` : 'Not measured yet'; }
function pendingText(pending, now = Date.now()) {
  if (pending?.phase === 'queued') return `Queued #${pending.position} · waiting ${seconds(Math.max(0, now - pending.queuedAt))}`;
  if (pending?.phase === 'requesting') return `Model is thinking · ${seconds(Math.max(0, now - pending.startedAt))}`;
  return null;
}

/** Public, anonymous activity in the fixed page header, including stock-bot games and the lobby.
 * One bounded read at a time; hidden pages pause reads, pagehide owns cleanup. No model calls.
 */
export function mountNexusActivity(app, api, header) {
  if (!api || !header) return null;
  const summary = h('summary', {}, 'Silicon Nexus · checking…');
  const list = h('div', { class: 'nexus-games-list' });
  const stamp = h('p', { class: 'small dim' });
  const own = h('span', { class: 'nexus-own-latency', role: 'status' });
  const panel = h('details', { class: 'nexus-activity' }, summary,
    h('section', { class: 'nexus-activity-panel', 'aria-label': 'Simultaneous Silicon Nexus games' },
      h('h2', {}, 'Games on Silicon Nexus'),
      h('p', { class: 'small dim' }, 'All three opponents share one model worker across games. Decisions wait in arrival order. No daily game cap. Game labels are anonymous; moves and player identities stay private.'),
      list, stamp));
  header.append(panel, own);
  let stopped = false, nextRead = 0, reading = false, activity = null, status = null;
  const renderOwn = () => {
    const telemetry = app.nexusTelemetry;
    if (!telemetry || app.opponentMode?.mode !== 'nexus-agent') { own.textContent = ''; return; }
    const t = telemetry.timing;
    const progress = pendingText(t?.pending);
    own.textContent = progress ?? (t?.latency?.last ? `Your ${telemetry.agent.label.replace(/ \(local agent\)$/, '')} response: ${seconds(t.latency.last.totalMs)} · ${latencyParts(t.latency.last)}` : `Your ${telemetry.agent.label.replace(/ \(local agent\)$/, '')} response: not measured yet`);
    own.title = latencyText(t?.latency);
  };
  const render = () => {
    renderOwn();
    if (!activity) { summary.textContent = `Silicon Nexus · ${status?.text ?? 'checking…'}`; list.textContent = status ? 'Live game activity is not available from the host.' : 'Loading live games…'; return; }
    const age = Math.max(0, Date.now() - Date.parse(activity.at));
    const stale = age > 30000;
    summary.textContent = `Nexus · ${activity.activeGames}/${activity.capacity} games · ${activity.queued} queued${stale ? ' · stale' : ''}`;
    stamp.textContent = `${stale ? 'Last known activity — host has not refreshed. ' : ''}Updated ${Math.floor(age / 1000)} s ago · ${activity.running} model request running. Latency includes queue wait; model service includes the local owner round trip.`;
    list.replaceChildren(...activity.games.map((g) => h('article', { class: 'nexus-game-row' },
      h('b', {}, `${g.agent ? `${g.agent} · ` : ''}${g.label}${g.tick != null ? ` · Tick ${g.tick}` : ''}`),
      h('span', {}, pendingText({ phase: g.phase === 'thinking' ? 'requesting' : g.phase, position: g.position, queuedAt: g.queuedAt, startedAt: g.startedAt }) ?? g.phase),
      h('small', { class: 'dim' }, latencyText(g.latency)))));
    if (!activity.games.length) list.textContent = 'No active games. Choose an opponent when the host is accepting games.';
  };
  const tick = async () => {
    if (stopped || document.hidden) return;
    render();
    if (reading || Date.now() < nextRead) return;
    reading = true;
    try { status = await api.status(); if (stopped) return; if (status.offer?.activity) activity = status.offer.activity; render(); }
    finally { reading = false; nextRead = Date.now() + 10000; }
  };
  const timer = setInterval(tick, 1000);
  const dispose = () => { stopped = true; clearInterval(timer); window.removeEventListener('pagehide', dispose); };
  window.addEventListener('pagehide', dispose, { once: true });
  tick();
  return { renderOwn, dispose };
}
