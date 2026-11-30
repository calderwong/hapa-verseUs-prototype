import { h } from './dom.js';
import { SHOP_CARDS, SHOP_PRESETS } from '../../../fixtures/hapa/protocol-shop.js';
import { ARCANA_PROFILE, arcanaMatch, arcanaPreset } from '../../../fixtures/hapa/arcana/index.js';
import { EMBER_SHOP_PRESETS, emberShopTable } from '../../../fixtures/hapa/ember-shop-table.js';
import { readProtocolCollection } from './protocol-collection.js';
import { readShelf, saveShelf, shelfOptions, validShelf } from './protocol-shelf.js';

const labelType = { sorcery: 'Sorcery', instant: 'Instant', weapon: 'Weapon', armor: 'Armor' };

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
  const cardTable = h('select', { 'aria-label': 'Shop deck source' },
    h('option', { value: 'loom' }, 'Loom · Tidemark / Sunwake (original)'),
    h('option', { value: 'ember' }, 'EMBER · Rainbow / EMBER (compatibility sandbox)'));
  const emberSeat = seat => h('select', { 'aria-label': `Seat ${seat} EMBER preset` },
    ...EMBER_SHOP_PRESETS.map((s,i) => h('option', { value: s.id, selected: i === (seat === 'A' ? 0 : 2) }, s.title)));
  const emberA = emberSeat('A'), emberB = emberSeat('B');
  const emberSetup = h('div', { class: 'ps-ember-setup' },
    h('label', {}, 'Seat A deck ', emberA), h('label', {}, 'Seat B deck ', emberB),
    h('p', { class: 'small dim' }, 'EMBER 🔥 authored the board decks; Loom 🧵 authored the shop stock. Optional deck art is separate from match rules.'));
  emberSetup.hidden = true;
  cardTable.onchange = () => { emberSetup.hidden = cardTable.value !== 'ember'; };
  const status = h('p', { class: 'small', role: 'status' });
  const start = h('button', { class: 'primary' }, 'Start Shop match');

  const setupSeat = (s, first) => {
    const owned = library[s];
    const draft = readShelf(s, first, owned);
    let chosen = draft.cards;
    const pick = h('select', { 'aria-label': `Seat ${s} shop` }, ...idList.map(id => h('option',
      { value: id, selected: id === draft.presetId }, SHOP_PRESETS[id].title)));
    const slots = h('div', { class: 'ps-builder' });
    const hook = h('p', { class: 'small dim' });
    const recap = h('p', { class: 'ps-builder-recap small', 'aria-live': 'polite' });
    const note = h('p', { class: 'dim small', role: 'status' });
    const persist = () => {
      note.textContent = saveShelf(s, pick.value, owned, chosen) ? 'Shelf saved on this device.' :
        'This shelf can be played, but could not be saved on this device.';
    };
    const render = (focus) => {
      const base = SHOP_PRESETS[pick.value].cards;
      const allowed = shelfOptions(pick.value, owned);
      hook.textContent = SHOP_PRESETS[pick.value].hook;
      recap.textContent = Object.entries(labelType).map(([kind, label]) =>
        `${chosen.filter(id => SHOP_CARDS[id].type === kind).length} ${label}`).join(' · ');
      const selects = chosen.map((id, i) => {
        const card = SHOP_CARDS[id];
        const offer = owned[id];
        const select = h('select', { 'aria-label': `Seat ${s} shelf slot ${i + 1}` },
          ...allowed.map(j => h('option', { value: j, selected: j === id, disabled: j !== id && chosen.includes(j) },
            `${SHOP_CARDS[j].title}${owned[j] ? ' (earned)' : ''}`)));
        select.onchange = () => {
          const next = chosen.map((j, n) => n === i ? select.value : j);
          if (validShelf(pick.value, owned, next)) { chosen = next; persist(); }
          render(i);
        };
        return h('label', { class: 'ps-builder-slot' }, h('b', {}, `Slot ${i + 1}`), select,
          h('small', {}, `${card.color} · ${labelType[card.type]} · ◈ ${card.price}${offer ? ` · earned from Seat ${offer.seller} · Tick ${offer.tick}` : ''}`));
      });
      const reset = h('button', { type: 'button', class: 'small', disabled: chosen.every((id, i) => base[i] === id),
        onclick: () => { chosen = [...base]; persist(); render(0); } }, 'Reset to starter shelf');
      slots.replaceChildren(h('div', { class: 'ps-builder-grid' }, ...selects), reset);
      if (Number.isInteger(focus)) selects[focus]?.querySelector('select')?.focus({ preventScroll: true });
    };
    pick.addEventListener('change', () => { chosen = [...SHOP_PRESETS[pick.value].cards]; persist(); render(); });
    selections[s] = () => [...chosen];
    render();
    return h('div', { class: 'arcana-seat' }, h('label', {}, `Seat ${s}`, pick), hook,
      h('details', {}, h('summary', {}, `Build shelf · ${Object.keys(owned).length} earned`),
        h('p', { class: 'small' }, 'Choose any of six slots. Use this starter shelf and cards your seat earned; no duplicates. Both players can buy what you bring.'), recap, slots, note));
  };

  const pane = h('details', { id: 'protocol-market-setup', class: 'arcana-table' },
    h('summary', {}, 'Protocol Shop ', h('span', { class: 'small' }, '🧵 · Experimental')),
    h('p', { class: 'small' }, 'Bring one shared shelf per seat. Both sides can shop from both; a bought card is gone from that shelf for the match. Your board still makes the Supply.'),
    h('div', { class: 'arcana-seats' }, setupSeat('A', idList[0]), setupSeat('B', idList[1])),
    h('label', {}, 'Players ', mode), h('label', {}, 'Pacing ', pacing),
    h('label', {}, 'Board decks ', cardTable), emberSetup, h('div', { class: 'row' }, start),
    h('p', { class: 'small dim' }, 'Rival-shelf cards from completed games join the buyer’s local seat collection. Concessions, abandoned games and bot seats don’t unlock cards. Shop cards and board decks remain separate.'),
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
        arcana: cardTable.value === 'ember' ? emberShopTable(emberA.value, emberB.value)
          : arcanaMatch(arcanaPreset('tidemark-1'), arcanaPreset('sunwake-2')),
        shop: { ...(pacing.value === 'reserve' ? { version: 3, reserveCount: 2, reserveUntil: 28 } :
          pacing.value === 'interval' ? { version: 2, purchaseInterval: 5 } : { version: 1 }),
          offers, cards: SHOP_CARDS }, table: { avatarId: null, songIds: [] } });
    } catch (e) { status.textContent = e.message; start.disabled = false; }
  };
  return pane;
}
