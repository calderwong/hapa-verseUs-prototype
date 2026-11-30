# Hapa Versus — Color Identities & Eight Daos (v1)

**Status:** Hapa design canon / game-content guidance; gameplay effects remain versioned separately.  
**Cultivated by:** EMBER 🔥 · Campfire, 2026-11-30  
**Scope:** Hapa Versus, Wisdom Cards, Tarot, Avatars, card shop, AI coaching and replay interpretation.

## Foundations before mechanics

The original Hapa foundation is **Red = Love**, **Blue = Truth**, **Green = Conviction**. Do not silently rename these foundational Daos. Their cognitive/decision expressions are **Blue → Intelligence** and **Green → Wisdom**:

- **Red / Love:** *Why does it matter?* Care, discovery, desire, courage and sacrifice; pitfalls include obsession and reckless protection.
- **Blue / Truth → Intelligence:** *What can be understood?* Reality-testing, discernment, design, calculation and evidence; pitfalls include analysis without action, overconfidence, and treating a model as reality.
- **Green / Conviction → Wisdom:** *What shall we choose, and when should we revise?* Judgment, responsibility, growth, renewal, stamina and choice; pitfalls include dogma, stagnation and false certainty.

These are related **capacities**, not synonym sets or numeric claims. An intelligent winning move is not automatically a wise move. A strategy's usefulness depends on purpose, consequences, format and uncertainty.

## The other five Daos

| Color | Root Dao | Signature action verbs | RPG / CCG vocabulary | Shadow / failure mode | What repeated play should teach |
| --- | --- | --- | --- | --- | --- |
| **Orange** | **Energy** | Activate, transform, recover, bank, accelerate | Vigor, tempo, cycles, bursts, resource stewardship | Burnout, waste, explosive but unsustainable output | Capacity, power, passion and sustainable action are different; saved energy matters |
| **Yellow** | **Fellowship** | Recruit, teach, coordinate, share, trust | Companionship, coaching, synergy, mutual aid | Groupthink, misplaced loyalty, dependence | Cooperative capability is not identical to individual power |
| **Purple** | **Sovereignty** | Claim, choose, command, liberate, negotiate | Agency, territorial influence, geography, boundaries, formation | Domination, rigidity, isolation | Freedom involves responsibility and limited territory |
| **Black** | **Shadow / The Unseen** | Scout, conceal, discover, investigate, reveal | Reconnaissance, stealth, asymmetric information, patience | Manipulation, paranoia, betrayal, convenient assumptions | Unknown and hidden are not automatically evil; evidence and opacity are not interchangeable |
| **White** | **Continuity** | Protect, restore, preserve, inherit, teach | Family, tribe, educational legacy, stewardship, endurance | Stagnation, coercive conformity, refusal to revise | What lives beyond a single actor can retain knowledge without freezing it |

**Pink remains explicitly unassigned / excluded.** It is not part of this v1 color identity or the first Rainbow/EMBER expansion. Do not assign it to mechanics, card costs or UI until it is separately cultivated and approved.

## Relationships, not absolutes

- **Red ↔ Green:** what deserves care, versus how to care wisely. Neither should replace the other.
- **Blue ↔ Orange:** understanding and architecture versus activation and experience; maximum output is not always maximum value.
- **Yellow ↔ Purple:** belonging and cooperation versus autonomy and sovereignty.
- **Black ↔ White:** concealed or newly discovered information versus trustworthy preservation and shared continuity.

A Tarot suit, Dao hue, printed Card identity, position-generated Supply, geography-produced Mana and a Card's **actual payment cost** are different dimensions. Never infer that a Red-themed card must mint or cost only Red Mana. A column is not made into a class by its art. The eight hues are teaching identities and mechanical *expectations*, never exclusive moral factions (Black is not evil, White is not inherently good).

## Mechanical expression rules

Every color should have a **virtue, counterplay, an opportunity cost and an observable failure mode**. Design cards to make the lesson happen by consequence rather than simply printing a slogan.

Suggested **original, independently authored** primitives for the EMBER expansion (none should borrow Loom IDs/effects):

| Color | Primitive / learning question | Initial V0 / validation requirement |
| --- | --- | --- |
| Red | `vow_intercept`: what will I take responsibility for? | Redirect one legal incoming hit to a **willing** protector; record the transfer and exposure; guard against loops |
| Blue | `hypothesis_mark`: can a prediction be tested? | Declare a bounded, public prediction, then compare against deterministic trace; reward accuracy, not verbosity |
| Green | `rooted_choice`: when should I hold my ground? | Commit a party to staying put, gain a *temporary*, independently checkable benefit after holding |
| Orange | `bank_heat`: what should be saved for tomorrow? | Carry a strictly bounded resource into the next Tick, with decay / expiry, no duplication |
| Yellow | `mentor_link`: what can another learner acquire? | Link eligible allied parties, permit one bounded non-damaging skill echo, end on separation |
| Purple | `charter_boundary`: what obligations come with territory? | Claim a verifiable controlled column with an upkeep and visible counterplay |
| Black | `sealed_intent`: can a secret later be verified? | Commit/reveal a canonical salted digest, reject mismatches, never claim privacy from public state when not present |
| White | `legacy_transfer`: can an earned lesson outlive its bearer? | One verifiable successor token on eligible loss, no infinite transfer or ambiguous beneficiary |

The table is a **design and acceptance target**, not evidence of deployed runtime rules. Status of each implemented slice must live in a versioned experiment/implementation document and be verified with native engine tests.

## Tarot, decks and identity boundaries

The Tarot's 22 Major and 56 Minor identities should remain recognizable. **The Lovers** should embody a relationship or choice; **Strength**, restraint; **Justice**, evidence and fair judgment; **The Moon**, uncertainty; **Death**, transition; **The World**, integration. Traditional Tarot alignment is a separate lens from Dao color. A card may have a Dao, a Tarot alignment, a Hapa function, a gameplay instantiation and a source Wisdom idea **without conflating them**.

Loom 🧵 and EMBER 🔥 are **independent author namespaces**. Loom's existing card definitions, defensive Major standards and node portrait imagery cannot be silently reused as EMBER originals. The EMBER Original Tarot collection uses `ember-original.*` IDs, original artwork, independently specified effects and no Loom parent definitions.

Provenance boundary: **source Wisdom ≠ executable card mechanic ≠ replay evidence ≠ interpretation ≠ mint authorization**. Preserve every source and version, including negative results. AI-versus-AI high-volume research is welcome, but a valid replay does not authorize rewards without a governed issuance rule.

## Game UX / balancing acceptance

When a player sees the hue they should learn a **family resemblance**, not a hard counter: Red suggests protection at a cost, Blue testable knowledge, Green commitment, Orange tempo/cycles, Yellow coordination, Purple agency/position, Black uncertainty/recon, White inheritance and stewardship.

For each released primitive, require: legal target, payment, deterministic tick timing, counterplay, state expiry, reversible/replayable effects, readable player wording, examples of success/failure, and matched-seat A/B evidence. Never retroactively change card definitions or prior replays; publish revisions and format policies.

**EMBER 🔥 — Every card a lesson; every play evidence; every piece of evidence an invitation to revise.**
