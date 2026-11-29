#!/usr/bin/env node
/**
 * Measure and interpret a pre-registered experiment from its journal (no model, no controller).
 * Usage: node measure.mjs <runId> [plan.json]   (default plan: queen-advance-plan.v1.json)
 * Prints { measurement, verdict } — the verdict applies the plan's frozen rule (experiment-verdict/1).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { integrityOf } from '../../../src/hapa/competition/journal.js';
import { measureExperiment, interpretExperiment } from '../../../src/hapa/competition/experiment.js';

const [id, planFile = new URL('./queen-advance-plan.v1.json', import.meta.url).pathname] = process.argv.slice(2);
const recs = readFileSync(join(process.env.HAPA_COMPETITION_DIR ?? join(homedir(), '.hapa-versus-competition'), 'runs', id, 'records.ndjson'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const integ = integrityOf(recs);
if (!integ.ok) { console.error(`quarantined: journal integrity fault (${integ.faults[0].fault})`); process.exit(3); }
const plan = JSON.parse(readFileSync(planFile, 'utf8'));
const measurement = measureExperiment(recs, plan);
console.log(JSON.stringify({ measurement, verdict: interpretExperiment(plan, measurement) }, null, 1));
