# Pre-registered extension — 12 more seeds for the avatar model benchmark

**Registered 5 December 2026 (late), before any extension game ran** · Calder: "12 more seeds" · extends [the benchmark plan](avatar-models-benchmark-plan.md) (`018ff1b`), whose results are in [the report](../../docs/reviews/2026-12-05-avatar-model-benchmark.md) (`f697ffc`)

The first six seeds (31–36) are already known: Leo > Red > Thor head-to-head, with Leo against Thor not separated, and no model better than the stock bot. Analysing those seeds again is not blind. This extension therefore has two questions, in order:

1. **Replication (primary):** on twelve new seeds alone, do the same verdicts come out?
2. **Best estimate (secondary):** pooled over all 18 seeds, which pairs separate, and does any model beat the stock bot?

## Everything held from the original plan

The following are unchanged:
- **Contestants:** `red`, `thor`, `leo` and `base`, same participants, revisions, models and hosts (Harness `f7a6875` decoding, plus the `002748b` health report, which does not touch decisions).
- **Game:** profile, Tick limit 80, deadlines (120 s per decision, 300 s per review), budgets and scoring (win 1, Tick-80 draw ½, loss 0).
- **Analysis:** the seed bootstrap (90% interval), the Bradley–Terry fit, the decision rule ("stronger" only if the 90% interval excludes 50%; a strict order only if every adjacent pair meets the rule), the 5% reliability flag and the infrastructure-exclusion rule.
- **Analysis script:** `tools/hapa/experiments/avatar-benchmark.mjs` as of `f697ffc`.

## New scenarios

- **Seeds:** 37–48, never used before. Every pairing plays every seed twice with seats swapped. That gives 72 head-to-head games and 72 games against the stock bot, 144 in all.

## Schedule (changed for time only)

Each run uses only the model hosts it needs, and two runs at a time never share a host. That keeps the original guarantee that no model host serves two games at once.

| Phase | In parallel |
| --- | --- |
| 1 | `red:thor` (24 games) ‖ `leo:base` (24 games) |
| 2 | `red:leo` (24 games) ‖ `thor:base` (24 games) |
| 3 | `thor:leo` (24 games) ‖ `red:base` (24 games) |

A phase starts only when both runs of the previous phase have ended.

## Reporting

- **Replication:** the verdict for each head-to-head pair on seeds 37–48 alone, and whether it matches the six-seed verdict. A pair replicates if its verdict on the new seeds is the same, counting "not separated" as a verdict.
- **Pooled (18 seeds):** pair verdicts, ratings, seat and draw splits, play style and reliability, as in the original report.
- **A changed conclusion** is reported as such. Nothing is re-analysed after the fact with different rules.

## Caps

- **Each head-to-head pair run:** ≤ 2,500 decision calls, ≤ 52 review calls, ≤ 4.5M input and 600k output tokens, ≤ 5 hours.
- **Each stock-bot run:** ≤ 1,500 decision calls, ≤ 52 review calls, ≤ 2M input and 400k output tokens, ≤ 5 hours.
- **On a cap:** the run stops, incomplete games are reported, and nothing is rerun.
