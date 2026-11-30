/** Local, per-seat prototype collection. Never fed by replay imports or bot simulation. */
import { SHOP_CARDS } from '../../../fixtures/hapa/protocol-shop.js';

const KEY = 'hapa-versus.protocol-collection.v1';
const SEATS = ['A', 'B'];
const empty = () => ({ version: 1, A: {}, B: {} });
export function readProtocolCollection(storage) {
  try {
    const data = JSON.parse((storage ?? globalThis.localStorage)?.getItem(KEY) ?? 'null');
    const clean = empty();
    if (data?.version === 1) for (const seat of SEATS) for (const id of Object.keys(SHOP_CARDS)) {
      const r = data[seat]?.[id];
      if (r?.defId === id && r.buyer === seat && r.seller === (seat === 'A' ? 'B' : 'A') &&
          typeof r.sourceMatch === 'string' && Number.isSafeInteger(r.tick) &&
          SHOP_CARDS[id].revision === r.revision) clean[seat][id] = r;
    }
    return clean;
  } catch { return empty(); }
}

/** Called by the app's local result boundary only. Unlock one copy per exact authored definition. */
export function settleProtocolCollection(session, seats, storage) {
  const { state, manifest } = session;
  const result = state.outcome;
  if (!manifest.shop || session.fixture || !result || !['win', 'draw'].includes(result.result) ||
      result.reasons?.some(r => r.reason === 'conceded')) return { ok: true, gained: [] };
  const data = readProtocolCollection(storage);
  const gained = [];
  for (const seat of SEATS) {
    if (seats[seat] !== 'human') continue;
    for (const r of state.shop?.owned[seat] ?? []) {
      const def = SHOP_CARDS[r.defId];
      if (r.buyer !== seat || r.seller !== (seat === 'A' ? 'B' : 'A') || !def ||
          !manifest.shop.offers[r.seller]?.includes(r.defId) || manifest.shop.cards[r.defId]?.revision !== def.revision ||
          data[seat][r.defId]) continue;
      const receipt = { defId: r.defId, revision: def.revision, buyer: seat, seller: r.seller, sourceMatch: manifest.matchId,
        tick: r.tick, purchaseId: r.id };
      data[seat][r.defId] = receipt;
      gained.push(receipt);
    }
  }
  if (!gained.length) return { ok: true, gained };
  try {
    const target = storage ?? globalThis.localStorage;
    if (!target) throw Error('No collection storage');
    target.setItem(KEY, JSON.stringify(data));
    const saved = readProtocolCollection(target);
    if (!gained.every(r => saved[r.buyer][r.defId]?.purchaseId === r.purchaseId)) throw Error('Collection did not read back');
    return { ok: true, gained };
  } catch { return { ok: false, gained: [] }; }
}
