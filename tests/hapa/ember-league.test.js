import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { loadBundle } from '../../src/hapa/adapters/content.js';
import { profileById } from '../../fixtures/hapa/profiles.js';
import { createSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { EmberLeagueBot } from '../../src/hapa/controllers/ember-league-bot.js';
import { fingerprint } from '../../src/hapa/rules/encoding.js';

const fixture=name=>JSON.parse(readFileSync(new URL('../../fixtures/hapa/'+name,import.meta.url),'utf8'));
const original=fingerprint(CATALOG);
const content=loadBundle(fixture('ember-original-complete.verseus-bundle.json'),CATALOG);
assert.equal(content.ok,true,JSON.stringify(content.errors));
const cat=content.catalog;
const sets=fixture('ember-original-complete-setups.json').setups;
const decks={A:{bindings:sets[0].bindings,majors:sets[0].majors},
  B:{bindings:sets[2].bindings,majors:sets[2].majors}};
const mk=(seed)=>createSession({matchId:'ember-league-fixture-'+seed,profile:profileById('hapa_open_10x9_v3_07'),catalog:cat,decks,seed});

test('league controller uses no hidden information, preserves defaults and can produce a legal original cast',()=>{
 assert.equal(fingerprint(CATALOG),original);
 const s=mk(4);
 const a=new EmberLeagueBot({seat:'A',seed:40,mode:'dao'});
 const b=new EmberLeagueBot({seat:'B',seed:41,mode:'dao'});
 let casts=0,expected=0;
 for(let i=0;i<6&&!s.state.outcome;i++){
   openTick(s);
   const A=a.plan(s.state,s.ctx),B=b.plan(s.state,s.ctx);
   if(i<2)console.log('EMBER_LEAGUE_DEBUG',JSON.stringify({tick:s.state.tick,cols:s.state.activeColumns,plans:{A:a.lastPlan,B:b.lastPlan},cards:Object.fromEntries(['A','B'].map(seat=>[seat,Object.values(s.state.players[seat].bank.minor).filter(Boolean).map(id=>{const c=s.state.cards[id];return {id,abilityId:c.abilityId,col:c.column,owner:c.owner};})]))}));
   casts+=A.filter(c=>c.type==='play_ability'&&c.cardId).length+B.filter(c=>c.type==='play_ability'&&c.cardId).length;
   expected+=(a.lastPlan.ability?1:0)+(b.lastPlan.ability?1:0);
   const resolved=closeTick(s,{A,B},req=>req.seat==='A'?a.choose(req,s.state,s.ctx):b.choose(req,s.state,s.ctx));
   assert.deepEqual(resolved.rejected,{A:[],B:[]},'controller must not submit invalid plans');
 }
 assert.ok(casts>0,'the DAO treatment must cast at least one original Card in a natural opening');
 assert.equal(casts,expected,'decision record reports each actual cast');
 const verified=verifyReplay(s.replay);
 assert.equal(verified.ok,true,JSON.stringify(verified));
});
test('control retains original HeuristicBot policy and makes no original casts',()=>{
 const s=mk(4);
 const a=new EmberLeagueBot({seat:'A',seed:40,mode:'control'});
 const b=new EmberLeagueBot({seat:'B',seed:41,mode:'control'});
 let casts=0;
 for(let i=0;i<6&&!s.state.outcome;i++){
   openTick(s);
   const plans={A:a.plan(s.state,s.ctx),B:b.plan(s.state,s.ctx)};
   casts+=Object.values(plans).flat().filter(c=>c.type==='play_ability').length;
   closeTick(s,plans,req=>req.seat==='A'?a.choose(req,s.state,s.ctx):b.choose(req,s.state,s.ctx));
 }
 assert.equal(casts,0);
 assert.equal(verifyReplay(s.replay).ok,true);
});
test('incompatible settings are rejected before the game begins',()=>{
 assert.throws(()=>new EmberLeagueBot({seat:'C',seed:1,mode:'dao'}),/invalid/);
 assert.throws(()=>new EmberLeagueBot({seat:'A',seed:1,mode:'imaginary'}),/invalid/);
});
