/**
 * EMBER Original Tarot Major Arcana V1 — persistent, one-awakening-per-standard trials.
 * This is intentionally NOT Loom's permanent +Defense standard. Each of the 22 traditional
 * Tarot archetypes has a distinct observable trial in Rainbow and another in EMBER.
 * Independent one-shot rewards avoid new currencies and preserve replay determinism.
 */
import { emit } from './context.js';

export const MAJOR_TRIALS = Object.freeze({
  rainbow: [
    ['card_minted', 'low_rank'],             // 00 Fool: begin with modest means
    ['ability_announced', 'any'],           // 01 Magician: action from tools
    ['ember_shadow_watched', 'any'],        // 02 Priestess: name what is hidden
    ['supply_loaded', 'any'],               // 03 Empress: cultivate and supply
    ['ember_charter_placed', 'any'],        // 04 Emperor: establish authority
    ['ember_mentor_linked', 'any'],         // 05 Hierophant: initiate teaching
    ['ember_vow_placed', 'any'],            // 06 Lovers: choose care
    ['destination_set', 'any'],             // 07 Chariot: commit to a route
    ['ember_root_placed', 'any'],           // 08 Strength: commit to restraint
    ['ember_hypothesis_declared', 'any'],   // 09 Hermit: enter inquiry
    ['tick_started', 'turning_wheel'],      // 10 Wheel: accept a turning cycle
    ['ember_hypothesis_scored', 'confirmed'],// 11 Justice: test a claim
    ['mana_expired', 'any'],                // 12 Hanged Man: witness a cost of waiting
    ['member_died', 'any'],                 // 13 Death: observe irreversible loss
    ['ember_heat_banked', 'any'],           // 14 Temperance: save fuel
    ['mana_paid', 'any'],                   // 15 Devil: pay the temptation cost
    ['party_defeated', 'any'],              // 16 Tower: a structure falls
    ['ember_mentor_echoed', 'any'],         // 17 Star: skill shared onward
    ['ember_shadow_scored', 'unmoved'],      // 18 Moon: the ambiguous quiet
    ['card_minted', 'high_rank'],           // 19 Sun: the dawn of abundance
    ['ember_legacy_armed', 'any'],          // 20 Judgement: prepare succession
    ['tick_finished', 'cycle_one'],         // 21 World: complete a cycle
  ],
  ember: [
    ['card_minted', 'middle_rank'],         // 00 Fool: first encounter beyond safety
    ['ability_resolved', 'any'],           // 01 Magician: realized rather than announced
    ['ember_hypothesis_declared', 'any'],   // 02 Priestess: unresolved question
    ['ember_supply_granted', 'any'],        // 03 Empress: productive work generates reserve
    ['ember_charter_harvested', 'any'],      // 04 Emperor: authority proves itself
    ['ember_mentor_echoed', 'any'],         // 05 Hierophant: teaching demonstrated
    ['ember_vow_intercepted', 'any'],       // 06 Lovers: promise carried into consequence
    ['destination_reached', 'any'],        // 07 Chariot: movement becomes arrival
    ['ember_root_rewarded', 'any'],        // 08 Strength: patience demonstrated
    ['ember_hypothesis_scored', 'disconfirmed'],//09 Hermit: the failed hypothesis is evidence
    ['tick_started', 'completed_wheel'],    // 10 Wheel: a full nine-Tick turning
    ['ember_hypothesis_scored', 'disconfirmed'],//11 Justice: publish negative evidence
    ['formation_change_failed', 'any'],    // 12 Hanged Man: contact limits free movement
    ['party_defeated', 'any'],             // 13 Death: transition of the party
    ['ember_heat_released', 'any'],        // 14 Temperance: stored capacity returned
    ['ability_countered', 'any'],          // 15 Devil: the bargain faces resistance
    ['member_died', 'any'],                // 16 Tower: the sudden loss of a member
    ['ember_supply_granted', 'any'],        // 17 Star: future opportunity after discovery
    ['ember_shadow_scored', 'moved'],       // 18 Moon: something unseen really changed
    ['card_minted', 'greater_rank'],        // 19 Sun: make new abundance visible
    ['ember_legacy_transferred', 'any'],    // 20 Judgement: evidence of handoff
    ['tick_finished', 'cycle_two'],         // 21 World: complete two nine-Tick cycles
  ],
});
/** V2 replaces only the Tarot conditions dependent on V1 Card types absent from
 * standalone V2 decks. Every V1 card and condition retains its original rule. */
export const MAJOR_V2_OVERRIDES = Object.freeze({
  rainbow: { 5: ['ember_v2_training_started','any'], 6: ['ember_v2_aegis_placed','any'], 17: ['ember_v2_training_matured','any'] },
  ember: { 5: ['ember_v2_training_matured','any'], 6: ['ember_v2_hit_mitigated','any'] },
});
const trial = (deck,index,version=1)=>version===2?(MAJOR_V2_OVERRIDES[deck]?.[index]??MAJOR_TRIALS[deck]?.[index]):MAJOR_TRIALS[deck]?.[index];
const PASSIVE_EVENTS = new Set(['tick_started', 'tick_finished']);
const reach = (g, e) => {
  if (g === 'any') return true;
  if (g === 'low_rank') return e.rank <= 2;
  if (g === 'middle_rank') return e.rank >= 3;
  if (g === 'high_rank') return e.rank >= 6;
  if (g === 'greater_rank') return e.rank >= 4;
  if (g === 'turning_wheel') return e.tick % 9 === 5;
  if (g === 'completed_wheel') return e.tick % 9 === 0;
  if (g === 'cycle_one') return e.tick >= 9;
  if (g === 'cycle_two') return e.tick >= 18;
  if (g === 'confirmed') return e.hit === true;
  if (g === 'disconfirmed') return e.hit === false;
  if (g === 'unmoved') return e.moved === false;
  if (g === 'moved') return e.moved === true;
  return false;
};
export const trialDescription = (deck, index, version = 1) => {
  const [event, gate] = trial(deck,index,version) ?? [];
  if (!event) throw new Error('unknown EMBER Major trial');
  return { event, gate };
};

/** Called once per selected Major at match initialization (not for unselected catalog content). */
export function registerEmberMajor(state, seat, cardId, column, op) {
  if (!MAJOR_TRIALS[op.deck]?.[op.index]) throw new Error('invalid EMBER Major trial');
  state.emberMajorTrials ??= [];
  const entry = { seat, cardId, column, deck: op.deck, index: op.index,
    rewardSupply: op.rewardSupply, awakened: false };
  // Do not add fields to V1 trials: their historical canonical match fingerprints
  // must remain byte-identical. Only the new V2 standards record a version tag.
  if (op.type === 'ember_major_trial_v2') entry.trialVersion = 2;
  state.emberMajorTrials.push(entry);
}
const seatOfEvent = (state, e) => {
  if (e.seat) return e.seat;
  const card = e.cardId ? state.cards[e.cardId] : null;
  if (card?.owner) return card.owner;
  const pid = e.partyId ?? e.actorPartyId ?? e.sourceParty ?? e.mentor ?? e.scout ?? e.wardPartyId;
  const party = pid ? state.parties[pid] : null;
  if (party?.owner) return party.owner;
  const member = e.memberId ? state.members[e.memberId] : null;
  return member?.owner ?? null;
};
const columnOfEvent = (state, e) => {
  if (Number.isInteger(e.column)) return e.column;
  const card = e.cardId ? state.cards[e.cardId] : null;
  if (card && Number.isInteger(card.column)) return card.column;
  const pid = e.partyId ?? e.actorPartyId ?? e.sourceParty ?? e.mentor ?? e.scout ?? e.wardPartyId;
  const party = pid ? state.parties[pid] : null;
  if (party) return party.region.column;
  const member = e.memberId ? state.members[e.memberId] : null;
  return member ? state.parties[member.party]?.region.column : null;
};
/**
 * Test recorded *already emitted* events exactly once per Major. The event snapshot is
 * deliberate: one new Major reward cannot trigger another Major in the same evaluation.
 * Applied at Count and after Tick; never a scoring action by the AI's explanation text.
 */
export function emberMajorAfterEvents(state, ctx, events) {
  if (!state.emberMajorTrials?.length || !events.length) return;
  const observed = [...events];
  for (const m of [...state.emberMajorTrials].sort((a,b)=>a.cardId<b.cardId?-1:a.cardId>b.cardId?1:0)) {
    if (m.awakened) continue;
    const [event, gate] = trial(m.deck,m.index,m.trialVersion??1);
    const matching = observed.find((e) => e.type === event && reach(gate,e) && (
      PASSIVE_EVENTS.has(e.type) || ((seatOfEvent(state,e) === m.seat) && (columnOfEvent(state,e) == null || columnOfEvent(state,e) === m.column))
    ));
    if (!matching) continue;
    const party = Object.values(state.parties)
      .filter((p) => p.owner === m.seat && p.alive && !p.retired && p.region.column === m.column)
      .sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)[0];
    if (!party) continue; // eligible evidence, but no living beneficiary in this column yet
    party.supply.push({ cardId:m.cardId, units:m.rewardSupply*ctx.U, suit:'ember-major', column:m.column });
    m.awakened = true;
    emit(state, events, 'ember_major_awakened', { seat:m.seat, cardId:m.cardId, deck:m.deck,
      tarotIndex:m.index, trigger:event, sourceEventId:matching.id, rewardSupply:m.rewardSupply,
      partyId:party.id, column:m.column });
  }
}
