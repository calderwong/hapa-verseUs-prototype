import { EmberLeagueBot } from './ember-league-bot.js';
import { ArcanaBot } from './arcana-bot.js';
import { commandError, projectPlan, validatePlan } from '../rules/match.js';
import { rearrangementError } from '../rules/movement.js';
import { shopRetryTargets } from '../rules/protocol-shop.js';
import { supplyOf } from '../rules/economy.js';

export const EMBER_MARKET_BOT_REV = 'ember-protocol-market-bot/1';
export const MARKET_BOT_REV = 'protocol-market-bot/2';
const nearest = (a, b) => Math.max(Math.abs(a.region.row - b.region.row), Math.abs(a.region.column - b.region.column));
const facing = (p, e) => {
  const x = e.region.column - p.region.column, y = e.region.row - p.region.row;
  return Math.abs(x) >= Math.abs(y) ? (x > 0 ? 'E' : 'W') : (y > 0 ? 'N' : 'S');
};
const eligible = (state, seat) => Object.values(state.parties).filter(p => p.owner === seat && p.alive && !p.retired && state.activeColumns.includes(p.region.column));

export class ProtocolShopBot extends ArcanaBot {
  constructor(options) {
    super(options);
    this.emberBase = options.ember ? new EmberLeagueBot({ seat: options.seat, seed: options.seed, mode: 'dao' }) : null;
  }

  plan(state, ctx) {
    const seat = this.seat, rival = seat === 'A' ? 'B' : 'A';
    const base = this.emberBase ? this.emberBase.plan(state, ctx) : super.plan(state, ctx);
    if (!state.shop || state.tick < 3) return base;
    const catalog = ctx.manifest.shop.cards;
    let end = base.length;
    while (end > 0 && base[end - 1].type === 'load_supply') end--;
    const fixed = base.slice(0, end);
    const projected = projectPlan(state, ctx, seat, fixed).state;
    const actors = eligible(projected, seat);
    const enemies = Object.values(projected.parties).filter(p => p.alive && !p.retired && p.owner !== seat);
    const plays = [];
    function add(r, p, target, value) {
      if (value <= 0) return;
      const cmd = { type: 'shop_play', purchaseId: r.id, actorPartyId: p.id, ...(target ? { target } : {}) };
      if (!commandError(projected, ctx, seat, cmd)) plays.push({ cmd, value });
    }
    for (const r of projected.shop.owned[seat].filter(r => !r.spent)) {
      const effect = catalog[r.defId]?.effect;
      for (const p of actors) {
        const nearby = enemies.filter(e => nearest(p, e) === 1 && p.band === e.band);
        if (effect?.kind === 'resupply' && p.mount && !p.commander && (p.state === 'waiting_supply' || p.route.length)) {
          add(r, p, null, 8 - supplyOf(p) / ctx.U);
        } else if (effect?.kind === 'strike') {
          for (const e of nearby) for (const id of Object.values(e.slots)) {
            const m = projected.members[id];
            if (m?.alive) add(r, p, { memberId: id }, 9 + (m.isCenter ? 3 : 0) - m.hp / ctx.U);
          }
        } else if (effect?.kind === 'guard' && nearby.length) {
          add(r, p, null, 5);
        } else if (effect?.kind === 'retry') {
          for (const r0 of shopRetryTargets(projected, ctx, seat)) add(r, p, { purchaseId: r0.id }, 7);
        } else if (effect?.kind === 'turn' && nearby.length) {
          const f = facing(p, nearby[0]);
          if (f !== p.facing && !p.route.length && rearrangementError(projected, ctx, p, f).ok) add(r, p, { facing: f }, 5);
        }
      }
    }
    plays.sort((a, b) => b.value - a.value);

    const market = state.tick % 2 === (seat === 'A' ? 1 : 0);
    const stock = new Set(projected.shop.owned[seat].filter(r => !r.spent).map(r => catalog[r.defId]?.effect?.kind));
    const purchases = [];
    if (market && stock.size < 3) {
      const tokens = Object.values(projected.players[seat].bank.minor).filter(Boolean).map(id => projected.cards[id]);
      for (const seller of [rival, seat]) for (const defId of projected.shop.offers[seller]) {
        const d = catalog[defId], kind = d.effect.kind;
        if (stock.has(kind) || !['resupply', 'guard', 'strike', 'counter', 'turn', 'retry'].includes(kind)) continue;
        const role = { strike: 6, guard: 5, resupply: 5, counter: 4, turn: 2, retry: shopRetryTargets(projected, ctx, seat).length ? 6 : 1 }[kind];
        for (const token of [null, ...tokens]) {
          // Don't burn a whole high-rank supply token just to shop.
          const waste = Math.max(0, (token?.supply ?? 0) / ctx.U - d.price);
          if (waste > 1) continue;
          const cmd = { type: 'shop_buy', seller, defId, ...(token ? { supplyCardId: token.id } : {}) };
          if (commandError(projected, ctx, seat, cmd)) continue;
          purchases.push({ cmd, value: role + (seller === rival ? 0.5 : 0) + (!token ? 2 : 0) - waste * 2 - d.price * 0.2 });
        }
      }
    }
    purchases.sort((a, b) => b.value - a.value);
    const buy = purchases[0]?.cmd;
    const play = plays[0]?.cmd;
    const trial = [...fixed, ...(play ? [play] : []), ...(buy ? [buy] : []),
      ...base.slice(end).filter(cmd => !buy || cmd.cardId !== buy.supplyCardId)];
    return validatePlan(state, ctx, seat, trial).accepted;
  }

  choose(req, state, ctx) {
    if (req.kind === 'response' && req.seat === this.seat) {
      const entry = req.stack.at(-1), p = eligible(state, this.seat)[0];
      const id = req.options.shopCards?.[0];
      if (p && id && entry?.seat !== this.seat && req.options.targets.includes(entry?.id)) {
        return { shopPurchaseId: id, actorPartyId: p.id, target: { stackId: entry.id } };
      }
    }
    return this.emberBase ? this.emberBase.choose(req, state, ctx) : super.choose(req, state, ctx);
  }
}
