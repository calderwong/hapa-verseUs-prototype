import {ModelDecider} from './model-decider.js';
export const ROLE_MODEL_CONTROLLER_REVISION='model-role-assisted/0.1.0';

// One owner session per local match. No author mount, source body, bearer,
// automatic setup retry, model loading or background process enters this page.
export class RoleModelDecider extends ModelDecider {
 constructor(o){
  super({...o,endpoint:o.endpoint??'/harness-memory',deadlines:{plan:120000,response:120000,...o.deadlines}});
  this.roleState='not-opened';this.onRoleStatus=o.onRoleStatus??(()=>{});this.scope=null;this.opening=null;this.closing=null;
 }
 status(state,error=null){this.roleState=state;this.roleError=error;this.onRoleStatus({state,error});}
 async command(op,input,timeout=30000){
  const res=await fetch(`${this.endpoint}/${op}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(timeout),...(op==='game-role-close'?{keepalive:true}:{})});
  const value=await res.json();if(!res.ok)throw Object.assign(Error('game role unavailable'),{code:typeof value?.error==='string'&&/^[a-z0-9_:-]{1,100}$/.test(value.error)?value.error:'game_role_owner_unavailable'});return value;
 }
 async ensure(app){
  if(this.disposed)return false;
  if(this.roleState==='ready')return this.roleBinding?.view.match_id===app.session.manifest.matchId&&this.roleBinding.session_epoch===app.generation;
  if(this.opening)return this.opening;
  if(this.roleState!=='not-opened')return false;
  const input={request_id:'versus-role-'+crypto.randomUUID(),avatar_id:this.avatarId,match_id:app.session.manifest.matchId,seat:this.seat,session_epoch:app.generation,...(this.knowledgeRole==='coach'?{role:'coach'}:{})};
  this.scope=input;this.status('opening');
  this.opening=(async()=>{
   try{
    const saved=await this.command('game-role-open',input);
    if(this.disposed||app.generation!==input.session_epoch||app.session.manifest.matchId!==input.match_id){this.closeRole();return false;}
    if(saved.id!==input.request_id||saved.state!=='open'||saved.role?.view.role!==this.knowledgeRole||saved.role.view.match_id!==input.match_id||saved.role.session_epoch!==input.session_epoch)throw Error('game role receipt mismatch');
    this.setRoleBinding(saved.role);this.identityRevision=String(saved.identity_revision??'unknown').replace(/[^A-Za-z0-9:._-]/g,'.');this.status('ready');return true;
   }catch(error){
    if(!this.disposed){this.status('unavailable',error.code??'game_role_owner_unavailable');this.closeRole();}
    return false;
   }
  })();return this.opening;
 }
 _ref(...args){return {...super._ref(...args),controller_binding_revision:ROLE_MODEL_CONTROLLER_REVISION.replace('/','.')};}
 async plan(app,bot){
  const state=app.state,ctx=app.ctx;
  if(!await this.ensure(app))return {commands:bot.plan(state,ctx),source:'fallback',receipt:this._record({kind:'plan',tick:state.tick,outcome:'role-memory-unavailable',admitted:false,error:this.roleError??null})};
  return super.plan(app,bot);
 }
 async respond(app,bot,request){const state=app.state,ctx=app.ctx;if(!await this.ensure(app))return bot.choose(request,state,ctx);return super.respond(app,bot,request);}
 closeRole(retry=false){
  // Only an explicit user retry may repeat a failed idempotent close.
  if(retry&&this.roleState==='close-unconfirmed'){this.closing=null;this.status('closing');}
  if(!this.scope||this.closing)return this.closing;
  const input={request_id:'close-'+this.scope.request_id,session_id:this.scope.request_id};
  this.closing=this.command('game-role-close',input,10000).then(()=>{if(this.disposed)this.status('closed');return true;},()=>{if(this.disposed)this.status('close-unconfirmed','game_role_close_unconfirmed');return false;});
  return this.closing;
 }
 dispose(){if(this.disposed)return;super.dispose();this.status('closing');this.closeRole();if(!this.scope)this.status('closed');}
}
