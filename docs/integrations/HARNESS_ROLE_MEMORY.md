# Optional role-scoped Harness controller

Assembly checkpoint,2026-12-01. Existing gameplay semantics, heuristic fallback,
legacy packet-only controller and separate61290Harness deployment are unchanged.

`ModelDecider` accepts an optional `roleBinding`: the exact receipt returned by
Harness `game-role-bind`. It contains the Avatar, project, match, seat, session
epoch, role and generation. The controller only submits scoped decisions when
that receipt names `hapa-versus`, the current match/epoch/seat and `opponent`.
No memory bodies enter the game packet. The Harness separately retrieves current
permitted memory through its owner and rechecks role/source policy.

`setRoleBinding(receipt)` fences pending requests before requesting cancellation.
The controller also retains its existing match epoch, Tick, state, input digest,
single-consumption and shared legal-plan validation. Scoped receipts must match
the exact role ID/generation and successful single-call proposal outcome. A
coaching binding cannot drive the opponent controller. Clearing a binding selects
the original packet-only path; it cannot preserve a previous memory context.
Disposal and role switches use the existing cancellation handles, with no retry,
new process, GUI launch or background worker. Per-request role snapshots are
released with their diagnostic receipts.

15focused tests pass (1283ms): existing model-decider cases plus optional scoped
routing/legal realization, cancellation-ignoring late response, wrong epoch/role
and mismatched role receipt. Transport is synthetic; rules and admission are real.
Harness source14321f1 implements the corresponding owner contracts and passed147
runtime tests plus6focused checks after final provenance/held-result additions.
No live role-memory decision or full T19/T29 acceptance is claimed here.

Next attach the exact live role receipt in the declared consumer. The normal
table constructor/proxy still uses the existing packet-only configuration;
this source addition does not silently redirect it, restart61290or publish an
executable. Bounded headless live attachment, normal UI routing, meaningful legal
actions, stale rejection and human acceptance remain separate work. Reuse passed
rules/network/packaging evidence unless the connected change invalidates it.

Owner: Hapa Versus for rules and admission; Hapa Harness for role generations,
model transport and recovery; Second Brain for filtered canonical memory. Calder's
ongoing Harness board-drain authorization covers this local integration. The
platform granted write access to this source, its focused test and this document
for the current turn only; no durable/session-wide filesystem grant was confirmed.
No Versus push is authorized or performed by this checkpoint.

Provider refusal labels now distinguish an authentic scoped refusal from a wrong
role/request receipt. A matching refusal, including zero-dispatch refusal, keeps
the fallback and original cause; it cannot admit a supplied proposal. This fixes
the misleading mismatched-receipt label seen during live Harness qualification.
The three retained live attempts through sourcec6aed20 admitted no model action;
normal UI attachment and full acceptance remain open.
A fourth attempt through Harnessa61e401 subsequently admitted two legal destination
commands in one Tick, verified its real rules replay, and rejected duplicate use,
stale state and saved-result retrieval after switching to coach.8666measured and
reported input tokens,52output,zero reasoning,64506ms. This is headless attachment
evidence, not a complete match, normal UI journey or human acceptance.
The refusal-label correction passes16focused controller tests; an initial guard
wrongly applied to legacy null bindings was corrected before this checkpoint.

## Normal local UI attachment (source assembly)

The setup selector adds **Red with permitted memory**, separate from the existing
packet-only mode. It opens one exact opponent session, shows preparation/decision
progress, retains the heuristic fallback and offers **Use heuristic for this match**.
Leaving, replacing or finishing the match closes the role; close can fence a pending
open before its owner read completes. No source body or token enters the browser.

The contributor host reads one private `.data/harness-memory-owner.json` with
`{ "url": "http://127.0.0.1:61237", "tokenFile": "/absolute/owner/operator.token" }`
at configuration load. No file means a truthful unavailable/fallback state. The
existing61290default stays unchanged. The desktop host uses the same route table
and an optional `harnessMemory` entry of that shape in its existing owners.json.
Only game-role-open/close/decision/result, cancellation and status are forwarded;
mount packs, arbitrary role changes, author memory and write operations are absent.
No owner service/model is started or loaded. Local browser/desktop execution and
full human acceptance remain separate from source assembly and focused fixtures.

The assembled UI passes the full check equivalent:241serial tests, seed2/80Tick
heuristic smoke with replay verification, two isolated loopback peers with equal
final state, and production Vite build. Peer storage is isolated; existing match
data was preserved. Aggregate build/check artifacts44,482,560bytes under128MiB.
Harness60d39bf is deployed on original61237 (PID3846; captureepochv31), with152
runtime tests passed. The real5199host opens an exact Red opponent session,
returns metadata only, reuses it idempotently, closes it and refuses later opens.
A first checker used JSON property order for equality; a separate structural
comparison confirmed the values. Both reports are retained by Harness.

Rendered browser qualification confirmed selecting the new mode, starting Tick1,
visible heuristic attribution when the task model is unloaded, using the heuristic
switch and returning to setup. The owner recorded game_role_model_not_ready with
zero model requests; the session closed at generation2. A separate model-ready UI match admitted four legal orders (two supply and two
movement):8676input/52output/zero reasoning,72629ms,one model request. Switched
subsequent play to heuristic before advancing; Tick1 resolved and its downloaded
16,724B browser replay verified against owner rules. Session closed at generation2.
Evidence is Harness evidence/role-ui-model-live.json. Fullmatch, normal post-match
publication, desktop executable execution, T19/T29 and CJ acceptance remain open.

## Explicit post-match result flow (source)

Finished local role-memory matches now expose a verified public-evidence review,
separate proposal retention, and one bounded sync step per press. Saved result
inspection never re-infers. Setup offers recovery shortcuts after reload; at most
8 metadata references/8192bytes, no replay/source body/token/review text. Unknown
outcomes stay recoverable; full shortcut storage refuses new review admission.
The narrow host route adds only session-bound review/result/cancel and memory/
step operations. No arbitrary mount, author read, namespace or memory text.
Full integrated check passed244tests, replay smoke, two-peer agreement and build.
Eight final client tests cover bound Window fetch, null-free rendering, scoped
recovery, no repeat inference, closure and storage refusal. Five Harness session/
transport tests pass; real publication qualification is running. Calder’s existing scoped Red write grant
covers explicit generated proposals, not hard canon or other Avatars.

Live correction: the first browser review failed before dispatch because native
fetch was called with the client object as receiver. Default transport now calls
it through globalThis; a regression fixture checks that receiver. Null children
are filtered before native replaceChildren, eliminating literal null text. That
first34-Tick replay is retained; owner lookup correctly reports not_admitted for
its client-only shortcut. An admitted intent without a receipt remains unknown.
No review inference or Avatar append occurred for that first failed request.

Second live normal34-Tick game completed with testApassing and RedBheuristic
winning. One model decision was cancelled, no model move admitted. One explicit
review reached120001ms deadline, usage unknown,1model call,0memory jobs. Exact
saved-result read after reload reused that receipt. The UI now says the review
reached its time limit and produced no usable proposal; no raw state code or
literal null text. Five status/client tests pass. Evidence: Harness
role-postmatch-browser-review.json. Normal UI source/memory publication and return
conversation remain unfinished. Do not repeat this consumed review ID or infer
success from implemented controls. Next diagnose provider latency before a newcall.

## Current coaching and rendered publication — 2026-12-01

This supersedes the unfinished normal-browser publication statements above;
earlier evidence and limitations remain separately attributable.

With Red selected and heuristic play, Orders offers optional coaching. The
coaching controller receives the public state plus a volatile private planning
note (2000characters), shows a suggestion and never submits human orders. Switching
to opponent clears note/advice, confirms closure, then opens a fresh role for the
opposite seat. The current published plan stays intact; model play starts next Tick.
Unconfirmed closure holds the transition; an explicit retry repeats the same
idempotent close. No automatic retries, model loads or new service launches.
Stop/leaving/state change fences late advice. Notes are absent from replay,
post-match evidence and the fresh opponent packet. Public hands remain public.

Harness1f14c02 adds optional coach session and cross-seat active-role refusal to
both owner entry points, plus increasing generations for reopened closed seats.
Original owner61237/PID45637 runs two reviewed role modules over1f3af9e with UI8c090f9;
separate61290unchanged.161Harness tests passed.249Versus serial tests, replay smoke,
isolated peer agreement and production build passed; subsequent status wording
after explicit heuristic switch syntax-checked.

Actual normal browser match local-hapa_open_10x9_v3_07-1-mx4km07p:
coach60150ms/6968input/43output left human orders unchanged; fresh opponent65809ms/
8667input/42output admitted3orders on Tick2. Explicit switch to heuristic for later
play; test human passed. Bcaptured capitalTick31;25893B replay verifies and contains
no coaching note. Normal result-panel review57030ms/1764input/136output succeeded;
explicit retain/sync visibly committed source462 and generated proposal1089,
game-memory:cfdd6b7c1c77d16a517654c8dbef49724c3b16242295cd970801c9875569359d.
Owner readback/source digest/retrieval verified; subscriber not_dispatched. No
hard canon or other Avatar writes. Harness evidence/role-coach-live.json and
role-coach-memory-live.json retain exact receipts and qualification boundaries.

FullT19 hidden artifacts/shared Blue/native-resume paths, desktop executable,
full-model match and human acceptance remain open. This test is a connected
coaching/opponent/review/memory journey, not those broader claims. Existing
Harness return-conversation UI qualification remains reusable. Private Harness
publication is authorized; this Versus source remains local, no push authorized.
