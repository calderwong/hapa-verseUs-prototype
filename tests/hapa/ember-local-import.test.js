import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOG } from '../../fixtures/hapa/content.js';
import { profileById, DEFAULT_PROFILE_ID } from '../../fixtures/hapa/profiles.js';
import { loadBundle } from '../../src/hapa/adapters/content.js';
import { readStore, writeStore, localCatalog, localDecks } from '../../src/hapa/presentation/local-content.js';
import { createSession, openTick, closeTick, verifyReplay } from '../../src/hapa/rules/session.js';
import { fingerprint } from '../../src/hapa/rules/encoding.js';

const p=new Map();
globalThis.localStorage={getItem:key=>p.get(key)??null,setItem:(key,value)=>{p.set(key,value);}};
const file=(name)=>JSON.parse(readFileSync(new URL('../../fixtures/hapa/'+name,import.meta.url),'utf8'));

test('opt-in full native bundle survives localStorage catalog rebuild, Major setup binding, and replay',()=>{
 const legacy=fingerprint(CATALOG),bundle=file('ember-original-complete.verseus-bundle.json'),presets=file('ember-original-complete-setups.json');
 assert.equal(CATALOG.operations.ember_major_trial,undefined);
 const i=loadBundle(bundle,localCatalog());
 assert.equal(i.ok,true,JSON.stringify(i.errors));
 assert.equal(i.received.length,156);
 const st=readStore();
 st.operations??={};
 for(const [type,version] of Object.entries(bundle.operations))if(!CATALOG.operations[type])st.operations[type]=version;
 for(const record of i.received)st.cards[record.id]=i.catalog.cards[record.id];
 st.received.push(...i.received);
 writeStore(st);
 const cat=localCatalog();
 assert.equal(fingerprint(CATALOG),legacy,'legacy base catalog remains unchanged');
 assert.equal(cat.operations.ember_major_trial.version,1);
 assert.equal(Object.values(cat.cards).filter(d=>d.id.startsWith('ember-original.')).length,156);
 st.decks={A:{bindings:{...presets.setups[0].bindings},majors:{...presets.setups[0].majors}},
           B:{bindings:{...presets.setups[2].bindings},majors:{...presets.setups[2].majors}}};
 writeStore(st);
 const profile=profileById(DEFAULT_PROFILE_ID);
 const decks=localDecks(profile);
 assert.equal(Object.keys(decks.A.bindings).length,9);
 assert.equal(Object.keys(decks.B.majors).length,4);
 for(const seat of ['A','B'])for(const id of Object.values(decks[seat].majors))assert.equal(cat.cards[id].category,'major');
 const s=createSession({matchId:'ember-both-seats',profile,catalog:cat,decks,seed:4});
 assert.equal(s.state.emberMajorTrials.length,8);
 openTick(s);
 const result=closeTick(s,{A:[],B:[]},()=>({pass:true}));
 assert.deepEqual(result.rejected,{A:[],B:[]});
 assert.equal(verifyReplay(s.replay).ok,true);
});
test('unknown persisted operation identifiers never become executable',()=>{
 const st=readStore();st.operations['malicious_impossible_operation']=1;writeStore(st);
 assert.equal(localCatalog().operations.malicious_impossible_operation,undefined);
});
