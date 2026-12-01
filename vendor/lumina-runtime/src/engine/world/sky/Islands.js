import * as THREE from 'three';
import { clamp, lerp, smoothstep, hash2, valueNoise2, fbm2, RNG } from '../../utils/math.js';
import { runSteps } from '../../utils/steps.js';
import { cullByBox } from '../SpatialSplit.js';
import { skyMaterials, glow } from './materials.js';

/**
 * @import { TileMap } from '../TileMap.js'
 * @import { TextureLibrary } from '../../pixel/Textures.js'
 * @import { LevelSky } from '../../level/types.js'
 */

/**
 * Islands.js — the floating islands' rocky undersides (docs/contracts/SKY_CITY.md §3, §4.4, §6.2;
 * owner: package B).
 *
 * Every 4-connected land region of a map hangs over the void on an inverted mountain of rock: a
 * **faceted heightfield** on the cells' corners, whose depth below the rim grows with the distance
 * to the void (an inverted cone, ≈ `scale` units of depth per unit inward, modulated by
 * low-frequency lobes, radial buttresses — fins: sectors round the island's core hanging a little
 * deeper or shallower — and a central drop that sharpens the tip), broken into big planar facets (a
 * tilted plane per cell of a periodic Voronoi of seed points, `facets` cells apart: the painting's
 * shard planes) and ending in pendants and long, narrow downward spikes. The surface is flat-shaded
 * per triangle with its shading normal bent toward the horizontal (`bend`: a facet facing down and
 * out is lit like the cliff it reads as — under plain Lambert shading it would go dark), its texture
 * projected along the facet's own horizontal direction (u across, world v = y / units: the shards of
 * `sky_rock` stay upright on every facet). Down-facing parts are never seen from above.
 *
 * On a map (no `top`) the heightfield starts at the TileMap's `baseY`, sealed against the TileMap's
 * rim faces: a rim cell is a fan from its centre whose void-facing edges carry the TileMap's own four
 * sub-columns per unit at `baseY`, in the TileMap's own colours there (its `_sideTint` × `_aoWall`)
 * and with its face normals (watertight, seamless), the rock's own colours and normals from one cell
 * inward. On an islet (`top`) vertical rim walls run from the lawn down to `baseY − rimDrop`, where
 * the heightfield starts. The map's rock is the terrain's own material (no new program; the wall
 * ground-bounce of the terrain shader — here the light of the cloud sea below — reaches the bent
 * normals in full). Vertex colours: a tone per facet and per buttress, broad lighter / darker /
 * warmer patches, the facets toward the morning sun warm and the others lavender, crevices between
 * facets darker and ridges and spikes lighter, and a lift toward the bottom (`lift`: the bounce off
 * the white clouds below — the painting's lowest rock is its brightest); on an islet a moss band
 * just under the lawn (the map's rims carry their moss on the TileMap's lip). Extras: hanging moss
 * and roots from the grassy rims (alpha cards, `sky_moss`), thin stalactites under the spikes,
 * glowing crystal clusters set into the facets (`sky_crystal`, `environment.sky.underside.crystals
 * !== false`).
 *
 * Exports:
 *  - `undersideSteps(tileMap, sky, { textures, big })` — the map's undersides as a step generator
 *    (World.buildSteps runs it after the terrain; the editor's scenery preview too): returns
 *    `{ object, meshes, emissives, stats, dispose }`; one mesh per material (3 draw calls),
 *    castShadow false, box-culled on big levels.
 *  - `islandUndersideSteps(spec)` / `buildIslandUnderside(spec)` — the reusable core for any land
 *    mask (the islets of ./FloatingIsles.js, distant islands): vertex buffers per kind ('rock',
 *    'moss', 'crystal', 'top') and chunk, see {@link IslandSpec}.
 *  - `bufferGeometry(buf)` — a core buffer as a THREE.BufferGeometry (position, normal, uv, color).
 *
 * Deterministic: seeded from the map's seed and `sky.underside.seed` (hash2 / fbm2 / RNG only).
 */

/** Rows of an islet's rim walls and steps: world-aligned half units (the TileMap's rows). */
const ROW = 0.5;
/** Sub-columns per unit of the TileMap's faces (TileMap SUB): a map's rim points at the base match them. */
const SEAM_SUB = 4;
const EPS = 1e-4;
const TAU = Math.PI * 2;

/**
 * Face descriptors (as TileMap's FACES): (nx, nz) the outward normal, (rx, rz) "right" seen from
 * outside, (dx, dz) the neighbour's offset.
 * @typedef {{ key: string, dx: number, dz: number, nx: number, nz: number, rx: number, rz: number, idx: number }} Face
 */
/** @type {readonly Face[]} */
const FACES = Object.freeze([
  Object.freeze({ key: 'N', dx: 0, dz: -1, nx: 0, nz: -1, rx: -1, rz: 0, idx: 0 }),
  Object.freeze({ key: 'E', dx: 1, dz: 0, nx: 1, nz: 0, rx: 0, rz: -1, idx: 1 }),
  Object.freeze({ key: 'S', dx: 0, dz: 1, nx: 0, nz: 1, rx: 1, rz: 0, idx: 2 }),
  Object.freeze({ key: 'W', dx: -1, dz: 0, nx: -1, nz: 0, rx: 0, rz: 1, idx: 3 }),
]);

/** A number option of level data (anything else: the default), clamped. */
const num = (v, d, lo, hi) => clamp(Number.isFinite(v) ? v : d, lo, hi);
/** Tile tops that count as lawns (moss hangs from their rims). */
const GRASSY = /grass|moss|meadow|lawn/;
/** Warm / cool vertex tints by face (N, E, S, W): the lit sides warm, the shaded cool. */
const WARM = Object.freeze([
  Object.freeze([0.93, 0.96, 1.05]),
  Object.freeze([1.05, 1.0, 0.93]),
  Object.freeze([1.04, 1.0, 0.94]),
  Object.freeze([0.94, 0.97, 1.05]),
]);

/**
 * A growable vertex buffer (position, normal, uv, colour, indices) — one mesh's worth.
 */
export class IslandBuffer {
  constructor() {
    /** @type {number[]} */ this.pos = [];
    /** @type {number[]} */ this.nrm = [];
    /** @type {number[]} */ this.uv = [];
    /** @type {number[]} */ this.col = [];
    /** @type {number[]} */ this.idx = [];
    this.count = 0;
  }

  /** One vertex; returns its index. */
  v(x, y, z, nx, ny, nz, u, v, r, g, b) {
    this.pos.push(x, y, z);
    this.nrm.push(nx, ny, nz);
    this.uv.push(u, v);
    this.col.push(r, g, b);
    return this.count++;
  }

  /** Two triangles a-b-c, a-c-d (counter-clockwise seen from the front). */
  quad(a, b, c, d) {
    this.idx.push(a, b, c, a, c, d);
  }

  tri(a, b, c) {
    this.idx.push(a, b, c);
  }

  /** Triangles so far. */
  get triangles() {
    return this.idx.length / 3;
  }
}

/**
 * A core buffer as a BufferGeometry (position, normal, uv, color; indexed; bounds computed).
 * @param {IslandBuffer} buf
 * @returns {THREE.BufferGeometry}
 */
export function bufferGeometry(buf) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  g.setIndex(buf.count > 65535 ? new THREE.Uint32BufferAttribute(buf.idx, 1) : new THREE.Uint16BufferAttribute(buf.idx, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * What the island core builds (every field but `width`, `depth`, `land` and `baseY` optional).
 * Cells are `cell` units square; cell (i, j) covers x ∈ [originX + i·cell, originX + (i+1)·cell],
 * z likewise. Out-of-range cells are void.
 * @typedef {object} IslandSpec
 * @property {number} width cells along x
 * @property {number} depth cells along z
 * @property {(i: number, j: number) => boolean} land is cell (i, j) land?
 * @property {number} baseY world height where the underside starts (the rim walls' bottom)
 * @property {number} [cell] world size of a cell (1)
 * @property {number} [originX] world x of cell (0, 0)'s west edge (0)
 * @property {number} [originZ] world z of cell (0, 0)'s north edge (0)
 * @property {((i: number, j: number) => number)|null} [top] the land's top height per cell: when
 *   given, the outline faces start there (rim walls from the top down to the underside), steps
 *   between neighbouring tops get faces too, and `cap` adds the top surfaces
 * @property {boolean} [cap] top surfaces (kind 'top', world UVs of `topUnits`; needs `top`)
 * @property {number} [seed] shape seed
 * @property {number} [scale] depth per unit of distance inward (1.4)
 * @property {number} [max] the deepest an underside reaches below `baseY` (40; a soft cap)
 * @property {number|null} [depthTarget] instead of `scale`: each region's centre this deep below
 *   `baseY` (an islet's depth); null: `scale`
 * @property {number} [rimDrop] with `top`: how far the vertical rim walls reach below `baseY` before
 *   the heightfield starts (0.5); a map's heightfield starts at `baseY` itself
 * @property {number} [tip] the central drop that sharpens the bottom, as a share of the region's
 *   inradius (0.5)
 * @property {number} [lobes] the low-frequency depth modulation (0.3)
 * @property {number} [fins] how much the radial rock fins (sectors round the core) differ in depth (0.24)
 * @property {number} [finWidth] a fin's width at the rim, in cells (3.4)
 * @property {number} [facets] the planar facets' spacing, in cells (7)
 * @property {number} [facetTilt] how far a facet's plane tilts and drops from the cone, × cell (1)
 * @property {number} [bend] how far the shading normals bend from the facets' toward a bearing 14°
 *   above the horizontal, 0–1 (0.8)
 * @property {number} [lift] the bottom lift: how much lighter the rock gets toward 26 units down (0.3)
 * @property {number} [pendants] multiplies the number of deep pendants (1)
 * @property {number} [spikes] multiplies the long spikes, the short ones and the stalactites (1)
 * @property {boolean} [moss] moss: with `top` a band just under the lawn, and the hanging cards (true)
 * @property {boolean} [mossCards] hanging moss and root cards along the outline (kind 'moss'; default:
 *   `moss`)
 * @property {number} [mossDepth] with `top`: how far the moss band reaches below the lawn (1.9)
 * @property {boolean} [crystals] crystal clusters in the rock (true)
 * @property {number} [crystalDensity] multiplies the crystal clusters (1)
 * @property {number|'region'} [chunk] how the output buffers are split: cells per square chunk, or
 *   'region' — one buffer per kind per land region (an island: few draw calls, a tight box each);
 *   Infinity (default): one buffer per kind
 * @property {[number, number]} [rockUnits] world size of one repeat of the rock texture ([2, 4]:
 *   `sky_rock`'s)
 * @property {[number, number]} [topUnits] the top texture's ([4, 4])
 * @property {number} [mossUnits] the moss texture's world width per repeat (1)
 * @property {((x: number, z: number, F: Face, out: number[]) => void)|null} [seam] map mode: the
 *   colour of the TileMap's rim faces at `baseY` at (x, z) on face F → out; the heightfield's edge at
 *   `baseY` then carries `SEAM_SUB` sub-columns per unit in exactly those colours
 * @property {((i: number, j: number) => number|null)|null} [rimTop] map mode: where the hanging moss
 *   of a rim cell starts — the top of a grassy rim — or null (moss only on the rock below `baseY`)
 * @property {number} [tint] multiplies every rock colour (1)
 */

/**
 * The output of the island core.
 * @typedef {object} IslandOutput
 * @property {Map<string, IslandBuffer>} buffers keyed `${kind}` or `${kind}@${ci},${cj}` (chunked)
 * @property {{ x: number, z: number, y: number, depth: number }[]} tips the deepest point of each
 *   region (world; an islet's anchor for a hanging crystal)
 * @property {{ regions: number, cells: number, maxDepth: number, triangles: number, crystals: number, moss: number }} stats
 * @property {Float32Array} depths the depth below `baseY` per cell (row-major, `width` × `depth`; 0: void)
 */

/** Squared Euclidean distance transform, 1D (Felzenszwalb & Huttenlocher), in place over a stride. */
function edt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/**
 * Squared distance (in cells) from every cell centre to the nearest void cell centre (a padded grid
 * whose border is void).
 * @param {Uint8Array} land @param {number} W @param {number} H
 * @returns {Float64Array}
 */
function distanceToVoid(land, W, H) {
  const BIG = 1e12;
  const out = new Float64Array(W * H);
  for (let p = 0; p < W * H; p++) out[p] = land[p] ? BIG : 0;
  const n = Math.max(W, H);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let i = 0; i < W; i++) {
    for (let j = 0; j < H; j++) f[j] = out[j * W + i];
    edt1d(f, H, d, v, z);
    for (let j = 0; j < H; j++) out[j * W + i] = d[j];
  }
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) f[i] = out[j * W + i];
    edt1d(f, W, d, v, z);
    for (let i = 0; i < W; i++) out[j * W + i] = d[i];
  }
  return out;
}

/** A soft cap: unchanged up to ¾ of `m`, then easing into `m`. */
function softCap(v, m) {
  const k = 0.75 * m;
  if (v <= k) return v;
  const r = m - k;
  return k + r * Math.tanh((v - k) / r);
}

/**
 * The island core as a step generator (src/engine/utils/steps.js: it yields between cells and
 * returns its output): the depth field of every land region on the cells' corners and its faceted
 * surface, spikes, stalactites, crystal clusters, hanging moss and (with `top` / `cap`) rim walls and
 * top surfaces, as vertex buffers per kind and chunk. Kinds: 'rock' (the shard texture, world UVs),
 * 'moss' (alpha cards, v = 1 at the card's top), 'crystal' (glowing crystals), 'top' (caps).
 * @param {IslandSpec} spec
 * @returns {Generator<undefined, IslandOutput>}
 */
export function* islandUndersideSteps(spec) {
  const W = Math.max(0, spec.width | 0);
  const H = Math.max(0, spec.depth | 0);
  const c = num(spec.cell, 1, 0.05, 16);
  const ox = num(spec.originX, 0, -1e6, 1e6);
  const oz = num(spec.originZ, 0, -1e6, 1e6);
  const baseY = num(spec.baseY, 0, -1e6, 1e6);
  const seed = (spec.seed ?? 1) >>> 0;
  const scale = num(spec.scale, 1.4, 0.05, 8);
  const maxD = num(spec.max, 40, 0.5, 200);
  const target = Number.isFinite(spec.depthTarget) ? Math.max(0.5, spec.depthTarget) : null;
  const topFn = typeof spec.top === 'function' ? spec.top : null;
  // (the vertical rim walls of an islet; a map's heightfield starts at the base itself)
  const rimDrop = topFn ? num(spec.rimDrop, 0.5, 0, 20) : 0;
  const tipK = num(spec.tip, 0.5, 0, 3);
  const lobeK = num(spec.lobes, 0.3, 0, 0.9);
  const finK = num(spec.fins, 0.24, 0, 0.8);
  const finW = num(spec.finWidth, 3.4, 1, 20);
  const facetCells = num(spec.facets, 7, 1.5, 40);
  const tiltK = num(spec.facetTilt, 1, 0, 4);
  const bendK = num(spec.bend, 0.8, 0, 1);
  const liftK = num(spec.lift, 0.3, 0, 1);
  const pendK = num(spec.pendants, 1, 0, 8);
  const spikeK = num(spec.spikes, 1, 0, 8);
  const moss = spec.moss !== false;
  const mossCards = spec.mossCards ?? moss;
  const mossDepth = num(spec.mossDepth, 1.9, 0.2, 12);
  const crystals = spec.crystals !== false;
  const crystalK = num(spec.crystalDensity, 1, 0, 20);
  const byRegion = spec.chunk === 'region';
  const chunk = typeof spec.chunk === 'number' && Number.isFinite(spec.chunk) && spec.chunk > 0 ? spec.chunk : Infinity;
  const rockU = spec.rockUnits ?? [2, 4];
  const topU = spec.topUnits ?? [4, 4];
  const mossU = num(spec.mossUnits, 1, 0.1, 16);
  const rimTopFn = typeof spec.rimTop === 'function' ? spec.rimTop : null;
  const capOn = !!spec.cap && !!topFn;
  const seam = typeof spec.seam === 'function' ? spec.seam : null;
  const tintK = num(spec.tint, 1, 0, 4);
  /** where the heightfield starts: the base (a map), the rim walls' foot (an islet) */
  const yRim = baseY - rimDrop;

  /** @type {Map<string, IslandBuffer>} */
  const buffers = new Map();
  /** @type {Int32Array|null} each padded cell's region (set once the regions are known) */
  let regionOf = null;
  const bufFor = (kind, i, j) => {
    const key = byRegion && regionOf ? `${kind}@r${regionOf[(j + 1) * (W + 2) + i + 1]}`
      : chunk === Infinity ? kind : `${kind}@${Math.floor(i / chunk)},${Math.floor(j / chunk)}`;
    let b = buffers.get(key);
    if (!b) {
      b = new IslandBuffer();
      buffers.set(key, b);
    }
    return b;
  };
  /** @type {IslandOutput['stats']} */
  const stats = { regions: 0, cells: 0, maxDepth: 0, triangles: 0, crystals: 0, moss: 0 };
  /** @type {IslandOutput['tips']} */
  const tips = [];
  const depths = new Float32Array(W * H);
  if (!W || !H) return { buffers, tips, stats, depths };

  // ---- the land mask, padded by one void cell ----
  const Wp = W + 2;
  const Hp = H + 2;
  const land = new Uint8Array(Wp * Hp);
  let cells = 0;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      if (spec.land(i, j)) {
        land[(j + 1) * Wp + i + 1] = 1;
        cells++;
      }
    }
  }
  stats.cells = cells;
  yield;
  if (!cells) return { buffers, tips, stats, depths };
  const sq = distanceToVoid(land, Wp, Hp);
  yield;

  // ---- regions (4-connected) ----
  const region = new Int32Array(Wp * Hp).fill(-1);
  /** @type {{ cells: number[], id: number }[]} */
  const regions = [];
  const queue = new Int32Array(Wp * Hp);
  for (let p = 0; p < Wp * Hp; p++) {
    if (!land[p] || region[p] >= 0) continue;
    const id = regions.length;
    const list = [];
    let head = 0;
    let tail = 0;
    queue[tail++] = p;
    region[p] = id;
    while (head < tail) {
      const q = queue[head++];
      list.push(q);
      for (const nq of [q - 1, q + 1, q - Wp, q + Wp]) {
        if (land[nq] && region[nq] < 0) {
          region[nq] = id;
          queue[tail++] = nq;
        }
      }
    }
    regions.push({ cells: list, id });
  }
  regionOf = region;
  stats.regions = regions.length;
  yield;

  // ---- the depth field, on the cells' corners ----
  // corner (ci, cj), at world (ox + ci·c, oz + cj·c), touches the cells (ci − 1 … ci, cj − 1 … cj): it
  // is inside when all four are land, on the rim when only some are; how far inward it lies is its
  // distance to the nearest corner that is not inside
  const CW = W + 1;
  const CH = H + 1;
  const Cp = CW + 2;
  const inside = new Uint8Array(Cp * (CH + 2));
  const cellLand = (i, j) => land[(j + 1) * Wp + i + 1];
  for (let cj = 0; cj < CH; cj++) {
    for (let ci = 0; ci < CW; ci++) {
      if (cellLand(ci - 1, cj - 1) && cellLand(ci, cj - 1) && cellLand(ci - 1, cj) && cellLand(ci, cj)) inside[(cj + 1) * Cp + ci + 1] = 1;
    }
  }
  const csq = distanceToVoid(inside, Cp, CH + 2);
  yield;
  const cIdx = (ci, cj) => cj * CW + ci;
  const rIn = (ci, cj) => Math.sqrt(csq[(cj + 1) * Cp + ci + 1]) * c;
  /** each corner's depth below `yRim` (0 on the rim), facet, buttress tone and lift above its neighbours */
  const CD = new Float32Array(CW * CH);
  const cFacet = new Int32Array(CW * CH).fill(-1);
  const cTone = new Float32Array(CW * CH).fill(1);
  const cLap = new Float32Array(CW * CH);
  const cDone = new Uint8Array(CW * CH);
  // the facets: the cells of a jittered Voronoi of seed points `facets` cells apart (world-aligned),
  // each a plane tilted and dropped off the cone, with a tone of its own
  const fsz = facetCells * c;
  /** @type {{ px: number, pz: number, gx: number, gz: number, o: number, tone: number }[]} */
  const facetList = [];
  /** @type {Map<number, number>} */
  const facetKey = new Map();
  const facetOf = (x, z) => {
    const gx0 = Math.floor((x - ox) / fsz);
    const gz0 = Math.floor((z - oz) / fsz);
    let bd = Infinity;
    let bkx = 0, bkz = 0, bpx = 0, bpz = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const kx = gx0 + dx;
        const kz = gz0 + dz;
        const px = ox + (kx + 0.5 + (hash2(kx, kz, seed + 61) - 0.5) * 0.85) * fsz;
        const pz = oz + (kz + 0.5 + (hash2(kx, kz, seed + 62) - 0.5) * 0.85) * fsz;
        const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
        if (d2 < bd) { bd = d2; bkx = kx; bkz = kz; bpx = px; bpz = pz; }
      }
    }
    const key = (bkx + 32768) * 65536 + bkz + 32768;
    let id = facetKey.get(key);
    if (id === undefined) {
      id = facetList.length;
      facetKey.set(key, id);
      facetList.push({
        px: bpx, pz: bpz,
        gx: (hash2(bkx, bkz, seed + 63) - 0.5) * 1.1, gz: (hash2(bkx, bkz, seed + 64) - 0.5) * 1.1,
        o: (hash2(bkx, bkz, seed + 65) - 0.5) * 3.2, tone: 0.84 + 0.32 * hash2(bkx, bkz, seed + 66),
      });
    }
    return id;
  };
  const cx = (p) => ox + ((p % Wp) - 1 + 0.5) * c;
  const cz = (p) => oz + (Math.floor(p / Wp) - 1 + 0.5) * c;
  /** the corners of cell p (i, j): NW, NE, SE, SW */
  const cornersOf = (i, j) => [cIdx(i, j), cIdx(i + 1, j), cIdx(i + 1, j + 1), cIdx(i, j + 1)];
  for (const reg of regions) {
    const first = reg.cells[0];
    const rng = new RNG((seed ^ Math.imul(first + 7, 0x9e3779b1)) >>> 0);
    // the region's inradius at its corners
    let R = 0.5 * c;
    for (const p of reg.cells) {
      const i = (p % Wp) - 1;
      const j = Math.floor(p / Wp) - 1;
      R = Math.max(R, rIn(i, j), rIn(i + 1, j), rIn(i, j + 1), rIn(i + 1, j + 1));
    }
    const area = reg.cells.length * c * c;
    // the slope: `scale`, or what brings the centre to the target depth
    const S = target !== null ? Math.max(0.2, (target - rimDrop - tipK * R) / R) : scale;
    /** a spot on a cell's corner at a share of the inradius between t0 and t1 */
    const spotAt = (t0, t1) => {
      for (let tries = 0; tries < 16; tries++) {
        const q = reg.cells[rng.int(0, reg.cells.length - 1)];
        const ci = (q % Wp) - 1 + rng.int(0, 1);
        const cj = Math.floor(q / Wp) - 1 + rng.int(0, 1);
        const t = rIn(ci, cj) / R;
        if (t >= t0 && t <= t1) return [ox + ci * c, oz + cj * c];
      }
      return null;
    };
    // deep pendants (rock masses hanging off the cone) and the spikes — long, narrow cones under it,
    // their points on a corner — more on bigger islands
    /** @type {{ x: number, z: number, a: number, r: number, k: number }[]} */
    const bumps = [];
    const np = Math.min(7, Math.round(pendK * (area > 18 * c * c ? 1 + area / 320 : 0)));
    for (let k = 0; k < np; k++) {
      const at = spotAt(0.3, 0.92);
      if (at) bumps.push({ x: at[0], z: at[1], a: R * rng.range(0.22, 0.52), r: Math.max(c * 1.3, R * rng.range(0.07, 0.15)), k: 1.6 });
    }
    const cellsN = area / (c * c);
    const nLong = Math.round(spikeK * Math.min(14, cellsN > 30 ? 1 + cellsN / 220 : 0));
    for (let k = 0; k < nLong; k++) {
      const at = spotAt(0.3, 0.9);
      if (at) bumps.push({ x: at[0], z: at[1], a: R * rng.range(0.35, 0.8), r: c * rng.range(1.3, 2.6) * (0.7 + 0.3 * Math.min(1, R / (10 * c))), k: 1.35 });
    }
    const nShort = Math.round(spikeK * Math.min(30, cellsN / 70));
    for (let k = 0; k < nShort; k++) {
      const at = spotAt(0.12, 0.95);
      if (at) bumps.push({ x: at[0], z: at[1], a: c * rng.range(1.5, 4.5) * (0.6 + 0.4 * Math.min(1, R / (8 * c))), r: c * rng.range(0.9, 1.6), k: 1.35 });
    }
    const lobeOpts = { octaves: 2, seed: seed + 11 + reg.id };
    const lam = Math.max(6 * c, Math.min(16, R * 0.6));
    // radial fins: sectors round the region's core, each hanging a little deeper or shallower, so
    // the cone breaks into rock buttresses whose edges run from the rim down to the tip; they grow
    // with the depth, the rim keeps its line
    let core = reg.cells[0];
    for (const q of reg.cells) if (sq[q] > sq[core]) core = q;
    const pcx = cx(core);
    const pcz = cz(core);
    const nFins = clamp(Math.round((TAU * R) / (finW * c)), 5, 34);
    const fins = Array.from({ length: nFins }, () => 1 + finK * rng.range(-1, 1));
    const tones = Array.from({ length: nFins }, () => 0.92 + 0.16 * rng.next());
    const finPhase = rng.range(0, 1);
    for (const p of reg.cells) {
      const i = (p % Wp) - 1;
      const j = Math.floor(p / Wp) - 1;
      for (const k of cornersOf(i, j)) {
        if (cDone[k]) continue;
        cDone[k] = 1;
        const ci = k % CW;
        const cj = (k - ci) / CW;
        const x = ox + ci * c;
        const z = oz + cj * c;
        const r = rIn(ci, cj);
        const t = Math.min(1, r / R);
        const twist = (valueNoise2(r / (4 * c), reg.id * 3.1, seed + 21) - 0.5) * 0.7;
        const fi = (((Math.floor(((Math.atan2(z - pcz, x - pcx) + twist) / TAU + finPhase + 1) * nFins)) % nFins) + nFins) % nFins;
        cFacet[k] = facetOf(x, z);
        cTone[k] = tones[fi] * facetList[cFacet[k]].tone;
        if (r <= 0) continue; // on the rim: the heightfield's edge, at yRim
        const lobe = 1 + lobeK * (fbm2(x / lam + 3.7, z / lam - 1.3, lobeOpts) * 2 - 1) * smoothstep(0, 0.45 * R, r);
        const fin = lerp(1, fins[fi], smoothstep(0.5 * c, 3 * c, r) * (1 - smoothstep(0.82, 1, t)));
        let d = S * r * lobe * fin + tipK * R * smoothstep(0.5, 1, t) ** 1.7;
        // the facet's plane: tilted and dropped off the cone, growing in from the rim
        const f = facetList[cFacet[k]];
        d += smoothstep(0, 4 * c, r) * tiltK * (f.gx * (x - f.px) + f.gz * (z - f.pz) + f.o * c);
        // a little jaggedness inside
        d += (hash2(ci, cj, seed + 2) - 0.5) * 0.5 * c * smoothstep(c, 3 * c, r);
        for (const b of bumps) {
          const dd = Math.hypot(x - b.x, z - b.z);
          if (dd < b.r) d += b.a * (1 - dd / b.r) ** b.k;
        }
        d = Math.max(0.2 * c, softCap(d, maxD - rimDrop));
        CD[k] = d;
        if (d + rimDrop > stats.maxDepth) stats.maxDepth = d + rimDrop;
      }
    }
    yield;
  }
  // each corner's lift above (+: a ridge, a spike) or sink under (−: a crevice) its neighbours
  for (let cj = 0; cj < CH; cj++) {
    for (let ci = 0; ci < CW; ci++) {
      const k = cIdx(ci, cj);
      if (!cDone[k] || CD[k] <= 0) continue;
      let s = 0;
      let n = 0;
      for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= CW || nj >= CH || !cDone[cIdx(ni, nj)]) continue;
        s += CD[cIdx(ni, nj)];
        n++;
      }
      if (n) cLap[k] = CD[k] - s / n;
    }
  }
  // each cell's mean depth below `baseY` (the islets' rim walls, the crystals, `depths`)
  const D = new Float32Array(Wp * Hp);
  for (const reg of regions) {
    for (const p of reg.cells) {
      const i = (p % Wp) - 1;
      const j = Math.floor(p / Wp) - 1;
      const [a, b, e, g] = cornersOf(i, j);
      D[p] = rimDrop + (CD[a] + CD[b] + CD[e] + CD[g]) / 4;
      depths[j * W + i] = D[p];
    }
  }
  yield;

  // ---- shading context ----
  const seedA = seed + 101;
  const seedB = seed + 202;
  const seedC = seed + 303;
  const solidAt = (p, y) => {
    if (!land[p]) return false;
    if (y < baseY - D[p] - EPS) return false;
    if (topFn && y > topAt(p) + EPS) return false;
    return true;
  };
  const topCache = topFn ? new Float32Array(Wp * Hp) : null;
  if (topCache) {
    for (let p = 0; p < Wp * Hp; p++) if (land[p]) topCache[p] = topFn((p % Wp) - 1, Math.floor(p / Wp) - 1);
  }
  function topAt(p) {
    return topCache ? topCache[p] : baseY;
  }
  const tmp = [0, 0, 0];
  const seamTmp = [0, 0, 0];
  const nTmp = [0, 0, 0];

  /**
   * The rock colour at a point (no AO): patches, on an islet the moss band (`h` below the lawn), the
   * lift toward the bottom (the bounce off the sunlit clouds: lighter, a hair warmer).
   * @param {number} x @param {number} y @param {number} z @param {number} h depth below the lawn
   * @param {number} dBase depth below `baseY` @param {number} k brightness factor @param {number[]} out
   */
  const rockColour = (x, y, z, h, dBase, k, out) => {
    const n1 = valueNoise2(x * 0.23 + z * 0.19, y * 0.37, seedA);
    const n2 = valueNoise2((x - z) * 0.085, y * 0.12 + 5.3, seedB);
    const l = (0.95 + 0.16 * n1) * k * tintK;
    const w = n2 * 2 - 1;
    let r = l * (1 + 0.05 * w);
    let g = l * (1 + 0.012 * w);
    let b = l * (1 - 0.05 * w);
    if (moss && topFn && h < mossDepth + 0.5) {
      const patch = smoothstep(0.3, 0.62, valueNoise2(x * 0.5 + z * 0.43, y * 0.25 + z * 0.11, seedC));
      const m = (1 - smoothstep(0.05, mossDepth, h)) * (0.3 + 0.7 * patch);
      // (an olive moss, the sky plants' palette: a little less red, hardly less green, far less blue
      // — red kept above green, so the taupe rock turns olive (hue ≈ 55°), never a yellow-green)
      r *= 1 - 0.14 * m;
      g *= 1 - 0.02 * m;
      b *= 1 - 0.6 * m;
    }
    const a = liftK * smoothstep(4, 26, dBase);
    r *= 1 + a;
    g *= 1 + 0.97 * a;
    b *= 1 + 0.92 * a;
    out[0] = r;
    out[1] = g;
    out[2] = b;
    return out;
  };

  /**
   * The outward normal (nx, ny, nz) of a facet (ny < 0) bent by `bend` toward a bearing 14° above the
   * horizontal (at the default 0.8 a facet's normal ends a few degrees above it: the facets catch the
   * high sun and the sky like the painting's lit shard planes) → out.
   */
  const bendNormal = (nx, ny, nz, out) => {
    const hl = Math.hypot(nx, nz);
    // (a facet facing straight down keeps its normal: never seen from above)
    const by = hl < 0.12 ? ny : lerp(ny, 0.25 * hl, bendK);
    const l = Math.hypot(nx, by, nz) || 1;
    out[0] = nx / l;
    out[1] = by / l;
    out[2] = nz / l;
    return out;
  };

  /**
   * A corner of the heightfield: [x, y, z, depth below yRim, tone, lift, on the rim (1 / 0), facet
   * (−1: a point of no facet — a rim point between corners, a fan's centre), the void-facing face of
   * its cell it stands on (an index into FACES, −1: none known)].
   * @typedef {[number, number, number, number, number, number, number, number, number]} HPoint
   */
  /** @param {number} k a corner's index @returns {HPoint} */
  const hCorner = (k) => {
    const ci = k % CW;
    const cj = (k - ci) / CW;
    return [ox + ci * c, yRim - CD[k], oz + cj * c, CD[k], cTone[k], cLap[k], CD[k] > 0 ? 0 : 1, cFacet[k], -1];
  };
  /** @param {HPoint} P @param {number} f @returns {HPoint} P standing on face f */
  const onFace = (P, f) => /** @type {HPoint} */ ([P[0], P[1], P[2], P[3], P[4], P[5], P[6], P[7], f]);

  // the heightfield's triangles, gathered first (each facet's mean normal), emitted at the end
  /** @type {{ p: number, A: HPoint, B: HPoint, C: HPoint, F: Face|null, n: number[], facet: number }[]} */
  const tris = [];
  /** each facet's area-weighted normal (x, y, z) */
  const facetSum = new Float64Array(facetList.length * 3 + 3);
  /**
   * One triangle of the heightfield of cell p, turned to face down and out; F: a rim cell's
   * void-facing face, when the triangle lies on that edge.
   * @param {number} p @param {HPoint} A @param {HPoint} B @param {HPoint} C @param {Face|null} F
   */
  const addTri = (p, A, B, C, F) => {
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-9) return;
    const flip = ny > 0;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    const facet = A[7] >= 0 && A[7] === B[7] && A[7] === C[7] ? A[7] : -1;
    if (facet >= 0) {
      // (the cross product's length is twice the area: an area-weighted sum)
      facetSum[facet * 3] += nx;
      facetSum[facet * 3 + 1] += ny;
      facetSum[facet * 3 + 2] += nz;
    }
    tris.push({ p, A, B: flip ? C : B, C: flip ? B : C, F, n: [nx / nl, ny / nl, nz / nl], facet });
  };

  /**
   * Emit one gathered triangle, flat-shaded with its bent normal — its facet's mean one when it lies
   * within 35° of it, so a facet reads as one plane — and its texture projected along that normal's
   * bearing (u across, v = y / units); a rim triangle (F) along its face, its rim corners in the
   * TileMap's face normal and (on a map) the TileMap's colours there.
   * @param {(typeof tris)[number]} t
   */
  const emitTri = (t) => {
    const { p, F } = t;
    const i = (p % Wp) - 1;
    const j = Math.floor(p / Wp) - 1;
    let [nx, ny, nz] = t.n;
    if (t.facet >= 0) {
      const fx = facetSum[t.facet * 3], fy = facetSum[t.facet * 3 + 1], fz = facetSum[t.facet * 3 + 2];
      const fl = Math.hypot(fx, fy, fz);
      if (fl > 1e-9 && (nx * fx + ny * fy + nz * fz) / fl > 0.82) {
        nx = fx / fl;
        ny = fy / fl;
        nz = fz / fl;
      }
    }
    const bn = bendNormal(nx, ny, nz, nTmp);
    const hl = Math.hypot(bn[0], bn[2]);
    // u across the facet ("right" seen from outside) or along the rim's face; v = y / units
    const rx = F ? F.rx : hl > 1e-6 ? bn[2] / hl : 1;
    const rz = F ? F.rz : hl > 1e-6 ? -bn[0] / hl : 0;
    // the painter's split by the facet's bearing: toward the morning sun (south-east) warm, away lavender
    const warm = hl > 0.05 ? (bn[0] * 0.6 + bn[2] * 0.8) / hl : 0;
    const buf = bufFor('rock', i, j);
    const ids = [0, 0, 0];
    const pts = [t.A, t.B, t.C];
    for (let q = 0; q < 3; q++) {
      const P = pts[q];
      const x = P[0], y = P[1], z = P[2];
      // a rim point's face: the one it stands on (the TileMap's face above it), else the triangle's
      const RF = P[8] >= 0 ? FACES[P[8]] : F;
      let vnx = bn[0], vny = bn[1], vnz = bn[2];
      if (P[6] && RF) {
        vnx = RF.nx;
        vny = 0;
        vnz = RF.nz;
      }
      if (P[6] && seam) {
        seam(x, z, RF ?? FACES[2], seamTmp);
        tmp[0] = seamTmp[0];
        tmp[1] = seamTmp[1];
        tmp[2] = seamTmp[2];
      } else {
        // crevices between facets a little darker, ridges and spikes a little lighter
        const k = P[4] * clamp(1 + (0.07 * P[5]) / c, 0.8, 1.14);
        rockColour(x, y, z, topFn ? topAt(p) - y : 9, baseY - y, k, tmp);
        tmp[0] *= 1 + 0.06 * warm;
        tmp[1] *= 1 + 0.008 * warm;
        tmp[2] *= 1 - 0.07 * warm;
      }
      ids[q] = buf.v(x, y, z, vnx, vny, vnz, (x * rx + z * rz) / rockU[0], y / rockU[1], tmp[0], tmp[1], tmp[2]);
    }
    buf.tri(ids[0], ids[1], ids[2]);
  };

  /**
   * The ends of cell p's edge F, left → right as seen from outside: [lx, lz, rx, rz] (computed like
   * the corners', so they are exactly the corners).
   */
  const edgeEnds = (p, F) => {
    const i = (p % Wp) - 1;
    const j = Math.floor(p / Wp) - 1;
    const x0 = ox + i * c;
    const z0 = oz + j * c;
    const x1 = ox + (i + 1) * c;
    const z1 = oz + (j + 1) * c;
    switch (F.key) {
      case 'N': return [x1, z0, x0, z0];
      case 'E': return [x1, z1, x1, z0];
      case 'S': return [x0, z1, x1, z1];
      default: return [x0, z0, x0, z1];
    }
  };

  /**
   * Emit a vertical face of an islet's cell p facing F, from yb up to yt: a rim wall (from the lawn
   * into the void, down to the heightfield's edge) or a step between two tops.
   */
  const emitFace = (p, F, yb, yt) => {
    if (yt - yb < EPS) return;
    const i = (p % Wp) - 1;
    const j = Math.floor(p / Wp) - 1;
    const buf = bufFor('rock', i, j);
    const [lx, lz, rx, rz] = edgeEnds(p, F);
    const [cl, cr] = F.key === 'N' ? [cIdx(i + 1, j), cIdx(i, j)] : F.key === 'E' ? [cIdx(i + 1, j + 1), cIdx(i + 1, j)]
      : F.key === 'S' ? [cIdx(i, j + 1), cIdx(i + 1, j + 1)] : [cIdx(i, j), cIdx(i, j + 1)];
    // a brightness per face and per buttress
    const faceRand = 0.87 + 0.26 * hash2(i * 4 + F.idx, j, seed + 7);
    // the cells beside (left / right seen from outside) and in front of them
    const pL = p - F.rx - F.rz * Wp;
    const pR = p + F.rx + F.rz * Wp;
    const front = p + F.dx + F.dz * Wp;
    const pFL = front - F.rx - F.rz * Wp;
    const pFR = front + F.rx + F.rz * Wp;
    const rimY = topAt(p);
    // rows: the ends and every world half unit between them
    const ys = [yb];
    for (let y = Math.floor((yb - baseY) / ROW + 1 - EPS) * ROW + baseY; y < yt - EPS; y += ROW) if (y > yb + EPS) ys.push(y);
    ys.push(yt);
    const nr = ys.length;
    const base = buf.count;
    for (let side = 0; side < 2; side++) {
      const x = side ? rx : lx;
      const z = side ? rz : lz;
      const u = (x * F.rx + z * F.rz) / rockU[0];
      const pSide = side ? pR : pL;
      const pDiag = side ? pFR : pFL;
      const tone = cTone[side ? cr : cl];
      for (let r = 0; r < nr; r++) {
        const y = ys[r];
        // the shade under the grass brim
        let k = faceRand * tone * lerp(0.74, 1, smoothstep(0, 0.4, yt - y));
        // corners: concave (rock in front beside: a crevice), convex (no rock beside: a lit edge)
        const yy = clamp(y, yb + 0.02, yt - 0.02);
        if (solidAt(pDiag, yy)) k *= 0.6;
        else if (!solidAt(pSide, yy)) k *= 1.12;
        rockColour(x, y, z, rimY - y, baseY - y, k, tmp);
        // the painter's split: faces toward the morning sun a touch warm, the others cool
        const wc = WARM[F.idx];
        buf.v(x, y, z, F.nx, 0, F.nz, u, y / rockU[1], tmp[0] * wc[0], tmp[1] * wc[1], tmp[2] * wc[2]);
      }
    }
    for (let r = 0; r < nr - 1; r++) buf.quad(base + r, base + nr + r, base + nr + r + 1, base + r + 1);
  };

  /**
   * A thin stalactite hanging from the point (x, y0, z) of cell (i, j) — a spike's point, a ridge —:
   * a square shaft, then a point.
   */
  const emitStalactite = (i, j, x, y0, z, rng) => {
    const buf = bufFor('rock', i, j);
    const w = c * rng.range(0.2, 0.38);
    const len = c * rng.range(1.2, 3.8);
    y0 += 0.12 * c;
    const ys = y0 - len * 0.55;
    const ye = y0 - len;
    const k = 0.9 + 0.2 * rng.next();
    const hw = w / 2;
    for (const F of FACES) {
      // shaft side: left → right seen from outside
      const lx = x + F.nx * hw - F.rx * hw;
      const lz = z + F.nz * hw - F.rz * hw;
      const rxp = x + F.nx * hw + F.rx * hw;
      const rzp = z + F.nz * hw + F.rz * hw;
      const ul = (lx * F.rx + lz * F.rz) / rockU[0];
      const ur = (rxp * F.rx + rzp * F.rz) / rockU[0];
      rockColour(x, y0, z, 9, baseY - y0, k, tmp);
      const t0 = buf.v(lx, y0, lz, F.nx, 0, F.nz, ul, y0 / rockU[1], tmp[0], tmp[1], tmp[2]);
      const t1 = buf.v(rxp, y0, rzp, F.nx, 0, F.nz, ur, y0 / rockU[1], tmp[0], tmp[1], tmp[2]);
      rockColour(x, ys, z, 9, baseY - ys, k * 1.04, tmp);
      const b0 = buf.v(lx, ys, lz, F.nx, 0, F.nz, ul, ys / rockU[1], tmp[0], tmp[1], tmp[2]);
      const b1 = buf.v(rxp, ys, rzp, F.nx, 0, F.nz, ur, ys / rockU[1], tmp[0], tmp[1], tmp[2]);
      buf.quad(b0, b1, t1, t0);
      // the point (its normals bent like the facets')
      const tilt = (hw / (len * 0.45)) * (1 - bendK);
      const n3 = Math.hypot(1, tilt);
      const c0 = buf.v(lx, ys, lz, F.nx / n3, -tilt / n3, F.nz / n3, ul, ys / rockU[1], tmp[0], tmp[1], tmp[2]);
      const c1 = buf.v(rxp, ys, rzp, F.nx / n3, -tilt / n3, F.nz / n3, ur, ys / rockU[1], tmp[0], tmp[1], tmp[2]);
      rockColour(x, ye, z, 9, baseY - ye, k * 1.1, tmp);
      const ap = buf.v(x, ye, z, F.nx / n3, -tilt / n3, F.nz / n3, (ul + ur) / 2, ye / rockU[1], tmp[0], tmp[1], tmp[2]);
      buf.tri(c0, ap, c1);
    }
  };

  /**
   * A cluster of crystals growing out of the rock at (x, y, z) along `dir` (unit), into the 'crystal'
   * buffer of cell (i, j).
   */
  const emitCrystals = (i, j, x, y, z, dir, size, rng) => {
    const buf = bufFor('crystal', i, j);
    const n = rng.int(3, 5);
    for (let k = 0; k < n; k++) {
      // spread around the cluster's direction
      let dx = dir[0] + rng.range(-0.45, 0.45);
      let dy = dir[1] + rng.range(-0.35, 0.35);
      let dz = dir[2] + rng.range(-0.45, 0.45);
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      const len = size * (k === 0 ? rng.range(0.9, 1.25) : rng.range(0.45, 0.85));
      const rad = len * rng.range(0.13, 0.19);
      const bx = x + rng.range(-0.12, 0.12) * size - dx * 0.12;
      const by = y + rng.range(-0.1, 0.1) * size - dy * 0.12;
      const bz = z + rng.range(-0.12, 0.12) * size - dz * 0.12;
      emitCrystal(buf, [bx, by, bz], [dx, dy, dz], len, rad, rng.range(0, TAU), 0.88 + 0.24 * rng.next());
      stats.crystals++;
    }
  };

  /** One crystal: a hexagonal shaft to 70 % of `len`, then a six-faceted point. */
  const emitCrystal = (buf, b, d, len, rad, phase, k) => {
    // an orthonormal frame around d
    const up = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let ax = up[1] * d[2] - up[2] * d[1];
    let ay = up[2] * d[0] - up[0] * d[2];
    let az = up[0] * d[1] - up[1] * d[0];
    const al = Math.hypot(ax, ay, az) || 1;
    ax /= al; ay /= al; az /= al;
    const bxv = d[1] * az - d[2] * ay;
    const byv = d[2] * ax - d[0] * az;
    const bzv = d[0] * ay - d[1] * ax;
    const ring = (t, r) => {
      const out = [];
      for (let s = 0; s < 6; s++) {
        const a = phase + (s / 6) * TAU;
        const ca = Math.cos(a) * r;
        const sa = Math.sin(a) * r;
        out.push([b[0] + d[0] * t + ax * ca + bxv * sa, b[1] + d[1] * t + ay * ca + byv * sa, b[2] + d[2] * t + az * ca + bzv * sa]);
      }
      return out;
    };
    const r0 = ring(0, rad * 0.86);
    const r1 = ring(len * 0.7, rad);
    const tip = [b[0] + d[0] * len, b[1] + d[1] * len, b[2] + d[2] * len];
    for (let s = 0; s < 6; s++) {
      const s2 = (s + 1) % 6;
      const a0 = r0[s], a1 = r0[s2], b0 = r1[s], b1 = r1[s2];
      // facet normal: outward from the axis
      const mx = (a0[0] + a1[0] + b0[0] + b1[0]) / 4 - (b[0] + d[0] * len * 0.35);
      const my = (a0[1] + a1[1] + b0[1] + b1[1]) / 4 - (b[1] + d[1] * len * 0.35);
      const mz = (a0[2] + a1[2] + b0[2] + b1[2]) / 4 - (b[2] + d[2] * len * 0.35);
      const ml = Math.hypot(mx, my, mz) || 1;
      const nx = mx / ml, ny = my / ml, nz = mz / ml;
      // (the diffuse part pale cyan; the glow is the material's)
      const kk = k * (s % 2 ? 1.08 : 0.9);
      const v0 = buf.v(a0[0], a0[1], a0[2], nx, ny, nz, 0, 0, kk * 0.62, kk * 0.8, kk * 0.98);
      const v1 = buf.v(a1[0], a1[1], a1[2], nx, ny, nz, 1, 0, kk * 0.62, kk * 0.8, kk * 0.98);
      const v2 = buf.v(b1[0], b1[1], b1[2], nx, ny, nz, 1, 0.7, kk * 0.86, kk * 0.96, kk * 1.04);
      const v3 = buf.v(b0[0], b0[1], b0[2], nx, ny, nz, 0, 0.7, kk * 0.86, kk * 0.96, kk * 1.04);
      orientQuad(buf, v0, v1, v2, v3, nx, ny, nz);
      // the point's facet
      const tx = (b0[0] + b1[0] + tip[0]) / 3 - (b[0] + d[0] * len * 0.8);
      const ty = (b0[1] + b1[1] + tip[1]) / 3 - (b[1] + d[1] * len * 0.8);
      const tz = (b0[2] + b1[2] + tip[2]) / 3 - (b[2] + d[2] * len * 0.8);
      const tl = Math.hypot(tx, ty, tz) || 1;
      const w0 = buf.v(b0[0], b0[1], b0[2], tx / tl, ty / tl, tz / tl, 0, 0.7, kk * 1.06, kk * 1.06, kk * 1.06);
      const w1 = buf.v(b1[0], b1[1], b1[2], tx / tl, ty / tl, tz / tl, 1, 0.7, kk * 1.06, kk * 1.06, kk * 1.06);
      const w2 = buf.v(tip[0], tip[1], tip[2], tx / tl, ty / tl, tz / tl, 0.5, 1, kk * 1.15, kk * 1.15, kk * 1.15);
      orientTri(buf, w0, w1, w2, tx, ty, tz);
    }
  };

  /** Hanging moss along an outline edge of cell p (face F), from yTop down. */
  const emitMoss = (p, F, yTop, rng) => {
    const i = (p % Wp) - 1;
    const j = Math.floor(p / Wp) - 1;
    const buf = bufFor('moss', i, j);
    const x0 = ox + i * c;
    const z0 = oz + j * c;
    // the edge's left end (seen from outside) and the right direction
    let lx, lz;
    switch (F.key) {
      case 'N': lx = x0 + c; lz = z0; break;
      case 'E': lx = x0 + c; lz = z0 + c; break;
      case 'S': lx = x0; lz = z0 + c; break;
      default: lx = x0; lz = z0; break;
    }
    const off = 0.035 + 0.02 * rng.next();
    // a curtain of 0.35–1 of the edge, anywhere along it
    const wdt = c * rng.range(0.35, 1);
    const s0 = rng.range(0, c - wdt);
    const s1 = s0 + wdt;
    if (s1 - s0 < 0.2) return;
    const len = Math.min(rng.range(0.55, 1), 1) * mossU;
    const yb = yTop - len;
    const ax = lx + F.rx * s0 + F.nx * off;
    const az = lz + F.rz * s0 + F.nz * off;
    const bx = lx + F.rx * s1 + F.nx * off;
    const bz = lz + F.rz * s1 + F.nz * off;
    const ua = (ax * F.rx + az * F.rz) / mossU;
    const ub = (bx * F.rx + bz * F.rz) / mossU;
    const vb = 1 - len / mossU;
    const dTop = baseY - yTop;
    const k = 0.82 + 0.22 * rng.next();
    const a = smoothstep(3, 30, dTop);
    const r = k * (1 - 0.3 * a) * 0.92;
    const g = k * (1 - 0.24 * a);
    const b = k * (1 - 0.1 * a) * 0.8;
    const v0 = buf.v(ax, yb, az, F.nx, 0, F.nz, ua, vb, r * 0.8, g * 0.82, b * 0.85);
    const v1 = buf.v(bx, yb, bz, F.nx, 0, F.nz, ub, vb, r * 0.8, g * 0.82, b * 0.85);
    const v2 = buf.v(bx, yTop, bz, F.nx, 0, F.nz, ub, 1, r, g, b);
    const v3 = buf.v(ax, yTop, az, F.nx, 0, F.nz, ua, 1, r, g, b);
    buf.quad(v0, v1, v2, v3);
    stats.moss++;
  };

  // ---- the surface, cell by cell ----
  const rngOf = (p) => new RNG((seed ^ Math.imul(p + 13, 0x85ebca6b) ^ 0x5bd1e995) >>> 0);
  // (a map's rim points: the TileMap's sub-columns along every void-facing edge)
  const subs = seam ? Math.max(1, Math.round(c * SEAM_SUB)) : 1;
  for (const reg of regions) {
    let deepest = -1;
    let deepestCell = reg.cells[0];
    for (const p of reg.cells) {
      const i = (p % Wp) - 1;
      const j = Math.floor(p / Wp) - 1;
      const ks = cornersOf(i, j);
      const P4 = ks.map(hCorner);
      for (const k of ks) {
        if (deepest < 0 || CD[k] > CD[deepest]) {
          deepest = k;
          deepestCell = p;
        }
      }
      const rimCell = FACES.some((F) => !land[p + F.dx + F.dz * Wp]);
      if (!rimCell) {
        // two triangles, split along the diagonal whose ends lie closer in depth
        const [a, b, e, g] = P4;
        if (Math.abs(a[3] - e[3]) <= Math.abs(b[3] - g[3])) {
          addTri(p, a, b, e, null);
          addTri(p, a, e, g, null);
        } else {
          addTri(p, a, b, g, null);
          addTri(p, b, e, g, null);
        }
      } else {
        // a rim cell: a fan from its centre over its four edges (N: NW → NE, E, S, W), each
        // void-facing one in the rim's points
        const dc = Math.max((P4[0][3] + P4[1][3] + P4[2][3] + P4[3][3]) / 4, 0.35 * c);
        /** @type {HPoint} */
        const centre = [cx(p), yRim - dc, cz(p), dc, (P4[0][4] + P4[1][4] + P4[2][4] + P4[3][4]) / 4, 0, 0, -1, -1];
        const open = FACES.map((F) => !land[p + F.dx + F.dz * Wp]);
        for (let e = 0; e < 4; e++) {
          const F = FACES[e];
          const A = P4[e];
          const B = P4[(e + 1) % 4];
          if (!open[e]) {
            // (a rim corner of an edge inside the island stands on the open edge beside it)
            addTri(p, centre, open[(e + 3) % 4] ? onFace(A, (e + 3) % 4) : A, open[(e + 1) % 4] ? onFace(B, (e + 1) % 4) : B, null);
            continue;
          }
          // the edge's points from A to B (right → left as seen from outside; the TileMap's lerp
          // between its ends, so every point lands exactly on one of its vertices)
          const [lx, lz, rx, rz] = edgeEnds(p, F);
          /** @type {HPoint[]} */
          const pts = [onFace(A, e)];
          for (let s = subs - 1; s > 0; s--) {
            const t = s / subs;
            pts.push([lerp(lx, rx, t), yRim, lerp(lz, rz, t), 0, lerp(B[4], A[4], t), 0, 1, -1, e]);
          }
          pts.push(onFace(B, e));
          for (let s = 0; s + 1 < pts.length; s++) addTri(p, centre, pts[s], pts[s + 1], F);
        }
      }
      // an islet's rim walls (from the lawn down to the heightfield) and its steps between tops
      if (topFn) {
        const tp = topAt(p);
        for (const F of FACES) {
          const n = p + F.dx + F.dz * Wp;
          if (!land[n]) emitFace(p, F, yRim, tp);
          else if (tp > topAt(n) + EPS) emitFace(p, F, Math.max(topAt(n), baseY), tp);
        }
      }
      const rng = rngOf(p);
      // thin stalactites under the spikes' points and the sharpest ridges (each corner once: the
      // north-west one of the cell to its south-east)
      const k0 = ks[0];
      if (CD[k0] > 2.5 * c && cLap[k0] > 0.45 * c && rng.chance(0.45 * Math.min(1.5, spikeK))) {
        const n = rng.int(1, 2);
        for (let q = 0; q < n; q++) {
          const x = ox + i * c + rng.range(-0.12, 0.12) * c;
          const z = oz + j * c + rng.range(-0.12, 0.12) * c;
          emitStalactite(i, j, x, yRim - CD[k0], z, rng);
        }
      }
      // hanging moss from a lawn's rim: an islet's lawn, a map's grassy rims (over the TileMap's
      // rim faces: the first unit under the grass)
      if (mossCards) {
        for (const F of FACES) {
          const n = p + F.dx + F.dz * Wp;
          if (land[n]) continue;
          const ex = ox + (i + 0.5 + F.dx * 0.5) * c;
          const ez = oz + (j + 0.5 + F.dz * 0.5) * c;
          const patch = valueNoise2(ex * 0.31 + 1.7, ez * 0.31 - 4.1, seed + 505);
          if (patch < 0.36 || rng.next() > 0.9) continue;
          if (topFn) {
            emitMoss(p, F, topAt(p) - 0.02, rng);
            continue;
          }
          const rt = rimTopFn ? rimTopFn(i, j) : null;
          if (Number.isFinite(rt) && rt > baseY + 0.5) emitMoss(p, F, rt - 0.02, rng);
        }
      }
      // crystal clusters set into a steep facet that does not face north
      if (crystals && crystalK > 0) {
        const dx = (P4[1][3] + P4[2][3] - P4[0][3] - P4[3][3]) / (2 * c);
        const dz = (P4[3][3] + P4[2][3] - P4[0][3] - P4[1][3]) / (2 * c);
        const g = Math.hypot(dx, dz);
        const dm = (P4[0][3] + P4[1][3] + P4[2][3] + P4[3][3]) / 4;
        const y = yRim - dm;
        if (g > 0.9 && dz < 0.5 * g && baseY - y > 1.5 && rng.next() < crystalK * 0.018 * c * c) {
          const hx = -dx / g;
          const hz = -dz / g;
          const nl = Math.hypot(g, 1);
          const dir = [hx * 0.8, rng.range(-0.7, 0.25), hz * 0.8];
          const size = rng.range(0.8, 1.7) * Math.min(1.6, 0.7 + (baseY - y) / 16);
          emitCrystals(i, j, cx(p) + (hx * g * 0.1) / nl, y - 0.1 / nl, cz(p) + (hz * g * 0.1) / nl, dir, size, rng);
        }
      }
      // top surfaces (islets, distant islands), a grass brim curling over the outline
      if (capOn) {
        emitCap(p);
        for (const F of FACES) if (!land[p + F.dx + F.dz * Wp]) emitBrim(p, F, rng);
      }
      yield;
    }
    const dp = rimDrop + CD[deepest];
    const tx = ox + (deepest % CW) * c;
    const tz = oz + Math.floor(deepest / CW) * c;
    tips.push({ x: tx, z: tz, y: baseY - dp, depth: dp });
    // a crystal cluster under the deepest point now and then
    if (crystals && crystalK > 0 && dp > 6) {
      const rng = rngOf(deepestCell + 977);
      if (rng.chance(Math.min(1, 0.5 * crystalK))) {
        const i = (deepestCell % Wp) - 1;
        const j = Math.floor(deepestCell / Wp) - 1;
        emitCrystals(i, j, tx, baseY - dp - 0.2, tz, [0, -1, 0], rng.range(0.9, 1.6) * Math.min(1.8, 0.6 + dp / 14), rng);
      }
    }
  }
  // the heightfield, now that every facet's mean normal is known
  for (let q = 0; q < tris.length; q++) {
    emitTri(tris[q]);
    if ((q & 2047) === 2047) yield;
  }

  /** A top surface of cell p at its top height (kind 'top'): a quad, darker near the rim. */
  function emitCap(p) {
    const i = (p % Wp) - 1;
    const j = Math.floor(p / Wp) - 1;
    const buf = bufFor('top', i, j);
    const y = topAt(p);
    const x0 = ox + i * c;
    const z0 = oz + j * c;
    const x1 = ox + (i + 1) * c;
    const z1 = oz + (j + 1) * c;
    const pts = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
    const ids = [];
    for (const [x, z] of pts) {
      // occlusion toward the rim: the distance of this corner to the void
      const qi = Math.round((x - ox) / c);
      const qj = Math.round((z - oz) / c);
      let open = 0;
      for (const [di, dj] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (!land[(qj + dj + 1) * Wp + qi + di + 1]) open++;
      const n1 = valueNoise2(x * 0.45, z * 0.45, seedA + 9);
      const k = (0.9 + 0.16 * n1) * (open ? 0.86 : 1);
      ids.push(buf.v(x, y, z, 0, 1, 0, x / topU[0], -z / topU[1], k * 1.02, k, k * 0.94));
    }
    buf.quad(ids[0], ids[1], ids[2], ids[3]);
  }

  /**
   * A ragged grass brim over the outline edge F of capped cell p (kind 'top'), 0.25-u segments, and
   * grass and moss hanging from it in teeth (the moss cards of the map, in the top's own material:
   * no extra draw call).
   */
  function emitBrim(p, F, rng) {
    const i = (p % Wp) - 1;
    const j = Math.floor(p / Wp) - 1;
    const buf = bufFor('top', i, j);
    const y = topAt(p) + 0.003;
    const x0 = ox + i * c;
    const z0 = oz + j * c;
    let lx, lz;
    switch (F.key) {
      case 'N': lx = x0 + c; lz = z0; break;
      case 'E': lx = x0 + c; lz = z0 + c; break;
      case 'S': lx = x0; lz = z0 + c; break;
      default: lx = x0; lz = z0; break;
    }
    const segs = Math.max(2, Math.round(c * 4));
    const nl = Math.hypot(0.55, 0.83);
    const nx = (F.nx * 0.55) / nl;
    const ny = 0.83 / nl;
    const nz = (F.nz * 0.55) / nl;
    const patch = valueNoise2((lx + F.rx * c * 0.5) * 0.9, (lz + F.rz * c * 0.5) * 0.9, seed + 606);
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * c;
      const a1 = ((s + 1) / segs) * c;
      const drop = rng.range(0.06, 0.2) * Math.min(1, 0.5 + c);
      const out = 0.04 + 0.04 * rng.next();
      const ax = lx + F.rx * a0, az = lz + F.rz * a0;
      const bx = lx + F.rx * a1, bz = lz + F.rz * a1;
      const k = 0.86 + 0.12 * rng.next();
      const ex = F.nx * out;
      const ez = F.nz * out;
      const t0 = buf.v(ax + ex, y - drop, az + ez, nx, ny, nz, (ax + ex) / topU[0], -(az + ez) / topU[1], k * 0.74, k * 0.78, k * 0.7);
      const t1 = buf.v(bx + ex, y - drop, bz + ez, nx, ny, nz, (bx + ex) / topU[0], -(bz + ez) / topU[1], k * 0.74, k * 0.78, k * 0.7);
      const t2 = buf.v(bx, y, bz, nx, ny, nz, bx / topU[0], -bz / topU[1], k, k, k * 0.95);
      const t3 = buf.v(ax, y, az, nx, ny, nz, ax / topU[0], -az / topU[1], k, k, k * 0.95);
      buf.quad(t0, t1, t2, t3);
      // a hanging tooth of grass and moss (in patches): a ragged triangle down the rim face
      if (moss && patch > 0.3 && rng.chance(0.62)) {
        const len = rng.range(0.18, 0.62) * Math.min(1.2, 0.55 + c) * (0.6 + patch);
        const mid = rng.range(0.3, 0.7);
        const tx = ax + (bx - ax) * mid + ex * 0.8;
        const tz = az + (bz - az) * mid + ez * 0.8;
        const ty = y - drop - len;
        const kd = k * 0.82;
        const u0 = buf.v(ax + ex, y - drop, az + ez, F.nx, 0, F.nz, (ax * F.rx + az * F.rz) / topU[0], (y - drop) / topU[1], kd * 0.62, kd * 0.72, kd * 0.5);
        const u1 = buf.v(bx + ex, y - drop, bz + ez, F.nx, 0, F.nz, (bx * F.rx + bz * F.rz) / topU[0], (y - drop) / topU[1], kd * 0.62, kd * 0.72, kd * 0.5);
        const u2 = buf.v(tx, ty, tz, F.nx, 0, F.nz, (tx * F.rx + tz * F.rz) / topU[0], ty / topU[1], kd * 0.44, kd * 0.55, kd * 0.4);
        orientTri(buf, u0, u1, u2, F.nx, 0, F.nz);
      }
    }
  }

  for (const b of buffers.values()) stats.triangles += b.triangles;
  return { buffers, tips, stats, depths };
}

/** Emit quad v0..v3 front-facing along (nx, ny, nz). */
function orientQuad(buf, v0, v1, v2, v3, nx, ny, nz) {
  const P = buf.pos;
  const ux = P[v1 * 3] - P[v0 * 3], uy = P[v1 * 3 + 1] - P[v0 * 3 + 1], uz = P[v1 * 3 + 2] - P[v0 * 3 + 2];
  const vx = P[v2 * 3] - P[v0 * 3], vy = P[v2 * 3 + 1] - P[v0 * 3 + 1], vz = P[v2 * 3 + 2] - P[v0 * 3 + 2];
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  if (cx * nx + cy * ny + cz * nz >= 0) buf.quad(v0, v1, v2, v3);
  else buf.quad(v0, v3, v2, v1);
}

/** Emit triangle a, b, c front-facing along (nx, ny, nz). */
function orientTri(buf, a, b, c, nx, ny, nz) {
  const P = buf.pos;
  const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
  const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  if (cx * nx + cy * ny + cz * nz >= 0) buf.tri(a, b, c);
  else buf.tri(a, c, b);
}

/**
 * The island core run to its end (see {@link islandUndersideSteps}).
 * @param {IslandSpec} spec
 * @returns {IslandOutput}
 */
export function buildIslandUnderside(spec) {
  return runSteps(islandUndersideSteps(spec));
}

/**
 * The map's island undersides (SKY_CITY.md §6.2): every land region of the TileMap hangs on a faceted
 * heightfield whose edge is exactly the TileMap's rim at `tileMap.baseY` (watertight with its rim
 * faces — their sub-columns, colours and normals along the seam). One mesh per material for the whole
 * map: the rock in the terrain's own `sky_rock` material (`tileMap._terrainMaterial`: the terrain
 * program, the shards continuing the rim's), the moss hanging from the grassy rims in the sky kit's
 * `moss`, the crystals in its glowing `crystal` (`emissives`: register them like a prop's). castShadow
 * false; box-culled on big levels. Defaults (§4.4): `underside.scale` 1.4, `max` 40, `moss` true,
 * `crystals` true.
 * @param {TileMap} tileMap
 * @param {LevelSky|null|undefined} sky `skyOf(level.environment)` (raw)
 * @param {{ textures: TextureLibrary, big?: boolean }} ctx
 * @returns {Generator<undefined, { object: THREE.Group, meshes: THREE.Mesh[],
 *   emissives: { material: THREE.Material, day: number, night: number }[],
 *   stats: IslandOutput['stats'] & { meshes: number }, dispose: () => void }>}
 */
export function* undersideSteps(tileMap, sky, { textures, big = false }) {
  const u = sky && typeof sky.underside === 'object' && sky.underside ? sky.underside : {};
  const scale = num(u.scale, 1.4, 0.1, 6);
  const max = num(u.max, 40, 1, 160);
  const userSeed = Number.isFinite(u.seed) ? Math.floor(u.seed) : 0;
  const seed = (tileMap.seed ^ Math.imul(userSeed + 0x51ed, 0x2c1b3c6d) ^ 0x1b873593) >>> 0;
  const rockName = 'sky_rock';
  const rockUnits = /** @type {[number, number]} */ (textures.meta(rockName).units);
  const mossUnits = textures.meta('sky_moss').units[0];
  const baseY = tileMap.baseY;
  // the TileMap's own colour of its rim faces at the base (TileMap._faceBand: tint × wall AO)
  const seam = (x, z, F, out) => {
    const t = tileMap._sideTint(x, baseY, z, baseY + 2, false);
    const t0 = t[0], t1 = t[1], t2 = t[2];
    const ao = tileMap._aoWall(x, baseY, z, F, baseY, true, null);
    out[0] = t0 * Math.pow(ao, 1.06);
    out[1] = t1 * ao;
    out[2] = t2 * Math.pow(ao, 0.92);
  };
  const out = yield* islandUndersideSteps({
    width: tileMap.width,
    depth: tileMap.depth,
    land: (i, j) => tileMap.tileAt(i, j) !== null,
    baseY,
    cell: 1,
    seed,
    scale,
    max,
    moss: u.moss !== false,
    crystals: u.crystals !== false,
    // (one mesh per material for the whole map: 3 draw calls. The undersides are seen far below
    // through the void, so every island's is in the frustum from almost anywhere: at Aurelis's
    // default views 32-cell chunks cost 10–43 calls, one mesh per island 8–23)
    chunk: Infinity,
    rockUnits,
    mossUnits,
    seam,
    // moss hangs from the lawns' rims (their top a grass texture), not from marble cornices
    rimTop: (i, j) => {
      const t = tileMap.tileAt(i, j);
      return t && !t.water && !t.stairs && GRASSY.test(t.type.top ?? '') ? t.h : null;
    },
  });
  const group = new THREE.Group();
  group.name = 'sky:undersides';
  const mats = skyMaterials(textures);
  const rock = tileMap._terrainMaterial(rockName);
  /** @type {THREE.Mesh[]} */
  const meshes = [];
  /** @type {THREE.BufferGeometry[]} */
  const geometries = [];
  const keys = [...out.buffers.keys()].sort();
  for (const key of keys) {
    const buf = out.buffers.get(key);
    if (!buf.idx.length) continue;
    const kind = key.split('@')[0];
    const material = kind === 'rock' ? rock : kind === 'moss' ? mats.moss : kind === 'crystal' ? mats.crystal : null;
    if (!material) continue;
    const geometry = bufferGeometry(buf);
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `underside:${key}`;
    mesh.castShadow = false;
    mesh.receiveShadow = kind !== 'crystal';
    mesh.matrixAutoUpdate = false;
    mesh.userData.kind = `underside:${kind}`;
    if (kind === 'moss') mesh.renderOrder = 1;
    group.add(mesh);
    meshes.push(mesh);
    yield;
  }
  group.updateMatrixWorld(true);
  if (big) {
    for (const m of meshes) {
      cullByBox(m, { pad: 0.5 });
      yield;
    }
  }
  const emissives = out.stats.crystals ? [glow(mats.crystal, 'crystal')] : [];
  return {
    object: group,
    meshes,
    emissives,
    stats: { ...out.stats, meshes: meshes.length },
    dispose: () => {
      for (const g of geometries) g.dispose();
      group.removeFromParent();
    },
  };
}
