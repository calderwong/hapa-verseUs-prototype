/** Authored Protocol Market prototypes. Identity and lessons are thematic; effect words are rules. */
const creator = Object.freeze({ id: 'hapa:loom', kind: 'author_mark', label: 'Loom 🧵' });
const canon = 'Hapa · docs/PROCESS_FLOW_CARDS.md · Sequential Pass Triad';
const index = 'Hapa · docs/HAPA_PROTOCOL_CARDS.md · Operating Card Library';

const cards = [
  {
    id: 'loose-screws', title: 'Loose Screws', color: 'green', type: 'sorcery', price: 2,
    effect: { kind: 'resupply', amount: 2 },
    text: 'An active friendly party receives 2 Supply when this sorcery resolves. Counterable.',
    flavor: 'One joint has to hold before the rest can find its fit.',
    lesson: 'Fund the next working connection; tighten once the parts fit together. Making a small start is not finishing the job.',
    node: 'hapa-quest-keeper', source: 'Hapa Versus · docs/workflows/LOOSE_SCREWS.md · v1.0.0',
  },
  {
    id: 'infinite-sharpening-loop', title: 'Infinite Sharpening Loop', color: 'green', type: 'sorcery', price: 2,
    effect: { kind: 'turn' },
    text: 'Turn an active friendly party to a legal new facing when this sorcery resolves. It cannot break hostile contact. Counterable.',
    flavor: 'What came back to the wheel was not the same edge.',
    lesson: 'Make another pass when the last outcome actually tells you what to change. The game grants one correction, not an infinite resource loop.',
    node: 'hapa-second-brain-node', source: index + ' · Continuous Sharpening (related); requested title and gameplay are a prototype interpretation',
  },
  {
    id: 'with-flair', title: 'With Flair', color: 'orange', type: 'weapon', price: 3,
    effect: { kind: 'strike', channel: 'magic', power: 2, face: 'left' },
    text: 'From an active friendly party, deliver one 2-power Magic hit to the left side of an enemy member in an adjacent territory at the same height.',
    flavor: 'First they saw how it worked. Then they remembered the light.',
    lesson: 'Put production craft into a working structure so that someone else can understand and remember it.',
    node: 'hapa-worldbuilding-wiki', source: canon,
  },
  {
    id: 'append-only-record', title: 'Roll the Tapes', color: 'blue', type: 'instant', price: 2,
    effect: { kind: 'counter' },
    text: 'With an active friendly party, respond to a counterable spell or counter on the stack. This response can itself be countered.',
    flavor: 'Play the moment back. Not the story we told about it.',
    lesson: 'A durable record preserves enough detail to check a claim later. This response rewards holding evidence until the claim appears.',
    node: 'hapa-second-brain-node', source: index + ' · sovereign memory',
  },
  {
    id: 'keepers-checklist', title: 'Keeper’s Checklist', color: 'yellow', type: 'armor', price: 2,
    effect: { kind: 'guard', channel: 'physical', face: 'rear', amount: 1 },
    text: 'Equip an active friendly party with +1 Physical protection against rear hits. A party can equip only one piece of shop armor.',
    flavor: 'Someone had counted the ones bringing up the rear.',
    lesson: 'Use checklists to protect handoffs and help the work reach the people who depend on it.',
    node: 'hapa-quest-keeper', source: 'Protocol Market original · Quest Keeper and Hapa handoff practice',
  },
  {
    id: 'witness-seal', title: 'Witness Seal', color: 'white', type: 'armor', price: 3,
    effect: { kind: 'guard', channel: 'magic', face: 'front', amount: 1 },
    text: 'Equip an active friendly party with +1 Magic protection against front hits. A party can equip only one piece of shop armor.',
    flavor: 'One saw the arrival. Another could read the seal.',
    lesson: 'A witness protects the part of a claim they actually observed. It does not vouch for every side of the story.',
    node: 'hapa-crypto-node', source: 'Protocol Market original · Hapa witness and provenance concepts',
  },
  {
    id: 'for-the-throat', title: 'For the Throat', color: 'red', type: 'sorcery', price: 3,
    effect: { kind: 'strike', channel: 'physical', power: 3, face: 'front' },
    text: 'From an active friendly party, deliver a 3-power Physical hit to the front of an enemy member in an adjacent territory at the same height. Counterable.',
    flavor: 'Seek the point that decides the day, then leave a way to build from it.',
    lesson: 'Find the fastest acceptable result against the real objective. Leave foundations the next pass can depend on.',
    node: 'hapa-harness', source: canon,
  },
  {
    id: 'every-which-way', title: 'Every Which Way', color: 'purple', type: 'sorcery', price: 2,
    effect: { kind: 'turn' },
    text: 'Turn an active friendly party to a legal new facing when this sorcery resolves. It cannot break hostile contact. Counterable.',
    flavor: 'The compass did not tell her which door to choose. It showed her the doors.',
    lesson: 'Compare viable directions before committing. Use the new information without pretending the alternatives never existed.',
    node: 'hapa-flowcraft', source: canon,
  },
  {
    id: 'continuity-directive', title: 'Continuity Directive', color: 'white', type: 'sorcery', price: 3,
    effect: { kind: 'resupply', amount: 3 },
    text: 'An active friendly party receives 3 Supply when this sorcery resolves. Counterable.',
    flavor: 'The next crew found a chart, an open question, and enough to set out.',
    lesson: 'A handoff should leave the next crew context and means to act. It need not inherit the first crew’s conclusions.',
    node: 'hapa-second-brain-node', source: 'Protocol Market interpretation · Hapa continuity and append-only memory',
  },
  {
    id: 'quiet-window', title: 'Quiet Window', color: 'black', type: 'instant', price: 2,
    effect: { kind: 'counter' },
    text: 'With an active friendly party, respond to a counterable spell or counter on the stack. This response can itself be countered.',
    flavor: 'The gatekeeper waited until the signal showed what it meant.',
    lesson: 'Recon is watching for an actionable opening. Keep a response in reserve until you can name what you’re stopping.',
    node: 'hapa-overwind-node', source: 'Protocol Market original · Black as recon and mission discipline',
  },
  {
    id: 'route-and-rail', title: 'Route and Rail', color: 'purple', type: 'weapon', price: 3,
    effect: { kind: 'strike', channel: 'physical', power: 2, face: 'right' },
    text: 'From an active friendly party, deliver one 2-power Physical hit to the right side of an enemy member in an adjacent territory at the same height.',
    flavor: 'The signal found the harbor. The freight followed its own rail.',
    lesson: 'Learn which path carries control and which carries the work. Position can create the opening that force alone cannot.',
    node: 'hapa-flowcraft', source: index + ' · inter-node control/data plane',
  },
  {
    id: 'campfire-ward', title: 'Campfire Ward', color: 'yellow', type: 'armor', price: 2,
    effect: { kind: 'guard', channel: 'magic', face: 'rear', amount: 1 },
    text: 'Equip an active friendly party with +1 Magic protection against rear hits. A party can equip only one piece of shop armor.',
    flavor: 'A chair left beside the fire is a promise to the next traveler.',
    lesson: 'Company makes it possible to face outward without abandoning the people and work behind you.',
    node: 'hapa-campfire', source: 'Protocol Market original · Campfire companionship',
  },
];

const secondPass = {
  ...cards.find(card => card.id === 'infinite-sharpening-loop'),
  id: 'infinite-sharpening-loop-second-pass', title: 'Infinite Sharpening Loop: Second Pass',
  effect: { kind: 'retry' },
  text: 'Return one of your other countered Shop Sorceries to your hand for a second attempt. Ready next Tick. Each Sorcery can be recovered once. Counterable.',
  lesson: 'Keep the evidence of what stopped the first attempt. Reopen one failed play, then reconsider the target, timing or response before trying again.',
};

export const SHOP_CARDS = Object.freeze(Object.fromEntries(
  [...cards, secondPass].map(def => [def.id, Object.freeze({ ...def, effect: Object.freeze(def.effect), creator, mark: 'Loom 🧵', revision: def === secondPass ? 2 : 1 })]),
));

export const SHOP_PRESETS = Object.freeze({
  workbench: Object.freeze({
    title: 'The Lantern Workbench',
    hook: 'Start with Supply and practical defenses; hold a second attempt in reserve.',
    cards: Object.freeze(cards.slice(0, 6).map(({ id }) => id === 'infinite-sharpening-loop' ? secondPass.id : id)),
  }),
  crossroads: Object.freeze({
    title: 'The Crossing Market',
    hook: 'Mix directional pressure, reserve counterplay, and a resupply option.',
    cards: Object.freeze(cards.slice(6).map(({ id }) => id)),
  }),
  witness: Object.freeze({
    title: 'The Witness Court',
    hook: 'No resupply cards. Bring a counter, a second attempt, and ways to reward or punish facing.',
    cards: Object.freeze(['append-only-record', 'witness-seal', secondPass.id, 'every-which-way', 'for-the-throat', 'with-flair']),
  }),
});
