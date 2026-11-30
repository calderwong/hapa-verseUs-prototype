import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { loadBundle } from '../../src/hapa/adapters/content.js';
import { scenario } from '../../fixtures/hapa/scenarios.js';
import { beginCount, validatePlan, runTick } from '../../src/hapa/rules/match.js';
import { mintForecast, supplyOf } from '../../src/hapa/rules/economy.js';
import { individualProtection } from '../../src/hapa/rules/combat.js';
import { createFixtureSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { stateFingerprint } from '../../src/hapa/rules/state.js';
import { fingerprint } from '../../src/hapa/rules/encoding.js';

const bundle = JSON.parse(readFileSync(new URL('../../fixtures/hapa/ember-original-minors.verseus-bundle.json', import.meta.url), 'utf8'));
const imported = loadBundle(bundle, CATALOG);
assert.equal(imported.ok, true, JSON.stringify(imported.errors));
const catalog = imported.catalog;
const all = Object.values(catalog.cards).filter((c) => c.id.startsWith('ember-original.'));
const pick = (color, predicate = () => true) => all.find((d) => d.color === color && Object.keys(d.cost.mana).length === 0 && predicate(d.operations[0]));
const c = Object.fromEntries(['red','blue','green','orange','yellow','purple','black','white'].map((color) => [color, pick(color)]));
const U = 1_000_000;
function setup(extra = {}) {
  const s = scenario({ profileId: 'hapa_open_10x9_v3_07', catalog, keep: [], parties: [
    { id: 'A.actor', owner: 'A', mount: 'castle', column: 5, row: 5, slots: { 5: 'center', 1: 'swordsman' } },
    { id: 'A.ally', owner: 'A', mount: 'castle', column: 5, row: 4, slots: { 5: 'center' } },
    { id: 'B.enemy', owner: 'B', mount: 'castle', column: 5, row: 6, slots: { 5: 'center' } },
    { id: 'A.commander', owner: 'A', mount: 'commander', column: 1, row: 1, slots: { 5: 'center' }, commander: true },
    { id: 'B.commander', owner: 'B', mount: 'commander', column: 9, row: 10, slots: { 5: 'center' }, commander: true },
  ] });
  s.state.tick = 4;
  beginCount(s.state, s.ctx); // Tick 5 has the central column active
  assert.ok(s.state.activeColumns.includes(5), 'fixture requires C5 active at Tick 5');
  for (const [id, def, seat = 'A', col = 5] of extra.cards ?? []) put(s, id, def, seat, col);
  return s;
}
function put(s, id, def, seat = 'A', col = 5, mana = {}) {
  s.state.cards[id] = { id, owner: seat, column: col, localColumn: col, tick: s.state.tick, suit: 'wands', rank: 5, supply: 5 * U, mana, pips: [], ability: def.id + '@1', abilityId: def.id, state: 'available' };
  s.state.players[seat].bank.minor[String(col)] = id;
}
const cast = (id = 'A.cast', actor = 'A.actor', target = {}) => ({ type: 'play_ability', cardId: id, actorPartyId: actor, target });
const run = (s, plans) => runTick(s.state, s.ctx, plans, () => ({ pass: true })).events;

test('EMBER original bundle: 112 independent, canonical, native-loadable Tarot minors, eight colors', () => {
  const baseHash = fingerprint(CATALOG);
  assert.equal(imported.ok, true);
  assert.equal(fingerprint(CATALOG), baseHash, 'native import must not change the legacy base catalog fingerprint');
  assert.equal(CATALOG.operations.vow_intercept, undefined, 'EMBER operations are opt-in');
  assert.equal(catalog.operations.vow_intercept.version, 1, 'imported catalog declares the new resolver');
  assert.equal(bundle.definitions.length, 112);
  assert.equal(new Set(all.map((d) => d.id)).size, 112);
  assert.equal(all.filter((d) => d.tarot.deck === 'rainbow').length, 56);
  assert.equal(all.filter((d) => d.tarot.deck === 'ember').length, 56);
  assert.equal(new Set(all.map((d) => d.operations[0].type)).size, 8);
  for (const d of all) { assert.equal(d.lineage.creator.id, 'hapa:ember'); assert.deepEqual(d.lineage.parents, []); assert.notEqual(d.color, 'pink'); }
});
test('RED Love: a vowed adjacent ally takes the next Card hit, and is exposed', () => {
  const s = setup();
  put(s,'A.cast',c.red);
  put(s,'B.strike',CATALOG.cards['fixture.ember_strike'],'B',6);
  s.state.players.B.pool = { red:2 };
  assert.equal(validatePlan(s.state,s.ctx,'A',[cast()]).ok,true);
  const ev=run(s,{A:[cast()],B:[cast('B.strike','B.enemy',{memberId:'A.actor.s5'})]});
  const intercept=ev.find(x=>x.type==='ember_vow_intercepted');
  assert.equal(intercept.originalRecipient,'A.actor.s5');
  assert.equal(intercept.protectorId,'A.ally.s5');
  assert.ok(s.state.ember.exposed.some(x=>x.memberId==='A.ally.s5'));
  assert.equal(ev.find(x=>x.type==='card_damage'&&x.cardId==='B.strike').recipient,'A.ally.s5');
  assert.doesNotThrow(()=>stateFingerprint(s.state));
});
test('BLUE Intelligence: public action prediction pays once only when confirmed', () => {
  const d=pick('blue',op=>op.expected==='card_burned');assert.ok(d);
  const s=setup(); put(s,'A.cast',d); put(s,'B.burn',CATALOG.cards['fixture.resource_only'],'B',6,{red:1});
  const ev=run(s,{A:[cast()],B:[{type:'burn',cardId:'B.burn'}]});
  assert.equal(ev.find(x=>x.type==='ember_hypothesis_scored').hit,true);
  assert.equal(ev.filter(x=>x.type==='ember_supply_granted'&&x.reason==='hypothesis_confirmed').length,1);
  assert.equal(supplyOf(s.state.parties['A.actor'])>=U,true);
});
test('GREEN Wisdom: only a party that held position earns next-Tick Physical guard', () => {
  const s=setup();put(s,'A.cast',c.green);
  run(s,{A:[cast()],B:[]});
  const m=s.state.members['A.actor.s5'];
  const before=individualProtection(s.state,s.ctx,m,'physical','front').total;
  beginCount(s.state,s.ctx);
  const after=individualProtection(s.state,s.ctx,m,'physical','front').total;
  assert.equal(after-before,c.green.operations[0].defense);
  assert.ok(s.state.ember.guards.length);
});
test('ORANGE Energy: banked Mana is debited now and released only after next Count', () => {
  const d=pick('orange',op=>op.amount===1);assert.ok(d);
  const s=setup();put(s,'A.cast',d);s.state.players.A.pool={blue:1};
  const ev=run(s,{A:[cast()],B:[]});
  assert.ok(ev.some(x=>x.type==='ember_heat_banked'));
  assert.equal(s.state.players.A.pool.blue,undefined);
  beginCount(s.state,s.ctx);
  assert.equal(s.state.players.A.pool.blue,1);
});
test('YELLOW Fellowship: a legal immediate formation echoes to an adjacent learner once', () => {
  const s=setup();put(s,'A.cast',c.yellow);
  put(s,'A.wheel',CATALOG.cards['fixture.wheel_formation'],'A',4);
  const ev=run(s,{A:[cast(),cast('A.wheel','A.actor',{facing:'E'})],B:[]});
  assert.ok(ev.some(x=>x.type==='ember_mentor_linked'));
  assert.equal(ev.filter(x=>x.type==='ember_mentor_echoed').length,1);
  assert.equal(s.state.parties['A.ally'].facing,'E');
});
test('PURPLE Sovereignty: a declared charter adds only one future frontier Supply bonus', () => {
  const s=setup();put(s,'A.cast',c.purple);
  run(s,{A:[cast()],B:[]});
  let reward=0;
  for(let i=0;i<10&&!reward;i++){
    const boundary=beginCount(s.state,s.ctx);
    if(s.state.activeColumns.includes(5)) {
      reward=boundary.some(x=>x.type==='ember_charter_harvested')?1:0;
      if(reward){
        const id=s.state.players.A.bank.minor['5'];
        assert.ok(s.state.cards[id].supply>=U);
      }
    }
    run(s,{A:[],B:[]});
  }
  assert.equal(reward,1);
});
test('BLACK Shadow: watch is public, bounded, and rewards real movement only', () => {
  const s=setup();put(s,'A.cast',c.black);
  const ev=run(s,{A:[cast()],B:[]});
  assert.ok(ev.some(x=>x.type==='ember_shadow_watched'));
  assert.ok(!ev.some(x=>x.type==='ember_supply_granted'&&x.reason==='shadow_watch_movement'));
  s.state.parties['B.enemy'].x+=U;
  beginCount(s.state,s.ctx);
  const next=run(s,{A:[],B:[]});
  assert.ok(next.some(x=>x.type==='ember_supply_granted'&&x.reason==='shadow_watch_movement'));
});
test('WHITE Continuity: first casualty transfers a single bounded legacy Supply grant', () => {
  const s=setup();put(s,'A.cast',c.white);
  put(s,'B.strike',CATALOG.cards['fixture.ember_strike'],'B',6);s.state.players.B.pool={red:2};
  s.state.members['A.actor.s1'].hp=U;
  const ev=run(s,{A:[cast()],B:[cast('B.strike','B.enemy',{memberId:'A.actor.s1'})]});
  assert.ok(ev.some(x=>x.type==='member_died'&&x.partyId==='A.actor'));
  assert.equal(ev.filter(x=>x.type==='ember_legacy_transferred').length,1);
  assert.equal(ev.filter(x=>x.type==='ember_supply_granted'&&x.reason==='legacy_transfer').length,1);
});
test('EMBER action survives replay re-execution with matching canonical fingerprints', () => {
  const base=scenario({profileId:'hapa_open_10x9_v3_07',catalog,keep:[],decks:{A:{majors:{},bindings:{5:c.green.id}},B:{majors:{},bindings:{}}},parties:[
    {id:'A.actor',owner:'A',mount:'castle',column:5,row:5,slots:{5:'center'}},
    {id:'A.ally',owner:'A',mount:'castle',column:5,row:4,slots:{5:'center'}},
    {id:'B.commander',owner:'B',mount:'commander',column:9,row:10,slots:{5:'center'},commander:true},
    {id:'A.commander',owner:'A',mount:'commander',column:1,row:1,slots:{5:'center'},commander:true},
  ]});
  base.state.tick=4;
  const s=createFixtureSession(base,{id:'ember-replay-v0',title:'EMBER original root choice replay'});
  openTick(s);
  const id=s.state.players.A.bank.minor['5'];
  assert.equal(s.state.cards[id].abilityId,c.green.id);
  assert.equal(validatePlan(s.state,s.ctx,'A',[cast(id)]).ok,true);
  const result=closeTick(s,{A:[cast(id)],B:[]},()=>({pass:true}));
  assert.deepEqual(result.rejected,{A:[],B:[]});
  assert.equal(s.replay.ticks.length,1);
  assert.equal(typeof s.replay.ticks[0].fingerprint,'string');
  assert.equal(verifyReplay(s.replay).ok,true);
});
