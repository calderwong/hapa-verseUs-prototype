#!/usr/bin/env node
/** A paired seed/shelf witness. Tests integration and weighs pacing, not strength. */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createSession, playMatch, verifyReplay } from '../../src/hapa/rules/session.js';
import { profileById } from '../../fixtures/hapa/profiles.js';
import { arcanaMatch, arcanaPreset, ARCANA_PROFILE } from '../../fixtures/hapa/arcana/index.js';
import { SHOP_CARDS, SHOP_PRESETS } from '../../fixtures/hapa/protocol-shop.js';
import { ProtocolShopBot, MARKET_BOT_REV } from '../../src/hapa/controllers/protocol-shop-bot.js';
import { ArcanaBot, ARCANA_BOT_REV } from '../../src/hapa/controllers/arcana-bot.js';

const dir = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const teaching = process.argv.includes('--teaching-cards');
const reserveProbe = process.argv.includes('--shelf-reserve');
const stockWindow = process.argv.includes('--stock-window');
const priceProbe = process.argv.includes('--price-probe');
const simulationCards = bump => !bump ? SHOP_CARDS : Object.fromEntries(Object.entries(SHOP_CARDS)
  .map(([id, d]) => [id, { ...d, price: d.price + bump, revision: d.revision + 1 }]));
if (dir) mkdirSync(dir, { recursive: true });
const rows = [];
for (const seed of [7, 19, 42]) for (const swapped of [false, true]) for (const arm of (teaching ? ['original-turn', 'second-pass'] : reserveProbe ? ['listed', 'reserve-two'] : stockWindow ? ['listed', 'five-tick'] : priceProbe ? ['listed', 'plus-one'] : ['stock', 'shop'])) {
  const market = arm !== 'stock', priceBump = arm === 'plus-one' ? 1 : 0;
  const interval = arm === 'five-tick' ? 5 : 0;
  const reserveUntil = arm === 'reserve-two' ? 28 : 0;
  const id = `market-${seed}-${swapped ? 'BA' : 'AB'}-${arm}`;
  const preset = { A: swapped ? 'sunwake-2' : 'tidemark-1', B: swapped ? 'tidemark-1' : 'sunwake-2' };
  const offers = { A: SHOP_PRESETS[swapped ? 'crossroads' : 'workbench'].cards,
    B: SHOP_PRESETS[swapped ? 'workbench' : 'crossroads'].cards };
  if (arm === 'original-turn') for (const seat of ['A', 'B']) {
    offers[seat] = offers[seat].map(id => id === 'infinite-sharpening-loop-second-pass' ? 'infinite-sharpening-loop' : id);
  }
  const rev = market ? MARKET_BOT_REV : ARCANA_BOT_REV;
  const session = createSession({ matchId: id, profile: profileById(ARCANA_PROFILE),
    ...arcanaMatch(arcanaPreset(preset.A), arcanaPreset(preset.B)), seed,
    ...(market ? { shop: { ...(reserveUntil ? { version: 3, reserveCount: 2, reserveUntil } : interval ? { version: 2, purchaseInterval: interval } : { version: 1 }), offers, cards: simulationCards(priceBump) } } : {}),
    controllers: { A: { type: 'bot', revision: rev }, B: { type: 'bot', revision: rev } } });
  const Bot = market ? ProtocolShopBot : ArcanaBot;
  const bots = { A: new Bot({ seat: 'A', seed: seed * 2 + 1 }), B: new Bot({ seat: 'B', seed: seed * 2 + 2 }) };
  const result = playMatch(session, bots, { tickBudget: 60 });
  const replay = verifyReplay(JSON.parse(JSON.stringify(session.replay)));
  if (!replay.ok) throw Error(`Replay ${id} failed on Tick ${replay.tick}`);
  const type = t => session.events.filter(e => e.type === t);
  const buys = type('shop_bought');
  const effective = type('ability_resolved').filter(e => String(e.cardId).startsWith('shop.'));
  const bounty = type('bounty_earned');
  rows.push({ id, arm, market, priceBump, seed, swapped, result, ticks: session.state.tick, interval, reserveUntil,
    firstShelfEmpty: Math.min(...['A','B'].map(seller => buys.filter(event => event.seller === seller)[5]?.tick ?? Infinity)),
    buysByTick15: buys.filter(event => event.tick <= 15).length,
    firstContact: type('contact')[0]?.tick ?? null, firstBuy: buys[0]?.tick ?? null, firstProtocolResolution: effective[0]?.tick ?? null,
    firstBounty: bounty[0]?.tick ?? null, purchases: buys.length, rivalPurchases: buys.filter(e => e.buyer !== e.seller).length,
    lastPurchase: buys.at(-1)?.tick ?? null, soldOut: buys.length === 12,
    spentSupply: buys.reduce((n,e) => n + e.supply,0), spentBounty: buys.reduce((n,e) => n + e.bounty,0),
    earnedBounty: bounty.reduce((n,e) => n + e.amount,0), bountyReceipts: bounty.length,
    loadedSupply: type('supply_loaded').filter(e => !e.shop).reduce((n,e) => n + e.units / session.ctx.U,0),
    recovered: type('shop_sorcery_recovered').length,
    secondPassBought: buys.filter(e => e.defId === 'infinite-sharpening-loop-second-pass').length,
    recoverableDenials: Object.values(session.state.shop?.owned ?? {}).flat()
      .filter(r => Number.isSafeInteger(r.counteredTick)).length,
    spells: effective.length, byEffect: Object.fromEntries([...new Set(effective.map(e => e.cardId.split('.').at(-1)))].map(id =>
      [id,effective.filter(e => e.cardId.endsWith('.' + id)).length])), countered: type('ability_countered').length,
    rejected: type('command_rejected').length, replay: true, fingerprint: replay.finalFingerprint });
  if (dir && market) writeFileSync(join(dir,id+'.replay.json'),JSON.stringify(session.replay)+'\n');
}
const text = JSON.stringify({ kind: 'loom-protocol-market-playtest/1', experiment: teaching ? 'turn-vs-retry-variant' : reserveProbe ? 'listed-vs-reserve-two' : stockWindow ? 'listed-vs-five-tick' : priceProbe ? 'listed-vs-plus-one' : 'market-vs-stock', tickBudget: 60, rows },null,2)+'\n';
if (dir) writeFileSync(join(dir,'summary.json'),text);
process.stdout.write(text);
