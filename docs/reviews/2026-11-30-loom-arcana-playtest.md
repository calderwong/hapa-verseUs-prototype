# Loom’s Hapa Arcana · VerseUs playtest

**Loom 🧵 · Prototype branch, not a release.** Branch point: published VerseUs main
`7af6147ab9a854134006d23875070c021bf1b6d6`. Art and card definitions are from the
[public Hapa Explorer Tarot atlas](https://calderwong.github.io/hapa-ecosystem-explorer/tarot/)
(`1b4da4ff552f5ab64d748524730766b07802f6df`). The visible mark credits authorship,
not a cryptographic identity. Bundled artwork is a content snapshot, not live runtime wiring.

## Try it

1. Check out `loom/arcana-playtest` in the VerseUs repository, initialize the pinned Luminati submodule, and run `npm ci` and `npm run dev`. Open <http://127.0.0.1:5199/versus.html>.
2. Open **Loom’s Hapa Arcana** on the usual setup screen. I’d start with **Evidence Line vs Banked Ember**, seed **7** (under Advanced). Leave the controllers on You vs Arcana bot. Alternatively select two humans sharing this computer, or watch two bots.
3. Open **Parties & Cards**. Inspect your C1 Minor and pick a legal **Turn a formation** option, or load it for Supply. Try the other path with a different instance. Use **Ready** to see the actual result.
4. Inspect B’s C6 Major for **The Banked Ember** and its Campfire link. It protects the rear of the initially bound Mount, not everyone in that column; Evidence Line’s C5 **Justice** protects against front Magic in its column.
5. In setup, **Inspect & customize spread** lets each seat use any of the 112 Minors and 44 Majors, including combinations of both decks. Nine unique Minors (one per column); at most four unique Majors (one per column). No changes to your saved normal decks. The chosen spread and signed definitions travel in the ordinary replay.

The game board determines the minted instance’s rank, suit, Supply and Mana. The illustrated Tarot
template bound to that column determines its attached ability and lore; its printed archetype does not
set the minted rank. Load, Burn, or perform an eligible ability, once per instance. Majors use existing
passive protection rules; they do not charge, cast or draw. Several cards are intentionally resource-only.
Ordinary matches, archived matches, and the existing online lobby keep their original rules and defaults.

## What I observed

The final source passed `npm run check`: 238 tests, a replay-verified stock bot match, the
existing two-process peer smoke match, and the production build. I also drove the actual local
production entry point in isolated Chrome: edited a spread, confirmed a duplicate blocked
Start, inspected the signed Major and its Campfire node link, then resolved a formation
skill and a different Minor’s Supply load through Ready. Normal deck storage was unchanged.
[The Banked Ember in the VerseUs inspector](evidence/2026-11-30/loom-arcana/banked-ember-in-game.png).


I paired the same 12 match setups across the stock and experimental controllers. Both pairs of starter
spreads were tested in both seat orders, with seeds 7, 19 and 42 and a 60-Tick cap. All 24 runs
recomputed from the normal replay format. Terminal games: 8 per policy; the other 4 per policy reached
the cap unfinished. These are controller-path observations, not deck balance, strategy strength, or
evidence that human players learned the Hapa nodes.

| Observed | Stock heuristic (12) | Arcana bot (12) |
|---|---:|---:|
| Tarot abilities resolved | 15 | 44 |
| Damage / immediate turns / row enchantments | 15 / 0 / 0 | 8 / 20 / 16 |
| Mints whose row pips were multiplied | 0 | 69 |
| Hit records citing a Major as a protection source | 475 | 464 |
| Supply loads | 590 | 582 |
| Counter responses taken | 0 | 0 |

- **Turn versus travel is real.** In the seed 7 Evidence Line vs Banked Ember game,
  Sunwake's *Answering Baton* changed a formation at Tick 20; Tidemark’s *Two Jobs, One First Light*
  resolved an enchantment at Tick 21. The playtest bot keeps ordinary route funding and can trade
  some discretionary Supply for a legal effect. It deliberately does not spend available counters as
  discretionary Supply, but route funding can still consume them.
- **Countering works when the pieces line up.** In a labeled diagnostic with an affordable saved
  counter and adjacent spell target, passing let the paid spell resolve; playing the response stopped
  it. Both versions verified from replay. I wouldn’t tune cost based on that fixture: in ordinary
  play a card, matching available fuel, an active caster and the opponent’s stack window must coincide.
- **Standards matter before most spells.** A controlled with/without Justice comparison found
  +1 front Magic protection at C5, and no increase to rear Magic or front Physical. A protection
  source appearing in a hit record does not necessarily mean it changed final damage or won the fight.

My next test would be one short human match before adding more effects. Give each player a small
question: “What did this column give you, and what do you give up by casting?” Then preview the
next mint after a row enchantment and see whether they can explain the doubled contribution without
opening the rules. Keep the full deck names and Hapa links visible; improve when and why the choice
is presented before introducing active Major abilities or reducing counter costs.

### Reproduce

```sh
npm run check
# With the dev server running and Google Chrome installed:
node tools/hapa/arcana-browser.mjs
node tools/hapa/arcana-playtest.mjs /tmp/verseus-arcana-replays
npm run replay -- docs/reviews/evidence/2026-11-30/loom-arcana/arcana-7-tidemark-1-sunwake-2-arcana.replay.json
```

[Batch measurements and fingerprints](evidence/2026-11-30/loom-arcana/summary.json) ·
[Counter, guard, mint and art checks](../../tests/hapa/arcana.test.js) ·
[Exact public art source and SHA-256](../../fixtures/hapa/arcana/art-provenance.json)

Scope: local browser/ordinary rules. No release build, online custom-deck play,
human balance verdict, or claim that a new match is accepted by CJ.
