/**
 * AI competition contract (Addendum 13; docs/integrations/ai-competition-and-learning-v1.md).
 *
 * Identities, revisions and hashing shared by the presentation-free coordinator, its journal, the
 * artifacts and the viewer. A competition is an experiment mode: it uses the ordinary rules and
 * validators, never changes them, and never enters human/online standings.
 */
import { sha256Hex, utf8 } from '../rules/encoding.js';

export const COMPETITION_SCHEMA = 'hapa.versus.competition/v1';
/** The model may choose among the heuristic's legal destination shortlist and prepared counters only. */
export const ADAPTER_REVISION = 'model-assisted-shortlist/0.2.0';
export const ACTION_SCOPE = Object.freeze({
  label: 'model-assisted shortlist play',
  model_controls: ['set_destination for up to 8 shortlisted parties (or hold)', 'Pass or the heuristic\'s prepared counter in a response window'],
  heuristic_controls: ['funding and Supply loading', 'card burns and abilities', 'formation and all other commands', 'responses when no counter is prepared'],
  rule_forced: ['Pass in a response window when the seat holds no response card'],
  not_claimed: 'unrestricted control or mastery of the game',
});
export const OBSERVATION_REVISION = 'seat-view/1 (public board facts at the planning boundary)';
/**
 * One-pass planning: both seats' observations are captured at the same boundary (the state does not
 * change during planning), their choices are collected against those snapshots (serially), then both
 * plans are published and committed through the profile's recorded agreement policy.
 */
export const PLANNING_SCHEDULE = 'one-pass-snapshot/v1';
export const HEURISTIC_REVISION = 'heuristic-bot/0.2.0';

/** Canonical JSON: sorted object keys (the Harness computes the same). */
export const canonical = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
export const hashOf = (v) => sha256Hex(utf8(typeof v === 'string' ? v : canonical(v)));
/** A unique identifier with a readable prefix (independent of seeds). */
export const newId = (prefix) => `${prefix}-${globalThis.crypto.randomUUID()}`;

/** Producers of a decision or command, kept distinct (HF13-01/02). */
export const PRODUCERS = Object.freeze({
  model: 'model',
  heuristic: 'heuristic',
  fallback: 'heuristic-fallback',
  forced: 'rule-forced',
  interrupted: 'interrupted-fallback',
  held: 'inference-held',
});
