# AGENTS.md

## Hapa context

Read `/Users/calderwong/Desktop/hapa/docs/HAPA_SHARED_GROUNDING.md`, then `AGENT_START.md` in the
same folder, then this file and the README. Treat this repository as **First Pass / Prototype
Stage**. Fresh user instructions govern scope; a board card alone is not permission to spend,
publish or start services beyond the local dev server.

Task truth lives on the Overwatch board `hapa-versus`
(`node bin/overwatch-kanban.mjs state hapa-versus` in hapa-overwatch-kanban). Append progress,
evidence and blockers there; do not rewrite its event log. Cards go to Review with evidence;
Calder accepts them to Done.

## Selected browser-demo assignment — December 1, 2026

For Calder's Pages/Red/Nexus/Echo request, follow [the implementation assignment](docs/reviews/2026-12-01-browser-demo-implementation-assignment.md) and [its complete requirements](docs/requirements/2026-12-01-browser-demo-and-nexus-agents.md). Root [CLAUDE.md](CLAUDE.md) provides the same pickup route. This adds an explicitly allowlisted browser distribution and browser-to-Nexus integration; it does not replace gameplay semantics, the desktop friend-test evidence or independent owner authority. Reconcile the unpublished local role/coaching work before implementation. Ship the static milestone, then prove actual local-agent play; fixture transport or availability telemetry alone is not the full outcome. Numeric budgets and timing values labeled proposed are engineering defaults to qualify, not new approval gates.

## Authority

1. `docs/requirements/master-requirements-v3.txt` (Hapa Versus Master Requirements v3) governs
   gameplay. Its Appendix A profile and Appendix B contracts are the semantic source.
2. `docs/requirements/design-companion-v1.txt` proposes presentation.
3. `docs/requirements/references-master-v1.txt` supplies implementation advice.

Later dated human-feedback addenda in `docs/requirements/` record CJ's selected changes;
follow the current pointer in `docs/reviews/README.md`. Addendum 03 replaces repeated human
Ready acknowledgment and governs the current play loop. Addendum 04 consolidates CJ's newer
center-travel, Pawn-absorption, two-Queen and Knight direction recorded in response 09; it
supersedes conflicting earlier movement guidance. Preserve archived profile/protocol semantics
as specified; do not silently reinterpret old records. Addenda 07–08 select P2P play and a
bundled Electron player app through amended Assignment 16; the desktop companion governs
packaging/storage/IPC while existing gameplay and archived records keep their meanings.

Addendum 11 selects optional Mimi/Falka, Leo and Thor Mesh Avatar players through a local roster,
per-game selection and separately opted-in online participation. Read the companion through the
review index. **Review 23 / Assignment 25 remain current for the desktop friend test**: reviewed main `29c7c1d`, friend.9 code
`977f149`. All Review 22 findings (V22-01–03) are closed. The existing friend.9 Mac/Windows
candidate is ready to attempt the bounded CJ-Mac/friend-Windows two-home human test; consumer
launch/security prompts, actual WAN success and CJ acceptance are still pending.

Optional Avatar Slice A is substantially delivered: the local roster, one choice including No figure,
and actual Red/Falka/Leo/Thor presentations. Online Avatar hosting remains disabled/unbuilt.
Response 25 answers Assignment 25: the friend.9 two-home handoff is
`docs/player/two-home-test-handoff.md` (result pending the humans), and V23-01 renderer cancellation
and V23-02 truthful owner/music/accessible labels are fixed on main only — friend.9 does not contain
them and no newer executable is published. The next multiplayer repair comes from the observed
two-home result or CJ's playtest feedback. Reuse unchanged relay/delivery evidence. Preserve two seats, actual owner bindings, one authority per seat and
explicit human/Avatar result attribution; optional owners are not a human-game prerequisite.

CJ's subsequent music-expression feedback selects [Addendum 12](docs/requirements/2026-11-28-human-feedback-addendum-12.md)
and the [focused music review](docs/reviews/2026-11-28-music-environment-follow-up.md): make the existing
actual-song response visibly dance from the normal Home camera and retain music with local No figure.
This is a presentation follow-up alongside Assignment 25; it does not delay the friend.9 human test,
claim new implementation or replace pending CJ acceptance. Preserve the existing audio ownership,
Off/Still controls, gameplay semantics and current owner/lifecycle fixes. The [music-environment response](docs/reviews/2026-11-28-music-environment-response.md)
implements it on main (`98557f1`, `b68b95c`; not in friend.9): further tuning follows CJ's watch-and-listen feedback.

[Addendum 13](docs/requirements/2026-11-28-human-feedback-addendum-13.md) (AI competition) has a first slice on main: the
[AI competition response](docs/reviews/2026-11-28-ai-competition-response.md). Competition code lives in `src/hapa/competition/`
(no rules changes); inference goes through Hapa Harness's participant-game view (v2 and `game-review`, Harness `8274db0`),
which is a separate owner repository. Keep runs frozen, contestants explicitly identified and results out of human standings.
[AI competition response 02](docs/reviews/2026-11-28-ai-competition-response-02.md) adds review acceptance and lesson quarantine (`trust.js`,
`npm run compete -- audit`), behavior fingerprints and integrity gates: only eligible lessons may feed any later experiment, and
history is corrected by appending audits, never by rewriting journals.
[AI competition response 03](docs/reviews/2026-11-28-ai-competition-response-03.md): reviews may be structured claims (Harness review v2, host
`claims-check/1`) and a contestant may carry one owner-approved strategy capsule (decision v3, `strategy-capsule/1`).
Pre-register any lesson experiment (`tools/hapa/experiments/`) and keep it capped; adopting a capsule is CJ's decision.
[AI competition response 04](docs/reviews/2026-11-28-ai-competition-response-04.md): interpret experiments only through the frozen plan
(`experiment-verdict/1`, `npm run compete -- interpret <run> [--record]`): a failed manipulation check (H1) means H2 is not interpreted,
and Tick-limit games are unfinished, never draws. Reviewer truth is labelled by `truth-labels/1`: only a supported claim's fields are
verified; accepted means "fields supported by record" and lessons are "eligible for testing, not endorsed".

The `.docx` originals stay local in `reference_documents/` (ignored: large binaries).

## Check for recent work first

Before designing a feature here, survey what exists: this repo's branches and `git status`, the
Luminati checkout and its `hapa` branch, `~/Desktop/hapa-tarot-edh` (earlier Tarot wargame),
`~/Desktop/hapa-overcard` (Hand/Deck/Formation contracts), the Hapa World home, Codex and Claude
sessions, `HANDOFF.md` files and the boards.

## Ownership boundaries

- **Luminati** (`vendor/lumina`): upstream MIT code vendored from the **Hapa fork** (branch `hapa`
  of `~/Documents/Codex/2026-06-29/can/lumina`, published privately at
  https://github.com/calderwong/lumina-hapa; base `85efa04`, the revision the requirements pin).
  Never edit `vendor/lumina` in place. Engine changes go on the fork's `hapa` branch with
  Luminati's checks and a doc under its `docs/hapa/`; then move the pin here. `src/engine` must
  never import Hapa rules. Nothing goes upstream without Calder's word.
- **Avatar Builder, Overcard, Second Brain, Overwind**: separate owners; use their contracts.
- **Media** (card art, avatars) stays with its owner or in ignored local storage
  (`public/renditions/`). Rules never depend on art. The selected desktop distribution may include
  explicitly approved starter assets/runtime snapshots via an allowlisted content manifest; never
  copy an entire private owner store or assume ignored media is distributable.
- Development/test signing keys and peer storage live under ignored `.data/`. Packaged desktop
  identity/match stores live under a stable app-specific OS userData directory supplied by the host;
  never write them under the install bundle/CWD, mix them with resettable fixtures, or commit keys.

## Conventions

- Plain JavaScript ES modules with JSDoc; no new web UI framework. Electron is the selected desktop
  shell. Use a small CJS preload where sandboxed Electron requires it; keep the renderer isolated.
- `src/hapa/rules` is headless: no DOM, WebGL, wall clock, `Math.random` or animation timing.
  Authoritative numbers are safe integers (1,000,000 units per member width, Supply point and HP;
  1,000 quanta per Tick); ratios are `[num, den]`.
- Presentation (`src/hapa/presentation`) draws state and turns input into commands; it never
  changes authoritative state directly.
- Profiles and content live in `fixtures/hapa`; values there are engineering fixtures.
- The dev/browser server binds 127.0.0.1 only. Packaged Electron uses bundled assets and a narrow
  typed host bridge; it must not require a running Vite server or installed system Node. Keep the
  reusable headless peer runtime behind desktop/browser adapters, with one authority per session.

## Assembly and verification — Loose Screws

Large work defaults to [Loose Screws v1.0.0](docs/workflows/LOOSE_SCREWS.md): frame the agreed
whole, assemble real dependency-ready connections, fit the required end-to-end journeys, then
tighten and qualify the integrated candidate. Continue through ready phases without repeated
approval. Missing required behavior is not polish, and a stub is not an attachment proof.

During assembly use the smallest adequate check for a needed contract, decision-changing
uncertainty, observed failure or changed critical boundary. Batch related implementation;
defer exhaustive regression, broad review, benchmarks and polish until whole-system fit.
A file edit, commit or compaction is not itself a full-suite trigger. Keep one short current
checkpoint and grouped tightening list; reuse evidence until relevant dependencies change.
Do not repeat unchanged failed experiments or expand scope to keep working.

Final qualification still includes:

```bash
npm run check
```

Then play the changed connected journey in the selected delivery surface. Preserve the browser
workflow at `http://127.0.0.1:5199/`; desktop changes also require the actual packaged/installed app,
native storage/lifecycle and selected P2P journeys described in
[Electron desktop delivery](docs/integrations/electron-desktop-v1.md). A passing check is not
proof of gameplay, visual quality or human acceptance. Fix related failures in batches;
rerun affected checks and broaden for concrete remaining risk or a required gate. Report
implementation, observed verification, unresolved gates and CJ acceptance separately.

## Commits and handoff

Keep coherent source checkpoints, review the staged boundary and scan for secrets before
committing; do not change Git identity configuration. A checkpoint does not require release
qualification or a publication/board cycle. Batch those at integrated milestones or actual
consumer need. Preserve binding checks; do not bypass protections. At handoff, reconcile
source, evidence and operating state, and append material progress to the existing board.

## Design review handoffs

For UI/design work, read `docs/reviews/README.md` and its current dated review. Compare the
review's pinned source with the current branch and local work before changing anything. Treat
findings as evidence and recommendations under the authority order above; CJ's latest scope
and priorities govern. Preserve earlier dated reviews, and record implementation/reproduction
evidence using `docs/reviews/IMPLEMENTATION_REPORT_TEMPLATE.md`. Append progress and evidence
to the existing Overwatch board; these review files do not replace its task state or CJ's Done
acceptance. The documented review loop does not itself authorize unrelated work or new services.


## Base Hapa Node Standard adoption

Read [docs/HAPA_NODE.md](docs/HAPA_NODE.md) and [hapa-standard.json](hapa-standard.json) for the versioned Base Node target and current gaps. Keep the normative mirror byte-identical; local choices belong in the adoption record. Preserve actual identities, owner boundaries and the current selected implementation work. Do not infer conformance, live registration, memory ingestion or scheduler activation from these source files.

## Code and documentation always sync — 2026-12-25

Push what you commit, at once. Code and documentation always sync to this repository's home on GitHub, public or private, and nobody asks Calder about it. Data that a running copy made follows `.hapa/sync.json`; without a rule it stays. Keys never go. Never force. The rule: [Code, documentation and data](https://github.com/calderwong/hapa/blob/main/docs/CODE_DOCS_AND_DATA.md).
