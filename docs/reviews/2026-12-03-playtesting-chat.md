# Playtesting chat and in-game credit — December 3, 2026

Requested: visible email status and mid-game attachment; left-side avatar chat; exact
comment positions; @ piece tags from menu or board; Hypercore conversations and credit;
anonymous avatar reminder. Implemented for the public Silicon Nexus game path.

Board anchors store a replay recipe, fingerprint, open Tick/locked plans and answered
choices, deduplicated per position. Review reconstructs and verifies the fingerprint;
it does not mutate the live match. User comments are durably saved before inference.
Stable message IDs prevent duplicate dispatch after ambiguous HTTP responses.
Opening records retain original tester data; later email uses tester_attached events
and applies to the whole game. Emails stay out of public offers, model input and
ordinary replay exports. Hypercore also stores board_anchored and chat_recorded events.

Harness adds bounded game-chat with no tools, private memory, or match authority.
Chat shares the single Nexus FIFO worker with moves (eight games; up to sixteen queued
move/chat requests). Limits: 128 user turns/game, 2,000-character input, 1,200-character
reply, last 12 messages in model context, 60-second provider deadline. On interruption,
feedback survives and the reply is explicitly marked interrupted, never blindly retried.
A completed but unacknowledged Harness reply is retained in Harness and not automatically
reconciled into chat by this version.

Storage remains inside the existing 128 MiB Nexus budget: 2 MiB session files, at most
900 KiB playtest metadata/session, no per-message board copies or media copies.
Source/runtime staging under 4 MiB; bounded tests under 16 MiB; one private rollback
generation retained after acceptance (under 16 MiB). No main Harness restart.

Verification: npm run check passed 312 tests plus bot/native-peer smoke and build;
13 affected Harness participant/chat/recovery tests passed. HTTP integration verified
private credit, message idempotency, tagged board reconstruction, two host restarts,
Hypercore round-trip and exclusion of email from model/public/session projections.
Live browser preview: Leo answered a tagged castle comment in 13.2 seconds; mid-game
email attached; reload/resume preserved both; after advancing to Tick 2, View board
restored the comment's Tick 1 tactical position. Both menu and board-click tagging
worked. A browser download observation stalled; replay content is also available via
the operator exporter. Public deployment acceptance is recorded in the task handoff.

Operator: `node tools/hapa/nexus-testers.mjs --redacted` reports credit-linked comment
counts and core references. `node tools/hapa/nexus-testers.mjs --replay nx-ID` exports
conversation/position JSON without email for the lobby reviewer. Default tester listing
contains private emails; do not publish it.

Discovery reuses authenticated locators for ten minutes, with fresh signed offers
on each status check, and a pinned-host verified bootstrap locator when rendezvous
rate limits. Failed offers invalidate cached locators. No trust-key bypass.

Human acceptance remains separate. Earlier desktop/P2P assignments are unchanged.
