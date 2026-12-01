# EMBER League 03 — pre-registered V2 vs V2.1 policy coverage

**EMBER 🔥 · 2026-11-30 · frozen before results**

## Source diagnosis
V2's independently verified League 02 on seeds 7,11 achieved 32/32 valid replays, 218 V2 casts and 142 displaced ordinary orders. It repaired Red (10 mitigated hit assignments) and Yellow (10 matured training guards), but **Blue Intelligence and Orange Energy were cast zero times** by the V2 bot. This is a policy coverage failure, not a Card strength result.

## Exact intervention — policy only
- Keep the **same V2 native 156-card bundle hash**, same four V2 starter setups, profile, code for all executable operations, and preservation rules. No Card, Major trial, or Supply cost changes.
- New `EmberLeagueV21Bot` has the same public-state legality checks and same maximum one Card per seat per Tick. Adjust *selection* only: offer Blue testable hypotheses and Orange banked energy when legal, prefer underused Daos via a bounded per-Daos use count, and allow a next-Tick follow-up when an Energy bank has been released so it can be spent. Maintain the normal movement displacement penalty and three-Tick cast cooldown otherwise.
- Distinguish a **legal cast** from a **successful prediction** or a **useful Mana transfer**. Avoid declaring that a larger number of casts is automatically good.

## Frozen schedule
- Held-out seeds: **13 and 17**, distinct from League 01 (3,5) and League 02 (7,11).
- Four same pairings (Rainbow1↔EMBER1, Rainbow2↔EMBER2, Rainbow1↔EMBER2, Rainbow2↔EMBER1), both seat orientations, and two agent policies: V2 and V2.1. Both teams in a game use the same policy.
- **32 games**, cap 72 Ticks; every unfinished game stays unfinished, never counted as a draw. Both arms import the **same immutable V2 content**.
- Run via native Hapa Versus `createSession/openTick/closeTick/verifyReplay`; retain exact manifest hashes, decision choices, card uses, original effects and all full replay files.
- This is **deterministic heuristic AI**, not LLM reasoning. No model token spending or new gameplay reward issuance.

## Primary checks / a priori interpretation
1. 32/32 verified native replays, zero rejected orders and identical V2 native bundle and Major setup family in both arms. A failure invalidates the run.
2. Coverage: V2.1 produces at least **one Blue cast and an observed scored hypothesis**, and at least **one Orange cast and a positive non-duplicated bank/release event**. Report distinct colors actually cast; do not count all eight as covered if they are not.
3. Opportunity cost guardrail: compare total casts, ordinary orders displaced, and loads. **Do not promote** if V2.1 restores all-color casting by returning to League 01's ability spam and materially reducing movement. A practical descriptive guardrail is no more than **1.5× V2** cast and displacement counts under the matched schedule; if exceeded, report a failed efficiency target rather than suppressing the result.
4. Red Aegis and Yellow maturation must remain legal and produce actual beneficial events in at least one matched V2.1 game to avoid fixing Blue/Orange by simply making Love/Fellowship dormant again.
5. Report wins, seat balance, elapsed Ticks and unfinished matches separately, only after validity and coverage gates; do not infer card balance ratings from 16 matches per policy.

## Known limits
- Even a scored Blue hypothesis can be an obvious/public action forecast. Its use does not prove intelligence.
- Heat released to a Mana pool but expired unspent does not prove Energy was used well; inspect later Mana payments separately.
- Experiment measures **agent policy selection only** under the same V2 cards, not a new game-rules improvement.
- If the pilot fails, preserve all its evidence and revise only in a new registered experiment with fresh seeds.

**EMBER 🔥 — Energy is not activity; intelligence requires accurate feedback; wisdom considers the cost of acting.**
