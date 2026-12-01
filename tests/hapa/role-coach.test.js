import test from 'node:test';import assert from 'node:assert/strict';
import {createSession,openTick} from '../../src/hapa/rules/session.js';import {profileById,DEFAULT_PROFILE_ID} from '../../fixtures/hapa/profiles.js';import {CATALOG} from '../../fixtures/hapa/content.js';
import {RoleCoach} from '../../src/hapa/controllers/role-coach.js';import {HeuristicBot} from '../../src/hapa/controllers/heuristic-bot.js';
function fixture(t,{closeFails=false,holdDecision=false}={}){
 const session=createSession({matchId:'coach-transition',profile:profileById(DEFAULT_PROFILE_ID),catalog:CATALOG,seed:1});openTick(session);
 const app={session,ctx:session.ctx,generation:1,deciders:{},plans:{A:[],B:[]},get state(){return session.state;}};
 const calls=[],old=globalThis.fetch;let release;const scopes=new Map();t.after(()=>globalThis.fetch=old);
 globalThis.fetch=async(url,o)=>{const op=url.split('/').at(-1),input=JSON.parse(o.body);calls.push({op,input});
  if(op==='game-role-open'){const role={id:'role-'+input.seat,generation:1,seat:input.seat,avatar_id:input.avatar_id,session_epoch:input.session_epoch,view:{mode:'participant',project_id:'hapa-versus',match_id:input.match_id,role:input.role??'opponent'}};scopes.set(role.id,role);return {ok:true,json:async()=>({id:input.request_id,state:'open',role,identity_revision:'fixture'})};}
  if(op==='game-role-close')return {ok:!closeFails,json:async()=>closeFails?{error:'game_role_close_unavailable'}:{state:'closed'}};
  if(op==='game-decision-cancel')return {ok:true,json:async()=>({cancelled:true})};
  assert.equal(op,'game-role-decision');if(holdDecision)await new Promise(r=>release=r);const r=input.request;
  return {ok:true,json:async()=>({proposal:{choices:[{decision:'d1',option:r.decisions[0].options.at(-1).key}],remark:'A legal suggestion.'},receipt:{schema:'hapa.game-role-decision-receipt/v1',request_id:r.ref.request_id,input_hash:r.ref.input_hash,role_scope:{id:input.role_id,generation:input.role_generation},outcome:'proposal',model_requests:1}})};
 };
 const coach=new RoleCoach({app,seat:'A'});t.after(()=>{coach.dispose();for(const d of Object.values(app.deciders))d.dispose();});
 return {app,coach,calls,restoreClose:()=>{closeFails=false;},release:()=>release?.()};
}
test('coach sees private note but never changes the human plan; opponent starts with no note or coaching history',async t=>{
 const f=fixture(t);f.coach.note='Keep my future flank idea private.';const plan=JSON.stringify(f.app.plans);await f.coach.ask();assert.equal(f.coach.state,'suggested');assert.equal(JSON.stringify(f.app.plans),plan);
 const advice=f.calls.find(c=>c.op==='game-role-decision');assert.equal(advice.input.request.view.coaching_only.private_planning_note,f.coach.note);assert.equal(advice.input.request.ref.seat,'A');assert.equal(f.coach.coach.receipts.at(-1).admitted,false);
 assert.equal(await f.coach.opponent(),true);assert.equal(f.coach.note,'');assert.equal(f.coach.advice,null);assert.equal(f.coach.coach.privateNote,'');assert.equal(f.coach.coach.receipts.length,0);
 const close=f.calls.findIndex(c=>c.op==='game-role-close'),open=f.calls.findIndex(c=>c.op==='game-role-open'&&c.input.seat==='B');assert(close<open);assert.equal(f.calls.filter(c=>c.op==='game-role-decision').length,1,'switch does not infer or replace current published plan');
 await f.app.deciders.B.plan(f.app,new HeuristicBot({seat:'B',seed:4}));const opponent=f.calls.filter(c=>c.op==='game-role-decision').at(-1);assert(!JSON.stringify(opponent).includes('flank idea'));assert(!('coaching_only' in opponent.input.request.view));assert.equal(opponent.input.request.ref.seat,'B');
});
test('unconfirmed close refuses opponent creation instead of carrying the coach forward',async t=>{
 const f=fixture(t,{closeFails:true});await f.coach.ask();assert.equal(await f.coach.opponent(),false);assert.equal(f.coach.state,'held');assert.equal(f.app.deciders.B,undefined);assert.equal(f.calls.filter(c=>c.op==='game-role-open').length,1);assert.equal(f.coach.note,'');
 const firstClose=f.calls.find(c=>c.op==='game-role-close').input;f.restoreClose();assert.equal(await f.coach.opponent(),true);const closes=f.calls.filter(c=>c.op==='game-role-close');assert.equal(closes.length,2);assert.deepEqual(closes[1].input,firstClose);assert.equal(f.calls.filter(c=>c.op==='game-role-open').length,2);
});
test('leaving or stopping during a suggestion clears volatile data and rejects its late result',async t=>{
 const f=fixture(t,{holdDecision:true});f.coach.note='private';const running=f.coach.ask();await new Promise(r=>setTimeout(r,0));f.coach.dispose();f.release();await running;assert.equal(f.coach.advice,null);assert.equal(f.coach.note,'');assert.equal(f.coach.coach.privateNote,'');assert.equal(f.app.plans.A.length,0);assert.equal(f.app.deciders.B,undefined);
});
