/** Public demo choices. Nexus chat uses matching Harness persona profiles; move controllers remain separate. */
export const DEMO_AVATARS = Object.freeze([
  { id: 'red-reaper', name: 'Red', agentId: 'red-local', portrait: 'red/projects/red-motion-20261015-v8/source.png', package: 'red-pose-art', revision: '2026-11-02.1', packagePath: 'red/v1/avatar-package.json' },
  { id: 'avatar-39', name: 'Thor', agentId: 'thor-local', player: 'thor', portrait: 'mesh/thor/assets/001-base.webp', package: 'thor-feline-assisted', revision: '2026-11-17.1', packagePath: 'mesh/thor/thor-package.json' },
  { id: 'avatar-46', name: 'Leo', agentId: 'leo-local', player: 'leo', portrait: 'mesh/leo/assets/leo-base.webp', package: 'leo-canine-assisted', revision: '2026-11-17.1', packagePath: 'mesh/leo/leo-package.json' },
]);
export const demoAvatar = (id = 'red-reaper') => DEMO_AVATARS.find((a) => a.id === id) ?? null;
export function heuristicMode(id = 'red-reaper') {
  const a = demoAvatar(id); if (!a) throw Error('That avatar is not included in the browser demo');
  return { mode: 'red-heuristic', avatarId: a.id, name: a.name, controller: 'Stock bot (heuristic)', location: 'In your browser', short: 'Stock bot · In your browser',
    title: `${a.name} · Heuristic bot · Runs in your browser`, explain: `${a.name}'s moves come from programmed tactical rules running in this page. No connection to Calder's agents is needed.` };
}
