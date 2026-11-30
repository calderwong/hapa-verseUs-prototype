import test from 'node:test';
import assert from 'node:assert/strict';
import { emberShopTable, EMBER_SHOP_PRESETS } from '../../fixtures/hapa/ember-shop-table.js';
import { scenario } from '../../fixtures/hapa/scenarios.js';
import { SHOP_CARDS, SHOP_PRESETS } from '../../fixtures/hapa/protocol-shop.js';
import { createFixtureSession, createSession, closeTick, openTick, playMatch, verifyReplay } from '../../src/hapa/rules/session.js';
import { initializeShop } from '../../src/hapa/rules/protocol-shop.js';
import { profileById, DEFAULT_PROFILE_ID } from '../../fixtures/hapa/profiles.js';
import { EMBER_MARKET_BOT_REV, ProtocolShopBot } from '../../src/hapa/controllers/protocol-shop-bot.js';

const table = () => emberShopTable(EMBER_SHOP_PRESETS[0].id, EMBER_SHOP_PRESETS[2].id);
const vial = 'with-flair';
const redId = 'ember-original.ember.cups-02';
const getMint = (s, seat, pred) => Object.values(s.state.players[seat].bank.minor)
  .map(id => s.state.cards[id]).find(c => c?.state === 'available' && pred(c));

function witness(armVow) {
  const {catalog,decks} = table();
  decks.B.bindings[1] = redId;
  decks.B.bindings[9] = redId;
  const fx = scenario({ profileId: DEFAULT_PROFILE_ID, catalog, decks, keep: [], parties: [
    { id: 'A.attacker', owner: 'A', mount: 'castle', column: 1, row: 4, slots: { 5: 'center' } },
    { id: 'B.ward', owner: 'B', mount: 'castle', column: 1, row: 5, slots: { 5: 'center' }, supply: 1 },
    { id: 'B.protector', owner: 'B', mount: 'castle', column: 1, row: 6, slots: { 5: 'center' }, supply: 7.75 },
    { id: 'A.commander', owner: 'A', mount: 'commander', column: 9, row: 1, slots: { 5: 'center' }, commander: true },
    { id: 'B.commander', owner: 'B', mount: 'commander', column: 9, row: 10, slots: { 5: 'center' }, commander: true },
  ] });
  // Diagnostic isolates redirection and attribution, not the opening economy. Only price and HP are fixture values.
  fx.manifest.shop = { version: 1, offers: { A: [vial, 'loose-screws'], B: [] },
    cards: { [vial]: { ...SHOP_CARDS[vial], price: 1 }, 'loose-screws': { ...SHOP_CARDS['loose-screws'], price: 1 } } };
  initializeShop(fx.state, fx.manifest);
  for (const id of ['B.ward.s5', 'B.protector.s5']) fx.state.members[id].hp = fx.ctx.U;
  const s = createFixtureSession(fx, { id: 'ember-protocol-intercept', title: 'Bought Shop weapon versus an armed Red vow' });
  openTick(s);
  const buy = card => ({ type:'shop_buy', seller:'A', defId:card, supplyCardId:getMint(s,'A', c => c.supply >= s.ctx.U)?.id });
  const purchase = closeTick(s, { A: [buy(vial)], B: [] });
  assert.equal(purchase.rejected.A.length, 0);
  for (let step=0; step<18; step++) {
    openTick(s);
    if (s.state.activeColumns.includes(1)) break;
    closeTick(s, { A:[], B:[] });
  }
  assert.ok(s.state.activeColumns.includes(1));
  const order = { type:'shop_play', purchaseId:'shop.A.'+vial, actorPartyId:'A.attacker', target:{memberId:'B.ward.s5'} };
  const source = getMint(s,'B',c => c.abilityId===redId);
  assert.ok(source);
  // Place the immediate weapon second in A's sequence so B's first, non-stack order can arm the vow.
  const r = closeTick(s, { A:[buy('loose-screws'),order], B:armVow ?
    [{ type:'play_ability',cardId:source.id,actorPartyId:'B.ward',target:{} }] : [] });
  assert.deepEqual(r.rejected, { A:[], B:[] });
  const hit = r.events.find(e => e.type==='card_damage' && e.cardId==='shop.A.'+vial);
  const awards = r.events.filter(e => e.type==='bounty_earned');
  const redirects = r.events.filter(e => e.type==='ember_vow_intercepted');
  assert.equal(hit.recipient, armVow ? 'B.protector.s5' : 'B.ward.s5');
  assert.equal(hit.face, SHOP_CARDS[vial].effect.face);
  assert.equal(redirects.length, armVow ? 1 : 0);
  if (armVow) {
    assert.equal(redirects[0].originalRecipient, 'B.ward.s5');
    assert.equal(s.state.parties['B.ward'].alive,true);
  }
  assert.deepEqual(awards.map(e => [e.seat,e.partyId,e.amount]),[armVow ? ['A','B.protector',4] : ['A','B.ward',1]]);
  assert.equal(verifyReplay(s.replay).ok,true);
}

test('real purchased Shop weapon triggers a Red vow and salvage credits the actual defeated formation only', () => {
  witness(false);
  witness(true);
});

test('native EMBER decks and independent Loom shops run an ordinary deterministic match', () => {
  const config = table();
  assert.equal(Object.values(config.catalog.cards).filter(c => c.lineage?.creator?.id==='hapa:ember').length,156);
  assert.throws(() => emberShopTable('missing',EMBER_SHOP_PRESETS[2].id),/verified/);
  const s = createSession({ matchId:'mixed-ordinary', profile:profileById(DEFAULT_PROFILE_ID), ...config,
    shop:{ version:1, cards:SHOP_CARDS, offers:{ A:SHOP_PRESETS.workbench.cards,B:SHOP_PRESETS.crossroads.cards } },
    seed:7, controllers:{ A:{ type:'bot',revision:EMBER_MARKET_BOT_REV }, B:{ type:'bot',revision:EMBER_MARKET_BOT_REV } } });
  const bot = seat => new ProtocolShopBot({ seat,seed:seat==='A'?15:16,ember:true });
  playMatch(s,{ A:bot('A'),B:bot('B') },{ tickBudget:20 });
  assert.ok(s.events.some(e=>e.type==='shop_bought'));
  assert.ok(s.events.some(e=>e.type==='ability_resolved' && s.state.cards[e.cardId]?.abilityId?.startsWith('ember-original.')));
  assert.equal(verifyReplay(s.replay).ok,true);
});
