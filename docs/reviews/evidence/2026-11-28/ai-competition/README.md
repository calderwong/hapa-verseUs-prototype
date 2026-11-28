# AI competition evidence — 28 November 2026

Supports the [AI competition implementation response](../../../2026-11-28-ai-competition-response.md) for [Addendum 13](../../../../requirements/2026-11-28-human-feedback-addendum-13.md) / issue [#9](https://github.com/calderwong/hapa-verseUs-prototype/issues/9).

## Source and artifact identities

| Item | Identity |
| --- | --- |
| Versus code | `293ffdb` (competition) → `bf7161e` (scope flag) → `36325c4` (reopen reconciliation) → `0261331` (ownership flag, viewer) → `e1b50d9` (viewer CSS) |
| Harness | `8274db0` (participant-game v2 and `game-review`; CJ approved changing that repository). Harness `npm test` 130/130 |
| Model | `qwen/qwen3.8-27b` (4-bit) through loopback LM Studio. Owner profile digest `4b2b715e…ebbf1`; served identity reported in every receipt; temperature 0, `reasoning_effort: none` |
| Rules | `hapa_open_10x9_v3_07`, `hapa-versus-rules/0.7.0`, agreement `own_plan_ready_v1` |
| Adapter | `model-assisted-shortlist/0.2.0`: the model picks destinations from the heuristic's legal shortlist and Pass/counter when a counter is prepared. Funding, cards, formation and everything else are heuristic. Planning schedule `one-pass-snapshot/v1` |

## Runs

Each `runs/<name>/` folder holds the frozen `run-manifest.json`, the full append-only journal (`journal-records.ndjson.gz`; the Hypercore projection, hash-chained), a `summary.json`, and one portable `<matchId>.export.json.gz` per played game. Each export holds the manifest, the replay, every decision record, stats, both reviews, lessons and an artifact index.

| Run | Purpose | Created on | Games | Result | Calls (decision + review) | Tokens in → out | Wall |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [qualification](runs/qualification/) `run-6175e7d9` | evaluation: one seed-3 pair, alpha (model) vs beta (model), seats swapped | `293ffdb` clean | 2/2 terminal, verified | A won both at Tick 50; **the swapped game repeated the first exactly** (50/50 Ticks identical) | 90 + 4 | 91,323 → 24,199 | 15.4 min |
| [recovery-witness](runs/recovery-witness/) `run-b5d84da4` | development: seed 4, Tick limit 12, game limit 1 | `bf7161e`; resumed on `36325c4` (journaled) | 1 played (nonterminal, `tick_budget`), 1 not admitted (game limit) | SIGKILL during the 6th model call; reopened at Tick 2 (epoch 2), interrupted decision attributed and reconciled, not re-issued | 19 + 2 | 19,053 → 5,336 (1 call without usage: the interrupted one) | ~5 min |
| [batch](runs/batch/) `run-8e07ecf4` | evaluation: alpha (model) vs the heuristic baseline, seeds 5 and 6, seats swapped | `0261331` clean | 4/4 terminal, verified | alpha 2–2. Seed 5: seat A won both; seed 6: seat B won both | 75 + 4 | 78,566 → 20,586 | 13.2 min |

Not part of any run: two labelled warm-up decisions through the Harness to load the model (30.4 s with the load, then 6.5 s; 934 → ~200 tokens each). One earlier fixture-owner run ("fixture (not a model) viewer check") exists only locally and is not evidence of model play.

Totals for the session: 196 model requests (186 decisions including the warm-up, 10 reviews), about 191k input and 50k output tokens reported. Decision latency was 6.9–7.6 s p50 and 9.2–13.8 s p90 per game. Reviews took 17–57 s. Every recorded decision reply was a schema-valid, admitted proposal; the one deliberately interrupted request has no recorded reply. No fallback was caused by the model. The journal store is 11 MB under `~/.hapa-versus-competition`.

## Files

| File | Shows |
| --- | --- |
| [viewer-decisions-tick21.jpg](viewer-decisions-tick21.jpg) | The recorded-game viewer at Tick 21 of the qualification game: the board recomputed from the record; both players' declared notes (summary, why/expect/risk per choice, alternative); model-chosen commands marked; call latency, tokens and served model |
| [viewer-stats-owner-offline.jpg](viewer-stats-owner-offline.jpg) | A batch game opened **with the Harness stopped**: stats from verified events (game) and from decision records/receipts (agents); producers separated (model, heuristic, rule-forced) |
| [viewer-review-B-cited.jpg](viewer-review-B-cited.jpg) | alpha's post-mortem as seat B. Every claim cites its own pack's IDs, linked back to the Tick/decision/event |
| [replay-verify-owner-offline.txt](replay-verify-owner-offline.txt) | `compete verify` for all three runs with the Harness unreachable: every played game recomputes, terminal facts and final fingerprints match; the witness game verifies as nonterminal |
| [review-audit-retrospective.json](review-audit-retrospective.json) | **Retrospective** re-check of all 10 recorded reviews with the current host checks (the journal is unchanged). 6/10 flagged: 5 credit themselves with card/ability/funding actions the heuristic controlled; 2 call an opponent's party their own. The recorded checks flagged 1 (the scope check went live from the batch on) |
| [focused-tests.txt](focused-tests.txt) | `competition` 7/7 + `model-decider` 12/12 (fixture owner; not model play) |
| [npm-check-summary.txt](npm-check-summary.txt) | Integrated gate at `e1b50d9`: 214/214, smoke match, two-process peer match agrees, build |

## Limits of this evidence

- A local rules simulation on this Mac: one process drives both seats. It is not peer/WAN play, the installed app or friend.9.
- A pilot that establishes the pipeline, **not** model strength, learning or balance. Six evaluation games across three seeds; the outcome followed the seat in every scenario.
- Explanations and reviews are the model's declared intent and reflection, not transcripts of internal reasoning. Their factual quality is partly checked (citations, result, scope, ownership), not proven.
