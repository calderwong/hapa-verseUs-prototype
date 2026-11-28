/**
 * The competition API on the local dev host (127.0.0.1 only; issue #9). It reads each run's ndjson
 * projection (the CLI holds the Hypercore lock while it runs) and starts/stops runs by calling the
 * same CLI. Artifacts are read-only; no endpoint calls a controller or a model. State-changing calls
 * need a same-origin first-party request. No owner token passes through here.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync, openSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { spawn, execFile } from 'node:child_process';
import { MemoryJournal } from '../competition/journal.js';
import { status, exportMatch } from '../competition/run.js';
import { hashOf } from '../competition/contract.js';

const ROOT = () => resolve(process.env.HAPA_COMPETITION_DIR ?? join(homedir(), '.hapa-versus-competition'));
const RUN_ID = /^run-[0-9a-f-]{36}$/, MATCH_ID = /^match-[0-9a-f-]{36}$/;

function journalOf(id) {
  const file = join(ROOT(), 'runs', id, 'records.ndjson');
  if (!existsSync(file)) return null;
  const j = new MemoryJournal();
  j.cache = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  j.head = j.cache.length ? hashOf(j.cache.at(-1)) : null;
  return j;
}
const running = (id) => { const f = join(ROOT(), 'runs', id, 'RUNNING'); if (!existsSync(f)) return null; const pid = Number(readFileSync(f, 'utf8')); try { process.kill(pid, 0); return pid; } catch { return null; } };

/** @param {string} repo the Versus checkout (for the CLI) */
export function competitionApi(repo, isCrossSite) {
  const cli = join(repo, 'tools/hapa/compete.mjs');
  const send = (res, code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)); };
  return async (req, res, next) => {
    if (!req.url.startsWith('/competition-api/')) return next();
    try {
      if (isCrossSite(req)) return send(res, 403, { error: 'cross-site request refused' });
      const [, , what, id, sub, mid] = req.url.split('?')[0].split('/');
      if (req.method === 'GET' && what === 'runs' && !id) {
        const dir = join(ROOT(), 'runs');
        const runs = existsSync(dir) ? readdirSync(dir).filter((d) => RUN_ID.test(d)).map((d) => { const j = journalOf(d); const m = j?.all().find((r) => r.type === 'run_created')?.manifest; return m ? { runId: d, label: m.label, purpose: m.purpose, createdAt: m.createdAt, owner: m.owner?.capabilities?.provider?.model ?? 'none', games: m.schedule.length, running: !!running(d), records: j.all().length } : null; }).filter(Boolean) : [];
        return send(res, 200, runs.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)));
      }
      if (what !== 'runs') return send(res, 404, { error: 'unknown' });
      if (req.method === 'POST' && !id) {
        if (req.headers['x-hapa-intent'] !== 'first-party') return send(res, 403, { error: 'first-party intent required' });
        let body = ''; for await (const c of req) { body += c; if (body.length > 4096) return send(res, 413, { error: 'too large' }); }
        const b = JSON.parse(body || '{}');
        const args = ['create', '--seeds', String(b.seeds ?? '3').replace(/[^0-9,]/g, ''), '--ticks', String(Number(b.ticks) || 80), '--decision-calls', String(Number(b.decisionCalls) || 200), '--review-calls', String(Number(b.reviewCalls) || 4), '--owner', b.owner === 'fixture' ? 'fixture' : 'harness', '--purpose', b.purpose === 'development' ? 'development' : 'evaluation'];
        if (b.label) args.push('--label', String(b.label).slice(0, 80));
        return execFile(process.execPath, [cli, ...args], { cwd: repo, env: { ...process.env } }, (err, stdout, stderr) => (err ? send(res, 400, { error: (stderr || err.message).trim().split('\n').at(-1) }) : send(res, 200, JSON.parse(stdout))));
      }
      if (!RUN_ID.test(id ?? '')) return send(res, 400, { error: 'bad run id' });
      const j = journalOf(id);
      if (!j) return send(res, 404, { error: 'no such run' });
      if (req.method === 'GET' && !sub) return send(res, 200, { ...status(j), running: running(id), stopRequested: existsSync(join(ROOT(), 'runs', id, 'STOP')) });
      if (req.method === 'GET' && sub === 'matches' && MATCH_ID.test(mid ?? '')) return send(res, 200, exportMatch(j.all(), mid));
      if (req.method === 'POST' && (sub === 'start' || sub === 'stop')) {
        if (req.headers['x-hapa-intent'] !== 'first-party') return send(res, 403, { error: 'first-party intent required' });
        if (sub === 'stop') { writeFileSync(join(ROOT(), 'runs', id, 'STOP'), new Date().toISOString()); return send(res, 200, { stopRequested: true }); }
        if (running(id)) return send(res, 409, { error: 'already running', pid: running(id) });
        mkdirSync(join(ROOT(), 'runs', id), { recursive: true });
        const log = openSync(join(ROOT(), 'runs', id, 'run.log'), 'a');
        const child = spawn(process.execPath, [cli, 'run', id], { cwd: repo, env: { ...process.env }, detached: true, stdio: ['ignore', log, log] });
        child.unref();
        return send(res, 200, { started: true, pid: child.pid });
      }
      return send(res, 404, { error: 'unknown' });
    } catch (e) { return send(res, 500, { error: e.message }); }
  };
}
