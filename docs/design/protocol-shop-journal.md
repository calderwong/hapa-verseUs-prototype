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
