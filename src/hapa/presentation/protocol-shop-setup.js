import { h } from './dom.js';
import { SHOP_CARDS, SHOP_PRESETS } from '../../../fixtures/hapa/protocol-shop.js';
import { ARCANA_PROFILE, arcanaMatch, arcanaPreset } from '../../../fixtures/hapa/arcana/index.js';
import { readProtocolCollection } from './protocol-collection.js';

export function protocolShopSetup(app, getSeed) {
  const seats = ['A', 'B'];
  const idList = Object.keys(SHOP_PRESETS);
  const selections = {};
  const library = readProtocolCollection();
  const mode = h('select', { 'aria-label': 'Protocol Shop controllers' },
    h('option', { value: 'solo' }, 'You (A) vs Market bot (B)'),
    h('option', { value: 'local' }, 'Two humans · same computer'),
    h('option', { value: 'watch' }, 'Watch Market bots'));
  const pacing = h('select', { 'aria-label': 'Shop purchase pacing' },
    h('option', { value: 'open' }, 'Open market (original)'),
    h('option', { value: 'interval' }, 'Five-Tick gap per buyer (experiment)'),
    h('option', { value: 'reserve' }, 'Last two offers open at Tick 28 (experiment)'));
  const status = h('p', { class: 'small', role: 'status' });
  const start = h('button', { class: 'primary' }, 'Start Shop match');

  const setupSeat = (s, first) => {
    const pick = h('select', { 'aria-label': `Seat ${s} shop` }, ...idList.map(id => h('option',
      { value: id, selected: id === first }, SHOP_PRESETS[id].title)));
    const slots = h('div', { class: 'arcana-column-list' });
    const read = () => {
      const base = SHOP_PRESETS[pick.value].cards;
      const earned = Object.keys(library[s]).filter(id => !base.includes(id));
      const choices = Array.from({ length: Math.min(2, base.length) }, (_, n) => {
        const i = base.length - 1 - n;
        return h('label', {}, `Trade shelf slot ${i + 1} `, h('select', { 'aria-label': `Seat ${s} collection slot ${i + 1}` },
          h('option', { value: base[i] }, SHOP_CARDS[base[i]].title + ' (default)'),
          ...earned.map(id => h('option', { value: id }, SHOP_CARDS[id].title + ' (earned)'))));
      });
      slots.replaceChildren(h('p', { class: 'dim small' }, base.map(id => SHOP_CARDS[id].title).join(' · ')),
        ...(earned.length ? choices : [h('p', { class: 'dim small' }, 'No extra owned cards for this shelf yet.')]));
      selections[s] = () => {
        const list = [...base];
        for (const [n, sel] of [...slots.querySelectorAll('select')].entries()) list[list.length - 1 - n] = sel.value;
        return list;
      };
    };
    pick.addEventListener('change', read);
    read();
    return h('div', { class: 'arcana-seat' }, h('label', {}, `Seat ${s}`, pick),
      h('details', {}, h('summary', {}, `Shelf & collection (${Object.keys(library[s]).length} owned)`), slots));
  };

  const pane = h('details', { id: 'protocol-market-setup', class: 'arcana-table' },
    h('summary', {}, 'Protocol Shop ', h('span', { class: 'small' }, '🧵 · Experimental')),
    h('p', { class: 'small' }, 'Bring one shared shelf per seat. Both sides can shop from both; a bought card is gone from that shelf for the match. Your board still makes the Supply.'),
    h('div', { class: 'arcana-seats' }, setupSeat('A', idList[0]), setupSeat('B', idList[1])),
    h('label', {}, 'Players ', mode), h('label', {}, 'Pacing ', pacing), h('div', { class: 'row' }, start),
    h('p', { class: 'small dim' }, 'Rival-shelf cards from completed games join the buyer’s local seat collection. Concessions, abandoned games and bot seats don’t unlock cards. Uses the Arcana board and starter spreads.'),
    status);
  start.onclick = async () => {
    const offers = Object.fromEntries(seats.map(s => [s, selections[s]()]));
    if (seats.some(s => new Set(offers[s]).size !== offers[s].length)) {
      status.textContent = 'A shop can bring only one copy of each card.'; return;
    }
    status.textContent = 'Opening the market…';
    start.disabled = true;
    const seating = mode.value === 'local' ? { A: 'human', B: 'human' } :
      mode.value === 'watch' ? { A: 'bot', B: 'bot' } : { A: 'human', B: 'bot' };
    try {
      await app.startMatch({ profileId: ARCANA_PROFILE, seed: getSeed(), seats: seating,
        arcana: arcanaMatch(arcanaPreset('tidemark-1'), arcanaPreset('sunwake-2')),
        shop: { ...(pacing.value === 'reserve' ? { version: 3, reserveCount: 2, reserveUntil: 28 } :
          pacing.value === 'interval' ? { version: 2, purchaseInterval: 5 } : { version: 1 }),
          offers, cards: SHOP_CARDS }, table: { avatarId: null, songIds: [] } });
    } catch (e) { status.textContent = e.message; start.disabled = false; }
  };
  return pane;
}
