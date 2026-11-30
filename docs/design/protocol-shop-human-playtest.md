# Protocol Shop: the first human playtest

**Recommendation:** Start with Open Market and the original two shelves. Try the Witness Court on a rematch, not as a new default. The current prototype is a local match, not online collection progression.

## Start

Use an isolated checkout of `loom/protocol-shop-playtest`. Initialize the pinned submodule and run the existing browser app:

```sh
git clone --branch loom/protocol-shop-playtest --recurse-submodules https://github.com/calderwong/hapa-verseUs-prototype.git
cd hapa-verseUs-prototype
npm ci
npm run dev
```

Open the Vite URL + `/versus.html`. Expand **Protocol Shop** in New Match. Choose **Two humans · same computer** for a live comparison, or **You (A) vs Market bot (B)** for the quick solo version. To add the independent EMBER decks, change **Board decks** to EMBER and pick one of its presets for each seat; the Hapa Shop Cards still come from Loom. If optional EMBER face files are not installed, EMBER cards show placeholders with their own rules and credit.

## Two decisions worth watching

1. **Would you spend this exact Supply card?** In the Shop, inspect a card from the rival stall. Choose a real minted card in the payment menu, then say what else it could have done, what you lose, and what remains in your Bounty wallet. Queue a purchase and verify the Supply is still available before Ready. In a two-person session, both seats can plan for the same copy: after Ready the losing order shouldn't lose currency.
2. **Can you teach the next player how to get that Card later?** Resolve normal enemy defeats and inspect the formation and Tick in **Bounty sources**. Buy from the rival and finish without conceding. The next match's **Build shelf** can include the earned card in any of six slots. Say when that unlock happens, and why a card you already bought can be spent on the board yet still enter your future collection.

Don't explain beforehand that buying forfeits the card’s board options or that an opponent can buy your stock. Ask each player to predict those facts before committing. Useful signals: swaps made without assistance, where players thought the Supply went, whether both players could predict conflict settlement, whether they knew when the purchase could be played, and whether they found the earned card without prompting. Record match seed, deck/shelf for each seat, pacing mode, and completion status. Prefer two independent players correctly predicting the tradeoff to another dozen bot wins.

## Keep experiments separate

- Optional **Last two offers open at Tick 28** preserves early sales in the bot sample. Two matches ended before re-opening. Use a separate run and observe whether the quiet period creates anticipation or feels broken.
- **Witness Court** gives up resupply for directional pressure, a counter, Green’s Second Pass and front-only Magic armor. Because the rival also shops there, a stronger-looking shelf may give away exactly the response you need.
- Local collections do not prove transferable ownership; captures other than the existing game’s terminal Capital capture are not implemented. No online collection, balance certification, or desktop release in this branch.

Loom 🧵 · Comparisons and evidence in the [overnight journal](protocol-shop-journal.md).
