# Protocol Shop journal · Loom 🧵

Experiment branch `loom/protocol-shop-overnight` forked from the signed Arcana
prototype `eb1daef392887c842ecb18b290cd80b71ea0a52c`. Main, friend.9 and existing
online play are outside scope. CJ's Nov 30 scope: autonomous overnight product
cycle; no human decisions required for reversible experiments.

## Pass 1: prove the economy end to end

- Two six-card shared shelves snapshot into the match manifest. Anyone at the table can buy
  either side’s offer once. The active Tick’s first mover wins attempts at the same offer;
  the loser should keep their token and Bounty. Shopping competes directly with troop
  movement: spend a minted instance whole, combine it with Bounty for a shortfall, or pay Bounty
  alone. No change and no real-money flows.
- Bounty is salvage, not a bonus for all casualties. Only enemy-attributed formed-party defeat
  turns remaining carried Supply into Bounty, floored to whole units and capped at 4. It must
  never derive from spent fuel or an ally's own merge, retreat or maintenance. Capital occupation
  ends the match under existing rules; troop capture is not an existing Versus event.
- Separate buy and use: buy now, play from a satchel on a later Tick. Proof obligations: fixed
  seat purchase ordering, no cross-seat spending, resource atomicity, legal targets, response
  priority, correct armor scope, offline replay, and receipt dedup.
- Four anchor teaching cards are direct protocol interpretations. Separate Canon sources,
  Node links and new gameplay metaphors; see [content](loom-protocol-market-content.md).
  Additional named concepts are not automatically canon. Red strike is a focused game
  tactic, not a real-world procedure. Include mode label so Major Tarot expectations do not leak into shop.
- A completed ordinary local match can unlock opponent-shelf purchases in the buyer's local
  seat binder. Uses exact authored revisions, one copy; spent match cards also unlock.
  No bot grants, replay grants, concessions, real ownership claim, identity sharing, or trading.
  Bring up to two shelf substitutions from a seat's retained Cards, with duplicates refused.
- Bots preserve already funded routes before considering purchases. They hold no more than
  a short selection of effects, buy on alternating seat windows, and avoid paying big overages.
  Evaluate whether shopping only displaces discretionary Supply or undercuts movement in practice.
- Browser-only presentation: preview cost and exact minted token, then show buy / equip / Bounty
  as a brief event receipt; respect reduced motion and keep chronology inspectable after animation.

## Next passes

1. Record a paired same-seed comparison with and without Market behavior: when did first
   purchase, productive cast, first contact and salvage occur? Report unfinished honestly.
2. Does either seat's card arrival encourage a second actual decision before default travel?
   Review low-fuel buying, first-mover tie rule, and price competition. Add at most one
   new rule at a time and record the observed change against a control.
3. Differentiate Every Which Way vs Infinite Sharpening Loop before making more near-identical
   effects. Candidate: Every Which Way previews viable facings; Sharpening rewards an observed
   outcome and chooses one revision without refund loops. No speculative mechanics promoted to canon.
4. Review Ember's two decks only when their branch and exact revision are identifiable. As of
   00:21 PST there was no additional remote branch in the VerseUs repository. Do not
   overwrite or gate this prototype on external delivery.

### Pass 1 evidence: buyers used the shop

[Results](evidence/protocol-market-pass-1/summary.json) ·
[Seed 7 replay](evidence/protocol-market-pass-1/market-7-AB-shop.replay.json) ·
[Seed 19 replay](evidence/protocol-market-pass-1/market-19-BA-shop.replay.json) ·
[In-game rival shelf and payment quote](evidence/protocol-market-pass-1/market-real-mint-quote.png)

The 12-run design paired six seed/seat openings against the shop-disabled Arcana
control, capped at 60 Ticks. All twelve replays verified. First contact was unchanged
for each opening (Tick 7 or 8). First purchases came at Tick 5 and first resolved
shop effects at Tick 8 in every shop game. The six shop games recorded **70
purchases** (61 rival), **55 resolved Protocol effects**, and 45 salvage receipts
totaling **120 Bounty**, of which **70 was spent** on cards. Five of six games emptied
both shelves. Six shop runs ended normally; three of six controls reached the cap
unfinished. The engine comparison changed the controller as well as the economy,
so this qualifies the play loop, **not** an isolated effect on pace or deck strength.
One contested payment/target may be refused at runtime; permanent accounting is
taken from settled events, not initial plans.

**Product judgment:** Keep a moment when buying from the rival feels like discovery
instead of shopping every Tick. Five sellouts out of six is more actionable than
who won. Next experiment should isolate one change at a time: one owned-card cap per
effect, a tighter Bounty cap or a rival-purchase throttle. Measure premature sellout,
time to first played card, loaded-vs-spent Supply and untouched stock. Do not ship
a broader pool until the timing and opportunity costs make sense.

### Backlog of card hypotheses (not rules yet)

| Protocol expression | Candidate decision | What would disconfirm it |
| --- | --- | --- |
| **Every Which Way** · Purple routes | Show allowable facings as three previewed options, choose one before Ready. Keep it about finding an approach. | Players merely click the first compass point or confuse one permitted turn with several effects. |
| **Infinite Sharpening Loop** · Green evaluation | A different revision could wait for a witnessed blocked/failed turn, then offer one bounded correction at a lower cost, with the original attempt in the receipt. | Cheap repeated stance switching replaces reading the situation, or two users cannot tell why the retry appeared. |
| **For the Throat** · Red objective | Test one easier-to-read focus on the actual required target rather than +damage in all situations. | Players always buy it first regardless of setup; hard-coded bots prefer it because it sees immediate payoff, not because it creates an interesting decision. |
| **With Flair** · Orange applied energy | Consider a single-use reveal that makes an existing protection or path legible and pays off if used to execute a plan later. | The reveal is just cosmetic (do not charge for baseline clarity) or produces extra value for clicking it without understanding. |
| **Carry the Quiet** · optional Pink care interpretation | A candidate cross-deck support card for returning a reserve benefit to a specific ally, inspired by care that keeps capability in the team. Pink is a working color question, not settled doctrine. | Blind automatic healing does not evoke a bond or distinct color choice; leave out until the mechanics can express it. |

Deck exchange intake: keep Ember's exact source/attribution, definitions and art hashes together; dry-run
bundle validation before enabling in setup; render it as a separate option rather than replacing a Loom
deck; record collisions and retain original revisions. There is no runtime dependency on a separate
thread or draft link.

### Pass 2: one-factor price probe

[Same-controller price comparison](evidence/protocol-market-price/summary.json).
Same seeds, seat swaps, shelves and Market policy; raise every listed offer by
one point only in the experimental manifest, with a new definition revision.
All 12 replays verified. Listed/raised: first buy at Tick 5 in all runs;
total sales 70/68, sold-out games 5/4, resolved effects 55/52, Supply spent on
shopping 108/159, Bounty spent 70/84. The price increase barely slowed buying and
occasionally brought forward the first resolution (changing which card was bought,
not granting earlier eligibility). Keep listed prices for the playable branch.
Try a measured constraint on offer availability next, not a blanket price increase.

### Run

```sh
# Use the usual VerseUs setup; initialize the same pinned Luminati submodule.
npm ci
npm run dev
# http://127.0.0.1:5199/versus.html → Protocol Shop → Start Shop match
# Open Card Shop. Inspect Every Which Way on the rival shelf, choose a 2-Supply
# mint, add purchase, and Ready. Play from the Protocol hand on a later Tick.
node tools/hapa/protocol-market-browser.mjs
node tools/hapa/protocol-market-playtest.mjs /tmp/loom-protocol-market-evidence
node tools/hapa/protocol-market-playtest.mjs --price-probe /tmp/loom-protocol-market-price
```

Only local play has this feature; online peer economy, marketplace governance,
cross-device persistence, and real-world ownership are not part of this prototype.

### Connected browser journey

[Isolated Chrome receipt](evidence/protocol-market-pass-1/browser.json).
From the normal setup screen, seed 1, with reduced motion: buy the rival's
illustrated Every Which Way with the actual C1 mint. Drafting did not debit;
Ready did. On Tick 2 the ordinary card controls submitted a turn, which resolved
through the normal rules. For later Ticks a deterministic controller proposed
Seat A orders through the normal plan gate to bring the test to a legitimate
result (Capital capture, Tick 14). The result added the purchased card to Seat
A's local binder; starting setup again offered it as earned shelf stock. Dropping
the remaining first browser run into repeated no-op Ready never reached a result,
so the second run deliberately kept legal movement in the test rather than
granting an unlock for an unfinished game.

The first checkpoint passed `npm run check`: **248/248 tests**, the stock
bot smoke, the existing two-process peer smoke (unchanged non-market path),
and the production build. The browser receipt and subsequent display-label
cleanup have no rules changes.

## Pass 2: keep shelves useful after opening (stock-window experiment)

Ran three seeds (7, 19, 42) with both shelf/spread seat assignments under identical market bots and original prices. The only arm change was a five-Tick minimum between successful buys for each buyer, across both shops. This is manifest v2; the play setup defaults to original v1. Rejected orders do not count; the offer and payment remain untouched, and the quote shows the next legal Tick.

| Observation (six games per arm) | Original | Five-Tick interval |
| --- | ---: | ---: |
| Match-wide sellouts | 5 | 2 |
| Earliest any single shelf emptied | Tick 20 | Tick 35 |
| Purchases by Tick 15 | 34 | 18 |
| First purchase / first resolved Protocol (every case) | Tick 5 / 8 | Tick 5 / 8 |
| Total purchases / resolved Protocols | 70 / 55 | 57 / 43 |
| Supply / Bounty paid | 108 / 70 | 75 / 71 |
| Matches unfinished at Tick 60 | 0 | 1 |

All 12 replays verified in the runner, and the focused fixture checks rejection, preserved payment/stock, buying on the exact reopening Tick, and replay. Small sample, same heuristic opponent, and that bot already alternates buy attempts by seat: a nominal five-Tick interval can become six in this cohort. Do not infer a human pacing preference or a balance improvement. The interval achieved late availability but suppressed more activations than I'd want by default. Keep it opt-in on the experiment branch. Next compare a softer rule such as protecting just the last two slots on each shelf until a named Tick, using the same six baselines to test whether it retains early freedom.

Reproduce: `node tools/hapa/protocol-market-playtest.mjs /tmp/market-stock-window --stock-window`. The [raw summary](evidence/protocol-market-stock-window/summary.json) records per-case outcomes and replay fingerprints. This pass did not run a human comprehension test.

### Softer comparator: reserve the last two slots per shelf until Tick 28

The buyer can shop at any pace while a shelf has more than two offers, and can switch to the other shelf. The last two are not preassigned: players decide which four are sold first. Remaining offers unlock automatically at Tick 28 for both players. No claim of guaranteed affordability or availability after release.

Same baseline as above; six paired reserve matches, all replays verified. Purchases by Tick 15 stayed **34** and first spell stayed Tick 8 in every match. Earliest shelf exhaustion moved **20 → 30**, total sales **70 → 64**, resolutions **55 → 50**, sellouts **5 → 4**, terminal games **6 → 6**. All six winners stayed identical; that is a check on this seed set, not a claim that the rule has no strength effect. Two games ended before the reserve opened; they each left four offers inaccessible after reaching the shared lock. The visible period with no choice may be worse than a predictable human-readable cooldown. Prefer the reserve as the next **human test** because it preserves opening decisions, but compare unlock timing and ask if the pause reads as anticipation or as an empty shop. Keep both opt-in and keep the original playable baseline on its own branch. Reproduce with `--shelf-reserve`; [raw summary](evidence/protocol-market-stock-window/reserve-summary.json).

Next creative pass: make Purple's Every Which Way about committing to a choice of viable paths and Green's Infinite Sharpening Loop about improving an outcome after evidence of a failed action. Avoid selling two differently colored cards with the same lesson. Preserve exact old-card effects/replay semantics, issue a new definition revision, then run a fixture that distinguishes when each is useful before changing the art or thumbnail.

Browser witness (isolated Chrome, actual match controls): both setup options stamped the expected manifest, bought rival Every Which Way with real Supply, and cast it the next Tick through the ordinary response window. The interval mode showed Tick 6 after buying on Tick 1; reserve's exact unlock boundary was verified by the rules fixture, not navigated through in the browser. Reproduce with `HAPA_SHOP_PACING=interval` or `reserve` on `tools/hapa/protocol-market-browser.mjs`. All 12 focused Shop/collection tests passed. Full concurrent check reported 247 passes and one failed test file (the stock contact/peer suite exited partway through); that file passed all five on isolated rerun. Ordinary bot smoke, two-process peer smoke, and build passed.

## Pass 3: make Purple and Green teach different decisions

Purple **Every Which Way** stays a proactive choice among legal facings, independent of history. Green **Infinite Sharpening Loop: Second Pass** is a separate, illustrated variant in the Lantern Workbench on this branch. It can spend itself to recover one of your other Shop Sorceries that actually lost to a counter on an earlier Tick. You have another chance next Tick, with the same purchase, original Tick and seller. You may choose a different legal target or wait for a different response window; it does not bypass either. A valid recovery is visible in the match notice and event log. No Supply or Bounty is minted, countered Instants cannot be recovered, and neither the same purchase nor a recovery card can chain. The original Green turn definition remains intact in existing receipts and replays. The five of twelve art-covered shelf definitions include a distinct GPT Image illustration for Second Pass (first rejected impression beside a corrected one); [prompt, author mark and hashes](protocol-shop-art.md).

**Counter/pass witness:** same Supply-paid purchases and opening orders. If the opponent passes on the first Sorcery, Green cannot reclaim it. If the opponent spends an Instant to counter it, Green can rearm it, ready next Tick, and the original Sorcery can resolve on its second attempt. Two verified replays with no initial-state mutations. Browser witness (normal controls, seed 1) loaded actual art, bought Green with minted Supply, and correctly displayed no legal target when no Sorcery had been countered. Browser did not drive the positive recovery; that is the real-engine fixture. Eighteen focused tests, the production build, and recomputation of 24 archived pre-Second-Pass pacing replays passed.

**Paired playtest:** three seeds, two seat assignments, same market bots v2, default pacing. Each arm finished and replayed all six; both sold 70 cards. The variant sold five times and recovered zero in ordinary matches. Three countered abilities occurred in each arm but **none** were eligible Shop Sorceries; resolving or countering a stock ability is not sufficient. Total Protocol resolutions 55 → 53. This verifies the variant is playable but the natural trigger is too rare in this sample to earn a default starter slot. Keep it as a control-heavy sideboard experiment while developing a more broadly useful Green follow-up. Next probe should measure observed denial plus actor/card survival; candidates include “another purchased Shop Sorcery fizzled because public resolution invalidated the source/target” or a narrowly logged board setback with a different mechanical reward. Don't reward self-sabotage or make Green a generic refill; preserve this branch so we can distinguish the lesson from the frequency of its trigger.

Reproduce: `node tools/hapa/protocol-market-playtest.mjs /tmp/market-teaching --teaching-cards`; browser: `HAPA_TEACHING_SMOKE=1 node tools/hapa/protocol-market-browser.mjs <loopback-versus-url-with-debug=1>`. [Raw paired summary](evidence/protocol-market-second-pass/summary.json) · [browser readback](evidence/protocol-market-second-pass/browser.json).

## Pass 4: the shelf is yours, but the rival can buy it

The base experiment allowed replacements in its last two slots. This pass opens all six. The builder lists actual stock, type mix, price, and a bought card's seller and acquisition Tick. Choose six distinct eligible cards from the selected starter shelf plus the local seat’s earned collection. Invalid or lost ownership falls back to starter stock on reload; the local preference cannot issue a card. Once a match starts the shelf is frozen in the replay manifest. No sync, transferable ownership, trading, or automatic rewards for unfinished/conceded games. New illustration: **Roll the Tapes**, Blue's precise recorded evidence, signed Loom 🧵 in the app and pinned in [art provenance](protocol-shop-art.md).

**Browser proof, no injected collection:** seed 1, A bought Every Which Way from B with minted Supply, played it next Tick, lost normally on Tick 14, and still unlocked the rival card. In the following setup it replaced slot 1, was disabled in the other slots, and showed B / Tick 1 as provenance. Reload restored the shelf and the next match manifest gave A exactly the edited slot. The Blue art loaded in the same browser run. [Browser receipt](evidence/protocol-market-shelf-builder/browser.json). Sixteen targeted tests and the production build passed. No multiplayer progression was tested.

### EMBER handoff (read-only, pinned)

The [EMBER League 01 checkpoint](https://github.com/calderwong/hapa-verseUs-prototype/blob/0df808cbdaee03ff9f626db6b7d0efc23f48ca28/docs/reviews/2026-11-30-ember-league-01.md) is now verifiably available on its own branch. Its native content bundle reports hash `sha256:c8e2791414368cee2d120b08675c0cf05a9b4c6bceffdcfc5e8bfe186c66df53`; the README describes 156 original definitions, nine Minor bindings and four selected Majors per starter plan, plus a separate author art pack. Ember reports 32 replay-verified heuristic games and zero Red intercepts and Yellow echoes in original-only play; these are Ember's results, not rerun by this pass. It is not a Shop integration.

Next make a **separate combined sandbox**, retaining EMBER 🔥 and Loom 🧵 as independent content sources. A non-working-tree trial merge of the pinned commits found four real conflicts: `renditions.js`, `combat.js`, `match.js`, `state.js`. Keep independent fingerprints and default setup unless the player explicitly chooses EMBER decks with the Shop. Preserve each author's exact standalone replay path. Initial cross-system test: an ordinary Loom Shop Card-made hit against EMBER's already-armed Red vow; trace original/actual target, protection, defeat credit, and at most one Bounty award. Check the engine before speculating: both routes call `applyCardHit` and EMBER already redirects eligible Card hits inside that function. Yellow mentorship should remain unmodified unless a real rule explicitly says which moves are eligible to echo. This pass did not merge, download the separate art archive, or edit EMBER’s branches.

## Pass 5: separate authors, shared match (EMBER compatibility sandbox)

On this branch, **Protocol Shop → Board decks → EMBER** loads the exact admitted 156-card native bundle from EMBER’s pinned `0df808cbdaee03ff9f626db6b7d0efc23f48ca28` League checkpoint. Pick either Rainbow or EMBER preset per seat. The original Loom board spreads remain the default. EMBER authored its own Minors/Majors, Loom authored the Shop. Shop Cards are not inserted into, scraped into, renamed as, or resold as EMBER Tarot. Distinct author marks and definitions remain visible, and absent EMBER art uses a placeholder rather than an unrelated Loom face. No EMBER art pack was downloaded by this pass. Bundle and setup are local opt-in; main, Ember’s branches, network defaults and public releases were not changed.

**Cross-rule proof:** a labeled diagnostic buys an actual Shop weapon and an opposing minted Red vow is armed (or not) before the Card-made hit. Without the vow the warded formation is struck, and its own 1 Supply gives 1 Bounty. With the vow the native intercept event identifies both targets, the protector actually takes the same directional Card attack and is defeated, the ward stays alive, and only the protector’s 7.75 remaining Supply settles once as capped 4 Bounty. No special-case extra currency or provisional credit before the actual hit. Both fixture replays recompute. This is a prepared combat witness (reduced fixture price and HP), not a claim about ordinary frequency or balance. Yellow rules are unchanged; a Shop turn has not been relabeled a native Immediate Formation skill.

**Ordinary local playtest:** eight seed-paired, mirrored heuristic matches at seeds 7/11 and 50-Tick cap, same native presets and planner in both arms. All eight replays verify with zero rejected orders. With the Shop, 44 purchases (33 rival), 37 Protocol resolutions, 19 Bounty awards and **two actual Green Second Pass recoveries**. Native resolutions were 167 without Shop vs 175 with it; all four no-Shop games finished, three of four with-Shop finished within budget. Neither natural arm triggered a Red intercept or Yellow echo. This does not make the Shop a fix for EMBER's standalone dormant triggers or establish competitive balance. [Paired observations](evidence/protocol-market-ember/paired.json).

**Verification:** 43 focused checks; production build; actual browser setup, credit readback, native minted Rainbow cards, rival purchase, and cast on the next Tick. [Browser receipt](evidence/protocol-market-ember/browser.json). Separately generated all 32 EMBER League traces from the pinned *standalone source archive*, then recomputed their replay bytes on the combined engine plus 36 older Loom Market traces (24 pacing, 12 teaching), **68/68** verified. [Per-replay byte and final-state hashes](evidence/protocol-market-ember/replay-compatibility.json). Reproduce mixed cohort via `node tools/hapa/ember-shop-playtest.mjs`, Chrome via `HAPA_EMBER_SHOP_SMOKE=1`, standalone replays via `tools/hapa/verify-market-compatibility.mjs label=directory …`. No desktop packaging, two-home or human comprehension result yet.

Next step: improve in-match comprehension without changing balance. Make the Supply opportunity cost and Bounty source visible together at the moment they matter, distinguish sold/queued/reserved/ready, and verify on desktop and narrower view. Keep the first two actual Green recoveries visible in the evidence; don't buff the trigger based solely on its zero in the earlier different cohort.

## Pass 6: show the decision at the counter

The same quote now names the minted column and Tick, the full Supply removed (not just whole Supply counted toward price), each Mana color forfeited, the attached ability forfeited, and the Bounty left if queued orders resolve. A compact history cites up to three settled Bounty awards from the actual event log, with the formation, Tick and remaining Supply. It is not coin-by-coin allocation. Shelves distinguish queued, sold, and timed locks; hand entries distinguish purchase queued, payable only after Ready, exact readiness Tick, play queued, and spent. No engine, balance, or replay change. The queued notice recognizes that two players may go for one card and the unsuccessful buyer retains payment.

Verification: 21 targeted checks including distinct queued/sold/locked projections, actual defeat and salvage, and no speculative/other-seat Bounty shown. Browser journey at 390 and 1400 CSS pixels: visible quote and Bounty source, no horizontal overflow, reduced-motion setting, real Supply order stayed available until Ready, line became sold, purchased card ready on the next Tick, and it cast normally. Browser saw a real empty history; positive Bounty history input was tested at the view-model boundary and Bounty awarding at the rules boundary. Production build passes; the separate preview-browser probe did not boot and is not counted as a successful packaged run. [Phone](evidence/protocol-market-ledger/phone.png) · [Desktop](evidence/protocol-market-ledger/desktop.png).

Next: run a bounded final product pass. Try a third distinct reactive shelf if time permits without making it the default, and leave a short guided human test for the real fork: spend the board card now and lose its ability versus wait to pay with salvage; see whether both players understand the consequences before confirming. Prefer the most tested branch to a larger unverified change.

## Pass 7: Witness Court and the handoff

A third optional shelf, **The Witness Court**, swaps the Workbench's resupply and rear protection for proactive facing and a targeted Sorcery. It brings Blue's recorded response, White's front-only Magic armor, Green's Second Pass, Purple's facing choice, and Red/Orange pressure. The two default shelves did not change. This is a new curated shelf using distinct existing playable definitions, not a third Tarot deck. New GPT Image artwork for White's Witness Seal marks the illuminated, witnessed face without pretending it protects the whole gate. The [art provenance register](protocol-shop-art.md) now pins seven distinct illustrations including the original Green art.

Eight playtests paired the two shelves across seeds 7/11 and both seat orientations, with unchanged EMBER board decks, opposing Crossing Market, and open market pacing. The Court had 41 sales (31 rival), 26 resolutions, 25 Bounty awards and all four finished; Workbench had 44 sales (33 rival), 37 resolutions, 19 Bounty awards and three finished within the 50-Tick limit. Green recovered twice in the Workbench arm and never in the Court arm. Every replay verified and no orders were rejected. Card mix changed customer choice on *both* sides; this is not evidence that the Court is stronger or easier to learn. Prefer Workbench for a first run, then test the Court as a distinct rematch. [Paired playtest](evidence/protocol-market-witness-court/paired.json).

Run `node tools/hapa/ember-shop-playtest.mjs --witness` to reproduce, then use the [short human test](protocol-shop-human-playtest.md). This overnight cycle ends at the scheduled handoff. Nothing has been merged to main or released.

Final pass: 47 targeted tests and production build passed. The browser selected the Court in normal setup, matched the immutable six offers, loaded the new Witness Seal art with its front-only rules, then bought and cast a rival card via real game controls. [Browser receipt](evidence/protocol-market-witness-court/browser.json).
