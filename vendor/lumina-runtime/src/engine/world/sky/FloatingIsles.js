import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from '../../utils/math.js';
import { skyKit } from '../SkyKit.js';
import { skyMaterials, glow, FLOWER_TINTS } from './materials.js';
import { buildIslandUnderside, bufferGeometry } from './Islands.js';
import { ISLET_LAWN, ISLET_TINTS } from './Plants.js';

/**
 * @import { PropFactory, PropResult } from '../Props.js'
 * @import { MeshBuilder } from '../props/MeshBuilder.js'
 * @import { RNG } from '../../utils/math.js'
 */

/**
 * FloatingIsles.js — the `floatingIsle` object (docs/contracts/SKY_CITY.md §4.2, §6.4, §6.5; owner:
 * package B): a small island floating in the void, decor only (no collider, never walkable).
 *
 * The islet is the map's islands in little: an irregular lawn (the olive `sky_meadow`, ./Plants.js
 * `ISLET_LAWN`; a ragged brim curling over the edge, grass and moss hanging from it in teeth) on a
 * faceted inverted cone of
 * shard rock (planar facets, spikes, stalactites) under vertical rim walls, a moss band just under
 * the lawn — the island core of ./Islands.js on a fine grid (cells of ¼–1 unit by size). On top,
 * by kind:
 *  - `grass`: a tree (round or a slender cypress), bushes, flowers and stones;
 *  - `garden`: cypresses, flower clumps in three colours, a marble urn on a plinth;
 *  - `shrine`: a tiny white rotunda — a stepped floor, slender columns, a dome, a gilt finial, a
 *    gilt orb hanging inside;
 *  - `ruin`: broken marble columns, a fallen drum, a fragment of wall, scattered slabs;
 *  - `crystal`: a great glowing crystal cluster growing out of the lawn (more in the rock below).
 *
 * Three materials an islet (so three draw calls): the rock (the sky kit's `rock`), the lawn's
 * `sky_meadow` (the top, the brim, the hanging teeth, every leaf: the olive tints of ./Plants.js
 * `ISLET_TINTS`) and one accent — the white marble
 * (`smooth`: blooms, urns, shrines and ruins; gilt and bloom colours are vertex tints) or, for the
 * crystal kind, the glowing `crystal` (registered in `emissives`). Every mesh is castShadow false.
 *
 * Height (§6.4): `opts.y` when finite, else the ground (the map's base over the void) + `opts.lift`;
 * the lawn is at that height, the rock hangs `opts.depth` below it. With `opts.bob` > 0 the whole
 * islet is one dynamic group (userData.dynamic: never merged) that bobs that many units, slowly
 * and with a seeded phase, tilting a hair; with `bob` 0 it is static and merges with the level's
 * batches. `opts.fall`: a thin waterfall trickling off its rim into the void (the sky kit's
 * `buildSkyFall`, when present), bobbing with it.
 */

const TAU = Math.PI * 2;
const KINDS = ['grass', 'garden', 'shrine', 'ruin', 'crystal'];
/** A number option (anything else: the default), clamped. */
const num = (v, d, lo, hi) => clamp(Number.isFinite(v) ? v : d, lo, hi);

/** Foliage tints on the lawn material (linear multipliers; the olive ones ./Plants.js's). */
const LEAF = ISLET_TINTS.leaf;
const LEAF_DARK = ISLET_TINTS.leafDark;
const CYPRESS = ISLET_TINTS.cypress;
const BARK = [0.5, 0.38, 0.3];

/**
 * A floating islet (SKY_CITY.md §4.2 `floatingIsle`).
 * @param {PropFactory} f
 * @param {number} x
 * @param {number} y the ground height (the map's base over the void)
 * @param {number} z
 * @param {{ kind?: string, radius?: number, depth?: number, lift?: number, y?: number|null, bob?: number,
 *   fall?: boolean, seed?: number, id?: string }} [opts] kind ('grass'), radius (4, 1–24), depth (7,
 *   1–40: the rock below the lawn), lift (−6, −60…60), y (absolute world height of the lawn, −80…80),
 *   bob (0.3, 0–2 units), fall (false), seed
 * @returns {PropResult}
 */
export function buildFloatingIsle(f, x, y, z, opts = {}) {
  const kind = KINDS.includes(opts.kind) ? opts.kind : 'grass';
  const R = num(opts.radius, 4, 1, 24);
  const depth = num(opts.depth, 7, 1, 40);
  const lift = num(opts.lift, -6, -60, 60);
  const Y = Number.isFinite(opts.y) ? clamp(opts.y, -80, 80) : y + lift;
  const bob = num(opts.bob, 0.3, 0, 2);
  const rng = f.rng('floatingIsle', x, z, opts.seed);
  const mats = skyMaterials(f);
  const grass = f.textures.material(ISLET_LAWN, { vertexColors: true });

  // ---- the outline: a wobbly, slightly oval blob ----
  const cell = R <= 2.5 ? 0.25 : R <= 9 ? 0.5 : 1;
  const N = Math.ceil((2 * R * 1.3) / cell) + 2;
  const half = (N * cell) / 2;
  const aspect = rng.range(0.78, 1);
  const axis = rng.range(0, Math.PI);
  const ph = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
  const amp = [rng.range(0.06, 0.13), rng.range(0.04, 0.09), rng.range(0.02, 0.06), rng.range(0.015, 0.035)];
  /** The outline's radius toward angle a. */
  const edgeR = (a) => R * (1 + amp[0] * Math.sin(2 * a + ph[0]) + amp[1] * Math.sin(3 * a + ph[1]) + amp[2] * Math.sin(5 * a + ph[2]) + amp[3] * Math.sin(9 * a + ph[3]));
  /** How far inside the outline a local point is (0 centre … 1 the rim; > 1 outside). */
  const inside = (lx, lz) => {
    const ca = Math.cos(axis);
    const sa = Math.sin(axis);
    const u = lx * ca + lz * sa;
    const v = (-lx * sa + lz * ca) / aspect;
    return Math.hypot(u, v) / edgeR(Math.atan2(v, u));
  };
  const land = (i, j) => inside(-half + (i + 0.5) * cell, -half + (j + 0.5) * cell) < 1;

  // ---- the rock: the island core in local space (the lawn at y 0) ----
  const rimH = cell >= 0.5 ? 0.5 : 0.25;
  const rockUnits = /** @type {[number, number]} */ (f.textures.meta('sky_rock').units);
  const topUnits = /** @type {[number, number]} */ (f.textures.meta(ISLET_LAWN).units);
  const mossOn = kind !== 'crystal' && R >= 2.5;
  const core = buildIslandUnderside({
    width: N,
    depth: N,
    land,
    cell,
    originX: -half,
    originZ: -half,
    baseY: -rimH,
    top: () => 0,
    cap: true,
    seed: rng.int(1, 0x7fffffff),
    depthTarget: Math.max(0.5, depth - rimH),
    max: depth + 3,
    rimDrop: cell >= 0.5 ? 0.5 : 0.25,
    tip: 0.32,
    lobes: 0.22,
    pendants: R >= 3 ? 0.8 : 0,
    spikes: 1.2,
    moss: mossOn,
    mossDepth: 0.9,
    // (the hanging moss in the lawn's own material — the brim's teeth —, not cards: no extra draw call)
    mossCards: false,
    // (crystals in the rock where the crystal's material is there anyway)
    crystals: kind === 'crystal',
    crystalDensity: kind === 'crystal' ? 4 : 0.8,
    rockUnits,
    topUnits,
    mossUnits: f.textures.meta('sky_moss').units[0],
  });

  const isle = new THREE.Group();
  isle.name = `floatingIsle:${kind}`;
  isle.position.set(x, Y, z);
  /** the islet's geometry by material, merged into one mesh each below (few draw calls) */
  /** @type {Map<THREE.Material, THREE.BufferGeometry[]>} */
  const byMaterial = new Map();
  const add = (material, g) => {
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    byMaterial.get(material).push(g);
  };
  /** @type {[string, THREE.Material][]} */
  const kinds = [['rock', mats.rock], ['top', grass], ['moss', mats.moss], ['crystal', mats.crystal]];
  for (const [key, material] of kinds) {
    const buf = core.buffers.get(key);
    if (buf && buf.idx.length) add(material, bufferGeometry(buf));
  }

  // ---- what grows and stands on top: three materials an islet — the rock, the lawn's grass and
  // one accent (white marble for blooms, urns, shrines and ruins, its gilt by a tint; the crystal
  // kind's crystal), so a bobbing islet is three draw calls ----
  const b = f.builder();
  const smooth = mats.smooth;
  /** A free spot on the lawn at most `maxIn` of the way out (local x, z). */
  const spot = (maxIn = 0.62, minIn = 0) => {
    for (let k = 0; k < 24; k++) {
      const a = rng.range(0, TAU);
      const r = Math.sqrt(rng.range(minIn * minIn, maxIn * maxIn)) * R;
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      if (inside(lx, lz) < maxIn) return [lx, lz];
    }
    return [0, 0];
  };
  let crystalTop = false;
  switch (kind) {
    case 'garden': {
      const n = R >= 3 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const [cx, cz] = spot(0.55, 0.2);
        cypress(b, mats.rock, grass, cx, cz, rng.range(1.8, 2.8) * Math.min(1.3, R / 4 + 0.5), rng);
      }
      const [ux, uz] = spot(0.25);
      urn(b, smooth, grass, ux, uz, rng);
      const tints = [FLOWER_TINTS.red, FLOWER_TINTS.white, FLOWER_TINTS.gold];
      const beds = Math.round(4 + R * 1.2);
      for (let k = 0; k < beds; k++) {
        const [fx, fz] = spot(0.8);
        flowers(b, smooth, grass, fx, fz, rng.range(0.3, 0.46), tints[k % 3], rng);
      }
      for (let k = 0; k < Math.round(R * 0.8); k++) {
        const [bx, bz] = spot(0.82, 0.4);
        bush(b, grass, bx, bz, rng.range(0.25, 0.42), rng);
      }
      break;
    }
    case 'shrine': {
      const sz = clamp(R * 0.32, 0.75, 3.5);
      shrine(b, smooth, 0, 0, sz);
      for (let k = 0; k < Math.round(R * 0.9); k++) {
        const [bx, bz] = spot(0.85, 0.55);
        bush(b, grass, bx, bz, rng.range(0.2, 0.34), rng);
      }
      for (let k = 0; k < Math.round(R * 0.7); k++) {
        const [fx, fz] = spot(0.85, 0.5);
        flowers(b, smooth, grass, fx, fz, rng.range(0.26, 0.38), FLOWER_TINTS.white, rng);
      }
      break;
    }
    case 'ruin': {
      const sz = clamp(R * 0.3, 0.6, 3);
      ruin(b, smooth, mats.rock, f, sz, R, rng, spot);
      for (let k = 0; k < Math.round(R * 0.8); k++) {
        const [bx, bz] = spot(0.85, 0.3);
        bush(b, grass, bx, bz, rng.range(0.2, 0.36), rng);
      }
      for (let k = 0; k < Math.round(R * 0.5); k++) {
        const [fx, fz] = spot(0.85, 0.35);
        flowers(b, smooth, grass, fx, fz, rng.range(0.24, 0.34), FLOWER_TINTS.gold, rng);
      }
      break;
    }
    case 'crystal': {
      crystalTop = true;
      const sz = clamp(R * 0.42, 0.6, 5);
      const [cx, cz] = spot(0.18);
      crystalCluster(b, mats.crystal, cx, cz, sz, rng);
      for (let k = 0; k < Math.round(1 + R * 0.5); k++) {
        const [rx, rz] = spot(0.7, 0.35);
        const rs = rng.range(0.14, 0.3) * Math.min(2, R / 3);
        f.rockGeom(b, rx, 0, rz, [rs * 1.2, rs, rs], rng, { top: mats.rock, side: mats.rock, detail: 0, tint: [0.92, 0.92, 0.95] });
      }
      for (let k = 0; k < 2; k++) {
        const [cx2, cz2] = spot(0.7, 0.4);
        crystalCluster(b, mats.crystal, cx2, cz2, sz * rng.range(0.28, 0.42), rng);
      }
      for (let k = 0; k < Math.round(R * 0.6); k++) {
        const [bx, bz] = spot(0.85, 0.5);
        bush(b, grass, bx, bz, rng.range(0.16, 0.28), rng);
      }
      break;
    }
    default: {
      // grass: a tree (round or a cypress), bushes, blooms, stones
      if (R >= 1.8) {
        const [tx, tz] = spot(0.4);
        if (rng.chance(0.5)) cypress(b, mats.rock, grass, tx, tz, rng.range(1.6, 2.6) * Math.min(1.4, R / 4 + 0.55), rng);
        else roundTree(b, mats.rock, grass, tx, tz, rng.range(1.5, 2.3) * Math.min(1.4, R / 4 + 0.55), rng);
      }
      for (let k = 0; k < Math.round(1 + R * 0.9); k++) {
        const [bx, bz] = spot(0.85, 0.25);
        bush(b, grass, bx, bz, rng.range(0.22, 0.4), rng);
      }
      const tints = [FLOWER_TINTS.red, FLOWER_TINTS.white, FLOWER_TINTS.gold, FLOWER_TINTS.blue];
      const tint = tints[rng.int(0, 3)];
      for (let k = 0; k < Math.round(1 + R * 0.8); k++) {
        const [fx, fz] = spot(0.85);
        flowers(b, smooth, grass, fx, fz, rng.range(0.26, 0.4), k % 3 === 2 ? FLOWER_TINTS.white : tint, rng);
      }
      for (let k = 0; k < Math.round(R * 0.4); k++) {
        const [rx, rz] = spot(0.8, 0.5);
        const rs = rng.range(0.12, 0.22);
        f.rockGeom(b, rx, 0, rz, [rs * 1.2, rs, rs], rng, { top: grass, side: mats.rock, detail: 0, tint: [0.95, 0.95, 0.95] });
      }
      break;
    }
  }
  const decor = b.build(`floatingIsle:${kind}:decor`, { castShadow: false, receiveShadow: true });
  for (const m of decor.meshes) add(m.material, m.geometry);
  /** @type {THREE.BufferGeometry[]} */
  const geometries = [];
  for (const [material, list] of byMaterial) {
    const merged = list.length > 1 ? mergeGeometries(list, false) : null;
    if (merged) for (const part of list) part.dispose();
    // (attribute sets that do not merge: one mesh per part, as built)
    for (const g of merged ? [merged] : list) {
      g.computeBoundingBox();
      g.computeBoundingSphere();
      geometries.push(g);
      const mesh = new THREE.Mesh(g, material);
      mesh.name = `floatingIsle:${material.userData?.texture ?? material.name}`;
      mesh.castShadow = false;
      mesh.receiveShadow = material !== mats.crystal;
      mesh.matrixAutoUpdate = false;
      if (material.userData?.alpha) mesh.renderOrder = 1;
      isle.add(mesh);
    }
  }
  f.track(geometries);
  isle.updateMatrixWorld(true);

  /** @type {PropResult['emissives']} */
  const emissives = [];
  if (core.stats.crystals || crystalTop) emissives.push(glow(mats.crystal, 'crystal'));

  // ---- a thin fall trickling off the rim ----
  let fallRes = null;
  if (opts.fall === true) {
    const builder = skyKit()?.buildSkyFall;
    if (typeof builder === 'function') {
      const facing = ['S', 'E', 'W', 'S'][rng.int(0, 3)];
      const [dx, dz] = facing === 'S' ? [0, 1] : facing === 'E' ? [1, 0] : [-1, 0];
      // the rim point along that direction (march out of the outline)
      let r = 0;
      while (r < R * 1.4 && inside(dx * r, dz * r) < 1) r += cell * 0.25;
      const ex = x + dx * (r - cell * 0.15);
      const ez = z + dz * (r - cell * 0.15);
      const width = clamp(R * 0.18, 0.4, 2);
      const drop = depth + rng.range(6, 14);
      try {
        fallRes = builder(f, ex, ez, Y - 0.05, drop, { width, facing, seed: rng.int(1, 9999), id: opts.id ? `${opts.id}:fall` : undefined });
      } catch (err) {
        console.error('[floatingIsle] fall failed:', err);
        fallRes = null;
      }
      if (fallRes?.object) {
        fallRes.object.updateMatrixWorld(true);
        // (attach keeps its world placement; from now on it moves with the islet)
        isle.attach(fallRes.object);
      }
    }
  }

  // ---- the bob: one dynamic group ----
  /** @type {((dt: number) => void)|undefined} */
  let update;
  if (bob > 0) {
    isle.userData.dynamic = true;
    const omega = TAU / rng.range(6.5, 10);
    let phase = rng.range(0, TAU);
    // the tilt sways at half the bob's rate, on its own wrapped phase (no jump at a wrap)
    let tiltPhase = rng.range(0, TAU);
    const tiltA = rng.range(0, TAU);
    const tilt = Math.min(0.012, 0.05 / Math.max(1, R)) * Math.min(1, bob / 0.3);
    const fallUpdate = fallRes?.update;
    update = (dt) => {
      phase = (phase + dt * omega) % TAU;
      tiltPhase = (tiltPhase + dt * omega * 0.5) % TAU;
      isle.position.y = Y + Math.sin(phase) * bob;
      const w = Math.sin(tiltPhase) * tilt;
      isle.rotation.x = Math.cos(tiltA) * w;
      isle.rotation.z = Math.sin(tiltA) * w;
      fallUpdate?.(dt);
    };
  } else if (fallRes?.update) {
    update = fallRes.update;
  }

  const res = f.result(isle, {
    emissives: [...emissives, ...(fallRes?.emissives ?? [])],
    emitters: fallRes?.emitters ?? [],
    lights: [],
    colliders: [],
    ...(update ? { update } : {}),
  });
  if (fallRes) {
    const own = res.dispose;
    res.dispose = () => {
      try { fallRes.dispose?.(); } catch { /* the fall's own */ }
      own();
    };
  }
  return res;
}

// =============================================================================================
// What stands on top (MeshBuilder, the islet's local space: the lawn at y 0)
// =============================================================================================

/**
 * A faceted foliage blob (a low-poly lathe in the grass material, tinted).
 * @param {MeshBuilder} b @param {THREE.Material} mat @param {number} x @param {number} y
 * @param {number} z @param {number} r @param {number} h @param {number[]} tint @param {RNG} rng
 */
function blob(b, mat, x, y, z, r, h, tint, rng) {
  const segs = 7;
  const jit = Array.from({ length: segs }, () => rng.range(0.82, 1.12));
  const lit = [tint[0] * 1.12, tint[1] * 1.1, tint[2] * 1.02];
  const shade = [tint[0] * 0.72, tint[1] * 0.76, tint[2] * 0.78];
  b.lathe(mat, [
    { y: y, r: r * 0.55 },
    { y: y + h * 0.3, r: r * 0.95 },
    { y: y + h * 0.68, r: r * 0.82 },
    { y: y + h, r: r * 0.18 },
  ], {
    segments: segs, smooth: false, phase: rng.range(0, TAU), at: [x, 0, z],
    radiusFn: (ring, seg) => (ring === 0 || ring === 3 ? 1 : jit[seg]),
    colorFn: (ring) => (ring === 0 ? shade : ring === 1 ? tint : lit),
  });
}

/** A bush: one or two foliage blobs. */
function bush(b, mat, x, z, s, rng) {
  blob(b, mat, x, -0.02, z, s, s * 1.25, LEAF, rng);
  if (rng.chance(0.5)) blob(b, mat, x + rng.range(-0.4, 0.4) * s, -0.02, z + rng.range(-0.4, 0.4) * s, s * 0.7, s * 0.95, LEAF_DARK, rng);
}

/** A slender cypress: a dark green flame of facets on a short trunk (the rock material, tinted). */
function cypress(b, trunk, leaves, x, z, h, rng) {
  const w = h * rng.range(0.14, 0.18);
  b.lathe(trunk, [{ y: -0.05, r: w * 0.22 }, { y: h * 0.14, r: w * 0.18 }], { segments: 5, smooth: false, at: [x, 0, z], color: BARK });
  const segs = 8;
  const jit = Array.from({ length: segs }, () => rng.range(0.86, 1.1));
  b.lathe(leaves, [
    { y: h * 0.1, r: w * 0.55 },
    { y: h * 0.3, r: w * 0.98 },
    { y: h * 0.55, r: w * 0.92 },
    { y: h * 0.8, r: w * 0.55 },
    { y: h, r: w * 0.06 },
  ], {
    segments: segs, smooth: false, phase: rng.range(0, TAU), at: [x, 0, z],
    radiusFn: (ring, seg) => (ring === 4 ? 1 : jit[(seg + ring) % segs]),
    colorFn: (ring, seg) => {
      const k = (seg % 2 ? 1.08 : 0.92) * (0.82 + ring * 0.06);
      return [CYPRESS[0] * k, CYPRESS[1] * k, CYPRESS[2] * k];
    },
  });
}

/** A round little tree: a trunk (the rock material, tinted) and three foliage blobs. */
function roundTree(b, trunk, leaves, x, z, h, rng) {
  const tr = h * 0.06;
  b.tube(trunk, [x, -0.05, z], [x + rng.range(-0.08, 0.08), h * 0.5, z + rng.range(-0.08, 0.08)], tr, tr * 0.7, { segments: 5, smooth: false, color: BARK });
  const cr = h * 0.33;
  blob(b, leaves, x, h * 0.36, z, cr, h * 0.62, LEAF, rng);
  blob(b, leaves, x + cr * 0.55, h * 0.3, z + cr * 0.2, cr * 0.7, h * 0.44, LEAF_DARK, rng);
  blob(b, leaves, x - cr * 0.45, h * 0.33, z - cr * 0.3, cr * 0.72, h * 0.48, LEAF, rng);
}

/** Gilt on white marble: the marble tinted gold (no material of its own). */
const GILT = Object.freeze([1.1, 0.84, 0.4]);

/** A bloom: a tiny faceted bud of the marble, tinted (four facets up, four down). */
function bloom(b, mat, x, y, z, r, tint) {
  b.lathe(mat, [{ y: y - r * 0.6, r: 0.005 }, { y, r }, { y: y + r * 0.7, r: 0.005 }], { segments: 4, smooth: false, at: [x, 0, z], color: tint, uRepeat: 1 });
}

/**
 * A flower clump: a low leafy blob of the lawn's grass and blooms on it — buds of the white marble
 * tinted by the bloom colour (`FLOWER_TINTS`), so the clump needs no material of its own.
 */
function flowers(b, petal, leaves, x, z, s, tint, rng) {
  blob(b, leaves, x, -0.03, z, s * 0.55, s * 0.5, LEAF_DARK, rng);
  const n = rng.int(3, 6);
  for (let k = 0; k < n; k++) {
    const a = rng.range(0, TAU);
    const d = rng.range(0, s * 0.42);
    const lit = 0.92 + 0.16 * rng.next();
    bloom(b, petal, x + Math.cos(a) * d, s * rng.range(0.32, 0.52), z - Math.sin(a) * d, rng.range(0.045, 0.07), [tint[0] * lit, tint[1] * lit, tint[2] * lit]);
  }
}

/** A marble urn of flowers on a little plinth, a gilt band round its lip. */
function urn(b, smooth, leaves, x, z, rng) {
  const at = [x, 0, z];
  b.lathe(smooth, [{ y: -0.02, r: 0.26 }, { y: 0.16, r: 0.24 }], { segments: 8, smooth: false, at, capTop: true, color: [0.96, 0.95, 0.92] });
  b.lathe(smooth, [
    { y: 0.16, r: 0.08 }, { y: 0.26, r: 0.1 }, { y: 0.38, r: 0.22 }, { y: 0.52, r: 0.25 }, { y: 0.56, r: 0.2 },
  ], { segments: 10, at, color: [1, 0.99, 0.96] });
  b.lathe(smooth, [{ y: 0.5, r: 0.255 }, { y: 0.56, r: 0.255 }], { segments: 10, smooth: false, at, color: GILT });
  b.lathe(leaves, [{ y: 0.52, r: 0.2 }, { y: 0.66, r: 0.22 }, { y: 0.78, r: 0.08 }], { segments: 7, smooth: false, at, color: LEAF, phase: rng.range(0, TAU) });
  for (let k = 0; k < 5; k++) {
    const a = rng.range(0, TAU);
    const d = rng.range(0, 0.16);
    bloom(b, smooth, x + Math.cos(a) * d, rng.range(0.7, 0.82), z - Math.sin(a) * d, 0.055, FLOWER_TINTS.red);
  }
}

/**
 * A tiny white rotunda: a stepped floor, slender columns, an entablature, a dome and a gilt
 * finial, a gilt orb hanging inside; size `s` ≈ its radius. All white marble (the gilt by a tint).
 */
function shrine(b, smooth, x, z, s) {
  const at = [x, 0, z];
  const W = [0.97, 0.96, 0.93];
  // the stepped floor
  b.lathe(smooth, [{ y: -0.1, r: s * 1.08 }, { y: 0.08, r: s * 1.08 }], { segments: 12, smooth: false, at, capTop: true, color: [0.9, 0.89, 0.86] });
  b.lathe(smooth, [{ y: 0.08, r: s * 0.94 }, { y: 0.18, r: s * 0.94 }], { segments: 12, smooth: false, at, capTop: true, color: W });
  // columns
  const n = s >= 1.6 ? 8 : 6;
  const ch = s * 1.55;
  const cr = Math.max(0.06, s * 0.075);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + Math.PI / n;
    const px = x + Math.cos(a) * s * 0.78;
    const pz = z - Math.sin(a) * s * 0.78;
    b.lathe(smooth, [{ y: 0.18, r: cr * 1.35 }, { y: 0.26, r: cr * 1.1 }, { y: 0.18 + ch * 0.9, r: cr * 0.92 }, { y: 0.18 + ch, r: cr * 1.3 }], { segments: 6, at: [px, 0, pz], color: W });
  }
  // the entablature, a gilt band, the dome and the finial
  const ty = 0.18 + ch;
  b.lathe(smooth, [{ y: ty, r: s * 0.9 }, { y: ty + s * 0.18, r: s * 0.9 }], { segments: 12, smooth: false, at, capBottom: true, color: W });
  b.lathe(smooth, [{ y: ty + s * 0.18, r: s * 0.915 }, { y: ty + s * 0.24, r: s * 0.915 }], { segments: 12, smooth: false, at, color: GILT });
  const dy = ty + s * 0.24;
  const dome = [];
  for (let k = 0; k <= 5; k++) {
    const t = k / 5;
    dome.push({ y: dy + Math.sin((t * Math.PI) / 2) * s * 0.72, r: Math.max(0.02, Math.cos((t * Math.PI) / 2) * s * 0.86) });
  }
  b.lathe(smooth, dome, { segments: 12, at, color: [1, 0.99, 0.97] });
  const fy = dy + s * 0.72;
  b.lathe(smooth, [{ y: fy - 0.02, r: s * 0.09 }, { y: fy + s * 0.12, r: s * 0.06 }, { y: fy + s * 0.2, r: s * 0.1 }, { y: fy + s * 0.48, r: 0.01 }], { segments: 6, smooth: false, at, color: GILT });
  // a gilt orb hanging under the dome
  const oy = 0.18 + ch * 0.55;
  b.lathe(smooth, [{ y: oy - s * 0.13, r: 0.01 }, { y: oy - s * 0.07, r: s * 0.11 }, { y: oy + s * 0.07, r: s * 0.11 }, { y: oy + s * 0.13, r: 0.01 }], { segments: 8, at, color: [1.15, 0.95, 0.6] });
  b.lathe(smooth, [{ y: oy + s * 0.13, r: 0.012 }, { y: ty, r: 0.012 }], { segments: 3, smooth: false, at, color: GILT });
}

/** Broken columns, a fallen drum, a fragment of wall and scattered slabs on the lawn: white marble. */
function ruin(b, smooth, stone, f, s, R, rng, spot) {
  const W = [0.95, 0.94, 0.9];
  const n = clamp(Math.round(R * 0.9), 2, 7);
  const cr = Math.max(0.1, s * 0.16);
  // a ring of columns, some broken short
  const ring = s * 1.15;
  const a0 = rng.range(0, TAU);
  for (let k = 0; k < n; k++) {
    if (rng.chance(0.2)) continue;
    const a = a0 + (k / n) * TAU;
    const px = Math.cos(a) * ring;
    const pz = -Math.sin(a) * ring;
    const h = s * (rng.chance(0.35) ? rng.range(2.2, 2.8) : rng.range(0.5, 1.6));
    const tilt = rng.range(-0.05, 0.05);
    b.lathe(smooth, [{ y: -0.05, r: cr * 1.5 }, { y: 0.12, r: cr * 1.4 }], { segments: 8, smooth: false, at: [px, 0, pz], capTop: true, color: [0.86, 0.85, 0.82] });
    const jag = Array.from({ length: 6 }, () => rng.range(-0.18, 0.06) * s);
    b.lathe(smooth, [{ y: 0.12, r: cr }, { y: h * 0.5, r: cr * 0.96 }, { y: h, r: cr * 0.92 }], {
      segments: 6, at: [px, 0, pz], rot: [tilt, 0, tilt * 0.6], capTop: true, color: W,
      yFn: (rr, seg) => (rr === 2 ? jag[seg] : 0),
    });
    if (h > s * 2) {
      // a surviving capital and a gilt band
      b.box(smooth, [cr * 2.9, s * 0.16, cr * 2.9], { at: [px, h + s * 0.08, pz], rot: [tilt, 0, tilt * 0.6], color: W });
      b.lathe(smooth, [{ y: h - s * 0.06, r: cr * 0.98 }, { y: h, r: cr * 0.98 }], { segments: 6, smooth: false, at: [px, 0, pz], rot: [tilt, 0, tilt * 0.6], color: GILT });
    }
  }
  // a fallen drum lying in the grass
  const [dx, dz] = spot(0.55, 0.15);
  const ya = rng.range(0, Math.PI);
  b.push([dx, cr, dz], [0, ya, Math.PI / 2]);
  b.lathe(smooth, [{ y: -s * 0.4, r: cr }, { y: s * 0.4, r: cr }], { segments: 6, capTop: true, capBottom: true, color: [0.9, 0.89, 0.86] });
  b.pop();
  // a fragment of wall: two courses of blocks
  const [wx, wz] = spot(0.4);
  const wy = rng.range(0, Math.PI);
  const wl = s * rng.range(1.2, 1.8);
  const wh = s * rng.range(0.9, 1.4);
  b.box(smooth, [wl, wh, s * 0.28], { at: [wx, wh / 2 - 0.02, wz], rot: wy, color: [0.92, 0.9, 0.86], cutsT: [wh * 0.5] });
  b.box(smooth, [wl * 0.55, s * 0.35, s * 0.3], { at: [wx + Math.cos(wy) * wl * 0.15, wh + s * 0.15, wz - Math.sin(wy) * wl * 0.15], rot: wy, color: [0.88, 0.87, 0.83] });
  // slabs of the old floor
  for (let k = 0; k < Math.round(2 + R * 0.6); k++) {
    const [sx, sz] = spot(0.7);
    const sl = s * rng.range(0.35, 0.6);
    b.box(smooth, [sl, 0.08, sl * rng.range(0.6, 1)], { at: [sx, 0.02, sz], rot: rng.range(0, Math.PI), color: [0.88, 0.87, 0.84] });
  }
  // a stone or two
  const [rx, rz] = spot(0.7);
  const rs = rng.range(0.12, 0.2);
  f.rockGeom(b, rx, 0, rz, [rs * 1.2, rs, rs], rng, { top: stone, side: stone, detail: 0 });
}

/** A cluster of crystals growing from the lawn: a great one and smaller ones leaning out. */
function crystalCluster(b, mat, x, z, s, rng) {
  const n = rng.int(4, 7);
  for (let k = 0; k < n; k++) {
    const big = k === 0;
    const h = s * (big ? rng.range(1.7, 2.3) : rng.range(0.6, 1.25));
    const r = h * rng.range(0.13, 0.18);
    const a = rng.range(0, TAU);
    const lean = big ? rng.range(0, 0.12) : rng.range(0.25, 0.6);
    const off = big ? 0 : s * rng.range(0.18, 0.4);
    const px = x + Math.cos(a) * off;
    const pz = z - Math.sin(a) * off;
    // lean away from the centre: a rotation about the horizontal axis ⟂ to the direction
    const rot = [Math.sin(a) * lean, rng.range(0, TAU), Math.cos(a) * lean, 'YXZ'];
    const lit = 0.92 + 0.18 * rng.next();
    b.lathe(mat, [
      { y: -0.08, r: r * 0.7 },
      { y: h * 0.12, r: r },
      { y: h * 0.72, r: r * 1.02 },
      { y: h, r: 0.01 },
    ], {
      segments: 6, smooth: false, at: [px, 0, pz], rot: /** @type {any} */ (rot), uRepeat: 2,
      colorFn: (ring, seg) => {
        const k2 = lit * (seg % 2 ? 1.06 : 0.9) * (ring >= 2 ? 1.08 : 0.92);
        return [k2, k2, k2];
      },
    });
  }
}
