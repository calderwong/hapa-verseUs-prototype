# Play Hapa Versus in your browser

**Play:** https://calderwong.github.io/hapa-verseUs-prototype/

No install, account, extension or download. A laptop or desktop browser with WebGL 2: current
Chrome, Edge, Firefox or Safari. Phones and tablets are not supported yet (right-click, Card drag
and camera gestures have no touch equivalents).

## What you play

Choose **Red**, **Thor** or **Leo** in the lobby, then choose who makes their moves:

- **Stock bot · Runs in your browser.** Programmed tactical rules; always available without a
  Nexus connection. All three have their own bundled animated Mesh Avatar and captions.
- **Silicon Nexus · Model-assisted.** A local model chooses legal movement and counter options;
  the heuristic bot handles the rest. Each avatar plays with its own local model: Red with
  Qwen4 35B-A3B, Thor with Ornith 1.5 35B-A3B, Leo with Inkling 2 Mini (see
  [Nexus avatars with their own local models](../integrations/nexus-avatar-models.md)). The tactical
  policy, rules, fallback and decision queue are the same for all three, and avatar choice also
  selects the figure and its Nexus chat identity/voice. Chat personality does not change game rules
  or heuristic tactics.
  Availability and any fallback are shown explicitly. A failed reservation keeps your selected
  avatar with the browser bot and explains the change.

Red uses `red-pose-art@2026-11-02.1`; Thor uses `thor-feline-assisted@2026-11-17.1`;
Leo uses `leo-canine-assisted@2026-11-17.1`. Their owner renderer modules are bundled unchanged.
Thor and Leo's five runtime images each use WebP renditions at original dimensions with alpha;
source digests and transforms are recorded in `demo-media/MANIFEST.json`. Reference art is excluded.
Nexus chat offers optional device read-aloud; the avatar’s own voice is not bundled. Resuming a Nexus game retains its original avatar.

## Optional tester credit

For a Silicon Nexus game, you may enter an email under **Email capture · optional tester credit**.
Starting the game attaches that unverified email privately to its Hypercore replay so Calder can
recognize testing contributions later. Leave it blank to play anonymously. This is not a mailing
list signup and does not publish your email or grant permission to publish it as your credit name.
Browser-only heuristic games do not submit this field.

**Remember on this browser** saves a first-party cookie for 180 days, scoped to this prototype.
Uncheck it to play without remembering the email; **Forget saved email** clears it immediately.
Previously submitted replay records remain unchanged. Cookies may be blocked or cleared by your
browser. Resuming a game keeps its saved credit. An anonymous game can also attach an email mid-game using the indicator above Chat.
Your email is excluded from public game activity, the model and ordinary replay downloads.

## Shared Nexus activity and response time

The fixed header shows **Nexus · active games / 8 · queued decisions**. Open it to see anonymous
simultaneous games, their Tick, and which avatar is thinking or waiting in the queue. This panel is
available in the lobby and during both local and Nexus games; it does not expose other players' moves.

Up to eight Nexus games share one model worker. Decisions wait in arrival order instead of falling
back merely because another game is using the model. There is no daily game cap. A queue wait is
bounded at ten minutes; model timeouts and failures still produce an explicitly labelled fallback.

During your Nexus game, the header shows your last response's total time, queue wait and model-service
time. **Details** and the shared activity panel include median and p95 over up to 32 recent model
requests. These are observed timings, not estimated completion times. Older decisions can have a
known total with unknown queue/model components. **Details → Connection diagnostics** separately
shows HTTP and connection failures. Refreshing the page and choosing **Resume my Silicon Nexus game**
retains the same host game.

## Controls

| Input | Action |
| --- | --- |
| Left click | select a party, member, territory or Card |
| Right click | set the selected party's destination |
| M | show the selected party's legal destinations |
| 1–9 | your Card in that home column |
| U / B / C | Supply, Burn or Ability with the selected Card |
| Ctrl/⌘ + Enter | Ready |
| Left-drag · Right-drag · Wheel | pan · orbit · zoom |
| ? | help during a match |

The guided first turn (on by default) covers the two victory conditions, territory minting, the
three uses of a Card, movement and Ready. It moves on when you actually do each step, and you can
skip it at any time.

## Music

Three recordings from Calder's *Dear Papa* / Echo Album ship with the page and play without any music
service. Sound starts only when you choose **Sound on**.

| Title | Album / track | Recording ID | Credits |
| --- | --- | --- | --- |
| Red | Dear Papa (Echo Album), track 10 | `b7ad6369-3021-4846-9dd3-686b38ca7d47` | by Calder; made with Suno (chirp-fenix v5.5) |
| Blue | Dear Papa (Echo Album), track 13 | `c87baea1-2adb-48ff-9c7e-54e4fb5a93f4` | by Calder; made with Suno (chirp-fenix v5.5) |
| Green | Dear Papa (Echo Album), track 15 | `15a21f6c-6fbe-4f32-81cb-62e251d04699` | by Calder; made with Suno (chirp-fenix v5.5) |

Terms: shared by the author, Calder, for listening in this demo. The demo grants no other licence.
The owner record names a Creative Commons status without stating which licence. The exact files,
digests and lineage are in [`demo-media/music/playlist.json`](../../demo-media/music/playlist.json).
Keep is not shown in the demo: a browser cache is not a saved Music Library recording.

## How the page is built

- `npm run demo:build` builds `dist-demo/` with `vite.demo.config.js`, using the GitHub Pages base path
  `/hapa-verseUs-prototype/`. The [Pages workflow](../../.github/workflows/pages.yml) builds,
  checks (`tools/hapa/check-demo-dist.mjs`) and deploys each change to `main` that touches the game.
  The deployed build revision is shown at the bottom of the lobby.
- The engine comes from [`vendor/lumina-runtime/`](../../vendor/lumina-runtime/README.md): a pinned,
  byte-identical MIT export of the Luminati modules Versus imports. A clean checkout therefore
  builds without access to the private engine fork.
- All media comes from [`demo-media/`](../../demo-media/MANIFEST.json), one allowlisted web rendition
  set produced by `tools/hapa/export-demo-media.mjs`. Originals stay with their owners.
  - Red's renderer modules are copied byte-for-byte.
  - Red's pose art is re-encoded as WebP (quality 92, same pixels and paths), with each source
    digest recorded.
  - The songs are copied byte-for-byte.
- The public page never calls Harbor, Mesh Avatar, Builder, the Music Library, Harness or any
  local owner route. A Silicon Nexus game reaches Calder's computer only through the narrow demo
  session service described in [the integration checkpoint](../integrations/IMPLEMENTATION_CHECKPOINT.md).

## Hosting Calder's local agent (Silicon Nexus)

This section is for Calder only. Visitors cannot turn hosting on.

1. **Start the avatars' models and the Versus Harness supervisor.** The three MLX model hosts start from the Harness checkout (`scripts/start-mlx-game-host.sh qwen4|ornith|inkling`); any LM Studio model must already be loaded. The Nexus host never loads a model.
2. **Start the host:** `npm run nexus:host -- serve --tunnel`. This runs one process on 127.0.0.1:5310 plus one outbound Cloudflare quick tunnel, and publishes the host's signed address.
3. **Offer games:** `npm run nexus:host -- offer on`. The lobby shows "Available" within about 10 seconds.
4. **Control hosting:**
   - `npm run nexus:host -- pause` or `resume`;
   - `drain`, to finish current games and take no new ones;
   - `stop`;
   - `offer off`.

   These settings persist across restarts. `status` shows the live state.

Limits (in `~/.hapa-versus-nexus/policy.json`):
- up to eight games at a time, with one model request in flight and a FIFO decision queue;
- 160 model requests per game, 80 Ticks, and no daily game cap;
- 3 reservations per visitor connection per hour;
- session records capped at 128 MiB. At the cap the host stops accepting; nothing is deleted automatically.

The quick tunnel's address changes when it restarts; the page finds the new address through the signed pointer.

### Keeping it running, and knowing when it's down (Dec 6)

The Dec 6 outage happened because every part had been started from one agent session, and all of them stopped when that session ended. Silicon Nexus now runs as six macOS launchd user agents (`ai.hapa.versus.*`), independent of any terminal or session:

| Agent | What it runs |
| --- | --- |
| `model-qwen4`, `model-ornith`, `model-inkling` | Red's, Thor's and Leo's MLX model hosts (Harness `scripts/start-mlx-game-host.sh`) |
| `harness` | the Versus Harness on 127.0.0.1:61290, with its game config and Second Brain capture config |
| `nexus-host` | `nexus-host.mjs serve --tunnel` |
| `watch` | the watchdog, once a minute |

The first five start at login and restart within seconds if they exit. Hosting policy is unchanged: `offer`, `pause`, `drain` and `stop` still work as above.

**Commands:**
- `npm run nexus:services -- install`: write the agents and start them (rerun after moving a checkout);
- `npm run nexus:services -- status`, `restart <name>|all`, `uninstall`;
- `npm run nexus:watch -- status`: whether visitors can start a game now, which part failed, and the recent changes;
- `npm run nexus:watch -- test`: show a test alert.

**What the watchdog checks:** it runs the page's own check (the signed pointer, then a fresh signed offer through the tunnel, verified against the key in `demo-nexus.json`), plus each local part: the three model hosts, the Harness and the host on 5310.

**When it alerts:**
- **Down:** after two failed checks in a row (about 2 minutes) while hosting is on. A macOS notification names the failed part, and it repeats every 6 hours while still down.
- **Back:** when the page can start a game again.
- **Never:** when hosting is off on purpose (`offer off`, `pause`, `drain`, `stop`).

**Phone alerts (off by default):** create `~/.hapa-versus-nexus/watch-config.json` with `{"ntfyTopic": "<a long random name>"}` and subscribe to that topic in the ntfy app. The alert text names only the failed parts.

**Records:**
- the state: `~/.hapa-versus-nexus/watch.json`;
- every change between up, down and off: `watch.log` in the same folder;
- the services' logs: `~/Library/Logs/hapa-versus-nexus/`.

**Limits:**
- If the Mac is asleep, off or offline, nothing on it can send an alert. The page itself still shows "Not connected".
- The model hosts start through `tools/hapa/nexus-run.mjs`, so they inherit Node's existing access to the Documents folder. Started directly by launchd, macOS refused `/bin/sh` access to that folder, and a new grant would mean another OS prompt.

## Playtesting chat and saved positions

Silicon Nexus games have a compact **Chat** panel on the left. Its indicator says
**No email · Add email** or **Email attached · tester credit**. You can attach an email
at any time; that credit covers the whole game, including comments already made.
Anonymous players receive an avatar-caption reminder and highlighted Add email button.

Write a comment and press **Send** (or Enter; Shift+Enter adds a line). The selected
Red, Thor or Leo responds through Silicon Nexus. Its reply shows elapsed time. Chat
shares the move queue, so it may wait behind another player's decision. The model sees
the latest 12 conversation messages plus the saved board and tagged pieces; it has no
tools or authority to change the game. Replies can be mistaken.

Type **@**, choose **@ Piece**, or arm **Pick on board** and click a piece. Tags refer
to stable piece IDs in the position captured when you begin the comment. Esc cancels
picking. Each message's **View board · Tick …** opens its saved tactical board, with
tagged pieces highlighted and inspectable. This is a read-only historical view;
returning to the live game preserves its current position.

Chat messages, avatar replies, board anchors and mid-game credit events are appended
to the private Hypercore replay. Download replay includes the conversation and saved
positions but excludes email. In the lobby, **Open playtest replay** opens a downloaded
JSON replay for later comment/board review. Chat is private to that game and its
operator, not the public simultaneous-games list. Optional read-aloud uses an available voice on your device.

Each game permits 128 player comments (2,000 characters each), up to eight tags per
comment and one pending reply. Already saved feedback survives refresh/restart; an
interrupted reply is labelled instead of silently sent to the model twice.

## Reading and hearing Nexus answers

Nexus answers open beside the avatar in a persistent, scrollable **Nexus reply** panel.
The full answer stays available through game reactions and new turns. Collapse it with
**−**, reopen through the avatar name or **+**, and choose **Read answer** on any chat
message to revisit it. Resuming restores the latest answer without speaking automatically.

**Read aloud** uses a local voice supplied by your browser/device, not Red/Thor/Leo’s
identity voice or a Nexus voice service. **Read-aloud options** lets you select a device
voice and opt into reading new model replies automatically for this match. It defaults
to off. **Stop reading**, switching answers, leaving the game or closing the page cancels
playback. Text remains available when speech is unsupported or fails. Only voices the
browser identifies as local are offered; no generated audio is saved.


### Avatar identities and rules help

Nexus chat has distinct, grounded prompts: Red is a direct tactical partner from
HSS Red Forge; Thor is The Oranginal, a curious orange British Shorthair with a
wry voice; Leo is The Dig-Lamp/Archivist, a patient white Pomeranian who explains
step by step. Registered identity facts are adapted into authored game dialogue,
without accessing private memories or changing owner canon.

All three receive the current public-demo rules: victory, one Ready per Tick,
active columns, Supply versus Speed, Card uses, Mana and formations. They answer
the latest question and can explain tagging, saved-board comments and optional
email credit. They see the comment's limited board snapshot, not full legal-move
or resource data, and should say when a specific tactical answer needs the
piece/Card inspector. Their explanations can still be mistaken.

The server-owned prompts live in Hapa Harness's `src/game-chat-prompts.mjs`,
revision `hapa.versus.avatar-chat/2`. Harness receipts retain the selected avatar
and prompt digest. These instructions guide conversation; the rules engine
continues to validate every move. Local device read-aloud remains optional.
