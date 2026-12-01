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
