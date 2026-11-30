/** Semantic projection for the Shop UI. The rules remain the source for payment, stock and events. */
import { readyTick } from '../rules/protocol-shop.js';

export function shelfStatus(committed, projected, opensOnTick) {
  return !projected ? (committed ? 'Queued' : 'Sold') : opensOnTick ? 'Opens Tick ' + opensOnTick : 'For sale';
}

export function holdingStatus(committed, projected, tick) {
  if (!committed) return 'Purchase queued';
  if (projected.spent) return committed.spent ? 'Spent' : 'Play queued';
  const next = readyTick(projected);
  return next > tick ? 'Ready Tick ' + next : 'Ready';
}

export function recentBounty(events, seat, throughTick) {
  const entries = [];
  for (let i = events.length - 1; i >= 0 && entries.length < 3; i--) {
    const e = events[i];
    if (e.type === 'bounty_earned' && e.seat === seat && e.tick <= throughTick) entries.push(e);
  }
  return entries;
}
