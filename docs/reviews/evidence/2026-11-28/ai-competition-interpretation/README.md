# AI competition assignment 03 — evidence (28 November 2026)

Supports [AI competition response 04](../../../2026-11-28-ai-competition-response-04.md), answering [Review 03](../../../2026-11-28-ai-competition-review-03.md) and [Assignment 03](../../../2026-11-28-ai-competition-assignment-03.md) (issue #11).

**Source:** Versus `aa060dd`, interpreting run `run-f9aae5d0-9906-47f9-889b-7b1c4f206c91`, the queen-advance experiment pre-registered at `42d191b`.

**Nothing was rerun.** There were no model calls and no new games, and the Hapa Harness was stopped throughout.

| File | Shows | Limit |
| --- | --- | --- |
| [verdict.json](verdict.json) | `experiment-verdict/1` and the registration check (the Markdown plan's sha256 still equals the pin). It holds H1 with its numerator, denominator, threshold and difference; the H2 status and descriptive counts; the paired seed×seat cells; completeness and censoring; per-arm control coverage and cost; and the statements | Derived from the journal |
| [experiment_interpreted.record.json](experiment_interpreted.record.json) | The one appended record (seq 1911): the verdict's revision, the plan's hash, the verdict's hash, H1/H2 and the statements | — |
| [append-only.json](append-only.json) | The journal published with Response 03 (1,911 records) is an exact byte prefix of today's; exactly one record was appended, `experiment_interpreted` | — |
| [truth-labels.json](truth-labels.json) | `truth-labels/1` for all 8 experiment review attempts. Of 80 claims, 67 have supported fields, and each yields one verified action fact rendered from those fields. Their statement prose splits into 48 action-wording, 82 interpretation, 30 counterfactual and 54 unverified-aside segments | Derived; records, acceptance and lessons are unchanged. Segmenting is a lexical heuristic |
| [demo-offline.txt](demo-offline.txt) | With nothing listening on the Harness port: (1) all 8 replays verify; (2) `compete interpret --record` gives the verdict and appends the record; (3) a rerun appends nothing; (4) one cited decision with offered options and distances; (5) the seat's post-mortem with truth labels | — |
| [focused-tests.txt](focused-tests.txt) | `competition-experiment` 7/7, `competition-claims` 3/3, `competition-integrity` 9/9, `competition` 7/7 | Fixture owner (not a model) plus the published frozen journal |
| [sabotage.txt](sabotage.txt) | Two deliberate faults: interpreting H2 regardless of H1, and labelling a supported claim's whole statement as the action. Four of the seven new tests fail; restored, 7/7 pass | — |
| [npm-check-summary.txt](npm-check-summary.txt) | The integrated gate at `aa060dd`. Run 1, made while other work was running, failed two networking timeouts and hung; those two files pass alone (15/15). **Run 2: 233/233, exit 0** | — |
| [viewer-experiment-inspector.jpg](viewer-experiment-inspector.jpg) | The experiment inspector. It shows the pre-registration (file unchanged), "H1 failed" and "H2 not evaluated", the mechanism table, the paired matrix with Tick-limit cells, links to each match, first Queen decision and post-mortem, coverage and cost, and the limitations | Dev host |
| [viewer-truth-labels.jpg](viewer-truth-labels.jpg) | An accepted structured review (control, seed 8, seat B). Each claim shows "fields supported by record", a verified action fact drawn from the record, and its statement segmented into action wording, interpretation and unverified asides | Dev host |

## Reading the result

| Cell | control | capsule |
| --- | --- | --- |
| seed 7 · A | win, Tick 25 | win, Tick 40 |
| seed 7 · B | loss, Tick 16 | unfinished (Tick limit 80) |
| seed 8 · A | unfinished (Tick limit 80) | unfinished (Tick limit 80) |
| seed 8 · B | loss, Tick 23 | unfinished (Tick limit 80) |

- **H1 (manipulation check): failed.** The capsule took the nearest-to-Capital option in 5/34 (14.7%) of Queen decisions, against 16/40 (40.0%) for control. That is −25.3 points, where +20 were required.
- **H2: not evaluated** under the frozen plan. Descriptively, each arm won 1 game; control lost 2, the capsule lost none.
- **Unfinished games:** four of the eight are unfinished at the Tick limit. They are censored outcomes, not draws.

The instruction failed to produce its target behavior. That says nothing either way about whether advancing the Queen is a good strategy.

The cited decision in the demo (capsule, seed 7 A, `D-T4-A`) shows how. The model's declared reason was that R2C5 "is the closest listed destination to R10C5". Under the plan's Chebyshev metric, R2C5 was the farthest of the four moves offered (distance 8, against 5 for R5C8).
