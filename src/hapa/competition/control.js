/**
 * Durable, monotonic run control (AI competition review 01, AI-R05). Node only.
 *
 * Start and Stop are intents with generations, written atomically beside the run. A start takes a
 * generation above every earlier start and stop; a stop names the latest start generation. A runner
 * for generation g stops (or never begins) once a stop with generation ≥ g exists, so a Stop that
 * arrives before a delayed child has started cannot be erased by that child. Requested and
 * confirmed states are reported separately: confirmation comes from the journal (run_stopped /
 * run_finished), not from the intent.
 */
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const read = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const write = (f, v) => { const tmp = `${f}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify(v)); renameSync(tmp, f); };

export function readControl(dir) {
  const start = read(join(dir, 'start.json')), stop = read(join(dir, 'stop.json'));
  return { startGen: start?.gen ?? 0, startAt: start?.at ?? null, stopGen: stop?.gen ?? 0, stopAt: stop?.at ?? null };
}
/** Record a start intent; returns its generation. */
export function requestStart(dir, by = 'cli') {
  mkdirSync(dir, { recursive: true });
  const c = readControl(dir), gen = Math.max(c.startGen, c.stopGen) + 1;
  write(join(dir, 'start.json'), { gen, at: new Date().toISOString(), by });
  return gen;
}
/** Record a stop intent covering every start so far; idempotent. */
export function requestStop(dir, by = 'cli') {
  mkdirSync(dir, { recursive: true });
  const c = readControl(dir), gen = Math.max(c.startGen, c.stopGen);
  write(join(dir, 'stop.json'), { gen, at: new Date().toISOString(), by });
  return gen;
}
export const stopFor = (dir, gen) => () => readControl(dir).stopGen >= gen;
export const hasStart = (dir) => existsSync(join(dir, 'start.json'));
