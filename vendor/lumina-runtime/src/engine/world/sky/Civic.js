import * as THREE from 'three';
import { clamp } from '../../utils/math.js';
import { optNum, PAVILION_KINDS, ARCADE_KINDS, VILLA_KINDS } from '../../level/ObjectCatalog.js';
import { skyMaterials, glow } from './materials.js';
import { GOLD_MID_V, GOLD_EDGE, goldBar, goldPath, goldBand } from './GoldTrim.js';
import { groundAO, quadN, triN, sphere, goldFinial, balustradeGeom, terraceRail, baluster, robedFigure } from './Decor.js';
import { PANE_OPENINGS } from '../../pixel/textures/sky.js';

/**
 * @import { PropFactory, PropResult, PropParts } from '../Props.js'
 * @import { MeshBuilder } from '../props/MeshBuilder.js'
 * @import { SkyMaterials } from './materials.js'
 * @import { RNG } from '../../utils/math.js'
 * @import { PaneOpening } from '../../pixel/textures/sky.js'
 */

/**
 * Civic.js — the sky city's civic architecture (docs/contracts/SKY_CITY.md §2, §4.2, §6.3–§6.5;
 * owner: package E): arcades (a colonnade, a gothic arcade, a grand gate), pavilions (a rotunda, a
 * gazebo, a shrine) and villas (a round tower house, a hall, a domed villa) of Aurelis. In the sky
 * kit's chunk (../SkyKitParts.js).
 *
 * One language with ./Decor.js (whose balustrades, finials and robed figure these reuse): warm white
 * marble — `marble` ashlar for masses, `smooth` for anything turned, moulded or polished —, gold
 * lines (capitals and bases, string courses, archivolts, keystones, finials, domes), a few
 * saturated accents (the halls' blue glass, the villas' warm windows, the shrine's golden niche).
 * Since the gilding pass (SKY_CITY.md §14; ./GoldTrim.js) the flat gold trims are GoldTrim's —
 * bands and courses `goldBar` (twice the old height, at least 0.10 u), archivolts `goldPath` (at
 * least 0.10 u), the round ones `goldBand` —, shaded as rounded mouldings on the gold texture's mid
 * row; the round gold (domes, spires) has smooth normals; every roof of the villas is gold; every
 * window and door is framed in gold, as the painting's are (`paneWindow`: a moulding up the jambs
 * and round the pane's painted head, textures/sky.js `PANE_OPENINGS`; `archDoor`: gold jambs under
 * its gold archivolt).
 * Pointed arches with gold outlines, slender proportions, crisp silhouettes (pinnacles, domes with
 * lantern finials, needle-sharp roofs) for the north-looking camera: every front faces local +Z.
 *
 * Each prop is one builder (`f.finish`): `mergeStatic` folds every arcade, pavilion and villa of the
 * level into the city's batches per material (shared sky materials only). Glow: emissive materials
 * registered by `glow()` (windows, glass, glowing gold); no light descriptors, nothing animated.
 * Colliders: a circle per column, boxes (`f.boxColliders`) for piers, pylons and footprints, a
 * circle for round bodies. The rotunda's and the gazebo's raised floors and the colonnade's
 * stylobate are walk surfaces (`walkRects` at their top), so one steps up onto them; place those
 * on level ground (a walk surface is the height wherever it lies).
 *
 * `height`: the eaves — an arcade's or a villa's cornice, a pavilion's entablature; domes, roofs,
 * balustrades, pinnacles and finials rise above it.
 */

/** Vertex tints (linear multipliers): cool shade under mouldings, deep recesses, arch soffits. */
const WHITE = [1, 1, 1];
const SHADE = [0.8, 0.8, 0.86];
const DEEP = [0.56, 0.56, 0.66];
const SOFFIT = [0.74, 0.74, 0.82];
/** A bronze-gold door leaf (the `gold` texture, darker). */
const DOOR = [0.8, 0.7, 0.56];
/** Gold stripes on a ribbed dome: every other facet a little deeper. */
const STRIPE = [0.88, 0.86, 0.84];

// =================================================================================================
// Helpers
// =================================================================================================

/**
 * The points of an arch's head from its left springing (−ow/2, ys) over the crown to the right one:
 * round (pointed 0), or pointed — its arcs' centres `pointed × ow/2` off the axis; the crown stands
 * (ow/2)·√(1 + 2·pointed) above the springing.
 * @param {number} ow @param {number} ys @param {number} pointed @param {number} [n]
 * @returns {number[][]}
 */
function archPts(ow, ys, pointed, n = 10) {
  const pts = [];
  if (pointed <= 0) {
    for (let k = 0; k <= n; k++) {
      const a = Math.PI * (1 - k / n);
      pts.push([(Math.cos(a) * ow) / 2, ys + (Math.sin(a) * ow) / 2]);
    }
    return pts;
  }
  const e = (pointed * ow) / 2;
  const r = ow / 2 + e;
  const a1 = Math.acos(-e / r);
  const half = Math.max(2, Math.round(n / 2));
  const left = [];
  for (let k = 0; k <= half; k++) {
    const a = Math.PI + (a1 - Math.PI) * (k / half);
    left.push([e + r * Math.cos(a), ys + r * Math.sin(a)]);
  }
  left[half][0] = 0;
  const right = left.slice(0, half).reverse().map(([px, py]) => [-px, py]);
  return [...left, ...right];
}

/** An arch's rise above its springing. @param {number} ow @param {number} pointed */
const archRise = (ow, pointed) => (ow / 2) * Math.sqrt(1 + 2 * Math.max(0, pointed));

/**
 * The wall above one arched opening in the builder's frame: the opening from xa to xb, the arch
 * springing at ys (pointed `p`), the wall up to y1; the front face at z = zf (normal +Z), the back
 * at zb (normal −Z; `back: false` leaves it out), the soffit through the depth between them.
 * @param {MeshBuilder} b
 * @param {THREE.Material} mat
 * @param {{ xa: number, xb: number, ys: number, y1: number, zf: number, zb: number, p?: number,
 *   n?: number, back?: boolean, soffit?: number[], color?: number[] }} o
 * @returns {number[][]} the arch's points (x, y)
 */
function archBay(b, mat, { xa, xb, ys, y1, zf, zb, p = 0.5, n = 10, back = true, soffit = SOFFIT, color }) {
  const [U, V] = b.units(mat);
  const xc = (xa + xb) / 2;
  const arch = archPts(xb - xa, ys, p, n).map(([px, py]) => [px + xc, Math.min(py, y1)]);
  for (let k = 0; k < arch.length - 1; k++) {
    const [x0, y0] = arch[k];
    const [x1, y1a] = arch[k + 1];
    if (y1 - Math.max(y0, y1a) < 1e-4) continue;
    const q = [[x0, y0], [x1, y1a], [x1, y1], [x0, y1]];
    quadN(b, mat, q.map(([px, py]) => [px, py, zf]), [0, 0, 1], (pt) => [pt[0] / U, pt[1] / V], color);
    if (back) quadN(b, mat, q.map(([px, py]) => [px, py, zb]), [0, 0, -1], (pt) => [-pt[0] / U, pt[1] / V], color ? color.map((c) => c * 0.92) : [0.92, 0.92, 0.95]);
  }
  let s = 0;
  for (let k = 0; k < arch.length - 1; k++) {
    const [x0, y0] = arch[k];
    const [x1, y1a] = arch[k + 1];
    const len = Math.hypot(x1 - x0, y1a - y0);
    if (len < 1e-5) continue;
    const mx = (x0 + x1) / 2 - xc;
    const my = (y0 + y1a) / 2 - ys;
    const nl = Math.hypot(mx, my) || 1;
    quadN(b, mat, [[x0, y0, zf], [x1, y1a, zf], [x1, y1a, zb], [x0, y0, zb]], [-mx / nl, -my / nl, 0],
      [[s / U, zf / V], [(s + len) / U, zf / V], [(s + len) / U, zb / V], [s / U, zb / V]], soffit);
    s += len;
  }
  return arch;
}

/**
 * An arch's outline pushed `d` outward (away from its opening), mitred at every point (as GoldTrim's
 * `goldPath` mitres, so a band laid on it nests on the one inside it).
 * @param {number[][]} arch @param {number} d
 * @returns {number[][]}
 */
function offsetArch(arch, d) {
  const n = arch.length;
  /** @type {number[][]} */
  const segN = [];
  for (let k = 0; k < n - 1; k++) {
    const dx = arch[k + 1][0] - arch[k][0];
    const dy = arch[k + 1][1] - arch[k][1];
    const l = Math.hypot(dx, dy) || 1;
    segN.push([-dy / l, dx / l]); // the outer side (away from the opening)
  }
  return arch.map((p, k) => {
    const a = segN[Math.max(0, k - 1)];
    const c = segN[Math.min(n - 2, k)];
    let ox = a[0] + c[0];
    let oy = a[1] + c[1];
    const l = Math.hypot(ox, oy) || 1;
    ox /= l;
    oy /= l;
    const m = d / Math.max(0.35, ox * c[0] + oy * c[1]);
    return [p[0] + ox * m, p[1] + oy * m];
  });
}

/**
 * A gold moulding along an arch's head on a wall face (an archivolt): GoldTrim's `goldPath`, a band
 * `w` wide outside the arch's curve (its inner edge the curve), standing a hair proud of the face at
 * z (facing nz = ±1), from springing to springing — rim normals (a rounded moulding), the gold's mid
 * row.
 * @param {MeshBuilder} b @param {THREE.Material} gold @param {number[][]} arch the arch's points,
 *   left springing → crown → right springing (seen from +Z)
 * @param {{ z: number, w: number, nz?: number }} o
 */
function archTrim(b, gold, arch, { z, w, nz = 1 }) {
  const zz = z + nz * 0.012;
  const pts = arch.map(([px, py]) => [px, py, zz]);
  // (goldPath's outward is n × the direction of travel: left to right over the crown facing +Z, right
  // to left facing −Z)
  goldPath(b, gold, nz > 0 ? pts : pts.reverse(), { w, n: [0, 0, nz] });
}

/**
 * A fluted marble column standing on (x, y0, z), `h` tall to the top of its abacus, its shaft `r`
 * in radius: a square plinth block, a gold torus, a fluted shaft with a slight taper, a flared gold
 * capital, a marble abacus.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {number} x @param {number} z @param {number} y0 @param {number} h @param {number} r
 * @param {{ flutes?: boolean, abacus?: boolean }} [o]
 */
function column(b, M, x, z, y0, h, r, { flutes = true, abacus = true } = {}) {
  const at = [x, 0, z];
  const pb = clamp(r * 0.55, 0.06, 0.3);
  const tb = clamp(r * 0.42, 0.05, 0.24);
  const ch = clamp(r * 1.05, 0.12, 0.6);
  const ab = abacus ? clamp(r * 0.36, 0.05, 0.2) : 0;
  b.box(M.smooth, [2.5 * r, pb, 2.5 * r], { at: [x, y0 + pb / 2, z], faces: { ny: false } });
  b.lathe(M.gold, [{ y: y0 + pb, r: 1.16 * r }, { y: y0 + pb + tb * 0.5, r: 1.22 * r }, { y: y0 + pb + tb, r: 1.04 * r }], { segments: 12, at });
  const s0 = y0 + pb + tb;
  const s1 = y0 + h - ch - ab;
  b.lathe(M.smooth, [{ y: s0, r }, { y: s0 + (s1 - s0) * 0.33, r }, { y: s1, r: r * 0.87 }], {
    segments: 16, smooth: !flutes, radiusFn: flutes ? (i, j) => (j % 2 ? 0.9 : 1) : undefined, at,
  });
  b.lathe(M.gold, [{ y: s1, r: r * 0.92 }, { y: s1 + ch * 0.28, r: r * 0.94 }, { y: s1 + ch * 0.62, r: r * 1.08 }, { y: s1 + ch, r: r * 1.34 }], { segments: 12, at });
  if (abacus) b.box(M.smooth, [2.85 * r, ab, 2.85 * r], { at: [x, s1 + ch + ab / 2, z], faces: { ny: { color: SHADE } } });
}

/**
 * A slender gothic colonnette on (x, y0, z), `h` tall: a gold base, a plain polished shaft, a gold
 * bell capital.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {number} x @param {number} z @param {number} y0 @param {number} h @param {number} r
 */
function colonnette(b, M, x, z, y0, h, r) {
  const at = [x, 0, z];
  const bh = clamp(r * 0.9, 0.08, 0.24);
  const ch = clamp(r * 1.3, 0.12, 0.34);
  b.lathe(M.gold, [{ y: y0, r: r * 1.5 }, { y: y0 + bh * 0.55, r: r * 1.45 }, { y: y0 + bh, r: r * 1.08 }], { segments: 8, at });
  b.lathe(M.smooth, [{ y: y0 + bh, r }, { y: y0 + h - ch, r: r * 0.93 }], { segments: 8, at });
  b.lathe(M.gold, [{ y: y0 + h - ch, r: r * 0.97 }, { y: y0 + h - ch * 0.4, r: r * 1.18 }, { y: y0 + h, r: r * 1.55 }], { segments: 8, at });
}

/**
 * A gothic pinnacle on (x, y0, z): a square polished shaft, a gold band (0.10, its top at the
 * spirelet's foot), a four-sided spirelet, a gold ball; `w` across, `h` tall.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {number} x @param {number} y0 @param {number} z @param {number} w @param {number} h
 */
function pinnacle(b, M, x, y0, z, w, h) {
  const sh = h * 0.4;
  b.box(M.smooth, [w, sh, w], { at: [x, y0 + sh / 2, z], faces: { ny: false } });
  goldBar(b, M.gold, [w + 0.03, 0.1, w + 0.03], { at: [x, y0 + sh - 0.03, z], faces: { ny: false } });
  b.lathe(M.smooth, [{ y: y0 + sh + 0.02, r: w * 0.74 }, { y: y0 + h * 0.93, r: 0.012 }], { segments: 4, phase: Math.PI / 4, smooth: false, at: [x, 0, z] });
  sphere(b, M.gold, x, y0 + h * 0.95, z, clamp(w * 0.17, 0.035, 0.12), { segments: 6 });
}

/**
 * A faceted lathe (outward) whose texture runs along its meridians: each facet between two meridians
 * carries `across` texture repeats across it, the texture's rows following the profile — a gilded
 * dome's or spire's gores (the `gold` texture's bands become ribs converging on the crown, where a
 * plain lathe would stack them into rings). Smooth round: each vertex's normal radial at its own
 * meridian and, along the profile, square to the mean of its two neighbouring slopes (a dome's
 * curve, as `MeshBuilder.lathe`'s smooth normals) — the gores stay painted, the facets shade round.
 * @param {MeshBuilder} b @param {THREE.Material} mat
 * @param {{ y: number, r: number }[]} rings bottom → top
 * @param {{ segments?: number, phase?: number, at?: number[], across?: number,
 *   colorFn?: (i: number, j: number) => number[] }} [o]
 */
function goreLathe(b, mat, rings, { segments = 16, phase = 0, at = [0, 0, 0], across = 0.5, colorFn } = {}) {
  const [U] = b.units(mat);
  const V = [0];
  for (let i = 1; i < rings.length; i++) V.push(V[i - 1] + Math.hypot(rings[i].r - rings[i - 1].r, rings[i].y - rings[i - 1].y));
  const P = (i, j) => {
    const a = phase + (j / segments) * Math.PI * 2;
    return [at[0] + Math.cos(a) * rings[i].r, at[1] + rings[i].y, at[2] - Math.sin(a) * rings[i].r];
  };
  // the profile's normal at each ring: [radial, up], square to the slope between its neighbours
  const prof = rings.map((_, i) => {
    const lo = rings[Math.max(0, i - 1)];
    const hi = rings[Math.min(rings.length - 1, i + 1)];
    const dy = hi.y - lo.y;
    const dr = lo.r - hi.r;
    const l = Math.hypot(dy, dr) || 1;
    return [dy / l, dr / l];
  });
  const N = (i, j) => {
    const a = phase + (j / segments) * Math.PI * 2;
    return [Math.cos(a) * prof[i][0], prof[i][1], -Math.sin(a) * prof[i][0]];
  };
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const v0 = (j % 2) * across;
      b.quad(mat, [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)],
        [[V[i] / U, v0], [V[i] / U, v0 + across], [V[i + 1] / U, v0 + across], [V[i + 1] / U, v0]],
        { normals: [N(i, j), N(i, j + 1), N(i + 1, j + 1), N(i + 1, j)], color: colorFn ? colorFn(i, j) : undefined });
    }
  }
}

/**
 * The `gold` texture's even bright band (v at canvas row 9's centre, #f5ce78: a rib's bright gold);
 * the planes read GoldTrim's `GOLD_MID_V` (row 5's centre, the even deep polished gold #d6a244).
 * Both at a texel's centre, never on a row boundary (the ribs read 0.4375, rows 8 | 9, before the
 * gilding pass).
 */
const GOLD_BRIGHT_V = 0.40625;

/**
 * A faceted cone or spire of polished gold (a gazebo's roof, a tower's): facets of one even gold (the
 * texture's mid-tone band), every other a shade deeper, brightening toward the tip, shaded round
 * (each vertex's normal radial at its own meridian, square to its frustum's slope: smooth round, the
 * eaves' flare still a crease), and a bright gold rib down every edge — clean planes and thin precise
 * lines, as the city's gold is.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {{ y: number, r: number }[]} rings bottom → top
 * @param {{ segments?: number, phase?: number, at?: number[], rib?: number }} [o]
 */
function goldSpire(b, M, rings, { segments = 8, phase = 0, at = [0, 0, 0], rib = 0.06 } = {}) {
  const ang = (j) => phase + (j / segments) * Math.PI * 2;
  const P = (i, j) => [at[0] + Math.cos(ang(j)) * rings[i].r, at[1] + rings[i].y, at[2] - Math.sin(ang(j)) * rings[i].r];
  const n = rings.length;
  const mid = [[0.3, GOLD_MID_V], [0.7, GOLD_MID_V], [0.7, GOLD_MID_V + 0.004], [0.3, GOLD_MID_V + 0.004]];
  for (let i = 0; i < n - 1; i++) {
    const k = 0.86 + 0.14 * ((i + 0.5) / (n - 1));
    const dy = rings[i + 1].y - rings[i].y;
    const dr = rings[i].r - rings[i + 1].r;
    const l = Math.hypot(dy, dr) || 1;
    const N = (j) => [(Math.cos(ang(j)) * dy) / l, dr / l, (-Math.sin(ang(j)) * dy) / l];
    for (let j = 0; j < segments; j++) {
      const s = j % 2 ? 0.9 : 1;
      // (a deep, warm gold: the plain band lit by the sun reads lemon without it)
      b.quad(M.gold, [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)], mid, { normals: [N(j), N(j + 1), N(j + 1), N(j)], color: [k * s * 0.96, k * s * 0.84, k * s * 0.66] });
    }
  }
  const bright = (p) => [p[0] * 0.1, GOLD_BRIGHT_V];
  for (let j = 0; j < segments; j++) {
    const a = ang(j);
    const t = [-Math.sin(a) * rib / 2, 0, -Math.cos(a) * rib / 2];
    for (let i = 0; i < n - 1; i++) {
      const p0 = P(i, j);
      const p1 = P(i + 1, j);
      const dy = p1[1] - p0[1];
      const dr = rings[i].r - rings[i + 1].r;
      const l = Math.hypot(dy, dr) || 1;
      const nn = [(Math.cos(a) * dy) / l, dr / l, (-Math.sin(a) * dy) / l];
      const o = [nn[0] * 0.014, nn[1] * 0.014, nn[2] * 0.014];
      const w0 = i === n - 2 ? 0.4 : 1;
      quadN(b, M.gold, [
        [p0[0] - t[0] + o[0], p0[1] + o[1], p0[2] - t[2] + o[2]], [p0[0] + t[0] + o[0], p0[1] + o[1], p0[2] + t[2] + o[2]],
        [p1[0] + t[0] * w0 + o[0], p1[1] + o[1], p1[2] + t[2] * w0 + o[2]], [p1[0] - t[0] * w0 + o[0], p1[1] + o[1], p1[2] - t[2] * w0 + o[2]],
      ], nn, bright, [1.08, 1.06, 1.0]);
    }
  }
}

/**
 * A ribbed dome (faceted, every other facet a shade deeper; gold gores: `goreLathe`): from y0 at
 * radius R, `h` tall, its crown open down to `rTop` (a lantern covers it).
 * @param {MeshBuilder} b @param {THREE.Material} mat
 * @param {{ x?: number, z?: number, y0: number, R: number, h: number, rTop?: number, segs?: number,
 *   phase?: number, stripes?: boolean, pointed?: number }} o pointed: > 0 lifts the crown (an ogive)
 * @returns {number} the height of its crown ring
 */
function dome(b, mat, { x = 0, z = 0, y0, R, h, rTop = 0, segs = 16, phase = 0, stripes = true, pointed = 0 }) {
  const top = Math.acos(clamp(rTop / R, 0, 0.98));
  const rings = [];
  const N = 7;
  for (let i = 0; i <= N; i++) {
    const phi = (i / N) * top;
    const lift = pointed * Math.pow(i / N, 2.2);
    rings.push({ y: y0 + (h * (Math.sin(phi) + lift)) / (1 + pointed), r: R * Math.cos(phi) });
  }
  goreLathe(b, mat, rings, { segments: segs, phase, at: [x, 0, z], colorFn: stripes ? (i, j) => (j % 2 ? STRIPE : WHITE) : undefined });
  return rings[N].y;
}

/**
 * A lantern on a dome's crown at (x, y0, z): a moulded base, a glowing drum ringed by little
 * columns, a gold cornice, a small gold cupola and a needle finial.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {number} x @param {number} y0 @param {number} z @param {number} rl the drum's radius
 * @returns {number} the top of the finial
 */
function lanternTop(b, M, x, y0, z, rl) {
  const at = [x, 0, z];
  b.lathe(M.smooth, [{ y: y0 - 0.1, r: rl * 1.28 }, { y: y0 + 0.07, r: rl * 1.28 }, { y: y0 + 0.07, r: rl * 0.9 }], { segments: 8, smooth: false, at });
  const hh = rl * 1.45;
  b.lathe(M.goldGlow, [{ y: y0 + 0.07, r: rl * 0.86 }, { y: y0 + 0.07 + hh, r: rl * 0.86 }], { segments: 8, at });
  const pr = clamp(rl * 0.12, 0.03, 0.1);
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    b.box(M.smooth, [pr * 2, hh, pr * 2], { at: [x + Math.cos(a) * rl, y0 + 0.07 + hh / 2, z - Math.sin(a) * rl] });
  }
  const yc = y0 + 0.07 + hh;
  b.lathe(M.gold, [{ y: yc, r: rl * 1.18 }, { y: yc + 0.08, r: rl * 1.18 }, { y: yc + 0.08, r: rl * 0.96 }], { segments: 8, smooth: false, at });
  const yd = dome(b, M.gold, { x, z, y0: yc + 0.08, R: rl * 0.96, h: rl * 0.9, segs: 8, stripes: false });
  const fs = clamp(rl * 2.2, 0.6, 2.4);
  goldFinial(b, M, x, yd - 0.02, z, fs);
  return yd + 0.52 * fs;
}

/**
 * A round (or polygonal) podium: a lower step, its tread, an upper step with a thin gold line at its
 * edge, the floor of `paving` (planar UVs). The floor is at h1 + h2.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {{ R: number, h1?: number, h2?: number, step?: number, segs?: number, phase?: number, smooth?: boolean }} o
 */
function podium(b, M, { R, h1 = 0.14, h2 = 0.14, step = 0.36, segs = 24, phase = 0, smooth = true }) {
  const o = { segments: segs, phase, smooth };
  b.lathe(M.marble, [{ y: -0.3, r: R + step }, { y: h1, r: R + step }], o);
  b.lathe(M.smooth, [{ y: h1, r: R + step }, { y: h1, r: R }], { ...o, smooth: false });
  b.lathe(M.marble, [{ y: h1, r: R }, { y: h1 + h2 - 0.04, r: R }], o);
  b.lathe(M.gold, [{ y: h1 + h2 - 0.04, r: R + 0.01 }, { y: h1 + h2, r: R + 0.01 }], { ...o, capTop: M.paving });
}

/**
 * World walk rects that cover a disc of radius r at (x, z) (a square and a cross), at height y.
 * @returns {{ minX: number, maxX: number, minZ: number, maxZ: number, y: number }[]}
 */
function discRects(x, z, r, y) {
  const a = r * 0.7;
  const l = r * 0.92;
  const s = r * 0.38;
  return [[a, a], [l, s], [s, l]].map(([hx, hz]) => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, y }));
}

/**
 * The edge of a pane's painted opening (`PANE_OPENINGS`; in the pane's fit UVs a canvas pixel (px, py)
 * lies at x = cx + (px / 16 − ½)·w, y = y0 + (1 − py / 32)·h), traced up its left jamb from the
 * pane's foot, over its head (round, or pointed: two arcs meeting at the apex) and down its right
 * jamb: left to right over the crown, so GoldTrim's `goldPath` lays its band outward of it.
 * @param {PaneOpening} o
 * @param {number} cx @param {number} y0 @param {number} w @param {number} h the pane
 * @param {number} [n] the head's segments (even)
 * @returns {number[][]} the points [x, y]
 */
function paneOutline(o, cx, y0, w, h, n = 10) {
  /** @type {number[][]} */
  const head = [];
  if (o.R > 0) {
    // the left arc about (cx + e, ys) from the springing (cx − a, ys) up to the apex on cx, the right
    // arc about (cx − e, ys) down from the apex to (cx + a, ys)
    const e = o.R - o.a;
    const ap = Math.acos(-e / o.R);
    const half = n / 2;
    for (let k = 0; k <= half; k++) {
      const f = Math.PI + (ap - Math.PI) * (k / half);
      head.push([o.cx + e + o.R * Math.cos(f), o.ys - o.R * Math.sin(f)]);
    }
    for (let k = 1; k <= half; k++) {
      const f = (Math.PI - ap) * (1 - k / half);
      head.push([o.cx - e + o.R * Math.cos(f), o.ys - o.R * Math.sin(f)]);
    }
  } else {
    for (let k = 0; k <= n; k++) {
      const t = Math.PI * (1 - k / n);
      head.push([o.cx + o.a * Math.cos(t), o.ys - o.a * Math.sin(t)]);
    }
  }
  const X = (px) => cx + (px / 16 - 0.5) * w;
  const Y = (py) => y0 + (1 - py / 32) * h;
  return [[X(o.cx - o.a), y0], ...head.map(([px, py]) => [X(px), Y(py)]), [X(o.cx + o.a), y0]];
}

/**
 * A window in the builder's frame, its face at z = 0 toward +Z, centred on cx, its sill on y0: the
 * pane (`window` or `glass`: the texture paints the arched light, a gold rim and its marble corners;
 * fit UVs, so `h` ≈ 2 × `w` keeps its pixels square), a gold surround — one rounded moulding
 * (GoldTrim's `goldPath`) up the opening's jambs and round its painted head (`PANE_OPENINGS`), over
 * the painted rim, as wide as the old surround (the pane's painted border and the polished jamb
 * beside it) within `GOLD_EDGE.min` … `GOLD_EDGE.line`, 0.018 proud of the face —, a sill and a
 * hood moulding with a gold keystone.
 * @param {MeshBuilder} b @param {SkyMaterials} M @param {THREE.Material} pane
 * @param {{ cx?: number, y0: number, w: number, h: number, sill?: boolean, hood?: boolean }} o
 */
function paneWindow(b, M, pane, { cx = 0, y0, w, h, sill = true, hood = true }) {
  const x0 = cx - w / 2;
  const x1 = cx + w / 2;
  b.quad(pane, [[x0, y0, 0.006], [x1, y0, 0.006], [x1, y0 + h, 0.006], [x0, y0 + h, 0.006]], [[0, 0], [1, 0], [1, 1], [0, 1]], { normals: [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]] });
  const fw = clamp(w * 0.08, 0.04, 0.09);
  const opening = pane === M.glass ? PANE_OPENINGS.sky_glass : PANE_OPENINGS.sky_window;
  const wg = clamp(w / 8 + fw, GOLD_EDGE.min, GOLD_EDGE.line);
  goldPath(b, M.gold, paneOutline(opening, cx, y0, w, h).map(([px, py]) => [px, py, 0.018]), { w: wg, n: [0, 0, 1] });
  if (sill) b.box(M.smooth, [w + 2 * fw + 0.12, 0.07, 0.14], { at: [cx, y0 - 0.035, 0.07], faces: { ny: { color: SHADE }, nz: false } });
  if (hood) {
    b.box(M.smooth, [w + 2 * fw + 0.16, 0.08, 0.12], { at: [cx, y0 + h + 0.04, 0.06], faces: { ny: { color: SHADE }, nz: false } });
    b.box(M.gold, [0.1, 0.15, 0.04], { at: [cx, y0 + h + 0.03, 0.135], faces: { nz: false } });
  }
}

/**
 * Window sizes for a wall `avail` units tall over a sill and `wMax` wide: one window ≈ twice as tall
 * as wide (the textures' 1 × 2), or two tiers when the wall is tall.
 * @param {number} avail @param {number} wMax
 * @returns {{ w: number, h: number, tiers: number, gap: number }}
 */
function windowFit(avail, wMax) {
  const tiers = avail > 2 * 2.25 * wMax + 0.9 ? 2 : 1;
  const gap = tiers > 1 ? 0.9 : 0;
  const hEach = (avail - gap) / tiers;
  const w = Math.min(wMax, hEach / 2.05);
  return { w, h: Math.min(hEach, w * 2.25), tiers, gap };
}

/**
 * An arched door in the builder's frame (its face at z = 0 toward +Z, centred on cx, its sill on
 * y0): a bronze-gold leaf (world UVs) cut to a pointed head with a parting line and two studs, a
 * gold surround (its jambs GoldTrim's `goldBar`s, rounded on their long edges, under a gold
 * archivolt as wide as they are), a gold keystone, a step.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {{ cx?: number, y0: number, w: number, h: number, step?: boolean }} o
 */
function archDoor(b, M, { cx = 0, y0, w, h, step = true }) {
  const p = 0.3;
  const rise = Math.min(archRise(w, p), h * 0.45);
  const ys = y0 + h - rise;
  const arch = archPts(w, ys, p, 8).map(([px, py]) => [px + cx, py]);
  const outline = [[cx - w / 2, y0], [cx + w / 2, y0], ...arch.slice().reverse()];
  b.poly(M.gold, outline.map(([px, py]) => [px, py, 0.006]), { uAxis: [1, 0, 0], vAxis: [0, 1, 0], normal: [0, 0, 1], color: DOOR });
  b.box(M.gold, [0.025, ys - y0, 0.02], { at: [cx, (y0 + ys) / 2, 0.016], color: [0.5, 0.42, 0.34], faces: { nz: false } });
  for (const sx of [-1, 1]) sphere(b, M.gold, cx + sx * 0.1, y0 + h * 0.45, 0.03, 0.035, { segments: 6 });
  const fw = clamp(w * 0.1, 0.07, 0.13);
  for (const sx of [-1, 1]) goldBar(b, M.gold, [fw, ys - y0, 0.08], { at: [cx + sx * (w / 2 + fw / 2), (y0 + ys) / 2, 0.04], faces: { ny: false, nz: false } });
  archTrim(b, M.gold, arch, { z: 0.06, w: fw });
  b.box(M.gold, [fw * 1.3, fw * 2.4, 0.06], { at: [cx, y0 + h + fw * 0.8, 0.08] });
  if (step) b.box(M.smooth, [w + 0.5, 0.12, 0.42], { at: [cx, y0 - 0.06, 0.21], faces: { ny: false } });
}

/**
 * A pointed gable (a wimperg) standing on y0 over [−w/2, w/2] at the front plane zf, `t` thick,
 * `gh` tall: polished faces, gold rakes along its slopes (0.10 inside the edges, mitred at the apex,
 * their feet cut level: GoldTrim's `goldPath`; with gold crockets: the gothic gables), a gold
 * compass-star crest, a gold finial. A deep one (`t`) is a pediment roof (a portico's).
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {{ w: number, y0: number, gh: number, zf: number, t?: number, cx?: number, crest?: boolean, crockets?: boolean }} o
 */
function gable(b, M, { w, y0, gh, zf, t = 0.24, cx = 0, crest = true, crockets = true }) {
  const S = M.smooth;
  const [U, V] = b.units(S);
  const L = [cx - w / 2, y0];
  const R = [cx + w / 2, y0];
  const A = [cx, y0 + gh];
  const uv = (p) => [p[0] / U, p[1] / V];
  triN(b, S, [...L, zf], [...R, zf], [...A, zf], [0, 0, 1], uv);
  triN(b, S, [...L, zf - t], [...R, zf - t], [...A, zf - t], [0, 0, -1], uv, [0.9, 0.9, 0.94]);
  const sl = Math.hypot(w / 2, gh);
  for (const [P0, sgn] of /** @type {[number[], number][]} */ ([[L, -1], [R, 1]])) {
    const n = [sgn * gh / sl, (w / 2) / sl, 0];
    quadN(b, S, [[...P0, zf], [...A, zf], [...A, zf - t], [...P0, zf - t]], n, (p) => [p[2] / U, (p[1] + p[0] * sgn) / V]);
    // crockets: small gold buds along the slope
    const inward = [-sgn * gh / sl, -(w / 2) / sl];
    const nC = crockets ? Math.floor(sl / 0.5) : 0;
    for (let k = 1; k < nC; k++) {
      const t0 = k / nC;
      const cxk = P0[0] + (A[0] - P0[0]) * t0 - inward[0] * 0.07;
      const cyk = P0[1] + (A[1] - P0[1]) * t0 - inward[1] * 0.07;
      sphere(b, M.gold, cxk, cyk, zf - t / 2, clamp(t * 0.22, 0.04, 0.08), { segments: 6 });
    }
  }
  // the gold rakes along both slopes' front edges, on the face: one band inside the edges (goldPath's
  // outward, travelling right → apex → left facing +Z), mitred at the apex, its feet cut level at y0
  const zt = zf + 0.012;
  goldPath(b, M.gold, [[...R, zt], [...A, zt], [...L, zt]], { w: 0.1, n: [0, 0, 1], cut0: [-1, 0, 0], cut1: [1, 0, 0] });
  if (crest) {
    // a gold compass star in the gable's field
    const c = [cx, y0 + gh * 0.36];
    const Rr = Math.min(w * 0.2, gh * 0.3);
    const pts = [];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const rr = k % 4 === 0 ? Rr : k % 2 === 0 ? Rr * 0.5 : Rr * 0.18;
      pts.push([c[0] + Math.sin(a) * rr, c[1] + Math.cos(a) * rr]);
    }
    for (let k = 0; k < 16; k++) triN(b, M.gold, [c[0], c[1], zf + 0.02], [...pts[k], zf + 0.02], [...pts[(k + 1) % 16], zf + 0.02], [0, 0, 1], (p) => [p[0], p[1]]);
    b.lathe(M.gold, [{ y: -0.02, r: Rr * 1.3 }, { y: 0.02, r: Rr * 1.3 }], { segments: 16, at: [c[0], c[1], zf + 0.005], rot: [Math.PI / 2, 0, 0] });
  }
  goldFinial(b, M, cx, y0 + gh - 0.04, zf - t / 2, clamp(w * 0.35, 0.8, 1.8));
}

/**
 * Turn local colliders into world ones after `f.finish`.
 * @param {PropFactory} f @param {THREE.Object3D} group
 * @param {{ circles: number[][], boxes: number[][] }} c circles [x, z, r], boxes [minX, maxX, minZ, maxZ]
 */
function worldColliders(f, group, { circles, boxes }) {
  /** @type {any[]} */
  const out = [];
  for (const [lx, lz, r] of circles) {
    const p = f.world(group, new THREE.Vector3(lx, 0, lz));
    out.push({ type: 'circle', x: p.x, z: p.z, r });
  }
  for (const [x0, x1, z0, z1] of boxes) out.push(...f.boxColliders(group, x0, x1, z0, z1));
  return out;
}

/** @typedef {{ circles: number[][], boxes: number[][], walk: { rect: number[], y: number }[], emissives: Set<string> }} Out */

const rotationOf = (opts) => (Number.isFinite(opts.rotation) ? opts.rotation : 0);

// =================================================================================================
// Arcades
// =================================================================================================

/**
 * A classical colonnade along local x: a two-step stylobate (a walk surface), fluted columns with
 * gold bases and capitals (one row, two when deep), an entablature (architrave, a gold band, a frieze
 * with gold medallions over the columns, a cornice) and a roof terrace with a balustrade.
 * @param {MeshBuilder} b @param {SkyMaterials} M @param {number} L @param {number} H @param {number} D @param {Out} out
 */
function colonnade(b, M, L, H, D, out) {
  const st = 0.15;
  const sty = 2 * st;
  b.box(M.marble, [L + 0.7, st + 0.3, D + 0.7], { at: [0, (st - 0.3) / 2, 0], faces: { ny: false, py: M.smooth } });
  b.box(M.marble, [L + 0.36, st, D + 0.36], { at: [0, st * 1.5, 0], faces: { ny: false, py: M.paving } });
  // the gold band round the upper step, its top just under the floor's edge
  goldBar(b, M.gold, [L + 0.38, 0.1, D + 0.38], { at: [0, sty - 0.0625, 0], faces: { ny: false, py: false } });
  out.walk.push({ rect: [-(L + 0.36) / 2, (L + 0.36) / 2, -(D + 0.36) / 2, (D + 0.36) / 2], y: sty });
  const E = clamp(0.2 * H, 0.75, 2.4);
  const ye = H - E;
  const hc = ye - sty;
  const r = clamp(hc / 15.5, 0.14, 0.55);
  const span = L - 1.1;
  const nCol = Math.max(2, Math.round(span / clamp(7.8 * r, 1.2, 4)) + 1);
  const rows = D >= 2.8 ? [D / 2 - 0.55, -(D / 2 - 0.55)] : [0];
  const xs = [];
  for (let i = 0; i < nCol; i++) xs.push(-span / 2 + (i * span) / (nCol - 1));
  for (const rz of rows) {
    for (const cx of xs) {
      column(b, M, cx, rz, sty, hc, r);
      out.circles.push([cx, rz, r * 1.25 + 0.05]);
    }
  }
  // the entablature
  const a1 = ye + 0.36 * E;
  b.box(M.smooth, [L + 0.1, a1 - ye, D], { at: [0, (ye + a1) / 2, 0], faces: { ny: { color: SOFFIT } } });
  b.box(M.smooth, [L + 0.16, 0.1 * E, D + 0.06], { at: [0, a1 - 0.05 * E, 0], faces: { ny: { color: SHADE } } });
  // the gold band (0.14) over the architrave's moulding, clear of the frieze's medallions
  goldBar(b, M.gold, [L + 0.18, 0.14, D + 0.08], { at: [0, a1 + 0.02, 0], faces: { ny: false, py: false } });
  const f1 = H - 0.2 * E;
  b.box(M.smooth, [L + 0.1, f1 - a1 - 0.07, D], { at: [0, (a1 + 0.07 + f1) / 2, 0], faces: { ny: false, py: false } });
  for (const cx of xs) {
    for (const sz of [1, -1]) {
      b.lathe(M.gold, [{ y: -0.015, r: 0.1 + 0.05 * E }, { y: 0.015, r: 0.1 + 0.05 * E }], { segments: 8, at: [cx, (a1 + 0.07 + f1) / 2, sz * (D / 2 + 0.005)], rot: [sz * Math.PI / 2, 0, 0], capTop: true });
    }
  }
  b.box(M.smooth, [L + 0.5, H - f1, D + 0.5], { at: [0, (f1 + H) / 2, 0], faces: { ny: { color: SHADE }, py: M.paving } });
  terraceRail(b, M, (L + 0.5) / 2, (D + 0.5) / 2, { y0: H, h: clamp(0.13 * H, 0.55, 1.0), inset: 0.16 });
}

/**
 * A gothic arcade along local x: pointed arches on clusters of slender colonnettes (one across the
 * depth every ≈ 0.7 u), each arch with a gold archivolt and keystone front and back; a gold string
 * course, a frieze, a cornice, a parapet and a crown of pinnacles over the piers.
 * @param {MeshBuilder} b @param {SkyMaterials} M @param {number} L @param {number} H @param {number} D @param {Out} out
 */
function gothicArcade(b, M, L, H, D, out) {
  const pw = clamp(0.09 * H + 0.25, 0.55, 1.3);
  const nb = Math.max(1, Math.round((L - pw) / clamp(0.42 * H + 0.2, 1.6, 4.4)));
  const bay = (L - pw) / nb;
  const ow = bay - pw;
  const y1 = H - clamp(0.12 * H, 0.5, 1.2);
  let p = 0.5;
  let ys = y1 - 0.3 - archRise(ow, p);
  while (ys < 2.5 && p > 0.15) {
    p -= 0.07;
    ys = y1 - 0.3 - archRise(ow, p);
  }
  ys = Math.max(ys, Math.min(2.5, y1 - 0.6));
  const ih = 0.22; // the impost block
  const rc = clamp(pw * 0.24, 0.09, 0.3);
  const nz = clamp(Math.round(D / 0.7) + 1, 2, 7);
  const zs = [];
  for (let k = 0; k < nz; k++) zs.push(D / 2 - rc - 0.02 - ((D - 2 * rc - 0.04) * k) / (nz - 1));
  const px = [];
  for (let i = 0; i <= nb; i++) px.push(-L / 2 + pw / 2 + i * bay);
  // a low sill under each pier, the colonnettes, the impost
  for (const cx of px) {
    b.box(M.marble, [pw + 0.12, 0.16 + 0.3, D + 0.12], { at: [cx, 0.08 - 0.15, 0], faces: { ny: false } });
    for (const cz of zs) {
      colonnette(b, M, cx, cz, 0.16, ys - ih - 0.16, rc);
      out.circles.push([cx, cz, rc * 1.5 + 0.04]);
    }
    b.box(M.smooth, [pw + 0.1, ih, D + 0.08], { at: [cx, ys - ih / 2, 0], faces: { ny: { color: SOFFIT } } });
    // the wall above the pier, up to the string course
    b.box(M.marble, [pw, y1 - ys, D], { at: [cx, (ys + y1) / 2, 0], faces: { ny: false, py: false } });
  }
  // the arches
  for (let i = 0; i < nb; i++) {
    const xa = px[i] + pw / 2;
    const xb = px[i + 1] - pw / 2;
    const arch = archBay(b, M.marble, { xa, xb, ys, y1, zf: D / 2, zb: -D / 2, p });
    const crown = arch[Math.floor(arch.length / 2)];
    for (const sz of [1, -1]) {
      archTrim(b, M.gold, arch, { z: sz * D / 2, w: 0.1, nz: sz });
      b.box(M.gold, [0.16, 0.3, 0.06], { at: [crown[0], crown[1] + 0.1, sz * (D / 2 + 0.03)] });
    }
  }
  // string course (0.12, clear of the keystones), frieze, cornice (a paved walk), parapets, pinnacles
  // over the piers
  goldBar(b, M.gold, [L + 0.06, 0.12, D + 0.06], { at: [0, y1 + 0.03, 0], faces: { ny: false } });
  const c0 = H - 0.2;
  b.box(M.smooth, [L, c0 - y1 - 0.06, D], { at: [0, (y1 + 0.06 + c0) / 2, 0], faces: { ny: false, py: false } });
  b.box(M.smooth, [L + 0.3, 0.2, D + 0.3], { at: [0, H - 0.1, 0], faces: { ny: { color: SHADE }, py: M.paving } });
  // the crown: a pinnacle over every pier, front and back, a balustrade between them
  const bh = clamp(0.1 * H + 0.15, 0.55, 0.95);
  const pinW = clamp(0.06 * H + 0.06, 0.26, 0.5);
  const pinH = clamp(0.3 * H, 1.2, 3.0);
  const ez = D / 2 + 0.04;
  for (const sz of [1, -1]) {
    for (const cx of px) pinnacle(b, M, cx, H, sz * ez, pinW, pinH);
    for (let i = 0; i < nb; i++) {
      b.push([(px[i] + px[i + 1]) / 2, 0, sz * ez]);
      balustradeGeom(b, M, bay - pinW, { y0: H, h: bh, ends: false, panel: bay });
      b.pop();
    }
  }
  for (const sx of [1, -1]) {
    b.push([sx * (L / 2 - pw / 2), 0, 0], Math.PI / 2);
    balustradeGeom(b, M, 2 * ez - pinW, { y0: H, h: bh, ends: false, panel: 2 * ez, postScale: 1.06 });
    b.pop();
  }
}

/**
 * A grand gate along local x: one pointed archway between two pylons one walks through. The pylons
 * (marble ashlar on polished plinths, gold bands, corner colonnettes, a tall blue lancet each, a
 * cornice, a central spirelet and corner pinnacles); the archway (a gold archivolt and keystone
 * front and back, a deep soffit), a pointed gable over it with a gold compass-star crest and a gold
 * finial. The gate grows taller than `height` when its arch needs it.
 * @param {MeshBuilder} b @param {SkyMaterials} M @param {number} L @param {number} H0 @param {number} D0 @param {Out} out
 */
function grandGate(b, M, L, H0, D0, out) {
  const D = Math.max(D0, 1.4);
  let pw = clamp(0.21 * L, 1.1, 3.8);
  let ow = L - 2 * pw;
  if (ow < 2.4) {
    pw = Math.max(0.7, (L - 2.4) / 2);
    ow = Math.max(1.2, L - 2 * pw);
  }
  // the arch: as pointed as fits under the cornice with a clear passage (≥ 2.9 u at the springing)
  let H = H0;
  let p = 0.55;
  const crownOf = (h) => h - clamp(0.15 * h, 0.8, 2.2);
  let ys = crownOf(H) - archRise(ow, p);
  while (ys < 2.9 && p > 0.15) {
    p -= 0.05;
    ys = crownOf(H) - archRise(ow, p);
  }
  if (ys < 2.9) {
    ys = 2.9;
    while (crownOf(H) < ys + archRise(ow, p)) H += 0.25;
  }
  const crown = ys + archRise(ow, p);
  const wallTop = crown + clamp(0.08 * H, 0.45, 1.2);
  const xo = ow / 2 + pw / 2; // the pylons' centres
  for (const sx of [-1, 1]) {
    const cx = sx * xo;
    b.box(M.smooth, [pw + 0.26, 0.55 + 0.3, D + 0.26], { at: [cx, (0.55 - 0.3) / 2, 0], faces: { ny: false } });
    // gold bands: the plinth's top (its top at the plinth's), the impost at the springing (its front
    // and back 0.03 proud: in front of the blind lancet's panel, 0.02, it was coplanar with, and of the
    // archway's archivolts, 0.012, that spring from it)
    goldBar(b, M.gold, [pw + 0.28, 0.1, D + 0.28], { at: [cx, 0.5, 0], faces: { ny: false, py: false } });
    b.box(M.marble, [pw, H - 0.55, D], { at: [cx, (0.55 + H) / 2, 0], faces: { ny: false, py: false }, cutsT: [ys - 0.55] });
    goldBar(b, M.gold, [pw + 0.04, 0.14, D + 0.06], { at: [cx, ys, 0], faces: { ny: false } });
    // corner colonnettes up the pylon's front and back
    for (const sz of [1, -1]) {
      for (const ex of [cx - pw / 2 + 0.11, cx + pw / 2 - 0.11]) colonnette(b, M, ex, sz * (D / 2 + 0.06), 0.55, H - 0.95, 0.09);
    }
    // on the pylon's front (and back): a tall blind lancet — a polished panel under a pointed head
    // with a gold archivolt, gold fillets up its sides (both 0.10: one outline), a gold sill bar —
    // with a blue window high in it
    const bw = clamp(pw * 0.56, 0.7, 2.0);
    const b0 = Math.min(1.4, ys * 0.5);
    const bTop = H - 0.75;
    const lw = clamp(bw * 0.62, 0.42, 1.2);
    for (const sz of [1, -1]) {
      b.push([cx, 0, sz * D / 2], sz > 0 ? 0 : Math.PI);
      const bys = bTop - archRise(bw, 0.5);
      if (bys > b0 + 0.6) {
        const head = archPts(bw, bys, 0.5, 10);
        const panel = [[-bw / 2, b0], [bw / 2, b0], ...head.slice().reverse()];
        b.poly(M.smooth, panel.map(([px, py]) => [px, py, 0.02]), { uAxis: [1, 0, 0], vAxis: [0, 1, 0], normal: [0, 0, 1], color: [0.97, 0.97, 0.99] });
        archTrim(b, M.gold, head, { z: 0.02, w: 0.1 });
        for (const ex of [-1, 1]) goldBar(b, M.gold, [0.1, bys - b0, 0.03], { at: [ex * (bw / 2 + 0.05), (b0 + bys) / 2, 0.025], faces: { nz: false } });
        goldBar(b, M.gold, [bw + 0.26, 0.12, 0.06], { at: [0, b0, 0.03], faces: { nz: false } });
        const lh = Math.min(lw * 2.2, bys - b0 - 0.4);
        if (lh > 0.8) {
          b.push([0, 0, 0.02]);
          paneWindow(b, M, M.glass, { y0: bys - lh + Math.min(0.35, archRise(bw, 0.5) * 0.3), w: lw, h: lh, hood: false });
          b.pop();
        }
      }
      b.pop();
    }
    out.emissives.add('glass');
    // the cornice, a central spirelet, corner pinnacles
    b.box(M.smooth, [pw + 0.36, 0.24, D + 0.36], { at: [cx, H - 0.12, 0], faces: { ny: { color: SHADE } } });
    goldBar(b, M.gold, [pw + 0.38, 0.1, D + 0.38], { at: [cx, H - 0.3, 0], faces: { ny: false, py: false } });
    const sw = Math.min(pw, D) * 0.46;
    const sh = clamp(H * 0.42, 1.6, 6);
    b.lathe(M.smooth, [{ y: H, r: sw * 0.62 }, { y: H + 0.5, r: sw * 0.62 }], { segments: 8, phase: Math.PI / 8, smooth: false, at: [cx, 0, 0] });
    b.lathe(M.gold, [{ y: H + 0.5, r: sw * 0.66 }, { y: H + 0.56, r: sw * 0.66 }], { segments: 8, phase: Math.PI / 8, smooth: false, at: [cx, 0, 0] });
    b.lathe(M.smooth, [{ y: H + 0.56, r: sw * 0.64 }, { y: H + 0.56 + sh * 0.3, r: sw * 0.42 }, { y: H + 0.56 + sh, r: 0.02 }], { segments: 8, phase: Math.PI / 8, smooth: false, at: [cx, 0, 0] });
    goldFinial(b, M, cx, H + 0.5 + sh, 0, clamp(sh * 0.3, 0.8, 2));
    for (const ex of [-1, 1]) for (const ez of [-1, 1]) pinnacle(b, M, cx + ex * (pw / 2 + 0.05), H, ez * (D / 2 + 0.05), 0.26, clamp(H * 0.17, 0.9, 2.4));
    out.boxes.push([cx - pw / 2 - 0.13, cx + pw / 2 + 0.13, -D / 2 - 0.13, D / 2 + 0.13]);
  }
  // the archway: its wall, archivolts and keystones, the soffit; a cornice over it, the gable
  const arch = archBay(b, M.marble, { xa: -ow / 2, xb: ow / 2, ys, y1: wallTop, zf: D / 2, zb: -D / 2, p, n: 14 });
  // a triple archivolt of gold: three mouldings side by side (0.12, 0.18, 0.10), each rounded
  const ring2 = offsetArch(arch, 0.12);
  const ring3 = offsetArch(arch, 0.3);
  for (const sz of [1, -1]) {
    // (the back face's outline is the same arch seen from behind)
    archTrim(b, M.gold, arch, { z: sz * D / 2, w: 0.12, nz: sz });
    archTrim(b, M.gold, ring2, { z: sz * D / 2, w: 0.18, nz: sz });
    archTrim(b, M.gold, ring3, { z: sz * D / 2, w: 0.1, nz: sz });
    b.box(M.gold, [0.3, 0.56, 0.1], { at: [0, crown + 0.16, sz * (D / 2 + 0.05)] });
  }
  b.box(M.smooth, [ow + 0.06, 0.22, D + 0.24], { at: [0, wallTop + 0.11, 0], faces: { ny: { color: SHADE }, py: M.paving } });
  // the gable rises between the pylons' spirelets, steep (≈ 45°)
  const gh = Math.min(ow * 0.5, H + clamp(H * 0.42, 1.6, 6) * 0.7 - wallTop);
  if (gh > 0.6) gable(b, M, { w: ow + 0.2, y0: wallTop + 0.22, gh, zf: D / 2 + 0.12, t: 0.3 });
}

/**
 * The sky city's arcades (`arcade`, SKY_CITY.md §4.2): run along local x (centred), front +Z.
 * Kinds: `colonnade` (classical: fluted columns on a stepped stylobate, an entablature with a gold
 * band, a roof terrace with a balustrade), `arcade` (gothic: pointed arches on slender colonnettes,
 * gold archivolts and keystones, a crown of pinnacles), `gate` (one grand pointed archway between
 * pylons, one walks through it: no collider in the opening). opts: kind, length (12, 3–40),
 * height (5, 2.5–12: the cornice; a gate grows taller when its arch needs it), depth (1.6, 0.8–6),
 * rotation, seed. Colliders: a circle per column (the colonnade and the arcade), the gate's two
 * pylons (boxes). The colonnade's stylobate is a walk surface 0.3 u up (`walkRects`).
 * @param {PropFactory} f
 * @param {number} x @param {number} y ground height @param {number} z
 * @param {{ kind?: string, length?: number, height?: number, depth?: number, rotation?: number, seed?: number, id?: string }} [opts]
 * @returns {PropResult}
 */
export function buildArcade(f, x, y, z, opts = {}) {
  const kind = ARCADE_KINDS.includes(opts.kind) ? opts.kind : 'colonnade';
  const L = optNum(opts.length, 12, 3, 40);
  const H = optNum(opts.height, 5, 2.5, 12);
  const D = optNum(opts.depth, 1.6, 0.8, 6);
  const M = skyMaterials(f);
  const b = f.builder(groundAO(0.9, 0.64));
  /** @type {Out} */
  const out = { circles: [], boxes: [], walk: [], emissives: new Set() };
  if (kind === 'gate') grandGate(b, M, L, H, D, out);
  else if (kind === 'arcade') gothicArcade(b, M, L, H, D, out);
  else colonnade(b, M, L, H, D, out);
  const group = f.finish(b, `arcade:${kind}`, x, y, z, rotationOf(opts));
  /** @type {PropParts} */
  const parts = { colliders: worldColliders(f, group, out) };
  if (kind === 'gate') parts.emissives = [glow(M.glass, 'glass')];
  if (out.walk.length) parts.walkRects = out.walk.flatMap(({ rect, y: h }) => f.localRects(group, rect[0], rect[1], rect[2], rect[3]).map((r) => ({ ...r, y: y + h })));
  return f.result(group, parts);
}

// =================================================================================================
// Pavilions
// =================================================================================================

/**
 * An entablature ring at radius `ro` (outside) / `ri` (inside) from y0 to y1: the architrave, a gold
 * band, the frieze, a projecting cornice (`over` past ro); the soffit and the ceiling underneath.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {{ y0: number, y1: number, ro: number, ri: number, over?: number, segs?: number, phase?: number, smooth?: boolean }} o
 */
function ringEntablature(b, M, { y0, y1, ro, ri, over = 0.24, segs = 24, phase = 0, smooth = true }) {
  const o = { segments: segs, phase, smooth };
  const E = y1 - y0;
  const a1 = y0 + 0.38 * E;
  const c0 = y1 - 0.22 * E;
  b.lathe(M.smooth, [{ y: y0, r: ro }, { y: a1, r: ro }], o);
  b.lathe(M.gold, [{ y: a1, r: ro + 0.012 }, { y: a1 + 0.07, r: ro + 0.012 }], o);
  b.lathe(M.smooth, [{ y: a1 + 0.07, r: ro }, { y: c0, r: ro }], o);
  b.lathe(M.smooth, [{ y: c0, r: ro }, { y: c0, r: ro + over }], { ...o, smooth: false, color: SHADE });
  b.lathe(M.smooth, [{ y: c0, r: ro + over }, { y: y1, r: ro + over }], o);
  b.lathe(M.smooth, [{ y: y1, r: ro + over }, { y: y1, r: ri }], { ...o, smooth: false });
  // the inside (faces inward) and the soffit, the ceiling
  b.lathe(M.smooth, [{ y: y1, r: ri }, { y: y0, r: ri }], { ...o, color: [0.86, 0.86, 0.9] });
  b.lathe(M.smooth, [{ y: y0, r: ri }, { y: y0, r: ro }], { ...o, smooth: false, color: SOFFIT });
  b.lathe(M.smooth, [{ y: y0 + 0.02, r: 0.02 }, { y: y0 + 0.02, r: ri }], { ...o, smooth: false, color: DEEP });
}

/**
 * The rotunda: a round two-step podium (its floor a walk surface), a ring of fluted columns (an
 * opening between two of them faces +Z), a round entablature with a gold band, a ribbed gold dome
 * on a low drum, a glowing lantern and a needle finial.
 * @param {MeshBuilder} b @param {SkyMaterials} M @param {number} R @param {number} H @param {Out} out
 */
function rotunda(b, M, R, H, out) {
  const fl = 0.28;
  const segs = clamp(Math.round(R * 9), 20, 48);
  podium(b, M, { R: R + 0.05, segs });
  out.walk.push({ rect: [0, 0, R + 0.05], y: fl });
  const E = clamp(0.13 * H, 0.5, 1.5);
  const ye = H - E;
  const hc = ye - fl;
  const r = clamp(hc / 16, 0.12, 0.42);
  const Rc = R - 0.25 - r;
  const N = 2 * clamp(Math.round((Math.PI * Rc) / clamp(5.4 * r, 0.9, 2.4)), 3, 10);
  for (let k = 0; k < N; k++) {
    const th = Math.PI / N + (2 * Math.PI * k) / N;
    const cx = Rc * Math.sin(th);
    const cz = Rc * Math.cos(th);
    column(b, M, cx, cz, fl, hc, r);
    out.circles.push([cx, cz, r * 1.25 + 0.05]);
  }
  const ro = Rc + r * 1.5;
  const ri = Rc - r * 1.5;
  ringEntablature(b, M, { y0: ye, y1: H, ro, ri, segs });
  // the drum (with a gold line) and the dome, the lantern
  const Rd = ro + 0.04;
  b.lathe(M.smooth, [{ y: H, r: Rd }, { y: H + 0.32, r: Rd }], { segments: segs });
  b.lathe(M.gold, [{ y: H + 0.32, r: Rd + 0.012 }, { y: H + 0.38, r: Rd + 0.012 }], { segments: segs });
  const rl = clamp(0.16 * R, 0.28, 1.1);
  const yd = dome(b, M.gold, { y0: H + 0.38, R: Rd, h: clamp(0.62 * Rd, 0.9, 5), rTop: rl * 1.1, segs: Math.min(32, Math.max(16, Math.round(segs / 2) * 2)) });
  lanternTop(b, M, 0, yd, 0, rl);
  out.emissives.add('goldGlow');
}

/**
 * The gazebo: an octagonal podium (a walk surface), eight slender colonnettes at its corners, a
 * pointed arch on every side (gold archivolts and keystones outside), an octagonal frieze with a
 * gold band, a tall gold spire roof with flared eaves and a finial.
 * @param {MeshBuilder} b @param {SkyMaterials} M @param {number} R @param {number} H @param {Out} out
 */
function gazebo(b, M, R, H, out) {
  const fl = 0.28;
  const ph = Math.PI / 8; // a flat side faces +Z
  podium(b, M, { R, segs: 8, phase: ph, smooth: false });
  out.walk.push({ rect: [0, 0, R * Math.cos(Math.PI / 8)], y: fl });
  const Rc = R - 0.34;
  const s8 = 2 * Rc * Math.sin(Math.PI / 8);
  const rc = clamp(0.028 * H + 0.04, 0.09, 0.2);
  const p = 0.5;
  const fz = clamp(0.1 * H, 0.4, 1.0); // the frieze
  const yf = H - fz;
  const ys = Math.max(2.4, yf - 0.16 - archRise(s8, p));
  const t = 0.2;
  // the corners (lathe vertices) and the sides between them
  const corner = (k) => {
    const a = ph + (k * Math.PI) / 4;
    return [Math.cos(a) * Rc, -Math.sin(a) * Rc];
  };
  for (let k = 0; k < 8; k++) {
    const [cx, cz] = corner(k);
    colonnette(b, M, cx, cz, fl, ys - fl, rc);
    out.circles.push([cx, cz, rc * 1.5 + 0.04]);
    const [nx, nz] = corner(k + 1);
    const mx = (cx + nx) / 2;
    const mz = (cz + nz) / 2;
    const yaw = Math.atan2(mx, mz);
    b.push([mx, 0, mz], yaw);
    const arch = archBay(b, M.smooth, { xa: -s8 / 2, xb: s8 / 2, ys, y1: yf, zf: t / 2, zb: -t / 2, p });
    archTrim(b, M.gold, arch, { z: t / 2, w: 0.1 });
    const crown = arch[Math.floor(arch.length / 2)];
    b.box(M.gold, [0.12, 0.22, 0.05], { at: [0, crown[1] + 0.08, t / 2 + 0.025] });
    b.pop();
  }
  // capitals' impost under each spring
  for (let k = 0; k < 8; k++) {
    const [cx, cz] = corner(k);
    b.box(M.smooth, [rc * 2.9, 0.08, rc * 2.9], { at: [cx, ys - 0.04, cz], rot: Math.atan2(cx, cz), faces: { ny: { color: SHADE } } });
  }
  // the frieze ring (octagonal), its gold band, a cornice
  const o8 = { segments: 8, phase: ph, smooth: false };
  // (the sides stand Rc·cos(π/8) from the middle: an octagon lathe's radius for a side at d is d / cos(π/8))
  const ro = Rc + t / 2 / Math.cos(Math.PI / 8);
  const ri = Rc - t / 2 / Math.cos(Math.PI / 8);
  b.lathe(M.smooth, [{ y: yf, r: ro }, { y: H - 0.12, r: ro }], o8);
  b.lathe(M.gold, [{ y: yf, r: ro + 0.015 }, { y: yf + 0.06, r: ro + 0.015 }], o8);
  b.lathe(M.smooth, [{ y: H - 0.12, r: ro + 0.12 }, { y: H, r: ro + 0.12 }], o8);
  b.lathe(M.smooth, [{ y: H - 0.12, r: ro }, { y: H - 0.12, r: ro + 0.12 }], { ...o8, color: SHADE });
  b.lathe(M.smooth, [{ y: H, r: ri }, { y: yf, r: ri }], { ...o8, color: [0.86, 0.86, 0.9] });
  b.lathe(M.smooth, [{ y: yf, r: ri }, { y: yf, r: ro }], { ...o8, color: SOFFIT });
  // the gold spire: flared eaves, a slender needle; its soffit and a ceiling
  const Rr = ro + 0.45;
  const hr = clamp(1.3 * R, 1.8, 9);
  goldSpire(b, M, [{ y: H - 0.05, r: Rr }, { y: H + 0.1 * hr, r: Rr * 0.8 }, { y: H + 0.42 * hr, r: Rr * 0.42 }, { y: H + 0.78 * hr, r: Rr * 0.14 }, { y: H + hr, r: 0.02 }], { segments: 8, phase: ph, rib: 0.1 });
  b.lathe(M.smooth, [{ y: H - 0.05, r: ri }, { y: H - 0.05, r: Rr }], { ...o8, color: DEEP });
  b.lathe(M.gold, [{ y: H - 0.12, r: Rr + 0.01 }, { y: H - 0.04, r: Rr + 0.01 }], o8);
  // the tip: a glowing gold orb in a collar, the finial's needle above it
  const fs = clamp(R * 0.5, 1, 2.6);
  b.lathe(M.gold, [{ y: H + hr - 0.16, r: 0.02 }, { y: H + hr - 0.04, r: 0.09 * fs }, { y: H + hr, r: 0.06 * fs }], { segments: 8 });
  sphere(b, M.goldGlow, 0, H + hr + 0.11 * fs, 0, 0.12 * fs, { segments: 8 });
  goldFinial(b, M, 0, H + hr + 0.2 * fs, 0, fs * 0.8);
  out.emissives.add('goldGlow');
}

/**
 * The shrine: a round marble cella on a podium, polished pilasters with gold capitals, a cornice
 * and a gold band, a gold dome on a drum with a glowing lantern; on its front an aedicule — a deep
 * pointed niche glowing gold where a praying figure stands in silhouette, a gable with a gold crest
 * and finial, corner pinnacles. Enclosed (colliders round its podium and the aedicule).
 * @param {MeshBuilder} b @param {SkyMaterials} M @param {number} R @param {number} H @param {Out} out
 */
function shrine(b, M, R, H, out) {
  const fl = 0.28;
  const Rs = clamp(R * 0.66, 0.9, 5.4);
  const segs = clamp(Math.round(Rs * 10), 16, 40);
  const podR = Math.max(Rs + 0.35, R - 0.3);
  podium(b, M, { R: podR, segs });
  b.lathe(M.marble, [{ y: fl, r: Rs }, { y: H - 0.5, r: Rs }], { segments: segs });
  // pilasters round the cella (none behind the aedicule)
  const nP = 8;
  for (let k = 1; k < nP; k++) {
    const th = (k / nP) * Math.PI * 2;
    if (Math.abs(Math.sin(th)) < 0.2 && Math.cos(th) > 0) continue;
    b.push([Math.sin(th) * Rs, 0, Math.cos(th) * Rs], th);
    b.box(M.smooth, [0.3, H - 0.5 - fl - 0.27, 0.12], { at: [0, fl + 0.15 + (H - 0.5 - fl - 0.27) / 2, 0.02], faces: { ny: false } });
    b.box(M.gold, [0.36, 0.12, 0.16], { at: [0, H - 0.56, 0.03] });
    b.pop();
  }
  // the entablature: a gold band, a cornice
  b.lathe(M.gold, [{ y: H - 0.5, r: Rs + 0.02 }, { y: H - 0.43, r: Rs + 0.02 }], { segments: segs });
  b.lathe(M.smooth, [{ y: H - 0.43, r: Rs }, { y: H - 0.2, r: Rs }], { segments: segs });
  b.lathe(M.smooth, [{ y: H - 0.2, r: Rs }, { y: H - 0.2, r: Rs + 0.22 }], { segments: segs, smooth: false, color: SHADE });
  b.lathe(M.smooth, [{ y: H - 0.2, r: Rs + 0.22 }, { y: H, r: Rs + 0.22 }], { segments: segs });
  b.lathe(M.smooth, [{ y: H, r: Rs + 0.22 }, { y: H, r: Rs * 0.86 }], { segments: segs, smooth: false });
  // the drum, the dome, the lantern
  const Rd = Rs * 0.86;
  b.lathe(M.smooth, [{ y: H, r: Rd }, { y: H + 0.38, r: Rd }], { segments: segs });
  b.lathe(M.gold, [{ y: H + 0.38, r: Rd + 0.012 }, { y: H + 0.44, r: Rd + 0.012 }], { segments: segs });
  const rl = clamp(0.2 * Rs, 0.22, 0.9);
  const yd = dome(b, M.gold, { y0: H + 0.44, R: Rd, h: clamp(0.82 * Rd, 0.8, 5), rTop: rl * 1.1, segs: 16, pointed: 0.18 });
  lanternTop(b, M, 0, yd, 0, rl);
  // the aedicule: piers, the niche (its back glows), the wall over it, a cap, the gable
  const aw = clamp(Rs * 1.15, 1.3, 3.6);
  const ah = clamp(H * 0.74, 2.3, H - 0.4);
  const pwA = clamp(aw * 0.2, 0.26, 0.6);
  const nw = aw - 2 * pwA;
  // the niche's back stands in front of the cella's wall (which is round behind it)
  const dN = clamp(0.32 * nw + 0.45, 0.6, 1.2);
  const zA = Rs + dN + 0.08;
  const zB = Rs * 0.4;
  const dA = zA - zB;
  const sill = fl + 0.32;
  const nTop = fl + ah - 0.32;
  const ns = nTop - archRise(nw, 0.4);
  for (const sx of [-1, 1]) {
    const cx = sx * (aw / 2 - pwA / 2);
    b.box(M.smooth, [pwA, ah, dA], { at: [cx, fl + ah / 2, (zA + zB) / 2], faces: { ny: false } });
    b.box(M.gold, [pwA + 0.03, 0.1, 0.04], { at: [cx, ns, zA + 0.02] });
    colonnette(b, M, sx * (nw / 2 + 0.06), zA + 0.05, sill, ns - sill, 0.07);
  }
  b.box(M.smooth, [nw, sill - fl, dA], { at: [0, (fl + sill) / 2, (zA + zB) / 2], faces: { ny: false } });
  b.box(M.smooth, [nw + 0.1, 0.06, 0.12], { at: [0, sill + 0.03, zA + 0.02] });
  const arch = archBay(b, M.smooth, { xa: -nw / 2, xb: nw / 2, ys: ns, y1: fl + ah, zf: zA, zb: zA - dN, p: 0.4, back: false, soffit: DEEP });
  archTrim(b, M.gold, arch, { z: zA, w: 0.1 });
  // the niche's back (glowing gold) and its jambs
  const back = [[-nw / 2, sill], [nw / 2, sill], ...arch.slice().reverse()].map(([px, py]) => [px, py, zA - dN]);
  b.poly(M.goldGlow, back, { uAxis: [1, 0, 0], vAxis: [0, 1, 0], normal: [0, 0, 1] });
  for (const sx of [-1, 1]) {
    quadN(b, M.smooth, [[sx * nw / 2, sill, zA], [sx * nw / 2, ns, zA], [sx * nw / 2, ns, zA - dN], [sx * nw / 2, sill, zA - dN]], [-sx, 0, 0], (q) => [q[2], q[1]], DEEP);
  }
  quadN(b, M.smooth, [[-nw / 2, sill, zA], [nw / 2, sill, zA], [nw / 2, sill, zA - dN], [-nw / 2, sill, zA - dN]], [0, 1, 0], (q) => [q[0], q[2]], SHADE);
  b.box(M.smooth, [aw + 0.12, 0.2, dA + 0.12], { at: [0, fl + ah + 0.1, (zA + zB) / 2], faces: { ny: { color: SHADE } } });
  // the figure in the niche (a silhouette against the glow)
  // (sized to the niche's height and depth: the robe and mantle reach ≈ 0.46 × s off its middle)
  const fs = clamp(Math.min(((ns - sill) * 0.8) / 2.2, (dN - 0.1) / 0.95), 0.25, 2);
  b.push([0, 0, zA - dN * 0.52]);
  robedFigure(b, M, { y0: sill + 0.06, s: fs, kind: 'prayer', tint: [0.72, 0.72, 0.8] });
  b.pop();
  gable(b, M, { w: aw + 0.1, y0: fl + ah + 0.2, gh: clamp(aw * 0.52, 0.8, 2.6), zf: zA + 0.06, t: 0.26 });
  for (const sx of [-1, 1]) pinnacle(b, M, sx * (aw / 2 - 0.06), fl + ah + 0.2, zA - 0.06, 0.22, clamp(aw * 0.5, 0.8, 1.8));
  // (the podium is in the collider: one stands at its foot, never on its 0.28 u steps)
  out.circles.push([0, 0, podR + 0.36]);
  out.boxes.push([-aw / 2 - 0.05, aw / 2 + 0.05, zB, zA + 0.1]);
  out.emissives.add('goldGlow');
}

/**
 * The sky city's pavilions (`pavilion`, SKY_CITY.md §4.2), rotatable, front +Z. Kinds: `rotunda`
 * (a ring of fluted columns under a gold dome with a lantern; one walks inside), `gazebo` (an
 * octagonal open pavilion of pointed arches under a gold spire; one walks inside), `shrine` (a small
 * enclosed domed shrine with a glowing niche and a statue's silhouette). opts: kind, radius (3,
 * 1.5–8), height (6, 3–14: the entablature's top; the dome or spire rises above it), rotation, seed.
 * Colliders: a circle per column (rotunda, gazebo); the podium and the aedicule (shrine). Walk
 * surfaces: the rotunda's and the gazebo's floors (0.28 u up).
 * @param {PropFactory} f
 * @param {number} x @param {number} y ground height @param {number} z
 * @param {{ kind?: string, radius?: number, height?: number, rotation?: number, seed?: number, id?: string }} [opts]
 * @returns {PropResult}
 */
export function buildPavilion(f, x, y, z, opts = {}) {
  const kind = PAVILION_KINDS.includes(opts.kind) ? opts.kind : 'rotunda';
  const R = optNum(opts.radius, 3, 1.5, 8);
  const H = optNum(opts.height, 6, 3, 14);
  const M = skyMaterials(f);
  const b = f.builder(groundAO(0.9, 0.64));
  /** @type {Out} */
  const out = { circles: [], boxes: [], walk: [], emissives: new Set() };
  if (kind === 'gazebo') gazebo(b, M, R, H, out);
  else if (kind === 'shrine') shrine(b, M, R, H, out);
  else rotunda(b, M, R, H, out);
  const group = f.finish(b, `pavilion:${kind}`, x, y, z, rotationOf(opts));
  /** @type {PropParts} */
  const parts = { colliders: worldColliders(f, group, out) };
  if (out.emissives.has('goldGlow')) parts.emissives = [glow(M.goldGlow, 'gold')];
  // the floors are discs about the prop's point: the same whatever the rotation
  if (out.walk.length) parts.walkRects = out.walk.flatMap(({ rect, y: h }) => discRects(x, z, rect[2], y + h));
  return f.result(group, parts);
}

// =================================================================================================
// Villas
// =================================================================================================

/**
 * The round tower house: a moulded plinth, a round ashlar body with gold string courses at every
 * floor (0.12, rounded: GoldTrim's `goldBand`), arched windows glowing at night, a porch with an
 * arched door and a little gable on +Z, a ring balcony with a balustrade on corbels, a corbel table
 * and a cornice under a tall conical roof of gold (`goldSpire`; its slate roof gone since the
 * gilding pass, the draw that chose it kept) with a needle finial.
 * @param {MeshBuilder} b @param {SkyMaterials} M @param {number} W @param {number} Dp @param {number} H @param {RNG} rng @param {Out} out
 */
function towerHouse(b, M, W, Dp, H, rng, out) {
  const rt = clamp((Math.min(W, Dp) / 2) * 0.74, 1.0, 5);
  const segs = 16;
  const phase = -Math.PI / 2 - Math.PI / 16; // a facet's centre faces +Z (facet j at θ = j·π/8 from +Z)
  const o = { segments: segs, phase };
  const base = 0.45;
  b.lathe(M.smooth, [{ y: -0.3, r: rt + 0.24 }, { y: base - 0.08, r: rt + 0.24 }, { y: base, r: rt + 0.06 }], { ...o, smooth: false });
  b.lathe(M.marble, [{ y: base, r: rt }, { y: H - 0.55, r: rt }], { ...o, smooth: false });
  const rf = rt * Math.cos(Math.PI / segs);
  const pwd = clamp(rt * 0.85, 1.4, 2.6);
  const phh = 3.0;
  const porchTop = phh + 0.14 + pwd * 0.4 + 0.4;
  // the balcony (a tower from 7 u up): ≈ 0.6 H, clear of the porch; floor lines every ≈ 3 u below
  // and above it, each a gold string course
  const top = H - 0.6;
  const yb = H >= 7 ? clamp(0.6 * H, porchTop + 0.3, H - 2.7) : 0;
  const lines = [];
  for (let yy = base + 3; yy < (yb || top) - 1.6; yy += 3) lines.push(yy);
  if (yb) {
    lines.push(yb);
    for (let yy = yb + 3; yy < top - 1.6; yy += 3) lines.push(yy);
  }
  for (const yy of lines) {
    if (yy === yb) continue;
    goldBand(b, M.gold, { y: yy - 0.06, h: 0.12, r: rt, proud: 0.015, segments: segs, phase });
  }
  // windows: per storey, on the facets turned to the camera (alternating storey by storey)
  const storeys = [base, ...lines];
  const ww = clamp(rt * 0.32, 0.45, 0.85);
  storeys.forEach((y0, si) => {
    const yTop = si + 1 < storeys.length ? storeys[si + 1] : top;
    const avail = yTop - y0 - 0.8;
    if (avail < 0.8) return;
    const w = Math.min(ww, avail / 2.05);
    const h = Math.min(avail, w * 2.2);
    const sill = y0 + 0.45 + (avail - h) * 0.4;
    const facets = si === 0 ? [3, 13] : si % 2 ? [0, 2, 5, 11, 14] : [0, 3, 13];
    for (const j of facets) {
      if (j === 0 && (y0 === yb || sill < porchTop)) continue;
      const th = (j * Math.PI) / 8;
      b.push([Math.sin(th) * rf, 0, Math.cos(th) * rf], th);
      paneWindow(b, M, M.window, { y0: sill, w, h });
      b.pop();
    }
  });
  out.emissives.add('window');
  // the porch on +Z with the door and a little gable
  const zf = rt + 0.55;
  b.box(M.marble, [pwd, phh - base, zf - rt * 0.6], { at: [0, base + (phh - base) / 2, (zf + rt * 0.6) / 2], faces: { ny: false } });
  b.box(M.smooth, [pwd + 0.2, 0.14, zf - rt * 0.6 + 0.12], { at: [0, phh + 0.07, (zf + rt * 0.6) / 2 + 0.06], faces: { ny: { color: SHADE } } });
  // (the band's back is inside the tower, where the porch's is: no face there)
  goldBar(b, M.gold, [pwd + 0.04, 0.1, zf - rt * 0.6 + 0.02], { at: [0, phh - 0.15, (zf + rt * 0.6) / 2 + 0.01], faces: { ny: false, py: false, nz: false } });
  b.push([0, 0, zf]);
  archDoor(b, M, { y0: base, w: clamp(pwd * 0.5, 0.8, 1.2), h: 2.2 });
  b.pop();
  gable(b, M, { w: pwd + 0.1, y0: phh + 0.14, gh: pwd * 0.4, zf: zf + 0.06, t: 0.2, crest: true });
  out.boxes.push([-pwd / 2 - 0.1, pwd / 2 + 0.1, rt * 0.6, zf + 0.25]);
  // the ring balcony
  if (yb) {
    const rb = rt + 0.62;
    b.lathe(M.smooth, [{ y: yb - 0.16, r: rb }, { y: yb, r: rb }], { ...o, smooth: false });
    b.lathe(M.paving, [{ y: yb, r: rb }, { y: yb, r: rt }], { ...o, smooth: false });
    b.lathe(M.smooth, [{ y: yb - 0.16, r: rt }, { y: yb - 0.16, r: rb }], { ...o, smooth: false, color: SHADE });
    b.lathe(M.gold, [{ y: yb - 0.2, r: rb + 0.01 }, { y: yb - 0.15, r: rb + 0.01 }], { ...o, smooth: false });
    for (let k = 0; k < segs; k++) {
      const th = ((k + 0.5) * Math.PI * 2) / segs;
      b.push([Math.sin(th) * (rt + 0.2), 0, Math.cos(th) * (rt + 0.2)], th);
      b.box(M.smooth, [0.16, 0.3, 0.42], { at: [0, yb - 0.31, 0.04], faces: { ny: { color: SHADE } } });
      b.pop();
    }
    const rr = rb - 0.12;
    const nb = Math.round((Math.PI * 2 * rr) / 0.27);
    for (let k = 0; k < nb; k++) {
      const th = (k / nb) * Math.PI * 2;
      baluster(b, M.smooth, Math.sin(th) * rr, yb, Math.cos(th) * rr, 0.62, 0.07);
    }
    b.lathe(M.gold, [{ y: yb + 0.62, r: rr + 0.1 }, { y: yb + 0.65, r: rr + 0.1 }], { ...o, smooth: false });
    b.lathe(M.smooth, [{ y: yb + 0.65, r: rr + 0.1 }, { y: yb + 0.75, r: rr + 0.1 }, { y: yb + 0.75, r: rr - 0.1 }, { y: yb + 0.65, r: rr - 0.1 }], { ...o, smooth: false });
    // a glazed door onto the balcony
    const dw = clamp(rt * 0.42, 0.6, 1.0);
    b.push([0, 0, rf]);
    paneWindow(b, M, M.window, { y0: yb + 0.02, w: dw, h: Math.min(2.2 * dw, H - 0.8 - yb), sill: false });
    b.pop();
  }
  // the top: a corbel table, a gold band, a cornice; the roof and its finial
  for (let k = 0; k < segs; k++) {
    const th = ((k + 0.5) * Math.PI * 2) / segs;
    b.push([Math.sin(th) * rf, 0, Math.cos(th) * rf], th);
    b.box(M.smooth, [0.2, 0.22, 0.14], { at: [0, H - 0.66, 0.06], faces: { ny: { color: SHADE } } });
    b.pop();
  }
  b.lathe(M.smooth, [{ y: H - 0.55, r: rt + 0.12 }, { y: H - 0.3, r: rt + 0.12 }], { ...o, smooth: false });
  b.lathe(M.smooth, [{ y: H - 0.55, r: rt }, { y: H - 0.55, r: rt + 0.12 }], { ...o, smooth: false, color: SHADE });
  // the gold band (0.12) under the projecting cornice, over the corbel table's cornice
  goldBand(b, M.gold, { y: H - 0.36, h: 0.12, r: rt + 0.12, proud: 0.01, segments: segs, phase });
  b.lathe(M.smooth, [{ y: H - 0.24, r: rt + 0.24 }, { y: H, r: rt + 0.24 }], { ...o, smooth: false });
  b.lathe(M.smooth, [{ y: H - 0.24, r: rt + 0.13 }, { y: H - 0.24, r: rt + 0.24 }], { ...o, smooth: false, color: SHADE });
  // (the draw that once chose a slate roof, kept: every later random choice is unchanged)
  rng.chance(0.35);
  const hr = clamp(1.9 * rt, 2.4, 11);
  const re = rt + 0.5;
  const cone = [{ y: H - 0.06, r: re }, { y: H + 0.14 * hr, r: rt + 0.08 }, { y: H + 0.5 * hr, r: rt * 0.5 }, { y: H + 0.85 * hr, r: rt * 0.12 }, { y: H + hr, r: 0.02 }];
  goldSpire(b, M, cone, { segments: segs, phase, rib: 0.07 });
  b.lathe(M.smooth, [{ y: H - 0.06, r: rt }, { y: H - 0.06, r: re }], { ...o, smooth: false, color: DEEP });
  b.lathe(M.gold, [{ y: H - 0.12, r: re + 0.01 }, { y: H - 0.04, r: re + 0.01 }], { ...o, smooth: false });
  goldFinial(b, M, 0, H + hr - 0.15, 0, clamp(rt * 0.9, 1.2, 3));
  out.circles.push([0, 0, rt + 0.26]);
}

/**
 * The hall: a rectangular marble hall on a plinth with steps to an arched portal, polished
 * pilasters with gold capitals between tall arched windows of blue glass (two tiers when tall), a
 * frieze with a gold band, a cornice, a paved roof terrace inside a balustrade with gilded corner
 * finials, and on a big hall a small domed cupola with glowing windows.
 * @param {MeshBuilder} b @param {SkyMaterials} M @param {number} W @param {number} Dh @param {number} H @param {Out} out
 */
function hall(b, M, W, Dh, H, out) {
  const base = 0.5;
  const hx = W / 2;
  const hz = Dh / 2;
  b.box(M.marble, [W + 0.4, base + 0.3, Dh + 0.4], { at: [0, (base - 0.3) / 2, 0], faces: { ny: false, py: M.smooth } });
  b.box(M.marble, [W, H - base, Dh], { at: [0, (base + H) / 2, 0], faces: { ny: false, py: false } });
  const Ef = clamp(0.12 * H, 0.55, 1.4);
  const ye = H - Ef;
  // the facades: pilasters at the bays' edges, tall windows (or the portal) in the bays
  const faces = [
    { yaw: 0, len: W, depth: hz, front: true },
    { yaw: Math.PI / 2, len: Dh, depth: hx, front: false },
    { yaw: -Math.PI / 2, len: Dh, depth: hx, front: false },
  ];
  for (const fc of faces) {
    let nb = Math.max(fc.front ? 3 : 1, Math.round(fc.len / 2.1));
    if (fc.front && nb % 2 === 0) nb += fc.len / (nb + 1) >= 1.5 ? 1 : -1;
    const bw = fc.len / nb;
    b.push([Math.sin(fc.yaw) * fc.depth, 0, Math.cos(fc.yaw) * fc.depth], fc.yaw);
    for (let i = 0; i <= nb; i++) {
      const px = -fc.len / 2 + i * bw;
      const inset = i === 0 ? 0.13 : i === nb ? -0.13 : 0;
      // (the pilaster's top is its gold capital's: no face of its own there, which was coplanar with the capital's)
      b.box(M.smooth, [0.26, ye - base - 0.1, 0.08], { at: [px + inset, base + 0.05 + (ye - base - 0.1) / 2, 0.04], faces: { ny: false, nz: false, py: false } });
      b.box(M.gold, [0.32, 0.12, 0.12], { at: [px + inset, ye - 0.11, 0.06], faces: { nz: false } });
    }
    const mid = Math.floor(nb / 2);
    const fit = windowFit(ye - base - 1.3, clamp(bw - 0.8, 0.5, 1.3));
    for (let i = 0; i < nb; i++) {
      const cx = -fc.len / 2 + (i + 0.5) * bw;
      if (fc.front && i === mid && nb % 2 === 1) {
        const dw = clamp(bw - 0.6, 1.0, 1.6);
        const dh = clamp(0.36 * (ye - base), 2.4, 3.4);
        archDoor(b, M, { cx, y0: base, w: dw, h: dh, step: false });
        // steps up to the door
        b.box(M.smooth, [dw + 0.6, base * 0.66, 0.36], { at: [cx, (base * 0.66) / 2, 0.2 + 0.18], faces: { ny: false, nz: false } });
        b.box(M.smooth, [dw + 0.9, base * 0.33, 0.36], { at: [cx, (base * 0.33) / 2, 0.56 + 0.18], faces: { ny: false, nz: false } });
        const ch = base + dh + 0.6;
        if (W >= 6 && ye - ch > 1.4) {
          // a portico: two fluted columns before the door, an entablature, a pediment with a crest
          const pwP = dw + 1.5;
          const pz = 1.3;
          const rc = clamp(ch / 18, 0.12, 0.2);
          for (const sx of [-1, 1]) {
            column(b, M, cx + sx * (pwP / 2 - 0.22), pz - 0.22, 0, ch, rc);
            out.circles.push([cx + sx * (pwP / 2 - 0.22), hz + pz - 0.22, rc * 1.25 + 0.05]);
          }
          b.box(M.smooth, [pwP + 0.1, 0.3, pz], { at: [cx, ch + 0.15, pz / 2], faces: { ny: { color: SOFFIT }, nz: false } });
          goldBar(b, M.gold, [pwP + 0.12, 0.1, pz + 0.01], { at: [cx, ch + 0.29, pz / 2], faces: { ny: false, py: false, nz: false } });
          b.box(M.smooth, [pwP + 0.3, 0.12, pz + 0.15], { at: [cx, ch + 0.4, (pz + 0.15) / 2], faces: { ny: { color: SHADE }, nz: false } });
          gable(b, M, { w: pwP + 0.3, y0: ch + 0.46, gh: Math.min((pwP + 0.3) * 0.28, ye - ch - 0.5), zf: pz + 0.15, t: pz + 0.15, cx, crockets: false });
        } else {
          // a glass light over the door
          const room = ye - base - dh - 0.95;
          if (room > 1.0) {
            const lw = Math.min(dw * 0.62, room / 2.05);
            paneWindow(b, M, M.glass, { cx, y0: base + dh + 0.55, w: lw, h: Math.min(room, lw * 2.2) });
          }
        }
        continue;
      }
      for (let t = 0; t < fit.tiers; t++) {
        const y0 = base + 0.75 + t * (fit.h + fit.gap);
        paneWindow(b, M, M.glass, { cx, y0, w: fit.w, h: fit.h });
      }
    }
    if (fit.tiers > 1 && !fc.front) goldBar(b, M.gold, [fc.len - 0.3, 0.1, 0.05], { at: [0, base + 0.75 + fit.h + fit.gap / 2, 0.025], faces: { nz: false } });
    b.pop();
  }
  out.emissives.add('glass');
  // the entablature: a gold band (0.14, its top at the projecting frieze), the frieze, the cornice
  // (the terrace's paving on top)
  goldBar(b, M.gold, [W + 0.04, 0.14, Dh + 0.04], { at: [0, ye, 0], faces: { ny: false, py: false } });
  b.box(M.smooth, [W + 0.1, H - 0.22 - ye - 0.07, Dh + 0.1], { at: [0, (ye + 0.07 + H - 0.22) / 2, 0], faces: { ny: false, py: false } });
  b.box(M.smooth, [W + 0.44, 0.22, Dh + 0.44], { at: [0, H - 0.11, 0], faces: { ny: { color: SHADE }, py: M.paving } });
  terraceRail(b, M, hx + 0.22, hz + 0.22, { y0: H, h: 0.78, inset: 0.16 });
  // a domed cupola on a big hall
  if (W >= 6.5 && Dh >= 5) {
    const rc = clamp(0.13 * Math.min(W, Dh), 0.65, 1.6);
    const hc = clamp(rc * 1.1, 0.8, 1.8);
    b.lathe(M.smooth, [{ y: H - 0.1, r: rc + 0.18 }, { y: H + 0.12, r: rc + 0.18 }, { y: H + 0.12, r: rc }], { segments: 16, smooth: false });
    b.lathe(M.marble, [{ y: H + 0.12, r: rc }, { y: H + 0.12 + hc, r: rc }], { segments: 16, phase: -Math.PI / 2 - Math.PI / 16, smooth: false });
    const rfc = rc * Math.cos(Math.PI / 16);
    for (const j of [0, 2, 14, 4, 12]) {
      const th = (j * Math.PI) / 8;
      b.push([Math.sin(th) * rfc, 0, Math.cos(th) * rfc], th);
      const cw = clamp(rc * 0.34, 0.26, 0.5);
      paneWindow(b, M, M.window, { y0: H + 0.3, w: cw, h: Math.min(hc - 0.36, cw * 2.2), sill: false, hood: false });
      b.pop();
    }
    out.emissives.add('window');
    b.lathe(M.gold, [{ y: H + 0.12 + hc, r: rc + 0.03 }, { y: H + 0.2 + hc, r: rc + 0.03 }], { segments: 16 });
    const rl = clamp(rc * 0.24, 0.16, 0.4);
    const yd = dome(b, M.gold, { y0: H + 0.2 + hc, R: rc + 0.02, h: rc * 0.85, rTop: rl * 1.1, segs: 16 });
    lanternTop(b, M, 0, yd, 0, rl);
    out.emissives.add('goldGlow');
  }
  out.boxes.push([-hx - 0.2, hx + 0.2, -hz - 0.2, hz + 0.2]);
}

/**
 * The domed villa: a marble body on a plinth (an arched door between warm windows, a second row of
 * windows when tall, a frieze with a gold band), round turrets at its four corners rising past the
 * eaves under slender conical roofs of gold (`goldSpire`; slate before the gilding pass, the draw
 * that chose it kept), a balustrade between them round the roof, and in the middle a drum with
 * glowing windows under a ribbed gold dome with a lantern.
 * @param {MeshBuilder} b @param {SkyMaterials} M @param {number} W @param {number} Dd @param {number} H @param {RNG} rng @param {Out} out
 */
function domedVilla(b, M, W, Dd, H, rng, out) {
  const base = 0.45;
  const hx = W / 2;
  const hz = Dd / 2;
  b.box(M.marble, [W + 0.34, base + 0.3, Dd + 0.34], { at: [0, (base - 0.3) / 2, 0], faces: { ny: false, py: M.smooth } });
  b.box(M.marble, [W, H - base, Dd], { at: [0, (base + H) / 2, 0], faces: { ny: false, py: false } });
  const Ef = clamp(0.1 * H, 0.45, 1.0);
  const ye = H - Ef;
  // the gold band (0.12, its top at the projecting frieze; the turrets' rings match it)
  goldBar(b, M.gold, [W + 0.04, 0.12, Dd + 0.04], { at: [0, ye, 0], faces: { ny: false, py: false } });
  b.box(M.smooth, [W + 0.08, H - 0.2 - ye - 0.06, Dd + 0.08], { at: [0, (ye + 0.06 + H - 0.2) / 2, 0], faces: { ny: false, py: false } });
  b.box(M.smooth, [W + 0.36, 0.2, Dd + 0.36], { at: [0, H - 0.1, 0], faces: { ny: { color: SHADE }, py: M.paving } });
  const rtu = clamp(0.13 * Math.min(W, Dd), 0.55, 1.4);
  // the front: the door between windows, a second row when tall; the sides: windows
  const twoRows = ye - base >= 4.6;
  const rowH = twoRows ? (ye - base) / 2 : ye - base;
  const fronts = [
    { yaw: 0, len: W - 2 * rtu, depth: hz, front: true },
    { yaw: Math.PI / 2, len: Dd - 2 * rtu, depth: hx, front: false },
    { yaw: -Math.PI / 2, len: Dd - 2 * rtu, depth: hx, front: false },
  ];
  for (const fc of fronts) {
    if (fc.len < 0.9) continue;
    let n = Math.max(1, Math.round(fc.len / 1.7));
    if (fc.front && n % 2 === 0) n += fc.len / (n + 1) >= 1.1 ? 1 : -1;
    const bw = fc.len / n;
    const ww = clamp(bw * 0.42, 0.45, 0.9);
    const wh = Math.min(ww * 2.15, rowH - 1.0);
    b.push([Math.sin(fc.yaw) * fc.depth, 0, Math.cos(fc.yaw) * fc.depth], fc.yaw);
    for (let r = 0; r < (twoRows ? 2 : 1); r++) {
      for (let i = 0; i < n; i++) {
        const cx = -fc.len / 2 + (i + 0.5) * bw;
        const y0 = base + r * rowH;
        const isDoor = fc.front && r === 0 && n % 2 === 1 && i === Math.floor(n / 2);
        if (isDoor) {
          archDoor(b, M, { cx, y0: base, w: clamp(bw * 0.55, 0.9, 1.3), h: Math.min(2.5, rowH - 0.45) });
          continue;
        }
        if (wh > 0.6) paneWindow(b, M, M.window, { cx, y0: y0 + 0.5 + (rowH - 1.0 - wh) * 0.5, w: ww, h: wh });
      }
    }
    if (twoRows) goldBar(b, M.gold, [fc.len, 0.1, 0.04], { at: [0, base + rowH, 0.02], faces: { nz: false } });
    b.pop();
  }
  out.emissives.add('window');
  // the corner turrets, every roof gold (the draw that once chose slate, kept: every later random
  // choice is unchanged)
  rng.chance(0.5);
  const tTop = H + clamp(0.18 * H, 0.9, 2.4);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cx = sx * hx;
    const cz = sz * hz;
    const at = [cx, 0, cz];
    b.lathe(M.smooth, [{ y: -0.3, r: rtu + 0.14 }, { y: base, r: rtu + 0.14 }, { y: base + 0.08, r: rtu }], { segments: 12, smooth: false, at });
    b.lathe(M.marble, [{ y: base + 0.08, r: rtu }, { y: tTop - 0.3, r: rtu }], { segments: 12, smooth: false, at });
    goldBand(b, M.gold, { x: cx, z: cz, y: ye - 0.06, h: 0.12, r: rtu, proud: 0.015, segments: 12 });
    b.lathe(M.smooth, [{ y: tTop - 0.3, r: rtu + 0.12 }, { y: tTop, r: rtu + 0.12 }], { segments: 12, smooth: false, at });
    b.lathe(M.smooth, [{ y: tTop - 0.3, r: rtu }, { y: tTop - 0.3, r: rtu + 0.12 }], { segments: 12, smooth: false, at, color: SHADE });
    // a little window on each front turret, on the facet turned out toward the camera (45°)
    if (sz > 0) {
      const th = (sx * Math.PI) / 4;
      const rf = rtu * Math.cos(Math.PI / 12);
      const tw = clamp(rtu * 0.4, 0.26, 0.5);
      b.push([cx + Math.sin(th) * rf, 0, cz + Math.cos(th) * rf], th);
      paneWindow(b, M, M.window, { y0: H - 0.25, w: tw, h: Math.min(tw * 2.2, tTop - H - 0.1), sill: false, hood: false });
      b.pop();
    }
    const hr = clamp(2.6 * rtu, 1.6, 5);
    const re = rtu + 0.3;
    const cone = [{ y: tTop - 0.04, r: re }, { y: tTop + 0.15 * hr, r: rtu + 0.04 }, { y: tTop + 0.55 * hr, r: rtu * 0.42 }, { y: tTop + hr, r: 0.02 }];
    goldSpire(b, M, cone, { segments: 12, at, rib: 0.05 });
    b.lathe(M.smooth, [{ y: tTop - 0.04, r: rtu }, { y: tTop - 0.04, r: re }], { segments: 12, smooth: false, at, color: DEEP });
    goldFinial(b, M, cx, tTop + hr - 0.1, cz, clamp(rtu * 1.3, 0.9, 2));
  }
  // the balustrade round the roof, between the turrets
  for (const sz of [1, -1]) {
    b.push([0, 0, sz * (hz + 0.02)]);
    balustradeGeom(b, M, Math.max(0.4, W - 2 * rtu - 0.1), { y0: H, h: 0.7, ends: true });
    b.pop();
  }
  for (const sx of [1, -1]) {
    b.push([sx * (hx + 0.02), 0, 0], Math.PI / 2);
    balustradeGeom(b, M, Math.max(0.4, Dd - 2 * rtu - 0.1), { y0: H, h: 0.7, ends: true, postScale: 1.05 });
    b.pop();
  }
  // the drum and the gold dome
  const Rd = clamp(0.3 * Math.min(W, Dd), 0.9, 3.6);
  const hdr = clamp(0.55 * Rd, 0.7, 2.0);
  const sd = 16;
  const ph = -Math.PI / 2 - Math.PI / sd;
  b.lathe(M.smooth, [{ y: H - 0.1, r: Rd + 0.2 }, { y: H + 0.14, r: Rd + 0.2 }, { y: H + 0.14, r: Rd }], { segments: sd, phase: ph, smooth: false });
  b.lathe(M.marble, [{ y: H + 0.14, r: Rd }, { y: H + 0.14 + hdr, r: Rd }], { segments: sd, phase: ph, smooth: false });
  const rfd = Rd * Math.cos(Math.PI / sd);
  for (const j of [0, 2, 4, 12, 14]) {
    const th = (j * Math.PI) / 8;
    b.push([Math.sin(th) * rfd, 0, Math.cos(th) * rfd], th);
    const dw = clamp(Rd * 0.24, 0.28, 0.6);
    paneWindow(b, M, M.window, { y0: H + 0.3, w: dw, h: Math.min(hdr - 0.34, dw * 2.2), sill: false, hood: false });
    b.pop();
  }
  b.lathe(M.gold, [{ y: H + 0.14 + hdr, r: Rd + 0.03 }, { y: H + 0.22 + hdr, r: Rd + 0.03 }], { segments: sd });
  const rl = clamp(Rd * 0.2, 0.22, 0.8);
  const yd = dome(b, M.gold, { y0: H + 0.22 + hdr, R: Rd + 0.02, h: clamp(0.9 * Rd, 0.8, 4), rTop: rl * 1.1, segs: 16, pointed: 0.12 });
  lanternTop(b, M, 0, yd, 0, rl);
  out.emissives.add('goldGlow');
  out.boxes.push([-hx - rtu - 0.1, hx + rtu + 0.1, -hz - rtu - 0.1, hz + rtu + 0.1]);
}

/**
 * The sky city's villas (`villa`, SKY_CITY.md §4.2), rotatable, the door on +Z, the windows glowing
 * at night (`window`; a hall's tall windows are the blue `glass`). Kinds: `tower` (a round tower
 * house under a conical gold roof, a ring balcony), `hall` (a
 * rectangular hall with tall arched windows and a roof terrace with a balustrade), `domed` (a villa
 * with a central gold dome and corner turrets). opts: kind, width (5, 3–14), depth (5, 3–14),
 * height (8, 4–18: the eaves), rotation, seed. Colliders: boxes over the footprint (a tower: a
 * circle and its porch).
 * @param {PropFactory} f
 * @param {number} x @param {number} y ground height @param {number} z
 * @param {{ kind?: string, width?: number, depth?: number, height?: number, rotation?: number, seed?: number, id?: string }} [opts]
 * @returns {PropResult}
 */
export function buildVilla(f, x, y, z, opts = {}) {
  const kind = VILLA_KINDS.includes(opts.kind) ? opts.kind : 'tower';
  const W = optNum(opts.width, 5, 3, 14);
  const D = optNum(opts.depth, 5, 3, 14);
  const H = optNum(opts.height, 8, 4, 18);
  const rng = f.rng(`villa:${kind}`, x, z, opts.seed);
  const M = skyMaterials(f);
  const b = f.builder(groundAO(1.0, 0.64));
  /** @type {Out} */
  const out = { circles: [], boxes: [], walk: [], emissives: new Set() };
  if (kind === 'hall') hall(b, M, W, D, H, out);
  else if (kind === 'domed') domedVilla(b, M, W, D, H, rng, out);
  else towerHouse(b, M, W, D, H, rng, out);
  const group = f.finish(b, `villa:${kind}`, x, y, z, rotationOf(opts));
  /** @type {PropParts} */
  const parts = { colliders: worldColliders(f, group, out), emissives: [] };
  if (out.emissives.has('window')) parts.emissives.push(glow(M.window, 'window'));
  if (out.emissives.has('glass')) parts.emissives.push(glow(M.glass, 'glass'));
  if (out.emissives.has('goldGlow')) parts.emissives.push(glow(M.goldGlow, 'gold'));
  return f.result(group, parts);
}
