# Hapa Versus

**▶ [Play in your browser](https://calderwong.github.io/hapa-verseUs-prototype/)** — no install, no account. You play Red, a Hapa Avatar, whose moves come from the game's heuristic bot running in your page (**Red · Heuristic bot · Runs in your browser**). The page includes a short guided first turn, three songs from Calder's Echo Album, and Rematch. Laptop or desktop Chrome, Edge, Firefox or Safari with WebGL 2; phones are not supported yet. How it is built and what it contains: [docs/player/browser-demo.md](docs/player/browser-demo.md).

## Base Hapa Node Standard

This repository now carries the [Base Hapa Node Standard draft and local adoption record](docs/HAPA_NODE.md), including the seven pillars, common I/O Bar, conformance cases, and Second Brain update protocol. Status: **targeting; not assessed**. The source-only specification does not certify this node or activate registrations, telemetry export, or recurring jobs.


Two opponents command visible armies on a compact 2.5D battlefield. The territory a player holds
mints **public Minor Arcana**: each card can become movement **Supply**, colored **Mana**, or its
attached **Card ability** — one use per card. Members stand in a visible **3×3 formation**, and
where they stand decides who they touch, which face an attack arrives from and what protects them.
Win by moving a party center into the enemy **Capital** or killing the enemy **Commander**.

Built from the Hapa Versus Master Requirements v3, Design Companion v1 and References Master v1
(their text is in `docs/requirements/`). Work is tracked on the Overwatch board `hapa-versus`.
**Stage:** first-pass prototype.

## Current selected development goal — browser demo

Calder's December 1 request is a **GitHub Pages demo with bundled Red, heuristic play, three Hapa Echo tracks, and optional Silicon Nexus local-agent opponents with truthful telemetry**. Start with the [implementation assignment](docs/reviews/2026-12-01-browser-demo-implementation-assignment.md) and [full requirements](docs/requirements/2026-12-01-browser-demo-and-nexus-agents.md); Claude also has a root [CLAUDE.md](CLAUDE.md) entry point. **Status: requirements/handoff published; browser demo and live Nexus path not yet delivered.** The assignment defines the static milestone, real-agent milestone, existing code to reuse and acceptance checks. A verified public Play link will be added when deployment is qualified.

## Desktop and earlier integration status

**Latest independent review:** [Review 23](docs/reviews/2026-11-28-friend-test-and-avatar-review-23.md), pinned main `29c7c1d466f94b5534fce1634f775a4df944a93f`. **Current coding assignment:** [Assignment 25](docs/reviews/2026-11-28-next-agent-assignment-25.md). Review 22's three findings are closed: readiness-aware replication attachment, consistent local Avatar selection, and exact relay-report membership. [Response 24](docs/reviews/2026-11-27-implementation-response-24.md) and the later friend.8/friend.9 owner work are credited. **Latest implementation response:** [Response 25](docs/reviews/2026-11-28-implementation-response-25.md): the friend.9 two-home [handoff sheet](docs/player/two-home-test-handoff.md) (result pending the humans) and the V23-01/V23-02 Avatar fixes on main only (not in friend.9). **Music environment:** the [music-environment response](docs/reviews/2026-11-28-music-environment-response.md) answers [Addendum 12](docs/requirements/2026-11-28-human-feedback-addendum-12.md): in Expressive the rail and terrace move with the playing song's measured onsets and swell, and No figure games keep their music (main only; CJ's aesthetic judgment pending). **AI competition:** the [AI competition response](docs/reviews/2026-11-28-ai-competition-response.md) answers [Addendum 13](docs/requirements/2026-11-28-human-feedback-addendum-13.md): `npm run compete` and `/competition.html` play model-assisted AI-vs-AI games through Hapa Harness and keep each game's decision notes, verified replay, statistics and both players' cited post-mortems (local experiment mode; pipeline evidence, not strength). [AI competition response 02](docs/reviews/2026-11-28-ai-competition-response-02.md) makes the record trustworthy: reviews are accepted or flagged with their lessons eligible or quarantined, retries never replay a game, runs refuse configuration drift, and integrity faults are quarantined. [AI competition response 03](docs/reviews/2026-11-28-ai-competition-response-03.md) adds structured, record-checked reviewer claims and one pre-registered lesson experiment (the queen-advance capsule did not hold up).

**Delivery progress:** friend.9 Mac arm64 and Windows x64 artifacts share clean source `977f14944cdb978a0ab456fc9878ddae4e72f78e`. Primary Windows run [46124422768](https://github.com/calderwong/hapa-verseUs-prototype/actions/runs/46124422768), job 140915741824, confirms six required reports and zero failures: verified release bytes, repeated native launch/identity, isolated and OS data, same-VM invitation/result/reopen, and late/never-ready startup. Submitted Mac installed reports identify the same release and cover launch, invitation/reopen, and the three local Mesh Avatar players. See [Review 23 evidence](docs/reviews/evidence/2026-11-28/review-23/README.md).

**Readiness:** friend.9 is **ready to attempt the bounded two-home human test**: CJ on Mac and the friend on Windows, each on their own home connection. Actual consumer launch/security prompts, a successful two-home game and CJ acceptance remain pending. Use the [handoff sheet](docs/player/two-home-test-handoff.md), [player steps](docs/player/play-with-a-friend.md) and [evidence form](docs/player/two-network-evidence-form.md); the next networking repair, if needed, should follow the observed failing stage.

**Optional players:** [Addendum 11](docs/requirements/2026-11-26-human-feedback-addendum-11.md), [optional Avatar players v1](docs/integrations/optional-avatar-players-v1.md) and [Assignment 21](docs/reviews/2026-11-26-next-agent-assignment-21.md) retain Mimi/Falka, Leo and Thor. Local Slice A is substantially delivered: a persistent roster, one choice including No figure, and actual Red/Falka/Leo/Thor presentations. Falka (`avatar-8`, Mimi alias), Leo (`avatar-46`) and Thor (`avatar-39`) use Mesh Avatar's local player node with captions and the heuristic controller; owner media is not bundled. Online Avatar hosting remains disabled/unbuilt. Review 23's renderer cancellation (V23-01) and truthful owner/music/accessible labels (V23-02) are fixed on main in [Response 25](docs/reviews/2026-11-28-implementation-response-25.md); friend.9 does not contain them, and they do not affect the two-human test. Preserve two seats and Red's supported default.

[Addenda 09](docs/requirements/2026-11-26-human-feedback-addendum-09.md) and [10](docs/requirements/2026-11-26-human-feedback-addendum-10.md) retain the simple friend target and shared Hapa foundation. [Hapa Connectivity v0.1](docs/protocols/hapa-connectivity-v0.1.md) is a common contract/conformance target, not a released shared SDK. Preserve game authority, `hv1`, archived signatures and profile `hapa_open_10x9_v3_07`. No CJ-maintained VPS is a prerequisite.

## Download and play

Current published candidate: [friend.9](https://github.com/calderwong/hapa-verseUs-prototype/releases/tag/v0.1.0-friend.9), clean source `977f149`, reviewed in [Review 23](docs/reviews/2026-11-28-friend-test-and-avatar-review-23.md) and ready to attempt the bounded two-home human test. It includes Response 24's corrections and Falka, Leo and Thor as local opponents ([release evidence](docs/reviews/evidence/2026-11-28/friend-9/README.md)). Consumer launch/security prompts and the actual two-home game remain pending. Earlier candidates stay on the releases page.

- **Windows PC, 64-bit:** [Hapa-Versus-0.1.0-friend9-Windows-x64.zip](https://github.com/calderwong/hapa-verseUs-prototype/releases/download/v0.1.0-friend.9/Hapa-Versus-0.1.0-friend9-Windows-x64.zip), 167,162,718 bytes; SHA-256 `83b3edb93f1b0ac154b66da08f6b6b1d38edb24a4a920f3876eb86eb7f1f2191`. Extract and open Hapa Versus.exe. Passed gated run [46124422768](https://github.com/calderwong/hapa-verseUs-prototype/actions/runs/46124422768) on Windows Server 2025 x64 (GitHub-hosted). Unsigned; consumer download/SmartScreen/firewall behavior still unobserved.
- **Mac with Apple Silicon:** [Hapa-Versus-0.1.0-friend9-macOS-AppleSilicon.dmg](https://github.com/calderwong/hapa-verseUs-prototype/releases/download/v0.1.0-friend.9/Hapa-Versus-0.1.0-friend9-macOS-AppleSilicon.dmg), 124,503,664 bytes; SHA-256 `91c0ae80adb69e12b51ab771472e55f1fdb0e67e88688d8cea9c07b423230879`. Submitted installed checks on macOS 26 arm64 from the released DMG cover two clean launches, a two-copy invitation game with reopen, and Falka, Leo and Thor at the table (with Mesh Avatar's node in `owners.json`); no keychain prompt. The Red owner outage/recovery journey from friend.5 is reused (rendering and owner delivery unchanged). Ad-hoc signed, not notarized; a manual Open Anyway step may be needed. Ordinary consumer launch remains separately qualified.

Both artifacts target source `977f14944cdb978a0ab456fc9878ddae4e72f78e`. Falka, Leo and Thor need Mesh Avatar's player node on the same computer (`owners.json`, see the runbook); two-home online play does not. Choose Play online and Challenge/Accept, or Open a table → Copy invitation. [Player steps](docs/player/play-with-a-friend.md), the [evidence form](docs/player/two-network-evidence-form.md) and the [desktop runbook](docs/integrations/online-desktop-runbook.md) distinguish prepared, platform-executed, ready-to-try, two-home success and CJ acceptance.

## Play (desktop app)

Contributor commands below are separate from the player download above.

The following describes the prototype player path. Friend.9 is the current candidate; [Review 23](docs/reviews/2026-11-28-friend-test-and-avatar-review-23.md) records its qualification and remaining human observations.

Open **Hapa Versus.app** (macOS Apple Silicon; from the DMG). **Play on this computer** starts a local match against the heuristic bot with no network and no other Hapa apps. **Play online** starts discovery by itself and shows available players: **Challenge** one, **Open a table** (and copy its invitation), or **Join by invitation**. Each player controls only their own seat; Ready commits your plan once; closing the app is never a concession and reopening returns you to the match. Finished matches are verified from the signed moves and saved on your computer, then shared with a result archive when one is reachable. Player data lives in `~/Library/Application Support/Hapa Versus/`, never inside the app.

## Start a visible local match

```bash
npm install
git submodule update --init      # vendor/lumina: the Hapa fork of Luminati (private: github.com/calderwong/lumina-hapa, branch hapa)
npm run dev                      # http://127.0.0.1:5199/versus.html
```

Choose a profile, Human or Heuristic bot for each seat, and press **Start match** (or **Watch bot
vs bot**). Direct links: `versus.html?autostart=1&a=human&b=bot&seed=1`, `&a=bot&b=bot`, and
`&profile=hapa_open_10x9_v3_01_party_maintenance`.

How a Tick goes: the highlighted columns mint into both public hand ribbons → you edit a public
plan (Supply / Burn / ability from a hand card, a destination for a party in an active column,
a facing change) → **Ready** (Ctrl/⌘+Enter) freezes your plan for the current pair of plan
revisions → both plans resolve in alternating order, Spell responses open a public response
window, then movement and combat play back → the next Tick mints.

| Input | Action |
| --- | --- |
| Drag a hand card | onto one of your formations: Supply (a tooltip shows the result before you let go) · onto the Mana pool panel: Burn · anywhere else: it returns |
| Left click | select a party, a territory, a hand card or an event (Alt+click a member) |
| Right click | the selected party's one destination (replaces the previous one) |
| Left-drag · right-drag | pan the board · orbit and tilt (a drag never counts as a click) |
| Wheel / pinch · Shift+wheel | zoom toward the cursor · tilt |
| Camera pad (bottom-left of the board) | hold to pan, tilt or zoom; turn 45°, home view, tactical view |
| 1–9 · U · B · C | select a hand slot (home column order) · Supply · Burn · ability |
| Ctrl/⌘ + Enter | Ready |
| Q/E · Z/X · WASD or arrows | camera yaw 45° · tilt · pan |
| V · Home · F · Space · Esc | tactical view · home view · focus · pause playback · cancel |

## Commands

| Command | What it does |
| --- | --- |
| `npm run check` | rules tests, a bot-vs-bot smoke match, a two-process peer match and the build |
| `npm test` | the headless rules tests only (`tests/hapa/*.test.js`) |
| `npm run match -- --seed 2 [--profile id] [--ticks n] [--out file]` | one headless bot-vs-bot rules simulation; verifies its replay |
| `npm run experiment -- --profiles a,b --seeds 1-6 --ticks 250` | a batch across profiles with seat swaps; report + every replay under `.data/experiments/` |
| `npm run peers -- --seed 2` | a **peer-verified** match: two OS processes, two identities, two Hypercore logs, a 127.0.0.1 socket |
| `npm run replay -- file.replay.json` | recompute a recorded match; report the first diverging Tick or the verified result |
| `npm run play` | the desktop app from source (Electron Forge start; serves the built game at `app://versus/`) |
| `npm run desktop:package` · `npm run desktop:make` | build `out/Hapa Versus-darwin-arm64/Hapa Versus.app` · the DMG and ZIP (signed/notarized only when Apple credentials are set) |
| `npm run desktop:smoke` | launch the packaged app twice with no Node on PATH: a local match renders, the native store reopens, the bridge refuses unknown operations |
| `node tools/hapa/desktop-journey.mjs --work /abs/dir` | packaged online journey on one machine: lobby, challenge, reload, quit/relaunch, second launch, peer-process kill, concession, archive observer |
| `npm run online -- --data /abs/dir --name N [--bot] [--auto-accept] [--challenge N] [--open-table] [--join-invite code] [--observe]` | a headless online peer using the same runtime (test identities only) |
| `npm run lobby:serve -- --data /abs/dir` | the headless result archive; configured dialing is implemented, with remaining archive/directory scope tracked in Review 18 |
| `npm run art:sync [-- --store path --copy]` | optional: link Minor Arcana faces from the Hapa Tarot Deck (Hapa Avatar Builder's `tarot-store.json`, read-only) into the ignored `public/renditions/`; ranks without a face keep the procedural placeholder, and play is identical either way |

**Diagnostic fixtures.** The setup screen's *Diagnostic fixtures* list (or `?autostart=1&fixture=corner`,
`contact_turn`, `terrain`) opens prepared states labeled **FIXTURE** in the match bar: corner helpers
flanking an attacker, turning in contact, and a hill / open pit / roofed tunnel / flyer. Their replays
carry the fixture state and still verify.

**Height layers.** The right-edge rail (+3 +2 +1 · Ground 0 · −1 −2 −3 · All) or `[` `]` filters the view
by band; below-ground bands make the surface see-through. Hills, ramps, open pits, roofed tunnels and
flyers each carry a text label.

A **rules simulation** applies both controllers in one process; a **peer-verified match** runs two
independent peers that each validate, resolve and sign receipts. Reports say which one ran.

## Where things live

| Path | Responsibility |
| --- | --- |
| `src/hapa/rules` | the one headless rules module (no DOM, WebGL, wall clock or `Math.random`): encoding and fingerprints, state, clock and mint, movement and contact, combat, cards, terrain and work, sessions and replay |
| `src/hapa/protocol` | public plan agreement, signed records, the Hypercore-backed peer |
| `src/hapa/controllers` | the heuristic bot (same commands and choices as a human) |
| `src/hapa/presentation` | the Luminati diorama, board camera, HUD, explanations |
| `fixtures/hapa` | profiles (`hapa_open_10x9_v3_01` and variants), the content catalog, prepared scenarios |
| `tools/hapa` | check, match, experiment, peers, replay |
| `vendor/lumina` | Luminati (MIT), Hapa fork, read-only |

## Profiles and content

`fixtures/hapa/profiles.js` holds the complete Appendix A profile as editable data and its
variants: `hapa_open_9x9_v3_01`, `hapa_open_11x9_v3_01`, `…_deploy_mana`, and the four combat
demonstrations (`hapa_open_10x9_v3_01` individual, `…_line_attacker`, `…_line_defender`,
`…_party_maintenance`). Values are engineering fixtures, not approved balance. A match stores the
expanded profile and its `sha256:` fingerprint. To make an experiment, add a variant with only the
changed fields; the validator rejects unknown policies, missing definitions, negative costs and
impossible slots.

**Cards & decks (in the app).** The setup screen's *Cards & decks…* opens the editor: start from a
known Card, edit its supported fields (damage Cards: hits, power, channel, incoming face, colored
cost, counterable), read the generated wording, validate (executable meaning, not balance) and save
a derivative or a new revision with creator lineage. *Deck bindings* chooses the Card each local
column mints for seat A and seat B in the next match. *Exchange* exports your Cards as one bundle
(canonical JSON with a content hash per definition) and imports another client's bundle — hashes
are verified and any unsupported operation is named before anything is merged. These local Cards
live in this browser's storage; the bundle is the durable form. Headless: `src/hapa/adapters/content.js`
(`exportBundle`, `loadBundle`, `deriveDefinition`, `reviseDefinition`, `generateWording`).

**Author a Card in code:** add a definition to `fixtures/hapa/content.js` using existing operations
(`damage`, `counter`, `formation_immediate`, `place_row_enchantment`, `mint_row_multiplier`,
`protection_modifier`), with creator lineage. `validateContent` names any unsupported operation
before play. Bind it to a column in a profile's `cards.bindings` (or a Major in `cards.majors`).

## What is implemented, fixture-tested or scheduled

Implemented and fixture-tested (47 headless tests): canonical encoding and the Appendix B
SHA-256 vector; all profiles; 36 parties / 162 members; the clock, prologue and Rounds; mint from
the completed prior state with replacement; frontier cutoff and exposed ground; exclusive card
uses; Rainbow payment; one destination, Mount routes, Knight L, fractional Supply; merging; swept
contact (Queen/Knight at quantum 125); per-hit directional damage; individual, line and
party-pool health; attacker/defender allocation with recorded standing policies; charge and Pike
transfer; victory, draws and concession; `public_stack_v1` counters; Bound and Column Standards;
row Mana doubling placed through its Card; breach advance; retreat casualties and the attacker's free follow; mining → crafting → equipment (`terrain_work_v3_01`);
plan agreement with stale Ready pairs; signed peer records; replay verification; idempotent
history.

Also implemented since: corner helpers (a neighbour's corner member steps into the contact strip
at zero time and Supply, returns home alive when the supported party retreats, dies with its own
party's retreat); layered characteristics (base → set → add → multiply → limit); formation changes
and Wheel Formation in contact (old arrangement until completion; never pulls a member out of
contact); hills, ramps, cliffs, uphill Speed and charge at actual Speed; the Archer elevation curve
and roof-blocked arcs; the terrain view with a layer rail and cutaway; optional tarot card faces.

Known limitations (see the board for each): merges do not sweep each member's assembly path; heights
are per territory (no slopes inside a territory); damage allocation uses the recorded standing
policy rather than a live per-exchange prompt; the battlefield uses Luminati's procedural
characters, not commissioned Hapa art; the local tarot deck has faces for 12 of the 40 Minor Arcana
ranks; the editor edits damage Cards only (others can be bound and exchanged); no experiment panel or
creator statistics UI yet. Fixture identities are
labeled local development identities, not verified Hapa DIDs.

## Design review handoffs

Start with [docs/reviews/README.md](docs/reviews/README.md) for the latest design review,
implementation evidence template, and the CJ ↔ reviewer ↔ local coding agent iteration flow.
The dated notes include the original screenshot, prioritized findings, source references and
acceptance checks. Overwatch `hapa-versus` remains the canonical task tracker.


## EMBER Original Tarot — playable Rainbow + EMBER decks (V1)

Two **complete opt-in 78-card** Tarot expansions (156 original EMBER Cards total) now have real mechanics: [eight Minor Dao operations](docs/cards/ember-original-minors-v0.md) and [44 persistent Tarot-specific Major trials](docs/cards/ember-original-majors-v1.md). The [eight-color identity canon](docs/cards/hapa-color-identities-v1.md) is documented separately (Pink excluded). Neither Loom cards nor the default decks were rewritten.

**Try them:** download or import the [156-card native bundle](fixtures/hapa/ember-original-complete.verseus-bundle.json) through **Cards & decks → Exchange**. In **Deck bindings**, assign nine Minors and up to nine Major slots per seat or load [four starter plans](fixtures/hapa/ember-original-complete-setups.json) from the optional Setup JSON control. Choose a plan for each seat, then start a **new** match. Older desktop release builds without these new operations intentionally reject the bundle.

**Original GPT Image art:** the art is never borrowed from Loom. To install all 156 face renditions, run `npm run art:ember -- --download` (fetches the public EMBER art pack), or `npm run art:ember -- /path/to/EMBER_Original_Art_Web320.zip` using a local copy. This is a local presentation-only installation under ignored `public/renditions/`; no Card rules, hashes, or replays are changed. A new desktop package must be built after installing art if you want the images embedded offline.

**Proof boundary:** source Wisdom, executable effects, replays, research interpretation and mint authorization remain separate. Native import, unit and replay tests are not substitutes for AI-vs-AI balance research, cross-home playtests or consumer release acceptance.

## EMBER League 01 — replay-verified AI research pilot

The [frozen 32-game Rainbow vs EMBER research loop](docs/reviews/2026-11-30-ember-league-01.md) runs the original 156-card expansion with **mirrored seeds, both seats, and a treatment/control comparison**. The treatment is an EMBER-aware **deterministic heuristic controller** that can choose an original Card ability; the control is the existing resource/movement heuristic, not an LLM. The pilot saved all 32 replays and verified their native fingerprints, tracked original card use, follow-through, Major awakening, resource spending and movement orders displaced by casts. The result is **not a balance certification**. To reproduce:

```bash
npm run league:ember -- --seeds 3,5 --ticks 72 --out .data/ember-league/01
```

The source reports and replays are retained in [the GitHub Actions artifact](https://github.com/calderwong/hapa-verseUs-prototype/actions/runs/46405655440). Current next design questions: [self-contained Red and Yellow abilities](https://github.com/calderwong/hapa-verseUs-prototype/issues/15), and [all-44 Major trigger accessibility plus a held-out rematch](https://github.com/calderwong/hapa-verseUs-prototype/issues/16). Existing V1 Card definition hashes remain unchanged.

## EMBER V2 — Playable Dao rebalancing and verified holdout

The [versioned EMBER V2 tuning](docs/cards/ember-v2-playable-update.md) adds self-contained **Red Love Aegis** and **Yellow Fellowship training**, fixes five dependent original Tarot trials, and retains the other 120/156 V1 definitions byte-for-byte. No Pink, no Loom borrowed card mechanics, no default match modifications. See the complete [V2 native bundle](fixtures/hapa/ember-v2-complete.verseus-bundle.json), [four V2 setups](fixtures/hapa/ember-v2-complete-setups.json), and [all 44 Major accessibility classifications](docs/cards/ember-v2-major-accessibility-matrix.md).

**League 02:** A [pre-registered matched holdout](docs/reviews/2026-11-30-ember-league-02-v2.md) on seeds 7,11 verified 32/32 replays with zero illegal actions. V2 Red actually mitigated hits, Yellow both transferred existing Supply and produced a trained defense, and the policy displaced far fewer movement orders. **Blue and Orange were never selected by the revised heuristic**, so this is an evidence-backed playable iteration, **not** a balanced full-color competitive format. Reproduce with `npm run league:ember:v2 -- --seeds 7,11 --ticks 72`. V1 remains available with its own bundle and controller.

## EMBER League 03 — optional V2.1 research policy (NOT promoted)

The [policy-only League 03](docs/reviews/2026-11-30-ember-league-03-v21.md) compared **identical V2 Cards and Major setups** with the original V2 vs experimental V2.1 deterministic AI controller on new seeds 13,17. All 32 replay fingerprints verified. V2.1 restored **Blue** (58 casts, 10 correct hypotheses) and **Orange** (4 casts, 3 Heat releases) but displaced **192 movement/Supply orders vs V2's 118**, **failing the frozen 1.5× opportunity-cost guardrail**. Yellow had no matured training under either policy on those seeds.

**Do not make V2.1 the default.** The game and playable V2 Cards are unchanged; V2.1 exists only as opt-in research tooling. Reproduce with `npm run league:ember:v21 -- --seeds 13,17 --ticks 72`. The [full Actions artifact](https://github.com/calderwong/hapa-verseUs-prototype/actions/runs/46524573226) preserves the 32 replays and decision records. A [V2.2 calibration task](https://github.com/calderwong/hapa-verseUs-prototype/issues/19) tracks more judicious Blue/Orange selection.

## License

[MIT](LICENSE): free to use, change and sell. The notice stays with it. Who made it, what is in it from others and what is not given: [NOTICE.md](NOTICE.md). Why this license: [Licenses and credit](https://github.com/calderwong/hapa/blob/main/docs/LICENSING.md).
