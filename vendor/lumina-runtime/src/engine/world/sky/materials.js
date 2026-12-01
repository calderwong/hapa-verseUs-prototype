import { addSheen } from './Sheen.js';

/**
 * The sky city's shared materials (docs/contracts/SKY_CITY.md §6.3; owner: package A). Every sky
 * builder takes its materials from `skyMaterials(f)`: library materials (`textures.material(name,
 * extra)`) with ONE fixed `extra` per name, so every prop of the level shares them and
 * `mergeStatic` folds the whole city into a few batches per material. Nobody calls
 * `textures.material('sky_…', …)` with an `extra` of their own (another `extra` is another material
 * and another batch). The plain ones use `{ vertexColors: true }` — the very material
 * `MeshBuilder#mat('sky_…')` returns —, the glowing ones add their emissive colour and their day
 * level (what they show before the lighting drives them).
 *
 * Glow: register a glowing material once per prop with `glow(material, kind)` in
 * `PropResult.emissives`; the lighting then writes `emissiveIntensity = lerp(day, night, night)`
 * every frame. World keeps the FIRST `{ day, night }` it sees per material, so everyone uses the
 * levels of `SKY_GLOW` (a prop whose glow must differ clones the material and passes the clone in
 * `parts.materials`). Light and bloom rules (SKY_CITY.md §2): bloom keys on the brightest linear
 * channel before exposure (threshold 1.05, knee 0.35). The architecture's gold (`goldGlow`: the
 * cathedral's stars and lamps, the viaducts' lamps, the villas' finials, the spires' bands) keeps
 * G ≤ 0.45 R and B ≤ 0.1 R and its day level under the knee, so it reads as gold metal. The magic is
 * light: by day its lines and cores sit above the threshold (the rune 1.6, the crystals 1.4, the
 * magic's own gold `magicGold` 1.2 — yellower than the metal, so it stays gold on a sunlit floor
 * and turns white-hot only where it is brightest) and bloom, while the sky level's tone curve
 * (Neutral, src/game/sky/SkyLook.js) keeps their hue in the glow; the night levels are those the
 * night look was tuned with (a night's exposure shows every glow brighter, so the day may exceed
 * the night). Check them on sandbox/sky_textures.html `view=lit&time=day|night` and in the game.
 *
 * The emissive masks (src/engine/pixel/textures/sky.js) carry the glow's pattern: the stained
 * glass's mask is coloured (its panes' own pale blues, the material's emissive white); the others
 * are grey and the material's emissive colour gives the hue.
 *
 * | name | texture | emits | linear by day (mask 1) |
 * | --- | --- | --- | --- |
 * | marble, smooth, paving, plaza, inlay, gold, roof, rock, lip, marbleLip, cloth | (opaque) | — | — |
 * | moss, flowers, cloud | (alpha cut-out) | — | — |
 * | goldGlow | sky_gold_glow | `gold` | ≈ (0.7, 0.29, 0.05) |
 * | magicGold | sky_gold_glow | `magic` | ≈ (1.2, 0.72, 0.11) |
 * | glass | sky_glass | `glass` | the pane's colour × 1 (a pale core ≈ (0.48, 0.6, 0.79)) |
 * | window | sky_window | `window` | ≈ (0.5, 0.27, 0.08) |
 * | crystal | sky_crystal | `crystal` | ≈ (0.42, 1.02, 1.4) (cyan) |
 * | facet | sky_crystal_facet | `crystal` | ≈ (0.78, 0.97, 1.4) (blue-white) |
 * | orb | sky_crystal | `orb` | ≈ (0.9, 0.76, 0.49) (white-gold) |
 * | rune | sky_rune (alpha) | `rune` | ≈ (1.6, 0.97, 0.15) |
 *
 * `crystal` (the Voronoi tile in world units) is the rock's: the crystals set into the undersides and
 * the islets, a fountain's jets, the orbs; the magic's floating crystals wear `facet`, mapped once per
 * facet (src/engine/world/sky/Magic.js `spindle`).
 *
 * Programs: a program is keyed by the material's features, not its texture, so the opaque ones share
 * one textured Lambert program (map, normal map, vertex colours), the glowing ones its emissive-map
 * variant (`magicGold` and `facet` too), moss / flowers / cloud its alpha cut-out variant — the
 * feature sets of the library's own prop materials (wall, window, fence); `rune` (alpha cut-out +
 * emissive map) is the one combination of its own.
 *
 * The sky sheen (./Sheen.js, `SHEEN_OF` below): the gold (`gold`; the glowing `goldGlow` and
 * `magicGold` as the kind `glow`, the gold's metal with less of its painted diffuse and fainter
 * white-gold lobes, so the emission's saturated amber stays) is polished metal — falling back toward
 * its painted gold where a texel is smaller than a pixel —, the marble (`marble`, `smooth`,
 * `marbleLip`) polished stone with a sheen on its sunlit faces and the floor slabs (`paving`, `plaza`,
 * `inlay`) reflective floors, patched as they are made — the sheen's stone and metal program keys on
 * the textured Lambert program, the metal's on its emissive-map variant (three programs; the halos'
 * and the gilded lanterns' clones of `goldGlow` keep the plain one).
 *
 * @import * as THREE from 'three'
 * @import { TextureLibrary } from '../../pixel/Textures.js'
 * @import { PropFactory } from '../Props.js'
 */

/**
 * The emissive levels `{ day, night }` per glow kind (the `emissiveIntensity` the lighting writes:
 * `lerp(day, night, night factor)`).
 */
export const SKY_GLOW = Object.freeze({
  /** stained glass (sky_glass): pale panes lit from within by day, a soft bloom at night */
  glass: Object.freeze({ day: 1.0, night: 1.35 }),
  /** a house's lit windows (sky_window): a warm hint by day, lamplight at night */
  window: Object.freeze({ day: 0.5, night: 1.3 }),
  /**
   * the architecture's glowing gold (sky_gold_glow: stars, lamps, finials, bands): 25–40 % bloom at
   * night; by day under the knee — the 10 h sun lifts its albedo near it already, so it reads as
   * gold metal
   */
  gold: Object.freeze({ day: 0.7, night: 1.45 }),
  /**
   * crystal (sky_crystal, sky_crystal_facet): by day the brightest texels (a facet's core line, a
   * Voronoi tile's lit edge) cross the bloom threshold, so a crystal reads as a luminous gem
   */
  crystal: Object.freeze({ day: 1.4, night: 1.25 }),
  /** a magic circle (sky_rune): glyphs of light by day, in the magic's gold */
  rune: Object.freeze({ day: 1.6, night: 1.45 }),
  /** a statue's orb (the orb material: sky_crystal in white-gold) */
  orb: Object.freeze({ day: 0.9, night: 1.45 }),
  /**
   * the magic's own gold (`magicGold`: a circle's turning strokes, a hovering circle, a crystal's
   * setting): yellower than the metal's and blooming by day, apart from the architecture's
   */
  magic: Object.freeze({ day: 1.2, night: 1.45 }),
});

/** @typedef {keyof typeof SKY_GLOW} SkyGlowKind */

/** The emissive colours (sRGB hex; the masks are grey, apart from the glass's). */
const EMISSIVE = Object.freeze({
  // gold: linear (1, 0.42, 0.072) — G/R 0.42, B/R 0.07 (gold through ACES)
  gold: 0xffad4b,
  // the glass's mask holds its colours
  glass: 0xffffff,
  // warm lamplight: linear (1, 0.53, 0.16)
  window: 0xffc070,
  // cyan-white: linear (0.3, 0.73, 1)
  crystal: 0x95deff,
  // white-gold: linear (1, 0.84, 0.54)
  orb: 0xffedc2,
  // the magic's gold: linear (1, 0.6, 0.09) — yellower than the metal's (G/R 0.6 against 0.42), so
  // it reads gold, not orange, through the sky level's Neutral curve; it turns white-hot only where
  // it is brightest
  rune: 0xffcc55,
  // the magic's gold (a circle's turning strokes, a hovering circle, a crystal's setting): the rune's
  magic: 0xffcc55,
  // a floating crystal's light: a pale blue-white, linear (0.55, 0.69, 1)
  facet: 0xc4d8ff,
});

/** The plain materials' `extra` (exactly `MeshBuilder`'s, so `b.mat('sky_…')` is the same material). */
const VC = Object.freeze({ vertexColors: true });

/**
 * The `extra` of a glowing material: vertex colours, its emissive colour, its day level.
 * @param {SkyGlowKind} kind
 * @param {number} color sRGB hex
 */
const glowExtra = (kind, color) => Object.freeze({ vertexColors: true, emissive: color, emissiveIntensity: SKY_GLOW[kind].day });

/** Every material: [texture, extra]. */
const SPEC = Object.freeze({
  marble: ['sky_marble', VC],
  smooth: ['sky_marble_smooth', VC],
  paving: ['sky_paving', VC],
  plaza: ['sky_plaza', VC],
  inlay: ['sky_inlay', VC],
  gold: ['sky_gold', VC],
  goldGlow: ['sky_gold_glow', glowExtra('gold', EMISSIVE.gold)],
  magicGold: ['sky_gold_glow', glowExtra('magic', EMISSIVE.magic)],
  glass: ['sky_glass', glowExtra('glass', EMISSIVE.glass)],
  window: ['sky_window', glowExtra('window', EMISSIVE.window)],
  crystal: ['sky_crystal', glowExtra('crystal', EMISSIVE.crystal)],
  facet: ['sky_crystal_facet', glowExtra('crystal', EMISSIVE.facet)],
  orb: ['sky_crystal', glowExtra('orb', EMISSIVE.orb)],
  roof: ['sky_roof', VC],
  rock: ['sky_rock', VC],
  lip: ['sky_lip', VC],
  marbleLip: ['sky_marble_lip', VC],
  cloth: ['sky_cloth', VC],
  rune: ['sky_rune', glowExtra('rune', EMISSIVE.rune)],
  moss: ['sky_moss', VC],
  flowers: ['sky_flowers', VC],
  cloud: ['sky_cloud', VC],
});

/** @typedef {keyof typeof SPEC} SkyMaterialName */

/**
 * The materials that wear the sky sheen (./Sheen.js) and its kind for each.
 * @type {ReadonlyMap<SkyMaterialName, import('./Sheen.js').SheenKind>}
 */
const SHEEN_OF = new Map(/** @type {[SkyMaterialName, import('./Sheen.js').SheenKind][]} */ ([
  ['gold', 'gold'], ['goldGlow', 'glow'], ['magicGold', 'glow'],
  ['marble', 'marble'], ['smooth', 'polished'], ['marbleLip', 'marble'],
  ['paving', 'floor'], ['plaza', 'floor'], ['inlay', 'floor'],
]));

/**
 * The sky city's materials of one texture library (created on first use, then cached by the
 * library; the table itself is cached per library).
 * @typedef {object} SkyMaterials
 * @property {THREE.MeshLambertMaterial} marble sky_marble — wall panels of polished marble (world UVs; 4 × 4 u,
 *   2 u courses, light joints)
 * @property {THREE.MeshLambertMaterial} smooth sky_marble_smooth — polished marble: columns, trims, statues
 * @property {THREE.MeshLambertMaterial} paving sky_paving — floor slabs with thin gold seams (16 × 16 u:
 *   2 × 2 u slabs, gold seams every 4 u)
 * @property {THREE.MeshLambertMaterial} plaza sky_plaza — the plazas' diamond floor (8 × 8 u)
 * @property {THREE.MeshLambertMaterial} inlay sky_inlay — a walk's gold-inlay band and border (8 × 8 u:
 *   four 4 × 4 u panels)
 * @property {THREE.MeshLambertMaterial} gold sky_gold — gold metal: bands, ridges, finials
 * @property {THREE.MeshLambertMaterial} goldGlow sky_gold_glow — the architecture's glowing gold (stars, lamps,
 *   finials, bands, orb settings); register `glow(m, 'gold')`
 * @property {THREE.MeshLambertMaterial} magicGold sky_gold_glow in the magic's yellow gold — a circle's turning
 *   strokes, a hovering circle, a crystal's setting (src/engine/world/sky/Magic.js: a floor circle's
 *   still frame stays on `goldGlow`'s batches); register `glow(m, 'magic')`
 * @property {THREE.MeshLambertMaterial} glass sky_glass — a stained-glass lancet (fit UV, 1 × 2 u); `glow(m, 'glass')`
 * @property {THREE.MeshLambertMaterial} window sky_window — a warm-lit arched window (fit UV, 1 × 2 u);
 *   `glow(m, 'window')`
 * @property {THREE.MeshLambertMaterial} crystal sky_crystal — crystal facets in world units (the rock's
 *   crystals, a fountain's jets); `glow(m, 'crystal')`
 * @property {THREE.MeshLambertMaterial} facet sky_crystal_facet — a floating crystal's facet, mapped once per
 *   facet (u 0 … 1 across it, v 0 … 1 along the crystal); `glow(m, 'crystal')`
 * @property {THREE.MeshLambertMaterial} orb sky_crystal in white-gold — a statue's glowing orb; `glow(m, 'orb')`
 * @property {THREE.MeshLambertMaterial} roof sky_roof — pale blue-grey slates (canvas up = toward the ridge)
 * @property {THREE.MeshLambertMaterial} rock sky_rock — island rock shards (32 × 64 px, world v = y / 4)
 * @property {THREE.MeshLambertMaterial} lip sky_lip — the grassy lip band (v = 1 at the top, 1 u tall)
 * @property {THREE.MeshLambertMaterial} marbleLip sky_marble_lip — a marble cornice band with a gold line (v = 1 at the top)
 * @property {THREE.MeshLambertMaterial} cloth sky_cloth — a royal-blue banner with a gold compass star (fit UV)
 * @property {THREE.MeshLambertMaterial} rune sky_rune — a golden magic circle on transparent (fit UV,
 *   alpha cut-out, double-sided); `glow(m, 'rune')`
 * @property {THREE.MeshLambertMaterial} moss sky_moss — hanging moss, vines, roots (alpha cut-out; v = 1 at the top)
 * @property {THREE.MeshLambertMaterial} flowers sky_flowers — flowers and leaves (alpha cut-out; vertex tint
 *   re-colours the blooms: see `FLOWER_TINTS`)
 * @property {THREE.MeshLambertMaterial} cloud sky_cloud — a cloud puff (alpha cut-out, fit UV, 4 × 2 u)
 */

/** @type {WeakMap<object, SkyMaterials>} */
const CACHE = new WeakMap();

/**
 * The sky city's shared materials (frozen, cached per texture library).
 * @param {PropFactory | TextureLibrary} f a PropFactory (its `textures`) or a TextureLibrary itself
 * @returns {SkyMaterials}
 */
export function skyMaterials(f) {
  const lib = /** @type {TextureLibrary} */ ('material' in f && typeof f.material === 'function' ? f : /** @type {PropFactory} */ (f).textures);
  let t = CACHE.get(lib);
  if (t) return t;
  /** @type {Map<string, THREE.MeshLambertMaterial>} */
  const made = new Map();
  /** @param {SkyMaterialName} name */
  const m = (name) => {
    let mat = made.get(name);
    if (!mat) {
      const [tex, extra] = /** @type {[string, Readonly<Record<string, any>>]} */ (SPEC[name]);
      mat = lib.material(tex, extra);
      // (the polished gold, marble and floors: the sheen goes on as the material is made)
      const kind = SHEEN_OF.get(name);
      if (kind) addSheen(mat, kind);
      made.set(name, mat);
    }
    return mat;
  };
  t = Object.freeze({
    get marble() { return m('marble'); },
    get smooth() { return m('smooth'); },
    get paving() { return m('paving'); },
    get plaza() { return m('plaza'); },
    get inlay() { return m('inlay'); },
    get gold() { return m('gold'); },
    get goldGlow() { return m('goldGlow'); },
    get magicGold() { return m('magicGold'); },
    get glass() { return m('glass'); },
    get window() { return m('window'); },
    get crystal() { return m('crystal'); },
    get facet() { return m('facet'); },
    get orb() { return m('orb'); },
    get roof() { return m('roof'); },
    get rock() { return m('rock'); },
    get lip() { return m('lip'); },
    get marbleLip() { return m('marbleLip'); },
    get cloth() { return m('cloth'); },
    get rune() { return m('rune'); },
    get moss() { return m('moss'); },
    get flowers() { return m('flowers'); },
    get cloud() { return m('cloud'); },
  });
  CACHE.set(lib, t);
  return t;
}

/**
 * A `PropResult.emissives` entry for a glowing material at its kind's levels (`SKY_GLOW`).
 * @param {THREE.Material} material
 * @param {SkyGlowKind} kind
 * @returns {{ material: THREE.Material, day: number, night: number }}
 */
export function glow(material, kind) {
  const g = Object.hasOwn(SKY_GLOW, kind) ? SKY_GLOW[kind] : SKY_GLOW.gold;
  return { material, day: g.day, night: g.night };
}

/**
 * Vertex tints (linear multipliers: a quad's `color`, `b.color` / `b.tinted`) that colour the
 * `flowers` material's blooms — its petals are painted near-white — for a planter's `opts.flowers`.
 * The texture is a low flower bed for cards standing on soil: leaves and stems on v 0–0.3125 (rows
 * 11–15), the bloom heads above them on v 0.3125–0.5625 and a few tall ones to v 0.75
 * (src/engine/pixel/textures/sky.js). A tint colours whatever it lies on, leaves included (no
 * multiplier turns white petals red and keeps green leaves green), so split a card at
 * `FLOWER_SPLIT` (v 0.3125): the part below untinted, the part above tinted.
 * `green` turns the blooms into more leaves (a planter of greenery): a pale yellow-olive, the sky
 * plants' palette (pixel/textures/sky.js `LEAF`), never a green.
 */
export const FLOWER_TINTS = Object.freeze({
  // (red: the painting's coral-vermilion, hue ≈ 15°, not a crimson)
  red: Object.freeze([0.85, 0.2, 0.1]),
  white: Object.freeze([1.0, 1.0, 1.0]),
  blue: Object.freeze([0.4, 0.58, 1.1]),
  gold: Object.freeze([1.08, 0.74, 0.26]),
  green: Object.freeze([0.56, 0.5, 0.18]),
});

/** The `flowers` texture's v where the leaves end and the blooms begin (see `FLOWER_TINTS`). */
export const FLOWER_SPLIT = 0.3125;
