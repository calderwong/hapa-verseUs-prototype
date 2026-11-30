/**
 * The local content catalog of this browser (HV-39): the bundled catalog plus Cards this viewer
 * authored or received, and the deck bindings chosen for the next match. Kept in localStorage as a
 * per-viewer convenience; a bundle export is the durable, shareable form. Every read tolerates a
 * blocked or empty storage and falls back to the bundled content.
 */
import { CATALOG } from '../../../fixtures/hapa/content.js';
import { clone } from '../rules/encoding.js';
import { validateContent } from '../rules/validate.js';
import { EMBER_OPERATION_TYPES } from '../rules/ember.js';

const KEY = 'hapa-versus.local-content.v1';

/** The viewer's development identity as a Card creator (never a verified Hapa DID). */
export const LOCAL_CREATOR = { id: 'dev:local-viewer', kind: 'local_development_identity', label: 'You (local development identity)' };

export function readStore() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (v && typeof v === 'object') return { cards: v.cards ?? {}, received: v.received ?? [], decks: v.decks ?? null, operations: v.operations ?? {} };
  } catch { /* storage unavailable */ }
  return { cards: {}, received: [], decks: null, operations: {} };
}

export function writeStore(store) {
  try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch { return false; }
}

/** Bundled catalog + stored Cards; a stored Card that no longer validates is left out. */
export function localCatalog() {
  const cat = clone(CATALOG);
  const stored = readStore();
  // Install only known, versioned operations explicitly imported by this viewer. A forged
  // localStorage entry cannot create an unknown rule or change the historic base catalog.
  for (const [type,version] of Object.entries(stored.operations ?? {})) {
    if (version === 1 && EMBER_OPERATION_TYPES.includes(type)) cat.operations[type] = { version: 1, fields: [] };
  }
  // Most imported bundles are already verified atomically. Validate the entire locally stored
  // collection once; fall back to per-card quarantine only if a stored entry was corrupted.
  const full = clone(cat);
  Object.assign(full.cards, stored.cards);
  if (validateContent(full).ok) return full;
  for (const [id, def] of Object.entries(stored.cards)) {
    const trial = clone(cat);
    trial.cards[id] = def;
    if (validateContent(trial).ok) cat.cards[id] = def;
  }
  return cat;
}

/** Deck bindings for the next match, or undefined (profile defaults). */
export function localDecks(profile) {
  const d = readStore().decks;
  if (!d) return undefined;
  const cat = localCatalog();
  const seat = (s) => {
    const bindings = { ...profile.cards.bindings };
    for (const [lc, id] of Object.entries(d[s]?.bindings ?? {})) if (cat.cards[id]) bindings[lc] = id;
    const majors = { ...profile.cards.majors };
    for (const [lc,id] of Object.entries(d[s]?.majors ?? {})) {
      if (id === null || id === '') delete majors[lc];
      else if (cat.cards[id]?.category === 'major' && cat.cards[id]?.timing === 'setup') majors[lc] = id;
    }
    return { majors, bindings };
  };
  return { A: seat('A'), B: seat('B') };
}
