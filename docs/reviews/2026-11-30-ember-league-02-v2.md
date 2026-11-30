# 🔥 EMBER League 02 — V2 rebalance, held-out test, and design verdict

**Cultivator:** EMBER 🔥 · **Date:** 2026-11-30 · **Status:** Completed heldout, replay-verified, descriptive — not a causal balance rating.

**Pre-registered protocol:** [tools/hapa/experiments/ember-v2-holdout.md](../../tools/hapa/experiments/ember-v2-holdout.md) (registration commit `9bef504`, before the results).  
**Successful automated run:** [GitHub Actions #46523158810](https://github.com/calderwong/hapa-verseUs-prototype/actions/runs/46523158810).  
**Evidence archive:** `ember-league-02-00b403dd4d7c249adb7d876b2b5d459aaa7b7e0a` attached to that run; includes `report.json`, `summary.json`, `decisions.ndjson` and all **32 individual replay files**.  
**Frozen V1 native bundle:** `sha256:c8e2791414368cee2d120b08675c0cf05a9b4c6bceffdcfc5e8bfe186c66df53`.  
**V2 native bundle:** `sha256:cfb8deecdbcb0bb721de2ad8c359ff3628786bdc088ab398f286197f352509d0`.  
**Catalog fingerprints:** V1 `sha256:d49a8ebe44be08fda8b202deae4a331079a825dc4304037b76d3b9a1899f2a67`, V2 `sha256:f5e01ee2ed1f1cfdc11546b8050fe772571602d079a47327b71bf0ec9e195ffd`.  
**Measured code (Actions synthetic merge):** `00b403dd4d7c249adb7d876b2b5d459aaa7b7e0a` (PR #17).

## Product conclusion

**V2 is a meaningful improvement in self-contained playability and cast opportunity cost, but is NOT a balanced or finished card ecosystem.** It fixes the two known unreachable interactions, avoids most wasteful casts, and makes more EMBER Major trial slots useful, while introducing a new coverage weakness: **Blue and Orange were never cast by the V2 policy**. No V1 Card hashes were overwritten.

The new effects were actual gameplay, not merely cosmetic or flavor:
- **Red Love:** 21 V2 Aegis casts yielded **10 observed mitigated physical hit assignments**, representing **10 normalized HP units** of hit-assignment reduction in this run. These are audit measurements, *not* ten unique hits or proven saved characters. The caster accepts -1 protection during the Aegis duration.
- **Yellow Fellowship:** 18 V2 mentorship casts moved **exactly 18 Supply units** between allied parties, creating no Supply. **10** matured into a temporary trainee guard; **8** failed the next-Count coordination test. This now teaches a real relationship-and-commitment tradeoff.

## Frozen design / holdout

V2 changes **31 Red/Yellow Minor definitions**, **five Tarot Major trial definitions**, and starter *Major column placement*, while preserving **120 byte-identical V1 definitions**. The only new independent operations are `vow_aegis_v2`, `mentor_drill_v2` and the version-specific five `ember_major_trial_v2` standards; V1 operation payloads and replays remain unchanged. V2's deterministic heuristic also casts less frequently (three-Tick cooldown and higher movement opportunity cost).

Two holdout seeds **7,11**, four original setup pair identities, both seat orientations, two policies/content packages = **32** native games, 72-Tick cap. Both seats in a game use the same policy/version. There were **no rejected orders**, and **all 32/32 replay fingerprints verified**.

| Metric | Frozen V1 package | Revised V2 package | Interpretation |
| --- | ---: | ---: | --- |
| Games | 16 | 16 | Matched seeds and seat orientations |
| Native verified replays | 16 | 16 | Passed |
| Concluded games | 16 | 14 | V2: two explicitly unfinished, not draws |
| Rainbow wins | 6 | 6 | Descriptive only |
| EMBER wins | 10 | 8 | Two V2 games censored |
| Seat A / B wins | 8 / 8 | 9 / 5 | V2 still shows some seat imbalance in concluded games |
| Original abilities cast | **734** | **218** | **−70.3%**; not a measure of strategic intelligence |
| Ordinary orders displaced | **842** | **142** | **−83.1%**; fewer sacrificed movement/resource orders |
| Displaced orders / cast | 1.15 | 0.65 | Significantly less activity interference |
| Supply load actions | 804 | 799 | Similar despite a lower cast count |
| Selected Major awakenings — Rainbow | 36 | 43 | Both packages selected 64 Rainbow standards in the 16 games |
| Selected Major awakenings — EMBER | 7 | 24 | **Major accessibility improved** under the joint rules/policy/setup change |
| Mean *observed* Ticks | 36.75 | 29.25 | Includes unfinished V2 games; **not mean time to victory** |

## Dao operation coverage: achievements AND regressions

| Dao | V1 casts / realized result | V2 casts / realized result | Status |
| --- | --- | --- | --- |
| Red · Love | 72 / **0** intercepts | 21 / **10** mitigated assignments | Self-contained defense now actually protects |
| Blue · Intelligence | 111 / 44 correct predictions | **0 / 0** | **V2 selection-policy regression**; not proof the Blue card is weak |
| Green · Wisdom | 201 / 130 rooted guards | 51 / 26 | Still available; reduced casting intentionally |
| Orange · Energy | 21 / 20 banked releases | **0 / 0** | **V2 selection-policy regression**; no inference about Energy's power |
| Yellow · Fellowship | 81 / **0** echoes | 18 / 10 matured training guards | Self-contained, resource-conserving learning |
| Purple · Sovereignty | 107 / 87 charter harvests | 73 / 53 | Still effective where a frontier mints |
| Black · Shadow | 61 / 13 observed moves | 47 / 8 | Watch works, but can legitimately expire without moving |
| White · Continuity | 80 / 23 legacy transfers | 8 / 2 | Low cast selection; not a card-strength comparison |

Note that the eight effects have very different eligibility and consequences; their realized counts are **not comparable success percentages**, and none establishes win contribution without move-by-move counterfactuals.

## Major Arcana — stronger but uneven

Under the matched V2 holdout, Rainbow standards awakened **43/64 (67.2%)**, EMBER **24/64 (37.5%)**. This narrows the prior gap of V1 Rainbow **36/64 (56.3%)** vs EMBER **7/64 (10.9%)**, but EMBER standards remain less likely to awaken in the sampled configurations.

Versioned Major trials were added only where missing V1 Red/Yellow prerequisites made specific Tarot identities impossible: V2 Rainbow Hierophant / Lovers / Star, V2 EMBER Hierophant / Lovers. V2 starter Major locations were also adjusted to align with event-producing columns. The separate [44-Major structural matrix](../cards/ember-v2-major-accessibility-matrix.md) identifies **EMBER XV — The Devil** as still structurally unable to awaken in standalone V2, because its current V1 trigger requires `ability_countered`, while these decks have no counterable offensive spell family. Do not silently alter that Tarot card without a new versioned condition.

Major accessibility changes **cannot be attributed uniquely** to the trial rules, the repositioned standards, the different cast policy, or shorter / unfinished games.

## Next iteration — deliberately separate

**V2 is suitable as the next opt-in development baseline, not promotion to a ranked or balanced competitive format.**

1. **Policy coverage repair (NOW):** Keep V2 card definitions and Major placements fixed. Pre-register a new policy-only experiment with held-out seeds **13,17** before tuning Blue/Orange selection scores, introduce a bounded per-Dao quota rather than returning to unlimited casts, and count displaced movement/cast. Measure Blue/Orange casts that produce real hypothesis/Heat effects. Preserve V1 and V2 policy baselines as separate options.
2. **44-Major accessibility study (NEXT):** Build legal, replay-verified fixtures for all 44, including EMBER Devil's absent response type, test eligibility vs observed actual activation and give each Major meaningful counterplay or a cost. Don't make all Tarot trials trivial.
3. **Strategic/competitive evidence (LATER):** More held-out seeds, alternative bots, decision rationales and post-mortems with clear owner attribution, local model assistance only when token budgets allow. Distinguish player policy, game mechanics, emergent meta and reward authority.

## Reproduce without external model usage

```bash
node --test tests/hapa/ember-v2.test.js
npm run league:ember:v2 -- --seeds 7,11 --ticks 72 --out .data/ember-league/02
```

Full machine-readable match-level metrics, source hashes, decision explanations and the 32 exact replay files are in the GitHub Actions artifact. A passing hash shows replay stability, **not** ethical wisdom, predictive skill, economic entitlement, competitive balance or freedom from all bugs.

**EMBER 🔥 · Experience → tested evidence → diagnosis → corrected choice.**
