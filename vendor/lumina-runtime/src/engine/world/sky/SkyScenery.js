import * as THREE from 'three';
import { RNG, hash2, hashString, fbm2, clamp, smoothstep } from '../../utils/math.js';
import {
  cloudSettings, cloudNoiseSteps, createSkyUniforms, createCloudSea, createBankMaterial, createWispMaterial,
  createDistantMaterial, skyNum, BANK_RENDER_ORDER, DISTANT_RENDER_ORDER, WISP_RENDER_ORDER,
} from './CloudSea.js';

/**
 * SkyScenery — the world around a sky level (docs/contracts/SKY_CITY.md §3, §4.4, §6.2): what a
 * floating city sees instead of a forest border and outer ground.
 *
 *  - the sea of clouds below (./CloudSea.js: one relief-marched, camera-following plane);
 *  - cumulus banks rising out of it (one merged mesh of noise-displaced puffs, one draw call): a
 *    collar round every island's tip where its rocky underside pierces the sea (or a cushion under
 *    a tip that hangs above it), mounds where the falls into the void land, mounds and low towers in
 *    the void between the islands and over the sea far out, collars round the distant islands' tips
 *    and the peaks' feet — they hide where rock meets the sea's plane and give the sea its volume —
 *    **great cumulus heaps high over the islands** (`heapPuffs`: crowns at `baseY` + 60 … 120, what
 *    the opened views see rising behind the city into the top of their frames, 15–35° above the
 *    horizon; at most `MAX_HEAPS`, fewer below the default cover): in slots on the flanks of the
 *    view north from the map's south edge (`HEAP_SLOTS`), each 80–200 u beyond the map's edge, a
 *    backdrop to the distant islands (an island nearer the city may stand against a heap's face) and
 *    the peaks (one beyond may stand in its back), shaded as one soft mass (every puff's normals
 *    lean toward the heap's outline, a light tuck, its shade lifted to a lavender-white — by day
 *    the open sky's periwinkle under white tops, over the sea's mauve: CloudSea.js) — and
 *    **cumulus towers at the islands' height** (`cumulusPuffs`: heaps of round heads, crowns at
 *    `baseY` + 10 … 40; `MAX_TOWERS` at the default cover, more or fewer with `clouds.cover`):
 *    40–210 u beyond the map's edge to the north and on the flanks, bigger farther out, clear of the
 *    heaps, the distant islands and peaks. Neither
 *    stands behind a cathedral as the views from the south see it (a wedge), nor as the level's
 *    opened views do (its `vista` objects pitched ≤ 25° and the title camera: a view north with the
 *    cathedral mid-frame keeps all of it on the sky, any other its spires' cluster) — derived from
 *    the level, no field of their own; a puff hidden inside its neighbours drops its triangles;
 *  - wisps (one instanced batch of soft billboards): at mid-height through the void, kept clear of
 *    the land and its undersides, and up to 14 at the islands' height and above (to `baseY` + 22)
 *    round the map's outer rims, to the north and on the flanks;
 *  - the distant world (one merged, flat-shaded, vertex-coloured mesh, one draw call): the floating
 *    islands of `sky.islands` (24 sides: an island with spires a white marble terrace out to a thin
 *    dark rim of olive cypress, its lip a white wall under a gold coping, a wild one an olive lawn; a
 *    jagged inverted cone of lavender-rose rock shards with spikes hanging round its tip — the
 *    shader's upright shard grain and a warm rim light on it —, white halls, slender shafted spires
 *    with a gold band, a broad gold collar and glinting gold needles, threads of waterfalls into the
 *    clouds) and the snowy peaks of `sky.peaks` rising out of the sea (24 sides, ridged), lit warm
 *    where the sun falls with a lavender shade and the clouds' rose bounce underneath, receding with
 *    distance into a lavender white (the painting's aerial perspective; by night the night's blue);
 *  - the islands' shadows on all the clouds (a mask of the map's land projected along the light).
 *
 * Four draw calls, four programs, no light, no shadow casting; everything is made while the world
 * builds (a step generator: it yields between slices), so the warm-up compiles it. Deterministic
 * (seeded by the level's name). Level data is untrusted: numbers are clamped, lists capped.
 *
 * @import { TileMap } from '../TileMap.js'
 * @import { TextureLibrary } from '../../pixel/Textures.js'
 * @import { LevelSky } from '../../level/types.js'
 */

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
/** At most this many distant islands / peaks (SKY_CITY.md §4.4). */
const MAX_ISLANDS = 32;
const MAX_PEAKS = 12;
/** Cumulus towers at the islands' height at the default cover (0.6; more or fewer with it). */
const MAX_TOWERS = 17;
/** Great cumulus heaps high over the islands at the default cover (fewer below it). */
const MAX_HEAPS = 6;
/**
 * Their slots: azimuths (degrees east of north) round the view north from the map's south edge, in
 * the order they are filled — the flanks first, then beside the cathedral's wedge, then the outer
 * edges of the views; each side in turn. The east slots stand nearer north than the west ones: the
 * morning sun is in the south-east, so a heap far east shows the city its shaded side (a flat
 * lavender wall at the views' right edge), one nearer north its sunlit face.
 */
const HEAP_SLOTS = [-32, 24, -19, 13, -46, 36];
/** The steps out (u) and, at each, the turns (degrees, outward first) a slot tries until a heap stands clear. */
const HEAP_STEPS = [0, 14, 28, 42, 56];
const HEAP_TURNS = [0, 4, -4, 8, -8, 12];

/**
 * What `skySurroundingSteps` returns: the group (World adds it under its root), the meshes, the
 * per-frame update (the sea's drift) and the dispose.
 * @typedef {{ object: THREE.Group, meshes: THREE.Mesh[], update: (dt: number, view?: object) => void,
 *   dispose: () => void, stats: Record<string, number> }} SkySurroundings
 */

// ---------------------------------------------------------------------------------------------
// The land of the map: islands, distances, the shadow mask
// ---------------------------------------------------------------------------------------------

/**
 * Two-pass chamfer distance (tiles, 1 / √2 steps) to the nearest tile that is not `inside`;
 * outside the map counts as such when `edgeIsOutside` (else as far away).
 * @param {number} W @param {number} D @param {Uint8Array} inside 1 = measure here
 * @param {boolean} edgeIsOutside
 */
function chamfer(W, D, inside, edgeIsOutside) {
  const INF = 1e9;
  const d = new Float32Array(W * D);
  for (let k = 0; k < W * D; k++) d[k] = inside[k] ? INF : 0;
  const edge = edgeIsOutside ? 0 : INF;
  const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= D ? edge : d[j * W + i]);
  const S = Math.SQRT2;
  for (let j = 0; j < D; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (d[k] === 0) continue;
      d[k] = Math.min(d[k], at(i - 1, j) + 1, at(i - 1, j - 1) + S, at(i, j - 1) + 1, at(i + 1, j - 1) + S);
    }
  }
  for (let j = D - 1; j >= 0; j--) {
    for (let i = W - 1; i >= 0; i--) {
      const k = j * W + i;
      if (d[k] === 0) continue;
      d[k] = Math.min(d[k], at(i + 1, j) + 1, at(i + 1, j + 1) + S, at(i, j + 1) + 1, at(i - 1, j + 1) + S);
    }
  }
  return d;
}

/**
 * @typedef {{ n: number, cx: number, cz: number, topY: number, maxDist: number, tipX: number,
 *   tipZ: number, minX: number, maxX: number, minZ: number, maxZ: number }} LandIsland
 */

/**
 * The map's land: which tiles are land, each land tile's distance to the void (`inner`), each void
 * tile's distance to land (`outer`), and the islands (4-connected land) with their size, centre,
 * height and the tile farthest from their rim (where an underside is deepest).
 * @param {TileMap} tileMap
 */
function analyseLand(tileMap) {
  const W = tileMap.width;
  const D = tileMap.depth;
  const land = new Uint8Array(W * D);
  const voids = new Uint8Array(W * D);
  const top = new Float32Array(W * D);
  for (let j = 0; j < D; j++) {
    for (let i = 0; i < W; i++) {
      const t = tileMap.tileAt(i, j);
      const k = j * W + i;
      if (t) {
        land[k] = 1;
        top[k] = t.h;
      } else voids[k] = 1;
    }
  }
  const inner = chamfer(W, D, land, true);
  const outer = chamfer(W, D, voids, false);
  /** @type {LandIsland[]} */
  const islands = [];
  const comp = new Int32Array(W * D).fill(-1);
  const queue = new Int32Array(W * D);
  for (let k0 = 0; k0 < W * D; k0++) {
    if (!land[k0] || comp[k0] >= 0) continue;
    const id = islands.length;
    let head = 0;
    let tail = 0;
    queue[tail++] = k0;
    comp[k0] = id;
    const isl = { n: 0, cx: 0, cz: 0, topY: 0, maxDist: 0, tipX: 0, tipZ: 0, minX: W, maxX: 0, minZ: D, maxZ: 0 };
    let best = -1;
    while (head < tail) {
      const k = queue[head++];
      const i = k % W;
      const j = (k - i) / W;
      isl.n++;
      isl.cx += i + 0.5;
      isl.cz += j + 0.5;
      isl.topY += top[k];
      isl.minX = Math.min(isl.minX, i);
      isl.maxX = Math.max(isl.maxX, i + 1);
      isl.minZ = Math.min(isl.minZ, j);
      isl.maxZ = Math.max(isl.maxZ, j + 1);
      if (inner[k] > best) {
        best = inner[k];
        isl.tipX = i + 0.5;
        isl.tipZ = j + 0.5;
      }
      if (i > 0 && land[k - 1] && comp[k - 1] < 0) { comp[k - 1] = id; queue[tail++] = k - 1; }
      if (i < W - 1 && land[k + 1] && comp[k + 1] < 0) { comp[k + 1] = id; queue[tail++] = k + 1; }
      if (j > 0 && land[k - W] && comp[k - W] < 0) { comp[k - W] = id; queue[tail++] = k - W; }
      if (j < D - 1 && land[k + W] && comp[k + W] < 0) { comp[k + W] = id; queue[tail++] = k + W; }
    }
    isl.cx /= isl.n;
    isl.cz /= isl.n;
    isl.topY /= isl.n;
    isl.maxDist = best;
    islands.push(isl);
  }
  /** Distance (tiles) from world (x, z) to the nearest land; off the map: to the map's land plus the way in. */
  const toLand = (x, z) => {
    const cx = clamp(x, 0.5, W - 0.5);
    const cz = clamp(z, 0.5, D - 0.5);
    const v = outer[Math.floor(cz) * W + Math.floor(cx)];
    return Math.min(v, 1e6) + Math.hypot(x - cx, z - cz);
  };
  return { W, D, land, inner, outer, islands, toLand };
}

/** ./Islands.js's soft cap of a depth at `m` (tanh above 0.75 m). */
function softCap(v, m) {
  const k = 0.75 * m;
  if (v <= k) return v;
  const r = m - k;
  return k + r * Math.tanh((v - k) / r);
}

/**
 * Where an island's underside is deepest and how wide it is where it crosses the sea — the mean
 * shape of ./Islands.js's inverted cone (its depth at a distance r from the rim of a region whose
 * farthest point is R inward: the rim drop, `scale` per unit inward, the central drop of 0.35 R
 * that sharpens the tip, soft-capped at `max`; without its lobes, pendants and spikes, so the collar
 * of cloud round it is made generous).
 * @param {LandIsland} isl @param {number} baseY @param {number} seaY
 * @param {{ scale: number, max: number }} u
 */
function undersideTip(isl, baseY, seaY, u) {
  const R = Math.max(0.5, isl.maxDist - 0.5);
  const depthAt = (r) => {
    const s = smoothstep(0.42, 1, r / R);
    return softCap(1.6 + u.scale * Math.max(0, r - 0.5) + 0.35 * R * s * s, u.max);
  };
  const deepest = depthAt(R);
  const need = baseY - seaY;
  let rSea = 0;
  if (deepest > need) {
    // the distance inward where the cone crosses the sea (bisection: depth grows with r)
    let lo = 0;
    let hi = R;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      if (depthAt(mid) > need) hi = mid;
      else lo = mid;
    }
    rSea = R - hi;
  }
  return { x: isl.tipX, z: isl.tipZ, y: baseY - deepest, rSea };
}

/**
 * The islands' shadow mask: the map's land (with a margin of void), blurred into a soft penumbra;
 * one R8 texel per tile. The shaders project a point along the light onto the mask's height.
 * @param {ReturnType<typeof analyseLand>} land
 */
function shadowMask(land) {
  const P = 6;
  const w = land.W + 2 * P;
  const d = land.D + 2 * P;
  let a = new Float32Array(w * d);
  for (let j = 0; j < land.D; j++) {
    for (let i = 0; i < land.W; i++) if (land.land[j * land.W + i]) a[(j + P) * w + i + P] = 1;
  }
  // a box blur (radius 2), twice per axis: a soft, tent-like penumbra
  let b = new Float32Array(w * d);
  const R = 2;
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < d; j++) {
      for (let i = 0; i < w; i++) {
        let s = 0;
        for (let o = -R; o <= R; o++) s += a[j * w + clamp(i + o, 0, w - 1)];
        b[j * w + i] = s / (2 * R + 1);
      }
    }
    for (let j = 0; j < d; j++) {
      for (let i = 0; i < w; i++) {
        let s = 0;
        for (let o = -R; o <= R; o++) s += b[clamp(j + o, 0, d - 1) * w + i];
        a[j * w + i] = s / (2 * R + 1);
      }
    }
  }
  const data = new Uint8Array(w * d);
  for (let k = 0; k < w * d; k++) data[k] = Math.round(clamp(a[k] * 1.2, 0, 1) * 255);
  a = null;
  b = null;
  const tex = new THREE.DataTexture(data, w, d, THREE.RedFormat, THREE.UnsignedByteType);
  tex.name = 'luminati:sky-island-shadow';
  tex.unpackAlignment = 1;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return { tex, rect: /** @type {[number, number, number, number]} */ ([-P, -P, 1 / w, 1 / d]) };
}

// ---------------------------------------------------------------------------------------------
// Cumulus banks
// ---------------------------------------------------------------------------------------------

/**
 * A puff of a bank: an ellipsoid round (x, y, z) of radius r (× `ax` across, × `ay` up: 1.14 / 0.84 by
 * default, a cumulus head sitting on its base), its underside flattened by `sq` (0.32), drawn at the
 * icosphere detail `d` (else by the bank's `fine` and its size).
 * @typedef {{ x: number, y: number, z: number, r: number, d?: number, ax?: number, ay?: number, sq?: number }} Puff
 */
/**
 * A bank of puffs: their highest point `top`, `fine` (big puffs at detail 2), and for a great heap
 * its `form` — the heap's axis (x, z) on the sea, its radius R and height H: every puff's normals
 * lean toward the heap's own outline (a half-ellipsoid), so it shades as one soft mass with lumps,
 * not a pile of balls, and its occlusion carries + 2 (the shader lifts its shade) — and `tuck`, how
 * much a puff darkens where it tucks against a neighbour (0.3 by default).
 * @typedef {{ puffs: Puff[], top: number, fine: boolean, form?: { x: number, z: number, R: number, H: number },
 *   tuck?: number }} Bank
 */

/** @type {Map<number, { pos: Float32Array, idx: Uint16Array }>} */
const ICOSPHERES = new Map();

/**
 * A unit icosphere (indexed, counter-clockwise from outside), `detail` subdivisions.
 * @param {number} detail
 */
function icosphere(detail) {
  const hit = ICOSPHERES.get(detail);
  if (hit) return hit;
  const t = (1 + Math.sqrt(5)) / 2;
  /** @type {number[][]} */
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(([x, y, z]) => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  });
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6],
    [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < detail; s++) {
    const cache = new Map();
    const mid = (a, b) => {
      const key = a < b ? a * 65536 + b : b * 65536 + a;
      let m = cache.get(key);
      if (m === undefined) {
        const x = v[a][0] + v[b][0];
        const y = v[a][1] + v[b][1];
        const z = v[a][2] + v[b][2];
        const l = Math.hypot(x, y, z);
        m = v.length;
        v.push([x / l, y / l, z / l]);
        cache.set(key, m);
      }
      return m;
    };
    const g = [];
    for (const [a, b, c] of f) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      g.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    f = g;
  }
  const out = { pos: new Float32Array(v.flat()), idx: new Uint16Array(f.flat()) };
  ICOSPHERES.set(detail, out);
  return out;
}

/** Banks' geometry: puffs pushed into one set of arrays (position, normal, baked occlusion, index). */
class BankGeometry {
  /** @param {number} seaY */
  constructor(seaY) {
    this.seaY = seaY;
    /** @type {number[]} */
    this.pos = [];
    /** @type {number[]} */
    this.nrm = [];
    /** @type {number[]} */
    this.ao = [];
    /** @type {number[]} */
    this.idx = [];
    this.puffs = 0;
  }

  /**
   * Add a bank's puffs, a step generator (it yields every 12 puffs: a tower's are many and big).
   * @param {Bank} bank
   * @returns {Generator<undefined, void>}
   */
  *addSteps(bank) {
    const { puffs, top, fine, form } = bank;
    const seaY = this.seaY;
    const span = Math.max(2.5, top - seaY + 1.2);
    const tuckK = bank.tuck ?? 0.3;
    // (a heap's normals: this much of the outline's)
    const formK = form ? 0.58 : 0;
    let since = 0;
    for (const p of puffs) {
      // (a puff entirely under the sea's plane is never seen)
      if (p.y + p.r * 0.9 < seaY) continue;
      if (++since % 12 === 0) yield;
      // (the neighbours that can tuck or bury one of its vertices: within its lumps' reach + 1.63 of
      // theirs — the tuck's reach, farther than the burial's)
      const reach = p.r * Math.max(p.ax ?? 1.14, p.ay ?? 0.84) * 1.2;
      const near = puffs.filter((q) => q !== p && Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < reach + 1.63 * q.r);
      const ico = icosphere(p.d ?? (fine && p.r >= 2.2 ? 2 : 1));
      const nv = ico.pos.length / 3;
      const base = this.pos.length / 3;
      const P = new Float32Array(nv * 3);
      const sx = p.r * (p.ax ?? 1.14);
      const sy = p.r * (p.ay ?? 0.84);
      const sq = p.sq ?? 0.32;
      // (the lumps' size follows a big puff's: a few heads on each, never finer than its facets)
      const nf = Math.min(0.5, 2.2 / p.r);
      for (let v = 0; v < nv; v++) {
        const ux = ico.pos[v * 3];
        const uy = ico.pos[v * 3 + 1];
        const uz = ico.pos[v * 3 + 2];
        const wx = p.x + ux * sx;
        const wy = p.y + uy * sy;
        const wz = p.z + uz * sx;
        // lumpy: displaced along the normal by world-space noise (cauliflower)
        const n = fbm2(wx * nf + wy * nf * 0.58, wz * nf - wy * nf * 0.66, { octaves: 3, seed: 71 }) * 2 - 1;
        const k = 1 + 0.2 * n;
        // a flatter, fuller underside (cumulus sit on their bases)
        const squash = uy < 0 ? 1 - sq * Math.min(1, -uy / 0.6) : 1;
        P[v * 3] = p.x + (wx - p.x) * k;
        P[v * 3 + 1] = p.y + (wy - p.y) * squash * k;
        P[v * 3 + 2] = p.z + (wz - p.z) * k;
      }
      // smooth normals of the displaced puff
      const N = new Float32Array(nv * 3);
      const idx = ico.idx;
      for (let f = 0; f < idx.length; f += 3) {
        const a = idx[f] * 3;
        const b = idx[f + 1] * 3;
        const c = idx[f + 2] * 3;
        const e1x = P[b] - P[a];
        const e1y = P[b + 1] - P[a + 1];
        const e1z = P[b + 2] - P[a + 2];
        const e2x = P[c] - P[a];
        const e2y = P[c + 1] - P[a + 1];
        const e2z = P[c + 2] - P[a + 2];
        const nx = e1y * e2z - e1z * e2y;
        const ny = e1z * e2x - e1x * e2z;
        const nz = e1x * e2y - e1y * e2x;
        for (const o of [a, b, c]) {
          N[o] += nx;
          N[o + 1] += ny;
          N[o + 2] += nz;
        }
      }
      // (a vertex inside another puff of the bank — within 0.78 of its radii, so inside its lumps and
      // its flattened underside too — is never seen: a triangle of three such is dropped)
      const buried = new Uint8Array(nv);
      for (let v = 0; v < nv; v++) {
        const x = P[v * 3];
        const y = P[v * 3 + 1];
        const z = P[v * 3 + 2];
        const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1;
        let nx = N[v * 3] / l;
        let ny = N[v * 3 + 1] / l;
        let nz = N[v * 3 + 2] / l;
        if (form) {
          // the heap's outline's normal at this point (a half-ellipsoid on the sea), blended in
          const fx = (x - form.x) / (form.R * form.R);
          const fy = (y - seaY) / (form.H * form.H);
          const fz = (z - form.z) / (form.R * form.R);
          const fl = Math.hypot(fx, fy, fz) || 1;
          nx = nx * (1 - formK) + (fx / fl) * formK;
          ny = ny * (1 - formK) + (fy / fl) * formK;
          nz = nz * (1 - formK) + (fz / fl) * formK;
          const bl = Math.hypot(nx, ny, nz) || 1;
          nx /= bl;
          ny /= bl;
          nz /= bl;
        }
        // occlusion: low in the bank, facing down, tucked against a neighbouring puff
        const hf = clamp((y - (seaY - 1)) / span, 0, 1);
        let ao = (0.52 + 0.48 * Math.pow(hf, 0.7)) * (0.8 + 0.2 * (ny * 0.5 + 0.5));
        let tuck = 0;
        for (const q of near) {
          const dx = x - q.x;
          const dy = y - q.y;
          const dz = z - q.z;
          const dd = Math.hypot(dx, dy * 1.3, dz) / (q.r * 1.12);
          if (dd < 1.45) tuck = Math.max(tuck, smoothstep(1.45, 0.95, dd));
          if (!buried[v]) {
            const qx = q.r * (q.ax ?? 1.14);
            const ex = dx / qx;
            const ey = dy / (q.r * (q.ay ?? 0.84) * (dy < 0 ? 1 - (q.sq ?? 0.32) : 1));
            const ez = dz / qx;
            if (ex * ex + ey * ey + ez * ez < 0.78 * 0.78) buried[v] = 1;
          }
        }
        ao *= 1 - tuckK * tuck;
        this.pos.push(x, y, z);
        this.nrm.push(nx, ny, nz);
        // (a heap's: + 2, its shade lifted in the shader — CloudSea.js createBankMaterial)
        this.ao.push(form ? ao + 2 : ao);
      }
      for (let f = 0; f < idx.length; f += 3) {
        const a = idx[f];
        const b = idx[f + 1];
        const c = idx[f + 2];
        // (a triangle wholly under the sea's plane is never seen, nor one buried in a neighbour)
        if (P[a * 3 + 1] < seaY && P[b * 3 + 1] < seaY && P[c * 3 + 1] < seaY) continue;
        if (buried[a] && buried[b] && buried[c]) continue;
        this.idx.push(base + a, base + b, base + c);
      }
      this.puffs++;
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('aAO', new THREE.Float32BufferAttribute(this.ao, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/**
 * A wide cumulus mound: a big central puff, a ring of medium ones, a few smaller heads on top.
 * @param {RNG} rng @param {number} cx @param {number} cz @param {number} R its radius
 * @param {number} top its highest point (world y) @param {number} seaY
 * @returns {Puff[]}
 */
function moundPuffs(rng, cx, cz, R, top, seaY) {
  const h = Math.max(1, top - seaY);
  /** @type {Puff[]} */
  const out = [{ x: cx, z: cz, y: seaY + h * 0.3, r: R * 0.52 }];
  const n = 4 + Math.round(R / 1.5);
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU + rng.range(-0.3, 0.3);
    const d = R * rng.range(0.42, 0.86);
    const r = R * rng.range(0.24, 0.38);
    out.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, y: seaY + r * rng.range(-0.15, 0.3) + h * 0.22 * (1 - d / R), r });
  }
  const heads = 1 + rng.int(0, 2);
  for (let i = 0; i < heads; i++) {
    const a = rng.range(0, TAU);
    const d = R * rng.range(0, 0.3);
    const r = R * rng.range(0.22, 0.32);
    out.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, y: top - r * 0.7, r });
  }
  return out;
}

/**
 * A billowing cumulus that rises above the sea: a mound at its foot, then a lumpy column — at every
 * level a few heads round a slightly leaning axis, each level overlapping the one below (the next
 * starts 0.7 of a head's radius higher, a head's half height is 0.84 of it), narrowing to a crown.
 * @param {RNG} rng @param {number} cx @param {number} cz @param {number} R @param {number} top
 * @param {number} seaY
 */
function towerPuffs(rng, cx, cz, R, top, seaY) {
  const out = moundPuffs(rng, cx, cz, R, seaY + R * 0.55, seaY);
  const lx = rng.range(-0.12, 0.12);
  const lz = rng.range(-0.12, 0.12);
  let y = seaY + R * 0.45;
  let r = R * rng.range(0.5, 0.58);
  for (let level = 0; level < 12 && y + r * 0.5 < top; level++) {
    const ox = cx + lx * (y - seaY);
    const oz = cz + lz * (y - seaY);
    const n = 3 + rng.int(0, 2);
    const a0 = rng.range(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + rng.range(-0.4, 0.4);
      const d = r * rng.range(0.3, 0.62);
      out.push({ x: ox + Math.cos(a) * d, z: oz + Math.sin(a) * d, y: y + r * rng.range(-0.15, 0.2), r: r * rng.range(0.78, 1.04) });
    }
    y += r * 0.7;
    r *= rng.range(0.84, 0.93);
  }
  // the crown: a few heads on top
  const ox = cx + lx * (top - seaY);
  const oz = cz + lz * (top - seaY);
  const heads = 2 + rng.int(0, 1);
  for (let i = 0; i < heads; i++) {
    const a = rng.range(0, TAU);
    out.push({ x: ox + Math.cos(a) * r * 0.35, z: oz + Math.sin(a) * r * 0.35, y: top - r * 0.6, r: r * rng.range(0.8, 1.0) });
  }
  return out;
}

/**
 * A cumulus tower rising out of the sea to the islands' height and above (the painting's white
 * towers behind the spires): a heap whose outline (`env`, its radius by height) is fullest low
 * down, swells and narrows once on the way up and rounds into the crown; big round heads bulge out
 * of it all over (smaller toward the top), a few hidden ones fill its core, a mound spreads its foot
 * on the sea, a cluster of heads makes the crown at `top`. Its heads are round (not a sea mound's
 * flat-bottomed ones) and drawn finer (`d` 2: round silhouettes 40–200 u away); the core's and the
 * small heads of a tower far out coarser.
 * @param {RNG} rng @param {number} cx @param {number} cz @param {number} R the heap's radius at its foot
 * @param {number} top the crown (world y) @param {number} seaY @param {boolean} far
 * @returns {Puff[]}
 */
function cumulusPuffs(rng, cx, cz, R, top, seaY, far) {
  const det = (r) => (r >= (far ? 5 : 2.6) ? 2 : 1);
  const H = top - seaY;
  const lx = rng.range(-0.06, 0.06);
  const lz = rng.range(-0.06, 0.06);
  const bulge = rng.range(0.08, 0.24);
  const phase = rng.range(0, 1.2);
  const env = (t) => R * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.2))) * (1 + bulge * Math.sin(t * 5.2 + phase));
  /** @type {Puff[]} */
  const out = [];
  // the foot: a mound of heads on the sea (half under it, in the far fade: coarse)
  for (const p of moundPuffs(rng, cx, cz, R * 1.05, seaY + R * 0.45, seaY)) out.push({ ...p, d: 1 });
  // the core: big heads up the axis (mostly hidden: coarse)
  for (let t = 0.1; t < 0.86; t += 0.15) {
    out.push({ x: cx + lx * t * H, z: cz + lz * t * H, y: seaY + t * H, r: env(t) * 0.8, d: 1, ax: 1, ay: 0.96, sq: 0.05 });
  }
  // the shell: round heads bulging out of the outline all round, big low down, smaller up top
  const n = Math.round(10 + H / 6);
  for (let i = 0; i < n; i++) {
    const t = 0.06 + 0.86 * Math.pow((i + rng.next()) / n, 0.85);
    const a = rng.range(0, TAU);
    const e = env(t);
    const pr = Math.max(2.2, R * (0.42 - 0.2 * t) * rng.range(0.72, 1.15));
    const off = Math.max(0, e - pr * 0.62);
    out.push({ x: cx + lx * t * H + Math.cos(a) * off, z: cz + lz * t * H + Math.sin(a) * off, y: seaY + t * H + pr * rng.range(-0.2, 0.2), r: pr, d: det(pr), ax: 1.03, ay: 0.93, sq: 0.12 });
  }
  // the crown: a cluster of heads round the top, one highest
  const rTop = R * rng.range(0.28, 0.36);
  const ox = cx + lx * H;
  const oz = cz + lz * H;
  const heads = 3 + rng.int(0, 2);
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < heads; i++) {
    const a = a0 + (i / heads) * TAU + rng.range(-0.4, 0.4);
    const hr = rTop * rng.range(0.85, 1.12);
    const off = i === 0 ? 0 : rTop * rng.range(0.6, 1.0);
    out.push({ x: ox + Math.cos(a) * off, z: oz + Math.sin(a) * off, y: top - hr * (i === 0 ? 0.85 : rng.range(1.1, 1.6)), r: hr, d: 2, ax: 1.04, ay: 0.92, sq: 0.15 });
  }
  return out;
}

/**
 * The outline of a cumulus heap: its radius (× R) at a share t (0 the sea … 1 the crown) of its
 * height — full low down, rounding over into the crown.
 * @param {number} t
 */
const heapEnv = (t) => Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, Math.max(0, t)), 2.4)));

/**
 * A great cumulus heap high over the islands (the painting's clouds that tower behind the city into
 * the top of the frame): a mound on the sea, big hidden heads up its core, a shell of round heads
 * over its outline — only on the side the city sees (`face`: the direction toward the map, radians;
 * the far side is never in view) — smaller toward the top, and a cauliflower crown of big heads with
 * lobes of their own. The heads that make its silhouette are drawn finest (`d` 2, the crown's
 * highest 3: round 150–300 u away).
 * @param {RNG} rng @param {number} cx @param {number} cz @param {number} R its radius at the foot
 * @param {number} top the crown (world y) @param {number} seaY @param {number} face
 * @returns {Puff[]}
 */
function heapPuffs(rng, cx, cz, R, top, seaY, face) {
  const H = top - seaY;
  const lx = rng.range(-0.05, 0.05);
  const lz = rng.range(-0.05, 0.05);
  const bulge = rng.range(0.06, 0.16);
  const phase = rng.range(0, TAU);
  const env = (t) => R * heapEnv(t) * (1 + bulge * Math.sin(t * 6.3 + phase));
  const ax = (t) => cx + lx * t * H;
  const az = (t) => cz + lz * t * H;
  /** @type {Puff[]} */
  const out = [];
  // the foot: a mound of heads on the sea (mostly under it, in the far haze: coarse)
  for (const p of moundPuffs(rng, cx, cz, R, seaY + R * 0.4, seaY)) out.push({ ...p, d: 1 });
  // the core: big heads up the axis, hidden by the shell (coarse)
  for (let t = 0.08; t < 0.84; t += 0.12) {
    out.push({ x: ax(t), z: az(t), y: seaY + t * H, r: env(t) * 0.84, d: 1, ax: 1, ay: 0.96, sq: 0.05 });
  }
  // the shell: round heads over the outline on the city's side (± 115° round `face`), as many as
  // cover it — big low down (coarse there: low in the haze, behind the islands), smaller up top
  const rows = Math.max(4, Math.round(H / (R * 0.5)));
  for (let k = 0; k < rows; k++) {
    const t = 0.06 + 0.82 * ((k + rng.range(0.25, 0.75)) / rows);
    const e = env(t);
    const pr = Math.max(3, R * (0.48 - 0.2 * t) * rng.range(0.88, 1.1));
    const n = Math.max(3, Math.round((e * 4.0) / (pr * 1.3)));
    const a0 = rng.range(-0.3, 0.3);
    for (let i = 0; i < n; i++) {
      const a = face + a0 + ((i + 0.5) / n - 0.5) * 4.0 + rng.range(-0.12, 0.12);
      const r = pr * rng.range(0.85, 1.12);
      const off = Math.max(0, e - r * 0.6);
      out.push({ x: ax(t) + Math.cos(a) * off, z: az(t) + Math.sin(a) * off, y: seaY + t * H + r * rng.range(-0.2, 0.2), r, d: t > 0.26 && r >= 3.6 ? 2 : 1, ax: 1.03, ay: 0.93, sq: 0.12 });
    }
  }
  // the crown: a cluster of big heads round the top (the highest at it), each with a few lobes on
  // its upper half (the cauliflower)
  const rTop = R * rng.range(0.3, 0.36);
  const ox = ax(1);
  const oz = az(1);
  const heads = 4 + rng.int(0, 2);
  const a0 = face + rng.range(-0.5, 0.5);
  for (let i = 0; i < heads; i++) {
    const a = i === 0 ? a0 : a0 + ((i - 0.5) / (heads - 1) - 0.5) * 3.4 + rng.range(-0.25, 0.25);
    const hr = rTop * (i === 0 ? rng.range(1.0, 1.12) : rng.range(0.78, 1.0));
    const off = i === 0 ? 0 : rTop * rng.range(0.75, 1.1);
    const hx = ox + Math.cos(a) * off;
    const hz = oz + Math.sin(a) * off;
    const hy = top - hr * (i === 0 ? 0.86 : rng.range(1.15, 1.7));
    out.push({ x: hx, z: hz, y: hy, r: hr, d: i < 2 ? 3 : 2, ax: 1.04, ay: 0.92, sq: 0.15 });
    const lobes = 2 + rng.int(0, 1);
    for (let j = 0; j < lobes; j++) {
      const b = face + rng.range(-1.6, 1.6);
      const lr = hr * rng.range(0.38, 0.5);
      const el = rng.range(0.25, 0.75);
      out.push({ x: hx + Math.cos(b) * hr * 0.8 * Math.cos(el), z: hz + Math.sin(b) * hr * 0.8 * Math.cos(el), y: hy + hr * 0.75 * Math.sin(el), r: lr, d: lr >= 5 ? 2 : 1, ax: 1.04, ay: 0.92, sq: 0.15 });
    }
  }
  return out;
}

/**
 * A collar of cloud round something that pierces the sea (an island's tip, a peak's foot): puffs
 * on a ring between radii R0 and R1, a few smaller ones outside.
 * @param {RNG} rng @param {number} cx @param {number} cz @param {number} R0 @param {number} R1
 * @param {number} top @param {number} seaY
 */
function collarPuffs(rng, cx, cz, R0, R1, top, seaY) {
  const w = Math.max(1.5, R1 - R0);
  const n = clamp(Math.round((TAU * (R0 + R1) * 0.5) / (w * 0.85 + 1.2)), 5, 24);
  /** @type {Puff[]} */
  const out = [];
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU + rng.range(-0.18, 0.18);
    const d = R0 + w * rng.range(0.25, 0.7);
    const r = w * rng.range(0.42, 0.62) + 0.6;
    out.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, y: seaY + r * rng.range(-0.05, 0.4) + (top - seaY) * rng.range(0, 0.45), r });
  }
  const outer = Math.round(n * 0.4);
  for (let i = 0; i < outer; i++) {
    const a = rng.range(0, TAU);
    const d = R1 + w * rng.range(0.1, 0.6);
    const r = w * rng.range(0.28, 0.45) + 0.5;
    out.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, y: seaY + r * rng.range(-0.2, 0.2), r });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// The distant world: a triangle soup with flat normals, colours and effect flags
// ---------------------------------------------------------------------------------------------

/** @typedef {[number, number, number]} V3 */

class Soup {
  constructor() {
    /** @type {number[]} */
    this.p = [];
    /** @type {number[]} */
    this.n = [];
    /** @type {number[]} */
    this.c = [];
    /** @type {number[]} */
    this.f = [];
  }

  /**
   * One triangle, turned to face `want` (a direction its normal should lean toward), one colour.
   * @param {V3} a @param {V3} b @param {V3} c @param {THREE.Color} col @param {V3} want
   * @param {number} [fall] @param {number} [glint]
   */
  tri(a, b, c, col, want, fall = 0, glint = 0) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    if (nx * want[0] + ny * want[1] + nz * want[2] < 0) {
      [b, c] = [c, b];
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l;
    ny /= l;
    nz /= l;
    for (const v of [a, b, c]) {
      this.p.push(v[0], v[1], v[2]);
      this.n.push(nx, ny, nz);
      this.c.push(col.r, col.g, col.b);
      this.f.push(fall, glint);
    }
  }

  /** A quad a-b-c-d (in order round its edge). */
  quad(a, b, c, d, col, want, fall = 0, glint = 0) {
    this.tri(a, b, c, col, want, fall, glint);
    this.tri(a, c, d, col, want, fall, glint);
  }

  get triangles() {
    return this.p.length / 9;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.f, 2));
    g.computeBoundingSphere();
    return g;
  }
}

const srgb = (hex) => new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);
const COL = {
  // (a wild island's lawn: the painting's olive-khaki, never lime; the cypress — the dark rim of a
  // terrace — a near-black olive)
  grass: [srgb('#86804e'), srgb('#7c7648'), srgb('#6c6640'), srgb('#5c5638')],
  cypress: [srgb('#2a2612'), srgb('#332e16')],
  // the far islands' rock: lavender-rose grey shards, the near rock's hue (the shader leans their
  // shade lavender and the air of distance takes them toward a lavender white: the painting's far
  // islands, ≈ (195, 190, 193))
  rock: [srgb('#cdc5cb'), srgb('#bdb5bb'), srgb('#ada5ab'), srgb('#9d959b'), srgb('#8d858b'), srgb('#7c747a')],
  marble: srgb('#f0ece6'),
  marbleShade: srgb('#dad3ca'),
  paving: srgb('#e7e1d9'),
  gold: srgb('#f4d27a'),
  roof: srgb('#9fb0c8'),
  tree: [srgb('#3f6a34'), srgb('#4f7a3a')],
  water: srgb('#eef4ff'),
  // (the peaks' snow a warm white in the sun, their rock a lavender grey: the painting's far
  // mountains, a lavender white ≈ (218, 214, 223))
  snow: [srgb('#faf6f4'), srgb('#eeeaee')],
  peakRock: [srgb('#9a9cb0'), srgb('#8a8ca2'), srgb('#7a7c94')],
};
const UP = /** @type {V3} */ ([0, 1, 0]);
const DOWN = /** @type {V3} */ ([0, -1, 0]);

/**
 * A floating island far off (24 sides): with spires, a white marble terrace out to a thin dark rim
 * of cypress (slender dark cypresses along it), its lip a white wall under a gold coping; without, a
 * domed muted lawn over a rock lip and clumps of dark trees; a jagged inverted cone of warm rock
 * shards (rock-flagged faces) down to a point with spikes hanging round it, white halls, slender
 * shafted spires with gold collars and needles (they glint), threads of waterfalls from the rim down
 * into the clouds.
 * @param {Soup} soup @param {{ x: number, y: number, z: number, r: number, seed: number, spires: number }} s
 * @param {number} seaY
 */
function distantIsland(soup, s, seaY) {
  const rng = new RNG((s.seed * 7919 + 104729) >>> 0);
  const { x, y, z, r } = s;
  const K = 24;
  const a0 = rng.range(0, TAU);
  // the rim's radii, jittered and smoothed (an organic outline)
  const raw = Array.from({ length: K }, () => r * rng.range(0.8, 1.12));
  const rad = raw.map((v, k) => (raw[(k + K - 1) % K] + 2 * v + raw[(k + 1) % K]) / 4);
  const ang = (k) => a0 + (k / K) * TAU;
  /** @returns {V3} */
  const P = (k, rr, yy) => [x + Math.cos(ang(k)) * rr, yy, z + Math.sin(ang(k)) * rr];
  const out = (k) => /** @type {V3} */ ([Math.cos(ang(k + 0.5)), 0, Math.sin(ang(k + 0.5))]);
  const n = clamp(Math.round(s.spires), 0, 12);
  // the top: an island with spires a white marble terrace (paving and marble in sectors) out to a
  // thin dark rim of cypress, a wild one a muted lawn, gently raised in the middle
  const centre = /** @type {V3} */ ([x + rng.range(-0.1, 0.1) * r, y + r * (n ? 0.05 : 0.1), z + rng.range(-0.1, 0.1) * r]);
  const midY = y + r * (n ? 0.03 : 0.055);
  const heart = n ? 0.88 : 0.55;
  // (the top's height at a distance d from its middle)
  const surf = (d) => (n
    ? (d < heart * r ? centre[1] - (centre[1] - midY) * (d / (heart * r)) : midY - (midY - y) * clamp((d - heart * r) / ((1 - heart) * r), 0, 1))
    : y + r * 0.1 * Math.max(0, 1 - d / r));
  for (let k = 0; k < K; k++) {
    const k1 = (k + 1) % K;
    const m0 = /** @type {V3} */ ([centre[0] + (P(k, rad[k], y)[0] - centre[0]) * heart, midY, centre[2] + (P(k, rad[k], y)[2] - centre[2]) * heart]);
    const m1 = /** @type {V3} */ ([centre[0] + (P(k + 1, rad[k1], y)[0] - centre[0]) * heart, midY, centre[2] + (P(k + 1, rad[k1], y)[2] - centre[2]) * heart]);
    soup.tri(centre, m0, m1, n ? (k % 3 ? COL.paving : COL.marble) : COL.grass[k % 2], UP);
    soup.quad(m0, P(k, rad[k], y), P(k + 1, rad[k1], y), m1, n ? COL.cypress[k % 2] : COL.grass[2 + (k % 2)], UP);
  }
  // the lip: a terrace's white wall under a gold coping (a wild island's: the rock)
  const lip = y - r * 0.1;
  const coping = y - r * 0.028;
  for (let k = 0; k < K; k++) {
    const k1 = (k + 1) % K;
    if (n) {
      soup.quad(P(k, rad[k], y), P(k + 1, rad[k1], y), P(k + 1, rad[k1] * 0.99, coping), P(k, rad[k] * 0.99, coping), COL.gold, out(k));
      soup.quad(P(k, rad[k] * 0.99, coping), P(k + 1, rad[k1] * 0.99, coping), P(k + 1, rad[k1] * 0.97, lip), P(k, rad[k] * 0.97, lip), k % 2 ? COL.marble : COL.marbleShade, out(k));
    } else {
      soup.quad(P(k, rad[k], y), P(k + 1, rad[k1], y), P(k + 1, rad[k1] * 0.97, lip), P(k, rad[k] * 0.97, lip), COL.rock[1], out(k), -1);
    }
  }
  // the underside: a jagged inverted cone of upright shards down to a point — as deep as the island
  // stands above the sea allows (a low island hangs a wider, shallower cone whose tip just dips into
  // the clouds, so its taper shows instead of a flat-sided puck). A narrow ring under the lip, then
  // rings whose every corner is jittered in and out and up and down; each sector keeps its tone all
  // the way down (upright shards of warm rock, not stacked plates), a little darker as it narrows;
  // every rock face carries the rock flag (aFx.x −1: the shader's shard noise and warm rim light)
  const M = 8;
  const room = Math.max(r * 0.6, (lip - seaY) * 1.25);
  const depth = Math.min(r * rng.range(1.4, 1.8), room);
  const shard = Array.from({ length: K }, (_, k) => hash2(k, 5, s.seed + 11));
  const tone = (k, m) => COL.rock[clamp(Math.floor(shard[k] * 3.2 + m * 0.42 + hash2(k, m, s.seed + 13) * 0.8), 0, COL.rock.length - 1)];
  const mossY = lip - Math.min(depth * 0.07, r * 0.12);
  let prevY = Array.from({ length: K }, () => lip);
  let prevR = rad.map((v) => v * 0.97);
  /** @type {{ k: number, rr: number, yy: number }[]} */
  const rings = [];
  for (let m = 1; m <= M; m++) {
    const f = m / M;
    const yy = m === 1 ? mossY : lip - depth * Math.pow(f, 1.05);
    if (m === M) {
      const tip = /** @type {V3} */ ([x + rng.range(-0.12, 0.12) * r, lip - depth * rng.range(1.06, 1.2), z + rng.range(-0.12, 0.12) * r]);
      for (let k = 0; k < K; k++) soup.tri(P(k, prevR[k], prevY[k]), P(k + 1, prevR[(k + 1) % K], prevY[(k + 1) % K]), tip, tone(k, m), out(k), -1);
      break;
    }
    const rr = m === 1
      ? prevR.map((v, k) => v * (0.93 + 0.05 * hash2(k, m, s.seed + 3)))
      : rad.map((v, k) => v * Math.pow(1 - f, 0.78) * (0.8 + 0.32 * hash2(k, m, s.seed)));
    const ys = Array.from({ length: K }, (_, k) => yy + (m === 1 ? 0 : (hash2(k, m, s.seed + 7) - 0.5) * depth * 0.12));
    for (let k = 0; k < K; k++) {
      const k1 = (k + 1) % K;
      soup.quad(P(k, prevR[k], prevY[k]), P(k + 1, prevR[k1], prevY[k1]), P(k + 1, rr[k1], ys[k1]), P(k, rr[k], ys[k]), tone(k, m === 1 ? 2 : m), out(k), -1);
      if (m >= 2 && m <= M - 2) rings.push({ k, rr: rr[k], yy: ys[k] });
    }
    prevY = ys;
    prevR = rr;
  }
  // long spikes hanging round the tip (the island's rock breaks off in shards)
  const spikes = clamp(Math.round(9 + r * 0.5), 9, 22);
  for (let i = 0; i < spikes && rings.length; i++) {
    const l = rings[rng.int(0, rings.length - 1)];
    const a = ang(l.k + rng.range(0, 1));
    const d = l.rr * rng.range(0.5, 0.9);
    const len = depth * rng.range(0.28, 0.75) * (1 - (lip - l.yy) / (depth * 1.7));
    spike(soup, x + Math.cos(a) * d, l.yy + 0.3, z + Math.sin(a) * d, r * rng.range(0.05, 0.11), Math.max(1, len), tone(l.k, 3 + (i % 3)), a);
  }
  if (n) {
    // a terrace: slender dark cypresses along its rim (the painting's dark fringe on the white tops)
    for (let k = 0; k < K; k++) {
      if (hash2(k, 9, s.seed + 17) < 0.42) continue;
      const a = ang(k + rng.range(0.2, 0.8));
      const d = rad[k] * rng.range(0.9, 0.95);
      cone(soup, x + Math.cos(a) * d, surf(d) - 0.02 * r, z + Math.sin(a) * d, r * rng.range(0.022, 0.032), r * rng.range(0.09, 0.16), 5, COL.cypress[k % 2], COL.cypress[k % 2], 0, 0);
    }
  } else {
    // a wild island: clumps of dark trees toward the rim
    const clumps = 4 + rng.int(0, 1);
    for (let c = 0; c < clumps; c++) {
      const k = rng.int(0, K - 1);
      const d0 = rad[k] * rng.range(0.66, 0.86);
      const trees = 2 + rng.int(0, 3);
      for (let i = 0; i < trees; i++) {
        const a = ang(k) + rng.range(-0.2, 0.2);
        const d = d0 + rng.range(-0.08, 0.08) * r;
        cone(soup, x + Math.cos(a) * d, surf(d) - 0.02 * r, z + Math.sin(a) * d, r * rng.range(0.035, 0.06), r * rng.range(0.16, 0.3), 5, COL.cypress[(c + i) % 2], COL.cypress[(c + i) % 2], 0, 0);
      }
    }
  }
  // white halls on the terrace, round the spires
  const halls = n ? 2 + rng.int(0, Math.min(4, Math.floor(n / 2))) : 0;
  for (let i = 0; i < halls; i++) {
    const a = rng.range(0, TAU);
    const d = r * rng.range(0.18, 0.48);
    const hx = centre[0] + Math.cos(a) * d;
    const hz = centre[2] + Math.sin(a) * d;
    const hy = surf(d) - 0.04;
    box(soup, hx, hy, hz, r * rng.range(0.1, 0.18), r * rng.range(0.08, 0.15), r * rng.range(0.08, 0.14), COL.marble, i % 2 ? COL.gold : COL.marbleShade);
  }
  // the spires: white shafts, a gold band, gold-tipped needles — the first, tallest, at the centre
  // over a hall, the others round it, taller toward the middle
  for (let i = 0; i < n; i++) {
    const first = i === 0;
    const a = rng.range(0, TAU);
    const d = first ? 0 : r * rng.range(0.14, 0.52);
    const sx = centre[0] + Math.cos(a) * d;
    const sz = centre[2] + Math.sin(a) * d;
    const sy = surf(d) - 0.05;
    const h = r * (first ? rng.range(1.6, 2.1) : rng.range(0.6, 1.35) * (1.15 - d / r));
    const w = r * (first ? 0.06 : rng.range(0.03, 0.048));
    if (first) box(soup, sx, sy, sz, r * 0.3, r * 0.2, r * 0.24, COL.marble, COL.marbleShade);
    shaftSpire(soup, sx, sy, sz, w, h);
  }
  // threads of falling water from the rim on the side the camera sees (+Z), into the clouds
  const falls = rng.next() < 0.85 ? 1 + rng.int(0, 1) : 0;
  for (let i = 0; i < falls; i++) {
    const t = rng.range(0.15, 0.85) * Math.PI; // +Z half
    const k = Math.round(((t - a0) / TAU) * K + K * 4) % K;
    const rr = rad[k] * 0.99;
    const fx = x + Math.cos(t) * rr;
    const fz = z + Math.sin(t) * rr;
    // a thread from the lip, arcing out and widening a little as it falls, into the clouds (wide
    // enough to read as a fall from far off)
    const w = Math.max(1.5, r * rng.range(0.06, 0.1));
    const tx = -Math.sin(t) * w * 0.5;
    const tz = Math.cos(t) * w * 0.5;
    const bottom = Math.min(seaY - 2, lip - depth);
    const o = /** @type {V3} */ ([Math.cos(t), 0, Math.sin(t)]);
    const top = y - 0.02 * r;
    // the lip, the end of the arc (a fifth of the way down) and the foot: y, out, spread
    /** @type {V3[]} */
    const rows = [[top, r * 0.02, 1], [top + (bottom - top) * 0.2, r * 0.1, 1.3], [bottom, r * 0.14, 2.6]];
    /** @param {V3} row @param {number} side @returns {V3} */
    const at = ([yy, out, sp], side) => [fx + tx * sp * side + o[0] * out, yy, fz + tz * sp * side + o[2] * out];
    for (let k = 0; k < rows.length - 1; k++) {
      const a = at(rows[k], -1);
      const b = at(rows[k], 1);
      const c = at(rows[k + 1], 1);
      const d = at(rows[k + 1], -1);
      soup.quad(a, b, c, d, COL.water, o, 1, 0);
      soup.quad(a, d, c, b, COL.water, /** @type {V3} */ ([-o[0], 0, -o[2]]), 1, 0);
    }
  }
}

/**
 * A cone (n sides) from radius w at y up to an apex h above it; from `tipFrom` of its height up in
 * `tipCol` (a gold finial, glinting when `glint`).
 * @param {Soup} soup @param {number} x @param {number} y @param {number} z @param {number} w @param {number} h
 * @param {number} n @param {THREE.Color} col @param {THREE.Color} tipCol @param {number} tipFrom 0..1
 * @param {number} glint
 */
function cone(soup, x, y, z, w, h, n, col, tipCol, tipFrom, glint) {
  const ring = (rr, yy) => Array.from({ length: n }, (_, k) => /** @type {V3} */ ([x + Math.cos((k / n) * TAU) * rr, yy, z + Math.sin((k / n) * TAU) * rr]));
  const apex = /** @type {V3} */ ([x, y + h, z]);
  const outward = (k) => /** @type {V3} */ ([Math.cos(((k + 0.5) / n) * TAU), 0.3, Math.sin(((k + 0.5) / n) * TAU)]);
  if (tipFrom > 0) {
    const r0 = ring(w, y);
    const r1 = ring(w * (1 - tipFrom) + 0.0001, y + h * tipFrom);
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n;
      soup.quad(r0[k], r0[k1], r1[k1], r1[k], col, outward(k));
      soup.tri(r1[k], r1[k1], apex, tipCol, outward(k), 0, glint);
    }
  } else {
    const r0 = ring(w, y);
    for (let k = 0; k < n; k++) soup.tri(r0[k], r0[(k + 1) % n], apex, col, outward(k));
  }
}

/**
 * A frustum (n sides) from radius r0 at y0 to r1 at y1, one colour, facing out.
 * @param {Soup} soup @param {number} x @param {number} z @param {number} y0 @param {number} r0
 * @param {number} y1 @param {number} r1 @param {number} n @param {THREE.Color} col @param {number} [glint]
 */
function frustum(soup, x, z, y0, r0, y1, r1, n, col, glint = 0) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    const b = ((k + 1) / n) * TAU;
    const m = ((k + 0.5) / n) * TAU;
    soup.quad(
      [x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0], [x + Math.cos(b) * r0, y0, z + Math.sin(b) * r0],
      [x + Math.cos(b) * r1, y1, z + Math.sin(b) * r1], [x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1],
      col, [Math.cos(m), 0.2, Math.sin(m)], 0, glint,
    );
  }
}

/**
 * A flat ring (n sides) between radii r0 and r1 at height y, facing `dir` (1 up, −1 down).
 * @param {Soup} soup @param {number} x @param {number} y @param {number} z @param {number} r0
 * @param {number} r1 @param {number} n @param {THREE.Color} col @param {number} dir
 */
function annulus(soup, x, y, z, r0, r1, n, col, dir) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    const b = ((k + 1) / n) * TAU;
    soup.quad([x + Math.cos(a) * r0, y, z + Math.sin(a) * r0], [x + Math.cos(b) * r0, y, z + Math.sin(b) * r0],
      [x + Math.cos(b) * r1, y, z + Math.sin(b) * r1], [x + Math.cos(a) * r1, y, z + Math.sin(a) * r1], col, [0, dir, 0]);
  }
}

/**
 * A slender spire far off: a white shaft (h × 0.58, tapering a little) with a gold band a third of
 * the way up, a broad gold collar (closed above and below), a needle gold over its upper 70 % (it
 * glints) — gold enough to read 150–300 u away.
 * @param {Soup} soup @param {number} x @param {number} y @param {number} z @param {number} w the shaft's radius
 * @param {number} h its height
 */
function shaftSpire(soup, x, y, z, w, h) {
  const yb = y + h * 0.3;
  const y1 = y + h * 0.58;
  const y2 = y1 + h * 0.055;
  frustum(soup, x, z, y, w, yb, w * 0.93, 6, COL.marble);
  frustum(soup, x, z, yb, w * 1.08, yb + h * 0.03, w * 1.04, 6, COL.gold);
  frustum(soup, x, z, yb + h * 0.03, w * 0.92, y1, w * 0.86, 6, COL.marble);
  annulus(soup, x, y1, z, w * 0.86, w * 1.45, 6, COL.gold, -1);
  frustum(soup, x, z, y1, w * 1.45, y2, w * 1.18, 6, COL.gold);
  annulus(soup, x, y2, z, w * 0.9, w * 1.18, 6, COL.gold, 1);
  cone(soup, x, y2, z, w * 0.9, h * 0.365, 6, COL.marble, COL.gold, 0.3, 1);
}

/**
 * A spike of rock hanging under an island: an inverted five-sided pyramid from radius w at y down to
 * a point `len` below, leaning out toward `a` (radians); rock-flagged.
 * @param {Soup} soup @param {number} x @param {number} y @param {number} z @param {number} w
 * @param {number} len @param {THREE.Color} col @param {number} a
 */
function spike(soup, x, y, z, w, len, col, a) {
  const n = 5;
  const tip = /** @type {V3} */ ([x + Math.cos(a) * len * 0.12, y - len, z + Math.sin(a) * len * 0.12]);
  for (let k = 0; k < n; k++) {
    const p = ((k + 0.3) / n) * TAU;
    const q = ((k + 1.3) / n) * TAU;
    const m = ((k + 0.8) / n) * TAU;
    soup.tri([x + Math.cos(p) * w, y, z + Math.sin(p) * w], [x + Math.cos(q) * w, y, z + Math.sin(q) * w], tip, col,
      [Math.cos(m), -0.15, Math.sin(m)], -1);
  }
}

/**
 * A box (a hall) with a low pyramid roof.
 * @param {Soup} soup @param {number} x @param {number} y @param {number} z
 * @param {number} w @param {number} h @param {number} d @param {THREE.Color} col @param {THREE.Color} roof
 */
function box(soup, x, y, z, w, h, d, col, roof) {
  const X0 = x - w / 2;
  const X1 = x + w / 2;
  const Z0 = z - d / 2;
  const Z1 = z + d / 2;
  const Y1 = y + h;
  /** @type {V3[]} */
  const c = [[X0, y, Z0], [X1, y, Z0], [X1, y, Z1], [X0, y, Z1], [X0, Y1, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [X0, Y1, Z1]];
  soup.quad(c[3], c[2], c[6], c[7], col, [0, 0, 1]);
  soup.quad(c[1], c[0], c[4], c[5], COL.marbleShade, [0, 0, -1]);
  soup.quad(c[2], c[1], c[5], c[6], col, [1, 0, 0]);
  soup.quad(c[0], c[3], c[7], c[4], COL.marbleShade, [-1, 0, 0]);
  const apex = /** @type {V3} */ ([x, Y1 + h * 0.45, z]);
  soup.tri(c[7], c[6], apex, roof, [0, 1, 1]);
  soup.tri(c[6], c[5], apex, roof, [1, 1, 0]);
  soup.tri(c[5], c[4], apex, roof, [0, 1, -1]);
  soup.tri(c[4], c[7], apex, roof, [-1, 1, 0]);
}

/**
 * A snowy peak rising out of the clouds: a ridged cone (ridges and gullies round it) from under the
 * sea's plane to its summit, snow above a ragged snow line (lower on the ridges), blue-grey rock
 * below; flat-shaded facets.
 * @param {Soup} soup @param {{ x: number, z: number, h: number, r: number, seed: number }} s
 * @param {number} seaY
 */
function peak(soup, s, seaY) {
  const rng = new RNG((s.seed * 6271 + 31337) >>> 0);
  const { x, z, h, r } = s;
  const base = Math.min(seaY - 10, h - r);
  // (24 sides: twelve ridges and gullies — a raised peak fills a good part of an opened view)
  const K = 24;
  const M = 10;
  const a0 = rng.range(0, TAU);
  const ridge = Array.from({ length: K }, (_, k) => (k % 2 === 0 ? rng.range(0.95, 1.12) : rng.range(0.62, 0.8)));
  const snowLine = h - (h - Math.max(seaY, base)) * rng.range(0.38, 0.52);
  const ax = x + rng.range(-0.08, 0.08) * r;
  const az = z + rng.range(-0.08, 0.08) * r;
  /** @type {V3[][]} */
  const rings = [];
  for (let m = 0; m < M; m++) {
    const f = m / M;
    const yy = base + (h - base) * f;
    const rr = r * Math.pow(1 - f, 1.25);
    // the axis leans toward the summit's offset as it rises
    const cx = x + (ax - x) * f;
    const cz = z + (az - z) * f;
    rings.push(Array.from({ length: K }, (_, k) => {
      const a = a0 + (k / K) * TAU + (hash2(k, m, s.seed) - 0.5) * 0.12;
      const jr = rr * ridge[k] * (0.9 + 0.2 * hash2(k, m, s.seed + 9));
      return /** @type {V3} */ ([cx + Math.cos(a) * jr, yy + (hash2(k, m, s.seed + 5) - 0.5) * (h - base) * 0.03, cz + Math.sin(a) * jr]);
    }));
  }
  const apex = /** @type {V3} */ ([ax, h, az]);
  const faceCol = (pts, k) => {
    const cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
    const onRidge = k % 2 === 0;
    const line = snowLine + (onRidge ? -0.06 : 0.05) * (h - base) + (hash2(k, Math.round(cy), s.seed + 3) - 0.5) * (h - base) * 0.08;
    if (cy > line) return COL.snow[onRidge ? 0 : 1];
    return COL.peakRock[onRidge ? 0 : cy > line - (h - base) * 0.12 ? 1 : 2];
  };
  for (let m = 0; m < M; m++) {
    const lo = rings[m];
    const hi = m + 1 < M ? rings[m + 1] : null;
    for (let k = 0; k < K; k++) {
      const k1 = (k + 1) % K;
      const out = /** @type {V3} */ ([Math.cos(a0 + ((k + 0.5) / K) * TAU), 0.35, Math.sin(a0 + ((k + 0.5) / K) * TAU)]);
      if (hi) {
        const t1 = [lo[k], lo[k1], hi[k1]];
        const t2 = [lo[k], hi[k1], hi[k]];
        soup.tri(t1[0], t1[1], t1[2], faceCol(t1, k), out);
        soup.tri(t2[0], t2[1], t2[2], faceCol(t2, k), out);
      } else {
        const t = [lo[k], lo[k1], apex];
        soup.tri(t[0], t[1], t[2], faceCol(t, k), out);
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The step generator
// ---------------------------------------------------------------------------------------------

/**
 * The sky surroundings of a sky level (SKY_CITY.md §6.2): the cloud sea, the cumulus banks, the
 * wisps, the distant islands and peaks. A step generator (src/engine/utils/steps.js): it yields
 * between slices and returns the result; World adds `object` under its root, calls `update` every
 * frame and `dispose` with the world.
 * @param {{ textures?: TextureLibrary, tileMap: TileMap, sky: LevelSky|null, big?: boolean, level?: any }} ctx
 *   sky: `skyOf(level.environment)` (raw: the defaults are applied here)
 * @returns {Generator<undefined, SkySurroundings>}
 */
export function* skySurroundingSteps({ tileMap, sky, level }) {
  const settings = cloudSettings(sky);
  const seaY = settings.y;
  const baseY = tileMap.baseY;
  const W = tileMap.width;
  const D = tileMap.depth;
  const seed = (hashString(typeof level?.name === 'string' ? level.name : 'sky') ^ 0x5a17c10d) >>> 0;
  const group = new THREE.Group();
  group.name = 'SkySurroundings';

  const noise = yield* cloudNoiseSteps();
  const land = analyseLand(tileMap);
  yield;
  const mask = shadowMask(land);
  yield;
  const uniforms = createSkyUniforms({ settings, noise, mask: mask.tex, maskRect: mask.rect, maskY: baseY + 1.5 });

  // ---- the sea
  const sea = createCloudSea(uniforms, { speed: settings.speed });
  group.add(sea.mesh);

  // ---- banks
  const underside = {
    scale: skyNum(sky?.underside?.scale, 1.4, 0.2, 6),
    max: skyNum(sky?.underside?.max, 40, 2, 120),
  };
  /** @type {Bank[]} */
  const banks = [];
  const rng = new RNG(seed);
  // a collar round every island's tip that reaches the sea, a cushion under one that hangs above it
  for (const isl of land.islands) {
    if (isl.n < 4) continue;
    const tip = undersideTip(isl, baseY, seaY, underside);
    const size = Math.sqrt(isl.n / Math.PI);
    if (tip.y < seaY + 1.5) {
      const R0 = Math.max(1.2, tip.rSea * 0.75);
      const R1 = R0 + clamp(2.5 + size * 0.22, 3, 9);
      banks.push({ puffs: collarPuffs(rng, tip.x, tip.z, R0, R1, seaY + clamp(1.5 + size * 0.12, 2, 6), seaY), top: seaY + 6, fine: true });
    } else if (tip.y < seaY + 24) {
      const R = clamp(size * 0.45, 3, 8);
      banks.push({ puffs: moundPuffs(rng, tip.x, tip.z, R, seaY + clamp(R * 0.5, 2, 4.5), seaY), top: seaY + 4.5, fine: true });
    }
  }
  // where the falls into the void land: a mound of spray-cloud at the foot
  const objects = Array.isArray(level?.objects) ? level.objects : [];
  const FACING = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
  for (const o of objects) {
    if (!o || o.type !== 'waterfall' || !Number.isFinite(o.drop) || !Number.isFinite(o.x) || !Number.isFinite(o.z)) continue;
    const dir = typeof o.facing === 'string' && Object.hasOwn(FACING, o.facing) ? FACING[o.facing] : FACING.S;
    const foot = tileMap.getHeight(o.x - dir[0], o.z - dir[1]) - o.drop;
    if (foot > seaY + 10) continue;
    const R = clamp((Number.isFinite(o.width) ? o.width : 2) * 1.4 + 2, 3, 7);
    banks.push({ puffs: moundPuffs(rng, o.x + dir[0] * 1.5, o.z + dir[1] * 1.5, R, seaY + R * 0.5, seaY), top: seaY + R * 0.5, fine: true });
  }
  yield;
  // in the void between the islands (well clear of the land and its undersides)
  for (let gz = 7; gz < D; gz += 14) {
    for (let gx = 7; gx < W; gx += 14) {
      const x = gx + rng.range(-5, 5);
      const z = gz + rng.range(-5, 5);
      const clear = land.toLand(x, z);
      if (clear < 8 || !rng.chance(0.6)) continue;
      const R = clamp(rng.range(3.5, 7) * Math.min(1.4, clear / 10), 3, 8);
      if (rng.chance(0.22)) banks.push({ puffs: towerPuffs(rng, x, z, R, seaY + rng.range(7, 11), seaY), top: seaY + 11, fine: true });
      else banks.push({ puffs: moundPuffs(rng, x, z, R, seaY + R * rng.range(0.35, 0.7), seaY), top: seaY + R * 0.7, fine: true });
    }
  }
  // the distant islands and the peaks (data), their collars of cloud
  const distantIslands = (Array.isArray(sky?.islands) ? sky.islands : []).slice(0, MAX_ISLANDS).map((s, i) => (s && typeof s === 'object' ? {
    x: skyNum(s.x, NaN, -400, 528), z: skyNum(s.z, NaN, -400, 528), y: skyNum(s.y, NaN, -120, 120), r: skyNum(s.r, NaN, 1, 80),
    seed: skyNum(s.seed, i + 1, -1e9, 1e9), spires: skyNum(s.spires, 3, 0, 12),
  } : null)).filter((s) => s && [s.x, s.z, s.y, s.r].every(Number.isFinite));
  const peaks = (Array.isArray(sky?.peaks) ? sky.peaks : []).slice(0, MAX_PEAKS).map((s, i) => (s && typeof s === 'object' ? {
    x: skyNum(s.x, NaN, -400, 528), z: skyNum(s.z, NaN, -400, 528), h: skyNum(s.h, NaN, -100, 200), r: skyNum(s.r, NaN, 2, 200),
    seed: skyNum(s.seed, i + 1, -1e9, 1e9),
  } : null)).filter((s) => s && [s.x, s.z, s.h, s.r].every(Number.isFinite));
  for (const s of distantIslands) {
    // (the cone of distantIsland: about 1.55 r deep, less for an island low over the sea)
    const lip = s.y - s.r * 0.1;
    const depth = Math.min(s.r * 1.55, Math.max(s.r * 0.6, (lip - seaY) * 1.25));
    const tipY = lip - depth;
    if (tipY < seaY + 1) {
      const R0 = s.r * clamp((seaY - tipY) / depth, 0.15, 0.9) * 0.6 + 0.8;
      banks.push({ puffs: collarPuffs(rng, s.x, s.z, R0, R0 + clamp(s.r * 0.5, 3, 10), seaY + clamp(s.r * 0.25, 2, 7), seaY), top: seaY + 7, fine: false });
    } else if (tipY < seaY + 30) {
      const R = clamp(s.r * 0.6, 3, 10);
      banks.push({ puffs: moundPuffs(rng, s.x, s.z, R, seaY + R * 0.45, seaY), top: seaY + R * 0.45, fine: false });
    }
  }
  for (const s of peaks) {
    if (s.h < seaY) continue;
    const base = Math.min(seaY - 10, s.h - s.r);
    const f = clamp((seaY - base) / Math.max(1, s.h - base), 0, 0.95);
    const R0 = s.r * Math.pow(1 - f, 1.25) * 0.85;
    banks.push({ puffs: collarPuffs(rng, s.x, s.z, R0, R0 + clamp(s.r * 0.35, 4, 14), seaY + clamp(s.r * 0.12, 2.5, 9), seaY), top: seaY + 9, fine: false });
  }
  // over the sea far out (most to the north, where the camera looks), clear of the map and of the
  // distant islands and peaks
  const avoid = [...distantIslands.map((s) => ({ x: s.x, z: s.z, r: s.r * 1.3 + 6 })), ...peaks.map((s) => ({ x: s.x, z: s.z, r: s.r + 8 }))];
  const CELL = 30;
  for (let gz = -250; gz < D + 160; gz += CELL) {
    for (let gx = -250; gx < W + 250; gx += CELL) {
      const x = gx + rng.range(0, CELL);
      const z = gz + rng.range(0, CELL);
      const out = Math.max(-x, x - W, -z, z - D);
      if (out < 10) continue;
      if (avoid.some((a) => Math.hypot(x - a.x, z - a.z) < a.r)) continue;
      const north = z < D * 0.5;
      const p = (north ? 0.36 : 0.2) * (1 - smoothstep(170, 260, out) * 0.6);
      if (!rng.chance(p)) continue;
      const R = rng.range(4.5, 11);
      if (rng.chance(0.2)) banks.push({ puffs: towerPuffs(rng, x, z, R, seaY + rng.range(8, 15), seaY), top: seaY + 15, fine: out < 60 });
      else banks.push({ puffs: moundPuffs(rng, x, z, R, seaY + R * rng.range(0.3, 0.6), seaY), top: seaY + R * 0.6, fine: out < 60 });
    }
  }
  yield;
  // the cumulus over the islands — great heaps, then towers at the islands' height — never stand
  // right behind a cathedral as the opened views see it (its white body keeps the blue sky behind it)
  const keepClear = objects.filter((o) => o && o.type === 'cathedral' && Number.isFinite(o.x) && Number.isFinite(o.z))
    .map((o) => ({ x: o.x, z: o.z, w: skyNum(o.opts?.width, 22, 4, 80) }));
  // (the wedge a cathedral covers as the views south of it see it — the front from straight south
  // and close, rays spreading 0.2 a unit; the viaduct and the court from the south-west, 0.28 to the
  // east —, widening with the distance behind it: does a cloud at (x, z) of half-width hw enter it?)
  const inWedge = (x, z, hw) => keepClear.some((k) => {
    const dz = k.z - z;
    return dz > 0 && x + hw > k.x - k.w / 2 - 2 - dz * 0.2 && x - hw < k.x + k.w / 2 + 2 + dz * 0.28;
  });
  // (and the opened views' cameras — the level's `vista` objects pitched ≤ 25°, the ones that see
  // the sky, from their boxes' centres, and a title camera with its own framing: does a cloud at
  // (x, z) of half-width hw stand behind a cathedral as one of them sees it, the cathedral in its
  // frame and the cloud short of the far fade into the horizon? A view north (within 20°) with the
  // cathedral in the middle of its frame (within 15°) keeps the whole cathedral on the sky; any other
  // only its spires' cluster, behind which no crown may rise — a cloud's body may lie behind its
  // lower walls, as in the painting)
  /** @type {{ x: number, z: number, dir: number, half: number }[]} */
  const views = [];
  const bearing = (dx, dz) => Math.atan2(dx, -dz);
  const turn = (a) => Math.abs(((a + Math.PI * 3) % TAU) - Math.PI);
  const viewAt = (cx, cz, pitch, dist, yaw, fov) => {
    const d = dist * Math.cos(pitch * DEG);
    const x = cx + Math.sin(yaw * DEG) * d;
    const z = cz + Math.cos(yaw * DEG) * d;
    views.push({ x, z, dir: bearing(cx - x, cz - z), half: Math.atan(Math.tan((fov / 2) * DEG) * 16 / 9) });
  };
  for (const o of objects) {
    if (!o || o.type !== 'vista' || ![o.minX, o.maxX, o.minZ, o.maxZ].every(Number.isFinite)) continue;
    const pitch = skyNum(o.pitch, 32, 8, 80);
    if (pitch <= 25) viewAt((o.minX + o.maxX) / 2, (o.minZ + o.maxZ) / 2, pitch, skyNum(o.distance, 40, 8, 90), skyNum(o.yaw, 0, -60, 60), skyNum(o.fov, 28, 16, 70));
  }
  const tc = level?.environment?.titleCamera;
  if (tc && typeof tc === 'object' && Number.isFinite(tc.x) && Number.isFinite(tc.z) && Number.isFinite(tc.pitch) && tc.pitch <= 25) {
    viewAt(tc.x, tc.z, tc.pitch, skyNum(tc.distance, 40, 8, 120), skyNum(tc.yaw, 0, -60, 60), skyNum(tc.fov, 28, 16, 70));
  }
  const behindCathedral = (x, z, hw) => views.some((c) => keepClear.some((k) => {
    const dk = Math.hypot(k.x - c.x, k.z - c.z);
    const dh = Math.hypot(x - c.x, z - c.z);
    if (dh <= dk || dh > 350) return false;
    const bk = bearing(k.x - c.x, k.z - c.z);
    const off = turn(bk - c.dir);
    if (off > c.half) return false;
    const main = turn(c.dir) <= 20 * DEG && off <= 15 * DEG;
    return turn(bearing(x - c.x, z - c.z) - bk) < Math.atan((main ? k.w * 0.5 + 3 : k.w * 0.3) / Math.max(1, dk)) + Math.atan((main ? hw : hw * 0.45) / dh);
  }));

  // great cumulus heaps high over the islands — crowns at baseY + 60 … 120, what the opened views see
  // rising behind the city into the top of their frames: in slots on the flanks of the view north
  // from the map's south edge (the eye; HEAP_SLOTS), each 80–200 u beyond the map's edge, a slot
  // tried at steps out and turns (HEAP_STEPS, HEAP_TURNS) until its heap stands clear of the wedge
  // behind a cathedral and of the heaps before it, a backdrop to the distant islands and the peaks:
  // an island nearer the eye may stand against its face (its front half out of the cloud), any other
  // clear of it; a peak beyond it may stand in its back (its summit out of the cloud), any other
  // clear of its slopes (the feet in the sea's mist aside) — all height by height
  const firstHeap = banks.length;
  /** @type {{ x: number, z: number, R: number, top: number }[]} */
  const heaps = [];
  const grng = new RNG(seed ^ 0x7f4a7c15);
  const maxHeaps = Math.round(MAX_HEAPS * clamp(settings.cover / 0.6, 0, 1));
  const eyeX = W / 2;
  const eyeZ = D * 1.05;
  const outOf = (x, z) => Math.max(-x, x - W, -z, z - D);
  const fromEye = (x, z) => Math.hypot(x - eyeX, z - eyeZ);
  for (const slot of HEAP_SLOTS) {
    if (heaps.length >= maxHeaps) break;
    const top = baseY + 60 + 60 * Math.pow(grng.next(), 0.8);
    const H = top - seaY;
    const R = H * grng.range(0.21, 0.27);
    // its radius at world height y (0 above the crown)
    const at = (y) => (y > top ? 0 : R * heapEnv((y - seaY) / H) * 1.12);
    const side = Math.sign(slot);
    // (the nearest distance along the slot's ray that is far enough beyond the map's edge)
    const minOut = Math.max(80, R + 24);
    let d0 = 120;
    while (d0 < 420 && outOf(eyeX + Math.sin(slot * DEG) * d0, eyeZ - Math.cos(slot * DEG) * d0) < minOut) d0 += 6;
    let placed = false;
    for (const step of HEAP_STEPS) {
      for (const tw of HEAP_TURNS) {
        const a = (slot + side * tw) * DEG;
        const x = eyeX + Math.sin(a) * (d0 + step);
        const z = eyeZ - Math.cos(a) * (d0 + step);
        const out = outOf(x, z);
        if (out < minOut || out > 200) continue;
        if (inWedge(x, z, R) || behindCathedral(x, z, R)) continue;
        if (heaps.some((h) => Math.hypot(x - h.x, z - h.z) < (h.R + R) * 0.9)) continue;
        const eyeD = fromEye(x, z);
        if (distantIslands.some((s) => {
          const dd = Math.hypot(x - s.x, z - s.z);
          const k = fromEye(s.x, s.z) < eyeD - R * 0.6 ? 0.5 : 1.05;
          // its rim and upper cone, its underside's tip, its spires
          return dd < s.r * k + at(s.y) + 2 || dd < s.r * 0.6 * k + at(s.y - s.r) + 2 || dd < s.r * 0.6 * k + at(s.y + s.r * 2.1) + 2;
        })) continue;
        if (peaks.some((s) => {
          const dd = Math.hypot(x - s.x, z - s.z);
          if (fromEye(s.x, s.z) > eyeD + R * 0.5) return s.h <= top && dd < at(s.h) + 4;
          const base = Math.min(seaY - 10, s.h - s.r);
          for (const f of [0.35, 0.6, 0.85, 1]) {
            const y = seaY + (s.h - seaY) * f;
            const rr = s.r * 1.12 * Math.pow(1 - clamp((y - base) / Math.max(1, s.h - base), 0, 1), 1.25);
            if (dd < rr + at(y) + 4) return true;
          }
          return false;
        })) continue;
        heaps.push({ x, z, R, top });
        banks.push({ puffs: heapPuffs(grng, x, z, R, top, seaY, Math.atan2(eyeZ - z, eyeX - x)), top, fine: true, form: { x, z, R, H }, tuck: 0.12 });
        placed = true;
        break;
      }
      if (placed) break;
    }
  }

  // cumulus at the islands' height: towers rising out of the sea beyond the map's edge, their
  // crowns at baseY + 10 … 40 — what an opened view sees behind the spires —, most to the north and
  // on the flanks (where the camera looks), none south of the map; clear of the heaps, the distant
  // islands and the peaks
  const firstTower = banks.length;
  /** @type {{ x: number, z: number, R: number }[]} */
  const towers = [];
  const trng = new RNG(seed ^ 0x2c1b3c6d);
  const maxTowers = Math.round(MAX_TOWERS * clamp(settings.cover / 0.6, 0, 1.25));
  const TCELL = 36;
  /** @type {{ x: number, z: number, out: number, p: number }[]} */
  const spots = [];
  for (let gz = -220; gz < D * 0.62; gz += TCELL) {
    for (let gx = -200; gx < W + 200; gx += TCELL) {
      const x = gx + trng.range(0, TCELL);
      const z = gz + trng.range(0, TCELL);
      const out = Math.max(-x, x - W, -z, z - D);
      if (out < 40 || out > 210) continue;
      // (north: the most; the flanks a little less, fading toward the south)
      const p = (z < 0 ? 0.62 : 0.5 * (1 - smoothstep(D * 0.2, D * 0.62, z))) * (1 - 0.55 * smoothstep(110, 210, out));
      spots.push({ x, z, out, p });
    }
  }
  // (in a seeded random order: the cap thins every side alike)
  for (let i = spots.length - 1; i > 0; i--) {
    const j = trng.int(0, i);
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  for (const sp of spots) {
    if (towers.length >= maxTowers) break;
    if (!trng.chance(sp.p)) continue;
    // (the biggest far out, smaller and lower near the map: layers in depth, and no white wall
    // filling a view from an island's rim)
    // (a heap at least ≈ a third as wide as it is tall — a narrower one reads as a column of
    // puffs — and no wider than a fifth of its distance from the map: near the map a crown is
    // lowered to fit, and a spot too near for the lowest crown hosts none)
    const near = clamp((sp.out - 40) / 70, 0.3, 1);
    const k = trng.range(0.25, 0.33);
    const top = Math.min(baseY + 10 + 30 * near * Math.pow(trng.next(), 0.6), seaY + (sp.out * 0.2) / k);
    if (top < baseY + 10) continue;
    const R = clamp((top - seaY) * k, 8, 24);
    if (sp.out < R + 12) continue;
    if (distantIslands.some((s) => Math.hypot(sp.x - s.x, sp.z - s.z) < s.r * 1.15 + R * 0.85)) continue;
    if (peaks.some((s) => Math.hypot(sp.x - s.x, sp.z - s.z) < s.r * 0.75 + R)) continue;
    if (towers.some((t) => Math.hypot(sp.x - t.x, sp.z - t.z) < (t.R + R) * 0.95)) continue;
    if (heaps.some((h) => Math.hypot(sp.x - h.x, sp.z - h.z) < (h.R + R) * 0.95)) continue;
    if (inWedge(sp.x, sp.z, R * 0.9) || behindCathedral(sp.x, sp.z, R * 0.9)) continue;
    towers.push({ x: sp.x, z: sp.z, R });
    banks.push({ puffs: cumulusPuffs(trng, sp.x, sp.z, R, top, seaY, sp.out > 110), top, fine: true });
  }
  yield;
  const bankGeo = new BankGeometry(seaY);
  let since = 0;
  let heapIndices = 0;
  let towerIndices = 0;
  for (let i = 0; i < banks.length; i++) {
    const b = banks[i];
    if (i === firstHeap) heapIndices = bankGeo.idx.length;
    if (i === firstTower) towerIndices = bankGeo.idx.length;
    yield* bankGeo.addSteps(b);
    since += b.puffs.length;
    if (since >= 28) {
      since = 0;
      yield;
    }
  }
  /** @type {THREE.Mesh|null} */
  let bankMesh = null;
  if (bankGeo.idx.length) {
    bankMesh = new THREE.Mesh(bankGeo.build(), createBankMaterial(uniforms));
    bankMesh.name = 'CloudBanks';
    bankMesh.castShadow = false;
    bankMesh.receiveShadow = false;
    bankMesh.renderOrder = BANK_RENDER_ORDER;
    bankMesh.matrixAutoUpdate = false;
    group.add(bankMesh);
  }
  yield;

  // ---- wisps: lanes along the wind through the void, clear of the land (the undersides hang under it)
  const wind = new THREE.Vector2(1, 0.35).normalize();
  /** @type {number[][]} */
  const wisps = [];
  const wrng = new RNG(seed ^ 0x9e3779b9);
  const yTop = Math.max(seaY + 9, baseY - 3);
  let inside = 0;
  for (let tries = 0; wisps.length < 44 && tries < 900; tries++) {
    // up to 20 through the void of the map (tried first), the rest round it
    const inMap = inside < 20 && tries < 600;
    const x = inMap ? wrng.range(2, W - 2) : wrng.range(-90, W + 90);
    const z = inMap ? wrng.range(2, D - 2) : wrng.range(-120, D + 40);
    if (!inMap && x > -10 && x < W + 10 && z > -10 && z < D + 10) continue;
    const width = wrng.range(7, 18);
    const height = width * wrng.range(0.24, 0.36);
    const len = wrng.range(14, 36);
    let ok = true;
    for (let s = -0.5; s <= 0.5 && ok; s += 0.1) {
      if (land.toLand(x + wind.x * len * s, z + wind.y * len * s) < width * 0.5 + 1.5) ok = false;
    }
    if (!ok) continue;
    if (inMap) inside++;
    const y = wrng.range(seaY + 6, yTop);
    wisps.push([x, y, z, wrng.range(0, 100), width, height, wrng.range(0.45, 0.8), len, wind.x, wind.y, wrng.range(0.35, 0.85)]);
  }
  // and up to 14 at the islands' height and above (to baseY + 22), round the map's outer rims: their
  // lanes outside the map, to the north and on the flanks (never between the play camera — south of
  // the player — and the land)
  const hrng = new RNG(seed ^ 0x61c88647);
  let high = 0;
  for (let tries = 0; high < 14 && tries < 600; tries++) {
    const x = hrng.range(-70, W + 70);
    const z = hrng.range(-80, D * 0.7);
    const out = Math.max(-x, x - W, -z, z - D);
    if (out < 6 || out > 60) continue;
    const width = hrng.range(9, 22);
    const height = width * hrng.range(0.22, 0.32);
    const len = hrng.range(14, 34);
    let ok = true;
    for (let s = -0.5; s <= 0.5 && ok; s += 0.1) {
      const px = x + wind.x * len * s;
      const pz = z + wind.y * len * s;
      if (land.toLand(px, pz) < width * 0.5 + 3 || Math.max(-px, px - W, -pz, pz - D) < 4) ok = false;
    }
    if (!ok) continue;
    high++;
    const y = hrng.range(baseY - 2, baseY + 22);
    wisps.push([x, y, z, hrng.range(0, 100), width, height, hrng.range(0.4, 0.68), len, wind.x, wind.y, hrng.range(0.3, 0.7)]);
  }
  /** @type {THREE.Mesh|null} */
  let wispMesh = null;
  if (wisps.length) {
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setIndex(quad.index);
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const aWisp = new Float32Array(wisps.length * 4);
    const aShape = new Float32Array(wisps.length * 4);
    const aDrift = new Float32Array(wisps.length * 3);
    wisps.forEach((w, i) => {
      aWisp.set([w[0], w[1], w[2], w[3]], i * 4);
      aShape.set([w[4], w[5], w[6], w[7]], i * 4);
      aDrift.set([w[8], w[9], w[10]], i * 3);
    });
    geo.setAttribute('aWisp', new THREE.InstancedBufferAttribute(aWisp, 4));
    geo.setAttribute('aShape', new THREE.InstancedBufferAttribute(aShape, 4));
    geo.setAttribute('aDrift', new THREE.InstancedBufferAttribute(aDrift, 3));
    geo.instanceCount = wisps.length;
    wispMesh = new THREE.Mesh(geo, createWispMaterial(uniforms));
    wispMesh.name = 'CloudWisps';
    // (placed in the vertex shader: the quad's bounds mean nothing)
    wispMesh.frustumCulled = false;
    wispMesh.castShadow = false;
    wispMesh.receiveShadow = false;
    wispMesh.renderOrder = WISP_RENDER_ORDER;
    wispMesh.matrixAutoUpdate = false;
    group.add(wispMesh);
  }
  yield;

  // ---- the distant world
  const soup = new Soup();
  for (const s of distantIslands) {
    distantIsland(soup, s, seaY);
    yield;
  }
  for (const s of peaks) {
    peak(soup, s, seaY);
    yield;
  }
  /** @type {THREE.Mesh|null} */
  let distantMesh = null;
  if (soup.triangles) {
    distantMesh = new THREE.Mesh(soup.build(), createDistantMaterial(uniforms));
    distantMesh.name = 'SkyDistant';
    distantMesh.castShadow = false;
    distantMesh.receiveShadow = false;
    distantMesh.renderOrder = DISTANT_RENDER_ORDER;
    distantMesh.matrixAutoUpdate = false;
    group.add(distantMesh);
  }

  const meshes = [sea.mesh, bankMesh, wispMesh, distantMesh].filter(Boolean);
  const stats = {
    banks: banks.length,
    heaps: heaps.length,
    towers: towers.length,
    puffs: bankGeo.puffs,
    bankTriangles: bankGeo.idx.length / 3,
    heapTriangles: heaps.length ? ((towers.length ? towerIndices : bankGeo.idx.length) - heapIndices) / 3 : 0,
    towerTriangles: towers.length ? (bankGeo.idx.length - towerIndices) / 3 : 0,
    wisps: wisps.length,
    distantIslands: distantIslands.length,
    peaks: peaks.length,
    distantTriangles: soup.triangles,
    drawCalls: meshes.length,
  };
  let disposed = false;
  return {
    object: group,
    meshes,
    stats,
    update(dt) {
      sea.update(dt);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      sea.dispose();
      for (const m of [bankMesh, wispMesh, distantMesh]) {
        if (!m) continue;
        m.geometry.dispose();
        /** @type {THREE.Material} */ (m.material).dispose();
      }
      mask.tex.dispose();
      group.removeFromParent();
    },
  };
}
