# Avatar model benchmark, 12 more seeds — 2026-12-06

Claude Code, at Calder's request: "12 more seeds". The extension was [pre-registered](../../tools/hapa/experiments/avatar-models-benchmark-extension.md) and pushed (`87f8c4e`) before any extension game ran. It extends the [six-seed benchmark](2026-12-05-avatar-model-benchmark.md). It asks two questions, in order:
1. **Replication (primary):** on twelve new seeds (37–48) alone, do the six-seed verdicts come out again?
2. **Best estimate (secondary):** over all 18 seeds, which pairs separate, and does any model beat the stock bot?

The analysis is [`avatar-benchmark.mjs`](../../tools/hapa/experiments/avatar-benchmark.mjs), with the rules from the extension plan. It reads the run journals and writes nothing to them.

## Answer

- **Red (Qwen4) is stronger than Thor (Ornith 1.5).** This replicated: 16½–7½ on the new seeds (90% interval 60%–77%) and 25–11 over 18 seeds.
- **Leo (Inkling 2 Mini) over Red did not replicate.** On the new seeds Leo led only 14–10 (58%, interval 44%–73%), so the pair is not separated. Over 18 seeds Leo is still ahead, 23–13, and passes the rule by a narrow margin (interval 51%–75%). This is a changed conclusion: the six-seed "Leo stronger" was at least partly a six-seed result.
- **Leo against Thor:** still not separated, both on the new seeds (15–8, interval 50%–79%) and over 18 seeds (21½–13½, interval 50%–74%). In both, the lower end of the interval sits exactly at 50%. The rule requires it to exclude 50%, so these are not verdicts.
- **No model beats the stock bot,** on the new seeds or over 18 seeds. Red came closest: 15–9 on the new seeds and 22–14 over 18 seeds (61%, interval 49%–72%). Thor (16–20) and Leo (15–21) are behind it in point estimate but within their intervals.
- **Ratings over 18 seeds:**
  - Leo and Red are level (+30 and +29), with the stock bot at +5.
  - Thor is last, at −64. Its interval (−94 to −36) is the only one that excludes the average.
  - The six-seed picture of Leo level with the stock bot at the top no longer holds.

Put plainly:
- **Firm:** Thor plays the shortlisted choices worst. Its frequent holds look like the reason.
- **Uncertain:** Red and Leo are close, and their order is not settled.
- **Unchanged:** none of the three yet adds strength over the heuristic it plays inside.

## Replication against the six-seed verdicts

| Pair | Seeds 31–36 | Seeds 37–48 (score, share, 90% interval) | Replicates? | All 18 seeds |
| --- | --- | --- | --- | --- |
| Red vs Thor | 8½–3½, **Red stronger** | 16½–7½, 69%, 60%–77%, **Red stronger** | **yes** | 25–11, 69%, 63%–76%, **Red stronger** |
| Leo vs Red | 9–3, **Leo stronger** | 14–10, 58%, 44%–73%, not separated | **no** | 23–13, 64%, 51%–75%, **Leo stronger** |
| Leo vs Thor | 6½–5½, not separated | 15–8, 65%, 50%–79%, not separated | yes (as not separated) | 21½–13½, 61%, 50%–74%, not separated |

**Order of all three:**
- **New seeds:** no strict order, because Leo vs Red does not separate. The plan claims an order only when every adjacent pair meets the rule.
- **18 seeds:** Leo > Red > Thor meets the rule pair by pair. As before, Leo vs Thor does not separate, so the order is not cleanly transitive. Leo's margin over Red rests on the first six seeds.

**Against the stock bot (secondary):**

| Model | Seeds 31–36 | Seeds 37–48 | All 18 seeds (model's share, 90% interval) |
| --- | --- | --- | --- |
| Red · Qwen4 | 7–5 | 15–9 (46%–79%) | 22–14, 61%, 49%–72%, not separated |
| Thor · Ornith 1.5 | 5½–6½ | 10½–13½ (29%–58%) | 16–20, 44%, 32%–56%, not separated |
| Leo · Inkling 2 Mini | 4–8 | 11–13 (29%–63%) | 15–21, 42%, 29%–56%, not separated |

## What ran

**The design:** 144 games on seeds 37–48. Every pairing played every seed in both seat orders: 72 head-to-head games and 72 against the stock bot. The schedule had three phases, two runs at a time on disjoint model hosts.

**Two deviations,** each recorded and pushed before the games it covers:
1. **Harness `spool_full` outage** (deviation `47ce174`).
   - **What happened:** at 04:27 UTC the Versus Harness began refusing every request. Its queue of events for Second Brain sync had reached its 10,000-event cap, and nothing in the Versus supervisor drains it.
   - **What it cost:** phases 2 and 3 ran with no model at all, so every model seat was played by the stock bot. The last phase-1 game (seed 48, Thor as seat A against Red) had no model decisions either.
   - **Response:** Calder chose a fresh state root. The full state folder was moved aside unchanged, and phases 2 and 3 and the seed-48 Red–Thor pair were rerun as new runs. The four outage runs are not used.
2. **Wall cap counted queue time** (deviation `f06a11d`).
   - **What happened:** a run's 5-hour cap counts from its creation. The reruns were all created at 05:49 UTC, but phase 3 started only at 08:40. Thor–Leo hit its cap after 2 h 11 min of play, and the seed-48 Red–Thor rerun had no time left at all.
   - **Response:** the never-played cells (Thor–Leo seeds 47–48, Red–Thor seed 48) were played in new runs, each created just before it started.
   - **Correction:** that deviation described Thor–Leo as having 20 games played. In fact 19 had finished, and the 20th (seed 46, Leo as seat A) was cut off at Tick 11. I found this only after reading results, so that game is reported as incomplete under the pre-registered cap rule and is **not** played. Leo vs Thor therefore has 23 scored games, with seed 46 in one seat order only.

**Runs used:**

| Phase | Run | Pairing | Games scored | Window (UTC) |
| --- | --- | --- | --- | --- |
| 1 | `run-2ad883de-820e-4d51-aba0-76c51a88e6b7` | Red vs Thor | 23 (seed 48 Thor-seat-A excluded) | 02:35–04:27 |
| 1 | `run-d3b13f4d-628c-4160-993b-1d93e0341459` | Leo vs stock bot | 24 | 02:35–04:19 |
| rerun | `run-e7054f49-c8a7-40b5-9293-08e998fd7832` | Red vs Leo | 24 | 05:50–08:40 |
| rerun | `run-d5c9495c-dd53-4dc4-bd4e-2ad274fb57b5` | Thor vs stock bot | 24 | 05:50–06:23 |
| rerun | `run-9e17b6c3-9b1b-4732-881f-d5a6cfb1be1d` | Thor vs Leo | 19 (plus 1 incomplete) | 08:40–10:51 |
| rerun | `run-c463fc44-4a34-40e9-b77e-069c53c7f587` | Red vs stock bot | 24 | 08:40–09:38 |
| rerun | `run-2a092da0-69e3-4168-9d9d-cf8e6cb1dadd` | Red vs Thor, seed 48 | 0 (wall cap) | — |
| fill | `run-6e7c9f8a-7e11-41a6-bfaa-123fbaa04f23` | Thor vs Leo, seeds 47–48 | 4 | 10:52–11:14 |
| fill | `run-7e7f7f4f-38ac-4984-a2f2-5d0b40fadd6a` | Red vs Thor, seed 48 | 1 (plus the determinism check) | 11:14–11:21 |

**Not used:** the outage runs `run-6d1238d6…`, `run-6ea69369…`, `run-4c53050e…` and `run-df73c3aa…`.

**Settings:** unchanged from the six-seed benchmark:
- the same participants, models and hosts;
- greedy decoding with thinking off, and schema-constrained replies (Harness `f7a6875`);
- Tick limit 80; decisions capped at 120 s and reviews at 300 s.

**Size:** 143 scored games, about 4,700 model decisions, 220 reviews, 8.9M input and 1.2M output tokens.

**Integrity:**
- **Replays:** all 146 games that were played verify (`npm run compete -- verify`). That covers the 143 scored games, the excluded outage game, the determinism check and the incomplete game.
- **Infrastructure exclusion:** one game, the seed-48 Thor-seat-A game of phase 1, where all 30 model decisions failed during the outage. There were no infrastructure failures in any scored game.
- **Determinism check:** the seed-48 Red-seat-A game was played twice, in phase 1 and in the fill run. Both games were identical: all 60 decisions and every Tick's plans and choices, with the same outcome (Red by capital capture at Tick 26).
  - The two games' state fingerprints differ, because the game state includes its match ID. So the check compares the play itself.
  - The analysis now does this, and counts the cell once.
- **Caps:** no other cap was reached.

## Seats, draws and the Leo–Red pattern

**Seats:**
- Seat B won more often: 68 against 47 on the new seeds, and 95 against 67 over 18 seeds.
- Every comparison has equal seat counts except Leo vs Thor, which is one game short on seed 46.

**Draws:**
- Draws were less common on the new seeds: 28 of 143 (20%), against 25 of 72 (35%) on seeds 31–36.
- Head-to-head games drew 19 of 71 times and stock-bot games 9 of 72 times.

**Leo against Red, by seat (win–draw–loss for Leo):**
- **Seeds 31–36:** Leo won 5 of 6 when Red was seat A.
- **Seeds 37–48:** as seat B, Leo went 6–4–2; as seat A, 5–2–5.
- So Leo's edge comes mostly from playing second.

**Against the stock bot over 18 seeds, by seat (win–draw–loss for the model):**

| Model | As seat A | As seat B |
| --- | --- | --- |
| Red | 7–5–6 | 10–5–3 |
| Thor | 6–1–11 | 7–5–6 |
| Leo | 4–5–9 | 8–1–9 |

**Wins:** 103 by killing the Commander, 59 by capturing the capital.

## How the models play (18 seeds)

The shortlist is sorted by the stock bot's own score, so option `o1` is the move the stock bot would have played. For every plan decision a model answered:

| Model | Plan decisions | Stock bot's pick | Lower-ranked option | Hold | Left to the stock bot |
| --- | --- | --- | --- | --- | --- |
| Leo · Inkling | 3,018 | 49% | 51% | 0% | 0% |
| Red · Qwen4 | 3,004 | 36% | 52% | 5% | 6% |
| Thor · Ornith | 3,240 | 23% | 37% | **38%** | 1% |

The styles are the same on the new seeds as on the first six, within three points:
- **Thor:** still holds on more than a third of its decisions, and it is the clear last.
- **Red:** leaves the stock bot's pick most often, and it is the closest to beating the stock bot.
- **Leo:** never holds.

## Reliability and speed (18 seeds, scored games)

| Model | Decisions asked | Accepted | Not played (model's own reply) | Infrastructure failures | Median / p95 time | Reviews (latest per game seat) |
| --- | --- | --- | --- | --- | --- | --- |
| Leo · Inkling | 2,219 | 2,215 | 4: choices that can't all happen this Tick | 0 | 8.4 / 13.8 s | 86 accepted, 21 flagged |
| Red · Qwen4 | 2,309 | 2,304 | 5: 4 choices that can't all happen, 1 decision listed twice | 0 | 5.4 / 8.9 s | 43 accepted, 65 flagged |
| Thor · Ornith | 2,595 | 2,592 | 3: abstained (empty choice list) | 0 | 2.6 / 4.2 s | 65 accepted, 41 flagged, 1 failed |

- **Flags:** no model is flagged under the 5% rule. The highest is Red at 0.2%.
- **Thor's failed review:** its reply ran into the 4,000-token review cap and was cut off (seed 47, Thor as seat B against the stock bot).
- **Reviews:** as before, Leo's are accepted most often and Red's are flagged most often.

## Limits

- **Leo vs Red:** the pooled verdict is narrow (interval 51%–75%), and the new seeds alone did not reproduce it. Treat it as likely, not settled.
- **Leo vs Thor:** the interval touches 50% in both analyses. A few more seeds could separate it either way.
- **Seed 46:** the Leo-seat-A game against Thor is missing (incomplete at the wall cap), so that pair has one unbalanced seed.
- **The deviations:** neither changes what a game measures. The outage runs played no model at all, and the filled cells were the last ones in a fixed order. The second deviation's miscount is corrected here, and the game it missed is not played.
- **What is measured:** the model's shortlisted choices within the stock bot's play, as in the plan. A wider model role would be a different benchmark.
- **Seat effects:** seat B wins more often. Comparisons are balanced by seat except the one Leo–Thor game.

## Possible next steps (Calder's choice)

1. **Stop the Second Brain spool from filling again.** The Versus Harness queues every journal event for Second Brain sync, and nothing delivers it. The fresh state root reached about 6,700 of 10,000 events during this extension, so the next long run will fill it.
   - **Option:** keep game events out of the queue.
   - **Option:** deliver them to Second Brain.
2. **Make a run's wall cap count from its start, not its creation.** Or create runs only when they start, as the fill runs did.
3. **A wider model role,** or Inkling with a small reasoning budget. Both are still the open questions about whether a model can add strength over the stock bot.

## Every game, seeds 37–48

The excluded, duplicate and incomplete games are listed, but not scored. Cells the wall cap left unplayed in an earlier run are omitted where a later run played them.

| Pair | Run | Seed | Seat A | Seat B | Result | Ticks | Replay |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Red vs Thor | phase 1 `2ad883de` | 37 | Red | Thor | Thor (capital captured) | 27 | verified |
| Red vs Thor | phase 1 `2ad883de` | 37 | Thor | Red | Red (commander died) | 23 | verified |
| Red vs Thor | phase 1 `2ad883de` | 38 | Red | Thor | Tick-limit draw | 80 | verified |
| Red vs Thor | phase 1 `2ad883de` | 38 | Thor | Red | Red (commander died) | 15 | verified |
| Red vs Thor | phase 1 `2ad883de` | 39 | Red | Thor | Tick-limit draw | 80 | verified |
| Red vs Thor | phase 1 `2ad883de` | 39 | Thor | Red | Red (capital captured) | 31 | verified |
| Red vs Thor | phase 1 `2ad883de` | 40 | Red | Thor | Red (commander died) | 60 | verified |
| Red vs Thor | phase 1 `2ad883de` | 40 | Thor | Red | Tick-limit draw | 80 | verified |
| Red vs Thor | phase 1 `2ad883de` | 41 | Red | Thor | Tick-limit draw | 80 | verified |
| Red vs Thor | phase 1 `2ad883de` | 41 | Thor | Red | Red (commander died) | 16 | verified |
| Red vs Thor | phase 1 `2ad883de` | 42 | Red | Thor | Red (capital captured) | 13 | verified |
| Red vs Thor | phase 1 `2ad883de` | 42 | Thor | Red | Thor (capital captured) | 32 | verified |
| Red vs Thor | phase 1 `2ad883de` | 43 | Red | Thor | Tick-limit draw | 80 | verified |
| Red vs Thor | phase 1 `2ad883de` | 43 | Thor | Red | Tick-limit draw | 80 | verified |
| Red vs Thor | phase 1 `2ad883de` | 44 | Red | Thor | Tick-limit draw | 80 | verified |
| Red vs Thor | phase 1 `2ad883de` | 44 | Thor | Red | Red (commander died) | 33 | verified |
| Red vs Thor | phase 1 `2ad883de` | 45 | Red | Thor | Thor (commander died) | 49 | verified |
| Red vs Thor | phase 1 `2ad883de` | 45 | Thor | Red | Red (capital captured) | 33 | verified |
| Red vs Thor | phase 1 `2ad883de` | 46 | Red | Thor | Red (commander died) | 40 | verified |
| Red vs Thor | phase 1 `2ad883de` | 46 | Thor | Red | Thor (commander died) | 49 | verified |
| Red vs Thor | phase 1 `2ad883de` | 47 | Red | Thor | Red (commander died) | 36 | verified |
| Red vs Thor | phase 1 `2ad883de` | 47 | Thor | Red | Red (capital captured) | 43 | verified |
| Red vs Thor | phase 1 `2ad883de` | 48 | Red | Thor | Red (capital captured) | 26 | verified |
| Red vs Thor | fill `7e7f7f4f` | 48 | Red | Thor | same game as phase 1 (Red, capital captured); not scored again | 26 | verified |
| Red vs Thor | phase 1 `2ad883de` | 48 | Thor | Red | excluded: Harness outage, no model decisions | 21 | verified |
| Red vs Thor | fill `7e7f7f4f` | 48 | Thor | Red | Red (capital captured) | 59 | verified |
| Leo vs Red | rerun `e7054f49` | 37 | Leo | Red | Leo (commander died) | 23 | verified |
| Leo vs Red | rerun `e7054f49` | 37 | Red | Leo | Tick-limit draw | 80 | verified |
| Leo vs Red | rerun `e7054f49` | 38 | Leo | Red | Leo (commander died) | 16 | verified |
| Leo vs Red | rerun `e7054f49` | 38 | Red | Leo | Leo (commander died) | 24 | verified |
| Leo vs Red | rerun `e7054f49` | 39 | Leo | Red | Red (capital captured) | 32 | verified |
| Leo vs Red | rerun `e7054f49` | 39 | Red | Leo | Tick-limit draw | 80 | verified |
| Leo vs Red | rerun `e7054f49` | 40 | Leo | Red | Red (capital captured) | 41 | verified |
| Leo vs Red | rerun `e7054f49` | 40 | Red | Leo | Red (capital captured) | 31 | verified |
| Leo vs Red | rerun `e7054f49` | 41 | Leo | Red | Leo (commander died) | 42 | verified |
| Leo vs Red | rerun `e7054f49` | 41 | Red | Leo | Leo (capital captured) | 24 | verified |
| Leo vs Red | rerun `e7054f49` | 42 | Leo | Red | Tick-limit draw | 80 | verified |
| Leo vs Red | rerun `e7054f49` | 42 | Red | Leo | Leo (commander died) | 24 | verified |
| Leo vs Red | rerun `e7054f49` | 43 | Leo | Red | Red (commander died) | 32 | verified |
| Leo vs Red | rerun `e7054f49` | 43 | Red | Leo | Tick-limit draw | 80 | verified |
| Leo vs Red | rerun `e7054f49` | 44 | Leo | Red | Red (capital captured) | 24 | verified |
| Leo vs Red | rerun `e7054f49` | 44 | Red | Leo | Leo (capital captured) | 22 | verified |
| Leo vs Red | rerun `e7054f49` | 45 | Leo | Red | Leo (commander died) | 22 | verified |
| Leo vs Red | rerun `e7054f49` | 45 | Red | Leo | Red (commander died) | 31 | verified |
| Leo vs Red | rerun `e7054f49` | 46 | Leo | Red | Tick-limit draw | 80 | verified |
| Leo vs Red | rerun `e7054f49` | 46 | Red | Leo | Tick-limit draw | 80 | verified |
| Leo vs Red | rerun `e7054f49` | 47 | Leo | Red | Leo (commander died) | 33 | verified |
| Leo vs Red | rerun `e7054f49` | 47 | Red | Leo | Leo (commander died) | 40 | verified |
| Leo vs Red | rerun `e7054f49` | 48 | Leo | Red | Red (commander died) | 24 | verified |
| Leo vs Red | rerun `e7054f49` | 48 | Red | Leo | Leo (commander died) | 31 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 37 | Leo | Thor | Leo (commander died) | 49 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 37 | Thor | Leo | Leo (commander died) | 41 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 38 | Leo | Thor | Leo (commander died) | 32 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 38 | Thor | Leo | Leo (capital captured) | 40 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 39 | Leo | Thor | Tick-limit draw | 80 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 39 | Thor | Leo | Leo (capital captured) | 31 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 40 | Leo | Thor | Thor (capital captured) | 78 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 40 | Thor | Leo | Leo (commander died) | 24 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 41 | Leo | Thor | Leo (commander died) | 49 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 41 | Thor | Leo | Thor (commander died) | 41 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 42 | Leo | Thor | Leo (commander died) | 32 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 42 | Thor | Leo | Leo (commander died) | 43 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 43 | Leo | Thor | Tick-limit draw | 80 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 43 | Thor | Leo | Leo (capital captured) | 44 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 44 | Leo | Thor | Tick-limit draw | 80 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 44 | Thor | Leo | Leo (commander died) | 45 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 45 | Leo | Thor | Thor (commander died) | 24 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 45 | Thor | Leo | Thor (commander died) | 22 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 46 | Leo | Thor | incomplete: wall cap reached at Tick 11; not scored | 11 | verified |
| Leo vs Thor | rerun `9e17b6c3` | 46 | Thor | Leo | Tick-limit draw | 80 | verified |
| Leo vs Thor | fill `6e7c9f8a` | 47 | Leo | Thor | Leo (commander died) | 23 | verified |
| Leo vs Thor | fill `6e7c9f8a` | 47 | Thor | Leo | Tick-limit draw | 80 | verified |
| Leo vs Thor | fill `6e7c9f8a` | 48 | Leo | Thor | Tick-limit draw | 80 | verified |
| Leo vs Thor | fill `6e7c9f8a` | 48 | Thor | Leo | Thor (capital captured) | 24 | verified |
| Red vs stock bot | rerun `c463fc44` | 37 | Red | stock bot | stock bot (commander died) | 23 | verified |
| Red vs stock bot | rerun `c463fc44` | 37 | stock bot | Red | Red (commander died) | 31 | verified |
| Red vs stock bot | rerun `c463fc44` | 38 | Red | stock bot | stock bot (commander died) | 13 | verified |
| Red vs stock bot | rerun `c463fc44` | 38 | stock bot | Red | Red (commander died) | 32 | verified |
| Red vs stock bot | rerun `c463fc44` | 39 | Red | stock bot | stock bot (capital captured) | 13 | verified |
| Red vs stock bot | rerun `c463fc44` | 39 | stock bot | Red | stock bot (capital captured) | 13 | verified |
| Red vs stock bot | rerun `c463fc44` | 40 | Red | stock bot | Red (commander died) | 23 | verified |
| Red vs stock bot | rerun `c463fc44` | 40 | stock bot | Red | Red (commander died) | 25 | verified |
| Red vs stock bot | rerun `c463fc44` | 41 | Red | stock bot | Tick-limit draw | 80 | verified |
| Red vs stock bot | rerun `c463fc44` | 41 | stock bot | Red | Red (capital captured) | 35 | verified |
| Red vs stock bot | rerun `c463fc44` | 42 | Red | stock bot | Red (commander died) | 33 | verified |
| Red vs stock bot | rerun `c463fc44` | 42 | stock bot | Red | Red (capital captured) | 23 | verified |
| Red vs stock bot | rerun `c463fc44` | 43 | Red | stock bot | Tick-limit draw | 80 | verified |
| Red vs stock bot | rerun `c463fc44` | 43 | stock bot | Red | Red (commander died) | 34 | verified |
| Red vs stock bot | rerun `c463fc44` | 44 | Red | stock bot | Red (commander died) | 36 | verified |
| Red vs stock bot | rerun `c463fc44` | 44 | stock bot | Red | Red (capital captured) | 22 | verified |
| Red vs stock bot | rerun `c463fc44` | 45 | Red | stock bot | stock bot (capital captured) | 13 | verified |
| Red vs stock bot | rerun `c463fc44` | 45 | stock bot | Red | stock bot (commander died) | 28 | verified |
| Red vs stock bot | rerun `c463fc44` | 46 | Red | stock bot | Red (capital captured) | 22 | verified |
| Red vs stock bot | rerun `c463fc44` | 46 | stock bot | Red | stock bot (commander died) | 41 | verified |
| Red vs stock bot | rerun `c463fc44` | 47 | Red | stock bot | Red (capital captured) | 22 | verified |
| Red vs stock bot | rerun `c463fc44` | 47 | stock bot | Red | Tick-limit draw | 24 | verified |
| Red vs stock bot | rerun `c463fc44` | 48 | Red | stock bot | Tick-limit draw | 80 | verified |
| Red vs stock bot | rerun `c463fc44` | 48 | stock bot | Red | Red (commander died) | 41 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 37 | Thor | stock bot | Thor (commander died) | 26 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 37 | stock bot | Thor | Tick-limit draw | 80 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 38 | Thor | stock bot | stock bot (commander died) | 24 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 38 | stock bot | Thor | Thor (capital captured) | 24 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 39 | Thor | stock bot | stock bot (commander died) | 42 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 39 | stock bot | Thor | stock bot (commander died) | 24 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 40 | Thor | stock bot | stock bot (commander died) | 23 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 40 | stock bot | Thor | Thor (capital captured) | 22 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 41 | Thor | stock bot | stock bot (commander died) | 22 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 41 | stock bot | Thor | Tick-limit draw | 80 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 42 | Thor | stock bot | Thor (capital captured) | 24 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 42 | stock bot | Thor | stock bot (capital captured) | 13 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 43 | Thor | stock bot | stock bot (capital captured) | 23 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 43 | stock bot | Thor | stock bot (commander died) | 13 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 44 | Thor | stock bot | Thor (commander died) | 49 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 44 | stock bot | Thor | Thor (capital captured) | 74 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 45 | Thor | stock bot | stock bot (commander died) | 78 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 45 | stock bot | Thor | Thor (commander died) | 24 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 46 | Thor | stock bot | stock bot (commander died) | 24 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 46 | stock bot | Thor | Thor (commander died) | 41 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 47 | Thor | stock bot | Tick-limit draw | 80 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 47 | stock bot | Thor | Thor (commander died) | 23 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 48 | Thor | stock bot | stock bot (capital captured) | 23 | verified |
| Thor vs stock bot | rerun `d5c9495c` | 48 | stock bot | Thor | stock bot (commander died) | 23 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 37 | Leo | stock bot | stock bot (commander died) | 13 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 37 | stock bot | Leo | stock bot (capital captured) | 13 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 38 | Leo | stock bot | stock bot (commander died) | 40 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 38 | stock bot | Leo | stock bot (capital captured) | 13 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 39 | Leo | stock bot | Tick-limit draw | 80 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 39 | stock bot | Leo | Leo (commander died) | 22 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 40 | Leo | stock bot | Leo (commander died) | 51 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 40 | stock bot | Leo | stock bot (capital captured) | 13 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 41 | Leo | stock bot | stock bot (commander died) | 42 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 41 | stock bot | Leo | stock bot (commander died) | 22 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 42 | Leo | stock bot | stock bot (capital captured) | 13 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 42 | stock bot | Leo | Leo (commander died) | 23 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 43 | Leo | stock bot | Leo (capital captured) | 28 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 43 | stock bot | Leo | Leo (commander died) | 23 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 44 | Leo | stock bot | stock bot (capital captured) | 13 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 44 | stock bot | Leo | Leo (commander died) | 23 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 45 | Leo | stock bot | Leo (commander died) | 36 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 45 | stock bot | Leo | stock bot (commander died) | 47 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 46 | Leo | stock bot | stock bot (commander died) | 49 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 46 | stock bot | Leo | stock bot (commander died) | 24 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 47 | Leo | stock bot | Leo (commander died) | 33 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 47 | stock bot | Leo | Leo (commander died) | 24 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 48 | Leo | stock bot | Tick-limit draw | 80 | verified |
| Leo vs stock bot | phase 1 `d3b13f4d` | 48 | stock bot | Leo | Leo (capital captured) | 26 | verified |
