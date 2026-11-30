#!/usr/bin/env node
/** Eight mirrored heuristic witnesses. Catalog, seats, seeds and controller are paired; only the Shop changes. */
import { emberShopTable, EMBER_SHOP_PRESETS, EMBER_SHOP_HASH } from '../../fixtures/hapa/ember-shop-table.js';
import { SHOP_CARDS, SHOP_PRESETS } from '../../fixtures/hapa/protocol-shop.js';
import { profileById, DEFAULT_PROFILE_ID } from '../../fixtures/hapa/profiles.js';
import { createSession, playMatch, verifyReplay } from '../../src/hapa/rules/session.js';
import { ProtocolShopBot, EMBER_MARKET_BOT_REV } from '../../src/hapa/controllers/protocol-shop-bot.js';

const profile = profileById(DEFAULT_PROFILE_ID);
const rainbow = EMBER_SHOP_PRESETS.find(s=>s.deck==='rainbow').id;
const ember = EMBER_SHOP_PRESETS.find(s=>s.deck==='ember').id;
const witnessProbe = process.argv.includes('--witness');
const rows = [];
for (const seed of [7,11]) for (const swap of [false,true]) for (const trial of [false,true]) {
  const shopOn = trial || witnessProbe;
  const challenger = witnessProbe && trial ? SHOP_PRESETS.witness : SHOP_PRESETS.workbench;
  const decks = swap ? [ember,rainbow] : [rainbow,ember];
  const market = { version:1, cards:SHOP_CARDS, offers: swap ?
    { A:SHOP_PRESETS.crossroads.cards, B:challenger.cards } :
    { A:challenger.cards, B:SHOP_PRESETS.crossroads.cards } };
  const rev = { type:'bot',revision:EMBER_MARKET_BOT_REV };
  const matchId = `ember-shop-${seed}-${swap?'BA':'AB'}-${witnessProbe ? (trial?'court':'workbench') : (shopOn?'on':'off')}`;
  const session = createSession({matchId,profile, ...emberShopTable(...decks), seed,
    ...(shopOn ? { shop:market } : {}), controllers:{ A:rev,B:rev } });
  const bot = seat => new ProtocolShopBot({seat,seed:2*seed+(seat==='A'?1:2),ember:true});
  const result = playMatch(session,{ A:bot('A'),B:bot('B') },{ tickBudget:50 });
  const verified = verifyReplay(JSON.parse(JSON.stringify(session.replay)));
  if (!verified.ok) throw Error(matchId+' failed replay');
  const get = type => session.events.filter(e=>e.type===type);
  const buys=get('shop_bought');
  rows.push({matchId,seed,swap,shopOn,shelf:challenger.title,result,firstContact:get('contact')[0]?.tick??null,nativeResolutions:get('ability_resolved')
    .filter(e=>session.state.cards[e.cardId]?.abilityId?.startsWith('ember-original.')).length,
    protocolResolutions:get('ability_resolved').filter(e=>e.cardId?.startsWith('shop.')).length,
    purchased:buys.length,rival:buys.filter(e=>e.buyer!==e.seller).length,
    spentSupply:buys.reduce((n,e)=>n+e.supply,0),vowInterceptions:get('ember_vow_intercepted').length,
    mentorEchoes:get('ember_mentor_echoed').length,shopRecoveries:get('shop_sorcery_recovered').length,
    bountyAwards:get('bounty_earned').length,rejected:get('command_rejected').length,replay:verified.finalFingerprint});
}
console.log(JSON.stringify({version:1,experiment:witnessProbe?'workbench-vs-witness-court':'shop-on-vs-off',bundle:EMBER_SHOP_HASH,controller:EMBER_MARKET_BOT_REV,tickBudget:50,rows},null,2));
