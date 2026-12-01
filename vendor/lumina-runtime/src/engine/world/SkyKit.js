import { OWNED, ownerOf } from '../level/Owners.js';
import { SKY_TEXTURE_NAMES } from '../pixel/textures/names.js';

/**
 * SkyKit — the loader of the sky city's kit (Aurelis, the City Above the Clouds;
 * docs/contracts/SKY_CITY.md §6.1, §6.2): the builders of its object types (the cathedral, spires,
 * pavilions, arcades, villas, halos, crystals, rune circles, light beams, statues, banners,
 * planters, floating islets), the line styles of `bridge` (`opts.style: 'viaduct'`) and `fence`
 * (`'balustrade'`), the gilded styles of `lamppost` and `signpost` (`opts.style: 'gilded'`), the
 * falls into the void (`waterfall` with a `drop`), the islands' undersides,
 * the cloud sea and the sky surroundings, and the sky texture set (pixel/textures/sky.js, names in
 * pixel/textures/names.js `SKY_TEXTURE_NAMES`). They are one chunk of their own
 * (./SkyKitParts.js: `assembleSkyKit()` gathers the owners' modules under src/engine/world/sky/), so
 * a level that uses none of them downloads none of them.
 *
 * - `skyOf(env)` reads `environment.sky` (one reader for everyone; no defaults applied);
 * - `levelNeedsSkyKit(level)` says whether a level needs the kit;
 * - `loadSkyKit()` imports it (once): the parts register their textures and are installed here;
 * - `needSkyKit(what)` hands the builders to the synchronous code that uses them (PropFactory's
 *   methods of the sky types and line styles, ObjectBuilder's fall into the void) and throws when
 *   the kit is not loaded;
 * - `skyKit()` is the kit or null.
 *
 * The game loads it at the start of a world's build (World.buildSteps); the editor loads it at
 * start (EditorApp.start). Static, import-light and Node-safe: the import is dynamic, the scan reads
 * plain data (no three.js type reaches the tools' program through this file).
 */

/** The owner of the sky city's names (./Owners.js `OWNED.skycity`). */
export const SKY_OWNER = 'skycity';

/**
 * The tree kinds the kit builds (ObjectCatalog TREE_KINDS' last; Owners.js `OWNED.skycity`): the
 * olive sky cypress of ./sky/Plants.js (PropFactory.tree hands them to the kit's `buildSkyTree`).
 */
export const SKY_TREE_KINDS = Object.freeze([...OWNED.skycity.treeKinds]);

/**
 * A point prop's builder: `(f, x, y, z, opts) => PropResult` (f: the PropFactory; y: the ground
 * height — `baseY` over the void).
 * @typedef {(f: any, x: number, y: number, z: number, opts?: Record<string, any>) => any} SkyPointBuilder
 */
/**
 * A line style's builder: `(f, x0, z0, x1, z1, y, opts) => PropResult` (y: the deck height of a
 * bridge, the ground at the middle of a fence).
 * @typedef {(f: any, x0: number, z0: number, x1: number, z1: number, y: number, opts?: Record<string, any>) => any} SkyLineBuilder
 */
/**
 * The fall into the void: `(f, x, z, top, drop, opts) => PropResult` (top: the water surface
 * upstream; the curtain falls `drop` units below it).
 * @typedef {(f: any, x: number, z: number, top: number, drop: number,
 *   opts: { width: number, facing: string, seed?: number, id?: string }) => any} SkyFallBuilder
 */
/**
 * The kit's parts table (SKY_CITY.md §6.2): the owners' builders and world step generators
 * (src/engine/utils/steps.js generators: they yield undefined between slices and return their
 * result), plus whatever else ./SkyKitParts.js hands out.
 * @typedef {{
 *   buildCathedral: SkyPointBuilder, buildSpire: SkyPointBuilder, buildPavilion: SkyPointBuilder,
 *   buildArcade: SkyPointBuilder, buildVilla: SkyPointBuilder,
 *   buildHalo: SkyPointBuilder, buildSkyCrystal: SkyPointBuilder, buildRuneCircle: SkyPointBuilder,
 *   buildLightBeam: SkyPointBuilder,
 *   buildSkyStatue: SkyPointBuilder, buildSkyBanner: SkyPointBuilder, buildPlanter: SkyPointBuilder,
 *   buildFloatingIsle: SkyPointBuilder,
 *   buildSkyTree: SkyPointBuilder,
 *   buildViaduct: SkyLineBuilder, buildBalustrade: SkyLineBuilder,
 *   buildSkyFall: SkyFallBuilder,
 *   buildSkyLamppost: SkyPointBuilder, buildSkySignpost: SkyPointBuilder,
 *   undersideSteps: (tileMap: any, sky: any, ctx: { textures: any, big: boolean }) => Generator<any, any, any>,
 *   skySurroundingSteps: (ctx: { textures: any, tileMap: any, sky: any, big: boolean, level: any }) => Generator<any, any, any>,
 * } & Record<string, any>} SkyKitParts
 */

/** @type {SkyKitParts|null} */
let parts = null;
/** @type {Promise<SkyKitParts>|null} */
let job = null;

const TEXTURES = new Set(SKY_TEXTURE_NAMES);
const TILE_TEXTURE_KEYS = ['top', 'side', 'lip', 'riser'];

/** A plain object (no array, no null). @param {unknown} v @returns {v is Record<string, any>} */
const isPlain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * The level's sky settings (`environment.sky`, SKY_CITY.md §4.4) when it is a plain object — a sky
 * level, even `{}` —, else null. No deep validation and no defaults: each reader applies §4.4's
 * (normalizeLevel has dropped what is malformed).
 * @param {unknown} env a level's environment (any shape)
 * @returns {import('../level/types.js').LevelSky|null}
 */
export function skyOf(env) {
  if (!isPlain(env) || !Object.prototype.hasOwnProperty.call(env, 'sky')) return null;
  const sky = env.sky;
  return isPlain(sky) ? sky : null;
}

/**
 * Does a level need the sky kit? An `environment.sky`, an object of a type the sky city owns (but
 * `vista`, a camera marker any level may use), a legend entry naming a sky texture (its top, side,
 * lip or riser), a bridge of `opts.style` 'viaduct', a fence of `opts.style` 'balustrade', a
 * lamppost or a signpost of `opts.style` 'gilded', a
 * market stall under a sky awning (`opts.cloth`), a waterfall with a finite `drop`, or a tree of a
 * sky kind (`SKY_TREE_KINDS`; also in `environment.forest.areas`' kinds). Level data is untrusted:
 * any shape.
 * @param {{ legend?: unknown, objects?: unknown, environment?: unknown }|null|undefined} level a
 *   level (normalised or not)
 * @returns {boolean}
 */
export function levelNeedsSkyKit(level) {
  if (!level || typeof level !== 'object') return false;
  if (skyOf(level.environment)) return true;
  // (forest areas planting a sky tree kind: Scenery.forestKindAreas)
  const env = isPlain(level.environment) ? level.environment : null;
  const forest = env && isPlain(env.forest) ? env.forest : null;
  if (forest && Array.isArray(forest.areas) && forest.areas.some((a) => isPlain(a) && isPlain(a.kinds) && Object.keys(a.kinds).some((k) => SKY_TREE_KINDS.includes(k)))) return true;
  const legend = level.legend;
  if (isPlain(legend)) {
    for (const def of Object.values(legend)) {
      if (!isPlain(def)) continue;
      for (const k of TILE_TEXTURE_KEYS) if (typeof def[k] === 'string' && TEXTURES.has(def[k])) return true;
    }
  }
  const objects = Array.isArray(level.objects) ? level.objects : [];
  for (const o of objects) {
    if (!isPlain(o)) continue;
    const type = o.type;
    if (typeof type !== 'string') continue;
    if (type !== 'vista' && ownerOf('types', type) === SKY_OWNER) return true;
    if (type === 'waterfall' && Number.isFinite(o.drop)) return true;
    const opts = isPlain(o.opts) ? o.opts : null;
    if (!opts) continue;
    if (type === 'bridge' && opts.style === 'viaduct') return true;
    if (type === 'fence' && opts.style === 'balustrade') return true;
    if ((type === 'lamppost' || type === 'signpost') && opts.style === 'gilded') return true;
    if (type === 'marketStall' && typeof opts.cloth === 'string' && TEXTURES.has(opts.cloth)) return true;
    if (type === 'tree' && typeof opts.kind === 'string' && SKY_TREE_KINDS.includes(opts.kind)) return true;
  }
  return false;
}

/**
 * Load the sky kit (once; later calls share the import): ./SkyKitParts.js's `assembleSkyKit()`
 * gathers the owners' modules, registers the sky textures and tops, and its table is installed here.
 * A failed load can be tried again.
 * @returns {Promise<SkyKitParts>}
 */
export function loadSkyKit() {
  if (parts) return Promise.resolve(parts);
  job ??= import('./SkyKitParts.js').then((m) => m.assembleSkyKit()).then((p) => installSkyKit(p), (err) => {
    job = null;
    throw err;
  });
  return job;
}

/**
 * Install the kit's parts (loadSkyKit does; again is harmless).
 * @param {SkyKitParts} p
 * @returns {SkyKitParts} the installed table
 */
export function installSkyKit(p) {
  parts = p;
  return parts;
}

/** The kit's parts, or null while it is not loaded. @returns {SkyKitParts|null} */
export function skyKit() {
  return parts;
}

/**
 * The kit's parts for synchronous code that needs them. Throws when the kit is not loaded: the game
 * loads it for a level that needs it (`levelNeedsSkyKit`) before building it.
 * @param {string} what what needs it (for the error)
 * @returns {SkyKitParts}
 */
export function needSkyKit(what) {
  if (!parts) throw new Error(`the sky kit is not loaded (${what})`);
  return parts;
}
