#!/usr/bin/env node
// Chrome-only market journey. Drives controls and reads snapshots; never edits rules state.
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ProtocolShopBot } from '../../src/hapa/controllers/protocol-shop-bot.js';
import { createContext } from '../../src/hapa/rules/context.js';
const pacing = process.env.HAPA_SHOP_PACING;
const witnessTest = process.env.HAPA_WITNESS_SMOKE === '1';
const ledgerTest = process.env.HAPA_LEDGER_SMOKE === '1';
const width = Number(process.env.HAPA_SCREEN_WIDTH ?? 1400);
const emberTest = process.env.HAPA_EMBER_SHOP_SMOKE === '1';
const shelfTest = process.env.HAPA_SHELF_SMOKE === '1';
const teaching = process.env.HAPA_TEACHING_SMOKE === '1';
const sample = teaching ? { seller: 'A', id: 'infinite-sharpening-loop-second-pass' } : { seller: 'B', id: 'every-which-way' };
const url = new URL(process.argv[2] ?? 'http://127.0.0.1:5199/versus.html?debug=1');
assert.equal(url.origin.startsWith('http://127.0.0.1:'), true, 'Use the local dev or preview server');
assert.equal(url.searchParams.has('debug'), true);
const dir = await fs.mkdtemp(path.join(tmpdir(), 'arcana-chrome-'));
const child=spawn(process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless',`--window-size=${width},1000`,'--no-first-run','--disable-extensions','--disable-background-networking','--disable-sync','--remote-debugging-port=0','--user-data-dir='+dir,'--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',url.href],{stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try{
 let port,target;
 for(let i=0;i<80&&!port;i++){try{port=(await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split('\n')[0]}catch{await delay(100)}}
 assert(port,'Chrome unavailable');
 for(let i=0;i<80&&!target;i++){target=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'&&x.url===url.href);if(!target)await delay(100);}
 assert(target,'Page not opened');
 const ws=new WebSocket(target.webSocketDebuggerUrl);let seq=0;const pending=new Map(),exceptions=[];
 ws.onmessage=({data})=>{const j=JSON.parse(data);if(j.method==='Runtime.exceptionThrown')exceptions.push(j.params.exceptionDetails?.exception?.description??'runtime exception');pending.get(j.id)?.(j);pending.delete(j.id)};
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 const cdp=(method,params={})=>new Promise((r,j)=>{const id=++seq,t=setTimeout(()=>j(Error('CDP timeout: '+method)),25000);pending.set(id,x=>{clearTimeout(t);x.result&&!x.result.exceptionDetails?r(x.result):j(Error(JSON.stringify(x)));});ws.send(JSON.stringify({id,method,params}));});
 const ex=async expression=>(await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})).result.value;
 const until=async exp=>{for(let i=0;i<190;i++){if(await ex(exp))return;await delay(120)}throw Error(exp+' never true: '+(await ex('document.body.innerText.slice(0,600)'))+' '+exceptions.join('|'));};
 await cdp('Runtime.enable');
 if (ledgerTest) await cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
 await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
 await until('window.__versus && document.querySelector("#protocol-market-setup")');
 const press = txt => ex(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(txt)}).click()`);
 const click = sel => ex(`document.querySelector(${JSON.stringify(sel)}).click()`);
 const begin = async () => {
   await ex('document.querySelector("#protocol-market-setup").open=true');
   if (pacing) await ex(`document.querySelector('select[aria-label="Shop purchase pacing"]').value=${JSON.stringify(pacing)}`);
   if (emberTest) await ex(`const x=document.querySelector('select[aria-label="Shop deck source"]');x.value="ember";x.dispatchEvent(new Event('change'));`);
   if (witnessTest) await ex(`const x=document.querySelector('select[aria-label="Seat A shop"]');x.value='witness';x.dispatchEvent(new Event('change'));`);
   await press('Start Shop match');
 };
 await begin();
 await until('window.__versus.session?.state.tick===1 && window.__versus.el.overlay.hidden && document.querySelector(".protocol-shop-open")');
 if (pacing) {
   const rules = await ex('window.__versus.session.manifest.shop');
   assert.equal(rules.version, pacing === 'reserve' ? 3 : 2);
   if (pacing === 'reserve') {
     assert.equal(rules.reserveCount, 2);
     assert.equal(rules.reserveUntil, 28);
   } else assert.equal(rules.purchaseInterval, 5);
 }
 if (emberTest) {
   const rules = await ex(`(() => {
     const a = window.__versus;
     return { source: a.effective.arcana.source, A: Object.values(a.state.cards).filter(c => c.owner === 'A').map(c => c.abilityId),
       deck: a.ctx.catalog.cards['ember-original.ember.cups-02'].lineage.creator.id,
       shop: a.session.manifest.shop.cards['every-which-way'].creator.id };
   })()`);
   assert.equal(rules.source, 'ember');
   assert.ok(rules.A.some(id => id?.startsWith('ember-original.rainbow.')));
   assert.equal(rules.deck,'hapa:ember');
   assert.equal(rules.shop,'hapa:loom');
 }
 const seed = await ex('window.__versus.session.manifest.randomStream.seed');
 await click('.protocol-shop-open');
 if (witnessTest) {
   assert.equal(await ex('window.__versus.session.manifest.shop.offers.A[0]'), 'append-only-record');
   assert.equal(await ex('window.__versus.session.manifest.shop.offers.A.includes("loose-screws")'), false);
   await click('[data-focus-key="offer-A-witness-seal"]');
   await until('document.querySelector(".ps-detail .ps-art img")?.naturalWidth===768');
   assert.match(await ex('document.querySelector(".ps-detail").textContent'), /Magic protection against front hits/);
 }
 if (shelfTest) {
   await click('[data-focus-key="offer-A-append-only-record"]');
   await until('document.querySelector(".ps-detail .ps-art img")?.naturalWidth===768');
 }
 if (ledgerTest) {
   assert.match(await ex('document.querySelector(".ps-bounty-log").innerText'),/No settled awards yet/);
   assert.equal(await ex('document.querySelector(".protocol-shop").scrollWidth<=document.querySelector(".protocol-shop").clientWidth+1'),true);
 }
 await click(`[data-focus-key="offer-${sample.seller}-${sample.id}"]`);
 await until('document.querySelector(".ps-detail .ps-art img")?.naturalWidth>0');
 await ex('const p=document.querySelector("#ps-payment");p.value=[...p.options].find(o=>o.value).value;p.dispatchEvent(new Event("change"));');
 assert.match(await ex('document.querySelector(".ps-detail").textContent'),/Spend 2 Supply and 0 Bounty/);
 if (ledgerTest) {
   assert.match(await ex('document.querySelector(".ps-bounty-log").innerText'),/No settled awards yet/);
   const cost = await ex('document.querySelector(".ps-cost").textContent');
   assert.match(cost,/C\d+ · minted Tick 1/);
   assert.match(cost,/Mana forfeited/);
   assert.match(cost,/Ability forfeited/);
   assert.match(await ex('document.querySelector(".ps-detail").textContent'),/Queueing does not pay yet/);
   assert.equal(await ex('getComputedStyle(document.querySelector(".protocol-shop")).animationName'), 'none');
 }
 if(process.env.HAPA_SS){const ss=await cdp('Page.captureScreenshot',{format:'png'});await fs.writeFile(process.env.HAPA_SS,Buffer.from(ss.data,'base64'));}
 await press('Add purchase order');
 if (ledgerTest) assert.equal(await ex(`document.querySelector('[data-focus-key="offer-${sample.seller}-${sample.id}"]').dataset.offerState`), 'Queued');
 const buy = await ex('window.__versus.plans.A.find(o=>o.type==="shop_buy")');
 assert.equal(buy.defId,sample.id);assert.equal(buy.seller,sample.seller);
 assert.equal(await ex('window.__versus.state.cards[window.__versus.plans.A[0].supplyCardId].state'),'available');
 await click('.ps-close');
 await ex('const speed=document.querySelector("select[aria-label^=Playback]");speed.value="4";speed.dispatchEvent(new Event("change"));');
 await click('.ready-big');
 await until('window.__versus.state.tick===2 && !window.__versus.resolving && !window.__versus.playback');
 assert.equal(await ex(`window.__versus.state.cards[${JSON.stringify(buy.supplyCardId)}].state`),'shop_spent');
 assert.equal(await ex('window.__versus.state.shop.owned.A[0].defId'),sample.id);
 assert.equal(await ex('localStorage.getItem("hapa-versus.protocol-collection.v1")'),null);
 await click('.protocol-shop-open');
 if (ledgerTest) {
   assert.equal(await ex(`document.querySelector('[data-focus-key="offer-${sample.seller}-${sample.id}"]').dataset.offerState`), 'Sold');
   assert.match(await ex(`document.querySelector('[data-focus-key="owned-shop.${sample.seller}.${sample.id}"]').textContent`),/Ready$/);
 }
 if (teaching) {
   await click(`[data-focus-key="owned-shop.${sample.seller}.${sample.id}"]`);
   assert.match(await ex('document.querySelector(".ps-detail").textContent'),/No recoverable Sorcery/);
   assert.equal(await ex('!!document.querySelector(".ps-detail .ps-cta")'), false);
   assert.deepEqual(exceptions, []);
   console.log(JSON.stringify({ status: 'passed', seed, verified: ['Second Pass art loaded', 'real Supply purchase', 'no false recovery target or play button'] }));
   ws.close();
 } else {
 if (pacing === 'interval') {
   await click('[data-focus-key="offer-B-continuity-directive"]');
   assert.match(await ex('document.querySelector(".ps-detail").textContent'),/Shop reopens for you on Tick 6/);
 }
 await click('[data-focus-key="owned-shop.B.every-which-way"]');
 await press('Add play order');
 const play = await ex('window.__versus.plans.A.find(o=>o.type==="shop_play")');
 assert.equal(play.purchaseId,'shop.B.every-which-way');
 await click('.ps-close');
 await click('.ready-big');
 if (pacing || emberTest || ledgerTest || witnessTest) {
   for (let i=0; i<200; i++) {
     if (await ex('window.__versus.state.tick>=3 && !window.__versus.resolving && !window.__versus.playback')) break;
     const canPass = await ex(`[...document.querySelectorAll('button')].some(b=>!b.disabled && b.textContent.trim()==='Pass')`);
     if (canPass) await press('Pass');
     await delay(100);
   }
   await until('window.__versus.state.tick===3 && !window.__versus.resolving && !window.__versus.playback');
   assert.equal(await ex('window.__versus.session.events.some(e=>e.type==="ability_resolved"&&e.cardId==="shop.B.every-which-way")'),true);
   assert.deepEqual(exceptions, []);
   console.log(JSON.stringify({status:'passed',seed,pacing,emberTest,width,verified:[...(witnessTest ? ['Witness Court selected and frozen in manifest', 'Witness Seal art and front-only text'] : []), ...(ledgerTest ? ['cost breakdown provenance', 'Bounty source remains visible while quoting', 'queued, sold and ready states', 'no horizontal overflow', 'reduced motion'] : []),...(emberTest ? ['native EMBER table and minted Cards', 'separate author marks'] : []),'setup option stamped in manifest','rival purchase','cast next Tick', ...(pacing==='interval' ? ['reopening Tick shown after buying'] : [])]}));
   ws.close();
 } else {
 // The first two actions used only player controls. For the rest of the match an offline
 // planner proposes A's ordinary commands; submit them through the same public-plan gate.
 const planner = new ProtocolShopBot({ seat: 'A', seed: seed * 2 + 1 });
 const ctx = createContext(await ex('window.__versus.session.manifest'));
 let last = 2;
 let observed = null;
 for (let i = 0; i < 2250; i++) {
   const phase = await ex(`(()=>{const a=window.__versus;return {tick:a.state.tick,outcome:a.state.outcome,
     resolving:a.resolving,playback:!!a.playback,choice:a.pendingChoice?.req??null};})()`);
   if (phase.outcome) { observed = phase.outcome; break; }
   if (phase.tick > 75) break;
   if (phase.choice) {
     const state = await ex('window.__versus.state');
     const response = planner.choose(phase.choice, state, ctx);
     if (response.shopPurchaseId) {
       // The fixed early cast has already exercised player controls; use Pass unless the
       // current prompt explicitly offers our intended Protocol Instant.
       const used = await ex(`(()=>{const b=[...document.querySelectorAll('#decision button')].find(b=>b.getAttribute('aria-label')?.startsWith('Use '));if(b){b.click();return true;}return false;})()`);
       if (used) continue;
     }
     await press('Pass');
   } else if (phase.tick > last && !phase.resolving && !phase.playback) {
     const state = await ex('window.__versus.state');
     const commands = planner.plan(state, ctx);
     assert.equal(await ex(`window.__versus._setPlan('A',${JSON.stringify(commands)})`), true);
     await click('.ready-big');
     last = phase.tick;
   }
   await delay(90);
 }
 assert(observed, 'No rules-defined completion by Tick 75');
 await until('document.querySelector(".result .result-saved")?.textContent.includes("Every Which Way")');
 assert.equal(await ex('window.__versus.session.events.some(e=>e.type==="ability_resolved"&&e.cardId==="shop.B.every-which-way")'),true);
 const witness=await ex(`(()=>{const a=window.__versus;return {matchId:a.state.matchId,result:a.state.outcome,events:a.session.events.filter(e=>['shop_bought','bounty_earned'].includes(e.type)).length};})()`);
 await press('New match');
 await ex('document.querySelector("#protocol-market-setup").open=true;document.querySelector("#protocol-market-setup .arcana-seat details").open=true;');
 await until(`[...document.querySelectorAll('#protocol-market-setup select option')].some(o=>o.value==='every-which-way'&&o.textContent.includes('earned'))`);
 const shelfVerified = [];
 if (shelfTest) {
   const slot = n => `select[aria-label="Seat A shelf slot ${n}"]`;
   const firstSlot = slot(1);
   await ex(`const x=document.querySelector('${firstSlot}'); x.value='every-which-way'; x.dispatchEvent(new Event('change'));`);
   await until(`document.querySelector('${firstSlot}').value==='every-which-way'`);
   assert.equal(await ex(`document.querySelector('${slot(2)} option[value="every-which-way"]').disabled`),true);
   assert.match(await ex(`document.querySelector('${firstSlot}').parentElement.textContent`),/earned from Seat B · Tick 1/);
   await cdp('Page.reload');
   await until('document.querySelector("#protocol-market-setup")');
   assert.equal(await ex(`document.querySelector('${firstSlot}').value`),'every-which-way');
   await begin();
   await until('window.__versus.session?.state.tick===1 && window.__versus.el.overlay.hidden');
   assert.equal(await ex('window.__versus.session.manifest.shop.offers.A[0]'),'every-which-way');
   shelfVerified.push('Roll the Tapes art loaded', 'earned rival card selected in slot 1', 'duplicate disabled',
     'seller and acquisition Tick visible','reload retained shelf','next match admitted chosen shelf');
 }
 console.log(JSON.stringify({status:'passed',seed,witness,verified:['reduced motion', 'rival shelf', 'real mint debit', 'cast following Tick','completed match persistence','owned card offered in next setup', ...shelfVerified]}));
 assert.deepEqual(exceptions, []);
 ws.close();
 }
 }
} finally {
  if (child.exitCode === null && child.signalCode === null) {
    const exited = new Promise(resolve => child.once('exit', resolve));
    child.kill();
    await exited;
  }
  await fs.rm(dir, { recursive: true, force: true });
}
