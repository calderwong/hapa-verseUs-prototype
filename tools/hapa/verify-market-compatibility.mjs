#!/usr/bin/env node
/** Recompute older decks' authoritative replay bytes from the combined rules, without old asset packs. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifyReplay } from '../../src/hapa/rules/session.js';

const sets = {};
for (const arg of process.argv.slice(2)) {
  const delim = arg.indexOf('=');
  if (delim < 1) throw Error('Supply replay sets as label=directory');
  const label = arg.slice(0, delim), dir = arg.slice(delim + 1);
  const rows = [];
  for (const file of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const bytes = readFileSync(join(dir, file));
    const replay = JSON.parse(bytes);
    if (replay.kind !== 'hapa-versus-replay') continue;
    const report = verifyReplay(replay);
    if (!report.ok) throw Error(label + '/' + file + ': ' + JSON.stringify(report));
    rows.push({ file, sha256: createHash('sha256').update(bytes).digest('hex'), finalFingerprint: report.finalFingerprint });
  }
  if (!rows.length) throw Error('No replay files in ' + label);
  sets[label] = rows;
}
if (!Object.keys(sets).length) throw Error('No replay sets supplied');
console.log(JSON.stringify({ sets, verified: Object.values(sets).flat().length }, null, 2));
