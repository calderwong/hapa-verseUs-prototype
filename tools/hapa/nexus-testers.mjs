#!/usr/bin/env node
/** Operator-only view of private Nexus credit records; no HTTP endpoint or replication.
 * Run locally: node tools/hapa/nexus-testers.mjs [--redacted]
 * JSON sessions are the recovery projection; each row includes its durable Hypercore reference.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
const dir = resolve(process.env.HAPA_NEXUS_STATE ?? join(homedir(), '.hapa-versus-nexus'));
const indexPath = join(dir, 'replays/index.json');
const index = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : null;
const exportId = process.argv[process.argv.indexOf('--replay') + 1];
if (process.argv.includes('--replay')) {
 if (!/^nx-[a-f0-9]{24}$/.test(exportId??'')) throw Error('Provide a Nexus match ID after --replay');
 const r=JSON.parse(readFileSync(join(dir,'sessions',exportId+'.json'),'utf8'));
 console.log(JSON.stringify({...r.replayBase,ticks:r.history,outcome:r.result?.outcome??null,playtest:{schema:r.playtest?.schema,anchors:r.playtest?.anchors??[],messages:r.playtest?.messages??[]}},null,2));process.exit(0);
}
const rows = [];
for (const f of readdirSync(join(dir, 'sessions'))) {
  if (!/^nx-[a-f0-9]{24}\.json$/.test(f)) continue;
  const r = JSON.parse(readFileSync(join(dir, 'sessions', f), 'utf8'));
  if (!r.tester?.email) continue;
  const entry = index?.matches[r.matchId];
  rows.push({ matchId: r.matchId, ...(process.argv.includes('--redacted') ? { emailCaptured: true } : { email: r.tester.email }),
    purpose: r.tester.purpose, suppliedAt: r.tester.suppliedAt, verified: false, agent: r.agentId,
    chatMessages: r.playtest?.messages?.filter(m=>m.role==='user').length ?? 0, status: r.status, ticks: r.history?.length ?? 0, outcome: r.result?.outcome ?? null,
    archive: entry ? { coreKey: index.coreKey, openingSeq: entry.opening, finished: entry.finish !== null } : null });
}
console.log(JSON.stringify({ schema: 'hapa.versus.tester-credits/1', scope: 'private-operator-projection', records: rows }, null, 2));
