import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHOP_CARDS } from '../../fixtures/hapa/protocol-shop.js';
import { readProtocolCollection, settleProtocolCollection } from '../../src/hapa/presentation/protocol-collection.js';

const storage = () => {
  let bytes;
  return { getItem: () => bytes, setItem: (_, value) => { bytes = value; } };
};
const fixture = (reason = 'capital_captured') => {
  const receipt = (defId, buyer, seller, spent) => ({ id: `shop.${seller}.${defId}`, defId, buyer, seller, tick: 4, spent });
  return {
    manifest: { matchId: 'local-market-receipt', shop: { version: 1, cards: SHOP_CARDS,
      offers: { A: ['loose-screws'], B: ['for-the-throat', 'every-which-way'] } } },
    state: { outcome: { result: 'win', reasons: [{ reason }] }, shop: { owned: {
      A: [receipt('loose-screws', 'A', 'A', false), receipt('for-the-throat', 'A', 'B', true), receipt('quiet-window', 'A', 'B', true)],
      B: [receipt('loose-screws', 'B', 'A', false)],
    } } },
  };
};
test('completed local match keeps exact rival purchases even if used; own stall, bots and bogus offer cannot grant', () => {
  const store = storage(), session = fixture();
  const seats = { A: 'human', B: 'bot' };
  const first = settleProtocolCollection(session, seats, store);
  assert.equal(first.ok, true);
  assert.deepEqual(first.gained.map(r => r.defId), ['for-the-throat']);
  const readback = readProtocolCollection(store);
  assert.deepEqual(Object.keys(readback.A), ['for-the-throat']);
  assert.deepEqual(readback.B, {});
  assert.equal(readback.A['for-the-throat'].sourceMatch, session.manifest.matchId);
  assert.deepEqual(settleProtocolCollection(session, seats, store).gained, []);
});

test('separate hotseat collections and no concession, diagnostic, abandoned or blocked-storage unlock', () => {
  const store = storage(), seats = { A: 'human', B: 'human' };
  assert.deepEqual(settleProtocolCollection(fixture('conceded'), seats, store).gained, []);
  assert.deepEqual(settleProtocolCollection({ ...fixture(), fixture: { id: 'prepared' } }, seats, store).gained, []);
  const unfinished = fixture(); delete unfinished.state.outcome;
  assert.deepEqual(settleProtocolCollection(unfinished, seats, store).gained, []);
  assert.equal(settleProtocolCollection(fixture(), seats, { ...store, setItem() { throw Error('denied'); } }).ok, false);
  assert.equal(settleProtocolCollection(fixture(), seats, store).gained.length, 2);
  const keep = readProtocolCollection(store);
  assert.deepEqual(Object.keys(keep.A), ['for-the-throat']);
  assert.deepEqual(Object.keys(keep.B), ['loose-screws']);
});
