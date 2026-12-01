import { smoothstep } from '../../utils/math.js';
import { goldPath, goldBand, goldBar, goldStrip, GOLD_EDGE, GOLD_GLOW_V, GOLD_MID_V, GOLD_PALE_V } from './GoldTrim.js';

/**
 * Gothic.js — the sky city's shared gothic building helpers (docs/contracts/SKY_CITY.md §2, §6.5;
 * owner: package D). The cathedral (./Cathedral.js) and the towers (./Spires.js) are built from
 * them; other sky builders may import them too, so **the exports are stable: additive changes only**.
 *
 * Every helper emits into a MeshBuilder in its **current transform** (push a position / yaw to put
 * it on another wall). The frame of the wall helpers: the wall's outer face is the plane z = 0
 * (normal +Z), x runs along the wall, y up — so a helper builds a front facing the camera unless
 * the caller turns it (`b.push([x, y, z], yaw)`: yaw π/2 faces +X, −π/2 −X, π −Z).
 *
 * Materials come from the sky kit's shared table (`skyMaterials(f)`, ./materials.js): helpers take
 * that table as `M` (any object with the material names they use) and pick from it, or take an
 * explicit material where a caller may choose (a spire's facets, a roof's slates). They never make
 * a material of their own: every vertex tint is a vertex colour (linear multiplier; shadows lean
 * cool — `TINT`).
 *
 * Arches: `archPoints(ow, ys, pointed, n)` — the head of an opening `ow` wide springing at `ys`,
 * round (`pointed` 0) or pointed (`pointed` > 0: the two arcs' centres stand `pointed × ow / 2` off
 * the axis; 0.5–0.7 is a lancet). Concentric arches (frames, archivolts, hood lines) keep the same
 * centres: `archOffset`.
 *
 * Exactness: every spire / pinnacle / finial helper ends its tip at the `top` (or `y + h`) it is
 * given — the finial's needle closes to a point there, nothing (its star included) above it — so a
 * builder can promise its apex (SKY_CITY.md §6.4: halos and beams sit on it).
 *
 * The helpers (all emit into `b`):
 *  - faces: `quadFacing`, `triFacing` (wound to face a normal), `knop` (a gold crocket), `unit`;
 *    `TINT`, `skyAO` (a builder's ground occlusion), `facePhase` (a lathe facet toward +Z),
 *    `FOOT_CUTS` (`cutsT` for tall faces), `TAU`;
 *  - arches: `archPoints`, `archRise`, `archOffset`, `archOutline`, `archBand` (a band following an
 *    arch and its jambs: frames, gold lines, archivolts), `archWall` (a panel with an opening, its
 *    reveal), `archPanel` (any convex outline round an opening: a frontispiece under its gable);
 *  - windows: `lancet` (glass, a polished surround and a gold line, a sill, a mullion), `lancetGlass`
 *    (a bare slit), `roseWindow` (petals, gold tracery, a glowing boss, a gold rim);
 *  - spires: `finial` (gold rod and orb, the compass star), `starGlyph`, `pinnacle` (a gilded needle),
 *    `needleSpire` (straight or concave `profile: 'needle'`, ribs, bands, crockets, gablets, a gilded tip),
 *    `turret`;
 *  - masonry: `buttress` (stepped, gold-lined weatherings), `flyingButtress`, `gablePanel` (coping,
 *    crockets, a pinnacle finial, a gold rake, blind gold tracery), `arcadeFrieze`, `gableRoof`,
 *    `leanRoof`, `coneRoof`, `ringWall` (polygonal walls with lancets), `colonnette`, `goldRing`.
 *
 * The gold (the gilding pass, SKY_CITY.md §2, §14): every flat gold strip or trim is GoldTrim.js's
 * (`goldStrip`, `goldPath`, `goldBar`, `goldBand`: rim normals, `sky_gold`'s mid row), at the widths
 * of its `GOLD_EDGE` classes picked per call site — the lancets' and arches' outlines the callers'
 * (`lancet`'s `gold`), the courses', the rakes' and the lines' here (`EAVE_GOLD`, `FRIEZE_GOLD`,
 * `TRACERY_GOLD`, `CONE_RIB`, `GOLD_EDGE.min` the narrowest) —; round gold (the gilded needles, a
 * finial's rod) smooth on the mid row (`MID_ROW`); the rings and the needles' bands `goldBand`s with
 * radial normals (`BAND_ROUND`); the needles' ribs up their arrises GoldTrim strips on the pale row
 * (`NEEDLE_RIB`, `GOLD_PALE_V`). Crockets (`knop`), the rose's widths and the turret's pipes are as
 * they were.
 */

/**
 * @import { MeshBuilder } from '../props/MeshBuilder.js'
 * @import { Material } from 'three'
 */

/**
 * The materials the helpers use (a subset of `skyMaterials(f)`'s table).
 * @typedef {object} GothicMaterials
 * @property {Material} marble wall ashlar
 * @property {Material} smooth polished marble: trims, columns, spires
 * @property {Material} gold gold metal: bands, ridges, finials
 * @property {Material} goldGlow glowing gold (stars, emblems)
 * @property {Material} glass the stained-glass lancet (fit UV)
 * @property {Material} [roof] slates
 */

/** @typedef {[number, number]} P2 */
/** @typedef {number[]} P3 */

export const TAU = Math.PI * 2;

/**
 * A gold lathe's v on `sky_gold`'s mid row all along its profile (`GOLD_MID_V`, as GoldTrim's trims: a
 * needle's gilded facets read one even gold, not the texture's painted bands): `MeshBuilder.lathe`'s
 * v is (slant + vOff) / vScale.
 */
const MID_ROW = Object.freeze({ vScale: 1e6, vOff: GOLD_MID_V * 1e6 });

/**
 * Vertex tints the gothic builders share (linear multipliers; shadows lean cool, lit gold warm).
 */
export const TINT = Object.freeze({
  /** a sunlit trim a touch brighter than the wall */
  lit: [1.03, 1.02, 1.0],
  /** the reveal of an opening (jambs, soffit) */
  reveal: [0.8, 0.82, 0.9],
  /** the underside of an arch, a deep soffit */
  soffit: [0.68, 0.7, 0.8],
  /** a recess (a door's embrasure, a niche) */
  deep: [0.56, 0.58, 0.7],
  /** the inside of things */
  dark: [0.34, 0.35, 0.46],
  /** gold in shade (the inner rings of an archivolt) */
  goldDeep: [0.8, 0.74, 0.66],
  /** plain */
  none: [1, 1, 1],
});

/**
 * The sky city's ground occlusion for a builder (`f.builder(skyAO())`): `k` at the foot, rising to
 * 1 at `h` (builder-space height). Give tall faces `cutsT` so the gradient stays near the foot.
 * @param {number} [k] @param {number} [h]
 * @returns {(x: number, y: number, z: number) => number}
 */
export function skyAO(k = 0.64, h = 1.7) {
  return (_px, py) => k + (1 - k) * smoothstep(-0.05, h, py);
}

/**
 * The lathe `phase` that puts a flat facet (not an arris) toward +Z for `n` segments.
 * @param {number} n
 */
export function facePhase(n) {
  const s = TAU / n;
  return (((1.5 * Math.PI - Math.PI / n) % s) + s) % s;
}

/** Height cuts for a tall face: dense near the foot (where the occlusion changes). */
export const FOOT_CUTS = [0.35, 0.8, 1.4, 2.2];

// =================================================================================================
// Faces
// =================================================================================================

/**
 * A quad from four points in order around it (either way round), wound to face `n` (its normal for
 * the light), UVs from `uv(p)` or the four given.
 * @param {MeshBuilder} b
 * @param {string|Material} mat
 * @param {number[][]} pts
 * @param {number[]} n
 * @param {((p: number[]) => number[])|number[][]} uv
 * @param {number[]} [color]
 */
export function quadFacing(b, mat, pts, n, uv, color) {
  const a = pts[0], c = pts[1], d = pts[3];
  const e1x = c[0] - a[0], e1y = c[1] - a[1], e1z = c[2] - a[2];
  const e2x = d[0] - a[0], e2y = d[1] - a[1], e2z = d[2] - a[2];
  const cx = e1y * e2z - e1z * e2y;
  const cy = e1z * e2x - e1x * e2z;
  const cz = e1x * e2y - e1y * e2x;
  const uvs = typeof uv === 'function' ? pts.map(uv) : uv;
  const order = cx * n[0] + cy * n[1] + cz * n[2] < 0 ? [0, 3, 2, 1] : [0, 1, 2, 3];
  b.quad(mat, order.map((i) => pts[i]), order.map((i) => uvs[i]), { normals: [n, n, n, n], color });
}

/**
 * A triangle wound to face `n`.
 * @param {MeshBuilder} b
 * @param {string|Material} mat
 * @param {number[]} p0 @param {number[]} p1 @param {number[]} p2
 * @param {number[]} n
 * @param {((p: number[]) => number[])|number[][]} uv
 * @param {number[]} [color]
 */
export function triFacing(b, mat, p0, p1, p2, n, uv, color) {
  const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
  const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
  const dot = (e1y * e2z - e1z * e2y) * n[0] + (e1z * e2x - e1x * e2z) * n[1] + (e1x * e2y - e1y * e2x) * n[2];
  const uvs = typeof uv === 'function' ? [p0, p1, p2].map(uv) : uv;
  if (dot < 0) b.tri(mat, p0, p2, p1, uvs[0], uvs[2], uvs[1], { normal: n, color });
  else b.tri(mat, p0, p1, p2, uvs[0], uvs[1], uvs[2], { normal: n, color });
}

/** Normalised copy of a 3-vector. @param {number[]} v */
export function unit(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/**
 * A gold knop (a crocket) on a surface point `p`, pointing out along the horizontal unit vector
 * `out` and a little up: a three-sided pyramid `s` big (three triangles, its base against the
 * surface).
 * @param {MeshBuilder} b @param {string|Material} mat
 * @param {number[]} p @param {number[]} out @param {number} s
 */
export function knop(b, mat, p, out, s) {
  const tx = -out[2], tz = out[0];
  const apex = [p[0] + out[0] * s * 1.15, p[1] + s * 0.5, p[2] + out[2] * s * 1.15];
  const q0 = [p[0] + tx * s * 0.55, p[1] - s * 0.3, p[2] + tz * s * 0.55];
  const q1 = [p[0] - tx * s * 0.55, p[1] - s * 0.3, p[2] - tz * s * 0.55];
  const q2 = [p[0] - out[0] * s * 0.1, p[1] + s * 0.7, p[2] - out[2] * s * 0.1];
  const cx = (q0[0] + q1[0] + q2[0]) / 3, cy = (q0[1] + q1[1] + q2[1]) / 3, cz = (q0[2] + q1[2] + q2[2]) / 3;
  const uv = (q) => [(q[0] + q[2]) * 0.5, q[1] * 0.5];
  for (const [u, v] of [[q0, q1], [q1, q2], [q2, q0]]) {
    // the face's own normal, turned away from the base's centre
    const e1 = [v[0] - u[0], v[1] - u[1], v[2] - u[2]];
    const e2 = [apex[0] - u[0], apex[1] - u[1], apex[2] - u[2]];
    let n = unit([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
    const mx = (u[0] + v[0] + apex[0]) / 3 - cx, my = (u[1] + v[1] + apex[1]) / 3 - cy, mz = (u[2] + v[2] + apex[2]) / 3 - cz;
    if (n[0] * mx + n[1] * my + n[2] * mz < 0) n = [-n[0], -n[1], -n[2]];
    triFacing(b, mat, u, v, apex, n, uv);
  }
}

// =================================================================================================
// Arches
// =================================================================================================

/**
 * The points of an arch's head from its left springing (−ow/2, ys) over the crown to the right one:
 * a round arch, or (pointed > 0) a pointed one whose arcs' centres stand `pointed × ow/2` off the
 * axis. A pointed arch has 2·max(2, round(n/2)) + 1 points, a round one n + 1.
 * @param {number} ow @param {number} ys @param {number} pointed @param {number} n
 * @returns {P2[]}
 */
export function archPoints(ow, ys, pointed, n) {
  /** @type {P2[]} */
  const pts = [];
  if (pointed <= 0) {
    for (let k = 0; k <= n; k++) {
      const a = Math.PI * (1 - k / n);
      pts.push([Math.cos(a) * ow / 2, ys + Math.sin(a) * ow / 2]);
    }
    return pts;
  }
  const e = pointed * ow / 2;
  const r = ow / 2 + e;
  const a1 = Math.acos(-e / r);
  const half = Math.max(2, Math.round(n / 2));
  /** @type {P2[]} */
  const left = [];
  for (let k = 0; k <= half; k++) {
    const a = Math.PI + (a1 - Math.PI) * (k / half);
    left.push([e + r * Math.cos(a), ys + r * Math.sin(a)]);
  }
  left[half][0] = 0;
  const right = left.slice(0, half).reverse().map(([px, py]) => /** @type {P2} */ ([-px, py]));
  return [...left, ...right];
}

/**
 * The height of an arch's crown above its springing.
 * @param {number} ow @param {number} pointed
 */
export function archRise(ow, pointed) {
  if (pointed <= 0) return ow / 2;
  const e = pointed * ow / 2;
  const r = ow / 2 + e;
  return Math.sqrt(r * r - e * e);
}

/**
 * The arch concentric with (ow, pointed) `grow` outside it (the same centres): its width and
 * pointedness.
 * @param {number} ow @param {number} pointed @param {number} grow
 * @returns {{ ow: number, pointed: number }}
 */
export function archOffset(ow, pointed, grow) {
  const e = pointed > 0 ? pointed * ow / 2 : 0;
  const ow2 = ow + 2 * grow;
  return { ow: ow2, pointed: e > 0 ? e / (ow2 / 2) : 0 };
}

/** The centre of the arc a point of an arch lies on (pointed: the opposite side's centre). */
function arcCentre(px, ow, ys, pointed) {
  const e = pointed > 0 ? pointed * ow / 2 : 0;
  return [px < 0 ? e : px > 0 ? -e : 0, ys];
}

/**
 * The outline of an arched opening (a lancet): its sill corners, up the right jamb, over the head,
 * down to the left springing — counter-clockwise seen from the front, convex (a `poly` fan).
 * @param {number} ow @param {number} y0 sill @param {number} ys springing @param {number} pointed
 * @param {number} [n]
 * @returns {P2[]}
 */
export function archOutline(ow, y0, ys, pointed, n = 8) {
  const head = archPoints(ow, ys, pointed, n);
  return [[-ow / 2, y0], [ow / 2, y0], ...head.slice().reverse()];
}

/**
 * A flat band following an arch (and its jambs down to `y0`): between the arch (ow, pointed) and
 * the concentric one `w` outside it, in the plane z, facing +Z. `edge`: its outer edge face that
 * deep (z − edge … z, facing out); `inner`: its inner edge (the reveal) that deep, facing in.
 * @param {MeshBuilder} b
 * @param {string|Material} mat
 * @param {{ x?: number, y0?: number|null, ys: number, ow: number, pointed?: number, n?: number,
 *   w: number, z?: number, edge?: number, inner?: number, color?: number[], edgeColor?: number[],
 *   innerColor?: number[], headOnly?: boolean }} o
 *   headOnly: the band over the head only (a hood mould), no jambs
 */
export function archBand(b, mat, o) {
  const { x = 0, ys, ow, pointed = 0, n = 8, w, z = 0, edge = 0, inner = 0, color, edgeColor, innerColor } = o;
  const y0 = o.headOnly ? null : (o.y0 ?? null);
  const M = b.mat(mat);
  const [U, V] = b.units(M);
  const ia = archPoints(ow, ys, pointed, n);
  const off = archOffset(ow, pointed, w);
  const oa = archPoints(off.ow, ys, off.pointed, n);
  const uvF = (p) => [p[0] / U, p[1] / V];
  const at = (p, zz) => [x + p[0], p[1], zz];
  // the front: the head's quads, then the jambs
  for (let k = 0; k < ia.length - 1; k++) {
    quadFacing(b, M, [at(ia[k], z), at(oa[k], z), at(oa[k + 1], z), at(ia[k + 1], z)], [0, 0, 1], uvF, color);
  }
  const jambs = y0 != null && ys - y0 > 1e-3;
  if (jambs) {
    for (const s of [-1, 1]) {
      const xi = s * ow / 2;
      const xo = s * (ow / 2 + w);
      quadFacing(b, M, [[x + xi, y0, z], [x + xo, y0, z], [x + xo, ys, z], [x + xi, ys, z]], [0, 0, 1], uvF, color);
    }
  }
  // edges: a strip along a polyline from z − depth to z, facing away from (or toward) the arcs' centres
  const strip = (arc, aow, apt, depth, outward, col) => {
    let s = 0;
    for (let k = 0; k < arc.length - 1; k++) {
      const [x0, y0a] = arc[k];
      const [x1, y1a] = arc[k + 1];
      const len = Math.hypot(x1 - x0, y1a - y0a);
      const mx = (x0 + x1) / 2, my = (y0a + y1a) / 2;
      const c = arcCentre(mx, aow, ys, apt);
      let nx = mx - c[0], ny = my - c[1];
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl; ny /= nl;
      if (!outward) { nx = -nx; ny = -ny; }
      const uvs = [[s / U, 0], [(s + len) / U, 0], [(s + len) / U, depth / V], [s / U, depth / V]];
      quadFacing(b, M, [at(arc[k], z), at(arc[k + 1], z), at(arc[k + 1], z - depth), at(arc[k], z - depth)], [nx, ny, 0], uvs, col);
      s += len;
    }
  };
  const uvZ = (p) => [p[2] / U, p[1] / V];
  if (edge > 0) {
    strip(oa, off.ow, off.pointed, edge, true, edgeColor ?? color);
    if (jambs) {
      for (const s of [-1, 1]) {
        const xo = x + s * (ow / 2 + w);
        quadFacing(b, M, [[xo, y0, z], [xo, ys, z], [xo, ys, z - edge], [xo, y0, z - edge]], [s, 0, 0], uvZ, edgeColor ?? color);
      }
    }
  }
  if (inner > 0) {
    strip(ia, ow, pointed, inner, false, innerColor ?? TINT.reveal);
    if (jambs) {
      for (const s of [-1, 1]) {
        const xi = x + s * ow / 2;
        quadFacing(b, M, [[xi, y0, z], [xi, ys, z], [xi, ys, z - inner], [xi, y0, z - inner]], [-s, 0, 0], uvZ, innerColor ?? TINT.reveal);
      }
    }
  }
}

/**
 * A wall panel with an arched opening (Belfry's archWall, shared): x ∈ [−L/2, L/2], y ∈ [y0, y1],
 * the outer face at z = 0 (normal +z), the inner at z = −d (normal −z, tinted `inner`); the opening
 * `ow` wide from `ySill` to the springing `ys`, its head round or pointed; the jambs, the soffit and
 * the sill through the wall's depth.
 * @param {MeshBuilder} b
 * @param {string|Material} mat
 * @param {{ L: number, y0: number, y1: number, d: number, ow: number, ySill: number, ys: number,
 *   pointed?: number, n?: number, inner?: number[], uOff?: number, ends?: boolean, back?: boolean,
 *   soffit?: number[] }} o
 *   ends: close the panel's two ends (x = ±L/2) too; back: false leaves the inner face out
 */
export function archWall(b, mat, { L, y0, y1, d, ow, ySill, ys, pointed = 0, n = 10, inner = [0.62, 0.6, 0.66], uOff = 0, ends = false, back = true, soffit = [0.72, 0.72, 0.8] }) {
  const M = b.mat(mat);
  const [Uu, Uv] = b.units(M);
  const uvO = (p) => [(p[0] + uOff) / Uu, p[1] / Uv];
  const uvI = (p) => [(-p[0] + uOff) / Uu, p[1] / Uv];
  const arch = archPoints(ow, ys, pointed, n);
  /** @type {number[][][]} */
  const quads = [
    [[-L / 2, y0], [-ow / 2, y0], [-ow / 2, ys], [-L / 2, ys]],
    [[ow / 2, y0], [L / 2, y0], [L / 2, ys], [ow / 2, ys]],
  ];
  if (ySill > y0 + 1e-3) quads.push([[-ow / 2, y0], [ow / 2, y0], [ow / 2, ySill], [-ow / 2, ySill]]);
  const angles = arch.map(([px, py]) => Math.atan2(py - ys, px));
  angles.push(Math.atan2(y1 - ys, -L / 2), Math.atan2(y1 - ys, L / 2));
  angles.sort((p, q) => q - p);
  for (let k = 0; k < angles.length - 1; k++) {
    const a0 = angles[k], a1 = angles[k + 1];
    if (a0 - a1 < 1e-6) continue;
    quads.push([rayArch(a0, arch, ys), rayRect(a0, L, ys, y1), rayRect(a1, L, ys, y1), rayArch(a1, arch, ys)]);
  }
  for (const q of quads) {
    quadFacing(b, M, q.map(([px, py]) => [px, py, 0]), [0, 0, 1], uvO);
    if (back) quadFacing(b, M, q.map(([px, py]) => [px, py, -d]), [0, 0, -1], uvI, inner);
  }
  const uvZ = (p) => [p[2] / Uu, p[1] / Uv];
  quadFacing(b, M, [[-ow / 2, ySill, 0], [-ow / 2, ys, 0], [-ow / 2, ys, -d], [-ow / 2, ySill, -d]], [1, 0, 0], uvZ, [0.86, 0.86, 0.9]);
  quadFacing(b, M, [[ow / 2, ySill, 0], [ow / 2, ys, 0], [ow / 2, ys, -d], [ow / 2, ySill, -d]], [-1, 0, 0], uvZ, [0.86, 0.86, 0.9]);
  quadFacing(b, M, [[-ow / 2, ySill, 0], [ow / 2, ySill, 0], [ow / 2, ySill, -d], [-ow / 2, ySill, -d]], [0, 1, 0], (p) => [p[0] / Uu, p[2] / Uv], [1.02, 1.02, 1.02]);
  let s = 0;
  for (let k = 0; k < arch.length - 1; k++) {
    const [x0, y0a] = arch[k];
    const [x1, y1a] = arch[k + 1];
    const len = Math.hypot(x1 - x0, y1a - y0a);
    const mx = (x0 + x1) / 2, my = (y0a + y1a) / 2;
    const c = arcCentre(mx, ow, ys, pointed);
    const nl = Math.hypot(mx - c[0], my - c[1]) || 1;
    const nn = [-(mx - c[0]) / nl, -(my - c[1]) / nl, 0];
    const uvs = [[s / Uu, 0], [(s + len) / Uu, 0], [(s + len) / Uu, -d / Uv], [s / Uu, -d / Uv]];
    quadFacing(b, M, [[x0, y0a, 0], [x1, y1a, 0], [x1, y1a, -d], [x0, y0a, -d]], nn, uvs, soffit);
    s += len;
  }
  if (ends) {
    for (const sx of [-1, 1]) {
      quadFacing(b, M, [[sx * L / 2, y0, 0], [sx * L / 2, y1, 0], [sx * L / 2, y1, -d], [sx * L / 2, y0, -d]], [sx, 0, 0], uvZ);
    }
  }
}

/**
 * A wall face with an arched opening inside any convex outline (a frontispiece: a rectangle under a
 * gable), facing +Z in the plane z = 0: the face between the outline and the opening (`ow` wide from
 * `ySill`, springing at `ys`, round or pointed) and, `d` > 0, the opening's reveal that deep (its
 * jambs, soffit and sill, facing in). The outline is a convex polygon whose part below `ys` is a
 * rectangle from `y0` (its width there: the outline's extent) and which holds the opening.
 * @param {MeshBuilder} b
 * @param {string|Material} mat
 * @param {{ outline: P2[], y0: number, ow: number, ySill: number, ys: number, pointed?: number,
 *   n?: number, d?: number, uOff?: number, color?: number[], soffit?: number[], reveal?: number[] }} o
 */
export function archPanel(b, mat, { outline, y0, ow, ySill, ys, pointed = 0, n = 10, d = 0, uOff = 0, color, soffit = TINT.soffit, reveal = TINT.reveal }) {
  const M = b.mat(mat);
  const [U, V] = b.units(M);
  const uvO = (p) => [(p[0] + uOff) / U, p[1] / V];
  const xs = outline.map((p) => p[0]);
  const xL = Math.min(...xs), xR = Math.max(...xs);
  const arch = archPoints(ow, ys, pointed, n);
  /** @type {number[][][]} */
  const quads = [
    [[xL, y0], [-ow / 2, y0], [-ow / 2, ys], [xL, ys]],
    [[ow / 2, y0], [xR, y0], [xR, ys], [ow / 2, ys]],
  ];
  if (ySill > y0 + 1e-3) quads.push([[-ow / 2, y0], [ow / 2, y0], [ow / 2, ySill], [-ow / 2, ySill]]);
  const angles = arch.map(([px, py]) => Math.atan2(py - ys, px));
  for (const [px, py] of outline) if (py > ys + 1e-6) angles.push(Math.atan2(py - ys, px));
  angles.push(0, Math.PI);
  angles.sort((p, q) => q - p);
  const rayPoly = (a) => {
    const dx = Math.cos(a), dy = Math.sin(a);
    let best = Infinity;
    for (let k = 0; k < outline.length; k++) {
      const [x0, y0p] = outline[k];
      const [x1, y1p] = outline[(k + 1) % outline.length];
      const ex = x1 - x0, ey = y1p - y0p;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = (x0 * ey - (y0p - ys) * ex) / den;
      const s = (x0 * dy - (y0p - ys) * dx) / den;
      if (t > 1e-9 && s >= -1e-6 && s <= 1 + 1e-6 && t < best) best = t;
    }
    return Number.isFinite(best) ? [dx * best, ys + dy * best] : [0, ys];
  };
  for (let k = 0; k < angles.length - 1; k++) {
    const a0 = angles[k], a1 = angles[k + 1];
    if (a0 - a1 < 1e-6) continue;
    quads.push([rayArch(a0, arch, ys), rayPoly(a0), rayPoly(a1), rayArch(a1, arch, ys)]);
  }
  for (const q of quads) quadFacing(b, M, q.map(([px, py]) => [px, py, 0]), [0, 0, 1], uvO, color);
  if (d > 0) {
    const uvZ = (p) => [p[2] / U, p[1] / V];
    for (const s of [-1, 1]) {
      quadFacing(b, M, [[s * ow / 2, ySill, 0], [s * ow / 2, ys, 0], [s * ow / 2, ys, -d], [s * ow / 2, ySill, -d]], [-s, 0, 0], uvZ, reveal);
    }
    if (ySill > y0 + 1e-3) quadFacing(b, M, [[-ow / 2, ySill, 0], [ow / 2, ySill, 0], [ow / 2, ySill, -d], [-ow / 2, ySill, -d]], [0, 1, 0], (p) => [p[0] / U, p[2] / V], reveal);
    let s = 0;
    for (let k = 0; k < arch.length - 1; k++) {
      const [x0, y0a] = arch[k];
      const [x1, y1a] = arch[k + 1];
      const len = Math.hypot(x1 - x0, y1a - y0a);
      const mx = (x0 + x1) / 2, my = (y0a + y1a) / 2;
      const c = arcCentre(mx, ow, ys, pointed);
      const nl = Math.hypot(mx - c[0], my - c[1]) || 1;
      const uvs = [[s / U, 0], [(s + len) / U, 0], [(s + len) / U, -d / V], [s / U, -d / V]];
      quadFacing(b, M, [[x0, y0a, 0], [x1, y1a, 0], [x1, y1a, -d], [x0, y0a, -d]], [-(mx - c[0]) / nl, -(my - c[1]) / nl, 0], uvs, soffit);
      s += len;
    }
  }
}

/** Where a ray from (0, ys) at angle a leaves the rectangle [−L/2, L/2] × [ys, y1]. */
function rayRect(a, L, ys, y1) {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let t = Infinity;
  if (dx < -1e-9) t = Math.min(t, (-L / 2) / dx);
  if (dx > 1e-9) t = Math.min(t, (L / 2) / dx);
  if (dy > 1e-9) t = Math.min(t, (y1 - ys) / dy);
  return [dx * t, ys + dy * t];
}

/** Where a ray from (0, ys) at angle a meets the arch polyline. */
function rayArch(a, arch, ys) {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  for (let k = 0; k < arch.length - 1; k++) {
    const [x0, y0] = arch[k];
    const [x1, y1] = arch[k + 1];
    const ex = x1 - x0, ey = y1 - y0;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = (x0 * ey - (y0 - ys) * ex) / den;
    const s = (x0 * dy - (y0 - ys) * dx) / den;
    if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6) return [dx * t, ys + dy * t];
  }
  return [0, ys];
}

// =================================================================================================
// Windows
// =================================================================================================

/**
 * A lancet window on a wall whose outer face is z = 0 (a solid face: the window is applied on it,
 * not cut into it): the stained glass on the face (fit UV over its bounding box), a polished
 * surround `frame` wide standing `depth` proud — its inner edge the reveal down to the glass — its
 * outer `gold` of it a gold outline (`goldPath`, up the jambs and over the head, its outer edge face
 * back to the wall) and a sill. `h` is the opening's full height (sill to crown).
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ x?: number, y0: number, w: number, h: number, pointed?: number, depth?: number,
 *   frame?: number, gold?: number, n?: number, sill?: boolean, glass?: Material, stone?: Material,
 *   mullion?: boolean, z?: number, sillOut?: number }} o
 *   sillOut: the sill's overhang past the surround each side (0.06; twin lancets close together less)
 *   gold: the gold line's width (0: none); mullion: a slender polished mullion up the middle with
 *   a gold boss at its head
 * @returns {{ ys: number, top: number }} the springing and the crown of the opening
 */
export function lancet(b, M, o) {
  const { x = 0, y0, w, h, pointed = 0.6, depth = 0.12, frame = 0.1, gold = 0.05, n = 8, sill = true, mullion = false, z = 0, sillOut = 0.06 } = o;
  const glass = o.glass ?? M.glass;
  const stone = o.stone ?? M.smooth;
  const rise = archRise(w, pointed);
  const ys = Math.max(y0 + 0.05, y0 + h - rise);
  const top = ys + rise;
  const gz = 0.012;
  const fz = depth + gz;
  b.push([0, 0, z]);
  // the glass, fit to its bounding box
  const G = b.mat(glass);
  const [gu, gv] = b.units(G);
  const out = archOutline(w, y0, ys, pointed, n);
  const H = top - y0;
  b.poly(G, out.map(([px, py]) => [x + px, py, gz]), {
    uAxis: [gu / w, 0, 0], vAxis: [0, gv / H, 0], origin: [x - w / 2, y0, gz], normal: [0, 0, 1],
  });
  // the surround (its inner edge is the reveal, from its face back to the glass) and the gold line
  const fw = gold > 0 ? Math.max(0.02, frame - gold) : frame;
  archBand(b, stone, { x, y0, ys, ow: w, pointed, n, w: fw, z: fz, inner: fz - gz, edge: gold > 0 ? 0 : fz, color: TINT.lit });
  if (gold > 0) {
    const g = archOffset(w, pointed, fw);
    const head = archPoints(g.ow, ys, g.pointed, n);
    goldPath(b, M.gold, [[x - g.ow / 2, y0, fz], ...head.map(([px, py]) => [x + px, py, fz]), [x + g.ow / 2, y0, fz]], { w: gold, n: [0, 0, 1], edge: fz });
  }
  if (sill) {
    const sw = w + 2 * frame + 2 * sillOut;
    b.box(stone, [sw, 0.1, fz + 0.1], { at: [x, y0 - 0.05, (fz + 0.1) / 2 - 0.06], faces: { ny: false, nz: false }, color: TINT.lit });
  }
  if (mullion) {
    const mt = ys + rise * 0.35;
    b.box(stone, [0.07, mt - y0, 0.06], { at: [x, (y0 + mt) / 2, gz + 0.03], faces: { ny: false, nz: false }, color: TINT.lit });
    b.lathe(M.gold, [{ y: mt - 0.07, r: 0.02 }, { y: mt, r: 0.09 }, { y: mt + 0.07, r: 0.02 }], { segments: 6, smooth: true, at: [x, 0, gz + 0.03] });
  }
  b.pop();
  return { ys, top };
}

/**
 * A rose window on a wall whose outer face is z = 0 (applied on the face), centred at (cx, cy):
 * petals of stained glass (each maps the lancet glass radially, its point outward), gold tracery —
 * spokes, an inner ring, a mid ring and a glowing gold boss — a polished surround `depth` proud
 * with a gold rim.
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ cx?: number, cy: number, r: number, petals?: number, depth?: number, frame?: number,
 *   z?: number, glass?: Material }} o
 */
export function roseWindow(b, M, o) {
  const { cx = 0, cy, r, petals = 12, depth = 0.16, frame = 0.18, z = 0 } = o;
  const glass = o.glass ?? M.glass;
  const segs = petals * 2;
  const r0 = r * 0.24;
  const gz = 0.012;
  const fz = depth + gz;
  const S = b.mat(M.smooth);
  const [U, V] = b.units(S);
  const P = (a, rr, zz) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, zz];
  b.push([0, 0, z]);
  // petals: trapezoids between the boss and the rim, the lancet glass mapped point-outward
  const G = b.mat(glass);
  for (let k = 0; k < petals; k++) {
    const a0 = (k / petals) * TAU + Math.PI / 2;
    const a1 = ((k + 1) / petals) * TAU + Math.PI / 2;
    const am = (a0 + a1) / 2;
    // two quads per petal (its two halves), so the petal's point lands on the rim at its middle
    quadFacing(b, G, [P(a0, r0, gz), P(am, r0, gz), P(am, r, gz), P(a0, r, gz)], [0, 0, 1], [[0.3, 0], [0.5, 0], [0.5, 1], [0, 0.82]]);
    quadFacing(b, G, [P(am, r0, gz), P(a1, r0, gz), P(a1, r, gz), P(am, r, gz)], [0, 0, 1], [[0.5, 0], [0.7, 0], [1, 0.82], [0.5, 1]]);
  }
  // the boss: glowing gold
  for (let k = 0; k < segs; k++) {
    const a0 = (k / segs) * TAU, a1 = ((k + 1) / segs) * TAU;
    triFacing(b, M.goldGlow, [cx, cy, gz + 0.03], P(a0, r0, gz + 0.03), P(a1, r0, gz + 0.03), [0, 0, 1],
      (p) => [(p[0] - cx) / (2 * r0) + 0.5, (p[1] - cy) / (2 * r0) + 0.5]);
  }
  // tracery: gold spokes between the petals, rings at the boss and mid-way (their widths as they were:
  // GoldTrim's strips give them rim normals and the mid-gold row, nothing more)
  const zt = gz + 0.025;
  const gw = Math.max(0.035, r * 0.028);
  for (let k = 0; k < petals; k++) {
    const a = (k / petals) * TAU + Math.PI / 2;
    const ux = Math.cos(a), uy = Math.sin(a);
    const px = -uy * gw, py = ux * gw;
    goldStrip(b, M.gold, [cx + ux * r0 + px, cy + uy * r0 + py, zt], [cx + ux * r + px, cy + uy * r + py, zt],
      [cx + ux * r - px, cy + uy * r - py, zt], [cx + ux * r0 - px, cy + uy * r0 - py, zt], [0, 0, 1]);
  }
  // a gold ring from rr − wdt to rr + wdt in the plane zz (traced clockwise: outward is away from the centre)
  const ring = (rr, wdt, zz, edge = 0) => {
    const pts = [];
    for (let k = 0; k < segs; k++) pts.push(P(-(k / segs) * TAU, rr - wdt, zz));
    goldPath(b, M.gold, pts, { w: 2 * wdt, n: [0, 0, 1], closed: true, edge });
  };
  ring(r0, gw, zt + 0.004);
  ring(r * 0.62, gw * 0.8, zt + 0.004);
  // the reveal (a cylinder facing in), the frame and its gold rim
  for (let k = 0; k < segs; k++) {
    const a0 = (k / segs) * TAU, a1 = ((k + 1) / segs) * TAU;
    const am = (a0 + a1) / 2;
    const s0 = (k / segs) * TAU * r;
    const s1 = ((k + 1) / segs) * TAU * r;
    quadFacing(b, S, [P(a0, r, fz), P(a1, r, fz), P(a1, r, gz), P(a0, r, gz)], [-Math.cos(am), -Math.sin(am), 0],
      [[s0 / U, fz / V], [s1 / U, fz / V], [s1 / U, 0], [s0 / U, 0]], TINT.reveal);
  }
  const rf = r + frame;
  for (let k = 0; k < segs; k++) {
    const a0 = (k / segs) * TAU, a1 = ((k + 1) / segs) * TAU;
    quadFacing(b, S, [P(a0, r, fz), P(a1, r, fz), P(a1, rf - 0.04, fz), P(a0, rf - 0.04, fz)], [0, 0, 1], (p) => [p[0] / U, p[1] / V], TINT.lit);
  }
  // the gold rim (0.04 on the face, its outer edge back to the wall)
  ring(rf - 0.02, 0.02, fz, fz);
  b.pop();
}

// =================================================================================================
// Spires, pinnacles, finials
// =================================================================================================

/**
 * A gold finial standing at (x, y, z) whose needle ends exactly at `top`: a rod, an orb and — `star`
 * — the city's four-pointed compass star in glowing gold (in two crossed planes).
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ x?: number, z?: number, y: number, top: number, s?: number, star?: boolean, orb?: boolean }} o
 *   s: the size (1 ≈ a 0.25 u orb); orb: false leaves the orb out (a tiny finial, seen from afar)
 */
export function finial(b, M, { x = 0, z = 0, y, top, s = 1, star = false, orb = true }) {
  const G = M.gold;
  const h = top - y;
  if (h <= 0.02) return;
  const orbY = y + Math.min(h * 0.32, 0.3 * s);
  // (round gold: smooth normals)
  b.lathe(G, [{ y, r: 0.05 * s }, { y: top, r: 0 }], { segments: 4, smooth: true, at: [x, 0, z], ...MID_ROW });
  if (orb) {
    b.lathe(G, [
      { y: orbY - 0.13 * s, r: 0.02 }, { y: orbY - 0.08 * s, r: 0.1 * s }, { y: orbY + 0.05 * s, r: 0.11 * s },
      { y: orbY + 0.13 * s, r: 0.02 },
    ], { segments: s > 0.9 ? 8 : 6, smooth: true, at: [x, 0, z] });
  }
  if (star) {
    // (its upper ray stays under the needle's tip: the tip is the apex)
    const R = Math.min(0.3 * s, (top - orbY) * 0.4);
    const sy = Math.min(top - R - 0.1 * s, orbY + 0.42 * s);
    starGlyph(b, M.goldGlow, x, sy, z, R, 0);
    starGlyph(b, M.goldGlow, x, sy, z, R, Math.PI / 2);
  }
}

/**
 * The compass star: four long rays and four short ones, a flat glyph centred at (x, y, z) in the
 * vertical plane turned `yaw` (0: facing ±Z), both faces.
 * @param {MeshBuilder} b
 * @param {Material} mat
 * @param {number} x @param {number} y @param {number} z @param {number} R ray length
 * @param {number} yaw
 */
export function starGlyph(b, mat, x, y, z, R, yaw) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const P = (u, v) => [x + u * cs, y + v, z - u * sn];
  const nF = [sn, 0, cs];
  const nB = [-sn, 0, -cs];
  const w = R * 0.2;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + Math.PI / 2;
    const len = k % 2 === 0 ? R : R * 0.5;
    const tip = P(Math.cos(a) * len, Math.sin(a) * len);
    const l = P(Math.cos(a + Math.PI / 2) * w * (k % 2 ? 0.6 : 1), Math.sin(a + Math.PI / 2) * w * (k % 2 ? 0.6 : 1));
    const r = P(Math.cos(a - Math.PI / 2) * w * (k % 2 ? 0.6 : 1), Math.sin(a - Math.PI / 2) * w * (k % 2 ? 0.6 : 1));
    const uv = (p) => [0.5 + ((p[0] - x) * cs - (p[2] - z) * sn) / (2 * R), 0.5 + (p[1] - y) / (2 * R)];
    for (const n of [nF, nB]) {
      triFacing(b, mat, l, r, tip, n, uv);
    }
  }
}

/**
 * A pinnacle on (x, y, z) whose tip ends exactly at y + h: a polished square shaft with gablets on
 * its four faces, a gold collar, a slender gilded needle (smooth round gold) with gold crockets on its
 * arrises, a gold finial.
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ x?: number, y: number, z?: number, w?: number, h: number, crockets?: number,
 *   star?: boolean, facets?: number, stone?: Material, yaw?: number, orb?: boolean, gablets?: boolean }} o
 *   orb: false leaves the finial's orb out (`finial`); gablets: false leaves the gablets out (a small
 *   pinnacle seen from afar: a shaft, a gold collar, the needle)
 */
export function pinnacle(b, M, { x = 0, y, z = 0, w = 0.44, h, crockets = 2, star = false, facets = 4, stone, yaw = 0, orb = true, gablets = true }) {
  const S = stone ?? M.smooth;
  const hs = Math.min(h * 0.36, w * 2.2);
  const top = y + h;
  const fin = Math.min(0.42, h * 0.16);
  const yt = top - fin;
  b.push([x, y, z], yaw);
  b.box(S, [w, hs, w], { at: [0, hs / 2, 0], faces: { ny: false }, color: TINT.lit });
  // gablets: a little gable on each face, standing a hair proud
  const gh = w * 0.7;
  for (let k = 0; k < (gablets ? 4 : 0); k++) {
    const a = (k * Math.PI) / 2;
    const ox = Math.sin(a), oz = Math.cos(a);
    const tx = Math.cos(a), tz = -Math.sin(a);
    const d = w / 2 + 0.012;
    const p0 = [ox * d - tx * w / 2, hs, oz * d - tz * w / 2];
    const p1 = [ox * d + tx * w / 2, hs, oz * d + tz * w / 2];
    const p2 = [ox * d, hs + gh, oz * d];
    triFacing(b, S, p0, p1, p2, [ox, 0, oz], (p) => [(p[0] * tx + p[2] * tz) / 2, p[1] / 2]);
    // the gablet's gold coping: a strip down each rake, a hair proud
    for (const [ea, eb] of [[p0, p2], [p1, p2]]) {
      const lo = 0.028;
      const pr = (q, k) => [q[0] + ox * 0.006, q[1] + k, q[2] + oz * 0.006];
      goldStrip(b, M.gold, pr(ea, 0), pr(eb, 0), pr(eb, lo), pr(ea, lo), [ox, 0, oz]);
    }
  }
  // the gold collar (a band: GOLD_EDGE.min tall)
  goldBar(b, M.gold, [w + 0.05, GOLD_EDGE.min, w + 0.05], { at: [0, hs + 0.01, 0], faces: { ny: false } });
  // the needle, gilded (the gilding pass: every pinnacle's), smooth round gold
  const ph = facets === 4 ? Math.PI / 4 : facePhase(facets);
  const rN = facets === 4 ? w * 0.36 * Math.SQRT2 : w * 0.4;
  b.lathe(M.gold, [{ y: hs, r: rN }, { y: yt - y, r: 0.02 }], { segments: facets, phase: ph, smooth: true, ...MID_ROW });
  // crockets: gold knops on the arrises
  for (let i = 1; i <= crockets; i++) {
    const t = i / (crockets + 1);
    const yy = hs + (yt - y - hs) * t;
    const rr = rN + (0.02 - rN) * t;
    for (let k = 0; k < facets; k++) {
      const a = ph + (k / facets) * TAU;
      knop(b, M.gold, [Math.cos(a) * rr, yy, -Math.sin(a) * rr], [Math.cos(a), 0, -Math.sin(a)], 0.08);
    }
  }
  b.pop();
  finial(b, M, { x, z, y: yt, top, s: Math.min(1, w * 1.6), star, orb });
}

/**
 * The needles' gold (`needleSpire`; the gilding pass, SKY_CITY.md §14.3): the bands' height × `band`
 * (of the height asked), the gilded tip × `tip` (of the `gild` asked; at most 70 % of the facets).
 */
const NEEDLE_GOLD = Object.freeze({ band: 1.5, tip: 1.8 });

/**
 * The needles' gold ribs (`needleSpire`, `needleRibs`; the gilding pass, SKY_CITY.md §14.3): a gold line
 * up every arris of a needle's facets, as the painting's cathedral spires carry them — `k` × the facet's
 * width there, at most `max` (`GOLD_EDGE.line`), so it tapers with the needle; from the foot to where
 * that would fall under `min` (`GOLD_EDGE.min`: 1.5–1.7 px at the front view's 17–19 px/u — a thinner
 * line twinkles) or to the gilded tip; a needle whose facets are narrower than `min` / `k` has none.
 * `proud` out along the arris's bisector, its rims tilted `round`° (GoldTrim's 40°), u along its
 * length; on `sky_gold`'s even pale row (`GOLD_PALE_V`) warmed by `tint` (a vertex tint: the painting's
 * light amber lines). Measured on the front walk (one-frame flicker against the city without ribs,
 * render scale 1 / 0.7): these +4.45 / +4.19 %; the mid row (`GOLD_MID_V`) at these widths ≈ +11 %;
 * the pale row untinted +3.5 %; 0.1 u wherever the facets are ≥ 0.3 u (the rule of part 1's ribs,
 * dropped: SKY_CITY.md §14.2) +11.4 % on the mid row, +4.8 % on the pale one; `max` 0.14 +4.75 %,
 * 0.16 (`k` 0.25) +5.3 %.
 */
const NEEDLE_RIB = Object.freeze({ k: 0.2, min: GOLD_EDGE.min, max: GOLD_EDGE.line, proud: 0.012, round: GOLD_EDGE.round, tint: [1, 0.88, 0.66] });

/**
 * A needle's gold ribs (`NEEDLE_RIB`) up the arrises of its faceted lathe: `rings` bottom → top (the
 * facets' profile at (x, z), `facets` of them from `phase`, the lathe's convention), at most to `yEnd`.
 * Per ring segment and arris one `goldStrip` centred on the arris (the facets' corner: its normal the
 * two facets' bisector along the slant), `NEEDLE_RIB.proud` out along it, its width at each ring the
 * rule's; the last segment cut where the rule's width reaches `min` (or at `yEnd`). Decoration only: no
 * collider, the silhouette ≤ 0.04 u proud (the strip's edges over the facets: ≤ proud + max/2 · tan(π/n)).
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ x: number, z: number, rings: { y: number, r: number }[], facets: number, phase: number, yEnd: number }} o
 */
function needleRibs(b, M, { x, z, rings, facets, phase, yEnd }) {
  const R = NEEDLE_RIB;
  // a facet's width per unit of radius; the rib's width at a radius; the radius where it reaches `min`
  const fw = 2 * Math.sin(Math.PI / facets);
  const width = (rr) => Math.min(R.k * fw * rr, R.max);
  const rStop = R.min / (R.k * fw);
  /** @type {{ y: number, r: number }[]} */
  const pts = [];
  for (const g of rings) {
    if (g.y > yEnd + 1e-9 || g.r < rStop - 1e-9) {
      const p = pts[pts.length - 1];
      if (p) {
        let s = 1;
        if (g.y > yEnd) s = Math.min(s, (yEnd - p.y) / (g.y - p.y));
        if (g.r < rStop) s = Math.min(s, (p.r - rStop) / (p.r - g.r));
        if (s > 1e-6) pts.push({ y: p.y + (g.y - p.y) * s, r: p.r + (g.r - p.r) * s });
      }
      break;
    }
    pts.push(g);
  }
  if (pts.length < 2) return;
  for (let k = 0; k < facets; k++) {
    const a = phase + (k / facets) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    // the arris's horizontal tangent; each segment's normal (the facets' bisector along the slant)
    const t = [-sa, 0, -ca];
    /** @type {number[][]} */
    const ns = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const dy = pts[i + 1].y - pts[i].y, dr = pts[i].r - pts[i + 1].r;
      ns.push(unit([ca * dy, dr, -sa * dy]));
    }
    // (a joint's offset along both segments' mean, so the strips meet)
    const nAt = (i) => (i === 0 ? ns[0] : i >= ns.length ? ns[ns.length - 1]
      : unit([ns[i - 1][0] + ns[i][0], ns[i - 1][1] + ns[i][1], ns[i - 1][2] + ns[i][2]]));
    const corner = (i, side) => {
      const p = pts[i], n = nAt(i), h = (width(p.r) / 2) * side;
      return [x + ca * p.r + t[0] * h + n[0] * R.proud, p.y + n[1] * R.proud, z - sa * p.r + t[2] * h + n[2] * R.proud];
    };
    let s0 = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      goldStrip(b, M.gold, corner(i, -1), corner(i + 1, -1), corner(i + 1, 1), corner(i, 1), ns[i], { u0: s0, round: R.round, v: GOLD_PALE_V, color: R.tint });
      s0 += Math.hypot(pts[i + 1].y - pts[i].y, pts[i + 1].r - pts[i].r);
    }
  }
}

/**
 * A faceted needle spire from (x, y0, z) — base radius r — whose finial tip ends exactly at `top`:
 * its facets (`mat`), gold ribs up their arrises (`NEEDLE_RIB`: as wide as the facets allow, tapering),
 * gold bands at the fractions `bands` of its height (rounded: `goldBand`, `NEEDLE_GOLD.band` × the
 * height asked, radial normals), gold crockets on its arrises (`crockets` per arris), `gablets` little
 * gables round its foot (with a glass slit), a gilded tip (`NEEDLE_GOLD.tip` × the `gild` asked, smooth
 * round gold on the mid row) and a gold finial with the compass star.
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ x?: number, z?: number, y0: number, r: number, top: number, facets?: number,
 *   mat?: Material, bands?: number[], crockets?: number, gablets?: number, star?: boolean,
 *   finial?: number, flare?: number, profile?: 'straight'|'needle', curve?: number, gild?: number,
 *   bandH?: number, bandMat?: Material }} o
 *   finial: the finial's size (default from r); flare: the foot spreads to r × (1 + flare) (a broach);
 *   profile: 'straight' facets (a pyramid) or a concave 'needle' (wide at the foot, long and thin above);
 *   curve: the needle's concavity (its radius ∝ (1 − t)^curve: 1.65, the default, a gothic needle;
 *   ≈ 1.2 a straighter lance); gild: a gilded tip — the facets' top `gild` u (at most 70 % of them) in
 *   gold under the finial, a collar band at its foot (0, the default: none); bandH: the bands' height
 *   (default from r); bandMat: the material of one band, the gilded tip's collar (else the highest;
 *   the others are gold metal): the default the gold metal, the glowing gold a ring of light at night
 * @returns {{ tip: number }} the facets' tip height (the finial stands on it)
 */
export function needleSpire(b, M, o) {
  const { x = 0, z = 0, y0, r, top, facets = 8, bands = [0.3, 0.62], crockets = 0, gablets = 0, star = true, flare = 0, profile = 'straight', curve = 1.65, gild = 0, bandH, bandMat = M.gold } = o;
  const NG = NEEDLE_GOLD;
  const S = o.mat ?? M.smooth;
  const fs = o.finial ?? Math.min(1.6, Math.max(0.6, r * 0.9));
  const fin = Math.min((top - y0) * 0.2, 0.95 * fs);
  const tip = top - fin;
  const ph = facePhase(facets);
  const H = tip - y0;
  const needle = profile === 'needle';
  const rAt = needle ? (t) => 0.025 + (r - 0.025) * Math.pow(1 - t, curve) : (t) => r + (0.025 - r) * t;
  /** @type {{ y: number, r: number }[]} */
  const rings = [];
  const ts = needle ? [0, 0.07, 0.17, 0.3, 0.46, 0.66, 1] : [0, 1];
  // (the gilded tip: the facets above tG in gold — NG.tip × the `gild` asked, at most 70 % of them —;
  // none, the facets whole)
  const tG = gild > 0 ? Math.max(0.3, 1 - (gild * NG.tip) / H) : 1;
  for (const t of tG < 1 ? [...ts.filter((q) => q < tG), tG] : ts) rings.push({ y: y0 + H * t, r: rAt(t) });
  if (flare > 0) {
    rings[0].r = r * (1 + flare);
    if (!needle) rings.splice(1, 0, { y: y0 + H * 0.08, r: rAt(0.08) });
  }
  b.lathe(S, rings, { segments: facets, phase: ph, smooth: false, at: [x, 0, z], color: TINT.lit });
  if (tG < 1) {
    // (round gold: smooth normals, the mid row)
    b.lathe(M.gold, [tG, ...ts.filter((q) => q > tG)].map((t) => ({ y: y0 + H * t, r: rAt(t) })), { segments: facets, phase: ph, smooth: true, at: [x, 0, z], ...MID_ROW });
  }
  // gold ribs up the facets' arrises, to the gilded tip at most (NEEDLE_RIB)
  needleRibs(b, M, { x, z, rings, facets, phase: ph, yEnd: y0 + H * Math.min(tG, 1) });
  // (one band in `bandMat` — the gilded tip's collar, else the highest — the others in gold metal:
  // with the glowing gold on every band a forest of needles reads as rows of lit dashes at night)
  const lit = tG < 1 ? tG : Math.max(...bands);
  for (const t of tG < 1 ? [...bands, tG] : bands) {
    const yb = y0 + H * t;
    const rb = rAt(t);
    const bh = (bandH ?? Math.max(0.08, Math.min(0.2, r * 0.12))) * NG.band;
    // (the profile as before — 6 % + 0.02 out at its foot, 3 % + 0.02 at its top, a flat top into
    // 0.9 × the needle — rounded; the glowing collar on its even glowing row)
    const glows = t === lit && bandMat !== M.gold;
    goldBand(b, t === lit ? bandMat : M.gold, {
      x, z, y: yb - bh / 2, h: bh, r: rb * 0.93 + 0.02, r1: rb * 0.9 + 0.02, proud: rb * 0.13, segments: facets, phase: ph,
      v: glows ? GOLD_GLOW_V : undefined, round: BAND_ROUND,
    });
  }
  if (crockets > 0) {
    const cs = Math.max(0.07, Math.min(0.14, r * 0.1));
    for (let i = 1; i <= crockets; i++) {
      const t = 0.06 + (0.86 * i) / (crockets + 1);
      const yy = y0 + H * t;
      const rr = rAt(t);
      for (let k = 0; k < facets; k++) {
        const a = ph + (k / facets) * TAU;
        knop(b, M.gold, [x + Math.cos(a) * rr, yy, z - Math.sin(a) * rr], [Math.cos(a), 0, -Math.sin(a)], cs);
      }
    }
  }
  if (gablets > 0) {
    // little gables on every (facets / gablets)-th facet, from the foot: a polished triangle with a
    // glass slit and gold coping, standing on the facet's face
    const step = Math.max(1, Math.round(facets / gablets));
    const fw = 2 * r * Math.sin(Math.PI / facets);
    // (start so that the facet toward +Z has one)
    const kFront = Math.round((1.5 * Math.PI - ph) / (TAU / facets) - 0.5);
    for (let k = ((kFront % step) + step) % step; k < facets; k += step) {
      const a = ph + ((k + 0.5) / facets) * TAU; // the facet's centre
      const ap = r * Math.cos(Math.PI / facets) + 0.04;
      const gw = fw * 0.72;
      const gh = Math.min(H * 0.22, gw * 1.6);
      b.push([x + Math.cos(a) * ap, y0, z - Math.sin(a) * ap], a + Math.PI / 2);
      // (local +Z = outward)
      const p0 = [-gw / 2, 0, 0], p1 = [gw / 2, 0, 0], p2 = [0, gh, 0];
      triFacing(b, S, p0, p1, p2, [0, 0, 1], (p) => [p[0] / 2, p[1] / 2], TINT.lit);
      // its two roof slopes back into the spire
      triFacing(b, S, p0, p2, [-gw * 0.1, gh * 0.55, -gw * 0.6], unit([-gh, gw / 2, 0.6]), (p) => [p[2], p[1]], TINT.reveal);
      triFacing(b, S, p1, [gw * 0.1, gh * 0.55, -gw * 0.6], p2, unit([gh, gw / 2, 0.6]), (p) => [p[2], p[1]], TINT.reveal);
      const sw = gw * 0.22;
      lancetGlass(b, M.glass, 0, gh * 0.14, sw, gh * 0.5, 0.012);
      for (const [ea, eb] of [[p0, p2], [p1, p2]]) {
        const len = Math.hypot(eb[0] - ea[0], eb[1] - ea[1]);
        const ang = Math.atan2(eb[1] - ea[1], eb[0] - ea[0]);
        goldBar(b, M.gold, [len + 0.04, 0.045, 0.045], { at: [(ea[0] + eb[0]) / 2, (ea[1] + eb[1]) / 2, 0.01], rot: [0, 0, ang] });
      }
      b.pop();
    }
  }
  finial(b, M, { x, z, y: tip - 0.02, top, s: fs, star });
  return { tip };
}

/**
 * A slender octagonal turret (polished) at (x, z) from y0 to yT, radius r: gold rings up its shaft,
 * glass slits on its faces toward the front (+Z and the two diagonals), a corbelled cornice with a
 * gold line, crowned by a needle spire whose finial ends exactly at `top`.
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ x?: number, z?: number, y0: number, r: number, yT: number, top: number, rings?: number,
 *   slits?: number, crockets?: number, bands?: number[], back?: boolean, curve?: number, pipes?: boolean,
 *   gild?: number, bandH?: number, bandMat?: Material, ringH?: number }} o
 *   slits: rows of glass slits; back: slits all round (else only toward the front); curve: the
 *   needle's concavity (`needleSpire`'s; 1.65 by default); pipes: gold piping up the shaft's four
 *   arrises toward the front; gild, bandH, bandMat: the needle's gilded tip, bands' height and
 *   material (`needleSpire`'s); ringH: the shaft's gold rings' height (0.08)
 */
export function turret(b, M, { x = 0, z = 0, y0, r, yT, top, rings = 2, slits = 2, crockets = 3, bands = [0.4], back = false, curve = 1.65, pipes = false, gild = 0, bandH, bandMat, ringH = 0.08 }) {
  const ph = facePhase(8);
  const H = yT - y0;
  b.lathe(M.smooth, [{ y: y0, r }, { y: yT, r: r * 0.95 }], { segments: 8, phase: ph, smooth: false, at: [x, 0, z], color: TINT.lit });
  if (pipes && H > 1.2) {
    // (the arrises round the faces toward +Z and its two diagonals: lathe angles ph + k·TAU/8, k 4–7)
    for (let k = 4; k <= 7; k++) {
      const a = ph + (k / 8) * TAU;
      const c = Math.cos(a), s = Math.sin(a);
      b.tube(M.gold, [x + c * (r + 0.012), y0 + 0.35, z - s * (r + 0.012)], [x + c * (r * 0.95 + 0.012), yT - 0.06, z - s * (r * 0.95 + 0.012)], 0.026, 0.024, { segments: 4 });
    }
  }
  for (let i = 1; i <= rings; i++) {
    const t = i / (rings + 1);
    goldRing(b, M.gold, { x, z, y: y0 + H * t, h: ringH, r: r * (1 - 0.05 * t), proud: 0.035, segments: 8, phase: ph });
  }
  // the cornice: corbelled out, a gold line on its lip
  b.lathe(M.smooth, [{ y: yT - 0.04, r: r * 0.95 }, { y: yT + 0.1, r: r * 1.14 }, { y: yT + 0.24, r: r * 1.14 }, { y: yT + 0.24, r: r * 0.8 }], { segments: 8, phase: ph, smooth: false, at: [x, 0, z], color: TINT.lit });
  goldRing(b, M.gold, { x, z, y: yT + 0.2, h: 0.05, r: r * 1.14, proud: 0.02, segments: 8, phase: ph, anchor: 'top' });
  // glass slits: rows on the front faces (or all round)
  const ap = r * 0.95 * Math.cos(Math.PI / 8) + 0.006;
  const sw = Math.max(0.12, r * 0.34);
  const faces = back ? [0, 1, 2, 3, 4, 5, 6, 7] : [5, 4, 6];
  for (let row = 0; row < slits; row++) {
    const yy = y0 + H * (0.18 + (0.64 * (row + 0.5)) / Math.max(1, slits));
    const sh = Math.min(1.4, H * 0.5 / Math.max(1, slits));
    for (const k of faces) {
      const a = ph + ((k + 0.5) / 8) * TAU;
      b.push([x + Math.cos(a) * ap, 0, z - Math.sin(a) * ap], a + Math.PI / 2);
      lancetGlass(b, M.glass, 0, yy - sh / 2, sw, sh, 0);
      b.pop();
    }
  }
  if (r >= 0.5) {
    // a crown of four small pinnacles round the needle's foot
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      // (small, seen from afar: no gablets, crockets or orb)
      pinnacle(b, M, { x: x + Math.cos(a) * r * 0.98, y: yT + 0.24, z: z - Math.sin(a) * r * 0.98, w: Math.max(0.14, r * 0.26), h: Math.min(1.6, (top - yT) * 0.2), crockets: 0, orb: false, gablets: false });
    }
  }
  needleSpire(b, M, { x, z, y0: yT + 0.24, r: r * 0.92, top, facets: 8, bands, crockets, gablets: 0, star: true, profile: 'needle', curve, gild, bandH, bandMat });
}

/**
 * A bare lancet of glass (no frame) in the plane z, facing +Z: a flat slit for small things.
 * @param {MeshBuilder} b @param {Material} glass
 * @param {number} x @param {number} y0 @param {number} w @param {number} h @param {number} [z]
 */
export function lancetGlass(b, glass, x, y0, w, h, z = 0) {
  const G = b.mat(glass);
  const [gu, gv] = b.units(G);
  const rise = archRise(w, 0.6);
  const ys = Math.max(y0 + 0.02, y0 + h - rise);
  const out = archOutline(w, y0, ys, 0.6, 4);
  b.poly(G, out.map(([px, py]) => [x + px, py, z]), {
    uAxis: [gu / w, 0, 0], vAxis: [0, gv / (ys + rise - y0), 0], origin: [x - w / 2, y0, z], normal: [0, 0, 1],
  });
}

// =================================================================================================
// Masonry: buttresses, flyers, gables, roofs
// =================================================================================================

/**
 * A stepped buttress against a wall whose face is z = 0, projecting along +Z, centred on x = 0:
 * `stages` [[top, projection], …] from y0 up (projections shrinking), each step under a sloped
 * weathering with a gold line on its edge; the top is a weathering back to the wall (`cap`
 * 'slope'), or flat (`'flat'`, to carry a pinnacle: the returned point).
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ w?: number, y0?: number, stages: [number, number][], cap?: 'slope'|'flat', stone?: Material,
 *   gold?: boolean, pipe?: boolean }} o
 *   pipe: a thin vertical gold line up the middle of each stage's face (gold piping)
 * @returns {{ top: number, proj: number }} where the buttress ends (its top, its last projection)
 */
export function buttress(b, M, { w = 0.6, y0 = 0, stages, cap = 'slope', stone, gold = true, pipe = false }) {
  const S = stone ?? M.marble;
  let ya = y0;
  for (let i = 0; i < stages.length; i++) {
    const [yb, p] = stages[i];
    const next = i + 1 < stages.length ? stages[i + 1][1] : (cap === 'slope' ? 0 : p);
    const hgt = yb - ya;
    if (hgt > 1e-3) {
      b.box(S, [w, hgt, p], { at: [0, ya + hgt / 2, p / 2], faces: { nz: false, ny: false, py: next >= p - 1e-4 }, cutsT: i === 0 ? FOOT_CUTS : undefined });
    }
    // (the piping: from above the foot — or the step below — to under this step's weathering)
    const p0 = ya + (i === 0 ? 0.4 : 0.12);
    const p1 = yb - 0.06;
    if (pipe && p1 - p0 > 0.5) {
      goldBar(b, M.gold, [GOLD_EDGE.min, p1 - p0, 0.02], { at: [0, (p0 + p1) / 2, p + 0.01], faces: { ny: false, py: false, nz: false } });
    }
    if (next < p - 1e-4) {
      // the weathering: a slope from the step's edge back to the next face
      const sh = (p - next) * 0.9;
      const n = unit([0, p - next, sh]);
      quadFacing(b, S, [[-w / 2, yb, p], [w / 2, yb, p], [w / 2, yb + sh, next], [-w / 2, yb + sh, next]], n, (q) => [q[0] / 2, (q[1] + q[2]) / 2], TINT.lit);
      for (const s of [-1, 1]) {
        triFacing(b, S, [s * w / 2, yb, next], [s * w / 2, yb, p], [s * w / 2, yb + sh, next], [s, 0, 0], (q) => [q[2] / 2, q[1] / 2]);
      }
      // (the gold line hugs the step's edge: its top 0.025 over it, the rest down the face below)
      if (gold) goldBar(b, M.gold, [w + 0.03, GOLD_EDGE.min, 0.045], { at: [0, yb + 0.025 - GOLD_EDGE.min / 2, p + 0.004], faces: { ny: false } });
    }
    ya = yb;
  }
  const last = stages[stages.length - 1];
  if (cap === 'flat') {
    b.box(M.smooth, [w + 0.08, 0.1, last[1] + 0.06], { at: [0, last[0] + 0.05, last[1] / 2], color: TINT.lit });
    if (gold) goldBar(b, M.gold, [w + 0.1, GOLD_EDGE.min, last[1] + 0.08], { at: [0, last[0] + 0.025 - GOLD_EDGE.min / 2, last[1] / 2], faces: { ny: false } });
    return { top: last[0] + 0.1, proj: last[1] };
  }
  return { top: last[0], proj: last[1] };
}

/**
 * A flying buttress from a pier (`a`: the top of the arch's foot, on the pier's inner face) to a
 * wall (`c`: where it meets the clerestory), `w` wide: a straight coping on top with a gold line,
 * an arched underside — thick at the pier (`d0`), thinner at the wall (`d1`), `thin` at its middle.
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ a: number[], c: number[], w?: number, d0?: number, d1?: number, thin?: number, n?: number,
 *   stone?: Material, gold?: boolean }} o
 */
export function flyingButtress(b, M, { a, c, w = 0.32, d0 = 1.2, d1 = 0.8, thin = 0.26, n = 7, stone, gold = true }) {
  const S = b.mat(stone ?? M.marble);
  const [U, V] = b.units(S);
  const hx = c[0] - a[0], hz = c[2] - a[2];
  const L = Math.hypot(hx, hz) || 1;
  const ux = hx / L, uz = hz / L;
  const sx = -uz * w / 2, sz = ux * w / 2;
  const rise = Math.max(0, (d0 + d1) / 2 - thin);
  const top = (t) => [a[0] + hx * t, a[1] + (c[1] - a[1]) * t, a[2] + hz * t];
  const bot = (t) => {
    const p = top(t);
    p[1] -= d0 + (d1 - d0) * t - rise * Math.sin(Math.PI * t);
    return p;
  };
  const off = (p, s) => [p[0] + sx * s, p[1], p[2] + sz * s];
  const uvS = (p) => [((p[0] - a[0]) * ux + (p[2] - a[2]) * uz) / U, p[1] / V];
  const sideN = [sx, 0, sz].map((v) => v / (w / 2));
  for (let k = 0; k < n; k++) {
    const t0 = k / n, t1 = (k + 1) / n;
    const T0 = top(t0), T1 = top(t1), B0 = bot(t0), B1 = bot(t1);
    for (const s of [-1, 1]) {
      quadFacing(b, S, [off(B0, s), off(B1, s), off(T1, s), off(T0, s)], [sideN[0] * s, 0, sideN[2] * s], uvS);
    }
    // the underside (an arch's soffit, tinted)
    const dy = B1[1] - B0[1];
    const nb = unit([ux * dy, -L / n, uz * dy]);
    quadFacing(b, S, [off(B0, -1), off(B0, 1), off(B1, 1), off(B1, -1)], nb, (p) => [(p[0] + p[2]) / U, ((p[0] - a[0]) * ux + (p[2] - a[2]) * uz) / V], TINT.soffit);
  }
  // the coping: a polished slab along the top, a gold line down each edge
  const cl = Math.hypot(L, c[1] - a[1]);
  const pitch = Math.atan2(c[1] - a[1], L);
  const mid = top(0.5);
  const yaw = Math.atan2(ux, uz);
  b.box(M.smooth, [w + 0.06, 0.08, cl], { at: [mid[0], mid[1] + 0.04, mid[2]], rot: [-pitch, yaw, 0, 'YXZ'], color: TINT.lit });
  if (gold) {
    for (const s of [-1, 1]) {
      goldBar(b, M.gold, [0.03, GOLD_EDGE.min, cl], { at: [mid[0] + sx * s * 1.12, mid[1] + 0.075 - GOLD_EDGE.min / 2, mid[2] + sz * s * 1.12], rot: [-pitch, yaw, 0, 'YXZ'], faces: { ny: false } });
    }
  }
}

/**
 * A triangular gable panel facing +Z in the plane z (its back at z − d): base from (−hw, y0) to
 * (hw, y0), apex (0, y0 + rise); a polished coping along its two rakes with a gold line on top and,
 * `rake` > 0, a gold band that wide along both rakes under it (`goldPath` in the face's plane), gold
 * crockets along them and a pinnacle-finial at the apex (`finialH` tall, ending exactly at its top).
 * Returns the apex.
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ hw: number, y0: number, rise: number, z?: number, d?: number, coping?: number,
 *   crockets?: number, finialH?: number, stone?: Material, star?: boolean, back?: boolean,
 *   face?: boolean, tracery?: number, skip?: number, rake?: number }} o
 *   rake: a gold rake that wide along both rakes, under the coping (0: none)
 *   face: false leaves the triangle's front out (a caller that drew it: an `archPanel`);
 *   tracery: that many slender blind lancets across the gable (polished panels outlined in gold,
 *   stepping up to the apex); skip: leave that many out in the middle (room for a rose)
 * @returns {{ apex: number, top: number }}
 */
export function gablePanel(b, M, { hw, y0, rise, z = 0, d = 0.3, coping = 0.16, crockets = 3, finialH = 1.2, stone, star = true, back = true, face = true, tracery = 0, skip = 0, rake = 0 }) {
  const S = b.mat(stone ?? M.marble);
  const [U, V] = b.units(S);
  const uv = (p) => [p[0] / U, p[1] / V];
  const A = [0, y0 + rise];
  if (face) triFacing(b, S, [-hw, y0, z], [hw, y0, z], [0, y0 + rise, z], [0, 0, 1], uv);
  if (tracery > 0) {
    const cw = (2 * hw) / tracery;
    const lw = cw * 0.5;
    const first = Math.floor((tracery - skip) / 2);
    for (let i = 0; i < tracery; i++) {
      if (skip > 0 && i >= first && i < first + skip) continue;
      const cx = -hw + (i + 0.5) * cw;
      // the room under the rakes at the lancet's outer edge
      const room = rise * (1 - (Math.abs(cx) + lw / 2 + 0.12) / hw) - 0.28 - (rake > 0 ? (rake + coping * 0.15) / Math.cos(Math.atan2(rise, hw)) : 0);
      if (room < lw * 1.2) continue;
      const rr = archRise(lw, 0.6);
      const ys = y0 + 0.22 + room - rr;
      const sill = y0 + 0.22;
      const pts = archOutline(lw, sill, ys, 0.6, 6);
      b.poly(M.smooth, pts.map(([px, py]) => [cx + px, py, z + 0.006]), { uAxis: [1, 0, 0], vAxis: [0, 1, 0], normal: [0, 0, 1], color: TINT.reveal });
      const head = archPoints(lw, ys, 0.6, 6);
      goldPath(b, M.gold, [[cx - lw / 2, sill, z + 0.012], ...head.map(([px, py]) => [cx + px, py, z + 0.012]), [cx + lw / 2, sill, z + 0.012]], { w: TRACERY_GOLD, n: [0, 0, 1] });
    }
  }
  if (back) triFacing(b, S, [-hw, y0, z - d], [0, y0 + rise, z - d], [hw, y0, z - d], [0, 0, -1], uv, TINT.reveal);
  const len = Math.hypot(hw, rise);
  const ang = Math.atan2(rise, hw);
  if (rake > 0) {
    // the gold rake: a band `rake` wide along both rakes in the face's plane, its outer edge tucked
    // 0.01 under the coping's lower face (0.15 × coping inside the rake line), its ends cut level at y0
    const din = coping * 0.15 - 0.01 + rake;
    // (0.016 in front of the face: behind a course standing 0.02 out under a wimperg; clear of the tracery at 0.012)
    const zr = z + 0.016;
    goldPath(b, M.gold, [[-hw + din / Math.sin(ang), y0, zr], [0, y0 + rise - din / Math.cos(ang), zr], [hw - din / Math.sin(ang), y0, zr]],
      { w: rake, n: [0, 0, 1], cut0: [-1, 0, 0], cut1: [1, 0, 0] });
  }
  const zc = z - d / 2 + 0.03;
  const zf = zc + (d + 0.12) / 2;
  for (const s of [-1, 1]) {
    const cx = s * hw / 2, cy = y0 + rise / 2;
    // the rake's outward normal (up and out): the coping rides on it, a little proud of the face
    const nx = s * Math.sin(ang), ny = Math.cos(ang);
    const off = coping * 0.35;
    b.box(M.smooth, [len + 0.12, coping, d + 0.12], { at: [cx + nx * off, cy + ny * off, zc], rot: [0, 0, -s * ang], color: TINT.lit });
    // a gold line along its front top edge
    const go = off + coping / 2 - 0.012;
    goldBar(b, M.gold, [len + 0.12, 0.04, 0.04], { at: [cx + nx * go, cy + ny * go, zf - 0.01], rot: [0, 0, -s * ang], faces: { ny: false } });
    for (let i = 1; i <= crockets; i++) {
      const t = i / (crockets + 1);
      const co = off + coping / 2 - 0.01;
      const px = s * hw * (1 - t) + nx * co, py = y0 + rise * t + ny * co;
      // a knop leaning out of the rake, toward the front
      knop(b, M.gold, [px, py, zf - 0.04], unit([nx * 0.7, 0, 0.7]), 0.1);
    }
  }
  const apexY = A[1] + coping * 0.6;
  if (finialH > 0) pinnacle(b, M, { x: 0, y: apexY - 0.05, z: z - d / 2 + 0.03, w: Math.min(0.42, coping * 2.4), h: finialH, crockets: 1, star });
  return { apex: apexY, top: apexY - 0.05 + finialH };
}

/**
 * A frieze of small blind pointed arches outlined in gold on a wall whose face is z = 0 (a corbel
 * table under a string course): `n` arches between x0 and x1, their springing at `y`, standing on a
 * gold bar (`FRIEZE_GOLD`: the arches' outlines and the bar; the openings a share of each cell, so the
 * outlines stay apart).
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ x0: number, x1: number, y: number, n: number, z?: number, legs?: number }} o
 *   legs: how far the arches' jambs run down below the springing
 */
export function arcadeFrieze(b, M, { x0, x1, y, n, z = 0, legs = 0.22 }) {
  const F = FRIEZE_GOLD;
  const cw = (x1 - x0) / n;
  const ow = cw * F.open;
  for (let i = 0; i < n; i++) {
    const cx = x0 + (i + 0.5) * cw;
    const head = archPoints(ow, y, 0.5, 6);
    goldPath(b, M.gold, [[cx - ow / 2, y - legs, z + 0.008], ...head.map(([px, py]) => [cx + px, py, z + 0.008]), [cx + ow / 2, y - legs, z + 0.008]], { w: F.arch, n: [0, 0, 1] });
  }
  // (the bar's foot where it was; it rises over the jambs' feet)
  goldBar(b, M.gold, [x1 - x0, F.bar, 0.02], { at: [(x0 + x1) / 2, y - legs - 0.03 + F.bar / 2, z + 0.01], faces: { nz: false } });
}

/** The eaves' gold line on `gableRoof` and `leanRoof` (in the slab's frame): `w` deep along the slope to the eave's edge, `h` tall, its top `proud` over the slates. */
const EAVE_GOLD = Object.freeze({ w: GOLD_EDGE.min, h: 0.06, proud: 0.035 });

/** A cone roof's gold ribs up its arrises (`coneRoof`: flat strips, at least `GOLD_EDGE.min` wide; tubes before). */
const CONE_RIB = Object.freeze({ w: 0.1, proud: 0.012 });

/** The gable tracery's gold outlines (`gablePanel`'s blind lancets). */
const TRACERY_GOLD = GOLD_EDGE.min;

/** The arcade frieze's gold: the arches' outlines `arch` wide round openings `open` × a cell, the bar `bar` tall. */
const FRIEZE_GOLD = Object.freeze({ arch: 0.05, open: 0.6, bar: GOLD_EDGE.min });

/**
 * A steep gable roof in the builder's frame: the ridge along local X from −L/2 to L/2, the eaves at
 * z = ±hs at height E, pitched `pitch` (radians): two slate slabs (House's maths), a gold ridge
 * with cresting (gold fleurons every ≈ 0.8 u) and a gold line along each eave.
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ L: number, hs: number, E: number, pitch: number, roof: Material, Ts?: number,
 *   O?: number, Ox?: number, crest?: boolean, sides?: number[] }} o
 *   O: the overhang at the eaves; Ox: at the gable ends; sides: [1, −1] (both slopes) or one
 * @returns {{ ridgeY: number, ridgeTop: number }}
 */
export function gableRoof(b, M, { L, hs, E, pitch, roof, Ts = 0.2, O = 0.22, Ox = 0.06, crest = true, sides = [1, -1] }) {
  const R = hs * Math.tan(pitch);
  const ridgeY = E + R;
  const c = Math.cos(pitch);
  const sn = Math.sin(pitch);
  const tn = Math.tan(pitch);
  const ridgeTop = ridgeY + Ts / c;
  const Lx = L + 2 * Ox;
  const Ls = (hs + O) / c + Ts * tn;
  const cS = ((hs + O) / c - Ts * tn) / 2;
  for (const side of sides) {
    const center = [0, ridgeY - sn * cS + (c * Ts) / 2, side * (c * cS + (sn * Ts) / 2)];
    b.push(center, side > 0 ? [pitch, 0, 0] : [pitch, Math.PI, 0, 'YXZ']);
    b.box(roof, [Lx, Ts, Ls], {
      faces: { py: true, ny: { mat: M.smooth, color: TINT.soffit }, pz: { mat: M.smooth, color: TINT.lit }, nz: false, px: { mat: M.smooth }, nx: { mat: M.smooth } },
    });
    // a gold line along the eave (EAVE_GOLD: its top on the slope, its front over the eave's edge)
    goldBar(b, M.gold, [Lx + 0.02, EAVE_GOLD.h, EAVE_GOLD.w], { at: [0, Ts / 2 + EAVE_GOLD.proud - EAVE_GOLD.h / 2, Ls / 2 + 0.005 - EAVE_GOLD.w / 2], faces: { ny: false } });
    b.pop();
  }
  goldBar(b, M.gold, [Lx + 0.04, 0.16, 0.16], { at: [0, ridgeTop - 0.04, 0], rot: [Math.PI / 4, 0, 0] });
  if (crest) {
    // the cresting: little gold spikes with a knob, every ≈ 0.8 u
    const n = Math.max(1, Math.round(Lx / 0.8));
    for (let i = 0; i < n; i++) {
      const px = -Lx / 2 + (i + 0.5) * (Lx / n);
      b.lathe(M.gold, [{ y: ridgeTop - 0.02, r: 0.03 }, { y: ridgeTop + 0.16, r: 0.07 }, { y: ridgeTop + 0.34, r: 0.005 }], { segments: 4, phase: Math.PI / 4, smooth: false, at: [px, 0, 0] });
    }
  }
  return { ridgeY, ridgeTop };
}

/**
 * A lean-to (shed) roof in the builder's frame: one slab from the low eave at z = +hs (height E)
 * up to a wall at z = 0 (height E + hs·tan(pitch)), the ridge along X from −L/2 to L/2, a gold line
 * along the eave.
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ L: number, hs: number, E: number, pitch: number, roof: Material, Ts?: number, O?: number }} o
 * @returns {number} the height where it meets the wall
 */
export function leanRoof(b, M, { L, hs, E, pitch, roof, Ts = 0.18, O = 0.2 }) {
  const c = Math.cos(pitch);
  const sn = Math.sin(pitch);
  const tn = Math.tan(pitch);
  const top = E + hs * tn;
  const Ls = (hs + O) / c;
  const cS = Ls / 2;
  const center = [0, top - sn * cS + (c * Ts) / 2, c * cS + (sn * Ts) / 2 - 0.02];
  b.push(center, [pitch, 0, 0]);
  b.box(roof, [L, Ts, Ls], {
    faces: { py: true, ny: { mat: M.smooth, color: TINT.soffit }, pz: { mat: M.smooth, color: TINT.lit }, nz: false, px: { mat: M.smooth }, nx: { mat: M.smooth } },
  });
  goldBar(b, M.gold, [L + 0.02, EAVE_GOLD.h, EAVE_GOLD.w], { at: [0, Ts / 2 + EAVE_GOLD.proud - EAVE_GOLD.h / 2, Ls / 2 + 0.005 - EAVE_GOLD.w / 2], faces: { ny: false } });
  b.pop();
  return top;
}

/**
 * A faceted cone roof over an arc of a polygon: centre (cx, cz), from height y0 at radius r (the
 * eaves) to the apex h above, between the angles a0 and a1 (lathe convention: the point at angle a
 * is (cx + cos a·r, y, cz − sin a·r); 0 → π is the −Z half), `segs` facets; a gold line along the
 * eaves and gold ribs up the arrises.
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ cx?: number, cz?: number, y0: number, r: number, h: number, a0: number, a1: number,
 *   segs: number, roof: Material, ribs?: boolean }} o
 */
export function coneRoof(b, M, { cx = 0, cz = 0, y0, r, h, a0, a1, segs, roof, ribs = true }) {
  const R = b.mat(roof);
  const [U, V] = b.units(R);
  const apex = [cx, y0 + h, cz];
  const P = (a, rr, yy) => [cx + Math.cos(a) * rr, yy, cz - Math.sin(a) * rr];
  const slant = Math.hypot(r, h);
  for (let k = 0; k < segs; k++) {
    const t0 = a0 + ((a1 - a0) * k) / segs;
    const t1 = a0 + ((a1 - a0) * (k + 1)) / segs;
    const tm = (t0 + t1) / 2;
    const n = unit([Math.cos(tm) * h, r, -Math.sin(tm) * h]);
    const p0 = P(t0, r, y0), p1 = P(t1, r, y0);
    const half = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) / 2;
    triFacing(b, R, p0, p1, apex, n, [[-half / U, 0], [half / U, 0], [0, slant / V]]);
    // the eave's gold line (GOLD_EDGE.min tall, its top 0.04 over the eave)
    const mx = (p0[0] + p1[0]) / 2, mz = (p0[2] + p1[2]) / 2;
    goldBar(b, M.gold, [half * 2 + 0.02, GOLD_EDGE.min, 0.05], { at: [mx + Math.cos(tm) * 0.02, y0 + 0.04 - GOLD_EDGE.min / 2, mz - Math.sin(tm) * 0.02], rot: tm + Math.PI / 2, faces: { ny: false } });
  }
  if (ribs) {
    // a flat gold rib up every arris (CONE_RIB.w wide, CONE_RIB.proud out along the arris's normal), to
    // 6 % short of the apex, where the arrises close in
    const slope = Math.hypot(h, r);
    for (let k = 0; k <= segs; k++) {
      const t = a0 + ((a1 - a0) * k) / segs;
      const ca = Math.cos(t), sa = Math.sin(t);
      const nn = [(ca * h) / slope, r / slope, (-sa * h) / slope];
      const w2 = CONE_RIB.w / 2, pr = CONE_RIB.proud;
      const at = (f, sg) => [cx + ca * r * (1 - f) - sa * w2 * sg + nn[0] * pr, y0 + h * f + nn[1] * pr, cz - sa * r * (1 - f) - ca * w2 * sg + nn[2] * pr];
      goldStrip(b, M.gold, at(0, -1), at(0.94, -1), at(0.94, 1), at(0, 1), nn);
    }
  }
}

/**
 * Walls round an arc of a polygon (outward faces, marble), centre (cx, cz), radius r to the
 * vertices, from y0 to y1, between the angles a0 and a1, `segs` sides; optional `lancets` (one per
 * side: the window's width and height, its sill). Returns the sides' centres and yaws (outward).
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {{ cx?: number, cz?: number, r: number, y0: number, y1: number, a0: number, a1: number,
 *   segs: number, stone?: Material, lancets?: { w: number, h: number, y0: number, frame?: number, gold?: number } | null }} o
 * @returns {{ x: number, z: number, yaw: number, a: number, len: number }[]}
 */
export function ringWall(b, M, { cx = 0, cz = 0, r, y0, y1, a0, a1, segs, stone, lancets = null }) {
  const S = b.mat(stone ?? M.marble);
  const out = [];
  for (let k = 0; k < segs; k++) {
    const t0 = a0 + ((a1 - a0) * k) / segs;
    const t1 = a0 + ((a1 - a0) * (k + 1)) / segs;
    const tm = (t0 + t1) / 2;
    const p0 = [cx + Math.cos(t0) * r, cz - Math.sin(t0) * r];
    const p1 = [cx + Math.cos(t1) * r, cz - Math.sin(t1) * r];
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2;
    const yaw = Math.atan2(Math.cos(tm), -Math.sin(tm));
    b.push([mx, 0, mz], yaw);
    b.box(S, [len + 0.02, y1 - y0, 0.4], { at: [0, (y0 + y1) / 2, -0.2], faces: { nz: false, ny: false, py: false, px: false, nx: false }, cutsT: FOOT_CUTS, off: [-len / 2, 0] });
    if (lancets) lancet(b, M, { x: 0, y0: lancets.y0, w: Math.min(lancets.w, len * 0.6), h: lancets.h, frame: lancets.frame ?? 0.09, gold: lancets.gold ?? 0.05 });
    b.pop();
    out.push({ x: mx, z: mz, yaw, a: tm, len });
  }
  return out;
}

/**
 * A slender round colonnette (polished) from y0 to y1 at (x, z) with a gold base ring and a gold
 * capital.
 * @param {MeshBuilder} b
 * @param {GothicMaterials} M
 * @param {number} x @param {number} z @param {number} y0 @param {number} y1 @param {number} [r]
 */
export function colonnette(b, M, x, z, y0, y1, r = 0.07) {
  b.lathe(M.smooth, [{ y: y0 + 0.06, r }, { y: y1 - 0.08, r }], { segments: 6, smooth: true, at: [x, 0, z], color: TINT.lit });
  b.lathe(M.gold, [{ y: y0, r: r * 1.5 }, { y: y0 + 0.07, r: r * 1.3 }, { y: y0 + 0.07, r: r * 0.9 }], { segments: 6, smooth: false, at: [x, 0, z] });
  b.lathe(M.gold, [{ y: y1 - 0.1, r: r * 1.05 }, { y: y1, r: r * 1.6 }, { y: y1, r: r * 0.5 }], { segments: 6, smooth: false, at: [x, 0, z] });
}

/**
 * A gold ring round a round (or polygonal) shaft at radius r, standing `proud` out, with a flat top:
 * a rounded band (`goldBand`) `RING_GROW` × the height asked (at least `GOLD_EDGE.min`), grown about
 * the middle of y … y + h — or, `anchor` 'top', down from its top (a lip on a cornice's edge: its top
 * stays), 'foot' up from its foot.
 * @param {MeshBuilder} b @param {Material} gold
 * @param {{ x?: number, z?: number, y: number, h: number, r: number, proud?: number, segments?: number,
 *   phase?: number, anchor?: 'mid'|'top'|'foot' }} o
 */
export function goldRing(b, gold, { x = 0, z = 0, y, h, r, proud = 0.04, segments = 12, phase = 0, anchor = 'mid' }) {
  const h2 = Math.max(h * RING_GROW, GOLD_EDGE.min);
  const yb = anchor === 'top' ? y + h - h2 : anchor === 'foot' ? y : y + h / 2 - h2 / 2;
  goldBand(b, gold, { x, z, y: yb, h: h2, r, proud, segments, phase, round: BAND_ROUND });
}

/** `goldRing`'s height × this (the gilding pass: the rings bolder, never under `GOLD_EDGE.min`). */
const RING_GROW = 1.6;

/**
 * The rings' and the needles' bands' rim tilt (degrees): none — their normals radial at each vertex
 * (smooth round), no crown and lip along their profile. With GoldTrim's 40° the bands on the shafts and
 * needles were the walks' largest shading flicker (the front walk +4.6 % → +1.4 % over 523da2d's at render
 * scale 1 without it, the Grand Viaduct's, past two spires' bands, +2.4 % → −0.9 %); the flat trims keep
 * their rims.
 */
const BAND_ROUND = 0;
