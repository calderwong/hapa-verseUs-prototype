// Real Versus rules and admission; synthetic Harness transport is labelled.
import {test} from 'node:test';import assert from 'node:assert/strict';
import {createSession,openTick} from '../../src/hapa/rules/session.js';
import {profileById,DEFAULT_PROFILE_ID} from '../../fixtures/hapa/profiles.js';
import {CATALOG} from '../../fixtures/hapa/content.js';
import {HeuristicBot} from '../../src/hapa/controllers/heuristic-bot.js';
import {ModelDecider} from '../../src/hapa/controllers/model-decider.js';
import {validatePlan} from '../../src/hapa/rules/match.js';
function table(){const session=createSession({matchId:'role-test',profile:profileById(DEFAULT_PROFILE_ID),catalog:CATALOG,seed:1});openTick(session);return {app:{session,ctx:session.ctx,generation:1,get state(){return session.state;}},bot:new HeuristicBot({seat:'B',seed:4})};}
const role={id:'game-role:fixture',generation:1,avatar_id:'red-reaper',seat:'B',session_epoch:1,view:{mode:'participant',project_id:'hapa-versus',match_id:'role-test',role:'opponent'}};
const make=()=>new ModelDecider({seat:'B',avatarId:'red-reaper',identityRevision:'red-v1',roleBinding:role});
function stub(t,change=()=>{}){const old=globalThis.fetch,calls=[];t.after(()=>{globalThis.fetch=old;});globalThis.fetch=async(url,init)=>{const input=JSON.parse(init.body);calls.push({url,input});if(url.endsWith('game-decision-cancel'))return {ok:true,json:async()=>({cancelled:true})};await change(input);const request=input.request;return {ok:true,json:async()=>({proposal:{choices:[{decision:'d1',option:request.decisions[0].options.at(-1).key}],remark:''},receipt:{schema:'hapa.game-role-decision-receipt/v1',request_id:request.ref.request_id,input_hash:request.ref.input_hash,role_scope:{id:role.id,generation:1},outcome:'proposal',model_requests:1}})};};return calls;}
test('optional role binding routes one legal model proposal without copying owner memory',async t=>{const {app,bot}=table(),calls=stub(t),d=make();const out=await d.plan(app,bot);assert.equal(out.source,'model');assert.deepEqual(validatePlan(app.state,app.ctx,'B',out.commands).errors,[]);assert.equal(calls[0].url,'/harness/game-role-decision');assert.equal(calls[0].input.role_id,role.id);assert.equal(calls[0].input.role_generation,1);assert(!('memory' in calls[0].input.request.view));assert.equal(d.requestRoles.size,0);});
test('changing role while a provider ignores cancellation never admits its old proposal',async t=>{const {app,bot}=table();let d;stub(t,async()=>d.setRoleBinding({...role,generation:2,view:{...role.view,role:'coach'}}));d=make();const out=await d.plan(app,bot);assert.equal(out.source,'fallback');assert.equal(out.receipt.admitted,false);assert.equal(d.requestRoles.size,0);});
test('wrong role/epoch refuses dispatch and a mismatched role receipt cannot be admitted',async t=>{const {app,bot}=table(),calls=stub(t),d=make();d.setRoleBinding({...role,session_epoch:2});const stale=await d.plan(app,bot);assert.equal(stale.source,'fallback');assert.equal(calls.length,0);d.setRoleBinding({...role,generation:2});const wrong=await d.plan(app,bot);assert.equal(wrong.source,'fallback');assert.equal(wrong.receipt.outcome,'rejected-mismatched-receipt');});

test('matching provider refusals retain their real cause and cannot admit a proposal',async t=>{
 const old=globalThis.fetch;t.after(()=>{globalThis.fetch=old;});
 for(const modelRequests of [0,1]){
  const {app,bot}=table(),d=make();globalThis.fetch=async(url,init)=>{const {request}=JSON.parse(init.body);return {ok:true,json:async()=>({proposal:{choices:[{decision:'d1',option:request.decisions[0].options.at(-1).key}],remark:''},receipt:{schema:'hapa.game-role-decision-receipt/v1',request_id:request.ref.request_id,input_hash:request.ref.input_hash,role_scope:{id:role.id,generation:1},outcome:'refused',error:'game_role_invalid_output',model_requests:modelRequests}})};};
  const out=await d.plan(app,bot);assert.equal(out.source,'fallback');assert.equal(out.receipt.outcome,'rejected-provider');assert.equal(out.receipt.error,'game_role_invalid_output');assert.equal(out.receipt.admitted,false);assert.equal(d.requestRoles.size,0);
 }
});
