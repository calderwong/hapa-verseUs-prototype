# AI competition response 03 — structured reviewer claims, reserved review headroom, one tested lesson

> **Correction (Response 04, 28 November 2026):** under the frozen plan a failed H1 means H2 is *not interpreted*. The "falsified by the rule" wording below merged the two; read the experiment through [Response 04](2026-11-28-ai-competition-response-04.md). The text below is kept as published.

**28 November 2026 · coding agent (Claude Code) · answers [Review 02](2026-11-28-ai-competition-review-02.md) and [Assignment 02](2026-11-28-ai-competition-assignment-02.md) (published at `c89ae2f`) · GitHub task [#10](https://github.com/calderwong/hapa-verseUs-prototype/issues/10)**

## Separate statuses

| # | Claim | Status |
| --- | --- | --- |
| 1 | N-AI02-01 structured reviewer claims | **Implemented.** Versus `e5f16fa`, Harness `cc6de6c` (CJ approved). On the ten original frozen packs the structured reviewer's latest attempts are **6 accepted / 3 flagged / 1 failed**, against 5 / 5 for the prose originals and 2 / 4 for the six prose retries |
| 2 | N-AI02-02 post-mortem token reservation | **Fixed and sabotage-checked** (`e5f16fa`, `5478784`). A match is admitted only with token room for both reviews plus one decision; decisions can never spend it |
| 3 | N-AI02-03 one strategy experiment | **Run once, pre-registered** (`42d191b`), and the result is **negative**. The capsule did not produce the targeted behavior (H1 failed: 14.7% versus 40%), and it did not win more (1 win each) |
| 4 | Integration | Final `npm run check` **226/226** at `2455e47`. All 15 played games replay and verify with the Harness offline |
| 5 | Delivery | Local dev host, CLI and 2D viewer. Not in the desktop app or friend.9; no new executable |
| 6 | Strategic improvement, promotion, CJ acceptance | **None claimed.** No lesson promoted, no larger league |

## Reconciliation

- **Starting point:** main `c89ae2f`. The tree was clean with no other branches, and the Harness was clean at `d42afe9`.
- **Board:** HV-68, HV-69 and HV-70 were in Review, and the last events were mine.
- **Preserved:** friend.9, the music work, and all four existing runs and their journals.
- **Harness edit:** blocked at first as a change to another owner's repository, then applied with CJ's approval.

## N-AI02-01 — structured reviewer claims

**Owner contract (Harness `cc6de6c`):** `game-review-request/v2` returns two separate parts.
- **`claims`:** each has kind, statement, subject, owner, producer, action and 1–4 refs. Every enum is bound to the pack: the refs to its own citations, and the producer and action to fixed vocabularies.
- **`interpretations`:** opinions, causes and counterfactuals, kept apart from the claims.

Changes and axioms each name an action kind, including `outside_model_scope`. v1 history is untouched.

**Host validation (`claims-check/1`, `trust.js`):** deterministic, against the recorded attribution.
- A claim is **supported** only when at least one cited item carries exactly its producer and owner, and its action when that item is an action of the seat.
- It is **contradicted** when a cited own-seat action of that kind shows a different producer.
- A party ID used as the subject must belong to the claimed owner.
- A first-person statement must not contradict its own structured producer.

Interpretations are displayed as the model's reading, never as fact. Prose audits never re-judge structured reviews, and historical lesson eligibility is untouched.

**Tests (`competition-claims`):**
- A false first-person funding claim ("I loaded Supply", producer `model`) fails as unsupported and contradicted.
- A wrong-side subject fails on ownership.
- A correct model-chosen destination is supported.
- Citations still open their original moments.
- A flagged review's lessons are quarantined.
- An accepted review's out-of-scope axiom gives a quarantined lesson.
- No earlier lesson's eligibility changes.

**The ten frozen packs, old versus new reviewer** ([comparison](evidence/2026-11-28/ai-competition-experiment/review-comparison.json)):

| Reviewer on the same ten matches | Accepted | Flagged | Failed |
| --- | --- | --- | --- |
| Prose original (`review-checks/3` audit) | 5 | 5 | — |
| Prose retry with evidence-pack/2 (6 flagged reports only) | 2 | 4 | — |
| **Structured review v2 (latest attempt)** | **6** | **3** | **1** |

- **No more self-credit:** no structured review contained a producer contradiction. The dominant earlier error, a reviewer crediting itself with heuristic funding or abilities, no longer occurred when stated as a claim.
- **Errors still caught:** labelling destination events as `rules` effects, and two card burns claimed as model actions (`48477fde` B, correctly rejected).
- **Truncation:** 3 of the first 10 structured attempts were cut off at the owner's 2,400-token review cap. The cap was raised to 4,000, within the Harness's 4,096 bound. Two were re-attempted (1 accepted, 1 flagged); the third stays `failed` to respect the agreed review-call cap.
- **Cost:** 12 calls, 72,637 → 25,005 tokens.

**Limits.**
- Only the structured fields are checked. Extra narrative inside a statement is not validated; for example, one accepted claim adds "but the enemy Queen was not defeated".
- Structured claims are fewer and more literal than prose. Accepted means *consistent with the record*, not *insightful*.

## N-AI02-02 — reviews keep their token headroom

**Before:** a review reserved at admission held only a call slot. Decisions could spend the remaining tokens, leaving post-mortems that could not dispatch.

**Now (`budget.js`):**
- Reserved reviews hold a conservative token estimate (input 9,000 and output 4,096, derived from the owner's 24 KB pack and max-token bounds).
- Admission requires both reviews plus one decision to fit.
- Decisions are refused at that headroom (`inference-held`, "token ceiling").
- Dispatching spends what was held, and the hold survives a restart.

**Stated guarantee:** token headroom and call slots for both post-mortems. Wall time or an unavailable owner can still leave a review `pending` or `failed`, stated as such.

**Test (VAI-02-B):** at a 24,000-token ceiling, decisions are held and both reviews are received. A 19,000 ceiling refuses admission ("two reviews and one decision"). The test fails against the previous `budget.js`.

## N-AI02-03 — one pre-registered strategy experiment

**Lesson:** `lesson-06babc0e`, eligible under `review-checks/3`. "The Queen is the most effective piece for a direct advance to the Capital… prioritize the Queen's advance to the Capital". Its source was an accepted review of batch game `68da9e97` (seed 6). A Queen's destination is a model-controlled shortlist choice.

**Contestants:**
- **control:** frozen model-assisted shortlist play.
- **capsule:** identical, plus `strategy-capsule/1` with `queen-advance/1`. That is decision-request/v3, owner-approved by exact hash `0499600b…215a`, with a distinct configuration hash.
- **baseline:** the heuristic.

**Held fixed:** model `qwen/qwen3.8-27b` at temperature 0, profile, shortlist generator, Tick limit 80 and budgets.

**Schedule:** held-out seeds 7 and 8 (lessons came from 3–6). Each model contestant played the same 4 seed×seat cells against the baseline. The hypotheses and decision rule were committed before any game ([plan](../../tools/hapa/experiments/queen-advance-plan.md)).

**Results** ([per-game](evidence/2026-11-28/ai-competition-experiment/README.md), [measure](evidence/2026-11-28/ai-competition-experiment/experiment/measure.json)):

| Contestant | W / L / unfinished | Queen most-forward choices | Model decisions | Model / heuristic commands |
| --- | --- | --- | --- | --- |
| control | 1 / 2 / 1 | 16 / 40 (40%) | 86 | 98 / 154 |
| capsule | 1 / 0 / 3 | 5 / 34 (14.7%) | 117 | 110 / 146 |

**Verdict under the pre-registered rule:**
- **H1 (mechanism) fails.** The capsule needed at least +20 points in the share of Queen decisions that took the shortlisted option closest to the enemy Capital. It fell by 25 points, so the capsule did not produce the targeted behavior, and H2 is not interpreted.
- **H2, descriptively:** 1 win each, so the lesson was not supported (falsified by the rule).

**Exploratory, not pre-registered:**
- **Distance:** capsule Queen moves still gained more distance per decision on average (2.26 versus 1.05). It favoured longer advances that were not the single closest option.
- **Game length:** 3 of its 4 games reached the 80-Tick limit (control 1 of 4).
- **Seat effect:** both wins came as seat A on seed 7.
- **Weight of evidence:** with 4 cells per contestant none of this is a rating; it is one falsified pilot hypothesis.

**Integrity of the comparison.** The run recorded:
- **Calls and fallbacks:** 203 / 230 decision calls and 8 / 9 review calls, with no fallbacks, unknown calls or capsule refusals.
- **Tokens and time:** 211,875 / 330,000 tokens in and 57,446 / 100,000 out; 36.3 / 75 minutes.
- **Replays:** every replay verifies, including offline.
- **Reviews:** all 8 games carry both review records: the model seat's structured review (3 accepted, 5 flagged) and the heuristic seat's not-applicable. The flags are real citation errors (a defeat of the wrong side's party, an outcome claimed from a decision, "I loaded supply" written over a correct `heuristic` label).
- **Lessons:** the experiment's lessons are 9 eligible hypotheses and 21 quarantined. None was promoted, and the capsule was not adopted.

## Resource use (this pass)

- **Model requests:** 223 to the one local model, all within the caps CJ approved (≤ 230 decisions, ≤ 20 reviews, ≤ 450k input, ≤ 90 min):
  - 203 experiment decisions;
  - 8 experiment reviews;
  - 12 structured re-reviews, including 2 re-attempts.
- **Tokens:** about 284,500 reported input and 82,500 output.
- **Time:** about 52 minutes of model time.
- **Harness:** the supervisor was run only for this work and then stopped. LM Studio may still hold the model loaded.
- **Owner config:** `approved_capsules` holds one hash, and `review_max_tokens` is 4,000 (backups kept beside the file).

## Remaining limits and owner dependencies

- **Narrative inside statements:** structured checks validate fields and citations, not narrative within a statement or the strategic value of interpretations.
- **Truncation:** one structured re-review remains `failed` (truncated before the cap was raised).
- **Experiment validity:** the capsule as written ("prefer the listed option closest…") was not followed as specified, so the experiment tests this wording more than the underlying idea. A different capsule wording, a deterministic adapter preference, or more scenarios would each be a new pre-registered experiment. That is CJ's call.
- **Mislabel:** lessons from structured reviews created before `2455e47` carry "review-checks/3" in their reason text, though `claims-check/1` judged them. The eligibility itself is correct and the recorded text is kept.
- **Not built:** packaged competition UI, 3D replay and WAN play, unchanged from Review 02's VAI-02-D.

## Overwatch and GitHub

- **Overwatch:** HV-70 (in Review) gets this response, the commits, the gate, the review comparison and the experiment verdict. CJ alone accepts.
- **GitHub:** issue #10 gets the statuses.

## Stop

Per Assignment 02, this was one qualification and one capped development evaluation. CJ chooses whether to try a revised capsule, a different lesson, a broader action adapter, promotion or a league.
