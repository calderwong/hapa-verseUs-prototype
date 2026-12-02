# Implementation response: Pages demo, bundled Red, Echo music and Nexus agents

Date: December 1, 2026 · coding agent (Claude Code)

Answers: the [browser-demo assignment](2026-12-01-browser-demo-implementation-assignment.md) and the [requirements](../requirements/2026-12-01-browser-demo-and-nexus-agents.md), published at `1ebaccd`.

## Summary

| Outcome | Status |
| --- | --- |
| 1. Public GitHub Pages demo | **Delivered and verified on the real URL.** https://calderwong.github.io/hapa-verseUs-prototype/ is linked from the README, the [player guide](../player/browser-demo.md) and the repository homepage. |
| 2. Actual Red, bundled, with the heuristic | **Delivered.** The exact owner renderer is bundled. Red renders, animates and reacts with Harbor, Mesh Avatar, Builder and Nexus all off. |
| 3. Browser ↔ Silicon Nexus local agents | **Implemented. One complete real game observed, and recovery exercised. The separate-network external browser is not yet observed.** In a 51-Tick game the admitted local agent made 17 model-produced decisions, all accepted, with no fallbacks. The browser reached the host over its public HTTPS tunnel, but from this same Mac. |
| 4. Three Echo Album songs, bundled | **Delivered.** The songs play on the public URL from beneath the Pages path. Audible playback still needs a human ear. |
| Human acceptance | **Not claimed.** Calder's Done is separate. |

## Reconciliation

- **Starting point:** local `main` held 8 unpublished commits (`5fdc692`…`be915a1`: role fences, optional memory, coaching, post-match). Remote `main` held the EMBER work and the assignment (`1ebaccd`).
- **Merge:** they merged cleanly as `d2f69ce`, a merge commit with no rebase or reset. Baseline `npm run check` on the merge: 276/276.
- **Pushed:** both lines of work are now on GitHub `main`.
- **Reuse:** the existing game, rules, heuristic, replay, Soundtrack/MusicDeck/MusicSignal, Harbor's RedPlayer, the competition `CompetitionAgent`/`HarnessClient`, and the page's existing online seat.
- **No second engine:** no second rules engine, framework or Electron change.

## Source and release revisions

| What | Revision |
| --- | --- |
| Static demo | `9805fc8`, Pages workflow fixes `7b19ee5` and `006d606`, docs `c19cc8b` |
| Nexus | `d0ff9f6`, `79e0708`, plus this publication's commit |
| First verified deployment | Build `006d606…` (shown at the bottom of the lobby) |
| Later deployments | Each push to `main` that touches the game redeploys. The lobby shows the deployed revision. |
| Rollback | Re-run an earlier successful `Pages demo` workflow run |

## What ships, with exact identities

**Red (RED-01/02).**
- **Package:** `red-reaper`, package `red-pose-art@2026-11-02.1`, renderer `red-pose-art-speech-v2-idle-v2`, owner `hapa-mesh-avatar`. Pinned through Harbor's `docs/current-red-binding.json`.
- **Renderer code:** Harbor's `puppet/red-player.mjs` and the core modules it imports, plus the 12 Mesh Avatar renderer modules. All are copied byte-for-byte; each SHA-256 is verified against the owner's lock at export.
- **Pose art (`red-pose-art@2026-11-02.1+web-q92`):** the 54 assets total 73.2 MB in the original and 12.5 MiB here.
  - **Images:** 1122×1402 PNGs re-encoded as WebP at quality 92, at the package's contractual `.png` paths (the owner contract names those paths; browsers decode by content). Mean pixel difference is 0.6/255.
  - **JSON:** unchanged, with two exceptions. Owner-root image URLs are made page-relative. Local machine paths in a provenance field the renderer never reads are reduced to file names.
- **Lineage:** each asset records its source path, bytes and SHA-256 in [`demo-media/red/v1/avatar-package.json`](../../demo-media/red/v1/avatar-package.json) and [`demo-media/MANIFEST.json`](../../demo-media/MANIFEST.json).
- **Renderer adapter:** [`src/hapa/demo/bundled-red.js`](../../src/hapa/demo/bundled-red.js) repeats `RedPlayer.load` with the bundled mount. An import map sends the owner's absolute module imports beneath the base path.

**Music (MUS-01/02).** The three recordings are copied byte-for-byte (13.1 MiB):

| Title | Album / track | Song Registry recording | Card | Credits (as recorded) |
| --- | --- | --- | --- | --- |
| Red | Dear Papa / Echo Album, 10 | `b7ad6369-3021-4846-9dd3-686b38ca7d47` | `dear-papa-song-red` | Author Calder; recorded authors Calder, Waldercong, DeadpanDecoders95; Suno chirp-fenix v5.5 |
| Blue | Dear Papa / Echo Album, 13 | `c87baea1-2adb-48ff-9c7e-54e4fb5a93f4` | `dear-papa-song-blue` | same |
| Green | Dear Papa / Echo Album, 15 | `15a21f6c-6fbe-4f32-81cb-62e251d04699` | `dear-papa-song-green` | same |

- **Files and lineage:** digests, codec (MP3 48 kHz, about 180 kbps), durations and lineage are in [`demo-media/music/playlist.json`](../../demo-media/music/playlist.json).
- **Terms as published:** "shared by the author, Calder, for listening in the Hapa Versus browser demo; no other licence is granted by this demo".
- **Owner rights status:** `operator_authored_hapa_creative_commons`. The owner record names no specific CC licence, and that is stated on the page.

**Engine.** [`vendor/lumina-runtime/`](../../vendor/lumina-runtime/README.md) holds 106 modules (3.3 MB), byte-identical to the private fork's commit `ba838cc`, with its MIT licence. A clean clone with an empty `vendor/lumina` builds the same site.

**Budgets.**
- **Site:** 27.9 MiB deployed, against a 100 MiB budget (Red 12.5, music 13.1).
- **Export workspace:** about 26 MiB.
- **Build:** no new dependency cache; no Electron package was built for Pages.

## Requirement status

| ID | Status and evidence |
| --- | --- |
| WEB-01 | Done. One public link; the root is the game's lobby. |
| WEB-02 | Done. The full game against Red's heuristic, including Supply, Mana, abilities, Ready, resolution and victory. One 22-Tick match ran to a rules result (Commander fell and Capital taken) on the built demo; the result sheet shows the visitor's seat; Rematch works. |
| WEB-03 | Done. A five-step guided first turn covers victory, minting, a Card's three uses, movement and Ready. It advances on the actual plan and can be skipped. How to play stays in the bar. Refused actions keep their existing "Not added: reason" notices. |
| WEB-04 | Done. A dedicated `vite.demo.config.js` sets the base path. Absolute owner strings are guarded or bypassed on the demo surface. All 90 resources loaded on the public URL are beneath `/hapa-verseUs-prototype/`. |
| WEB-05 | Done. The public build never calls Harbor, Mesh Avatar, the Music Library, Harness, Electron IPC or desktop P2P. Private coaching and the card-art lookup are off. The local app is unchanged (checked at `127.0.0.1:5199`). |
| WEB-06 | Done. The [Pages workflow](../../.github/workflows/pages.yml) uses the lockfile on pinned Node 25.2.1, checks the engine export and media manifests, builds, runs `check-demo-dist`, then deploys with least privilege and one deployment at a time. No credentials are involved. |
| WEB-07 | Done. README "Play in your browser", [player guide](../player/browser-demo.md), repository homepage, and this checkpoint. |
| WEB-08 | Partly. Chrome/Chromium (the built-in browser) is qualified on the public URL. **Safari, Firefox and Edge were not exercised.** Reduced motion is inherited from the existing Red, Soundtrack and Still controls but was not emulated in this pass. The page shows a WebGL 2 failure message. Phones are not advertised. |
| RED-01/02 | Done (above). |
| RED-03 | Done. Red renders and captions without speech. The voice is labelled "not part of the browser demo". |
| RED-04 | Done. `heuristic-bot/0.2.0` with a recorded seed per match. EMBER V2.1 stays opt-in. |
| RED-05 | Done. "Red · Heuristic bot · Runs in your browser" appears in the lobby, as a persistent chip in the match bar, and on the result sheet. |
| RED-06 | Done. Rematch disposes the old renderer (`disposed: true`, a new epoch, one opponent layer). Release fails without the required assets (`check-demo-dist`). |
| MUS-01/02/03 | Done. A bundled playlist source feeds the existing Soundtrack. The first track loads only on Sound on. On the public URL the queue was Red → Blue → Green, `red.mp3` was playing from the base path at 0:05 of 2:06, and MusicSignal measured a non-zero level. |
| MUS-04 | Done. Sound on, volume/mute/pause/next and now-playing credits all work. Music also plays in Nexus games. Separate effect sounds are unchanged. |
| MUS-05 | Done. The existing MusicSignal response and Subtle/Expressive/Off and Still controls are unchanged. |
| MUS-06 | Done. Keep and the Kept tab are hidden with no library owner; the page claims no "Available offline". |
| MUS-07 | Done. A failed track uses the existing skip; missing tracks fail `check-demo-dist`. |
| NEX-01 | Done. Host policy lives in `~/.hapa-versus-nexus/policy.json`: off by default, `offer on/off`, pause, resume, drain and stop, all persisted. It covers admitted agents, max games (1), model requests in flight (1), requests per game (160), Ticks (80), games per day (12), and per-visitor reservations per hour (3). |
| NEX-02/03 | Done. Signed offers expire after 30 s and are fetched from the host itself. Connectivity, willingness, readiness (Harness admits the participant and LM Studio reports the model as *already loaded*), compatibility (rules hash) and capacity are kept separate. Observed states: "Online — not accepting games", "Available", "Busy", "Not connected". |
| NEX-04 | Done. One active game, no queue, and atomic reservation. Observed: busy reserve → 409 `busy`; incompatible → 409; foreign origin → 403; unknown session → 404. |
| NEX-05 | Done, for a foreground service. One `nexus-host.mjs serve --tunnel` process supervises one `cloudflared` child (at most 6 restarts per hour, with backoff). The pointer is republished only on change or every 15 minutes. There are no windows and no process per poll. **Not installed as a persistent background service:** see Remaining. |
| NEX-06 | Done. The versioned protocol `hapa.versus.nexus-demo/1` has an offer, a reservation (a 256-bit token bound to one session, seat and expiry), `match.get/draft/ready/choice/leave` and long-poll events. Payloads are capped at 64 KiB, origins are allowlisted, and the host is authenticated by its pinned signing key. |
| NEX-07 | Done. The host runs the shared rules for both seats and validates every visitor plan and agent proposal. The browser replays each locked pair and checks the host's agreed hash. All 51 Ticks agreed. |
| NEX-08 | Done. Only the participant-game operations (`game-status`, `game-decision`, `game-result`) are used, on loopback. The token stays in the host process, and the binding comes from the owner's actual status. |
| NEX-09 | Done. The control scope is disclosed in the lobby, the chip and Details. **The model made 17 accepted choices** (qwen/qwen3.8-27b, median 9.4 s, maximum 17.5 s). The other 43 decisions were heuristic, each with nothing for the model to choose. |
| NEX-10 | Done. The unpublished role, memory and coaching work is merged but not exposed. Private coaching is off on the demo surface. Results for old epochs, Ticks or states are fenced. |
| NEX-11 | Done and exercised live. The host restarted at Tick 8 of the real game. The game resumed under epoch 2 by replaying the record with nothing re-sent, and continued to Tick 51. An in-flight request at a restart is looked up through Harness `game-result`; fixture tests cover this, the lost-acknowledgment case, the recovery replay and idempotent Ready. |
| NEX-12 | Done and observed. With the host stopped, the page showed "Reconnecting…", then "Agent connection lost — game paused" after the 60 s grace period. On restart the page rediscovered the new address through the signed pointer and showed "Connected" on the same match. Leaving recorded the game as unfinished, not a concession. A continuation with the local heuristic is not offered; the visitor can wait or leave. |
| TEL-01 | Done. Fallback is always on and disclosed; every fallback produces a "Heuristic fallback this turn — reason" notice. None occurred in the real game. |
| TEL-02 | Done. The avatar, the agent and its participant revision and configuration hash, the controller with its scope, and the execution location are separate fields. |
| TEL-03 | Done. Each decision records match, epoch, seat, Tick, kind, request ID and digest, producer, outcome, reason, latency and served model, as attested by the host ([evidence](evidence/2026-12-01/browser-demo/nexus-live-games.json)). |
| TEL-04 | Done. The chip shows Connected, Thinking, Waiting for you, Reconnecting or lost. Details lists counts against separate model-opportunity denominators. |
| TEL-05 | Done after a fix. The result sheet says "Result attested by the Nexus host (not peer-verified)". The observed tally first counted only decisions seen after a page reload (9 instead of 17); the tally now uses the host's record. |
| TEL-06 | Done. The public offer carries only public agent identity, availability category, coarse capacity and limits. No paths, LAN addresses, tokens or prompts are sent. The host stores visitor keys as salted hashes. |

## Observed verification

- **Static demo, built page under the base path:**
  - lobby → guided turn → Red seated and animating (bundled renderer) → three tracks queued;
  - Sound on → `red.mp3` playing, MusicSignal measuring;
  - an automated stand-in for the human seat played to a rules result on Tick 22, then Rematch;
  - no request left `/hapa-verseUs-prototype/`.
- **Public URL** (screenshot `public-url-red-seated.jpg`): the same journey, with build `006d606` in the lobby. Red rendered under GitHub's headers; music played; 90 resources, all beneath the base path. There is no automated phone test.
- **Clean build:** a fresh clone with no submodule built and passed `check-demo-dist`. The CI build passed and deployed.
- **Nexus live game** (`lobby-nexus-available.jpg`, `nexus-game-result.jpg`, `nexus-live-games.json`):
  - the public demo build ran from the local preview with Origin allowlisting;
  - the host was reached through its public Cloudflare tunnel;
  - Harness `qwen/qwen3.8-27b` was already loaded;
  - the visitor seat was entered by the page's journey aid through the ordinary plan and Ready path; seat B was the actual agent;
  - opt-out, busy, incompatible, pause/resume, restart/resume, disconnect, stale presence and leave were all exercised.
- **Integrated gate:** `npm run check` 285/285, smoke match, two-process peer match and build: [summary](evidence/2026-12-01/browser-demo/npm-check-summary.txt).
- **Focused tests:**
  - `demo-surface`: 3 tests (bundled playlist, no owner route, export manifests);
  - `nexus-host`: 6 tests (full fixture game with replay agreement, refusals and idempotent Ready, `game-result` recovery, capacity fallback, restart recovery, signed availability classification).

## Remaining blockers and next executable actions

1. **External browser on a separate internet connection.** It has not been observed. Every Nexus game here ran from this Mac's browser, through the public tunnel but on the same network.
   - Next: Calder turns hosting on, and a second person opens the Pages URL and plays one game.
   - Host commands: `npm run nexus:host -- serve --tunnel`, then `npm run nexus:host -- offer on`. Harness must be running with the model already loaded.
2. **A stable public endpoint.** The quick tunnel (`trycloudflare.com`, no account) gets a new address on every restart. The signed pointer on ntfy.sh covers that, but neither service has an uptime commitment, and both see the connection's metadata.
   - Next, Calder's choice: a named Cloudflare Tunnel on Calder's own account, or a small relay host. Either needs an account or a cost decision I did not make. The host and browser code take the endpoint from the signed pointer, so only the tunnel line in `nexus-host.mjs` changes.
3. **Persistent supervision.** The host, the tunnel and the Versus Harness supervisor ran as foreground processes for these tests, and all are now stopped. The policy is back to `offer: false`.
   - Next: install them as one supervised service (launchd), if Calder wants always-on availability.
4. **Browser coverage.** Safari, Firefox and Edge were not exercised, and reduced motion was not emulated.
5. **Music licence.** Name the specific Creative Commons licence, if any, for the three recordings. The page currently grants nothing beyond listening in the demo.
6. **No local-heuristic continuation** of a lost Nexus game (NEX-12 option 3). The visitor can resume or leave.
7. **Human checks:** audible playback, visual acceptance of the Red rendition, and Calder's Done.
