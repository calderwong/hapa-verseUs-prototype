# Implementation assignment: Pages demo, Red, Echo music and Nexus agents

Date: December 1, 2026  
Audience: Claude 5.5 / next implementing agent  
Status: ready for implementation; no demo or live Nexus deployment claimed  
Requirements: [complete specification](../requirements/2026-12-01-browser-demo-and-nexus-agents.md)

## Outcome

Implement all four outcomes: (1) a no-install GitHub Pages game linked from documentation, (2) the actual bundled Red Mesh Avatar with the existing heuristic opponent, (3) an explicitly available Silicon Nexus local-agent opponent with truthful UI telemetry, and (4) three bundled Hapa Echo album songs.

Ship the usable static demo first and continue to the Nexus milestone where dependencies are available. The first milestone is partial delivery of the overall request. Neither a fixture opponent, a green availability badge nor an all-heuristic remote game completes the local-agent outcome.

## Authority and continuity

Calder first requested a review and requirements for these four outcomes, then explicitly asked: “Can you add that to the github itself in a way that Claude 5.5 can pick it up and implement?” This publication supplies the selected brief and implementation handoff. It does not claim that Claude has been started or any runtime changed. Source message IDs are unavailable; none are invented.

Read root `AGENTS.md`, the linked requirements and the current owner contracts. Preserve fresh user instructions, existing resource/privacy/pause gates and owner boundaries. Use this assignment for the browser-demo work; the November desktop friend-test handoff, prior human acceptance gates and AI research history remain separate. The four outcomes amend the older assumption that browser play is local-only and media is solely owner-served: an explicit allowlisted public demo export is now the target. That is not permission to publish an entire private owner store.

Proceed with ordinary implementation decisions within the task. Reuse existing confirmed authorization and access; do not ask for approval per file, batch, continuation or check. If a concrete external deployment/access/resource decision genuinely cannot be resolved under the current grant, prepare the exact operation and report that boundary while completing independent work. Do not infer paid infrastructure, new model downloads, private-memory export or resumption of paused workers.

## Start with this concrete coding sequence

1. Check the working tree, current remote main and local commits. At review, remote main was `80dc5cd`, while an existing local checkout was clean at `be915a1`, ahead of its stale local origin reference by eight commits. That local work adds role fences, optional memory, coaching and post-match behavior; reconcile it with current remote EMBER work before choosing an implementation branch. Do not hard-reset, overwrite, blindly pull/rebase, or assume today's remote is the same as the review pin.
2. Read the already identified integration seams below and inspect the existing owner package/track inventory. Resolve the engine submodule's CI access or pinned export. No fresh fleet-wide discovery, broad benchmark, new framework or replacement game engine is needed.
3. Add a browser-demo build mode and capability/config boundary. Start with base-path-safe static asset resolution and injectable bundled avatar/music providers. Keep desktop/Vite owner adapters intact. A provider can be incomplete during assembly but must be honestly labeled and cannot qualify release.
4. Attach the actual exported Red runtime and three exact Echo recordings to those adapters. Remove the demo's dependency on Harbor voice capabilities for merely rendering Red. Preserve the existing match, captions, music transport and measured music response.
5. Finish onboarding and persistent controller labels; then build/deploy the coherent static candidate and verify it from its actual public URL. Add that verified URL to README, the player guide and repository homepage.
6. Implement the Nexus connector/admission/session path and telemetry using the same rules and Harness contracts. Prove fixture transport first, then complete the real external-browser/local-agent acceptance. Do not wait for Nexus setup to deliver an otherwise complete static milestone.

## Existing code to extend

| Area | Source | Required delta |
| --- | --- | --- |
| Browser build | `vite.config.js`, `package.json`, `versus.html`, `src/versus.js` | Dedicated demo mode/entry as needed; project base path; no owner/server-only imports in the public runtime |
| Red | `src/hapa/presentation/avatar-opponent.js`, `roster.js`, `red-bridge.js`, `red-frame.js`, `seated-avatar.js` | Bundled provider with pinned identity/resources; rendering independent of live speech; retain lifecycle fencing |
| Music | `src/hapa/presentation/soundtrack.js`, `music-deck.js`, `music-signal.js` | Bundled playlist/audio provider, exact credits and asset identities; preserve controls and actual-playback response |
| Controllers | `src/hapa/controllers/heuristic-bot.js`, `model-decider.js` | Reuse legal heuristic; explicit controller scope, per-decision producer and fallback receipts |
| Browser remote UI | `src/hapa/presentation/online.js` | Browser session adapter beside the existing Electron bridge; fresh readiness, admission and resume states |
| Native/network rules | `src/hapa/network/`, `src/hapa/rules/`, `src/hapa/protocol/` | Reuse rules and authority semantics; native filesystem/Hyperswarm imports do not belong in the browser |
| Agent owner | `src/hapa/competition/harness.js`; Harness `docs/GAME_PARTICIPANT.md` | Capability negotiation, admitted agent binding and durable request-result lookup; no arbitrary prompts/tools |
| Deployment | new Pages workflow and allowlisted export manifest | Clean build with private engine access/export, public asset closure and deployment revision |

Suggested new modules are small demo configuration, asset resolver, bundled-avatar provider, bundled-music provider and browser-session adapter. Names and layout are implementation choices. Avoid duplicating the entire app or shipping a second rules engine. Keep prototype conventions: plain JavaScript ES modules and JSDoc.

## Resolve these inputs without losing forward progress

| Input | Resolution and fallback boundary |
| --- | --- |
| Red export | Resolve `red-reaper` / `red-pose-art` from Mesh Avatar/Harbor; export the actual renderer/resource closure with provenance. A placeholder portrait is not completion. |
| Three Echo tracks | Select three actual Hapa Echo album recordings with exact IDs, credits, terms and compressed bytes. Do not silently use Red's unrelated generated playlist. If source access is missing, finish the adapter and name the exact missing asset inputs. |
| Private Luminati fork | Use existing authorized CI read access or an explicitly distributable pinned runtime. Never bake credentials or publish unrelated private source. |
| Public connection | Reuse a suitable operated Hapa endpoint when available; otherwise prepare the narrow relay deployment and its concrete access/cost needs. Do not expose general localhost APIs. |
| Nexus agent | Resolve an explicitly admitted local agent and already available model through Harness. Reachability alone is not willingness/readiness/capacity. No automatic model loading or paid provider fallback. |
| Local-only owner access | If running remotely, use published contracts and implement the independent browser work; record exact local owner inputs needed. Do not mislabel inaccessible sources as absent or invent live evidence. |

## Completion matrix

Use the requirement IDs in the specification to report implementation and remaining work.

| Milestone | Requirement groups | Required user-visible proof |
| --- | --- | --- |
| A — Complete static demo | WEB-01–08, RED-01–06, MUS-01–07; heuristic labels from TEL | README link → clean external browser → guided first turn → full game with actual Red and audible bundled music → result → rematch, with Nexus/owner services unavailable |
| B — Real Nexus opponent | NEX-01–12, TEL-01–06 | Fresh host opt-in/readiness → reserved seat → full external-browser game against an admitted local agent with accepted model decisions; producer/fallback labels match receipts |
| Integrated release | Both milestones | Published URL/build revision, verified packaged media, honest failure/recovery, bounded resource behavior and preserved desktop behavior |

A missing renderer or required song may degrade gracefully for the user but fails the release requirement. A time/Tick cutoff is not automatically a draw. A model-assisted controller is not full agent control; describe its actual movement/counter choice scope. A result with only heuristics must not be presented as proof of local-agent play.

## Verification and handoff

During assembly, use checks that settle a real changed boundary. After coherent implementation, run repository-required `npm run check`, targeted adapter/admission/recovery tests, production subpath checks, and the actual browser acceptance journeys. Do not repeatedly rerun unrelated closed checks or start another broad review before building missing behavior. Human aesthetic/consumer acceptance remains distinct from technical evidence.

Before export/hosting, declare aggregate byte and compute budgets following the specification and owner storage/process contracts. Keep originals externally, reuse digest outputs, preserve completed match state, and use one managed connector with bounded retries and no repeated GUI launches.

Write one dated implementation response beside this assignment and link it from the review index. Include source/release revisions, actual URL, exact media manifest and track IDs, implemented requirement IDs, observed browser/game/audio evidence, agent/model/fallback counts, retained recovery evidence, exact unresolved blockers and the next executable action. Update the existing integration checkpoint and Overwatch project `hapa-versus` through its owner route at a meaningful milestone; do not create another tracker. Put completed technical work in Review with evidence; do not self-award Calder's Done acceptance.

## Suggested pickup prompt

> Read CLAUDE.md and AGENTS.md, then implement docs/reviews/2026-12-01-browser-demo-implementation-assignment.md against docs/requirements/2026-12-01-browser-demo-and-nexus-agents.md. Reconcile existing local and remote work first. Deliver the real Pages demo with bundled Red, legal heuristic play and three Echo tracks, then the explicit Nexus local-agent connection and truthful per-decision telemetry. Continue through available implementation work; report concrete external blockers without substituting fixture success for the requested result.
