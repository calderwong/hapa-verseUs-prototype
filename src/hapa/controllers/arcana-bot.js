/** Local playtest policy. Inherits movement; tests card choices with the ordinary rules. */
import { HeuristicBot } from './heuristic-bot.js';
import { commandError, projectPlan, validatePlan } from '../rules/match.js';
import { mintForecast, quotePayment } from '../rules/economy.js';
import { rearrangementError } from '../rules/movement.js';

export const ARCANA_BOT_REV = 'arcana-bot/1';
const bank = (s, seat) => Object.values(s.players[seat].bank.minor).filter(Boolean).map(id => s.cards[id]);
const parties = (s, seat) => Object.values(s.parties).filter(p => p.owner === seat && p.alive && !p.retired);
const active = (s, seat) => parties(s, seat).filter(p => s.activeColumns.includes(p.region.column));
const op = (ctx, c) => ctx.catalog.cards[c.abilityId]?.operations?.[0]?.type;
const within = (a, b) => Math.max(Math.abs(a.region.column - b.region.column), Math.abs(a.region.row - b.region.row));
const face = (p, e) => {
  const x = e.region.column - p.region.column, y = e.region.row - p.region.row;
  return Math.abs(x) >= Math.abs(y) ? (x > 0 ? 'E' : 'W') : (y > 0 ? 'N' : 'S');
};

function fuel(state, ctx, seat, src) {
  const cost = ctx.catalog.cards[src.abilityId].cost?.mana ?? {};
  const cards = bank(state, seat).filter(c => c.id !== src.id && op(ctx, c) !== 'counter');
  cards.sort((a, b) => a.supply - b.supply || a.localColumn - b.localColumn);
  return quotePayment(state.players[seat].pool, cost, cards);
}

export class ArcanaBot extends HeuristicBot {
  plan(state, ctx) {
    const seat = this.seat;
    const base = super.plan(state, ctx);
    // Preserve all loads that immediately fund a route, plus existing damage orders. Reallocate
    // only the trailing discretionary Supply budget to at most one extra Card ability.
    let end = base.length;
    while (end > 0 && base[end - 1].type === 'load_supply') end--;
    const fixed = base.slice(0, end);
    const view = projectPlan(state, ctx, seat, fixed).state;
    const heroes = active(view, seat);
    const enemies = parties(view, seat === 'A' ? 'B' : 'A');
    const hostileRow = row => seat === 'A' ? row > ctx.profile.board.geographyBoundary : row <= ctx.profile.board.geographyBoundary;
    const yields = new Map();
    for (const actor of heroes) {
      const f = mintForecast(view, ctx, seat, actor.region.column);
      for (const pip of f?.pips ?? []) if (hostileRow(pip.row)) yields.set(pip.row, (yields.get(pip.row) ?? 0) + pip.amount);
    }
    const rows = [...yields].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([row]) => row);
    const candidates = [];
    const add = (c, p, target, weight, burns) => {
      const cmd = { type: 'play_ability', cardId: c.id, actorPartyId: p.id, target, burns };
      if (weight > 0 && !commandError(view, ctx, seat, cmd)) candidates.push({ cmd, weight });
    };
    for (const c of bank(view, seat)) {
      const type = op(ctx, c);
      const def = ctx.catalog.cards[c.abilityId];
      if (def.timing !== 'ordinary_action') continue;
      const { burns, payment } = fuel(view, ctx, seat, c);
      if (!payment) continue;
      const spent = (c.supply + burns.reduce((n, id) => n + view.cards[id].supply, 0)) / ctx.U;
      if (type === 'place_row_enchantment' && heroes.length) {
        for (const row of rows) add(c, heroes[0], { row }, 18 + 2 * yields.get(row) - spent, burns);
      } else if (type === 'formation_immediate') {
        for (const p of heroes) {
          if (p.route.length || p.state === 'turning') continue;
          const threat = enemies.find(e => within(p, e) === 1 && p.band === e.band);
          if (!threat) continue;
          const facing = face(p, threat);
          if (p.facing !== facing && rearrangementError(view, ctx, p, facing).ok) {
            add(c, p, { facing }, 6 - spent, burns);
          }
        }
      } else if (type === 'damage') {
        for (const p of heroes) for (const e of enemies.filter(e => within(p, e) === 1)) {
          for (const id of Object.values(e.slots)) {
            const m = view.members[id];
            if (m?.alive) add(c, p, { memberId: id }, 14 + (m.isCenter ? 4 : 0) - spent - m.hp / ctx.U, burns);
          }
        }
      }
    }
    candidates.sort((a, b) => b.weight - a.weight);
    const choice = candidates[0]?.cmd;
    const used = new Set(choice ? [choice.cardId, ...choice.burns] : []);
    const plan = [...fixed, ...(choice ? [choice] : []),
      ...base.slice(end).filter(c => !used.has(c.cardId) && op(ctx, state.cards[c.cardId]) !== 'counter')];
    return validatePlan(state, ctx, seat, plan).accepted;
  }

  choose(request, state, ctx) {
    if (request.kind !== 'response' || request.seat !== this.seat) return { pass: true };
    const top = request.stack.at(-1);
    if (!top || top.seat === this.seat || top.countered || !request.options.targets.includes(top.id)) return { pass: true };
    const caster = active(state, this.seat)[0];
    if (!caster) return { pass: true };
    for (const c of bank(state, this.seat)) if (request.options.cards.includes(c.id)) {
      const payment = fuel(state, ctx, this.seat, c);
      if (payment.payment) return { cardId: c.id, actorPartyId: caster.id, target: { stackId: top.id }, burns: payment.burns };
    }
    return { pass: true };
  }
}
