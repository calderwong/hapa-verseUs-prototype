import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTesterEmail, testerCredit, TESTER_CREDIT_NOTICE } from '../../src/hapa/nexus/tester-credit.js';
import { readTesterCookie, rememberTesterEmail, TESTER_COOKIE } from '../../src/hapa/demo/tester-cookie.js';
import { reserve } from '../../src/hapa/nexus/browser.js';

test('optional tester credit requires the displayed notice, is bounded, and is never a verified identity', () => {
  for (const x of [undefined, null, '', '  ']) assert.equal(normalizeTesterEmail(x), null);
  assert.equal(normalizeTesterEmail('  Tester+play@example.com '), 'Tester+play@example.com');
  for (const x of ['bad', 'a@b', 'a\n@b.co', '<x>@b.co', 'a@b co', {}, 'x'.repeat(255)+'@example.com']) assert.throws(() => normalizeTesterEmail(x));
  assert.throws(() => testerCredit('tester@example.com', 'old'), /notice/);
  assert.equal(testerCredit('', null), null);
  const c = testerCredit('tester@example.com', TESTER_CREDIT_NOTICE, 'fixture-time');
  assert.equal(c.verified, false); assert.equal(c.suppliedAt, 'fixture-time'); assert.equal(c.purpose, 'recognize-playtest-contributions');
});

test('email cookie persists, is safely encoded, scoped, secure and can be forgotten', () => {
  const jar = new Map(); let header;
  const doc = { get cookie() { return [...jar].map(([k,v])=>`${k}=${v}`).join('; '); }, set cookie(v) { header=v; const [pair]=v.split(';'); const i=pair.indexOf('='); if (v.includes('Max-Age=0;')) jar.delete(pair.slice(0,i)); else jar.set(pair.slice(0,i),pair.slice(i+1)); } };
  assert.equal(rememberTesterEmail('tester+credit@example.com', true, doc, '/hapa-verseUs-prototype/', true), true);
  assert.match(header, /Path=\/hapa-verseUs-prototype\/; Max-Age=15552000; SameSite=Strict; Secure$/);
  assert.equal(readTesterCookie(doc), 'tester+credit@example.com');
  assert.equal(rememberTesterEmail('tester+credit@example.com', false, doc, '/hapa-verseUs-prototype/', true), false);
  assert.equal(readTesterCookie(doc), '');
  assert.equal(readTesterCookie({ cookie: `${TESTER_COOKIE}=%broken` }), '');
  assert.equal(rememberTesterEmail('tester@example.com', true, {get cookie(){return ''},set cookie(v){}}, '/', true), false, 'blocked cookies never claim remembered');
});

test('reservation sends email only when supplied and never puts it in the URL', async t => {
  const calls=[]; t.mock.method(globalThis,'fetch',async (url,o)=>{calls.push({url,body:JSON.parse(o.body)});return new Response(JSON.stringify({sessionId:'fixture'}));});
  await reserve('https://fixture.invalid','leo-local');
  await reserve('https://fixture.invalid','thor-local',{testerEmail:'tester@example.com',testerNotice:TESTER_CREDIT_NOTICE});
  assert.equal('testerEmail' in calls[0].body,false);
  assert.equal(calls[1].body.testerEmail,'tester@example.com'); assert.equal(calls[1].body.testerNotice,TESTER_CREDIT_NOTICE);
  assert.ok(calls.every(x=>!x.url.includes('@')));
});
