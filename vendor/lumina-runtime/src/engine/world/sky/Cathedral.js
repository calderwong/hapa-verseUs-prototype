import { clamp } from '../../utils/math.js';
import { optNum, CATHEDRAL_ROOFS } from '../../level/ObjectCatalog.js';
import { skyMaterials, glow } from './materials.js';
import {
  TINT, FOOT_CUTS, skyAO, facePhase, knop, quadFacing, triFacing, archPoints, archRise, archOffset, archBand,
  archPanel, lancet, roseWindow, starGlyph, pinnacle, needleSpire, buttress, flyingButtress, gablePanel,
  gableRoof, leanRoof, coneRoof, ringWall, colonnette, goldRing, turret, arcadeFrieze,
} from './Gothic.js';
import { goldBar, goldPath, GOLD_EDGE as E, GOLD_MID_V } from './GoldTrim.js';

/**
 * @import { PropFactory, PropResult } from '../Props.js'
 * @import { MeshBuilder } from '../props/MeshBuilder.js'
 */

/**
 * Cathedral.js — Aurelis's cathedral of the Dawn Halo (docs/contracts/SKY_CITY.md §2, §4.2, §6.3–§6.5;
 * owner: package D): a white-and-gold gothic cathedral-palace, clean planes of marble drawn with thin
 * gold lines, blue stained glass and a forest of slender spires.
 *
 * The plan is a cross turned broadside to the camera (the camera looks north, −Z; the fronts face +Z):
 *  - the **nave** runs along local X through the crossing, its two wings ending in gabled end
 *    façades; along both flanks a lower **aisle** with tall lancets between stepped **buttress piers**
 *    crowned with pinnacles, and **flying buttresses** arching over the aisle roofs to the clerestory
 *    (its lancets between them) — the gothic flank, seen square-on;
 *  - the **entrance arm** of the transept projects toward +Z: the great pointed **portal** in a gabled
 *    frontispiece (three gold-lined archivolts, colonnettes, gold doors, a glowing star in the
 *    tympanum, steps), the **rose window** above it, the arm's gable and finial, flanked by the **twin
 *    towers** (lancet stages, an open-looking belfry of tall glass lancets, corner pinnacles, octagonal
 *    needle spires with gold bands, crockets and starred finials);
 *  - the **choir arm** projects toward −Z, ending in a polygonal **apse** under a ribbed cone roof
 *    with radiating buttresses;
 *  - over the crossing an octagonal **lantern** of tall lancets (two stages over a gold-lined course
 *    when it is tall) ringed by eight tall pinnacles (a crown), a slim drum of lancets, and the great
 *    **central spire** — a concave needle with gold bands, crockets and gablets —, its finial's tip
 *    at local (0, `height`, 0) **exactly** (the level stands a light beam and halos on it,
 *    SKY_CITY.md §6.4); every other top stays below it;
 *  - `spires` tall **secondary spires** (slender octagonal turrets with long needles, the bigger ones
 *    crowned with four small pinnacles) in pairs, a short pair in front alternating with a tall one
 *    behind: the wings' front corners, the crossing's back corners (flanking the lantern), its front
 *    corners (behind the towers), the wings' back corners, flèches on the nave's ridge, the apse's
 *    flanks, the nave's end corners, shafts on the back aisles' roofs, the apse's radiating
 *    buttresses, behind the crossing, beside the towers' backs, the back flank (up to 16 pairs); an
 *    odd count adds one behind the apse. Pinnacles are extra: on the piers, the clerestory, the
 *    parapets (rows of small ones over the bays), the gables, the towers.
 *
 * **Massing** (a forest of needles over a low body, not a block with a crown): the walls keep near
 * human scale — the nave's eaves at 0.22 × `height` (at least 9 u: the portal and the rose; never
 * above 0.36 × it on a low cathedral), the aisles' at 0.58 × that —, and the spires take the rest:
 * the lantern's top at about half the height, the twin towers' tips at 0.79 × it, the secondary
 * spires' tips spread from 0.45 to 0.92 × it (always above the ridge), their shafts ending at the
 * roof line — the tallest pairs' well above the ridge (the central bundle) — and each needle's
 * radius following its length (≈ 15–25 : 1); the towers' and the central needles ≈ 7 : 1 or
 * thinner. At a height of 56–64 the body up to the ridge is ≈ 29 % of it.
 * Gold lines everywhere they make it elegant: string courses with gold lips, gold-framed lancets,
 * gold hood lines, arcade friezes and blind tracery in gold, the rose's square and stars, crocketed
 * gables (wimpergs over the aisle windows), gold piping up the front's piers and the towers' angle
 * buttresses, gold crockets climbing the lantern's corner shafts, the plinth's band, the steps'
 * nosings; every needle — the secondary spires', the towers', the central one — ringed with four
 * gold bands (a short secondary three) and gilded at its tip (its top ≈ 12–13 %, 1.2–5 u, in gold
 * under the finial, a collar band at its foot: that one band in the glowing gold, a ring of light at
 * night — Gothic.js `needleSpire`). The gilding pass (SKY_CITY.md §2, §14; GoldTrim.js: rim-normalled
 * trims on `sky_gold`'s mid row): every lancet outlined `GOLD_EDGE.outline` (0.2 u) outside today's
 * polished surround — the lantern's and the drum's `GOLD_EDGE.min` —, the portal's outer archivolt and
 * the arm's, the frontispiece's and the wings' gable rakes likewise (the wimpergs' `GOLD_EDGE.line`),
 * the courses' lips 0.12 of their 0.14, the parapets' lines and the lintel's `GOLD_EDGE.line`, the
 * plinth's band 0.1, every pinnacle's needle gilded, the needles' bands × 1.5 and gilded tips × 1.8 —
 * the tower lancets shortened (0.31 / 0.29 / 0.15 u) so the bold crowns stay under the arcade friezes'
 * bars —, and every needle's arrises lined in pale gold (Gothic.js `NEEDLE_RIB`: 0.13 u on the towers'
 * and the central needles' lower stages, tapering to 0.09 where it stops; a slim turret's none).
 * Steep roofs of `roof` (slate: the pale blue-grey slates; marble — the whitest look; gold)
 * inside parapets, with gold ridges and cresting.
 *
 * Footprint: `width` along local X × `depth` along local Z, centred (the portal steps reach ≈ 1 u
 * beyond the front). The plan is `cathedralPlan(opts)` and the colliders `cathedralFootprint(opts)`
 * (pure and Node-safe: the level tools may mirror them): boxes over the wings, the towers, the arms
 * and the frontispiece's jambs, circles for the lamps and the turrets on the ground; the steps and
 * the porch up to the doors are walk rects (the player climbs to the doors). Two portal lamps (light
 * descriptors, night only). Emissives: the glass and the glowing gold (`glow()`). Materials: the sky
 * kit's shared marble, smooth marble, gold, glowing gold, glass and the roof's (the smooth marble for
 * a marble roof) — one builder, so the whole cathedral merges into the level's batches.
 */

/**
 * @typedef {object} CathedralOptions
 * @property {number} [width] along local X (22, 12–36)
 * @property {number} [depth] along local Z (18, 10–32)
 * @property {number} [height] the central spire's apex above the ground (26, 12–64)
 * @property {number} [spires] tall secondary spires (8, 0–32)
 * @property {string} [roof] 'slate' | 'marble' | 'gold'
 * @property {number} [rotation] yaw (radians)
 * @property {number} [seed]
 * @property {string} [id]
 */

const DEG = Math.PI / 180;

/**
 * The cathedral's plan from its options (pure, Node-safe): every dimension the builder uses, in its
 * local frame (x across, z toward the front, y up from the ground). The level tools may read it
 * (the apex is `H` exactly; the portal's doors at z = `zF`, the steps from `zP` out by `stepD` ×
 * `nSteps`).
 * @param {CathedralOptions} [opts]
 */
export function cathedralPlan(opts = {}) {
  const W = optNum(opts.width, 22, 12, 36);
  const D = optNum(opts.depth, 18, 10, 32);
  const H = optNum(opts.height, 26, 12, 64);
  const nSpires = Math.round(optNum(opts.spires, 8, 0, 32));
  const hw = W / 2;
  const hd = D / 2;
  const P = 0.45; // the plinth: the floor of the church
  const Wn = clamp(D * 0.31, 4.2, 9); // the nave's width (z)
  const Wa = clamp(D * 0.165, 1.6, 4.4); // an aisle's width (z)
  const zA = Wn / 2 + Wa; // the aisles' outer walls (z = ±zA)
  const Wt = clamp(Math.min(Wn, W * 0.29), 4.2, 9.5); // the transept's width (x)
  const hwE = hw - 0.25; // the wings' end walls (x = ±hwE)
  const zT = hd - 0.4; // the towers' front
  const zF = hd - 0.9; // the entrance façade (the doors)
  const zP = hd - 0.08; // the frontispiece's face
  const Tw = clamp(Math.min(Wa + 0.5, (hwE - Wt / 2) * 0.44), 2.2, 4.4); // a tower's width
  const tx = Wt / 2 + Tw / 2; // the towers' centres (x = ±tx)
  const tz = zT - Tw / 2;
  const xT = Wt / 2 + Tw; // the towers' outer faces
  const rA = Wt / 2; // the apse's radius (its first and last vertices on the choir's walls)
  const zB = -(hd - 0.25); // the apse's far vertex
  const zAc = zB + rA; // the apse's centre
  // heights: the body is decoupled from the height — the walls keep near human scale (the eaves at
  // 0.22 × the height, at least 9 u for the portal and the rose, never above 0.36 × it on a low
  // cathedral), and the spires take the rest of it
  const He = Math.min(H * 0.36, clamp(H * 0.22, 9, 16)); // the nave's, the arms' eaves
  const Ha = Math.min(clamp(He * 0.58, 2.8, 9.3), He - 1.3); // the aisles' eaves
  // (58°, flatter only where a low, deep cathedral's gables would rise past the apex)
  const pitchN = Math.min(58 * DEG, Math.atan((H - 2.2 - He) / (Wn / 2)));
  const riseN = (Wn / 2) * Math.tan(pitchN);
  const ridgeN = He + riseN;
  const riseT = (Wt / 2) * Math.tan(pitchN);
  const pitchA = 27 * DEG;
  const Hc = Ha + Wa * Math.tan(pitchA); // where the aisle roofs meet the clerestory
  const Hf = He + Math.min(1.1, H * 0.045); // the entrance façade's screen
  // the wings' bays
  const wingLen = hwE - xT;
  const nBays = Math.max(1, Math.round(wingLen / 2.5));
  const bay = wingLen / nBays;
  const pierProj = [0.95, 0.72, 0.5];
  const pierTop = Ha + 2.1;
  // the portal: the frontispiece, its archivolts, the doors, the steps, the lamps
  const Pw = clamp(Wt * 0.66, 3.2, 6.2);
  const jamb = 0.5;
  const o0 = Pw - 2 * jamb; // the outer archivolt's opening
  const step = 0.18; // each archivolt's width
  const nRings = 3;
  const oD = o0 - 2 * step * nRings; // the doors' opening
  const ysD = P + clamp(He * 0.3, 2.65, 3.0); // the springing (above the lintel: the doors ≥ 2.4 u)
  const stepW = Pw + 0.9;
  const stepD = 0.34;
  const nSteps = 3;
  const lampX = stepW / 2 + 0.5;
  const lampZ = zP + 0.45;
  const lampY = 2.55;
  // the lantern over the crossing (an octagon to its vertices `rL`, its top `Hl`: about half the
  // height, over the roofs' ridge — and always low enough for the drum and the central spire above
  // it: the apex stays the top), the twin towers' belfry top `y3` and needles' tips `apexT`
  const rL = (Math.min(Wn, Wt) / 2) * 0.94;
  const Hl = Math.min(H - Math.max(3, H * 0.27), Math.max(H * 0.5, ridgeN + 1.8, He + 4.6));
  const Tb = Tw - 0.34; // the belfry's width
  const y3 = He + 0.3 + Math.max(2.4, Tb * 1.05);
  const apexT = Math.min(H * 0.79, H - 2.4);
  // the secondary spires' places, in order (pairs; their tops before the seeded jitter), alternating
  // a short pair in front with a tall one behind: the wings' front corners frame the front, the
  // crossing's back corners flank the lantern, its front corners stand behind the towers, the
  // wings' back corners, flèches on the nave's ridge, the apse's flanks, the nave's end corners,
  // shafts on the back aisles' roofs, beside the towers' backs, the apse's radiating buttresses, the
  // nave's back end corners, behind the crossing, the outer ridge flèches, the back flank; for an odd
  // count one behind the apse. Their tips spread from `tipLo` to `tipHi` (0.45–0.92 of the height
  // and above the ridge: a forest of needles, not a band), each shaft ends at the roof line (the
  // tallest pairs' well above it), and its needle's radius follows the needle's length (≈ 15–25 : 1)
  const tipLo = Math.min(H - 2, Math.max(H * 0.45, ridgeN + 2.5));
  const tipHi = Math.max(tipLo, H * 0.92);
  /** @type {{ x: number, z: number, r: number, y0: number, yT: number, top: number }[]} */
  const slots = [];
  const place = (px, pz, y0, yT0, t) => {
    const top = Math.min(H - 1.2, tipLo + (tipHi - tipLo) * t);
    // (the tallest pairs, round the lantern and behind it: broad shafts rising well over the ridge
    // before their needles — the central bundle; their radius from all they show over the ridge)
    const raised = t >= 0.85;
    const yT = Math.min(raised ? Math.max(yT0, ridgeN + (top - ridgeN) * 0.42) : yT0, top - 1.4);
    // (a turret standing on the ground is a corner's: a little stouter, and it keeps near the walls)
    const r = clamp((top - (raised ? ridgeN : yT)) * 0.026 + 0.1, y0 < 1 ? 0.5 : 0.34, y0 < 1 ? 0.72 : raised ? 1.0 : 0.9);
    return { x: px, z: pz, r, y0, yT, top };
  };
  // (a turret's shaft keeps clear of the turrets placed before it, its mirror, the lantern's crown and
  // the twin towers: thinner where it must — down to 0.28 — so a small plan with many spires stays tidy)
  const room = (s) => {
    let r = s.r;
    for (const o of slots) r = Math.min(r, Math.hypot(s.x - o.x, s.z - o.z) - o.r - 0.06);
    if (Math.abs(s.x) > 1e-6) r = Math.min(r, Math.abs(s.x) - 0.03); // (its mirror: the same radius)
    r = Math.min(r, Math.hypot(s.x, s.z) - (rL + 0.36));
    for (const sx of [-1, 1]) {
      const x0 = sx < 0 ? -xT : Wt / 2, x1 = sx < 0 ? -Wt / 2 : xT;
      const dx = Math.max(x0 - s.x, 0, s.x - x1), dz = Math.max(zT - Tw - s.z, 0, s.z - zT);
      if (dx > 0 || dz > 0) r = Math.min(r, Math.hypot(dx, dz) - 0.03);
    }
    return Math.max(0.28, r);
  };
  const pair = (px, pz, y0, yT0, t) => {
    const s = place(px, pz, y0, yT0, t);
    s.r = room(s);
    slots.push({ ...s, x: -px }, s);
  };
  const crossX = Wt / 2 + 0.42;
  const zBack = -(Wn / 2 + Wa * 0.5); // the back aisles' roofs, mid-way
  pair(hwE - 0.12, zA - 0.12, 0, He + 0.8, 0.35);
  pair(crossX, -Wn / 2 - 0.42, Hc - 0.3, He + 1.4, 1);
  pair(crossX, Wn / 2 + 0.42, Hc - 0.3, He + 1.6, 0.45);
  pair(hwE - 0.12, -zA + 0.12, 0, He + 0.6, 0.8);
  pair(xT + wingLen * 0.5, 0, ridgeN - 1.5, ridgeN + 1.1, 0.15);
  pair(Wt / 2 + 0.1, zAc + 0.1, Hc - 0.3, He + 0.9, 0.9);
  pair(hwE - 0.12, Wn / 2 + 0.05, Ha, He + 0.4, 0.05);
  pair(xT + wingLen * 0.75, zBack, Ha - 0.3, ridgeN - 0.6, 0.7);
  pair(xT + wingLen * 0.16, 0, ridgeN - 1.5, ridgeN + 1.1, 0.25);
  pair(xT + wingLen * 0.25, zBack, Ha - 0.3, ridgeN - 0.6, 0.95);
  pair(xT + 0.45, zT - Tw - 0.22, Ha - 0.3, He + 0.5, 0.1);
  pair(Math.cos(Math.PI / 4) * (rA + 0.55), zAc - Math.sin(Math.PI / 4) * (rA + 0.55), 0, He + 0.5, 0.6);
  pair(hwE - 0.12, -Wn / 2 - 0.05, Ha, He + 0.3, 0.4);
  pair(Wt / 2 + 2.3, -(Wn / 2 + Wa * 0.78), Ha - 0.3, He + 0.7, 0.85);
  pair(xT + wingLen * 0.84, 0, ridgeN - 1.5, ridgeN + 1.1, 0.3);
  pair(xT + wingLen * 0.3, -(zA + 0.4), 0, He + 0.6, 0.65);
  const apseSlot = place(0, zB - 0.35, 0, He + 0.6, 0.75);
  apseSlot.r = room(apseSlot);
  return {
    W, D, H, nSpires, hw, hd, P, Wn, Wa, zA, Wt, hwE, zT, zF, zP, Tw, tx, tz, xT, rA, zB, zAc,
    He, Ha, pitchN, riseN, ridgeN, riseT, pitchA, Hc, Hf, wingLen, nBays, bay, pierProj, pierTop,
    Pw, jamb, o0, step, nRings, oD, ysD, stepW, stepD, nSteps, lampX, lampZ, lampY,
    rL, Hl, Tb, y3, apexT, tipLo, tipHi,
    /** the secondary spires built: ⌊spires / 2⌋ pairs, and the place behind the apse when odd */
    slots: [...slots.slice(0, 2 * Math.floor(nSpires / 2)), ...(nSpires % 2 ? [apseSlot] : [])],
  };
}

/**
 * The cathedral's collider footprint in its local frame (turn it by `rotation` and move it to the
 * object's point for the world), as `buildCathedral` blocks it — pure and Node-safe, for the level
 * tools' walk model: `boxes` (the wings with their piers, the towers, the entrance arm to its doors,
 * the frontispiece's jambs, the choir and the apse), `circles` (the lamps' posts, the turrets that
 * stand on the ground) and `walk` (the steps and the porch up to the doors: walk rects `dy` above
 * the ground).
 * @param {CathedralOptions} [opts]
 * @returns {{ boxes: { minX: number, maxX: number, minZ: number, maxZ: number }[],
 *   circles: { x: number, z: number, r: number }[],
 *   walk: { minX: number, maxX: number, minZ: number, maxZ: number, dy: number }[] }}
 */
export function cathedralFootprint(opts = {}) {
  const c = cathedralPlan(opts);
  const box = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });
  const pierOut = c.pierProj[0] + 0.05;
  const boxes = [
    // (the wings in two halves: no box wider than ≈ 18 u)
    box(-c.hwE - 0.15, 0, -c.zA - pierOut, c.zA + pierOut),
    box(0, c.hwE + 0.15, -c.zA - pierOut, c.zA + pierOut),
    box(-c.xT - 0.65, -c.Wt / 2 + 0.05, c.zA, c.zT + 0.65),
    box(c.Wt / 2 - 0.05, c.xT + 0.65, c.zA, c.zT + 0.65),
    box(-c.Wt / 2, c.Wt / 2, c.zA, c.zF + 0.05),
    box(-c.Pw / 2 - 0.3, -c.o0 / 2, c.zF, c.zP + 0.05),
    box(c.o0 / 2, c.Pw / 2 + 0.3, c.zF, c.zP + 0.05),
    box(-c.Wt / 2 - 0.25, c.Wt / 2 + 0.25, c.zB - 0.7, -c.zA),
  ];
  const circles = [-1, 1].map((s) => ({ x: s * c.lampX, z: c.lampZ, r: 0.35 }));
  for (const t of c.slots) if (t.y0 < 1) circles.push({ x: t.x, z: t.z, r: t.r + 0.12 });
  /** @type {{ minX: number, maxX: number, minZ: number, maxZ: number, dy: number }[]} */
  const walk = [];
  for (let k = 0; k < c.nSteps; k++) {
    const hw2 = (c.stepW + 0.3 * k) / 2;
    const z0 = c.zP + c.stepD * k;
    walk.push({ minX: -hw2, maxX: hw2, minZ: z0, maxZ: z0 + c.stepD, dy: c.P - (c.P / c.nSteps) * k });
  }
  walk.push({ minX: -c.o0 / 2, maxX: c.o0 / 2, minZ: c.zF + 0.05, maxZ: c.zP, dy: c.P });
  return { boxes, circles, walk };
}

/**
 * @param {PropFactory} f
 * @param {number} x
 * @param {number} y ground height
 * @param {number} z
 * @param {CathedralOptions} [opts]
 * @returns {PropResult}
 */
export function buildCathedral(f, x, y, z, opts = {}) {
  const plan = cathedralPlan(opts);
  const {
    H, P, Wn, Wa, zA, Wt, hwE, zT, zF, zP, Tw, tx, tz, xT, rA, zB, zAc,
    He, Ha, pitchN, riseN, ridgeN, riseT, pitchA, Hc, Hf, wingLen, nBays, bay, pierProj, pierTop,
  } = plan;
  const roofKind = CATHEDRAL_ROOFS.includes(/** @type {string} */ (opts.roof)) ? opts.roof : 'slate';
  const rotation = optNum(opts.rotation, 0, -1e6, 1e6);
  const rng = f.rng('cathedral', x, z, opts.seed);
  const M = skyMaterials(f);
  const ROOF = roofKind === 'gold' ? M.gold : roofKind === 'marble' ? M.smooth : M.roof;
  const b = f.builder(skyAO(0.62, 1.9));
  /** a lancet's surround: the gold outline and `fw` of polished stone inside it */
  const LG = (fw, gold = E.outline) => ({ gold, frame: gold + fw });


  // ---------------------------------------------------------------------------------------------
  // helpers
  // ---------------------------------------------------------------------------------------------
  /**
   * A marble block from (x0, y0, z0) to (x1, y1, z1), its ashlar courses aligned on the plinth and
   * its joints on the world grid; `faces` as MeshBuilder's (false to leave one out).
   */
  const block = (x0, x1, z0, z1, y0, y1, faces = {}, mat = M.marble, color) => {
    const vo = y0 - P;
    const spec = (k, off) => (faces[k] === false ? false : { off, ...(typeof faces[k] === 'object' ? faces[k] : {}) });
    b.box(mat, [x1 - x0, y1 - y0, z1 - z0], {
      at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      cutsT: y0 < P + 0.1 ? FOOT_CUTS : undefined,
      color,
      faces: {
        pz: spec('pz', [x0, vo]), nz: spec('nz', [-x1, vo]), px: spec('px', [-z1, vo]), nx: spec('nx', [z0, vo]),
        py: faces.py === undefined ? false : faces.py, ny: false,
      },
    });
  };
  /** A string course round a block's faces: a polished band with a gold line on its lip. */
  const course = (x0, x1, z0, z1, yy, faces = {}, out = 0.07) => {
    const fc = { ny: false, ...faces };
    b.box(M.smooth, [x1 - x0 + 2 * out, 0.14, z1 - z0 + 2 * out], { at: [(x0 + x1) / 2, yy + 0.07, (z0 + z1) / 2], faces: fc, color: TINT.lit });
    // (the gold line is the lip's sides only: where a course caps a block its top stays marble)
    const gl = Math.min(E.line, 0.12);
    goldBar(b, M.gold, [x1 - x0 + 2 * out + 0.02, gl, z1 - z0 + 2 * out + 0.02], { at: [(x0 + x1) / 2, yy + 0.14 - gl / 2, (z0 + z1) / 2], faces: { ...fc, py: false } });
  };
  /**
   * A parapet along X on a wall's top at z (its outer face flush with the wall's): a polished low
   * wall, a thin gold line along its outer face under the coping (`out`: ±1, the outer side).
   */
  const parapet = (x0, x1, zc, y0, h, t, out) => {
    b.box(M.smooth, [x1 - x0, h, t], { at: [(x0 + x1) / 2, y0 + h / 2, zc], faces: { ny: false }, color: TINT.lit });
    goldBar(b, M.gold, [x1 - x0 + 0.01, E.line, 0.03], { at: [(x0 + x1) / 2, y0 + h - 0.05 - E.line / 2, zc + out * (t / 2 + 0.008)], faces: { ny: false } });
  };
  /** Run `fn` in a wall frame: the face at (wx, wz) turned `yaw` (0: the wall faces +Z). */
  const onWall = (wx, wz, yaw, fn) => {
    b.push([wx, 0, wz], yaw);
    fn();
    b.pop();
  };

  // ---------------------------------------------------------------------------------------------
  // the plinth (the church's floor stands P above the ground): a base course with a gold band
  // ---------------------------------------------------------------------------------------------
  // (the later plinths a hair lower where they overlap the first: no coplanar tops)
  const plinth = (x0, x1, z0, z1, faces = {}, drop = 0) => {
    const h = P - drop;
    b.box(M.smooth, [x1 - x0 + 0.28, h, z1 - z0 + 0.28], { at: [(x0 + x1) / 2, h / 2, (z0 + z1) / 2], faces: { ny: false, ...faces }, cutsT: [0.2], color: [0.97, 0.97, 0.99] });
    goldBar(b, M.gold, [x1 - x0 + 0.3, 0.1, z1 - z0 + 0.3], { at: [(x0 + x1) / 2, h - 0.065, (z0 + z1) / 2], faces: { ny: false, py: false, ...faces } });
  };
  plinth(-hwE, hwE, -zA, zA);
  plinth(-xT, xT, zA - 0.2, zT, {}, 0.012);
  plinth(-Wt / 2, Wt / 2, zAc, -zA + 0.2, { pz: false }, 0.012);

  // ---------------------------------------------------------------------------------------------
  // the nave, the aisles and their flanks (front and back alike; the back a little plainer)
  // ---------------------------------------------------------------------------------------------
  // the nave's walls (one block; its front and back faces are the clerestory)
  block(-hwE, hwE, -Wn / 2, Wn / 2, P, He, { px: {}, nx: {} });
  course(-hwE, hwE, -Wn / 2, Wn / 2, He - 0.36, {});
  // the aisles: a block each side of each wing, from the arms to the wings' ends
  for (const sx of [-1, 1]) {
    const xa = sx > 0 ? Wt / 2 : -hwE;
    const xb = sx > 0 ? hwE : -Wt / 2;
    for (const sz of [-1, 1]) {
      const za = sz > 0 ? Wn / 2 : -zA;
      const zb = sz > 0 ? zA : -Wn / 2;
      block(xa, xb, za, zb, P, Ha, { pz: sz > 0 ? {} : false, nz: sz < 0 ? {} : false, px: sx > 0 ? {} : false, nx: sx < 0 ? {} : false });
      course(xa, xb, za, zb, Ha - 0.3, { pz: sz > 0, nz: sz < 0, px: sx > 0, nx: sx < 0 });
      // the lean-to roof over it
      onWall((xa + xb) / 2, sz * Wn / 2, sz > 0 ? 0 : Math.PI, () => {
        leanRoof(b, M, { L: xb - xa + 0.04, hs: Wa, E: Ha, pitch: pitchA, roof: ROOF, O: -0.08 });
      });
      // the gable end of the aisle under its roof (the wing's end)
      const xe = sx * hwE;
      const p0 = [xe, Ha, sz * Wn / 2], p1 = [xe, Ha, sz * zA], p2 = [xe, Hc + 0.05, sz * Wn / 2];
      triFacing(b, M.marble, p0, p1, p2, [sx, 0, 0], (p) => [p[2] / 2, (p[1] - P) / 2]);
    }
  }

  // bays along each wing's flanks: piers, aisle lancets, clerestory lancets, flyers
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const front = sz > 0;
      const yawW = front ? 0 : Math.PI;
      // the bays' windows
      for (let k = 0; k < nBays; k++) {
        const cxm = sx * (xT + bay * (k + 0.5));
        const lw = Math.min(1.1, bay * 0.42);
        // the aisle's lancet
        onWall(cxm, sz * zA, yawW, () => {
          lancet(b, M, { x: 0, y0: P + 0.85, w: lw, h: Ha - P - 1.45, ...LG(0.05), depth: front ? 0.12 : 0.08, mullion: lw > 0.95 && front });
        });
        // a wimperg over it (a crocketed gable standing on the aisle's parapet), the front only
        if (front) {
          onWall(cxm, sz * zA, yawW, () => {
            gablePanel(b, M, { hw: Math.min(0.8, bay * 0.3), y0: Ha - 0.32, rise: Math.min(1.5, bay * 0.6), z: 0.05, d: 0.26, crockets: 2, finialH: 0.9, coping: 0.12, star: false, rake: E.line });
          });
        }
        // the clerestory's
        onWall(cxm, sz * Wn / 2, yawW, () => {
          if (He - 0.55 - (Hc + 0.35) > 0.9) lancet(b, M, { x: 0, y0: Hc + 0.35, w: Math.min(0.95, bay * 0.36), h: He - 0.55 - (Hc + 0.35), ...LG(0.04), depth: 0.1 });
        });
        // a small pinnacle on the nave's parapet over the bay
        pinnacle(b, M, { x: cxm, y: He + 0.5, z: sz * (Wn / 2 - 0.11), w: 0.24, h: 1.3, crockets: 1 });
      }
      // the piers between the bays (and beside the tower); the wing's end corner carries a turret
      for (let k = 0; k < nBays; k++) {
        const px = sx * (xT + bay * k + (k === 0 ? 0.42 : 0));
        onWall(px, sz * zA, yawW, () => {
          // (gold piping up the front's piers)
          const top = buttress(b, M, { w: 0.5, y0: 0, stages: [[Ha * 0.5, pierProj[0]], [Ha + 0.2, pierProj[1]], [pierTop, pierProj[2]]], cap: 'flat', pipe: front });
          pinnacle(b, M, { x: 0, y: top.top, z: top.proj / 2, w: 0.4, h: 2.3, crockets: 2 });
        });
        // the flyer, over the aisle roof to the clerestory, where a pier rises past the eaves
        // into a pinnacle
        if (k > 0 || nBays === 1) {
          const zw = sz * (zA + pierProj[2] * 0.5);
          flyingButtress(b, M, { a: [px, pierTop - 0.25, zw], c: [px, He - 0.95, sz * (Wn / 2 + 0.02)], w: 0.28, d0: 1.0, d1: 0.7, thin: 0.22, n: 7 });
          onWall(px, sz * Wn / 2, yawW, () => {
            b.box(M.smooth, [0.38, 2.1, 0.3], { at: [0, He - 0.55, 0.15], faces: { nz: false, ny: false }, color: TINT.lit });
            if (front) goldBar(b, M.gold, [E.min, 1.75, 0.02], { at: [0, He - 0.6, 0.31], faces: { ny: false, py: false, nz: false } });
            goldBar(b, M.gold, [0.42, E.min, 0.34], { at: [0, He + 0.5 + E.min / 2, 0.15], faces: { ny: false } });
            pinnacle(b, M, { x: 0, y: He + 0.5, z: 0.15, w: 0.34, h: 2.1, crockets: 2 });
          });
        }
      }
    }
  }

  // the nave's roof along X (through the crossing; the lantern hides the middle)
  gableRoof(b, M, { L: 2 * hwE, hs: Wn / 2, E: He, pitch: pitchN, roof: ROOF, O: -0.1, Ox: 0.04 });

  // parapets along the eaves: the nave's (both wings, front and back), the aisles', the arms' sides
  for (const sx of [-1, 1]) {
    const xa = sx > 0 ? Wt / 2 : -hwE, xb = sx > 0 ? hwE : -Wt / 2;
    for (const sz of [-1, 1]) {
      parapet(xa, xb, sz * (Wn / 2 - 0.11), He, 0.5, 0.24, sz);
      parapet(xa, xb, sz * (zA - 0.1), Ha, 0.36, 0.2, sz);
    }
  }
  for (const sx of [-1, 1]) {
    for (const [za, zb] of [[Wn / 2, zF - 0.5], [zAc, -Wn / 2]]) {
      b.box(M.smooth, [0.24, 0.5, zb - za], { at: [sx * (Wt / 2 - 0.12), He + 0.25, (za + zb) / 2], faces: { ny: false }, color: TINT.lit });
      // (from 0.035 past the nave's parapet line: no gold face against its end)
      goldBar(b, M.gold, [0.03, E.line, zb - za - 0.03], { at: [sx * (Wt / 2 + 0.008), He + 0.45 - E.line / 2, (za + zb) / 2 + (za > 0 ? 0.02 : -0.02)], faces: { ny: false } });
    }
  }

  // the wings' end façades (x = ±hwE): the nave's gable with a rose, the aisles' slopes
  for (const sx of [-1, 1]) {
    onWall(sx * hwE, 0, sx * Math.PI / 2, () => {
      const rE = clamp(Wn * 0.2, 0.8, 1.8);
      roseWindow(b, M, { cx: 0, cy: He - rE - 1.0, r: rE, petals: 10, frame: 0.14 });
      lancet(b, M, { x: -Wn * 0.22, y0: P + 1.0, w: 0.8, h: He - rE * 2 - 3.0, ...LG(0.04) });
      lancet(b, M, { x: Wn * 0.22, y0: P + 1.0, w: 0.8, h: He - rE * 2 - 3.0, ...LG(0.04) });
      gablePanel(b, M, { hw: Wn / 2, y0: He, rise: riseN, z: 0.02, d: 0.4, crockets: 3, finialH: 1.4, tracery: 5, rake: E.outline });
    });
  }

  // ---------------------------------------------------------------------------------------------
  // the entrance arm (toward +Z): the frontispiece, the portal, the rose, the gable
  // ---------------------------------------------------------------------------------------------
  block(-Wt / 2, Wt / 2, Wn / 2, zF, P, He, { pz: {}, px: {}, nx: {} });
  // the screen above the eaves, behind the gable
  block(-Wt / 2, Wt / 2, zF - 0.5, zF, He, Hf, { pz: {}, px: {}, nx: {}, py: {} });
  course(-Wt / 2, Wt / 2, Wn / 2, zF, He - 0.36, { nz: false });
  // the arm's roof along Z, from the crossing to the screen
  onWall(0, (zF - 0.5) / 2, Math.PI / 2, () => {
    gableRoof(b, M, { L: zF - 0.5, hs: Wt / 2, E: He, pitch: pitchN, roof: ROOF, O: -0.1, Ox: 0.02 });
  });
  // the arm's gable over the screen
  onWall(0, zF, 0, () => {
    // stepped blind lancets in gold, a glowing star over the middle one
    gablePanel(b, M, { hw: Wt / 2 + 0.05, y0: Hf, rise: riseT, z: 0.03, d: 0.55, crockets: 4, finialH: clamp(H * 0.86 - Hf - riseT, 0.5, 1.8), tracery: 5, rake: E.outline });
    starGlyph(b, M.goldGlow, 0, Hf + riseT * 0.86, 0.06, Math.min(0.32, riseT * 0.07), 0);
    // pinnacles at the screen's corners, beside the gable's foot
    for (const s of [-1, 1]) pinnacle(b, M, { x: s * (Wt / 2 - 0.12), y: Hf, z: -0.2, w: 0.34, h: 2.2, crockets: 2 });
  });
  // the frontispiece: a gabled block projecting to zP, the opening stepping in to the doors
  const { Pw, o0, step, nRings, oD, ysD } = plan;
  const ptD = 0.55;
  const riseD = archRise(oD, ptD);
  const out0 = archOffset(oD, ptD, step * nRings);
  const rise0 = archRise(out0.ow, out0.pointed);
  const yF = ysD + 0.55; // the frontispiece's shoulder
  const rakeR = Math.max(rise0 + 0.75 - (yF - ysD), Pw * 0.56); // the gable over the portal
  const yGa = yF + rakeR; // its apex
  const dz = (zP - zF) / nRings; // each step's depth

  // the great rose on the façade, between the portal's gable and the screen's top (smaller, or none,
  // where the façade is low; larger on a tall cathedral's façade)
  const rR = Math.min(clamp(Wt * clamp(0.26 + (He - 9) * 0.02, 0.26, 0.34), 1.1, 2.6), (Hf - 0.55 - yGa - 0.5) / 2);
  const yR = Hf - rR - 0.55;
  if (rR >= 0.6) {
    onWall(0, zF, 0, () => {
      roseWindow(b, M, { cx: 0, cy: yR, r: rR, petals: 12, frame: 0.2, depth: 0.16 });
      // a gold square round the rose, gold stars in its spandrels
      const q = rR + 0.42;
      const gq = E.line;
      for (const [w, h, px, py] of [[2 * q + gq, gq, 0, yR + q], [2 * q + gq, gq, 0, yR - q], [gq, 2 * q - gq, -q, yR], [gq, 2 * q - gq, q, yR]]) {
        goldBar(b, M.gold, [w, h, 0.03], { at: [px, py, 0.015], faces: { nz: false } });
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) starGlyph(b, M.gold, sx * (q - 0.3), yR + sy * (q - 0.3), 0.02, 0.2, 0);
    });
  }
  // its face
  onWall(0, zP, 0, () => {
    archPanel(b, M.marble, {
      outline: [[-Pw / 2, P], [Pw / 2, P], [Pw / 2, yF], [0, yGa], [-Pw / 2, yF]],
      y0: P, ow: out0.ow, ySill: P, ys: ysD, pointed: out0.pointed, n: 10, d: dz, uOff: 0.25,
    });
    // the gable's coping, crockets and finial (its face is the panel's)
    gablePanel(b, M, { hw: Pw / 2, y0: yF, rise: rakeR, z: 0.0, d: 0.3, crockets: 3, finialH: rR >= 0.6 ? clamp(yR - rR - 0.45 - yGa, 0.45, 1.0) : 1.0, back: false, face: false, coping: 0.15, rake: E.outline });
    // the outer archivolt's gold outline
    goldPath(b, M.gold, archPoints(out0.ow, ysD, out0.pointed, 10).map(([px, py]) => [px, py, 0.006]), { w: E.outline, n: [0, 0, 1] });
  });
  // the archivolts: each step's face, its reveal, a gold line; colonnettes in the jambs
  for (let k = 1; k <= nRings; k++) {
    const o = archOffset(oD, ptD, step * (nRings - k));
    const zk = zP - dz * k;
    onWall(0, zk, 0, () => {
      archBand(b, M.smooth, { y0: P, ys: ysD, ow: o.ow, pointed: o.pointed, n: 10, w: step, z: 0, inner: k < nRings ? dz : 0, color: k === nRings ? TINT.deep : TINT.reveal, innerColor: TINT.soffit });
      const ga = { ow: o.ow + 2 * step - 0.1, pointed: archOffset(oD, ptD, step * (nRings - k + 1) - 0.05).pointed };
      goldPath(b, M.gold, archPoints(ga.ow, ysD, ga.pointed, 10).map(([px, py]) => [px, py, 0.004]), { w: 0.035, n: [0, 0, 1], color: TINT.goldDeep });
    });
    for (const s of [-1, 1]) colonnette(b, M, s * (o.ow / 2 + step * 0.5), zk + 0.02, P, ysD, 0.065);
  }
  // the frontispiece's sides and its little roof back to the façade
  for (const s of [-1, 1]) {
    const xs = s * Pw / 2;
    quadFacing(b, M.marble, [[xs, P, zF], [xs, P, zP], [xs, yF, zP], [xs, yF, zF]], [s, 0, 0], (p) => [p[2] / 2, (p[1] - P) / 2]);
    // the roof: from the rake back to the façade
    const n = [s * Math.sin(Math.atan2(rakeR, Pw / 2)), Math.cos(Math.atan2(rakeR, Pw / 2)), 0];
    quadFacing(b, ROOF, [[xs, yF, zP], [0, yGa, zP], [0, yGa, zF], [xs, yF, zF]], n, (p) => [p[2] / 2, Math.hypot(Pw / 2 - Math.abs(p[0]), p[1] - yF) / 2]);
  }
  // the flanking pinnacle-buttresses
  for (const s of [-1, 1]) {
    const px = s * (Pw / 2 + 0.06);
    b.box(M.smooth, [0.42, yF + rakeR * 0.55 - P, 0.42], { at: [px, (P + yF + rakeR * 0.55) / 2, zP - 0.1], faces: { ny: false }, cutsT: FOOT_CUTS, color: TINT.lit });
    goldBar(b, M.gold, [0.46, E.min, 0.46], { at: [px, ysD, zP - 0.1], faces: { ny: false } });
    pinnacle(b, M, { x: px, y: yF + rakeR * 0.55, z: zP - 0.1, w: 0.42, h: 1.7, crockets: 2 });
  }
  // the doors: two gold leaves with raised panels, the lintel, the tympanum and its glowing star
  {
    const zd = zF;
    const lintel = ysD - 0.26;
    const lw = oD / 2;
    for (const s of [-1, 1]) {
      const cx = s * lw / 2;
      b.box(M.gold, [lw - 0.02, lintel - P, 0.08], { at: [cx, (P + lintel) / 2, zd + 0.04], faces: { nz: false, ny: false }, color: [0.86, 0.78, 0.62] });
      for (const [t0, t1] of [[0.08, 0.46], [0.54, 0.92]]) {
        const ya = P + (lintel - P) * t0, yb = P + (lintel - P) * t1;
        b.box(M.gold, [lw * 0.64, yb - ya, 0.03], { at: [cx, (ya + yb) / 2, zd + 0.095], faces: { nz: false, ny: false }, color: [1.04, 0.98, 0.86] });
      }
      // a ring handle
      b.lathe(M.gold, [{ y: P + (lintel - P) * 0.5 - 0.09, r: 0.02 }, { y: P + (lintel - P) * 0.5, r: 0.07 }, { y: P + (lintel - P) * 0.5 + 0.09, r: 0.02 }], { segments: 6, smooth: false, at: [s * 0.14, 0, zd + 0.13] });
    }
    // the seam
    b.box(M.smooth, [0.04, lintel - P, 0.02], { at: [0, (P + lintel) / 2, zd + 0.09], faces: { nz: false }, color: TINT.dark });
    b.box(M.smooth, [oD + 0.04, 0.26, 0.16], { at: [0, lintel + 0.13, zd + 0.06], faces: { nz: false }, color: TINT.lit });
    goldBar(b, M.gold, [oD + 0.06, E.line, 0.03], { at: [0, lintel + 0.0025 + E.line / 2, zd + 0.15], faces: { ny: false } });
    // the tympanum: polished marble in the head, the compass star in glowing gold on it
    const head = archPoints(oD, ysD, ptD, 10);
    b.poly(M.smooth, head.slice().reverse().map(([px, py]) => [px, py, zd + 0.005]), { uAxis: [1, 0, 0], vAxis: [0, 1, 0], normal: [0, 0, 1], color: [0.9, 0.9, 0.95] });
    const R = Math.min(riseD * 0.36, oD * 0.2);
    starGlyph(b, M.goldGlow, 0, ysD + riseD * 0.42, zd + 0.03, R, 0);
  }
  // the porch floor and the steps (walk rects below), white with gold nosings
  const { stepW, stepD, nSteps } = plan;
  // (the porch floor 0.003 under the top step, where they overlap: no coplanar tops; the walk rect stays at P)
  b.box(M.smooth, [o0, P - 0.003, zP - zF + 0.02], { at: [0, (P - 0.003) / 2, (zF + zP) / 2], faces: { ny: false }, color: [0.96, 0.96, 0.98] });
  for (let k = 0; k < nSteps; k++) {
    const top = P - (P / nSteps) * k;
    const z0 = zP + stepD * k;
    b.box(M.smooth, [stepW + 0.3 * k, top, stepD + 0.02], { at: [0, top / 2, z0 + stepD / 2], faces: { ny: false, nz: false }, color: [0.97, 0.97, 0.99] });
    goldBar(b, M.gold, [stepW + 0.3 * k + 0.01, 0.06, 0.03], { at: [0, top - 0.033, z0 + stepD + 0.005], faces: { ny: false } });
  }
  // the portal lamps: gold lanterns on slender posts beside the steps
  const { lampX, lampZ, lampY } = plan;
  for (const s of [-1, 1]) {
    const lx = s * lampX;
    b.box(M.smooth, [0.5, 0.3, 0.5], { at: [lx, 0.15, lampZ], faces: { ny: false }, color: TINT.lit });
    b.lathe(M.smooth, [{ y: 0.3, r: 0.12 }, { y: lampY - 0.32, r: 0.08 }], { segments: 8, smooth: true, at: [lx, 0, lampZ], color: TINT.lit });
    goldRing(b, M.gold, { x: lx, z: lampZ, y: 0.3, h: 0.06, r: 0.12, segments: 8, anchor: 'foot' });
    goldRing(b, M.gold, { x: lx, z: lampZ, y: lampY - 0.36, h: 0.06, r: 0.1, segments: 8 });
    // the lantern: a glowing core in a gold cage under a gold cap
    b.box(M.goldGlow, [0.2, 0.34, 0.2], { at: [lx, lampY, lampZ], faces: { ny: false, py: false } });
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) goldBar(b, M.gold, [0.0525, 0.42, 0.0525], { at: [lx + cx * 0.115, lampY, lampZ + cz * 0.115] });
    b.lathe(M.gold, [{ y: lampY + 0.2, r: 0.2 }, { y: lampY + 0.36, r: 0.03 }], { segments: 4, phase: Math.PI / 4, smooth: true, capBottom: true, at: [lx, 0, lampZ] });
    goldBar(b, M.gold, [0.28, 0.06, 0.28], { at: [lx, lampY - 0.2, lampZ] });
    finialTip(b, M, lx, lampY + 0.34, lampZ, lampY + 0.62);
  }

  // ---------------------------------------------------------------------------------------------
  // the twin towers
  // ---------------------------------------------------------------------------------------------
  const y1 = Ha + 0.4;
  const y2 = He + 0.3;
  const { Tb, y3, apexT } = plan;
  for (const s of [-1, 1]) {
    const cx = s * tx;
    const x0 = cx - Tw / 2, x1 = cx + Tw / 2;
    const z0 = zT - Tw, z1 = zT;
    block(x0, x1, z0, z1, P, y2, { py: false });
    course(x0, x1, z0, z1, y1 - 0.08, {});
    course(x0, x1, z0, z1, y2 - 0.1, {});
    // arcade friezes in gold under the string courses, on the front and the outer side
    for (const [wx, wz, yaw] of [[cx, zT, 0], [cx + s * Tw / 2, tz, s * Math.PI / 2]]) {
      onWall(wx, wz, yaw, () => {
        const fx = Tw / 2 - 0.62;
        arcadeFrieze(b, M, { x0: -fx, x1: fx, y: y1 - 0.3, n: Math.max(3, Math.round(fx * 2 / 0.42)) });
        arcadeFrieze(b, M, { x0: -fx, x1: fx, y: y2 - 0.32, n: Math.max(3, Math.round(fx * 2 / 0.42)) });
      });
    }
    // angle buttresses at the front corners, rising in three stages (the inner ones past the
    // tower's middle stage into pinnacles flanking the rose)
    for (const corner of [-1, 1]) {
      const bx = cx + corner * Tw / 2;
      const out = corner * s > 0; // the outer corner
      // facing +Z at the corner
      onWall(bx - corner * 0.3, zT, 0, () => {
        // (gold piping up the front)
        if (out) {
          buttress(b, M, { w: 0.52, y0: 0, stages: [[y1 * 0.55, 0.62], [y1 + 0.6, 0.44], [y2 - 0.3, 0.24]], cap: 'slope', pipe: true });
        } else {
          const top = buttress(b, M, { w: 0.5, y0: 0, stages: [[y1 * 0.55, 0.42], [y1 + 0.6, 0.32], [y2 + 0.9, 0.26]], cap: 'flat', pipe: true });
          pinnacle(b, M, { x: 0, y: top.top, z: top.proj / 2, w: 0.36, h: 2.6, crockets: 2 });
        }
      });
      if (out) {
        onWall(bx, z1 - 0.3, corner * Math.PI / 2, () => {
          buttress(b, M, { w: 0.52, y0: 0, stages: [[y1 * 0.55, 0.62], [y1 + 0.6, 0.44], [y2 - 0.3, 0.24]], cap: 'slope' });
        });
      }
    }
    // the lower stage: a tall lancet on the front and the outer side
    onWall(cx, zT, 0, () => {
      // (0.31 shorter than 523da2d's: the bold surround's crown stays under the arcade frieze's bar, y1 − 0.55)
      lancet(b, M, { x: 0, y0: P + 1.05, w: Math.min(1.15, Tw * 0.36), h: y1 - P - 1.91, ...LG(0.06), mullion: Tw > 2.9 });
    });
    onWall(cx + s * Tw / 2, tz, s * Math.PI / 2, () => {
      lancet(b, M, { x: 0, y0: P + 1.05, w: Math.min(1.0, Tw * 0.3), h: y1 - P - 1.89, ...LG(0.05) });
    });
    // the middle stage: twin tall lancets on the front and the outer side
    for (const [wx, wz, yaw, L] of [[cx, zT, 0, Tw], [cx + s * Tw / 2, tz, s * Math.PI / 2, Tw]]) {
      onWall(wx, wz, yaw, () => {
        const w2 = Math.min(0.62, L * 0.2);
        // (their sills 0.03 past the surrounds: the two sills stay apart, ≈ 0.04 u)
        // (0.15 shorter than 523da2d's: the crowns under the upper frieze's bar, y2 − 0.57)
        for (const o of [-1, 1]) lancet(b, M, { x: o * L * 0.17, y0: y1 + 0.55, w: w2, h: y2 - y1 - 1.4, ...LG(0.03), sillOut: 0.03 });
      });
    }
    // the belfry: a slimmer stage of tall lancets on all four sides, under a parapet
    block(cx - Tb / 2, cx + Tb / 2, tz - Tb / 2, tz + Tb / 2, y2, y3, { py: {} });
    for (let k = 0; k < 4; k++) {
      const yaw = (k * Math.PI) / 2;
      onWall(cx + Math.sin(yaw) * Tb / 2, tz + Math.cos(yaw) * Tb / 2, yaw, () => {
        const w3 = Math.min(0.9, Tb * 0.3);
        lancet(b, M, { x: 0, y0: y2 + 0.4, w: w3, h: y3 - y2 - 0.85, ...LG(0.05), mullion: w3 > 0.7 });
      });
    }
    course(cx - Tb / 2, cx + Tb / 2, tz - Tb / 2, tz + Tb / 2, y3 - 0.05, {}, 0.1);
    // corner pinnacles on the parapet, the needle spire
    for (const cxs of [-1, 1]) for (const czs of [-1, 1]) {
      pinnacle(b, M, { x: cx + cxs * (Tb / 2 - 0.12), y: y3 + 0.1, z: tz + czs * (Tb / 2 - 0.12), w: 0.32, h: Math.min(3.8, (apexT - y3) * 0.46), crockets: 3, facets: 8 });
    }
    // (the needle ≈ 7 : 1 or thinner: its radius from its length, at most the belfry's; a gilded tip)
    const rT = Math.min(Tb / 2 * 0.86, (apexT - y3) * 0.075);
    needleSpire(b, M, {
      x: cx, z: tz, y0: y3 + 0.1, r: rT, top: apexT, facets: 8, bands: [0.1, 0.26, 0.44, 0.62], crockets: 5, gablets: 4, star: true, flare: 0.06, profile: 'needle',
      gild: clamp((apexT - y3) * 0.12, 1.2, 4.5), bandH: clamp(rT * 0.3, 0.16, 0.3), bandMat: M.goldGlow,
    });
  }

  // ---------------------------------------------------------------------------------------------
  // the choir arm (toward −Z) and its apse
  // ---------------------------------------------------------------------------------------------
  block(-Wt / 2, Wt / 2, zAc, -Wn / 2, P, He, { pz: false, nz: false, px: {}, nx: {} });
  course(-Wt / 2, Wt / 2, zAc, -Wn / 2, He - 0.36, { pz: false, nz: false });
  onWall(0, (zAc - Wn / 2) / 2, Math.PI / 2, () => {
    gableRoof(b, M, { L: -Wn / 2 - zAc + 0.02, hs: Wt / 2, E: He, pitch: pitchN, roof: ROOF, O: -0.1, Ox: 0, crest: true });
  });
  for (const s of [-1, 1]) {
    onWall(s * Wt / 2, (zAc - Wn / 2) / 2, s * Math.PI / 2, () => {
      if (He - Hc - 0.8 > 0.9) lancet(b, M, { x: 0, y0: Hc + 0.2, w: 0.9, h: He - Hc - 0.8, ...LG(0.04), depth: 0.08 });
    });
  }
  const apseSegs = 4;
  const apse = ringWall(b, M, { cx: 0, cz: zAc, r: rA, y0: 0, y1: He, a0: 0, a1: Math.PI, segs: apseSegs, lancets: { w: 0.85, h: He - P - 2.4, y0: P + 1.3, ...LG(0.04) } });
  coneRoof(b, M, { cx: 0, cz: zAc, y0: He, r: rA + 0.2, h: riseT + 0.2 * Math.tan(pitchN), a0: 0, a1: Math.PI, segs: apseSegs, roof: ROOF });
  // radiating buttresses at the apse's vertices, with pinnacles
  for (let k = 1; k < apseSegs; k++) {
    const a = (k / apseSegs) * Math.PI;
    const vx = Math.cos(a) * rA, vz = zAc - Math.sin(a) * rA;
    onWall(vx, vz, Math.atan2(Math.cos(a), -Math.sin(a)), () => {
      const top = buttress(b, M, { w: 0.46, y0: 0, stages: [[He * 0.4, 0.8], [He * 0.75, 0.55], [He + 0.4, 0.36]], cap: 'flat' });
      pinnacle(b, M, { x: 0, y: top.top, z: top.proj / 2, w: 0.34, h: 1.9, crockets: 1 });
    });
  }
  void apse;

  // ---------------------------------------------------------------------------------------------
  // the crossing: the lantern and the great central spire (its tip at (0, H, 0))
  // ---------------------------------------------------------------------------------------------
  // the lantern: an octagon of tall lancets over the crossing, eight corner shafts rising into tall
  // pinnacles (a crown round the spire), a parapet; on it a slim drum of lancets under a cornice,
  // and from the drum the great needle
  const { rL, Hl } = plan; // the lantern's octagon (to its vertices) and its top
  const yL0 = He - 0.4;
  const phL = facePhase(8);
  const lw = 2 * rL * Math.sin(Math.PI / 8);
  const yLw = Math.max(He + 0.6, ridgeN - 1.5); // the lancets' sills (above the roofs' valleys)
  // (a tall lantern — a tall cathedral's — in two stages of lancets over a gold-lined course)
  const lanH = Hl - 0.5 - yLw;
  const yMid = lanH > 7 ? yLw + lanH * 0.5 : null;
  const lanW = Math.min(1.0, lw * 0.4);
  // (the lantern's lancets outlined GOLD_EDGE.min, the drum's: behind the crown's gilded pinnacles and
  // the turrets' needles the outline class flickered — the front walk +3.7 points over the rest of the
  // gilding at render scale 1 —, and from the vistas both read under 2 px)
  const sides = ringWall(b, M, {
    cx: 0, cz: 0, r: rL, y0: yL0, y1: Hl, a0: phL, a1: phL + Math.PI * 2, segs: 8,
    lancets: { w: lanW, h: yMid === null ? lanH : yMid - 0.35 - yLw, y0: yLw, ...LG(0.04, E.min) },
  });
  if (yMid !== null) {
    for (const sd of sides) {
      b.push([sd.x, 0, sd.z], sd.yaw);
      lancet(b, M, { x: 0, y0: yMid + 0.35, w: Math.min(lanW, sd.len * 0.6), h: Hl - 0.5 - (yMid + 0.35), ...LG(0.04, E.min) });
      b.pop();
    }
    b.lathe(M.smooth, [{ y: yMid - 0.12, r: rL + 0.02 }, { y: yMid - 0.02, r: rL + 0.1 }, { y: yMid + 0.1, r: rL + 0.1 }, { y: yMid + 0.1, r: rL - 0.1 }], { segments: 8, phase: phL, smooth: false, color: TINT.lit });
    goldRing(b, M.gold, { y: yMid + 0.04, h: 0.05, r: rL + 0.1, proud: 0.02, segments: 8, phase: phL, anchor: 'top' });
  }
  // the crown: eight shafts rising into pinnacles (taller over a tall lantern: a bundle of needles)
  const pinH = Math.min(Math.max(clamp((H - Hl) * 0.46, 2.2, 4.8), Math.min((H - Hl) * 0.26, 7.5)), (H - Hl) * 0.62);
  const pinW = clamp(pinH * 0.07, 0.3, 0.5);
  for (let k = 0; k < 8; k++) {
    const a = phL + (k / 8) * Math.PI * 2;
    const vx = Math.cos(a) * (rL + 0.06), vz = -Math.sin(a) * (rL + 0.06);
    b.lathe(M.smooth, [{ y: yL0, r: 0.24 }, { y: Hl + 0.5, r: 0.22 }], { segments: 8, phase: facePhase(8), smooth: false, at: [vx, 0, vz], color: TINT.lit });
    goldRing(b, M.gold, { x: vx, z: vz, y: yLw - 0.1, h: 0.06, r: 0.24, segments: 8, phase: facePhase(8) });
    if (yMid !== null) goldRing(b, M.gold, { x: vx, z: vz, y: yMid - 0.03, h: 0.06, r: 0.23, segments: 8, phase: facePhase(8) });
    // gold crockets climbing the shaft's outer arris (every ≈ 1.3 u, between the lancets' sills and
    // the parapet)
    const nK = Math.max(2, Math.round((Hl - yLw) / 1.3));
    const ox = Math.cos(a), oz = -Math.sin(a);
    for (let i = 0; i < nK; i++) {
      const yy = yLw + 0.45 + ((Hl - 0.65 - yLw) * (i + 0.5)) / nK;
      const rr = 0.24 - (0.02 * (yy - yL0)) / (Hl + 0.5 - yL0);
      knop(b, M.gold, [vx + ox * rr, yy, vz + oz * rr], [ox, 0, oz], 0.16);
    }
    pinnacle(b, M, { x: vx, y: Hl + 0.5, z: vz, w: pinW, h: pinH, crockets: 3, facets: 8 });
  }
  b.lathe(M.smooth, [{ y: Hl - 0.12, r: rL + 0.02 }, { y: Hl + 0.05, r: rL + 0.14 }, { y: Hl + 0.36, r: rL + 0.14 }, { y: Hl + 0.36, r: rL - 0.2 }], { segments: 8, phase: phL, smooth: false, color: TINT.lit });
  goldRing(b, M.gold, { y: Hl + 0.3, h: 0.05, r: rL + 0.14, proud: 0.02, segments: 8, phase: phL, anchor: 'top' });
  goldRing(b, M.gold, { y: yLw - 0.15, h: 0.06, r: rL, proud: 0.05, segments: 8, phase: phL });
  // the lantern's roof: a low octagonal slope from the parapet up to the drum
  const rD = rL * 0.5; // the drum
  b.lathe(ROOF, [{ y: Hl + 0.3, r: rL - 0.18 }, { y: Hl + 0.95, r: rD + 0.05 }], { segments: 8, phase: phL, smooth: false, normalUp: 0.1 });
  const Hd = Hl + 0.3 + clamp((H - Hl) * 0.14, 0.6, 2.6); // the drum's top
  b.lathe(M.smooth, [{ y: Hl + 0.6, r: rD }, { y: Hd, r: rD * 0.97 }], { segments: 8, phase: phL, smooth: false, color: TINT.lit });
  {
    const ap = rD * 0.97 * Math.cos(Math.PI / 8) + 0.004;
    const dw = Math.min(0.5, 2 * rD * Math.sin(Math.PI / 8) * 0.48);
    for (let k = 0; k < 8; k++) {
      const a = phL + ((k + 0.5) / 8) * Math.PI * 2;
      onWall(Math.cos(a) * ap, -Math.sin(a) * ap, a + Math.PI / 2, () => {
        lancet(b, M, { x: 0, y0: Hl + 1.05, w: dw, h: Hd - Hl - 1.4, ...LG(0.035, E.min), depth: 0.06 });
      });
    }
  }
  b.lathe(M.smooth, [{ y: Hd - 0.04, r: rD * 0.97 }, { y: Hd + 0.12, r: rD * 1.16 }, { y: Hd + 0.28, r: rD * 1.16 }, { y: Hd + 0.28, r: rD * 0.7 }], { segments: 8, phase: phL, smooth: false, color: TINT.lit });
  goldRing(b, M.gold, { y: Hd + 0.22, h: 0.05, r: rD * 1.16, proud: 0.02, segments: 8, phase: phL, anchor: 'top' });
  // (≈ 7 : 1 or thinner: the radius from the needle's length, at most the drum's; a gilded tip)
  const rC = Math.min(rD * 0.9, (H - Hd) * 0.07);
  needleSpire(b, M, {
    x: 0, z: 0, y0: Hd + 0.28, r: rC, top: H, facets: 8, bands: [0.08, 0.22, 0.38, 0.56], crockets: 6, gablets: 4, star: true, flare: 0.06, finial: 1.5, profile: 'needle',
    gild: clamp((H - Hd) * 0.12, 1.2, 5), bandH: clamp(rC * 0.3, 0.18, 0.32), bandMat: M.goldGlow,
  });

  // ---------------------------------------------------------------------------------------------
  // the secondary spires: slender turrets with needles, in pairs (an odd one behind the apse)
  // ---------------------------------------------------------------------------------------------
  let jit = 0;
  plan.slots.forEach((s, i) => {
    if (i % 2 === 0) jit = rng.range(-0.35, 0.35);
    const top = Math.min(H - 1.2, s.top + jit);
    // a long needle: four gold bands (a short one three), a straighter (lance-like) taper and a
    // gilded tip; gold piping up a shaft that shows (a corner's from the ground, a tall one's over
    // the ridge)
    const L = top - s.yT;
    turret(b, M, {
      x: s.x, z: s.z, y0: s.y0, r: s.r, yT: s.yT, top, rings: s.y0 < 1 ? 3 : 2, slits: s.y0 < 1 ? 3 : 2, crockets: 3,
      bands: L >= 16 ? [0.12, 0.3, 0.48, 0.66] : [0.16, 0.4, 0.62], curve: clamp(1.65 - (L - 8) * 0.03, 1.05, 1.65),
      pipes: s.y0 < 1 || s.yT > ridgeN + 2,
      gild: clamp(L * 0.13, 1.2, 4.5), bandH: clamp(s.r * 0.32, 0.16, 0.28), bandMat: M.goldGlow, ringH: 0.12,
    });
  });
  // pinnacles on the parapets' corners at the wings' ends, where no turret stands
  const freeAt = (px, pz) => !plan.slots.some((t) => Math.hypot(t.x - px, t.z - pz) < 0.8);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const nx = sx * (hwE - 0.15), nz = sz * (Wn / 2 - 0.11);
    if (freeAt(nx, nz)) pinnacle(b, M, { x: nx, y: He + 0.5, z: nz, w: 0.34, h: 2.0, crockets: 2 });
    const ax = sx * (hwE - 0.12), az = sz * (zA - 0.1);
    if (freeAt(ax, az)) pinnacle(b, M, { x: ax, y: Ha + 0.36, z: az, w: 0.3, h: 1.6, crockets: 1 });
  }

  // ---------------------------------------------------------------------------------------------
  // place it: colliders, walk rects, lamps, glow
  // ---------------------------------------------------------------------------------------------
  const group = f.finish(b, 'cathedral', x, y, z, rotation);
  // (the footprint's boxes follow the cathedral when it is turned by other than a quarter turn)
  const fp = cathedralFootprint(opts);
  /** @type {import('../TileMap.js').Collider[]} */
  const colliders = fp.boxes.flatMap((r) => f.boxColliders(group, r.minX, r.maxX, r.minZ, r.maxZ));
  for (const c of fp.circles) {
    const p = f.world(group, { x: c.x, y: 0, z: c.z });
    colliders.push({ type: 'circle', x: p.x, z: p.z, r: c.r });
  }
  const walkRects = fp.walk.flatMap((r) => f.localRects(group, r.minX, r.maxX, r.minZ, r.maxZ).map((q) => ({ ...q, y: y + r.dy })));
  const lights = [-1, 1].map((s) => ({
    position: f.world(group, { x: s * lampX, y: lampY, z: lampZ }),
    color: '#ffd9a0', intensity: 9, distance: 10, flicker: 0.04, nightOnly: true,
  }));
  return f.result(group, {
    colliders,
    walkRects,
    lights,
    emissives: [glow(M.glass, 'glass'), glow(M.goldGlow, 'gold')],
  });
}

/** A short gold needle with a knop (a lamp's or a small cap's tip) ending at `top`. */
function finialTip(b, M, x, y, z, top) {
  b.lathe(M.gold, [{ y, r: 0.04 }, { y: top, r: 0.005 }], { segments: 4, smooth: true, at: [x, 0, z], vScale: 1e6, vOff: GOLD_MID_V * 1e6 });
  b.lathe(M.gold, [{ y: y + 0.04, r: 0.02 }, { y: y + 0.09, r: 0.07 }, { y: y + 0.14, r: 0.02 }], { segments: 6, smooth: true, at: [x, 0, z] });
}
