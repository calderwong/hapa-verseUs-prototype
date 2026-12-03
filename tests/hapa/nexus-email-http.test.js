// One headless host child at a time, no tunnel, fixture owner only; three starts total. No model calls.
// Fixed file entrypoint, explicit environment, 10s startup deadline, SIGTERM then bounded SIGKILL.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { webcrypto } from 'node:crypto';
import { FixtureHarness } from '../../src/hapa/competition/fixture-harness.js';
import { NEXUS_PROTOCOL } from '../../src/hapa/nexus/protocol.js';
import { rulesHash } from '../../src/hapa/nexus/compat.js';
import { TESTER_CREDIT_NOTICE } from '../../src/hapa/nexus/tester-credit.js';
import { NexusReplayArchive } from '../../src/hapa/nexus/replay-archive.js';
import { verifyReplay } from '../../src/hapa/rules/session.js';
const pause = ms => new Promise(r=>setTimeout(r,ms));
test('HTTP email capture reaches Hypercore, survives two host restarts, and never leaks through public or model surfaces', {timeout:30000}, async () => {
 const dir=mkdtempSync(join(tmpdir(),'nexus-email-http-'));let child=null,owner,archive;let stderr='';const modelBodies=[];
 const stop=async()=>{if(!child)return;const p=child;child=null;if(p.exitCode!==null)return;const exited=once(p,'exit');p.kill('SIGTERM');const timer=setTimeout(()=>p.kill('SIGKILL'),4000);try{await exited;}finally{clearTimeout(timer);}};
 try{
  const keys=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  writeFileSync(join(dir,'host-key.json'),JSON.stringify({privateKey:await webcrypto.subtle.exportKey('jwk',keys.privateKey),publicKey:await webcrypto.subtle.exportKey('jwk',keys.publicKey)}),{mode:0o600});
  writeFileSync(join(dir,'policy.json'),JSON.stringify({offer:true,state:'accepting',agents:['leo-local'],perVisitorReservationsPerHour:10}));mkdirSync(join(dir,'harness'));
  writeFileSync(join(dir,'harness/operator.token'),'fixture-only');
  const fixture=new FixtureHarness();
  owner=createServer(async(req,res)=>{let body='';for await(const b of req)body+=b;res.setHeader('Content-Type','application/json');if(req.url==='/v1/harness/game-status')res.end(JSON.stringify(await fixture.status()));else if(req.url==='/api/v0/models')res.end(JSON.stringify({data:[{id:'fixture-chooser (not a model)',state:'loaded'}]}));else{modelBodies.push(body);res.statusCode=503;res.end(JSON.stringify({error:'fixture unavailable; labelled fallback expected'}));}});
  owner.listen(0,'127.0.0.1');await once(owner,'listening');const ownerUrl=`http://127.0.0.1:${owner.address().port}`;
  const portProbe=createServer();portProbe.listen(0,'127.0.0.1');await once(portProbe,'listening');const port=portProbe.address().port;await new Promise(r=>portProbe.close(r));const base=`http://127.0.0.1:${port}`;
  const start=async()=>{assert.equal(child,null);stderr='';child=spawn(process.execPath,['tools/hapa/nexus-host.mjs','serve'],{cwd:new URL('../..',import.meta.url),env:{PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:tmpdir(),HAPA_NEXUS_STATE:dir,HAPA_NEXUS_PORT:String(port),HAPA_HARNESS_URL:ownerUrl,HAPA_HARNESS_VERSUS_STATE:join(dir,'harness'),HAPA_LMSTUDIO_URL:ownerUrl},stdio:['ignore','ignore','pipe']});
   await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('fixture host startup deadline')),10000);child.once('error',e=>{clearTimeout(timeout);reject(e);});child.once('exit',()=>{clearTimeout(timeout);reject(Error(`fixture host exited: ${stderr}`));});child.stderr.on('data',b=>{stderr=(stderr+b).slice(-32000);if(stderr.includes('listening on')){clearTimeout(timeout);resolve();}});});};
  const post=async(path,body,token)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(5000)});const data=await r.json();return {status:r.status,data};};
  const reserve=credit=>post('/v1/reserve',{agentId:'leo-local',protocol:NEXUS_PROTOCOL,rulesHash:rulesHash(),...credit});
  const call=async(r,op,args={})=>{const x=await post(`/v1/session/${r.sessionId}/call`,{op,args},r.token);assert.equal(x.status,200,JSON.stringify(x.data));return x.data.result;};
  await start();assert.equal((await reserve({testerEmail:'bad',testerNotice:TESTER_CREDIT_NOTICE})).status,400);
  const a=(await reserve({testerEmail:'fixture-tester@example.com',testerNotice:TESTER_CREDIT_NOTICE})).data,b=(await reserve({})).data;
  assert.equal((await call(a,'match.get')).testerCredit.captured,true);assert.equal((await call(b,'match.get')).testerCredit.captured,false);
  await call(a,'match.ready',{count:1,commands:[]});
  for(let i=0;i<60;i++){const s=await call(a,'match.get');if(s.history.length)break;await pause(25);}
  for(let i=0;i<2;i++){await stop();await start();assert.equal((await call(a,'match.get')).testerCredit.captured,true);}
  const snapshot=await call(a,'match.get');assert.ok(snapshot.history.length>=1);
  const offer=await (await fetch(base+'/v1/offer')).json();const events=await (await fetch(`${base}/v1/session/${a.sessionId}/events?after=0&wait=0`,{headers:{Authorization:`Bearer ${a.token}`}})).json();
  for(const value of [snapshot,offer,events,modelBodies,stderr])assert.ok(!JSON.stringify(value).includes('fixture-tester@example.com'));
  await call(a,'match.leave');await call(b,'match.leave');await stop();
  archive=await new NexusReplayArchive(join(dir,'replays')).open();const replay=await archive.replay(a.sessionId,{includeTester:true});
  assert.equal(replay.tester.email,'fixture-tester@example.com');assert.equal(verifyReplay(replay).ok,true);assert.equal((await archive.replay(b.sessionId,{includeTester:true})).tester,null);
 }finally{await stop();await archive?.close().catch(()=>{});await new Promise(r=>owner?owner.close(r):r());rmSync(dir,{recursive:true,force:true});}
});
