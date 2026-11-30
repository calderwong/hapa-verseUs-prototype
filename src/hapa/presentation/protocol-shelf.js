/** Local shelf preferences are not ownership. Revalidate against the exact seat collection on every read. */
import { SHOP_CARDS, SHOP_PRESETS } from '../../../fixtures/hapa/protocol-shop.js';

const KEY = 'hapa-versus.protocol-shelf.v1';
const presetFor = id => Object.hasOwn(SHOP_PRESETS, id) ? SHOP_PRESETS[id] : null;
const validSeat = seat => seat === 'A' || seat === 'B';

export function shelfOptions(presetId, collection = {}) {
  const starter = presetFor(presetId)?.cards ?? [];
  const earned = Object.keys(collection).filter(id => Object.hasOwn(SHOP_CARDS, id) &&
    collection[id]?.defId === id && collection[id]?.revision === SHOP_CARDS[id].revision);
  return [...new Set([...starter, ...earned])];
}

export function validShelf(presetId, collection, cards) {
  const preset = presetFor(presetId);
  if (!preset || !Array.isArray(cards) || cards.length !== preset.cards.length || new Set(cards).size !== cards.length) return false;
  const eligible = shelfOptions(presetId, collection);
  return cards.every(id => typeof id === 'string' && eligible.includes(id));
}

function prefs(storage) {
  const raw = JSON.parse(storage?.getItem(KEY) ?? 'null');
  return raw?.version === 1 ? { version: 1, A: raw.A, B: raw.B } : { version: 1, A: null, B: null };
}

export function readShelf(seat, fallback, collection, storage) {
  const base = { presetId: fallback, cards: [...(presetFor(fallback)?.cards ?? [])] };
  if (!validSeat(seat)) return base;
  try {
    const draft = prefs(storage ?? globalThis.localStorage)[seat];
    return validShelf(draft?.presetId, collection, draft?.cards)
      ? { presetId: draft.presetId, cards: [...draft.cards] } : base;
  } catch { return base; }
}

export function saveShelf(seat, presetId, collection, cards, storage) {
  if (!validSeat(seat) || !validShelf(presetId, collection, cards)) return false;
  try {
    const target = storage ?? globalThis.localStorage;
    if (!target) return false;
    let data;
    try { data = prefs(target); } catch { data = { version: 1, A: null, B: null }; }
    data[seat] = { presetId, cards: [...cards] };
    target.setItem(KEY, JSON.stringify(data));
    const saved = prefs(target)[seat];
    return saved.presetId === presetId && saved.cards.length === cards.length && saved.cards.every((id, i) => id === cards[i]);
  } catch { return false; }
}
