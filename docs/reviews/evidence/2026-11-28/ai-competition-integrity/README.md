# AI competition integrity pass — evidence (28 November 2026)

Supports [AI competition response 02](../../../2026-11-28-ai-competition-response-02.md), answering [review 01](../../../2026-11-28-ai-competition-review-01.md) and [assignment 01](../../../2026-11-28-ai-competition-assignment-01.md).

**Source:**
- `59c5e61` — AI-R01 to R06.
- `4c42369` — review checks revision 3.
- `dc0ba96` — viewer and status take the latest audit.

The integrated gate ran at `dc0ba96`. The Harness is unchanged at `d42afe9`.

| File | Shows | Limit |
| --- | --- | --- |
| [focused-tests.txt](focused-tests.txt) | `competition-integrity` 8/8, `competition` 7/7, `model-decider` 12/12 | Fixture owner (not a model) |
| Sabotage (recorded here) | Two fixes put back one at a time, each failing its test: a budget that ignores reserved review tickets fails AI-R04's "1 left" admission; acceptance that ignores the check fails AI-R01. The old coordinator also still fails C13-03 (from the earlier pass) | Same fixtures |
| [npm-check-summary.txt](npm-check-summary.txt) | `npm run check` at `dc0ba96`: 222/222, smoke match, two-process peer match agrees, build | — |
| [history-append-only.json](history-append-only.json) | For each real run, the journal published in the [first evidence packet](../ai-competition/README.md) is an **exact byte prefix** of today's journal. Only audit, eligibility, grant and retry records were appended | Local journals are the primary copies |
| [runs/](runs/) | Today's three real-run journals (gzip ndjson projections), including the audits and retries | The Hypercore cores stay local |
| [review-trust-summary.json](review-trust-summary.json) | Every real review with its recorded assessment (at the time) and current assessment (latest `review-checks/3` audit): flags, advisories, predecessor links, retry call costs; every lesson with its eligibility and reason; review grants | Structured checks, not semantic verification |
| [tallies.json](tallies.json) | Originals 5 accepted / 5 flagged. Retries 2 accepted / 4 flagged. Original 29 lessons: 13 eligible hypotheses / 16 quarantined. Retry lessons: 4 / 13. 6 retry calls, 39,736 → 6,613 tokens, 37–54 s each | — |
| [real-model-retries-at-the-time.jsonl](real-model-retries-at-the-time.jsonl) | The six retries as assessed when they ran (`review-checks/2`: all flagged) | Superseded by the `review-checks/3` audit, kept for history |
| [viewer-review-original-flagged.jpg](viewer-review-original-flagged.jpg), [viewer-review-retry-accepted.jpg](viewer-review-retry-accepted.jpg) | Qualification game `b15346da`, seat B. Attempt #1 (original, `evidence-pack/1`) is flagged for ownership, with its lessons quarantined. Attempt #2 (retry, `evidence-pack/2`) is accepted under `review-checks/3`, with its `review-checks/2` assessment "at the time" shown beside it, scope advisories, and its predecessor link | Captured with the Harness offline |
| [viewer-lessons-eligibility.jpg](viewer-lessons-eligibility.jpg) | Lessons with eligibility badges and reasons | — |
| [viewer-citation-to-decision.jpg](viewer-citation-to-decision.jpg) | Clicking `D-T4-B` in the review jumps to Tick 4. It focuses beta's decision with its declared reasons and the model (`destination*`) versus heuristic (`load_supply`) command split | — |
| [api-start-stop-observed.txt](api-start-stop-observed.txt) | Live dev-host API: Start, then Stop 9 ms later, leaves the run stopped before it began, with no requests; a later Resume runs. Requested and confirmed are reported separately | Fixture owner; the deterministic delayed-child case is a focused test |

**Local leftovers (not evidence):** two labelled fixture runs remain under `~/.hapa-versus-competition`, "fixture (not a model) viewer check" and "fixture API check".
