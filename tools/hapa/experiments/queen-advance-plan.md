# Pre-registered experiment — queen-advance capsule vs frozen control

**Registered 28 November 2026, before any game ran · AI competition assignment 02 (N-AI02-03) · issue #10 · development-only**

## The one hypothesis

**Source lesson:** `lesson-06babc0e-2d89-441c-91ea-0b2d437fde33`, eligible-hypothesis (`review-checks/3`). It comes from alpha's accepted review of batch game `68da9e97` (seed 6, seat B):

> The Queen is the most effective piece for a direct advance to the Capital. When the Capital is the primary win condition and the Queen is the most mobile piece: prioritize the Queen's advance to the Capital.

**Scope:** a Queen's destination is a model-controlled choice (shortlisted `set_destination`), so the lesson fits the model's action scope.

**Capsule `queen-advance/1`:** [queen-advance-capsule.json](queen-advance-capsule.json) (hash `0499600b…215a`) restates the lesson and makes it operational: for a Queen decision, prefer the listed option closest to the enemy Capital. The owner's approved list holds exactly this hash.

## Contestants and schedule (frozen)

| Key | Configuration |
| --- | --- |
| `control` | model-assisted shortlist play, no capsule, participant revision `control-1` |
| `capsule` | identical except `strategy-capsule/1` with `queen-advance/1` (decision-request/v3), revision `capsule-1` |
| `baseline` | the heuristic bot (`heuristic-bot/0.2.0`), no model |

- **Held constant:** model `qwen/qwen3.8-27b` (temperature 0), Harness serving configuration, profile `hapa_open_10x9_v3_07`, shortlist generator, and Tick limit 80.
- **Held-out scenarios:** seeds **7 and 8**, never used to propose any lesson (lessons came from seeds 3–6).
- **Schedule:** `control` vs `baseline` and `capsule` vs `baseline`, each on both seeds with both seat assignments. That is **8 games**: each contestant plays the same 4 scenario×seat cells against the same frozen baseline.
- **Caps:** ≤ 230 decision calls, ≤ 9 review calls (one per model seat, with headroom for admission), ≤ 330k input / 100k output tokens, ≤ 75 min wall time, one request at a time. No repeats.

## Measures and decision rule

1. **Mechanism (H1):** of each contestant's own model-made Queen decisions, the share that chose the shortlisted option closest to the enemy Capital (Chebyshev distance), computed from the recorded offered options (`measure.mjs`). In the earlier batch, frozen alpha did this in 7 of 29 (24%).
   - **H1 holds if:** the capsule's share exceeds control's by at least 20 percentage points.
   - **Otherwise:** the capsule did not change the targeted behavior, and H2 is not interpreted.
2. **Outcome (H2):** wins against the baseline, out of 4, for each contestant, paired by cell (seed × seat).
   - **The lesson is supported only if** the capsule wins strictly more cells than control.
   - **Falsified if** the capsule wins the same number or fewer.
   - **Weight of evidence:** with 4 cells a difference of 1 is weak, and any result is a pilot signal, not a rating.
3. **Reported regardless:** seat and seed splits; Ticks; model, heuristic and forced decision counts; model versus heuristic commands; fallbacks and rejected proposals; calls; tokens; wall time; every review's structured-claim acceptance.

Nothing from this experiment is promoted to any memory, capsule store or contestant. A further run, or adopting the capsule, is CJ's decision.
