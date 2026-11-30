import test from 'node:test';
import assert from 'node:assert/strict';
import { profileById, DEFAULT_PROFILE_ID } from '../../fixtures/hapa/profiles.js';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { scenario } from '../../fixtures/hapa/scenarios.js';
import { createSession, createFixtureSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { applyCardHit, killMember, individualProtection, resolveExchange } from '../../src/hapa/rules/combat.js';
import { placeMembers } from '../../src/hapa/rules/movement.js';
import { projectPlan, validatePlan } from '../../src/hapa/rules/match.js';
import { initializeShop, quoteShopPurchase, readyTick, shopRetryTargets } from '../../src/hapa/rules/protocol-shop.js';

const make = (id, type, effect, price = 2) => ({ id, title: id, color: 'blue', type, effect, price });
const cfg = {
  version: 1, offers: { A: ['kit', 'turn', 'blade'], B: ['veil', 'proof', 'kit'] },
  cards: {
    kit: make('kit', 'sorcery', { kind: 'resupply', amount: 3 }),
    turn: make('turn', 'sorcery', { kind: 'turn' }),
    blade: make('blade', 'weapon', { kind: 'strike', channel: 'magic', face: 'rear', power: 4 }),
    veil: make('veil', 'armor', { kind: 'guard', channel: 'physical', face: 'front', amount: 1 }),
    proof: make('proof', 'instant', { kind: 'counter' }),
  },
};
const ordinary = (shop = cfg) => createSession({ matchId: 'shop-test', profile: profileById(DEFAULT_PROFILE_ID), catalog: CATALOG, shop });
const buy = (seller, defId, supplyCardId) => ({ type: 'shop_buy', seller, defId, ...(supplyCardId ? { supplyCardId } : {}) });
const play = (seller, defId, actorPartyId, target) => ({ type: 'shop_play', purchaseId: `shop.${seller}.${defId}`, actorPartyId, ...(target ? { target } : {}) });
const slots = (s, seat) => Object.values(s.state.players[seat].bank.minor).filter(Boolean);
const sum = (state, id) => state.parties[id].supply.reduce((a, p) => a + p.units, 0);
const A = 'A.mount.C1';
const activeParty = (s, seat) => Object.values(s.state.parties).find(p => p.owner === seat && p.mount && s.state.activeColumns.includes(p.region.column)).id;
function nextPlanningWith(s, column) {
  for (let i = 0; i < 20; i++) {
    openTick(s);
    if (s.state.activeColumns.includes(column)) return;
    closeTick(s, { A: [], B: [] });
  }
  throw Error('column did not activate');
}

test('ordinary matches have no Shop, and admitted offers/effects are bounded manifest snapshots', () => {
  const old = ordinary(null);
  assert.equal('shop' in old.manifest, false);
  assert.equal('shop' in old.state, false);
  openTick(old);
  assert.equal(validatePlan(old.state, old.ctx, 'A', [buy('A', 'kit')]).ok, false);
  const spec = structuredClone(cfg);
  const s = ordinary(spec);
  spec.offers.A.length = 0;
  assert.deepEqual(s.manifest.shop.offers.A, cfg.offers.A);
  spec.offers.A.push('unknown');
  assert.throws(() => ordinary(spec), /offers/);
  const broken = structuredClone(cfg);
  broken.cards.blade.effect.power = -5;
  assert.throws(() => ordinary(broken), /effect/);
});

test('same contested offer goes to first action, and disputed or double-spent currency is never debited', () => {
  const s = ordinary();
  openTick(s);
  const [a] = slots(s, 'A'), [b] = slots(s, 'B');
  const aCmd = buy('B', 'veil', a);
  assert.deepEqual(quoteShopPurchase(s.state, s.ctx, 'A', aCmd), { price: 2, supply: 2, bounty: 0 });
  const projection = projectPlan(s.state, s.ctx, 'A', [aCmd, { type: 'burn', cardId: a }]);
  assert.equal(projection.errors.length, 1);
  assert.equal(projection.state.cards[a].state, 'shop_spent');
  assert.equal(s.state.cards[a].state, 'available');
  assert.equal(validatePlan(s.state, s.ctx, 'A', [buy('B', 'veil', b)]).ok, false);
  const r = closeTick(s, { A: [aCmd], B: [buy('B', 'veil', b)] });
  assert.equal(r.events.filter(e => e.type === 'shop_bought').length, 1);
  assert.equal(r.events.filter(e => e.type === 'command_rejected').length, 1);
  assert.deepEqual(s.state.shop.owned.A, [{
    id: 'shop.B.veil', seller: 'B', buyer: 'A', defId: 'veil', supplyCardId: a,
    tick: 1, supply: 2, bounty: 0, spent: false,
  }]);
  assert.match(r.events.find(e => e.type === 'shop_bought').id, /^shop-test:\d+$/);
  assert.equal(s.state.cards[b].state, 'available');
  assert.equal(verifyReplay(s.replay).ok, true);
});

test('armor gives exact per-hit protection on its declared face and follows the party, not the shelf', () => {
  const s = ordinary();
  openTick(s);
  const [a] = slots(s, 'A');
  const m = Object.values(s.state.members).find(m => m.party === A);
  const total = (face) => individualProtection(s.state, s.ctx, m, 'physical', face).total;
  const front = total('front'), rear = total('rear');
  assert.equal(validatePlan(s.state, s.ctx, 'A', [buy('B', 'veil', a), play('B', 'veil', A)]).errors[0].error, 'a purchase is ready on the next Tick');
  closeTick(s, { A: [buy('B', 'veil', a)], B: [] });
  nextPlanningWith(s, 1);
  const r = closeTick(s, { A: [play('B', 'veil', A)], B: [] });
  assert.equal(r.rejected.A.length, 0);
  assert.equal(r.events.filter(e => e.type === 'shop_armor_equipped').length, 1);
  assert.equal(total('front'), front + 1);
  assert.equal(total('rear'), rear);
  assert.equal(s.state.shop.owned.A[0].spent, true);
  assert.equal(verifyReplay(s.replay).ok, true);
});

test('a purchased Instant enters the real response stack; passing would give the target Supply', () => {
  function run(shouldCounter) {
    const s = ordinary();
    openTick(s);
    const [a] = slots(s, 'A'), [b] = slots(s, 'B');
    closeTick(s, { A: [buy('A', 'kit', a)], B: [buy('B', 'proof', b)] });
    nextPlanningWith(s, 1);
    const actions = { A: [play('A', 'kit', A)], B: [] };
    const r = closeTick(s, actions, req => {
      const target = req.stack.find(e => e.defId === 'kit');
      if (!shouldCounter || req.seat !== 'B' || !target || !req.options.shopCards.includes('shop.B.proof')) return { pass: true };
      return { shopPurchaseId: 'shop.B.proof', actorPartyId: activeParty(s, 'B'), target: { stackId: target.id } };
    });
    assert.equal(r.rejected.A.length + r.rejected.B.length, 0);
    assert.equal(r.events.filter(e => e.type === 'command_rejected').length, 0);
    assert.equal(verifyReplay(s.replay).ok, true);
    return { s, r };
  }
  const pass = run(false);
  const counter = run(true);
  assert.equal(sum(pass.s.state, A), 3 * pass.s.ctx.U);
  assert.equal(sum(counter.s.state, A), 0);
  assert.ok(counter.r.events.some(e => e.type === 'counter_applied'));
  assert.ok(counter.r.events.some(e => e.type === 'ability_countered' && e.cardId === 'shop.A.kit'));
  assert.equal(counter.s.state.shop.owned.A[0].spent, true);
  assert.equal(counter.s.state.shop.owned.B[0].spent, true);
});

function battle() {
  const fx = scenario({ profileId: DEFAULT_PROFILE_ID, parties: [
    { id: 'A.attacker', owner: 'A', mount: 'castle', column: 1, row: 4, slots: { 5: 'center', 2: 'swordsman' } },
    { id: 'B.target', owner: 'B', mount: 'castle', column: 1, row: 5, slots: { 5: 'center' }, supply: 7.75 },
    { id: 'B.empty', owner: 'B', mount: 'castle', column: 9, row: 5, slots: { 5: 'center' }, supply: 3 },
  ] });
  fx.manifest.shop = structuredClone(cfg);
  initializeShop(fx.state, fx.manifest);
  fx.state.members['B.target.s5'].hp = fx.ctx.U;
  return createFixtureSession(fx, { id: 'shop-bounty', title: 'Bounty after an actual defeated enemy formation' });
}

test('weapon defeat converts only whole remaining Supply to capped Bounty, once; later credit buys without a card', () => {
  const s = battle();
  openTick(s);
  const [ac] = slots(s, 'A');
  const defeat = play('A', 'blade', 'A.attacker', { memberId: 'B.target.s5' });
  // Either capital away from the fight remains; a replay can trace the real purchase and hit.
  closeTick(s, { A: [buy('A', 'blade', ac)], B: [] });
  nextPlanningWith(s, 1);
  const r = closeTick(s, { A: [defeat], B: [] });
  assert.equal(r.rejected.A.length, 0);
  assert.ok(r.events.some(e => e.type === 'card_damage' && e.cardId === 'shop.A.blade'));
  assert.equal(s.state.parties['B.target'].alive, false);
  assert.equal(sum(s.state, 'B.target'), 0);
  assert.equal(s.state.shop.bounty.A, 4);
  const award = r.events.filter(e => e.type === 'bounty_earned');
  assert.equal(award.length, 1);
  assert.equal(award[0].remainingSupply, 7);
  assert.equal(award[0].amount, 4);
  openTick(s);
  closeTick(s, { A: [buy('B', 'veil')], B: [] });
  assert.equal(s.state.shop.bounty.A, 2);
  assert.equal(s.state.shop.owned.A.at(-1).supplyCardId, null);
  assert.equal(verifyReplay(s.replay).ok, true);
});

test('no bounty for retreat, environmental or friendly damage; repeat casualty cannot double credit', () => {
  const s = battle(), ev = [];
  const a = s.state.members['B.target.s5'];
  killMember(s.state, s.ctx, ev, a, 'retreat');
  killMember(s.state, s.ctx, ev, a, 'damage', 'A');
  applyCardHit(s.state, s.ctx, ev, { source: 'B.empty', cardId: 'fixture', recipientId: 'B.empty.s5', channel: 'magic', face: 'rear', power: 20 });
  assert.equal(s.state.shop.bounty.A, 0);
  assert.equal(s.state.shop.bounty.B, 0);
  assert.equal(ev.filter(e => e.type === 'bounty_earned').length, 0);
});

test('an ordinary simultaneous combat hit credits the opponent that actually dealt residual damage', () => {
  const fx = scenario({ profileId: DEFAULT_PROFILE_ID, parties: [
    { id: 'A.line', owner: 'A', mount: 'castle', column: 1, row: 4, slots: { 5: 'center', 2: 'swordsman' } },
    { id: 'B.line', owner: 'B', column: 1, row: 5, slots: { 2: 'swordsman' }, supply: 2.75 },
  ] });
  fx.manifest.shop = structuredClone(cfg);
  initializeShop(fx.state, fx.manifest);
  fx.state.parties['A.line'].y += fx.ctx.U;
  placeMembers(fx.state, fx.ctx, fx.state.parties['A.line']);
  fx.state.members['B.line.s2'].hp = 1;
  const engagement = { id: 'test.line', a: 'A.line', b: 'B.line', active: true, ready: true, attacker: null, defender: null, mutual: true, approach: {}, startTick: 0, lastExchangeTick: 0 };
  fx.state.engagements[engagement.id] = engagement;
  const events = [];
  const hits = resolveExchange(fx.state, fx.ctx, events, [{ engagement, first: false }], 'scheduled');
  assert.ok(hits.some(h => h.sourceParty === 'A.line' && h.recipient === 'B.line.s2' && h.damage > 0));
  assert.equal(fx.state.parties['B.line'].alive, false);
  assert.equal(fx.state.shop.bounty.A, 2);
  assert.equal(fx.state.shop.bounty.B, 0);
  assert.equal(events.filter(e => e.type === 'bounty_earned').length, 1);
});

test('mixed payment tops up only the exact shortfall; an oversized Supply card gives no change', () => {
  const setup = structuredClone(cfg);
  setup.cards.veil.price = 3;
  setup.cards.proof.price = 1;
  const s = ordinary(setup);
  s.state.shop.bounty.A = 2; // explicit price witness, no claim of normal-start funds
  const testSession = createFixtureSession(s, { id: 'shop-mixed', title: 'Fixed balance and real minted Supply' });
  openTick(testSession);
  const [a1, a2] = slots(testSession, 'A');
  const expected = quoteShopPurchase(testSession.state, testSession.ctx, 'A', buy('B', 'veil', a1));
  assert.deepEqual(expected, { price: 3, supply: 2, bounty: 1 });
  const r = closeTick(testSession, { A: [buy('B', 'veil', a1), buy('B', 'proof', a2)], B: [] });
  assert.equal(r.rejected.A.length, 0);
  assert.equal(testSession.state.shop.bounty.A, 1);
  assert.equal(testSession.state.cards[a2].state, 'shop_spent');
  assert.equal(testSession.state.shop.owned.A[1].bounty, 0);
  assert.equal(verifyReplay(testSession.replay).ok, true);
});

test('stock-window v2 blocks another buy across either shelf through Tick 5, without touching the offer or Supply', () => {
  const s = ordinary({ ...cfg, version: 2, purchaseInterval: 5 });
  assert.throws(() => ordinary({ ...cfg, purchaseInterval: 5 }), /interval/);
  assert.throws(() => ordinary({ ...cfg, version: 2 }), /interval/);
  openTick(s);
  const [a] = slots(s, 'A');
  closeTick(s, { A: [buy('A', 'kit', a)], B: [] });
  for (let tick = 2; tick <= 6; tick++) {
    openTick(s);
    assert.equal(s.state.tick, tick);
    const token = slots(s, 'A').find(id => s.state.cards[id].supply >= 2 * s.ctx.U);
    const quote = quoteShopPurchase(s.state, s.ctx, 'A', buy('B', 'veil', token));
    if (tick < 6) {
      assert.equal(quote.error, 'Shop reopens for you on Tick 6');
      assert.equal(validatePlan(s.state, s.ctx, 'A', [buy('B', 'veil', token)]).ok, false);
      assert.ok(s.state.shop.offers.B.includes('veil'));
      if (token) assert.equal(s.state.cards[token].state, 'available');
      closeTick(s, { A: [], B: [] });
    } else {
      assert.ok(token);
      assert.equal(quote.price, 2);
      closeTick(s, { A: [buy('B', 'veil', token)], B: [] });
    }
  }
  assert.deepEqual(s.state.shop.owned.A.map(entry => entry.tick), [1, 6]);
  assert.equal(verifyReplay(s.replay).ok, true);
});

test('reserve v3 releases the remaining offers on the stated Tick, without freezing other shelves', () => {
  const s = ordinary({ ...cfg, offers: { A: ['kit', 'turn', 'blade'], B: ['veil', 'proof'] },
    version: 3, reserveCount: 2, reserveUntil: 3 });
  assert.throws(() => ordinary({ ...cfg, version: 3, reserveCount: 2, reserveUntil: 1 }), /reserve/);
  openTick(s);
  const [a] = slots(s, 'A');
  assert.equal(quoteShopPurchase(s.state, s.ctx, 'A', buy('B', 'veil', a)).error,
    'Final 2 offers on this shelf open on Tick 3');
  assert.equal(quoteShopPurchase(s.state, s.ctx, 'A', buy('A', 'kit', a)).price, 2);
  closeTick(s, { A: [buy('A', 'kit', a)], B: [] });
  openTick(s);
  assert.equal(s.state.shop.offers.A.length, 2);
  assert.match(quoteShopPurchase(s.state, s.ctx, 'B', buy('A', 'turn')).error, /open on Tick 3/);
  closeTick(s, { A: [], B: [] });
  openTick(s);
  const b = slots(s, 'B').find(id => s.state.cards[id].supply >= 2 * s.ctx.U);
  assert.ok(b);
  assert.equal(quoteShopPurchase(s.state, s.ctx, 'B', buy('A', 'turn', b)).price, 2);
  assert.equal(closeTick(s, { A: [], B: [buy('A', 'turn', b)] }).rejected.B.length, 0);
  assert.equal(verifyReplay(s.replay).ok, true);
});

test('Second Pass recovers a countered owned Sorcery only, next Tick, without replacing its purchase provenance', () => {
  function run(denied) {
    const S = 'second-pass', KIT = 'shop.A.kit';
    const spec = { ...cfg, offers: { ...cfg.offers, A: ['kit', S, 'turn'] },
      cards: { ...cfg.cards, [S]: make(S, 'sorcery', { kind: 'retry' }) } };
    const s = ordinary(spec);
    openTick(s);
    const [a0,a1] = slots(s, 'A');
    const [b] = slots(s, 'B');
    const first = closeTick(s, { A: [buy('A', 'kit', a0), buy('A', S, a1)], B: [buy('B', 'proof', b)] });
    assert.equal(first.rejected.A.length + first.rejected.B.length, 0);
    openTick(s);
    let actor = activeParty(s, 'A');
    const retry = () => play('A', S, actor, { purchaseId: KIT });
    assert.match(validatePlan(s.state, s.ctx, 'A', [retry()]).errors[0].error, /countered on an earlier Tick/);
    const receipt = s.state.shop.owned.A.find(r => r.id === KIT);
    closeTick(s, { A: [play('A', 'kit', actor)], B: [] }, req => {
      const target = req.stack.find(e => e.defId === 'kit');
      return denied && req.seat === 'B' && target && req.options.shopCards.includes('shop.B.proof')
        ? { shopPurchaseId: 'shop.B.proof', actorPartyId: activeParty(s, 'B'), target: { stackId: target.id } }
        : { pass: true };
    });
    assert.equal(receipt.counteredTick, denied ? 2 : undefined);
    openTick(s);
    actor = activeParty(s, 'A');
    assert.equal(validatePlan(s.state, s.ctx, 'A', [retry()]).ok, denied);
    if (denied) {
      const result = closeTick(s, { A: [retry()], B: [] });
      assert.ok(result.events.some(e => e.type === 'shop_sorcery_recovered' && e.purchaseId === KIT && e.readyTick === 4));
      assert.equal(receipt.tick, 1);
      assert.equal(receipt.spent, false);
      assert.equal(receipt.retriedTick, 3);
      assert.equal(readyTick(receipt), 4);
      assert.deepEqual(shopRetryTargets(s.state, s.ctx, 'A'), []);
      openTick(s);
      actor = activeParty(s, 'A');
      const replayed = closeTick(s, { A: [play('A', 'kit', actor)], B: [] });
      assert.equal(replayed.rejected.A.length, 0);
      assert.ok(replayed.events.some(e => e.type === 'supply_loaded' && e.cardId === KIT));
    } else closeTick(s, { A: [], B: [] });
    assert.equal(verifyReplay(s.replay).ok, true);
  }
  run(true);
  run(false);
});
