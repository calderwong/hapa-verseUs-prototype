# AI competition review 01 — integrity, strategic attribution, and bounded operation

**28 November 2026 · independent source/evidence review, not a new model run**

**Reviewed baseline:** Versus main bec47c2c9b7a3c5e18e34bda0be4a269ff824295 (implementation through e1b50d9); Hapa Harness owner implementation 8274db0 (the current Harness branch also has a subsequent evidence-file restoration). **Governing scope:** Addendum 13, AI competition and learning v1, GitHub #9. **Review method:** read the pushed coordinator, run, budget, journal, reviewer, statistics, viewer, API, owner game-participant implementation, tests, response, manifests, replay-verification output and retrospective audit. No fresh native browser journey, local Nexus inference, own-Mac checkout, or Overwatch read was performed by this reviewer.

## Decision

**The first complete AI-vs-AI artifact pipeline is delivered at the reported and source-supported boundary.** Retain the design. Move to a short correctness/qualification pass before using the generated strategy axioms as actionable knowledge. Do not rerun the six existing games merely to prove the pipeline again. Product/strategic acceptance remains CJ's.

**Credited evidence:**
- Headless async coordinator uses the existing rules generator and recorded admission, rather than a second rules implementation. Two separate contestants can share a resident model, with explicit model-assisted-shortlist scope.
- Six actual local-model evaluation matches (one same-scenario seat-swapped model/model pair and four model/heuristic comparisons) are reported terminal and replay-verified. A separate interrupted witness is correctly reported nonterminal. Recomputed replays work without the inference owner.
- Four artifact categories are present: declared pre-outcome move explanations; replay; event-derived statistics; independently generated model post-mortems. One model-vs-heuristic game appropriately records the heuristic's own review as not-applicable rather than fabricating a model review.
- Evidence reports 214/214 Versus integrated checks and 130/130 owner tests, with one actual mid-call SIGKILL recovery witness; the recovery reservation defect was repaired in 36325c4. Tests were reported by the implementer, not independently rerun here.
- 196 local requests, ~191k reported input and ~50k output tokens, ~34 minutes of observed runs, 11 MB local journals, one outstanding inference request; no paid cloud calls.
- Model-versus-heuristic batch: 2–2, with the winner following the seat under each seed. Identical temperature-0 model contestants repeated the swapped game's 50 Ticks. These are pipeline witnesses, not evidence of model advantage or learning.

## Prioritized findings

### AI-R01 — P1: A failed factual review check still becomes an accepted review and publishes axioms

**Evidence:** src/hapa/competition/run.js finalizeMatch computes checkReview(review, pack, ...), but appends status: 'reviewed' whenever a review object exists, regardless of check.ok; then publishes lesson_proposed records unconditionally. src/hapa/competition/review.js implements the checks. The committed review-audit-retrospective.json flags **6 of 10** existing reviews (five miscredit heuristic-controlled funding/card/ability actions; two refer to opponent parties as their own, with one review having both). The originally recorded check caught only one. Most of the 29 published candidate lessons consequently lack an effective review-quality admission gate.

**Why it matters:** A citation to a real event proves that an event exists, not that the AI caused it. Incorrect role/producer attribution turns the proposed learning corpus into misleading advice.

**Required change:** Explicitly distinguish generated / received / structurally cited / factually flagged / accepted for lesson use. Put actual command and event producer IDs and seat/party ownership beside each relevant event in the evidence pack. Refine attribution checks and keep them versioned; do not claim exhaustive natural-language verification from regexes. Preserve invalid historical reviews and annotate them with append-only audit/correction records. Quarantine untrusted lesson proposals from any consumer, memory export or promotion. A flagged review must not be displayed as clean, nor may its lessons be auto-eligible.

**Acceptance:** A fixture review which credibly cites a real funding action but falsely calls it model-chosen is flagged and cannot yield eligible lessons. A review that calls enemy party IDs 'my party' is flagged. A clean review retains linked citations. The replay, stats and match remain intact regardless of review quality. Historical six flags surface without rewriting archived records.

### AI-R02 — P1: A flagged 'reviewed' report cannot use the existing review-retry route

**Evidence:** finalizeMatch in run.js skips any seat for which done.some(status === 'reviewed'), even when retrySeat was requested. Existing status marks flagged outputs 'reviewed'; tools/hapa/compete.mjs advertises review-retry. It therefore cannot repair a flagged recorded review through the documented operation.

**Required change:** Permit an explicit new review or audit attempt for an existing flagged report under a new ID, predecessor link, owner request, evidence/policy revision, and finite budget. Never mutate the old post-mortem or replay. Let the latest accepted report be distinguished from newest attempted report; an invalid retry must not hide the earlier accepted one. A review retry must not re-run the game. A heuristic contestant still correctly returns not-applicable.

**Acceptance:** Retry a flagged existing review using a fixture owner with a new review ID, compare attempts in the viewer, verify lesson provenance/eligibility, and show no new match decisions. Owner unavailable or budget exhausted leaves a clear pending/failed review rather than invented content.

### AI-R03 — P1: Frozen evaluation checks omit some behavior-changing configuration

**Evidence:** createRun records a profile/catalog fingerprint and owner capabilities including view digest, operation policy hashes, limits and model digest. runSchedule compares only provider digest plus explained/review booleans when deciding whether to resume. It does not compare the frozen game profile/catalog fingerprints against the current implementations before starting later scheduled matches; it does not compare owner policy/view, active participant admission, per-operation token/sampling policy or other capability details. For a resumed admitted match, playMatch checks the rebuilt session manifest and replays prior Ticks, which is valuable but narrower.

**Risk (source-supported, not reproduced live):** After a relevant owner policy, profile/content or source change, a new game in the same nominal frozen run may use different behavior without a new contestant comparison boundary.

**Required change:** Define a stable behavior digest containing exactly the game/rules/content/action-space/controller/observation/owner decision-and-review policy and serving configuration that affect outcomes. On run/resume, verify those before admitting new inference or new matches, while still allowing offline historical replay and viewing. Exclude dynamic status fields such as active/consumed counters. Record an explicit mismatch and leave the run intact; new configuration requires a new run/revision. If intentional source migration is supported for recovery, distinguish bugfix recovery from a clean frozen evaluation block and report it.

**Acceptance:** A fixture owner with the same model digest but a different decision policy hash, action schema, view digest, participant admission or token/sampling profile cannot silently resume the same evaluation. Changed profile/content is rejected before a new match. Unchanged model/profile resumes normally. Recorded offline replay still verifies.

### AI-R04 — P2: Reservations and resource caps have undercovered boundary cases

**Evidence:** budget.js charged('review') excludes reserved review tickets while remaining('review') uses charged. A new match's admission can therefore overlook unconsumed reservations from a preceding match when those are still pending/held. Ordinary sequential successful reviews settled before the next admission in the tested route, so the current fixture test with reviewCalls: 3 passes; it does not demonstrate this pending edge case. Default enforced limits cover games, Ticks, decision/review call counts, wall time and concurrency; run-level input/output token and storage ceilings specified in design §8 are not enforced.

**Required change:** Count every live review reservation toward review capacity while maintaining a separate dispatched/settled usage accounting. Test pending, unknown and resumed reviews across match admission and individual retry. Add finite input/output token and journal/storage ceilings with conservative handling of unreported usage and already-dispatched work; do not mislabel 'unknown' as zero or reclaim a backend slot merely because a client timed out. Preserve clean reason codes when refusing additional work.

**Acceptance:** Two matches cannot reserve more reviews than the run's limit, even when the previous two remain pending. Restart preserves the same accounting. Token and storage limits demonstrably stop new admissions without erasing existing artifacts; unknown usage remains unknown/held.

### AI-R05 — P2: Stop request can be lost between API Start and child startup

**Evidence:** host/competition-api.js returns 'started' after spawning a detached CLI. An immediate POST Stop creates the STOP file. At entry of tools/hapa/compete.mjs run, the child removes that STOP file before reading its intent. The API's response is an admission acknowledgement, not proof the run has started or stopped.

**Required change:** Use a run-generation/lease-aware start/stop record or equivalent monotonic state so a Stop arriving before the child checks is not erased. Start and Stop must be idempotent and truthful; label pending versus confirmed stopping/completion. Keep changes local to competition orchestration and avoid new unrelated process infrastructure.

**Acceptance:** Start then immediate Stop across a deliberately delayed child-start boundary results in no subsequent model requests, and a visible stopped/not-started state. A later explicit Resume works. Ordinary Stop during a live call respects the existing admission and recovery policy.

### AI-R06 — P2: Journal integrity is visible but not consistently an admission gate

**Evidence:** journal.js has a prev-hash integrity check and status exposes chainBreak. The hypercore open path caches existing records without refusing a detected break, and the local API reads the NDJSON projection into a MemoryJournal and exports replay/reviews without first rejecting a broken chain. The current positive test checks an intact chain, not the negative path.

**Required change:** Before continued inference, export, or a verified trust claim, check records' sequence, previous hashes, cross-artifact identity and required terminal evidence. A broken or mismatched mirror should be clearly unavailable/compromised, not quietly displayed as verified. Do not invalidate valid historical archives or assume a self-contained hash chain alone proves external provenance.

**Acceptance:** Mutate/drop/reorder one NDJSON record in a fixture; status exposes the fault, exports and verification reject or visibly quarantine it, and no inference proceeds from that projection. An intact Hypercore run continues and rebuilds its mirror.

## After these repairs: next strategic experiment

**No claim of improvement yet.** A true next comparison needs materially different contestant policies or adapters; the identical swapped model pair is a pipeline control, not evidence of skill differences. Prefer a small, frozen, distinct model-assisted policy-vs-heuristic baseline with several independently varied scenario pairs; then test a single explicitly proposed lesson capsule as a **new contestant revision** on held-out scenario pairs. Preserve exact policy/memory/candidate-generator identities, action/control attribution, seat splits, observed budgets and uncertainty. Do not grow a large benchmark grid before quality and budget boundaries hold.

The model currently chooses heuristic-shortlisted destinations and some prepared counter/pass decisions; only ~37–42% of alpha's commands in the four-game model-vs-heuristic batch were model-controlled. Broader cards/funding/formation authority is a later versioned adapter, not merely a prompt change.

## Product and delivery status

Viewer and controls exist for the local dev-host/CLI. They show a recomputed **2D replay**, not the normal 3D Hapa table, and are not packaged as a usable competition experience in the friend.9 installed app. A new installed competition entry / spectator mode is a subsequent product slice, not a reason to block the focused integrity pass. Do not confuse the local same-host rules simulations with P2P/WAN play or alter the pending human friend test.

**Review disposition:** AI-vs-AI MVP pipeline accepted as technically implemented at the reported boundary; **review/lesson trust and broad autonomous evaluation are not accepted**. Issue #9 stays in review; CJ accepts overall outcome. The next assignment is [AI competition assignment 01](2026-11-28-ai-competition-assignment-01.md). Evidence remains linked at [implementation response](2026-11-28-ai-competition-response.md) and [run packet](evidence/2026-11-28/ai-competition/README.md). Use Loose Screws, source-pinned focused cases and one integrated gate after assembled changes.