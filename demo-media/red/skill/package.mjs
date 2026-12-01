// Shared browser/Node contract. No filesystem, service start or model dependency.
export const PACKAGE_VERSION = 'hapa.avatar-performance-package.v1';
const fail = message => { throw new Error('Invalid avatar package: ' + message); };
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = (v, label) => { if (typeof v !== 'string' || !v || v.length > 400) fail(label); };
const names = (v, label) => {
  if (!Array.isArray(v) || !v.length || v.length > 64 || new Set(v).size !== v.length) fail(label);
  for (const n of v) if (typeof n !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(n)) fail(label);
};
export function relativeResource(value, directory = false) {
  if (typeof value !== 'string' || value.length > 240 || !/^[a-zA-Z0-9_./-]+$/.test(value) || value.startsWith('/') || value.includes('//')) fail('resource path');
  const segments = (directory && value.endsWith('/') ? value.slice(0, -1) : value).split('/');
  if (segments.some(p => !p || p === '.' || p === '..' || p.startsWith('.'))) fail('resource traversal');
  if (directory !== value.endsWith('/')) fail('resource type');
  return value;
}
export function validatePackage(input) {
  if (!plain(input)) fail('object required');
  const p = structuredClone(input);
  if (p.version !== PACKAGE_VERSION) fail('version');
  for (const k of ['id', 'revision', 'avatarId', 'displayName', 'renderer']) string(p[k], k);
  if (!['candidate', 'qualified', 'rejected'].includes(p.status)) fail('status');
  if (!plain(p.resources) || !plain(p.controls) || !plain(p.voice) || !plain(p.qualification)) fail('sections');
  if (Object.keys(p.resources).sort().join(',') !== 'body,face,previousSpeech,speech') fail('resource fields');
  if (Object.keys(p.qualification).sort().join(',') !== 'automated,hostParity,integrity,visual') fail('qualification fields');
  for (const k of ['face', 'body']) relativeResource(p.resources[k], true);
  for (const k of ['speech', 'previousSpeech']) relativeResource(p.resources[k]);
  if (!Array.isArray(p.canvas) || p.canvas.length !== 2 || p.canvas.some(n => !Number.isInteger(n) || n < 64 || n > 4096)) fail('canvas');
  const c = p.controls;
  for (const k of ['headPoses', 'expressions', 'winks', 'gestures', 'armPoses', 'mouthStates']) names(c[k], k);
  for (const k of ['agentTurnRange', 'previewTurnRange']) {
    if (!Array.isArray(c[k]) || c[k].length !== 2 || c[k].some(n => !Number.isFinite(n)) || c[k][0] >= c[k][1] || c[k][0] < -1 || c[k][1] > 1) fail(k);
  }
  if (c.agentTurnRange[0] < c.previewTurnRange[0] || c.agentTurnRange[1] > c.previewTurnRange[1]) fail('agent range exceeds preview');
  if (!['audio-reactive', 'aligned'].includes(c.speechMode)) fail('speech mode');
  if (!['natural', 'fixed', 'none'].includes(c.blink) || typeof c.idleBreathing !== 'boolean') fail('idle/blink');
  for (const k of ['movingArm', 'eyeCoordinates']) string(c[k], k);
  for (const k of ['liveChat', 'preparedDemos', 'owner']) string(p.voice[k], k);
  if (typeof p.voice.cmsSelection !== 'boolean') fail('CMS selection');
  if (!Array.isArray(p.unsupported) || p.unsupported.length > 64 || p.unsupported.some(v => typeof v !== 'string' || !v || v.length > 160)) fail('unsupported');
  for (const k of ['integrity', 'automated', 'visual', 'hostParity']) {
    if (!['pending', 'passed', 'failed', 'prior-review'].includes(p.qualification[k])) fail('qualification ' + k);
  }
  if (p.status === 'qualified' && Object.values(p.qualification).some(v => v !== 'passed')) fail('unproven qualification');
  if (!Array.isArray(p.assets) || !p.assets.length || p.assets.length > 256) fail('asset inventory');
  const paths = new Set();
  for (const a of p.assets) {
    if (!plain(a)) fail('asset');
    relativeResource(a.path);
    if (paths.has(a.path)) fail('duplicate asset');
    paths.add(a.path);
    if (!/^[a-f0-9]{64}$/.test(a.sha256) || !Number.isSafeInteger(a.bytes) || a.bytes < 1 || a.bytes > 16 * 1024 * 1024) fail('asset integrity');
  }
  for (const name of ['speech', 'previousSpeech']) if (!paths.has(p.resources[name])) fail('missing ' + name);
  for (const file of ['source.png', 'expression-manifest.json', 'keyframes/left.png', 'keyframes/right.png']) if (!paths.has(p.resources.face + file)) fail('missing face asset ' + file);
  for (const pose of [...c.armPoses, 'rest', 'plate']) if (!paths.has(p.resources.body + pose + '.png')) fail('missing body asset ' + pose);
  return p;
}
export function resolveResources(input, mountURL) {
  const p = validatePackage(input), base = new URL(mountURL);
  if (!['http:', 'https:'].includes(base.protocol) || base.search || base.hash || base.username || base.password || !base.pathname.endsWith('/')) fail('mount URL');
  return Object.fromEntries(Object.entries(p.resources).map(([name, value]) => [name, new URL(value, base).href]));
}
export function capabilitiesFor(input) {
  const p = validatePackage(input), c = p.controls;
  return {
    contract_version: 'hapa.avatar-drive.v1', avatar: p.avatarId, renderer: p.renderer, status: 'local-preview',
    package: {id:p.id, revision:p.revision, version:p.version, status:p.status, qualification:p.qualification},
    poses: {head:c.headPoses, model_turn_range:c.agentTurnRange, preview_turn_range:c.previewTurnRange, turn_units:'normalized, not degrees', arm:c.armPoses},
    face: {expressions:c.expressions, winks:c.winks, eye_coordinates:c.eyeCoordinates, blink:c.blink, speech:c.speechMode, mouth_states:c.mouthStates},
    body: {gestures:c.gestures, moving_arm:c.movingArm, timing:'host-owned anticipation, hold, return', other_hand:'fixed in pocket'},
    idle: {breathing:c.idleBreathing, style:'varied breath and shoulder/head follow-through', reduced_motion:true},
    voice: p.voice, unsupported:p.unsupported,
    dependencies: {face:p.resources.face, arms:p.resources.body, speech:p.voice.liveChat},
    privacy:'Local text inference and speech playback. No automatic microphone, camera, model loading or cloud call. Prepared Voice Cards remain owned by Avatar Builder.'
  };
}
export function assertPlanSupported(input, plan) {
  const p = validatePackage(input), c = p.controls;
  for (const [key, list] of [['expression',c.expressions],['gesture',c.gestures],['wink',c.winks]]) if (!list.includes(plan[key])) throw Error('Unsupported avatar control: ' + key);
  if (!Number.isFinite(plan.turn) || plan.turn < c.agentTurnRange[0] || plan.turn > c.agentTurnRange[1]) throw Error('Unsupported avatar turn');
  return plan;
}
