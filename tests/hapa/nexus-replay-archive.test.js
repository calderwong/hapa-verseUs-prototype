import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NexusReplayArchive } from '../../src/hapa/nexus/replay-archive.js';
import { createSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { HeuristicBot } from '../../src/hapa/controllers/heuristic-bot.js';
import { profileById, DEFAULT_PROFILE_ID } from '../../fixtures/hapa/profiles.js';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { testerCredit, TESTER_CREDIT_NOTICE } from '../../src/hapa/nexus/tester-credit.js';
function fixture(id, email) {
  const s=createSession({matchId:id,profile:profileById(DEFAULT_PROFILE_ID),catalog:CATALOG,seed:3});
  const replayBase={...s.replay}; delete replayBase.ticks;
  const bots={A:new HeuristicBot({seat:'A',seed:1}),B:new HeuristicBot({seat:'B',seed:2})};
  openTick(s); closeTick(s,{A:bots.A.plan(s.state,s.ctx),B:bots.B.plan(s.state,s.ctx)},req=>bots[req.seat].choose(req,s.state,s.ctx));
  return {matchId:id,replayBase,agentInfo:{id:'leo-local'},tester:testerCredit(email,TESTER_CREDIT_NOTICE,'fixture-time'),history:s.replay.ticks,decisions:[{producer:'heuristic'}],status:'active',result:null};
}

test('private email is in the actual replay Hypercore; ticks verify; concurrent games and two reopens deduplicate', async () => {
  const dir=mkdtempSync(join(tmpdir(),'nexus-email-'));let archive;
  try {
    archive=await new NexusReplayArchive(dir).open();
    const a=fixture('fixture-credit','tester@example.com'), b=fixture('fixture-anonymous',null);
    archive.enqueue({...a,history:[],decisions:[]}); archive.enqueue(a); archive.enqueue(b); await archive.flush();
    const ref=archive.reference(a.matchId), opening=await archive.core.get(ref.openingSeq);
    assert.equal(opening.body.tester.email,'tester@example.com');assert.equal(opening.matchId,a.matchId);
    assert.equal((await archive.core.get(archive.reference(b.matchId).openingSeq)).body.tester,null);
    assert.equal(verifyReplay(await archive.replay(a.matchId)).ok,true);
    assert.equal('tester' in await archive.replay(a.matchId),false,'ordinary replay export has no email');
    assert.equal((await archive.replay(a.matchId,{includeTester:true})).tester.email,'tester@example.com');
    assert.ok(!readFileSync(join(dir,'index.json'),'utf8').includes('tester@example.com'),'index contains references only');
    a.status='complete';a.result={reason:'left',outcome:{result:'unfinished'}};archive.enqueue(a);await archive.flush();const length=archive.core.length;
    for(let i=0;i<2;i++) { await archive.close();archive=await new NexusReplayArchive(dir).open();archive.enqueue(a);archive.enqueue(b);await archive.flush();assert.equal(archive.core.length,length); }
    assert.equal(archive.reference(a.matchId).finished,true);
    archive.enqueue({...a,tester:testerCredit('changed@example.com',TESTER_CREDIT_NOTICE,'fixture-time')});await assert.rejects(()=>archive.flush(),/identity changed/);
  } finally { await archive?.close().catch(()=>{});rmSync(dir,{recursive:true,force:true}); }
});

test('an archive write limit is surfaced instead of acknowledging captured credit', async () => {
 const dir=mkdtempSync(join(tmpdir(),'nexus-email-cap-'));let archive;
 try {archive=await new NexusReplayArchive(dir,{capacity:1024}).open();archive.enqueue(fixture('limited','tester@example.com'));await assert.rejects(()=>archive.flush(),/storage limit/);assert.equal(archive.core.length,0);}
 finally{await archive?.close().catch(()=>{});rmSync(dir,{recursive:true,force:true});}
});
