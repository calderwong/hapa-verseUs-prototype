export const EMBER_OPERATION_TYPES = Object.freeze(["vow_intercept","hypothesis_mark","rooted_choice","bank_heat","mentor_link","charter_boundary","shadow_watch","legacy_transfer","ember_major_trial","ember_major_trial_v2","vow_aegis_v2","mentor_drill_v2"]);
/**
 * EMBER-original v0: independent, opt-in playable Tarot primitives.
 * No Loom parent definitions, no mutation of default catalogs, no time or randomness.
 * Original `ember-original.*` card lineage is bound in the content bundle.
 */
import { emit } from './context.js';

const data = (state) => state.ember ?? (state.ember = {
  vows: [], exposed: [], hypotheses: [], roots: [], guards: [], carries: [],
  mentors: [], charters: [], watches: [], legacies: [],
});
const live = (p) => p && p.alive && !p.retired;
const nearby = (a, b, radius = 1) => live(b) && a.id !== b.id && a.band === b.band
  && Math.max(Math.abs(a.region.column - b.region.column), Math.abs(a.region.row - b.region.row)) <= radius;
const nearParties = (state, actor, owner, radius = 1) => Object.values(state.parties)
  .filter((p) => p.owner === owner && nearby(actor, p, radius)).sort((a, b) => a.id < b.id ? -1 : 1);
const living = (state, party) => Object.values(party?.slots ?? {}).filter(Boolean)
  .map((id) => state.members[id]).filter((m) => m?.alive).sort((a, b) => a.slot - b.slot || (a.id < b.id ? -1 : 1));
const supply = (state, ctx, events, partyId, cardId, amount, reason) => {
  const p = state.parties[partyId];
  if (!live(p) || !Number.isSafeInteger(amount) || amount < 1 || amount > 2) return false;
  p.supply.push({ cardId, units: amount * ctx.U, suit: 'ember', column: p.region.column });
  emit(state, events, 'ember_supply_granted', { partyId, cardId, amount, reason });
  return true;
};

/** Check this operation before Card consumption. Pool is projected after any fuel Burns. */
export function emberActionError(state, ctx, seat, actor, op, pool) {
  const type = op?.type;
  if (type === 'vow_intercept' || type === 'mentor_link' || type === 'legacy_transfer') {
    if (!nearParties(state, actor, seat).length) return 'EMBER: this rite requires an adjacent living friendly party';
  }
  if (type === 'shadow_watch' && !nearParties(state, actor, seat === 'A' ? 'B' : 'A', op.range).length)
    return 'EMBER: the watched enemy must be within range and at the same height';
  if (type === 'bank_heat' && !Object.values(pool).some((v) => v >= op.amount))
    return 'EMBER: burn Mana first; Bank Heat cannot create Mana';
  if (type === 'charter_boundary' && (state.ember?.charters ?? []).some((x) => x.seat === seat && x.column === actor.region.column && !x.spent && x.expiresTick >= state.tick))
    return 'EMBER: this column already has a live Charter';
  return null;
}

/** Execute a validated, authored EMBER operation; mutations enter the canonical match state. */
export function resolveEmber(state, ctx, events, entry, op) {
  const actor = state.parties[entry.actorPartyId];
  if (!live(actor)) { emit(state, events, 'ability_fizzled', { cardId: entry.cardId, reason: 'EMBER actor no longer alive' }); return; }
  const d = data(state), until = (n) => state.tick + n;
  const seat = entry.seat;
  if (op.type === 'vow_intercept') {
    const guardian = nearParties(state, actor, seat)[0];
    const chosen = living(state, guardian)[0];
    if (!chosen) { emit(state, events, 'ability_fizzled', { cardId: entry.cardId, reason: 'no living volunteer' }); return; }
    d.vows.push({ cardId: entry.cardId, wardPartyId: actor.id, protectorId: chosen.id, expiresTick: until(op.durationTicks), used: false });
    emit(state, events, 'ember_vow_placed', { cardId: entry.cardId, wardPartyId: actor.id, protectorId: chosen.id, expiresTick: until(op.durationTicks) });
  } else if (op.type === 'hypothesis_mark') {
    d.hypotheses.push({ cardId: entry.cardId, seat, actorPartyId: actor.id, expected: op.expected, afterSeq: state.eventSeq, expiresTick: state.tick, rewardSupply: op.rewardSupply });
    emit(state, events, 'ember_hypothesis_declared', { cardId: entry.cardId, expected: op.expected, seat, expiresTick: state.tick });
  } else if (op.type === 'rooted_choice') {
    d.roots = d.roots.filter((r) => r.partyId !== actor.id);
    d.roots.push({ cardId: entry.cardId, partyId: actor.id, x: actor.x, y: actor.y, band: actor.band, expiresTick: until(1), defense: op.defense });
    emit(state, events, 'ember_root_placed', { cardId: entry.cardId, partyId: actor.id, eligibleAtTick: until(1) });
  } else if (op.type === 'bank_heat') {
    const pool = state.players[seat].pool;
    const color = Object.keys(pool).sort().find((c) => pool[c] >= op.amount);
    if (!color) { emit(state, events, 'ability_fizzled', { cardId: entry.cardId, reason: 'Mana not available at resolution' }); return; }
    pool[color] -= op.amount;
    if (pool[color] === 0) delete pool[color];
    d.carries.push({ cardId: entry.cardId, seat, color, amount: Math.max(0, op.amount - op.decay), releaseTick: until(1) });
    emit(state, events, 'ember_heat_banked', { cardId: entry.cardId, seat, color, stored: op.amount, release: Math.max(0, op.amount - op.decay), releaseTick: until(1) });
  } else if (op.type === 'mentor_link') {
    const pupil = nearParties(state, actor, seat)[0];
    if (!pupil) { emit(state, events, 'ability_fizzled', { cardId: entry.cardId, reason: 'mentor lacks nearby learner' }); return; }
    d.mentors.push({ cardId: entry.cardId, mentor: actor.id, pupil: pupil.id, expiresTick: until(op.durationTicks), used: false });
    emit(state, events, 'ember_mentor_linked', { cardId: entry.cardId, mentor: actor.id, pupil: pupil.id, expiresTick: until(op.durationTicks) });
  } else if (op.type === 'charter_boundary') {
    const x = { cardId: entry.cardId, seat, column: actor.region.column, bonusSupply: op.bonusSupply, expiresTick: until(op.expiresAfterTicks), spent: false };
    d.charters.push(x);
    emit(state, events, 'ember_charter_placed', { ...x });
  } else if (op.type === 'shadow_watch') {
    const watched = nearParties(state, actor, seat === 'A' ? 'B' : 'A', op.range)[0];
    if (!watched) { emit(state, events, 'ability_fizzled', { cardId: entry.cardId, reason: 'no enemy in scouting range' }); return; }
    d.watches.push({ cardId: entry.cardId, seat, scout: actor.id, watched: watched.id, x: watched.x, y: watched.y, expiresTick: until(op.durationTicks), rewardSupply: op.rewardSupply });
    emit(state, events, 'ember_shadow_watched', { cardId: entry.cardId, scout: actor.id, watched: watched.id, expiresTick: until(op.durationTicks) });
  } else if (op.type === 'legacy_transfer') {
    const successor = nearParties(state, actor, seat)[0];
    if (!successor) { emit(state, events, 'ability_fizzled', { cardId: entry.cardId, reason: 'no successor in range' }); return; }
    d.legacies.push({ cardId: entry.cardId, sourceParty: actor.id, successorParty: successor.id, expiresTick: until(op.durationTicks), rewardSupply: op.rewardSupply });
    emit(state, events, 'ember_legacy_armed', { cardId: entry.cardId, sourceParty: actor.id, successorParty: successor.id, expiresTick: until(op.durationTicks) });
  } else throw new Error('unknown EMBER operation: ' + op.type);
}

/** Supply modifier is a pure forecast; actual mint spends Charter exactly once. */
export function emberMintSupplyBonus(state, seat, column) {
  const x = (state.ember?.charters ?? []).find((c) => c.seat === seat && c.column === column && !c.spent && c.expiresTick >= state.tick);
  return x ? { bonusSupply: x.bonusSupply, cardId: x.cardId } : null;
}
export function emberCharterMinted(state, ctx, events, seat, column) {
  const x = (state.ember?.charters ?? []).find((c) => c.seat === seat && c.column === column && !c.spent && c.expiresTick >= state.tick);
  if (!x) return;
  x.spent = true;
  emit(state, events, 'ember_charter_harvested', { seat, column, cardId: x.cardId, bonusSupply: x.bonusSupply });
}

/** After ordinary Mana expiry/mint: queued Heat survives once, while rooted guard requires holding position. */
export function emberAfterCount(state, ctx, events) {
  if (!state.ember) return;
  const d = state.ember;
  d.guards = d.guards.filter((g) => g.expiresTick >= state.tick);
  for (const r of d.roots) {
    const p = state.parties[r.partyId];
    if (r.expiresTick !== state.tick) continue;
    const held = live(p) && p.x === r.x && p.y === r.y && p.band === r.band;
    if (held) {
      d.guards.push({ id: 'F.' + r.cardId, partyId: p.id, defense: r.defense, expiresTick: state.tick });
      emit(state, events, 'ember_root_rewarded', { cardId: r.cardId, partyId: p.id, defense: r.defense, expiresTick: state.tick });
    } else emit(state, events, 'ember_root_failed', { cardId: r.cardId, partyId: r.partyId, reason: 'party moved or was defeated' });
  }
  d.roots = d.roots.filter((r) => r.expiresTick > state.tick);
  for (const c of d.carries.filter((c) => c.releaseTick === state.tick)) {
    if (c.amount > 0) {
      const pool = state.players[c.seat].pool;
      pool[c.color] = (pool[c.color] ?? 0) + c.amount;
    }
    emit(state, events, 'ember_heat_released', { seat: c.seat, cardId: c.cardId, color: c.color, amount: c.amount });
  }
  d.carries = d.carries.filter((c) => c.releaseTick > state.tick);
  d.charters = d.charters.filter((c) => !c.spent && c.expiresTick >= state.tick);
  d.vows = d.vows.filter((v) => !v.used && v.expiresTick >= state.tick);
  d.exposed = d.exposed.filter((v) => v.expiresTick >= state.tick);
}
export function emberProtectionLayers(state, party, channel) {
  if (channel !== 'physical') return [];
  return (state.ember?.guards ?? []).filter((g) => g.partyId === party.id && g.expiresTick >= state.tick)
    .map((g) => ({ id: g.id, stage: 'add', value: g.defense, source: g.id, kind: 'ember_rooted_guard', scope: 'party' }));
}
export function emberExposureLayers(state, member) {
  return (state.ember?.exposed ?? []).filter((x) => x.memberId === member.id && x.expiresTick >= state.tick)
    .map((x) => ({ id: 'F.exposed.' + x.cardId + '.' + member.id, stage: 'add', value: -1, source: x.cardId, kind: 'ember_exposure', scope: 'individual' }));
}
/** V0 applies to one eligible *Card-created* hit, not melee exchanges. */
export function emberRedirectCardHit(state, ctx, events, recipientId) {
  const m = state.members[recipientId];
  const vow = (state.ember?.vows ?? []).find((v) => !v.used && v.wardPartyId === m?.party && v.expiresTick >= state.tick && state.members[v.protectorId]?.alive);
  if (!vow || vow.protectorId === recipientId) return recipientId;
  vow.used = true;
  state.ember.exposed.push({ cardId: vow.cardId, memberId: vow.protectorId, expiresTick: state.tick + 1 });
  emit(state, events, 'ember_vow_intercepted', { cardId: vow.cardId, originalRecipient: recipientId, protectorId: vow.protectorId });
  return vow.protectorId;
}
/** A single legal Immediate Formation skill can be echoed once by an adjacent pupil. */
export function emberMentorEcho(state, ctx, events, mentor, facing, legal, place, refresh) {
  const matches = (state.ember?.mentors ?? []).filter((x) => !x.used && x.mentor === mentor.id && x.expiresTick >= state.tick);
  for (const link of matches) {
    const pupil = state.parties[link.pupil];
    if (!nearby(mentor, pupil)) continue;
    const res = legal(state, ctx, pupil, facing);
    if (!res.ok) { emit(state, events, 'ember_mentor_echo_blocked', { cardId: link.cardId, pupil: pupil.id, reason: res.reason }); continue; }
    pupil.facing = facing;
    pupil.formationChange = null;
    place(state, ctx, pupil);
    link.used = true;
    emit(state, events, 'ember_mentor_echoed', { cardId: link.cardId, pupil: pupil.id, mentor: mentor.id, facing });
    refresh(state, ctx, events, pupil);
  }
}
/** End of simulation: predictions are scored from public events, watches from actual motion, legacies from actual deaths. */
export function emberAfterTick(state, ctx, events) {
  if (!state.ember) return;
  const d = state.ember, tick = state.tick;
  for (const h of d.hypotheses.filter((x) => x.expiresTick === tick)) {
    const hit = events.some((e) => e.seq > h.afterSeq && e.type === h.expected && e.seat && e.seat !== h.seat);
    if (hit) supply(state, ctx, events, h.actorPartyId, h.cardId, h.rewardSupply, 'hypothesis_confirmed');
    emit(state, events, 'ember_hypothesis_scored', { cardId: h.cardId, hit, expected: h.expected });
  }
  d.hypotheses = d.hypotheses.filter((x) => x.expiresTick > tick);
  for (const x of d.watches.filter((a) => a.expiresTick >= tick)) {
    const p = state.parties[x.watched];
    const moved = p && (p.x !== x.x || p.y !== x.y);
    if (moved) supply(state, ctx, events, x.scout, x.cardId, x.rewardSupply, 'shadow_watch_movement');
    if (moved) x.spent = true;
    emit(state, events, 'ember_shadow_scored', { cardId: x.cardId, watched: x.watched, moved: !!moved });
  }
  d.watches = d.watches.filter((x) => !x.spent && x.expiresTick > tick);
  for (const l of d.legacies.filter((x) => x.expiresTick >= tick)) {
    const died = events.some((e) => e.type === 'member_died' && e.partyId === l.sourceParty);
    if (died) supply(state, ctx, events, l.successorParty, l.cardId, l.rewardSupply, 'legacy_transfer');
    if (died) { l.spent = true; emit(state, events, 'ember_legacy_transferred', { cardId: l.cardId, sourceParty: l.sourceParty, successorParty: l.successorParty }); }
  }
  d.legacies = d.legacies.filter((x) => !x.spent && x.expiresTick > tick);
  d.mentors = d.mentors.filter((x) => !x.used && x.expiresTick > tick
    && live(state.parties[x.mentor]) && nearby(state.parties[x.mentor], state.parties[x.pupil]));
}
