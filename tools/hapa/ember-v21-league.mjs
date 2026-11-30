#!/usr/bin/env node
/**
 * EMBER League 03: PRE-REGISTERED POLICY HOLDOUT. 32 native V2-only engine games:
 * 4 preset pairings × seeds 13,17 × mirrored seats × V2/V2.1 policy arms.
 * No AI language model, reward minting, hidden inference, or new match rules.
 * Both arms use IDENTICAL immutable V2 cards and starter Major locations.
 */
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { profileById } from '../../fixtures/hapa/profiles.js';
import { loadBundle } from '../../src/hapa/adapters/content.js';
import { EmberLeagueV2Bot as EmberLeagueBot } from '../../src/hapa/controllers/ember-league-v2-bot.js';
import { EmberLeagueV21Bot as EmberLeagueV2Bot } from '../../src/hapa/controllers/ember-league-v21-bot.js';
import { fingerprint } from '../../src/hapa/rules/encoding.js';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const flag=(name,def)=>{const i=process.argv.indexOf('--'+name);return i>=0?process.argv[i+1]:def;};
const seeds=flag('seeds','13,17').split(',').map(Number);
const ticks=Number(flag('ticks','72'));
const dest=resolve(flag('out',join(repo,'.data/ember-league/03')));
if(seeds.length!==2||seeds.some(x=>!Number.isSafeInteger(x)||x<=0)||seeds[0]===seeds[1])throw Error('Need two distinct positive holdout seeds');
if(!Number.isSafeInteger(ticks)||ticks<1||ticks>240)throw Error('Tick budget must be 1..240');
mkdirSync(dest,{recursive:true});mkdirSync(join(dest,'replays'),{recursive:true});
const file=path=>JSON.parse(readFileSync(join(repo,path),'utf8'));
const profile=profileById('hapa_open_10x9_v3_07');
const setups={v2:file('fixtures/hapa/ember-v2-complete-setups.json').setups,
  v21:file('fixtures/hapa/ember-v2-complete-setups.json').setups};
const sources={v2:file('fixtures/hapa/ember-v2-complete.verseus-bundle.json'),
  v21:file('fixtures/hapa/ember-v2-complete.verseus-bundle.json')};
const catalogs={};
for(const version of ['v2','v21']){
  const result=loadBundle(sources[version],CATALOG);
  if(!result.ok||result.received.length!==156)throw Error(version+' content rejected '+JSON.stringify(result.errors));
  catalogs[version]=result.catalog;
}
const byDeck=(version,deck)=>setups[version].filter(x=>x.deck===deck);
for(const version of ['v2','v21'])if(byDeck(version,'rainbow').length!==2||byDeck(version,'ember').length!==2)throw Error('Preset count mismatch');
const compare=[];
const explain=[];
const count=(t,k,n=1)=>(t[k]=(t[k]??0)+n);
const favorable={
  ember_vow_intercepted:'red_v1_intercepts',
  ember_mentor_echoed:'yellow_v1_echoes',
  ember_v2_aegis_placed:'red_v2_aegis_cast',
  ember_v2_hit_mitigated:'red_v2_hit_mitigated',
  ember_v2_training_shared:'yellow_v2_supply_transfer',
  ember_v2_training_matured:'yellow_v2_cohesion_matured',
  ember_v2_training_failed:'yellow_v2_cohesion_failed',
  ember_hypothesis_scored:'blue_hypotheses_scored',
  ember_root_rewarded:'green_rooted_guard',
  ember_heat_released:'orange_heat_released',
  ember_charter_harvested:'purple_charter_harvested',
  ember_shadow_scored:'black_watch_scored',
  ember_legacy_transferred:'white_legacy_transferred'
};
const keyCard=(state,id)=>state.cards[id]?.abilityId??null;
function inspect(s,meta,plans,rejected,policyTrace){
  const stats={A:{casts:0,supplyLoaded:0,cardBurned:0,manaPaid:0,majorAwaken:0,uniqueMajors:new Set(),
    resourcesTransferred:0,mitigationUnits:0,byOp:{},favorable:{},byDao:{},byCard:{}},
    B:{casts:0,supplyLoaded:0,cardBurned:0,manaPaid:0,majorAwaken:0,uniqueMajors:new Set(),
    resourcesTransferred:0,mitigationUnits:0,byOp:{},favorable:{},byDao:{},byCard:{}}};
  const events={};
  const current=s.state;
  for(const e of s.events) {
    count(events,e.type);
    let seat=e.seat??(e.cardId?current.cards[e.cardId]?.owner:null)??(e.partyId?current.parties[e.partyId]?.owner:null);
    if(!seat&&e.pupil)seat=current.parties[e.pupil]?.owner;
    if(!seat&&e.recipientId)seat=current.members[e.recipientId]?.owner;
    if(!seat)continue;
    const b=stats[seat];
    const definition=e.cardId?keyCard(current,e.cardId):null;
    const def=definition?catalogs[meta.version].cards[definition]:null;
    if(e.type==='ability_announced') {
      b.casts++;count(b.byOp,def?.operations?.[0]?.type??'unknown');
      count(b.byDao,def?.color??'unknown');
      count(b.byCard,definition??'unknown');
    }
    if(e.type==='supply_loaded')b.supplyLoaded++;
    if(e.type==='card_burned')b.cardBurned++;
    if(e.type==='mana_paid')b.manaPaid++;
    if(e.type==='ember_major_awakened'){b.majorAwaken++;b.uniqueMajors.add(e.cardId);}
    if(e.type==='ember_v2_training_shared')b.resourcesTransferred+=e.units??0;
    if(e.type==='ember_v2_hit_mitigated')b.mitigationUnits+=(e.prevented??0)/s.ctx.U;
    if(favorable[e.type] && (e.type!=='ember_hypothesis_scored'||e.hit)&&
      (e.type!=='ember_shadow_scored'||e.moved))count(b.favorable,favorable[e.type]);
  }
  for(const seat of ['A','B'])stats[seat].uniqueMajors=[...stats[seat].uniqueMajors];
  return {stats,events};
}
for(const [pair,choices] of [
  [1,[0,0]],[2,[1,1]],[3,[0,1]],[4,[1,0]]
]){
 for(const seed of seeds)for(const orientation of [0,1])for(const version of ['v2','v21']){
  const R=byDeck(version,'rainbow')[choices[0]],E=byDeck(version,'ember')[choices[1]];
  const seats=orientation?{A:E,B:R}:{A:R,B:E};
  const id=`ember02-p${pair}-s${seed}-o${orientation}-${version}`;
  const decks={A:{bindings:{...seats.A.bindings},majors:{...seats.A.majors}},
    B:{bindings:{...seats.B.bindings},majors:{...seats.B.majors}}};
  const Bot=version==='v2'?EmberLeagueBot:EmberLeagueV2Bot;
  const controllers={A:{type:'heuristic-ai',revision:version==='v2'?'ember-league/v2':'ember-league/v2.1',deck:seats.A.deck},
    B:{type:'heuristic-ai',revision:version==='v2'?'ember-league/v2':'ember-league/v2.1',deck:seats.B.deck}};
  const s=createSession({matchId:id,profile,catalog:catalogs[version],decks,seed,controllers});
  const bots={A:new Bot({seat:'A',seed:seed*100+1,mode:'dao'}),B:new Bot({seat:'B',seed:seed*100+2,mode:'dao'})};
  const policyTrace=[];
  let rejectedTotal=0,displaced=0,actualCasts=0;
  while(!s.state.outcome&&s.state.tick<ticks){
    openTick(s);
    const cmds={A:bots.A.plan(s.state,s.ctx),B:bots.B.plan(s.state,s.ctx)};
    const reasons={A:{...bots.A.lastPlan},B:{...bots.B.lastPlan}};
    const response=closeTick(s,cmds,r=>bots[r.seat].choose(r,s.state,s.ctx));
    for(const seat of ['A','B']){
      const rejected=response.rejected[seat]??[];
      rejectedTotal+=rejected.length;
      displaced+=reasons[seat]?.displacedOrders??0;
      actualCasts+=reasons[seat]?.ability?1:0;
      const note={matchId:id,seat,tick:s.state.tick,policy:version,reason:reasons[seat]?.reason,
        proposalCount:reasons[seat]?.proposalCount,eligibleCount:reasons[seat]?.eligibleCount,
        selectedAbility:reasons[seat]?.ability??null,displaced:reasons[seat]?.displacedOrders??0,
        rejected};
      if(reasons[seat]?.ability)explain.push(JSON.stringify(note));
      policyTrace.push(note);
    }
  }
  const state=s.state,outcome=state.outcome??{result:'unfinished',reason:'tick_budget',tick:state.tick};
  s.replay.outcome=outcome;s.replay.finalFingerprint=fingerprint(state);
  const check=verifyReplay(s.replay);
  if(!check.ok)throw Error('Replay not reproducible '+id+' '+JSON.stringify(check));
  writeFileSync(join(dest,'replays',id+'.json'),JSON.stringify(s.replay));
  const {stats,events}=inspect(s,{version},null,null,policyTrace);
  compare.push({id,pair,seed,orientation,version,seats:{A:seats.A.deck,B:seats.B.deck},
    presets:{A:seats.A.id,B:seats.B.id},
    outcome:outcome.result,winner:outcome.result==='win'?outcome.winner:null,
    winningDeck:outcome.result==='win'?seats[outcome.winner].deck:null,
    finished:!!state.outcome,ticks:state.tick,rejectedTotal,displaced,actualCasts,
    profileFingerprint:s.manifest.profileFingerprint,catalogFingerprint:s.manifest.catalogFingerprint,
    finalFingerprint:s.replay.finalFingerprint,replayVerified:check.ok,
    stats,events});
  process.stderr.write(id+': '+outcome.result+' '+(outcome.winner??'')+' @'+state.tick+
    ' casts='+actualCasts+' displaced='+displaced+' replay='+check.ok+'\n');
 }
}
writeFileSync(join(dest,'decisions.ndjson'),explain.join('\n')+'\n');
const aggregate={};
for(const v of ['v2','v21']){
 const matches=compare.filter(x=>x.version===v);
 const stats={games:matches.length,verified:matches.filter(x=>x.replayVerified).length,
   finished:matches.filter(x=>x.finished).length,unfinished:matches.filter(x=>!x.finished).length,
   wins:{rainbow:0,ember:0},winBySeat:{A:0,B:0},casts:0,displaced:0,rejected:0,
   events:{},operations:{},dao:{},favorable:{},majorAwakened:{rainbow:0,ember:0},
   uniqueMajorIds:{rainbow:new Set(),ember:new Set()},supplyLoaded:0,manaPaid:0,
   transferUnits:0,mitigationUnits:0,meanObservedTicks:0};
 for(const x of matches) {
  if(x.winningDeck)count(stats.wins,x.winningDeck);
  if(x.winner)count(stats.winBySeat,x.winner);
  stats.casts+=x.actualCasts;stats.displaced+=x.displaced;stats.rejected+=x.rejectedTotal;
  stats.meanObservedTicks+=x.ticks;
  for(const [k,n] of Object.entries(x.events))count(stats.events,k,n);
  for(const seat of ['A','B']){
    const b=x.stats[seat],deck=x.seats[seat];
    for(const [k,n] of Object.entries(b.byOp))count(stats.operations,k,n);
    for(const [k,n] of Object.entries(b.byDao))count(stats.dao,k,n);
    for(const [k,n] of Object.entries(b.favorable))count(stats.favorable,k,n);
    stats.majorAwakened[deck]+=b.majorAwaken;
    for(const m of b.uniqueMajors)stats.uniqueMajorIds[deck].add(m);
    stats.supplyLoaded+=b.supplyLoaded;stats.manaPaid+=b.manaPaid;
    stats.transferUnits+=b.resourcesTransferred;stats.mitigationUnits+=b.mitigationUnits;
  }
 }
 stats.meanObservedTicks=+(stats.meanObservedTicks/matches.length).toFixed(2);
 stats.uniqueMajorIds=Object.fromEntries(Object.entries(stats.uniqueMajorIds).map(([k,x])=>[k,[...x].sort()]));
 aggregate[v]=stats;
}
const report={schema:'hapa-ember-policy-holdout/1',title:'EMBER League 03 — V2 vs V2.1 policy with identical V2 cards',
  truthBoundary:'Native deterministic heuristic simulations; not LLM reasoning, balance ratings or economic mint authority.',
  registration:'tools/hapa/experiments/ember-v21-policy-coverage.md',sourceSha:process.env.GITHUB_SHA??null,
  seeds,tickBudget:ticks,profile:profile.id,
  bundles:{v2:sources.v2.bundleHash,v21:sources.v21.bundleHash},
  sourceCatalogFingerprints:{v2:fingerprint(catalogs.v2),v21:fingerprint(catalogs.v21)},
  arms:{v2:'V2 original Cards and preset locations with original EmberLeagueV2Bot policy',
    v21:'Identical V2 Cards and preset locations with EmberLeagueV21Bot policy-only selection change'},
  aggregate,perMatch:compare};
writeFileSync(join(dest,'report.json'),JSON.stringify(report,null,2)+'\n');
const summary={source:report.sourceSha,matchCount:compare.length,replayVerified:compare.filter(x=>x.replayVerified).length,
  v2:aggregate.v2,v21:aggregate.v21,bundles:report.bundles};
writeFileSync(join(dest,'summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log('EMBER_V21_POLICY_JSON='+JSON.stringify(summary));
console.log('Evidence: '+dest);
if(compare.length!==32||compare.some(x=>!x.replayVerified||x.rejectedTotal))
 throw Error('Experiment invalid: missing matches, replay failure or illegal order');
if(aggregate.v21.casts<1)throw Error('V2.1 policy never cast a Card');
