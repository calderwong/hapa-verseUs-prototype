// Optional first-party playtest content; ordinary and archived matches retain their own catalogs.
import bundle from './loom.verseus-bundle.json' with { type: 'json' };
import setup from './setups.json' with { type: 'json' };
import faces from './faces.json' with { type: 'json' };
import { CATALOG } from '../content.js';
import { loadBundle } from '../../../src/hapa/adapters/content.js';
import { canonicalize } from '../../../src/hapa/rules/encoding.js';

export const ARCANA_MARK = 'Loom 🧵';
export const ARCANA_PROFILE = setup.profile;
export const ARCANA_PRESETS = setup.setups;
export const ARCANA_FACES = faces;
export const ARCANA_TITLES = { tidemark: 'Tidemark Concord', sunwake: 'Sunwake Expedition' };
const imported = loadBundle(bundle, CATALOG);
if (!imported.ok) throw new Error('Bundled Hapa Arcana did not validate: ' + imported.errors.join('; '));
export const ARCANA_CATALOG = imported.catalog;
export const ARCANA_CARDS = bundle.definitions.map(({ definition }) => definition);

// An imported Card may happen to claim the same id and author. Only attach the official
// art, learning link and mark to the unchanged published definition.
const original = new WeakMap();
export function originalArcana(def) {
  if (!def || !Object.hasOwn(faces, def.id)) return false;
  if (!original.has(def)) original.set(def, canonicalize(def) === canonicalize(ARCANA_CATALOG.cards[def.id]));
  return original.get(def);
}
export const arcanaPreset = (id) => {
  const p = ARCANA_PRESETS.find((x) => x.id === id);
  if (!p) throw new Error('Unknown Arcana spread: ' + id);
  return { bindings: { ...p.bindings }, majors: { ...p.majors } };
};

/** Verify that a custom spread respects the starter composition, and give the manifest its own snapshot. */
export function arcanaMatch(A, B) {
  const spread = (d) => {
    const columns = (entries) => Object.keys(entries).every((k) => /^[1-9]$/.test(k));
    const minors = Object.values(d.bindings), majors = Object.values(d.majors);
    const is = (id, kind) => Object.hasOwn(faces, id) && ARCANA_CATALOG.cards[id].tarot?.arcana === kind;
    if (!columns(d.bindings) || !columns(d.majors) || minors.length !== 9 || majors.length > 4 ||
        new Set(minors).size !== minors.length || new Set(majors).size !== majors.length ||
        !minors.every((id) => is(id, 'minor')) || !majors.every((id) => is(id, 'major'))) {
      throw new Error('Use nine different Minors and up to four different Majors, each in its own column.');
    }
    return { bindings: { ...d.bindings }, majors: { ...d.majors } };
  };
  return { catalog: ARCANA_CATALOG, decks: { A: spread(A), B: spread(B) } };
}
