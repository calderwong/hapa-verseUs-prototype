import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOP_CARDS, SHOP_PRESETS } from '../../fixtures/hapa/protocol-shop.js';
import { readShelf, saveShelf, shelfOptions, validShelf } from '../../src/hapa/presentation/protocol-shelf.js';

const makeStorage = () => {
  const m = new Map;
  return { getItem: k => m.get(k), setItem: (k,v) => m.set(k,v) };
};
const earned = id => ({ [id]: { defId: id, revision: SHOP_CARDS[id].revision } });
const base = SHOP_PRESETS.workbench.cards;
const replacement = 'every-which-way';

test('any of the six slots accepts a distinct card with its exact owned revision', () => {
  for (const i of base.keys()) {
    const cards = base.map((id,n) => i === n ? replacement : id);
    assert.equal(validShelf('workbench', earned(replacement), cards), true);
    assert.equal(validShelf('workbench', {}, cards), false);
  }
  assert.equal(validShelf('workbench', earned(replacement), [replacement,replacement,...base.slice(2)]), false);
  assert.equal(shelfOptions('workbench', { [replacement]: { defId: replacement, revision: -1 } }).includes(replacement), false);
});

test('seat shelf preferences persist but cannot grant or keep an invalid entitlement', () => {
  const local = makeStorage();
  const cards = [replacement,...base.slice(1)];
  assert.equal(saveShelf('A','workbench',earned(replacement),cards,local),true);
  assert.deepEqual(readShelf('A','workbench',earned(replacement),local),{ presetId:'workbench',cards });
  assert.deepEqual(readShelf('A','workbench',{},local).cards,base);
  assert.deepEqual(readShelf('B','workbench',earned(replacement),local).cards,base);
  assert.equal(saveShelf('A','constructor',{},cards,local),false);
  assert.equal(saveShelf('A','workbench',earned(replacement),cards,{ setItem(){throw Error('blocked');} }),false);
});

test('corrupt preferences fall back to the seat starter without changing the collection', () => {
  const local = makeStorage();
  local.setItem('hapa-versus.protocol-shelf.v1','{oops');
  assert.deepEqual(readShelf('A','workbench',{},local).cards,base);
  assert.equal(saveShelf('A','workbench',{},base,local),true);
});

test('Witness Court is a six-card optional shelf with no hidden resupply', () => {
  const court=SHOP_PRESETS.witness.cards;
  assert.equal(Object.keys(SHOP_PRESETS)[2],'witness');
  assert.equal(validShelf('witness', {}, court),true);
  assert.equal(court.some(id => SHOP_CARDS[id].effect.kind==='resupply'),false);
  assert.equal(court.filter(id => SHOP_CARDS[id].effect.kind==='counter').length,1);
  assert.equal(court.filter(id => SHOP_CARDS[id].effect.kind==='retry').length,1);
  assert.equal(court.every(id => SHOP_CARDS[id].creator.id==='hapa:loom'),true);
});
