/** Transport timing is independent of model thinking and player inactivity. */
export const EVENT_WAIT_MS = 10_000;
export const EVENT_TIMEOUT_MS = 20_000;
export const MAX_EVENT_WAIT_MS = 25_000;
export const IDLE_RECONNECT_MS = 35_000; // exceeds the longest server-held poll plus transit margin

export function connectionState(lastSeen, now, graceMs) {
  const idle = Math.max(0, now - lastSeen);
  return idle > graceMs ? 'lost' : idle > IDLE_RECONNECT_MS ? 'reconnecting' : 'connected';
}

/** Resolve every exit and remove the listener and timer, including a disconnected HTTP response. */
export function waitForEvents(match, after, waitMs, response) {
  const ready = match.eventsAfter(after);
  if (ready.length || waitMs <= 0) return Promise.resolve({ events: ready, completion: 'immediate' });
  return new Promise((resolve) => {
    let settled = false, off = () => {}, timer;
    const finish = (completion) => {
      if (settled) return;
      settled = true; clearTimeout(timer); off(); response.off('close', closed);
      resolve({ events: completion === 'events' ? match.eventsAfter(after) : [], completion });
    };
    const closed = () => finish('aborted');
    off = match.on(() => finish('events'));
    timer = setTimeout(() => finish('timeout'), waitMs);
    response.once('close', closed);
    if (response.destroyed) closed();
  });
}

/** Bounded, credential-free connection evidence. Never accepts URLs, tokens, bodies or raw errors. */
export class ConnectionDiagnostics {
  constructor(now = () => Date.now()) {
    this.now = now; this.startedAt = now(); this.recent = []; this.counts = {};
  }
  record(kind, fields = {}) {
    const row = { at: new Date(this.now()).toISOString(), kind };
    for (const key of ['elapsedMs', 'status', 'events', 'after', 'seq', 'retryMs']) {
      if (Number.isFinite(fields[key])) row[key] = Math.max(0, Math.round(fields[key]));
    }
    for (const key of ['cause', 'state', 'source', 'op', 'visibility', 'completion']) {
      if (typeof fields[key] === 'string' && /^[a-zA-Z0-9_.-]{1,48}$/.test(fields[key])) row[key] = fields[key];
    }
    this.counts[kind] = Math.min(Number.MAX_SAFE_INTEGER, (this.counts[kind] ?? 0) + 1);
    this.recent.push(row);
    if (this.recent.length > 64) this.recent.shift();
    return row;
  }
  report() {
    return { schema: 'hapa.versus.connection-diagnostics/1', startedAt: new Date(this.startedAt).toISOString(), capturedAt: new Date(this.now()).toISOString(), counts: { ...this.counts }, recent: this.recent.map((x) => ({ ...x })) };
  }
}
