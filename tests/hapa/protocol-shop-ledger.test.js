import test from 'node:test';
import assert from 'node:assert/strict';
import { holdingStatus, recentBounty, shelfStatus } from '../../src/hapa/presentation/protocol-shop-ledger.js';

test('labels distinguish queued, permanently sold and temporarily locked offers', () => {
  assert.equal(shelfStatus(true,true), 'For sale');
  assert.equal(shelfStatus(true,false,28), 'Queued');
  assert.equal(shelfStatus(false,false,28), 'Sold');
  assert.equal(shelfStatus(true,true,28), 'Opens Tick 28');
});
test('hand labels come from settled versus projected receipts and exact ready Tick', () => {
  const bought={tick:1,spent:false}, used={...bought,spent:true};
  assert.equal(holdingStatus(undefined,bought,1),'Purchase queued');
  assert.equal(holdingStatus(bought,bought,1),'Ready Tick 2');
  assert.equal(holdingStatus(bought,bought,2),'Ready');
  assert.equal(holdingStatus(bought,used,2),'Play queued');
  assert.equal(holdingStatus(used,used,2),'Spent');
  assert.equal(holdingStatus(used,{...bought,retriedTick:4},4),'Ready Tick 5');
});
test('recent Bounty shows only settled awards for this seat and no future playback events', () => {
  const e = (tick,seat='A',type='bounty_earned')=>({type,tick,seat});
  const events=[e(1),e(2,'B'),e(3),e(4),e(5),e(6,'A','command_rejected'),e(8)];
  assert.deepEqual(recentBounty(events,'A',6).map(x=>x.tick),[5,4,3]);
  assert.deepEqual(recentBounty(events,'B',6).map(x=>x.tick),[2]);
});
