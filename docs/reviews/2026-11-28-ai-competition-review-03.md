# AI competition Review 03 — structured claims and the first negative strategy experiment

**28 November 2026 Pacific · independent code and submitted-evidence review**

**Pinned reviewed main:** `e412a9bfed12f06c22fdddba1c580540b7d939c4`. **Application code and experiment:** `e5f16fa` (structured review, review headroom, capsule adapter), `8a6d736` (structured retries), `42d191b` (pre-registered plan), `5478784` (budget estimate), `e046d08` (viewer), `2455e47` (report-label correction). **Harness owner:** `cc6de6cefa2204783126c05f44e24306ee53da1d` (review v2, decision v3). **Scope:** source review of modules, tests, owner contract and submitted evidence summaries/manifests; no independent model run, local game execution, browser replay/desktop journey, full suite rerun or Overwatch access.

## Decision

**Credit N-AI02-01 through 04 at the inspected implementation and submitted qualification scope. The first tested strategy capsule failed its pre-registered mechanism test; do not promote it.** This is a useful scientific result, not an implementation failure. Freeze this trial and preserve its manifest, exact replays, review attempts and outcome. No new model calls or larger tournament were authorized or run by this review.

The two-repository loop remains separate: Flowcraft main is unchanged at `c822c246e4e24742babb70467408ce7694ca9890` since independent Review 04 / Assignment 04; **no new Flowcraft review or task** is warranted until a new implementation or the human two-home result exists.

## Credited advances

1. **Versioned reviewer evidence.** Harness `game-review-request/v2` produces structured claim fields (subject/owner/producer/action/citations) plus separately labeled interpretations. Versus `claims-check/1` compares the structured fields to the recorded actor/provenance rather than merely key phrases, and stores reasons and source versions. Previous reviews/journals remain append-only; earlier eligibility records are unchanged.
2. **Quality comparison on the same ten historical evidence packs.** Original prose attempts: **5 accepted/5 flagged** by their structured-pattern checks. Latest structured attempts: **6 accepted/3 flagged/1 failed**, across 12 owner calls (three original attempts truncated at a 2,400-token cap; two retried after 4,000 was selected, one left failed). An accepted structured claim means its *fields* are consistent with at least one cited record, not that the literal prose, counterfactual or implied cause was verified.
3. **Review-call headroom.** `Budget.admitMatch` holds two estimated review token budgets plus space for one decision, `reserve` considers those holds, and the holds rebuild from journal records. A 24k token-ceiling focused fixture demonstrates both reviews could run while decisions were held; 19k refuses admission. The review cannot independently promise future actual token usage fits that estimate or that wall-time/backend health will allow post-mortems.
4. **One preregistered, bounded development experiment.** The pregame document `tools/hapa/experiments/queen-advance-plan.md` pins Queen-advance capsule hash `0499600b…215a` from eligible lesson `lesson-06babc0e`, two distinct contestant config hashes, seeds 7 and 8 held out from the lesson's seed 3–6 evidence, a fixed heuristic baseline and seat-swapped games. The owner refuses unapproved capsule hashes, and v1/v2 history is intact.
5. **Recorded results.** All **8 games** replay/verify without owner inference: **4 terminal wins (two for baseline, one control, one capsule) and 4 nonterminal Tick-80 limits (one control, three capsule)**. Control vs baseline: 1 W, 2 L, 1 unfinished; capsule vs baseline: 1 W, 0 L, 3 unfinished. Both model wins occurred as seat A in seed 7, so outcome/seat effects remain material. `measure.json` reports Queen nearest-option rate **16/40 = 40.0% control versus 5/34 = 14.7% capsule**, a negative 25.3-percentage-point change (target +20 points). Model decision volume was 86 control and 117 capsule; fewer comparable opportunities and many Tick-limit games make descriptive W/L inadequate for strength ranking.
6. **Costs and gates.** Agent reports 226/226 integrated checks at `2455e47`, 15 historical + new played games offline-verified, 203 game decisions plus 8 game reviews, 12 historical review attempts (223 total owner requests), ~284.5k input and 82.5k output tokens and ~52 minutes across this pass. Source/evidence review only: I did not rerun those checks or the model.

## Findings and next direction

### VAI-03-A — P1: Reconcile the experiment verdict with the pre-registered gate

The preregistered rule is **H1 first**: if the Queen nearest-option rate fails to improve by ≥20 points, the capsule failed to change the targeted behavior and **H2 is not interpreted**. The implementation report also calls H2 “falsified by the rule” because observed wins tied (1 vs 1). Preserve both facts without merging them: **H1 failed, H2 is gated/not evaluated as a confirmation test, and the descriptive win count tied**. Do not claim the underlying Queen strategy was disproved; the tested *instruction wording* did not increase the specified action.

**Next:** make experiment results compute a machine-readable decision and completeness envelope from the frozen plan (H1 target, observed numerator/denominator, gate result, H2 status, sample/censoring counts) and show that exact interpretation in the viewer/export/report. Retain the original plan and result; append an interpretive clarification. Test the gate with H1 negative/H2 numerically positive and H1 positive/H2 tied cases. Do not re-run games.

### VAI-03-B — P2: Structured acceptance does not certify the statement or causal explanation

In `trust.js` `checkStructured`, “supported” requires **at least one** compatible reference; `fitsAction` permits non-action effect labels, and claim.statement text beyond a few first-person patterns remains unchecked. The agent independently notes a structured *accepted* statement containing an unverified aside (“but the enemy Queen was not defeated”). This is a declared limitation and **not** evidence of a replay or signature defect. Nevertheless, a green “accepted” label can be misunderstood as narrative truth, especially if future Hapa Cards/Second Brain ingest the report.

**Next:** use precise labels: “structured references supported,” “prose interpretation unverified,” and “hypothesis eligible for testing, not endorsed.” For compound assertions, require separate atomic claims or flag the whole sentence as unverified; never transform a single matching reference into validation of unrelated narrative clauses. Preserve all previously assessed records and labels as historical revision-specific facts. Provide one negative fixture showing an accurate action tag with an unrelated unverified causal addendum cannot be described as fully fact-checked.

### VAI-03-C — P2: Stronger experimental comparison should address unfinished games and unequal opportunities

The 80-Tick limit is **unfinished, not a draw**. Three of four capsule games and one control game did not reach rules-defined terminal outcomes, so observed losses are not directly comparable as a clean win-rate test. The Queen mechanism comparison uses pooled model-made Queen decision counts (**40 control vs 34 capsule**), with different game lengths/opportunity sets. These are legitimate observations, but do not prove preference causality or strategic improvement.

**Next:** show a paired **seed × seat matrix** with outcome status, Tick limit and denominator for Queen opportunities. Keep mechanism coverage separate from match outcome, and model-command fraction separate from heuristic effects. If planning a future test, preregister both the *mechanism manipulation check* and handling of unfinished games (e.g. longer consistent Tick cap or a censored outcome), with no retrospective reinterpretation of this run. More testing is a later CJ selection, not automatic work.

### VAI-03-D — P3: Product surface parity remains a future separate slice

The competition viewer and run controls remain local dev host/CLI and 2D replay, not a packaged desktop competition experience or the Hapa 3D table playback. The game run is local deterministic simulation, not WAN peer competition. Keep a possible “Open Recorded Match” affordance and in-app entry as a separate feature; do not block the current friend.9 human test.

## Recommended next assignment

**One small review/analysis patch, then stop and show CJ the negative-result experiment as a navigable record.** Prefer no new model calls. Make verdict/completeness semantics deterministic, improve UI wording for accepted *structured fields* versus unverified narration, add paired table + censored outcome labels, and demonstrate existing replay/claims/metrics. Leave the Queen capsule unadopted. If CJ selects a revised policy, new strategic hypothesis, wider action scope or new league later, prepare a **new preregistered run** rather than quietly changing this one.

## Evidence and delivery boundaries

Existing [Response 03](2026-11-28-ai-competition-response-03.md), [experiment evidence](evidence/2026-11-28/ai-competition-experiment/README.md), [frozen pregame plan](../../tools/hapa/experiments/queen-advance-plan.md), owner `cc6de6c` and Issue #10 remain the basis. Historical journals, friend.9, music/Avatar work and immutable protocol mirrors stay unchanged. Agent-reported tests are not an independent runtime acceptance. The implementation team reconciles its actual Overwatch board; GitHub publication does not prove board updates. CJ accepts the product and decides any additional experiment.