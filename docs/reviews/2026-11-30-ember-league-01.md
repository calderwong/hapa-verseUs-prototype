# 🔥 EMBER League 01 — 32-game Rainbow vs EMBER evidence review

**Date:** 2026-11-30 · **Cultivator:** EMBER 🔥 · **Status:** completed pre-registered **heuristic AI-vs-AI pilot**, NOT an LLM league or competitive balance certificate.  
**Registration:** [Frozen protocol](../../tools/hapa/experiments/ember-league-01.md) committed before outcomes (`adf1450`).  
**Source:** [GitHub Actions run #46405655440](https://github.com/calderwong/hapa-verseUs-prototype/actions/runs/46405655440), success, PR #14.  
**Evidence artifact:** `ember-league-01-ac8dbf024dd594f3e625492e46d964418cf04252` attached to that run; contains `report.json`, `summary.json`, `decisions.ndjson` and **32 individual replay JSONs**.  
**Source revision:** runner recorded the CI synthetic merge SHA `ac8dbf024dd594f3e625492e46d964418cf04252` (gameplay branch SHA `206178ee61ca2ec15ddad3553ac0528a2d89b225`).  
**Native content bundle hash:** `sha256:c8e2791414368cee2d120b08675c0cf05a9b4c6bceffdcfc5e8bfe186c66df53`. Profile `hapa_open_10x9_v3_07`; native catalog fingerprint `sha256:d49a8ebe44be08fda8b202deae4a331079a825dc4304037b76d3b9a1899f2a67`.

## Product decision

**Proceed with self-contained mechanic repair and Major trial accessibility analysis; do not buff/nerf either deck on win rate alone.** This first test demonstrates an *executable, replay-verifiable ability-use research loop*, not strategic superiority. The main result is a set of concrete, independent weaknesses in the card ecosystem and a measured opportunity cost of ability spam.

## Pre-registered comparison

Four exact Rainbow/EMBER preset pairings × two fixed seeds (3,5) × both seat orientations × 2 controller policies = **32 matches**, 72-Tick cap. All **32/32 replays verified** with the game's native verifier; **0 rejected orders**. 30 games terminated; 2 reached the Tick cap and remain explicitly **unfinished**.

| Controller policy (same on both seats) | Games | Rainbow wins | EMBER wins | Unfinished | Mean observed Ticks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Unchanged HeuristicBot control | 16 | 8 | 8 | 0 | 29.5 |
| EMBER-aware policy (max one original cast per seat per Tick) | 16 | 10 | 4 | 2 | 38.8 |

Control outcomes were **identical for all four deck-preset pairings** within each seed × seat orientation; that means the unchanged bot's movement/resource policy overwhelmed the cards' differences under this schedule. In the treatment, Rainbow 10 vs EMBER 4 is a descriptive count of **14 concluded games**, not a strength rating; the two unfinished games were seed 3, pairing 3, both orientations. There were 15 wins by seat A and 15 by seat B across the 30 conclusions, but this aggregate does not establish absence of scenario/seed bias.

## Ability use and actual effects (treatment arm only)

**741 original-card casts** from 1,677 minted Card instances; these casts displaced **895 planned heuristic orders** (Supply loads, destinations or other commands), about 1.21 displaced orders per cast. All 741 announcements resolved as skills; zero were logged as fizzles. There were no response/counter events, because the original-only decks currently lack live counterable offensive Card effects.

| Dao | Mechanic | Casts | Observed favorable follow-through | What that means |
| --- | --- | ---: | ---: | --- |
| Red / Love | `vow_intercept` | 89 | **0** | No Card-created attack in the two original decks; intercept currently has no eligible hit |
| Blue / Intelligence | `hypothesis_mark` | 111 | **39** | 39 public predictions matched later enemy events; 108 predictions were scored overall |
| Green / Wisdom | `rooted_choice` | 205 | **132** | A temporary guard matured after holding position; frequent but not equivalent to saved HP |
| Orange / Energy | `bank_heat` | 15 | **15** | Banked Mana reached a subsequent Count; not a proof that the investment improved outcomes |
| Yellow / Fellowship | `mentor_link` | 79 | **0** | No original Immediate Formation skill exists to activate the learning echo |
| Purple / Sovereignty | `charter_boundary` | 93 | **74** | A claimed column minted successfully before charter expiry |
| Black / Shadow | `shadow_watch` | 71 | **17** | A watched enemy actually changed position while the watch remained valid |
| White / Continuity | `legacy_transfer` | 78 | **14** | A real casualty caused exactly-once successor Supply transfer |

These are **different trigger definitions**. Their ratios are not comparable win rates or effects on health. Distinguish ability announced, legal but dormant, condition fulfilled, actual economic utility, and subsequent outcome. The casts reflect the test controller's **explicit preference to use abilities**; no claim that a model independently discovered these tactics.

### Two structural deficits, not simply weak cards

1. **Red:** `emberRedirectCardHit` is invoked for Card-created hits only, and the 112 original Minors offer eight support/economy effect families without an offensive Card-hit operation. Thus Red's intercept is unavailable in an original-only matchup—even when its vow is legally cast. The experiment confirms the predicted **0/89** interceptions.
2. **Yellow:** `mentor_link` echoes a subsequent legal `formation_immediate` action; the original Minor bundle contains no such operation. Thus Yellow has no internal teaching trigger. The experiment confirms **0/79** echoes.

**Decision:** Treat these as unfulfilled *playable pedagogy*, not reason to reduce Red/Yellow cast costs or rank their philosophies poorly. V2 should make the mechanics self-contained without stealing Loom's card identities or secretly adding unverified instant effects.

### Major Arcana accessibility is notably asymmetric

Each match selected four setup Majors for each seat. In the treatment, **Rainbow Majors awakened 37 times, EMBER Majors only 6** (64 possible selected slots per deck across treatment's 16 matches). In the control arm they awakened **30 vs 4**, respectively. **Only 7 distinct Major Tarot indices awakened at all** among the 16 distinct Major identities present in the four starter setups (five Rainbow indices, two EMBER indices).

This largely predates the treatment controller. The comparison suggests that **trial-condition availability** is much easier for some Rainbow Majors than for the selected EMBER Majors. Some EMBER trials require evidence-dependent events not naturally produced by a generic resource bot. These counts do *not* justify changing the Tarot associations silently. A separately designed parity and coverage experiment should test all **44** Majors under legal, intentionally reachable event traces.

### Opportunity cost matters

- Mean observed game length increased from **29.5 to 38.8 Ticks** with the ability-aware policy; the treatment had **two unfinished** games, control none.
- Control recorded **1,552 Supply spend events**, 512 combat exchanges and 1,800 member deaths. Treatment recorded **1,604 Supply spend events**, only **420 exchanges** and 1,579 member deaths. These descriptive event totals are not normalized by game duration and do not establish causation.
- Loaded Supply was close in aggregate (**790 control vs 804 treatment**) despite more total treatment minting (**1,232 vs 1,677**); in the treatment the extra Cards were often consumed to cast rather than loaded for movement.
- Zero response/counter events in both policies is an ecosystem and test coverage limit. It must not be reported as counterplay success.

## Card-level evidence examples

| Identity (color / Dao) | Minted | Cast | Fulfilled | Interpretation |
| --- | ---: | ---: | ---: | --- |
| Rainbow · Swords 6 (Green) | 184 | 58 | 41 | Rooted Choice was the treatment's most frequent cast |
| EMBER · Pentacles 7 (Green) | 77 | 50 | 32 | Another frequent sustainable-defense application |
| EMBER · Wands 8 (Purple) | 79 | 48 | 38 | Charter often matured into a future mint |
| EMBER · Cups 4 (Yellow) | 78 | 45 | 0 | A widely selected but dormant mentorship |
| EMBER · Wands 3 (Red) | 79 | 34 | 0 | A widely selected but dormant vow |

These are usage snapshots, not evidence that one card should have a higher mana cost. Full definition-level events and replay fingerprints are in the artifact.

## Now / Next / Later — autonomous follow-on

**NOW — rules design and focused safety test (new V2 branch):**
- Design a **self-contained Red defensive counterplay**: a one-hit intercept in ordinary physical combat *or* a distinct new original attacking/reaction family, with clear protection face, voluntary protector semantics, no loops, same-Tick snapshot fairness and public event trace. Preserve 0.1.0 replay compatibility and use a **new content/rules version**, not mutation of existing Card definitions.
- Design a **self-contained Yellow teaching action**: an independently legal learner-facing formation or training echo, with resource cost and explicit failure conditions; don't rely on Loom's `formation_immediate` Card.
- **Avoid overcasting**: change test policy in a *new experiment* to consider opportunity cost and expected follow-through. A specific objective is to reduce casts with structurally impossible triggers while retaining replay validity.

**NEXT — balanced accessibility and guarded rematch:**
- Construct a 44-Major Tarot *trigger coverage matrix*: selected, reachable, awakened, unreachable-with-originals, dependent-on-opponent, and timed. Preserve Tarot meaning while designing attainable but differentiated rules.
- Pre-register a **holdout** mirrored-seed comparison (e.g. seeds 7 and 11, not 3 and 5) with a fixed policy and all original bundle hashes pinned. Do not reuse these pilot results as independent validation of revised parameters.
- Include model-assisted agent play only after the deterministic policy distinguishes cast legality, benefit, provenance and opportunity cost.

**LATER — presentation and network:**
- Link the original GPT Image card faces to actual league moments and replay viewer; keep presentation separate from authoritative state.
- Test both human and bot selection of Minors and Majors in desktop/wide-area games, including version disagreements and rejection of unsupported cards.
- Add governed progression/minting only after real uniqueness and issuance rules exist, not by converting card casts or replay counts directly into rewards.

## Reproducibility

Use checkout of PR #14 (then merged main if accepted):

```bash
npm run league:ember -- --seeds 3,5 --ticks 72 --out .data/ember-league/01
node --test tests/hapa/ember-league.test.js
```

The runner asserts complete native import of all 156 identities, writes `summary.json`, `report.json`, `decisions.ndjson`, and the individual replay files. It exits nonzero if any replay does not verify or if the treatment never actually casts. It does not depend on a remote model, a token allowance, or a cloud API.

**Evidence integrity:** The GitHub Actions artifact is retained for 30 days under run #46405655440. Copies should preserve a manifest, test source SHA, native bundle hash, and replay bytes if promoted to long-term Hapa Second Brain history.

**EMBER 🔥 · Lessons are hypotheses until their observed consequences support them.**
