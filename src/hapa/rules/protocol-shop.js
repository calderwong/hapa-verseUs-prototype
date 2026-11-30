/**
 * Protocol Shop v1: explicit local feature opt-in, immutable stock manifest, in-match currency
 * rather than hidden inventory. No persistence, UI, RNG or clock belongs in this rules module.
 */
import { clone, fingerprint } from './encoding.js';
import { emit, COLORS } from './context.js';
import { rearrangementError } from './movement.js';

const SEATS = ['A', 'B'];
const TYPES = ['sorcery', 'instant', 'weapon', 'armor'];
const FACES = ['front', 'rear', 'left', 'right', 'above', 'below'];
const CHANNELS = ['physical', 'magic'];
const bounded = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
const obj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
export const BOUNTY_CAP = 4;

export function snapshotShop(shop) {
  if (!obj(shop) || ![1, 2, 3].includes(shop.version) || !obj(shop.offers) || !obj(shop.cards)) {
    throw new Error('Invalid Protocol Shop manifest');
  }
  if ((shop.version !== 2 && Object.hasOwn(shop, 'purchaseInterval')) ||
      (shop.version === 2 && !bounded(shop.purchaseInterval, 2, 12))) {
    throw new Error('Invalid Protocol Shop purchase interval');
  }
  if ((shop.version !== 3 && ['reserveCount', 'reserveUntil'].some(k => Object.hasOwn(shop, k))) ||
      (shop.version === 3 && (!bounded(shop.reserveCount, 1, 5) || !bounded(shop.reserveUntil, 2, 99)))) {
    throw new Error('Invalid Protocol Shop shelf reserve');
  }
  if (Object.keys(shop.cards).length > 200) throw new Error('Too many Protocol Shop definitions');
  for (const [id, d] of Object.entries(shop.cards)) {
    if (!obj(d) || id !== d.id || !/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/.test(id) || id.length > 100 ||
      typeof d.title !== 'string' || !d.title || !TYPES.includes(d.type) ||
      !COLORS.includes(d.color) || !bounded(d.price, 1, 10) || !obj(d.effect)) {
      throw new Error('Invalid Protocol Shop definition: ' + id);
    }
    const e = d.effect;
    const typeMatches =
      (d.type === 'instant' && e.kind === 'counter') ||
      (d.type === 'armor' && e.kind === 'guard') ||
      (d.type === 'weapon' && e.kind === 'strike') ||
      (d.type === 'sorcery' && ['resupply','turn','strike','retry'].includes(e.kind));
    if (!typeMatches ||
      (e.kind === 'resupply' && !bounded(e.amount, 1, 6)) ||
      (e.kind === 'strike' && (!CHANNELS.includes(e.channel) || !FACES.includes(e.face) || !bounded(e.power, 1, 5))) ||
      (e.kind === 'guard' && (!CHANNELS.includes(e.channel) || !FACES.includes(e.face) || !bounded(e.amount, 1, 2)))) {
      throw new Error('Invalid Protocol Shop effect: ' + id);
    }
  }
  for (const seat of SEATS) {
    const list = shop.offers[seat];
    if (!Array.isArray(list) || list.length > 12 || new Set(list).size !== list.length ||
      !list.every(id => typeof id === 'string' && Object.hasOwn(shop.cards, id))) {
      throw new Error('Invalid Protocol Shop offers for ' + seat);
    }
  }
  return clone(shop);
}

export function initializeShop(state, manifest) {
  if (!manifest.shop) return;
  const shop = snapshotShop(manifest.shop);
  state.shop = {
    fingerprint: fingerprint(shop),
    bounty: { A: 0, B: 0 },
    offers: clone(shop.offers),
    owned: { A: [], B: [] },
  };
}

/** Price a public offer against an available bank card's whole Supply plus exact Bounty shortfall. */
export function quoteShopPurchase(state, ctx, seat, cmd) {
  if (!state.shop || !ctx.manifest.shop) return { error: 'this match has no Protocol Shop' };
  if (!SEATS.includes(seat) || !SEATS.includes(cmd.seller)) return { error: 'choose a shop seat' };
  const offers = state.shop.offers[cmd.seller];
  if (!offers.includes(cmd.defId)) return { error: 'that offer is not on this shelf or has sold' };
  const def = ctx.manifest.shop.cards[cmd.defId];
  if (!def) return { error: 'unknown offer' };
  const rules = ctx.manifest.shop;
  if (rules.version === 3 && state.tick < rules.reserveUntil && offers.length <= rules.reserveCount) {
    return { error: `Final ${rules.reserveCount} offers on this shelf open on Tick ${rules.reserveUntil}`, opensOnTick: rules.reserveUntil };
  }
  const interval = ctx.manifest.shop.version === 2 ? ctx.manifest.shop.purchaseInterval : 0;
  const last = state.shop.owned[seat].at(-1);
  if (interval && last && state.tick < last.tick + interval) {
    return { error: `Shop reopens for you on Tick ${last.tick + interval}`, opensOnTick: last.tick + interval };
  }
  let supply = 0;
  if (cmd.supplyCardId != null) {
    const c = state.cards[cmd.supplyCardId];
    if (!c || c.owner !== seat || c.state !== 'available' || state.players[seat].bank.minor[String(c.column)] !== c.id ||
        !Number.isSafeInteger(c.supply) || c.supply <= 0) return { error: 'choose an available minted Supply card from your bank' };
    supply = Math.floor(c.supply / ctx.U);
  }
  const bounty = Math.max(0, def.price - supply);
  if (state.shop.bounty[seat] < bounty) return { error: `needs ${bounty} Bounty; you have ${state.shop.bounty[seat]}` };
  return { price: def.price, supply, bounty };
}

export function purchaseFromShop(state, ctx, events, seat, cmd) {
  const q = quoteShopPurchase(state, ctx, seat, cmd);
  if (q.error) throw new Error('shop payment invariant: ' + q.error);
  const card = cmd.supplyCardId ? state.cards[cmd.supplyCardId] : null;
  state.shop.bounty[seat] -= q.bounty;
  if (card) {
    card.state = 'shop_spent';
    state.players[seat].bank.minor[String(card.column)] = null;
  }
  const offers = state.shop.offers[cmd.seller];
  offers.splice(offers.indexOf(cmd.defId), 1);
  const receipt = { id: `shop.${cmd.seller}.${cmd.defId}`, defId: cmd.defId, seller: cmd.seller, buyer: seat,
    tick: state.tick, supplyCardId: card?.id ?? null, supply: q.supply, bounty: q.bounty, spent: false };
  state.shop.owned[seat].push(receipt);
  const { id, ...details } = receipt;
  emit(state, events, 'shop_bought', { ...details, purchaseId: id, seat, price: q.price, title: ctx.manifest.shop.cards[cmd.defId].title });
}

export function shopRecord(state, ctx, seat, purchaseId) {
  if (!state.shop || !ctx.manifest.shop || !SEATS.includes(seat)) return null;
  const receipt = state.shop?.owned[seat].find(r => r.id === purchaseId);
  if (!receipt) return null;
  return { receipt, def: ctx.manifest.shop.cards[receipt.defId] };
}

export const readyTick = receipt => Math.max(receipt.tick, receipt.retriedTick ?? 0) + 1;

export function shopRetryTargets(state, ctx, seat) {
  return (state.shop?.owned[seat] ?? []).filter(r => {
    const d = ctx.manifest.shop?.cards[r.defId];
    return r.spent && r.counteredTick < state.tick && r.retriedTick == null &&
      d?.type === 'sorcery' && d.effect.kind !== 'retry';
  });
}

export function recordShopCounter(state, ctx, entry) {
  const shop = ctx.manifest.shop;
  if (shop.cards[entry.defId]?.type !== 'sorcery' ||
      !SEATS.some(seat => shop.offers[seat].some(id => shop.cards[id].effect.kind === 'retry'))) return;
  const target = shopRecord(state, ctx, entry.seat, entry.cardId)?.receipt;
  if (target && shop.cards[entry.defId].effect.kind !== 'retry' && target.retriedTick == null) target.counteredTick = state.tick;
}

export function shopPlayError(state, ctx, seat, cmd, timing = 'ordinary') {
  const obj = shopRecord(state, ctx, seat, cmd.purchaseId);
  if (!obj || obj.receipt.spent) return 'choose one of your unspent purchases';
  const { def } = obj;
  if (readyTick(obj.receipt) > state.tick) return 'a purchase is ready on the next Tick';
  if ((timing === 'response') !== (def.type === 'instant')) return def.type === 'instant' ? 'save this Instant for a response window' : 'only an Instant can answer a spell';
  const actor = state.parties[cmd.actorPartyId];
  if (!actor?.alive || actor.retired || actor.owner !== seat) return 'choose a living friendly party';
  if (!state.activeColumns.includes(actor.region.column)) return 'choose a friendly party in an active column';
  if (def.effect.kind === 'strike') {
    const target = state.members[cmd.target?.memberId];
    const party = state.parties[target?.party];
    if (!target?.alive || target.owner === seat || !party?.alive) return 'choose a living enemy member';
    const d = Math.max(Math.abs(actor.region.column - party.region.column), Math.abs(actor.region.row - party.region.row));
    if (d !== 1 || actor.band !== target.band) return 'target an adjacent enemy member at the same height';
  }
  if (def.effect.kind === 'turn' && (!['N','S','E','W'].includes(cmd.target?.facing) || cmd.target.facing === actor.facing)) {
    return 'choose a different facing';
  }
  if (def.effect.kind === 'turn') {
    if (actor.turn || actor.formationChange) return 'this party is already changing its facing';
    const legal = rearrangementError(state, ctx, actor, cmd.target.facing);
    if (!legal.ok) return legal.reason;
  }
  if (def.effect.kind === 'retry' &&
      !shopRetryTargets(state, ctx, seat).some(r => r.id === cmd.target?.purchaseId)) {
    return 'choose one of your other Shop Sorceries countered on an earlier Tick and not yet recovered';
  }
  if (def.effect.kind === 'guard' && Object.values(state.effects).some(e => e.active && e.shopArmor && e.boundParty === actor.id)) {
    return 'that party already wears Protocol armor';
  }
  if (def.effect.kind === 'counter') {
    if (!state.stack.some(e => e.id === cmd.target?.stackId && e.seat !== seat && e.counterable && !e.countered)) {
      return 'choose an opposing pending spell or counter that can be countered';
    }
  }
  return null;
}

/** No event or debit without enemy-attributed defeat; this hook is called only on alive→defeated. */
export function awardBounty(state, ctx, events, party, creditedSeat) {
  if (!state.shop || !SEATS.includes(creditedSeat) || creditedSeat === party.owner || party.retired) return;
  const units = party.supply.reduce((n, p) => n + p.units, 0);
  const remainingSupply = Math.floor(units / ctx.U);
  const amount = Math.min(BOUNTY_CAP, remainingSupply);
  party.supply = [];
  if (amount <= 0) return;
  state.shop.bounty[creditedSeat] += amount;
  emit(state, events, 'bounty_earned', { seat: creditedSeat, partyId: party.id, amount, remainingSupply, units,
    balance: state.shop.bounty[creditedSeat] });
}
