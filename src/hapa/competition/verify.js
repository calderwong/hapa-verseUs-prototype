/**
 * Replay verification for a competition match (design §4.2): recompute the whole game from its
 * recorded plans and answers through the shared rules (no controller or model is called), compare
 * every Tick's checkpoint, then check the declared terminal envelope — outcome and final
 * fingerprint — against the recomputed values. A reported win is not trusted merely because the
 * intermediate checkpoints match. An interrupted or budget-limited run verifies as `nonterminal`.
 */
import { verifyReplay } from '../rules/session.js';
import { canonical } from './contract.js';

export function verifyMatch(replay) {
  const events = [], perTick = [];
  const v = verifyReplay(replay, { onEvents: (ev) => { perTick.push({ tick: ev.find((e) => e.tick != null)?.tick ?? perTick.length + 1, count: ev.length }); events.push(...ev); } });
  if (!v.ok) return { ok: false, status: 'diverged', ...v, events };
  const declared = replay.outcome ?? null;
  const recomputed = v.outcome ?? null;
  const fpOk = !replay.finalFingerprint || replay.finalFingerprint === v.finalFingerprint;
  let status, problem = null;
  if (recomputed) {
    status = 'terminal';
    if (!declared || canonical(declared) !== canonical(recomputed)) problem = 'declared outcome differs from the recomputed outcome';
  } else {
    status = 'nonterminal';
    if (declared && declared.result !== 'unfinished') problem = 'a result is declared but the recomputed game has none';
  }
  if (!fpOk) problem = (problem ? `${problem}; ` : '') + 'declared final fingerprint differs from the recomputed one';
  return { ok: !problem, status, problem, ticks: v.ticks, finalFingerprint: v.finalFingerprint, outcome: recomputed ?? declared, events };
}
