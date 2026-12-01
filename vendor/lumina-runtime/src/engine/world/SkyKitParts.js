// The per-owner modules of the kit (SKY_CITY.md §5): each owner edits its own module, this file
// only lists them
import { registerTextureSet } from '../pixel/Textures.js';
import { SKY_TEXTURE_NAMES } from '../pixel/textures/names.js';
import { skyTextures } from '../pixel/textures/sky.js';
import { registerTopColors } from '../level/LevelMap.js';
import { registerMapClasses } from '../ui/art/minimap.js';
import { undersideSteps } from './sky/Islands.js';
import { buildFloatingIsle } from './sky/FloatingIsles.js';
import { skySurroundingSteps } from './sky/SkyScenery.js';
import { buildCathedral } from './sky/Cathedral.js';
import { buildSpire } from './sky/Spires.js';
import { buildArcade, buildPavilion, buildVilla } from './sky/Civic.js';
import { buildBalustrade, buildSkyStatue, buildSkyBanner, buildPlanter } from './sky/Decor.js';
import { buildViaduct } from './sky/Viaduct.js';
import { buildSkyFall } from './sky/SkyFall.js';
import { buildHalo, buildSkyCrystal, buildRuneCircle, buildLightBeam } from './sky/Magic.js';
import { addSkySheen } from './sky/Sheen.js';
import { buildSkyTree } from './sky/Plants.js';
import { buildSkyLamppost, buildSkySignpost } from './sky/Street.js';

/**
 * SkyKitParts — the sky city's kit itself, a chunk of its own (./SkyKit.js says what it holds and
 * who loads it; docs/contracts/SKY_CITY.md §6.2). `assembleSkyKit()` registers the sky texture set
 * (Textures.js `registerTextureSet`, checked against ../pixel/textures/names.js) and the sky tops'
 * map colours, and returns one frozen table of every builder and world step generator
 * (`SkyKitParts`), which SkyKit.js installs. Each registration is done once per page.
 *
 * @import { SkyKitParts } from './SkyKit.js'
 */

/** The flat colours of the sky tops on the painted level map (LevelMap). */
const TOP_COLORS = Object.freeze({ sky_paving: '#e6dfd0', sky_plaza: '#ece6d8', sky_inlay: '#e4cd8c' });
/**
 * The minimap's classes of the sky tops (G's pale stone; the gold-inlay walks its sand).
 * @type {Readonly<Record<string, [string, string]>>}
 */
const MAP_CLASSES = Object.freeze({ sky_paving: ['k', 'r'], sky_plaza: ['k', 'r'], sky_inlay: ['s', 'r'] });

/** @type {SkyKitParts|null} */
let parts = null;

/**
 * The kit (once per page; later calls return the first table): the textures and the tops' map
 * colours registered, the parts table built.
 * @returns {SkyKitParts}
 */
export function assembleSkyKit() {
  if (parts) return parts;
  registerTextureSet(skyTextures, SKY_TEXTURE_NAMES);
  // the sky tops on the maps (their TileMap behaviour needs nothing: marble tops are neither
  // organic — no quarter turns — nor grass nor fringe receivers, SKY_CITY.md §4.5)
  registerTopColors(TOP_COLORS);
  registerMapClasses({ ...MAP_CLASSES });
  parts = Object.freeze({
    // the point props (PropFactory's methods of the owned types)
    buildCathedral, buildSpire, buildPavilion, buildArcade, buildVilla,
    buildHalo, buildSkyCrystal, buildRuneCircle, buildLightBeam,
    buildSkyStatue, buildSkyBanner, buildPlanter, buildFloatingIsle,
    // the sky trees (PropFactory.tree's route for the kinds the sky city owns; ./sky/Plants.js)
    buildSkyTree,
    // the line styles (PropFactory.bridge / fence) and the fall into the void (ObjectBuilder)
    buildViaduct, buildBalustrade, buildSkyFall,
    // the street furniture's gilded styles (PropFactory.lamppost / signpost; ./sky/Street.js)
    buildSkyLamppost, buildSkySignpost,
    // the world steps (World.buildSteps, the editor's SceneryPreview)
    undersideSteps, skySurroundingSteps,
    // the terrain's sky sheen (World.buildSteps beside the undersides, the editor's TerrainPreview;
    // before the snow patch): the TileMap's sky floors and marble polished, the environment bound
    addSkySheen,
  });
  return parts;
}
