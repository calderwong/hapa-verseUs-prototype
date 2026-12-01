import {RoleModelDecider,ROLE_MODEL_CONTROLLER_REVISION} from './role-model-decider.js';
import {HeuristicBot} from './heuristic-bot.js';
import {stateFingerprint,other} from '../rules/state.js';

class CoachDecider extends RoleModelDecider {
 constructor(o){super({...o,knowledgeRole:'coach'});this.privateNote='';}
 _view(state,ctx){return {...super._view(state,ctx),coaching_only:{purpose:'Suggest a plan to the human; never submit it. Public board and hands remain public.',private_planning_note:this.privateNote}};}
 dispose(){this.privateNote='';super.dispose();this.receipts.length=0;}
}
// One optional local coaching session. Notes/advice are volatile and are never
// copied to replay, browser storage, post-match evidence or the opponent controller.
export class RoleCoach {
 constructor({app,seat,onChange=()=>{},Decider=RoleModelDecider,Coach=CoachDecider}){
  this.app=app;this.session=app.session;this.epoch=app.generation;this.seat=seat;this.onChange=onChange;this.Decider=Decider;this.note='';this.advice=null;this.busy=false;this.state='ready';this.error=null;
  this.coach=new Coach({seat,avatarId:'red-reaper',identityRevision:'pending',onRoleStatus:()=>this.onChange()});this.bot=new HeuristicBot({seat,seed:1});
 }
 current(){return this.app.session===this.session&&this.app.generation===this.epoch&&!this.app.state.outcome&&!this.app.onlineMatch;}
 async ask(){
  if(this.busy||this.coach.disposed||!this.current())return;
  if(this.note.length>2000)throw Error('Coaching note exceeds its bound.');
  this.busy=true;this.error=null;this.state='thinking';this.advice=null;this.coach.privateNote=this.note;const fingerprint=stateFingerprint(this.app.state),tick=this.app.state.tick;this.onChange();
  try{const out=await this.coach.plan(this.app,this.bot);if(!this.current()||this.coach.disposed||stateFingerprint(this.app.state)!==fingerprint){this.state='stale';return;}
   // Validation of a suggestion is not admission of a move to the human plan.
   if(out.receipt){out.receipt.admitted=false;out.receipt.advice_only=true;}
   if(out.source!=='model'){this.state='unavailable';this.error=out.receipt?.error??'No model suggestion was returned.';return;}
   this.advice={commands:out.commands,remark:out.receipt?.proposal?.remark??'',tick,fingerprint};this.state='suggested';
  }catch(e){this.state='unavailable';this.error=String(e.message).slice(0,160);}finally{this.busy=false;this.onChange();}
 }
 async opponent(){
  if(this.busy||!this.current()||this.state==='opponent')return false;
  const app=this.app,seat=other(this.seat);if(app.deciders?.[seat])throw Error('An opponent controller already owns this seat.');
  this.busy=true;this.state='switching';this.note='';this.advice=null;this.coach.dispose();this.onChange();let next;
  try{
   const closed=await this.coach.closeRole(true);if(this.coach.scope&&!closed)throw Error('Coaching closure is unconfirmed; opponent role was not opened.');
   if(!this.current())return false;
   next=new this.Decider({seat,avatarId:'red-reaper',identityRevision:'pending',onRoleStatus:()=>this.onChange()});
   if(!await next.ensure(app)||!this.current()){next.dispose();throw Error('The fresh opponent role is unavailable.');}
   app.deciders[seat]=next;this.state='opponent';
   // This Tick's already published bot plan remains its original heuristic plan.
   // _beginTick invokes the new controller only for subsequent Ticks.
   if(app.table?.opponent?.controller)Object.assign(app.table.opponent.controller,{kind:'model-assisted',revision:ROLE_MODEL_CONTROLLER_REVISION,label:'a local model from the next Tick, with heuristic fallback; prior coaching is closed'});
   return true;
  }catch(e){next?.dispose();this.error=String(e.message).slice(0,160);this.state='held';return false;}finally{this.busy=false;this.onChange();}
 }
 dispose(){this.note='';this.advice=null;this.coach.dispose();}
}
export function coachPanel(client,h,describe){
 if(!client||!client.current())return null;
 const text=client.busy?(client.state==='switching'?'Closing coaching and preparing a fresh opponent view…':'Red is considering a suggestion locally…'):client.state==='opponent'?(client.app.deciders?.[other(client.seat)]?.disposed?'Coaching is closed. The heuristic bot controls the remaining moves.':'Coaching is closed. Red uses fresh opponent memory from the next Tick.'):client.error??'Ask for a suggestion. You still choose and submit every move.';
 const advice=client.advice?.fingerprint===stateFingerprint(client.app.state)?client.advice:null;
 return h('details',{open:client.expanded,ontoggle:e=>{if(e.currentTarget.isConnected)client.expanded=e.currentTarget.open;}},h('summary',{},'Red’s coaching and role'),h('section',{'aria-label':'Red coaching'},
  h('p',{role:'status'},text),h('p',{class:'small'},'Hands and submitted plans are public in this game. Your optional planning note is coaching-only and is cleared when Red changes role.'),
  client.state!=='opponent'&&!client.coach.disposed?h('label',{},'Private coaching note',h('textarea',{'aria-label':'Private coaching note',maxlength:2000,disabled:client.busy,oninput:e=>{client.note=e.target.value;}},client.note)):null,
  !client.coach.disposed?h('button',{disabled:client.busy,onclick:()=>client.ask()},'Ask Red for a suggestion'):null,
  advice?h('div',{},h('p',{},`Suggestion for Tick ${advice.tick}; no orders applied.`),h('p',{},advice.remark),h('ul',{},...advice.commands.map(c=>h('li',{},describe(c))))):null,
  client.state!=='opponent'?h('button',{disabled:client.busy,onclick:()=>client.opponent()},'Switch Red to opponent next Tick'):null,
  !client.coach.disposed?h('button',{onclick:()=>{client.dispose();client.state='closed';client.onChange();}},'Stop coaching'):null));
}
