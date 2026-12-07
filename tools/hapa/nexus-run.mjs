#!/usr/bin/env node
/**
 * Run one command as a child of Node, for launchd agents (nexus-services.mjs).
 *
 * macOS privacy controls judge a launchd job by the program launchd starts. Node already has access to
 * the folders these services live in; /bin/sh and the model lab's Python, started directly by launchd,
 * do not ("Operation not permitted"), and granting them would add another OS prompt. Started as Node's
 * child, the model hosts inherit Node's access. Signals are forwarded; the exit code is the child's.
 */
import { spawn } from 'node:child_process';

const [cmd, ...args] = process.argv.slice(2);
if (!cmd) { console.error('usage: nexus-run.mjs <command> [args…]'); process.exit(2); }
const child = spawn(cmd, args, { stdio: 'inherit' });
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => child.kill(s));
child.on('error', (e) => { console.error(`nexus-run: ${e.message}`); process.exit(127); });
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 128 : 1)));
