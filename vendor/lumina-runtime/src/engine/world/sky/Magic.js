import * as THREE from 'three';
import { globalUniforms } from '../../render/GlobalUniforms.js';
import { RENDER_ORDER } from '../../constants.js';
import { HALO_KINDS, CRYSTAL_KINDS, RUNE_KINDS, BEAM_COLORS } from '../../level/ObjectCatalog.js';
import { skyMaterials, glow } from './materials.js';

/**
 * @import { PropFactory, PropResult, PropParts } from '../Props.js'
 * @import { MeshBuilder } from '../props/MeshBuilder.js'
 * @import { SkyMaterials } from './materials.js'
 */

/**
 * The sky city's magic (docs/contracts/SKY_CITY.md §2, §4.2, §6.3–§6.5; package G): the golden
 * halos, the floating crystals, the magic circles and the vertical beam of light of Aurelis.
 *
 *  - `buildHalo`        `ring`: a band between a hairline and (from radius 1.5) a finer outer line,
 *                       round which a graduated dial of notches, four gems and eight small diamonds
 *                       turns; `gyre`: an armillary — an equator, a meridian and an inner ring turning
 *                       on three axes round a crystal core; `crown`: slender gothic lancets of gold
 *                       leaning outward, a crystal gem in each, turning
 *  - `buildSkyCrystal`  `obelisk`: a slender faceted hexagonal bipyramid with gold bands, gold tips,
 *                       a floating finial and an orbit ring, bobbing and turning; `pendant`: a
 *                       stouter one point down in a jeweller's setting on a chain (hung under an
 *                       island); `cluster`: 3–7 shards fanning out of a gold cup round a tall one
 *  - `buildRuneCircle`  `sigil`: the `sky_rune` circle on counter-rotating annuli (a large one: a
 *                       ring of rune medallions round a central one, so the runes keep their pixel
 *                       size); `ring`: rings of glyph strokes; `star`: an eight-pointed star round a
 *                       turning rune medallion
 *  - `buildLightBeam`   a column of light rising `height` from its base (a crisp core, a soft glow)
 *
 * Every builder is `(f, x, y, z, opts) → PropResult`; `y` is the ground under the prop (`baseY` over
 * the void) and the prop floats at `opts.y` (an absolute height) or `y + opts.lift` (§6.4). The
 * anchor: a halo's centre, an obelisk's and a cluster's lowest tip, a pendant's top (where it hangs
 * from; by `lift` alone its tip floats `lift` above the ground), a circle's plane, a beam's base.
 *
 * Parts (§6.5): what does not move (a ring's lines, a circle's rims, spokes and still centre, a
 * pendant's chain, a gyre's core, every aura, a pendant's and a gyre's glow card) is built into the
 * prop's static part without shadows, so `mergeStatic` folds it into the level's batches; what
 * turns (notches and gems, rune annuli and glyphs, the crystals and a bobbing crystal's card) is its
 * own builder in a `userData.dynamic` group, animated in `update(dt)` with wrapped angles from a
 * seeded phase. With `spin` 0 nothing turns: a ring's ornament, a gyre's rings, a crown's lancets, a
 * circle's layers and a crystal — which then does not bob either, its card standing still too —
 * stand in static groups the level's batching folds too, so a still prop costs no draw call of its
 * own. Nothing magic casts a shadow. Materials: the shared `magicGold` (the magic's own gold, apart
 * from the architecture's `goldGlow`), `facet` (the crystals: `sky_crystal_facet`, once per facet),
 * `crystal` and `rune` of `skyMaterials(f)` (registered through `glow()`), the halos' white-gold
 * (`haloMaterial`: one clone of `goldGlow` per texture library, `HALO_GLOW`), the soft glows'
 * (`glowMaterial`: one per texture library, one program) — the auras (a flat additive band or disc
 * under a halo or a circle) and the breathing billboard cards round crystals, each glow's values in
 * its vertex attributes, so every glow of the level that stands still batches into one or two draw
 * calls; their day levels `GLOW_DAY` — and the beam's two quads (an opaque core and an additive
 * glow: two programs). All made at build time; the additive ones fogged as `× (1 − fog)` and
 * screen-blended when drawn straight to the canvas like GodRays. `magicGold` and `facet` dress what
 * turns (a turning part is a mesh of its own anyway), a hovering circle and still crystals and
 * crowns; the rest that stands still merges into batches the level has already — a floor circle's
 * frame and a pendant's chain (`goldGlow`), a gyre's core (`crystal`).
 *
 * Light (SKY_CITY.md §2): the magic is light, not gold paint. By day the halos' lines (2.2), the
 * circles' glyphs (1.6), a hovering circle's gold, the circles' turning strokes and the crystals'
 * settings (1.2) and the crystals (1.4) run over the bloom threshold, so their cores turn white-hot
 * through the sky level's tone curve while the bloom, the auras and the cards keep the hue in the
 * glow round them; the architecture's gold stays under it.
 *
 * Draw calls per prop that never merge: a ring 1, a gyre 3, a crown 2, an obelisk or a cluster 3
 * (its card bobs with it), a pendant 2, a circle 2 — each 0 when still (`spin` 0) —, a beam 2; the
 * level's still glows all together 1–2 (the batching's pieces).
 */

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------------------------
// Options (level data is untrusted)
// ---------------------------------------------------------------------------------------------

/** A number option (anything else: the default), clamped. */
const num = (v, d, lo, hi) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : d));
};
/** A name option: one of `list`, else the default. */
const pick = (list, v, d) => (typeof v === 'string' && list.includes(v) ? v : d);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** The options as a plain object. @param {unknown} opts @returns {Record<string, any>} */
const plain = (opts) => (opts && typeof opts === 'object' && !Array.isArray(opts) ? /** @type {Record<string, any>} */ (opts) : {});

/**
 * The height a floating prop stands at (§6.4): `opts.y` when it is a number, else the ground plus
 * `opts.lift`.
 * @param {number} y the ground @param {Record<string, any>} o @param {number} lift the type's default
 */
function floatY(y, o, lift) {
  if (typeof o.y === 'number' && Number.isFinite(o.y)) return clamp(o.y, -80, 80);
  return y + num(o.lift, lift, -60, 60);
}

// ---------------------------------------------------------------------------------------------
// Geometry helpers (all in a builder's current frame)
// ---------------------------------------------------------------------------------------------

/** Vertex tints of a band's four faces: outer wall, top, inner wall, bottom. */
const BAND_TINT = [[1, 1, 1], [1.14, 1.12, 1.08], [0.8, 0.78, 0.76], [0.66, 0.64, 0.62]];

/** Segments round a ring of radius `r` (≈ 0.22 u each, a multiple of 4). */
const ringSegs = (r, step = 0.22) => clamp(Math.ceil((TAU * r) / step / 4) * 4, 24, 192);

/**
 * A ring band of rectangular section in the XZ plane (radius `r` to the band's middle, radial width
 * `w`, height `t`, centred on `y`): outer wall, top, inner wall and bottom, flat-shaded.
 * @param {MeshBuilder} b @param {THREE.Material} mat
 * @param {number} r @param {number} w @param {number} t
 * @param {{ segs?: number, y?: number, phase?: number }} [o]
 */
function ringBand(b, mat, r, w, t, { segs = ringSegs(r), y = 0, phase = 0 } = {}) {
  const ro = r + w / 2;
  const ri = Math.max(0.004, r - w / 2);
  const y0 = y - t / 2;
  const y1 = y + t / 2;
  b.lathe(mat, [{ y: y0, r: ro }, { y: y1, r: ro }, { y: y1, r: ri }, { y: y0, r: ri }, { y: y0, r: ro }], {
    segments: segs, smooth: false, phase, colorFn: (ring) => BAND_TINT[ring] ?? BAND_TINT[0],
  });
}

/**
 * A small box at angle `a` round the Y axis, its local X radial (`len` long), centred `rc` out.
 * @param {MeshBuilder} b @param {THREE.Material} mat
 * @param {number} a @param {number} rc @param {number} len @param {number} t @param {number} w
 * @param {number} [y] @param {number[]} [color]
 */
function radialBox(b, mat, a, rc, len, t, w, y = 0, color = undefined) {
  b.box(mat, [len, t, w], { at: [Math.cos(a) * rc, y, -Math.sin(a) * rc], rot: a, color });
}

/**
 * An octahedral gem (a diamond): four equator points round `at`, a point `h` above and below.
 * @param {MeshBuilder} b @param {THREE.Material} mat @param {number[]} at
 * @param {number} r @param {number} h @param {number} [yaw]
 */
function gem(b, mat, at, r, h, yaw = 0) {
  const [cx, cy, cz] = at;
  const eq = [0, 1, 2, 3].map((k) => {
    const a = yaw + (k * Math.PI) / 2;
    return [cx + Math.cos(a) * r, cy, cz - Math.sin(a) * r];
  });
  const top = [cx, cy + h, cz];
  const bot = [cx, cy - h, cz];
  for (let k = 0; k < 4; k++) {
    const p = eq[k];
    const q = eq[(k + 1) % 4];
    b.tri(mat, p, q, top, [0, 0], [r, 0], [r / 2, h], { color: k % 2 ? [1.16, 1.14, 1.1] : [0.98, 0.96, 0.94] });
    b.tri(mat, q, p, bot, [r, 0], [0, 0], [r / 2, h], { color: k % 2 ? [0.7, 0.68, 0.66] : [0.58, 0.56, 0.55] });
  }
}

/**
 * A convex outline (CCW seen from local +Z, in the XY plane) extruded `t` along Z, centred on z 0:
 * a front face (+Z), a back face and the sides.
 * @param {MeshBuilder} b @param {THREE.Material} mat @param {number[][]} pts [[x, y], …]
 * @param {number} t @param {number[]} [color]
 */
function slab(b, mat, pts, t, color = undefined) {
  const zf = t / 2;
  const zb = -t / 2;
  b.poly(mat, pts.map(([px, py]) => [px, py, zf]), { uAxis: [1, 0, 0], vAxis: [0, 1, 0], color });
  b.poly(mat, [...pts].reverse().map(([px, py]) => [px, py, zb]), { uAxis: [-1, 0, 0], vAxis: [0, 1, 0], color: color && color.map((c) => c * 0.8) });
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const len = Math.hypot(bx - ax, by - ay);
    b.quad(mat, [[ax, ay, zf], [ax, ay, zb], [bx, by, zb], [bx, by, zf]], [[0, 0], [t, 0], [t, len], [0, len]], { color: color && color.map((c) => c * 0.9) });
  }
}

/**
 * A flat bar from p0 to p1 (XZ, at height `y`) of width `w` and height `t`: its top and bottom faces
 * only (a stroke inlaid in a circle; readable from above and below). The ends run on by w / 2 so
 * strokes meet without gaps.
 * @param {MeshBuilder} b @param {THREE.Material} mat @param {number[]} p0 [x, z] @param {number[]} p1 [x, z]
 * @param {number} w @param {number} t @param {number} [y]
 */
function flatBar(b, mat, p0, p1, w, t, y = 0) {
  let dx = p1[0] - p0[0];
  let dz = p1[1] - p0[1];
  const len = Math.hypot(dx, dz) || 1;
  dx /= len;
  dz /= len;
  const ax = p0[0] - dx * w * 0.5;
  const az = p0[1] - dz * w * 0.5;
  const bx = p1[0] + dx * w * 0.5;
  const bz = p1[1] + dz * w * 0.5;
  const sx = -dz * w * 0.5;
  const sz = dx * w * 0.5;
  const yt = y + t / 2;
  const yb = y - t / 2;
  const uv = (px, pz) => [px, -pz];
  const top = [[ax + sx, yt, az + sz], [bx + sx, yt, bz + sz], [bx - sx, yt, bz - sz], [ax - sx, yt, az - sz]];
  b.quad(mat, top, top.map((p) => uv(p[0], p[2])), { color: [1.12, 1.1, 1.06] });
  const bot = [[ax - sx, yb, az - sz], [bx - sx, yb, bz - sz], [bx + sx, yb, bz + sz], [ax + sx, yb, az + sz]];
  b.quad(mat, bot, bot.map((p) => uv(p[0], p[2])), { color: [0.72, 0.7, 0.68] });
}

/**
 * A disc or annulus (r0 … r1 round (cx, cz), in the XZ plane at height `y`, facing up) wearing a
 * fit texture planar-mapped over a circle of radius `rt` round (ox, oz): u = 0.5 + dx / 2rt,
 * v = 0.5 − dz / 2rt (north up). The material is double-sided (the rune: alpha cut-out).
 * @param {MeshBuilder} b @param {THREE.Material} mat
 * @param {{ cx?: number, cz?: number, r0: number, r1: number, rt: number, ox?: number, oz?: number,
 *   y?: number, segs?: number }} o
 */
function texturedAnnulus(b, mat, { cx = 0, cz = 0, r0, r1, rt, ox = cx, oz = cz, y = 0, segs = ringSegs(r1, 0.3) }) {
  const P = (a, r) => [cx + Math.cos(a) * r, y, cz - Math.sin(a) * r];
  const UV = (p) => [0.5 + (p[0] - ox) / (2 * rt), 0.5 - (p[2] - oz) / (2 * rt)];
  const n = [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]];
  for (let j = 0; j < segs; j++) {
    const a0 = (j / segs) * TAU;
    const a1 = ((j + 1) / segs) * TAU;
    const pts = [P(a0, r1), P(a1, r1), P(a1, r0), P(a0, r0)];
    b.quad(mat, pts, pts.map(UV), { normals: n });
  }
}

/**
 * A faceted spindle (a crystal): a lathe through `prof` ([y, r] bottom → top; tips get a hair of
 * radius so their facets keep a normal), flat-shaded, each facet tinted by its height and by turns
 * light and dark. The texture (`sky_crystal_facet`) is mapped once per facet: u 0 … 1 across each of
 * the `segs` facets, v 0 … 1 along the whole profile's slant, so every facet shows one long pale
 * face with its core line and its bevels, whatever the crystal's size.
 * @param {MeshBuilder} b @param {THREE.Material} mat @param {number[][]} prof
 * @param {{ segs?: number, phase?: number, dim?: number }} [o] dim: how much darker the lowest facets are
 */
function spindle(b, mat, prof, { segs = 6, phase = Math.PI / 6, dim = 0.42 } = {}) {
  const n = prof.length - 1;
  const rings = prof.map(([py, r]) => ({ y: py, r: Math.max(r, 0.003) }));
  let slant = 0;
  for (let i = 1; i < rings.length; i++) slant += Math.hypot(rings[i].r - rings[i - 1].r, rings[i].y - rings[i - 1].y);
  b.lathe(mat, rings, {
    segments: segs, smooth: false, phase, uRepeat: segs, vScale: slant || 1,
    colorFn: (i, j) => {
      const up = (i + 0.5) / n;
      const k = 1 - dim + dim * up;
      const alt = j % 2 ? 1.08 : 0.84;
      return [k * alt * 0.97, k * alt, k * alt * 1.03];
    },
  });
}

/** The radius of a spindle profile at height `py` (linear between its rings). */
function radiusAt(prof, py) {
  if (py <= prof[0][0]) return prof[0][1];
  for (let i = 1; i < prof.length; i++) {
    const [y1, r1] = prof[i];
    const [y0, r0] = prof[i - 1];
    if (py <= y1) return r0 + ((r1 - r0) * (py - y0)) / (y1 - y0 || 1);
  }
  return prof[prof.length - 1][1];
}

/**
 * A hexagonal gold band hugging a spindle at height `yc` (2 × `hh` tall): a flat bottom, a wall at
 * `k` × the crystal's radius there (a little proud of the facets' corners) and a flat top.
 * @param {MeshBuilder} b @param {THREE.Material} mat @param {number[][]} prof
 * @param {number} yc @param {number} hh @param {number} k
 */
function crystalBand(b, mat, prof, yc, hh, k) {
  const rr = radiusAt(prof, yc) * k;
  const rin = Math.max(0.003, Math.min(radiusAt(prof, yc - hh), radiusAt(prof, yc + hh)) * 0.85);
  b.lathe(mat, [{ y: yc - hh, r: rin }, { y: yc - hh, r: rr }, { y: yc + hh, r: rr }, { y: yc + hh, r: rin }], {
    segments: 6, smooth: false, phase: Math.PI / 6, colorFn: (ring) => BAND_TINT[[3, 0, 1][ring] ?? 0],
  });
}

// ---------------------------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------------------------

/**
 * A builder's meshes as a group (no shadows), its geometries tracked by the factory.
 * @param {PropFactory} f @param {MeshBuilder} b @param {string} name
 */
function part(f, b, name) {
  const { group, geometries } = b.build(name, { castShadow: false });
  f.track(geometries);
  group.userData.geometries = geometries;
  return group;
}

/**
 * The prop's root: its static builder's meshes (merged later with the level's), placed at (x, y, z).
 * @param {PropFactory} f @param {MeshBuilder} b @param {string} name
 * @param {number} x @param {number} y @param {number} z
 */
function staticRoot(f, b, name, x, y, z) {
  const group = part(f, b, name);
  group.position.set(x, y, z);
  group.updateMatrixWorld(true);
  return group;
}

/**
 * A moving part: its builder's meshes in a group `mergeStatic` leaves alone.
 * @param {PropFactory} f @param {MeshBuilder} b @param {string} name
 */
function movingPart(f, b, name) {
  const group = part(f, b, name);
  group.userData.dynamic = true;
  return group;
}

/** An empty group that `mergeStatic` leaves alone (a pivot of moving or shader parts). */
function pivot(name) {
  const g = new THREE.Group();
  g.name = name;
  g.userData.dynamic = true;
  return g;
}

/** An empty group whose meshes `mergeStatic` folds (a still prop's frame). */
function frame(name) {
  const g = new THREE.Group();
  g.name = name;
  return g;
}

// ---------------------------------------------------------------------------------------------
// Additive shaders: the aura (a flat band or disc of soft light) and the beam
// ---------------------------------------------------------------------------------------------

/** Fog for additive light: the contribution fades with the fog instead of tinting toward it. */
const ADDITIVE_FOG = /* glsl */ `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogF = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float fogF = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    col *= 1.0 - fogF;
  #endif
`;

/**
 * The soft glow's vertex stage. A glow's values are vertex attributes (its material is shared, so a
 * batch of glows keeps each one's): `aGlow` (intensity, day level, seed, mode), `aShape` (the
 * fragment stage's shape; a card's x, y its width and height), `aTint` (its colour, linear). Mode 0:
 * a flat mesh as it is (a halo's aura band, a circle's disc — in a batch already in world space);
 * 1: a card turned about the vertical toward the camera (as the engine's flame glow), pushed a
 * little behind what it lights: its four vertices stand at its centre (`position`, so a batch moves
 * them with it) and `uv` spans it.
 */
const GLOW_VERT = /* glsl */ `
uniform float uCameraYaw;
attribute vec4 aGlow;
attribute vec4 aShape;
attribute vec3 aTint;
varying vec2 vUv;
varying vec4 vGlow;
varying vec4 vShape;
varying vec3 vTint;
#include <common>
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vGlow = aGlow;
  vShape = aShape;
  vTint = aTint;
  vec4 mvPosition;
  if ( aGlow.w > 0.5 ) {
    vec3 wCenter = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
    float sx = length( modelMatrix[ 0 ].xyz );
    float sy = length( modelMatrix[ 1 ].xyz );
    vec2 q = ( uv - 0.5 ) * aShape.xy;
    vec3 right = vec3( cos( uCameraYaw ), 0.0, - sin( uCameraYaw ) );
    vec3 toCam = vec3( sin( uCameraYaw ), 0.0, cos( uCameraYaw ) );
    vec3 wPos = wCenter + right * q.x * sx + vec3( 0.0, 1.0, 0.0 ) * q.y * sy - toCam * 0.06;
    mvPosition = viewMatrix * vec4( wPos, 1.0 );
  } else {
    mvPosition = modelViewMatrix * vec4( position, 1.0 );
  }
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

/**
 * The soft glow's light (`vGlow` = intensity, day level, seed, mode). A band or disc (mode 0): uv.x
 * runs round the ring (0 … 1), uv.y across it (a band: −1 … 1; a disc: r / R); `vShape` x the bright
 * line's v, y its half width (in v), z a soft fill inside the line, w the shimmer's lobes (slow
 * pulses of light running round). A card (mode 1, `vShape.xy` its size): an elliptic falloff with a
 * brighter heart (`vShape.z`), breathing slowly (`vShape.w` rad/s).
 */
const GLOW_FRAG = /* glsl */ `
uniform float uTime;
uniform float uNight;
varying vec2 vUv;
varying vec4 vGlow;
varying vec4 vShape;
varying vec3 vTint;
#include <common>
#include <fog_pars_fragment>
void main() {
  float t = mod( uTime, 628.3185 );
  float k;
  if ( vGlow.w > 0.5 ) {
    float r = length( vUv - 0.5 ) * 2.0;
    float g = pow( max( 1.0 - r, 0.0 ), 1.8 ) + vShape.z * pow( max( 1.0 - r * 2.2, 0.0 ), 2.0 );
    k = g * ( 0.86 + 0.14 * sin( t * vShape.w + vGlow.z ) );
  } else {
    float v = vUv.y;
    float d = ( v - vShape.x ) / vShape.y;
    float line = exp( - d * d * 2.4 );
    float fill = vShape.z * ( 1.0 - smoothstep( 0.0, max( vShape.x, 1e-3 ), v ) );
    float ph = vUv.x * 6.2831853 * vShape.w - t * 0.6 + vGlow.z;
    k = ( line + fill * ( 0.85 + 0.15 * sin( ph * 0.5 + 1.3 ) ) ) * ( 0.74 + 0.26 * sin( ph ) );
  }
  k *= vGlow.x * mix( vGlow.y, 1.0, uNight );
  vec3 col = vTint * k;
  ${ADDITIVE_FOG}
  if ( k < 0.002 ) discard;
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * A circle's aura (linear): a warm light of the magic's yellow gold, a little paler than it (G ≈ 0.7
 * R), so the haze round a line reads as golden light, not as orange paint; it stays far below the
 * bloom knee.
 */
const AURA_GOLD = [1.0, 0.7, 0.24];

/**
 * The soft glows' day levels (`aGlow.y`: the share of their intensity they show by day; 1 at night).
 * A halo's aura burns brighter by day than at night (the night's exposure already shows it
 * brighter; with the halos' white-hot lines it is the warm glow round them), so do a crystal's
 * cards; a circle's aura shows 0.8 of it by day — on a floor that is 0.24 of light (its intensity
 * 0.3), gentle on sunlit marble.
 */
const GLOW_DAY = Object.freeze({ aura: 1.28, circle: 0.8, floor: 0.8, card: 1.04 });

/**
 * Screen blending for additive light drawn straight to the display-referred canvas (PostFX off),
 * additive into the linear HDR target (as GodRays): returns the mesh's `onBeforeRender`. Blending
 * is not part of the program key, so switching it compiles nothing.
 * @param {THREE.Material} material
 */
function screenBlendSwitch(material) {
  // (custom blending on every target, the destination's alpha kept: on a sky level the HDR scene
  // target's alpha carries the floors' reflectivity mask — SKY_CITY.md §13.3 — and, since the gilding
  // pass, the gold's mark (./Sheen.js `GOLD_MARK`, §14.3), which a glow over a floor or over the gold
  // must not erase; the colour as before: added on a target, screened on the bare canvas)
  material.blending = THREE.CustomBlending;
  material.blendEquation = THREE.AddEquation;
  material.blendSrc = THREE.OneFactor;
  material.blendSrcAlpha = THREE.ZeroFactor;
  material.blendDstAlpha = THREE.OneFactor;
  /** @param {THREE.WebGLRenderer} renderer */
  return (renderer) => {
    material.blendDst = renderer.getRenderTarget() === null ? THREE.OneMinusSrcColorFactor : THREE.OneFactor;
  };
}

/**
 * A flat ring (or disc) of soft additive light in the XZ plane: r0 … r1, uv.y from v0 to v1.
 * @param {number} r0 @param {number} r1 @param {number} segs @param {number} v0 @param {number} v1
 */
function annulusGeometry(r0, r1, segs, v0, v1) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= segs; j++) {
    const a = (j / segs) * TAU;
    const c = Math.cos(a);
    const s = -Math.sin(a);
    pos.push(c * r0, 0, s * r0, c * r1, 0, s * r1);
    uv.push(j / segs, v0, j / segs, v1);
  }
  for (let j = 0; j < segs; j++) {
    const i = j * 2;
    idx.push(i, i + 3, i + 1, i, i + 2, i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** @type {WeakMap<object, THREE.MeshBasicMaterial>} */
const GLOW_MATERIALS = new WeakMap();

/**
 * The soft glows' material (`luminati:sky-glow`): one per texture library, shared by every aura and
 * card of the level, one program. Like the library's own materials it lives as long as the library
 * (never disposed with a level). A built-in material running the glow's own shaders
 * (`onBeforeCompile`, one program key), each glow's values in its vertex attributes
 * (`glowAttributes`): the level's batching (PropFactory.mergeStatic, the editor's PropBatcher)
 * folds only built-in materials, so it merges every glow of the level that stands still into its
 * batches. One pass (a flat glow shows the camera one side). On each draw it screen-blends onto a
 * bare canvas and keeps its mesh in the god rays' render bucket (`mergeStatic` makes a batch with
 * the default order: from its second frame on it is drawn there, after the water and the falls, as
 * each glow was).
 * @param {PropFactory} f
 */
function glowMaterial(f) {
  let m = GLOW_MATERIALS.get(f.textures);
  if (m) return m;
  m = new THREE.MeshBasicMaterial({
    name: 'luminati:sky-glow', fog: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
  });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = GLOW_VERT;
    shader.fragmentShader = GLOW_FRAG;
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.uniforms.uNight = globalUniforms.uNight;
    shader.uniforms.uCameraYaw = globalUniforms.uCameraYaw;
    shader.uniforms.uFogStart = globalUniforms.uFogStart;
  };
  m.customProgramCacheKey = () => 'luminati:sky-glow';
  const blend = screenBlendSwitch(m);
  m.onBeforeRender = (renderer, scene, camera, geometry, object) => {
    blend(renderer);
    object.renderOrder = RENDER_ORDER.GODRAYS;
  };
  GLOW_MATERIALS.set(f.textures, m);
  return m;
}

/**
 * A glow's values as vertex attributes of its geometry (the same on every vertex): `aGlow`
 * (intensity, day level — `GLOW_DAY` —, seed, mode: 0 a band or disc, 1 a card), `aShape` (the
 * fragment stage's shape) and `aTint` (its colour, linear).
 * @param {THREE.BufferGeometry} geometry
 * @param {{ mode: number, shape: number[], intensity: number, day: number, seed: number, color: number[] }} o
 */
function glowAttributes(geometry, { mode, shape, intensity, day, seed, color }) {
  const n = geometry.attributes.position.count;
  const g = new Float32Array(n * 4);
  const s = new Float32Array(n * 4);
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    g[i * 4] = intensity;
    g[i * 4 + 1] = day;
    g[i * 4 + 2] = seed;
    g[i * 4 + 3] = mode;
    for (let k = 0; k < 4; k++) s[i * 4 + k] = shape[k];
    for (let k = 0; k < 3; k++) c[i * 3 + k] = color[k];
  }
  geometry.setAttribute('aGlow', new THREE.BufferAttribute(g, 4));
  geometry.setAttribute('aShape', new THREE.BufferAttribute(s, 4));
  geometry.setAttribute('aTint', new THREE.BufferAttribute(c, 3));
}

/**
 * A soft glow mesh (the shared glow material, its geometry tracked by the factory): no shadows,
 * drawn with the god rays.
 * @param {PropFactory} f @param {THREE.BufferGeometry} geometry @param {string} name
 */
function glowMesh(f, geometry, name) {
  f.track([geometry]);
  const mesh = new THREE.Mesh(geometry, glowMaterial(f));
  mesh.name = name;
  mesh.renderOrder = RENDER_ORDER.GODRAYS;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * An aura mesh: a flat band or disc of soft light, built in the prop's frame — `y` above its
 * centre in the plane of the prop's `tilt` (radians about X) —, so it stands in the prop's static
 * part and the level's batching folds it with every other aura of the level.
 * @param {PropFactory} f
 * @param {{ r0: number, r1: number, v0: number, v1: number, shape: number[], intensity: number,
 *   day: number, seed: number, color?: number[], segs?: number, tilt?: number, y?: number }} o
 */
function aura(f, { r0, r1, v0, v1, shape, intensity, day, seed, color = AURA_GOLD, segs = ringSegs(r1, 0.4), tilt = 0, y = 0 }) {
  const geometry = annulusGeometry(r0, r1, segs, v0, v1);
  if (y) geometry.translate(0, y, 0);
  if (tilt) geometry.rotateX(tilt);
  glowAttributes(geometry, { mode: 0, shape, intensity, day, seed, color });
  return glowMesh(f, geometry, 'sky:aura');
}

/** Crystal light (linear: a pale blue-white). */
const CRYSTAL_GLOW = [0.5, 0.68, 1.0];

/**
 * A crystal's soft glow card: an elliptic billboard (w × h) turned toward the camera, breathing
 * slowly (a 4–6 s pulse; never a flame's flicker), centred `y` above its parent's origin. Its four
 * corners stand at its centre (the vertex stage spans the card), so one in a still part merges with
 * the level's glows; four more vertices, never drawn, reach as far as the card turns, so its bounds
 * — or a batch's — hold it. One on a moving body moves with it. (A merged card does not vanish when
 * its vertices collapse onto one point, as a live story group hides its part of a batch; the sky
 * types are not live story types — Travel.js `LIVE_STORY_TYPES` —, so a story never collapses one.)
 * @param {PropFactory} f @param {number} w @param {number} h @param {number} y the card's centre
 * @param {{ intensity: number, seed: number, day?: number, heart?: number, color?: number[] }} o
 */
function glowCard(f, w, h, y, { intensity, seed, day = GLOW_DAY.card, heart = 0.5, color = CRYSTAL_GLOW }) {
  const a = w / 2;
  const b = h / 2;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -a, -b, 0, a, b, 0, 0, -b, -a, 0, b, a], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], 2));
  geometry.setIndex([0, 2, 1, 2, 3, 1]);
  glowAttributes(geometry, { mode: 1, shape: [w, h, heart, 1.1 + (seed % 1) * 0.5], intensity, day, seed, color });
  geometry.computeBoundingSphere();
  const mesh = glowMesh(f, geometry, 'sky:glow');
  mesh.position.y = y;
  return mesh;
}

// ---------------------------------------------------------------------------------------------
// Halos
// ---------------------------------------------------------------------------------------------

/**
 * A floating golden halo (SKY_CITY.md §4.2 `halo`).
 *  - `ring`  a band (radius `radius`), a hairline inside it and, from radius 1.5, a finer line
 *            outside (still); a dial of notches between band and hairline, four gems on the band
 *            and eight small diamonds outside it turn at `spin`; a soft aura runs along the band,
 *            slow pulses of light going round it
 *  - `gyre`  an armillary: an equator ring (with its dial) turning slowly, a meridian turning about
 *            the vertical, an inner ring tilted 34° and precessing, round a crystal core
 *  - `crown` 8–36 slender gothic lancets of gold (tall and short by turns) leaning outward, a
 *            crystal gem in each, turning
 * `tilt` (degrees from horizontal) leans the whole halo's axis toward +Z (the camera's side: about
 * 58° shows a ring face-on to the default camera); `spin` in rad/s (0: nothing turns, the ring
 * merges with the level).
 * @param {PropFactory} f
 * @param {number} x @param {number} y the ground @param {number} z
 * @param {{ kind?: string, radius?: number, lift?: number, y?: number|null, tilt?: number,
 *   spin?: number, seed?: number, id?: string }} [opts]
 * @returns {PropResult}
 */
export function buildHalo(f, x, y, z, opts = {}) {
  const o = plain(opts);
  const kind = pick(HALO_KINDS, o.kind, 'ring');
  const R = num(o.radius, 2.5, 0.5, 24);
  const tilt = num(o.tilt, 0, 0, 90) * DEG;
  const spin = num(o.spin, 0.25, -2, 2);
  const Y = floatY(y, o, 6);
  const rng = f.rng('halo', x, z, o.seed);
  const M = skyMaterials(f);
  if (kind === 'gyre') return haloGyre(f, M, rng, x, Y, z, R, tilt, spin);
  if (kind === 'crown') return haloCrown(f, M, rng, x, Y, z, R, tilt, spin);
  return haloRing(f, M, rng, x, Y, z, R, tilt, spin);
}

/**
 * The halos' light: SKY_CITY.md §2's white-gold, a thin line of light. By day it runs far over the
 * bloom threshold, so its core turns white-hot through the tone curve while the bloom and the aura
 * (`HALO_AURA`) give the warm glow round it — the painting's halos; at night the level the night
 * look was tuned with (the night's exposure shows it brighter). Its `{ day, night }` levels.
 */
const HALO_GLOW = Object.freeze({ day: 2.2, night: 1.4 });
/** The halos' emissive colour (linear; × HALO_GLOW's level: (2.2, 1.89, 1.28) by day). */
const HALO_EMISSIVE = [1.0, 0.86, 0.58];
/** @type {WeakMap<object, THREE.MeshLambertMaterial>} */
const HALO_MATERIALS = new WeakMap();

/**
 * The halos' material: one clone of `goldGlow` per texture library (its textures and program; only
 * the emissive colour differs), shared by every halo of the level so their still lines batch
 * together. Like the library's own materials it lives as long as the library (never disposed with
 * a level). Register it with `HALO_GLOW`.
 * @param {PropFactory} f @param {SkyMaterials} M
 */
function haloMaterial(f, M) {
  let m = HALO_MATERIALS.get(f.textures);
  if (!m) {
    m = M.goldGlow.clone();
    m.name = 'luminati:sky-halo';
    m.emissive = new THREE.Color(HALO_EMISSIVE[0], HALO_EMISSIVE[1], HALO_EMISSIVE[2]);
    m.emissiveIntensity = HALO_GLOW.day;
    HALO_MATERIALS.set(f.textures, m);
  }
  return m;
}

/** The halos' aura (linear: a warm light gold, paler than the metal). */
const HALO_AURA = [1.0, 0.62, 0.24];

/** A band's radial width for a ring of radius r (thin and precise: 1–2 texels on small rings). */
const bandWidth = (r) => clamp(0.06 + 0.012 * r, 0.075, 0.34);
/** The gap between a ring's band and its hairline (where the notches turn). */
const ringGap = (r, bw) => Math.max(bw * 3, 0.22 + r * 0.02);

/**
 * A ring's still lines: the band at R and a hairline inside it (the gap between them is where the
 * notches turn).
 * @param {MeshBuilder} b @param {THREE.Material} mat @param {number} R @param {number} bw @param {number} bt
 */
function ringLines(b, mat, R, bw, bt) {
  ringBand(b, mat, R, bw, bt);
  if (R < 0.9) return;
  const gap = ringGap(R, bw);
  ringBand(b, mat, R - gap, bw * 0.42, bt * 0.6);
  // a finer line outside (a triple ring) on the larger halos
  if (R >= 1.5) ringBand(b, mat, R + gap * 0.55, bw * 0.3, bt * 0.5);
}

/**
 * The turning ornament of a ring: notches floating in the gap between the band and its hairline
 * (a graduated dial: every fourth a little diamond), four gems riding the band and, on the larger
 * halos, eight small diamonds between the band and its outer line.
 * @param {MeshBuilder} b @param {THREE.Material} mat @param {number} R @param {number} bw @param {number} bt
 */
function ringOrnament(b, mat, R, bw, bt) {
  const gap = ringGap(R, bw);
  const rn = R - gap * 0.5;
  const n = clamp(Math.round((TAU * rn) / 0.36 / 4) * 4, 16, 160);
  const len = gap - bw * 1.6;
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * TAU;
    if (k % 4 === 3) gem(b, mat, [Math.cos(a) * rn, 0, -Math.sin(a) * rn], Math.min(len * 0.45, bw * 1.3), bt * 1.2, a);
    else radialBox(b, mat, a, rn, len * (k % 2 ? 0.55 : 0.85), bt * 0.75, bw * 0.42);
  }
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    gem(b, mat, [Math.cos(a) * R, 0, -Math.sin(a) * R], bw * 1.8, bw * 2.3, a);
  }
  if (R < 1.5) return;
  const ro = R + gap * 0.28;
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * TAU;
    gem(b, mat, [Math.cos(a) * ro, 0, -Math.sin(a) * ro], bw * 0.75, bt * 1.1, a);
  }
}

/** Halo `ring`. */
function haloRing(f, M, rng, x, Y, z, R, tilt, spin) {
  const H = haloMaterial(f, M);
  const bw = bandWidth(R);
  const bt = bw * 0.6;
  const sb = f.builder();
  sb.push(null, [tilt, 0, 0]);
  ringLines(sb, H, R, bw, bt);
  if (!spin) ringOrnament(sb, H, R, bw, bt);
  sb.pop();
  const root = staticRoot(f, sb, 'halo', x, Y, z);
  /** @type {THREE.Group|null} */
  let turning = null;
  if (spin) {
    const tiltG = pivot('halo:tilt');
    tiltG.rotation.x = tilt;
    root.add(tiltG);
    const db = f.builder();
    ringOrnament(db, H, R, bw, bt);
    turning = movingPart(f, db, 'halo:ornament');
    turning.rotation.y = rng.range(0, TAU);
    tiltG.add(turning);
  }
  const half = Math.max(0.32, bw * 3.4, R * 0.07);
  root.add(aura(f, { r0: R - half, r1: R + half, v0: -1, v1: 1, shape: [0, 0.5, 0, 3], intensity: 0.42, day: GLOW_DAY.aura, seed: rng.range(0, 6.28), color: HALO_AURA, tilt }));
  root.updateMatrixWorld(true);
  /** @type {PropParts} */
  const parts = { emissives: [{ material: H, day: HALO_GLOW.day, night: HALO_GLOW.night }] };
  if (turning) {
    const g = turning;
    parts.update = (dt) => { g.rotation.y = (g.rotation.y + dt * spin) % TAU; };
  }
  return f.result(root, parts);
}

/** Halo `gyre`: an armillary of three rings round a crystal core. */
function haloGyre(f, M, rng, x, Y, z, R, tilt, spin) {
  const H = haloMaterial(f, M);
  const bw = bandWidth(R) * 0.85;
  const bt = bw * 0.55;
  // the core: a small crystal with gold tips (static: it is round enough not to need turning; the
  // rock's crystal, whose batch the level has anyway — at its size the facets' texture never shows)
  const sb = f.builder();
  sb.push(null, [tilt, 0, 0]);
  const cr = Math.max(0.16, R * 0.11);
  const coreProf = [[-cr * 1.5, 0], [-cr * 0.25, cr], [cr * 0.25, cr], [cr * 1.5, 0]];
  spindle(sb, M.crystal, coreProf, { dim: 0.3 });
  sb.lathe(H, [{ y: cr * 1.2, r: radiusAt(coreProf, cr * 1.2) * 1.25 }, { y: cr * 1.7, r: 0.003 }], { segments: 6, smooth: false, phase: Math.PI / 6 });
  sb.lathe(H, [{ y: -cr * 1.7, r: 0.003 }, { y: -cr * 1.2, r: radiusAt(coreProf, -cr * 1.2) * 1.25 }], { segments: 6, smooth: false, phase: Math.PI / 6 });
  sb.pop();
  const root = staticRoot(f, sb, 'halo', x, Y, z);
  // the rings turn in pivots; a still gyre's (spin 0) stand in static frames the level's batching folds
  const still = !spin;
  const holder = still ? frame : pivot;
  const ring = still ? part : movingPart;
  const tiltG = holder('halo:tilt');
  tiltG.rotation.x = tilt;
  root.add(tiltG);
  // the equator: the band, its hairline, notches and gems
  const eb = f.builder();
  ringLines(eb, H, R, bw, bt);
  ringOrnament(eb, H, R, bw, bt);
  const equator = ring(f, eb, 'halo:equator');
  equator.rotation.y = rng.range(0, TAU);
  tiltG.add(equator);
  // the meridian: a vertical ring with pivot gems at its poles, turning about the vertical
  const mb = f.builder();
  const rm = R * 0.84;
  mb.push(null, [Math.PI / 2, 0, 0]);
  ringBand(mb, H, rm, bw * 0.85, bt);
  for (let k = 0; k < 12; k++) {
    if (k % 3 === 0) continue;
    const a = (k / 12) * TAU;
    radialBox(mb, H, a, rm + bw * 0.9, bw * 1.2, bt * 0.8, bw * 0.4);
  }
  mb.pop();
  gem(mb, H, [0, rm + bw * 1.6, 0], bw * 1.1, bw * 1.6);
  gem(mb, H, [0, -rm - bw * 1.6, 0], bw * 1.1, bw * 1.6);
  const meridian = ring(f, mb, 'halo:meridian');
  meridian.rotation.y = rng.range(0, TAU);
  tiltG.add(meridian);
  // the inner ring: tilted 34°, turning about its own axis while that axis precesses
  const ib = f.builder();
  const ri = R * 0.66;
  ringBand(ib, H, ri, bw * 0.75, bt * 0.9);
  const ni = clamp(Math.round((TAU * ri) / 0.45), 12, 96);
  for (let k = 0; k < ni; k++) {
    const a = (k / ni) * TAU;
    if (k % 2) radialBox(ib, H, a, ri - bw * 1.2, bw * 0.9, bt * 0.7, bw * 0.35);
  }
  const inner = ring(f, ib, 'halo:inner');
  const precess = holder('halo:precess');
  precess.rotation.y = rng.range(0, TAU);
  const lean = holder('halo:lean');
  lean.rotation.x = 34 * DEG;
  precess.add(lean);
  lean.add(inner);
  tiltG.add(precess);
  // light: the core's glow and an aura along the equator
  root.add(glowCard(f, Math.max(1.2, cr * 7), Math.max(1.2, cr * 7), 0, { intensity: 0.5, seed: rng.range(0, 100) }));
  const half = Math.max(0.3, bw * 3.2, R * 0.06);
  root.add(aura(f, { r0: R - half, r1: R + half, v0: -1, v1: 1, shape: [0, 0.5, 0, 2], intensity: 0.36, day: GLOW_DAY.aura, seed: rng.range(0, 6.28), color: HALO_AURA, tilt }));
  root.updateMatrixWorld(true);
  /** @type {PropParts} */
  const parts = { emissives: [{ material: H, day: HALO_GLOW.day, night: HALO_GLOW.night }, glow(M.crystal, 'crystal')] };
  if (!still) {
    parts.update = (dt) => {
      equator.rotation.y = (equator.rotation.y + dt * spin * 0.35) % TAU;
      meridian.rotation.y = (meridian.rotation.y + dt * spin) % TAU;
      precess.rotation.y = (precess.rotation.y - dt * spin * 0.45) % TAU;
      inner.rotation.y = (inner.rotation.y + dt * spin * 1.6) % TAU;
    };
  }
  return f.result(root, parts);
}

/**
 * An open lancet frame in the local XY plane (its foot on y 0, `pw` wide, posts `ph` tall, a
 * pointed head `tip` above them), bars `bar` wide and `t` deep.
 * @param {MeshBuilder} b @param {THREE.Material} mat
 * @param {number} pw @param {number} ph @param {number} tip @param {number} bar @param {number} t
 */
function lancetFrame(b, mat, pw, ph, tip, bar, t) {
  const hx = pw / 2 - bar / 2;
  b.box(mat, [bar, ph, t], { at: [-hx, ph / 2, 0] });
  b.box(mat, [bar, ph, t], { at: [hx, ph / 2, 0] });
  b.box(mat, [pw, bar, t], { at: [0, bar / 2, 0] });
  const len = Math.hypot(hx, tip) + bar * 0.5;
  const ang = Math.atan2(tip, hx);
  for (const s of [-1, 1]) {
    b.box(mat, [len, bar, t], { at: [(s * hx) / 2, ph + tip / 2, 0], rot: [0, 0, -s * ang] });
  }
}

/** Halo `crown`: separate floating rune tablets (open lancets, a crystal gem in each). */
function haloCrown(f, M, rng, x, Y, z, R, tilt, spin) {
  const H = haloMaterial(f, M);
  const n = clamp(Math.round((TAU * R) / 0.8 / 2) * 2, 8, 36);
  const slot = (TAU * R) / n;
  // slender gothic lancets (tall posts, a long point), never squat
  const pw = clamp(slot * 0.27, 0.16, 0.8);
  const ph = pw * 2.1;
  const tip = pw * 1.15;
  const bar = clamp(pw * 0.17, 0.0625, 0.14);
  const pt = bar * 0.8;
  const g = pw * 0.2;
  const rhomb = [[0, -g * 1.8], [g, 0], [0, g * 1.8], [-g, 0]];
  const db = f.builder();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    // tall and short tablets by turns, like a crown's points
    const tall = k % 2 === 0;
    const h = tall ? ph : ph * 0.7;
    db.push([Math.cos(a) * R, -ph * 0.5, -Math.sin(a) * R], [12 * DEG, a + Math.PI / 2, 0, 'YXZ']);
    lancetFrame(db, H, pw, h, tip * (tall ? 1 : 0.8), bar, pt);
    db.push([0, h * 0.55 + bar * 0.5, 0]);
    slab(db, M.facet, tall ? rhomb : rhomb.map(([px, py]) => [px * 0.8, py * 0.8]), pt * 0.7);
    db.pop();
    db.pop();
  }
  const root = staticRoot(f, f.builder(), 'halo', x, Y, z);
  // the lancets turn in a pivot; a still crown's (spin 0) stand in a static frame the level's batching folds
  const tiltG = spin ? pivot('halo:tilt') : frame('halo:tilt');
  tiltG.rotation.x = tilt;
  root.add(tiltG);
  const crown = spin ? movingPart(f, db, 'halo:crown') : part(f, db, 'halo:crown');
  crown.rotation.y = rng.range(0, TAU);
  tiltG.add(crown);
  const half = Math.max(0.35, R * 0.11);
  root.add(aura(f, { r0: R - half, r1: R + half, v0: -1, v1: 1, shape: [0, 0.5, 0, n / 2], intensity: 0.34, day: GLOW_DAY.aura, seed: rng.range(0, 6.28), color: HALO_AURA, tilt, y: -ph * 0.35 }));
  root.updateMatrixWorld(true);
  /** @type {PropParts} */
  const parts = { emissives: [{ material: H, day: HALO_GLOW.day, night: HALO_GLOW.night }, glow(M.facet, 'crystal')] };
  if (spin) parts.update = (dt) => { crown.rotation.y = (crown.rotation.y + dt * spin) % TAU; };
  return f.result(root, parts);
}

// ---------------------------------------------------------------------------------------------
// Crystals
// ---------------------------------------------------------------------------------------------

/**
 * A floating crystal (SKY_CITY.md §4.2 `skyCrystal`), bobbing and turning at `spin` rad/s; with
 * `spin` 0 it stands still (no bob either) and merges with the level, its glow card too: no draw
 * call of its own.
 *  - `obelisk`  an elongated hexagonal bipyramid (`height` tall, its lowest tip at the anchor) with a
 *               gold girdle band and an upper band, gold tips, a floating gold finial and a thin
 *               orbit ring with three beads; taller than 6 u it carries one soft light
 *  - `pendant`  the same pointing down, in a jeweller's setting (a band, six prongs, a bail) on a
 *               chain rising into the island above; it turns but never bobs. Its anchor is the top
 *               it hangs from: `opts.y` there (under an island); placed by `lift` alone its tip
 *               floats `lift` above the ground
 *  - `cluster`  3–7 shards round a tall one, at different heights and leaning out, turning as one
 * @param {PropFactory} f
 * @param {number} x @param {number} y the ground @param {number} z
 * @param {{ kind?: string, height?: number, lift?: number, y?: number|null, spin?: number,
 *   seed?: number, id?: string }} [opts]
 * @returns {PropResult}
 */
export function buildSkyCrystal(f, x, y, z, opts = {}) {
  const o = plain(opts);
  const kind = pick(CRYSTAL_KINDS, o.kind, 'obelisk');
  const H = num(o.height, 4, 0.5, 30);
  const spin = num(o.spin, 0.3, -2, 2);
  // a pendant hangs from `opts.y` (its top, under an island); placed by `lift` alone its tip floats
  // `lift` above the ground (it never reaches into the floor it stands over)
  const hung = kind === 'pendant' && !(typeof o.y === 'number' && Number.isFinite(o.y));
  const Y = hung ? y + num(o.lift, 2.5, -60, 60) + H * 1.12 : floatY(y, o, 2.5);
  const rng = f.rng('skyCrystal', x, z, o.seed);
  const M = skyMaterials(f);
  if (kind === 'pendant') return crystalPendant(f, M, rng, x, Y, z, H, spin);
  if (kind === 'cluster') return crystalCluster(f, M, rng, x, Y, z, H, spin);
  return crystalObelisk(f, M, rng, x, Y, z, H, spin);
}

/**
 * An obelisk crystal's parts in builder `b` (crystal) and gold in the same builder: the body from
 * the lowest tip (y 0) to the top (H).
 * @param {MeshBuilder} b @param {SkyMaterials} M @param {number} H @param {number} r @param {boolean} [orbit]
 */
function obeliskBody(b, M, H, r, orbit = true) {
  const yW = 0.3 * H;
  const yP = 0.45 * H;
  const prof = [[0, 0], [yW, r], [yP, r * 0.95], [H, 0]];
  spindle(b, M.facet, prof);
  const gold = M.magicGold;
  const hex = { segments: 6, smooth: false, phase: Math.PI / 6 };
  // the girdle (the widest ring) and an upper band, a little proud of the facets
  crystalBand(b, gold, prof, yW, Math.max(0.035, H * 0.028), 1.22);
  crystalBand(b, gold, prof, yP, Math.max(0.025, H * 0.016), 1.2);
  // gold tips: a collar and a point over each end
  const yt = 0.86 * H;
  const rt = radiusAt(prof, yt) * 1.26;
  b.lathe(gold, [{ y: yt - H * 0.012, r: rt * 0.82 }, { y: yt, r: rt }, { y: H + H * 0.035, r: 0.003 }], hex);
  const yb = 0.1 * H;
  const rb = radiusAt(prof, yb) * 1.26;
  b.lathe(gold, [{ y: -H * 0.035, r: 0.003 }, { y: yb, r: rb }, { y: yb + H * 0.012, r: rb * 0.82 }], hex);
  // a floating finial above the top
  const gs = Math.max(0.06, r * 0.2);
  gem(b, gold, [0, H * 1.1, 0], gs, gs * 1.6, Math.PI / 4);
  if (!orbit) return;
  // a thin orbit ring round the girdle with three beads
  const ro = Math.max(r * 2.4, 0.45);
  const w = clamp(0.05 + H * 0.006, 0.06, 0.16);
  ringBand(b, gold, ro, w, w * 0.6, { y: yW, segs: ringSegs(ro, 0.2) });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.4;
    gem(b, gold, [Math.cos(a) * ro, yW, -Math.sin(a) * ro], w * 1.3, w * 1.9, a);
  }
}

/** Crystal `obelisk`: slender (its girdle's diameter ≈ a fifth of its height). */
function crystalObelisk(f, M, rng, x, Y, z, H, spin) {
  const r = Math.max(0.1, H * 0.095);
  const cb = f.builder();
  obeliskBody(cb, M, H, r);
  const root = staticRoot(f, f.builder(), 'skyCrystal', x, Y, z);
  const body = spin ? movingPart(f, cb, 'skyCrystal:body') : part(f, cb, 'skyCrystal:body');
  body.rotation.y = rng.range(0, TAU);
  root.add(body);
  const card = glowCard(f, Math.max(1.4, r * 7.5), H * 1.25, H * 0.48, { intensity: 0.46, seed: rng.range(0, 100) });
  (spin ? body : root).add(card);
  root.updateMatrixWorld(true);
  const amp = 0.05 + 0.022 * Math.min(H, 12);
  let ph = rng.range(0, TAU);
  /** @type {PropParts} */
  const parts = { emissives: [glow(M.facet, 'crystal'), glow(M.magicGold, 'magic')] };
  if (spin) {
    parts.update = (dt) => {
      ph = (ph + dt * 1.05) % TAU;
      body.position.y = Math.sin(ph) * amp;
      body.rotation.y = (body.rotation.y + dt * spin) % TAU;
    };
  }
  if (H > 6) {
    parts.lights = [{
      position: new THREE.Vector3(x, Y + H * 0.42, z), color: '#a8dcff', intensity: 1.1,
      distance: clamp(H * 1.1, 6, 12), flicker: 0, nightOnly: false,
    }];
  }
  return f.result(root, parts);
}

/** Crystal `pendant`: points down from a gold collar and chain; the anchor is its top. */
function crystalPendant(f, M, rng, x, Y, z, H, spin) {
  const r = Math.max(0.16, H * 0.12);
  const gold = M.magicGold;
  const hex = { segments: 6, smooth: false, phase: Math.PI / 6 };
  const bail = H * 0.035;
  // static: the chain rising from the bail into the island — the architecture's gold (hardware,
  // and its still batch the level has anyway); the setting that turns with the crystal is the magic's
  const sb = f.builder();
  const chain = M.goldGlow;
  const lh = clamp(H * 0.045, 0.16, 0.6);
  const nl = Math.max(3, Math.ceil(Math.max(1.6, H * 0.4) / (lh * 0.78)));
  const bar = Math.max(0.0625, lh * 0.14);
  for (let k = 0; k < nl; k++) {
    const yc = bail + lh * 0.4 + k * lh * 0.78;
    sb.push([0, yc, 0], k % 2 ? Math.PI / 2 : 0);
    // an open link: two posts and two short bars
    sb.box(chain, [bar, lh, bar], { at: [-lh * 0.24, 0, 0] });
    sb.box(chain, [bar, lh, bar], { at: [lh * 0.24, 0, 0] });
    sb.box(chain, [lh * 0.55, bar, bar], { at: [0, lh * 0.45, 0] });
    sb.box(chain, [lh * 0.55, bar, bar], { at: [0, -lh * 0.45, 0] });
    sb.pop();
  }
  const root = staticRoot(f, sb, 'skyCrystal', x, Y, z);
  // the crystal (turning with its setting): a short crown, a long point down; a jeweller's setting
  // — a band round the shoulder, six prongs up the crown's edges to a small bail —, a girdle band,
  // a gold drop at the tip
  const cb = f.builder();
  const prof = [[-H, 0], [-0.42 * H, r * 0.95], [-0.26 * H, r], [-0.1 * H, r * 0.66], [-0.015 * H, r * 0.12]];
  spindle(cb, M.facet, prof, { dim: 0.35 });
  const ys = -0.1 * H;
  crystalBand(cb, gold, prof, ys, Math.max(0.03, H * 0.012), 1.2);
  const rb = radiusAt(prof, ys) * 1.16;
  const pw = Math.max(0.0625, r * 0.12);
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 6 + (k / 6) * TAU;
    cb.tube(gold, [Math.cos(a) * rb, ys, -Math.sin(a) * rb], [Math.cos(a) * r * 0.2, bail * 0.3, -Math.sin(a) * r * 0.2], pw * 0.6, pw * 0.4, { segments: 4, smooth: false });
  }
  cb.lathe(gold, [{ y: -0.01 * H, r: r * 0.16 }, { y: bail * 0.5, r: r * 0.26 }, { y: bail, r: r * 0.1 }], { ...hex, capTop: true, capBottom: true });
  crystalBand(cb, gold, prof, -0.26 * H, Math.max(0.04, H * 0.02), 1.22);
  crystalBand(cb, gold, prof, -0.42 * H, Math.max(0.03, H * 0.013), 1.2);
  const yt = -0.88 * H;
  const rt = radiusAt(prof, yt) * 1.28;
  cb.lathe(gold, [{ y: -H - H * 0.04, r: 0.003 }, { y: yt, r: rt }, { y: yt + H * 0.012, r: rt * 0.8 }], hex);
  const gs = Math.max(0.07, r * 0.2);
  gem(cb, gold, [0, -H * 1.09, 0], gs, gs * 1.7, Math.PI / 4);
  const body = spin ? movingPart(f, cb, 'skyCrystal:body') : part(f, cb, 'skyCrystal:body');
  body.rotation.y = rng.range(0, TAU);
  root.add(body);
  root.add(glowCard(f, Math.max(1.6, r * 7.5), H * 1.3, -H * 0.52, { intensity: 0.52, seed: rng.range(0, 100) }));
  root.updateMatrixWorld(true);
  const turn = spin * 0.5;
  /** @type {PropParts} */
  const parts = { emissives: [glow(M.facet, 'crystal'), glow(gold, 'magic'), glow(chain, 'gold')] };
  if (spin) parts.update = (dt) => { body.rotation.y = (body.rotation.y + dt * turn) % TAU; };
  return f.result(root, parts);
}

/** Crystal `cluster`: a tall shard and 2–6 smaller ones round it. */
function crystalCluster(f, M, rng, x, Y, z, H, spin) {
  const n = clamp(Math.round(3 + H / 1.6 + rng.range(-0.5, 0.5)), 3, 7);
  const gold = M.magicGold;
  const hex = { segments: 6, smooth: false, phase: Math.PI / 6 };
  const cb = f.builder();
  const shard = (h, r, tipped) => {
    const prof = [[0, 0], [0.32 * h, r], [0.5 * h, r * 0.94], [h, 0]];
    spindle(cb, M.facet, prof, { dim: 0.38 });
    crystalBand(cb, gold, prof, 0.32 * h, Math.max(0.03, h * 0.024), 1.22);
    if (tipped) {
      const yt = 0.87 * h;
      const rt = radiusAt(prof, yt) * 1.26;
      cb.lathe(gold, [{ y: yt - h * 0.012, r: rt * 0.8 }, { y: yt, r: rt }, { y: h * 1.035, r: 0.003 }], hex);
    }
  };
  // the tall one in the middle, the others fanning out from one root round its foot (a bouquet:
  // each leans out from near the middle, the shorter the lower)
  const r0 = Math.max(0.1, H * 0.11);
  shard(H, r0, true);
  const a0 = rng.range(0, TAU);
  for (let k = 1; k < n; k++) {
    const a = a0 + (k / (n - 1)) * TAU + rng.range(-0.3, 0.3);
    const s = rng.range(0.38, 0.7);
    const h = H * s;
    const d = r0 * rng.range(0.5, 0.9);
    const by = H * (0.03 + (0.7 - s) * 0.25) + rng.range(-0.04, 0.04) * H;
    const lean = rng.range(18, 34) * DEG;
    cb.push([Math.cos(a) * d, by, -Math.sin(a) * d], [0, a, -lean, 'YZX']);
    shard(h, Math.max(0.07, h * 0.14), k % 2 === 1);
    cb.pop();
  }
  // a gold collar binding the bouquet's root
  const rr = r0 * 1.7;
  cb.lathe(gold, [{ y: H * 0.02, r: rr * 0.7 }, { y: H * 0.05, r: rr }, { y: H * 0.11, r: rr }, { y: H * 0.14, r: rr * 0.72 }], { ...hex, capBottom: true, capTop: true });
  const root = staticRoot(f, f.builder(), 'skyCrystal', x, Y, z);
  const body = spin ? movingPart(f, cb, 'skyCrystal:cluster') : part(f, cb, 'skyCrystal:cluster');
  body.rotation.y = rng.range(0, TAU);
  root.add(body);
  const card = glowCard(f, Math.max(1.6, H * 1.1), H * 1.2, H * 0.46, { intensity: 0.42, seed: rng.range(0, 100) });
  (spin ? body : root).add(card);
  root.updateMatrixWorld(true);
  const amp = 0.04 + 0.016 * Math.min(H, 12);
  let ph = rng.range(0, TAU);
  const turn = spin * 0.6;
  /** @type {PropParts} */
  const parts = { emissives: [glow(M.facet, 'crystal'), glow(gold, 'magic')] };
  if (spin) {
    parts.update = (dt) => {
      ph = (ph + dt * 0.9) % TAU;
      body.position.y = Math.sin(ph) * amp;
      body.rotation.y = (body.rotation.y + dt * turn) % TAU;
    };
  }
  return f.result(root, parts);
}

// ---------------------------------------------------------------------------------------------
// Rune circles
// ---------------------------------------------------------------------------------------------

/**
 * A circle's gold albedo (a vertex tint, linear): toward the magic's yellow gold. Its gold is the
 * library's glowing gold (a floor circle's still frame shares the architecture's `goldGlow`, so it
 * batches with it), whose deep, orange-leaning albedo reads orange on sunlit marble through the sky
 * level's Neutral curve; tinted, a floor circle reads as inlaid yellow gold. The tint colours what
 * the light shows, not the emission: a circle's glow at night keeps its material's colour.
 */
const CIRCLE_GOLD = [0.95, 1.35, 1.0];

/**
 * Multiply the vertex colours of a group's gold meshes (`goldGlow`, `magicGold`; its own children,
 * as a builder made them) by `tint`.
 * @param {THREE.Object3D} group @param {SkyMaterials} M @param {number[]} tint
 */
function tintGold(group, M, tint) {
  for (const o of group.children) {
    if (!(o instanceof THREE.Mesh) || (o.material !== M.goldGlow && o.material !== M.magicGold)) continue;
    const c = o.geometry.getAttribute('color');
    if (!c) continue;
    for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * tint[0], c.getY(i) * tint[1], c.getZ(i) * tint[2]);
    c.needsUpdate = true;
  }
}

/**
 * A glowing magic circle (SKY_CITY.md §4.2 `runeCircle`) in the XZ plane (tilted `tilt` degrees
 * toward +Z), its layers counter-rotating at multiples of `spin`; on a floor (within 0.5 u of the
 * ground under it: `lift` 0.06, or `opts.y` just over the floor) or hovering. Readable from above
 * and below. A floor circle's still frame is the architecture's gold (gold inlaid in the floor),
 * its turning strokes the magic's; a hovering circle is the magic's gold all through; either way
 * its gold's albedo is tinted toward the magic's yellow (`CIRCLE_GOLD`).
 *  - `sigil`  the `sky_rune` circle: up to a radius of 4.5 the texture across the whole circle on an
 *             outer and a middle annulus turning against each other round a still centre; larger,
 *             a ring of rune medallions turning round a central medallion that turns the other
 *             way, inside golden rims and spokes (the runes keep their pixel size)
 *  - `ring`   a band of glyph strokes between a double rim, a ring of dots and ticks turning the
 *             other way, an inner rim and a still rune medallion at the centre
 *  - `star`   an eight-pointed star in a double rim turning round a rune medallion that turns
 *             the other way
 * @param {PropFactory} f
 * @param {number} x @param {number} y the ground @param {number} z
 * @param {{ kind?: string, radius?: number, lift?: number, y?: number|null, tilt?: number,
 *   spin?: number, seed?: number, id?: string }} [opts]
 * @returns {PropResult}
 */
export function buildRuneCircle(f, x, y, z, opts = {}) {
  const o = plain(opts);
  const kind = pick(RUNE_KINDS, o.kind, 'sigil');
  const R = num(o.radius, 4, 0.5, 40);
  const tilt = num(o.tilt, 0, 0, 90) * DEG;
  const spin = num(o.spin, 0.1, -2, 2);
  const Y = floatY(y, o, 0.06);
  // on a floor (within half a unit of the ground under it, however it was placed): thinner relief
  // and a gentler aura by day (sunlit marble is near the bloom knee)
  const floor = Math.abs(Y - y) < 0.5;
  const rng = f.rng('runeCircle', x, z, o.seed);
  const M = skyMaterials(f);
  // the gold: a hovering circle is the magic's gold all through (light against the clouds and the
  // rock); on a floor the still frame is the architecture's gold (it merges into the batches the
  // level has anyway) and the turning strokes the magic's
  /** @type {CircleCtx} */
  const c = {
    f, M, rng, R, spin, floor,
    sb: f.builder(),
    layers: [],
    t: floor ? 0.025 : clamp(0.03 + R * 0.004, 0.035, 0.12),
    w: clamp(0.06 + R * 0.012, 0.07, 0.42),
    gold: floor ? M.goldGlow : M.magicGold,
    turnGold: M.magicGold,
  };
  c.sb.push(null, [tilt, 0, 0]);
  if (kind === 'ring') circleRing(c);
  else if (kind === 'star') circleStar(c);
  else circleSigil(c);
  c.sb.pop();
  const root = staticRoot(f, c.sb, 'runeCircle', x, Y, z);
  tintGold(root, M, CIRCLE_GOLD);
  /** @type {{ group: THREE.Group, rate: number }[]} */
  const turning = [];
  if (c.layers.length) {
    const tiltG = pivot('runeCircle:tilt');
    tiltG.rotation.x = tilt;
    root.add(tiltG);
    c.layers.forEach((L, i) => {
      const g = movingPart(f, L.b, `runeCircle:layer${i}`);
      tintGold(g, M, CIRCLE_GOLD);
      g.rotation.y = rng.range(0, TAU);
      // a hair above the static plane, alternating, so coplanar layers never fight
      g.position.y = (i + 1) * 0.004;
      tiltG.add(g);
      turning.push({ group: g, rate: L.rate * spin });
    });
  }
  root.add(aura(f, {
    r0: 0, r1: R * 1.18, v0: 0, v1: 1.18, shape: [1, 0.07, floor ? 0.16 : 0.34, 6],
    intensity: floor ? 0.3 : 0.4, day: floor ? GLOW_DAY.floor : GLOW_DAY.circle, seed: rng.range(0, 6.28), segs: ringSegs(R, 0.5),
    tilt, y: c.t * 0.5 + 0.012,
  }));
  root.updateMatrixWorld(true);
  const emissives = [glow(M.rune, 'rune')];
  if (floor) emissives.push(glow(M.goldGlow, 'gold'));
  if (!floor || c.layers.length) emissives.push(glow(M.magicGold, 'magic'));
  /** @type {PropParts} */
  const parts = { emissives };
  if (spin && turning.length) {
    parts.update = (dt) => {
      for (const L of turning) L.group.rotation.y = (L.group.rotation.y + dt * L.rate) % TAU;
    };
  }
  return f.result(root, parts);
}

/**
 * What a circle's kind builds into: the static builder (tilted already), the turning layers (each
 * its own builder and a rate in multiples of `spin`), the relief's height `t` and line width `w`,
 * the gold of its still parts (`gold`) and of its turning ones (`turnGold`; `goldOf` picks).
 * @typedef {object} CircleCtx
 * @property {PropFactory} f
 * @property {SkyMaterials} M
 * @property {import('../../utils/math.js').RNG} rng
 * @property {number} R
 * @property {number} spin
 * @property {boolean} floor
 * @property {MeshBuilder} sb
 * @property {{ b: MeshBuilder, rate: number }[]} layers
 * @property {number} t
 * @property {number} w
 * @property {THREE.Material} gold
 * @property {THREE.Material} turnGold
 */

/**
 * The gold of a part built into `b`: the still one in the static builder, else the turning one.
 * @param {CircleCtx} c @param {MeshBuilder} b
 */
const goldOf = (c, b) => (b === c.sb ? c.gold : c.turnGold);

/**
 * A turning layer of a circle (static when the circle does not turn: its builder is then the
 * static one).
 * @param {CircleCtx} c @param {number} rate @returns {MeshBuilder}
 */
function circleLayer(c, rate) {
  if (!c.spin) return c.sb;
  const b = c.f.builder();
  c.layers.push({ b, rate });
  return b;
}

/** A thin golden rim of a circle (still). @param {CircleCtx} c @param {number} r @param {number} [k] width × */
function rim(c, r, k = 1) {
  ringBand(c.sb, c.gold, r, c.w * k, c.t, { segs: ringSegs(r, 0.24) });
}

/**
 * Where `sky_rune`'s three bands part (pixel/textures/sky.js: nothing is painted at r 11.8–12.4 and
 * 24.2–24.8 of 32): the inner disc, the middle band (the star) and the outer band (the glyphs).
 */
const RUNE_SPLIT = [12.1 / 32, 24.5 / 32];

/** Rune circle `sigil`. @param {CircleCtx} c */
function circleSigil(c) {
  const { R, M } = c;
  const [s0, s1] = RUNE_SPLIT;
  if (R <= 4.5) {
    // the texture over the whole circle: a still centre, the star band and the glyph band turning
    // against each other
    texturedAnnulus(c.sb, M.rune, { r0: 0, r1: R * s0, rt: R });
    texturedAnnulus(circleLayer(c, -1.5), M.rune, { r0: R * s0, r1: R * s1, rt: R });
    texturedAnnulus(circleLayer(c, 1), M.rune, { r0: R * s1, r1: R, rt: R });
    rim(c, R + c.w * 0.5, 0.9);
    return;
  }
  // grand: a central medallion (its centre still, its outer bands turning one way), a ring of
  // medallions turning the other, golden rims and spokes between
  const rc = Math.min(4, R * 0.36);
  texturedAnnulus(c.sb, M.rune, { r0: 0, r1: rc * s0, rt: rc });
  texturedAnnulus(circleLayer(c, -1.4), M.rune, { r0: rc * s0, r1: rc, rt: rc });
  const m = clamp(R * 0.085, 0.9, 2.6);
  const rm = R - m * 1.45;
  const nm = clamp(Math.round((TAU * rm) / (m * 3.1)), 6, 16);
  const ring = circleLayer(c, 1);
  for (let k = 0; k < nm; k++) {
    const a = (k / nm) * TAU;
    const cx = Math.cos(a) * rm;
    const cz = -Math.sin(a) * rm;
    texturedAnnulus(ring, M.rune, { cx, cz, r0: 0, r1: m, rt: m, segs: 20 });
  }
  rim(c, R, 1.2);
  rim(c, R - c.w * 2.6, 0.5);
  rim(c, rm + m * 1.14, 0.7);
  rim(c, rm - m * 1.14, 0.7);
  rim(c, rc + c.w * 0.9, 0.9);
  // eight spokes from the centre's rim to the medallions' inner rim, a gem where each meets it
  const r0 = rc + c.w * 1.4;
  const r1 = rm - m * 1.14 - c.w * 0.5;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + Math.PI / 8;
    flatBar(c.sb, c.gold, [Math.cos(a) * r0, -Math.sin(a) * r0], [Math.cos(a) * r1, -Math.sin(a) * r1], c.w * 0.6, c.t);
    gem(c.sb, c.gold, [Math.cos(a) * (r1 + c.w * 0.2), 0, -Math.sin(a) * (r1 + c.w * 0.2)], c.w * 1.1, c.t * 2, a);
  }
}

/**
 * Glyph strokes of a rune (u along the circle, v across it, both −0.5 … 0.5): a stem and one or two
 * marks, chosen by the rng.
 */
const GLYPH_MARKS = [
  [[-0.32, 0.5, 0, 0.1], [0, 0.1, 0.32, 0.5]], // a chevron
  [[-0.34, -0.1, 0.34, -0.1]], // a cross bar
  [[0, 0.5, 0.34, 0.2]], // a flag
  [[-0.34, -0.5, 0.34, 0.5]], // a diagonal
  [[-0.3, 0.32, 0.3, 0.32], [-0.3, -0.32, 0.3, -0.32]], // two bars
  [[0, -0.12, 0.32, -0.5], [0, -0.12, -0.32, -0.5]], // a fork
  [[0.3, -0.5, 0.3, 0.5]], // a second stem
];

/** Rune circle `ring`. @param {CircleCtx} c */
function circleRing(c) {
  const { R, M, rng } = c;
  const band = clamp(R * 0.12, 0.35, 3.2);
  rim(c, R, 1.1);
  rim(c, R - band - c.w, 0.8);
  // the glyph band (turning)
  const gl = circleLayer(c, 1);
  const gold = goldOf(c, gl);
  const rg = R - band / 2 - c.w * 0.5;
  const gh = band * 0.62;
  const gw = gh * 0.62;
  const ng = clamp(Math.round((TAU * rg) / (gw * 1.9)), 10, 72);
  const sw = clamp(gh * 0.1, 0.05, 0.3);
  for (let k = 0; k < ng; k++) {
    const a = (k / ng) * TAU;
    const n = [Math.cos(a), -Math.sin(a)];
    const tg = [-Math.sin(a), -Math.cos(a)];
    const P = (u, v) => [n[0] * (rg + v * gh) + tg[0] * u * gw, n[1] * (rg + v * gh) + tg[1] * u * gw];
    if (k % 6 === 0) {
      // a gem between runes every sixth slot
      const p = P(0, 0);
      gem(gl, gold, [p[0], 0, p[1]], gh * 0.26, c.t * 2.2, a);
      continue;
    }
    flatBar(gl, gold, P(0, -0.5), P(0, 0.5), sw, c.t * 0.8);
    const marks = rng.int(1, 2);
    for (let i = 0; i < marks; i++) {
      for (const [u0, v0, u1, v1] of rng.pick(GLYPH_MARKS)) flatBar(gl, gold, P(u0, v0), P(u1, v1), sw, c.t * 0.8);
    }
  }
  // a ring of dots and ticks turning the other way
  const dl = circleLayer(c, -1.7);
  const dgold = goldOf(c, dl);
  const rd = R - band - c.w * 2.6;
  const nd = clamp(Math.round((TAU * rd) / (c.w * 4.5)), 16, 128);
  for (let k = 0; k < nd; k++) {
    const a = (k / nd) * TAU;
    if (k % 4 === 0) radialBox(dl, dgold, a, rd - c.w * 1.2, c.w * 3, c.t * 0.8, c.w * 0.5);
    else gem(dl, dgold, [Math.cos(a) * rd, 0, -Math.sin(a) * rd], c.w * 0.5, c.t, a);
  }
  // the inner rim and a still medallion at the centre
  const ri = Math.min(R * 0.42, rd - c.w * 4);
  rim(c, ri, 0.9);
  const rc = Math.min(4, ri - c.w * 1.5);
  if (rc > 0.3) texturedAnnulus(c.sb, M.rune, { r0: 0, r1: rc, rt: rc });
}

/** Rune circle `star`. @param {CircleCtx} c */
function circleStar(c) {
  const { R, M } = c;
  rim(c, R, 1.1);
  rim(c, R - c.w * 2.4, 0.55);
  // the eight-pointed star {8/3} and a circle of gems at its points (turning)
  const st = circleLayer(c, 1);
  const gold = goldOf(c, st);
  const rs = R - c.w * 3.4;
  const pts = Array.from({ length: 8 }, (_, k) => {
    const a = (k / 8) * TAU + Math.PI / 8;
    return [Math.cos(a) * rs, -Math.sin(a) * rs];
  });
  const sw = clamp(R * 0.016, 0.06, 0.36);
  for (let k = 0; k < 8; k++) flatBar(st, gold, pts[k], pts[(k + 3) % 8], sw, c.t);
  // the inner octagon where the star's lines cross
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + Math.PI / 8;
    gem(st, gold, [Math.cos(a) * rs, 0, -Math.sin(a) * rs], sw * 1.9, c.t * 2.5, a);
  }
  // the inner rim and the turning medallion
  const ri = rs * 0.38;
  rim(c, ri, 0.9);
  const rc = Math.min(4, ri - c.w);
  if (rc > 0.25) texturedAnnulus(circleLayer(c, -1.6), M.rune, { r0: 0, r1: rc, rt: rc });
}

// ---------------------------------------------------------------------------------------------
// The beam
// ---------------------------------------------------------------------------------------------


/**
 * The beam's colours (linear HDR): its core (white-hot, a hint of the hue) and its soft glow.
 * `white` is the painting's column of light: a white-blue core far over the bloom threshold in a
 * blue glow (its one-texel rim, `outer` × 1.7, keeps it apart from a pale sky by day).
 */
const BEAM_TONES = Object.freeze({
  gold: Object.freeze({ core: [1.5, 1.14, 0.62], outer: [0.58, 0.31, 0.07] }),
  white: Object.freeze({ core: [2.2, 2.3, 2.6], outer: [0.3, 0.52, 1.15] }),
  blue: Object.freeze({ core: [0.86, 1.18, 1.52], outer: [0.1, 0.27, 0.68] }),
});

/**
 * The beam's vertex stage: one quad turned about the vertical axis toward the camera (as a god ray
 * about its own axis), `uHalf` wide either side; vUv = (across in world units, height above the base).
 */
const BEAM_VERT = /* glsl */ `
uniform float uHeight;
uniform float uHalf;
uniform float uBelow;
varying vec2 vUv;
varying float vNear;
#include <common>
#include <fog_pars_vertex>
void main() {
  vec3 base = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  float h = mix( - uBelow, uHeight, position.y );
  vec3 c = base + vec3( 0.0, h, 0.0 );
  vec2 hz = cameraPosition.xz - base.xz;
  float hl = length( hz );
  vec2 dir = hl > 1e-4 ? hz / hl : vec2( 0.0, 1.0 );
  vec3 side = vec3( dir.y, 0.0, - dir.x );
  float u = position.x * 2.0 * uHalf;
  vec3 wp = c + side * u;
  vUv = vec2( u, h );
  vNear = hl;
  vec4 mvPosition = viewMatrix * vec4( wp, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

/**
 * The beam's light. uMode 1 — the core: opaque and depth-writing (so the depth of field keeps it
 * sharp; KNOWN_ISSUES REN-04), whole texels wide on the world pixel grid, streaks running up it,
 * tapering to a point near the top (from 0.3 to 0.88 of its height), fogged like any surface.
 * uMode 0 — the glow round it: additive, a soft falloff within `uRadius`, the same streaks, a long
 * fade toward the top, the flare where it leaves its base, a third brighter at night, fading with
 * the fog as `× (1 − fog)`.
 */
const BEAM_FRAG = /* glsl */ `
uniform float uMode;
uniform float uTime;
uniform float uNight;
uniform float uSeed;
uniform float uIntensity;
uniform float uHeight;
uniform float uRadius;
uniform float uCoreW;
uniform vec3 uCore;
uniform vec3 uOuter;
varying vec2 vUv;
varying float vNear;
#include <common>
#include <fog_pars_fragment>
float bh( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}
float bn( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( bh( i ), bh( i + vec2( 1.0, 0.0 ) ), u.x ), mix( bh( i + vec2( 0.0, 1.0 ) ), bh( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
void main() {
  float xw = vUv.x;           // across (u; 0 the axis)
  float h = vUv.y;            // height above the base (u)
  float t = mod( uTime, 600.0 );
  // the world pixel grid (16 texels a unit)
  float xq = ( floor( xw * 16.0 ) + 0.5 ) / 16.0;
  float hq = floor( h * 16.0 ) / 16.0;
  float s1 = bn( vec2( xq * 2.4 / uRadius + uSeed * 7.0, hq * 0.14 - t * 1.5 ) );
  float s2 = bn( vec2( xq * 5.6 / uRadius - uSeed * 3.0, hq * 0.4 - t * 3.1 ) );
  float streak = smoothstep( 0.2, 0.86, s1 * 0.6 + s2 * 0.4 );
  float rise = clamp( h / uHeight, 0.0, 1.0 );
  float shimmer = 0.92 + 0.08 * sin( t * 1.3 + uSeed * 6.283 + h * 0.07 );
  vec3 col;
  if ( uMode > 0.5 ) {
    // a little swell at the foot, a taper to nothing near the top
    float w = uCoreW * ( 1.0 - smoothstep( 0.3, 0.88, rise ) ) * ( 1.0 + 0.6 * exp( - h * h / ( uRadius * uRadius ) ) );
    if ( abs( xq ) > w || h < 0.0 ) discard;
    // a white-hot heart, its outermost texel each side the beam's own hue (an outline that keeps
    // the core apart from a pale sky by day)
    float rim = step( w - 0.0625, abs( xq ) ) * step( 0.1, w );
    col = mix( uCore * ( 0.72 + 0.28 * streak ), uOuter * 1.7, rim ) * shimmer * uIntensity;
    gl_FragColor = vec4( col, 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
    return;
  }
  float x = xw / uRadius;
  float outer = exp( - x * x * 2.4 );
  float inner = exp( - x * x * 10.0 );
  float top = 1.0 - smoothstep( 0.03, 1.0, rise );
  top *= top;
  float foot = smoothstep( - 0.25 * uRadius, 0.45 * uRadius, h );
  float fr = length( vec2( xw, h ) ) / ( uRadius * 1.6 );
  float flare = exp( - fr * fr * 3.2 ) * ( 0.86 + 0.14 * sin( t * 2.1 + uSeed ) );
  col = ( uOuter * outer * ( 0.6 + 0.4 * streak ) + uCore * inner * 0.16 * ( 0.5 + 0.5 * streak ) ) * top * foot * shimmer
      + uCore * flare * 0.42;
  col *= uIntensity * mix( 1.0, 1.35, uNight ) * smoothstep( uRadius * 0.5, uRadius * 2.5, vNear );
  ${ADDITIVE_FOG}
  if ( max( col.r, max( col.g, col.b ) ) < 0.002 ) discard;
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * A vertical beam of light (SKY_CITY.md §4.2 `lightBeam`) rising `height` from its base at the
 * anchor: a white-hot core and a soft glow of the beam's colour within `radius`, streaks running up
 * both on the world pixel grid, a long fade toward the top, a flare at the base and a slow shimmer.
 * Two quads of one ShaderMaterial program, turned about the vertical toward the camera (as GodRays
 * turn about their axis): the core opaque and depth-writing (sharp in the depth of field, tapering
 * to a point), the glow additive (fogged as `× (1 − fog)`, screen-blended onto the canvas without
 * PostFX). Its own light: independent of the sun, the weather and the game's GodRays; the glow a
 * third brighter at night. Colours: `gold`, `white`, `blue`. No collider, no shadow, no light
 * descriptor, nothing per frame (the shader runs on `uTime`).
 * @param {PropFactory} f
 * @param {number} x @param {number} y the ground @param {number} z
 * @param {{ radius?: number, height?: number, lift?: number, y?: number|null, color?: string,
 *   seed?: number, id?: string }} [opts]
 * @returns {PropResult}
 */
export function buildLightBeam(f, x, y, z, opts = {}) {
  const o = plain(opts);
  const r = num(o.radius, 1.2, 0.2, 8);
  const H = num(o.height, 90, 5, 200);
  const Y = floatY(y, o, 0);
  const tone = BEAM_TONES[pick(BEAM_COLORS, o.color, 'gold')];
  const rng = f.rng('lightBeam', x, z, o.seed);
  const below = r * 1.2;
  const coreW = Math.max(0.09, r * 0.15);
  const seed = rng.range(0, 10);
  /**
   * One of the beam's quads (`half` wide either side of the axis).
   * @param {number} mode @param {number} half
   */
  const quad = (mode, half) => {
    const geometry = new THREE.PlaneGeometry(1, 1, 1, mode ? 8 : 24);
    geometry.translate(0, 0.5, 0);
    // placed in the vertex shader: the bounds are the beam's whole column
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (H - below) / 2, 0), (H + below) / 2 + half);
    geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-half, -below, -half), new THREE.Vector3(half, H, half));
    f.track([geometry]);
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uMode: { value: mode },
      uHeight: { value: H },
      uHalf: { value: half },
      uBelow: { value: mode ? 0 : below },
      uRadius: { value: r },
      uCoreW: { value: coreW },
      uSeed: { value: seed },
      uIntensity: { value: 1 },
      uCore: { value: new THREE.Color(tone.core[0], tone.core[1], tone.core[2]) },
      uOuter: { value: new THREE.Color(tone.outer[0], tone.outer[1], tone.outer[2]) },
    }]);
    uniforms.uTime = globalUniforms.uTime;
    uniforms.uNight = globalUniforms.uNight;
    uniforms.uFogStart = globalUniforms.uFogStart;
    const material = new THREE.ShaderMaterial({
      name: 'luminati:sky-beam',
      uniforms,
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      fog: true,
      side: THREE.DoubleSide,
      ...(mode ? {} : { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = mode ? 'lightBeam:core' : 'lightBeam:glow';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (!mode) {
      material.forceSinglePass = true;
      mesh.renderOrder = RENDER_ORDER.GODRAYS;
      mesh.onBeforeRender = screenBlendSwitch(material);
    }
    return { mesh, material };
  };
  const core = quad(1, coreW * 1.7 + 0.07);
  const glowQ = quad(0, r * 2.1);
  const root = new THREE.Group();
  root.name = 'lightBeam';
  root.position.set(x, Y, z);
  root.add(core.mesh, glowQ.mesh);
  root.updateMatrixWorld(true);
  return f.result(root, { materials: [core.material, glowQ.material] });
}
