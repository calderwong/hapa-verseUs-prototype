#!/usr/bin/env node
/**
 * Check the built browser demo (dist-demo/) before deployment (WEB-04/06, RED-06, MUS-07):
 *  - the game page is the site root and carries the Red import map beneath the base path;
 *  - every allowlisted media file is present with its manifest digest (a missing required Red
 *    asset or song fails release even though the game could still run);
 *  - the site stays within its declared byte budget;
 *  - no private machine path, token or local owner credential is published.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = join(ROOT, 'dist-demo');
const BASE = process.env.HAPA_DEMO_BASE ?? '/hapa-verseUs-prototype/';
const MIB = 1024 * 1024, SITE_BUDGET = 100 * MIB;
const bad = [];
const html = existsSync(join(OUT, 'index.html')) ? readFileSync(join(OUT, 'index.html'), 'utf8') : (bad.push('no index.html at the site root'), '');
if (html && !html.includes('type="importmap"')) bad.push('index.html has no import map for the bundled Red renderer');
if (html && !html.includes(`"/projects/":"${BASE}red/projects/"`)) bad.push(`the import map does not point beneath ${BASE}`);
if (html && !new RegExp(`src="${BASE}assets/[^"]+\\.js"`).test(html)) bad.push(`the page script is not beneath ${BASE}`);
const m = JSON.parse(readFileSync(join(ROOT, 'demo-media/MANIFEST.json'), 'utf8'));
for (const f of m.files) {
  const p = join(OUT, f.path);
  if (!existsSync(p)) { bad.push(`missing ${f.path}`); continue; }
  const b = readFileSync(p);
  if (b.length !== f.bytes || createHash('sha256').update(b).digest('hex') !== f.sha256) bad.push(`changed ${f.path}`);
}
if (!existsSync(join(OUT, 'mesh-frame.html'))) bad.push('missing bundled Mesh Avatar frame');
for (const who of ['thor', 'leo']) if (!existsSync(join(OUT, `mesh/${who}/${who}-package.json`))) bad.push(`missing ${who} package`);
let total = 0;
const PRIVATE = /\/Users\/[a-z]|\/private\/(tmp|var)\/|operator\.token|api-token|Bearer [A-Za-z0-9._-]{16}|BEGIN [A-Z ]*PRIVATE KEY/;
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else { total += statSync(p).size; if (/\.(js|html|css|json|mjs|map)$/.test(e.name) && PRIVATE.test(readFileSync(p, 'utf8'))) bad.push(`private path or credential pattern in ${p.slice(OUT.length + 1)}`); } } };
walk(OUT);
if (total > SITE_BUDGET) bad.push(`site is ${(total / MIB).toFixed(1)} MiB, over the ${SITE_BUDGET / MIB} MiB budget`);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`demo site ok: ${(total / MIB).toFixed(1)} MiB · ${m.files.length} media files verified · Red ${m.red.package} · ${m.music.tracks.map((t) => t.title).join(', ')}`);
