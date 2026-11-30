/** Opt-in combined table only: validate EMBER's native bundle, never rewrite its IDs or credit. */
import { CATALOG } from './content.js';
import { loadBundle } from '../../src/hapa/adapters/content.js';
import bundle from './ember-original-complete.verseus-bundle.json' with { type: 'json' };
import setup from './ember-original-complete-setups.json' with { type: 'json' };

export const EMBER_SHOP_HASH = 'sha256:c8e2791414368cee2d120b08675c0cf05a9b4c6bceffdcfc5e8bfe186c66df53';
export const EMBER_SHOP_PRESETS = Object.freeze(setup.setups.map(({ id, title, deck }) => Object.freeze({ id, title, deck })));
export function emberShopTable(A, B) {
  if (bundle.bundleHash !== EMBER_SHOP_HASH || bundle.exporter?.id !== 'hapa:ember') throw Error('Unexpected EMBER bundle pin');
  const imported = loadBundle(bundle, CATALOG);
  if (!imported.ok || imported.received?.length !== 156) throw Error('EMBER native bundle failed admission');
  const decks = {};
  for (const [seat, id] of Object.entries({ A, B })) {
    const preset = setup.setups.find(s => s.id === id);
    if (!preset || preset.profile !== 'hapa_open_10x9_v3_07') throw Error('Choose a verified EMBER preset for ' + seat);
    const ids = [...Object.values(preset.bindings), ...Object.values(preset.majors)];
    if (!ids.every(i => imported.catalog.cards[i]?.lineage?.creator?.id === 'hapa:ember')) throw Error('Setup mixes Card authors');
    decks[seat] = { bindings: {...preset.bindings}, majors: {...preset.majors} };
  }
  return { source: 'ember', catalog: imported.catalog, decks };
}
