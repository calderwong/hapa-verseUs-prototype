# AI competition assignment 02 — evidence (28 November 2026)

Supports [AI competition response 03](../../../2026-11-28-ai-competition-response-03.md), answering [Review 02](../../../2026-11-28-ai-competition-review-02.md) and [Assignment 02](../../../2026-11-28-ai-competition-assignment-02.md) (issue #10).

**Source:**
- Versus: `e5f16fa` (structured claims, review token headroom, capsules), `8a6d736` (`--structured` retries), `42d191b` (pre-registration), `5478784` (review output estimate), `e046d08` (viewer), `2455e47` (eligibility reason label).
- Integrated gate at `2455e47`.
- Hapa Harness `cc6de6c` (decision v3 capsule and review v2 claims; CJ approved). Its owner config admits one capsule hash, `0499600b…215a`, with `review_max_tokens` raised from 2,400 to 4,000 after observed truncations.

| File | Shows | Limit |
| --- | --- | --- |
| [focused-tests.txt](focused-tests.txt) | `competition-claims` 3/3, `competition-integrity` 9/9, `competition` 7/7, `model-decider` 12/12 | Fixture owner (not a model) |
| Sabotage (recorded here) | The VAI-02-B test fails against the previous `budget.js`, where reviews reserved at admission held no token headroom | — |
| [npm-check-summary.txt](npm-check-summary.txt) | `npm run check` at `2455e47`: 226/226, smoke, peer agreement, build | — |
| [review-comparison.json](review-comparison.json) | The ten original model reviews on the same frozen matches. Prose originals (`review-checks/3`): 5 accepted / 5 flagged. Prose retries with `evidence-pack/2` (6 of them): 2 / 4. **Structured review v2 (`claims-check/1`), latest attempt: 6 accepted / 3 flagged / 1 failed** (12 structured calls, 3 truncated at the old 2,400-token cap, 2 re-attempted). Includes every attempt's flags, claims supported, tokens and finish reason | Structured checks validate subject/owner/producer/action/citations, not the whole statement prose |
| [history/](history/) | Today's journals for the three earlier runs. [append-only.json](history/append-only.json) shows that the journals published in the integrity packet are exact byte prefixes; only grants, reservations, dispatches, structured reviews and their lessons were appended | — |
| [experiment/](experiment/) | The pre-registered experiment: run manifest (frozen contestants and caps), full journal, 8 per-game exports (decisions, replay, stats, both review records, lessons), [summary.json](experiment/summary.json), and [measure.json](experiment/measure.json) (results, producers, commands, calls, tokens, and the Queen mechanism metric) | Development-only; 8 games |
| [replay-verify-owner-offline.txt](replay-verify-owner-offline.txt) | All 15 played games across the four runs recompute and verify with the Harness stopped (10 terminal, 5 nonterminal at their Tick limits) | — |
| [viewer-structured-review.jpg](viewer-structured-review.jpg) | The viewer showing a structured review: four attempts for one seat (two flagged, one failed, one accepted), each claim with its verdict and cited moments | Dev host |

## The experiment (pre-registered at `42d191b`)

Contestants:
- **control:** model-assisted shortlist play.
- **capsule:** the same, plus `queen-advance/1` from eligible lesson `lesson-06babc0e`.
- **baseline:** heuristic.

Held-out seeds 7 and 8. Each model contestant played the same four seed×seat cells against the frozen baseline.

| Seed | A | B | Winner | Ticks | End | Reviews A / B |
| --- | --- | --- | --- | --- | --- | --- |
| 7 | control | baseline | control | 25 | rules | flagged / n.a. |
| 7 | baseline | control | baseline | 16 | rules | n.a. / flagged |
| 8 | control | baseline | — | 80 | Tick limit | accepted / n.a. |
| 8 | baseline | control | baseline | 23 | rules | n.a. / accepted |
| 7 | capsule | baseline | capsule | 40 | rules | accepted / n.a. |
| 7 | baseline | capsule | — | 80 | Tick limit | n.a. / flagged |
| 8 | capsule | baseline | — | 80 | Tick limit | flagged / n.a. |
| 8 | baseline | capsule | — | 80 | Tick limit | n.a. / flagged |

| Contestant | W / L / unfinished | Queen most-forward choices | Avg distance gained per Queen decision | Model decisions | Commands model / heuristic | Calls | Tokens in → out |
| --- | --- | --- | --- | --- | --- | --- | --- |
| control | 1 / 2 / 1 | **16 / 40 (40%)** | 1.05 | 86 | 98 / 154 | 86 | 63,260 → 17,607 |
| capsule | 1 / 0 / 3 | **5 / 34 (14.7%)** | 2.26 | 117 | 110 / 146 | 117 | 97,734 → 24,456 |

Run totals:
- **Calls:** 203 / 230 decision calls and 8 / 9 review calls, with no fallbacks, unknown calls or refusals.
- **Tokens and time:** 211,875 / 330,000 tokens in and 57,446 / 100,000 out; 36.3 / 75 minutes.
- **Reviews:** 3 accepted, 5 flagged. The flags are claims citing the wrong side's defeat, an outcome claim citing a decision, and "I loaded supply" statements labelled `heuristic`.
- **Lessons:** 9 eligible hypotheses and 21 quarantined; none promoted.
