#!/usr/bin/env node
/** Deterministic local headless playtest; no model calls or gameplay overrides. */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createSession, playMatch, verifyReplay } from '../../src/hapa/rules/session.js';
import { profileById } from '../../fixtures/hapa/profiles.js';
import { arcanaMatch, arcanaPreset, ARCANA_PROFILE } from '../../fixtures/hapa/arcana/index.js';
import { ArcanaBot, ARCANA_BOT_REV } from '../../src/hapa/controllers/arcana-bot.js';
import { HeuristicBot } from '../../src/hapa/controllers/heuristic-bot.js';

const dir = process.argv[2];
if (dir) mkdirSync(dir, { recursive: true });
const rows = [];
for (const seed of [7, 19, 42]) for (const variants of [['tidemark-1', 'sunwake-2'], ['tidemark-2', 'sunwake-1']]) {
  for (const [a, b] of [variants, [...variants].reverse()]) for (const useArcana of [false, true]) {
    const rev = useArcana ? ARCANA_BOT_REV : 'heuristic-bot/0.2.0';
    const Bot = useArcana ? ArcanaBot : HeuristicBot;
    const id = `arcana-${seed}-${a}-${b}-${useArcana ? 'arcana' : 'base'}`;
    const session = createSession({ matchId: id, profile: profileById(ARCANA_PROFILE),
      seed, ...arcanaMatch(arcanaPreset(a), arcanaPreset(b)),
      controllers: { A: { type: 'bot', revision: rev }, B: { type: 'bot', revision: rev } } });
    const bots = { A: new Bot({ seat: 'A', seed: seed * 2 + 1 }), B: new Bot({ seat: 'B', seed: seed * 2 + 2 }) };
    let rejectedPlans = 0;
    const result = playMatch(session, bots, { tickBudget: 60,
      onTick: (_, r) => { rejectedPlans += r.rejected.A.length + r.rejected.B.length; } });
    const replay = verifyReplay(JSON.parse(JSON.stringify(session.replay)));
    if (!replay.ok) throw new Error(`${id} failed replay verification on Tick ${replay.tick}`);
    const tally = (p) => session.events.filter(p).length;
    const defs = session.ctx.catalog.cards;
    const uses = {};
    const samples = [];
    for (const e of session.events) {
      if (e.type === 'ability_announced' || e.type === 'ability_resolved' || e.type === 'ability_countered') {
        const c = session.state.cards[e.cardId], def = defs[c?.abilityId];
        if (!def?.tarot) continue;
        const key = def.operations[0].type;
        uses[key] ??= {};
        uses[key][e.type] = (uses[key][e.type] ?? 0) + 1;
        if (e.type === 'ability_resolved' && !samples.some(x => x.op === key)) {
          samples.push({ tick: e.tick, card: c.abilityId, op: key, name: def.title });
        }
      }
    }
    const guardHits = session.events.flatMap(e => (e.hits ?? []).filter(h => h.sources?.some(s => String(s.source).includes('.major.C'))).map(h => ({
      tick: e.tick, recipient: h.recipient, source: h.sources.find(s => String(s.source).includes('.major.C')).source,
      damage: h.damage, protection: h.protection,
    })));
    rows.push({ id, seed, A: a, B: b, policy: rev, result, ticks: session.state.tick, rejectedPlans,
      rejectedAtResolution: tally(e => e.type === 'command_rejected'),
      mints: tally(e => e.type === 'card_minted'), supply: tally(e => e.type === 'supply_loaded'),
      boostedMints: tally(e => e.type === 'card_minted' && e.pips?.some(p => p.multipliers?.length)),
      guardHits: guardHits.length, firstGuard: guardHits[0], uses, samples, replay: replay.ok,
      fingerprint: replay.finalFingerprint });
    if (dir) writeFileSync(join(dir, id + '.replay.json'), JSON.stringify(session.replay) + '\n');
  }
}
const result = JSON.stringify({ kind: 'loom-arcana-playtest/1', tickBudget: 60, rows }, null, 2) + '\n';
if (dir) writeFileSync(join(dir, 'summary.json'), result);
process.stdout.write(result);
