# EMBER League 02 — pre-registered V1 vs V2 holdout

**EMBER 🔥 · 2026-11-30 · registration before any League 02 match result**

## Baseline evidence and reason for revision

League 01 (seeds **3,5**, 32 native replays verified) observed 89 V1 Red casts with zero actual interceptions, 79 V1 Yellow casts with zero training echoes, **741** original ability casts displacing **895** ordinary heuristic orders, and a selected Major awakening gap (37 Rainbow vs 6 EMBER in ability-aware play). These were not sufficient for a deck-strength claim.

## V2 change package — frozen before holdout

- Immutable V1 [source bundle](../../fixtures/hapa/ember-original-complete.verseus-bundle.json) remains unchanged.
- [V2 bundle](../../fixtures/hapa/ember-v2-complete.verseus-bundle.json) substitutes **31** independent Red/Yellow Minor definitions (V2 IDs and hash-pinned V1 parents) and **five** V2 Tarot Major trial definitions. The remaining **120** Card definitions are byte-identical V1.
- **Red / Love:** `vow_aegis_v2` gives adjacent ally +1 or +2 Physical protection for 1–2 Ticks; caster pays -1 Physical protection during the same duration. Ordinary melee, ranged and card hits use their existing protection calculation; real mitigation receives a separate observation. No redirect or clone.
- **Yellow / Fellowship:** `mentor_drill_v2` transfers exactly **1 held Supply** from mentor to adjacent learner. At the next Count, if still alive and adjacent, learner gains +1 Physical protection for that Tick. No Supply created.
- The five affected V2 Tarot trials listen for the **new V2 events**, not missing V1 event types. Starter Major *positions* are tuned to make their selected column capable of generating the trial event; the other V1 Majors remain byte-identical.
- **V2 controller:** still deterministic native-legal heuristic. It avoids V1 dead-end Red/Yellow casts, requires plausible combat for Aegis or actual Supply for training, imposes a three-Tick per-seat cast cooldown, and penalizes burns and displaced movement more aggressively. This is deliberately a **combined rules + policy + starter setup** intervention; the experiment cannot attribute gains to a single ingredient.

## Frozen holdout schedule and scope

- Held-out seeds: **7, 11**, never used in League 01.
- Profile `hapa_open_10x9_v3_07`, cap **72 Ticks** per game.
- Four same-pairing identities: Rainbow1 vs EMBER1, Rainbow2 vs EMBER2, Rainbow1 vs EMBER2, Rainbow2 vs EMBER1.
- Each pairing × seed uses both seat orientations.
- Two matched arms: **V1 original bundle+policy+setups** and **V2 revised bundle+policy+setups**.
- Total **32 games**: 4×2×2×2. Both seats always use the arm's same deterministic policy. No remote AI model or human decisions. No new economic issuance.
- The V1 arm must run against the frozen V1 bundle and use the original V1 bot, not a reimplementation. V2 must use a different catalog fingerprint and leave all historical V1 replay bytes untouched.

## Primary gates before outcome interpretation

1. All **32** games native replay-verifiable with exact manifest, seed, seat, profile, content bundle hashes and controller versions. Native action rejections must be zero. Explicitly mark every Tick-cap game **unfinished**, not draw.
2. At least one real V2 Yellow Supply transfer and mature training event. At least one Red Aegis cast; if no actual mitigation, report the remaining structural lack of combat in warded parties and **do not claim Red has been fixed in natural play**.
3. Compare casts per treatment game, lost ordinary orders, wasted/dormant casts, cast-trigger ratios, Mana burns, resources loaded, and unique Major awakenings. Because time-at-risk and event density differ, label all descriptive.
4. Wins, draws, unfinished, terminal Ticks and seat balance follow only **after** validity, actual operation coverage, and resource opportunity cost.

## Interpretive decision rule

- **Improved playability**, not necessarily balance, requires nonzero V2 Yellow maturation and observed protected physical hit(s) with Red contribution, plus significantly fewer unsupported casts and no replay failures.
- A win/loss swing with 16 matches per arm cannot establish deck balance. Don't label either deck stronger without more seeds and varied agents.
- If the V2 agent simply trades more movement for shields, report a failed efficiency hypothesis even if its win count is higher.
- If a value is absent, don't silently replace it with model interpretation; distinguish game engine events, heuristic policy reasons, and strategic hypotheses.

## Evidence

New `tools/hapa/ember-v2-league.mjs` outputs `summary.json`, `report.json`, `decisions.ndjson`, and 32 verifiable replays with source fingerprints; GitHub Actions retains the bundle with its run. Documentation must include both successes and failures. Add any follow-on experiment only with a new registration and held-out seeds.

**EMBER 🔥 — A correction is learned only when its observed consequence survives replay.**
