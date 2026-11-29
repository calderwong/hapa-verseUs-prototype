/**
 * Pre-registered experiment plans (node only). A plan restatement (`experiment-plan/1`, JSON) lives
 * beside its frozen Markdown registration in tools/hapa/experiments/ and pins that file's sha256;
 * `planFor` returns the restatement for a run with the pin re-checked against the file as it is now.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

export function plansIn(repo) {
  const dir = join(repo, 'tools/hapa/experiments');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => { try { return JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { return null; } }).filter((p) => p?.schema === 'hapa.versus.experiment-plan/1');
}

export function registrationOf(repo, plan) {
  const file = join(repo, plan.registration.file);
  if (!existsSync(file)) return { sha256: null, matches: false };
  const sha256 = createHash('sha256').update(readFileSync(file)).digest('hex');
  return { sha256, matches: sha256 === plan.registration.sha256 };
}

/** @returns {{ plan: object, registration: { sha256: string|null, matches: boolean } } | null} */
export function planFor(repo, runId) {
  const plan = plansIn(repo).find((p) => p.runId === runId);
  return plan ? { plan, registration: registrationOf(repo, plan) } : null;
}
