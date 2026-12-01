/**
 * GoldTrim.js — the sky city's gold trims (docs/contracts/SKY_CITY.md §2, §14; the gilding pass:
 * about twice the gold, where the painting has it — outlines, cornices, caps, rims, ribs — in lines
 * wide enough to hold, shaded as polished amber mouldings beside crisp marble).
 *
 * Four helpers emit gold into a MeshBuilder in its **current transform**, from MeshBuilder calls that
 * exist (`b.quad` with per-corner normals, nothing else), so a trim lands in the `sky_gold` batch like
 * every gold part (no new material, texture, program or random draw):
 *  - `goldStrip` — one quad between two long edges (a rib, a rail top, a cap's face);
 *  - `goldPath` — a band of width `w` outward of a polyline in a plane (arch and window outlines,
 *    gable rakes, archivolts), mitred at its joints, with its outer (and inner) edge face if asked;
 *  - `goldBar` — a box-shaped trim (courses, parapet lines, caps, piping), faces as `MeshBuilder.box`;
 *  - `goldBand` — a band round a shaft (rings, collars, a planter's rim), smooth round, with a flat top.
 *
 * **Rim normals.** A flat gold strip shaded with its face's normal shows one value of the sheen's
 * studio. Each strip's two long edges carry normals tilted `round`° (`GOLD_EDGE.round`) toward their
 * own side, in the strip's plane and square to its length — the lower edge of a strip on a wall down
 * and out (a lip), the upper up and out (a crown) —, so the strip shades as a half-round moulding: a
 * highlight line along its crown, the amber turned-away side along its lip. A box trim's long faces are
 * such strips (where two meet at a right-angled arris their normals lean together, 90° − 2 × round
 * apart — at 40° a 10° crease: a rounded arris); its square faces (the ends, a cap's top) stay flat.
 * No vertex moves: the silhouette is the box's, the strip's, the band's.
 *
 * **UVs.** Every vertex reads `sky_gold` on one texel row, its row 5 (`GOLD_MID_V`: the centre of the
 * even mid gold, never a texel boundary; no painted white-gold glint lives on it) — a glowing gold
 * trim `sky_gold_glow`'s even row 2 (`GOLD_GLOW_V`, option `v`), a pale gold line `sky_gold`'s even
 * bright row 1 (`GOLD_PALE_V`) —, with u along the
 * length at the texture's own density (16 texels per unit). The normal map's relief is constant along
 * that row, so the rim normals alone carry the band's profile; the sheen's texel footprint is the
 * length's (SKY_CITY.md §13.3: the metal's sub-pixel fallback).
 *
 * **Widths** (`GOLD_EDGE`): classes the builders pick per call site, never a multiplier — `outline`
 * for the window, arch and gable outlines and the portal's archivolt on the cathedral, its towers and
 * belfries (≥ 3 px at the front, the Court and the Court at eye level); `line` for courses, parapets,
 * fascias, string courses and bands; `min`, the narrowest gold edge a building the vistas see may
 * have. Rails and balusters, piping, the rose window, crockets and knops keep their own widths.
 *
 * Vertex counts: `goldStrip` 4, `goldPath` 4 a segment (and 4 a segment per edge face), `goldBar` 4 a
 * face (as `MeshBuilder.box` without cuts), `goldBand` 8 a segment (`goldRing`'s: the outer face and
 * the flat top — the rounded profile needs no middle ring, the normals interpolate through level).
 */

/**
 * @import { MeshBuilder } from '../props/MeshBuilder.js'
 * @import { Material } from 'three'
 * @import { Rotation } from '../props/MeshBuilder.js'
 */

/** @typedef {number[]} V3 */

/**
 * The `sky_gold` texture's v at its canvas row 5's centre (rows 5–6 are the even mid gold, index 5,
 * `#d6a244`; 0.625 is the boundary between rows 5 and 6): every gold trim reads that one row.
 */
export const GOLD_MID_V = 0.65625;

/**
 * The `sky_gold_glow` texture's v at its canvas row 2's centre (index 6 at emission 0.85: an even
 * glowing line; its row 5, `GOLD_MID_V`, is the top row of its rune glyphs): a glowing gold trim's
 * row (`GoldRimOptions.v`), e.g. a needle's glowing collar band.
 */
export const GOLD_GLOW_V = 0.84375;

/**
 * The `sky_gold` texture's v at its canvas row 1's centre (the even bright gold, index 7, `#f5ce78`:
 * no painted white-gold glint on it — row 9, Civic.js's `GOLD_BRIGHT_V`, carries two): a pale gold
 * line's row (`GoldRimOptions.v`), e.g. the needles' ribs up their arrises (Gothic.js `NEEDLE_RIB`).
 */
export const GOLD_PALE_V = 0.90625;

/**
 * The gold edges' width classes (u) and the rim normals' tilt (degrees). The builders pick a class per
 * call site; nothing multiplies them.
 *  - outline: window, arch and gable outlines and the portal's outer archivolt on the cathedral, its
 *    towers and belfries — a median ≥ 3 px at the front, the Court and the Court at eye level (on the
 *    cathedral's front, render scale 1: 4, 3 and 5 px; 2 px at the Grand Viaduct's vista)
 *  - line: courses, parapets, fascias, string courses, bands (2, 2 and 3 px there; a course 0.14 tall
 *    holds at most 0.12 of it)
 *  - min: no gold edge on a building the vistas see is narrower (1.8 px at 20 px/u, 1.3 px at render
 *    scale 0.7)
 *  - round: the rim normals' tilt either side of a strip (a half-round moulding)
 * @type {Readonly<{ outline: number, line: number, min: number, round: number }>}
 */
export const GOLD_EDGE = Object.freeze({ outline: 0.2, line: 0.13, min: 0.09, round: 40 });

/** A box face whose long side is at least this many times its short one is a rim strip (else flat). */
const RIM_ASPECT = 2;
const DEG = Math.PI / 180;

/** @param {V3} a @param {V3} b @returns {V3} */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param {V3} a @param {V3} b @returns {V3} */
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** @param {V3} a @param {number} k @returns {V3} */
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
/** @param {V3} a @param {V3} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param {V3} a @param {V3} b @returns {V3} */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** @param {V3} a @returns {V3} */
const unit = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** `n` tilted toward the unit vector `d` by the angle whose tangent is `k`. @param {V3} n @param {V3} d @param {number} k */
const tilt = (n, d, k) => unit(add(n, mul(d, k)));
/** The component of `d` square to the unit vectors `t` and `n`, normalised. @param {V3} d @param {V3} t @param {V3} n */
const across = (d, t, n) => {
  const dt = dot(d, t), dn = dot(d, n);
  return unit([d[0] - dt * t[0] - dn * n[0], d[1] - dt * t[1] - dn * n[1], d[2] - dt * t[2] - dn * n[2]]);
};
/** @param {number} [deg] */
const slope = (deg) => Math.tan((deg ?? GOLD_EDGE.round) * DEG);

/**
 * One gold quad wound to face `n` (MeshBuilder's front: counter-clockwise), every corner on the row `v`.
 * @param {MeshBuilder} b @param {Material} mat @param {V3[]} pts 4 corners in order round the quad
 * @param {V3[]} nrm their normals @param {number[]} us their u @param {V3} n @param {number[]} [color]
 * @param {number} [v] the texel row's v (`GOLD_MID_V`)
 */
function rimQuad(b, mat, pts, nrm, us, n, color, v = GOLD_MID_V) {
  const order = dot(cross(sub(pts[1], pts[0]), sub(pts[3], pts[0])), n) < 0 ? [0, 3, 2, 1] : [0, 1, 2, 3];
  b.quad(mat, order.map((i) => pts[i]), order.map((i) => [us[i], v]), { normals: order.map((i) => nrm[i]), color });
}

/**
 * @typedef {object} GoldRimOptions
 * @property {number} [round] the rim normals' tilt (degrees; `GOLD_EDGE.round`)
 * @property {number[]} [color] the vertex tint (else the builder's)
 * @property {number} [v] the texel row every vertex reads (`GOLD_MID_V`; `GOLD_GLOW_V` for a glowing
 *   gold trim)
 */

/**
 * A gold strip: the quad between the long edges a0 → a1 and b0 → b1 (the corners in order round it:
 * a0, a1, b1, b0), facing `n`; each long edge's normals tilted `round`° toward its own side (in the
 * strip's plane, square to its length); u along the length from the a0–b0 end (+ `u0` u), v on the
 * mid row.
 * @param {MeshBuilder} b
 * @param {string|Material} gold
 * @param {V3} a0 @param {V3} a1 @param {V3} b1 @param {V3} b0
 * @param {V3} n the strip's facing (need not be unit)
 * @param {GoldRimOptions & { u0?: number }} [o]
 */
export function goldStrip(b, gold, a0, a1, b1, b0, n, o = {}) {
  const mat = b.mat(gold);
  const U = b.units(mat)[0];
  const k = slope(o.round);
  const nn = unit(n);
  const tA = unit(sub(a1, a0)), tB = unit(sub(b1, b0));
  const m0 = mul(add(a0, b0), 0.5);
  const t = unit(sub(mul(add(a1, b1), 0.5), m0));
  const u = (p) => ((o.u0 ?? 0) + dot(sub(p, m0), t)) / U;
  const nrm = [
    tilt(nn, across(sub(a0, b0), tA, nn), k), tilt(nn, across(sub(a1, b1), tA, nn), k),
    tilt(nn, across(sub(b1, a1), tB, nn), k), tilt(nn, across(sub(b0, a0), tB, nn), k),
  ];
  rimQuad(b, mat, [a0, a1, b1, b0], nrm, [u(a0), u(a1), u(b1), u(b0)], nn, o.color, o.v);
}

/**
 * @typedef {object} GoldPathOptions
 * @property {number} w the band's width (outward of the polyline, square to it; mitred at the joints)
 * @property {V3} n the plane's normal (the band faces it)
 * @property {boolean} [closed] the polyline closes (last point → first)
 * @property {number} [edge] the outer edge's face that deep (from the plane back along −n, facing out)
 * @property {number} [inner] the inner edge's face that deep (facing in)
 * @property {V3} [cut0] an open path's first end cut along this direction in the plane (default square
 *   to the first segment): the outer corner lies on the line from the first point along it
 * @property {V3} [cut1] the last end's, likewise
 * @property {number} [u0] u at the first point (u)
 */

/**
 * A gold band of width `w` outward of a polyline in a plane — an arch's or a window's outline (traced
 * up its left jamb, over the head, down the right one), a gable's rakes (foot, apex, foot), an
 * archivolt. "Outward" is n × the direction of travel: to the left of it seen from the front, away
 * from the arcs' centres for an arch traced left to right over its crown. The joints are mitred (the
 * outer corner on the bisector), so concentric outlines nest exactly; the inner edge is the polyline
 * itself. The inner edge's normals are tilted in, the outer's out (the edge faces': toward the front
 * at the plane, toward the back at their depth); the joints share their normals, so an arch shades
 * continuously. u along the polyline's length, v on the mid row.
 * @param {MeshBuilder} b
 * @param {string|Material} gold
 * @param {V3[]} pts the polyline (≥ 2 points; no repeated point)
 * @param {GoldPathOptions & GoldRimOptions} o
 */
export function goldPath(b, gold, pts, o) {
  const N = pts.length;
  if (N < 2) return;
  const mat = b.mat(gold);
  const U = b.units(mat)[0];
  const k = slope(o.round);
  const nn = unit(o.n);
  const closed = !!o.closed && N > 2;
  const S = closed ? N : N - 1;
  /** @type {V3[]} */
  const out = [];
  /** @type {number[]} */
  const len = [];
  for (let i = 0; i < S; i++) {
    const d = sub(pts[(i + 1) % N], pts[i]);
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    len.push(l);
    out.push(unit(cross(nn, mul(d, 1 / l))));
  }
  // per point: where its outer corner goes (`pos`, from the point) and the direction its rims tilt
  /** @type {V3[]} */
  const pos = [];
  /** @type {V3[]} */
  const dir = [];
  for (let i = 0; i < N; i++) {
    if (!closed && (i === 0 || i === N - 1)) {
      const s = i === 0 ? 0 : S - 1;
      const cut = i === 0 ? o.cut0 : o.cut1;
      const c = cut ? unit(cut) : out[s];
      pos.push(mul(c, o.w / Math.max(dot(c, out[s]), 0.2)));
      dir.push(out[s]);
    } else {
      const a = out[(i - 1 + S) % S], c = out[i % S];
      const m = add(a, c);
      const bis = Math.hypot(m[0], m[1], m[2]) > 1e-6 ? unit(m) : c;
      pos.push(mul(bis, o.w / Math.max(dot(bis, c), 0.25)));
      dir.push(bis);
    }
  }
  const q = pts.map((p, i) => add(p, pos[i]));
  const nIn = dir.map((d) => tilt(nn, mul(d, -1), k));
  const nOut = dir.map((d) => tilt(nn, d, k));
  let s0 = o.u0 ?? 0;
  for (let i = 0; i < S; i++) {
    const j = (i + 1) % N;
    const s1 = s0 + len[i];
    const us = [s0 / U, s1 / U, s1 / U, s0 / U];
    rimQuad(b, mat, [pts[i], pts[j], q[j], q[i]], [nIn[i], nIn[j], nOut[j], nOut[i]], us, nn, o.color, o.v);
    if (o.edge > 0) {
      const e = mul(nn, -o.edge);
      rimQuad(b, mat, [q[i], q[j], add(q[j], e), add(q[i], e)],
        [tilt(dir[i], nn, k), tilt(dir[j], nn, k), tilt(dir[j], mul(nn, -1), k), tilt(dir[i], mul(nn, -1), k)], us, out[i], o.color, o.v);
    }
    if (o.inner > 0) {
      const e = mul(nn, -o.inner);
      const di = mul(dir[i], -1), dj = mul(dir[j], -1);
      rimQuad(b, mat, [pts[i], pts[j], add(pts[j], e), add(pts[i], e)],
        [tilt(di, nn, k), tilt(dj, nn, k), tilt(dj, mul(nn, -1), k), tilt(di, mul(nn, -1), k)], us, mul(out[i], -1), o.color, o.v);
    }
    s0 = s1;
  }
}

/** MeshBuilder.box's faces (s → u, t → v; the same corners and winding). */
const FACES = {
  pz: { o: [-1, -1, 1], s: [1, 0, 0], t: [0, 1, 0], n: [0, 0, 1], sd: 0, td: 1 },
  nz: { o: [1, -1, -1], s: [-1, 0, 0], t: [0, 1, 0], n: [0, 0, -1], sd: 0, td: 1 },
  px: { o: [1, -1, 1], s: [0, 0, -1], t: [0, 1, 0], n: [1, 0, 0], sd: 2, td: 1 },
  nx: { o: [-1, -1, -1], s: [0, 0, 1], t: [0, 1, 0], n: [-1, 0, 0], sd: 2, td: 1 },
  py: { o: [-1, 1, 1], s: [1, 0, 0], t: [0, 0, -1], n: [0, 1, 0], sd: 0, td: 2 },
  ny: { o: [-1, -1, -1], s: [1, 0, 0], t: [0, 0, 1], n: [0, -1, 0], sd: 0, td: 2 },
};
const FACE_ORDER = /** @type {const} */ (['pz', 'nz', 'px', 'nx', 'py', 'ny']);

/**
 * @typedef {object} GoldBarOptions
 * @property {V3} [at] the bar's centre (in the builder's transform)
 * @property {Rotation} [rot] its rotation (as `MeshBuilder.box`'s)
 * @property {Partial<Record<'pz'|'nz'|'px'|'nx'|'py'|'ny', boolean | { color?: number[] }>>} [faces]
 *   per face: false leaves it out; an object sets its tint
 */

/**
 * A box-shaped gold trim of `size` [x, y, z] centred at `at`, turned by `rot` — the corners, faces and
 * winding of `MeshBuilder.box` (4 vertices a face). A face at least twice as long as it is wide is a
 * rim strip (its two long edges' normals tilted `round`° toward their own sides: a course's lip down
 * and out, its crown up and out); a squarer face (an end, a cap's top) stays flat. u along each face's
 * long side, v on the mid row.
 * @param {MeshBuilder} b
 * @param {string|Material} gold
 * @param {V3} size
 * @param {GoldBarOptions & GoldRimOptions} [o]
 */
export function goldBar(b, gold, size, o = {}) {
  const mat = b.mat(gold);
  const U = b.units(mat)[0];
  const k = slope(o.round);
  const h = [size[0] / 2, size[1] / 2, size[2] / 2];
  const opts = { at: o.at, rot: o.rot };
  for (const key of FACE_ORDER) {
    const f = o.faces ? o.faces[key] : undefined;
    if (f === false) continue;
    const color = (typeof f === 'object' && f.color) || o.color;
    const d = FACES[key];
    const S = size[d.sd], T = size[d.td];
    const p0 = [d.o[0] * h[0], d.o[1] * h[1], d.o[2] * h[2]];
    const p1 = add(p0, mul(d.s, S));
    const pts = [p0, p1, add(p1, mul(d.t, T)), add(p0, mul(d.t, T))];
    const n = [...d.n];
    const longS = S >= T;
    /** @type {V3[]} */
    let nrm = [n, n, n, n];
    if (Math.max(S, T) >= RIM_ASPECT * Math.min(S, T)) {
      // the long edges: t = 0 and t = T (the strip runs along s), or s = 0 and s = S (along t)
      const c = longS ? d.t : d.s;
      const lo = tilt(n, mul([...c], -1), k), hi = tilt(n, [...c], k);
      nrm = longS ? [lo, lo, hi, hi] : [lo, hi, hi, lo];
    }
    const us = longS ? [0, S, S, 0] : [0, 0, T, T];
    b.quad(mat, pts, us.map((u) => [u / U, o.v ?? GOLD_MID_V]), { normals: nrm, color, ...opts });
  }
}

/**
 * @typedef {object} GoldBandOptions
 * @property {number} [x] @property {number} [z] the shaft's axis (in the builder's transform)
 * @property {number} y the band's foot @property {number} h its height
 * @property {number} r the shaft's radius at the foot (the band stands `proud` out of it)
 * @property {number} [r1] the shaft's radius at the band's top (a tapering needle; default r)
 * @property {number} [proud] (0.04)
 * @property {number} [segments] (12) @property {number} [phase] as `MeshBuilder.lathe`'s
 */

/**
 * A gold band round a shaft (`goldRing`'s place: a lathe's positions, `segments` facets from `phase`,
 * the point at angle a at (x + cos a·R, y, z − sin a·R)): its outer face from y to y + h at the
 * shaft's radius + `proud` (one quad a segment) and a flat top back into the shaft (to r − 0.02).
 * Smooth round: each vertex's normal is radial at its own angle; along the profile the foot's is
 * tilted `round`° down and the top's up — interpolated, level at the middle —, and the flat top's
 * outer edge leans out (its inner edge in) — a rounded band whose silhouette is the old ring's. u
 * round the band at the texture's density (whole repeats, so the seam tiles), v on the mid row.
 * @param {MeshBuilder} b
 * @param {string|Material} gold
 * @param {GoldBandOptions & GoldRimOptions} o
 */
export function goldBand(b, gold, o) {
  const { x = 0, z = 0, y, h, r, proud = 0.04, segments = 12, phase = 0, color, v } = o;
  const mat = b.mat(gold);
  const U = b.units(mat)[0];
  const k = slope(o.round);
  const R0 = r + proud, R1 = (o.r1 ?? r) + proud;
  const Ri = Math.max(0.01, (o.r1 ?? r) - 0.02);
  const uRep = Math.max(1, Math.round((Math.PI * 2 * Math.max(R0, R1)) / U));
  const sl = Math.hypot(R1 - R0, h) || 1;
  for (let j = 0; j < segments; j++) {
    const a0 = phase + (j / segments) * Math.PI * 2;
    const a1 = phase + ((j + 1) / segments) * Math.PI * 2;
    const e0 = [Math.cos(a0), 0, -Math.sin(a0)], e1 = [Math.cos(a1), 0, -Math.sin(a1)];
    const P = (e, rr, yy) => [x + e[0] * rr, yy, z + e[2] * rr];
    // the outer face's normal (square to its slant) and its slant upward, at each angle
    const nb = (e) => unit([e[0] * h, R0 - R1, e[2] * h]);
    const up = (e) => [(e[0] * (R1 - R0)) / sl, h / sl, (e[2] * (R1 - R0)) / sl];
    const nFoot = (e) => tilt(nb(e), mul(up(e), -1), k);
    const nTop = (e) => tilt(nb(e), up(e), k);
    const us = [(j / segments) * uRep, ((j + 1) / segments) * uRep];
    const U4 = [us[0], us[1], us[1], us[0]];
    const yt = y + h;
    const fm = nb([(e0[0] + e1[0]) / 2, 0, (e0[2] + e1[2]) / 2]);
    rimQuad(b, mat, [P(e0, R0, y), P(e1, R0, y), P(e1, R1, yt), P(e0, R1, yt)], [nFoot(e0), nFoot(e1), nTop(e1), nTop(e0)], U4, fm, color, v);
    rimQuad(b, mat, [P(e0, R1, yt), P(e1, R1, yt), P(e1, Ri, yt), P(e0, Ri, yt)],
      [tilt([0, 1, 0], e0, k), tilt([0, 1, 0], e1, k), tilt([0, 1, 0], mul(e1, -1), k), tilt([0, 1, 0], mul(e0, -1), k)], U4, [0, 1, 0], color, v);
  }
}
