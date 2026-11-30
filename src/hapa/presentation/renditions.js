import { ARCANA_FACES, ARCANA_MARK, ARCANA_TITLES, originalArcana } from '../../../fixtures/hapa/arcana/index.js';


const arcanaImages = new Map();
export async function loadArcanaRenditions(ids, base = import.meta.env?.BASE_URL ?? '/') {
  const tasks = [...new Set(ids)].filter(id => ARCANA_FACES[id] && !arcanaImages.has(id)).map((id) =>
    new Promise(resolve => {
      const img = new Image();
      img.onload = () => { arcanaImages.set(id, img); resolve(); };
      img.onerror = () => resolve();
      img.src = base + 'arcana/art/' + ARCANA_FACES[id];
    }));
  await Promise.race([Promise.all(tasks), new Promise(r => setTimeout(r, 2000))]);
}
/**
 * Card renditions (HV-29; Master Requirements v3 ch.11 and ch.17 "presentation adapter"). An
 * optional, local-only art index written by `npm run art:sync` into the ignored
 * `public/renditions/` folder. Faces are looked up by Minor Arcana suit and rank; a card without a
 * face uses the procedural placeholder. Gameplay never reads this module.
 */
const loaded = { index: null, images: new Map() };

/** Load the index and preload its faces (bounded wait); safe when nothing was synced. */
export async function loadRenditions(base = import.meta.env?.BASE_URL ?? '/') {
  if (loaded.index) return loaded.index;
  try {
    const res = await fetch(`${base}renditions/index.json`, { cache: 'no-store' });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error('no renditions');
    loaded.index = await res.json();
  } catch {
    loaded.index = { entries: {}, definitions: {}, source: null };
    return loaded.index;
  }
  const files = [...Object.entries(loaded.index.entries ?? {}), ...Object.entries(loaded.index.definitions ?? {}).map(([id,e]) => ['def:'+id,e])];
  const waits = files.map(([key, e]) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { loaded.images.set(key, img); resolve(); };
    img.onerror = () => resolve(); // a missing face falls back to the placeholder
    img.src = `${base}renditions/${e.file}`;
  }));
  await Promise.race([Promise.all(waits), new Promise((r) => setTimeout(r, 2500))]);
  return loaded.index;
}

/** The rendition of a card, or null (placeholder). */
export function renditionFor(card, definition) {
  const id = card?.abilityId;
  const imgArcana = arcanaImages.get(id);
  if (imgArcana && definition?.id === id && originalArcana(definition)) {
    return { key: id, img: imgArcana, url: imgArcana.src, title: definition.title,
      sourceCardId: id, deck: ARCANA_TITLES[definition.tarot.deck], owner: ARCANA_MARK };
  }
  if (!card) return null;
  const defKey = definition?.lineage?.creator?.id === 'hapa:ember' ? definition.id : null;
  const custom = defKey ? loaded.index?.definitions?.[defKey] : null;
  const customImg = defKey ? loaded.images.get('def:'+defKey) : null;
  if (custom && customImg) return { key:'def:'+defKey, img:customImg, url:customImg.src, title:custom.title ?? definition.title,
    sourceCardId:defKey, deck:custom.deck ?? definition.tarot?.deck ?? 'EMBER Original', owner:'EMBER 🔥' };
  if (defKey) return null; // Missing EMBER art is a placeholder, never a Loom or generic borrowed face.
  if (card.category === 'major' || !card.suit || !card.rank) return null;
  const key = `${card.suit}-${card.rank}`;
  const e = loaded.index?.entries?.[key];
  const img = loaded.images.get(key);
  if (!e || !img) return null;
  return { key, img, url: img.src, title: e.title, sourceCardId: e.sourceCardId, deck: loaded.index.source?.deck ?? 'local deck', owner: loaded.index.source?.owner ?? null };
}

/** Cover-fit an image into a rectangle of a 2D context. */
export function drawCover(g, img, x, y, w, h) {
  const r = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / r, sh = h / r;
  g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}
