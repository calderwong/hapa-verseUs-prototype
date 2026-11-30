import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { loadBundle } from '../../src/hapa/adapters/content.js';
import { profileById } from '../../fixtures/hapa/profiles.js';
import { createSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { EmberLeagueV2Bot } from '../../src/hapa/controllers/ember-league-v2-bot.js';
import { EmberLeagueV21Bot } from '../../src/hapa/controllers/ember-league-v21-bot.js';
import { fingerprint } from '../../src/hapa/rules/encoding.js';

const load=name=>JSON.parse(readFileSync(new URL('../../fixtures/hapa/'+name,import.meta.url),'utf8'));
const source=load('ember-v2-complete.verseus-bundle.json');
const importResult=loadBundle(source,CATALOG);
assert.equal(importResult.ok,true,JSON.stringify(importResult.errors));
const setups=load('ember-v2-complete-setups.json').setups;
const decks={A:{bindings:setups[0].bindings,majors:setups[0].majors},
  B:{bindings:setups[2].bindings,majors:setups[2].majors}};
const profile=profileById('hapa_open_10x9_v3_07');
function smoke(Bot,id) {
 const s=createSession({matchId:id,profile,catalog:importResult.catalog,decks,seed:13});
 const bots={A:new Bot({seat:'A',seed:1301,mode:'dao'}),B:new Bot({seat:'B',seed:1302,mode:'dao'})};
 const results=[];
 for(let i=0;i<8&&!s.state.outcome;i++){
   openTick(s);
   const plans={A:bots.A.plan(s.state,s.ctx),B:bots.B.plan(s.state,s.ctx)};
   const facts={A:bots.A.lastPlan,B:bots.B.lastPlan};
   const resolved=closeTick(s,plans,r=>bots[r.seat].choose(r,s.state,s.ctx));
   assert.deepEqual(resolved.rejected,{A:[],B:[]});
   results.push({tick:s.state.tick,plans,facts});
 }
 assert.equal(verifyReplay(s.replay).ok,true);
 return {session:s,results};
}
test('V2 and V2.1 policies share one immutable catalog, Tarot placements and native replay rules',()=>{
 const initialHash=fingerprint(CATALOG);
 const a=smoke(EmberLeagueV2Bot,'ember-v21-baseline');
 const b=smoke(EmberLeagueV21Bot,'ember-v21-coverage');
 assert.equal(a.session.manifest.catalogFingerprint,b.session.manifest.catalogFingerprint);
 assert.equal(a.session.manifest.profileFingerprint,b.session.manifest.profileFingerprint);
 assert.deepEqual(a.session.manifest.decks,b.session.manifest.decks);
 assert.equal(fingerprint(CATALOG),initialHash);
 assert.ok(b.results.length>0);
 assert.ok(b.results.every(r=>r.facts.A.mode==='dao'&&r.facts.B.mode==='dao'));
});
test('V2.1 adaptation only changes heuristic selection, never deterministic rule legality',()=>{
 const b=new EmberLeagueV21Bot({seat:'A',seed:13,mode:'dao'});
 assert.equal(b.revision,'ember-league/v2.1');
 assert.deepEqual(b.usedDaos,{});
 assert.throws(()=>new EmberLeagueV21Bot({seat:'A',mode:'invalid'}),/invalid/);
});
