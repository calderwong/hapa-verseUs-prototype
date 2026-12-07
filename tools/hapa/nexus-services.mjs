#!/usr/bin/env node
/**
 * Keep Silicon Nexus running as macOS launchd user agents, independent of any terminal or agent session.
 *
 *   node tools/hapa/nexus-services.mjs install     write the agents to ~/Library/LaunchAgents and start them
 *   node tools/hapa/nexus-services.mjs status      launchd state of each agent
 *   node tools/hapa/nexus-services.mjs restart <name>|all
 *   node tools/hapa/nexus-services.mjs uninstall   stop the agents and remove their files
 *
 * Six agents (label ai.hapa.versus.<name>):
 *   model-qwen4, model-ornith, model-inkling   the avatars' MLX model hosts (Harness scripts/start-mlx-game-host.sh)
 *   harness                                    the Versus Harness supervisor on 127.0.0.1:61290
 *   nexus-host                                 tools/hapa/nexus-host.mjs serve --tunnel (127.0.0.1:5310 + quick tunnel)
 *   watch                                      tools/hapa/nexus-watch.mjs once a minute (alerts when the public path is down)
 *
 * The first five restart when they exit (KeepAlive) and start at login. Hosting policy (offer, pause,
 * drain) is unchanged and still set with `npm run nexus:host -- …`. Logs: ~/Library/Logs/hapa-versus-nexus/.
 * The plists hold paths and environment only: no token or key (the host and Harness read theirs from
 * their own state directories).
 */
import { writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HOME = homedir();
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const HARNESS = process.env.HAPA_HARNESS_DIR ?? join(HOME, 'Documents/Codex/2026-11-23/files-mentioned-by-the-user-hapa/outputs/hapa-harness');
const HSTATE = join(HOME, '.hapa-harness-versus');
const NODE = process.execPath;
const LOGS = join(HOME, 'Library/Logs/hapa-versus-nexus');
const AGENTS_DIR = join(HOME, 'Library/LaunchAgents');
const UID = process.getuid();
const PATH = '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin';

// Model hosts start as Node's children (nexus-run.mjs): see the note there on macOS folder access.
const model = (m) => [NODE, join(REPO, 'tools/hapa/nexus-run.mjs'), '/bin/sh', join(HARNESS, 'scripts/start-mlx-game-host.sh'), m];
/** name → { args, cwd, env, keepAlive, interval } */
export const SERVICES = {
  'model-qwen4': { args: model('qwen4'), cwd: HARNESS },
  'model-ornith': { args: model('ornith'), cwd: HARNESS },
  'model-inkling': { args: model('inkling'), cwd: HARNESS },
  harness: { args: [NODE, 'src/server.mjs'], cwd: HARNESS, env: { HAPA_HARNESS_STATE: HSTATE, HAPA_HARNESS_PORT: '61290',
    HAPA_HARNESS_GAME_CONFIG: join(HSTATE, 'private/game-participant.json'), HAPA_HARNESS_CAPTURE_CONFIG: join(HSTATE, 'private/second-brain-capture.json') } },
  'nexus-host': { args: [NODE, 'tools/hapa/nexus-host.mjs', 'serve', '--tunnel'], cwd: REPO },
  watch: { args: [NODE, 'tools/hapa/nexus-watch.mjs', 'check'], cwd: REPO, keepAlive: false, interval: 60 },
};
const label = (n) => `ai.hapa.versus.${n}`;
const plistPath = (n) => join(AGENTS_DIR, `${label(n)}.plist`);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function plist(name, s) {
  const env = { PATH, NODE_NO_WARNINGS: '1', ...(s.env ?? {}) };
  const keep = s.keepAlive === false ? '' : '  <key>KeepAlive</key><true/>\n  <key>ThrottleInterval</key><integer>15</integer>\n';
  const every = s.interval ? `  <key>StartInterval</key><integer>${s.interval}</integer>\n` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${label(name)}</string>
  <key>ProgramArguments</key>
  <array>
${s.args.map((a) => `    <string>${esc(a)}</string>`).join('\n')}
  </array>
  <key>WorkingDirectory</key><string>${esc(s.cwd)}</string>
  <key>EnvironmentVariables</key>
  <dict>
${Object.entries(env).map(([k, v]) => `    <key>${k}</key><string>${esc(v)}</string>`).join('\n')}
  </dict>
  <key>RunAtLoad</key><true/>
${keep}${every}  <key>ProcessType</key><string>${name.startsWith('model-') ? 'Standard' : 'Background'}</string>
  <key>StandardOutPath</key><string>${esc(join(LOGS, `${name}.log`))}</string>
  <key>StandardErrorPath</key><string>${esc(join(LOGS, `${name}.log`))}</string>
</dict>
</plist>
`;
}
const launchctl = (...a) => { try { return execFileSync('/bin/launchctl', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return `${e.stdout ?? ''}${e.stderr ?? ''}`; } };
const loaded = (n) => !/Could not find service/.test(launchctl('print', `gui/${UID}/${label(n)}`));
function info(n) {
  const out = launchctl('print', `gui/${UID}/${label(n)}`);
  if (/Could not find service/.test(out)) return { name: n, installed: existsSync(plistPath(n)), loaded: false };
  const pick = (k) => new RegExp(`\\n\\s*${k} = ([^\\n]+)`).exec(out)?.[1] ?? null;
  return { name: n, installed: true, loaded: true, state: pick('state'), pid: pick('pid'), lastExit: pick('last exit code'), runs: pick('runs') };
}

const [cmd = 'status', arg] = process.argv.slice(2);
const names = Object.keys(SERVICES);
if (cmd === 'install') {
  mkdirSync(LOGS, { recursive: true }); mkdirSync(AGENTS_DIR, { recursive: true });
  for (const n of names) {
    if (loaded(n)) { launchctl('bootout', `gui/${UID}/${label(n)}`); for (let i = 0; i < 40 && loaded(n); i++) execFileSync('/bin/sleep', ['0.25']); }
    writeFileSync(plistPath(n), plist(n, SERVICES[n]), { mode: 0o644 });
    const r = launchctl('bootstrap', `gui/${UID}`, plistPath(n));
    console.log(`${label(n)}: ${r.trim() || 'started'}`);
  }
} else if (cmd === 'uninstall') {
  for (const n of names) { if (loaded(n)) launchctl('bootout', `gui/${UID}/${label(n)}`); rmSync(plistPath(n), { force: true }); console.log(`${label(n)}: removed`); }
} else if (cmd === 'restart') {
  for (const n of arg === 'all' || !arg ? names : [arg]) { if (!SERVICES[n]) { console.error(`unknown service ${n}`); process.exit(2); } console.log(`${label(n)}: ${launchctl('kickstart', '-k', `gui/${UID}/${label(n)}`).trim() || 'restarted'}`); }
} else if (cmd === 'status') {
  for (const n of names) { const i = info(n); console.log(`${n.padEnd(14)} ${i.loaded ? `${i.state}${i.pid ? ` pid ${i.pid}` : ''} · runs ${i.runs ?? '?'} · last exit ${i.lastExit ?? '-'}` : i.installed ? 'installed, not loaded' : 'not installed'}`); }
} else { console.error('usage: nexus-services.mjs install|status|restart <name>|all|uninstall'); process.exit(2); }
