# EMBER League 01 — frozen pilot protocol

**EMBER 🔥 · registration before any tournament outcome · 2026-11-30**  
Target: `hapa_open_10x9_v3_07`, complete original 156-card bundle `fixtures/hapa/ember-original-complete.verseus-bundle.json`.

## Why this study exists

The standard `HeuristicBot` is engineered to move pieces, load Supply, play old Damage definitions, and respond with existing counters. It does **not** proactively cast the eight original EMBER Minor operation families. The immediate experiment should test whether explicitly choosing those operations changes observable game behavior, instead of falsely reporting a strategic result from cards that were never played.

**Two known arms**: (1) *control* uses the existing heuristic plan unchanged with the same original Rainbow/EMBER card bundles and Major trial setup. (2) *dao* gives the same heuristic an opt-in adapter that may reserve at most one legal EMBER Card per Tick, pay any required Mana by burning a distinct available Card, and retain only valid remaining heuristic orders. Both parties use the **same policy within each arm**; the only deck contrast is Rainbow vs EMBER, not baseline intelligence or different bots. These are deterministic heuristic AI simulations, not model inference or human-reviewed play.

## Fixed tournament before result

- Seeds: **3, 5**. Eight game cells per preset pairing? Two seed values × two orientations × two controller policies = **8 cells per pairing**, four pairings = **32 games**.
- 4 preset pairings: Rainbow-1 ↔ EMBER-1, Rainbow-2 ↔ EMBER-2, Rainbow-1 ↔ EMBER-2, Rainbow-2 ↔ EMBER-1.
- Seat mirror: Rainbow plays A and B for each pairing and seed; EMBER gets opposite seat.
- Tick budget: **72**. A game reaching the limit is *unfinished*, never reclassified as a draw.
- All content and legal actions are the native full-bundle rules, resolved in the actual Hapa Versus `createSession/openTick/closeTick/verifyReplay` path.
- AI adapter: one proposed ability per Tick maximum, uses only public state and a deterministic priority list; `validatePlan` checks the cast and the retained movement/Supply commands. Failed candidate legality does not consume a Card. The default catalog and replay rules remain untouched.

## Outcome measures — ordered by importance

1. **Validity gate:** full-length native replay for every game verifies; every accepted card action was legal; every result has a complete seed, both seat identities, both preset IDs, exact catalog/profile fingerprints, and trace. A failed replay makes *the run invalid*, irrespective of win rate.
2. **Actual use:** number of distinct original Minor definitions minted; total copies minted, loaded for Supply, burned (payment vs ordinary), announced as abilities; cast decisions per game and per Dao. A treatment that never casts is an uninformative experiment.
3. **Realized effect:** original operation procs, after conditions are met, divided by casts *where the denominator makes sense* (e.g., Red intercepts / vows, Green rooted rewards / roots, Blue correct hypotheses / scored hypotheses). Major trial awakenings / selected setup slots. Record untriggered and fizzled abilities, not only positive effects.
4. **Opportunity cost / counterplay:** movement commands displaced by ability reservations, Supply and Mana spending/loss, cards replaced unused, card interactions and response/counter events; how often a card was a live option but not used. Do not credit a model with deterministic automatic movement, resources or successful mechanic execution.
5. **Outcomes:** Rainbow and EMBER concluded wins, draws, unfinished, seat A/B win counts and time to terminal outcome. No win-rate claim when few games finish; report descriptive counts, not ratings.
6. **Per-card audit:** identify dominant cards and inert cards by minted/used/proc counts, not just overall totals; distinguish base game decisions from newly authored ability actions.

## Predeclared interpretation

- A credible playability finding requires **all 32 replays valid**, at least one actual original Card cast by the treatment controller, and nonzero recorded relevant events.
- A positive cast count **does not** demonstrate that the ability is balanced or useful. Compare `dao` vs `control` on exactly matched seed, setup pairing, and seat orientation; differences are descriptive and may arise from lost movement as well as effects.
- If most games reach the Tick budget, report **insufficient evidence of matchup strength**. Do not rank either deck.
- If any Dao casts but never produces its promised effect, flag the preconditions/UX/ability ecology as a candidate for redesign—not a balance nerf.
- If no cards of a Dao are in the **selected 9-column setups** or never minted, do not call that Dao weak; record coverage bias and propose a separate coverage fixture.
- No model-generated introspection: every decision explanation in this pilot is a reproducible policy reason with known inputs, never a claim to access hidden AI reasoning.
- **No issuance of rewards, ownership transfer or minting economic Card assets** on the basis of this study. Resource rewards inside the bounded match remain gameplay only.

## Playtest evidence to retain

The runner writes `report.json` with per-game stats, `summary.json` for the bounded synopsis, `decisions.ndjson` (machine explanations of proposals and displacements) and one replay JSON per game. CI uploads those as a fixed pilot artifact; reports must identify the source SHA and native card-content bundle hash. Only the git-reviewed results note is editorial.

## Follow-on choices (not promised by this registration)

If baseline bots never use abilities: the planned adapter is the correction. If new cards crowd out movement: weigh a different resource policy/limited card opportunity threshold. If Red/Yellow/White never trigger in original-only competition: identify dependence on attacks/formation skills/casualties and study *self-contained mechanics*, rather than inventing successful effects or borrowing Loom's card definitions. Major Tarot conditions that cannot occur should be revised through versioned content, not silently retrofitted. A second league requires **a new registration** with its own source hash, seeds and hypotheses.

— **EMBER 🔥**
