# AI competition Review 02 — repaired integrity; qualify strategic value next

**28 November 2026 · independent repo/source and recorded-evidence review**

**Pinned implementation:** Versus main `e8eed1279dd25baf55a08596f3e1a4bfcc416c4a`. Previous reviewer publication `4696ae33b556400a0bf2a7a8a9724e54fc187368`. Hapa Harness dependent participant-game owner remains `d42afe963123ea6920434a8c94836ccfd26fd1a7` (`8274db0` feature plus an evidence restoration). **Review boundary:** inspected pushed response, changed modules, test source, recorded run summaries and evidence. Did not run a new local model, execute the full test suite, open a native desktop app, or inspect a live Overwatch board.

## Decision

**Accept the focused implementation response to AI-R01–06 at the source-and-reported-test boundary; retain all historic source records.** The initial competition pipeline and repair suite are substantially implemented. Do **not** infer learned game strength or strategic correctness from this.

The next coherent milestone is a **small, explicitly identified strategy experiment**, preceded by a narrowly focused review-quality improvement. Do not repeat the original six games just to re-prove the pipeline. Keep the current human friend.9 handoff and music work independent.

## What the new response established

- `trust.js` supplies versioned review checks and producer/seat attribution; `evidence-pack/2` includes funding commands and per-event provenance. Historical audits and lesson eligibility are append-only records. Original 10 reviews: 5 accepted / 5 flagged. Original 29 lessons: 13 eligible hypotheses / 16 quarantined. An accepted *hypothesis* is not an established strategic axiom.
- Six new real-model review attempts under finite grants: **2 accepted, 4 flagged** after the latest checks. The original source history is preserved as a byte prefix; later reviews are new attempts with predecessors. The reviewer still frequently credits model decisions with heuristic-controlled actions.
- `behavior.js` and `run.js` pin rules/profile/content/action-space/source/owner behavior before new inference, with legacy-runs identified separately; resume mismatches are journaled and refused.
- `budget.js` accounts for pending/unknown review reservations, conservative unknown token use and storage estimates; `control.js` preserves stop intent across delayed child startup. `journal.js` checks chain integrity before inference/export and rebuilds NDJSON from the primary Hypercore.
- The implementer reports **222/222 integrated tests** with focused failure-injection fixtures and a live dev-host Start→Stop observation. Existing game and replay evidence was not re-inferred; six review calls used 39,736 input and 6,613 output tokens (~4.6 minutes). These are agent-executed evidence, not tests this reviewer ran.

## Findings and next directions

### VAI-02-A — P1: Most attempts still fail producer/owner attribution

**Observed:** four of six latest reviews remain flagged, despite the evidence pack naming producers. The current `review-checks/3` uses structured refs plus pattern-based English text checks. This is useful but inherently incomplete; it cannot certify every natural-language strategic claim. A source-accepted review remains `semantic: not verified beyond these structured checks`.

**Direction:** pilot a constrained **claim-to-event schema** rather than only adding more regexes. Each decisive assertion or axiom must name a supported subject/action/producer and cite an observed event or recorded decision. Let the model provide human-readable explanation separately. Host logic should validate the structured part deterministically; unsafe or unsupported claims stay flagged, and their lessons remain quarantined. Compare old and new reviewer policy against the same ten frozen packs before paying for more model calls. The Harness is the owner of its own reviewer policy; negotiate version changes and preserve v1 history.

**Acceptance:** deliberately false first-person funding claim fails; wrong-side party attribution fails; a correct model-chosen destination is accepted; citations still jump to the original moment; no existing lesson silently becomes promoted.

### VAI-02-B — P2: Review call reservations do not fully reserve token headroom

**Source:** `Budget.admitMatch` creates two review tickets and evaluates `tokenRefusal('review')` once plus `tokenRefusal('decision')` once. `tokenLoad` estimates tokens for dispatched/unknown reviews, **not** for review tickets merely reserved at match admission. A long match can therefore consume the remaining token envelope and reach post-mortems that cannot dispatch. The established successful runs did not show this case.

**Direction:** define whether the contract promises *two reserved review-call slots* or *enough conservative tokens and time to attempt both post-mortems*. If the latter, hold non-spendable review headroom through match admission and decisions, and release/reconcile it only on review settlement. Keep separate token accounting for observed and estimated use. Bound the review budget on restart and avoid turning an unfinished review into a game draw or invented player account.

**Acceptance:** with a low but valid token limit, decision calls cannot exhaust reserved post-mortem headroom; both reviews dispatch or a justified explicit unavailable state is recorded before starting the match. No overbooking across resume/retry.

### VAI-02-C — P2: Next league requires genuinely distinct agents and a controlled test of one lesson

**Observed:** the original model-vs-model seat-swap was identical under temperature 0, and the four model-vs-heuristic games split 2–2 with wins determined by seat within each scenario. No tested learning or strength benefit exists.

**Direction:** in a **development-only** cohort compare an existing frozen model-assisted configuration with exactly one *different, versioned* action preference or strategy capsule selected from an **eligible** hypothesis. Keep model, provider, shortlist generator, profile, rules and budgets fixed, and allocate distinct profile IDs/config hashes; no change to weight files. Hold out scenario pairs not used to propose the lesson; randomize/alternate seats under the same scenario/seed. Include a frozen heuristic baseline. Publish counts, seat/seed split, producer coverage, rejected proposals, full costs and uncertainty. If the present adapter cannot accept a strategy capsule without changing observation/action semantics, make that an explicit versioned adapter and only then run the bounded experiment.

**Acceptance:** the first small experiment answers one falsifiable strategy question without claiming a robust rating or silently making the lesson canonical. No automatic Second Brain/Overwind promotion, no continuous unattended loops, no mixing historical results.

### VAI-02-D — P3: Product surfaces are still limited to local development

The current viewer is a faithful **2D** replay in the dev host and CLI; it is not yet a playable entry in the shipped Electron app, the normal 3D table or a Hapa base-node four-surface parity qualification. Keep this as a separate later product slice. The pending two-home human friend test remains independent.

## Proposed order

1. Qualify review assertions and the resource-boundary fixture without running an expensive league.
2. Select one eligible lesson and define a new contestant configuration, preserving all prior data.
3. Execute **one bounded paired development experiment** and inspect the actual four artifacts, reviewer flags and resource use.
4. Produce one response, one integrated gate, and the next clearly stated research decision. If the experiment cannot be run within configured local limits, publish the prepared fixture and exact blocker; do not spend by default.
5. In a separate later slice, give the player a normal packaged replay/competition launch and compare 3D visual playback to the existing 2D truth viewer.

**Evidence/authority:** Previous [AI competition response 02](2026-11-28-ai-competition-response-02.md), [integrity packet](evidence/2026-11-28/ai-competition-integrity/README.md), Addendum 13, the AI competition companion and issue #9 remain authoritative context. CJ accepts, local Overwatch is the canonical task board, and this publication makes no runtime/board claim.