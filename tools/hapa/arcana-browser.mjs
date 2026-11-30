#!/usr/bin/env node
// Chrome-only production/dev journey. Drive controls, read app snapshots; never edit rules state.
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const url = new URL(process.argv[2] ?? 'http://127.0.0.1:5199/versus.html?debug=1');
assert.equal(url.origin.startsWith('http://127.0.0.1:'), true, 'Use the local dev or preview server');
assert.equal(url.searchParams.has('debug'), true);
const dir = await fs.mkdtemp(path.join(tmpdir(), 'arcana-chrome-'));
const child=spawn(process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless','--window-size=1400,1000','--no-first-run','--disable-extensions','--disable-background-networking','--disable-sync','--remote-debugging-port=0','--user-data-dir='+dir,'--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',url.href],{stdio:'ignore'});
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
 await until('window.__versus && document.querySelector("#arcana-table")');
 const press = txt => ex(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(txt)}).click()`);
 const original = await ex('localStorage.getItem("hapa-versus.local-content.v1")');
 await ex('document.querySelector("#arcana-table").open=true;document.querySelector(".arcana-seat details").open=true');
 await until('document.querySelectorAll(".arcana-column").length===9 && document.querySelector(".arcana-card-read img")?.naturalWidth>0');
 const chosen=await ex(`(()=>{const a=document.querySelector('[aria-label="Seat A column 1 minor"]');const b=document.querySelector('[aria-label="Seat A column 2 minor"]');const old=a.value;a.value=b.value;a.dispatchEvent(new Event('change'));const blocked=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Start Arcana match').disabled;a.value=[...a.options].find(o=>o.value==='loom.tidemark.wands-08').value;a.dispatchEvent(new Event('change'));return {blocked,old,new:a.value};})()`);
 assert.equal(chosen.blocked,true);
 await press('Start Arcana match');
 await until('window.__versus.session?.state.tick===1 && window.__versus.el.overlay.hidden');
 const v=await ex(`(()=>{const a=window.__versus;return {bindings:a.session.manifest.decks.A.bindings,major:a.state.players.B.bank.major,b:a.session.manifest.controllers.B.revision};})()`);
 assert.equal(v.bindings['1'],chosen.new);assert.equal(Object.keys(v.major).length,4);assert.equal(v.b,'arcana-bot/1');
 await ex(`document.querySelector('button[aria-controls=roster]').click()`);
 await ex(`[...document.querySelectorAll('#roster button')].find(b=>b.getAttribute('aria-label')?.includes("B's Major Arcana in C6")).click()`);
 await until('document.querySelector(".arcana-lesson")?.textContent.includes("Loom 🧵") && document.querySelector(".cv-state")?.textContent.includes("passive")');
 assert.match(await ex('document.querySelector(".arcana-lesson a").href'),/node=.*campfire/);
 if(process.env.HAPA_SS){const ss=await cdp('Page.captureScreenshot',{format:'png'});await fs.writeFile(process.env.HAPA_SS,Buffer.from(ss.data,'base64'));}
 const cardButton=async column=>ex(`[...document.querySelectorAll('#roster button')].find(b=>b.getAttribute('aria-label')?.startsWith("A's C${column} Minor Arcana:")).click()`);
 await cardButton(1);
 await until('document.querySelector(".arcana-turns button")');
 await ex('document.querySelector(".arcana-turns").open=true;document.querySelector(".arcana-turns button").click()');
 const skill=await ex('window.__versus.plans.A.find(o=>o.type==="play_ability")');
 assert(skill?.cardId?.includes('C1'),JSON.stringify(skill));
 await cardButton(9);
 await until('document.querySelector(".supplyto")');
 await ex('document.querySelector(".supplyto").open=true;document.querySelector(".supplyto button").click()');
 const order=await ex('window.__versus.plans.A.find(o=>o.type==="load_supply")');
 assert(order?.cardId?.includes('C9'),JSON.stringify(order));
 await ex('document.querySelector(".ready-big:not([hidden])").click()');
 await until('window.__versus.lastEvents.some(e=>e.type==="supply_loaded"&&e.cardId==='+JSON.stringify(order.cardId)+') && window.__versus.lastEvents.some(e=>e.type==="formation_changed"&&e.cause==='+JSON.stringify(skill.cardId)+')');
 assert.equal(await ex('localStorage.getItem("hapa-versus.local-content.v1")'),original);
 console.log('Production browser: edited spread, duplicate rejection, signed Major + node link, board-minted Supply and formation skill resolved on Ready; normal deck storage untouched.');
 assert.deepEqual(exceptions, []);
 ws.close();
} finally {
  if (child.exitCode === null && child.signalCode === null) {
    const exited = new Promise(resolve => child.once('exit', resolve));
    child.kill();
    await exited;
  }
  await fs.rm(dir, { recursive: true, force: true });
}
