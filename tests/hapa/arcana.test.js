import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ARCANA_CARDS, ARCANA_CATALOG, ARCANA_FACES, ARCANA_PROFILE, ARCANA_PRESETS, arcanaPreset, arcanaMatch, originalArcana } from '../../fixtures/hapa/arcana/index.js';
import { profileById } from '../../fixtures/hapa/profiles.js';
import { scenario } from '../../fixtures/hapa/scenarios.js';
import { createSession, createFixtureSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { individualProtection } from '../../src/hapa/rules/combat.js';
import { ArcanaBot } from '../../src/hapa/controllers/arcana-bot.js';
import { CATALOG } from '../../fixtures/hapa/content.js';
import provenance from '../../fixtures/hapa/arcana/art-provenance.json' with { type: 'json' };

test('both published decks resolve with signed definitions, local exact art bytes, and no changes to the stock catalog', () => {
  assert.equal(ARCANA_CARDS.length, 156);
  assert.equal(originalArcana(ARCANA_CARDS[0]), true);
  assert.equal(originalArcana({ ...ARCANA_CARDS[0], text: 'Altered' }), false);
  assert.equal(new Set(ARCANA_CARDS.map(d => d.tarot.primaryNode)).size, 100);
  for (const id of ['tidemark', 'sunwake']) {
    const defs = ARCANA_CARDS.filter(d => d.tarot.deck === id);
    assert.equal(defs.filter(d => d.category === 'major').length, 22);
    assert.equal(defs.filter(d => d.category !== 'major').length, 56);
    for (const d of defs) {
      assert.equal(ARCANA_CATALOG.cards[d.id].lineage.creator.label, 'Loom 🧵');
      assert.equal(CATALOG.cards[d.id], undefined);
      assert.ok(Object.hasOwn(provenance.assets, ARCANA_FACES[d.id]));
    }
  }
  for (const [file, meta] of Object.entries(provenance.assets)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL('../../public/arcana/art/' + file, import.meta.url))).digest('hex'), meta.sha256);
  }
});

test('spread editor rejects duplicate, wrong kind and extra Major; recipes are independent copies', () => {
  const a = arcanaPreset('tidemark-1'), b = arcanaPreset('sunwake-2');
  const snap = arcanaMatch(a, b).decks;
  a.bindings[1] = a.bindings[2];
  assert.throws(() => arcanaMatch(a, b), /nine different Minors/);
  assert.notEqual(a.bindings[1], snap.A.bindings[1]);
  a.bindings[1] = a.majors[2];
  assert.throws(() => arcanaMatch(a, b));
  b.majors[2] = 'loom.sunwake.major-00';
  assert.throws(() => arcanaMatch(arcanaPreset('tidemark-1'), b));
});

test('ordinary start mints position-derived resources with exact seat-local bindings and verifies replay', () => {
  for (const { id } of ARCANA_PRESETS) {
    const d = arcanaPreset(id);
    const profile = profileById(ARCANA_PROFILE);
    const s = createSession({ matchId: id, profile, seed: 7, ...arcanaMatch(d, d) });
    const stock = createSession({ matchId: id, profile, seed: 7, catalog: CATALOG });
    openTick(stock);
    openTick(s);
    for (const c of Object.values(s.state.cards)) {
      if (c.category === 'major') {
        assert.equal(c.abilityId, d.majors[c.localColumn]);
        assert.equal(c.state, 'placed');
      } else {
        assert.equal(c.abilityId, d.bindings[c.localColumn]);
        assert.deepEqual([c.rank, c.suit, c.supply, c.mana], ['rank', 'suit', 'supply', 'mana'].map(k => stock.state.cards[c.id][k]));
      }
    }
    const c = Object.values(s.state.cards).find(c => c.owner === 'A' && c.state === 'available');
    const tick = closeTick(s, { A: [{ type: 'load_supply', cardId: c.id, partyId: 'A.mount.C1' }], B: [] });
    assert.ok(tick.events.some(e => e.type === 'supply_loaded' && e.cardId === c.id));
    assert.ok(verifyReplay(s.replay).ok);
  }
});

const adj = [
  { id: 'A.caster', owner: 'A', mount: 'castle', column: 1, row: 5, slots: { 5: 'center' } },
  { id: 'B.caster', owner: 'B', mount: 'castle', column: 1, row: 6, slots: { 5: 'center' } },
];
function diagnostic(counter) {
  const fx = scenario({ profileId: ARCANA_PROFILE, ...arcanaMatch(arcanaPreset('tidemark-1'), arcanaPreset('sunwake-2')),
    parties: adj });
  const { state } = fx;
  // Cards in non-active columns stand in for earlier mints. The fixture then opens real Tick 1.
  const card = (seat, column, name, abilityId, mana) => {
    state.cards[name] = { id: name, owner: seat, column, localColumn: fx.ctx.geo.toLocal(seat, column, 1).column,
      rank: 2, tick: 0, supply: 2 * fx.ctx.U, mana, pips: [], ability: abilityId + '@1', abilityId, state: 'available' };
    state.players[seat].bank.minor[column] = name;
  };
  card('A', 5, 'A.spell', 'loom.tidemark.swords-01', {});
  card('A', 6, 'A.fuel', 'loom.tidemark.cups-03', { blue: 2 });
  card('B', 5, 'B.counter', 'loom.sunwake.cups-05', {});
  card('B', 6, 'B.fuel', 'loom.sunwake.pentacles-01', { blue: 2, orange: 2, black: 2, white: 2 });
  const s = createFixtureSession(fx, { id: 'arcana-counter-with-fuel', title: 'Can a saved Tarot counter stop a paid spell?' });
  const bot = new ArcanaBot({ seat: 'B' });
  openTick(s);
  const r = closeTick(s, { A: [{ type: 'play_ability', cardId: 'A.spell', actorPartyId: 'A.caster',
    target: { memberId: 'B.caster.s5' }, burns: ['A.fuel'] }], B: [] },
    req => counter ? bot.choose(req, state, fx.ctx) : { pass: true });
  assert.deepEqual(r.rejected.A, []);
  assert.ok(verifyReplay(s.replay).ok);
  return r.events;
}

test('counter window: an affordable saved counter stops a paid spell; passing lets the same spell resolve', () => {
  const pass = diagnostic(false), counter = diagnostic(true);
  assert.ok(pass.some(e => e.type === 'ability_resolved' && e.cardId === 'A.spell'));
  assert.ok(counter.some(e => e.type === 'counter_applied'));
  assert.ok(counter.some(e => e.type === 'ability_countered' && e.cardId === 'A.spell'));
  assert.ok(!counter.some(e => e.type === 'ability_resolved' && e.cardId === 'A.spell'));
});

test('Justice protects exactly the front Magic channel in its own column', () => {
  const make = (enabled) => {
    const a = arcanaPreset('tidemark-1'), b = arcanaPreset('sunwake-2');
    if (!enabled) delete a.majors[5];
    const s = createSession({ matchId: 'justice-ablation', profile: profileById(ARCANA_PROFILE), ...arcanaMatch(a, b) });
    const party = s.state.parties['A.mount.C5'];
    return [s, s.state.members[party.slots[5]]];
  };
  const defense = (enabled, channel, side) => {
    const [s, m] = make(enabled);
    return individualProtection(s.state, s.ctx, m, channel, side).total;
  };
  assert.equal(defense(true, 'magic', 'front') - defense(false, 'magic', 'front'), 1);
  assert.equal(defense(true, 'magic', 'rear'), defense(false, 'magic', 'rear'));
  assert.equal(defense(true, 'physical', 'front'), defense(false, 'physical', 'front'));
});
