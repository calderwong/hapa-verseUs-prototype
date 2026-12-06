# AI competition — inference-owner capabilities requested from Hapa Harness

**28 November 2026 · Versus coding agent · for [Addendum 13](../requirements/2026-11-28-human-feedback-addendum-13.md) / [design §7](ai-competition-and-learning-v1.md) / issue #9**
**Status:** requested; **not implemented in the Harness**. The Versus side negotiates these from `game-status` and refuses or records the artifact as unavailable when they are absent. It never substitutes another producer.

The Harness's current participant-game view (`hapa.participant-view/v1`, Harness `16dc700`) is the right boundary. The view has no owner memory, shared memory, history, tools, export or repair, and makes one model request per decision. The competition needs three narrow additions inside that same boundary. All three must remain bounded and must not widen the view:

## 1. Explained decision — `hapa.versus.decision-request/v2`

| | v1 (today) | v2 (requested) |
| --- | --- | --- |
| Ref identity | `avatar_id`, `avatar_identity_revision` | `run_id`, `participant_id`, `participant_revision`, `agent_instance_id`, `agent_config_hash` (an admitted participant: an Avatar or a competition agent; never relabelled as an author) |
| Output (strict JSON schema; option fields remain enums of the packet's own keys) | `{choices:[{decision, option}], remark ≤160}` | `{summary ≤200, choices:[{decision, option, why ≤160, expect ≤120, risk ≤120}], alternative ≤160}`, written together with the choice, before any result |
| Receipt | `hapa.game-decision-receipt/v1` | `…/v2`. Adds the identity above, `request_schema`, `policy_hash`, `output_schema_hash`, `sampling` (temperature 0, max tokens, reasoning effort) and `served` (the provider's reported `model`, `system_fingerprint` and `finish_reason`, or null) |
| Limits | deadline ≤ 15 s, `max_tokens` from config | deadline ≤ 120 s (headless competition only), `explained_max_tokens` (optional config, default 900, ≤ 2048) |

v1 is unchanged, so the table's existing `ModelDecider` keeps working.

## 2. Completed-game review — `game-review`, `hapa.versus.game-review-request/v1`

- **Input:** `{request, deadline_ms ≤ 300000}`.
  - `request.ref` carries the run, match, seat and participant/agent identity, a `review_id` consumed once, `evidence_hash = sha256(canonical(evidence))`, the verified final fingerprint and the verified result.
  - `request.evidence` is a bounded pack of at most 24 KB, built by the host from the verified replay and that seat's own frozen notes.
  - `request.citations` lists the pack's reference IDs (≤ 160).
- **Refusals:** `memory`, `records`, `history`, `conversation`, `tools`, `instructions` and `system` are refused at the pack's top level, exactly as for decisions. An unadmitted participant is refused with 403.
- **Output:** one model request with a strict schema.
  - The fields are `strategy`, `outcome`, `decisive_moments[{ref, note}]`, `worked`/`failed`/`expectation_gaps[{claim, refs}]`, `changes[{change, assumption, refs}]`, `axioms[{claim, when, action, refs}]` and `uncertainties[]`.
  - Every `ref` is an **enum of that pack's own citations**.
- **Receipt:** `hapa.game-review-receipt/v1` with the same identity, hashes and usage fields, and `match_authority: 'none'`. The journal records event `game_review`.
- **Authority:** none over any match. It reads only the supplied pack. No retries.

## 3. Admission and status

- An optional `participants` list in the private config admits competition identities separately from Avatars, for example `["versus-competitor"]`.
- `game-status` lists the participants and an `operations` map: the decision schemas offered, deadline and token limits, the review operation and its limits, and policy hashes. Versus reads only this map to negotiate.

## 4. One Second Brain summary per game — `game-summary` and `sync` (Dec 6)

Added after the Dec 6 `spool_full` outage, at Calder's choice ("Summary per game"). Harness `61a53e5`.

- **Raw game events stay with the owner:** the Harness journals decision, review and chat events locally and no longer queues them for Second Brain.
- **The summary:** after each game, `finalizeMatch` (`src/hapa/competition/summary.js`) sends one `hapa.game-summary-request/1`. It holds:
  - the game revision, run and match IDs;
  - seed, profile and Tick limit;
  - both seats (participant ID, or `null` for the stock bot);
  - the result (`A`, `B`, `draw` or `unfinished`, with reason and Tick);
  - the replay (verified flag, final fingerprint, replay hash).
- **The owner's part:** it adds its own counts for that match and queues one event in its capture namespace (`game:hapa-versus` on Silicon Nexus).
- **Delivery:** Versus then calls `sync` (one event per call, up to three) and journals `summary_settled`:
  - `delivered`: the event reached Second Brain;
  - `recorded`: queued, but not yet delivered;
  - `not-recorded`: refused, for example because no binding is configured;
  - `unavailable`: the owner has no `game-summary` operation;
  - `not-applicable`: no Harness seat played.
- **Never a condition of play:** a failure is journaled and the run goes on. A game between two heuristic seats sends nothing.
- **Nexus browser games are left out** (Calder, Dec 6: "Leave them out"): `tools/hapa/nexus-host.mjs` sends no summary. Their raw events stay local like every game event.

## Qualification the owner would run

1. **Fixture tests in the Harness:**
   - the v2 strict schema, receipt identity, and v1 still unchanged;
   - review citations constrained to the pack, with a review whose reference is not in the pack refused as `invalid_output`;
   - evidence hash mismatch → 409, memory in the pack → 403, unadmitted participant → 403;
   - duplicate `review_id` → 409, deadline and cancellation.
2. `npm test` in the Harness, then its `BUILD_STATE.md` and Overwatch project `hapa-app-hapa-harness` updated by its own workflow.
3. **Live:** start the Versus supervisor root (`~/.hapa-harness-versus`, port 61290) with the existing private config plus `participants` and the optional token limits. The model stays `qwen/qwen3.8-27b` through loopback LM Studio, with no new model, download or paid provider.

The Versus side is ready for this: the CLI, API and viewer, with focused tests against a labelled in-process fixture owner that implements exactly this contract (`src/hapa/competition/fixture-harness.js`). A prepared Harness patch exists locally but was **not applied**: changing the Harness repository needs CJ's go-ahead.
