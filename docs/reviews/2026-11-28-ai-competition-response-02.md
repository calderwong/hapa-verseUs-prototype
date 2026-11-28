# AI competition response 02 — trustworthy reviews, frozen behavior, bounded operation

**28 November 2026 · coding agent (Claude Code) · answers [AI competition review 01](2026-11-28-ai-competition-review-01.md) and [assignment 01](2026-11-28-ai-competition-assignment-01.md) (published at `4696ae3`) · GitHub task [#9](https://github.com/calderwong/hapa-verseUs-prototype/issues/9)**

## Separate statuses

| # | Claim | Status |
| --- | --- | --- |
| 1 | AI-R01 to R06 technical repairs | **Implemented on main** (`59c5e61`, `4c42369`, `dc0ba96`), with focused reproductions that fail when a fix is removed. Integrated gate **222/222** at `dc0ba96` |
| 2 | Historical record | **Preserved:** every published journal is an exact prefix of today's. The 10 original reviews and 29 lessons are unchanged and were audited by appended records |
| 3 | Review trust today | **Originals:** 5 accepted, 5 flagged. **Original lessons:** 13 eligible hypotheses, 16 quarantined. **Six real-model retries** with the new evidence: 2 accepted, 4 flagged; the model still credits itself with heuristic actions even when they are labelled |
| 4 | Pipeline games | **Not rerun:** no game was replayed or re-inferred. The only model use was 6 granted review retries |
| 5 | Strategy, learning, larger tournament, broader AI authority | **Not claimed and not started** (stop rule) |
| 6 | Delivery | Local dev host, CLI and browser viewer. Not in the desktop app or friend.9; no new executable |
| 7 | CJ acceptance | Not claimed |

## Reconciliation

- **Starting point:** main `4696ae3`, a clean tree, and the Harness at `d42afe9`.
- **Board:** Overwatch `hapa-versus` had HV-68, HV-69 and HV-70 in Review with no newer events.
- **Local runs:** the four existing competition runs, the music work and friend.9 were untouched and are preserved.

## AI-R01 — reviews and lessons you can trust (P1)

**Attribution.** `trust.js` attributes every relevant event exactly, from the recorded decisions:
- a destination comes from the plan's per-command producer;
- Supply loading, card burns and plan abilities are heuristic;
- a response follows its response decision;
- contacts, defeats and deaths come from the rules;
- the owner is the seat letter in the party or member ID.

**Evidence pack v2.** `evidence-pack/2` puts `by` (producer) and `owner` beside every event. It adds the seat's own funding actions (thinned to 16) and each decision's command split, such as `model:destination x2, heuristic:load_supply x3`. It also tallies the seat's actions by producer and states plainly that only `by: model` actions were the player's own choices.

**Checks and states.** Checks are versioned and structured: citation resolution, the stated result, ownership, and producer attribution. Semantic correctness is explicitly `not verified beyond these structured checks`. A review moves through these states:

- received;
- structurally cited;
- **accepted**, or **flagged** (a flagged review is factually flagged and blocks its lessons).

**Calibration on the real reviews (`review-checks/3`, `4c42369`).** Revision 2 also flagged counterfactuals ("I should have used Ember Strike"), capability nouns ("my ability to defend") and clauses that already credit the heuristic. Revision 3 blocks only past-tense, first-person agentive claims ("I announced/used/loaded…") about heuristic-controlled actions, judged by cited producer or subject matter. Advice to use cards, abilities, mana or funding becomes a non-blocking **scope advisory**, and a lesson built on that advice is quarantined as outside the contestant's action scope.

**Lessons.** Only an accepted review yields eligible lessons, and those stay hypotheses. A flagged review's lessons are recorded as quarantined. Nothing consumes, exports or promotes either.

**History.** `npm run compete -- audit <run>` appends one `review_audit` per review and one `lesson_eligibility` per lesson. A newer check revision supersedes an older one by appending. Status and the viewer show the latest audit and the assessment recorded at the time, side by side.

**Proof:** `competition-integrity` AI-R01 (two tests plus the calibration test):
- **False funding credit:** a review that credibly cites a real heuristic Supply load as a "model-chosen" decision is flagged at that citation.
- **Enemy ownership:** a claim to "my B.mount.C3" from seat A is flagged.
- **Clean review:** a clean review is accepted, with working links.
- **Lessons:** the flagged review's lessons are quarantined.
- **Game unchanged:** replay and stats are unaffected.
- **Legacy audit:** a run rebuilt as legacy is audited without changing one archived byte, and a repeat audit adds nothing.

**The six cases, explained without new games.** Under `review-checks/3`, 5 of the 10 original reviews are flagged:
- **Qualification game 1:**
  - A claims "I announced the 'Ember Strike' ability" (heuristic, `E-819`).
  - B calls `A.mount.C3` its own.
- **Qualification game 2:**
  - A claims "I used the 'Ember Strike' ability".
  - B describes the opponent's defeats as its own (`E-286`, `E-745`) and cites heuristic response decisions as its own.
- **Batch:** B calls three A parties its own.

The sixth case, batch `9328120e` A, flagged under the earlier pattern, is now accepted. Its flag came from "my ability to…" and "I failed to…", which were false positives.

## AI-R02 — review-retry works for flagged reports (P1)

**Behaviour.** `compete review-retry <run> <match> <seat> [--grant N --reason …]` makes a **new attempt**:
- a new review ID, linked to its predecessor;
- the current evidence and check revisions;
- a finite, journaled review grant;
- the owner's current and frozen review policy recorded beside it.

It never touches the game: the test checks that the decision, Tick, termination, verification and stats records are byte-identical. Heuristic seats stay `not-applicable`. An exhausted budget gives `not-requested`, and an unavailable owner gives `failed`, with no content invented. Pending reviews are now dispatched when the inference slot frees, instead of being skipped forever. The newest attempt and the latest accepted one are tracked separately, so an invalid retry never hides an earlier accepted report.

**Real model.** Six grants were journaled, one per flagged report. Then one retry each with `qwen/qwen3.8-27b` through the Harness: 6 calls, 39,736 → 6,613 tokens, 37–54 s each.
- **Ownership:** errors went from 2 reports to 0.
- **Producer misattribution:** persisted in 4 of 6 ("I successfully loaded supply 111 times", "I used the 'Ember Strike' ability") even with the producer printed beside every event.
- **Under `review-checks/3`:** 2 retries are accepted and 4 flagged. The gate holds them, and their 13 lessons are quarantined.
- **What it means:** the remaining problem is the reviewer's behaviour, not missing evidence. A reviewer policy revision (owner-side) or a structured claim format are candidates for later; neither is attempted here.

## AI-R03 — frozen behavior (P1)

**Fingerprint.** `behavior.js` defines `behavior-fingerprint/1`:
- **Game:** profile and content hashes, rules version, agreement policy.
- **Action space:** adapter, action scope, observation, planning, heuristic revision.
- **Contestants:** each one's configuration hash.
- **Source:** a digest of the code that decides moves (rules, controllers, adapter, agreement).
- **Owner:** provider/model/digest, view digest, explained/review support, sorted participant admission, decision schemas, policy, token and deadline limits, and the review schema, policy, token, deadline, evidence and citation limits.
- **Excluded:** live counters (`active`, `consumed`).

**Checks.** The fingerprint is checked at start, **before every new match admission** and before resuming an admitted match. A mismatch is journaled as `run_refused` with its exact field paths, and no inference follows. Runs created earlier are compared on the parts their manifests recorded, labelled `legacy`, with source not compared. Offline replay, viewing and export never consult it. A resume on different orchestration source is disclosed: the recovery witness reports `cross-version: resumed on 36325c4 (frozen bf7161e); not one pristine evaluation cohort`.

**Proof (AI-R03 test):** with the same model digest, each of these is refused:
- a changed decision policy, view digest, participant admission, decision token limit or review policy;
- drifted content or behavior source;
- an owner policy change after match 1, which refuses match 2's admission.

The recorded game still replays offline, and an unchanged run resumes and finishes.

## AI-R04 — reservations and ceilings (P2)

**Review capacity.** Every live review reservation (reserved, pending, dispatched, unknown or settled) now counts against capacity; extra capacity exists only through a journaled grant.

**Ceilings.** New runs get finite ceilings, as `create` flags with defaults:
- `tokensIn` 400k and `tokensOut` 120k, where an unreported or in-flight call counts at a conservative estimate (decision 2,000/700, review 8,000/2,400). Its reported usage stays unknown, never zero.
- `storageBytes` 64 MB, with a per-match estimate checked before admission and the journal size checked at each Tick boundary.

A refusal uses a clear reason code; nothing is erased. An unknown call still holds the slot until reconciled.

**Proof (AI-R04 test):**
- With match 1's two reviews held pending behind an unreconciled call, match 2 is refused: "reserve both post-mortems (1 left…)". A restart rebuilds the same accounting.
- A token ceiling holds further decisions (`inference-held`, "token ceiling") and refuses the next admission.
- A storage ceiling ends a game at a Tick boundary as `budget`; that game still verifies as nonterminal, and the next admission is refused.

## AI-R05 — Start/Stop race (P2)

**Fix.** `control.js` records monotonic, atomically written start and stop intents with generations. The API's Start records generation g and passes `--gen g` to the child. A stop records the latest start generation. The child checks for a stop of generation g or later, both before beginning and at every safe point, and never deletes an intent. Responses and the viewer distinguish *requested* from *confirmed* (taken from the journal).

**Proof:**
- **Delayed child:** with a 1.2 s child delay and an immediate Stop, the journal shows `run_stopped: stop requested before this run began`, with no `run_started` and no `decision_intent`. An explicit Resume then runs.
- **Live dev host:** Stop arrived 9 ms after Start, with the same result ([observed](evidence/2026-11-28/ai-competition-integrity/api-start-stop-observed.txt)).
- **Unchanged:** mid-call stops and interrupted-call reconciliation keep their earlier behaviour.

## AI-R06 — integrity as a gate (P2)

**Gate.** `integrityOf` checks contiguous sequence numbers, each previous-record hash, one run identity, and that match records belong to the frozen schedule. It runs:
- before any inference: no record is appended to a faulty journal;
- in `exportMatch` (CLI and API), which refuses with `quarantined: …`;
- in `compete verify`, which refuses to report replays as verified;
- in the API status, which shows the fault; the viewer shows a quarantine banner and disables Start.

**Rebuild.** Opening the primary Hypercore rebuilds the ndjson projection and reports whether it had diverged. `MemoryJournal` now stores snapshots, like durable storage. This was found by the AI-R03 test: an in-memory record shared the live `CATALOG` object.

**Proof (AI-R06 test):**
- Edited, dropped and reordered projections are each detected, refused for export and for inference.
- A reordered ndjson on disk makes the API return 409. Reopening the core rebuilds the projection, after which the export returns 200.

## Demo for CJ (Harness offline)

On the dev host, open `http://127.0.0.1:5199/competition.html#run-6175e7d9-75eb-4b03-b6f9-6d1dac45ac1e/match-b15346da-2e3b-4c70-95eb-fd4058a08b46`. The Harness supervisor is stopped; the viewer recomputes the game from the record.

1. **Run view:** integrity, frozen behavior, cohort, and lesson counts (2 eligible, 23 quarantined of 25 in this run: all 13 original lessons are quarantined, and 2 of the 12 retry lessons are eligible). Each review shows its acceptance badge.
2. **Stats tab:** the model/heuristic split per seat (producers, commands model/heuristic, fallback rate).
3. **Player B review:** attempts #1 (flagged: "calls the opponent's A.mount.C3 its own") and #2 (retry, accepted under `review-checks/3`, with its earlier `review-checks/2` "flagged" shown "at the time"). Click `D-T4-B` to jump to Tick 4 and see beta's declared decision with `destination*` (model) beside `load_supply` (heuristic) ([captures](evidence/2026-11-28/ai-competition-integrity/README.md)).
4. **Lessons tab:** every lesson with `eligible-hypothesis` or `quarantined` and the reason.

## Resource use (this pass)

- **Model:** 6 review calls (39,736 → 6,613 tokens, about 4.6 minutes), under 6 journaled grants.
- **Other inference:** no games, no decision inference, no other owner calls.
- **Harness:** the supervisor was started for the retries and stopped afterwards.
- **Storage:** the journals grew by 142 records across the three real runs. Two small fixture runs, "fixture (not a model)…", exist locally.

## Remaining limits

- **Checks:** structured and pattern-based, as stated. They catch the attribution and ownership forms named above; they don't verify the narrative. The 5 accepted originals are accepted under these checks, not proven correct.
- **Reviewer behaviour:** the model reviewer still misattributes heuristic actions in 4 of 6 retries despite explicit labels. Improving that needs a reviewer-policy or structured-claim revision (owner-side, or a new contestant/reviewer revision) and its own comparison.
- **Legacy runs:** the three real runs predate behavior fingerprints and are compared only on recorded parts. New runs carry the full fingerprint.
- **Storage estimate:** a per-match storage estimate guards admission; the Tick-boundary check is the backstop.
- **Delivery:** a 2D viewer on the dev host. There is no installed-app or 3D replay, and no WAN play.

## Overwatch and GitHub

- **Overwatch:** HV-70 (AI competition, in Review) gets this response, the commits, the gate and the trust tallies. CJ alone accepts.
- **GitHub:** issue #9 gets the statuses.

## Stop

The integrity pass is complete. Per the stop rule, no larger tournament, broader decision authority or strategy promotion was started. The next step is CJ's choice of the next experiment: a frozen distinct-contestant evaluation on several scenario pairs, or one lesson capsule tested as a new contestant revision on held-out pairs.
