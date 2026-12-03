#!/usr/bin/env node
/**
 * Export the browser demo's allowlisted media from their owners (WEB-04/06, RED-01/02, MUS-01/02).
 *
 * Inputs (local owner stores; originals stay there):
 *  - Red: Harbor's pinned renderer binding (`docs/current-red-binding.json`, owner root from
 *    `data/current-avatar-owner.json`) — the Mesh Avatar package `red-pose-art@2026-11-02.1` and its
 *    renderer modules — plus Harbor's RedPlayer puppet and the core modules it imports.
 *  - Music: three Dear Papa / Echo Album recordings from Avatar Builder's song store, by stable card ID.
 *
 * Output: `demo-media/` (the demo build's public directory), one deliberate web rendition set:
 *  - renderer modules copied byte-for-byte (each source SHA-256 verified against the owner's lock);
 *  - pose-art PNGs re-encoded as WebP (quality 92, same 1122×1402 pixels) and served at the package's
 *    contractual `.png` paths, because the owner's package contract and renderer name those paths;
 *    browsers decode images by content. Each asset records its source path, bytes and SHA-256;
 *  - JSON assets copied byte-for-byte;
 *  - the three MP3s copied byte-for-byte (no transcode);
 *  - `demo-media/MANIFEST.json`: every published file with bytes/SHA-256, lineage, credits and terms.
 * Re-running reuses an output whose recorded source digest is unchanged (no repeated encoding).
 *
 *   node tools/hapa/export-demo-media.mjs           export
 *   node tools/hapa/export-demo-media.mjs --check   verify demo-media/ against its manifest (no owners needed)
 */
import { exportDemoMesh } from './export-demo-mesh.mjs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = join(ROOT, 'demo-media');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const MIB = 1024 * 1024;
const BUDGET = { site: 100 * MIB, red: 35 * MIB, music: 30 * MIB, boot: 20 * MIB };

if (process.argv.includes('--check')) {
  const m = JSON.parse(readFileSync(join(OUT, 'MANIFEST.json'), 'utf8'));
  const bad = [];
  for (const f of m.files) { const p = join(OUT, f.path); if (!existsSync(p)) { bad.push(`missing ${f.path}`); continue; } const b = readFileSync(p); if (b.length !== f.bytes || sha(b) !== f.sha256) bad.push(`changed ${f.path}`); }
  if (!m.avatars || !['avatar-39', 'avatar-46'].every((id) => m.avatars.some((a) => a.avatarId === id))) bad.push('Thor or Leo rendition missing');
  if ((m.totals.meshAvatars ?? Infinity) > 12 * MIB) bad.push('Thor/Leo exceeds its declared budget');
  if (m.music.tracks.length !== 3) bad.push(`expected 3 tracks, found ${m.music.tracks.length}`);
  if (m.totals.red > BUDGET.red || m.totals.music > BUDGET.music) bad.push('media exceeds its declared budget');
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  console.log(`demo media ok: ${m.files.length} files · Red ${(m.totals.red / MIB).toFixed(1)} MiB · music ${(m.totals.music / MIB).toFixed(1)} MiB`);
  process.exit(0);
}

const HARBOR = process.env.HAPA_HARBOR_ROOT ?? join(homedir(), 'Documents/Codex/2026-06-29/can/work/hapa-harbor-storefront');
const BUILDER = process.env.HAPA_AVATAR_BUILDER_ROOT ?? join(homedir(), 'Desktop/hapa-avatar-builder');
const REGISTRY_DB = process.env.HAPA_SONG_REGISTRY_DB ?? join(homedir(), 'Desktop/hapa-song-registry/data/hapa_registry.sqlite');
const TRACKS = ['dear-papa-song-red', 'dear-papa-song-blue', 'dear-papa-song-green'];

const files = []; // published files
const prior = existsSync(join(OUT, 'MANIFEST.json')) ? JSON.parse(readFileSync(join(OUT, 'MANIFEST.json'), 'utf8')) : null;
const priorBy = new Map((prior?.files ?? []).map((f) => [f.path, f]));
function publish(path, bytes, extra = {}) {
  const to = join(OUT, path);
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, bytes);
  const f = { path, bytes: bytes.length, sha256: sha(bytes), ...extra };
  files.push(f);
  return f;
}
function verified(file, want, label) {
  const b = readFileSync(file);
  if ((want.bytes != null && b.length !== want.bytes) || (want.sha256 && sha(b) !== want.sha256)) throw Error(`${label}: owner file does not match its recorded digest`);
  return b;
}

// --- Red ---------------------------------------------------------------------------------------
const lock = JSON.parse(readFileSync(join(HARBOR, 'docs/current-red-binding.json'), 'utf8'));
const ownerRoot = JSON.parse(readFileSync(join(HARBOR, 'data/current-avatar-owner.json'), 'utf8')).root;
if (lock.version !== 'hapa.harbor-renderer-binding.v1') throw Error('unexpected Harbor binding version');
const harborCommit = (() => { try { return execFileSync('git', ['-C', HARBOR, 'rev-parse', 'HEAD']).toString().trim(); } catch { return null; } })();
const redModules = [];
let pkgSource = null;
for (const e of lock.entries) {
  const b = verified(join(ownerRoot, e.file), e, e.url);
  if (e.url === '/v1/avatar-package') { pkgSource = { bytes: b, entry: e }; continue; }
  redModules.push(publish(`red${e.url}`, b, { kind: 'renderer-module', owner: lock.owner, source: { file: e.file, bytes: e.bytes, sha256: e.sha256 } }));
}
// Harbor's RedPlayer and the core modules it imports (owner: Harbor), byte-for-byte
for (const rel of ['puppet/red-player.mjs', 'puppet/audio-readiness.mjs', 'core/mouth-timeline.mjs', 'core/performance-score.mjs', 'core/drive-contract.mjs']) {
  const b = readFileSync(join(HARBOR, rel));
  redModules.push(publish(`red/${rel}`, b, { kind: 'renderer-module', owner: 'hapa-harbor-storefront', source: { file: rel, commit: harborCommit, bytes: b.length, sha256: sha(b) } }));
}
const pkg = JSON.parse(pkgSource.bytes);
if (pkg.revision !== lock.packageRevision || pkg.renderer !== lock.renderer) throw Error('package does not match the Harbor lock');
const mapped = (p) => (p.startsWith('app/') ? `apps/drive/${p.slice(4)}` : p.startsWith('projects/') ? `upstream/${p}` : null);
const pyEncode = `import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]); im.load()\nassert im.size==(1122,1402), im.size\nim.save(sys.argv[2],'WEBP',quality=92,method=6)\n`;
const encoder = execFileSync('python3', ['-c', 'import PIL;from PIL import features;print("Pillow "+PIL.__version__+" libwebp "+str(features.version("webp")))']).toString().trim();
const assets = [];
for (const a of pkg.assets) {
  const src = join(ownerRoot, mapped(a.path));
  const orig = verified(src, a, a.path);
  const out = `red/${a.path}`;
  let bytes;
  if (a.path.endsWith('.png')) {
    const reuse = priorBy.get(out);
    if (reuse?.source?.sha256 === a.sha256 && existsSync(join(OUT, out)) && sha(readFileSync(join(OUT, out))) === reuse.sha256) bytes = readFileSync(join(OUT, out));
    else { const tmp = join(OUT, '.encode.webp'); mkdirSync(OUT, { recursive: true }); execFileSync('python3', ['-c', pyEncode, src, tmp]); bytes = readFileSync(tmp); execFileSync('rm', ['-f', tmp]); }
  } else bytes = orig;
  // JSON: local machine paths in provenance fields (never read by the renderer) become file names
  let transform = a.path.endsWith('.png') ? 'webp-q92' : 'none';
  // and owner-root URLs ("/app/…", "/projects/…", read as <img src>) become page-relative ("red/app/…"),
  // which resolve beneath any base path because the game page is the site root
  const text = orig.toString();
  if (a.path.endsWith('.json') && (/"\/(Users|private|home)\//.test(text) || /"\/(app|projects)\//.test(text))) {
    const fix = (v) => (typeof v === 'string' && /^\/(Users|private|home)\//.test(v) ? `local:${v.split('/').pop()}` : typeof v === 'string' && /^\/(app|projects)\//.test(v) ? `red${v}` : Array.isArray(v) ? v.map(fix) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)])) : v);
    bytes = Buffer.from(JSON.stringify(fix(JSON.parse(text))));
    transform = [/"\/(Users|private|home)\//.test(text) ? 'redact-local-paths' : null, /"\/(app|projects)\//.test(text) ? 'owner-root-urls-to-page-relative' : null].filter(Boolean).join('+');
  }
  const f = publish(out, bytes, { kind: 'avatar-asset', codec: a.path.endsWith('.png') ? 'image/webp (quality 92) at the contractual .png path' : transform === 'none' ? 'unchanged' : `JSON (${transform})`, source: { path: a.path, bytes: a.bytes, sha256: a.sha256 } });
  assets.push({ path: a.path, bytes: f.bytes, sha256: f.sha256, source: { bytes: a.bytes, sha256: a.sha256, transform } });
}
const webPkg = { ...pkg, assets, webRendition: { schema: 'hapa.versus.avatar-web-rendition/1', id: `${pkg.id}@${pkg.revision}+web-q92`, note: 'Browser demo rendition of the owner package: pose-art PNGs re-encoded as WebP quality 92 at identical pixel dimensions and paths; JSON unchanged except local machine paths in provenance fields (reduced to file names) and owner-root image URLs (made page-relative). Renderer and controls unchanged.', sourcePackage: { owner: lock.owner, id: pkg.id, revision: pkg.revision, renderer: pkg.renderer, sha256: pkgSource.entry.sha256, bytes: pkgSource.entry.bytes }, encoder } };
publish('red/v1/avatar-package.json', Buffer.from(`${JSON.stringify(webPkg, null, 1)}\n`), { kind: 'avatar-package', source: { owner: lock.owner, file: pkgSource.entry.file, sha256: pkgSource.entry.sha256 } });

// --- Music ---------------------------------------------------------------------------------------
const store = JSON.parse(readFileSync(join(BUILDER, 'data/hapa-songs-store.json'), 'utf8'));
const songbook = JSON.parse(readFileSync(join(BUILDER, 'data/dear-papa-songbook.json'), 'utf8'));
const registryRow = (id) => {
  try { const out = execFileSync('sqlite3', ['-json', REGISTRY_DB, `select id,title,created_at,duration,model,model_version,authors_json from songs where id='${id.replace(/[^a-f0-9-]/g, '')}'`]).toString(); return JSON.parse(out || '[]')[0] ?? null; } catch { return null; }
};
const tracks = [];
for (const cardId of TRACKS) {
  const s = store.songs.find((x) => x.id === cardId);
  if (!s) throw Error(`song card ${cardId} not found`);
  const a = s.audio;
  const b = readFileSync(a.mp3Path);
  const reg = registryRow(a.registryTrackId);
  if (!reg) throw Error(`${cardId}: Song Registry recording ${a.registryTrackId} not found`);
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,bit_rate:stream=codec_name,sample_rate,channels', '-of', 'json', a.mp3Path]).toString());
  const f = publish(`music/${s.songId}.mp3`, b, { kind: 'music', source: { recordingId: a.registryTrackId, file: 'owner MP3 (Avatar Builder song store)', sha256: sha(b) } });
  tracks.push({
    title: s.title, album: `${songbook.album.title} (Echo Album)`, albumId: songbook.album.id, trackNumber: s.trackNumber, songCardId: s.id,
    recordingId: a.registryTrackId, recordingVersion: `${reg.model} ${reg.model_version}`, registryCreatedAt: reg.created_at,
    credits: { author: s.author, recordedAuthors: JSON.parse(reg.authors_json ?? '[]'), performancePerspective: s.performancePerspective?.avatarName ?? null, generator: { name: 'Suno', model: reg.model, version: reg.model_version } },
    lineage: { songStore: 'hapa-avatar-builder data/hapa-songs-store.json', registry: 'Hapa Song Registry songs table', sourcePlaylist: songbook.album.sourceUrl, lyricsSourceId: s.lineage?.lyricsSourceId ?? null, transcode: 'none (owner MP3 copied byte-for-byte)' },
    terms: { ownerRightsStatus: s.attribution?.rightsStatus ?? songbook.album.rightsStatus, distribution: 'Shared by the author, Calder, for listening in the Hapa Versus browser demo. No other licence is granted by this demo; the owner record names a Creative Commons status without stating which licence.' },
    audio: { url: f.path, bytes: f.bytes, sha256: f.sha256, codec: probe.streams[0].codec_name, sampleRate: Number(probe.streams[0].sample_rate), channels: probe.streams[0].channels, bitRate: Number(probe.format.bit_rate), durationSeconds: Number(Number(probe.format.duration).toFixed(3)) },
  });
}
const sum = (pred) => files.filter(pred).reduce((n, f) => n + f.bytes, 0);
const totals = { red: sum((f) => f.path.startsWith('red/')), music: sum((f) => f.path.startsWith('music/')) };
totals.all = totals.red + totals.music;
if (totals.red > BUDGET.red || totals.music > BUDGET.music) throw Error(`over budget: Red ${totals.red} / music ${totals.music}`);
publish('music/playlist.json', Buffer.from(`${JSON.stringify({ schema: 'hapa.versus.bundled-playlist/1', id: 'echo-demo-1', title: 'Echo Album · demo selection', tracks }, null, 1)}\n`), { kind: 'playlist' });
const manifest = {
  schema: 'hapa.versus.demo-media/1',
  note: 'The allowlisted media of the Hapa Versus browser demo. Originals stay with their owners; this is one web rendition set. Generated by tools/hapa/export-demo-media.mjs; do not edit by hand.',
  budgets: BUDGET, totals,
  red: { avatarId: pkg.avatarId, package: `${pkg.id}@${pkg.revision}`, renderer: pkg.renderer, rendition: webPkg.webRendition.id, owner: lock.owner, harborBinding: { file: 'docs/current-red-binding.json', commit: harborCommit }, modules: redModules.length, assets: assets.length },
  music: { playlist: 'music/playlist.json', tracks: tracks.map((t) => ({ title: t.title, recordingId: t.recordingId, songCardId: t.songCardId, sha256: t.audio.sha256 })) },
  files,
};
writeFileSync(join(OUT, 'MANIFEST.json'), `${JSON.stringify(manifest, null, 1)}\n`);
console.log(JSON.stringify({ files: files.length, red: totals.red, music: totals.music, encoder }));

exportDemoMesh();
