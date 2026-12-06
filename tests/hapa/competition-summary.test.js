/**
 * One Second Brain summary per competition game (src/hapa/competition/summary.js). The Harness keeps
 * raw decision and review events locally; the host sends one summary per verified game and asks
 * the owner to deliver it. A missing operation or a failure never affects play. Fixture owner only.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryJournal } from '../../src/hapa/competition/journal.js';
import { FixtureHarness } from '../../src/hapa/competition/fixture-harness.js';
import { createRun, runSchedule } from '../../src/hapa/competition/run.js';
import { gameSummary, GAME_SUMMARY_SCHEMA } from '../../src/hapa/competition/summary.js';

const AGENTS = { red: { mode: 'model', participantId: 'versus-red', participantRevision: 'nexus-models-1' }, base: { mode: 'heuristic', participantId: 'heuristic-baseline', participantRevision: '1' } };
const LIMITS = { ticksPerGame: 6, decisionCalls: 50, reviewCalls: 8, games: 99, wallMs: 60e3, concurrency: 1, tokensIn: 1e6, tokensOut: 1e6, storageBytes: 64e6 };

class SummaryFixture extends FixtureHarness {
  constructor(o = {}) { super({ participants: ['versus-red'] }); this.summaries = []; this.queue = []; this.fail = o.fail ?? null; }
  async summary(body) {
    if (this.fail === 'summary') throw Object.assign(Error('no binding'), { code: 'capture_owner_unavailable' });
    const eventId = `event-${this.summaries.length + 1}`; this.summaries.push(body); this.queue.push(eventId);
    return { state: 'recorded', event_id: eventId, namespace_id: 'game:hapa-versus' };
  }
  async sync() {
    if (this.fail === 'sync') throw Object.assign(Error('owner down'), { code: 'capture_owner_unavailable' });
    const id = this.queue.shift(); return id ? { status: 'committed', event_id: id, receipt: { sequence: 1 } } : { status: 'caught_up' };
  }
}
const run = async (harness, pairs = [['red', 'base']]) => {
  const journal = await new MemoryJournal().open();
  await createRun({ journal, harness, source: { commit: 'abc123' }, profileId: 'hapa_open_10x9_v3_07', agents: AGENTS, pairs, scenarios: [{ gameSeed: 3 }], limits: LIMITS });
  await runSchedule({ journal, harness });
  return journal.all();
};

test('each game with a Harness participant sends one summary, delivered by sync', async () => {
  const h = new SummaryFixture();
  const recs = await run(h);
  const settled = recs.filter((r) => r.type === 'summary_settled');
  const games = recs.filter((r) => r.type === 'match_terminated');
  assert.equal(settled.length, games.length);
  assert.equal(h.summaries.length, games.length);
  assert.ok(settled.every((r) => r.status === 'delivered'), JSON.stringify(settled.map((r) => r.status)));
  const s = h.summaries[0];
  assert.equal(s.schema, GAME_SUMMARY_SCHEMA);
  assert.deepEqual(Object.keys(s).sort(), ['game', 'match_id', 'replay', 'result', 'run_id', 'scenario', 'schema', 'seats']);
  assert.deepEqual([s.seats.A.participant_id, s.seats.B.participant_id].sort(), [null, 'versus-red'], 'the heuristic seat names no participant');
  assert.equal(s.scenario.seed, 3); assert.equal(s.scenario.tick_limit, 6); assert.equal(s.game.revision, 'abc123');
  assert.ok(['A', 'B', 'draw', 'unfinished'].includes(s.result.outcome));
  assert.match(s.replay.replay_hash, /^[a-f0-9]{64}$/);
  assert.ok(s.replay.final_fingerprint === null || /^[a-f0-9]{64}$/.test(s.replay.final_fingerprint));
  assert.ok(Buffer.byteLength(JSON.stringify(s)) < 2048, 'small: no moves or reviews');
});

test('a summary failure or a missing operation is journaled and play goes on', async () => {
  for (const fail of ['summary', 'sync']) {
    const recs = await run(new SummaryFixture({ fail }));
    assert.ok(recs.some((r) => r.type === 'run_finished'));
    const st = recs.filter((r) => r.type === 'summary_settled').map((r) => r.status);
    assert.deepEqual([...new Set(st)], [fail === 'summary' ? 'not-recorded' : 'recorded']);
  }
  const plain = await run(new FixtureHarness({ participants: ['versus-red'] }));
  assert.deepEqual([...new Set(plain.filter((r) => r.type === 'summary_settled').map((r) => r.status))], ['unavailable']);
});

test('a game between heuristic seats sends nothing', () => {
  const s = gameSummary({ manifest: { runId: 'r', source: {}, game: { profileId: 'p' }, limits: { ticksPerGame: 80 } }, match: { matchId: 'm', seats: { A: 'base', B: 'base' }, scenario: { gameSeed: 1 } },
    agents: { base: AGENTS.base }, verification: { ok: true, outcome: { result: 'draw', tick: 80 } }, replay: null, termination: null });
  assert.equal(s.seats.A.participant_id, null); assert.equal(s.seats.B.participant_id, null);
  assert.equal(s.result.outcome, 'draw'); assert.equal(s.game.revision, 'unknown');
});
