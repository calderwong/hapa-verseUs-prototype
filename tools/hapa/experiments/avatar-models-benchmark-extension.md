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

## Deviation recorded before any rerun (6 December 2026, 05:50 UTC)

**What happened:**
- At 04:27 UTC the Versus Harness refused every request with HTTP 503 `spool_full`. Its journal's queue of events for Second Brain sync had reached the 10,000-event cap; nothing drains that queue in the Versus supervisor.
- Phase 1 was clean except its last game (seed 48, Thor seat A against Red): all 30 of its model decisions were unavailable.
- Phases 2 and 3 ran entirely without a model: 100% of model decisions were unavailable, so every model seat was played by the stock bot.

**Response (Calder chose a fresh state root):**
- The full state folder was moved aside unchanged (`~/.hapa-harness-versus-spool-full-20261206`).
- The Harness was restarted on an empty journal with the same private config and token.

**Deviation from "excluded and not replayed":**
- The rule exists so that no one chooses which results to keep. Here no model played at all in the affected games: this is an outage, not a selection.
- So phases 2 and 3 are rerun in full as new runs, and the seed-48 Red–Thor pair is rerun as a fourth phase (both seat orders).
- **Kept from the original runs:** phase 1 except that one game.
- **Not used:** the outage runs (`run-6d1238d6…`, `run-6ea69369…`, `run-4c53050e…`, `run-df73c3aa…`) and the seed-48 Thor-seat-A game of `run-2ad883de…`. They are reported only as excluded.
- **Seed-48 Red-seat-A:** already valid in phase 1, so its rerun counts only as a determinism check (same game expected) and is not scored twice.
- **Pre-registered rule, now enforced by the analysis:** a game where more than 10% of a model's decisions failed for infrastructure reasons is excluded and listed. The analysis also counts each (pairing, seed, seat order) cell once.

## Second deviation, recorded before any result was read (6 December 2026, 10:52 UTC)

Committed as `f06a11d` at 10:52:42 UTC, 14 s before the first fill run was created. The heading first said 11:10 UTC by mistake.

**What happened:**
- A run's 5-hour wall cap counts from when the run is *created*, not from when it starts. All rerun runs were created at 05:49 UTC, but phase 3 started only at 08:40 UTC.
- **Thor–Leo** (`run-9e17b6c3…`) reached its wall cap at 10:51 UTC after 2 h 11 min of play. 20 of its 24 games had been played. The four not admitted are seeds 47 and 48, both seat orders, the last in the run's fixed order.
- **Phase 4** (`run-2a092da0…`, seed-48 Red–Thor) was already past its cap when its turn came and played no game.
- No other cap was reached. Red–Thor and Leo–base (phase 1), Red–Leo, Thor–base and Red–base are complete.

**Response:**
- The cap was spent on queue time created by my schedule, not on play. The missing cells come last in a fixed order and were never played, so filling them selects nothing.
- These cells are played in two new runs, each created immediately before it starts, one after the other (they share Thor's host):
  1. `thor:leo` on seeds 47 and 48 (4 games), with the same caps as the Thor–Leo run;
  2. `red:thor` on seed 48 (2 games), as the phase-4 rerun intended.
- Every other rule of this plan and the first deviation still applies, including the seed-48 Red-seat-A determinism check.
- This was decided before any extension game result was read.

## Correction found after results were read (6 December 2026)

- **The miscount:** the second deviation says 20 of Thor–Leo's games had been played. In fact 19 had finished. The 20th (seed 46, Leo as seat A) started and was cut off at Tick 11 by the same wall cap.
- **Why it is not filled:** this was noticed only after the results were read, so filling it now would be a choice made after seeing them. Under this plan's cap rule it is reported as incomplete and not played. Leo vs Thor is scored on 23 games.
- **Determinism check:** the analysis first compared the two seed-48 Red-seat-A games by final state fingerprint, and they differed. The state includes its match ID, so two matches never share a fingerprint. Comparing the play itself showed identical games: every Tick's plans and choices, all 60 decisions and the outcome. The analysis now compares the play.

