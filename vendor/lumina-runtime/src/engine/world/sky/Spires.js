import { optNum, SPIRE_KINDS } from '../../level/ObjectCatalog.js';
import { skyMaterials, glow } from './materials.js';
import {
  TAU, TINT, FOOT_CUTS, skyAO, facePhase, quadFacing, archPoints, archRise, archOffset, archWall, lancet, pinnacle,
  needleSpire, buttress, goldRing, starGlyph,
} from './Gothic.js';
import { goldBar, goldPath, GOLD_EDGE } from './GoldTrim.js';

/**
 * @import { PropFactory, PropResult } from '../Props.js'
 * @import { MeshBuilder } from '../props/MeshBuilder.js'
 * @import { RNG } from '../../utils/math.js'
 * @import { GothicMaterials } from './Gothic.js'
 */

/**
 * Spires.js — Aurelis's slender towers (docs/contracts/SKY_CITY.md §4.2, §6.4, §6.5; owner: package D),
 * white marble drawn with gold lines. Four kinds (`opts.kind`), each with its **apex at local
 * (0, `height`, 0) exactly** (halos and beams are placed on it), its front toward local +Z:
 *  - `spire`: a round slender tower on a narrow stepped plinth (`radius` × 1.15) — three rows of
 *    lancets, gold string courses, a corbelled balcony ring with a gold rail at 0.36 × the height, a
 *    slimmer lantern stage of tall lancets, four little pinnacles with gilded needles and, from 0.45
 *    × the height, an octagonal needle spire with four gold bands (the gilded tip's collar in the
 *    glowing gold, a ring of light at night), crockets, gablets, a gilded tip and a starred finial (a long needle tapers almost
 *    straight, like a lance): at a radius of 0.6–0.8 and a height of 18–40 it reads as a needle;
 *  - `belltower`: a square gothic tower — angle buttresses, a tall lancet front and back, an open
 *    belfry of pointed arches with a golden bell hanging inside, a parapet with corner pinnacles and an
 *    octagonal spire (four bands of the glowing gold, a gilded tip);
 *  - `observatory`: a round tower with lancets, a gallery with a gold rail, a drum of arched windows
 *    between gold pilasters and a gold dome with white ribs whose **oculus** — a glowing gold ring at
 *    the apex — opens on a lit lens (the armillary halos are separate `halo` objects);
 *  - `obelisk`: a tall tapered marble obelisk on stepped plinths, glowing gold runes inscribed down its
 *    four faces, gold piping up its arrises, a gold band and a gold pyramidion.
 * The gilding pass (SKY_CITY.md §2, §14): the lancets outlined `LANCET_GOLD` (0.1 u; the bell tower's
 * the cathedral towers' `GOLD_EDGE.outline`, its belfry arches `GOLD_EDGE.min` under the eaves), the
 * bell tower's courses' lips 0.12, its parapet's line `GOLD_EDGE.line` and its plinth's 0.1, the rings
 * (`goldRing`) 1.6 × as tall, the observatory's pilasters `GOLD_EDGE.min`, the needles' arrises lined
 * in pale gold where their facets hold it (Gothic.js `NEEDLE_RIB`: the bell tower's, a stout spire's);
 * the obelisk as it was.
 * `radius` is the shaft's (the plinth is wider); one builder, the kit's shared materials (they merge
 * into the level's batches); the collider at the foot is `spireFootprint(opts)` (pure, Node-safe: a
 * circle for the round kinds, a box turned with the spire for the square ones). No light descriptors
 * (glow is emissive: the glass and the glowing gold).
 */

/**
 * @typedef {object} SpireOptions
 * @property {string} [kind] 'spire' | 'belltower' | 'observatory' | 'obelisk'
 * @property {number} [height] the apex above the ground (16, 4–60)
 * @property {number} [radius] the shaft's radius (1.6, 0.6–4)
 * @property {number} [rotation] yaw (radians)
 * @property {number} [seed]
 * @property {string} [id]
 */

/**
 * @param {PropFactory} f
 * @param {number} x
 * @param {number} y ground height
 * @param {number} z
 * @param {SpireOptions} [opts]
 * @returns {PropResult}
 */
export function buildSpire(f, x, y, z, opts = {}) {
  const kind = spireKind(opts);
  const H = optNum(opts.height, 16, 4, 60);
  const R = optNum(opts.radius, 1.6, 0.6, 4);
  const rotation = optNum(opts.rotation, 0, -1e6, 1e6);
  const M = skyMaterials(f);
  const rng = f.rng('spire', x, z, opts.seed);
  const b = f.builder(skyAO(0.62, 1.5));
  switch (kind) {
    case 'belltower': belltower(b, M, H, R); break;
    case 'observatory': observatory(b, M, H, R); break;
    case 'obelisk': obelisk(b, M, H, R, rng); break;
    default: slender(b, M, H, R);
  }
  const group = f.finish(b, `spire:${kind}`, x, y, z, rotation);
  const foot = spireFootprint(opts);
  return f.result(group, {
    // (the square kinds' plinths as boxes that follow the turn, the round ones a circle)
    colliders: foot.shape === 'box'
      ? f.boxColliders(group, -foot.r, foot.r, -foot.r, foot.r)
      : [{ type: 'circle', x, z, r: foot.r }],
    emissives: [glow(M.glass, 'glass'), glow(M.goldGlow, 'gold')],
  });
}

/** A spire's kind from its options (untrusted data: the spire otherwise). @param {SpireOptions} opts */
function spireKind(opts) {
  return SPIRE_KINDS.includes(/** @type {string} */ (opts.kind)) ? /** @type {string} */ (opts.kind) : 'spire';
}

/**
 * A spire's collider at its point (pure and Node-safe, for the level tools' walk model): the round
 * kinds a circle of radius `r` (their plinth), the square ones (the bell tower, the obelisk) a box
 * of half-width `r` in the spire's frame (turned by its rotation).
 * @param {SpireOptions} [opts]
 * @returns {{ shape: 'circle'|'box', r: number }}
 */
export function spireFootprint(opts = {}) {
  const R = optNum(opts.radius, 1.6, 0.6, 4);
  switch (spireKind(opts)) {
    case 'belltower': return { shape: 'box', r: R * 0.9 + 0.47 };
    case 'observatory': return { shape: 'circle', r: R * 1.34 };
    case 'obelisk': return { shape: 'box', r: R * 1.1 + 0.77 };
    default: return { shape: 'circle', r: R * 1.15 };
  }
}

/**
 * A ring of glass lancets round a round (or polygonal) shaft: `n` of them at the angles
 * `a0 + k·TAU/n` (lathe convention; 3π/2 faces +Z), on a surface of radius `r` at the window's
 * middle.
 * @param {MeshBuilder} b @param {GothicMaterials} M
 * @param {{ n: number, a0: number, r: number, y0: number, w: number, h: number, frame?: number,
 *   mullion?: boolean, depth?: number }} o
 */
function lancetRing(b, M, { n, a0, r, y0, w, h, frame = 0.08, mullion = false, depth = 0.1 }) {
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * TAU;
    b.push([Math.cos(a) * r, 0, -Math.sin(a) * r], a + Math.PI / 2);
    lancet(b, M, { x: 0, y0, w, h, ...lancetGold(frame, LANCET_GOLD), mullion, depth });
    b.pop();
  }
}

/**
 * The towers' lancets (the gilding pass): the slender spires' and the observatory's a gold outline
 * `LANCET_GOLD` wide (≥ GOLD_EDGE.min), the bell tower's — a tower with a belfry beside the cathedral's
 * — the cathedral towers' `GOLD_EDGE.outline`.
 */
const LANCET_GOLD = 0.1;

/**
 * A lancet's surround: the gold outline `gold` wide outside the polished stone the old surround
 * `frame` kept inside its 0.05 gold line (at least 0.03 of it).
 * @param {number} frame @param {number} gold
 */
const lancetGold = (frame, gold) => ({ gold, frame: gold + Math.max(0.03, frame - 0.05) });

/**
 * A corbelled balcony ring at height y round a shaft of radius r: corbels, a polished deck, a gold
 * rail on gold balusters.
 * @param {MeshBuilder} b @param {GothicMaterials} M
 * @param {{ y: number, r: number, out: number, posts?: number, segments?: number, phase?: number }} o
 */
function balcony(b, M, { y, r, out, posts = 16, segments = 16, phase = 0 }) {
  const ro = r + out;
  // corbels under the deck
  for (let k = 0; k < posts; k++) {
    const a = phase + ((k + 0.5) / posts) * TAU;
    const rc = r + out * 0.45;
    b.box(M.smooth, [0.16, 0.26, out * 0.9], { at: [Math.cos(a) * rc, y - 0.18, -Math.sin(a) * rc], rot: a + Math.PI / 2, faces: { py: false }, color: TINT.reveal });
  }
  b.lathe(M.smooth, [{ y: y - 0.06, r: r }, { y: y - 0.06, r: ro }, { y: y + 0.1, r: ro }, { y: y + 0.1, r: r * 0.5 }], { segments, phase, smooth: false, color: TINT.lit });
  goldRing(b, M.gold, { y: y + 0.02, h: 0.07, r: ro, proud: 0.015, segments, phase });
  // the rail
  const rr = ro - 0.08;
  for (let k = 0; k < posts; k++) {
    const a = phase + (k / posts) * TAU;
    b.box(M.gold, [0.04, 0.5, 0.04], { at: [Math.cos(a) * rr, y + 0.35, -Math.sin(a) * rr], faces: { ny: false } });
  }
  b.lathe(M.gold, [{ y: y + 0.58, r: rr + 0.03 }, { y: y + 0.64, r: rr + 0.03 }, { y: y + 0.64, r: rr - 0.03 }, { y: y + 0.58, r: rr - 0.03 }], { segments, phase, smooth: false });
  b.lathe(M.gold, [{ y: y + 0.32, r: rr + 0.015 }, { y: y + 0.35, r: rr + 0.015 }], { segments, phase, smooth: false });
}

// ---------------------------------------------------------------------------------------------
// the kinds: each emits into `b` in its local frame (ground y = 0; its foot: `spireFootprint`)
// ---------------------------------------------------------------------------------------------

/**
 * The slender round spire.
 * @param {MeshBuilder} b @param {GothicMaterials} M @param {number} H @param {number} R
 */
function slender(b, M, H, R) {
  const seg = R > 1.2 ? 16 : 12;
  const ph = facePhase(seg);
  // a stepped round plinth with a gold band (narrow: the spire reads as a needle from its foot)
  b.lathe(M.smooth, [{ y: 0, r: R * 1.15 }, { y: 0.28, r: R * 1.15 }], { segments: seg, phase: ph, smooth: false, capTop: true, color: TINT.lit });
  b.lathe(M.smooth, [{ y: 0.28, r: R * 1.06 }, { y: 0.52, r: R * 1.06 }], { segments: seg, phase: ph, smooth: false, capTop: true, color: TINT.lit });
  goldRing(b, M.gold, { y: 0.47, h: 0.05, r: R * 1.06, proud: 0.015, segments: seg, phase: ph });
  // the shaft (round, tapering) to the balcony
  const yB = H * 0.36;
  const rB = R * 0.86;
  const rAt = (yy) => R + (rB - R) * Math.min(1, Math.max(0, (yy - 0.52) / (yB - 0.52)));
  b.lathe(M.marble, [{ y: 0.52, r: R }, { y: 1.4, r: rAt(1.4) }, { y: yB, r: rB }], { segments: seg, phase: ph, smooth: true });
  // gold string courses
  for (const t of [0.36, 0.67]) goldRing(b, M.gold, { y: yB * t, h: 0.11, r: rAt(yB * t), proud: 0.04, segments: seg, phase: ph });
  b.lathe(M.smooth, [{ y: 0.52, r: R + 0.03 }, { y: 0.78, r: R + 0.03 }, { y: 0.78, r: R }], { segments: seg, phase: ph, smooth: false, color: TINT.lit });
  // three rows of lancets: toward the four quarters, the middle row turned 45°
  const w1 = Math.min(0.62, R * 0.36);
  const h1 = Math.min(yB * 0.22, 2.6);
  lancetRing(b, M, { n: 4, a0: 1.5 * Math.PI, r: rAt(yB * 0.2) + 0.02, y0: yB * 0.08 + 0.45, w: w1, h: h1 });
  lancetRing(b, M, { n: 4, a0: 1.5 * Math.PI + Math.PI / 4, r: rAt(yB * 0.5) + 0.02, y0: yB * 0.4 + 0.12, w: w1 * 0.9, h: h1 });
  const h3 = Math.min(h1 * 0.9, yB * 0.24 - 0.35);
  if (h3 > 0.4) lancetRing(b, M, { n: 4, a0: 1.5 * Math.PI, r: rAt(yB * 0.8) + 0.02, y0: yB * 0.7 + 0.12, w: w1 * 0.85, h: h3 });
  // the balcony (a slim ring on a slim spire)
  balcony(b, M, { y: yB, r: rB, out: Math.max(0.22, R * 0.28), posts: seg, segments: seg, phase: ph });
  // the lantern stage: slimmer, tall lancets, a cornice with a gold line; the needle from under half
  // the height
  const rU = R * 0.7;
  const yU = H * 0.45;
  b.lathe(M.smooth, [{ y: yB + 0.1, r: rU }, { y: yU, r: rU * 0.96 }], { segments: 8, phase: facePhase(8), smooth: false, color: TINT.lit });
  const ap = rU * 0.96 * Math.cos(Math.PI / 8) + 0.005;
  if (yU - yB - 0.95 > 0.4) lancetRing(b, M, { n: 4, a0: 1.5 * Math.PI, r: ap, y0: yB + 0.45, w: Math.min(0.55, rU * 0.5), h: yU - yB - 0.95, frame: 0.07 });
  if (yU - yB - 1.3 > 0.4) lancetRing(b, M, { n: 4, a0: 1.5 * Math.PI + Math.PI / 4, r: ap, y0: yB + 0.65, w: Math.min(0.4, rU * 0.36), h: yU - yB - 1.3, frame: 0.06 });
  b.lathe(M.smooth, [{ y: yU - 0.02, r: rU * 0.96 }, { y: yU + 0.14, r: rU * 1.14 }, { y: yU + 0.3, r: rU * 1.14 }, { y: yU + 0.3, r: rU * 0.7 }], { segments: 8, phase: facePhase(8), smooth: false, color: TINT.lit });
  goldRing(b, M.gold, { y: yU + 0.21, h: 0.08, r: rU * 1.14, proud: 0.02, segments: 8, phase: facePhase(8), anchor: 'top' });
  // four little pinnacles round the needle's foot, their needles gilded
  for (let k = 0; k < 4; k++) {
    const a = facePhase(8) + (k / 4) * TAU;
    const pr = rU * 1.0;
    pinnacle(b, M, { x: Math.cos(a) * pr, y: yU + 0.3, z: -Math.sin(a) * pr, w: Math.max(0.2, rU * 0.24), h: Math.min(2.2, (H - yU) * 0.32), crockets: 1 });
  }
  // (a long needle: a straighter, lance-like taper; four gold bands and a gilded tip)
  const L = H - yU - 0.3;
  needleSpire(b, M, {
    y0: yU + 0.3, r: rU * 0.86, top: H, facets: 8, bands: [0.12, 0.3, 0.48, 0.66], crockets: H > 10 ? 4 : 0, gablets: 4, star: true, flare: 0.05, profile: 'needle', curve: Math.min(1.65, Math.max(1.1, 1.65 - (L - 8) * 0.03)),
    gild: Math.min(4, Math.max(1.2, L * 0.13)), bandH: Math.min(0.26, Math.max(0.14, rU * 0.26)), bandMat: M.goldGlow,
  });
}

/**
 * The square bell tower.
 * @param {MeshBuilder} b @param {GothicMaterials} M @param {number} H @param {number} R
 */
function belltower(b, M, H, R) {
  const Wb = 2 * R * 0.9;
  const hw = Wb / 2;
  const yC = H * 0.46; // the belfry's floor
  const yT = yC + Math.min(Math.max(2.2, Wb * 0.95), H * 0.26); // its eaves
  const P = 0.45;
  // the plinth: two steps
  b.box(M.smooth, [Wb + 0.9, 0.24, Wb + 0.9], { at: [0, 0.12, 0], faces: { ny: false }, color: TINT.lit });
  b.box(M.smooth, [Wb + 0.45, P - 0.24, Wb + 0.45], { at: [0, 0.24 + (P - 0.24) / 2, 0], faces: { ny: false }, color: TINT.lit });
  goldBar(b, M.gold, [Wb + 0.47, 0.1, Wb + 0.47], { at: [0, P - 0.06, 0], faces: { ny: false, py: false } });
  // the shaft
  b.box(M.marble, [Wb, yC - P, Wb], { at: [0, (P + yC) / 2, 0], faces: { ny: false, py: false }, cutsT: FOOT_CUTS });
  // angle buttresses at the four corners
  const st = [[yC * 0.35, 0.5], [yC * 0.7, 0.36], [yC + 0.3, 0.22]];
  for (let k = 0; k < 4; k++) {
    const yaw = (k * Math.PI) / 2;
    for (const side of [-1, 1]) {
      // each face carries a buttress at both its corners
      const ox = Math.cos(yaw) * side * (hw - 0.22), oz = -Math.sin(yaw) * side * (hw - 0.22);
      b.push([Math.sin(yaw) * hw + ox, 0, Math.cos(yaw) * hw + oz], yaw);
      buttress(b, M, { w: 0.44, y0: 0, stages: /** @type {[number, number][]} */ (st), cap: 'slope' });
      b.pop();
    }
  }
  // string courses with gold lips (0.12 of the course's 0.14: the cathedral's)
  const course = (yy, wd) => {
    b.box(M.smooth, [wd + 0.14, 0.14, wd + 0.14], { at: [0, yy + 0.07, 0], faces: { ny: false }, color: TINT.lit });
    goldBar(b, M.gold, [wd + 0.16, 0.12, wd + 0.16], { at: [0, yy + 0.1425 - 0.06, 0], faces: { py: false, ny: false } });
  };
  course(yC * 0.5, Wb);
  course(yC - 0.05, Wb);
  // a tall lancet on the front and the back, a shorter one on the sides
  for (let k = 0; k < 4; k++) {
    const yaw = (k * Math.PI) / 2;
    b.push([Math.sin(yaw) * hw, 0, Math.cos(yaw) * hw], yaw);
    const main = k % 2 === 0;
    lancet(b, M, { x: 0, y0: main ? P + 1.0 : yC * 0.5 + 0.55, w: Math.min(0.85, Wb * 0.28), h: main ? yC * 0.5 - P - 1.35 : yC * 0.5 - 1.1, ...lancetGold(0.09, GOLD_EDGE.outline), mullion: main && Wb > 2.6 });
    if (main) lancet(b, M, { x: 0, y0: yC * 0.5 + 0.55, w: Math.min(0.7, Wb * 0.22), h: yC * 0.5 - 1.1, ...lancetGold(0.08, GOLD_EDGE.outline) });
    b.pop();
  }
  // the belfry: open pointed arches on its four sides, a golden bell inside
  const d = 0.32;
  const ow = Math.max(0.3, Math.min(Wb - 0.9, Wb * 0.56));
  const ySill = yC + Math.min(0.45, (yT - yC) * 0.18);
  // (the head under the eaves, the jambs above the sill, at any size)
  const ys = Math.max(ySill + 0.25, Math.min(yT - Math.max(0.7, ow * 0.62), yT - archRise(ow, 0.55) - 0.12));
  for (let k = 0; k < 4; k++) {
    const yaw = (k * Math.PI) / 2;
    const long = k % 2 === 0;
    const L = long ? Wb : Wb - 2 * d;
    b.push([Math.sin(yaw) * hw, 0, Math.cos(yaw) * hw], yaw);
    archWall(b, M.marble, { L, y0: yC + 0.1, y1: yT, d, ow, ySill, ys, pointed: 0.55, n: 10, ends: long, inner: [0.7, 0.7, 0.78] });
    // the arch's gold outline (GOLD_EDGE.min: its crown stays under the eaves) round the opening from the
    // sill, 0.02 outside it, and a little gold balustrade across the sill
    const go = archOffset(ow, 0.55, 0.02);
    const head = archPoints(go.ow, ys, go.pointed, 10);
    goldPath(b, M.gold, [[-go.ow / 2, ySill, 0.03], ...head.map(([px, py]) => [px, py, 0.03]), [go.ow / 2, ySill, 0.03]], { w: GOLD_EDGE.min, n: [0, 0, 1], edge: 0.03 });
    if (ys - ySill > 1.0) {
      b.box(M.gold, [ow, 0.04, 0.04], { at: [0, ySill + 0.5, -d / 2] });
      for (let i = -2; i <= 2; i++) b.box(M.gold, [0.035, 0.5, 0.035], { at: [(i * ow) / 5, ySill + 0.25, -d / 2], faces: { ny: false } });
    }
    b.pop();
  }
  b.box(M.smooth, [Wb - 0.6, 0.1, Wb - 0.6], { at: [0, yC + 0.15, 0], faces: { ny: false }, color: TINT.reveal });
  b.box(M.smooth, [Wb - 0.2, 0.08, Wb - 0.2], { at: [0, yT - 0.04, 0], faces: { py: false }, color: TINT.dark });
  // the bell (static: a gold western bell on its headstock)
  const bellR = Math.min(0.55, ow * 0.34);
  const hangY = ys + 0.25;
  const prof = [[0, 1], [0.06, 0.98], [0.18, 0.9], [0.4, 0.76], [0.75, 0.66], [1.05, 0.62], [1.3, 0.54], [1.46, 0.36], [1.52, 0]];
  const Hb = 1.52 * bellR;
  b.lathe(M.gold, prof.map(([py, pr]) => ({ y: hangY - Hb + py * bellR, r: pr * bellR })), { segments: 12, smooth: true });
  b.lathe(M.gold, [{ y: hangY - Hb + 0.02, r: bellR * 0.9 }, { y: hangY - Hb + 0.3 * bellR, r: bellR * 0.6 }], { segments: 12, smooth: true, color: TINT.dark });
  b.box(M.smooth, [0.16, 0.2, Wb - 0.5], { at: [0, hangY + 0.12, 0], color: TINT.reveal });
  // the parapet, the corner pinnacles, the spire
  course(yT, Wb + 0.1);
  b.box(M.smooth, [Wb + 0.2, 0.42, Wb + 0.2], { at: [0, yT + 0.4, 0], faces: { ny: false }, color: TINT.lit });
  goldBar(b, M.gold, [Wb + 0.22, GOLD_EDGE.line, Wb + 0.22], { at: [0, yT + 0.5975 - GOLD_EDGE.line / 2, 0], faces: { py: false, ny: false } });
  const pinH = Math.min(2.6, (H - yT - 0.6) * 0.42);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    pinnacle(b, M, { x: sx * (hw - 0.05), y: yT + 0.6, z: sz * (hw - 0.05), w: Math.max(0.26, Wb * 0.13), h: pinH, crockets: 2 });
  }
  needleSpire(b, M, {
    y0: yT + 0.55, r: hw * 0.84, top: H, facets: 8, bands: [0.12, 0.3, 0.48, 0.66], crockets: H > 10 ? 4 : 0, gablets: 4, star: true, flare: 0.06, profile: 'needle',
    gild: Math.min(4, Math.max(1.2, (H - yT - 0.55) * 0.13)), bandH: Math.min(0.3, Math.max(0.16, hw * 0.84 * 0.22)), bandMat: M.goldGlow,
  });
}

/**
 * The observatory: a round tower, a gallery, a drum and a gold dome whose oculus is at the apex.
 * @param {MeshBuilder} b @param {GothicMaterials} M @param {number} H @param {number} R
 */
function observatory(b, M, H, R) {
  const seg = 16;
  const ph = facePhase(seg);
  const Rd = R * 0.84; // the dome's radius
  const rO = Math.max(0.22, R * 0.22); // the oculus
  const thO = Math.acos(Math.min(0.95, rO / Rd));
  const hDome = Rd * Math.sin(thO);
  const yD = H - hDome; // the dome's springing
  const hDrum = Math.max(0.9, R * 0.82);
  const yG = Math.max(1.6, yD - hDrum - 0.2); // the gallery
  const rS = R * 0.92;
  // plinth
  b.lathe(M.smooth, [{ y: 0, r: R * 1.34 }, { y: 0.3, r: R * 1.34 }], { segments: seg, phase: ph, smooth: false, capTop: true, color: TINT.lit });
  b.lathe(M.smooth, [{ y: 0.3, r: R * 1.16 }, { y: 0.55, r: R * 1.16 }], { segments: seg, phase: ph, smooth: false, capTop: true, color: TINT.lit });
  goldRing(b, M.gold, { y: 0.5, h: 0.05, r: R * 1.16, proud: 0.015, segments: seg, phase: ph });
  // the tower
  b.lathe(M.marble, [{ y: 0.55, r: R }, { y: 1.3, r: R - (R - rS) * (0.75 / Math.max(1, yG)) }, { y: yG, r: rS }], { segments: seg, phase: ph, smooth: true });
  for (const t of [0.3, 0.62]) goldRing(b, M.gold, { y: 0.55 + (yG - 0.55) * t, h: 0.07, r: R + (rS - R) * t, proud: 0.04, segments: seg, phase: ph });
  const w1 = Math.min(0.6, R * 0.34);
  lancetRing(b, M, { n: 4, a0: 1.5 * Math.PI, r: R - (R - rS) * 0.15 + 0.02, y0: 1.2, w: w1, h: Math.min(2.6, (yG - 0.55) * 0.24) });
  lancetRing(b, M, { n: 4, a0: 1.5 * Math.PI + Math.PI / 4, r: R - (R - rS) * 0.5 + 0.02, y0: 0.55 + (yG - 0.55) * 0.38, w: w1 * 0.9, h: Math.min(2.4, (yG - 0.55) * 0.2) });
  lancetRing(b, M, { n: 4, a0: 1.5 * Math.PI, r: R - (R - rS) * 0.82 + 0.02, y0: 0.55 + (yG - 0.55) * 0.7, w: w1 * 0.85, h: Math.min(2.0, (yG - 0.55) * 0.18) });
  // the gallery
  balcony(b, M, { y: yG, r: rS, out: Math.max(0.45, R * 0.36), posts: seg, segments: seg, phase: ph });
  // the drum: arched windows between gold pilasters, under a cornice
  const rDr = Rd * 0.98;
  b.lathe(M.smooth, [{ y: yG + 0.1, r: rDr }, { y: yD, r: rDr }], { segments: seg, phase: ph, smooth: true, color: TINT.lit });
  const nW = 8;
  for (let k = 0; k < nW; k++) {
    const a = 1.5 * Math.PI + (k / nW) * TAU;
    b.push([Math.cos(a) * rDr, 0, -Math.sin(a) * rDr], a + Math.PI / 2);
    lancet(b, M, { x: 0, y0: yG + 0.35, w: Math.min(0.5, rDr * 0.38), h: hDrum - 0.45, pointed: 0, ...lancetGold(0.06, LANCET_GOLD), depth: 0.06 });
    b.pop();
    const ap = a + Math.PI / nW;
    goldBar(b, M.gold, [GOLD_EDGE.min, hDrum - 0.1, GOLD_EDGE.min], { at: [Math.cos(ap) * (rDr + 0.03), yG + 0.1 + (hDrum - 0.1) / 2, -Math.sin(ap) * (rDr + 0.03)], rot: ap + Math.PI / 2 });
  }
  b.lathe(M.smooth, [{ y: yD - 0.1, r: rDr }, { y: yD, r: Rd * 1.08 }, { y: yD + 0.12, r: Rd * 1.08 }, { y: yD + 0.12, r: Rd * 0.96 }], { segments: seg, phase: ph, smooth: false, color: TINT.lit });
  goldRing(b, M.gold, { y: yD + 0.07, h: 0.05, r: Rd * 1.08, proud: 0.015, segments: seg, phase: ph });
  // the gold dome (springing just above the cornice, so its lip reads)
  /** @type {{ y: number, r: number }[]} */
  const rings = [];
  const nR = 7;
  for (let i = 0; i <= nR; i++) {
    const t = (i / nR) * thO;
    rings.push({ y: yD + Math.sin(t) * Rd, r: Math.cos(t) * Rd });
  }
  b.lathe(M.gold, rings, { segments: seg, phase: ph, smooth: true });
  // white ribs down the dome
  for (let k = 0; k < 8; k++) {
    const a = ph + (k / 8) * TAU;
    const thR = Math.asin(Math.min(1, (H - 0.16 - yD) / (Rd + 0.02)));
    for (let i = 0; i < nR; i++) {
      const t0 = (i / nR) * thR, t1 = ((i + 1) / nR) * thR;
      const p0 = [Math.cos(a) * Math.cos(t0) * (Rd + 0.02), yD + Math.sin(t0) * (Rd + 0.02), -Math.sin(a) * Math.cos(t0) * (Rd + 0.02)];
      const p1 = [Math.cos(a) * Math.cos(t1) * (Rd + 0.02), yD + Math.sin(t1) * (Rd + 0.02), -Math.sin(a) * Math.cos(t1) * (Rd + 0.02)];
      b.tube(M.smooth, p0, p1, 0.05, 0.045, { segments: 4, color: TINT.lit });
    }
  }
  // the oculus at the apex: a glowing gold ring, a lit lens below it
  b.lathe(M.goldGlow, [{ y: H - 0.14, r: rO + 0.1 }, { y: H, r: rO + 0.1 }, { y: H, r: rO - 0.04 }, { y: H - 0.1, r: rO - 0.04 }], { segments: seg, phase: ph, smooth: false });
  b.lathe(M.goldGlow, [{ y: H - 0.32, r: rO }, { y: H - 0.3, r: rO }], { segments: seg, phase: ph, smooth: false, capTop: true });
  b.lathe(M.gold, [{ y: H - 0.1, r: rO - 0.04 }, { y: H - 0.3, r: rO - 0.04 }], { segments: seg, phase: ph, smooth: false, color: TINT.dark });
}

/**
 * The obelisk: stepped plinths, a tapered square shaft inscribed with glowing runes, a gold
 * pyramidion.
 * @param {MeshBuilder} b @param {GothicMaterials} M @param {number} H @param {number} R
 * @param {RNG} rng
 */
function obelisk(b, M, H, R, rng) {
  const base = R * 1.1; // the pedestal's half width
  const steps = [[0, 0.26, base + 0.75], [0.26, 0.5, base + 0.42]];
  for (const [y0, y1, hwS] of steps) {
    b.box(M.smooth, [2 * hwS, y1 - y0, 2 * hwS], { at: [0, (y0 + y1) / 2, 0], faces: { ny: false }, color: TINT.lit });
  }
  b.box(M.gold, [2 * (base + 0.42) + 0.02, 0.04, 2 * (base + 0.42) + 0.02], { at: [0, 0.47, 0], faces: { ny: false, py: false } });
  // the pedestal: a die with a glowing inscription panel on each face and a moulded cap
  const yP = 0.5 + Math.max(0.9, H * 0.07);
  b.box(M.marble, [2 * base, yP - 0.5, 2 * base], { at: [0, (0.5 + yP) / 2, 0], faces: { ny: false, py: false }, cutsT: [0.3, 0.8] });
  b.box(M.smooth, [2 * base + 0.2, 0.16, 2 * base + 0.2], { at: [0, yP + 0.08, 0], faces: { ny: false }, color: TINT.lit });
  b.box(M.gold, [2 * base + 0.22, 0.035, 2 * base + 0.22], { at: [0, yP + 0.14, 0], faces: { py: false, ny: false } });
  b.box(M.smooth, [2 * base + 0.16, 0.12, 2 * base + 0.16], { at: [0, 0.56, 0], color: TINT.lit });
  for (let k = 0; k < 4; k++) {
    const yaw = (k * Math.PI) / 2;
    b.push([Math.sin(yaw) * (base + 0.005), 0, Math.cos(yaw) * (base + 0.005)], yaw);
    const pw = base * 1.1, py0 = 0.78, py1 = yP - 0.18;
    quadFacing(b, M.gold, [[-pw / 2 - 0.04, py0 - 0.04, 0.004], [pw / 2 + 0.04, py0 - 0.04, 0.004], [pw / 2 + 0.04, py1 + 0.04, 0.004], [-pw / 2 - 0.04, py1 + 0.04, 0.004]], [0, 0, 1], (p) => [p[0], p[1]]);
    quadFacing(b, M.smooth, [[-pw / 2, py0, 0.008], [pw / 2, py0, 0.008], [pw / 2, py1, 0.008], [-pw / 2, py1, 0.008]], [0, 0, 1], (p) => [p[0] / 2, p[1] / 2], TINT.reveal);
    starGlyph(b, M.goldGlow, 0, (py0 + py1) / 2, 0.02, Math.min(pw, py1 - py0) * 0.36, 0);
    b.pop();
  }
  // the shaft: four tapering faces (a 4-segment lathe turned to put a face toward +Z)
  const y0 = yP + 0.16;
  const yTop = H - Math.max(0.6, H * 0.075); // the pyramidion's foot
  const r0 = R * 0.62, r1 = R * 0.36; // half widths (apothems)
  const Q = Math.SQRT2;
  b.lathe(M.smooth, [{ y: y0, r: r0 * Q }, { y: yTop, r: r1 * Q }], { segments: 4, phase: Math.PI / 4, smooth: false, color: TINT.lit });
  // gold piping up its four arrises
  const pipe = Math.max(0.03, R * 0.035);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const c = Math.cos(a) * Q, s = -Math.sin(a) * Q;
    b.tube(M.gold, [c * r0, y0 + 0.02, s * r0], [c * r1, yTop - 0.18, s * r1], pipe, pipe * 0.85, { segments: 4 });
  }
  // a gold band under the pyramidion, the pyramidion itself (apex at H)
  b.lathe(M.gold, [{ y: yTop - 0.18, r: (r1 * 1.02 + 0.03) * Q }, { y: yTop, r: (r1 * 1.02 + 0.03) * Q }, { y: yTop, r: r1 * 0.9 * Q }], { segments: 4, phase: Math.PI / 4, smooth: false });
  b.lathe(M.gold, [{ y: yTop, r: r1 * Q }, { y: H, r: 0 }], { segments: 4, phase: Math.PI / 4, smooth: false });
  // the runes: a column of glowing glyphs down each face, in the face's tilted plane
  const lean = Math.atan2(r0 - r1, yTop - y0);
  const cell = Math.max(0.16, Math.min(0.34, r1 * 0.55));
  const rows = Math.max(3, Math.floor((yTop - y0 - 1.2) / (cell * 1.7)));
  for (let k = 0; k < 4; k++) {
    const yaw = (k * Math.PI) / 2;
    const ax = Math.sin(yaw), az = Math.cos(yaw);
    const tx = Math.cos(yaw), tz = -Math.sin(yaw);
    // a point on the face: s across it, height yy (the face's apothem at yy), a hair proud
    const at = (s, yy) => {
      const ap = r0 + (r1 - r0) * ((yy - y0) / (yTop - y0)) + 0.006;
      return [ax * ap + tx * s, yy, az * ap + tz * s];
    };
    const nrm = [ax * Math.cos(lean), Math.sin(lean), az * Math.cos(lean)];
    const quad = (s0, s1, ya, yb) => quadFacing(b, M.goldGlow, [at(s0, ya), at(s1, ya), at(s1, yb), at(s0, yb)], nrm, (p) => [0.5 + (p[0] * tx + p[2] * tz), p[1] * 0.5]);
    for (let i = 0; i < rows; i++) {
      const yc = y0 + 0.7 + (i + 0.5) * cell * 1.7;
      const c = cell / 2;
      const t = 0.06 * cell / 0.3; // a stroke
      const g = rng.int(0, 5);
      // a glyph of strokes in a cell (a small set of shapes, seeded)
      if (g === 0) { quad(-t, t, yc - c, yc + c); quad(-c, c, yc - t, yc + t); }
      else if (g === 1) { quad(-c, c, yc + c - 2 * t, yc + c); quad(-t, t, yc - c, yc + c); quad(-c, -c + 2 * t, yc - c, yc - c + 2 * t * 2); }
      else if (g === 2) { quad(-c, c, yc - t, yc + t); quad(-c, -c + 2 * t, yc - c, yc + c); quad(c - 2 * t, c, yc - c, yc + c); }
      else if (g === 3) { quad(-c * 0.6, c * 0.6, yc - c, yc - c + 2 * t); quad(-c * 0.6, c * 0.6, yc + c - 2 * t, yc + c); quad(-t, t, yc - c, yc + c); }
      else if (g === 4) { quad(-c, -c + 2 * t, yc - c, yc + c); quad(-c, c, yc + c - 2 * t, yc + c); quad(-c, c * 0.4, yc - t, yc + t); }
      else { quad(-t, t, yc - c, yc + c * 0.2); quad(-c, c, yc + c * 0.4, yc + c * 0.4 + 2 * t); }
    }
    // a gold line framing the column
    for (const s of [-1, 1]) {
      const sx = s * (cell * 0.9);
      quadFacing(b, M.gold, [at(sx - 0.018, y0 + 0.45), at(sx + 0.018, y0 + 0.45), at(sx + 0.018, yTop - 0.45), at(sx - 0.018, yTop - 0.45)], nrm, (p) => [p[0], p[1]]);
    }
  }
}
