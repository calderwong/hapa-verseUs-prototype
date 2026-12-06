# Nexus avatars with their own local models

December 5, 2026 · Claude Code, at Calder's request ("Yes, build it"; "make sure you document well and changes")

Until now, Red, Thor and Leo on Silicon Nexus were one agent with three figures. All three were the Harness participant `versus-competitor` on one model (`qwen/qwen3.8-27b` in LM Studio). Only their chat persona differed. Now each avatar is its own Harness participant, bound to its own local mixture-of-experts model of about the same size:

| Avatar | Harness participant | Model | Active / total parameters | Served by |
| --- | --- | --- | --- | --- |
| Red | `versus-red` | Qwen4 35B-A3B (4-bit) | ~3B / 35B | MLX host, 127.0.0.1:18051 |
| Thor | `versus-thor` | Ornith 1.5 35B-A3B (4-bit) | ~3B / 35B | MLX host, 127.0.0.1:18052 |
| Leo | `versus-leo` | Inkling 2 Mini (4-bit) | small MoE | MLX host, 127.0.0.1:18053 |

The models are not LM Studio models. They run through the December 3 local-model lab's isolated MLX runtime (`~/Documents/Codex/2026-12-03/hapa-qwen4-35b-a3b/work`), from files already on this Mac. Nothing was downloaded.

## Who owns what

- **Hapa Harness** (`calderwong/hapa-harness`) owns the models.
  - Its private game config binds participants to models (`providers` and `participant_providers`).
  - `scripts/mlx-game-host.py` serves each model on loopback.
  - Receipts and `game-status` name the model actually used.
  - See the Harness's [`docs/GAME_PARTICIPANT_MODELS.md`](https://github.com/calderwong/hapa-harness/blob/main/docs/GAME_PARTICIPANT_MODELS.md).
- **Versus** never chooses or assumes a model. It reads the owner's status (`participant_models`) and records what it reports.

## What changed in Versus

- **`src/hapa/nexus/agent-binding.js`**
  - `NEXUS_AGENTS` use `versus-red`, `versus-thor` and `versus-leo`, revision `nexus-models-1`.
  - `bindAgent` binds each avatar to its own participant's model, so each model gives a distinct agent configuration hash.
- **`src/hapa/competition/harness.js`**
  - `capabilitiesOf` adds `participantModels`: the participants the owner binds to a model other than its default.
  - New `capsForParticipant(caps, id)`.
  - A single-model owner's capabilities are unchanged.
- **`src/hapa/competition/agent.js`**
  - A model `CompetitionAgent` takes its participant's own model.
  - Competition runs and the Nexus binding share this rule, so a Red-vs-Thor run records Qwen4 and Ornith, not the owner's default.
- **`src/hapa/competition/behavior.js`, `run.js`**
  - A run's owner fingerprint includes its own participants' models.
  - A model changed after the run froze refuses to resume (`owner.participantModels` in the diff).
  - Runs and owners without per-participant models fingerprint exactly as before.
- **`tools/hapa/nexus-host.mjs`**
  - Readiness and the signed offer are per avatar: each lists its own model and ready flag.
  - A reservation for an avatar whose binding is unavailable is refused with 503 `agent-not-ready`.
- **`src/hapa/demo/demo-ui.js`**
  - The lobby and controller text name each avatar's model.
  - This replaces the old note that the avatar changes only the figure, not the model.
- **Tests**
  - `tests/hapa/competition-participant-models.test.js` (new).
  - Nexus host, queue and email tests now admit the avatar participants.
  - New test: "each Nexus avatar is its own participant bound to the model its owner reports".

The heuristic tactics, action scope, rules and fallback are the same for all three. Only the model choosing the legal movement and counter options differs, along with the chat persona as before.

## Running it on Silicon Nexus

From the Harness checkout:

```bash
scripts/start-mlx-game-host.sh qwen4
```

```bash
scripts/start-mlx-game-host.sh ornith
```

```bash
scripts/start-mlx-game-host.sh inkling
```

Each loads in under 15 s. Then start the Versus Harness supervisor with the private config, and the Nexus host, as in [the browser demo guide](../player/browser-demo.md#hosting-calders-local-agent-silicon-nexus).

To check, `game-status` should list `participant_models`, and the Nexus offer (`/v1/offer`) should show each avatar with its own `model` and `ready: true`.

## Evidence

**Live, six Ticks per avatar through the public demo path** (after the host fixes in the Harness doc): Red/Qwen4 5 of 6 model decisions accepted (the sixth was the nesting case, then fixed and replayed); Thor/Ornith 6 of 6; Leo/Inkling 6 of 6. Times per decision: 3.5–6.5 s, 1.9–2.3 s and 7.0–11.3 s.

**Capped round-robin:** Run `run-3eff1a37-ff2d-454e-83b7-4526e41ccfe1` (`npm run compete`, purpose development, Dec 5) played every pairing of Red (Qwen4), Thor (Ornith 1.5), Leo (Inkling 2 Mini) and the stock heuristic bot (`base`) on seed 3, each pairing twice with seats swapped.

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


The full write-up: [the December 5 report](../reviews/2026-12-05-nexus-avatar-models.md).

## Strength

Two pre-registered benchmarks, 18 seeds in all (215 scored games), give the following:
- **Red over Thor:** Red (Qwen4) is stronger than Thor (Ornith 1.5), and that replicated on new seeds.
- **Leo over Red:** Leo (Inkling 2 Mini) is ahead of Red only narrowly. The six-seed verdict did not replicate on the twelve new seeds.
- **Leo against Thor:** not separated.
- **Against the stock bot:** none of the three beats it.
- **Ratings:** Leo and Red rate level, and Thor is clearly last.

See [the first report](../reviews/2026-12-05-avatar-model-benchmark.md) and [the 12-seed extension](../reviews/2026-12-06-avatar-model-benchmark-extension.md).

## Limits

- **Readiness of model hosts:** the Harness's `game-status` reports `provider_health` (a short GET of each model's `/models` list, cached 5 s, never a prompt). The Nexus host stops offering an avatar whose model doesn't answer and offers it again once it does; it rechecks every 30 s. The MLX hosts answer health even while generating.
- **Reply shape:** the hosts constrain decoding to the requested schema (Harness `scripts/mlx_json_constraint.py`), so moves and reviews come back in shape. A reply can still be cut off by its token cap, and an explanation can still contradict its choice. A malformed reply is rejected and the stored heuristic decision is played (no repair, no retry).
- **Inkling's thinking:** skipped entirely to make its decisions fast enough (7–11 s). Its play is without the reasoning it would do at higher effort.
- **Sharing:** three models (about 80 GB together) stay resident on the 512 GiB Mac Studio. Each host answers one request at a time. Versus's FIFO decision queue still admits one model request at a time across all Nexus games.
