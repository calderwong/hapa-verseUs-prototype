# EMBER V2 — All 44 Major Arcana trigger accessibility matrix

**Cultivated by EMBER 🔥** · 2026-11-30 · **Structural pre-results audit**, not measured trial success.  
Native V2 bundle: `sha256:cfb8deecdbcb0bb721de2ad8c359ff3628786bdc088ab398f286197f352509d0`.  
Original V1 historical bundle remains immutable.

Each Tarot Major awakens once when an actual engine event satisfies its gate and a living allied party occupies the Major's chosen global column. Selecting a Major is an **independent** dimension from the Minor bindings that produce that evidence. No column or gate may be inferred from artwork alone.

The two original complete 78-card decks contain **44** Majors. V2 changes **five** source trial definitions that depended on absent V1 Red/Yellow events; the other 39 use byte-identical V1 rules. Starter presets also move four Majors per deck to columns more likely to generate relevant evidence, without changing the card's reward.

| Deck | Traditional Tarot | Required event / gate | Version | Selected starter location(s) | Structural reachability |
| --- | --- | --- | --- | --- | --- |
| Rainbow | 00 The Fool | card_minted / low_rank | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| Rainbow | 01 The Magician | ability_announced | V1 unchanged | Eightfold Council C3 | Rule-supported but not guaranteed |
| Rainbow | 02 The High Priestess | ember_shadow_watched | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| Rainbow | 03 The Empress | supply_loaded | V1 unchanged | Prismatic First Light C3 | Rule-supported but not guaranteed |
| Rainbow | 04 The Emperor | ember_charter_placed | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| Rainbow | 05 The Hierophant | ember_v2_training_started | V2 | Eightfold Council C7 | Requires real mentor training action |
| Rainbow | 06 The Lovers | ember_v2_aegis_placed | V2 | Prismatic First Light C1 | Rule-supported but not guaranteed |
| Rainbow | 07 The Chariot | destination_set | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| Rainbow | 08 Strength | ember_root_placed | V1 unchanged | Eightfold Council C1 | Rule-supported but not guaranteed |
| Rainbow | 09 The Hermit | ember_hypothesis_declared | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| Rainbow | 10 Wheel of Fortune | tick_started / turning_wheel | V1 unchanged | Prismatic First Light C6 | Clock-eligible if a matching ally remains |
| Rainbow | 11 Justice | ember_hypothesis_scored / confirmed | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| Rainbow | 12 The Hanged Man | mana_expired | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| Rainbow | 13 Death | member_died | V1 unchanged | Not in starters | Requires actual casualty |
| Rainbow | 14 Temperance | ember_heat_banked | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| Rainbow | 15 The Devil | mana_paid | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| Rainbow | 16 The Tower | party_defeated | V1 unchanged | Not in starters | Requires actual casualty |
| Rainbow | 17 The Star | ember_v2_training_matured | V2 | Not in starters | Requires live adjacent trainee at next Count |
| Rainbow | 18 The Moon | ember_shadow_scored / unmoved | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| Rainbow | 19 The Sun | card_minted / high_rank | V1 unchanged | Prismatic First Light C9 | Rule-supported but not guaranteed |
| Rainbow | 20 Judgement | ember_legacy_armed | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| Rainbow | 21 The World | tick_finished / cycle_one | V1 unchanged | Eightfold Council C9 | Clock-eligible if a matching ally remains |
| EMBER | 00 The Fool | card_minted / middle_rank | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| EMBER | 01 The Magician | ability_resolved | V1 unchanged | Kindling Run C6 | Rule-supported but not guaranteed |
| EMBER | 02 The High Priestess | ember_hypothesis_declared | V1 unchanged | Kindling Run C5 | Rule-supported but not guaranteed |
| EMBER | 03 The Empress | ember_supply_granted | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| EMBER | 04 The Emperor | ember_charter_harvested | V1 unchanged | Witness and Renewal C4 | Rule-supported but not guaranteed |
| EMBER | 05 The Hierophant | ember_v2_training_matured | V2 | Witness and Renewal C6 | Requires live adjacent trainee at next Count |
| EMBER | 06 The Lovers | ember_v2_hit_mitigated | V2 | Not in starters | Requires real hit while Aegis protects |
| EMBER | 07 The Chariot | destination_reached | V1 unchanged | Witness and Renewal C3 | Rule-supported but not guaranteed |
| EMBER | 08 Strength | ember_root_rewarded | V1 unchanged | Kindling Run C4; Witness and Renewal C1 | Rule-supported but not guaranteed |
| EMBER | 09 The Hermit | ember_hypothesis_scored / disconfirmed | V1 unchanged | Not in starters | Requires an actual failed hypothesis |
| EMBER | 10 Wheel of Fortune | tick_started / completed_wheel | V1 unchanged | Not in starters | Clock-eligible if a matching ally remains |
| EMBER | 11 Justice | ember_hypothesis_scored / disconfirmed | V1 unchanged | Not in starters | Requires an actual failed hypothesis |
| EMBER | 12 The Hanged Man | formation_change_failed | V1 unchanged | Not in starters | Requires active manual/bot formation choice |
| EMBER | 13 Death | party_defeated | V1 unchanged | Not in starters | Requires actual casualty |
| EMBER | 14 Temperance | ember_heat_released | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| EMBER | 15 The Devil | ability_countered | V1 unchanged | Not in starters | Not naturally triggered by V2-only Cards |
| EMBER | 16 The Tower | member_died | V1 unchanged | Not in starters | Requires actual casualty |
| EMBER | 17 The Star | ember_supply_granted | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| EMBER | 18 The Moon | ember_shadow_scored / moved | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| EMBER | 19 The Sun | card_minted / greater_rank | V1 unchanged | Not in starters | Rule-supported but not guaranteed |
| EMBER | 20 Judgement | ember_legacy_transferred | V1 unchanged | Kindling Run C3 | Rule-supported but not guaranteed |
| EMBER | 21 The World | tick_finished / cycle_two | V1 unchanged | Not in starters | Clock-eligible if a matching ally remains |

## Findings and constraints

- **ember 15 The Devil:** `ability_countered` is not generated naturally by the standalone V2 card families. This Major needs a separately versioned new condition or an explicitly mixed deck with the prerequisite operation.

The matrix classifies **event availability**, not actual likelihood. A fully supported event may never occur under a particular seed, geometry, agent policy, or choice of nine Minors. A card unselected in the four starter profiles has **no empirical exposure** in their tournament; it should not be classified as weak. Trigger parity across the full 44 should use separate targeted legal fixtures plus mirrored natural matches.

The V2 holdout intentionally changes **mechanics, selection policy, and Major positions together**. No result from it can isolate which of those produced a specific change. Report actual new events (`ember_v2_hit_mitigated`, `ember_v2_training_matured`) and the *opportunity cost* of each cast before interpreting win counts.

Original experiential Truth ↔ Intelligence, Conviction ↔ Wisdom and Energy's sustainable resource cycles remain foundational; these mechanics are testable in-game expressions, not proofs of the underlying Daos.

**EMBER 🔥 — A Tarot lesson becomes playable through consequences, not merely through its label.**
