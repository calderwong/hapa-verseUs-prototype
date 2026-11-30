#!/usr/bin/env node
/**
 * EMBER League 01: reproducible heuristic AI-vs-AI pre-registered pilot.
 * Controlled seeds, two seat orientations, four preset pairings, treatment
 * (EMBER-aware) and control (legacy heuristics) with the SAME native card bundles.
 *
 * Usage:
 *   npm run league:ember -- --seeds 3,5 --ticks 80 --out .data/ember-league/01
 *   npm run league:ember -- --seeds 3 --ticks 12 --out /tmp/ember-probe
 *
 * This is NOT a Harness/LLM match. Never infer causal card balance or mint eligibility
 * from completion, cast count, or a model description. Replay verification is mandatory.
 */
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { profileById } from '../../fixtures/hapa/profiles.js';
import { loadBundle } from '../../src/hapa/adapters/content.js';
import { EmberLeagueBot } from '../../src/hapa/controllers/ember-league-bot.js';
import { fingerprint } from '../../src/hapa/rules/encoding.js';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const flag=(key,fallback)=>{const i=process.argv.indexOf('--'+key);return i>=0?process.argv[i+1]:fallback;};
const seeds=flag('seeds','3,5').split(',').map(Number);
const ticks=Number(flag('ticks','80'));
const out=resolve(flag('out',join(repo,'.data/ember-league/pilot-01')));
const arms=flag('arms','dao,control').split(',');
const saveReplays=flag('replays','yes')!=='no';
if(!seeds.length || seeds.some(x=>!Number.isSafeInteger(x)||x<=0)||new Set(seeds).size!==seeds.length)throw Error('Seeds must be distinct positive integers');
if(!Number.isSafeInteger(ticks)||ticks<1||ticks>240)throw Error('Ticks must be integers 1..240');
if(arms.some(x=>!['dao','control'].includes(x))||!arms.length)throw Error('Arms must be dao,control');
mkdirSync(out,{recursive:true});
const get=path=>JSON.parse(readFileSync(join(repo,path),'utf8'));
const content=get('fixtures/hapa/ember-original-complete.verseus-bundle.json');
const presets=get('fixtures/hapa/ember-original-complete-setups.json');
const imported=loadBundle(content,CATALOG);
if(!imported.ok||imported.received.length!==156)throw Error('EMBER full native content import failed: '+imported.errors?.join(', '));
const catalog=imported.catalog,profile=profileById('hapa_open_10x9_v3_07');
const maps={rainbow:presets.setups.filter(x=>x.deck==='rainbow'),ember:presets.setups.filter(x=>x.deck==='ember')};
if(maps.rainbow.length!==2||maps.ember.length!==2)throw Error('Expected 2 original presets per deck');
const combos=[
 [maps.rainbow[0],maps.ember[0]],[maps.rainbow[1],maps.ember[1]],
 [maps.rainbow[0],maps.ember[1]],[maps.rainbow[1],maps.ember[0]]
];
const creator='hapa:ember';
function sum(map,key,amt=1){map[key]=(map[key]??0)+amt;}
const blank=()=>({minted:0,loaded:0,burned:0,burnedForPayment:0,casts:0,rejected:0,awakened:0,triggered:0,fizzled:0,supplyGranted:0});
const benefit={
 vow_intercept:e=>e.type==='ember_vow_intercepted',
 hypothesis_mark:e=>e.type==='ember_hypothesis_scored'&&e.hit===true,
 rooted_choice:e=>e.type==='ember_root_rewarded',
 bank_heat:e=>e.type==='ember_heat_released',
 mentor_link:e=>e.type==='ember_mentor_echoed',
 charter_boundary:e=>e.type==='ember_charter_harvested',
 shadow_watch:e=>e.type==='ember_shadow_scored'&&e.moved===true,
 legacy_transfer:e=>e.type==='ember_legacy_transferred'
};
const eventToOp={
 ember_vow_intercepted:'vow_intercept',ember_hypothesis_scored:'hypothesis_mark',
 ember_root_rewarded:'rooted_choice',ember_heat_released:'bank_heat',
 ember_mentor_echoed:'mentor_link',ember_charter_harvested:'charter_boundary',
 ember_shadow_scored:'shadow_watch',ember_legacy_transferred:'legacy_transfer'
};
function attribution(state,e){
 const c=e.cardId&&state.cards[e.cardId];
 if(c?.owner)return {seat:c.owner,definition:state.cards[e.cardId]?.abilityId??null};
 const p=e.partyId&&state.parties[e.partyId];
 return {seat:e.seat??p?.owner??null,definition:null};
}
function summarizeMatch(session,diagnostics,meta,verify,hitBudget) {
 const state=session.state;
 const buckets={A:{},B:{}},operations={A:{},B:{}},major={A:{},B:{}};
 const eventCounts={},deckSeats={A:meta.A.deck,B:meta.B.deck};
 const totals={A:blank(),B:blank()};
 const getDef=(id)=>state.cards[id]?.abilityId??null;
 const getBucket=(seat,id)=>{if(!seat||!id)return null;const b=buckets[seat];return b[id]??(b[id]=blank());};
 for(const e of session.events){
   sum(eventCounts,e.type);
   const {seat,definition}=attribution(state,e);
   const d=definition?catalog.cards[definition]:null;
   const bucket=getBucket(seat,definition);
   const update=(field,amount=1)=>{if(bucket)bucket[field]+=amount;if(seat)totals[seat][field]+=amount;};
   if(e.type==='card_minted') update('minted');
   else if(e.type==='supply_loaded')update('loaded');
   else if(e.type==='card_burned') {update('burned');if(e.cause==='payment')update('burnedForPayment');}
   else if(e.type==='ability_announced') {update('casts');if(d?.operations?.[0])sum(operations[seat],d.operations[0].type);}
   else if(e.type==='ability_fizzled')update('fizzled');
   else if(e.type==='ember_major_awakened'){update('awakened');sum(major[seat],e.tarotIndex);}
   else if(e.type==='ember_supply_granted')update('supplyGranted',e.amount??0);
   const op=eventToOp[e.type];
   if(op && benefit[op]?.(e)){update('triggered');sum(operations[seat],'trigger:'+op);}
 }
 for(const seat of ['A','B']) for(const rej of diagnostics.filter(x=>x.seat===seat&&x.rejected?.length)) {
   for(const item of rej.rejected){totals[seat].rejected++;const cmd=rej.plans[seat]?.[item.index];if(cmd?.cardId){const b=getBucket(seat,getDef(cmd.cardId));if(b)b.rejected++;}}
 }
 const outcome=state.outcome??{result:'unfinished',reason:'tick_budget',tick:state.tick};
 return {id:meta.id,seed:meta.seed,arm:meta.arm,combo:meta.combo,orientation:meta.orientation,
   seats:deckSeats,presets:{A:meta.A.id,B:meta.B.id},winner:outcome.result==='win'?deckSeats[outcome.winner]:null,
   winningSeat:outcome.result==='win'?outcome.winner:null,outcome:outcome.result,ticks:state.tick,
   unfinished:!state.outcome,atTickBudget:hitBudget,replayVerified:verify.ok,replayError:verify.ok?null:verify.reason,
   catalogFingerprint:session.manifest.catalogFingerprint,profileFingerprint:session.manifest.profileFingerprint,
   totals,operations,major,events:eventCounts,perCard:buckets,
   proposed:diagnostics.reduce((a,d)=>a+d.proposalCount,0),
   legalChoices:diagnostics.reduce((a,d)=>a+d.eligibleCount,0),
   displacedOrders:diagnostics.reduce((a,d)=>a+d.displacedOrders,0),
   actualAiCastDecisions:diagnostics.filter(x=>x.ability).length
 };
}
const jobs=[];
for(const [i,[rainbow,ember]] of combos.entries())for(const seed of seeds)for(const orientation of [0,1])for(const arm of arms){
 const A=orientation?ember:rainbow,B=orientation?rainbow:ember;
 jobs.push({id:`pair${i+1}-s${seed}-o${orientation}-${arm}`,combo:i+1,seed,orientation,arm,A,B});
}
const results=[];
const traceFile=join(out,'decisions.ndjson');
const decisionLines=[];
for(const job of jobs) {
 const decks={A:{bindings:{...job.A.bindings},majors:{...job.A.majors}},B:{bindings:{...job.B.bindings},majors:{...job.B.majors}}};
 const controllers={A:{type:'heuristic-ai',revision:'ember-league/v1',mode:job.arm,deck:job.A.deck},
    B:{type:'heuristic-ai',revision:'ember-league/v1',mode:job.arm,deck:job.B.deck}};
 const session=createSession({matchId:job.id,profile,catalog,decks,seed:job.seed,controllers});
 const bots={A:new EmberLeagueBot({seat:'A',seed:job.seed*100+1,mode:job.arm}),
             B:new EmberLeagueBot({seat:'B',seed:job.seed*100+2,mode:job.arm})};
 const diag=[];
 while(!session.state.outcome&&session.state.tick<ticks) {
   openTick(session);
   const plans={A:bots.A.plan(session.state,session.ctx),B:bots.B.plan(session.state,session.ctx)};
   const facts={A:{...bots.A.lastPlan},B:{...bots.B.lastPlan}};
   const closed=closeTick(session,plans,req=>bots[req.seat].choose(req,session.state,session.ctx));
   for(const seat of ['A','B']) {
      const d={...facts[seat],matchId:job.id,seat,plans:{[seat]:plans[seat]},rejected:closed.rejected[seat]};
      diag.push(d);
      if(job.arm==='dao')decisionLines.push(JSON.stringify(d));
   }
 }
 const hitBudget=!session.state.outcome;
 if(hitBudget)session.state.unfinished={reason:'tick_budget',tickBudget:ticks,tick:session.state.tick};
 session.replay.outcome=session.state.outcome??{result:'unfinished',reason:'tick_budget',tick:session.state.tick};
 session.replay.finalFingerprint=fingerprint(session.state);
 const verified=verifyReplay(session.replay);
 const item=summarizeMatch(session,diag,job,verified,hitBudget);
 results.push(item);
 if(saveReplays) {
   const folder=join(out,'replays');mkdirSync(folder,{recursive:true});
   writeFileSync(join(folder,job.id+'.json'),JSON.stringify(session.replay));
 }
 process.stderr.write(`${job.id}: ${item.outcome} ${item.winner??''} @${item.ticks} replay=${verified.ok}\n`);
}
writeFileSync(traceFile,decisionLines.join('\n')+'\n');
const overall={total:results.length,verified:0,finished:0,unfinished:0,wins:{rainbow:0,ember:0},draws:0,
  outcomesByArm:{},winsBySeat:{A:0,B:0},casts:{},triggers:{},cards:{},majorAwakenings:{},resource:{},zeroActivity:[]};
const byArm={};
for(const r of results){
 if(r.replayVerified)overall.verified++;
 if(r.unfinished)overall.unfinished++;else overall.finished++;
 if(r.winner)overall.wins[r.winner]++;
 if(r.winningSeat)overall.winsBySeat[r.winningSeat]++;
 if(r.outcome==='draw')overall.draws++;
 const arm=byArm[r.arm]??(byArm[r.arm]={games:0,wins:{rainbow:0,ember:0},unfinished:0,
   casts:{},triggers:{},majorAwakenings:{},resource:{},replayVerified:0,displacedOrders:0,actualAiCastDecisions:0});
 arm.games++;if(r.winner)arm.wins[r.winner]++;if(r.unfinished)arm.unfinished++;
 if(r.replayVerified)arm.replayVerified++;arm.displacedOrders+=r.displacedOrders;arm.actualAiCastDecisions+=r.actualAiCastDecisions;
 for(const seat of ['A','B']){
   const deck=r.seats[seat];
   for(const [op,count] of Object.entries(r.operations[seat])){
     sum(arm[op.startsWith('trigger:')?'triggers':'casts'],op.replace('trigger:',''),count);
     sum(overall[op.startsWith('trigger:')?'triggers':'casts'],op.replace('trigger:',''),count);
   }
   for(const [id,n] of Object.entries(r.perCard[seat])) {
     const x=overall.cards[id]??(overall.cards[id]={...blank(),deck:catalog.cards[id].tarot.deck,
       dao:catalog.cards[id].color,operation:catalog.cards[id].operations[0].type});
     for(const metric of Object.keys(blank()))x[metric]+=n[metric];
   }
   for(const [index,n] of Object.entries(r.major[seat])) {
     sum(arm.majorAwakenings,deck+':'+index,n);
     sum(overall.majorAwakenings,deck+':'+index,n);
   }
   const resource=arm.resource[deck]??(arm.resource[deck]={...blank()});
   for(const k of Object.keys(blank()))resource[k]+=r.totals[seat][k];
 }
}
for(const [id,x] of Object.entries(overall.cards))if(x.minted>0&&!x.casts&&!x.awakened)
  overall.zeroActivity.push({id,op:x.operation,dao:x.dao,minted:x.minted,loaded:x.loaded,burned:x.burned});
overall.zeroActivity.sort((a,b)=>b.minted-a.minted||a.id.localeCompare(b.id));
const series=[];
for(const r of results){series.push({id:r.id,seed:r.seed,arm:r.arm,combo:r.combo,orientation:r.orientation,
  rainbowSeat:r.seats.A==='rainbow'?'A':'B',outcome:r.outcome,winner:r.winner,
  ticks:r.ticks,verified:r.replayVerified,casts:r.actualAiCastDecisions,displaced:r.displacedOrders,
  awakened:Object.values(r.totals).reduce((n,t)=>n+t.awakened,0)});}
const report={schema:'hapa-ember-league-report/1',kind:'heuristic-ai-vs-heuristic-ai',truthBoundary:
  'Replay-verified rules simulations, NOT LLM strategy, human play, balanced competitive ratings or mint authorization.',
  registration:'tools/hapa/experiments/ember-league-01.md',source:process.env.GITHUB_SHA??null,
  controls:{profile:'hapa_open_10x9_v3_07',sameNativeBundle:true,contentBundleHash:content.bundleHash,
    catalogFingerprint:fingerprint(catalog),seeds,tickBudget:ticks,arms,
    setupPairings:combos.map(([a,b],i)=>({number:i+1,rainbow:a.id,ember:b.id})),
    controller:'EmberLeagueBot/v1 vs its unchanged HeuristicBot control; two mirrored seat orientations'},
  overall:{...overall,zeroActivity:overall.zeroActivity.slice(0,30)},
  byArm,series,perMatch:results};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const compact={source:report.source,seedCount:seeds.length,gameCount:overall.total,verified:overall.verified,
  finished:overall.finished,unfinished:overall.unfinished,
  byArm:Object.fromEntries(Object.entries(byArm).map(([k,v])=>[k,{games:v.games,wins:v.wins,
    unfinished:v.unfinished,casts:v.casts,triggers:v.triggers,majors:Object.values(v.majorAwakenings).reduce((x,y)=>x+y,0),
    resource:v.resource,displaced:v.displacedOrders,castDecisions:v.actualAiCastDecisions}])),
  winsBySeat:overall.winsBySeat,topDormant:overall.zeroActivity.slice(0,10),
  allReplaysVerified:overall.verified===overall.total};
writeFileSync(join(out,'summary.json'),JSON.stringify(compact,null,2)+'\n');
console.log('EMBER_LEAGUE_SUMMARY_JSON='+JSON.stringify(compact));
console.log('Report: '+join(out,'report.json'));
if(overall.verified!==overall.total)throw Error('At least one match replay failed deterministic verification');
if(arms.includes('dao')&&!(byArm.dao?.actualAiCastDecisions>0))throw Error('Treatment agent cast no EMBER cards: policy is uninformative');
