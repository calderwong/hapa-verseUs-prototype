/**
 * Per-participant models in competition runs (docs/integrations/nexus-avatar-models.md). When the
 * inference owner binds participants to their own local models (Harness `participant_models`), each
 * model agent's configuration — and so its hash — names its own model; the run's owner fingerprint
 * covers those models, so a model changed after the run froze refuses to resume. A single-model
 * owner fingerprints exactly as before. Fixture owner only: no model runs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryJournal } from '../../src/hapa/competition/journal.js';
import { FixtureHarness } from '../../src/hapa/competition/fixture-harness.js';
import { createRun, behaviorCheck } from '../../src/hapa/competition/run.js';
import { capabilitiesOf, capsForParticipant } from '../../src/hapa/competition/harness.js';
import { ownerBehavior } from '../../src/hapa/competition/behavior.js';

const PARTICIPANTS = ['versus-competitor', 'versus-red', 'versus-thor', 'versus-leo'];
const MODELS = { 'versus-red': { provider: 'qwen4', model: 'qwen4-35b-a3b-4bit', digest: 'q'.repeat(64) }, 'versus-thor': { provider: 'ornith', model: 'ornith-1.5-35b-a3b-4bit', digest: 'o'.repeat(64) },
  'versus-leo': { provider: 'inkling', model: 'inkling-2-mini-4bit', digest: 'i'.repeat(64) }, 'versus-competitor': { provider: 'default', model: 'fixture-chooser (not a model)', digest: 'fixture' } };

class ModelsFixture extends FixtureHarness {
  constructor(models) { super({ participants: PARTICIPANTS }); this.models = models; }
  async status() { return { ...(await super.status()), ...(this.models ? { participant_models: this.models } : {}) }; }
}
const AGENTS = { red: { mode: 'model', participantId: 'versus-red', participantRevision: 'nexus-models-1' }, thor: { mode: 'model', participantId: 'versus-thor', participantRevision: 'nexus-models-1' },
  leo: { mode: 'model', participantId: 'versus-leo', participantRevision: 'nexus-models-1' }, base: { mode: 'heuristic', participantId: 'heuristic-baseline', participantRevision: '1' } };
const LIMITS = { ticksPerGame: 4, decisionCalls: 50, reviewCalls: 0, games: 99, wallMs: 60e3, concurrency: 1, tokensIn: 1e6, tokensOut: 1e6, storageBytes: 64e6 };
const create = async (harness, agents = AGENTS) => createRun({ journal: await new MemoryJournal().open(), harness, source: { commit: 'test' }, profileId: 'hapa_open_10x9_v3_07', agents,
  pairs: [['red', 'thor']], scenarios: [{ gameSeed: 3 }], limits: LIMITS });

test('each model agent names its own participant model; the default-bound participant keeps the default', async () => {
  const caps = capabilitiesOf(await new ModelsFixture(MODELS).status());
  assert.deepEqual(Object.keys(caps.participantModels), ['versus-leo', 'versus-red', 'versus-thor'], 'default bindings are not listed');
  assert.equal(capsForParticipant(caps, 'versus-thor').provider.model, 'ornith-1.5-35b-a3b-4bit');
  assert.equal(capsForParticipant(caps, 'versus-competitor').provider.model, 'fixture-chooser (not a model)');
  const m = await create(new ModelsFixture(MODELS));
  assert.deepEqual(['red', 'thor', 'leo'].map((k) => m.agents[k].config.model.provider.model), ['qwen4-35b-a3b-4bit', 'ornith-1.5-35b-a3b-4bit', 'inkling-2-mini-4bit']);
  assert.equal(new Set(['red', 'thor', 'leo'].map((k) => m.agents[k].configHash)).size, 3, 'three models, three configurations');
  assert.equal(m.agents.base.config.model, null, 'the heuristic baseline names no model');
  assert.deepEqual(Object.keys(m.behavior.parts.owner.participantModels), ['versus-leo', 'versus-red', 'versus-thor']);
});

test('a participant model changed after the run froze refuses to resume', async () => {
  const m = await create(new ModelsFixture(MODELS));
  assert.equal((await behaviorCheck(m, new ModelsFixture(MODELS), null)).ok, true);
  const swapped = { ...MODELS, 'versus-thor': { ...MODELS['versus-thor'], model: 'some-other-model', digest: 'x'.repeat(64) } };
  const r = await behaviorCheck(m, new ModelsFixture(swapped), null);
  assert.equal(r.ok, false);
  assert.ok(r.diff.some((d) => d.includes('participantModels')), r.diff.join(', '));
});

test('a single-model owner fingerprints exactly as before', async () => {
  const plain = capabilitiesOf(await new FixtureHarness({ participants: PARTICIPANTS }).status());
  assert.equal('participantModels' in plain, false);
  assert.equal(capsForParticipant(plain, 'versus-red'), plain);
  assert.equal('participantModels' in ownerBehavior(plain, ['versus-red']), false);
  const defaultsOnly = capabilitiesOf(await new ModelsFixture({ 'versus-red': MODELS['versus-competitor'] }).status());
  assert.equal('participantModels' in defaultsOnly, false, 'a binding to the default model changes nothing');
});
