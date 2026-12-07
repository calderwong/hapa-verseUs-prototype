#!/usr/bin/env node
/**
 * Silicon Nexus watchdog: is the public demo able to start a game against Calder's agents?
 *
 *   node tools/hapa/nexus-watch.mjs check    one check (launchd runs this every minute; see nexus-services.mjs)
 *   node tools/hapa/nexus-watch.mjs status   current state, each part, and recent outages
 *   node tools/hapa/nexus-watch.mjs test     send a test alert
 *
 * The public check is the page's own: the signed rendezvous pointer, then a fresh signed offer from the
 * host through the tunnel, verified against the pinned key in demo-nexus.json (src/hapa/nexus/browser.js).
 * The local checks (three model hosts, the Harness, the host on 5310) say which part failed.
 *
 * "down" = the public check is not available/busy for 2 checks in a row while hosting is on. Hosting
 * switched off on purpose (`offer off`, `pause`, `drain`, `stop`) is "off" and never alerts.
 * Alerts on down and on recovery (and every 6 hours while down): a macOS notification, plus an ntfy.sh
 * push if ~/.hapa-versus-nexus/watch-config.json names {"ntfyTopic": "..."} (off by default).
 * State: ~/.hapa-versus-nexus/watch.json; transitions: watch.log (NDJSON). No secrets are read or written.
 */
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { homedir } from 'node:os';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { nexusStatus } from '../../src/hapa/nexus/browser.js';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = join(homedir(), '.hapa-versus-nexus');
const STATE = join(DIR, 'watch.json'), LOG = join(DIR, 'watch.log'), CONFIG = join(DIR, 'watch-config.json');
const DOWN_AFTER = 2, REMIND_MS = 6 * 3600e3;
const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };

const PARTS = {
  'Red model (Qwen4)': 'http://127.0.0.1:18051/health',
  'Thor model (Ornith)': 'http://127.0.0.1:18052/health',
  'Leo model (Inkling)': 'http://127.0.0.1:18053/health',
  'Versus Harness': 'http://127.0.0.1:61290/health',
  'Nexus host': 'http://127.0.0.1:5310/v1/offer',
};
async function local(url) {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(4000) }); return r.ok ? { ok: true } : { ok: false, why: `HTTP ${r.status}` }; }
  catch (e) { return { ok: false, why: e.cause?.code === 'ECONNREFUSED' ? 'not running' : (e.name === 'TimeoutError' ? 'no answer in 4 s' : e.message) }; }
}

async function check() {
  const policy = readJson(join(DIR, 'policy.json'), {});
  const cfg = readJson(join(REPO, 'demo-nexus.json'), null);
  const parts = {};
  await Promise.all(Object.entries(PARTS).map(async ([k, u]) => { parts[k] = await local(u); }));
  let pub;
  try { pub = cfg ? await nexusStatus(cfg) : { state: 'error', why: 'no demo-nexus.json' }; } catch (e) { pub = { state: 'error', why: e.message }; }
  const notReady = (pub.agents ?? []).filter((a) => !a.ready).map((a) => a.label ?? a.id);
  parts['Public page path'] = { ok: ['available', 'busy'].includes(pub.state), why: pub.state + (pub.why ? `: ${pub.why}` : '') };
  const intendedOff = policy.offer === false || (policy.state && policy.state !== 'accepting');
  const healthy = parts['Public page path'].ok;
  return { at: new Date().toISOString(), healthy, intendedOff, public: { state: pub.state, why: pub.why ?? null, endpoint: pub.endpoint ?? null, notReady }, parts };
}

function summary(c) {
  const bad = Object.entries(c.parts).filter(([, p]) => !p.ok).map(([k, p]) => `${k}: ${p.why}`);
  if (c.public.notReady.length) bad.push(`not ready: ${c.public.notReady.join(', ')}`);
  return bad.join('; ') || 'all parts answer';
}

function notify(title, message) {
  const q = (s) => `"${String(s).replace(/["\\]/g, '\\$&').slice(0, 240)}"`;
  execFile('/usr/bin/osascript', ['-e', `display notification ${q(message)} with title ${q(title)} sound name "Basso"`], () => {});
  const topic = readJson(CONFIG, {})?.ntfyTopic;
  if (typeof topic === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(topic))
    return fetch(`https://ntfy.sh/${topic}`, { method: 'POST', body: message, headers: { Title: title, Tags: 'video_game' }, signal: AbortSignal.timeout(10_000) }).catch(() => {});
}

async function run() {
  const prev = readJson(STATE, { status: 'unknown', since: null, consecutiveDown: 0, lastAlertAt: null });
  const c = await check();
  const consecutiveDown = c.healthy ? 0 : prev.consecutiveDown + 1;
  const status = c.intendedOff && !c.healthy ? 'off' : c.healthy ? 'up' : consecutiveDown >= DOWN_AFTER ? 'down' : (prev.status === 'unknown' ? 'unknown' : prev.status);
  const changed = status !== prev.status;
  const next = { status, since: changed ? c.at : prev.since ?? c.at, consecutiveDown, lastCheck: c, lastAlertAt: prev.lastAlertAt };
  const s = summary(c);
  if (changed) appendFileSync(LOG, JSON.stringify({ at: c.at, from: prev.status, to: status, detail: s }) + '\n');
  const remind = status === 'down' && prev.lastAlertAt && Date.now() - Date.parse(prev.lastAlertAt) > REMIND_MS;
  if ((changed && status === 'down') || remind) { await notify('Silicon Nexus is down', `Visitors can't start a Nexus game. ${s}`); next.lastAlertAt = c.at; }
  else if (changed && status === 'up' && prev.status === 'down') { await notify('Silicon Nexus is back', `Down since ${new Date(prev.since).toLocaleString()}. Visitors can start games again.`); next.lastAlertAt = c.at; }
  writeFileSync(STATE, JSON.stringify(next, null, 1));
  return next;
}

const cmd = process.argv[2] ?? 'status';
if (cmd === 'check') { const n = await run(); console.log(`${n.lastCheck.at} ${n.status} · ${summary(n.lastCheck)}`); }
else if (cmd === 'test') { await notify('Silicon Nexus watchdog', 'Test alert: this is how an outage will look.'); console.log('test alert sent'); }
else if (cmd === 'status') {
  const n = readJson(STATE, null);
  if (!n) { console.log('No check has run yet. Run: node tools/hapa/nexus-watch.mjs check'); process.exit(0); }
  const c = n.lastCheck, age = Math.round((Date.now() - Date.parse(c.at)) / 1000);
  console.log(`Silicon Nexus: ${n.status.toUpperCase()} since ${new Date(n.since).toLocaleString()} (last check ${age} s ago${age > 180 ? ' — the watchdog may not be running' : ''})`);
  for (const [k, p] of Object.entries(c.parts)) console.log(`  ${p.ok ? 'ok  ' : 'FAIL'} ${k}${p.ok ? '' : ` — ${p.why}`}`);
  if (c.public.notReady.length) console.log(`  not ready: ${c.public.notReady.join(', ')}`);
  const lines = existsSync(LOG) ? readFileSync(LOG, 'utf8').trim().split('\n').slice(-10) : [];
  if (lines.length) { console.log('Recent changes:'); for (const l of lines) { try { const e = JSON.parse(l); console.log(`  ${new Date(e.at).toLocaleString()}  ${e.from} → ${e.to}  ${e.detail}`); } catch { /* skip */ } } }
} else { console.error('usage: nexus-watch.mjs check|status|test'); process.exit(2); }
