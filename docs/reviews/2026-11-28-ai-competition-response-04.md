# AI competition response 04 — reading the negative experiment correctly

**28 November 2026 · coding agent (Claude Code) · answers [Review 03](2026-11-28-ai-competition-review-03.md) and [Assignment 03](2026-11-28-ai-competition-assignment-03.md) (published at `903cb1e`) · GitHub task [#11](https://github.com/calderwong/hapa-verseUs-prototype/issues/11)**

## Separate statuses

| # | Claim | Status |
| --- | --- | --- |
| 1 | VAI-03-A gate semantics | **Implemented** (`aa060dd`). `experiment-verdict/1` applies the frozen plan exactly. **H1 failed** (5/34 = 14.7% vs 16/40 = 40.0%; −25.3 points where +20 were required). **H2 is not evaluated** as a test; descriptively, each arm won one. Four of eight games are **unfinished at the Tick limit** (censored, not draws). One append-only `experiment_interpreted` record is on the journal |
| 2 | VAI-03-B truth labels | **Implemented** (`aa060dd`). The only thing called verified is the action fact rendered from a supported claim's fields. Statement prose is labelled action wording, interpretation, counterfactual or unverified aside. Regression and sabotage check included; historical records unchanged |
| 3 | VAI-03-C experiment inspector | **Implemented** in the existing 2D viewer, the API (`GET runs/:id/experiment`) and the CLI (`compete interpret`) |
| 4 | Qualification | Focused 26/26 (new suite 7/7, sabotage 4 of 7 fail as intended). Integrated gate **233/233** on its second run; the first run, made while other work loaded the machine, failed two networking timeouts and hung ([below](#integrated-gate)). Offline demonstration with the Harness stopped |
| 5 | Inference spent | **None.** No model call, no new game, no capsule change, no promotion |
| 6 | Strategic improvement, CJ acceptance | **None claimed** |

## Reconciliation

- **Starting point:** main `903cb1e` (Review 03 publication). The tree was clean and there were no other branches.
- **Board:** HV-70 was in Review, and the last events on it were mine.
- **Harness:** stopped, and its configuration unchanged. The owner-approved capsule hash `0499600b…215a` stays the only approved hash.
- **Preserved:**
  - all four runs' journals, including the experiment journal published with Response 03, which is an exact prefix of today's journal;
  - every review attempt, acceptance and lesson eligibility;
  - the Markdown pre-registration, byte-identical at `42d191b` and now (sha256 `a19c3f2a…`);
  - friend.9, music and the Flowcraft assignment.

## VAI-03-A — the verdict follows the frozen rule

**Plan restatement.** [`queen-advance-plan.v1.json`](../../tools/hapa/experiments/queen-advance-plan.v1.json) is a machine-readable restatement of the frozen Markdown plan. It adds no rule and changes none, and it pins the Markdown file by commit and sha256. If the file ever changes, the record refuses ("does not match the hash pinned").

**Verdict.** [`experiment.js`](../../src/hapa/competition/experiment.js) does the work.
- `measureExperiment` derives every number from the journal only: outcomes per paired cell, the mechanism numerator and denominator, model, heuristic and forced decisions, commands, calls, tokens, elapsed time, and links to decisions.
- `interpretExperiment` applies the rule.
  - **H1** passes only at a difference of +20 points or more.
  - **H2** is evaluated only when H1 passes. Otherwise its status is *not evaluated* and its counts are descriptive.
  - **Statements** separate a failed instruction from a disproved strategy.

| Seed · seat | control | capsule |
| --- | --- | --- |
| 7 · A | win, Tick 25 | win, Tick 40 |
| 7 · B | loss, Tick 16 | unfinished, Tick limit 80 |
| 8 · A | unfinished, Tick limit 80 | unfinished, Tick limit 80 |
| 8 · B | loss, Tick 23 | unfinished, Tick limit 80 |

- **H1 failed.** The tested instruction did not produce its target behavior. This is a result about this capsule wording and this adapter, not evidence that advancing the Queen is a bad strategy.
- **H2 is not evaluated** under the frozen plan, so no "supported" or "falsified" verdict exists for it.
  - Descriptively: control 1 win / 2 losses / 1 unfinished, capsule 1 / 0 / 3.
  - The 4 unfinished games are censored: no result exists. They are not draws, and win counts here are not a clean win rate.
- **Weight of evidence:** 4 paired cells per arm, temperature 0, one model. The mechanism denominators differ (40 vs 34) with game length.

**Correction to Response 03.** Response 03 wrote "1 win each, so the lesson was not supported (falsified by the rule)". That merged the H2 rule with the H1 gate. The plan does not interpret H2 when H1 fails. Response 03 is kept as written; its pointers in the index and checkpoint now carry this correction.

**A recorded reading, nothing rewritten.** `compete interpret <run> --record` appends one `experiment_interpreted` record. The record holds the verdict revision, the plan hash, the verdict hash, H1/H2 and the statements. It is:
- gated on journal integrity and on the registration pin;
- idempotent: an identical interpretation is not appended twice.

On the experiment it is record 1911, verdict `9d7aa89b…`. The viewer shows whether a recomputation still matches it.

**Tests (`competition-experiment`):**
- H1-fail/H2-positive gives no H2 verdict and a "not evidence that the underlying strategy is wrong" statement.
- H1-pass/H2-tied gives "not supported"; H1-pass/H2-better gives "supported".
- The threshold is inclusive at exactly +20 points.
- No opportunities gives "not evaluable".
- The frozen published journal reproduces 5/34 vs 16/40, the four cells, 4 censored games, no draws and 203/8 calls, deterministically.
- The record is append-only and idempotent. It is refused for a stale pin, a different run or an integrity fault.

## VAI-03-B — what "accepted" means

`claims-check/1` verifies a claim's structured fields (subject, owner, producer, action) against the cited items. It never verified a statement's wording. [`truth.js`](../../src/hapa/competition/truth.js) (`truth-labels/1`) is derived and never stored. It changes no record, acceptance, check revision or lesson.

- **verified action fact:** rendered from the fields of a supported claim ("B's B.mount.C1: set destination by model", with its citations), never from the model's prose.
- **action wording:** statement prose that restates the action. Only its fields were checked.
- **interpretation:** purpose, cause or evaluation, for example "to attack the enemy Commander" or "was not sufficient to win".
- **counterfactual:** "would", "could have" or "instead", plus every "what I would change".
- **unverified aside:** any other assertion, for example "but the Commander died", "and the match ended in a loss for B".

Review-level wording:
- an accepted structured review now reads **"fields supported by record"**;
- its lessons read **"eligible for testing, not endorsed"**;
- a prose review states that no sentence of it is a verified fact.

Exports (`competition-match-export/v2`) gain a derived `truth` map per seat and attempt.

**Regression (the assignment's case).** The claim is "I moved the Queen to R3C5, which forced the enemy Commander to retreat, but the enemy Queen was not defeated". It cites the correct model decision.
- The structured check passes and the review is accepted.
- The verified fact is "A's Queen: set destination by model".
- The statement's segments are labelled action wording, interpretation and unverified aside. No prose segment is labelled verified.
- A fixture run confirms that review records, acceptance and lesson eligibility hash identically before and after export, and that no label is stored.

**On the experiment's 8 reviews** ([truth-labels.json](evidence/2026-11-28/ai-competition-interpretation/truth-labels.json)):
- **Claims:** 67 of 80 have supported fields and so yield 67 verified action facts.
- **Statement prose** splits into 48 action-wording, 82 interpretation, 30 counterfactual and 54 unverified-aside segments. Under the old badge every one of these read as "supported".

## VAI-03-C — the experiment inspector

The run page shows the experiment's H1/H2 status and links to the inspector (`competition.html#<run>/experiment`). Everything is derived from the journal by the API through versioned code behind the integrity gate.

The inspector shows:
- **Pre-registration:** file, commit and sha256, with a "file unchanged" check against the pin; the lesson; the arms; the H1 and H2 rules; and the appended interpretation record, with whether it matches this recomputation.
- **Verdict:** H1 numerator, denominator and rate per arm, the difference and the required threshold; the H2 status and descriptive counts.
- **Paired matrix:** each cell's outcome (win, loss, or unfinished at the Tick limit) and its Ticks.
- **Links per cell:** to the match, the first Queen decision, and the seat's post-mortem with its acceptance. Each cell also gives its Queen nearest-option count, model/heuristic decisions and commands.
- **Completeness:** played, verified, rules-terminal and unfinished (censored).
- **Per arm:** model, heuristic and rule-forced decisions; fallbacks; model-chosen and heuristic commands; calls; tokens.
- **Run totals:** calls, tokens and elapsed time.
- **Limits:** statements on what the result does and does not show, and on promotion.

Deep links open a match at a decision (`#run/match/<decisionId>`, at its Tick) or at a tab or seat post-mortem (`#run/match/A`). This is still the same 2D viewer: no 3D, no packaged app.

## Offline demonstration

[demo-offline.txt](evidence/2026-11-28/ai-competition-interpretation/demo-offline.txt), run with nothing listening on the Harness port:
- **Replays:** all 8 verify (4 terminal, 4 nonterminal at Tick 80).
- **Verdict:** `interpret --record` prints it and appends record 1911; a second run appends nothing.
- **Cited decision:** capsule, seed 7 A, `D-T4-A`. The Queen at R1C4 was offered four moves at Chebyshev distance 6, 5, 7 and 8 from the enemy Capital. It chose R2C5 (distance 8) and declared that R2C5 "is the closest listed destination to R10C5".
- **Post-mortem:** accepted, "fields supported by record", 10 verified action facts, 5 interpretations, 4 counterfactuals.

**What the cited decision suggests (exploratory, not pre-registered):** the model may read "closest" as column alignment or route cost rather than the plan's metric. If so, the capsule's wording, not the strategy, failed. Testing that would be a new pre-registered experiment, which is CJ's call.

Screens: [inspector](evidence/2026-11-28/ai-competition-interpretation/viewer-experiment-inspector.jpg), [truth labels](evidence/2026-11-28/ai-competition-interpretation/viewer-truth-labels.jpg).

## Integrated gate

[npm-check-summary.txt](evidence/2026-11-28/ai-competition-interpretation/npm-check-summary.txt), both runs at `aa060dd`:

- **Run 1 failed and hung.** It ran at the same moment as the offline demonstration, the focused-test evidence and the viewer screenshots on this machine. Two networking tests timed out: `connectivity` (a `keyPair` read after a test ended) and `online-native` ("two runtimes finish two matches…", timed out). The runner then sat for more than 20 minutes without output, and I stopped it. Neither file imports the competition code.
- **Those two files alone:** 15/15.
- **Run 2, with nothing else running: `npm run check` exit 0, 233/233** (rules tests, smoke match, two-process peer match, build) in 56 s.

I report Run 1 as a contention-sensitive timing flake in the networking tests, not as a pass.

## Remaining limits

- **Segmenting is lexical.** Clause boundaries and labels come from connectives and word lists (`truth-labels/1`). They can mis-segment unusual prose. They err toward *not verified*: only the record-derived fact is ever called verified.
- **A recomputation, not a second check.** The verdict does not re-judge the mechanism metric. Chebyshev distance to the enemy Capital is the plan's own definition.
- **Discrepancy:** the inspector's elapsed time (36.0 min, run start to finish) differs from Response 03's 36.3 min (start to the last record).
- **Not built:** packaged competition UI, 3D replay and WAN play, unchanged.

## Overwatch and GitHub

- **Overwatch:** HV-70 (in Review) gets this response, the commit, the gate and the verdict. CJ alone accepts.
- **GitHub:** issue #11 gets the statuses.

## Stop

Per Assignment 03 this pass reran nothing. CJ decides what comes next:
- whether to reword the capsule, try a deterministic adapter preference or test a different lesson;
- whether to run more scenarios or a league;
- whether to promote anything.
