# AI competition implementation response — four artifacts from model-assisted games

**28 November 2026 · coding agent (Claude Code) · answers [Addendum 13](../requirements/2026-11-28-human-feedback-addendum-13.md) and [AI competition and learning v1](../integrations/ai-competition-and-learning-v1.md) (published in `595093e`) · GitHub task [#9](https://github.com/calderwong/hapa-verseUs-prototype/issues/9)**

> **Follow-up:** review trust and the lesson counts below were revised by [AI competition response 02](2026-11-28-ai-competition-response-02.md): under `review-checks/3` the original reviews are 5 accepted / 5 flagged and the 29 lessons 13 eligible hypotheses / 16 quarantined. This response is kept as published.

## Separate statuses

| # | Claim | Status |
| --- | --- | --- |
| 1 | Technical completion of the first slice (C13-01…C13-04) | **Implemented on main** (Versus `293ffdb` … `e1b50d9`) with a narrow owner extension (Harness `8274db0`, CJ approved). Integrated gate **214/214** at `e1b50d9`; Harness 130/130 |
| 2 | One complete pair and its seat-swapped partner (C13-05) | **Done with the real local model.** 2/2 terminal, verified, with all four artifacts per game. The swapped game repeated the first exactly; see the findings |
| 3 | Pipeline witnesses | **Observed:** replay and viewer with the Harness stopped; a SIGKILL mid-call reopened without re-inference; attributed rule-forced, heuristic and interrupted producers; review-to-moment links |
| 4 | Bounded batch (C13-06) | **Done:** 4/4 terminal and verified, model-assisted alpha vs the heuristic baseline, 2–2. The outcome followed the seat in every scenario |
| 5 | Strategic improvement / learning | **Not claimed.** No lesson was applied; configuration and memory were frozen; six evaluation games show the pipeline, not strength |
| 6 | Delivery surface | CLI (full), local dev-host API and browser viewer (`/competition.html`), headless Node runner. **Not** in the desktop app or friend.9; no new executable |
| 7 | CJ acceptance | Not claimed |

## Reconciliation

- **Starting point:** main `595093e` (the design publication) on top of the music work (`98557f1`, `b68b95c`, `d7815d8`), with a clean tree.
- **Preserved:** friend.9 and its two-home handoff, Response 25's fixes and the music implementation are untouched. The table's model decider keeps its behaviour; its packet and admission logic moved into shared pure helpers, and its 12 tests pass.
- **Harness check:** the Harness owner repository was clean at `16dc700`, the participant-game view Versus already uses.
- **Harness edit:** my first edit there was blocked as a change to another owner's repository. CJ then approved changing that repository, admitting a competition identity in the Versus-owned supervisor config, and running the local model.

## What was built

| Requirement | Implementation |
| --- | --- |
| Reuse `resolveTick`; no Promise into sync rules | `src/hapa/competition/coordinator.js`. `beginCount` → shared validator → `resolveTick`, awaiting the seat that owns each yielded choice and advancing once per answer. The replay Tick shape `{tick, plans, choices, fingerprint}` is unchanged; sync paths and replay verification are untouched |
| Two isolated players, one qualified model | `agent.js`: one `CompetitionAgent` per contestant, each with its own heuristic stream, request IDs and configuration hash. The hash covers adapter, scope, observation, schedule, owner profile and policy, empty memory, deadlines and fallback policy |
| Labelled action scope; separate attribution | `contract.js` `ACTION_SCOPE`: **model-assisted shortlist play**. Every decision is `model`, `heuristic`, `heuristic-fallback`, `rule-forced`, `interrupted-fallback` or `inference-held`, and every command carries its own producer: model-chosen destinations vs heuristic funding, cards and formation |
| Owner capabilities, coordinated | Harness `8274db0` adds `decision-request/v2` (why/expect/risk per choice, plan summary and alternative, written with the choice) with an exact agent/profile identity and served model in the receipt. It also adds `game-review` over a hash-bound evidence pack whose citations are an enum of that pack. Same view: no memory, tools, author context, repair or retries. Versus negotiates from `game-status` and refuses, never substitutes ([request](../integrations/ai-competition-harness-capabilities.md)) |
| Durable append-only records | `journal.js`: one Hypercore per run with a hash chain and an ndjson projection. Records cover run, match admission, dispatch intent, settlement, admission, resolved Ticks, termination, verification, stats, reviews and lessons |
| Unique IDs, frozen manifest | `run.js`: random run, match and pair IDs, independent of seeds. The manifest pins source commit, profile and catalog fingerprints, agreement policy, owner capabilities and model digest, agents, limits and deadlines. A resume refuses a changed owner profile or capability and journals its own source commit |
| Budgets and reservations | `budget.js`: games, Ticks, decision and review calls, and wall time. Both post-mortems are reserved at match admission. An unknown call keeps its budget and the single inference slot until the owner reports it inactive |
| Recovery | Intent is journaled before dispatch and the admission before it is applied. On reopen, resolved Ticks are recomputed from the record and admitted decisions reused; a dispatched-but-unrecorded call is attributed as interrupted, never re-issued, and reconciled before its slot is released |
| Verified replay | `verify.js`: per-Tick checkpoints plus the declared outcome and final fingerprint against recomputation. Interrupted or budget-limited games verify as `nonterminal` |
| Statistics | `stats.js`: game facts from verified events (the shared `summarize`). Agent reliability and resources come from decision records and receipts. Every scheduled attempt stays in the denominators; unknown values stay null; results are kept out of human standings |
| Independent post-mortems | `review.js`: one evidence pack per seat (own decisions only, key public events, casualty rows, citation IDs). Each review is generated separately. Host checks cover citations, the stated result, scope attribution and party ownership. A failed review never erases the game; `compete review-retry` makes a new attempt with its predecessor recorded |
| Lessons as hypotheses | `lesson_proposed`: claim, conditions, action, supporting refs with match/Tick, counterexamples, agent revision, `status: hypothesis`, test plan. Nothing is applied |
| Recorded-game viewer | `competition.html` + `viewer.js`. Recomputes each Tick through the rules and never constructs a controller or calls an owner. Play/pause/step/jump; both players' notes per Tick; attempted vs executed; stats; Player A and B reviews with citation links to the moment; lessons; replay and identity |
| Controls | `npm run compete -- create / run / stop / status / list / verify / export / review-retry`; the dev host's `/competition-api/` (read-only artifacts plus create/start/stop through the same CLI, same-origin first-party only); the viewer's New run, Start/Resume and Stop |

## The four artifacts, observed

All from the real local model (`qwen/qwen3.8-27b`) through the Harness. Files are in the [evidence packet](evidence/2026-11-28/ai-competition/README.md).

1. **Decision explanations.**
   - **Coverage:** 183 model decisions were admitted in games (the 184th request was the deliberately interrupted one), each with a declared summary, a why/expect/risk per choice and one alternative, bound to its request, observation and state hashes and the admitted commands.
   - **Attribution:** heuristic, rule-forced and interrupted decisions carry their own producer and reason, with no invented rationale.
   - **Example:** at Tick 21 of the qualification game, alpha writes "Advance the Queen to attack the enemy Commander and reposition the Knight to support the push", with a reason and risk for each choice ([capture](evidence/2026-11-28/ai-competition/viewer-decisions-tick21.jpg)).
2. **Exact replay.** Seven played games recompute exactly from the journal, including with the Harness stopped ([output](evidence/2026-11-28/ai-competition/replay-verify-owner-offline.txt)). Each game's final fingerprint and declared outcome match the recomputation, and the witness game verifies as nonterminal.
3. **Statistics.** Per game, the record holds:
   - the result and termination;
   - game facts from events (casualties, Supply, Mana, engagements, first engagement);
   - each agent's producers, model and heuristic command counts, fallback rate, latency and reported tokens.

   The run aggregate keeps all scheduled attempts and seat splits ([capture](evidence/2026-11-28/ai-competition/viewer-stats-owner-offline.jpg)).
4. **Independent post-mortems.** 10 reviews, one per model seat per game:
   - **Content:** strategy, outcome, decisive moments, what worked and failed, expectation gaps, changes, axioms and uncertainties. Every reference resolves in that seat's own pack ([capture](evidence/2026-11-28/ai-competition/viewer-review-B-cited.jpg)).
   - **Lessons:** 29 lesson hypotheses were recorded.
   - **Cost:** 17–57 s and about 6k → 1–1.6k tokens per review.

## Findings

- **The seat-swapped pair repeated itself.** With identical configurations in both seats at temperature 0, the swapped game was identical to the first, with all 50 Ticks the same. The seat-swap therefore measures seat or scenario advantage, not contestants. The batch accordingly paired different contestants.
- **The batch shows the scenario, not the model.**
  - **Score:** model-assisted alpha against the heuristic baseline went 2–2.
  - **Pattern:** seat A won both seed-5 games and seat B won both seed-6 games.
  - **Scope:** the model controlled 17–22 decisions per game and chose 37–42% of alpha's commands; the rest were heuristic funding, cards and formation.
  - **What it doesn't establish:** these six evaluation games cannot rank the model.
- **Reviews over-claim the heuristic's actions.** A [retrospective audit](evidence/2026-11-28/ai-competition/review-audit-retrospective.json) with the current checks flags 6 of 10 reviews. In 5, the player credits itself with card, ability or funding actions the heuristic controlled; in 2, it calls the opponent's party its own. The checks recorded at the time flagged only 1, because the scope check went live from the batch onward. The packs state the scope, but the model does not respect it. The next review revision should mark each event's producer in the pack.
- **A recovery defect, found live and fixed.** In the killed witness run, the reopen path attributed the interrupted decision correctly but never reconciled its unknown reservation, so later decisions would have been starved. `36325c4` fixes it, and the focused test now fails on the old code. The witness was resumed on the fixed code, and the resume journal records the change of source.
- **Operations.** Decision latency was 6.9–7.6 s p50 and 9.2–13.8 s p90; there were no invalid, late, duplicate or unavailable replies and no model-caused fallbacks. A full game took 2–6 minutes plus about 45 s per review.

## Resource use (actual)

- **Model requests:** 196 to the one local model: 186 decisions, including 2 labelled warm-up probes outside any run, and 10 reviews.
- **Tokens:** about 191k reported input and 50k output.
- **Wall time:** about 34 minutes of runs.
- **Storage:** 11 MB of local journals.
- **Concurrency:** one active match and one outstanding request throughout.
- **Nothing else:** no paid provider, download, extra service or second resident model.
- **Left running:** the Harness supervisor was started for this work and stopped afterwards. LM Studio still holds the model loaded.

## Remaining dependencies and limits

- **Owner:** Harness `8274db0` is a first pass. Review and play quality, persistence of consumed IDs across restarts, and throughput beyond these runs are not qualified. Second Brain, Wiki, Quest Keeper and telemetry ingestion of lessons is not attempted; lessons are local hypotheses.
- **Action scope:** model-assisted shortlist play only. Broader control (funding, cards, formation) is a later adapter revision with its own comparison boundary.
- **Fair comparison:** identical contestants make seat swaps redundant. A meaningful league needs distinct configurations (another policy, memory capsule or model) and more scenarios. Uncertainty should be reported per independent scenario pair.
- **Surfaces:**
  - **Built:** the CLI and the local dev host are qualified, and the viewer was driven in the in-app browser.
  - **Not built:** the desktop app has no competition entry; the static build ships `competition.html`, but without the dev host's API it can only show the unavailable message.
  - **Not built:** no 3D-table playback of recorded games; the viewer uses a 2D board recomputed by the rules.
- **Simulation:** these are local rules simulations, not peer/WAN play.

## Overwatch and GitHub

- **Overwatch:** board `hapa-versus` gets card **HV-70** in Review, carrying this response, the evidence and the open items. CJ alone accepts. The Harness change is recorded on `hapa-app-hapa-harness` hh-014.
- **GitHub:** issue #9 gets this response and its statuses.
