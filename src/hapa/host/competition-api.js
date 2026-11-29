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
import { MemoryJournal, integrityOf } from '../competition/journal.js';
import { status, exportMatch } from '../competition/run.js';
import { hashOf } from '../competition/contract.js';
import { readControl, requestStart, requestStop } from '../competition/control.js';
import { measureExperiment, interpretExperiment, interpretationsOf } from '../competition/experiment.js';
import { planFor } from '../competition/plans.js';

const ROOT = () => resolve(process.env.HAPA_COMPETITION_DIR ?? join(homedir(), '.hapa-versus-competition'));
const RUN_ID = /^run-[0-9a-f-]{36}$/, MATCH_ID = /^match-[0-9a-f-]{36}$/;

function journalOf(id) {
  const file = join(ROOT(), 'runs', id, 'records.ndjson');
  if (!existsSync(file)) return null;
  const j = new MemoryJournal();
  // an unparsable line stays in place as a marked record so the integrity check reports it
  j.cache = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l, i) => { try { return JSON.parse(l); } catch { return { seq: null, type: 'unparsable', at: i }; } });
  j.head = j.cache.length ? hashOf(j.cache.at(-1)) : null;
  return j;
}
const running = (id) => { const f = join(ROOT(), 'runs', id, 'RUNNING'); if (!existsSync(f)) return null; let pid; try { const v = JSON.parse(readFileSync(f, 'utf8')); pid = typeof v === 'number' ? v : v.pid; } catch { pid = Number(readFileSync(f, 'utf8')); } try { process.kill(pid, 0); return pid; } catch { return null; } };
/** Requested vs confirmed (AI-R05): intents come from the control files, confirmation from the journal. */
function controlState(id, st) {
  const c = readControl(join(ROOT(), 'runs', id)), pid = running(id);
  const requested = c.startGen > c.stopGen ? 'start requested' : c.stopGen > 0 ? 'stop requested' : 'none';
  const confirmed = pid ? 'running' : st.state;
  return { ...c, pid, requested, confirmed, stopping: !!pid && c.stopGen >= c.startGen };
}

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
      const integrity = integrityOf(j.all());
      if (req.method === 'GET' && !sub) {
        if (!integrity.ok && !j.all()[0]?.manifest) return send(res, 200, { runId: id, integrity, state: 'quarantined', matches: [] });
        const st = status(j);
        return send(res, 200, { ...st, running: running(id), control: controlState(id, st) });
      }
      if (req.method === 'GET' && sub === 'matches' && MATCH_ID.test(mid ?? '')) {
        if (!integrity.ok) return send(res, 409, { error: `quarantined: the run's record projection fails its integrity check (${integrity.faults[0].fault}, record ${integrity.faults[0].at}); not shown as verified`, integrity });
        return send(res, 200, exportMatch(j.all(), mid));
      }
      if (req.method === 'GET' && sub === 'experiment') {
        // the pre-registered plan for this run (if any), applied to the journal; derived, read-only
        const found = planFor(repo, id);
        if (!found) return send(res, 404, { error: 'no pre-registered plan names this run' });
        if (!integrity.ok) return send(res, 409, { error: `quarantined: integrity fault (${integrity.faults[0].fault}); not interpreted`, integrity });
        const measurement = measureExperiment(j.all(), found.plan), verdict = interpretExperiment(found.plan, measurement);
        return send(res, 200, { plan: found.plan, registration: found.registration, measurement, verdict, verdictHash: hashOf(verdict), interpretations: interpretationsOf(j.all()).map((r) => ({ seq: r.seq, at: r.at, revision: r.revision, planHash: r.planHash, verdictHash: r.verdictHash, h1: r.h1.result, h2: r.h2.status })) });
      }
      if (req.method === 'POST' && (sub === 'start' || sub === 'stop')) {
        if (req.headers['x-hapa-intent'] !== 'first-party') return send(res, 403, { error: 'first-party intent required' });
        const dir = join(ROOT(), 'runs', id);
        if (sub === 'stop') { const gen = requestStop(dir, 'api'); return send(res, 200, { stopRequested: true, gen, confirmed: false, note: 'requested; the journal confirms when the run has stopped (or that it stopped before beginning)' }); }
        if (!integrity.ok) return send(res, 409, { error: 'quarantined: integrity fault; no inference proceeds from this run', integrity });
        if (running(id)) return send(res, 409, { error: 'already running', pid: running(id) });
        const gen = requestStart(dir, 'api');
        const log = openSync(join(dir, 'run.log'), 'a');
        const child = spawn(process.execPath, [cli, 'run', id, '--gen', String(gen)], { cwd: repo, env: { ...process.env }, detached: true, stdio: ['ignore', log, log] });
        child.unref();
        return send(res, 202, { startRequested: true, gen, pid: child.pid, confirmed: false, note: 'requested; the journal confirms when the run has started' });
      }
      return send(res, 404, { error: 'unknown' });
    } catch (e) { return send(res, 500, { error: e.message }); }
  };
}
