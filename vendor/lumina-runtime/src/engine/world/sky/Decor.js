import * as THREE from 'three';
import { clamp, smoothstep } from '../../utils/math.js';
import { RENDER_ORDER } from '../../constants.js';
import { optNum, STATUE_KINDS, BANNER_KINDS, BANNER_COLORS, PLANTER_KINDS, FLOWER_COLORS } from '../../level/ObjectCatalog.js';
import { isOwnKey } from '../../utils/own.js';
import { createGlowMaterial } from '../props/Flame.js';
import { skyMaterials, glow, FLOWER_TINTS } from './materials.js';
import { GOLD_MID_V, GOLD_EDGE, goldStrip, goldBar, goldBand } from './GoldTrim.js';

/**
 * @import { PropFactory, PropResult, PropParts } from '../Props.js'
 * @import { MeshBuilder } from '../props/MeshBuilder.js'
 * @import { SkyMaterials } from './materials.js'
 * @import { RNG } from '../../utils/math.js'
 */

/**
 * Decor.js — the sky city's small architecture (docs/contracts/SKY_CITY.md §2, §4.2, §4.3, §6.3–§6.5;
 * owner: package E): the balustrade (`fence` with `opts.style: 'balustrade'`), the robed statues,
 * the banners and the planters of Aurelis. In the sky kit's chunk (../SkyKitParts.js).
 *
 * One architectural language with ./Civic.js (which builds its columns, roof terraces and the
 * shrine's figure from the helpers exported here): warm white marble (`smooth` for anything turned
 * or polished, `marble` ashlar for masses), precise gold lines (`gold`: caps, fillets, bands, rims,
 * the balustrades' handrails), few saturated accents (the royal-blue cloth, the glowing orb). Since
 * the gilding pass (SKY_CITY.md §14; ./GoldTrim.js) the flat gold trims are GoldTrim's (`goldStrip`,
 * `goldBar`, `goldBand`: rounded mouldings on the gold texture's mid row) and the round gold
 * smooth. Every surface is a shared
 * sky material (./materials.js `skyMaterials`) or the library's `dirt`; static parts of one prop are
 * one builder (`f.finish`), so `mergeStatic` folds every balustrade, statue, banner and planter of
 * the level into the city's few batches per material. The one unmerged mesh: a statue's orb aura
 * (an additive glow card, `createGlowMaterial`, no shadow). No light descriptors, nothing animated.
 *
 * Fronts face local +Z (the camera); every builder takes `opts.rotation` (ObjectBuilder passes it).
 */

/** Vertex tints (linear multipliers). */
const WHITE = [1, 1, 1];
/** the underside of a moulding, the inside of a planter: cool shade (§2: shadows lean cool) */
const SHADE = [0.8, 0.8, 0.86];

/** The tints that make a banner's plain cloth (polished marble) white or gold silk (the blue one is the `cloth` texture). */
const CLOTH_WHITE = [0.97, 0.96, 0.94];
const CLOTH_GOLD = [1.0, 0.7, 0.3];

/**
 * A vertex-colour occlusion toward the ground (prop-local height): `k` at the foot, 1 from `h` up.
 * @param {number} [h] @param {number} [k]
 * @returns {(x: number, y: number, z: number) => number}
 */
export const groundAO = (h = 0.6, k = 0.66) => (px, py) => k + (1 - k) * smoothstep(-0.05, h, py);

/**
 * A quad from four points in order around it, wound to face `n` (its normal for the light).
 * @param {MeshBuilder} b
 * @param {string|THREE.Material} mat
 * @param {number[][]} pts
 * @param {number[]} n
 * @param {((p: number[]) => number[])|number[][]} uv a function of the point, or the four UVs
 * @param {number[]} [color]
 */
export function quadN(b, mat, pts, n, uv, color) {
  const [a, c, d] = [pts[0], pts[1], pts[3]];
  const e1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  const cx = e1[1] * e2[2] - e1[2] * e2[1];
  const cy = e1[2] * e2[0] - e1[0] * e2[2];
  const cz = e1[0] * e2[1] - e1[1] * e2[0];
  const uvs = typeof uv === 'function' ? pts.map(uv) : uv;
  const order = cx * n[0] + cy * n[1] + cz * n[2] < 0 ? [0, 3, 2, 1] : [0, 1, 2, 3];
  b.quad(mat, order.map((i) => pts[i]), order.map((i) => uvs[i]), { normals: [n, n, n, n], color });
}

/**
 * A triangle wound to face `n`.
 * @param {MeshBuilder} b @param {string|THREE.Material} mat
 * @param {number[]} p0 @param {number[]} p1 @param {number[]} p2 @param {number[]} n
 * @param {(p: number[]) => number[]} uv @param {number[]} [color]
 */
export function triN(b, mat, p0, p1, p2, n, uv, color) {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  const d = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
  const [a, c] = d < 0 ? [p2, p1] : [p1, p2];
  b.tri(mat, p0, a, c, uv(p0), uv(a), uv(c), { normal: n, color });
}

/**
 * A small sphere (a lathe of six rings) centred at (x, y, z).
 * @param {MeshBuilder} b @param {string|THREE.Material} mat
 * @param {number} x @param {number} y @param {number} z @param {number} r
 * @param {{ segments?: number, color?: number[], smooth?: boolean }} [o]
 */
export function sphere(b, mat, x, y, z, r, { segments = 8, color, smooth = true } = {}) {
  const P = [[-1, 0.04], [-0.72, 0.7], [-0.26, 0.97], [0.26, 0.97], [0.72, 0.7], [1, 0.04]];
  b.lathe(mat, P.map(([yy, rr]) => ({ y: y + yy * r, r: rr * r })), { segments, at: [x, 0, z], color, smooth });
}

/**
 * A gold finial: a ball on a short neck and a needle above it, standing on (x, y, z); all of it round
 * gold, smooth-shaded.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {number} x @param {number} y @param {number} z @param {number} [s] size (1: a 0.16 u ball)
 */
export function goldFinial(b, M, x, y, z, s = 1) {
  b.lathe(M.gold, [{ y, r: 0.06 * s }, { y: y + 0.06 * s, r: 0.035 * s }], { segments: 6, at: [x, 0, z] });
  sphere(b, M.gold, x, y + 0.14 * s, z, 0.08 * s, { segments: 8 });
  b.lathe(M.gold, [{ y: y + 0.2 * s, r: 0.03 * s }, { y: y + 0.52 * s, r: 0.004 }], { segments: 4, at: [x, 0, z] });
}

// =================================================================================================
// Balustrade
// =================================================================================================

/** A baluster's profile: [height fraction, radius fraction] (a vase: foot, belly, neck, collar). */
const BALUSTER = [[0, 0.74], [0.14, 0.44], [0.42, 1], [0.72, 0.42], [1, 0.74]];

/**
 * One vase baluster standing on (x, y0, z), `h` tall, its belly `r` in radius: four smooth-shaded
 * sides (a face to the camera) — 32 triangles, for the city's hundreds of them.
 * @param {MeshBuilder} b @param {string|THREE.Material} mat
 * @param {number} x @param {number} y0 @param {number} z @param {number} h @param {number} r
 */
export function baluster(b, mat, x, y0, z, h, r) {
  b.lathe(mat, BALUSTER.map(([t, k]) => ({ y: y0 + t * h, r: k * r * 1.15 })), { segments: 4, phase: Math.PI / 4, at: [x, 0, z], smooth: true });
}

/**
 * A straight balustrade in the builder's frame, along local x from −L/2 to L/2 at z: the painting's
 * balustrade — a gold handrail over white balusters on a white base. A plinth of polished marble (it
 * reaches `skirt` below y0, so a run over uneven ground never floats) with a marble lip, square
 * marble posts every ≈ `panel` u under a gold cap block and a marble one over it, vase balusters
 * between them, a handrail of polished marble with a gold top and a thin gold fillet under its lip
 * (0.032 × `h`). The gold is GoldTrim's: the rail's top a `goldStrip` whose rims lean across it (a
 * rounded handrail), the fillet and the lower cap `goldBar`s — every one inside the old faces'
 * outline, nothing more proud. Proportions scale with `h` (1: a balustrade half a villager tall).
 * `postScale` makes the posts a little bigger (a run along z: where two runs meet at a corner the
 * bigger post holds the smaller, so no face is shared); `ends: false` leaves the end posts out (a
 * caller that puts its own pedestals at the corners).
 * @param {MeshBuilder} b
 * @param {SkyMaterials} M
 * @param {number} L
 * @param {{ y0?: number, h?: number, z?: number, panel?: number, ends?: boolean, postScale?: number,
 *   skirt?: number, finials?: boolean }} [o]
 */
export function balustradeGeom(b, M, L, { y0 = 0, h = 1, z = 0, panel = 2.4, ends = true, postScale = 1, skirt = 0, finials = false } = {}) {
  const k = h;
  const pb = 0.15 * k; // plinth
  const rh = 0.1 * k; // handrail
  const gf = 0.032 * k; // the gold fillet under the rail
  const dPl = 0.28 * k;
  const dRail = 0.22 * k;
  const pw = 0.33 * k * postScale;
  const ph = h + 0.07 * k * postScale;
  if (L > 0.02) {
    b.box(M.smooth, [L, pb + skirt, dPl], { at: [0, y0 + (pb - skirt) / 2, z], faces: { ny: false } });
    // the plinth's rounded lip: a thin shadow line where it meets the balusters (the base stays white)
    b.box(M.smooth, [L, 0.03 * k, dPl * 0.82], { at: [0, y0 + pb + 0.015 * k, z], faces: { ny: false }, color: [0.9, 0.9, 0.94] });
    // the handrail: polished sides, a gold top (its rims across it), a gold fillet under its lip
    b.box(M.smooth, [L, rh, dRail], { at: [0, y0 + h - rh / 2, z], faces: { ny: { color: SHADE }, py: false } });
    const yt = y0 + h;
    const zr = dRail / 2;
    goldStrip(b, M.gold, [-L / 2, yt, z + zr], [L / 2, yt, z + zr], [L / 2, yt, z - zr], [-L / 2, yt, z - zr], [0, 1, 0]);
    goldBar(b, M.gold, [L, gf, dRail + 0.016 * k], { at: [0, y0 + h - rh - gf / 2, z], faces: { ny: false } });
  }
  const n = Math.max(1, Math.round(L / panel));
  const xs = [];
  for (let i = 0; i <= n; i++) xs.push(-L / 2 + (i * L) / n);
  for (let i = 0; i <= n; i++) {
    if (!ends && (i === 0 || i === n)) continue;
    const px = xs[i];
    const bottom = y0 - skirt;
    b.box(M.smooth, [pw, ph - bottom + y0, pw], { at: [px, (bottom + y0 + ph) / 2, z], faces: { ny: false } });
    // the cap: a gold block, a marble one over it
    goldBar(b, M.gold, [pw + 0.05 * k, 0.05 * k, pw + 0.05 * k], { at: [px, y0 + ph + 0.025 * k, z], faces: { ny: false } });
    b.box(M.smooth, [pw * 0.7, 0.05 * k, pw * 0.7], { at: [px, y0 + ph + 0.075 * k, z], faces: { ny: false } });
    if (finials) goldFinial(b, M, px, y0 + ph + 0.1 * k, z, 0.9 * k);
  }
  if (L <= 0.02) return;
  const r = 0.075 * k;
  const y1 = y0 + pb + 0.03 * k;
  const bh = y0 + h - rh - gf - y1;
  for (let i = 0; i < n; i++) {
    const a = xs[i] + pw / 2;
    const c = xs[i + 1] - pw / 2;
    const span = c - a;
    if (span < 0.12 * k) continue;
    const nb = Math.max(1, Math.round(span / (0.27 * k)));
    for (let j = 0; j < nb; j++) baluster(b, M.smooth, a + ((j + 0.5) * span) / nb, y1, z, bh, r);
  }
}

/**
 * A balustrade along a closed rectangle (a roof terrace): four runs inset `inset` from the edges of
 * [−hx, hx] × [−hz, hz] at height y0, a bigger pedestal at each corner (gold finials).
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {number} hx @param {number} hz
 * @param {{ y0?: number, h?: number, inset?: number, finials?: boolean }} [o]
 */
export function terraceRail(b, M, hx, hz, { y0 = 0, h = 0.8, inset = 0.2, finials = true } = {}) {
  const ax = hx - inset;
  const az = hz - inset;
  const cw = 0.42 * h;
  // front (+z) and back, then the sides (between the corner pedestals)
  for (const sz of [1, -1]) {
    b.push([0, 0, sz * az]);
    balustradeGeom(b, M, 2 * ax, { y0, h, ends: false, panel: 2.2 * h + 0.6 });
    b.pop();
  }
  for (const sx of [1, -1]) {
    b.push([sx * ax, 0, 0], Math.PI / 2);
    balustradeGeom(b, M, 2 * az, { y0, h, ends: false, panel: 2.2 * h + 0.6, postScale: 1.05 });
    b.pop();
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = sx * ax;
    const pz = sz * az;
    b.box(M.smooth, [cw, h + 0.12 * h, cw], { at: [px, y0 + (h + 0.12 * h) / 2, pz], faces: { ny: false } });
    goldBar(b, M.gold, [cw + 0.05, 0.06 * h, cw + 0.05], { at: [px, y0 + 1.15 * h, pz], faces: { ny: false } });
    b.box(M.smooth, [cw * 0.75, 0.06 * h, cw * 0.75], { at: [px, y0 + 1.21 * h, pz], faces: { ny: false } });
    if (finials) goldFinial(b, M, px, y0 + 1.24 * h, pz, 1.1 * h);
  }
}

/**
 * The balustrade (`fence` with `opts.style: 'balustrade'`, SKY_CITY.md §4.3): a white marble
 * balustrade with gold caps from (x0, z0) to (x1, z1), standing on y (the ground at its middle).
 * Its colliders are exactly the ones `buildFence` makes for the same line (a box per segment of
 * ≈ `opts.spacing` (1) u, 0.2 u deep, the diagonal runs cut into short pieces), so the level
 * checks' `fence` model and the walking agree. opts: height (1, 0.5–2.5), spacing, seed.
 * @param {PropFactory} f
 * @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1
 * @param {number} y the ground at the middle
 * @param {{ height?: number, spacing?: number, seed?: number, id?: string, [k: string]: any }} [opts]
 * @returns {PropResult}
 */
export function buildBalustrade(f, x0, z0, x1, z1, y, opts = {}) {
  const M = skyMaterials(f);
  const dx = x1 - x0;
  const dz = z1 - z0;
  const L = Math.hypot(dx, dz);
  const yaw = Math.atan2(dz, dx) * -1; // local +X = the run's direction (as buildFence)
  const h = optNum(opts.height, 1, 0.5, 2.5);
  const b = f.builder(groundAO(0.45, 0.72));
  // (a run mostly along z gets the bigger posts: where two runs meet at a corner they nest)
  balustradeGeom(b, M, L, { h, skirt: 0.35, postScale: Math.abs(dz) > Math.abs(dx) ? 1.08 : 1 });
  const group = f.finish(b, 'balustrade', (x0 + x1) / 2, y, (z0 + z1) / 2, yaw);
  // buildFence's colliders, piece for piece
  const spacing = optNum(opts.spacing, 1, 0.25, 50);
  const nSeg = Math.max(1, Math.round(L / spacing));
  const seg = L / nSeg;
  const diag = Math.abs(Math.sin(2 * yaw)) > 0.05;
  const pieces = diag ? Math.max(1, Math.ceil(seg / 0.3)) : 1;
  const colliders = [];
  for (let i = 0; i < nSeg; i++) {
    for (let k = 0; k < pieces; k++) {
      const a0 = -L / 2 + i * seg + (seg * k) / pieces;
      colliders.push(f.boxCollider(group, a0, a0 + seg / pieces, -0.1, 0.1));
    }
  }
  return f.result(group, { colliders });
}

// =================================================================================================
// The robed figure (the statue's; the shrine's silhouette in ./Civic.js)
// =================================================================================================

/**
 * A gold band round a turned body of a shaped section — the robed figure's hem, sash and collar,
 * which follow the robe's own section (`radiusFn`, as `MeshBuilder.lathe`'s; GoldTrim's `goldBand`
 * follows a round shaft): its rings bottom → top (two or more; a two-ring band gets a middle ring,
 * as goldBand has), each vertex where the lathe puts it, (cos a·r·k, y, −sin a·r·k) with
 * k = radiusFn(ring, seg, a). Its normals are the section's own (square to the neighbouring
 * meridians and rings), the foot's tilted `round`° down along the band and the top's up — a rounded
 * band, as GoldTrim's rims —; u round it at the texture's density (whole repeats), v on GoldTrim's
 * mid row. (GoldTrim has no shaped band: the gilding pass's civic package keeps this one here.)
 * @param {MeshBuilder} b
 * @param {THREE.Material} gold
 * @param {{ y: number, r: number }[]} rings
 * @param {{ segments?: number, radiusFn?: (ring: number, seg: number, angle: number) => number, round?: number }} [o]
 */
function shapedGoldBand(b, gold, rings, { segments = 12, radiusFn = () => 1, round = GOLD_EDGE.round } = {}) {
  const R = rings.length === 2 ? [rings[0], { y: (rings[0].y + rings[1].y) / 2, r: (rings[0].r + rings[1].r) / 2 }, rings[1]] : rings;
  const n = R.length;
  const [U] = b.units(gold);
  const uRep = Math.max(1, Math.round((Math.PI * 2 * Math.max(...R.map((g) => g.r))) / U));
  const tk = Math.tan((round * Math.PI) / 180);
  /** @type {number[][][]} */
  const P = R.map((g, i) => {
    const row = [];
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      const rr = g.r * radiusFn(i, j, a);
      row.push([Math.cos(a) * rr, g.y, -Math.sin(a) * rr]);
    }
    return row;
  });
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  /** @type {number[][][]} */
  const N = P.map((row, i) => row.map((p, j) => {
    const T = sub(row[(j + 1) % segments], row[(j + segments - 1) % segments]);
    const S = sub(P[Math.min(n - 1, i + 1)][j], P[Math.max(0, i - 1)][j]);
    const nn = unit([T[1] * S[2] - T[2] * S[1], T[2] * S[0] - T[0] * S[2], T[0] * S[1] - T[1] * S[0]]);
    if (i > 0 && i < n - 1) return nn;
    const d = S[0] * nn[0] + S[1] * nn[1] + S[2] * nn[2];
    const up = unit([S[0] - d * nn[0], S[1] - d * nn[1], S[2] - d * nn[2]]);
    const sg = i === 0 ? -tk : tk;
    return unit([nn[0] + up[0] * sg, nn[1] + up[1] * sg, nn[2] + up[2] * sg]);
  }));
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const j1 = (j + 1) % segments;
      const u0 = (j / segments) * uRep;
      const u1 = ((j + 1) / segments) * uRep;
      b.quad(gold, [P[i][j], P[i][j1], P[i + 1][j1], P[i + 1][j]], [[u0, GOLD_MID_V], [u1, GOLD_MID_V], [u1, GOLD_MID_V], [u0, GOLD_MID_V]],
        { normals: [N[i][j], N[i][j1], N[i + 1][j1], N[i + 1][j]] });
    }
  }
}

/**
 * A robed figure of polished marble standing on (0, y0, 0), facing +Z, 2.2 × `s` tall: a robe that
 * tapers from a flared hem (pleated, wider across the shoulders than deep), a gold hem and sash
 * (0.14 × `s` each since the gilding pass) and a gold collar (0.10 × `s`) following the robe, a hood
 * (or, for `staff`, a bare head with a gold circlet, 0.06 × `s`), wide sleeves. Poses:
 *  - `orb`    the left arm raised forward, the hand holding up a glowing orb in a gold cup, a thin
 *    glowing gold ring tilted round it; the right hand at the waist.
 *  - `staff`  the right hand holding a tall gold staff crowned with a small orb in a gold ring; the
 *    left hand across the waist.
 *  - `prayer` both hands joined before the chest, the hooded head bowed.
 * @param {MeshBuilder} b
 * @param {SkyMaterials} M
 * @param {{ y0?: number, s?: number, kind?: string, tint?: number[], glowing?: boolean }} [o]
 *   tint: the marble's vertex tint (a silhouette in a niche is darker); glowing: false builds the
 *   orb and its ring in plain gold (no glow)
 * @returns {{ orb: number[]|null, glows: THREE.Material[] }} the orb's centre (prop-local) and the
 *   glowing materials it used
 */
export function robedFigure(b, M, { y0 = 0, s = 1, kind = 'orb', tint = WHITE, glowing = true } = {}) {
  const m = M.smooth;
  const S = (v) => v * s;
  /** @param {number[]} p */
  const P = (p) => [S(p[0]), y0 + S(p[1]), S(p[2])];
  const ring = (yy, rr, cz = 0) => ({ y: y0 + S(yy), r: S(rr), cz: S(cz) });
  const dim = (k) => [tint[0] * k, tint[1] * k, tint[2] * k];
  /** wider across (x) than deep from the waist up; pleats in the skirt */
  const shape = (i, j, a) => (1 + (i >= 3 ? 0.17 : 0.06) * Math.cos(2 * a)) * (i <= 2 ? (j % 2 ? 0.95 : 1.04) : 1);
  const robe = [ring(0, 0.4), ring(0.07, 0.43), ring(0.52, 0.37), ring(1.0, 0.285), ring(1.3, 0.285), ring(1.5, 0.27), ring(1.6, 0.2), ring(1.68, 0.1)];
  b.lathe(m, robe, { segments: 12, smooth: false, color: tint, radiusFn: shape });
  // the gold hem band and the sash follow the robe's own shape, a hair outside it (the hem along the
  // skirt's flare, the sash up the waist's straight part)
  shapedGoldBand(b, M.gold, [ring(0.07, 0.433), ring(0.21, 0.4158)], { radiusFn: (i, j, a) => shape(1, j, a) * 1.015 });
  shapedGoldBand(b, M.gold, [ring(0.97, 0.29), ring(1.11, 0.288)], { radiusFn: (i, j, a) => shape(3, j, a) * 1.02 });
  // a gold collar on the shoulders (0.03 proud of them, over their crease at 1.6), and the mantle's
  // gold-edged opening down the front
  shapedGoldBand(b, M.gold, [ring(1.52, 0.2777), ring(1.6, 0.2233), ring(1.62, 0.199)], { radiusFn: (i, j, a) => shape(5, j, a) * 1.03 });
  // (the robe's rings: index, height, radius; its front is the vertex j = 9, a = −π/2)
  const front = [[1, 0.07, 0.43], [2, 0.52, 0.37], [3, 1.0, 0.285], [4, 1.3, 0.285], [5, 1.5, 0.27]];
  for (const sx of [-1, 1]) {
    for (let k = 0; k < front.length - 1; k++) {
      const [i0, y0a, r0] = front[k];
      const [i1, y1a, r1] = front[k + 1];
      const fx0 = sx * (0.05 + 0.04 * (1 - k / 4));
      const fx1 = sx * (0.05 + 0.04 * (1 - (k + 1) / 4));
      const z0 = r0 * shape(i0, 9, -Math.PI / 2) * 1.04;
      const z1 = r1 * shape(i1, 9, -Math.PI / 2) * 1.04;
      const wd = 0.022;
      quadN(b, M.gold, [P([fx0 - wd, y0a, z0]), P([fx0 + wd, y0a, z0]), P([fx1 + wd, y1a, z1]), P([fx1 - wd, y1a, z1])], [0, 0.2, 1], (p) => [p[0], p[1]]);
    }
  }
  // a mantle down the back from the shoulders (the hood's drape)
  b.lathe(m, [ring(0.7, 0.3, -0.06), ring(1.2, 0.3, -0.05), ring(1.56, 0.27, -0.03)], { segments: 10, smooth: false, color: dim(0.96), radiusFn: (i, j, a) => (Math.sin(a) > 0.1 ? 1.03 : 0.9) * (1 + 0.12 * Math.cos(2 * a)) });

  /** a sleeved arm: shoulder → elbow → wrist, the sleeve widening to the wrist, a hand in it */
  const arm = (sh, el, wr, r0 = 0.075, r1 = 0.1) => {
    b.tube(m, P(sh), P(el), S(r0), S(r0 * 1.1), { segments: 6, color: tint });
    b.tube(m, P(el), P(wr), S(r0 * 1.1), S(r1), { segments: 6, color: tint, capTop: true });
  };
  /** @type {number[]|null} */
  let orb = null;
  /** @type {THREE.Material[]} */
  const glows = [];
  const orbMat = glowing ? M.orb : M.gold;
  const ringMat = glowing ? M.goldGlow : M.gold;
  let bow = 0;
  if (kind === 'staff') {
    arm([-0.25, 1.52, 0], [-0.4, 1.34, 0.09], [-0.44, 1.5, 0.2]);
    arm([0.25, 1.52, 0], [0.31, 1.2, 0.1], [0.07, 1.16, 0.27]);
    // the staff: a gold rod from the plinth past the head, a small orb held in a gold ring
    const sx = -0.46;
    const sz = 0.22;
    b.lathe(M.gold, [ring(0, 0.04), ring(0.06, 0.03), ring(2.4, 0.028), ring(2.46, 0.045)], { segments: 6, at: [S(sx), 0, S(sz)] });
    const cy = 2.62;
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2;
      const a1 = ((k + 1) / 8) * Math.PI * 2;
      b.tube(M.gold, P([sx + Math.sin(a0) * 0.13, cy + Math.cos(a0) * 0.13, sz]), P([sx + Math.sin(a1) * 0.13, cy + Math.cos(a1) * 0.13, sz]), S(0.022), S(0.022), { segments: 4 });
    }
    sphere(b, orbMat, S(sx), y0 + S(cy), S(sz), S(0.075), { segments: 8 });
    orb = P([sx, cy, sz]);
  } else if (kind === 'prayer') {
    arm([-0.25, 1.52, 0], [-0.31, 1.24, 0.1], [-0.05, 1.36, 0.3], 0.075, 0.105);
    arm([0.25, 1.52, 0], [0.31, 1.24, 0.1], [0.05, 1.36, 0.3], 0.075, 0.105);
    // the joined hands, pointing up out of the sleeves
    b.lathe(m, [ring(1.34, 0.05, 0.33), ring(1.42, 0.055, 0.34), ring(1.52, 0.02, 0.33)], { segments: 4, smooth: false, color: tint });
    bow = 0.3;
  } else {
    arm([0.25, 1.52, 0], [0.41, 1.4, 0.13], [0.45, 1.76, 0.24]);
    arm([-0.25, 1.52, 0], [-0.31, 1.2, 0.07], [-0.14, 1.1, 0.25]);
    // the orb in a gold cup on the raised hand, a thin glowing ring tilted round it
    const oc = [0.46, 1.98, 0.25];
    b.lathe(M.gold, [ring(1.8, 0.03, 0.25), ring(1.84, 0.075, 0.25), ring(1.87, 0.09, 0.25)], { segments: 8, at: [S(0.46), 0, 0] });
    sphere(b, orbMat, S(oc[0]), y0 + S(oc[1]), S(oc[2]), S(0.135), { segments: 10 });
    b.push(P(oc), [0.42, 0, 0.3]);
    b.lathe(ringMat, [{ y: -S(0.014), r: S(0.245) }, { y: S(0.014), r: S(0.245) }], { segments: 14 });
    b.lathe(ringMat, [{ y: S(0.014), r: S(0.245) }, { y: S(0.014), r: S(0.195) }], { segments: 14 });
    b.lathe(ringMat, [{ y: -S(0.014), r: S(0.195) }, { y: -S(0.014), r: S(0.245) }], { segments: 14, color: [0.75, 0.75, 0.75] });
    b.pop();
    orb = P(oc);
  }
  if (orb && glowing) glows.push(M.orb);
  if (kind === 'orb' && glowing) glows.push(M.goldGlow);

  // the head: a hood with a shadowed face (bowed in prayer), or a bare head with a gold circlet
  b.push([0, y0 + S(1.62), 0], [bow, 0, 0]);
  const hr = (yy, rr, cz = 0) => ({ y: S(yy - 1.62), r: S(rr), cz: S(cz) });
  if (kind === 'staff') {
    b.lathe(m, [hr(1.6, 0.085), hr(1.7, 0.1), hr(1.78, 0.13), hr(1.9, 0.14), hr(2.0, 0.125), hr(2.08, 0.08), hr(2.12, 0.02)], { segments: 10, smooth: false, color: tint });
    // hair (a cap over the back of the head) and the circlet (a rounded band on the head's taper,
    // GoldTrim's goldBand) with three small points at the front, rising out of it
    b.lathe(m, [hr(1.72, 0.12, -0.035), hr(1.92, 0.148, -0.02), hr(2.05, 0.12, -0.01)], { segments: 10, smooth: false, color: dim(0.9), radiusFn: (i, j, a) => (Math.sin(a) > -0.2 ? 1 : 0.7) });
    goldBand(b, M.gold, { y: S(1.925 - 1.62), h: S(0.06), r: S(0.13625), r1: S(0.12725), proud: S(0.008), segments: 10 });
    for (const px of [-0.06, 0, 0.06]) {
      const h0 = S(1.975 - 1.62);
      const zf = S(0.138 - Math.abs(px) * 0.25);
      b.tri(M.gold, [S(px - 0.025), h0, zf], [S(px + 0.025), h0, zf], [S(px), h0 + S(px === 0 ? 0.075 : 0.05), zf + S(0.004)], [0, 0], [0.2, 0], [0.1, 0.2]);
    }
  } else {
    b.lathe(m, [hr(1.58, 0.22, -0.05), hr(1.68, 0.2, -0.03), hr(1.8, 0.185, -0.01), hr(1.94, 0.17, 0), hr(2.06, 0.13, 0.005), hr(2.15, 0.065, 0.01), hr(2.19, 0.012, 0.015)], { segments: 10, smooth: false, color: tint });
    // the face in the hood's shadow
    const fz = S(0.178);
    const face = [[-0.07, 1.76], [0.07, 1.76], [0.095, 1.86], [0.07, 1.97], [-0.07, 1.97], [-0.095, 1.86]].map(([px, py]) => [S(px), S(py - 1.62), fz]);
    b.poly(m, face, { uAxis: [1, 0, 0], vAxis: [0, 1, 0], normal: [0, 0, 1], color: dim(0.62) });
    b.poly(m, face.map(([px, py, pz]) => [px * 0.55, py + S(0.008), pz + S(0.004)]), { uAxis: [1, 0, 0], vAxis: [0, 1, 0], normal: [0, 0, 1], color: dim(0.82) });
  }
  b.pop();
  return { orb, glows };
}

/**
 * A soft additive aura round a glowing orb (one unmerged billboard; its material is the prop's own:
 * pass it in `parts.materials`). Prop-local centre `at`, `size` across.
 * @param {PropFactory} f
 * @param {THREE.Object3D} group
 * @param {number[]} at
 * @param {number} size
 * @param {RNG} rng
 * @returns {THREE.Material}
 */
function orbAura(f, group, at, size, rng) {
  const mat = createGlowMaterial({ color: 0xffdf9a, intensity: 0.5, seed: rng.range(0, 100), day: 0.55, baseV: -1 });
  const geo = new THREE.PlaneGeometry(size, size);
  f.track([geo]);
  const card = new THREE.Mesh(geo, mat);
  card.name = 'skyStatue:aura';
  card.position.set(at[0], at[1], at[2]);
  card.castShadow = false;
  card.receiveShadow = false;
  card.renderOrder = RENDER_ORDER.PARTICLES + 5;
  card.matrixAutoUpdate = false;
  card.updateMatrix();
  group.add(card);
  group.updateMatrixWorld(true);
  return mat;
}

// =================================================================================================
// Statue
// =================================================================================================

/**
 * A robed statue (`skyStatue`, SKY_CITY.md §4.2) on a marble plinth with a gold band and a gold
 * plaque, facing +Z: `height` (3.2, 1.5–12) includes the plinth (a third of it); the figure is
 * ≈ 2.2 × height / 3.2. Kinds (`robedFigure`): orb (the raised orb glows: the `orb` material and a
 * glowing gold ring, plus a soft aura card), staff (its small orb glows), prayer. One circle
 * collider. opts: kind, height, rotation, seed.
 * @param {PropFactory} f
 * @param {number} x @param {number} y ground height @param {number} z
 * @param {{ kind?: string, height?: number, rotation?: number, seed?: number, id?: string }} [opts]
 * @returns {PropResult}
 */
export function buildSkyStatue(f, x, y, z, opts = {}) {
  const kind = STATUE_KINDS.includes(opts.kind) ? opts.kind : 'orb';
  const H = optNum(opts.height, 3.2, 1.5, 12);
  const s = H / 3.2;
  const rng = f.rng(`skyStatue:${kind}`, x, z, opts.seed);
  const M = skyMaterials(f);
  const b = f.builder(groundAO(0.55 * s, 0.7));
  // the plinth: a step, a polished die with a gold band (0.08 × s) and plaque (GoldTrim's goldBars:
  // rounded on their long edges), a moulded cap
  b.box(M.marble, [1.32 * s, 0.2 * s + 0.3, 1.32 * s], { at: [0, 0.1 * s - 0.15, 0], faces: { ny: false } });
  b.box(M.smooth, [1.1 * s, 0.05 * s, 1.1 * s], { at: [0, 0.225 * s, 0], faces: { ny: false }, color: [0.94, 0.94, 0.96] });
  b.box(M.smooth, [0.98 * s, 0.56 * s, 0.98 * s], { at: [0, 0.53 * s, 0], faces: { ny: false, py: false } });
  goldBar(b, M.gold, [1.0 * s, 0.08 * s, 1.0 * s], { at: [0, 0.7 * s, 0], faces: { ny: false } });
  goldBar(b, M.gold, [0.5 * s, 0.22 * s, 0.02], { at: [0, 0.45 * s, 0.49 * s + 0.01], faces: { nz: false } });
  b.box(M.smooth, [1.06 * s, 0.04 * s, 1.06 * s], { at: [0, 0.83 * s, 0], faces: { ny: { color: SHADE } } });
  b.box(M.smooth, [1.18 * s, 0.1 * s, 1.18 * s], { at: [0, 0.9 * s, 0], faces: { ny: { color: SHADE } } });
  const fig = robedFigure(b, M, { y0: 0.95 * s, s, kind });
  const group = f.finish(b, `skyStatue:${kind}`, x, y, z, Number.isFinite(opts.rotation) ? opts.rotation : 0);
  /** @type {PropParts} */
  const parts = {
    colliders: [{ type: 'circle', x, z, r: 0.66 * s }],
    emissives: fig.glows.map((m) => glow(m, m === M.orb ? 'orb' : 'gold')),
  };
  if (fig.orb && kind === 'orb') parts.materials = [orbAura(f, group, fig.orb, 1.05 * s, rng)];
  return f.result(group, parts);
}

// =================================================================================================
// Banner
// =================================================================================================

/**
 * A hanging cloth in the builder's frame: its top edge from (cx − w/2, yTop) to (cx + w/2, yTop) at
 * z0, `len` long; gently folded (`wave`, growing toward the hem; `phase` seeds it). Fit UVs (u across,
 * v 1 at the top). `back` builds the reverse face.
 * @param {MeshBuilder} b @param {string|THREE.Material} mat
 * @param {{ cx?: number, z0?: number, yTop: number, w: number, len: number, wave?: number,
 *   phase?: number, cols?: number, back?: boolean, color?: number[], fit?: boolean }} o
 *   fit: the texture once over the whole cloth (the `cloth`), else at 16 px per unit
 * @returns {(u: number, t: number) => number[]} the cloth's surface point at (u across, t down)
 */
function clothGeom(b, mat, { cx = 0, z0 = 0, yTop, w, len, wave = 0.05, phase = 0, cols = 6, back = true, color = WHITE, fit = true }) {
  const zAt = (u, t) => z0 + wave * (0.3 + 0.7 * t) * Math.sin(u * Math.PI * 2.5 + phase);
  const pt = (u, t) => [cx + (u - 0.5) * w, yTop - t * len, zAt(u, t)];
  const [U, V] = b.units(b.mat(mat));
  /** fit: the cloth texture over the whole cloth; else the plain texture at 16 px per unit */
  const uvOf = (p) => (fit ? [(p[0] - cx) / w + 0.5, (p[1] - (yTop - len)) / len] : [p[0] / U, p[1] / V]);
  const nAt = (u, t) => {
    const d = (wave * (0.3 + 0.7 * t) * Math.cos(u * Math.PI * 2.5 + phase) * Math.PI * 2.5) / w;
    const l = Math.hypot(d, 1);
    return [-d / l, 0, 1 / l];
  };
  const rows = [0, 0.5, 1];
  for (let i = 0; i < cols; i++) {
    const u0 = i / cols;
    const u1 = (i + 1) / cols;
    for (let r = 0; r < rows.length - 1; r++) {
      const t0 = rows[r];
      const t1 = rows[r + 1];
      // bottom-left, bottom-right, top-right, top-left: counter-clockwise seen from +Z
      const q = [pt(u0, t1), pt(u1, t1), pt(u1, t0), pt(u0, t0)];
      const uv = q.map(uvOf);
      const nn = [nAt(u0, t1), nAt(u1, t1), nAt(u1, t0), nAt(u0, t0)];
      b.quad(mat, q, uv, { normals: nn, color });
      if (back) {
        const order = [3, 2, 1, 0];
        b.quad(mat, order.map((k) => q[k]), order.map((k) => uv[k]), { normals: order.map((k) => [-nn[k][0], 0, -nn[k][2]]), color: [color[0] * 0.86, color[1] * 0.86, color[2] * 0.9] });
      }
    }
  }
  return pt;
}

/**
 * Trims on a cloth: for a plain (white or gold) cloth, a border along its sides and top, a deeper
 * fringe band along its hem and an eight-point compass star (the blue `cloth` paints all of these);
 * on every cloth, two small tassels at the hem's corners.
 * @param {MeshBuilder} b @param {string|THREE.Material} mat
 * @param {(u: number, t: number) => number[]} pt the cloth's surface (clothGeom)
 * @param {{ w: number, plain: boolean, both: boolean }} o
 */
function clothTrims(b, mat, pt, { w, plain, both }) {
  const e = 0.012;
  const strip = (pa, pb, wd) => {
    // a strip of width wd from pa to pb, lying on the cloth (off both faces)
    const dx = pb[0] - pa[0];
    const dy = pb[1] - pa[1];
    const l = Math.hypot(dx, dy) || 1;
    const nx = ((-dy / l) * wd) / 2;
    const ny = ((dx / l) * wd) / 2;
    for (const side of both ? [1, -1] : [1]) {
      const q = [[pa[0] - nx, pa[1] - ny, pa[2] + side * e], [pb[0] - nx, pb[1] - ny, pb[2] + side * e], [pb[0] + nx, pb[1] + ny, pb[2] + side * e], [pa[0] + nx, pa[1] + ny, pa[2] + side * e]];
      quadN(b, mat, q, [0, 0, side], [[0, 0], [l, 0], [l, wd], [0, wd]]);
    }
  };
  if (plain) {
    const wd = clamp(w * 0.07, 0.05, 0.11);
    const inset = wd / 2;
    for (const u of [inset / w, 1 - inset / w]) {
      strip(pt(u, 0), pt(u, 0.5), wd);
      strip(pt(u, 0.5), pt(u, 1), wd);
    }
    strip(pt(0, 0.015), pt(1, 0.015), wd);
    for (let k = 0; k < 6; k++) strip(pt(k / 6, 1 - (wd * 1.2) / (2 * 2.2 * w)), pt((k + 1) / 6, 1 - (wd * 1.2) / (2 * 2.2 * w)), wd * 1.6);
    // the compass star (four long points, four short), flat over the cloth's upper middle
    const c = pt(0.5, 0.38);
    const R = w * 0.34;
    const zc = c[2] + 0.035;
    const star = [];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const rr = k % 4 === 0 ? R : k % 2 === 0 ? R * 0.58 : R * 0.26;
      star.push([c[0] + Math.sin(a) * rr, c[1] + Math.cos(a) * rr]);
    }
    for (const side of both ? [1, -1] : [1]) {
      const sz = c[2] + side * (zc - c[2]);
      for (let k = 0; k < 16; k++) {
        triN(b, mat, [c[0], c[1], sz], [star[k][0], star[k][1], sz], [star[(k + 1) % 16][0], star[(k + 1) % 16][1], sz], [0, 0, side], (p) => [p[0] - c[0], p[1] - c[1]]);
      }
    }
  }
  // tassels at the hem's corners
  for (const u of [0.04, 0.96]) {
    const tip = pt(u, 1);
    b.lathe(mat, [{ y: tip[1] - 0.19, r: 0.015 }, { y: tip[1] - 0.14, r: 0.045 }, { y: tip[1] - 0.04, r: 0.03 }, { y: tip[1] + 0.01, r: 0.012 }], { segments: 6, at: [tip[0], 0, tip[2]] });
  }
}

/**
 * A banner (`skyBanner`, SKY_CITY.md §4.2): a long cloth with a V hem — the royal-blue `cloth`
 * (gold border and compass star in the texture), or for `color` white / gold a plain cloth with its
 * border and star built in gold / white marble —, hung from a gold rod with ball finials; static
 * (its folds are modelled, nothing sways). Kinds:
 *  - `pole` a tall slim white pole on a marble foot, gold bands, a gold spear finial, the cloth
 *    hanging from a crossbar near the top (one circle collider);
 *  - `pair` two poles joined by a gold crossbar, a cloth hanging on either side of the middle (two
 *    circle colliders);
 *  - `wall` hung flat against a wall: the back to local −Z at z = 0, the rod on two brackets
 *    `height` above the ground (no collider).
 * opts: kind, height (5, 1.5–14: the pole's top / the wall rod's height), color, rotation, seed.
 * @param {PropFactory} f
 * @param {number} x @param {number} y ground height @param {number} z
 * @param {{ kind?: string, height?: number, color?: string, rotation?: number, seed?: number, id?: string }} [opts]
 * @returns {PropResult}
 */
export function buildSkyBanner(f, x, y, z, opts = {}) {
  const kind = BANNER_KINDS.includes(opts.kind) ? opts.kind : 'pole';
  const color = BANNER_COLORS.includes(opts.color) ? opts.color : 'blue';
  const H = optNum(opts.height, 5, 1.5, 14);
  const rng = f.rng(`skyBanner:${kind}`, x, z, opts.seed);
  const M = skyMaterials(f);
  const b = f.builder(kind === 'wall' ? null : groundAO(0.5, 0.7));
  // the blue cloth is the `cloth` texture (border, star and fringe painted); white and gold are
  // polished marble tinted to silk, their border, fringe and star built (gold on white, white on gold)
  const plain = color !== 'blue';
  const clothMat = plain ? M.smooth : M.cloth;
  const clothTint = color === 'white' ? CLOTH_WHITE : color === 'gold' ? CLOTH_GOLD : WHITE;
  const trimMat = color === 'gold' ? M.smooth : M.gold;
  // (the cloth hangs ≈ 2.2 × as long as it is wide: the `cloth` texture's 1 × 2, a little drawn)
  const len = kind === 'wall' ? clamp(0.56 * H, 1, 8) : clamp(0.5 * H, 0.9, 7);
  const w = len / 2.2;
  const pr = clamp(0.011 * H, 0.045, 0.12);
  /** @type {[number, number][]} pole positions (local x, z) */
  const poles = [];
  const rod = (x0, x1, yy, zz) => {
    b.box(M.gold, [x1 - x0, 0.06, 0.06], { at: [(x0 + x1) / 2, yy, zz], rotUV: true });
    sphere(b, M.gold, x0 - 0.05, yy, zz, 0.06, { segments: 6 });
    sphere(b, M.gold, x1 + 0.05, yy, zz, 0.06, { segments: 6 });
  };
  const hang = (cx, yTop, zz, back) => {
    const pt = clothGeom(b, clothMat, { cx, z0: zz, yTop, w, len, wave: back ? 0.05 : 0.016, phase: rng.range(0, 6.28), back, color: clothTint, fit: !plain });
    clothTrims(b, trimMat, pt, { w, plain, both: back });
    // the rings that hold the cloth on the rod
    for (let k = 0; k < 4; k++) {
      const u = (k + 0.5) / 4;
      b.box(M.gold, [0.05, 0.08, 0.08], { at: [cx + (u - 0.5) * w, yTop + 0.02, zz] });
    }
  };
  const pole = (px, pz, top) => {
    poles.push([px, pz]);
    b.box(M.marble, [0.5, 0.16, 0.5], { at: [px, 0.08 - 0.1, pz], faces: { ny: false }, cutsT: [0.1] });
    b.lathe(M.smooth, [{ y: 0.06, r: 0.19 }, { y: 0.14, r: 0.18 }, { y: 0.2, r: 0.12 }, { y: 0.42, r: 0.1 }], { segments: 8, at: [px, 0, pz], smooth: false });
    b.lathe(M.gold, [{ y: 0.42, r: 0.11 }, { y: 0.48, r: 0.11 }], { segments: 8, at: [px, 0, pz], capTop: true });
    b.lathe(M.smooth, [{ y: 0.48, r: pr }, { y: top, r: pr * 0.82 }], { segments: 6, at: [px, 0, pz] });
    for (const yy of [top * 0.34, top - 0.55]) b.lathe(M.gold, [{ y: yy, r: pr * 1.35 }, { y: yy + 0.06, r: pr * 1.35 }], { segments: 6, at: [px, 0, pz] });
    // the spear finial: a ball, a collar, a four-sided blade
    sphere(b, M.gold, px, top + 0.07, pz, 0.075, { segments: 8 });
    b.lathe(M.gold, [{ y: top + 0.14, r: 0.035 }, { y: top + 0.2, r: 0.065 }, { y: top + 0.5, r: 0.004 }], { segments: 4, at: [px, 0, pz], smooth: false });
  };
  const zc = 0.09;
  if (kind === 'wall') {
    const yTop = H - 0.12;
    for (const sx of [-1, 1]) b.box(M.gold, [0.05, 0.05, 0.12], { at: [sx * (w / 2 - 0.1), yTop, 0.06] });
    rod(-w / 2 - 0.06, w / 2 + 0.06, yTop, 0.08);
    hang(0, yTop - 0.05, 0.075, false);
  } else if (kind === 'pair') {
    const top = H - 0.1;
    const yTop = H - 0.42;
    const px = w + 0.32;
    pole(-px, 0, top);
    pole(px, 0, top);
    rod(-px + pr, px - pr, yTop, zc);
    for (const sx of [-1, 1]) hang(sx * (w / 2 + 0.08), yTop - 0.04, zc, true);
  } else {
    const top = H - 0.1;
    const yTop = H - 0.42;
    pole(0, 0, top);
    rod(-w / 2 - 0.06, w / 2 + 0.06, yTop, zc);
    hang(0, yTop - 0.04, zc, true);
  }
  const group = f.finish(b, `skyBanner:${kind}`, x, y, z, Number.isFinite(opts.rotation) ? opts.rotation : 0);
  const colliders = poles.map(([px, pz]) => {
    const p = f.world(group, new THREE.Vector3(px, 0, pz));
    return { type: /** @type {'circle'} */ ('circle'), x: p.x, z: p.z, r: 0.22 };
  });
  return f.result(group, { colliders });
}

// =================================================================================================
// Planter
// =================================================================================================

/**
 * A clump of flowers: two (or three) crossed cut-out cards of the `flowers` texture standing on
 * (x, y, z), `w` × `h`, tinted. The card shows the texture's whole height (leaves below, blooms
 * above; its top rows are clear) at a seeded horizontal offset, its pixels square.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {number} x @param {number} y @param {number} z @param {number} w @param {number} h
 * @param {RNG} rng @param {number[]} tint
 * @param {number} [lean] outward lean (radians) toward `away` (a direction [dx, dz])
 * @param {number[]} [away]
 */
function flowerClump(b, M, x, y, z, w, h, rng, tint, lean = 0, away = [0, 1]) {
  const yaw0 = rng.range(0, Math.PI);
  const n = rng.chance(0.35) ? 3 : 2;
  const u0 = rng.range(0, 1);
  const lx = Math.sin(lean) * away[0];
  const lz = Math.sin(lean) * away[1];
  for (let k = 0; k < n; k++) {
    const yaw = yaw0 + (k * Math.PI) / n;
    const ex = (Math.cos(yaw) * w) / 2;
    const ez = (-Math.sin(yaw) * w) / 2;
    const ht = h * Math.cos(lean) * rng.range(0.85, 1.1);
    /** a point on the card: s across (−1 … 1), t up (0 … 1) */
    const at = (s, t) => [x + s * ex + lx * h * t, y - 0.04 + (ht + 0.04) * t, z + s * ez + lz * h * t];
    const uu = u0 + k * 0.37;
    // square pixels: the card's height shows FLOWER_TOP of the texture
    const uw = (w / h) * FLOWER_TOP;
    // canopy-like normals (mostly up), so both faces of the card light alike
    const nn = [-Math.sin(yaw) * 0.35, 0.94, -Math.cos(yaw) * 0.35];
    const N4 = [nn, nn, nn, nn];
    // the leaves keep their green; the blooms above them take the tint
    const ts = LEAF_SPLIT / FLOWER_TOP;
    b.quad(M.flowers, [at(-1, 0), at(1, 0), at(1, ts), at(-1, ts)], [[uu, 0], [uu + uw, 0], [uu + uw, LEAF_SPLIT], [uu, LEAF_SPLIT]], { normals: N4, color: LEAVES });
    b.quad(M.flowers, [at(-1, ts), at(1, ts), at(1, 1), at(-1, 1)], [[uu, LEAF_SPLIT], [uu + uw, LEAF_SPLIT], [uu + uw, FLOWER_TOP], [uu, FLOWER_TOP]], { normals: N4, color: tint });
  }
}

/**
 * The `flowers` texture's rows (v from the bottom): leaves up to LEAF_SPLIT (canvas rows 11–15),
 * the blooms above them (rows 7–10), nothing over FLOWER_TOP (rows 0–6 are clear).
 */
const LEAF_SPLIT = 0.3125;
const FLOWER_TOP = 0.6;
/** The leaves' tint: their own olive (the texture's `LEAF` ramp), a little shaded and warmed. */
const LEAVES = [0.92, 0.9, 0.8];

/**
 * A ring of flower clumps inside a rim: along a rounded rectangle of half sizes (ax, az) at height
 * y (a circle when `round`), leaning a little outward; the middle is left free for a cypress (a
 * separate `tree` object) unless the planter is too small, which it then fills.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {{ ax: number, az: number, y: number, round?: boolean, rng: RNG, tint: number[], h?: number }} o
 */
function flowerRing(b, M, { ax, az, y, round = false, rng, tint, h = 0.46 }) {
  const ringX = Math.max(0.12, ax - 0.2);
  const ringZ = Math.max(0.12, az - 0.2);
  const per = round ? Math.PI * 2 * ringX : 4 * (ringX + ringZ);
  const n = Math.max(3, Math.round(per / 0.36));
  for (let k = 0; k < n; k++) {
    const t = (k + rng.range(-0.2, 0.2)) / n;
    let px;
    let pz;
    if (round) {
      const a = t * Math.PI * 2;
      px = Math.cos(a) * ringX;
      pz = Math.sin(a) * ringZ;
    } else {
      // walk the rectangle's perimeter
      let d = t * per;
      const sides = [[2 * ringX, (s) => [-ringX + s, ringZ]], [2 * ringZ, (s) => [ringX, ringZ - s]], [2 * ringX, (s) => [ringX - s, -ringZ]], [2 * ringZ, (s) => [-ringX, -ringZ + s]]];
      let p = [0, 0];
      for (const [len, at] of /** @type {[number, (s: number) => number[]][]} */ (sides)) {
        if (d <= len) { p = at(d); break; }
        d -= len;
      }
      [px, pz] = p;
    }
    const l = Math.hypot(px, pz) || 1;
    const hh = h * rng.range(0.85, 1.15);
    flowerClump(b, M, px, y, pz, hh * rng.range(0.8, 1.0), hh, rng, tint, 0.28, [px / l, pz / l]);
  }
  // a second ring inside a wide planter (the middle stays free for a cypress's trunk)
  const inX = ringX - 0.34;
  const inZ = ringZ - 0.34;
  if (Math.min(inX, inZ) > 0.42) {
    const per2 = round ? Math.PI * 2 * inX : 4 * (inX + inZ);
    const n2 = Math.max(3, Math.round(per2 / 0.5));
    for (let k = 0; k < n2; k++) {
      const a = ((k + 0.5 + rng.range(-0.2, 0.2)) / n2) * Math.PI * 2;
      // (a rounded square for a box: the circle pushed out toward its corners)
      const sq = round ? 1 : 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      const px = Math.cos(a) * inX * Math.min(sq, 1.25);
      const pz = Math.sin(a) * inZ * Math.min(sq, 1.25);
      const hh = h * rng.range(1.0, 1.25);
      flowerClump(b, M, px, y, pz, hh * 0.85, hh, rng, tint, 0.12, [Math.cos(a), Math.sin(a)]);
    }
  }
  // a small planter has no room for a tree: fill its middle
  if (Math.min(ringX, ringZ) < 0.45) flowerClump(b, M, 0, y, 0, h, h * 1.15, rng, tint);
}

/**
 * A planter (`planter`, SKY_CITY.md §4.2) of white marble with gold rims, rotatable, front +Z.
 * Kinds (`width` 2, 0.8–6, its size across):
 *  - `box`   a square box (a long trough past 2.4 u wide: 1.4 deep), a gold coping (GoldTrim's
 *    `goldBar`s) over a gold band;
 *  - `round` a drum with a moulded foot, a gold band and a rounded gold rim (its outside and top:
 *    GoldTrim's `goldBand`);
 *  - `urn`   a classical urn on a square foot, gold lip, stem ring and scroll handles, flowers
 *    spilling over;
 *  - `fountain` a round basin (polished water, a rounded gold lip — `goldBand` — over a gold band), a
 *    fluted stem with an upper bowl and a gold spout whose jets of glowing water (the `crystal`
 *    material) arc down into the basin.
 * The gold rims stand exactly where the marble ones stood (never wider: the level checks' collider
 * copies in tools/lib/levelgen.mjs — a round planter's circle w/2 + 0.08, a fountain's w/2 + 0.12, a
 * box ±(w/2 + 0.06) — hold them).
 * Flowers: cut-out cards of the `flowers` texture tinted by `opts.flowers` (./materials.js
 * `FLOWER_TINTS`), round the inside of the rim (a box or a round planter leaves its middle free for
 * a cypress: a separate `tree` object at the planter's point). Soil: the library's `dirt`. One
 * collider (a box's box, the others' circle). opts: kind, width, flowers, rotation, seed.
 * @param {PropFactory} f
 * @param {number} x @param {number} y ground height @param {number} z
 * @param {{ kind?: string, width?: number, flowers?: string, rotation?: number, seed?: number, id?: string }} [opts]
 * @returns {PropResult}
 */
export function buildPlanter(f, x, y, z, opts = {}) {
  const kind = PLANTER_KINDS.includes(opts.kind) ? opts.kind : 'box';
  const flowers = FLOWER_COLORS.includes(opts.flowers) && isOwnKey(FLOWER_TINTS, opts.flowers) ? opts.flowers : 'red';
  const tint = /** @type {number[]} */ ([...FLOWER_TINTS[flowers]]);
  const W = optNum(opts.width, 2, 0.8, 6);
  const rng = f.rng(`planter:${kind}`, x, z, opts.seed);
  const M = skyMaterials(f);
  const b = f.builder(groundAO(0.4, 0.68));
  const dirt = b.mat('dirt');
  /** @type {PropParts} */
  const parts = {};
  /** @type {{ type: 'circle', x: number, z: number, r: number }|null} */
  let circle = null;
  /** @type {number[]|null} local box collider [minX, maxX, minZ, maxZ] */
  let box = null;
  switch (kind) {
    case 'round': {
      const R = W / 2;
      const h = clamp(0.3 + 0.2 * W, 0.5, 1.05);
      const segs = Math.max(12, Math.min(24, Math.round(R * 14)));
      // the foot, the drum, the gold band, the rim (its outside and top a rounded gold band — the
      // marble rim's own outline, R + 0.05 out and in to R − 0.09 —, its underside and inside), the soil
      b.lathe(M.smooth, [{ y: -0.2, r: R + 0.07 }, { y: 0.14, r: R + 0.07 }], { segments: segs });
      b.lathe(M.smooth, [{ y: 0.14, r: R + 0.07 }, { y: 0.14, r: R }], { segments: segs });
      b.lathe(M.marble, [{ y: 0.14, r: R }, { y: h - 0.12, r: R }], { segments: segs });
      b.lathe(M.gold, [{ y: h - 0.17, r: R + 0.012 }, { y: h - 0.12, r: R + 0.012 }], { segments: segs });
      goldBand(b, M.gold, { y: h - 0.12, h: 0.12, r: R - 0.07, proud: 0.12, segments: segs });
      b.lathe(M.smooth, [{ y: h - 0.12, r: R }, { y: h - 0.12, r: R + 0.05 }], { segments: segs, color: SHADE });
      b.lathe(M.smooth, [{ y: h, r: R - 0.09 }, { y: h - 0.14, r: R - 0.09 }], { segments: segs, color: SHADE });
      b.lathe(dirt, [{ y: h - 0.08, r: R - 0.09 }, { y: h - 0.08, r: 0.01 }], { segments: segs, color: [0.62, 0.56, 0.52] });
      flowerRing(b, M, { ax: R - 0.09, az: R - 0.09, y: h - 0.08, round: true, rng, tint });
      circle = { type: 'circle', x, z, r: R + 0.08 };
      break;
    }
    case 'urn': {
      const s = W;
      // a square foot, a turned stem, a campana bowl with a gold lip; scroll handles; flowers over the lip
      b.box(M.marble, [0.66 * s, 0.13 * s + 0.2, 0.66 * s], { at: [0, 0.065 * s - 0.1, 0], faces: { ny: false } });
      b.box(M.smooth, [0.58 * s, 0.04 * s, 0.58 * s], { at: [0, 0.15 * s, 0], faces: { ny: false } });
      const P = [[0.17, 0.24], [0.21, 0.21], [0.25, 0.11], [0.33, 0.1], [0.36, 0.17], [0.42, 0.24], [0.52, 0.37], [0.64, 0.45], [0.76, 0.49]];
      b.lathe(M.smooth, P.map(([yy, rr]) => ({ y: yy * s, r: rr * s })), { segments: 12, smooth: true });
      b.lathe(M.gold, [{ y: 0.33 * s, r: 0.112 * s }, { y: 0.36 * s, r: 0.175 * s }], { segments: 12 });
      b.lathe(M.gold, [{ y: 0.76 * s, r: 0.495 * s }, { y: 0.8 * s, r: 0.52 * s }, { y: 0.8 * s, r: 0.46 * s }], { segments: 12, smooth: false });
      b.lathe(M.smooth, [{ y: 0.8 * s, r: 0.46 * s }, { y: 0.68 * s, r: 0.42 * s }], { segments: 12, color: SHADE });
      for (const sx of [-1, 1]) {
        const p0 = [sx * 0.42 * s, 0.5 * s, 0];
        const p1 = [sx * 0.6 * s, 0.62 * s, 0];
        const p2 = [sx * 0.52 * s, 0.76 * s, 0];
        b.tube(M.gold, p0, p1, 0.028 * s, 0.03 * s, { segments: 5 });
        b.tube(M.gold, p1, p2, 0.03 * s, 0.026 * s, { segments: 5 });
      }
      b.lathe(dirt, [{ y: 0.74 * s, r: 0.45 * s }, { y: 0.74 * s, r: 0.01 }], { segments: 12, color: [0.62, 0.56, 0.52] });
      const fh = clamp(0.46 * s, 0.4, 0.85);
      flowerRing(b, M, { ax: 0.45 * s, az: 0.45 * s, y: 0.74 * s, round: true, rng, tint, h: fh });
      flowerClump(b, M, 0, 0.74 * s, 0, fh, fh * 1.25, rng, tint);
      circle = { type: 'circle', x, z, r: 0.4 * s };
      break;
    }
    case 'fountain': {
      const R = W / 2;
      const hb = clamp(0.36 + 0.07 * W, 0.45, 0.8);
      const segs = Math.max(14, Math.min(28, Math.round(R * 12)));
      const wl = hb - 0.12; // the water level
      // the basin: a moulded foot, the wall, the gold band, the lip (its outside and top a rounded gold
      // band — the marble lip's own outline, R + 0.1 out and in to R − 0.12 —, its underside, inside)
      b.lathe(M.smooth, [{ y: -0.2, r: R + 0.12 }, { y: 0.12, r: R + 0.12 }], { segments: segs });
      b.lathe(M.smooth, [{ y: 0.12, r: R + 0.12 }, { y: 0.16, r: R + 0.03 }], { segments: segs });
      b.lathe(M.marble, [{ y: 0.16, r: R + 0.03 }, { y: hb - 0.1, r: R + 0.03 }], { segments: segs });
      b.lathe(M.gold, [{ y: hb - 0.15, r: R + 0.045 }, { y: hb - 0.1, r: R + 0.045 }], { segments: segs });
      goldBand(b, M.gold, { y: hb - 0.1, h: 0.1, r: R - 0.1, proud: 0.2, segments: segs });
      b.lathe(M.smooth, [{ y: hb - 0.1, r: R + 0.03 }, { y: hb - 0.1, r: R + 0.1 }], { segments: segs, color: SHADE });
      b.lathe(M.smooth, [{ y: hb, r: R - 0.12 }, { y: wl - 0.02, r: R - 0.12 }], { segments: segs, color: SHADE });
      // the water: polished marble tinted to a clear sky blue (its veins read as ripples)
      const water = [0.5, 0.72, 0.98];
      b.lathe(M.smooth, [{ y: wl, r: R - 0.12 }, { y: wl, r: 0.01 }], { segments: segs, color: water });
      // the stem (fluted), an upper bowl with its water on a fountain from 1.6 u across, the spout
      const hs = clamp(0.55 + 0.22 * W, 0.8, 2.0);
      const rs = clamp(0.08 + 0.04 * W, 0.12, 0.3);
      const upper = W >= 1.6;
      const rb = clamp(0.18 * W, 0.3, 0.9);
      b.lathe(M.smooth, [{ y: wl - 0.02, r: rs * 1.5 }, { y: wl + 0.12, r: rs * 1.3 }, { y: wl + 0.18, r: rs }], { segments: 10 });
      b.lathe(M.smooth, [{ y: wl + 0.18, r: rs }, { y: hs - 0.12, r: rs * 0.85 }], { segments: 10, smooth: false, radiusFn: (i, j) => (j % 2 ? 0.88 : 1) });
      b.lathe(M.gold, [{ y: hs - 0.14, r: rs * 0.95 }, { y: hs - 0.1, r: rs * 0.95 }], { segments: 10 });
      let ys = hs - 0.1;
      if (upper) {
        b.lathe(M.smooth, [{ y: hs - 0.1, r: rs * 0.9 }, { y: hs, r: rb * 0.55 }, { y: hs + 0.1, r: rb * 0.92 }, { y: hs + 0.16, r: rb }], { segments: 12 });
        b.lathe(M.gold, [{ y: hs + 0.16, r: rb }, { y: hs + 0.2, r: rb * 1.01 }, { y: hs + 0.2, r: rb * 0.88 }], { segments: 12, smooth: false });
        b.lathe(M.smooth, [{ y: hs + 0.2, r: rb * 0.88 }, { y: hs + 0.12, r: rb * 0.86 }], { segments: 12, color: SHADE });
        b.lathe(M.smooth, [{ y: hs + 0.13, r: rb * 0.86 }, { y: hs + 0.13, r: 0.01 }], { segments: 12, color: water });
        ys = hs + 0.13;
      }
      // the spout: a gilded bud (round gold, smooth-shaded)
      b.lathe(M.gold, [{ y: ys, r: rs * 0.7 }, { y: ys + 0.12, r: rs * 0.5 }, { y: ys + 0.2, r: rs * 0.85 }, { y: ys + 0.34, r: rs * 0.7 }, { y: ys + 0.44, r: rs * 0.25 }, { y: ys + 0.48, r: 0.01 }], { segments: 8 });
      // jets of glowing water: thrown up and out of the bud, falling into the basin (a projectile's
      // arc that clears the upper bowl's rim)
      const jets = W >= 2.4 ? 8 : 6;
      const top = [0, ys + 0.42, 0];
      const reach = Math.min(R - 0.2, Math.max(upper ? rb + 0.25 : 0.2, (R - 0.12) * 0.72));
      const D = top[1] - wl;
      let rise = clamp(0.22 + 0.06 * W, 0.28, 0.6);
      const arc = () => {
        const A = 2 * rise + 2 * Math.sqrt(rise * rise + rise * D);
        return { A, B: A + D };
      };
      let { A, B } = arc();
      if (upper) {
        for (let tries = 0; tries < 8; tries++) {
          const tb = rb / reach;
          if (top[1] + A * tb - B * tb * tb > hs + 0.3) break;
          rise *= 1.25;
          ({ A, B } = arc());
        }
      }
      const phase = rng.range(0, Math.PI);
      for (let k = 0; k < jets; k++) {
        const a = phase + (k / jets) * Math.PI * 2;
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        const n = 8;
        let prev = top;
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          const p = [dx * reach * t, top[1] + A * t - B * t * t, dz * reach * t];
          b.tube(M.crystal, prev, p, 0.028 + (0.014 * (i - 1)) / n, 0.028 + (0.014 * i) / n, { segments: 4 });
          prev = p;
        }
        // the ripple where it lands
        b.lathe(M.crystal, [{ y: wl + 0.012, r: 0.15 }, { y: wl + 0.012, r: 0.085 }], { segments: 8, at: [dx * reach, 0, dz * reach] });
      }
      parts.emissives = [glow(M.crystal, 'crystal')];
      circle = { type: 'circle', x, z, r: R + 0.12 };
      break;
    }
    default: {
      // the box: a square planter, or a trough when it is wide
      const wx = W;
      const wz = W <= 2.4 ? W : 1.4;
      const h = clamp(0.3 + 0.2 * Math.min(wx, wz), 0.5, 1.0);
      const hx = wx / 2;
      const hz = wz / 2;
      b.box(M.smooth, [wx + 0.12, 0.14 + 0.2, wz + 0.12], { at: [0, 0.07 - 0.1, 0], faces: { ny: false } });
      b.box(M.smooth, [wx + 0.06, 0.04, wz + 0.06], { at: [0, 0.16, 0], faces: { ny: false } });
      b.box(M.marble, [wx, h - 0.24, wz], { at: [0, 0.18 + (h - 0.24) / 2 - 0.02, 0], faces: { ny: false, py: false } });
      goldBar(b, M.gold, [wx + 0.025, 0.05, wz + 0.025], { at: [0, h - 0.145, 0], faces: { ny: false, py: false } });
      // the coping: a gold frame round the soil (the marble coping's own boxes)
      const c = 0.13;
      for (const sz of [-1, 1]) goldBar(b, M.gold, [wx + 0.1, 0.1, c], { at: [0, h - 0.05, sz * (hz + 0.05 - c / 2)], faces: { ny: { color: SHADE } } });
      for (const sx of [-1, 1]) goldBar(b, M.gold, [c, 0.1, wz + 0.1 - 2 * c], { at: [sx * (hx + 0.05 - c / 2), h - 0.05, 0], faces: { ny: { color: SHADE } } });
      b.box(dirt, [wx - 0.16, 0.04, wz - 0.16], { at: [0, h - 0.1, 0], faces: { ny: false }, color: [0.62, 0.56, 0.52] });
      flowerRing(b, M, { ax: hx - 0.08, az: hz - 0.08, y: h - 0.08, rng, tint });
      box = [-hx - 0.06, hx + 0.06, -hz - 0.06, hz + 0.06];
    }
  }
  const group = f.finish(b, `planter:${kind}`, x, y, z, Number.isFinite(opts.rotation) ? opts.rotation : 0);
  parts.colliders = box ? f.boxColliders(group, box[0], box[1], box[2], box[3]) : [circle];
  return f.result(group, parts);
}
