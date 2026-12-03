import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createServer } from 'node:http';
import { NexusHost, savedSession } from '../../src/hapa/nexus/browser.js';
import { NexusTelemetry } from '../../src/hapa/demo/demo-ui.js';
import { connectionState, waitForEvents, ConnectionDiagnostics } from '../../src/hapa/nexus/transport.js';

const reservation = { endpoint: 'https://fixture.invalid', sessionId: 'private-session', token: 'secret-test-token', agent: {}, graceMs: 60_000 };
const json = (x, status = 200) => new Response(JSON.stringify(x), { status });
const turn = () => new Promise((r) => setImmediate(r));
async function settle(host) { for (let i = 0; host._reading && i < 30; i++) await turn(); assert.equal(host._reading, false); }

// The original host uses request-arrival time and a 15s idle threshold. Its 20s event wait
// necessarily crosses that threshold on a quiet board, with no failed network request.
test('quiet legacy long polls reproduce false reconnects; new browser polling stays below that threshold', async (t) => {
  let clock = 1_000_000, polls = 0, concurrent = 0, maxConcurrent = 0, falseDrops = 0;
  assert.ok(20_000 > 15_000, 'original quiet poll is marked reconnecting before it can finish');
  t.mock.method(Date, 'now', () => clock);
  const host = new NexusHost(reservation), events = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/call')) return json({ result: { seq: 12, boot: 'epoch-1' } });
    concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent);
    const u = new URL(url); assert.equal(u.searchParams.get('after'), '12', 'resume starts after the snapshot, not old warnings');
    const wait = Number(u.searchParams.get('wait')); clock += wait + 2500;
    if (wait + 2500 > 15_000) falseDrops++;
    await turn(); concurrent--; polls++;
    if (polls === 5) host.close();
    return json({ events: [], boot: 'epoch-1', seq: 12 });
  });
  host.onEvent((e) => events.push(e)); host.onEvent(() => {});
  await turn(); assert.equal(polls, 0, 'subscriptions do not spin before match.get');
  await host.call('match.get'); await settle(host);
  assert.equal(polls, 5); assert.equal(falseDrops, 0); assert.equal(maxConcurrent, 1);
  assert.deepEqual(events, []); assert.equal(host.connectionReport().counts['poll-failed'] ?? 0, 0);
});

test('host accepts the maximum quiet poll and still detects an absent browser', () => {
  assert.equal(connectionState(0, 25_000, 60_000), 'connected');
  assert.equal(connectionState(25_000, 50_000, 60_000), 'connected');
  assert.equal(connectionState(25_000, 60_001, 60_000), 'reconnecting');
  assert.equal(connectionState(25_000, 85_001, 60_000), 'lost');
});

test('a quiet HTTP request finishes normally; client cancellation settles and releases subscriptions', async (t) => {
  const listeners = new Set(); let lastResponse, settledAbort;
  const match = { eventsAfter: () => [], on(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
  const aborted = new Promise((r) => { settledAbort = r; });
  const server = createServer(async (req, res) => {
    lastResponse = res;
    const out = await waitForEvents(match, 0, req.url === '/cancel' ? 1000 : 20, res);
    if (out.completion === 'aborted') { settledAbort(); return; }
    res.end(JSON.stringify(out));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const result = await (await fetch(url, { signal: AbortSignal.timeout(2000) })).json();
  assert.deepEqual(result, { events: [], completion: 'timeout' }); assert.equal(listeners.size, 0);
  const controller = new AbortController(); const pending = fetch(`${url}/cancel`, { signal: controller.signal });
  for (let i = 0; !listeners.size && i < 50; i++) await new Promise((r) => setTimeout(r, 2));
  assert.equal(listeners.size, 1); controller.abort(); await assert.rejects(pending);
  await Promise.race([aborted, new Promise((_, reject) => { const timer = setTimeout(() => reject(Error('abort did not settle')), 2000); timer.unref(); })]);
  assert.equal(listeners.size, 0); assert.equal(lastResponse.listenerCount('close'), 0);
});

test('event delivery clears its timer and response-close listener exactly once', async () => {
  const response = new EventEmitter(), listeners = new Set(); let rows = [];
  const match = { eventsAfter: () => rows, on(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
  const pending = waitForEvents(match, 0, 1000, response);
  rows = [{ seq: 1 }]; for (const fn of [...listeners]) fn();
  assert.deepEqual(await pending, { events: rows, completion: 'events' });
  assert.equal(response.listenerCount('close'), 0); assert.equal(listeners.size, 0);
});

test('HTTP failure evidence retains status and source; close cancels retries', async (t) => {
  const host = new NexusHost(reservation);
  t.mock.method(globalThis, 'fetch', async (url) => url.endsWith('/call') ? json({ result: { seq: 0, boot: '1' } }) : json({}, 502));
  host.onEvent(() => {}); await host.call('match.get');
  for (let i = 0; !host._wake && i < 30; i++) await turn();
  assert.equal(host.connection, 'reconnecting');
  const report = host.connectionReport();
  assert.equal(report.counts['poll-failed'], 1);
  assert.equal(report.recent.find((x) => x.kind === 'poll-failed').status, 502);
  assert.equal(report.recent.find((x) => x.kind === 'poll-failed').cause, 'http');
  host.close(); await settle(host); assert.equal(host._retryTimer, null);
});

test('closing an in-flight event reader aborts it without a spurious disconnect', async (t) => {
  const host = new NexusHost(reservation), events = []; let signal;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/call')) return json({ result: { seq: 0, boot: '1' } });
    signal = options.signal;
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('closed', 'AbortError')), { once: true }));
  });
  host.onEvent((e) => events.push(e)); await host.call('match.get');
  host.close(); await settle(host);
  assert.equal(signal.aborted, true); assert.deepEqual(events, []);
  assert.equal(host.connectionReport().counts['poll-failed'] ?? 0, 0);
});

test('connection report distinguishes host warnings and stays bounded and credential-free', async (t) => {
  const host = new NexusHost(reservation); let polls = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/call')) return json({ result: { seq: 1, boot: '1' } });
    if (++polls > 1) host.close();
    return json({ seq: 3, boot: '1', events: [{ type: 'match', kind: 'connection', state: 'reconnecting', seq: 2 }, { type: 'match', kind: 'connection', state: 'connected', seq: 3 }] });
  });
  host.onEvent(() => {}); await host.call('match.get'); await settle(host);
  assert.equal(host.connectionReport().counts['host-connection'], 2);
  const d = new ConnectionDiagnostics();
  for (let i = 0; i < 1000; i++) d.record('poll-failed', { status: 502, cause: 'http', token: reservation.token, url: reservation.endpoint, body: 'PRIVATE', elapsedMs: 30 });
  const report = d.report(), encoded = JSON.stringify(report);
  assert.equal(report.recent.length, 64); assert.equal(report.counts['poll-failed'], 1000);
  assert.ok(encoded.length < 32 * 1024);
  for (const secret of [reservation.token, reservation.endpoint, reservation.sessionId, 'PRIVATE']) assert.ok(!encoded.includes(secret));
});

test('telemetry does not render a match bar before a session exists', () => {
  const app = { opponentMode: { mode: 'nexus-agent' }, _renderMatchBar() { throw Error('premature render'); } };
  const telemetry = new NexusTelemetry(app, { onEvent: () => () => {} }, {});
  assert.doesNotThrow(() => telemetry._on({ type: 'match', kind: 'remoteReady' }));
  assert.equal(app.opponentMode.status, 'Waiting for you');
  telemetry.dispose();
});

test('a stalled request is recorded as a timeout, while malformed HTTP 200 is a distinct response failure', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const host = new NexusHost(reservation);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/call')) return json({ result: { seq: 0, boot: '1' } });
    return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true }));
  });
  host.onEvent(() => {}); await host.call('match.get');
  t.mock.timers.tick(20_000); await turn();
  assert.equal(host.connectionReport().recent.find((x) => x.kind === 'poll-failed').cause, 'timeout');
  host.close(); await settle(host);
  const malformed = new NexusHost(reservation);
  t.mock.method(globalThis, 'fetch', async () => json({ notEvents: true }));
  await assert.rejects(malformed._poll(), /Invalid event response/);
  assert.equal(malformed.connectionReport().recent.at(-1).cause, 'invalid-response');
  malformed.close();
});


test('an active match older than 15 minutes remains resumable; the host decides expiry', (t) => {
  const value = JSON.stringify({ ...reservation, savedAt: '2026-01-01T00:00:00Z' });
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => value } });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous); else delete globalThis.sessionStorage; });
  assert.equal(savedSession().sessionId, reservation.sessionId);
  globalThis.sessionStorage.getItem = () => '{}';
  assert.equal(savedSession(), null);
});
