import * as THREE from 'three';
import { RENDER_ORDER } from '../../constants.js';
import { hash2, smoothstep } from '../../utils/math.js';
import { globalUniforms } from '../../render/GlobalUniforms.js';
import { optNum } from '../../level/ObjectCatalog.js';
import { waterfallDir } from '../Water.js';
import { PALETTE } from '../../pixel/Palette.js';

/**
 * @import { PropFactory, PropResult } from '../Props.js'
 */

/**
 * SkyFall.js — a waterfall pouring off an island's edge into the void (docs/contracts/SKY_CITY.md
 * §4.3, §6.2): the `waterfall` type with a finite `drop`. In the sky kit's chunk (../SkyKitParts.js).
 * Owner: package F (bridges and falls).
 *
 * `buildSkyFall(f, x, z, top, drop, { width, facing, seed, id })` builds one curtain from the water
 * surface `top` at the lip on the tile edge (x, z) toward `facing`:
 *  - the sheet reaches back 0.3 over the water, bends over the lip in an outward arc and falls
 *    `drop` units — its rows dense where it bends, sparse where it falls straight — flaring as it
 *    falls (a narrow fall into a veil: ≈ 2.25 × at 2 u, a 2-u fall ≈ 6 u wide 30 u down; a broad one
 *    keeps its curtain: ≈ 1.5 × at 6 u; plus a drift with the depth) and billowing out in the middle
 *    (a crescent, so a fall seen edge-on keeps some body);
 *  - its shader (`luminati:sky-fall`, lit and shadowed like the terrain, fogged, one program for every
 *    sky fall) paints white water in square pixels of 16 per unit — a white body, a touch warm,
 *    under the terrain's light (by day mostly its brightness) × `BRIGHT` (white water scatters;
 *    under the bloom's knee), lavender-blue ribbons: light and lavender-blue streaks that
 *    **accelerate** down the fall (they ride the water's time of flight
 *    from the lip, so they stretch as they fall and never shear however long the game runs), a
 *    little lip foam and sparkling droplets in the upper curtain, ragged edges that fray more and
 *    more as it falls;
 *  - it pours whole most of the way down and over its lower ≈ 30 % (`DISSOLVE_AT` 0.7) **dissolves
 *    into the air**: falling clumps of water thin out under an ordered dither, whitening toward
 *    mist, until nothing is left at the bottom — never a hard edge, no pool, no splash at a foot in
 *    the air;
 *  - its `emitters` are ONE 'mist' emitter (the preset with overrides: no new program; one draw
 *    call) over the dissolve's lower part, from ≈ 0.76 of the drop to the foot: the foot's cloud of
 *    spray, as wide as the curtain there.
 * The curtain is one unmerged mesh (one draw call; a ShaderMaterial made here, at build time, so
 * the warm-up compiles it), casting no shadow. No colliders. Animated on the GPU by `uTime`.
 */

/**
 * The water's palette (sRGB; the uniforms hold it linear): body, deeper body, dark and light
 * streaks, foam, mist — white water, aerated all the way down, the painting's: a white body, a
 * touch warm (never cyan), the deeper ribbons and the dark streaks a soft lavender blue (the strands
 * keep their contrast against the white clouds, and the water reads as water: the painting's falls
 * are white with blue-lavender strands in their shade, warm only where the sun is full on them).
 */
const COLORS = Object.freeze({
  body: '#f6f1ec',
  deep: '#d0d8ee',
  dark: '#98a8d4',
  light: '#fffaf6',
  foam: '#ffffff',
  mist: '#f6f4f4',
});

/** Where (share of the drop) the curtain starts to dissolve: it pours whole most of the way down. */
const DISSOLVE_AT = 0.7;
/**
 * The body's light by day over the terrain's Lambert (white water scatters; under the bloom's knee,
 * and under the tone curve's shoulder, where a warm white would turn neutral).
 */
const BRIGHT = 0.9;
/** The fall's speed model: the water's speed over the lip (u/s) and its stylised acceleration. */
const V0 = 1.5;
const G = 2.2;

const FALL_VERT = /* glsl */ `
attribute vec3 aFall;
varying vec2 vUv;
varying vec3 vFall;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
  vUv = uv;
  vFall = aFall;
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <logdepthbuf_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  #include <fog_vertex>
  vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
}
`;

// (the lit-water helpers of Water.js: the scene's real lights, Lambert-normalised, so the fall
// matches the terrain at every hour)
const FALL_FRAG = /* glsl */ `
uniform float uTime;
uniform float uNight;
uniform vec3 uSunColor;
uniform vec3 uFogColor;
uniform float uDrop;
uniform float uLipArc;
uniform float uSeed;
uniform float uDisStart;
uniform float uBright;
uniform float uV0;
uniform float uG;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uFoam;
uniform vec3 uMist;
uniform vec3 uLip;
varying vec2 vUv;
varying vec3 vFall;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
float lmHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float lmNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(lmHash(i), lmHash(i + vec2(1.0, 0.0)), u.x),
             mix(lmHash(i + vec2(0.0, 1.0)), lmHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float lmBayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float lmBayer4(vec2 a) { return lmBayer2(0.5 * a) * 0.25 + lmBayer2(a); }
vec3 lmSaturate(vec3 c, float amount) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return max(mix(vec3(l), c, amount), 0.0);
}
vec3 lmNeutral(vec3 irr, float amount) {
  return mix(irr, vec3(dot(irr, vec3(0.2126, 0.7152, 0.0722))), amount);
}
vec3 lmIrradiance(vec3 nW, vec3 posW, float shadow) {
  vec3 n = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
  vec3 irr = ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
  for (int i = 0; i < NUM_HEMI_LIGHTS; i++) irr += getHemisphereLightIrradiance(hemisphereLights[i], n);
  #endif
  #if NUM_DIR_LIGHTS > 0
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) irr += directionalLights[i].color * max(dot(n, directionalLights[i].direction), 0.0) * shadow;
  #endif
  #if NUM_POINT_LIGHTS > 0
  vec3 lmVp = (viewMatrix * vec4(posW, 1.0)).xyz;
  IncidentLight lmIl;
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    getPointLightInfo(pointLights[i], lmVp, lmIl);
    irr += lmIl.color * max(dot(n, lmIl.direction), 0.0);
  }
  #endif
  return irr * RECIPROCAL_PI;
}
void main() {
  #include <logdepthbuf_fragment>
  float t = uTime;
  // the sheet's pixels (16 per unit, square however far the curtain has spread): columns across it
  // in world units, rows along it (the streaks and the dither never swim or stretch)
  float px = floor(vFall.y * 16.0);
  float colX = px + 4096.0;
  float py = floor(vUv.y * 16.0);
  float frac = clamp(vFall.x / uDrop, 0.0, 1.0);
  // the water's time of flight from the lip: features ride tq = const, so they accelerate and
  // stretch as they fall and the pattern never shears
  float d = max(0.0, (py + 0.5) / 16.0 - uLipArc);
  float tau = vUv.y < uLipArc ? (vUv.y - uLipArc) / uV0 : (sqrt(uV0 * uV0 + 2.0 * uG * d) - uV0) / uG;
  float tq = tau - t;
  float h1 = lmHash(vec2(colX, uSeed));
  float h2 = lmHash(vec2(floor(colX / 3.0), uSeed + 5.0));
  float s1 = fract(tq * (1.7 + 1.1 * h1) + h1 * 7.0);
  float s2 = fract(tq * (0.55 + 0.35 * h2) + h2 * 3.0);
  vec3 albedo = mix(uC1, uC0, 0.25 + 0.6 * h2);
  // clear water at the lip, aerating to white within a couple of units of the fall
  float clear = 1.0 - smoothstep(0.0, 1.8, d + h1 * 0.5);
  albedo = mix(albedo, uLip, clear * 0.75);
  // folds across the curtain (≈ 0.8 u): the deeper water between the ribbons of white
  float fold = lmNoise(vec2(colX * 0.08 + uSeed * 0.71, 0.5 + uSeed));
  albedo = mix(albedo, uC1, smoothstep(0.5, 0.82, fold) * 0.55);
  albedo = mix(albedo, uC2, step(0.72, s2) * (0.65 + 0.3 * fold));
  albedo = mix(albedo, uC3, step(s1, 0.18));
  albedo = mix(albedo, uFoam, step(0.93, s1));
  // a little foam where the water bends over the lip
  float lipFoam = 1.0 - step(0.1 + 0.16 * lmHash(vec2(colX, mod(floor(t * 6.0), 4096.0))), abs(vUv.y - uLipArc));
  float foam = lipFoam * 0.85;
  albedo = mix(albedo, uFoam, foam);

  // the dissolve: falling clumps thin out under an ordered dither, whitening toward mist
  float jit = (h1 - 0.5) * 0.14 + (lmNoise(vec2(colX * 0.11, uSeed * 0.37)) - 0.5) * 0.22;
  float dis = smoothstep(uDisStart, 1.0, frac + jit);
  float c1 = lmNoise(vec2(colX * 0.27 + uSeed * 1.7, tq * 1.25));
  float c2 = lmNoise(vec2(colX * 0.7 - uSeed, tq * 2.8 + 11.0));
  float clump = c1 * 0.65 + c2 * 0.35;
  float dens = clamp((1.0 - dis) * 1.45 - dis * (1.0 - clump) * 1.05, 0.0, 1.0);
  if (dens < lmBayer4(vec2(px, py)) + 0.001) discard;
  albedo = mix(albedo, uMist, smoothstep(0.05, 0.75, dis) * 0.85);

  // ragged side edges, fraying more and more as it falls
  float edgePx = (vFall.z - abs(vFall.y)) * 16.0;
  float side = step(0.0, vFall.y);
  float fray = (1.0 + 7.0 * frac + 10.0 * dis) * lmNoise(vec2(tq * 2.2 + side * 17.0, side * 5.0 + uSeed));
  if (edgePx < fray) discard;
  float jag = lmHash(vec2(py + mod(floor(t * 10.0), 4096.0) * 3.0, colX + uSeed));
  if (edgePx < fray + 1.0 && jag < 0.55) discard;
  if (edgePx < fray + 2.0 && jag < 0.18) discard;
  // a soft entry from the water's surface
  float entry = smoothstep(0.0, 0.18, vUv.y);
  if (entry < lmBayer4(vec2(colX, py)) * 0.999) discard;

  // lighting (the normal leans up: falling water scatters the sky's light — by day mostly its
  // brightness: the fill's mauve would dye the white water pink)
  float shadow = getShadowMask();
  vec3 nW = normalize((gl_FrontFacing ? vWorldNormal : -vWorldNormal) + vec3(0.0, 1.1, 0.0));
  float nightF = clamp(uNight, 0.0, 1.0);
  vec3 col = albedo * lmNeutral(lmIrradiance(nW, vWorldPos, shadow), 0.7 * (1.0 - nightF)) * mix(uBright, 1.04, nightF);
  col = lmSaturate(mix(col, uFogColor, 0.05 + 0.14 * dis), mix(1.08, 1.0, nightF));
  // sparkling droplets in the white water of the upper curtain (HDR: they bloom)
  float sp = step(0.988, lmHash(vec2(colX, py) + mod(floor(t * 9.0), 4096.0) * vec2(3.1, 7.7)));
  col += sp * (uSunColor * 2.0 + vec3(0.1)) * shadow * (1.0 - 0.8 * nightF) * step(0.5, foam + step(0.93, s1)) * (1.0 - dis);
  gl_FragColor = vec4(col, mix(0.88, 1.0, foam) * (1.0 - 0.3 * dis));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

/** Linear colour of an sRGB hex. @param {string} hex */
const lin = (hex) => new THREE.Color(hex);

/**
 * A waterfall pouring off an island's edge into the void (see the file header).
 * @param {PropFactory} f
 * @param {number} x @param {number} z the lip: the fall's centre on the tile edge
 * @param {number} top the water surface upstream (world y)
 * @param {number} drop how far the curtain falls below `top` (1–120)
 * @param {{ width?: number, facing?: string, seed?: number, id?: string }} [opts] width (2: at the
 *   lip; it widens as it falls), facing (the direction it falls toward: 'N' | 'S' | 'E' | 'W',
 *   `waterfallDir`), seed (the streaks' pattern; default from the position), id (its name)
 * @returns {PropResult} the curtain (`object`), its mist `emitters`; no colliders
 */
export function buildSkyFall(f, x, z, top, drop, { width = 2, facing = 'S', seed, id } = {}) {
  const [fx, fz] = waterfallDir(facing);
  const rx = fz; // "right" as seen by a viewer looking at the fall
  const rz = -fx;
  const W = optNum(width, 2, 0.5, 12);
  const D = optNum(drop, 30, 1, 120);
  const top0 = Number.isFinite(top) ? top : 0;
  const sd = Number.isFinite(seed) ? seed : Math.floor(hash2(Math.round(x * 16), Math.round(z * 16), 77) * 1000);

  // the profile (outward offset, y relative to the surface, drop below the lip): over the water,
  // over the lip, then rows dense where the sheet bends and sparse where it falls straight
  const lip = 0.3;
  const outAt = (d) => 0.04 + 0.3 * Math.sqrt(d) + 0.04 * (d / D);
  const bulgeAt = (d) => 0.1 * smoothstep(0, 1.5, d) + 0.016 * d;
  // (a narrow fall flares into a veil — 2.25 × at 2 u —, a broad one keeps its curtain: 1.5 × at 6 u)
  const flare = 1.25 * Math.min(1, Math.sqrt(2 / W) * 0.9 + 0.1);
  const halfAt = (d) => (W / 2) * (1 + flare * smoothstep(0.05, 1, d / D)) + 0.03 * d;
  /** @type {[number, number, number][]} */
  const prof = [[-lip, 0.012, 0], [-lip * 0.35, 0.012, 0], [0, 0.004, 0]];
  const N = Math.max(16, Math.ceil(D / 0.9) + 6);
  for (let k = 1; k <= N; k++) {
    const d = D * Math.pow(k / N, 1.6);
    prof.push([outAt(d), -d, d]);
  }
  const arc = [0];
  for (let k = 1; k < prof.length; k++) arc.push(arc[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]));
  const lipArc = arc[2];

  const cols = Math.max(4, Math.ceil(W * 4));
  const nr = prof.length;
  const pos = new Float32Array((cols + 1) * nr * 3);
  const uvs = new Float32Array((cols + 1) * nr * 2);
  const fall = new Float32Array((cols + 1) * nr * 3);
  let vi = 0;
  for (let c = 0; c <= cols; c++) {
    const u = c / cols;
    const across = 2 * u - 1;
    for (let k = 0; k < nr; k++) {
      const [o0, yy, d] = prof[k];
      const hw = halfAt(d);
      const lat = across * hw;
      const o = o0 + bulgeAt(d) * (1 - across * across);
      pos[vi * 3] = rx * lat + fx * o;
      pos[vi * 3 + 1] = yy;
      pos[vi * 3 + 2] = rz * lat + fz * o;
      uvs[vi * 2] = u;
      uvs[vi * 2 + 1] = arc[k];
      fall[vi * 3] = d;
      fall[vi * 3 + 1] = lat;
      fall[vi * 3 + 2] = hw;
      vi++;
    }
  }
  const idx = [];
  for (let c = 0; c < cols; c++) {
    for (let k = 0; k < nr - 1; k++) {
      const a = c * nr + k;
      const b = (c + 1) * nr + k;
      // front face toward `facing`: (a, a+1, b+1), (a, b+1, b) — as createWaterfall winds it
      idx.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aFall', new THREE.BufferAttribute(fall, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  // lit like the terrain (lights + shadows); the engine's uniforms shared by reference
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog, {
    uDrop: { value: D },
    uLipArc: { value: lipArc },
    uSeed: { value: sd % 97 },
    uDisStart: { value: DISSOLVE_AT },
    uBright: { value: BRIGHT },
    uV0: { value: V0 },
    uG: { value: G },
    uC0: { value: lin(COLORS.body) },
    uC1: { value: lin(COLORS.deep) },
    uC2: { value: lin(COLORS.dark) },
    uC3: { value: lin(COLORS.light) },
    uFoam: { value: lin(COLORS.foam) },
    uMist: { value: lin(COLORS.mist) },
    uLip: { value: lin(PALETTE.water[4]) },
  }]);
  uniforms.uTime = globalUniforms.uTime;
  uniforms.uNight = globalUniforms.uNight;
  uniforms.uSunColor = globalUniforms.uSunColor;
  uniforms.uFogColor = globalUniforms.uFogColor;
  uniforms.uFogStart = globalUniforms.uFogStart;
  const mat = new THREE.ShaderMaterial({
    name: 'luminati:sky-fall',
    uniforms,
    vertexShader: FALL_VERT,
    fragmentShader: FALL_FRAG,
    fog: true,
    lights: true,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    // (one sheet: no back-then-front pass pair)
    forceSinglePass: true,
  });
  const sheet = new THREE.Mesh(geo, mat);
  sheet.name = 'SkyFallSheet';
  sheet.renderOrder = RENDER_ORDER.WATER + 1;
  sheet.castShadow = false;
  sheet.receiveShadow = true;
  const group = new THREE.Group();
  group.name = id ? `SkyFall:${id}` : 'SkyFall';
  group.position.set(x, top0, z);
  group.add(sheet);
  group.updateMatrixWorld(true);
  f.track([geo]);

  // the mist where the water dissolves: ONE emitter (one draw call) down the dissolve's lower part,
  // from ≈ 0.76 of the drop to the foot — the foot's cloud of spray, as wide as the curtain there and
  // a little thicker toward the bottom (its particles grow as they sink)
  // (a short fall — under 12 u — keeps a small one at 0.84 of its drop)
  const alongX = fx !== 0;
  const short = D < 12;
  const d0 = D * 0.76;
  const d1 = D * (short ? 0.92 : 0.96);
  const dm = (d0 + d1) / 2;
  const o = outAt(dm) + bulgeAt(dm) * 0.7 + 0.15;
  const span = 2 * halfAt(short ? dm : d1) * (short ? 1 : 1.1);
  const tall = short ? Math.min(3.6, D * 0.12) : d1 - d0 + Math.min(1.8, D * 0.06);
  const thick = short ? 0.9 : 1.2;
  const emitters = [{
    preset: 'mist',
    position: new THREE.Vector3(x + fx * o, top0 - dm, z + fz * o),
    spawnSize: alongX ? [thick, tall, span] : [span, tall, thick],
    velocity: [fx * 0.28, -0.22, fz * 0.28],
    velocityVariance: alongX ? [0.3, 0.2, 0.5] : [0.5, 0.2, 0.3],
    radial: short ? 0.22 : 0.28,
    gravity: -0.04,
    drag: 0.55,
    windInfluence: 0.3,
    turbulence: [0.35, 0.8],
    count: Math.round(short ? 10 + 3.5 * W : 24 + 7 * W),
    life: [2.8, 4.8],
    size: short ? [0.9, 1.6] : [1.05, 1.85],
    sizeEnd: short ? 3.4 : 3.8,
    color: '#faf7f6',
    colorEnd: '#ebe8f0',
    alpha: short ? 0.16 : 0.2,
    fade: [0.22, 0.55],
    lit: 0.85,
    width: W,
  }];
  return f.result(group, { emitters, materials: [mat] });
}
