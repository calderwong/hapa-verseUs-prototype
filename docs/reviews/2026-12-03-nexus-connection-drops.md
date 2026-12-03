# Nexus connection warnings: diagnosis and repair

December 3, 2026 · Codex /root · user reported repetitive lost/restored warnings during an active public Pages game against Silicon Nexus Red.

## Observed and reproduced

Source baseline: `6e01b1f`. Read-only inspection found the host and its same cloudflared child running continuously for over 39 hours, host epoch 7, one active game, owner ready. Existing host logs contained no restart near the report. This does not exclude individual network failures: the old browser reader discarded request exceptions, and tunnel stderr was mostly discarded.

The active public browser showed the reported reconnect toast. Its console also contained telemetry calls to `_renderMatchBar` before a session existed. Extension-generated warnings were separate and are not attributed to the game.

A deterministic timing defect generates false connection warnings without any HTTP failure: the browser asks the host to hold a quiet events request for 20 seconds, but the host heartbeat classifies 15 seconds since request arrival as disconnected. That classification itself wakes the poll; the next request immediately restores the state. It can repeat while a player is thinking. The regression fixture exercises quiet polling against the legacy 15-second threshold with transit margin.

Two adjacent lifecycle defects: subscriptions started the event loop before `match.get` created/read the match (empty-response polling and historical event replay); cancellation of the host's wait removed its timer/listener without settling the awaiting promise. The waiter now follows response close and resolves every exit, consistent with Node HTTP response lifecycle semantics: https://nodejs.org/api/http.html#event-close_2 .

## Delivered source

- Browser polls wait 10 seconds, with a 20-second request deadline, retaining one reader and bounded backoff. This is compatible with the already-running old host. Reader startup follows the initial snapshot cursor; closing aborts the current request and wakes/cancels a retry. Mutation requests are never automatically replayed.
- Telemetry rendering waits until a session and online match exist.
- In-match **Details → Connection diagnostics** exposes Refresh and Copy, HTTP status, durations, timeout/network/invalid-response distinctions, host versus browser state changes, restart/cursor changes, and cumulative counters. Host-reported connection changes now also update the opponent chip.
- Host source extends idle detection beyond the maximum held poll, counts finished replies as activity, settles aborted polls, validates cursors/waits, and records sanitized transport/tunnel categories in its existing live status snapshot.

No credentials, authorization headers, endpoint addresses, visitor identifiers, game commands, or model prompts enter the new diagnostics. Browser evidence is volatile until explicitly copied. There is no telemetry upload or background diagnostic job.

## Bounds, execution and rollback

One existing Nexus host and one existing tunnel remain the owners. No service or tunnel restart was performed for this repair, and no live reservation, Ready, leave, model request or policy change was made. The user browser was inspected without reload or gameplay interaction. The host-side changes require a later controlled restart through its existing owner after the active match is safe; the public browser changes take effect on refresh/resume.

New diagnostic rings retain 64 entries each, with fixed fields and bounded strings; actual reports remain below 32 KiB in the regression check. Host `live.json` reuses its existing atomic snapshot path and heartbeat (budget 64 KiB including temporary write); browser diagnostics stay in memory. No media copies, database, watcher, additional polling channel or persistent log stream is added. Source rollback is the parent Git revision; existing durable game records stay untouched.

Verification: eight initial targeted regressions passed, then the repository integrated check passed (293 tests, bot smoke, peer-agreed match, production build). A ninth focused regression added timeout versus malformed-response coverage and all nine focused tests passed. The final host stderr categorization passed syntax validation. The HTTP fixture owns one ephemeral loopback listener, closes its connections, and checks waiter cleanup; no model or public tunnel is used. Broad checks are not repeated for the final diagnostic-only addition.

## Deployment boundary and next action

Pages publication is intended as the immediate compatibility repair. Verify its workflow and built page. An already-open visitor tab continues its old code until refreshed. To preserve an active game, refresh in the same tab and choose **Resume my Silicon Nexus game**; do not start a new reservation. Human confirmation that the repeated warnings stopped is separate from the regression proof.

The running host remains the old loaded code until a safe owner-managed replacement. Its new local transport snapshot is therefore **prepared, not live**, while the newly loaded browser report can diagnose request failures against either host version. If failures persist after refreshing, capture Details → Connection diagnostics after a warning; HTTP failures, timeouts, and host-originated transitions now remain distinguishable.

## Published and verified in the existing game

The initial no-reload observation above was superseded by explicit user authorization: “Refresh and resume my game to verify the fix.” Pages workflows for `21833c2` and `f30acd1` completed successfully. The existing public Chrome tab was refreshed, showed build `f30acd1`, and resumed its saved Silicon Nexus game. No new reservation or move was submitted. Tick 1, Orders A 0 / B 4, and Red's one model decision were retained; the Details dialog was closed afterward to leave the game playable.

The final resume fix removes a client-only 15-minute saved-session cutoff: the host remains responsible for deciding whether a saved credential is valid. All ten focused regressions passed after this change.

Live browser diagnostics from 2026-12-03 22:22:50–22:23:42 UTC (14:22:50–14:23:42 Pacific) showed:

- Initial `match.get`: HTTP 200, 186 ms.
- Five consecutive quiet event polls: HTTP 200, 10,284 / 10,200 / 10,180 / 10,140 / 10,160 ms.
- No failed polls or host/browser connection transitions; final connection state `connected`.
- Event cursor remained 106 throughout, with zero returned events, demonstrating that the old host did not generate recurring idle-disconnect events during this quiet sample.

This approximately 52-second live sample verifies the browser compatibility repair against the still-running host. It does not promise that future network failures cannot occur; the new in-match diagnostics preserve evidence if one does. No host or tunnel restart was needed or performed. Host-side safeguards remain committed but not loaded, pending a safe owner-managed restart after the active game.
