/**
 * One Second Brain summary per finished competition game (Harness `game-summary`).
 *
 * The Harness keeps every decision, review and chat event in its local journal only. When a game
 * is verified, the host sends one bounded summary (players, models' participants, seed, result,
 * replay hashes); the Harness adds what it answered itself for that match and queues one event in
 * its Second Brain capture namespace. Delivery is the Harness's explicit `sync` call, one event
 * per call, made here right after the summary.
 *
 * A summary is never a condition of play: a missing Harness operation, an unconfigured capture
 * binding or a failed delivery is journaled (`summary_settled`) and the run goes on.
 */
import { hashOf } from './contract.js';

export const GAME_SUMMARY_SCHEMA = 'hapa.game-summary-request/1';
const HEX64 = /^[a-f0-9]{64}$/;
const hex = (v) => { const s = typeof v === 'string' ? v.replace(/^sha256:/, '') : null; return s && HEX64.test(s) ? s : null; };

/** The summary request for one verified (or unverifiable) match. Pure; no I/O. */
export function gameSummary({ manifest, match, agents, verification, replay, termination }) {
  const seat = (s) => { const a = agents[match.seats[s]]; return { participant_id: a?.mode === 'model' ? a.participantId : null, label: String(match.seats[s]).slice(0, 120) || s }; };
  const o = verification?.outcome ?? termination?.outcome ?? null;
  const outcome = o?.result === 'win' ? o.winner : o?.result === 'draw' ? 'draw' : 'unfinished';
  const reason = o?.result === 'win' ? (o.reasons ?? []).map((r) => r.reason).join(', ') || null
    : o?.result === 'draw' ? 'both sides lost on the same Tick' : (o?.reason ?? termination?.reason ?? null);
  const commit = manifest.source?.commit;
  return {
    schema: GAME_SUMMARY_SCHEMA,
    game: { name: 'hapa-versus', revision: typeof commit === 'string' && /^[A-Za-z0-9]/.test(commit) ? commit.slice(0, 40) : 'unknown' },
    run_id: manifest.runId, match_id: match.matchId,
    scenario: { seed: match.scenario.gameSeed, profile: manifest.game.profileId, tick_limit: manifest.limits.ticksPerGame },
    seats: { A: seat('A'), B: seat('B') },
    result: { outcome, reason: reason ? String(reason).slice(0, 240) : null, tick: Number.isSafeInteger(o?.tick) ? o.tick : (verification?.ticks ?? 0) },
    replay: { verified: !!verification?.ok, final_fingerprint: hex(verification?.finalFingerprint), replay_hash: replay ? hex(hashOf(replay)) : null },
  };
}

/**
 * Send the match's summary once and deliver it. Idempotent per match through the run journal:
 * a settled summary is not sent again (the Harness also refuses a changed one for the same match).
 */
export async function sendSummary({ journal, harness, manifest, match, agents, verification, replay, termination, log = () => {} }) {
  if (journal.all().some((r) => r.matchId === match.matchId && r.type === 'summary_settled')) return null;
  const body = gameSummary({ manifest, match, agents, verification, replay, termination });
  const base = { runId: manifest.runId, matchId: match.matchId, summaryHash: hashOf(body) };
  if (!body.seats.A.participant_id && !body.seats.B.participant_id) return journal.append('summary_settled', { ...base, status: 'not-applicable', reason: 'no Harness participant played this game' });
  if (typeof harness?.summary !== 'function') return journal.append('summary_settled', { ...base, status: 'unavailable', reason: 'the inference owner offers no game-summary operation' });
  let recorded;
  try { recorded = await harness.summary(body); }
  catch (e) { log(`summary ${match.matchId}: ${e.code ?? e.message}`); return journal.append('summary_settled', { ...base, status: 'not-recorded', reason: e.code ?? e.message }); }
  // one explicit delivery per call; a few calls also catch up an earlier undelivered summary
  const deliveries = [];
  for (let i = 0; i < 3; i++) {
    let d;
    try { d = await harness.sync(); } catch (e) { deliveries.push({ status: 'failed', error: e.code ?? e.message }); break; }
    deliveries.push({ status: d.status, eventId: d.event_id ?? null, sequence: d.receipt?.sequence ?? null, error: d.error ?? null });
    if (d.status !== 'committed' || d.event_id === recorded.event_id) break;
  }
  const delivered = deliveries.some((d) => d.eventId === recorded.event_id && d.status === 'committed');
  return journal.append('summary_settled', { ...base, status: delivered ? 'delivered' : 'recorded', eventId: recorded.event_id, namespace: recorded.namespace_id ?? null, deliveries });
}
