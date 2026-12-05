/**
 * The frozen behavior fingerprint of a competition run (AI competition review 01, AI-R03).
 *
 * It covers exactly what can change a game's outcome or a review: the rules profile and content,
 * the action space, observation and planning schedule, the heuristic and adapter source, each
 * contestant's configuration hash, and the inference owner's decision/review policy, view and
 * serving configuration (model, digest, schemas, policy hashes, token and deadline limits) and
 * participant admission. Dynamic status (active or consumed counters) is excluded. A run, a resume
 * and every new match admission compare the current fingerprint with the frozen one; any difference
 * refuses new inference or matches and is journaled. Offline replay and viewing never consult it.
 */
import { profileById } from '../../../fixtures/hapa/profiles.js';
import { CATALOG } from '../../../fixtures/hapa/content.js';
import { agreementPolicy } from '../protocol/agreement.js';
import { ADAPTER_REVISION, ACTION_SCOPE, OBSERVATION_REVISION, PLANNING_SCHEDULE, HEURISTIC_REVISION, hashOf } from './contract.js';

export const BEHAVIOR_REVISION = 'behavior-fingerprint/1';
/** Source files whose code decides moves (rules, controllers, the adapter); orchestration is excluded. */
export const BEHAVIOR_SOURCES = ['src/hapa/rules', 'src/hapa/controllers', 'src/hapa/competition/agent.js', 'src/hapa/competition/contract.js', 'src/hapa/protocol/agreement.js'];

/** The owner's behavior-relevant configuration from a capabilities object (no live counters). */
export function ownerBehavior(caps, participantIds = null) {
  if (!caps) return null;
  // per-participant models (only for this run's participants, and only when the owner binds any): a model
  // changed after the run froze is a behavior change; single-model owners fingerprint exactly as before
  const pm = participantIds && caps.participantModels ? Object.fromEntries([...new Set(participantIds)].sort().filter((id) => caps.participantModels[id]).map((id) => [id, { model: caps.participantModels[id].model, digest: caps.participantModels[id].digest }])) : {};
  const d = caps.limits?.decision ?? {}, r = caps.limits?.review ?? {};
  return { provider: caps.provider ? { kind: caps.provider.kind, model: caps.provider.model, digest: caps.provider.digest } : null, view: caps.viewDigest ?? null,
    explained: !!caps.explained, review: !!caps.review, participants: [...(caps.participants ?? [])].sort(),
    decision: { schemas: d.schemas ?? null, policy: d.policy_hash ?? null, maxTokens: d.max_tokens ?? null, deadlineMax: d.deadline_ms_max ?? null },
    reviewOp: caps.review ? { schema: r.schema ?? null, policy: r.policy_hash ?? null, maxTokens: r.max_tokens ?? null, deadlineMax: r.deadline_ms_max ?? null, evidenceMax: r.evidence_bytes_max ?? null, citationsMax: r.citations_max ?? null } : null,
    ...(Object.keys(pm).length ? { participantModels: pm } : {}) };
}

/** The participant IDs a run's model agents play as. */
export const modelParticipants = (agents) => Object.values(agents).filter((a) => a.mode === 'model').map((a) => a.participantId).filter(Boolean);

/**
 * @param {{ profileId: string, agents: Record<string, { configHash: string, mode: string }>, ownerCaps: any|null, sourceDigest?: string|null }} o
 * @returns {{ revision: string, parts: any, digest: string }}
 */
export function behaviorOf(o) {
  const profile = profileById(o.profileId);
  const parts = {
    game: { profileId: o.profileId, profile: hashOf(profile), content: hashOf(CATALOG), rules: profile.rulesVersion, agreement: agreementPolicy(profile) },
    action: { adapter: ADAPTER_REVISION, scope: hashOf(ACTION_SCOPE), observation: OBSERVATION_REVISION, planning: PLANNING_SCHEDULE, heuristic: HEURISTIC_REVISION },
    agents: Object.fromEntries(Object.entries(o.agents).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, a]) => [k, a.configHash])),
    owner: Object.values(o.agents).some((a) => a.mode === 'model') ? ownerBehavior(o.ownerCaps, modelParticipants(o.agents)) : null,
    source: o.sourceDigest ?? null,
  };
  return { revision: BEHAVIOR_REVISION, parts, digest: hashOf(parts) };
}

/** Paths (dot-joined) where two behavior part trees differ. */
export function behaviorDiff(a, b, path = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) || Array.isArray(b)) return [path || '(root)'];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => behaviorDiff(a[k], b[k], path ? `${path}.${k}` : k));
}

/** Node only: one digest over the behavior source files (sorted paths and contents). */
export async function sourceDigest(repoRoot) {
  const fs = await import('node:fs'), path = await import('node:path');
  const files = [];
  for (const p of BEHAVIOR_SOURCES) {
    const abs = path.join(repoRoot, p);
    if (!fs.existsSync(abs)) continue;
    if (fs.statSync(abs).isDirectory()) for (const f of fs.readdirSync(abs).filter((x) => x.endsWith('.js')).sort()) files.push(path.join(p, f));
    else files.push(p);
  }
  return hashOf(files.map((f) => [f, hashOf(fs.readFileSync(path.join(repoRoot, f), 'utf8'))]));
}
