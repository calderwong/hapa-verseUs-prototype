import test from 'node:test';import assert from 'node:assert/strict';
import {RolePostMatch,reviewPacket,savedRoleReviews,roleReviewPanel,reviewStatus} from '../../src/hapa/controllers/role-postmatch.js';
import {createSession,playMatch} from '../../src/hapa/rules/session.js';import {HeuristicBot} from '../../src/hapa/controllers/heuristic-bot.js';import {profileById,DEFAULT_PROFILE_ID} from '../../fixtures/hapa/profiles.js';import {CATALOG} from '../../fixtures/hapa/content.js';
function finished(){const session=createSession({matchId:'postmatch-ui-fixture',profile:profileById(DEFAULT_PROFILE_ID),catalog:CATALOG,seed:1,controllers:{A:{type:'bot',revision:'heuristic-bot/0.2.0'},B:{type:'bot',revision:'heuristic-bot/0.2.0'}}});playMatch(session,{A:new HeuristicBot({seat:'A',seed:3}),B:new HeuristicBot({seat:'B',seed:7})},{tickBudget:100});assert(session.state.outcome);return {session,state:session.state};}
const decider=()=>({scope:{request_id:'s1',avatar_id:'red-reaper'},avatarId:'red-reaper',identityRevision:'fixture1',seat:'B',receipts:[],dispose(){},async closeRole(){return true;}});
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};}
const app=finished();
test('post-match packet verifies real rules replay, binds exact outcome and admits partial attribution honestly',()=>{const r=reviewPacket(app,decider(),'r1');assert.equal(r.request.ref.verified_result,app.state.outcome.result+':'+app.state.outcome.winner);assert.match(r.request.evidence.uncertainty,/Partial controller/);assert.equal(r.request.ref.participant_id,'red-reaper');const corrupted=structuredClone(app.session);corrupted.replay.ticks[0].fingerprint='bad';assert.throws(()=>reviewPacket({session:corrupted,state:app.state},decider(),'r2'),/verified finished/);});
test('review intent survives lost acknowledgement, recovery never redispatches and publication is separate',async()=>{
 const store=storage(),calls=[];let lose=true;const fetcher=async(url,o)=>{calls.push({op:url.split('/').at(-1),input:JSON.parse(o.body)});if(url.endsWith('/game-role-review')&&lose)throw Error('connection lost');return {ok:true,json:async()=>url.endsWith('result')?{state:'completed',result:{review:{strategy:'fixture'},receipt:{outcome:'review'}}}:{state:'committed',memory_record:{record_id:'fixture'}}};};
 const c=new RolePostMatch({app,decider:decider(),storage:store,fetcher});await assert.rejects(c.review(),/connection lost/);assert.equal(savedRoleReviews(store).length,1);await assert.rejects(c.review(),/already has an intent/);assert.equal(calls.length,1);
 const recovered=new RolePostMatch({ref:savedRoleReviews(store)[0],storage:store,fetcher});await recovered.recover();assert.equal(recovered.phase,'reviewed');assert.equal(calls.length,2);assert.equal(recovered.memory,null);await recovered.retain();assert.equal(calls.at(-1).op,'game-role-memory');assert.deepEqual(Object.keys(calls.at(-1).input).sort(),['review_id','session_id']);assert.equal(recovered.memory.state,'committed');assert(!JSON.stringify(savedRoleReviews(store)).includes('strategy'));recovered.forget();assert.equal(savedRoleReviews(store).length,0);
});
test('unconfirmed closure, changed match and full shortcut storage stop before model dispatch',async()=>{
 const store=storage();let calls=0;const fetcher=async()=>{calls++;throw Error('must not dispatch');};const d=decider();d.closeRole=async()=>false;await assert.rejects(new RolePostMatch({app,decider:d,storage:store,fetcher}).review(),/closure is unconfirmed/);
 const mutable={...app},changed=decider();changed.closeRole=async()=>{mutable.session={};return true;};await assert.rejects(new RolePostMatch({app:mutable,decider:changed,storage:store,fetcher}).review(),/match changed/);
 store.setItem('hapa-versus:role-review-shortcuts:v1',JSON.stringify(Array.from({length:8},(_,i)=>({session_id:'s'+i,review_id:'r'+i,match_id:'m'+i}))));await assert.rejects(new RolePostMatch({app,decider:decider(),storage:store,fetcher}).review(),/Eight review/);assert.equal(calls,0);
});

test('browser fetch keeps its Window receiver and native replaceChildren never receives null placeholders',async t=>{
 const prior=globalThis.fetch;t.after(()=>globalThis.fetch=prior);let called=0;
 globalThis.fetch=async function(){assert.equal(this,globalThis);called++;return {ok:true,json:async()=>({state:'completed',result:{review:{strategy:'fixture',outcome:'win'},receipt:{outcome:'review'}}})};};
 const c=new RolePostMatch({ref:{session_id:'s',review_id:'r',match_id:'m'},storage:storage()});await c.recover();assert.equal(called,1);
 const h=(tag,attrs,...children)=>({tag,attrs,children,replaceChildren(...nodes){assert(nodes.every(n=>n!=null),'native DOM turns null into visible text');this.children=nodes;}});
 const panel=roleReviewPanel(c,h);assert.equal(panel.tag,'section');assert(panel.children.length>0);
});

test('failed and unreceived reviews are explained without claiming proposal or memory success',()=>{
 assert.match(reviewStatus({phase:'refused',result:{receipt:{outcome:'deadline'}}}),/time limit/);
 assert.match(reviewStatus({phase:'not_admitted'}),/No model call was started/);
 assert.match(reviewStatus({phase:'outcome_unknown'}),/will not be repeated/);
});
