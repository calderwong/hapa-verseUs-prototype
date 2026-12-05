/**
 * The admitted Nexus agent binding (NEX-08/09, TEL-02): which Harness participant plays, through
 * which controller scope, and what the public may know about it. One binding per match; a changed
 * participant, model profile or adapter makes a new binding (a new configuration hash).
 */
import { CompetitionAgent } from '../competition/agent.js';
import { capabilitiesOf, capsForParticipant } from '../competition/harness.js';
import { ADAPTER_REVISION, HEURISTIC_REVISION, ACTION_SCOPE } from '../competition/contract.js';

/**
 * The demo's agent descriptors (host policy chooses which are offered). Each avatar is its own Harness
 * participant, so the owner can bind it to its own local model (Harness participant_providers; see
 * docs/integrations/nexus-avatar-models.md). Today: Red → Qwen4 35B-A3B, Thor → Ornith 1.5 35B-A3B,
 * Leo → Inkling 2 Mini. The model actually used is read from the owner's status, never assumed here.
 */
export const NEXUS_AGENTS = Object.freeze({
  'thor-local': { id: 'thor-local', label: 'Thor (local agent)', avatarId: 'avatar-39', participant: { id: 'versus-thor', revision: 'nexus-models-1' } },
  'leo-local': { id: 'leo-local', label: 'Leo (local agent)', avatarId: 'avatar-46', participant: { id: 'versus-leo', revision: 'nexus-models-1' } },
  'red-local': { id: 'red-local', label: 'Red (local agent)', avatarId: 'red-reaper', participant: { id: 'versus-red', revision: 'nexus-models-1' } },
});

/**
 * Whether the participant's own model endpoint answered the owner's latest health check
 * (Harness `provider_health`, keyed by provider name). Null when the owner does not report health;
 * a busy model still answers. Used so a stopped model host shows its avatar as not ready.
 * @returns {{ ok: boolean, error?: string } | null}
 */
export function modelHealthOf(ownerStatus, participantId) {
  const name = ownerStatus?.participant_models?.[participantId]?.provider ?? 'default';
  return ownerStatus?.provider_health?.[name] ?? null;
}

/**
 * Bind an agent for one match from the owner's actual status. Returns null when the owner does not
 * admit the participant or offers no decision schema (never a substitute).
 */
export function bindAgent(descriptor, ownerStatus, deadlines) {
  const base = capabilitiesOf(ownerStatus);
  if (!base.configured || !base.participants.includes(descriptor.participant.id)) return null;
  // the participant's own model when the owner binds one (otherwise the owner's default model); it is
  // part of the agent's configuration, so a different model is a different agent configuration hash
  const caps = capsForParticipant(base, descriptor.participant.id);
  const agent = new CompetitionAgent({ key: descriptor.id, instanceId: `nexus-${descriptor.id}`, mode: 'model', participantId: descriptor.participant.id, participantRevision: descriptor.participant.revision, caps, deadlines });
  const info = { id: descriptor.id, label: descriptor.label, avatarId: descriptor.avatarId, participant: descriptor.participant, configHash: agent.configHash,
    controller: { kind: 'model-assisted', adapter: ADAPTER_REVISION, heuristic: HEURISTIC_REVISION, label: ACTION_SCOPE.label, model: [...ACTION_SCOPE.model_controls], heuristic_controls: [...ACTION_SCOPE.heuristic_controls], rule_forced: [...ACTION_SCOPE.rule_forced] },
    model: caps.provider ? { kind: caps.provider.kind ?? null, model: caps.provider.model ?? null, provider: caps.provider.name ?? 'default' } : null, requestSchema: agent.config.model?.request_schema ?? null };
  return { agent, info };
}
