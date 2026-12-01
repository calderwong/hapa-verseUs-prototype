// Browser demo surface (docs/requirements/2026-12-01-browser-demo-and-nexus-agents.md): the bundled
// Echo playlist through the existing Soundtrack (MUS-01/03/06), and the allowlisted engine export and
// media manifests the Pages build depends on (WEB-06, RED-01). Audio and fetch are fixtures here;
// real playback, rendering and the deployed URL are proved in the browser journeys, not by this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

class FakeAudio extends EventTarget {
  constructor() { super(); this.paused = true; this.ended = false; this.currentTime = 0; this.duration = 100; this.volume = 1; this.readyState = 1; this._src = null; }
  set src(v) { this._src = v; } get src() { return this._src; }
  getAttribute(k) { return k === 'src' ? this._src : null; }
  removeAttribute() { this._src = null; } load() {}
  play() { this.paused = false; queueMicrotask(() => this.dispatchEvent(new Event('playing'))); return Promise.resolve(); }
  pause() { this.paused = true; }
}
globalThis.Audio = FakeAudio;
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const ROOT = new URL('../../', import.meta.url);
const playlist = JSON.parse(readFileSync(new URL('demo-media/music/playlist.json', ROOT), 'utf8'));
const requested = [];
globalThis.fetch = async (url) => {
  requested.push(String(url));
  if (String(url).endsWith('music/playlist.json')) return new Response(JSON.stringify(playlist), { status: 200, headers: { 'Content-Type': 'application/json' } });
  throw Error(`the demo must not request ${url}`);
};
const { Soundtrack } = await import('../../src/hapa/presentation/soundtrack.js');
const { bundledMusic } = await import('../../src/hapa/demo/bundled-music.js');

test('MUS-01/02: exactly three Echo Album recordings with recording IDs, credits, terms and digests', () => {
  assert.equal(playlist.tracks.length, 3);
  for (const t of playlist.tracks) {
    assert.match(t.recordingId, /^[0-9a-f-]{36}$/);
    assert.match(t.album, /Dear Papa/);
    assert.equal(t.credits.author, 'Calder');
    assert.ok(t.terms.distribution && t.terms.ownerRightsStatus);
    assert.match(t.audio.sha256, /^[0-9a-f]{64}$/);
    assert.match(t.audio.url, /^music\/[a-z]+\.mp3$/, 'a relative URL beneath the deployment base');
  }
});

test('MUS-03/06: the Soundtrack plays the bundled playlist from static files; no owner route, no Keep', async () => {
  const m = new Soundtrack({ sessionId: 's', epoch: 1, listener: { library: 'demo-listener', seat: 'A', label: 'You' }, controller: true, source: bundledMusic });
  const q = await m.prepare([{ library: 'echo', participant: { seat: 'B', avatarId: 'red-reaper', label: 'Red' }, max: 3 }]);
  assert.deepEqual(q.entries.map((e) => e.title), playlist.tracks.map((t) => t.title));
  assert.equal(q.entries[0].item.introducer, 'Red', 'Red introduced it; it is not the visitor\'s own track');
  assert.equal(m.canKeep, false);
  assert.equal(await m.keep(m.tableEntry?.item), null);
  await m.refreshKept();
  assert.deepEqual(m.retained, []);
  m.start();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(m.audio.src, '/music/red.mp3', 'the first track loads only when it plays, from beneath the base');
  assert.ok(requested.every((u) => u.endsWith('music/playlist.json')), `only the bundled playlist was fetched: ${requested}`);
});

test('WEB-06 / RED-01: the engine export and the allowlisted media verify against their manifests', () => {
  assert.match(execFileSync(process.execPath, [new URL('tools/hapa/export-engine-runtime.mjs', ROOT).pathname, '--check']).toString(), /engine runtime export ok/);
  assert.match(execFileSync(process.execPath, [new URL('tools/hapa/export-demo-media.mjs', ROOT).pathname, '--check']).toString(), /demo media ok/);
  const pkg = JSON.parse(readFileSync(new URL('demo-media/red/v1/avatar-package.json', ROOT), 'utf8'));
  assert.equal(pkg.avatarId, 'red-reaper'); assert.equal(pkg.id, 'red-pose-art'); assert.equal(pkg.revision, '2026-11-02.1');
  assert.ok(pkg.assets.every((a) => /^[0-9a-f]{64}$/.test(a.source.sha256)), 'each web rendition names its source digest');
});
