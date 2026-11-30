import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { loadBundle } from '../../src/hapa/adapters/content.js';
import { scenario } from '../../fixtures/hapa/scenarios.js';
import { createFixtureSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { beginCount, runTick } from '../../src/hapa/rules/match.js';
import { supplyOf } from '../../src/hapa/rules/economy.js';
import { fingerprint } from '../../src/hapa/rules/encoding.js';
import { MAJOR_TRIALS, trialDescription } from '../../src/hapa/rules/ember-major.js';

const U=1_000_000;
const source = JSON.parse(readFileSync(new URL('../../fixtures/hapa/ember-original-complete.verseus-bundle.json',import.meta.url),'utf8'));
const originalHash=fingerprint(CATALOG);
const imported=loadBundle(source,CATALOG);
assert.equal(imported.ok,true,JSON.stringify(imported.errors));
const catalog=imported.catalog;
const id=(deck,index)=>'ember-original.'+deck+'.major-'+String(index).padStart(2,'0');
function base(major,withFixture = true){
  return scenario({profileId:'hapa_open_10x9_v3_07',catalog,keep:[],
   decks:{A:{majors:{5:major},bindings:{5:'fixture.resource_only'}},B:{majors:{},bindings:{}}},
   parties:[
     {id:'A.actor',owner:'A',mount:'castle',column:5,row:5,slots:{5:'center'}},
     {id:'B.enemy',owner:'B',mount:'castle',column:5,row:6,slots:{5:'center'}},
     {id:'A.commander',owner:'A',mount:'commander',column:1,row:1,slots:{5:'center'},commander:true},
     {id:'B.commander',owner:'B',mount:'commander',column:9,row:10,slots:{5:'center'},commander:true},
   ]});
}
const play=(s,plans={A:[],B:[]})=>runTick(s.state,s.ctx,plans,()=>({pass:true})).events;

test('44 original Tarot Majors and 112 Minors form two independent, native-valid 78-card decks',()=>{
 assert.equal(source.definitions.length,156);
 assert.equal(source.definitions.filter(x=>x.definition.category==='major').length,44);
 assert.equal(source.definitions.filter(x=>x.definition.tarot.arcana==='minor').length,112);
 assert.equal(fingerprint(CATALOG),originalHash);
 assert.equal(CATALOG.operations.ember_major_trial,undefined);
 assert.equal(catalog.operations.ember_major_trial.version,1);
 for(const deck of ['rainbow','ember']){
   assert.equal(source.definitions.filter(x=>x.definition.tarot.deck===deck).length,78);
   assert.equal(MAJOR_TRIALS[deck].length,22);
   for(let i=0;i<22;i++){
     const c=catalog.cards[id(deck,i)];
     assert.equal(c.operations[0].index,i);
     assert.equal(c.lineage.creator.id,'hapa:ember');
     assert.deepEqual(c.lineage.parents,[]);
     assert.equal(c.tarot.archetype.length>0,true);
     assert.ok(trialDescription(deck,i).event);
   }
 }
});
test('a Major must be selected at setup and its one-shot trial follows a real Supply action',()=>{
 const x=base(id('rainbow',3));
 assert.equal(x.state.emberMajorTrials?.length,1);
 const m=x.state.emberMajorTrials[0];
 assert.equal(m.cardId,'A.major.C5');
 assert.equal(m.awakened,false);
 x.state.tick=4;
 beginCount(x.state,x.ctx);
 const card=x.state.players.A.bank.minor['5'];
 assert.ok(card);
 const amount=x.state.cards[card].supply;
 const events=play(x,{A:[{type:'load_supply',cardId:card,partyId:'A.actor'}],B:[]});
 const awaken=events.filter(e=>e.type==='ember_major_awakened');
 assert.equal(awaken.length,1);
 assert.equal(awaken[0].trigger,'supply_loaded');
 assert.equal(awaken[0].cardId,m.cardId);
 assert.equal(supplyOf(x.state.parties['A.actor']),amount+U);
 assert.equal(m.awakened,true);
 beginCount(x.state,x.ctx);play(x);
 assert.equal(m.awakened,true);
});
test('a global-cycle World trial is deterministic and awards one bonus only after qualifying Tick',()=>{
 const x=base(id('rainbow',21));
 x.state.tick=8;
 beginCount(x.state,x.ctx);
 const before=supplyOf(x.state.parties['A.actor']);
 const ev=play(x);
 assert.equal(ev.filter(e=>e.type==='ember_major_awakened').length,1);
 assert.equal(supplyOf(x.state.parties['A.actor'])-before,2*U);
 beginCount(x.state,x.ctx);
 const again=play(x);
 assert.equal(again.filter(e=>e.type==='ember_major_awakened').length,0);
});
test('EMBER Magician trial waits for actual ability resolution, not just declaration',()=>{
 const x=base(id('ember',1));
 x.state.tick=4;
 beginCount(x.state,x.ctx);
 const card=x.state.players.A.bank.minor['5'];
 // Swap only the card instance, not the original catalog, to exercise a legal immediate Skill.
 x.state.cards[card].abilityId='fixture.wheel_formation';
 x.state.cards[card].ability='fixture.wheel_formation@1';
 const ev=play(x,{A:[{type:'play_ability',cardId:card,actorPartyId:'A.actor',target:{facing:'E'}}],B:[]});
 assert.ok(ev.some(e=>e.type==='ability_resolved'));
 assert.ok(ev.some(e=>e.type==='ember_major_awakened'&&e.trigger==='ability_resolved'));
});
test('major setup plus a genuine minted Minor action survives the replay verifier',()=>{
 const x=base(id('rainbow',3));
 x.state.tick=4;
 const s=createFixtureSession(x,{id:'ember-major-v1',title:'Rainbow Empress trial'});
 openTick(s);
 const card=s.state.players.A.bank.minor['5'];
 const plan={A:[{type:'load_supply',cardId:card,partyId:'A.actor'}],B:[]};
 const result=closeTick(s,plan,()=>({pass:true}));
 assert.deepEqual(result.rejected,{A:[],B:[]});
 assert.ok(result.events.some(e=>e.type==='ember_major_awakened'));
 const v=verifyReplay(s.replay);
 assert.equal(v.ok,true,JSON.stringify(v));
});
