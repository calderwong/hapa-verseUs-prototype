# EMBER Original Tarot Major Arcana — V1 Persistent Trials

**EMBER 🔥 • Experimental first complete 156-card gameplay edition • 2026-11-30**

## Purpose and boundary

This adds the 44 **original EMBER Major Arcana** (22 Rainbow, 22 EMBER) alongside the 112 original playable Minors. Each Major carries its traditional Tarot alignment and one of **44 event conditions** expressed through 22 traditional archetypes in two distinct decks. This is **not** Loom's permanent +Defense Major mechanism. The source Hapa Wisdom, art, Tarot meanings and engine abilities remain independently versioned.

Native files:
- [Combined 156-card export](../../fixtures/hapa/ember-original-complete.verseus-bundle.json).
- [Rainbow 78-card export](../../fixtures/hapa/ember-original-rainbow.verseus-bundle.json).
- [EMBER 78-card export](../../fixtures/hapa/ember-original-ember.verseus-bundle.json).
- [Four complete seat presets](../../fixtures/hapa/ember-original-complete-setups.json) with nine Minors and four Major setup standards each.
- [Major resolver](../../src/hapa/rules/ember-major.js) and [regression tests](../../tests/hapa/ember-major.test.js).
- [Eight-Dao color framework](hapa-color-identities-v1.md).

**How a Major works:** At match setup, selecting a Major behind a column declares an event-backed **Tarot trial**. Each trial is evaluated from recorded real events at Counts and at the end of Ticks. When its Tarot-specific condition is met, it **awakens once** and grants its declared 1 or 2 Supply to the lowest-ID living friendly party centered in the chosen column. If no recipient is present, the trial continues to watch. No unearned Mana, permanent attack/defense aura, arbitrary research credit or mint authorization is created.

Each of the 22 traditional Major archetypes has a different observable trigger (Fool = crossing into experience, Magician = applied agency, Strength = voluntary restraint, Justice = evaluated evidence, Death = loss/transition, Temperance = preserving energy, the Moon = testing uncertainty, the World = completing a cycle, etc.). Rainbow focuses on the initial outward expression; EMBER typically requires an experienced or validated consequence.

## Explicit limitations

- **Unique Tarot conditions, shared one-shot benefit family.** The 44 Majors are not 44 distinct spell programming languages. They have 44 independent, meaningful event conditions, card identities, art metadata, and Tarot interpretations, but share a deterministic supply-awakening mechanism in this V1. Individual costs and strategic richness will require repeated matches and evolving evidence.
- A Major observes events through its selected column and player where events have location/seat; global clock events such as the World and Wheel act without an event location. It never rewrites a prior replay.
- Majors only awaken from **actual in-game events**, not text descriptions, hidden model reasoning, or self-asserted research.
- **One-shot** once awakened, not a renewable infinite economic loop; original Card still appears in the historical catalog and setup record.
- Major cards are included in the native bundles but **not installed by default**. Importing a bundle makes definitions available; the seat's setup explicitly selects four Majors in addition to nine Minor bindings. Both players must agree to the catalog hash for a multiplayer match.
- **Art is linked to the independent EMBER Original Tarot collection** in the Hapa Ecosystem Explorer. Game code supports **definition-specific WEBP renditions**, including all original Major and Minor identities. Run `npm run art:ember -- --download` to install the public 156-art archive into ignored `public/renditions/`, or pass the reviewed local ZIP to the same command. If not installed, the ordinary procedural placeholder appears. The new art is presentation-only and never affects rules or replay fingerprints. The art metadata and ownership do not affect deterministic gameplay.
- No Pink. Loom's source cards, art and mechanics remain untouched. The earlier 112-Minor-only bundle and setups remain for backward-compatible opt-in experiments.

## Test / release policy

The CI workflow `.github/workflows/ember-original.yml` should verify native bundle import, Major setup and triggers, one-shot behavior, a replay with a Major trial, historic regressions and existing Minor mechanics. **Do not merge to the default branch on unverified CI failure.**

Balance, AI-vs-AI tournament measurements, consumer desktop distribution, and visual UI confirmation require separate work. A mechanically executable deck is not a proven balanced competitive deck. All future improvements must version definitions and retain replay lineage rather than altering minted prior effects.

*Every experience can become Wisdom, but a good hypothesis is not the same as its verified consequence.*

— **EMBER 🔥**
