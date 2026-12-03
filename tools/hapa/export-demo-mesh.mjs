#!/usr/bin/env node
/** Export only the existing Thor/Leo renderer dependency closure, not their source/reference art.
 * One serial Pillow encoder, 60 s per file; input PNGs are read in place, never copied locally.
 * Reuse digest-identical WebP outputs. New media <=12 MiB combined; whole site remains <=100 MiB.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
const ROOT = resolve(import.meta.dirname, '../..'), OUT = join(ROOT, 'demo-media');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const CAP = 12 * 1024 * 1024;
const IDS = { thor: 'avatar-39', leo: 'avatar-46' };
const privatePath = /^\/(Users|private|home)\//;
export function exportDemoMesh() {
  const manifestPath = join(OUT, 'MANIFEST.json');
  const m = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const prior = new Map(m.files.map((f) => [f.path, f]));
  const files = [], avatars = []; let bytes = 0;
  function publish(path, data, source, kind) {
    bytes += data.length; if (bytes > CAP) throw Error('Thor/Leo export exceeds 12 MiB');
    const to = join(OUT, path); mkdirSync(dirname(to), { recursive: true });
    if (!existsSync(to) || sha(readFileSync(to)) !== sha(data)) writeFileSync(to, data);
    files.push({ path, bytes: data.length, sha256: sha(data), kind, owner: 'hapa-mesh-avatar', source });
  }
  for (const [who, id] of Object.entries(IDS)) {
    const owner = join(process.env.HAPA_MESH_AVATAR_ROOT ?? join(homedir(), 'hapa-mesh-avatar'), 'apps/player', who);
    const packageBytes = readFileSync(join(owner, `${who}-package.json`)), pkg = JSON.parse(packageBytes);
    if (pkg.avatarId !== id || pkg.revision !== '2026-11-17.1') throw Error(`Unexpected ${who} owner package`);
    const known = new Map(pkg.assets.map((a) => [a.path, a]));
    const read = (p) => { const b = readFileSync(join(owner, p)), a = known.get(p); if (!a || sha(b) !== a.sha256 || b.length !== a.bytes) throw Error(`${who}/${p} differs from the owner digest`); return b; };
    const rig = JSON.parse(read('rig.json')), expressions = JSON.parse(read('expressions.json'));
    const paths = new Set();
    function collect(v) { if (Array.isArray(v)) v.forEach(collect); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === 'path' && typeof x === 'string') paths.add(x); collect(x); } }
    collect(rig); collect(expressions);
    if (paths.size !== 5 || [...paths].some((p) => !/^assets\/[a-z0-9-]+\.png$/.test(p))) throw Error('Unexpected renderer asset closure');
    for (const p of paths) {
      const source = known.get(p); read(p); // verify the retained owner bytes before reuse or encoding
      const out = `mesh/${who}/${p.replace(/\.png$/, '.webp')}`, prev = prior.get(out);
      let b;
      if (prev?.source?.sha256 === source.sha256 && existsSync(join(OUT, out)) && sha(readFileSync(join(OUT, out))) === prev.sha256) b = readFileSync(join(OUT, out));
      else b = execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]);im.load()\nassert im.width*im.height<=16777216\nim.save(sys.stdout.buffer,"WEBP",quality=92,method=6)\n', join(owner, p)], { timeout: 60000, maxBuffer: CAP });
      publish(out, b, { path: p, ...source, transform: 'WebP q92; original dimensions and alpha retained' }, 'avatar-asset');
    }
    const fix = (v) => typeof v === 'string' ? privatePath.test(v) ? `local:${v.split('/').pop()}` : paths.has(v) ? v.replace(/\.png$/, '.webp') : v : Array.isArray(v) ? v.map(fix) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)])) : v;
    for (const [file, value] of [['rig.json', rig], ['expressions.json', expressions]]) publish(`mesh/${who}/${file}`, Buffer.from(JSON.stringify(fix(value))), { ...known.get(file), transform: 'image URLs to WebP; local paths redacted' }, 'avatar-rig');
    publish(`mesh/${who}/renderer.mjs`, read('renderer.mjs'), known.get('renderer.mjs'), 'renderer-module');
    const exported = files.filter((f) => f.path.startsWith(`mesh/${who}/`)).map((f) => ({ path: f.path.slice(`mesh/${who}/`.length), bytes: f.bytes, sha256: f.sha256 }));
    const webPkg = { version: pkg.version, id: pkg.id, revision: pkg.revision, avatarId: pkg.avatarId, displayName: pkg.displayName, renderer: pkg.renderer, species: pkg.species, status: pkg.status, canvas: pkg.canvas, controls: pkg.controls, voice: pkg.voice, authorship: pkg.authorship, assets: exported,
      webRendition: { schema: 'hapa.versus.avatar-web-rendition/1', id: `${pkg.id}@${pkg.revision}+web-q92`, sourcePackage: { owner: 'hapa-mesh-avatar', file: `${who}-package.json`, sha256: sha(packageBytes) }, note: 'Owner renderer byte-identical. Only five runtime images and two rig documents exported; reference/source art and owner tools are excluded. Images use WebP q92 at original dimensions.' } };
    publish(`mesh/${who}/${who}-package.json`, Buffer.from(JSON.stringify(webPkg, null, 1)+'\n'), { file: `${who}-package.json`, sha256: sha(packageBytes) }, 'avatar-package');
    avatars.push({ avatarId: id, name: who, package: `${pkg.id}@${pkg.revision}`, renderer: pkg.renderer, assets: exported.length });
  }
  m.files = [...m.files.filter((f) => !f.path.startsWith('mesh/')), ...files]; m.avatars = avatars;
  m.budgets.meshAvatars = CAP; m.totals.meshAvatars = bytes; m.totals.all = m.files.reduce((n, f) => n + f.bytes, 0);
  writeFileSync(manifestPath, JSON.stringify(m, null, 1)+'\n');
  console.log(`Thor + Leo: ${files.length} runtime files, ${(bytes / 1048576).toFixed(2)} MiB; owner renderer bytes verified`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) exportDemoMesh();
