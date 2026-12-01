# Hapa Versus: browser demo and Silicon Nexus opponents

User-selected delivery scope and implementation requirements · December 1, 2026

**Implementation entry point:** [Browser demo assignment](../reviews/2026-12-01-browser-demo-implementation-assignment.md). Calder requested these requirements be added to GitHub for Claude 5.5 to implement. The four product outcomes are the selected scope; explicitly proposed budgets, timings and architecture choices are engineering defaults to qualify, not measurements or extra approval gates.

## Intended result and review boundary

A visitor follows a link from the repository documentation, learns the core game, and plays a complete Hapa Versus match in a browser. Red is visibly present and plays through the bundled heuristic controller. Three selected Hapa Echo album recordings provide music. When Calder's Silicon Nexus explicitly offers an eligible local agent, the visitor can instead play that agent and see who actually produced its decisions.

This document delivers the requested review and requirements. It does not claim a deployed demo, bundled media, an available Nexus host, or a live remote match.

The GitHub baseline is [`80dc5cda2ad017c3f04451981654ddfa56f8181c`](https://github.com/calderwong/hapa-verseUs-prototype/tree/80dc5cda2ad017c3f04451981654ddfa56f8181c). Review covered repository metadata, the complete file inventory, README and AGENTS, integration/review handoffs, build configuration, avatar/music adapters, browser online gating, the native network runtime, and model decision/Harness contracts. This was source review; no fresh build, game playtest, inference, deployment, or service launch was performed. Existing reports are credited as reports, not independently rerun evidence.

The existing local checkout was clean at `be915a177c405010ee8a624a6cf161f26083699a`, eight commits ahead of its locally recorded `origin/main`. That is not a comparison against today's GitHub main. Its additional role fences, optional role memory, coaching and post-match work must be reconciled before implementation; do not overwrite it or treat it as already published. The remote branch inventory also contains separate EMBER and Loom work. Preserve that work and current gameplay semantics.

## Review findings

| Finding | Existing foundation | Gap that matters to this request |
| --- | --- | --- |
| Browser game is a viable starting point | Vite builds browser entries; headless deterministic rules, heuristic bot, replay machinery and Luminati presentation already exist. | GitHub reported `has_pages: false`; no Pages workflow or project-path `base` is present. A localhost preview does not prove a Pages deployment. |
| Red is integrated, but service-dependent | `red-reaper`, package `red-pose-art` revision `2026-11-02.1`; seated avatar, captions, renderer lifecycle and reduced-motion controls. | `avatar-opponent.js` imports `/puppet/red-player.mjs` dynamically from Harbor and asks `/capabilities`, `/v1/performer` and voice routes. The Red branch even requires the `utterance` capability before rendering. Static presence must be separated from live speech. |
| Music is implemented, but not bundled | Soundtrack queue, transport, actual-playback signals, music-responsive scenery, attribution and owner-backed Keep. | Audio and playlists come through `/music/cj/*` and `/music/red/*`. Those proxy routes do not exist on Pages. A static playlist adapter is needed; public media files are absent from the reviewed tree. |
| Remote play is currently a desktop path | Native Hypercore/Hyperswarm runtime, seat authority and recovery work. | `online.js` explicitly limits online play to `window.hapaDesktop`; the runtime imports Node filesystem/native networking. Publishing the renderer does not make this transport work in a browser. |
| Local model decisions are already possible | `ModelDecider`, legality checks, state/epoch/request fences, bounded deadlines, recorded fallback; Harness participant-game operations. | No reviewed public browser-to-Nexus admission service. Reachability, host willingness, model readiness and a reserved slot must be distinguished. |
| Existing model play is hybrid | The model selects from legal destination shortlists and counter/pass choices; the heuristic supplies other behavior and fallback. | A generic “AI” badge would conceal the actual control split. Agent identity, avatar identity, execution location and decision producer need separate fields and UI. |
| CI has an additional dependency | Luminati fork is pinned at submodule `ba838cca09ba43afceda0452b63d28df4cbf7f72`. | `.gitmodules` points to the private `calderwong/lumina-hapa` fork. A clean Pages build needs explicitly configured read access or a distributable pinned runtime export. |

The current Mesh Avatar package descriptor lists 54 asset entries totaling **73,220,882 bytes**, or **71,670,122 bytes** when identical SHA-256 payloads are counted once. This is descriptor arithmetic, not a verified transfer size or measured GPU footprint, and excludes renderer dependencies. The current renderer is a **2D mesh over pose art**, not a new 3D rig. Preserve that actual Red presentation.

## 1. GitHub Pages demo

### Required behavior

- **WEB-01 — One public play link.** Publish the production build at the Pages deployment URL, expected to be `https://calderwong.github.io/hapa-verseUs-prototype/` unless configured otherwise. Make the root a demo landing page or redirect to the playable entry. A fresh visitor needs no account, repository clone, extension, Node installation or desktop download.
- **WEB-02 — Complete playable game.** Default to human versus Red's heuristic controller using the existing supported gameplay/profile. Preserve Supply, Mana, Card abilities, planning/Ready, resolution, victory and rematch. Tutorial guidance must use the actual game; a canned animation or a shortened sample is not fulfillment.
- **WEB-03 — Teach the first turn.** Explain the two victory conditions, territory minting, the three mutually exclusive uses of a card, movement and Ready with a short dismissible guided first turn. Highlight legal selections and explain rejected actions. Keep a concise How to play panel available during a match. Avoid requiring visitors to read developer documentation.
- **WEB-04 — Production path correctness.** Add a dedicated demo build mode with the repository base path. Resolve static imports, dynamic imports, frames, avatar resources, fonts, images and songs through that base. Audit absolute strings such as `/puppet`, `/v1`, `/music` and `/mesh`; Vite's base setting alone cannot rewrite every runtime string.
- **WEB-05 — Separate capabilities by surface.** Reuse the game and presentation code with browser-demo adapters. The public build must not attempt local owner endpoints, Electron IPC, desktop P2P, authoring tools or competition administration. Unavailable features need a concise explanation where relevant, rather than failing controls. Existing desktop behavior remains supported.
- **WEB-06 — Reproducible release.** Add a Pages Actions workflow using the lockfile, pinned engine/runtime and allowlisted asset manifest. Build and validate before deployment; use least-privilege deployment permissions and one deployment at a time. Keep a recorded build revision and a rollback target. Private dependency credentials remain in build infrastructure and never in the site, source maps or logs.
- **WEB-07 — Documentation.** Put **Play in your browser** near the top of README, add it to the player guide and repository homepage, and document controls, supported browsers, bundled credits, the two opponent modes, and Nexus-unavailable behavior. Update the integration index/checkpoint with the new browser capability. Link the real verified deployment URL, not an untested placeholder.
- **WEB-08 — Browser usability.** Qualify current desktop Chrome/Edge, Firefox and Safari. Provide keyboard-operable menus and named controls, readable status that does not depend on color, reduced motion, and a useful WebGL failure message. Do not advertise phone support until touch equivalents for right-click, card drag and camera control work end to end. Initial target: laptop/desktop browsers.

### Acceptance

From an external computer with no Hapa services or saved browser state, follow README → demo → Start. Learn and complete a real game against Red, see a truthful result and start another game. Verify direct navigation/reload at the repository subpath, asset loading, keyboard controls and audio activation in the supported browsers. With Nexus unavailable, the complete heuristic game, Red and bundled soundtrack must still work.

The proposed initial performance targets are a usable start screen within 5 seconds and a playable board with visible Red within 15 seconds on a recorded 20 Mbps / 80 ms test connection; target at least 30 fps on a declared representative laptop. These are proposed budgets to qualify, not measured current performance. Background-load nonessential expressions and later music without blocking play.

## 2. Bundled Red and heuristic opponent

- **RED-01 — Exact identity and presentation.** Export the existing Red renderer and the resources needed for idle, blink, supported expressions and gestures. Pin avatar ID, package ID/revision, renderer revision, source references, file lengths and hashes. Preserve seating, proportions and supported motion. A static portrait or an empty-chair fallback is not successful Red delivery.
- **RED-02 — Self-contained rendition.** All required runtime modules and media ship in the Pages artifact. Package resolution must work beneath the project base path without Harbor, Mesh Avatar, Builder or Nexus running. Add an explicit bundled-renderer adapter rather than fabricating live owner capabilities.
- **RED-03 — Presence independent of generation.** Rendering and captions must work with speech generation absent. Keep deterministic reactions to actual game events. If recorded lines are included, identify them as recorded; live chat/TTS is a separately negotiated capability, not a launch dependency. Do not promise a speaking or reasoning agent merely because Red animates.
- **RED-04 — Reuse legal heuristic play.** Use the existing supported heuristic and rules validator, with an explicit controller revision and deterministic seed. It must handle planning, required choices, response windows, match end and rematch. No hidden state or presentation-timed changes to rules. Keep experimental EMBER V2.1 opt-in; its reviewed failed guardrail is not a reason to promote it as the demo default.
- **RED-05 — Default identity disclosure.** In lobby, match header and result: **“Red · Heuristic bot · Runs in your browser.”** A short explanation says it uses programmed tactical rules and requires no connection to Calder's agents. “Who is playing” separately shows the avatar package and move controller.
- **RED-06 — Failure isolation.** A failed optional animation or audio load may degrade visibly while gameplay continues. A missing required Red asset fails release acceptance even if the game itself runs. Reset/rematch releases prior renderers, listeners and audio; old callbacks cannot attach another opponent.

### Acceptance

In a clean browser, block all non-Pages application services. Red must appear, animate and react while a human completes a game against the heuristic. Inspect requests for owner-service leakage and play a rematch for lifecycle correctness. Check the delivered rendition visually against the source Red presentation. Confirm the UI never labels this mode as a Nexus agent.

## 3. Silicon Nexus availability, local agents and truthful telemetry

### Architecture

GitHub Pages serves static HTML/JS/assets; it cannot run the host admission or model service. Use a small public HTTPS/WSS rendezvous/relay with an **outbound authenticated connector from Silicon Nexus**. Reuse an existing suitable operated Hapa endpoint if one is available and supports this boundary. Selecting a provider/endpoint is an implementation dependency; none was verified in this review.

```mermaid
flowchart LR
    P[GitHub Pages assets] --> B[Visitor browser]
    B --> H[Bundled heuristic + Red + songs]
    B <-->|HTTPS / WSS| R[Public demo rendezvous / relay]
    N[Nexus demo host connector] -->|Outbound authenticated connection| R
    N --> G[Shared rules and authoritative match session]
    G --> A[Hapa Harness participant-game adapter]
    A --> L[Admitted local agent and loaded local model]
```

This is the recommended deployment design, not a claim that a relay already exists. A full browser port of the desktop native P2P stack is not required for this milestone. Keep its existing contracts and do not silently change archived `hv1` or desktop result semantics.

### Host readiness and willingness

- **NEX-01 — Explicit host policy.** Add a host-owned “Offer demo games” control, off by default, with admitted agent IDs, supported rules/profile versions, maximum concurrent games, compute/token/time budgets, optional availability windows, pause/drain and stop. Keep policy on Nexus, outside the public client. Public visitors cannot enable hosting, select arbitrary providers, load models or resume paused work.
- **NEX-02 — Truthful state machine.** Report independent host connectivity, policy willingness, agent readiness, capacity and compatibility. Display actionable states: Checking/Unknown, Not connected, Online—Not accepting games, Starting/Not ready, Busy, Available, Draining, or Error. Unanswered checks and stale heartbeats mean unknown/unavailable for admission; they are not proof the computer is powered off.
- **NEX-03 — Fresh lease, not a green ping.** Propose a 10-second host heartbeat and a 30-second presence expiry, using relay receipt time and a host epoch to fence older connections. Admission requires a fresh authenticated host lease, enabled policy, an admitted ready agent/model, compatible game build, and an atomically reserved capacity slot. Re-check these at reservation; a public availability response is not a promise of a seat.
- **NEX-04 — Bounded admission.** Initial proposed limit: one active demo game and one model request in flight on Nexus, no waiting queue; Busy offers the heuristic immediately. Per-session, per-visitor and aggregate request limits prevent anonymous traffic from exhausting compute. Reserve capacity before starting inference. Model timeouts and unknown outcomes retain reservations until resolved; transport timeout alone does not prove backend work stopped.
- **NEX-05 — Intentional service lifecycle.** Use one existing managed/supervised connector service and stable identity. Heartbeats, match requests and retries reuse it; they never open Terminal/browser windows or launch a worker per poll. Persist pause and stop across restarts. Reconnect with bounded backoff and stop limits; stale advertised availability expires while disconnected. This requirements review authorizes no service activation.

### Actual remote games

- **NEX-06 — Browser session protocol.** Introduce versioned operations for public status, reservation, match start, human plan submission, authoritative state/events, resume, leave and cancellation. Bind each session capability to one match, visitor seat, host epoch and expiry. Authenticate the host independently of anonymous player sessions. Use HTTPS/WSS, strict payload bounds and origin checks; CORS is not authentication.
- **NEX-07 — Game authority stays with the game.** Nexus hosts the remote session using the shared headless rules; validate every submitted human plan, derive the permitted agent view on the host, validate every model proposal and commit the accepted result once. The visitor cannot submit an invented board snapshot or arbitrary model prompt as authority. Preserve one controller authority per seat, state hashes, Tick/phase fencing and replay determinism. Browser rendering may follow or locally verify the authoritative record.
- **NEX-08 — Attach through Harness.** Reuse the authenticated participant-game operations and negotiate supported schemas/limits from actual capabilities. The reviewed Harness supports v1/v2/v3 decisions, separate game review, and durable `game-result` recovery. Keep provider credentials and private configuration on Nexus. Only admitted agent identities may play; a changed agent/profile requires a new binding. Do not expose general Harness, shell, filesystem, authoring or memory APIs through the relay.
- **NEX-09 — Name the control scope honestly.** The initial live controller may reuse the existing model-assisted decision scope, but must disclose that it chooses legal movement/counter options while heuristic code handles remaining tactics. It must actually invoke an admitted local agent and record accepted decisions. Merely running the heuristic on Nexus does not meet “play my local agents.” Broader agent control can be added through versioned legal-command contracts without weakening validation.
- **NEX-10 — Preserve agent boundaries.** Reconcile the unpublished role/memory work before attaching; do not create a second conflicting controller. Public demo access does not enable private coaching, arbitrary memories, tools, automatic learning or publication. If later enabled, each is a separately scoped capability with its own truthful label. A result arriving for an old match/epoch/phase is rejected even after reconnect.
- **NEX-11 — Durable match and request recovery.** Retain accepted plans/events, last committed state, controller binding, request IDs and their complete input digests, consumed budget, reservations and resume cursor across host/browser interruption. Use Harness `game-result` for ambiguous acknowledgments instead of rerunning inference. Reconcile accepted receipts once. A client reconnect resumes the same match or receives an explicit terminal/unavailable outcome; it never creates a second game silently.
- **NEX-12 — Defined disconnect outcome.** Default live matches pause on sustained loss and offer retry/resume, leave as unfinished, or an explicit continuation with the local heuristic. Proposed reconnect grace: 60 seconds, then user choice. A local continuation starts from the last acknowledged snapshot in a clearly marked continuation record; the original live match remains interrupted. Closing a tab is not automatically a concession. Tick/time limits are unfinished unless the rules actually declare a draw.

### UI and telemetry

| Situation | Required visible wording/meaning |
| --- | --- |
| Bundled controller | **Red · Heuristic bot · In your browser** |
| Eligible live offer | **Play [agent] · Hosted on Silicon Nexus**; include that it is model-assisted when using the current controller |
| Joined live game | **[Agent] · Local agent on Calder's Silicon Nexus** with Connected/Thinking/Waiting status |
| Mixed control | **Model-assisted**; explain which choices the agent makes and which remain heuristic |
| A timed-out/invalid agent choice | **Heuristic fallback this turn — [reason]**, if fallback was enabled for this session |
| Sustained disconnection | **Agent connection lost — game paused**, with explicit recovery/continuation choices |
| Status unavailable | **Nexus status unavailable**; keep the heuristic Start action usable |

- **TEL-01 — No silent switch.** Before live play, state whether per-decision heuristic fallback is enabled; default recommendation is enabled with persistent disclosure to keep turns moving. Every fallback receives a visible event and attribution. Sustained disconnection follows NEX-12, not an invisible permanent switch. An agent reconnect never silently retakes a locally continued game.
- **TEL-02 — Separate four identities.** Store avatar ID/package revision; agent ID/instance/profile revision; controller kind/revision/scope; execution location (`browser` or the authenticated Nexus host). Appearance is not evidence of a decision producer.
- **TEL-03 — Per-decision receipts.** Record match/epoch/seat/Tick/phase, request and input/state hashes, controller binding, actual producer (`model`, `heuristic`, `heuristic-fallback`, `rule-forced`), outcome/reason, elapsed time and accepted-result reference. Capture authoritative producer evidence on the host; a client-supplied label cannot establish model execution. The public relay is not the model producer.
- **TEL-04 — Explain in layers.** Keep the current opponent mode and fallback visible in the ordinary HUD. Put agent/model revision, latency, heartbeat age, model decisions versus heuristic/fallback/forced counts and reasons in Details. Denominators must distinguish model opportunities from all game actions; zero model opportunities is not “0% successful AI.”
- **TEL-05 — Honest result.** End with opponent/controller history and actual decision counts, with explicit won/lost/drawn/unfinished status. Keep demo and mixed-controller results out of human competitive standings. A rules-replay verification, a host-attested result and a two-peer-verified match are different claims; do not label the proposed remote browser session peer-verified unless it implements that proof.
- **TEL-06 — Minimal public information.** Expose only public agent identity, availability category, coarse capacity and necessary match receipts. Do not send machine paths, LAN addresses, bearer credentials, private prompts, memory or host resource detail to visitors. Record a bounded retention policy; aggregate availability does not require publishing match conversations.

### Proposed versioned contract fields

These are new contract requirements, not existing endpoint schemas:

| Record | Required fields |
| --- | --- |
| Host offer | schema, public host ID, host epoch, received/expiry time, accepting flag, reason code, free slots, supported protocol/rules/profile hashes, admitted public agent descriptors |
| Reservation | unique operation ID, match ID, visitor session/seat, selected agent binding, expiry, reserved budget/capacity, accepted fallback policy |
| Match binding | rules/content/profile hashes, seed, controller/agent/avatar revisions, authority mode, initial state hash, resume identity |
| Decision event | sequence, epoch, Tick/phase, request ID and digest, prior state hash, producer, accepted/rejected/fallback outcome, next state or event reference |

### Acceptance

First exercise the state transitions and a complete browser-to-host game with a clearly labeled fixture agent. That proves scaffolding only. Then complete at least one full game from a browser on a separate internet connection against an actual admitted Nexus agent, with accepted model-produced choices and correct attribution. Exercise host opt-out, busy reservation races, stale presence, revoked sessions, provider failure, invalid/late responses, lost acknowledgment and host restart/resume. Verify paused hosting stays paused and no duplicate model dispatch occurs. The actual local-agent milestone remains incomplete if only fixture or all-heuristic games have run.

## 4. Bundled Hapa Echo music

- **MUS-01 — Three actual album tracks.** Freeze three complete recordings from the Hapa Echo album as the initial demo playlist. Resolve exact Song Registry recording IDs and selected audio assets, rather than copying arbitrary first entries from a library. The existing Red library includes separately generated music; it is not evidence that those songs are the requested Echo selections.
- **MUS-02 — Publishable release manifest.** For each selected track, record title, album, recording/version ID, creator credits, source lineage, public redistribution terms, encoded byte digest/length, codec, duration and relative URL. Retain source and transcode provenance. Unknown creators remain unknown; Red is not relabeled as creator merely because it introduces the song. Exact track selection and distributable renditions remain release inputs to resolve.
- **MUS-03 — Self-contained playback.** Include the selected compressed audio files in the deployed artifact. Use a bundled playlist provider through the existing Soundtrack/MusicDeck interfaces. Playback cannot require the Song Registry, Suno, Spotify, Nexus, a token or a separate user download. Load the first track on demand and later tracks incrementally.
- **MUS-04 — User-controlled sound.** Activate audio from Start/Sound on, handle blocked playback with a clear Play action, and retain music volume, mute, pause, next and now-playing title/credits. Keep one audible player. Separate music, optional recorded voice and sound-effect controls. Music continues to be available with No figure and during live games; it never blocks a Tick.
- **MUS-05 — Existing visual response.** Feed actual playback through MusicSignal and the established scenery response. Preserve Subtle/Expressive/Off or equivalent controls and Still/reduced-motion behavior. Do not animate a beat when playback is muted/stopped as though it were measured audible music.
- **MUS-06 — Honest persistence.** A browser cache is not a saved Song Registry recording. Hide or adapt owner-backed Keep when no library owner is attached; a demo bookmark may save metadata but must not claim “Available offline” or an owner import. Permanent offline installation is optional, beyond the no-install browser requirement.
- **MUS-07 — Fault handling.** A missing/corrupt track reports the affected song and offers another; the game continues. Wrong IDs, missing required tracks or failed bundled playback fail the release gate even though degraded play is possible.

### Acceptance

On a clean external browser with all local Hapa services inaccessible, enable sound and play all three bundled recordings. Verify actual audible playback, transport, credits, mute, reduced motion and game continuity; an HTTP 200 or a moving progress bar alone is insufficient. Confirm playback works with Red, No figure and a Nexus opponent.

## Storage and resource budget

The review writes only this text report. No full media was copied.

For implementation, preserve source media/full-size evidence on the registered external store. Export one deliberate web rendition set with source/digest lineage; do not mirror the owner library or create copies per attempt. Export holds if required external storage is unavailable. Public demo derivatives are an explicitly scoped distribution product, not a new original-media store.

Proposed starting limits, to be measured and adjusted explicitly before export:

| Class | Proposed aggregate ceiling and lifecycle |
| --- | --- |
| Initial boot transfer | 20 MiB, including the first usable Red rendition; defer later tracks and optional poses |
| Deployed site | 100 MiB total; suggested media envelope: Red ≤35 MiB and three songs ≤30 MiB; preserve quality and revise explicitly if a validated export cannot fit |
| Local export workspace | 512 MiB total across staged web assets, build output, temporary encoding, manifests and logs; one export at a time, reuse accepted digest outputs |
| Dependency/build cache | Declare and preflight separately before installation; suggested ceiling 2 GiB. Reuse an existing compatible checkout/cache, avoid Electron packaging for a Pages-only job |
| New Nexus session state | Proposed 128 MiB aggregate for DB/WAL/SHM, receipts, logs and checkpoints; bounded match admission and configured retention before public launch |
| Existing Harness journal | Reuse its documented 256 MiB/10,000 pending-event ceiling and 1 MiB/2-event admission reservation; no additional per-match journal mirror or silent quota increase |
| Browser application-managed data | Proposed 100 MiB media cache ceiling only if an explicit cache feature is implemented; bounded metadata/replay storage with visible quota failure. Browser-managed HTTP cache is outside app quota guarantees |

New Nexus runtime storage plus the existing Harness allocation is a proposed **384 MiB aggregate disk envelope**, excluding pre-existing model weights and unrelated owners. Hosting starts with one active game and one inference request; resource contention and loaded-model headroom must be checked locally before declaring readiness. These numbers are design targets, not installed enforcement or measured headroom. Do not count disk caps as a model RAM budget.

Keep accepted match work durable and use the existing single rollback-generation policy for coherent owner changes. No deletion, broad media migration, model download, paid provider or background worker resumption is implied.

## Implementation order and ownership

1. **Reconcile the source baseline and freeze contracts.** Compare published main with local role/coaching work; select the release base without discarding either. Resolve the private Luminati build dependency and exact Red/three-song manifests. Agree the demo's honest hybrid-controller vocabulary.
2. **Deliver the complete static demo.** Add demo adapters, public asset export, base-path handling, teaching flow and Pages workflow. Qualify Red + heuristic + three songs together on the real URL, then add documentation/homepage links. This completes requirements 1, 2 and 4, not requirement 3.
3. **Attach the Nexus path.** Implement public rendezvous, the supervised outbound connector, admission policy, authoritative browser game session, Harness adapter, recovery and telemetry. Exercise fixtures, then the real external-browser/local-agent journey. Scaffolding and a status badge alone do not complete remote-agent play.
4. **Qualify the integrated release.** Run the repository-required checks on the coherent candidate, targeted new boundary checks and the actual browser journeys above. Preserve existing desktop behavior and accepted source evidence. Report implementation, observed delivery and Calder's acceptance separately.

| Owner | Work to reuse or extend |
| --- | --- |
| Versus | `vite.config.js`, build scripts, demo entry/config, `avatar-opponent.js`, `roster.js`, `soundtrack.js`, `music-deck.js`, `online.js`, `model-decider.js`, shared rules and result presentation |
| Mesh Avatar / Harbor | Allowlisted distributable Red package/runtime; resource resolver and renderer contract. Changes belong with the owner, not an untracked fork of renderer code |
| Song Registry / album owner | Exact three-track selection, credits/terms, source references and compressed export |
| Hapa Harness | Existing participant-game admission/decisions/cancel/status/result recovery; explicit agent configuration and scoped role support where qualified |
| Nexus host / connectivity owner | Public endpoint, outbound connector, host policy, capacity leases and managed lifecycle; actual deployment/operation remains required |

Open implementation inputs are concrete: the three recording IDs/renditions, the approved web Red rendition, CI access/export for the private engine fork, a public relay endpoint/operator, admitted Nexus agent bindings and measured resource budgets. They do not prevent writing or implementing the independent static-demo work. They must be resolved before claiming the corresponding release promise.

## Source references

- [Repository README at reviewed revision](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/README.md), [build configuration](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/vite.config.js), [private engine submodule](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/.gitmodules).
- [Avatar binding and runtime import](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/src/hapa/presentation/avatar-opponent.js), [roster identity](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/src/hapa/presentation/roster.js), [soundtrack owner dependencies](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/src/hapa/presentation/soundtrack.js).
- [Browser online gate](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/src/hapa/presentation/online.js), [Node peer runtime](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/src/hapa/network/runtime.js), [model scope and fallback](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/src/hapa/controllers/model-decider.js), [Harness capability negotiation](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/src/hapa/competition/harness.js).
- [Implementation checkpoint](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/docs/integrations/IMPLEMENTATION_CHECKPOINT.md), [current review index](https://github.com/calderwong/hapa-verseUs-prototype/blob/80dc5cda2ad017c3f04451981654ddfa56f8181c/docs/reviews/README.md). Historical entries within the checkpoint are not all current; use the current review pointer and source.
- [Mesh Avatar package descriptor](https://github.com/calderwong/hapa-mesh-avatar/blob/main/packages/avatar-drive/red-package.json), read December 1, blob `f0ba5380dbaf3b2267f9b0f04b278a54c294180e`; [Harness participant-game contract](https://github.com/calderwong/hapa-harness/blob/main/docs/GAME_PARTICIPANT.md), read December 1, blob `b60bfeb30d4811c17954157c4f510992282c1bd5`. These owner links may require repository access.
- Additional owner sources inspected locally: Harbor Storefront `README.md`, Song Registry `README.md`, Hapa `docs/STORAGE_PLACEMENT.md`, and the canonical Storage Placement and Durable and Resumable Work protocols. Resolve these through the existing owner registry/local checkout; they are not hosted by this public repository. Second Brain retrieval was unavailable under read-only access, so direct owner source was used without modifying its database.
- [GitHub Pages static hosting](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) and [Vite Pages deployment/base path](https://vite.dev/guide/static-deploy.html#github-pages), consulted December 1, 2026.
