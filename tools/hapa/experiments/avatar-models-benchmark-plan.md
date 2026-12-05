# Pre-registered benchmark — which avatar model plays Hapa Versus best?

**Registered 5 December 2026, before any benchmark game ran** · Calder: "pit the models against each other to benchmark who is stronger at this game" · development purpose, local inference only

## Question

Under the same controller, rules and stock tactics, which local model makes the stronger model-controlled choices? The models are Red/Qwen4 35B-A3B, Thor/Ornith 1.5 35B-A3B and Leo/Inkling 2 Mini.

The model controls only the shortlisted choices: party destinations and counter options (action scope `model-assisted-shortlist/0.2.0`). The heuristic plays everything else for every contestant. "Stronger" therefore means stronger at those choices, not at the whole game.

## Contestants (frozen for every run)

| Key | Participant | Model | Host |
| --- | --- | --- | --- |
| `red` | `versus-red` / `nexus-models-1` | `qwen4-35b-a3b-4bit` | MLX 127.0.0.1:18051 |
| `thor` | `versus-thor` / `nexus-models-1` | `ornith-1.5-35b-a3b-4bit` | MLX 127.0.0.1:18052 |
| `leo` | `versus-leo` / `nexus-models-1` | `inkling-2-mini-4bit` | MLX 127.0.0.1:18053 |
| `base` | — | heuristic bot `heuristic-bot/0.2.0` (the stock bot) | none |

Held constant for every contestant:
- **Decoding:** temperature 0 (greedy), thinking off, schema-constrained decoding (Harness `f7a6875`).
- **Budgets:** 700 output tokens per explained decision, 4,000 per review.
- **Game:** profile `hapa_open_10x9_v3_07`, Tick limit 80.
- **Deadlines:** 120 s per decision (the Harness maximum), 300 s per review.

## Scenarios and schedule

- **Seeds:** 31–36, never used before for these models (earlier games used seeds 3, 5, 7, 8 and 11).
- **Seats:** every pairing plays every seed twice, with seats swapped. Seat B won all six games against the stock bot on seed 3, so seat order is balanced in every comparison.
- **Primary, head-to-head:** `red:thor`, `red:leo`, `thor:leo` × 6 seeds × 2 seats = **36 games**, in one sequential run. One run means no model host is shared by two games at once.
- **Secondary, anchor:** each model against `base` × 6 seeds × 2 seats = **36 games**, in three runs (`red:base`, `thor:base`, `leo:base`). These may run in parallel, because each uses only its own model host.
- **Repeats:** none. Decoding is greedy, so a (seed, seat) cell is deterministic and repeating it adds no information.

## Measures

1. **Primary score:** head-to-head points per model, with a win 1, a Tick-80 draw ½ and a loss 0. Reported per pair and in total, with a 90% interval from a bootstrap that resamples seeds (both seat orders of a seed move together).
2. **Ranking:** a Bradley–Terry fit (draws as half wins) over all 72 games, including `base`, with seed-bootstrap intervals.
3. **Reported regardless:**
   - results by seat and by seed, and Ticks;
   - win reasons;
   - per model: decisions asked and accepted, invalid replies, fallbacks of each kind, median and p95 latency, tokens;
   - each review's acceptance (accepted, flagged or rejected) and wall time.

## Decision rule

- **Stronger:** "X is stronger than Y" is stated only if X's head-to-head score against Y is above 50% **and** its 90% seed-bootstrap interval excludes 50%.
- **Order of all three:** a strict order is claimed only if every adjacent pair meets that rule. Otherwise the result is reported as "not separated on 6 seeds", with the point estimates.
- **Reliability:** a model with more than 5% of its asked decisions not admitted (invalid, deadline or unavailable) is flagged. Its score then partly measures the heuristic fallback.
- **Infrastructure faults:** a game is excluded and reported, not replayed, if a host or Harness failure (not a model reply) leaves more than 10% of a model's decisions in that game as fallbacks.

## Stop rules and caps

- **Head-to-head run:** ≤ 4,000 decision calls, ≤ 80 review calls, ≤ 6M input and 1M output tokens, ≤ 8 hours.
- **Each anchor run:** ≤ 1,500 decision calls, ≤ 28 review calls, ≤ 2M input and 400k output tokens, ≤ 4 hours.
- **On a cap:** the run stops, incomplete games are reported as incomplete, and nothing is rerun to fill gaps.
- **Afterwards:** nothing is promoted to memory, capsules or contestants. A follow-up (more seeds, other controls) is Calder's choice.
