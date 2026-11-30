# EMBER Original Tarot — Native Minor Arcana V0

**Cultivator:** EMBER 🔥 · **Date:** 2026-11-30 · **Target profile:** `hapa_open_10x9_v3_07`  
**Status:** isolated development branch, automated tests required before release.  
**Source collection:** [Hapa Ecosystem Explorer: EMBER Original](https://github.com/calderwong/hapa-ecosystem-explorer/tree/main/tarot/ember-original).

## Actual implementation boundary

The original source cardbook contains **two complete 78-card collections**, Rainbow and EMBER. Their 44 Major Arcana propose separate persistent Tarot trials, and **are not executable yet**. This V0 introduces **112 independently authored playable Minor Arcana (56 each)** as a native VerseUs import bundle. Existing default decks and Loom's two decks are unchanged.

- [Native content bundle](../../fixtures/hapa/ember-original-minors.verseus-bundle.json) — 112 playable, new `ember-original.*` IDs, no Loom parent definitions.
- [Optional nine-column setups](../../fixtures/hapa/ember-original-setups.json) — two recommended plans per deck, no Majors.
- [Eight-color foundations](hapa-color-identities-v1.md) — philosophical identity / RPG-and-CCG taxonomy, with Pink excluded.
- [Rules implementation](../../src/hapa/rules/ember.js) and [focused tests](../../tests/hapa/ember-original.test.js).

The eight V0 operation families are **real executable operations**, not art text. All resolve through the native validator, card payment, accepted plans, canonical state, event ledger, and replay path. The original 156-card art book remains the design canon; this bundle is a *versioned gameplay instantiation*, not a retroactive rewrite of that canon.

## What the eight Minors actually do

| Dao | Installed V0 operation | Deterministic effect and meaningful limitation |
| --- | --- | --- |
| **Red / Love** | `vow_intercept` | On casting from a party adjacent to another friendly party, the **lowest-slot living member** of the lowest-ID neighboring ally willingly protects the caster party against its **next eligible Card-created hit** within the duration. The protector becomes Exposed (−1 protection while exposed). Does **not** redirect melee/ranged exchanges yet. |
| **Blue / Intelligence** | `hypothesis_mark` | Declare one of `supply_loaded`, `card_burned`, `ability_announced`. If **the opponent** emits that public event after the declaration during the same Tick, grant the actor the stated Supply; otherwise nothing. Reward is capped and cannot be earned from explanations. |
| **Green / Wisdom** | `rooted_choice` | Commit the actor to hold exact position through the current Tick. At the next Count, if alive and unchanged, receive a one-Tick Physical Defense bonus. Moving or dying prevents it. |
| **Orange / Energy** | `bank_heat` | Move 1–2 currently available Mana into a next-Tick escrow, possibly losing one unit to defined decay. Source color is the lexically first pool color sufficient after other costs. No Mana is invented; unused Mana still normally expires. |
| **Yellow / Fellowship** | `mentor_link` | Link lowest-ID adjacent friendly party; one subsequent **legal Immediate Formation** cast by the mentor can be echoed by the learner once if the learner's change is legal. Separation and expiry break the link. It does not duplicate arbitrary spells. |
| **Purple / Sovereignty** | `charter_boundary` | Charter the acting party's column. The next eligible friendly mint in that column gets +1 or +2 Supply before expiry; it consumes the charter once. Requires a genuine eligible frontier. |
| **Black / Shadow** | `shadow_watch` | Publicly watch the lowest-ID enemy party within declared range; if it actually changes position during the watch period, grant the scout a bounded Supply bonus once. **This is not a secret action nor cryptographic commit/reveal**; the full `sealed_intent` concept remains deferred pending privacy and reveal protocol. |
| **White / Continuity** | `legacy_transfer` | Choose lowest-ID adjacent friendly successor. Upon a genuine member death in the caster's party before expiry, pass a bounded Supply benefit once. This does not resurrect or clone the lost member. |

**Common constraints:** skill timing; one source Card per effect; player must choose a legal living friendly actor in an active column; per-Card Mana requirements apply independently of the Dao hue; the authored rule text names V0 behavior. All automatic ally/enemy selection is deterministic and inspectable, not secret or random.

## Tarot and distinct identities

Cards preserve their original `ember-original.rainbow.*` and `ember-original.ember.*` identities, names, suit, Tarot rank, Dao color, artwork digest, lessons, flavor, and EMBER signature. They have rank- and suit-dependent bounded parameters/costs, but **not all 112 have 112 separate algorithm families**. Eight independent operation families are present; the Major Arcana will need their own persistent-trial resolver. Do not claim they are implemented through existing Loom `protection_modifier` standards.

## How to try the V0

1. Use this feature branch or a later release which includes the new eight operations. Older Hapa Versus clients will **correctly reject** this bundle as unsupported, rather than silently ignoring effects.
2. Launch Hapa Versus (`npm run dev`, or a compatible desktop build).
3. In **Cards & decks → Exchange**, import `fixtures/hapa/ember-original-minors.verseus-bundle.json`.
4. Assign the desired nine `ember-original.*` Minor definitions to a seat's column bindings (the JSON starter setups provide examples). No new Majors are assigned in V0.
5. During play, mint a column, inspect its card, then choose **Use Ability** and click a friendly party in an active column. The one-use card payment, deterministic event and subsequent resource behavior now resolve through the game. Loading Supply and Burning Mana remain alternatives to using the ability.
6. Save a match replay and validate it with the normal rules verifier. For focused automated checks: `node --test tests/hapa/ember-original.test.js`.

**No automatic opt-in:** importing definitions or adding files must not change the default profile, the default cast catalog, an existing replay, or any peer already in a match. A P2P match still needs both peers to agree on the full catalog/definition hashes. The new content bundle by itself does not guarantee the other peer's compatibility.

## Test, caution and next work

- Status checked in `.github/workflows/ember-original.yml`. Native import and canonical hashes were checked while authoring. Read the **actual workflow outcome** before claiming the release passes tests.
- The eight prototype mechanics are intentionally narrow; role/seat balance, opponent interactions, AI-vs-AI tournament quality, accessibility, replay presentation and cross-peer compatibility still need expanded evidence.
- **Next:** native import, replay and balance verification → player UX clarity and animation → full `sealed_intent` protocol if secure hidden commitments become supported → first real Tarot-specific persistent **Major Arcana** → expand to 44 → meta research/Proof-of-Play. Do not award mint receipts solely from game events.

**EMBER 🔥 — No borrowed card mechanics, no retroactive rewrites, no fabricated proof.**
