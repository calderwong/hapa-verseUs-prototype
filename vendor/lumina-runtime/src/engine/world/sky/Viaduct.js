import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../utils/math.js';
import { optNum } from '../../level/ObjectCatalog.js';
import { skyMaterials, glow } from './materials.js';
import { goldStrip, goldBar, goldPath } from './GoldTrim.js';

/**
 * @import { PropFactory, PropResult } from '../Props.js'
 * @import { MeshBuilder } from '../props/MeshBuilder.js'
 * @import { SkyMaterials } from './materials.js'
 */

/**
 * Viaduct.js — Aurelis's white-and-gold multi-arch viaduct over the void (docs/contracts/SKY_CITY.md
 * §4.3, §6.2, §6.5): the `bridge` type's `opts.style: 'viaduct'`. In the sky kit's chunk
 * (../SkyKitParts.js). Owner: package F (bridges and falls).
 *
 * `buildViaduct(f, x0, z0, x1, z1, y, opts)` spans (x0, z0) → (x1, z1) with its deck top at `y`
 * (+ the bridge's `arch` hump), in one MeshBuilder merged into the level's batches:
 *  - the **deck**: a white marble slab (paving on top, a gold inlay line down the middle and a gold
 *    diamond over every pier), a polished fascia with a gold band (0.12), a projecting cornice and a
 *    dentil course under it; it runs 0.3 onto both banks;
 *  - **balustrades** on both sides: a plinth, square vase balusters, a rail with a gold top, posts
 *    over every pier and between them (≤ 2.3 apart) under gold caps with gilt diamond finials, newel
 *    posts at the ends; **slim gold lamp posts** (a glowing gold bud under a gilt spirelet, all of it
 *    smooth-shaded) on the newels and every ≈ 12 u (from 6 u long), with at most **2 light
 *    descriptors** (`nightOnly`; from 10 u long) per viaduct;
 *  - the **arcade**: round arches (semicircular, segmental where the piers are short) through the
 *    full width between equal bays, a gold archivolt round each (its face and both edges) with a
 *    gold line (0.10) on its extrados standing prouder, a gold keystone, polished spandrels shaded
 *    under the cornice (a frieze closes them up to a humped deck), a gold roundel with a glowing heart
 *    over every inner pier, the soffits cool;
 *  - the **piers** hanging `opts.piers` (≈ 9) below the deck: an impost over a gold fillet, an ashlar
 *    shaft with glowing blue lancets, a gold band, a funnel narrowing to a square, a gold collar and
 *    an octagonal **inverted spire** with a ring of glowing gold and a gold tip (the collar and the
 *    tip round, smooth-shaded) — the painting's pendants over the void; massive **abutments** (end
 *    piers flush with the deck's ends) meet the islands' rims. Glow: `goldGlow` ('gold': lamps,
 *    rings, roundels) and `glass` ('glass').
 *  - Since the gilding pass (SKY_CITY.md §14) the flat gold trims are ./GoldTrim.js's (the rail tops
 *    `goldStrip`, the caps, bands and fillets `goldBar`, the archivolts and extrados lines `goldPath`:
 *    rounded mouldings on the gold texture's mid row), each where its marble or thinner gold stood.
 *  - shallow viaducts (`piers` < 2.5) keep the deck and its cornice over a beam with short
 *    gold-tipped drops; a footbridge (`piers` < 1.5: over a canal, its deck at the banks) the slab
 *    alone (no dentils under 0.7).
 *
 * The walk model is **exactly** `buildBridge`'s (props/Structures.js; mirrored by
 * tools/lib/levelgen.mjs `walkRectsOf` / `collidersOf`): the same walk rects (one per flat
 * axis-aligned deck, inset 0.1 from the edges, +0.25 onto the banks; stepped along an arch) and the
 * same rail colliders (1-u box strips along both edges), computed by the same expressions from the
 * same group placement — so the game walks this deck as it walks a wooden bridge of the same line.
 * Each walk rect also says `ground: 'stone'` (marble footsteps: Player._groundKind).
 *
 * Local frame (as `buildBridge`): +Z along the span (x0, z0) → (x1, z1), X across, y = 0 the deck
 * line at `y`. Shadows on (the level's merge takes the casting).
 */

/** Vertex tints (linear multipliers; shadows lean cool — as the gothic builders', ./Gothic.js TINT). */
const T = Object.freeze({
  none: [1, 1, 1],
  lit: [1.03, 1.02, 1.0],
  under: [0.8, 0.82, 0.9],
  reveal: [0.82, 0.84, 0.92],
  soffit: [0.68, 0.7, 0.8],
  goldDeep: [0.86, 0.8, 0.72],
});

/** Deck surface lift over the walk height (the banks' tops sit at the walk height: no z-fight). */
const LIFT = 0.01;
/** The deck slab's bottom, the cornice's bottom, the dentils' bottom (deck-line relative). */
const SLAB_BOT = -0.37;
const CORNICE_BOT = -0.55;
const DENTIL_BOT = -0.68;
/** The arches' crowns stand this far under the cornice (room for the archivolt and the dentils). */
const CROWN_GAP = 0.5;
/** Width of an archivolt band (gold since the gilding pass), how far it stands proud; the width of the gold line on its extrados. */
const BAND = 0.28;
const PROUD = 0.04;
const EXTRADOS = 0.1;

/**
 * The quad of four points (in order around it, either way round) wound to face `n`, UVs from
 * `uv(p)` or the four given.
 * @param {MeshBuilder} b @param {THREE.Material} mat @param {number[][]} pts @param {number[]} n
 * @param {((p: number[]) => number[])|number[][]} uv @param {number[]} [color]
 */
function face(b, mat, pts, n, uv, color) {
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

/** A unit copy of [x, y, z]. @param {number} x @param {number} y @param {number} z */
function unit(x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/**
 * An arch's intrados in the (z, y) plane from the left springing (zL, ys) over the crown to (zR, ys):
 * a semicircle when `rise` reaches half the opening, else a segmental arc of that rise.
 * @param {number} zL @param {number} zR @param {number} ys @param {number} rise @param {number} n
 * @returns {{ pts: number[][], zc: number, cy: number }} the points [z, y] and the circle's centre
 */
function archCurve(zL, zR, ys, rise, n) {
  const half = (zR - zL) / 2;
  const zc = (zL + zR) / 2;
  const pts = [];
  let cy = ys;
  if (rise >= half - 1e-4) {
    for (let k = 0; k <= n; k++) {
      const a = Math.PI * (1 - k / n);
      pts.push([zc + Math.cos(a) * half, ys + Math.sin(a) * half]);
    }
  } else {
    const R = (half * half + rise * rise) / (2 * rise);
    cy = ys + rise - R;
    const a0 = Math.atan2(ys - cy, -half);
    const a1 = Math.atan2(ys - cy, half);
    for (let k = 0; k <= n; k++) {
      const a = a0 + (a1 - a0) * (k / n);
      pts.push([zc + Math.cos(a) * R, cy + Math.sin(a) * R]);
    }
  }
  pts[0] = [zL, ys];
  pts[n] = [zR, ys];
  return { pts, zc, cy };
}

/** Where a ray from (zc, ys) at angle a leaves the rectangle [zL, zR] × [ys, yTop]. */
function rayRect(a, zc, ys, zL, zR, yTop) {
  const dz = Math.cos(a);
  const dy = Math.sin(a);
  let t = Infinity;
  if (dz < -1e-9) t = Math.min(t, (zL - zc) / dz);
  if (dz > 1e-9) t = Math.min(t, (zR - zc) / dz);
  if (dy > 1e-9) t = Math.min(t, (yTop - ys) / dy);
  if (!Number.isFinite(t)) t = 0;
  return [zc + dz * t, ys + dy * t];
}

/** Where a ray from (zc, ys) at angle a meets the arch polyline. */
function rayArch(a, pts, zc, ys) {
  const dz = Math.cos(a);
  const dy = Math.sin(a);
  for (let k = 0; k < pts.length - 1; k++) {
    const z0 = pts[k][0] - zc, y0 = pts[k][1] - ys;
    const z1 = pts[k + 1][0] - zc, y1 = pts[k + 1][1] - ys;
    const ez = z1 - z0, ey = y1 - y0;
    const den = dz * ey - dy * ez;
    if (Math.abs(den) < 1e-12) continue;
    const t = (z0 * ey - y0 * ez) / den;
    const s = (z0 * dy - y0 * dz) / den;
    if (t > -1e-9 && s >= -1e-6 && s <= 1 + 1e-6) return [zc + dz * t, ys + dy * t];
  }
  return [zc, ys];
}

/**
 * The upright faces of a box between x0 and x1 (across) and z0 and z1 (along), y0 → y1, plus its
 * top: a cheap block (its bottom is never seen) with world-continuous UVs.
 * @param {MeshBuilder} b @param {THREE.Material} mat
 * @param {number} x0 @param {number} x1 @param {number} y0 @param {number} y1 @param {number} z0 @param {number} z1
 * @param {{ top?: boolean, bottom?: boolean|number[], sides?: boolean, ends?: boolean, color?: number[] }} [o]
 */
function block(b, mat, x0, x1, y0, y1, z0, z1, o = {}) {
  const [Uu, Uv] = b.units(mat);
  const c = o.color;
  if (o.sides !== false) {
    face(b, mat, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], (p) => [-p[2] / Uu, p[1] / Uv], c);
    face(b, mat, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], (p) => [p[2] / Uu, p[1] / Uv], c);
  }
  if (o.ends !== false) {
    face(b, mat, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], (p) => [p[0] / Uu, p[1] / Uv], c);
    face(b, mat, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], (p) => [-p[0] / Uu, p[1] / Uv], c);
  }
  if (o.top !== false) face(b, mat, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], (p) => [p[0] / Uu, -p[2] / Uv], c);
  if (o.bottom) {
    const bc = Array.isArray(o.bottom) ? o.bottom : T.under;
    face(b, mat, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], (p) => [p[0] / Uu, p[2] / Uv], bc);
  }
}

/**
 * A pointed lancet of glass on a pier face: the face's plane is `axis` = 'x' (a face at x = `at`,
 * normal ±X, the lancet centred on z = `c`) or 'z' (a face at z = `at`, normal ±Z, centred on
 * x = `c`), `w` wide from y0 to the apex y1; the glass texture fitted over it.
 * @param {MeshBuilder} b @param {THREE.Material} glass
 */
function lancet(b, glass, axis, at, sign, c, w, y0, y1) {
  const rise = Math.min(w * 0.85, (y1 - y0) * 0.45);
  const ys = y1 - rise;
  const H = y1 - y0;
  const P = (u, y) => (axis === 'x' ? [at, y, c + u] : [c + u, y, at]);
  const n = axis === 'x' ? [sign, 0, 0] : [0, 0, sign];
  const uv = (u, y) => [u / w + 0.5, (y - y0) / H];
  // the shaft of the window, then its pointed head (two quads meeting at the apex)
  face(b, glass, [P(-w / 2, y0), P(w / 2, y0), P(w / 2, ys), P(-w / 2, ys)], n, [uv(-w / 2, y0), uv(w / 2, y0), uv(w / 2, ys), uv(-w / 2, ys)]);
  const mid = ys + rise * 0.62;
  face(b, glass, [P(-w / 2, ys), P(0, ys), P(0, y1), P(-w / 2 * 0.62, mid)], n, [uv(-w / 2, ys), uv(0, ys), uv(0, y1), uv(-w / 2 * 0.62, mid)]);
  face(b, glass, [P(0, ys), P(w / 2, ys), P(w / 2 * 0.62, mid), P(0, y1)], n, [uv(0, ys), uv(w / 2, ys), uv(w / 2 * 0.62, mid), uv(0, y1)]);
}

/**
 * A slim gold lamp post standing on a post's cap at (x, yBase, z): the shaft, a collar, a cup, the
 * glowing bud (goldGlow) and a gilt spirelet — round gold, every part smooth-shaded. Returns the
 * bud's centre height.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 */
function lampPost(b, M, x, yBase, z) {
  const H = 1.5;
  b.tube(M.gold, [x, yBase - 0.02, z], [x, yBase + H, z], 0.05, 0.034, { segments: 6, rings: 2 });
  b.lathe(M.gold, [{ y: yBase, r: 0.1 }, { y: yBase + 0.1, r: 0.1 }, { y: yBase + 0.16, r: 0.05 }], { segments: 6, at: [x, 0, z] });
  b.lathe(M.gold, [{ y: yBase + 0.42, r: 0.075 }, { y: yBase + 0.5, r: 0.075 }], { segments: 6, capTop: true, capBottom: true, at: [x, 0, z] });
  b.lathe(M.gold, [{ y: yBase + H - 0.02, r: 0.035 }, { y: yBase + H + 0.08, r: 0.13 }], { segments: 8, at: [x, 0, z] });
  const y0 = yBase + H + 0.05;
  b.lathe(M.goldGlow, [{ y: y0, r: 0.07 }, { y: y0 + 0.1, r: 0.15 }, { y: y0 + 0.27, r: 0.15 }, { y: y0 + 0.38, r: 0.06 }],
    { segments: 8, capBottom: true, capTop: true, at: [x, 0, z], phase: Math.PI / 8 });
  const y1 = y0 + 0.36;
  b.lathe(M.gold, [{ y: y1, r: 0.12 }, { y: y1 + 0.06, r: 0.12 }, { y: y1 + 0.32, r: 0.012 }], { segments: 8, capBottom: true, at: [x, 0, z], phase: Math.PI / 8 });
  return y0 + 0.19;
}

/**
 * A white-and-gold multi-arch viaduct from (x0, z0) to (x1, z1), its deck top at `y` (see the file
 * header). The walk rects and rail colliders are `buildBridge`'s for the same line, width, arch and
 * deck height.
 * @param {PropFactory} f
 * @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1
 * @param {number} y deck top height (the bridge's `deckY`)
 * @param {{ width?: number, arch?: number, rails?: boolean, piers?: number|null, seed?: number,
 *   style?: string, id?: string }} [opts] width (2; Aurelis's 4), arch (auto ≤ 0.4, as the bridge;
 *   Aurelis's 0), rails (true; false leaves out the balusters and rails, the posts and the colliders
 *   stay), piers (≈ 9: how far the piers hang below the deck, 0–60)
 * @returns {PropResult}
 */
export function buildViaduct(f, x0, z0, x1, z1, y, opts = {}) {
  // ---- buildBridge's walk model, by the same expressions (props/Structures.js) ----
  const Wb = opts.width ?? 2;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const L = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz); // local +Z = travel direction
  const arch = opts.arch ?? Math.min(0.4, L * 0.05);
  const hwid = Wb / 2;
  const deckY = (t) => arch * Math.sin(Math.PI * clamp(t, 0, 1));
  const zOf = (t) => -L / 2 + t * L;

  // ---- the look (level data is untrusted: the numbers the geometry reads are sanitised) ----
  const M = skyMaterials(f);
  const W = optNum(Wb, 2, 1, 12);
  const hw = W / 2;
  const A = optNum(arch, 0, 0, 2);
  const Lv = Number.isFinite(L) ? Math.min(L, 400) : 0;
  const P = optNum(opts.piers, 9, 0, 60);
  /** The deck line's height at local z (the arch hump; flat beyond the ends). */
  const yAt = (z) => (A > 0.02 && Lv > 0 ? A * Math.sin(Math.PI * clamp((z + Lv / 2) / Lv, 0, 1)) : 0);
  const hump = A > 0.02;

  // gentle occlusion under the deck: darker just under the cornice, then cooling toward the tips
  const ao = (px, py) => {
    if (py > -0.5) return 1;
    if (py > -1.1) return lerp(0.84, 0.97, smoothstep(-0.5, -1.1, py));
    return lerp(0.97, 0.8, smoothstep(-1.1, -Math.max(2, P), py));
  };
  const b = f.builder(ao);

  // ---------------------------------------------------------------------------------------------
  // The deck: slab, inlay, fascia band, cornice, dentils
  // ---------------------------------------------------------------------------------------------
  const zEnd = Lv / 2 + 0.3; // the deck runs 0.3 onto both banks
  const nSeg = hump ? Math.max(4, Math.round(Lv / 1.5)) : 1;
  const [Up] = b.units(M.paving);
  for (let i = 0; i < nSeg; i++) {
    const za = i === 0 ? -zEnd : -Lv / 2 + (Lv * i) / nSeg;
    const zb = i === nSeg - 1 ? zEnd : -Lv / 2 + (Lv * (i + 1)) / nSeg;
    const ya = yAt(za);
    const yb = yAt(zb);
    const slope = Math.atan2(yb - ya, zb - za);
    const len = Math.hypot(zb - za, yb - ya) + (nSeg > 1 ? 0.02 : 0);
    const zm = (za + zb) / 2;
    const ym = (ya + yb) / 2;
    const rot = [-slope, 0, 0];
    // the slab: paving on top (its slabs centred on the deck's axis), polished sides and ends
    b.box(M.paving, [W + 0.3, LIFT - SLAB_BOT, len], {
      at: [0, ym + (LIFT + SLAB_BOT) / 2, zm], rot,
      faces: {
        py: { off: [Up / 2 - (W + 0.3) / 2, -zb] },
        px: M.smooth, nx: M.smooth, pz: M.smooth, nz: M.smooth,
        ny: { mat: M.marble, color: T.under },
      },
    });
    // the gold inlay line down the middle
    b.box(M.gold, [0.12, 0.012, len], { at: [0, ym + LIFT + 0.004, zm], rot, faces: { ny: false, pz: false, nz: false } });
    for (const s of [-1, 1]) {
      const inner = s > 0 ? 'nx' : 'px';
      // a gold band (0.12) along the fascia, just over the cornice
      goldBar(b, M.gold, [0.035, 0.12, len], { at: [s * (hw + 0.15 + 0.0175), ym + SLAB_BOT + 0.07, zm], rot, faces: { [inner]: false, ny: false, pz: false, nz: false } });
      // the cornice: a polished moulding standing 0.09 out from the fascia
      b.box(M.smooth, [0.26, SLAB_BOT - CORNICE_BOT, len], {
        at: [s * (hw + 0.11), ym + (SLAB_BOT + CORNICE_BOT) / 2, zm], rot,
        faces: { [inner]: false, ny: { color: T.under }, py: { color: T.lit } },
      });
    }
  }
  // the dentil course under the cornice (both sides), every 0.36 (not on a footbridge's thin deck)
  if (P >= 0.7) {
    const nD = Math.max(2, Math.floor((2 * zEnd - 0.3) / 0.36));
    const step = (2 * zEnd - 0.3) / nD;
    for (let k = 0; k <= nD; k++) {
      const z = -zEnd + 0.15 + k * step;
      const yz = yAt(z);
      for (const s of [-1, 1]) {
        b.box(M.smooth, [0.13, CORNICE_BOT - DENTIL_BOT, 0.15], {
          at: [s * (hw + 0.065), yz + (CORNICE_BOT + DENTIL_BOT) / 2, z],
          faces: { [s > 0 ? 'nx' : 'px']: false, py: false, ny: { color: T.under } },
        });
      }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // The arcade and the piers
  // ---------------------------------------------------------------------------------------------
  /** @type {{ z: number, t: number, w: number, end: boolean }[]} */
  const piers = [];
  /** @type {{ zL: number, zR: number }[]} */
  const bays = [];
  const pt = clamp(0.26 * W + 0.1, 0.8, 1.6); // a pier's thickness along the span
  const Wp = W + 0.3; // its width across (buttressed a little beyond the spandrels)
  const t0 = pt + 0.6; // the abutments, flush with the deck's ends
  const zA = -zEnd + t0;
  const zB = zEnd - t0;
  // (an arcade needs piers below and room for one arch between the abutments)
  const arcade = P >= 2.5 && zB - zA >= 1.8;
  let ys = CORNICE_BOT - CROWN_GAP;
  if (arcade) {
    const Lin = zB - zA;
    const S0 = clamp(5.2 + P * 0.12, 4.5, 8);
    let nB = Math.max(1, Math.round((Lin + pt) / S0));
    let ow = (Lin - (nB - 1) * pt) / nB;
    while (nB > 1 && ow < 1.8) { nB--; ow = (Lin - (nB - 1) * pt) / nB; }
    piers.push({ z: -zEnd + t0 / 2, t: t0, w: Wp + 0.4, end: true });
    for (let k = 1; k < nB; k++) piers.push({ z: zA + k * ow + (k - 0.5) * pt, t: pt, w: Wp, end: false });
    piers.push({ z: zEnd - t0 / 2, t: t0, w: Wp + 0.4, end: true });
    for (let k = 0; k < piers.length - 1; k++) bays.push({ zL: piers[k].z + piers[k].t / 2, zR: piers[k + 1].z - piers[k + 1].t / 2 });
    // the arches: semicircles where the piers leave room below, segmental above short piers
    const crown = CORNICE_BOT - CROWN_GAP;
    const rise = clamp(Math.min(ow / 2, P - 2.4 + crown), 0.35, ow / 2);
    ys = crown - rise;
    const yTop = CORNICE_BOT;
    const [Um, Vm] = b.units(M.marble);
    const [Us, Vs] = b.units(M.smooth);
    const nArc = Math.max(8, Math.min(16, Math.round(ow * 2.2)));
    for (const s of [-1, 1]) {
      const xw = s * hw;
      const nWall = [s, 0, 0];
      const uvS = (p) => [(s > 0 ? -p[2] : p[2]) / Us, p[1] / Vs];
      // the wall over each pier (the abutments' too)
      for (const p of piers) face(b, M.smooth, [[xw, ys, p.z - p.t / 2], [xw, ys, p.z + p.t / 2], [xw, yTop, p.z + p.t / 2], [xw, yTop, p.z - p.t / 2]], nWall, uvS);
      for (const bay of bays) {
        const { pts, zc, cy } = archCurve(bay.zL, bay.zR, ys, rise, nArc);
        // the spandrel over the arch: fanned from the springing line's middle (as Belfry's archWall)
        const angles = pts.map(([pz, py]) => Math.atan2(py - ys, pz - zc));
        angles.push(Math.atan2(yTop - ys, bay.zL - zc), Math.atan2(yTop - ys, bay.zR - zc));
        angles.sort((p, q) => q - p);
        for (let k = 0; k < angles.length - 1; k++) {
          const a0 = angles[k], a1 = angles[k + 1];
          if (a0 - a1 < 1e-6) continue;
          const q = [rayArch(a0, pts, zc, ys), rayRect(a0, zc, ys, bay.zL, bay.zR, yTop), rayRect(a1, zc, ys, bay.zL, bay.zR, yTop), rayArch(a1, pts, zc, ys)];
          face(b, M.smooth, q.map(([pz, py]) => [xw, py, pz]), nWall, uvS);
        }
        // the archivolt: a gold band round the arch (BAND wide; GoldTrim's goldPath — rim normals, the
        // mid row), standing PROUD out of the spandrel, its outer and inner edges closed back to the
        // wall; a gold line (EXTRADOS) round its extrados standing a little prouder. Both run from
        // springing to springing, their ends cut along the arch's radius there. (goldPath's outward is
        // n × the direction of travel: the face toward +X travels from the right springing.)
        const xf = s * (hw + PROUD);
        const xg = s * (hw + PROUD + 0.025);
        const rad = pts.map(([pz, py]) => unit(0, py - cy, pz - zc));
        /** @template T @param {T[]} a @returns {T[]} */
        const ord = (a) => (s > 0 ? a.slice().reverse() : a);
        const ends = { cut0: ord(rad)[0], cut1: ord(rad)[rad.length - 1] };
        goldPath(b, M.gold, ord(pts.map(([pz, py]) => [xf, py, pz])), { w: BAND, n: nWall, edge: PROUD, inner: PROUD, ...ends });
        const gin = BAND - EXTRADOS;
        goldPath(b, M.gold, ord(pts.map(([pz, py], k) => [xg, py + rad[k][1] * gin, pz + rad[k][2] * gin])), { w: EXTRADOS, n: nWall, edge: 0.025, ...ends });
      }
    }
    // a gold roundel with a glowing heart in the spandrel over every inner pier (both faces)
    const rr = clamp(rise * 0.13, 0.16, 0.34);
    const ry = ys + rise * 0.72;
    if (ry + rr < CORNICE_BOT - 0.15) {
      for (const p of piers) {
        if (p.end) continue;
        for (const s of [-1, 1]) {
          const x = s * (hw + 0.03);
          b.lathe(M.gold, [{ y: -0.035, r: rr }, { y: 0.035, r: rr }, { y: 0.035, r: rr * 0.62 }], {
            segments: 8, smooth: false, phase: Math.PI / 8, at: [x, ry, p.z], rot: [0, 0, -s * Math.PI / 2],
          });
          b.lathe(M.goldGlow, [{ y: 0, r: rr * 0.5 }, { y: 0.06, r: rr * 0.5 }, { y: 0.07, r: 0.01 }], {
            segments: 4, smooth: false, at: [x, ry, p.z], rot: [0, 0, -s * Math.PI / 2],
          });
        }
      }
    }
    // the soffits (through the full width) and the keystones
    for (const bay of bays) {
      const { pts, zc, cy } = archCurve(bay.zL, bay.zR, ys, rise, nArc);
      let arc = 0;
      for (let k = 0; k < pts.length - 1; k++) {
        const [za, ya] = pts[k];
        const [zb, yb] = pts[k + 1];
        const len = Math.hypot(zb - za, yb - ya);
        const nIn = unit(0, -((ya + yb) / 2 - cy), -((za + zb) / 2 - zc));
        face(b, M.marble, [[-hw, ya, za], [hw, ya, za], [hw, yb, zb], [-hw, yb, zb]], nIn,
          [[-hw / Um, arc / Vm], [hw / Um, arc / Vm], [hw / Um, (arc + len) / Vm], [-hw / Um, (arc + len) / Vm]], T.soffit);
        arc += len;
      }
      const crownY = ys + rise;
      b.box(M.gold, [W + 0.16, 0.4, 0.26], { at: [0, crownY + 0.1, zc], faces: { ny: { color: T.goldDeep } } });
    }
    // a humped deck: a frieze from the spandrels' straight top up under the rising cornice
    if (hump) {
      const nF = Math.max(4, Math.round((2 * zEnd) / 1.2));
      for (const s of [-1, 1]) {
        const uvS = (p) => [(s > 0 ? -p[2] : p[2]) / Us, p[1] / Vs];
        for (let k = 0; k < nF; k++) {
          const za = -zEnd + (2 * zEnd * k) / nF;
          const zb = -zEnd + (2 * zEnd * (k + 1)) / nF;
          const ya = yAt(za) + yTop + 0.01;
          const yb = yAt(zb) + yTop + 0.01;
          if (ya - yTop < 0.004 && yb - yTop < 0.004) continue;
          face(b, M.smooth, [[s * hw, yTop, za], [s * hw, yTop, zb], [s * hw, yb, zb], [s * hw, ya, za]], [s, 0, 0], uvS);
        }
      }
    }
    // the abutments' outer faces (against the banks: closed where a rim does not hide them)
    for (const sz of [-1, 1]) {
      face(b, M.smooth, [[-hw, ys, sz * zEnd], [hw, ys, sz * zEnd], [hw, yTop, sz * zEnd], [-hw, yTop, sz * zEnd]], [0, 0, sz],
        (p) => [p[0] / Us, p[1] / Vs]);
    }
    // the piers below the springing line
    for (const p of piers) pendant(b, M, p, ys, -P);
  } else if (Lv > 0 && P >= 1.5) {
    // a shallow viaduct: a beam under the deck (following a hump) and short gold-tipped drops
    // (`piers` < 1.5 — a footbridge over a canal, its deck at the banks — keeps the slab alone)
    const yB = Math.max(DENTIL_BOT - 0.4, -Math.max(0.9, P * 0.45));
    const nBm = hump ? Math.max(4, Math.round((2 * zEnd) / 1.2)) : 1;
    for (let k = 0; k < nBm; k++) {
      const za = -zEnd + (2 * zEnd * k) / nBm;
      const zb = -zEnd + (2 * zEnd * (k + 1)) / nBm;
      const yA = yAt(za), yBb = yAt(zb);
      const sl = Math.atan2(yBb - yA, zb - za);
      b.box(M.marble, [W, CORNICE_BOT - yB, Math.hypot(zb - za, yBb - yA) + (nBm > 1 ? 0.02 : 0)], {
        at: [0, (yA + yBb) / 2 + (CORNICE_BOT + yB) / 2, (za + zb) / 2], rot: [-sl, 0, 0],
        faces: { py: false, ny: { color: T.under }, pz: k === nBm - 1, nz: k === 0 },
      });
    }
    const n = Math.max(2, Math.round(Lv / 3) + 1);
    for (let k = 0; k < n; k++) {
      const z = -zEnd + 0.6 + ((2 * zEnd - 1.2) * k) / (n - 1);
      const yz = yAt(z);
      const yb0 = yz + yB;
      const tip = Math.min(yb0 - 0.3, yz - Math.max(P, 0.8));
      b.lathe(M.gold, [{ y: yb0 - 0.12, r: 0.34 }, { y: yb0 + 0.02, r: 0.34 }], { segments: 8, smooth: false, capTop: true, at: [0, 0, z], phase: Math.PI / 8 });
      b.lathe(M.smooth, [{ y: tip + 0.3, r: 0.08 }, { y: (tip + yb0) / 2, r: 0.22 }, { y: yb0 - 0.12, r: 0.26 }], { segments: 8, smooth: false, at: [0, 0, z], phase: Math.PI / 8 });
      b.lathe(M.gold, [{ y: tip, r: 0.01 }, { y: tip + 0.3, r: 0.08 }], { segments: 8, smooth: false, at: [0, 0, z], phase: Math.PI / 8 });
    }
  }

  // ---------------------------------------------------------------------------------------------
  // The balustrades, their posts and the lamps
  // ---------------------------------------------------------------------------------------------
  const halfL = Lv / 2;
  /** @type {{ z: number, newel: boolean, pier: boolean }[]} the posts' stations along the span */
  const stations = [];
  if (Lv > 0.8) {
    const base = [-halfL + 0.2];
    for (const p of piers) if (!p.end) base.push(p.z);
    base.push(halfL - 0.2);
    for (let i = 0; i < base.length; i++) {
      stations.push({ z: base[i], newel: i === 0 || i === base.length - 1, pier: i > 0 && i < base.length - 1 });
      if (i === base.length - 1) break;
      const gap = base[i + 1] - base[i];
      const m = Math.max(1, Math.round(gap / 2.2));
      for (let j = 1; j < m; j++) stations.push({ z: base[i] + (gap * j) / m, newel: false, pier: false });
    }
  }
  // the lamps: on the newels and on the stations nearest every ≈ 12 u between them (none on a
  // footbridge shorter than 6)
  const lampAt = new Set();
  if (stations.length && Lv >= 6) {
    lampAt.add(0);
    lampAt.add(stations.length - 1);
    const nL = Math.max(0, Math.round(Lv / 12) - 1);
    for (let j = 0; j < nL; j++) {
      const zt = -halfL + (Lv * (j + 1)) / (nL + 1);
      let best = -1;
      let bd = Infinity;
      stations.forEach((st, i) => { const d = Math.abs(st.z - zt); if (d < bd && !st.newel) { bd = d; best = i; } });
      if (best >= 0) lampAt.add(best);
    }
  }
  /** @type {{ z: number, y: number }[]} */
  const lamps = [];
  const PW = 0.3; // post width
  const NW = 0.42; // newel width
  const RAIL_Y = 0.88;
  const POST_Y = 0.98;
  const PLINTH_Y = 0.15;
  for (const s of [-1, 1]) {
    const xb = s * (hw - 0.03);
    // the plinth, whole between the newels (segmented along a hump)
    if (stations.length) {
      const za = stations[0].z;
      const zb = stations[stations.length - 1].z;
      const n = hump ? Math.max(2, Math.round((zb - za) / 1.5)) : 1;
      for (let i = 0; i < n; i++) {
        const z0p = za + ((zb - za) * i) / n;
        const z1p = za + ((zb - za) * (i + 1)) / n;
        const y0p = yAt(z0p), y1p = yAt(z1p);
        const sl = Math.atan2(y1p - y0p, z1p - z0p);
        b.box(M.smooth, [0.34, PLINTH_Y, Math.hypot(z1p - z0p, y1p - y0p) + (n > 1 ? 0.02 : 0)], {
          at: [xb, (y0p + y1p) / 2 + LIFT + PLINTH_Y / 2, (z0p + z1p) / 2], rot: [-sl, 0, 0], faces: { ny: false },
        });
      }
    }
    for (let i = 0; i < stations.length; i++) {
      const st = stations[i];
      const yz = yAt(st.z) + LIFT;
      const w = st.newel ? NW : PW;
      const top = st.newel ? 1.12 : POST_Y;
      b.box(M.smooth, [w, top - PLINTH_Y, w], { at: [xb, yz + (PLINTH_Y + top) / 2, st.z], faces: { ny: false } });
      // the post's cap: gold (the marble cap's own box)
      goldBar(b, M.gold, [w + 0.08, 0.07, w + 0.08], { at: [xb, yz + top + 0.035, st.z], faces: { ny: { color: T.goldDeep } } });
      const capTop = yz + top + 0.07;
      if (lampAt.has(i)) {
        const yb = lampPost(b, M, xb, capTop, st.z);
        lamps.push({ z: st.z, y: yb });
      } else {
        // a gilt diamond finial
        const r = st.newel ? 0.13 : 0.1;
        b.lathe(M.gold, [{ y: capTop, r: 0.02 }, { y: capTop + 0.09, r }, { y: capTop + 0.26 + r * 0.4, r: 0.01 }], { segments: 4, smooth: false, at: [xb, 0, st.z], phase: Math.PI / 4 });
      }
      if (i === stations.length - 1 || opts.rails === false) continue;
      // balusters and the rail to the next post
      const nx = stations[i + 1];
      const za = st.z + w / 2;
      const zb = nx.z - (nx.newel ? NW : PW) / 2;
      const gap = zb - za;
      if (gap < 0.12) continue;
      const nBal = Math.max(1, Math.floor(gap / 0.3));
      for (let j = 0; j < nBal; j++) {
        const z = za + (gap * (j + 0.5)) / nBal;
        const y0b = yAt(z) + LIFT + PLINTH_Y;
        b.lathe(M.smooth, [
          { y: y0b, r: 0.085 }, { y: y0b + 0.1, r: 0.05 }, { y: y0b + 0.33, r: 0.105 }, { y: y0b + 0.6, r: 0.045 }, { y: RAIL_Y - PLINTH_Y + y0b, r: 0.075 },
        ], { segments: 4, smooth: false, at: [xb, 0, z], phase: Math.PI / 4 });
      }
      const ya = yAt(za), ybb = yAt(zb);
      const sl = Math.atan2(ybb - ya, zb - za);
      // the rail: polished sides, its top a gold strip (its rims across it: a rounded handrail)
      const rl = Math.hypot(zb - za, ybb - ya);
      const rc = [xb, (ya + ybb) / 2 + LIFT + (RAIL_Y + POST_Y) / 2, (za + zb) / 2];
      b.box(M.smooth, [0.26, POST_Y - RAIL_Y, rl], {
        at: rc, rot: [-sl, 0, 0],
        faces: { pz: false, nz: false, py: false, ny: { color: T.under } },
      });
      const rt = (POST_Y - RAIL_Y) / 2;
      b.push(rc, [-sl, 0, 0]);
      goldStrip(b, M.gold, [-0.13, rt, -rl / 2], [-0.13, rt, rl / 2], [0.13, rt, rl / 2], [0.13, rt, -rl / 2], [0, 1, 0]);
      b.pop();
    }
  }
  // a gold diamond inlaid over every pier (and at the newels)
  for (const st of stations) {
    if (!st.pier && !st.newel) continue;
    b.box(M.gold, [0.4, 0.012, 0.4], { at: [0, yAt(st.z) + LIFT + 0.005, st.z], rot: [0, Math.PI / 4, 0], faces: { ny: false } });
  }

  // ---------------------------------------------------------------------------------------------
  // Placement, the walk model, lights
  // ---------------------------------------------------------------------------------------------
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const group = f.finish(b, 'viaduct', cx, y, cz, yaw);
  // walkable deck rects (stepped along the arch) + rail colliders (also with `rails: false`) —
  // buildBridge's, verbatim
  const walkRects = [];
  const colliders = [];
  const nW = arch > 0.02 ? Math.max(2, Math.round(L / 0.5)) : 1;
  for (let i = 0; i < nW; i++) {
    const t0 = i / nW;
    const t1 = (i + 1) / nW;
    const ext0 = i === 0 ? -0.25 : 0;
    const ext1 = i === nW - 1 ? 0.25 : 0;
    // (`ground`: marble underfoot — Player._groundKind's footsteps; the rect itself is the bridge's)
    for (const r of f.localRects(group, -hwid + 0.1, hwid - 0.1, zOf(t0) + ext0, zOf(t1) + ext1, 0.5)) walkRects.push({ ...r, y: y + deckY((t0 + t1) / 2), ground: 'stone' });
  }
  const nC = Math.max(1, Math.round(L / 1));
  for (let i = 0; i < nC; i++) {
    const za = zOf(i / nC);
    const zb = zOf((i + 1) / nC);
    for (const s of [-1, 1]) colliders.push(...f.boxColliders(group, s * (hwid + 0.02) - 0.12, s * (hwid + 0.02) + 0.12, za, zb));
  }
  // at most two lamp lights per viaduct: the inner lamp stations nearest a third and two thirds of
  // the span (both ends on a short viaduct), centred over the deck between the pair; none under 10 u
  // long (its lamps glow; the islands' lamps light its ends — the light pool is shared)
  /** @type {PropResult['lights']} */
  const lights = [];
  if (lamps.length && Lv >= 10) {
    const uniq = [...new Map(lamps.map((l) => [l.z.toFixed(3), l])).values()].sort((p, q) => p.z - q.z);
    const inner = uniq.filter((l) => Math.abs(l.z) < halfL - 0.5);
    /** @type {{ z: number, y: number }[]} */
    let pick = [];
    if (inner.length <= 2) pick = inner.length ? inner : [uniq[0], uniq[uniq.length - 1]];
    else {
      const near = (zt) => inner.reduce((p, q) => (Math.abs(q.z - zt) < Math.abs(p.z - zt) ? q : p));
      pick = [near(-Lv / 6), near(Lv / 6)];
    }
    for (const l of [...new Set(pick)].slice(0, 2)) {
      lights.push({ position: f.world(group, new THREE.Vector3(0, l.y, l.z)), color: '#ffe0a0', intensity: 9, distance: 11, flicker: 0.03, nightOnly: true });
    }
  }
  const emissives = [];
  if (lamps.length || arcade) emissives.push(glow(M.goldGlow, 'gold'));
  if (arcade) emissives.push(glow(M.glass, 'glass'));
  const res = f.result(group, { colliders, lights, emissives });
  res.walkRects = walkRects;
  return res;
}

/**
 * A pier below the springing line `ys`, hanging to `tipY`: the impost and its gold fillet, the
 * ashlar shaft with blue lancets on its faces, a gold band, the funnel narrowing to a square, the
 * gold collar and the octagonal inverted spire (a gold ring, a gold tip).
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {{ z: number, t: number, w: number, end: boolean }} p
 * @param {number} ys @param {number} tipY
 */
function pendant(b, M, p, ys, tipY) {
  const { z, t, w } = p;
  const [Um, Vm] = b.units(M.marble);
  // the impost (polished, standing out) over a thin gold fillet
  b.box(M.smooth, [w + 0.16, 0.16, t + 0.16], { at: [0, ys - 0.08, z], faces: { py: { color: T.lit }, ny: { color: T.under } } });
  goldBar(b, M.gold, [w + 0.1, 0.05, t + 0.1], { at: [0, ys - 0.185, z], faces: { py: false, ny: { color: T.goldDeep } } });
  const yS0 = ys - 0.21;
  const below = Math.max(1.2, yS0 - tipY);
  const shaftH = clamp(0.2 * below, 0.45, 2.4);
  const funnelH = clamp(0.12 * below, 0.3, 1.5);
  const yS1 = yS0 - shaftH;
  // the shaft
  block(b, M.marble, -w / 2, w / 2, yS1, yS0, z - t / 2, z + t / 2, { top: false });
  // glowing lancets on its faces: one on each side face, two on each face along the span
  if (shaftH > 0.6) {
    const ly0 = yS1 + shaftH * 0.12;
    const ly1 = yS0 - shaftH * 0.1;
    const lw = Math.min(0.32, t * 0.28);
    for (const s of [-1, 1]) {
      lancet(b, M.glass, 'x', s * (w / 2 + 0.012), s, z, lw, ly0, ly1);
      for (const cxl of [-w / 4, w / 4]) lancet(b, M.glass, 'z', z + s * (t / 2 + 0.012), s, cxl, lw, ly0, ly1);
    }
  }
  // a gold band, then the funnel to a square of side q
  goldBar(b, M.gold, [w + 0.08, 0.12, t + 0.08], { at: [0, yS1, z], faces: { ny: { color: T.goldDeep } } });
  const q = Math.min(t, w) * 0.72;
  const yT = yS1 - 0.06;
  const yB = yT - funnelH;
  const hx = w / 2, hz = t / 2, hq = q / 2;
  const nX = unit(funnelH, -(hx - hq), 0);
  const nZ = unit(0, -(hz - hq), funnelH);
  const uvX = (pt) => [(pt[2] - z) / Um, pt[1] / Vm];
  const uvZ = (pt) => [pt[0] / Um, pt[1] / Vm];
  face(b, M.marble, [[hx, yT, z - hz], [hx, yT, z + hz], [hq, yB, z + hq], [hq, yB, z - hq]], nX, uvX);
  face(b, M.marble, [[-hx, yT, z - hz], [-hx, yT, z + hz], [-hq, yB, z + hq], [-hq, yB, z - hq]], [-nX[0], nX[1], 0], uvX);
  face(b, M.marble, [[-hx, yT, z + hz], [hx, yT, z + hz], [hq, yB, z + hq], [-hq, yB, z + hq]], nZ, uvZ);
  face(b, M.marble, [[-hx, yT, z - hz], [hx, yT, z - hz], [hq, yB, z - hq], [-hq, yB, z - hq]], [0, nZ[1], -nZ[2]], uvZ);
  // the gold collar round the square's foot (round gold: smooth-shaded)
  const ph = Math.PI / 8;
  const rc = q * 0.8;
  b.lathe(M.gold, [{ y: yB - 0.16, r: rc }, { y: yB + 0.03, r: rc }], { segments: 8, capTop: true, at: [0, 0, z], phase: ph });
  // the inverted spire: a slight swell, then a long taper, a gold ring, a gold tip
  const top = yB - 0.16;
  const Ls = Math.max(0.4, top - tipY);
  const yOf = (s) => top - s * Ls;
  const prof = [[0.84, 0.1], [0.64, 0.27], [0.4, 0.47], [0.15, 0.62], [0, 0.58]];
  b.lathe(M.smooth, prof.map(([s, r]) => ({ y: yOf(s), r: q * r })), { segments: 8, smooth: false, at: [0, 0, z], phase: ph });
  const sR = 0.5;
  const rR = q * lerp(0.47, 0.27, (sR - 0.4) / 0.24) + 0.04;
  // (a ring of glowing gold: the pendants' magic, a rhythm of lights under the deck at night)
  b.lathe(M.goldGlow, [{ y: yOf(sR) - 0.07, r: rR }, { y: yOf(sR) + 0.07, r: rR }], { segments: 8, smooth: false, capTop: true, capBottom: true, at: [0, 0, z], phase: ph });
  // (the gold tip: round gold, smooth-shaded)
  b.lathe(M.gold, [{ y: tipY, r: 0.008 }, { y: yOf(0.84), r: q * 0.1 }], { segments: 8, at: [0, 0, z], phase: ph });
}
