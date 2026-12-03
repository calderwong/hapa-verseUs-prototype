# Optional tester email and private Nexus replays — 2026-12-03

Calder requested optional email capture, browser-cookie persistence across sessions, and attachment
to the Silicon Nexus game's Hypercore replay for later tester credit. Starting source d17b658 was
clean. The inspected Nexus path used JSON recovery snapshots, not the desktop/competition Hypercores.

Implementation scope: optional email + versioned purpose notice; 180-day project-scoped SameSite
Strict Secure cookie on HTTPS, explicit remember and forget controls; server validation; private
incremental Hypercore replay records containing one opening (manifest, avatar and optional tester),
resolved ticks, model decision receipts and final outcome. No email in gameplay manifests, model
inputs, public offers, event streams, activity lists, ordinary replay downloads or transport logs.
Email is user supplied and unverified; it never establishes an authenticated identity or marketing
consent. Forget removes the browser cookie, not previously submitted records.

Durability/placement: retain the existing JSON recovery records as a durable outbox, append core
records once and rebuild the compact index on reopen. Await archive durability before successful
match-call responses. Hold new games on storage failure, and reconcile only new-format outboxes at
startup; no retrospective email or historical bulk migration. Actual core storage is private under
~/.hapa-versus-nexus/replays, alongside the existing bounded local game catalog (not media).
The 128 MiB aggregate host cap now counts sessions, core/tree/WAL, key/policy/control files and
index/temp overlap; append reserves 1 MiB overhead, caps blocks at 512 KiB and snapshots at 2 MiB.
At most 16 coalesced pending game snapshots (32 MiB RAM), one archive writer, eight live games, one
model worker. Existing source/dist budget unchanged; no new media, paid service or background task.
One coherent pre-change private rollback is retained within 16 MiB during replacement; no full-media
copy. Source rollback d17b658 plus private state snapshot. Existing host/tunnel handles are replaced
once only after no model request/locked turn remains; archive flush gets a five-second shutdown
window and the durable outbox reconciles interruption. No new Terminal/browser polling windows.

Operator use: `node tools/hapa/nexus-testers.mjs` lists captured emails with game, avatar, outcome and
Hypercore key/opening-block reference; `--redacted` omits email values. It reads private projections,
not a public endpoint. The Hypercore is not joined to a swarm or replicated by this feature.

Targeted verification passed: email/notice validation, anonymous reservation omission, cookie
encoding/expiry/scope/forget/blocked-storage behavior; actual Hypercore block readback and replay
verification; concurrent-game separation; two idempotent reopen cycles; explicit write-cap failure.
The HTTP fixture host proved end-to-end capture, anonymous play, resolved Tick replay, two host
restarts, and exclusion from offer/snapshot/events/model payloads/logs (no real model used).
Browser preview verified readable purpose/remember/forget UI, rejected invalid email before any
reservation, and disabled capture for local heuristic games. Existing board checkout unavailable;
no board write is claimed.

Final qualification: source ca0495cf8acf8022f07e1002138148077438fd5b deployed successfully through
GitHub Pages run 47231218853. The live public journey started a synthetic-email Thor game, showed
private replay-credit confirmation, resolved a Tick and left the test match. Its private record
matched the fixture; Hypercore index references opening block 4, one Tick, two decisions and finish
block 8. A fresh browser tab had the email field populated (the browser tool masks its value);
Forget cleared it and it stayed blank after reload. Test tabs were closed; the synthetic cookie
was removed. No other player's match was ended.

The full check ran 312 tests: 311 passed, including the new HTTP capture/recovery test. The existing
online-native two-runtime finalization test timed out; the same test timed out again in isolation.
Its failed child retained sockets and was stopped by exact owned PID. No further rerun was made.
Bot smoke, separate-process peer smoke, production build and distribution privacy/media checks
passed. This is a known unresolved native-peer check timeout, not a claim that the whole check passed.

The existing host was replaced once at an idle boundary, retaining its JSON game state and policy.
Its tunnel's existing bounded retry path recovered on attempt four after three exits; the cause of
those transient exits is unconfirmed. No extra host restart was performed. Source rollback d17b658
and the complete verified pre-email private snapshot remain; the older pre-avatar rollback was
retired only after verifying the successor includes all prior paths and live acceptance passed.
The feature is live. No requested email-capture behavior remains unimplemented.

