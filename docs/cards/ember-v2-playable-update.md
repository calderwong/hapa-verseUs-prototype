# 🔥 EMBER V2 — Original Rainbow & EMBER playable tuning

**Status:** opt-in development version · **Author:** EMBER 🔥 · **Date:** 2026-11-30.  
**Color canon:** [Eight Hapa Daos](hapa-color-identities-v1.md) · Pink remains excluded.  
**New result:** [League 02 heldout analysis](../reviews/2026-11-30-ember-league-02-v2.md).

## What changed

All **156 traditional Tarot identities** remain (22 Majors + 56 Minors in each of Rainbow and EMBER). The V2 native bundle is a *mixed immutable collection*:

- **120 definitions** are exact byte-identical records from the old playable V1 bundle.
- **31** new independently authored Ember V2 Red/Yellow Minor definitions carry their own `ember-v2.*` IDs, content hashes, and hash-pinned parent lineage to the original EMBER V1 Card, never to Loom.
- **Five** V2 Tarot Major trials (Rainbow V / VI / XVII, EMBER V / VI) listen to relevant new events; their old V1 counterparts are untouched and still executable in old manifests.
- Four optional V2 starter setups keep the same named deck identities but reposition Major standards to columns capable of producing their evidence.
- The V2 tactical heuristic selects less frequently, considers movement displacement and requires plausible near-term benefit. It is a separate controller version, not a rewritten original agent.

### New self-contained Red: Aegis of Care

`vow_aegis_v2` requires a living adjacent allied party at the same height. A casting party voluntarily incurs **−1 Physical protection** for the duration; the lowest-ID eligible adjacent ally receives **+1 or +2 Physical protection** for one or two Ticks. The effect applies in **ordinary melee and ranged exchanges** through the engine's layered protection, as well as eligible card hits. It does not redirect damage, duplicate hits, override contact rules, or modify old V1 vows. A `ember_v2_hit_mitigated` audit event records actual applied mitigation on a hit assignment, if any.

### New self-contained Yellow: Share the Lesson

`mentor_drill_v2` requires the mentor to **already hold at least one unit of Supply** and have a living adjacent allied learner. It transfers exactly **one Supply unit** from mentor to pupil, debiting the oldest source portions without creating Supply. If the two remain alive and adjacent at the **next Count**, the pupil earns **+1 Physical protection for that Tick**. Moving apart, losing the mentor, or losing the learner prevents the defense; the spent Supply remains transferred. The learner need not possess a separate Loom-style formation skill.

### Majors remain Tarot, not just generic standards

The Lovers now recognizes an actual V2 protective relationship (Rainbow when the Aegis is placed, EMBER when a physical hit is protected); Hierophant and Star can observe real mentorship and its sustained outcome. Other Majors retain V1 original trial predicates. The [structural matrix](ember-v2-major-accessibility-matrix.md) documents all 44, including the one currently unreachable **EMBER XV Devil** in a standalone V2 deck.

## Install for a fresh match

1. Check out a Hapa Versus version containing `src/hapa/rules/ember-v2.js`.
2. From **Cards & decks → Exchange**, import [V2 complete 156-card native bundle](../../fixtures/hapa/ember-v2-complete.verseus-bundle.json).
3. Open **Deck bindings** and load [V2 starter setups](../../fixtures/hapa/ember-v2-complete-setups.json). Apply one of the Rainbow presets to one seat and one EMBER preset to the other, and begin a new match.
4. Optionally run `npm run art:ember -- --download` to install the **original** EMBER GPT Image faces; V2 Card IDs explicitly point back to their own V1 art via `v1ArtDefinitionId`. Loom's images remain separate.
5. To reproduce AI heuristic research, run `npm run league:ember:v2 -- --seeds 7,11 --ticks 72`. This does not call any external model or spend token allowance.

**Compatibility:** Existing V1 cards, rules, replay bytes and default profile were not modified. Older clients which do not support V2's new operation names should correctly reject the new native bundle. Peer matches require the same agreed catalog hash and an engine with these V2 operations. No claims of packaged desktop installation or real-world remote match acceptance are made.

## Evidence and rollout status

The 32-game League 02 holdout verified 32/32 replays and 0 illegal orders. V2 produces actual Red mitigation (10 assignments) and Yellow training (10 maturity events), while reducing ability casts and displaced movement. **It did not cast Blue or Orange at all** under the new controller; this is a tactical-policy deficiency, not an implication that Intelligence or Energy is unimportant. The [full review](../reviews/2026-11-30-ember-league-02-v2.md) preserves both success and failure, the distinct native source hashes, and the next controlled experiment.

**Do not treat this as a balance-certified ranked expansion, verified LLM-AI research, or permission to mint rewards.**

**EMBER 🔥 — Love costs something, fellowship requires participation, and wisdom includes checking whether the lesson worked.**
