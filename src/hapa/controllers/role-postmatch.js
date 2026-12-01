import {sha256Hex,utf8,canonicalize} from '../rules/encoding.js';
import {verifyReplay} from '../rules/session.js';
import {stateFingerprint} from '../rules/state.js';
import {summarize} from '../rules/stats.js';
const canonical=v=>JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const hash=v=>sha256Hex(utf8(canonical(v)));
const KEY='hapa-versus:role-review-shortcuts:v1';
// Eight metadata-only recovery shortcuts, <=8KiB total. No replay, source body,
// review text, token, auto-dispatch or cleanup loop is stored in browser storage.
export function savedRoleReviews(storage=globalThis.localStorage){
 const raw=storage.getItem(KEY);if(!raw)return [];if(utf8(raw).length>8192)throw Error('Saved review shortcuts exceed their bound.');
 const rows=JSON.parse(raw);if(!Array.isArray(rows)||rows.length>8||rows.some(r=>Object.keys(r).sort().join(',')!=='match_id,review_id,session_id'||Object.values(r).some(v=>typeof v!=='string'||!v.length||v.length>200)))throw Error('Saved review shortcuts are invalid.');return rows;
}
function remember(ref,storage){const rows=savedRoleReviews(storage);if(rows.some(r=>r.review_id===ref.review_id))return;if(rows.length>=8)throw Error('Eight review shortcuts are saved. Remove a finished shortcut before starting another review.');const raw=JSON.stringify([...rows,ref]);if(utf8(raw).length>8192)throw Error('Review shortcut storage is full.');storage.setItem(KEY,raw);}
export function reviewPacket(app,decider,reviewId){
 const raw=JSON.stringify(app.session.replay);if(utf8(raw).length>2097152||app.session.replay.ticks.length>512)throw Error('This replay exceeds the local review bound.');
 const verified=verifyReplay(app.session.replay);
 if(!verified.ok||!verified.outcome||canonicalize(verified.outcome)!==canonicalize(app.state.outcome)||verified.finalFingerprint!==stateFingerprint(app.state))throw Error('A verified finished match is required.');
 const records=decider.receipts??[],recent=records.slice(-40).map((r,i)=>({ref:'D'+i,tick:r.tick,kind:r.kind,outcome:r.outcome,admitted:r.admitted===true,request_id:r.requestId??null}));
 const evidence={seat:decider.seat,source:{owner:'hapa-versus',kind:'normal-local-ui',replay_sha256:hash(app.session.replay),profile:app.session.manifest.profile.id},
  verified_result:{...verified.outcome,final_fingerprint:verified.finalFingerprint},
  events:[{ref:'E-result',type:'verified-outcome',result:verified.outcome,ticks:verified.ticks},{ref:'E-stats',type:'rules-summary',summary:summarize(app.session.events,app.state)},{ref:'E-controller',type:'controller-attribution',controllers:app.session.manifest.controllers,observed_decisions:recent,coverage:'Only the last40 of at most200 retained controller receipts. This is not a complete model/heuristic trace; missing history is unknown. The reviewer did not choose unrecorded moves.'}],
  uncertainty:'Result and aggregate rules counts are verified. Partial controller receipts do not establish causal tactics, intentions or an improved strategy. State unsupported claims as unknown.'};
 const request={schema:'hapa.versus.game-review-request/v1',evidence,citations:['E-result','E-stats','E-controller'],ref:{run_id:app.session.manifest.matchId,match_id:app.session.manifest.matchId,seat:decider.seat,participant_id:decider.avatarId,participant_revision:decider.identityRevision,agent_instance_id:reviewId,agent_config_hash:hash({controller:'model-role-assisted/0.1.0',profile:evidence.source.profile}),review_id:reviewId,evidence_hash:hash(evidence),verified_final_fingerprint:verified.finalFingerprint,verified_result:verified.outcome.result+(verified.outcome.winner?':'+verified.outcome.winner:'')}};
 if(utf8(canonical(evidence)).length>24576)throw Error('Review evidence exceeds its bound.');return {request,deadline_ms:120000};
}
export class RolePostMatch {
 constructor({app=null,decider=null,ref=null,storage=globalThis.localStorage,fetcher=(...args)=>globalThis.fetch(...args)}={}){this.app=app;this.session=app?.session;this.decider=decider;this.storage=storage;this.fetcher=fetcher;this.ref=ref;this.phase=ref?'saved':'ready';this.result=null;this.memory=null;this.busy=false;this.error=null;this.cancelled=false;}
 async call(op,input,timeout=75000){const r=await this.fetcher('/harness-memory/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(timeout)});const j=await r.json();if(!r.ok)throw Error(typeof j.error==='string'?j.error:'Review owner unavailable.');return j;}
 reference(){return {session_id:this.ref.session_id,review_id:this.ref.review_id};}
 async run(fn){if(this.busy)return;this.busy=true;this.error=null;try{return await fn();}catch(e){this.error=String(e.message).slice(0,180);throw e;}finally{this.busy=false;}}
 async review(){return this.run(async()=>{
  if(this.ref)throw Error('This review already has an intent. Check its saved result instead.');
  if(!this.decider?.scope)throw Error('No permitted Red session was established for this match.');
  this.decider.dispose();if(!await this.decider.closeRole())throw Error('Role closure is unconfirmed; no review was sent.');
  if(this.app.session!==this.session)throw Error('The match changed before review dispatch.');
  const rid='versus-review-'+crypto.randomUUID(),input=reviewPacket(this.app,this.decider,rid);
  const ref={session_id:this.decider.scope.request_id,review_id:rid,match_id:this.app.session.manifest.matchId};remember(ref,this.storage);this.ref=ref;this.phase='reviewing';
  this.result=await this.call('game-role-review',{session_id:ref.session_id,...input},125000);this.phase=this.result.receipt?.outcome==='review'?'reviewed':'refused';return this.result;
 });}
 async recover(){return this.run(async()=>{const saved=await this.call('game-role-review-result',this.reference());this.result=saved.result;this.memory=saved.memory??null;this.phase=saved.state==='completed'?(this.result?.receipt?.outcome==='review'?'reviewed':'refused'):saved.state;return saved;});}
 async retain(){return this.run(async()=>{if(this.result?.receipt?.outcome!=='review')throw Error('Check the completed review first.');this.memory=await this.call('game-role-memory',this.reference());return this.memory;});}
 async step(){return this.run(async()=>{this.memory=await this.call('game-role-memory-step',this.reference());return this.memory;});}
 cancel(){if(this.phase!=='reviewing'||!this.ref||this.cancelled)return;this.cancelled=true;return this.call('game-role-review-cancel',this.reference(),10000).catch(()=>{});}
 forget(){if(this.busy||this.memory&&this.memory.state!=='committed')throw Error('Resolve the pending memory operation before removing its shortcut.');this.storage.setItem(KEY,JSON.stringify(savedRoleReviews(this.storage).filter(r=>r.review_id!==this.ref.review_id)));this.forgotten=true;}
}
export function reviewStatus(client){
 if(client.busy)return 'Working on this one request…';
 if(client.error)return client.error;
 if(client.memory)return ({committed:'Source and Red memory committed.',pending_source:'The review is waiting for source capture. Continue sync when ready.',source_committed:'The source is captured; Red’s memory append is pending.',outcome_unknown:'Memory commitment is unknown. Continue sync to reconcile the same operation.',held:'Memory publication is held. Its saved evidence is retained.'})[client.memory.state]??'Memory publication is pending; source and memory commitments are separate.';
 if(client.result?.receipt?.outcome==='deadline')return 'The review reached its time limit. No usable proposal was produced.';
 return ({ready:'Ready for an explicit review request.',saved:'A review reference is saved. Check its result.',reviewed:'Review ready. Retaining it in Red’s memory is a separate action.',refused:'The review did not produce a usable proposal.',not_admitted:'The review was never admitted. No model call was started.',outcome_unknown:'The review outcome is unknown. Check its saved result; it will not be repeated.',in_progress:'The original review is still running.'})[client.phase]??'Check the saved review for its current state.';
}
export function roleReviewPanel(client,h){
 const box=h('section',{'aria-label':'Red post-match review',class:'local-panel'});
 const action=(label,fn)=>h('button',{disabled:client.busy,onclick:async()=>{const pending=fn();draw();try{await pending;}catch{}draw();}},label);
 const draw=()=>{if(client.forgotten){box.replaceChildren(h('p',{},'Shortcut removed. The owner retains its review and memory records.'));return;}box.replaceChildren(...[h('h3',{},'Red’s post-match review'),h('p',{class:'small'},'Ask the local model to review this verified result. Keeping it in Red’s memory is a separate action; it remains a generated proposal, not established fact.'),
  h('p',{role:'status',class:'small'},reviewStatus(client)),
  client.result?.review?h('div',{},h('p',{},client.result.review.strategy),h('p',{},client.result.review.outcome),h('details',{},h('summary',{},'Cited review and uncertainty'),h('pre',{style:'white-space:pre-wrap'},JSON.stringify(client.result.review,null,2)))):null,
  !client.ref?action('Review this match',()=>client.review()):action('Check saved review',()=>client.recover()),
  client.result?.receipt?.outcome==='review'&&!client.memory?action('Retain proposal in Red’s memory',()=>client.retain()):null,
  client.memory&&client.memory.state!=='committed'?action('Continue memory sync',()=>client.step()):null,
  client.memory?.state==='committed'?h('p',{class:'small'},`Saved proposal ${client.memory.memory_record.record_id}. Source ${client.memory.source_event_id}. Subscriber acknowledgment is separate.`):null,
  client.ref?h('p',{class:'small dim'},`Recovery shortcut: ${client.ref.match_id}. Check saved review after interruption; this never sends another model request.`):null,
  client.ref&&['reviewed','refused','not_admitted'].includes(client.phase)&&!client.busy&&(!client.memory||client.memory.state==='committed')?action('Remove this local shortcut',async()=>{client.forget();box.replaceChildren(h('p',{},'Shortcut removed. The owner retains its review and memory records.'));}):null].filter(node=>node!=null));};
 draw();return box;
}
export function postMatchPanel(app,h){
 const decider=Object.values(app.deciders??{}).find(d=>d.scope?.avatar_id==='red-reaper');if(!decider?.scope||!app.state.outcome||app.onlineMatch)return null;
 if(app.rolePostMatch?.session!==app.session){app.rolePostMatch=new RolePostMatch({app,decider});app.rolePostMatch.session=app.session;}
 return roleReviewPanel(app.rolePostMatch,h);
}
export function savedReviewPanels(h){try{return savedRoleReviews().map(ref=>h('details',{},h('summary',{},'Saved Red review: '+ref.match_id),roleReviewPanel(new RolePostMatch({ref}),h)));}catch(e){return [h('p',{role:'status'},e.message)];}}
