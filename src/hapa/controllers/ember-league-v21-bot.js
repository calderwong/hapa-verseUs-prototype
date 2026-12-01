/**
 * EMBER league controller v2.1 — deterministic, bounded decision adapter.
 *
 * A genuine bot opponent, not an LLM or evidence of intelligence beyond the heuristic.
 * It uses only publicly visible state and the game's own plan validator. The control
 * arm is the unchanged HeuristicBot. The treatment arm reserves at most ONE original
 * EMBER Card per Tick, pays with real Burns, and admits only valid follow-up orders.
 * It reports reasons for each changed order without claiming model-generated thinking.
 */
import { HeuristicBot } from './heuristic-bot.js';
import { quotePayment, planPayment, supplyOf } from '../rules/economy.js';
import { validatePlan } from '../rules/match.js';

export const EMBER_OPS = Object.freeze(['vow_aegis_v2','hypothesis_mark','rooted_choice','bank_heat','mentor_drill_v2','charter_boundary','shadow_watch','legacy_transfer']);
const living = (p) => p && p.alive && !p.retired;
const adjacent = (a,b,r=1) => living(b) && a.id !== b.id && a.band === b.band &&
  Math.max(Math.abs(a.region.row-b.region.row),Math.abs(a.region.column-b.region.column)) <= r;
const sortId = (a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const summary = (s,ctx,seat,actor,op,plannedMoves) => {
  const friendly = Object.values(s.parties).filter(p=>p.owner===seat&&adjacent(actor,p)).sort(sortId);
  const hostile = Object.values(s.parties).filter(p=>p.owner!==seat&&adjacent(actor,p,op.range??1)).sort(sortId);
  const busy = plannedMoves.has(actor.id);
  const distance = Math.min(30,...Object.values(s.parties).filter(p=>p.owner!==seat&&living(p))
    .map(p=>Math.max(Math.abs(actor.region.column-p.region.column),Math.abs(actor.region.row-p.region.row))));
  const nextColActive = (()=>{for(let j=1;j<=12;j++)if(ctx.profile.clock.activation[(s.tick+j-1)%ctx.profile.clock.activation.length].includes(actor.region.column))return j;return 99;})();
  switch(op.type) {
    case 'vow_aegis_v2': {
      const pupil=friendly[0];
      const nearPupil=pupil && Object.values(s.parties).some(p=>p.owner!==seat&&living(p)&&
        Math.max(Math.abs(p.region.column-pupil.region.column),Math.abs(p.region.row-pupil.region.row))<=2);
      return nearPupil?96:-1; // defend when real combat is plausible, not as a decorative buff
    }
    case 'hypothesis_mark': {
      const enemy=seat==='A'?'B':'A';
      const available=Object.values(s.players[enemy].bank.minor).filter(Boolean)
        .some(id=>s.cards[id]?.state==='available');
      return op.expected==='supply_loaded'?(available?96:48)
        :op.expected==='ability_announced'?(available?84:32):42;
    }
    case 'rooted_choice': return !busy ? (distance<=3?80:39) : -1;
    case 'bank_heat': {
      // Preserving useful Mana is an option, not a free reward: the cast must still
      // survive real payment and an unspent release can expire normally.
      const carried=Math.max(0,op.amount-op.decay);
      return carried?66+8*carried-3*op.decay:-1;
    }
    case 'mentor_drill_v2': {
      const pupil=friendly[0];
      if(!pupil||supplyOf(actor)<op.supplyUnits*ctx.U)return -1;
      if(busy&&supplyOf(actor)<2*ctx.U)return -1;
      const pupilLow=supplyOf(pupil)<2*ctx.U;
      return pupilLow?86:60; // teach with real Supply, favor a learner who needs it
    }
    case 'charter_boundary': return nextColActive<=op.expiresAfterTicks ? 78 : 15;
    case 'shadow_watch': return hostile.length? (distance<=2?87:62):-1;
    case 'legacy_transfer': return friendly.length&&distance<=3?69:-1;
    default: return -1;
  }
};

export class EmberLeagueV21Bot {
  constructor({ seat, seed, mode='dao', aggression=3 }) {
    if(!['A','B'].includes(seat) || !['dao','control'].includes(mode))throw Error('invalid EMBER league controller settings');
    this.seat=seat;
    this.mode=mode;
    this.id=`ember-league-v21/${seat}/${mode}`;
    this.revision='ember-league/v2.1';
    this.lastCastTick=-100;
    this.lastHeatTick=-100;
    this.usedDaos={};
    this.base=new HeuristicBot({seat,seed,aggression});
    this.lastPlan=null;
  }
  choose(request,state,ctx) { return this.base.choose(request,state,ctx); }
  plan(state,ctx) {
    const seat=this.seat;
    const basic=this.base.plan(state,ctx);
    const moves=new Set(basic.filter(c=>c.type==='set_destination'||c.type==='retreat').map(c=>c.partyId));
    const bank=Object.values(state.players[seat].bank.minor).filter(Boolean)
      .map(id=>state.cards[id]).filter(c=>c?.state==='available').sort(sortId);
    const actors=Object.values(state.parties).filter(p=>p.owner===seat&&living(p)&&state.activeColumns.includes(p.region.column)).sort(sortId);
    const record={seat,tick:state.tick,mode:this.mode,heuristicOrders:basic.length,ability:null,proposalCount:0,eligibleCount:0,displacedOrders:0,reason:null};
    if(this.mode==='control' || !bank.length || !actors.length) {
      record.reason=this.mode==='control'?'unmodified_heuristic':'no_available_card_or_actor';
      this.lastPlan=record;
      return basic;
    }
    const energyFollowup=state.tick===this.lastHeatTick+1 &&
      Object.values(state.players[seat].pool).some(n=>n>0);
    if(state.tick-this.lastCastTick<3 && !energyFollowup){
      record.reason='cooldown_protects_movement_and_supply';
      this.lastPlan=record; return basic;
    }
    const pool=state.players[seat].pool;
    const options=[];
    for(const card of bank){
      const def=ctx.catalog.cards[card.abilityId];
      const op=def?.operations?.[0];
      if(!op || !EMBER_OPS.includes(op.type) || def.timing!=='ordinary_action')continue;
      const cost=def.cost?.mana??{};
      // When banked Energy has just matured, prioritize a real paid follow-up
      // instead of claiming that mere Mana release was useful.
      if(energyFollowup && !Object.keys(cost).length)continue;
      const fuel=bank.filter(b=>b.id!==card.id);
      // Real Mana payment check; cost-burns cannot pay for their own source.
      const quote=quotePayment(pool,cost,fuel);
      if(!quote.payment)continue;
      for(const actor of actors){
        const value=summary(state,ctx,seat,actor,op,moves);
        if(value<0)continue;
        const burns=[...quote.burns];
        // Bank Heat also needs a surplus single-color balance AFTER the Card cost.
        if(op.type==='bank_heat' && !Object.values(quote.payment.remaining).some(n=>n>=op.amount)){
          const spare=fuel.filter(b=>!burns.includes(b.id))
            .sort((a,b)=>Object.values(b.mana).reduce((x,y)=>x+y,0)-Object.values(a.mana).reduce((x,y)=>x+y,0)||sortId(a,b));
          let selected=false;
          for(const b of spare) {
            const pay={...pool};
            for(const id of [...burns,b.id])for(const [color,n] of Object.entries(state.cards[id].mana??{}))pay[color]=(pay[color]??0)+n;
            const paid=planPayment(pay,cost);
            if(paid && Object.values(paid.remaining).some(n=>n>=op.amount)){burns.push(b.id);selected=true;break;}
          }
          if(!selected)continue;
        }
        const cmd={type:'play_ability',cardId:card.id,actorPartyId:actor.id,target:{},burns};
        record.proposalCount++;
        const legal=validatePlan(state,ctx,seat,[cmd]);
        if(!legal.ok)continue;
        record.eligibleCount++;
        const lost = basic.filter(x=>x.cardId===card.id || burns.includes(x.cardId)).length;
        const uses=this.usedDaos[card.color]??0;
        const breadthBonus=Math.max(0,24-6*uses); // bounded, decays after each Dao used
        const coverageBonus=card.color==='blue'?16:card.color==='orange'?18:0;
        const score=value + breadthBonus + coverageBonus - 6*burns.length - 7*lost
          + (actor.mount ? 2:0) - (moves.has(actor.id)&&op.type==='rooted_choice'?100:0);
        options.push({score,card,cmd,op,actor,lost,burns});
      }
    }
    options.sort((a,b)=>b.score-a.score||sortId(a.card,b.card)||sortId(a.actor,b.actor));
    const selected=options[0];
    if(!selected || selected.score<68) {
      record.reason='no_useful_legal_cast';this.lastPlan=record;return basic;
    }
    // The cast is ordered before ordinary movement. Keep only follow-up commands still
    // legal after the ability has consumed source and fuel Cards; no phantom funding.
    const consumed=new Set([selected.card.id,...selected.burns]);
    const out=[selected.cmd];
    for(const cmd of basic) {
      if(cmd.cardId && consumed.has(cmd.cardId)){record.displacedOrders++;continue;}
      if(cmd.burns?.some(id=>consumed.has(id))){record.displacedOrders++;continue;}
      const trial=validatePlan(state,ctx,seat,[...out,cmd]);
      if(trial.ok) out.push(cmd);
      else record.displacedOrders++;
    }
    record.ability={definitionId:selected.card.abilityId,cardId:selected.card.id,dao:selected.card.color,
      operation:selected.op.type,sourceParty:selected.actor.id,score:selected.score,
      burns:selected.burns,heuristicOrdersDisplaced:record.displacedOrders};
    record.reason='legal_original_ember_rite';
    this.lastCastTick=state.tick;
    this.usedDaos[selected.card.color]=(this.usedDaos[selected.card.color]??0)+1;
    if(selected.op.type==='bank_heat')this.lastHeatTick=state.tick;
    this.lastPlan=record;
    return out;
  }
}
