import * as THREE from 'three';
import { clamp } from '../../utils/math.js';
import { skyMaterials, glow } from './materials.js';
import { GOLD_GLOW_V, goldBar, goldPath } from './GoldTrim.js';
import { TINT, quadFacing, triFacing, starGlyph, goldRing } from './Gothic.js';
import { goldFinial, groundAO } from './Decor.js';

/**
 * @import { PropFactory, PropResult } from '../Props.js'
 * @import { MeshBuilder } from '../props/MeshBuilder.js'
 * @import { SkyMaterials } from './materials.js'
 * @import { RNG } from '../../utils/math.js'
 */

/**
 * Street.js — the sky city's street furniture (docs/contracts/SKY_CITY.md §15): the `gilded` styles
 * of two catalog types, built from the kit's own materials so that they read as the city's —
 * white marble, polished amber gold, the glowing gold of its glyphs — and fold into its batches (no
 * texture or program of their own; one material, the lanterns' glass):
 *  - **the gilded lamppost** (`lamppost` `opts.style: 'gilded'`): a stepped marble plinth with a gold
 *    course, a slender white column ringed in gold at its foot, waist and neck, a gold cup, and a
 *    lantern of the cathedral's portal lamps' shape on top — lit glass panes (`lampGlass`: a clone of
 *    `goldGlow` in the light's warm white, at the iron lamppost's glass's night level, so it blooms as
 *    a lamp rather than reading as gold) in a cage of four gold bars with a gold mullion down each
 *    face, under a gold pyramid and a gold finial (§15.4). One steady warm-white light at the lantern
 *    (the city's lamps' colour), at night only, as the iron lamppost's one light: the point-light
 *    count is the same.
 *  - **the gilded signpost** (`signpost` `opts.style: 'gilded'`): a square marble post on a plinth, a
 *    gold capital under the city's emblem — the compass star (`starGlyph`, glowing gold) in a gold
 *    ring — and a gold finial; `boards` arrow plaques (1–3), alternately pointing right and left: a
 *    polished marble slab whose faces carry a royal-blue enamel field (the polished marble tinted to
 *    the banners' blue) framed in gold, with a line of the city's glowing gold glyphs (the obelisks'
 *    script), held to the post by a gold strap. The signpost's text and interaction are the catalog
 *    type's: only the look changes.
 * Both keep the iron lamppost's and the wooden signpost's colliders (circles r 0.26 / 0.22), so the
 * level checks and the walk grid are unchanged. Fronts face local +Z (the camera); `opts.rotation`
 * turns them (ObjectBuilder passes it).
 */

/** The banners' royal blue (sky.js `BANNER[5]`, #2e4b9c) over the polished marble's own white, linear: the enamel's tint. */
const ENAMEL = Object.freeze([0.034, 0.089, 0.44]);
/** The enamel's lower half a touch deeper (a flat field reads as a slab of colour). */
const ENAMEL_LOW = Object.freeze([0.029, 0.076, 0.38]);

/** The lamps' light (the cathedral's portal lamps', ./Cathedral.js): steady, warm white. */
const LAMP_LIGHT = Object.freeze({ color: '#ffd9a0', intensity: 10, distance: 9.5, flicker: 0.04 });

/**
 * The lantern's glass `{ day, night }`: at night the iron lamppost's glass's level (2.4: the panes
 * bloom into a halo, a lamp, not gold metal — `goldGlow`'s 1.45 stays under the bloom's knee); by
 * day a pale warm glass under the sun.
 */
const LAMP_GLOW = Object.freeze({ day: 0.5, night: 2.4 });
/** The glass's emissive colour (linear): the lamps' light's warm white (#ffd9a0). */
const LAMP_EMISSIVE = Object.freeze([1.0, 0.7, 0.36]);
/** @type {WeakMap<object, THREE.MeshLambertMaterial>} */
const LAMP_MATERIALS = new WeakMap();

/**
 * The lanterns' glass: one clone of `goldGlow` per texture library (its textures, the halos' plain
 * program — no program of its own; only the emissive colour differs), shared by every gilded
 * lamppost so their panes batch together. Like the library's own materials it lives as long as the
 * library (never disposed with a level). Register it with `LAMP_GLOW`.
 * @param {PropFactory} f @param {SkyMaterials} M
 */
function lampGlass(f, M) {
  let m = LAMP_MATERIALS.get(f.textures);
  if (!m) {
    m = M.goldGlow.clone();
    m.name = 'luminati:sky-lamp-glass';
    m.emissive = new THREE.Color(LAMP_EMISSIVE[0], LAMP_EMISSIVE[1], LAMP_EMISSIVE[2]);
    m.emissiveIntensity = LAMP_GLOW.day;
    LAMP_MATERIALS.set(f.textures, m);
  }
  return m;
}

// =================================================================================================
// The gilded lamppost
// =================================================================================================

/**
 * A stepped marble plinth on the ground (local 0): a smooth step, a marble die with a gold course
 * under its moulded cap. Returns the cap's top.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {{ w: number, step: number, die: number, cap: number }} o half widths and heights
 */
function plinth(b, M, { w, step, die, cap }) {
  b.box(M.smooth, [2 * w, step, 2 * w], { at: [0, step / 2, 0], faces: { ny: false }, color: TINT.lit });
  const dw = w * 0.74;
  b.box(M.marble, [2 * dw, die, 2 * dw], { at: [0, step + die / 2, 0], faces: { ny: false, py: false } });
  const yc = step + die;
  goldBar(b, M.gold, [2 * dw + 0.02, 0.05, 2 * dw + 0.02], { at: [0, yc - 0.03, 0], faces: { ny: false, py: false } });
  b.box(M.smooth, [2 * dw + 0.1, cap, 2 * dw + 0.1], { at: [0, yc + cap / 2, 0], faces: { ny: false }, color: TINT.lit });
  return yc + cap;
}

/**
 * The gilded lamppost (see the file header). opts: { rotation = 0, height = 2.9 (the lantern's
 * centre), intensity, distance, id }.
 * @param {PropFactory} f
 * @param {number} x @param {number} y @param {number} z
 * @param {Record<string, any>} [opts]
 * @returns {PropResult}
 */
export function buildSkyLamppost(f, x, y, z, opts = {}) {
  const M = skyMaterials(f);
  const rot = opts.rotation ?? 0;
  const Ly = clamp(Number.isFinite(opts.height) ? opts.height : 2.9, 2, 4.5);
  const b = f.builder(groundAO(0.5, 0.72));
  const y0 = plinth(b, M, { w: 0.25, step: 0.16, die: 0.3, cap: 0.07 });
  // the column: a slender white shaft, gently tapering, ringed in gold at its foot, waist and neck
  const yN = Ly - 0.42; // the neck
  b.lathe(M.smooth, [{ y: y0, r: 0.1 }, { y: y0 + 0.25, r: 0.092 }, { y: yN, r: 0.072 }], { segments: 8, smooth: true, color: TINT.lit });
  goldRing(b, M.gold, { y: y0, h: 0.06, r: 0.1, segments: 8, anchor: 'foot' });
  goldRing(b, M.gold, { y: y0 + (yN - y0) * 0.42, h: 0.05, r: 0.085, segments: 8 });
  goldRing(b, M.gold, { y: yN - 0.06, h: 0.06, r: 0.074, segments: 8, anchor: 'top' });
  // the cup and the lantern's base plate
  b.lathe(M.gold, [{ y: yN, r: 0.07 }, { y: yN + 0.1, r: 0.12 }, { y: yN + 0.16, r: 0.17 }], { segments: 8, smooth: true });
  goldBar(b, M.gold, [0.32, 0.05, 0.32], { at: [0, yN + 0.185, 0] });
  // the lantern: lit glass panes in a gold cage under a gold pyramid (the cathedral's portal lamps'
  // shape), a gold mullion down each face (two panes a side, as the iron lantern's)
  const glass = lampGlass(f, M);
  const yb = yN + 0.21; // the core's foot
  const hc = 0.38;
  const yc = yb + hc / 2;
  b.box(glass, [0.22, hc, 0.22], { at: [0, yc, 0], faces: { ny: false, py: false } });
  for (const cx of [-1, 1]) for (const cz of [-1, 1]) goldBar(b, M.gold, [0.05, hc + 0.06, 0.05], { at: [cx * 0.125, yc, cz * 0.125] });
  for (const s of [-1, 1]) {
    goldBar(b, M.gold, [0.024, hc, 0.012], { at: [0, yc, s * 0.114] });
    goldBar(b, M.gold, [0.012, hc, 0.024], { at: [s * 0.114, yc, 0] });
  }
  goldBar(b, M.gold, [0.32, 0.05, 0.32], { at: [0, yb + hc + 0.025, 0] });
  const yp = yb + hc + 0.05;
  b.lathe(M.gold, [{ y: yp, r: 0.23 }, { y: yp + 0.2, r: 0.03 }], { segments: 4, phase: Math.PI / 4, smooth: true, capBottom: true });
  // the finial: a knop and a needle
  b.lathe(M.gold, [{ y: yp + 0.17, r: 0.02 }, { y: yp + 0.22, r: 0.07 }, { y: yp + 0.27, r: 0.02 }], { segments: 6, smooth: true });
  b.lathe(M.gold, [{ y: yp + 0.26, r: 0.035 }, { y: yp + 0.52, r: 0.005 }], { segments: 4, smooth: true });
  const group = f.finish(b, 'lamppost', x, y, z, rot);
  return f.result(group, {
    colliders: [{ type: 'circle', x, z, r: 0.26 }],
    lights: [{
      position: f.world(group, new THREE.Vector3(0, yc, 0)), color: LAMP_LIGHT.color,
      intensity: opts.intensity ?? LAMP_LIGHT.intensity, distance: opts.distance ?? LAMP_LIGHT.distance,
      flicker: LAMP_LIGHT.flicker, nightOnly: true,
    }],
    emissives: [{ material: glass, day: LAMP_GLOW.day, night: LAMP_GLOW.night }],
    emitters: [],
  });
}

// =================================================================================================
// The gilded signpost
// =================================================================================================

/**
 * A line of the city's glowing gold glyphs (the obelisks' script: a few strokes per cell, seeded) on
 * a plaque's face at depth `z` facing `n` (±Z): cells `ch` tall from x0 to x1 round the line yc, a
 * word gap or two.
 * @param {MeshBuilder} b @param {THREE.Material} mat
 * @param {{ x0: number, x1: number, yc: number, z: number, n: number[], ch: number, rng: RNG }} o
 */
function glyphLine(b, mat, { x0, x1, yc, z, n, ch, rng }) {
  const c = ch / 2;
  const cw = ch * 0.6; // a cell's width
  const t = Math.max(0.024, ch * 0.2); // a stroke
  const uv = (/** @type {number[]} */ p) => [p[0] * 2, GOLD_GLOW_V];
  const q = (/** @type {number} */ cx, /** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ v0, /** @type {number} */ v1) =>
    quadFacing(b, mat, [[cx + u0, yc + v0, z], [cx + u1, yc + v0, z], [cx + u1, yc + v1, z], [cx + u0, yc + v1, z]], n, uv);
  const hw = cw / 2;
  let x = x0 + hw;
  let word = 0;
  while (x + hw <= x1) {
    const g = rng.int(0, 5);
    if (g === 0) { q(x, -t / 2, t / 2, -c, c); q(x, -hw, hw, -t / 2, t / 2); }
    else if (g === 1) { q(x, -hw, hw, c - t, c); q(x, -t / 2, t / 2, -c, c - t); q(x, -hw, -hw + t, -c, -c + t); }
    else if (g === 2) { q(x, -hw, hw, -t / 2, t / 2); q(x, -hw, -hw + t, -c, c); q(x, hw - t, hw, -c, c); }
    else if (g === 3) { q(x, -hw, hw, -c, -c + t); q(x, -hw, hw, c - t, c); q(x, -t / 2, t / 2, -c + t, c - t); }
    else if (g === 4) { q(x, -hw, -hw + t, -c, c); q(x, -hw + t, hw, c - t, c); q(x, -hw + t, hw * 0.4, -t / 2, t / 2); }
    else { q(x, -t / 2, t / 2, -c, c * 0.2); q(x, -hw, hw, c * 0.45, c * 0.45 + t); }
    x += cw + ch * 0.3;
    // (a word ends after three or four glyphs)
    if (++word >= 3 && rng.chance(0.5)) {
      word = 0;
      x += ch * 0.55;
    }
  }
}

/**
 * One arrow plaque in the post's plane, its root at x0 (the post's side) pointing `dir` (±1 along
 * local X), centred on height `yc`: the marble slab (faces, edges), on each face the blue enamel field
 * framed in gold and a line of glowing glyphs, and a gold strap at its root.
 * @param {MeshBuilder} b @param {SkyMaterials} M
 * @param {{ x0: number, dir: number, yc: number, w: number, h: number, t: number, tip: number, rng: RNG }} o
 */
function plaque(b, M, { x0, dir, yc, w, h, t, tip, rng }) {
  const X = (/** @type {number} */ u) => x0 + dir * u; // u: 0 at the root, w at the shoulder, w + tip at the point
  // the outline in the plane (u, v), round the slab: root bottom, shoulder bottom, point, shoulder top, root top
  const outline = [[0, -h / 2], [w, -h / 2], [w + tip, 0], [w, h / 2], [0, h / 2]];
  // the field: the outline inset by `inset` all round (the point's edges u + kt·|v| = w + tip moved in)
  const inset = 0.055;
  const kt = tip / (h / 2); // the point's run per rise
  const fh = h / 2 - inset;
  const fieldTip = w + tip - inset * Math.hypot(1, kt);
  const fw = fieldTip - kt * fh; // the field's shoulder (u)
  const field = [[inset, -fh], [fw, -fh], [fieldTip, 0], [fw, fh], [inset, fh]];
  const uvM = (/** @type {number[]} */ p) => [p[0] * 0.5, p[1] * 0.5];
  for (const s of [1, -1]) {
    const n = [0, 0, s];
    const zf = s * t / 2;
    const P = (/** @type {number[]} */ q, /** @type {number} */ dz = 0) => [X(q[0]), yc + q[1], zf + s * dz];
    // the slab's face (white marble): the rectangle and the point
    quadFacing(b, M.smooth, [P(outline[0]), P(outline[1]), P(outline[3]), P(outline[4])], n, uvM, TINT.lit);
    triFacing(b, M.smooth, P(outline[1]), P(outline[2]), P(outline[3]), n, uvM, TINT.lit);
    // the enamel field, a hair proud: the lower half a touch deeper
    const dz = 0.004;
    quadFacing(b, M.smooth, [P(field[0], dz), P(field[1], dz), P([fw, 0], dz), P([inset, 0], dz)], n, uvM, [...ENAMEL_LOW]);
    quadFacing(b, M.smooth, [P([inset, 0], dz), P([fw, 0], dz), P(field[3], dz), P(field[4], dz)], n, uvM, [...ENAMEL]);
    triFacing(b, M.smooth, P(field[1], dz), P(field[2], dz), P([fw, 0], dz), n, uvM, [...ENAMEL_LOW]);
    triFacing(b, M.smooth, P([fw, 0], dz), P(field[2], dz), P(field[3], dz), n, uvM, [...ENAMEL]);
    // the gold frame round the field (outward of it, so the field keeps its size), a hair prouder; the
    // path runs so that "outward" (n × travel) leaves the field: clockwise seen from n
    const ring = s * dir > 0 ? [...field].reverse() : field;
    goldPath(b, M.gold, ring.map((q) => P(q, 0.007)), { w: 0.035, n, closed: true });
    // a line of glyphs across the field's rectangle
    glyphLine(b, M.goldGlow, { x0: Math.min(X(inset + 0.07), X(fw - 0.07)), x1: Math.max(X(inset + 0.07), X(fw - 0.07)), yc, z: zf + s * 0.008, n, ch: Math.min(0.12, h * 0.34), rng });
  }
  // the slab's edges (white marble)
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], c = outline[(i + 1) % outline.length];
    const ax = X(a[0]), cx = X(c[0]);
    const ex = cx - ax, ey = c[1] - a[1];
    const len = Math.hypot(ex, ey) || 1;
    const n = [ey / len, -ex / len, 0];
    // (outward: away from the slab's centre)
    const mx = (ax + cx) / 2 - X(w / 2), my = (a[1] + c[1]) / 2;
    if (n[0] * mx + n[1] * my < 0) { n[0] = -n[0]; n[1] = -n[1]; }
    quadFacing(b, M.smooth, [[ax, yc + a[1], -t / 2], [cx, yc + c[1], -t / 2], [cx, yc + c[1], t / 2], [ax, yc + a[1], t / 2]], n, (p) => [p[0] + p[2], p[1]], TINT.lit);
  }
  // the gold strap holding it to the post
  goldBar(b, M.gold, [0.06, h + 0.06, t + 0.04], { at: [X(0.005), yc, 0] });
}

/**
 * The gilded signpost (see the file header). opts: { rotation = 0, boards = 2 (1–3), seed, id }.
 * @param {PropFactory} f
 * @param {number} x @param {number} y @param {number} z
 * @param {Record<string, any>} [opts]
 * @returns {PropResult}
 */
export function buildSkySignpost(f, x, y, z, opts = {}) {
  const M = skyMaterials(f);
  const rng = f.rng('skySignpost', x, z, opts.seed);
  const b = f.builder(groundAO(0.45, 0.72));
  const y0 = plinth(b, M, { w: 0.22, step: 0.12, die: 0.22, cap: 0.06 });
  // the post: a square marble shaft (a 4-segment lathe turned to put a face toward +Z), half width
  // 0.075 tapering to 0.065, a gold band above the plinth
  const Hp = 2.3; // the capital's foot
  const Q = Math.SQRT2;
  b.lathe(M.smooth, [{ y: y0, r: 0.075 * Q }, { y: Hp, r: 0.065 * Q }], { segments: 4, phase: Math.PI / 4, smooth: false, color: TINT.lit });
  goldBar(b, M.gold, [0.185, 0.06, 0.185], { at: [0, y0 + 0.12, 0] });
  // the capital: a gold block and a marble cap
  goldBar(b, M.gold, [0.2, 0.07, 0.2], { at: [0, Hp + 0.035, 0] });
  b.box(M.smooth, [0.24, 0.06, 0.24], { at: [0, Hp + 0.1, 0], faces: { ny: false }, color: TINT.lit });
  // the city's emblem: the compass star in a gold ring on a short gold stem, a gold finial above it
  const yT = Hp + 0.13;
  const R = 0.19; // the ring's inner radius
  const yS = yT + 0.06 + R + 0.035; // the star's centre
  b.tube(M.gold, [0, yT, 0], [0, yS - R, 0], 0.03, 0.025, { segments: 6 });
  starGlyph(b, M.goldGlow, 0, yS, 0, R * 0.86, 0);
  // (each ring clockwise seen from its face, so the band lies outward of radius R)
  const ringPts = (/** @type {number} */ s) => Array.from({ length: 16 }, (_, k) => {
    const a = -(k / 16) * Math.PI * 2 * s;
    return [Math.cos(a) * R, yS + Math.sin(a) * R, s * 0.012];
  });
  goldPath(b, M.gold, ringPts(1), { w: 0.035, n: [0, 0, 1], closed: true, edge: 0.024 });
  goldPath(b, M.gold, ringPts(-1), { w: 0.035, n: [0, 0, -1], closed: true });
  goldFinial(b, M, 0, yS + R + 0.035, 0, 0.75);
  // the boards: arrow plaques down the post, alternately pointing right and left
  const nb = clamp(Math.round(Number.isFinite(opts.boards) ? opts.boards : 2), 1, 3);
  for (let i = 0; i < nb; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    plaque(b, M, { x0: dir * 0.07, dir, yc: Hp - 0.36 - i * 0.5, w: 1.02, h: 0.36, t: 0.06, tip: 0.2, rng });
  }
  const group = f.finish(b, 'signpost', x, y, z, opts.rotation ?? 0);
  return f.result(group, {
    colliders: [{ type: 'circle', x, z, r: 0.22 }],
    interact: { position: new THREE.Vector3(x, y, z), radius: 1.2, id: opts.id ?? 'signpost' },
    emissives: [glow(M.goldGlow, 'gold')],
  });
}
