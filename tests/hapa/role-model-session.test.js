import {test} from 'node:test';import assert from 'node:assert/strict';
import {createSession,openTick} from '../../src/hapa/rules/session.js';import {profileById,DEFAULT_PROFILE_ID} from '../../fixtures/hapa/profiles.js';import {CATALOG} from '../../fixtures/hapa/content.js';
import {HeuristicBot} from '../../src/hapa/controllers/heuristic-bot.js';import {RoleModelDecider} from '../../src/hapa/controllers/role-model-decider.js';
import {matchOwnerRoute,ownerEndpoint} from '../../src/hapa/host/owner-routes.js';
function table(){const session=createSession({matchId:'ui-role-match',profile:profileById(DEFAULT_PROFILE_ID),catalog:CATALOG,seed:1});openTick(session);return {app:{session,ctx:session.ctx,generation:1,get state(){return session.state;}},bot:new HeuristicBot({seat:'B',seed:4})};}
const decider=()=>new RoleModelDecider({seat:'B',avatarId:'red-reaper'});
function stub(t,{beforeOpen=async()=>{},unavailable=false}={}){
 const old=globalThis.fetch,calls=[];t.after(()=>globalThis.fetch=old);
 globalThis.fetch=async(url,init)=>{
  const input=JSON.parse(init.body),op=url.split('/').at(-1);calls.push({op,input});
  if(op==='game-role-open'){await beforeOpen();return {ok:!unavailable,json:async()=>unavailable?{error:'game_role_owner_unconfigured'}:{id:input.request_id,state:'open',identity_revision:'fixture-v1',role:{id:'role1',generation:1,avatar_id:input.avatar_id,seat:input.seat,session_epoch:input.session_epoch,view:{mode:'participant',project_id:'hapa-versus',match_id:input.match_id,role:'opponent'}}}};}
  if(op==='game-role-close'||op==='game-decision-cancel')return {ok:true,json:async()=>({state:'closed'})};
  assert.equal(op,'game-role-decision');const r=input.request;
  return {ok:true,json:async()=>({proposal:{choices:[{decision:'d1',option:r.decisions[0].options.at(-1).key}],remark:''},receipt:{schema:'hapa.game-role-decision-receipt/v1',request_id:r.ref.request_id,input_hash:r.ref.input_hash,role_scope:{id:'role1',generation:1},outcome:'proposal',model_requests:1}})};
 };return calls;
}
test('normal role controller opens once, uses only scoped routes and closes on disposal',async t=>{
 const {app,bot}=table(),calls=stub(t),d=decider();const result=await d.plan(app,bot);assert.equal(result.source,'model');assert.equal(d.roleState,'ready');assert.equal(d.identityRevision,'fixture-v1');
 assert.deepEqual(calls.map(c=>c.op),['game-role-open','game-role-decision']);assert(!JSON.stringify(calls).includes('operator.token'));assert.equal(calls[1].input.request.ref.controller_binding_revision,'model-role-assisted.0.1.0');
 d.dispose();await d.closing;assert.equal(d.roleState,'closed');assert.equal(calls.at(-1).input.session_id,calls[0].input.request_id);d.dispose();assert.equal(calls.filter(c=>c.op==='game-role-close').length,1);
});
test('leave during setup sends a tombstone close and never dispatches a late model decision',async t=>{
 let entered,release;const start=new Promise(r=>entered=r),{app,bot}=table(),calls=stub(t,{beforeOpen:()=>new Promise(r=>{entered();release=r;})}),d=decider();
 const p=d.plan(app,bot);await start;d.dispose();await d.closing;release();const result=await p;assert.equal(result.source,'fallback');assert.equal(calls.filter(c=>c.op==='game-role-decision').length,0);assert.equal(calls.filter(c=>c.op==='game-role-close').length,1);
});
test('unavailable role owner falls back without legacy dispatch, setup retry or hidden model load',async t=>{
 const {app,bot}=table(),calls=stub(t,{unavailable:true}),d=decider();for(let i=0;i<2;i++)assert.equal((await d.plan(app,bot)).source,'fallback');await d.closing;
 assert.equal(d.roleState,'unavailable');assert.equal(calls.filter(c=>c.op==='game-role-open').length,1);assert.deepEqual(calls.map(c=>c.op),['game-role-open','game-role-close']);
});
test('host routing separates explicit memory owner and refuses author/mutation surfaces',()=>{
 for(const op of ['role-open','role-close','role-decision','role-result','decision-cancel','status'])assert.deepEqual(matchOwnerRoute('/harness-memory/game-'+op),{owner:'harnessMemory',path:'/v1/harness/game-'+op});
 for(const path of ['/harness-memory/mounts','/harness-memory/avatar-memory','/harness-memory/game-role-bind','/harness-memory/game-memory','/harness-memory/game-decision'])assert.equal(matchOwnerRoute(path),null);
 assert.equal(ownerEndpoint({harness:{url:'http://127.0.0.1:61290'}},{owner:'harnessMemory'}),null);assert.equal(ownerEndpoint({harnessMemory:{url:'https://example.com'}},{owner:'harnessMemory'}),null);
 assert.equal(matchOwnerRoute('/harness/game-decision').owner,'harness');
});
