# Which avatar model plays Hapa Versus best? — benchmark, 2026-12-05

Claude Code, at Calder's request: "keep testing and troubleshooting, and pit the models against each other to benchmark who is stronger at this game". The plan was [pre-registered](../../tools/hapa/experiments/avatar-models-benchmark-plan.md) and pushed (`018ff1b`) before any benchmark game ran. The analysis is [`avatar-benchmark.mjs`](../../tools/hapa/experiments/avatar-benchmark.mjs); it reads the run journals and writes nothing to them.

> **Update (December 6):** a [pre-registered extension on 12 more seeds](2026-12-06-avatar-model-benchmark-extension.md) replicated Red > Thor but not Leo > Red. Over 18 seeds Leo leads Red only narrowly, and still no model beats the stock bot.

## Answer

- **Head-to-head, by the pre-registered rule:** Leo (Inkling 2 Mini) is stronger than Red (Qwen4 35B-A3B), and Red is stronger than Thor (Ornith 1.5 35B-A3B). The pairs are 9–3 and 8½–3½, and each 90% interval excludes 50%.
- **Leo against Thor:** only 6½–5½, not separated. So the order Leo > Red > Thor meets the rule, but it isn't cleanly transitive.
- **Against the stock bot:** no model plays better than the heuristic it is built on. Red 7–5, Thor 5½–6½ and Leo 4–8 are all within their intervals.
- **Overall ratings:** in a rating fitted over all 72 games, the three models and the stock bot overlap. Leo and the stock bot are level at the top (+22), Red is at +7 and Thor at −50.

Put plainly: on six seeds, the models beat each other in a consistent-looking order, but none yet adds strength over the stock bot. The model makes only the shortlisted choices (party destinations and counters), and the stock bot plays everything else for all contestants. That limits how far the models can pull apart.

## What ran

- **Head-to-head:** run `run-ca564be5-2668-4043-a9d4-decf47b87baf`, 36 games, every pair × seeds 31–36 × both seat orders, in one sequential run (so no model host was shared by two games at once).
- **Against the stock bot:** runs `run-f3b5ec6e…` (Red), `run-8653502f…` (Thor) and `run-61227703…` (Leo), 12 games each on the same seeds, in parallel. Each used only its own model host.
- **Settings:**
  - Tick limit 80; decisions capped at 120 s and reviews at 300 s;
  - greedy decoding with thinking off, and schema-constrained replies (Harness `f7a6875`).
- **Size:** 72 games over about 4½ hours on Silicon Nexus, with about 2,480 model decisions and 108 reviews.
- **Integrity:** every game finished by the rules (47) or at the Tick limit (25), and **all 72 replays verify** (`npm run compete -- verify`).
- **Not reached:** no budget cap.
- **Excluded:** no games. The plan excludes a game when infrastructure failures make more than 10% of a model's decisions fall back, and there were no infrastructure failures at all.

## Results

**Head-to-head and against the stock bot** (win 1, Tick-80 draw ½, loss 0; 90% interval from a bootstrap that resamples seeds):

| Pair | Games | Score | First player's share | 90% interval | Verdict |
| --- | --- | --- | --- | --- | --- |
| Red vs Thor | 12 | 8½–3½ | 71% | 58%–83% | **Red stronger** |
| Leo vs Red | 12 | 9–3 | 75% | 58%–88% | **Leo stronger** |
| Leo vs Thor | 12 | 6½–5½ | 54% | 33%–75% | not separated |
| Stock bot vs Red | 12 | 5–7 | 42% | 25%–58% | not separated |
| Stock bot vs Thor | 12 | 6½–5½ | 54% | 33%–75% | not separated |
| Stock bot vs Leo | 12 | 8–4 | 67% | 50%–83% | not separated (at the edge) |

**Ratings** (Bradley–Terry with draws as half wins, on an Elo-like scale with mean 0, over all 72 games):

| Rank | Player | Rating | 90% interval |
| --- | --- | --- | --- |
| 1 | Leo · Inkling 2 Mini | +22 | −65 to +114 |
| 1 | Stock bot | +22 | −44 to +97 |
| 3 | Red · Qwen4 35B-A3B | +7 | −30 to +43 |
| 4 | Thor · Ornith 1.5 35B-A3B | −50 | −106 to 0 |

**Against the stock bot, by seat** (win–draw–loss):

| Model | As seat A | As seat B |
| --- | --- | --- |
| Red | 2–2–2 | 2–4–0 |
| Thor | 3–0–3 | 1–3–2 |
| Leo | 0–3–3 | 2–1–3 |

**Seats and draws:**
- Over all 72 games, seat A won 20, seat B won 27, and 25 were drawn.
- Draws are common: 12 of 36 head-to-head games and 13 of 36 stock-bot games reached Tick 80.
- Leo against Red depended on seats: Leo won 5 of 6 when Red was seat A. With Leo as seat A it was 2 wins and 4 draws, and Red's only win in the pairing came as seat A.

## How the models play

The shortlist is sorted by the stock bot's own score, so option `o1` is the move the stock bot would have played. For every plan decision a model answered:

| Model | Stock bot's pick | Lower-ranked option | Hold | Left to the stock bot |
| --- | --- | --- | --- | --- |
| Leo · Inkling | 50% | 50% | 0% | 0% |
| Red · Qwen4 | 37% | 51% | 6% | 6% |
| Thor · Ornith | 24% | 35% | **39%** | 1% |

- **Thor (Ornith):** chooses to hold in place on 39% of its decisions. That passive style is consistent with its losses to Red and its many draws.
- **Leo (Inkling):** never holds, and it agrees with the stock bot most often. That may be why it beats the other models but not the stock bot.
- **Red (Qwen4):** departs from the stock bot's pick most often (half of its decisions).

## Reliability and speed

| Model | Decisions asked | Accepted | Not played (model's own reply) | Infrastructure failures | Median / p95 time | Reviews (latest per game seat) |
| --- | --- | --- | --- | --- | --- | --- |
| Leo · Inkling | 738 | 736 | 2: choices that can't all happen this Tick | 0 | 8.2 / 14.3 s | 27 accepted, 9 flagged |
| Red · Qwen4 | 849 | 844 | 5: 4 choices that can't all happen, 1 decision listed twice | 0 | 5.4 / 9.2 s | 14 accepted, 22 flagged |
| Thor · Ornith | 893 | 891 | 2: abstained (empty choice list) | 0 | 2.7 / 4.2 s | 22 accepted, 14 flagged |

- **No model was flagged** under the plan's 5% rule; the highest was Red at 0.6%.
- **Constrained decoding held:** no reply was rejected for its shape.
- **Reviews:** "flagged" means the review checker found claims that the cited game records don't support. Leo's reviews were accepted most often, and Red's flagged most often.

## Troubleshooting during the benchmark

| Found | Cause | Outcome |
| --- | --- | --- |
| Red and Leo: `rejected-unfulfilled-choice` (6 in total) | Two chosen destinations that are each legal but can't both be carried out this Tick | Versus correctly played the stored stock plan. A model error, counted above. |
| Red: `rejected-invalid-choice` (1) | The same decision listed twice. JSON Schema can't express "each decision once", so the constraint can't prevent it | Correctly rejected. Not worth a game-specific host rule at 1 in 849. |
| Thor: `abstained` (2) | An empty choice list, which the schema allows | The stock plan was played. A choice, not an error. |
| A stopped model host still showed its avatar as ready | The Nexus host couldn't see MLX hosts; the Harness knows their addresses | **Fixed** (Harness `002748b`, Versus `abc877d`), details below |
| A health probe would have timed out while a model was busy | The MLX host served one request at a time | **Fixed:** health and the model list now answer during generation (0.7 ms while busy) |

**Readiness fix, checked live:**
- **Harness:** `game-status` now reports `provider_health`, a 1.5 s GET of each model's `/models` list, cached for 5 s, that never sends a prompt.
- **Nexus host:** stops offering an avatar whose model doesn't answer.
- **Live test:** stopping Inkling's host took Leo out of the public offer within 10 s. A reservation for Leo was refused with "Leo (local agent) is not ready (its local model is not available)", and Red and Thor stayed available. Leo was offered again about 36 s after the host restarted.

## Limits

- **Small sample:** six seeds and twelve games per pair. The intervals are wide, and the stock-bot comparison is underpowered.
- **No repeats:** each (seed, seat) cell is deterministic under greedy decoding, so repeats would add nothing; only more seeds would.
- **What is measured:** the model's shortlisted choices within the stock bot's play, not a model playing the whole game. A different controller would be a different benchmark.
- **Draws:** 35% of games reached the Tick limit and score as ½. A longer limit would turn some of them into results.
- **Leo's reasoning off:** Inkling plays with its thinking skipped entirely. Allowing it a short reasoning budget is untested.
- **Seat effects:** seat order affected results, but every comparison has equal seat counts.

## Possible next steps (Calder's choice)

1. **More seeds** (for example 12 more) to separate Leo from Thor and test whether any model beats the stock bot.
2. **A wider model role** (more of the plan, not only destinations) to see whether models can add strength over the heuristic.
3. **Inkling with a small reasoning budget** against its current no-thinking play.
4. **A longer Tick limit** to cut draws.

## Every game

| Run | Seed | A | B | Result | Ticks | Replay |
| --- | --- | --- | --- | --- | --- | --- |
| head-to-head | 31 | red | thor | red (commander died) | 50 | verified |
| head-to-head | 31 | thor | red | red (capital captured) | 50 | verified |
| head-to-head | 32 | red | thor | tick-limit draw | 80 | verified |
| head-to-head | 32 | thor | red | red (capital captured) | 32 | verified |
| head-to-head | 33 | red | thor | thor (capital captured) | 22 | verified |
| head-to-head | 33 | thor | red | red (commander died) | 33 | verified |
| head-to-head | 34 | red | thor | tick-limit draw | 80 | verified |
| head-to-head | 34 | thor | red | tick-limit draw | 80 | verified |
| head-to-head | 35 | red | thor | tick-limit draw | 80 | verified |
| head-to-head | 35 | thor | red | red (commander died) | 31 | verified |
| head-to-head | 36 | red | thor | red (commander died) | 41 | verified |
| head-to-head | 36 | thor | red | tick-limit draw | 80 | verified |
| head-to-head | 31 | red | leo | leo (commander died) | 24 | verified |
| head-to-head | 31 | leo | red | leo (commander died) | 32 | verified |
| head-to-head | 32 | red | leo | leo (commander died) | 21 | verified |
| head-to-head | 32 | leo | red | tick-limit draw | 80 | verified |
| head-to-head | 33 | red | leo | red (commander died) | 23 | verified |
| head-to-head | 33 | leo | red | tick-limit draw | 80 | verified |
| head-to-head | 34 | red | leo | leo (capital captured) | 17 | verified |
| head-to-head | 34 | leo | red | tick-limit draw | 80 | verified |
| head-to-head | 35 | red | leo | leo (capital captured) | 26 | verified |
| head-to-head | 35 | leo | red | tick-limit draw | 80 | verified |
| head-to-head | 36 | red | leo | leo (commander died) | 35 | verified |
| head-to-head | 36 | leo | red | leo (commander died) | 32 | verified |
| head-to-head | 31 | thor | leo | thor (commander died) | 51 | verified |
| head-to-head | 31 | leo | thor | tick-limit draw | 80 | verified |
| head-to-head | 32 | thor | leo | leo (commander died) | 58 | verified |
| head-to-head | 32 | leo | thor | thor (capital captured) | 23 | verified |
| head-to-head | 33 | thor | leo | thor (capital captured) | 23 | verified |
| head-to-head | 33 | leo | thor | tick-limit draw | 80 | verified |
| head-to-head | 34 | thor | leo | leo (commander died) | 40 | verified |
| head-to-head | 34 | leo | thor | leo (capital captured) | 22 | verified |
| head-to-head | 35 | thor | leo | thor (capital captured) | 23 | verified |
| head-to-head | 35 | leo | thor | tick-limit draw | 80 | verified |
| head-to-head | 36 | thor | leo | leo (commander died) | 33 | verified |
| head-to-head | 36 | leo | thor | leo (commander died) | 58 | verified |
| Red vs stock | 31 | red | base | red (commander died) | 29 | verified |
| Red vs stock | 31 | base | red | tick-limit draw | 80 | verified |
| Red vs stock | 32 | red | base | base (commander died) | 31 | verified |
| Red vs stock | 32 | base | red | tick-limit draw | 80 | verified |
| Red vs stock | 33 | red | base | tick-limit draw | 80 | verified |
| Red vs stock | 33 | base | red | tick-limit draw | 80 | verified |
| Red vs stock | 34 | red | base | tick-limit draw | 80 | verified |
| Red vs stock | 34 | base | red | tick-limit draw | 80 | verified |
| Red vs stock | 35 | red | base | red (commander died) | 22 | verified |
| Red vs stock | 35 | base | red | red (commander died) | 33 | verified |
| Red vs stock | 36 | red | base | base (commander died) | 50 | verified |
| Red vs stock | 36 | base | red | red (capital captured) | 52 | verified |
| Thor vs stock | 31 | thor | base | thor (capital captured) | 31 | verified |
| Thor vs stock | 31 | base | thor | thor (capital captured) | 22 | verified |
| Thor vs stock | 32 | thor | base | base (commander died) | 24 | verified |
| Thor vs stock | 32 | base | thor | tick-limit draw | 80 | verified |
| Thor vs stock | 33 | thor | base | base (commander died) | 47 | verified |
| Thor vs stock | 33 | base | thor | base (capital captured) | 40 | verified |
| Thor vs stock | 34 | thor | base | base (capital captured) | 42 | verified |
| Thor vs stock | 34 | base | thor | tick-limit draw | 80 | verified |
| Thor vs stock | 35 | thor | base | thor (commander died) | 23 | verified |
| Thor vs stock | 35 | base | thor | tick-limit draw | 80 | verified |
| Thor vs stock | 36 | thor | base | thor (commander died) | 25 | verified |
| Thor vs stock | 36 | base | thor | base (commander died) | 13 | verified |
| Leo vs stock | 31 | leo | base | base (capital captured) | 49 | verified |
| Leo vs stock | 31 | base | leo | base (capital captured) | 13 | verified |
| Leo vs stock | 32 | leo | base | tick-limit draw | 80 | verified |
| Leo vs stock | 32 | base | leo | base (capital captured) | 32 | verified |
| Leo vs stock | 33 | leo | base | base (commander died) | 50 | verified |
| Leo vs stock | 33 | base | leo | base (commander died) | 25 | verified |
| Leo vs stock | 34 | leo | base | base (commander died) | 50 | verified |
| Leo vs stock | 34 | base | leo | leo (capital captured) | 25 | verified |
| Leo vs stock | 35 | leo | base | tick-limit draw | 80 | verified |
| Leo vs stock | 35 | base | leo | tick-limit draw | 80 | verified |
| Leo vs stock | 36 | leo | base | tick-limit draw | 80 | verified |
| Leo vs stock | 36 | base | leo | leo (commander died) | 23 | verified |
