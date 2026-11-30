/**
 * EMBER V2 — independently versioned self-contained Red / Yellow Dao mechanics.
 *
 * Do not change V1 operations, their authored content, or historical replay semantics.
 * Only matches importing `vow_aegis_v2` or `mentor_drill_v2` can reach this state.
 * All actions use deterministic public state, fixed-point integer quantities, and event logs.
 */
import { emit } from './context.js';

export const EMBER_V2_OPERATIONS = Object.freeze(['vow_aegis_v2','mentor_drill_v2']);
const live = p => !!p && p.alive && !p.retired;
const close = (a,b) => live(a)&&live(b)&&a.id!==b.id&&a.band===b.band
  && Math.max(Math.abs(a.region.column-b.region.column),Math.abs(a.region.row-b.region.row))<=1;
const allies = (state, actor) => Object.values(state.parties)
  .filter(p=>p.owner===actor.owner&&close(actor,p)).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
const held = p => (p?.supply??[]).reduce((n,x)=>n+x.units,0);
const v2state = state => state.emberV2??(state.emberV2={aegis:[],burdens:[],training:[],trainingGuards:[]});

/**
 * A cast is not accepted unless the relationship and cost already exist. The
 * selected ally is always the smallest ID valid adjacent party, known publicly.
 */
export function emberV2Error(state, ctx, seat, actor, op) {
  if(!EMBER_V2_OPERATIONS.includes(op?.type))return null;
  const friend=allies(state,actor)[0];
  if(!friend)return 'EMBER V2: requires a living allied party in an adjacent territory at the same height';
  if(op.type==='mentor_drill_v2' && held(actor)<op.supplyUnits*ctx.U)
    return 'EMBER V2: the mentor must already hold the Supply it gives to its learner';
  if(op.type==='vow_aegis_v2' &&
     (state.emberV2?.aegis??[]).some(a=>a.wardPartyId===friend.id&&a.expiresTick>=state.tick))
    return 'EMBER V2: that ally is already covered by a living Aegis';
  return null;
}

/** Only spend as much of the oldest Supply portions as is transferred. */
function moveSupply(state,ctx,events,from,to,units,cardId) {
  let left=units*ctx.U;
  const spent=[];
  for(const portion of from.supply){
    if(left<=0)break;
    const take=Math.min(portion.units,left);
    portion.units-=take;
    spent.push({cardId:portion.cardId,units:take});
    left-=take;
  }
  if(left!==0)throw Error('V2 mentorship Supply changed after the validation boundary');
  from.supply=from.supply.filter(p=>p.units>0);
  to.supply.push({cardId,units:units*ctx.U,suit:'ember-v2-training',column:to.region.column});
  emit(state,events,'ember_v2_training_shared',{cardId,mentor:from.id,pupil:to.id,units,spent});
}

export function resolveEmberV2(state,ctx,events,entry,op) {
  const actor=state.parties[entry.actorPartyId];
  if(!live(actor)) {emit(state,events,'ability_fizzled',{cardId:entry.cardId,reason:'EMBER V2 caster defeated'});return;}
  const error=emberV2Error(state,ctx,entry.seat,actor,op);
  if(error) {emit(state,events,'ability_fizzled',{cardId:entry.cardId,reason:error});return;}
  const d=v2state(state);
  const pupil=allies(state,actor)[0];
  if(op.type==='vow_aegis_v2') {
    const expiresTick=state.tick+op.durationTicks-1;
    d.aegis.push({cardId:entry.cardId,wardPartyId:pupil.id,sourcePartyId:actor.id,
      defense:op.defense,expiresTick});
    d.burdens.push({cardId:entry.cardId,partyId:actor.id,exposure:op.exposure,expiresTick});
    emit(state,events,'ember_v2_aegis_placed',{cardId:entry.cardId,wardPartyId:pupil.id,
      sourcePartyId:actor.id,defense:op.defense,exposure:op.exposure,expiresTick});
  } else if(op.type==='mentor_drill_v2') {
    moveSupply(state,ctx,events,actor,pupil,op.supplyUnits,entry.cardId);
    const maturesAt=state.tick+1;
    d.training.push({cardId:entry.cardId,mentor:actor.id,pupil:pupil.id,
      defense:op.defense,maturesAt});
    emit(state,events,'ember_v2_training_started',{cardId:entry.cardId,mentor:actor.id,
      pupil:pupil.id,defense:op.defense,maturesAt});
  }
}

/** Count boundary: mentor and pupil must *still* cooperate to earn their lesson. */
export function emberV2AfterCount(state,ctx,events) {
  const d=state.emberV2;
  if(!d)return;
  d.aegis=d.aegis.filter(a=>a.expiresTick>=state.tick);
  d.burdens=d.burdens.filter(a=>a.expiresTick>=state.tick);
  d.trainingGuards=d.trainingGuards.filter(a=>a.expiresTick>=state.tick);
  for(const t of d.training.filter(x=>x.maturesAt===state.tick)) {
    const mentor=state.parties[t.mentor],pupil=state.parties[t.pupil];
    if(close(mentor,pupil)){
      d.trainingGuards.push({cardId:t.cardId,partyId:pupil.id,defense:t.defense,expiresTick:state.tick});
      emit(state,events,'ember_v2_training_matured',{cardId:t.cardId,mentor:t.mentor,
        pupil:t.pupil,defense:t.defense});
    } else emit(state,events,'ember_v2_training_failed',{cardId:t.cardId,mentor:t.mentor,
      pupil:t.pupil,reason:'learner moved away or lost the mentor'});
  }
  d.training=d.training.filter(x=>x.maturesAt>state.tick);
}

/**
 * On *real ordinary hits*, partyLayers includes positive protection and the
 * caster's cost of care. The base game's simultaneous snapshots are preserved.
 */
export function emberV2Protection(state,party,channel) {
  if(channel!=='physical'||!state.emberV2)return [];
  const d=state.emberV2,valid=x=>x.expiresTick>=state.tick;
  return [
    ...d.aegis.filter(a=>valid(a)&&a.wardPartyId===party.id).map(a=>({
      id:'F.v2.aegis.'+a.cardId,stage:'add',value:a.defense,source:a.cardId,
      kind:'ember_v2_aegis',scope:'party'})),
    ...d.burdens.filter(b=>valid(b)&&b.partyId===party.id).map(b=>({
      id:'F.v2.burden.'+b.cardId,stage:'add',value:-b.exposure,source:b.cardId,
      kind:'ember_v2_burden',scope:'party'})),
    ...d.trainingGuards.filter(t=>valid(t)&&t.partyId===party.id).map(t=>({
      id:'F.v2.training.'+t.cardId,stage:'add',value:t.defense,source:t.cardId,
      kind:'ember_v2_training_guard',scope:'party'}))
  ];
}

/**
 * Audit observed real mitigation separately. This is an **observed hit-level
 * contribution**, not a saved-life or balance claim. No impact on combat.
 * A line-allocated hit may have more than one recipient; the record notes each
 * resulting assignment and therefore is not a distinct attack count.
 */
export function emberV2AuditHits(state,ctx,events,records) {
  for(const record of records) {
    for(const source of record.protectionSources??[]) {
      if(!['ember_v2_aegis','ember_v2_training_guard'].includes(source.kind)||source.amount<=0)continue;
      const without=Math.max(0,record.protection-source.amount);
      const ratio=record.ratio??[1,1];
      const unprotected=Math.max(0,Math.floor((record.power*ctx.U*ratio[0]-without*ctx.U*ratio[1])/ratio[1]));
      const protectedHit=Math.max(0,Math.floor((record.power*ctx.U*ratio[0]-record.protection*ctx.U*ratio[1])/ratio[1]));
      const prevented=Math.max(0,unprotected-protectedHit);
      if(!prevented)continue;
      emit(state,events,'ember_v2_hit_mitigated',{
        cardId:source.source,kind:source.kind,recipientId:record.recipient,
        originalSource:record.source,channel:record.channel,prevented,
        label:'hit-assignment protection contribution; not a unique hit count'});
    }
  }
}
