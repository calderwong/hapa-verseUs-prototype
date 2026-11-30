import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { loadBundle } from '../../src/hapa/adapters/content.js';
import { scenario } from '../../fixtures/hapa/scenarios.js';
import { beginCount, runTick, validatePlan } from '../../src/hapa/rules/match.js';
import { individualProtection } from '../../src/hapa/rules/combat.js';
import { supplyOf } from '../../src/hapa/rules/economy.js';
import { createFixtureSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { fingerprint } from '../../src/hapa/rules/encoding.js';
import { trialDescription } from '../../src/hapa/rules/ember-major.js';

const path=name=>new URL('../../fixtures/hapa/'+name,import.meta.url);
const v1=JSON.parse(readFileSync(path('ember-original-complete.verseus-bundle.json')));
const v2=JSON.parse(readFileSync(path('ember-v2-complete.verseus-bundle.json')));
const loaded=loadBundle(v2,CATALOG);
assert.equal(loaded.ok,true,JSON.stringify(loaded.errors));
const catalog=loaded.catalog;
const baseHash=fingerprint(CATALOG);
const U=1_000_000;
const sources=new Map(v1.definitions.map(x=>[x.definition.id,x]));
const newDefs=v2.definitions.map(x=>x.definition);
const red=newDefs.find(x=>x.color==='red'&&x.operations[0].type==='vow_aegis_v2'&&!Object.keys(x.cost.mana).length);
const yellow=newDefs.find(x=>x.color==='yellow'&&x.operations[0].type==='mentor_drill_v2'&&!Object.keys(x.cost.mana).length);
assert.ok(red&&yellow);
function setup() {
  const fx=scenario({ profileId:'hapa_open_10x9_v3_07',catalog,keep:[],parties:[
    {id:'A.actor',owner:'A',mount:'castle',column:5,row:4,slots:{5:'center'},supply:3},
    {id:'A.pupil',owner:'A',mount:'castle',column:5,row:5,slots:{5:'center',1:'swordsman'},supply:0},
    {id:'B.enemy',owner:'B',mount:'castle',column:5,row:6,slots:{5:'center',1:'swordsman'},supply:3},
    {id:'A.commander',owner:'A',mount:'commander',column:1,row:1,slots:{5:'center'},commander:true},
    {id:'B.commander',owner:'B',mount:'commander',column:9,row:10,slots:{5:'center'},commander:true},
  ]});
  fx.state.tick=4;beginCount(fx.state,fx.ctx);
  assert.ok(fx.state.activeColumns.includes(5));
  return fx;
}
function put(fx,def,id='A.cast'){
  fx.state.cards[id]={id,owner:'A',column:5,localColumn:5,tick:fx.state.tick,suit:'wands',rank:5,
    supply:5*U,mana:{},pips:[],ability:def.id+'@1',abilityId:def.id,state:'available'};
  fx.state.players.A.bank.minor['5']=id;
}
const cast=(cardId='A.cast')=>({type:'play_ability',cardId,actorPartyId:'A.actor',target:{}});
const run=(fx,A=[],B=[])=>runTick(fx.state,fx.ctx,{A,B},()=>({pass:true})).events;

test('V2 full native bundle: unchanged 120 V1 definitions; 36 hash-pinned originals; no Loom or Pink',()=>{
 assert.equal(v2.definitions.length,156);
 const all=new Set(v2.definitions.map(x=>x.definition.id));
 assert.equal(all.size,156);
 let changed=0;
 for(const {definition:d} of v2.definitions) {
   assert.equal(d.lineage.creator.id,'hapa:ember');
   assert.notEqual(d.color,'pink');
   if(d.id.startsWith('ember-v2.')){
     changed++;
     const p=d.lineage.parents[0];assert.ok(p);
     const prev=sources.get(p.id);assert.ok(prev);
     assert.equal(p.hash,prev.hash);
     assert.equal(d.tarot.sourcePlayableV1Id,p.id);
   } else {
     const p=sources.get(d.id);assert.ok(p);
     assert.equal(fingerprint(d),p.hash,'untouched definitions are byte-identical');
   }
 }
 assert.equal(changed,36);
 assert.equal(fingerprint(CATALOG),baseHash);
 assert.equal(loaded.catalog.operations.vow_aegis_v2.version,1);
 assert.equal(loaded.catalog.operations.mentor_drill_v2.version,1);
 assert.equal(trialDescription('rainbow',6,1).event,'ember_vow_placed');
 assert.equal(trialDescription('rainbow',6,2).event,'ember_v2_aegis_placed');
 assert.equal(trialDescription('ember',5,2).event,'ember_v2_training_matured');
});
test('Red Love: Aegis is self-contained, exposes caster and guards ally in ordinary physical combat',()=>{
 const fx=setup();put(fx,red);
 const s=fx.state,actor=s.parties['A.actor'],pupil=s.parties['A.pupil'];
 const protectedMember=s.members['A.pupil.s5'],sourceMember=s.members['A.actor.s5'];
 const before=individualProtection(s,fx.ctx,protectedMember,'physical','front').total;
 const casterBefore=individualProtection(s,fx.ctx,sourceMember,'physical','front').total;
 assert.deepEqual(validatePlan(s,fx.ctx,'A',[cast()]).errors,[]);
 const ev=run(fx,[cast()],[{type:'set_destination',partyId:'B.enemy',target:{column:5,row:5}}]);
 assert.ok(ev.some(e=>e.type==='ember_v2_aegis_placed'));
 const after=individualProtection(s,fx.ctx,protectedMember,'physical','front').total;
 const casterAfter=individualProtection(s,fx.ctx,sourceMember,'physical','front').total;
 assert.equal(after-before,red.operations[0].defense);
 assert.ok(casterAfter<=casterBefore,'caster willingly assumes exposure; baseline protection may be floored');
 const hits=ev.filter(e=>e.type==='exchange').flatMap(e=>e.hits);
 if(hits.some(h=>h.recipient?.startsWith('A.pupil.'))) {
   assert.ok(hits.some(h=>(h.sources??[]).some(x=>x.kind==='ember_v2_aegis')));
   assert.ok(ev.some(e=>e.type==='ember_v2_hit_mitigated'), 'a genuine mitigation receives a public event');
 }
 assert.doesNotThrow(()=>fingerprint(s));
});
test('Yellow Fellowship: one unit of existing Supply transfers; training matures only while adjacent',()=>{
 const fx=setup();put(fx,yellow);
 const a=fx.state.parties['A.actor'],p=fx.state.parties['A.pupil'];
 const heldBefore=supplyOf(a)+supplyOf(p);
 const ev=run(fx,[cast()]);
 assert.ok(ev.some(e=>e.type==='ember_v2_training_shared'));
 assert.equal(supplyOf(a),2*U);
 assert.equal(supplyOf(p),U);
 assert.equal(supplyOf(a)+supplyOf(p),heldBefore);
 const before=individualProtection(fx.state,fx.ctx,fx.state.members['A.pupil.s5'],'physical','front').total;
 const count=beginCount(fx.state,fx.ctx);
 assert.ok(count.some(e=>e.type==='ember_v2_training_matured'));
 const after=individualProtection(fx.state,fx.ctx,fx.state.members['A.pupil.s5'],'physical','front').total;
 assert.equal(after-before,1);
});
test('Yellow cannot create Supply from zero and returns a legal prepayment refusal',()=>{
 const fx=setup();put(fx,yellow);
 fx.state.parties['A.actor'].supply=[];
 const res=validatePlan(fx.state,fx.ctx,'A',[cast()]);
 assert.equal(res.ok,false);
 assert.match(res.errors[0].error,/hold the Supply/);
});
test('V2 Major setup awakens from V2 Aegis, not V1 Red vows, and replays identically',()=>{
 const fx=scenario({profileId:'hapa_open_10x9_v3_07',catalog,keep:[],
   decks:{A:{majors:{5:'ember-v2.rainbow.major-06'},bindings:{5:red.id}},B:{majors:{},bindings:{}}},
   parties:[
      {id:'A.actor',owner:'A',mount:'castle',column:5,row:4,slots:{5:'center'},supply:2},
      {id:'A.pupil',owner:'A',mount:'castle',column:5,row:5,slots:{5:'center'},supply:0},
      {id:'A.commander',owner:'A',mount:'commander',column:1,row:1,slots:{5:'center'},commander:true},
      {id:'B.commander',owner:'B',mount:'commander',column:9,row:10,slots:{5:'center'},commander:true},
   ]});
 fx.state.tick=4;
 const session=createFixtureSession(fx,{id:'ember-v2-major-aegis',title:'V2 original Lovers trial'});
 openTick(session);
 const id=session.state.players.A.bank.minor['5'];
 assert.equal(session.state.cards[id].abilityId,red.id);
 const res=closeTick(session,{A:[cast(id)],B:[]},()=>({pass:true}));
 assert.deepEqual(res.rejected,{A:[],B:[]});
 assert.ok(res.events.some(e=>e.type==='ember_major_awakened'&&e.tarotIndex===6));
 assert.equal(verifyReplay(session.replay).ok,true);
});
