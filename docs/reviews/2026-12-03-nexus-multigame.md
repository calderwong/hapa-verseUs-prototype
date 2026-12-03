# Simultaneous Nexus games, queued decisions and player latency

December 3, 2026 · Codex /root. Calder requested queued model decisions, simultaneous games visible to all players, removal of the 12-games/day cap, and player-facing response latency. This supersedes the earlier one-game/default daily admission policy.

Implementation target: eight simultaneous games share one FIFO model worker. This is an admission setting, not a benchmark claim. One pending decision per game; at most eight queue entries; maximum queue wait ten minutes. The existing model deadlines (60 s planning, 30 s response) start at dispatch, separately from queue time. Busy capacity waits instead of falling back; explicit queue expiry, cancellation and owner failures remain attributed. No paid fallback, model loading or other workloads are changed.

The fixed public header shows anonymous active games, Tick, queue position and model activity to lobby, stock-bot and Nexus players. Their own last response shows queue and model-service durations; Details and the public activity panel show last/median/p95 over at most 32 model-request receipts. Missing historic components stay unknown. Service duration includes the Harness round trip and any bounded result lookup, not GPU-only inference. Existing events carry private per-game timings; signed offers expose only the fixed public activity projection. No credentials, visitor identities, moves or prompts enter that projection.

## Recovery and bounds

Source rollback is the pre-change Git revision ae12338. Runtime policy/session rollback must be captured once before replacement. Queued work is saved before waiting; request identity is saved before dispatch. A queued decision resumes with its original wait age and packet, while an already-dispatched decision is looked up by its original request identity and never automatically sent again. Each active match preserves its existing accepted plans/history. The heartbeat persists observed browser presence separately from last move time. Recently connected games survive a restart even when their last move is old; unresumed expired records cannot repeatedly reclaim slots after later restarts. A restarted host holds eligible resumable seats for up to 15 minutes. Resuming remains credential-bound.

No media copies or new database. Existing session records retain their 128 MiB admission budget, including the existing lack of a strict per-write global quota (not claimed repaired here). The queue holds at most eight existing match packets in memory; projected public status is at most eight fixed-field rows; latency derives from the last 32 retained decision receipts without copying history. Existing browser diagnostic rings stay at 64 entries. Source staging under the task workspace is below 2 MiB; test logs below 2 MiB. One coherent pre-replacement state backup, capped at 16 MiB, is retained locally for this small game owner; no backup of media/weights. No cleanup of historical records is authorized.

Process graph remains one existing host → one cloudflared child, no GUI launch. Host replacement must verify the old host and child exit before starting one replacement through a supervised handle. The browser uses one non-overlapping activity read per 10 s while visible, coalesced with lobby status checks; one 1 s display timer calculates elapsed wait without model/network calls. Pagehide disposes it. Existing tunnel retry limits remain six/hour. Per-game event polling and bounded backoff remain unchanged.

## Qualification and deployment

Focused queue/match/transport tests passed (23). The integrated `npm run check` passed, including the rules suite, bot smoke, peer-agreed match and production build. Public demo build and asset-closure check passed (27.9 MiB, 75 approved media files). The actual preview header and activity panel were visually checked. Public deployment and the actual simultaneous browser/host journey are recorded below. Do not equate a fixture model with local-model evidence. Running-host replacement and policy migration are separate from source publication.


## Live delivery evidence

Feature commit `0453b7c` deployed successfully in Pages run `47220589606`. One controlled host replacement stopped old host PID 22070 and its tunnel PID 22134, verified all 11 files in one private rollback generation, retained the existing key and game records, and set eight game slots with the daily policy key removed. The local owner was ready with `qwen/qwen3.8-27b`. The existing public game automatically reconnected and was then refreshed/resumed with the standing user authorization; Tick 1 and Orders A 0 / B 4 remained intact. No moves were submitted in the user's game.

A bounded real-model check started two additional games concurrently, then observed one running decision and one queued decision alongside the user's existing game. Both decisions were admitted as model-produced, one request each, zero fallbacks:

| Verification game | Queue wait | Model service | Total response |
| --- | ---: | ---: | ---: |
| First | 1 ms | 5,668 ms | 5,681 ms |
| Second | 5,665 ms | 5,531 ms | 11,211 ms |

The public Chrome page displayed **3/8 games · 1 queued**, then all three anonymous rows with their measured response totals. The original game's earlier 5.8 s total remained visible with queue/model breakdown explicitly unknown. The activity panel was closed to leave the board playable. Test games use a two-minute maximum display hold and then leave as unfinished; they never commit a human move. These measurements prove FIFO service for two concurrent real requests, not eight-game throughput or a maximum-hardware-capacity benchmark.

After qualification, a narrow recovery follow-up persists actual browser presence so long thinking periods do not make an active game ineligible at restart; historical expired active records retain the original 15-minute exclusion. This is source/host lifecycle only; the already-qualified browser behavior is unchanged. Final source/restart receipt and cleanup outcome are appended below.


## Final operating state

The recovery follow-up is committed at `984270a` and loaded in the existing host service (epoch 9). The same verified pre-change rollback generation was retained. Presence readback showed `lastSeenAt` persisted independently of the last move; the public page returned to **Connected**, **1/8 games**, **0 queued**, Tick 1 and Orders A 0 / B 4. The two verification games exited as unfinished, with no user-game mutation. The runtime policy has `maxGames: 8`, `maxModelInFlight: 1`, and no `gamesPerDay` key.

Qualification: 302/302 integrated tests passed; bot and peer smoke and production build passed. The focused host/queue tests passed again after retained response-packet recovery was tightened. The final presence-only host change passed syntax and diff checks and actual restart/resume plus persisted-presence readback; unrelated browser/game checks were reused. Browser build `0453b7c` remains the current Pages artifact because the follow-up changes only host source and documentation.

No performance claim beyond the measured two-request FIFO sample is made. Eight is the configured game admission limit; inference remains serial. The documented Overwatch checkout `~/Desktop/hapa-overwatch-kanban` was unavailable, so no board update is claimed. Human acceptance remains Calder's.
