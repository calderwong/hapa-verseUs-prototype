# Red, Thor and Leo with their own local models — 2026-12-05

Claude Code, at Calder's request. Calder asked whether the Harness had switched to supporting Red, Leo and Thor with different models. It had not: the three were one Harness participant (`versus-competitor`) on one model, and only their chat persona differed. Calder chose three mixture-of-experts models of about the same size to work and test with: Qwen4 35B-A3B, Ornith 1.5 35B-A3B and Inkling 2 Mini. He noted they are not LM Studio models, then said "Yes, build it" and "make sure you document well and changes".

**What is now true**
- **One model per avatar.** Red plays with Qwen4, Thor with Ornith 1.5 and Leo with Inkling 2 Mini. Each avatar is its own Harness participant, served by its own loopback MLX host on Silicon Nexus.
- **Recorded in every move.** The public offer, the lobby, every decision receipt and every competition run name the model actually used.
- **Shared rules unchanged.** Rules, heuristic tactics, action scope and fallback are still the same for all three.

How it works and how to run it: [Nexus avatars with their own local models](../integrations/nexus-avatar-models.md). Harness side: `docs/GAME_PARTICIPANT_MODELS.md` in `calderwong/hapa-harness`.

## Changes

| Where | Commit | Change |
| --- | --- | --- |
| Harness | `8d7ed39` | Named models (`providers`) and participant bindings (`participant_providers`) in the private game config. Per-model token budgets. Receipts and `game-status` name the model. MLX game host and start script. 3 new tests. |
| Harness | `6226b44` | Inkling's turn opens in its visible text segment. Replies are instructed with a key-by-key outline of the schema and a nesting rule. |
| Harness | `562f6ea` | Host guards raised (32,768 context, 4,096 output) so post-mortem reviews fit; refusals logged. |
| Harness | `f7a6875` | Schema-constrained decoding (`scripts/mlx_json_constraint.py`) with its offline test. |
| Versus | `c486054` | Avatars as their own participants. Shared `capsForParticipant` for the Nexus binding and competition runs. Run fingerprint covers participant models. Per-avatar Nexus readiness, offer and reservation. Lobby names each model. 3 new tests and updated fixtures. |
| Versus | this commit | This report, the integration doc, the player guide and the checkpoint. |

## Verification

- **Versus:**
  - `npm test` 319/319;
  - `npm run check` passes (including the two-process peer-verified match and build);
  - `npm run demo:build` passes.
- **Harness:** `test/game-*.test.mjs` 45/45, including the 3 new per-model tests.
- **Live Nexus offer:** shows each avatar with its own model and `ready: true`.
- **Local demo build:** the lobby, reading that live offer, says "Thor plays with its own local model: Ornith 1.5 35B-A3B."

## Getting valid replies from three models

The first live games through the public demo path accepted only some model decisions. Each rejection was found by replaying the exact decision packet against the model host; greedy decoding reproduces the reply. For Red's case, a packet rebuilt from the game record matched the receipt's `input_hash`.

| Problem | Cause | Fix (host only; the Harness check is unchanged) |
| --- | --- | --- |
| Leo: no answer, 20–38 s per move | Inkling at effort "none" still thought for its whole budget (1,024 tokens; 1,500+ in a test) | Its turn opens in its visible text segment: 150–190 tokens, 7–11 s |
| Leo: wrong keys | Given only the schema, Inkling copied `type` / `required` into its reply | A key-by-key outline of the reply precedes the schema |
| Red: one rejected move | Qwen4 moved a one-item `choices` list's fields to the top level | One rule: a list stays a JSON array, even with one item |
| Reviews refused in ~12 ms | Host guard of 12,288 context / 1,024 output tokens, below a review's needs | Guards 32,768 / 4,096 |

Six live Ticks per avatar after the first two fixes:

| Avatar · model | Model decisions accepted | Time per decision |
| --- | --- | --- |
| Red · Qwen4 | 5/6 (the 6th was the nesting case, fixed and replayed) | 3.5–6.5 s |
| Thor · Ornith 1.5 | 6/6 | 1.9–2.3 s |
| Leo · Inkling 2 Mini | 6/6 | 7.0–11.3 s |

## Round-robin

Run `run-3eff1a37-ff2d-454e-83b7-4526e41ccfe1` (`npm run compete`, purpose development, Dec 5) played every pairing of Red (Qwen4), Thor (Ornith 1.5), Leo (Inkling 2 Mini) and the stock heuristic bot (`base`) on seed 3, each pairing twice with seats swapped.

**Caps:** 40 Ticks per game, 1,000 decision calls, 24 reviews plus 1 granted, 2M input and 400k output tokens, 150 minutes.
**Used:** 12 games, 289 decision calls, 19 reviews, 551,900 input and 75,626 output tokens, 38 minutes.
**Replays:** all 12 verify (`npm run compete -- verify`).

| Game | Seat A | Seat B | Result | Ticks |
| --- | --- | --- | --- | --- |
| 1 | Red | Thor | Red wins (capital captured) | 31 |
| 2 | Thor | Red | Thor wins (Commander killed) | 23 |
| 3 | Red | Leo | Unfinished: I stopped the run to fix the review guard | 3 |
| 4 | Leo | Red | Unfinished: 40-Tick limit | 40 |
| 5 | Thor | Leo | Leo wins (Commander killed) | 23 |
| 6 | Leo | Thor | Unfinished: 40-Tick limit | 40 |
| 7 | Red | stock bot | Stock bot wins (capital captured) | 13 |
| 8 | stock bot | Red | Red wins (capital captured) | 16 |
| 9 | Thor | stock bot | Stock bot wins (Commander killed) | 15 |
| 10 | stock bot | Thor | Thor wins (Commander killed) | 22 |
| 11 | Leo | stock bot | Stock bot wins (capital captured) | 24 |
| 12 | stock bot | Leo | Leo wins (Commander killed) | 21 |

| Avatar · model | Model decisions | Accepted | Rejected as invalid | Median / p95 time | Output tokens per decision (median) |
| --- | --- | --- | --- | --- | --- |
| Red · Qwen4 | 92 | 91 | 0 (1 arrived after game 3 was stopped) | 4.6 / 6.7 s | 188 |
| Thor · Ornith 1.5 | 110 | 100 | 10 (9%) | 2.2 / 3.4 s | 148 |
| Leo · Inkling 2 Mini | 87 | 85 | 1 (1 more arrived after game 3 was stopped) | 8.1 / 14.4 s | 188 |

Each rejected decision played its stored heuristic plan, labelled as such in the journal.

**Post-mortem reviews (latest attempt per game and seat):**
- Red: 5 flagged, 1 rejected.
- Thor: 2 accepted, 4 rejected.
- Leo: 1 accepted, 4 flagged, 1 rejected; the rejection ran into the 4,000-token review cap.

"Flagged" means claims-check/1 found claims that the cited records do not support. Four reviews were refused before the guard fix; three were retried. One of Thor's remains rejected.

**What these games do and do not show**
- **Against the stock bot:** each model went 1–1, and in all six of these games the side in seat B won. On this seed, the seat explains these results better than the model does.
- **Model against model:** Red and Thor each won as seat A; Leo beat Thor once. Two of the remaining games hit the 40-Tick limit, and one was cut short.
- **Not a ranking:** one seed, single development games. A ranking needs more seeds, a pre-registered plan and Calder's selection.
- **Reliability:** Qwen4 was the most reliable at producing valid moves and Ornith the fastest. Ornith is also the most often rejected, in both moves and reviews.


## Follow-up: Ornith's rejected replies (Dec 5, at Calder's go-ahead)

The Harness keeps only a hash of a rejected reply, so the failures were reproduced instead. A sweep played heuristic games on seeds 3, 5, 7 and 11 and sent each of the 65 real move packets to Ornith exactly as the Harness does. 4 of the 65 failed. Every failure was in the nested `choices` list, and all four replies stopped on their own:

| Reply | Count |
| --- | --- |
| Only the choice object, with no `summary` and no list | 2 |
| `choices` left out (`"…",,"alternative"`) | 1 |
| Two choices run together in one object with repeated keys | 1 |

The outline and nesting rule were already in the instruction, so instruction alone was not enough. Fix (Harness `scripts/mlx_json_constraint.py`): **schema-constrained decoding**. At each step the host keeps the model's most likely token only if the reply stays a valid prefix of the requested schema; otherwise the next most likely valid token is taken. This shapes what the model writes and never edits a finished reply. The Harness check is unchanged, and all three hosts use it.

| Check | Before | After |
| --- | --- | --- |
| Ornith, 65-packet sweep | 61 valid | 65 valid (about 20% slower: 2:53 against 2:22) |
| Qwen4 sweep / Inkling sweep (two seeds) | — | 65/65, 33/33 |
| Ornith move decisions through the Harness | 100/110 accepted (round-robin) | 82/82 (check run `run-2a547ead…`, seed 5, 4 games vs Red and the stock bot, replays verified) |
| Ornith reviews | 4 of 6 rejected | the 4 retried: all received (3 flagged, 1 accepted); check run 4/4 received (2 accepted, 2 flagged) |

An offline test (`python3 scripts/test-mlx-json-constraint.py`, 15 checks, no model) keeps the four rejected Ornith replies as fixtures. It checks that each is refused at the character where it went wrong, and that valid replies in any layout are accepted.

## Limits and what is not claimed

- **Strength:** these are single development games on one seed. They are not a ranking of the models.
- **Ornith's rejections:** diagnosed and fixed after the round-robin (see below). The round-robin numbers above are from before the fix.
- **MLX host readiness:** the Nexus host does not check whether an MLX host is running. A stopped host shows its avatar as ready, and each decision then falls back with its reason.
- **Inkling's thinking:** skipped entirely to make its moves fast enough.
- **Explanations:** checked only for shape. Qwen4 once summarised a move to R8C7 while choosing R8C9; the move played is the option chosen.
- **Not done:** human acceptance, a separate-network browser test of the new models, and reviewer quality. Reviews are checked by claims-check/1; see the flagged claims in the run.
