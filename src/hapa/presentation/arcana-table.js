import { h } from './dom.js';
import {
  ARCANA_CARDS, ARCANA_CATALOG, ARCANA_FACES, ARCANA_MARK, ARCANA_PRESETS, ARCANA_PROFILE,
  ARCANA_TITLES, arcanaPreset, arcanaMatch,
} from '../../../fixtures/hapa/arcana/index.js';

export const arcanaArtURL = (id) => ARCANA_FACES[id]
  ? (import.meta.env?.BASE_URL ?? '/') + 'arcana/art/' + ARCANA_FACES[id] : null;
export const arcanaAtlasURL = (def) =>
  'https://calderwong.github.io/hapa-ecosystem-explorer/?node=' + encodeURIComponent(def.tarot.primaryNode);

/** A local-only mode. Draft edits never touch the saved normal deck or the online lobby. */
export function arcanaTable(app, getSeed) {
  const start = h('button', { class: 'primary' }, 'Start Arcana match');
  const status = h('p', { class: 'small', role: 'status' });
  const mode = h('select', { 'aria-label': 'Arcana controllers' },
    h('option', { value: 'solo' }, 'You (A) vs Arcana bot (B)'),
    h('option', { value: 'local' }, 'Two humans · same computer'),
    h('option', { value: 'watch' }, 'Watch two Arcana bots'));
  const decks = {};
  const validate = () => {
    try { const value = arcanaMatch(decks.A, decks.B); start.disabled = false; status.textContent = ''; return value; }
    catch (e) { start.disabled = true; status.textContent = e.message; return null; }
  };
  const seatSetup = (s, initial) => {
    decks[s] = arcanaPreset(initial);
    const preset = h('select', { id: 'arcana-preset-' + s, 'aria-label': 'Seat ' + s + ' starter spread' },
      ...ARCANA_PRESETS.map(p => h('option', { value: p.id, selected: p.id === initial },
        ARCANA_TITLES[p.deck] + ' / ' + p.name)));
    const read = h('div', { class: 'arcana-card-read', 'aria-live': 'polite' });
    const columns = h('div', { class: 'arcana-columns' });
    const section = h('div', { class: 'arcana-seat' }, h('label', {}, 'Seat ' + s, preset),
      h('details', {}, h('summary', {}, 'Inspect & customize spread'), columns, read));
    const show = (id) => {
      const def = ARCANA_CATALOG.cards[id];
      read.replaceChildren(...(!def ? [] : [
        h('img', { src: arcanaArtURL(id), alt: '', loading: 'lazy' }),
        h('div', {}, h('b', {}, def.title), h('p', { class: 'small' }, def.text),
          h('p', { class: 'small dim' }, def.tarot.lesson), h('span', { class: 'small' }, ARCANA_MARK)),
      ]));
    };
    const render = () => {
      columns.replaceChildren(...Array.from({ length: 9 }, (_, i) => {
        const column = String(i + 1);
        const pick = (kind, key) => {
          const selected = decks[s][key][column];
          const select = h('select', { 'aria-label': `Seat ${s} column ${column} ${kind}` },
            ...(kind === 'major' ? [h('option', { value: '', selected: !selected }, 'None')] : []),
            ...Object.entries(ARCANA_TITLES).map(([slug, label]) =>
              h('optgroup', { label }, ...ARCANA_CARDS.filter(d => d.tarot.deck === slug && d.tarot.arcana === kind)
                .map(d => h('option', { value: d.id, selected: d.id === selected }, d.title)))));
          select.onchange = () => {
            if (select.value) decks[s][key][column] = select.value;
            else delete decks[s][key][column];
            show(select.value);
            validate();
          };
          select.onfocus = () => show(select.value);
          return select;
        };
        return h('div', { class: 'arcana-column' }, h('b', {}, 'C' + column), pick('minor', 'bindings'), pick('major', 'majors'));
      }));
      show(decks[s].bindings['1']);
    };
    preset.onchange = () => { decks[s] = arcanaPreset(preset.value); if (columns.childElementCount) render(); validate(); };
    section.querySelector('details').ontoggle = (e) => { if (e.currentTarget.open && !columns.childElementCount) render(); };
    return section;
  };
  const panel = h('details', { class: 'arcana-table', id: 'arcana-table' },
    h('summary', {}, 'Loom’s Hapa Arcana ', h('span', { class: 'small' }, '🧵 · Playtest')),
    h('p', { class: 'small' }, 'Pick a spread for each seat. Minors replace the abilities that mint from your columns; their Supply and Mana still come from the board. Majors start in play as passive protection.'),
    h('div', { class: 'arcana-seats' }, seatSetup('A', 'tidemark-1'), seatSetup('B', 'sunwake-2')),
    h('label', {}, 'Players ', mode),
    h('div', { class: 'row' }, start,
      h('a', { href: 'https://calderwong.github.io/hapa-ecosystem-explorer/tarot/', target: '_blank', rel: 'noopener noreferrer' }, 'Tarot atlas')),
    h('p', { class: 'small dim' }, 'Local play only · use Advanced to set the seed. Draft spreads apply to this match; they don’t replace your saved decks.'),
    status);
  start.onclick = async () => {
    const arcana = validate();
    if (!arcana) return;
    start.disabled = true;
    status.textContent = 'Setting the table…';
    const seats = mode.value === 'watch' ? { A: 'bot', B: 'bot' } :
      { A: 'human', B: mode.value === 'local' ? 'human' : 'bot' };
    try {
      await app.startMatch({ profileId: ARCANA_PROFILE, seed: getSeed(), seats, arcana, table: { avatarId: null, songIds: [] } });
    } catch (e) { status.textContent = e.message; start.disabled = false; }
  };
  return panel;
}
