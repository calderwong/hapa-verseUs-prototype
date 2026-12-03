import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_AVATARS, demoAvatar, heuristicMode } from '../../src/hapa/demo/avatars.js';
import { NEXUS_AGENTS } from '../../src/hapa/nexus/agent-binding.js';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('every public avatar maps to its own admitted Nexus identity and complete bundled package', () => {
  assert.deepEqual(DEMO_AVATARS.map(a => a.name), ['Red', 'Thor', 'Leo']);
  for (const a of DEMO_AVATARS) {
    assert.equal(NEXUS_AGENTS[a.agentId].avatarId, a.id);
    const mode = heuristicMode(a.id);
    assert.equal(mode.name, a.name); assert.equal(mode.avatarId, a.id);
    const pkg = JSON.parse(readFileSync(new URL(`../../demo-media/${a.packagePath}`, import.meta.url)));
    assert.equal(pkg.id, a.package); assert.equal(pkg.revision, a.revision); assert.equal(pkg.avatarId, a.id);
    assert.ok(existsSync(new URL(`../../demo-media/${a.portrait}`, import.meta.url)));
    if (!a.player) continue;
    for (const asset of pkg.assets) {
      const bytes = readFileSync(new URL(`../../demo-media/mesh/${a.player}/${asset.path}`, import.meta.url));
      assert.equal(bytes.length, asset.bytes);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), asset.sha256);
    }
    for (const file of ['rig.json', 'expressions.json']) {
      const data = readFileSync(new URL(`../../demo-media/mesh/${a.player}/${file}`, import.meta.url), 'utf8');
      assert.doesNotMatch(data, /\/(?:Users|private|home)\//);
      const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') for (const [k,x] of Object.entries(v)) { if (k === 'path') assert.ok(pkg.assets.some(a => a.path === x), x); walk(x); } };
      walk(JSON.parse(data));
    }
  }
  assert.equal(demoAvatar('unregistered'), null);
  assert.throws(() => heuristicMode('unregistered'), /not included/);
});
