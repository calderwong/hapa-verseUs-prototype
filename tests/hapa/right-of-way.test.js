import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE_ID } from '../../fixtures/hapa/profiles.js';
import { scenario } from '../../fixtures/hapa/scenarios.js';
import { createFixtureSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { validatePlan } from '../../src/hapa/rules/match.js';
import { supplyOf } from '../../src/hapa/rules/economy.js';
import { friendlyWait } from '../../src/hapa/presentation/explain.js';
import { raiseTerritory } from '../../src/hapa/rules/terrain.js';
import { quoteRoute, touchingPairs } from '../../src/hapa/rules/movement.js';
import { poseAt, timeline, snapshot } from '../../src/hapa/presentation/playback.js';

const pass = () => ({ pass: true });
const command = (id, column) => ({ type: 'set_destination', partyId: id, target: { column, row: 5 } });
const plans = [command('left', 6), command('right', 4)];

function crossing(profileId, orders) {
  const fixture = scenario({ profileId, parties: [4, 6].map((column, i) => ({
    id: i ? 'right' : 'left', owner: 'A', mount: 'queen', column, row: 3,
    slots: { 4: 'mage', 5: 'center' }, supply: 2,
  })) });
  const s = createFixtureSession(fixture, { id: 'crossing', title: 'Two Queens crossing at R4C5' });
  openTick(s);
  while (!s.state.activeColumns.includes(4)) { closeTick(s, { A: [], B: [] }, pass); openTick(s); }
  assert.deepEqual(validatePlan(s.state, s.ctx, 'A', orders).errors, []);
  const { events } = closeTick(s, { A: orders, B: [] }, pass);
  return { s, events };
}

const xy = (p) => [p.x, p.y];
const tile = (s, c, r) => xy(s.ctx.geo.center(c, r));
const advance = (s) => { openTick(s); return closeTick(s, { A: [], B: [] }, pass); };

test('first accepted crossing order gets the center, the other waits and resumes its funded route', () => {
  for (const orders of [plans, [...plans].reverse()]) {
    const { s, events } = crossing(DEFAULT_PROFILE_ID, orders);
    const [winner, waiter] = orders.map((cmd) => s.state.parties[cmd.partyId]);
    assert.ok(friendlyWait(waiter));
    assert.equal(friendlyWait(winner), false);
    const startCol = waiter.id === 'left' ? 4 : 6;
    const pose = snapshot(s.state);
    assert.deepEqual([xy(winner), xy(waiter)], [tile(s, 5, 4), tile(s, startCol, 3)]);
    assert.deepEqual(pose[waiter.slots[5]].slice(0, 2), xy(waiter));
    assert.equal(Math.abs(pose[waiter.slots[4]][0] - waiter.x), s.ctx.U);
    assert.deepEqual([supplyOf(winner), supplyOf(waiter)], [s.ctx.U, 2 * s.ctx.U]);
    assert.equal(events.filter((e) => e.type === 'travel_blocked' && e.partyId === waiter.id).length, 1);
    advance(s);
    assert.deepEqual(xy(winner), tile(s, orders[0].target.column, 5));
    advance(s);
    assert.deepEqual(xy(waiter), tile(s, 5, 4));
    assert.equal(friendlyWait(waiter), false);
    advance(s);
    assert.deepEqual(xy(waiter), tile(s, orders[1].target.column, 5));
    assert.equal(supplyOf(waiter), 0);
    assert.equal(verifyReplay(s.replay).ok, true);
  }
});

test('the archived 0.7 crossing still replays its original clamped positions', () => {
  const { s } = crossing('hapa_open_10x9_v3_07', plans);
  assert.deepEqual([xy(s.state.parties.left), xy(s.state.parties.right)], [[17000000, 13000000], [19000000, 13000000]]);
  assert.equal(verifyReplay(s.replay).ok, true);
});

test('a Knight waits at the last attained center, then crosses its friendly intermediate in one Tick', () => {
  const fixture = scenario({ profileId: DEFAULT_PROFILE_ID, parties: [
    { id: 'knight', owner: 'A', mount: 'knight', column: 1, row: 3, supply: 3, slots: { 5: 'center' } },
    { id: 'holder', owner: 'A', mount: 'castle', column: 1, row: 5, slots: { 5: 'center' } },
  ] });
  const s = createFixtureSession(fixture, { id: 'transit', title: 'Occupied second leg of a Knight L' });
  openTick(s);
  const orders = [{ type: 'set_destination', partyId: 'knight', target: { column: 2, row: 5 } }];
  assert.deepEqual(validatePlan(s.state, s.ctx, 'A', orders).errors, []);
  closeTick(s, { A: orders, B: [] }, pass);
  const p = s.state.parties.knight;
  assert.deepEqual(xy(p), tile(s, 1, 4));
  assert.equal(supplyOf(p), 2 * s.ctx.U);
  assert.ok(friendlyWait(p));
  advance(s);
  assert.deepEqual(xy(p), tile(s, 2, 5));
  assert.equal(supplyOf(p), 0);
  assert.equal(friendlyWait(p), false);
  assert.equal(verifyReplay(s.replay).ok, true);
});

function ramp(withEnemy) {
  const slot = { 2: 'swordsman', 5: 'center' };
  const fixture = scenario({ profileId: DEFAULT_PROFILE_ID, parties: [
    { id: 'climber', owner: 'A', mount: 'castle', column: 1, row: 4, slots: slot, supply: 1 },
    ...(withEnemy ? [{ id: 'guard', owner: 'B', mount: 'castle', column: 1, row: 5, slots: slot }] : []),
  ] });
  raiseTerritory(fixture.state, fixture.ctx, 1, 5, 1, [{ column: 1, row: 4 }]);
  for (const m of Object.values(fixture.state.members)) m.hp = m.maxHp = 30 * fixture.ctx.U;
  const s = createFixtureSession(fixture, { id: 'ramp', title: 'Half-speed ascent' });
  openTick(s);
  const frames = [], start = snapshot(s.state);
  s.ctx.trace = (st, q, events) => {
    if (q % 100 === 0) frames.push({ q, pos: snapshot(st), evLen: events.length });
  };
  const target = { column: 1, row: 5 };
  const result = closeTick(s, { A: [{ type: 'set_destination', partyId: 'climber', target }], B: [] }, pass);
  assert.deepEqual(result.rejected.A, []);
  const end = poseAt(timeline(start, frames, result.events.length, 0, snapshot(s.state)), 1000, (b) => b);
  return { s, p: s.state.parties.climber, target, end, events: result.events };
}

test('a half-speed ramp keeps the last square at the boundary and completes on the second Tick for one Supply', () => {
  const { s, p, target, end } = ramp(false);
  assert.equal(supplyOf(p), s.ctx.U / 2);
  assert.deepEqual(xy(p), tile(s, 1, 4));
  assert.deepEqual(end.pos['party:climber'].slice(0, 2), xy(p));
  assert.deepEqual(end.pos[p.slots[5]].slice(0, 2), xy(p));
  assert.equal(quoteRoute(s.state, s.ctx, p, target).required, s.ctx.U / 2);
  advance(s);
  assert.deepEqual(xy(p), tile(s, 1, 5));
  assert.deepEqual([p.region, p.band, supplyOf(p), p.destination], [target, 2, 0, null]);
  assert.equal(verifyReplay(s.replay).ok, true);
});

test('contact on a ramp retains its charge and subsequent melee while both boundary formations stand on their own squares', () => {
  const { s, p, end, events } = ramp(true);
  const contact = events.find((e) => e.type === 'contact');
  assert.equal(contact.quantum, 500);
  assert.equal(touchingPairs(s.state, s.ctx, p, s.state.parties.guard, 0).length, contact.pairs);
  assert.deepEqual(contact.approach.climber, [1, 2]);
  assert.ok(events.find((e) => e.type === 'exchange').hits.some((h) => h.source === p.slots[2] && h.damage > 0));
  assert.equal(supplyOf(p), 3 * s.ctx.U / 4);
  assert.deepEqual(xy(p), tile(s, 1, 4));
  assert.deepEqual(xy(s.state.parties.guard), tile(s, 1, 5));
  assert.deepEqual(end.pos[p.slots[5]].slice(0, 2), xy(p));
  assert.equal(friendlyWait(p), false);
  const { events: next } = advance(s);
  assert.ok(next.some((e) => e.type === 'exchange' && e.hits.some((h) => h.source === p.slots[2] && h.damage > 0)));
  assert.deepEqual(xy(p), tile(s, 1, 4));
  assert.equal(supplyOf(p), 3 * s.ctx.U / 4);
  assert.equal(verifyReplay(s.replay).ok, true);
});
