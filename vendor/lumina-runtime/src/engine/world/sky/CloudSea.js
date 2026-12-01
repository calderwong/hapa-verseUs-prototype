import * as THREE from 'three';
import { globalUniforms } from '../../render/GlobalUniforms.js';
import { hash2, fbm2 } from '../../utils/math.js';

/**
 * CloudSea — the sea of clouds the sky city floats over, and the cloud look the rest of the sky
 * surroundings share (docs/contracts/SKY_CITY.md §3, §4.4; ./SkyScenery.js builds the scene).
 *
 * The sea is the background of nearly every frame (the play camera looks 18–46° down: through every
 * gap between the islands and past the map's edge it sees the sea 50–180 u away), so it is drawn as
 * real cumulus rather than a flat texture: ONE camera-following plane at the top of a cloud slab
 * (`sky.clouds.y`, default −26) whose fragment shader marches the view ray down through the slab
 * against a cumulus height field (relief mapping) — round heads that hide one another, valleys
 * between them, true parallax as the camera moves. The field is world-space (no swimming) and
 * drifts with the wind (integrated on the CPU, `update`); it is lit by the shared sun / moon
 * (`uSunDirection`, `uSunColor`) with soft self-shadowing (samples toward the light) and the
 * islands' shadows (a mask of the map's land projected along the light), occluded by height in
 * the slab, and painted in six posterised bands (deep hollow … sunlit rim) with ordered dithering
 * at the band edges — pixel art that survives the far depth-of-field blur as soft forms: by day the
 * painting's ramp, a lavender-mauve shade turning rose in the half light under warm peach whites.
 * Every colour derives from the lit cloud colour / shade (`clouds.color` / `shade`) under the sky's
 * light (`uFogColor`: the horizon, on a sky level turned toward a lavender haze that keeps the
 * hour, LightingSystem `setHaze`) and the sun's, so every hour, the night and an overcast agree.
 * Its own haze (`sky.haze` × the scene fog's density, from the fog start) and a fade to the fog
 * colour from 300 to 390 view depth (the far plane is 400) melt it into the dome at the horizon.
 * Opaque and depth-writing (the sky dome paints over an opaque that writes none, REN-10), drawn
 * after the rest of the opaque scene (`SEA_RENDER_ORDER`) so the depth test skips what the city
 * covers; no shadows, never frustum-culled, built at load (warm-up, REN-11).
 *
 * The cumulus banks (merged puffs), wisps (instanced billboards) and the distant scenery (islands,
 * peaks) use the same palette and haze (`CLOUD_GLSL`), so all of it reads as one air.
 */

/** Draw orders: after the city's opaque meshes, before the sky dome (Sky.EARLY_Z_RENDER_ORDER, 1e6). */
export const DISTANT_RENDER_ORDER = 3e5;
export const BANK_RENDER_ORDER = 4e5;
export const SEA_RENDER_ORDER = 5e5;
/** The wisps are transparent: among the transparent effects, under god rays (40) and particles (50). */
export const WISP_RENDER_ORDER = 35;

/** Texels per side of the cloud noise texture. */
const NOISE_SIZE = 256;
/** World units per repeat of the noise's channels as the sea samples them (R, B; G: coverage). */
const PERIOD_A = 128;
const PERIOD_B = 96;
const PERIOD_G = 768;
/**
 * The drifts wrap at a common multiple of the periods they are sampled with (no jump, small
 * numbers): R at 128, B at 96, G at 768 with half the drift (1536 in drift units).
 */
const DRIFT_WRAP = 1536;

// ---------------------------------------------------------------------------------------------
// Settings (untrusted level data; defaults of SKY_CITY.md §4.4 — nothing is written back)
// ---------------------------------------------------------------------------------------------

/** @param {unknown} v @returns {v is Record<string, any>} */
const isPlain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * A number of level data, clamped; `d` when absent or not finite.
 * @param {unknown} v @param {number} d @param {number} lo @param {number} hi
 */
export function skyNum(v, d, lo, hi) {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return Math.min(hi, Math.max(lo, n));
}

/**
 * A `#rrggbb` colour of level data as a linear THREE.Color (`d` when malformed).
 * @param {unknown} v @param {string} d
 */
function skyColor(v, d) {
  const hex = typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d;
  return new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);
}

/**
 * The cloud settings of a sky level, defaults applied.
 * @param {import('../../level/types.js').LevelSky|null|undefined} sky `skyOf(environment)` (raw)
 */
export function cloudSettings(sky) {
  const c = isPlain(sky?.clouds) ? sky.clouds : {};
  return {
    /** The top of the cloud slab (the highest cloud heads), world y. */
    y: skyNum(c.y, -26, -200, 100),
    cover: skyNum(c.cover, 0.6, 0, 1),
    speed: skyNum(c.speed, 1, 0, 20),
    color: skyColor(c.color, '#ffffff'),
    shade: skyColor(c.shade, '#aebde0'),
    haze: skyNum(sky?.haze, 0.45, 0, 2),
  };
}

// ---------------------------------------------------------------------------------------------
// The cloud noise (one texture per page, deterministic)
// ---------------------------------------------------------------------------------------------

/**
 * Domes round jittered points, one per cell of a `cells`² grid that tiles over the texture; the
 * union (max) of them — cumulus heads, round on top and falling steeply into the creases where they
 * meet ((1 − d²)^1.4). A texel's nine neighbouring cells hold every dome that reaches it (radius ≤
 * 0.98 cells, points 0.15–0.85 into their cell).
 * @param {number} x @param {number} y texel @param {number} cells @param {number} seed
 */
function domes(x, y, cells, seed) {
  const cs = NOISE_SIZE / cells;
  const cx = Math.floor(x / cs);
  const cy = Math.floor(y / cs);
  let best = 0;
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      const i = cx + di;
      const j = cy + dj;
      const wi = ((i % cells) + cells) % cells;
      const wj = ((j % cells) + cells) % cells;
      const px = (i + 0.15 + 0.7 * hash2(wi, wj, seed)) * cs;
      const py = (j + 0.15 + 0.7 * hash2(wi, wj, seed + 1)) * cs;
      const r = cs * (0.58 + 0.4 * hash2(wi, wj, seed + 2));
      const dx = x + 0.5 - px;
      const dy = y + 0.5 - py;
      const q = 1 - (dx * dx + dy * dy) / (r * r);
      if (q > 0) {
        const v = Math.pow(q, 1.4) * (0.62 + 0.38 * hash2(wi, wj, seed + 3));
        if (v > best) best = v;
      }
    }
  }
  return best;
}

/** A cumulus field: big heads, smaller ones among them, two sizes of cauliflower bumps on top. */
function cumulus(x, y, cells, seed) {
  const big = domes(x, y, cells[0], seed);
  const mid = domes(x, y, cells[1], seed + 17) * 0.8;
  const small = domes(x, y, cells[2], seed + 31);
  const tiny = domes(x, y, cells[3], seed + 47);
  const head = Math.max(big, mid);
  return head + (0.26 * small + 0.07 * tiny) * (0.3 + 0.7 * head);
}

/**
 * Remap a field (in place) half-way to its rank (0 … 1): a near-even spread of heights, so a
 * coverage reads as about the share of the sea the heads cover, while the heads keep their round
 * profiles (a full equalisation stretches the rare tallest tops into cones).
 * @param {Float32Array} f
 */
function equalize(f) {
  const sorted = Float32Array.from(f).sort();
  const n = sorted.length;
  const max = Math.max(sorted[n - 1], 1e-6);
  for (let k = 0; k < n; k++) {
    // the first index of a value ≥ f[k] (ties — the empty creases — share the lowest rank)
    let lo = 0;
    let hi = n;
    const v = f[k];
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (sorted[m] < v) lo = m + 1;
      else hi = m;
    }
    f[k] = 0.5 * (lo / (n - 1)) + 0.5 * (v / max);
  }
}

/** @type {THREE.DataTexture|null} */
let NOISE = null;

/**
 * The cloud noise texture (RGBA half float, 256², tiling, linear): R and B two cumulus height fields
 * (big and middle heads, two sizes of cauliflower bumps on them; half-way equalised), G a smooth
 * fbm (the sea's coverage, varied over hundreds of units), A a finer fbm. Made once per page
 * (shared by every sky level, never disposed — like the texture library's) as a step generator: a
 * slice per 8 rows.
 * @returns {Generator<undefined, THREE.DataTexture>}
 */
export function* cloudNoiseSteps() {
  if (NOISE) return NOISE;
  const N = NOISE_SIZE;
  const R = new Float32Array(N * N);
  const B = new Float32Array(N * N);
  const G = new Float32Array(N * N);
  const A = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x;
      R[k] = cumulus(x, y, [6, 13, 29, 58], 101);
      B[k] = cumulus(x, y, [5, 11, 24, 51], 211);
      G[k] = fbm2(x / (N / 4), y / (N / 4), { octaves: 4, seed: 307, period: 4 });
      A[k] = fbm2(x / (N / 8), y / (N / 8), { octaves: 3, seed: 401, period: 8 });
    }
    if ((y & 7) === 7) yield;
  }
  equalize(R);
  yield;
  equalize(B);
  yield;
  const data = new Uint16Array(N * N * 4);
  const half = THREE.DataUtils.toHalfFloat;
  for (let k = 0; k < N * N; k++) {
    data[k * 4] = half(R[k]);
    data[k * 4 + 1] = half(G[k]);
    data[k * 4 + 2] = half(B[k]);
    data[k * 4 + 3] = half(A[k]);
  }
  yield;
  if (NOISE) return NOISE; // (another world finished it meanwhile)
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.name = 'luminati:sky-cloud-noise';
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  NOISE = tex;
  return tex;
}

// ---------------------------------------------------------------------------------------------
// Shared uniforms and GLSL
// ---------------------------------------------------------------------------------------------

/**
 * The uniforms every material of the sky surroundings shares (the same objects: one write reaches
 * all) — the engine's global ones by reference, the scene fog's (refreshed by the renderer for a
 * `fog: true` material), the cloud palette, the haze, the islands' shadow mask and the sea's
 * slab and drift.
 * @typedef {ReturnType<typeof createSkyUniforms>} SkyUniforms
 */

/**
 * @param {{ settings: ReturnType<typeof cloudSettings>, noise: THREE.Texture, mask: THREE.Texture,
 *   maskRect: [number, number, number, number], maskY: number, thick?: number }} o
 *   maskRect: world x / z of the mask's corner and 1 / its size (world → uv)
 */
export function createSkyUniforms({ settings, noise, mask, maskRect, maskY, thick = 8 }) {
  const fog = THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
  return {
    ...fog,
    uFogStart: globalUniforms.uFogStart,
    uTime: globalUniforms.uTime,
    uNight: globalUniforms.uNight,
    uSunDirection: globalUniforms.uSunDirection,
    uSunColor: globalUniforms.uSunColor,
    uFogColor: globalUniforms.uFogColor,
    uHaze: { value: settings.haze },
    uCloudColor: { value: settings.color.clone() },
    uCloudShade: { value: settings.shade.clone() },
    uNoise: { value: noise },
    uMask: { value: mask },
    uMaskRect: { value: new THREE.Vector4(...maskRect) },
    uMaskY: { value: maskY },
    // (the islands' shadow on the clouds: a soft lavender shade, never a slate patch)
    uMaskK: { value: 0.4 },
    uSeaY: { value: settings.y },
    uThick: { value: thick },
    uCover: { value: settings.cover },
    uDriftA: { value: new THREE.Vector2() },
    uDriftB: { value: new THREE.Vector2(37, 11) },
  };
}

/**
 * The fragment-side palette and air every sky-surroundings shader includes:
 * - `skSkyLight()` / `skSunLight()`: the light of the sky (the horizon colour, part-neutralised)
 *   and of the sun or moon (its hue softened, a golden-hour sun soft-capped so it gilds the tops
 *   without burning them into the bloom);
 * - `skBand(x, dither)` → one of six bands (0 deep hollow, 1 dark shade, 2 shade, 3 half light,
 *   4 sunlit, 5 the sun-facing rim), the band edges ordered-dithered; `skCloudBand(k)` its colour
 *   (the sunlit tops held under the bloom's knee: luminance ≤ 1.0, the rim ≤ 1.03), and
 *   `skCloudBand(k, sky)` a cloud's standing in the open sky, 0 … 1 (the banks' and wisps' height
 *   over the sea: their crowns' shade the sky's); `skBandHaze(k)` the share of the haze a band
 *   takes (the sunlit tops 0.7: they carry their white farther);
 * - `skIslandShadow(p)`: the islands' shadow at a world point (the land mask projected along the
 *   light onto the mask's height);
 * - `skHaze(col, viewZ, k)`: the sky's own haze (k × `sky.haze` × the scene fog density, from the
 *   fog start) and the fade into the fog colour before the far plane.
 */
export const CLOUD_GLSL = /* glsl */ `
uniform float uTime;
uniform float uNight;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform vec3 uFogColor;
uniform vec2 uFogStart;
uniform float fogDensity;
uniform float uHaze;
uniform vec3 uCloudColor;
uniform vec3 uCloudShade;
uniform sampler2D uMask;
uniform vec4 uMaskRect;
uniform float uMaskY;
uniform float uMaskK;

float skLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float skBayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float skBayer4(vec2 a) { return skBayer2(0.5 * a) * 0.25 + skBayer2(a); }
float skHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec3 skSkyLight() {
  return mix(vec3(skLuma(uFogColor)), uFogColor, 0.55);
}
// the sun's (or moon's) light on clouds: a white-gold day sun near white, a strongly coloured one
// (sunrise, golden hour, the moon) keeps its hue; soft-capped so a strong sun gilds without burning
vec3 skSunLight() {
  vec3 c = uSunColor;
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float sat = (mx - mn) / max(mx, 1e-4);
  vec3 s = mix(vec3(skLuma(c)), c, mix(0.18, 0.75, smoothstep(0.35, 0.8, sat)));
  float m = max(s.r, max(s.g, s.b));
  // (by night the moon silvers the cloud tops: they catch more of its light than the ground does)
  return s / max(1.0, m * 0.95) * mix(1.0, 1.55, uNight);
}
float skBand(float x, float dither) {
  return clamp(floor(x + (dither - 0.5) * 0.32 + 0.5), 0.0, 5.0);
}
// the light a cloud point receives (→ ×4.6 a band): the sky's and the sun's (dirL: its incidence,
// wrapped a little; vis: not shadowed), both dimmer and bluer deeper in the cloud (ao: 0 the floor
// of the sea or a bank's foot … 1 the tops) — white heads over lavender hollows; the floors keep
// most of the shade bands light (a high-key sea: its hollows lavender, not slate)
float skCloudLight(float ao, float dirL, float vis) {
  return (0.32 + 0.72 * dirL * vis) * mix(0.42, 1.0, pow(ao, 0.8));
}
// the six bands' colours, the painting's ramp: the level's shade under the sky's light (0 … 2) —
// by day mostly the shade's own hue (a lavender-mauve; the sky's blue a fifth of it), its hollows
// deeper —, the half light (3) the shade turning rose toward the lit (the sunlight scattered
// through a cloud's edge, the pink between the lavender shade and the white tops), the lit whites
// (4) — the level's colour, brighter by day (the sea is the frame's largest white mass), a warm
// peach white (warmer in linear light than it shows: the sky grade's cool lift of the highlights,
// SkyLook's SKY_POST, takes back its blue) — and the sun-facing rim (5), a near-neutral white.
// By day the shade is warmed (× (1.06, 1, 0.92): the painting's shade is a rose-lavender, the sky's
// light left it a lilac-blue), its bands lighter — the shade band (2) × 1.37 and the dark shade (1)
// × 0.92 (× 1.25 and × 0.8 put a fifth of the clouds in L 190–210 and a sixth in 210–225, the
// painting's a seventh and a quarter; the far sea of the establishing views went a grey-mauve under
// the opened views' trimmed exposure) — the clouds' tone bands ΔE 3.2 → 2.7, their shares' mismatch
// 0.19 → 0.11 —, and the sunlit tops held at a luminance of 0.9 (1.0 lifted the opened views'
// clouds over the painting's tones; 0.95 with the sky grade's stronger highlight lift — SkyLook's
// SKY_POST — put 44 % of the clouds at L ≥ 240 against the painting's 30 %: their mismatch .16, .13
// at 0.9). The sunlit tops are held under
// the bloom's knee (luminance ≤ 1.0, the rim ≤ 1.03 linear: the threshold is 1.05), so the display's
// white — ≈ 252–254 on the rim by day — comes from the tone curve and the exposure, never from a
// glow. The sky argument (0 … 1): how far a cloud stands in the open sky — a towering cumulus
// high over the sea, lit by the whole dome —: by day under a high sun its shade takes the sky's
// periwinkle, a little brighter, its half light and whites a cleaner white (the painting's
// blue-shaded heaps over its mauve sea). By night every band is as before the painting's pass:
// the night's own blue
vec3 skCloudBand(float k, float sky) {
  vec3 A = skSkyLight();
  vec3 S = skSunLight();
  float sk = sky * (1.0 - uNight) * smoothstep(0.34, 0.64, normalize(uSunDirection).y);
  // (by night the shade takes the sky's deep blue — a pale shade colour would go grey — and the
  // moonlit whites lean cool again: silver, not grey)
  vec3 sh = uCloudShade * mix(vec3(1.06, 1.0, 0.92), vec3(1.0), uNight) * mix(vec3(skLuma(A)), A, mix(0.2, 0.8, uNight));
  sh = mix(vec3(skLuma(sh)), sh, mix(0.84, 1.0, uNight));
  sh = mix(sh, vec3(skLuma(sh)) * vec3(0.904, 1.001, 1.273), sk);
  vec3 cc = uCloudColor * mix(vec3(1.3, 1.28, 1.22), vec3(1.0), uNight);
  vec3 tint = mix(vec3(1.0, 0.968, 0.898), vec3(0.96, 0.99, 1.04), uNight);
  vec3 lit = cc * (A * 0.38 + S * 0.6) * tint * mix(1.08, 1.0, uNight);
  lit *= min(1.0, mix(0.9, 1.0, uNight) / max(skLuma(lit), 1e-4));
  lit = mix(lit, vec3(skLuma(lit)), 0.5 * sk);
  vec3 c2 = sh * mix(1.37, 1.14, uNight) * (1.0 + 0.12 * sk);
  if (k < 0.5) return sh * mix(0.68, 0.8, uNight);
  if (k < 1.5) return sh * mix(0.92, 0.95, uNight) * (1.0 + 0.1 * sk);
  if (k < 2.5) return c2;
  if (k < 3.5) return mix(c2, lit * mix(vec3(1.04, 0.96, 0.94), vec3(1.0), max(uNight, sk)), mix(0.6, 0.55, uNight));
  if (k < 4.5) return lit;
  vec3 rim = cc * (A * 0.3 + S * 0.74) * mix(vec3(1.01, 0.973, 0.907), vec3(0.96, 0.99, 1.04), uNight);
  return rim * min(mix(1.06, 1.0, uNight), 1.03 / max(skLuma(rim), 1e-4));
}
vec3 skCloudBand(float k) { return skCloudBand(k, 0.0); }
// the sky's haze on a cloud of band k: the sunlit tops (bands 4, 5) carry their white farther
// through the air (the far fade into the horizon is the same for every band)
float skBandHaze(float k) {
  return mix(1.0, 0.7, smoothstep(3.5, 4.5, k));
}
float skIslandShadow(vec3 p) {
  vec3 L = normalize(uSunDirection);
  vec2 q = p.xz + L.xz * ((uMaskY - p.y) / max(L.y, 0.12));
  return textureLod(uMask, (q - uMaskRect.xy) * uMaskRect.zw, 0.0).r * uMaskK * mix(1.0, 0.6, uNight);
}
vec3 skHaze(vec3 col, float viewZ, float k) {
  float d = max(0.0, viewZ - uFogStart.x);
  float r = fogDensity * uHaze * k * d;
  float f = 1.0 - exp(-r * r);
  f = max(f, smoothstep(300.0, 390.0, viewZ));
  return mix(col, uFogColor, f);
}
`;

const ENDING = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

// ---------------------------------------------------------------------------------------------
// The sea
// ---------------------------------------------------------------------------------------------

const SEA_VERT = /* glsl */ `
uniform float uSeaY;
varying vec3 vWorld;
void main() {
  // the plane follows the camera (the field is in world space: nothing swims)
  vec3 wp = vec3(position.x + cameraPosition.x, uSeaY, position.z + cameraPosition.z);
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const SEA_FRAG = /* glsl */ `
${CLOUD_GLSL}
uniform sampler2D uNoise;
uniform vec2 uDriftA;
uniform vec2 uDriftB;
uniform float uSeaY;
uniform float uThick;
uniform float uCover;
varying vec3 vWorld;

// the cumulus field (0 … 1, evenly spread) at world xz: one field of heads, a second one stirred in
// (it drifts a little apart, so the heads churn as they go, and it hides the first one's repeat)
float seaField(vec2 p) {
  float a = textureLod(uNoise, (p + uDriftA) * ${(1 / PERIOD_A).toFixed(8)}, 0.0).r;
  float b = textureLod(uNoise, (p + uDriftB) * ${(1 / PERIOD_B).toFixed(8)} + vec2(0.31, 0.67), 0.0).b;
  return a * 0.8 + b * 0.2;
}
// the cloud surface's world y at xz; lo: the field's level of the slab's floor (1 − coverage)
float seaSurface(vec2 p, float lo) {
  float h = seaField(p);
  float s = clamp((h - lo) / (1.0 - lo), 0.0, 1.0);
  return uSeaY - uThick + uThick * (0.16 * h + 0.84 * pow(s, 0.8));
}

void main() {
  vec3 p0 = vWorld;
  vec3 rd = normalize(p0 - cameraPosition);
  float viewZ0 = -(viewMatrix * vec4(p0, 1.0)).z;
  // past the far fade nothing of it shows: the fog colour, no march
  if (viewZ0 > 392.0) {
    gl_FragColor = vec4(uFogColor, 1.0);
${ENDING}
    return;
  }
  // coverage varies slowly over the sea (fields of heads, lanes of deeper cloud)
  float g = textureLod(uNoise, (p0.xz + uDriftA * 0.5) * ${(1 / PERIOD_G).toFixed(8)} + vec2(0.17, 0.43), 0.0).g;
  float cov = clamp(uCover + (g - 0.5) * 0.6, 0.04, 0.98);
  float lo = 1.0 - cov;

  // march down through the slab to the first point under the surface (then the secant); the
  // steps lengthen with distance, where the haze and the depth of field keep no fine detail
  float down = max(-rd.y, 0.05);
  float tMax = uThick / down;
  float n = clamp(ceil(tMax / (1.3 + viewZ0 * 0.006)), 5.0, 20.0);
  float dt = tMax / n;
  float dPrev = p0.y - seaSurface(p0.xz, lo);
  float hitT = tMax;
  for (int i = 1; i <= 20; i++) {
    if (float(i) > n) break;
    float ti = dt * float(i);
    vec3 q = p0 + rd * ti;
    float d = q.y - seaSurface(q.xz, lo);
    if (d <= 0.0) {
      hitT = ti - dt + dt * dPrev / max(dPrev - d, 1e-4);
      break;
    }
    dPrev = d;
  }
  vec3 hp = p0 + rd * hitT;

  // the surface's normal and height in the slab
  float e = 0.5;
  float h0 = seaSurface(hp.xz, lo);
  float hx = seaSurface(hp.xz + vec2(e, 0.0), lo);
  float hz = seaSurface(hp.xz + vec2(0.0, e), lo);
  vec3 nrm = normalize(vec3(h0 - hx, e, h0 - hz));
  float hs = clamp((h0 - (uSeaY - uThick)) / uThick, 0.0, 1.0);
  vec3 sp = vec3(hp.x, h0, hp.z);

  // soft self-shadow: the heads toward the light (a near and a far sample)
  vec3 L = normalize(uSunDirection);
  float occ = 0.0;
  vec3 q1 = sp + L * 1.8;
  if (q1.y < uSeaY) occ = (seaSurface(q1.xz, lo) - q1.y) / 1.1;
  vec3 q2 = sp + L * 6.5;
  if (q2.y < uSeaY) occ = max(occ, (seaSurface(q2.xz, lo) - q2.y) / 2.1);
  float sunVis = 1.0 - clamp(occ, 0.0, 1.0);

  float dirL = clamp((dot(nrm, L) + 0.12) / 1.12, 0.0, 1.0);
  float isl = skIslandShadow(sp);
  float l = skCloudLight(smoothstep(0.05, 0.95, hs), dirL, sunVis * (1.0 - isl));
  float band = skBand(l * 4.6, skBayer4(floor(sp.xz * 4.0)));
  vec3 col = skCloudBand(band);
  float viewZ = -(viewMatrix * vec4(sp, 1.0)).z;
  col = skHaze(col, viewZ, skBandHaze(band));
  gl_FragColor = vec4(col, 1.0);
${ENDING}
}
`;

/**
 * The sea of clouds: one camera-following plane (900 u square: past the far plane in every
 * direction) at the top of the cloud slab.
 * @param {SkyUniforms} uniforms
 * @param {{ speed?: number }} [opts] speed: `clouds.speed` (the drift's multiplier)
 * @returns {{ mesh: THREE.Mesh, update: (dt: number) => void, dispose: () => void }}
 */
export function createCloudSea(uniforms, { speed = 1 } = {}) {
  const geometry = new THREE.PlaneGeometry(900, 900, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    name: 'luminati:sky-cloud-sea',
    uniforms,
    vertexShader: SEA_VERT,
    fragmentShader: SEA_FRAG,
    fog: true,
    side: THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'CloudSea';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = SEA_RENDER_ORDER;
  mesh.matrixAutoUpdate = false;
  const A = uniforms.uDriftA.value;
  const B = uniforms.uDriftB.value;
  const wrap = (v) => v - Math.floor(v / DRIFT_WRAP) * DRIFT_WRAP;
  return {
    mesh,
    update(dt) {
      if (!(dt > 0)) return;
      const t = Math.min(dt, 0.25);
      // the wind of the weather (≈ (1, 0.35) clear); a slow drift, the second field a little
      // slower and turned, so the heads churn as they go
      const w = globalUniforms.uWind.value;
      const k = 0.32 * speed * t;
      A.x = wrap(A.x - w.x * k);
      A.y = wrap(A.y - w.y * k);
      B.x = wrap(B.x - (w.x * 0.78 - w.y * 0.2) * k);
      B.y = wrap(B.y - (w.y * 0.78 + w.x * 0.2) * k);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Banks (merged cumulus puffs)
// ---------------------------------------------------------------------------------------------

const BANK_VERT = /* glsl */ `
attribute float aAO;
varying vec3 vWorld;
varying vec3 vNrm;
varying float vAO;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNrm = normalize(mat3(modelMatrix) * normal);
  vAO = aAO;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const BANK_FRAG = /* glsl */ `
${CLOUD_GLSL}
uniform float uSeaY;
varying vec3 vWorld;
varying vec3 vNrm;
varying float vAO;
void main() {
  vec3 n = normalize(vNrm);
  vec3 L = normalize(uSunDirection);
  float dirL = clamp((dot(n, L) + 0.12) / 1.12, 0.0, 1.0);
  float isl = skIslandShadow(vWorld);
  // (a great heap's vertices carry aAO + 2: luminous in its shade — the sky's light scattered
  // through a towering cloud —, its side away from the sun lavender-white, never a grey wall)
  float heap = step(1.5, vAO);
  float l = skCloudLight(vAO - 2.0 * heap, dirL, 1.0 - isl);
  l = mix(l, max(l, mix(l, 0.55, 0.5)), heap);
  vec3 c = floor(vWorld * 4.0);
  float band = skBand(l * 4.6, skBayer4(c.xz + c.y));
  // (a bank's crown high over the sea stands in the open sky: the sky's shade, skCloudBand)
  vec3 col = skCloudBand(band, smoothstep(uSeaY + 14.0, uSeaY + 60.0, vWorld.y));
  float viewZ = -(viewMatrix * vec4(vWorld, 1.0)).z;
  col = skHaze(col, viewZ, skBandHaze(band));
  gl_FragColor = vec4(col, 1.0);
${ENDING}
}
`;

/**
 * The material of the cumulus banks (geometry: position, normal, `aAO` — baked occlusion 0..1, + 2
 * on a great heap's vertices: its shade lifted toward a lavender-white). By day a bank's crown high
 * over the sea (from `uSeaY` + 14 to + 60 u) takes the open sky's shade: periwinkle under white
 * tops, the sea's mauve below (`skCloudBand(k, sky)`).
 * @param {SkyUniforms} uniforms
 */
export function createBankMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    name: 'luminati:sky-cloud-bank',
    uniforms,
    vertexShader: BANK_VERT,
    fragmentShader: BANK_FRAG,
    fog: true,
  });
}

// ---------------------------------------------------------------------------------------------
// Wisps (instanced billboards drifting along lanes)
// ---------------------------------------------------------------------------------------------

const WISP_VERT = /* glsl */ `
uniform float uTime;
attribute vec4 aWisp;   // the lane's centre (xyz), seed
attribute vec4 aShape;  // width, height, opacity, the lane's length
attribute vec3 aDrift;  // the lane's direction (x, z; unit), speed (u/s)
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
varying vec3 vWorld;
void main() {
  float ph = fract(aWisp.w * 0.618 + uTime * aDrift.z / max(aShape.w, 1.0));
  vec3 c = aWisp.xyz + vec3(aDrift.x, 0.0, aDrift.y) * ((ph - 0.5) * aShape.w);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = c + right * (position.x * aShape.x) + up * (position.y * aShape.y);
  vUv = position.xy;
  // in and out softly at the lane's ends
  vAlpha = aShape.z * smoothstep(0.0, 0.22, ph) * (1.0 - smoothstep(0.78, 1.0, ph));
  vSeed = aWisp.w;
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const WISP_FRAG = /* glsl */ `
${CLOUD_GLSL}
uniform sampler2D uNoise;
uniform float uSeaY;
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
varying vec3 vWorld;
void main() {
  float u = vUv.x;
  float v = vUv.y + 0.5;
  vec2 nuv = vec2(u * 0.55 + vSeed * 0.37, vSeed * 0.61);
  float top = 0.52 + 0.42 * textureLod(uNoise, nuv, 0.0).r;
  float bot = 0.1 + 0.24 * textureLod(uNoise, vec2(u * 1.6 + vSeed * 0.53, vSeed * 0.29 + 0.5), 0.0).b;
  float ends = 1.0 - smoothstep(0.22, 0.5, abs(u) + 0.14 * (1.0 - textureLod(uNoise, nuv * 0.9 + 0.2, 0.0).b));
  float dens = smoothstep(bot, bot + 0.16, v) * (1.0 - smoothstep(top - 0.2, top, v)) * ends;
  float a = floor(dens * 3.0 + 0.35) / 3.0 * vAlpha;
  if (a < 0.01) discard;
  // sunlit above, a lavender underside (a wisp in the island's shadow keeps its shade)
  float l = (0.66 + 0.42 * smoothstep(bot, top, v)) * (1.0 - 0.6 * skIslandShadow(vWorld));
  vec3 col = skCloudBand(skBand(l * 4.6, 0.5), smoothstep(uSeaY + 14.0, uSeaY + 60.0, vWorld.y));
  float viewZ = -(viewMatrix * vec4(vWorld, 1.0)).z;
  col = skHaze(col, viewZ, 1.0);
  gl_FragColor = vec4(col, a);
${ENDING}
}
`;

/**
 * The wisps' material (geometry: an InstancedBufferGeometry of a unit quad with `aWisp`, `aShape`,
 * `aDrift` per instance): transparent, writes no depth, fogged by the shared haze.
 * @param {SkyUniforms} uniforms
 */
export function createWispMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    name: 'luminati:sky-cloud-wisp',
    uniforms,
    vertexShader: WISP_VERT,
    fragmentShader: WISP_FRAG,
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------------------------
// The distant world (islands far off, peaks rising out of the clouds)
// ---------------------------------------------------------------------------------------------

const DISTANT_VERT = /* glsl */ `
attribute vec2 aFx;     // x: 1 a thread of falling water, −1 rock; y: a gold glint
varying vec3 vColor;
varying vec2 vFx;
varying vec3 vWorld;
varying vec3 vNrm;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNrm = normalize(mat3(modelMatrix) * normal);
  vColor = color;
  vFx = aFx;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const DISTANT_FRAG = /* glsl */ `
${CLOUD_GLSL}
uniform float uSeaY;
varying vec3 vColor;
varying vec2 vFx;
varying vec3 vWorld;
varying vec3 vNrm;
void main() {
  vec3 n = normalize(vNrm);
  vec3 L = normalize(uSunDirection);
  vec3 A = skSkyLight();
  vec3 S = skSunLight();
  float ndl = max(dot(n, L), 0.0);
  vec3 base = vColor;
  // rock (aFx.x −1): upright shards — value noise in tall cells across each facet (along its level
  // tangent, in square steps), a darker fracture between them: the far rock keeps the near rock's
  // grain instead of reading as flat low-poly facets
  bool rock = vFx.x < -0.5;
  if (rock) {
    vec2 tg = vec2(-n.z, n.x);
    float tl = length(tg);
    float u = (tl > 0.2 ? dot(vWorld.xz, tg / tl) : vWorld.x) * 0.75;
    float cu = floor(u);
    float cv = floor(vWorld.y * 0.2 + skHash(vec2(cu, 7.0)) * 3.0);
    base *= (0.8 + 0.38 * skHash(vec2(cu, cv))) * (1.0 - 0.28 * step(fract(u), 0.16));
  }
  // warm where the sun falls, a lavender shade (the sky's light, half neutral), and on the
  // undersides the white bounce of the clouds below — far rock reads like the near rock
  vec3 sky = mix(vec3(skLuma(A)), A, 0.35) * vec3(1.0, 0.95, 1.06);
  vec3 bounce = skCloudBand(3.0) * 0.5 * max(-n.y, 0.0);
  vec3 col = base * (S * ndl * 0.9 * vec3(1.05, 1.0, 0.92) + sky * (0.6 + 0.14 * n.y) + bounce);
  if (rock) {
    // a warm rim light on the facets that turn away from the eye on the sun's side (most where the
    // sun only grazes them: a lit facet is bright enough, and the rock stays under the bloom's knee)
    vec3 V = normalize(cameraPosition - vWorld);
    float rim = smoothstep(0.4, 0.9, 1.0 - abs(dot(n, V))) * smoothstep(-0.2, 0.4, dot(n, L)) * (1.0 - 0.7 * ndl);
    col += base * S * vec3(1.0, 0.8, 0.58) * rim * 0.7;
  }
  if (vFx.x > 0.5) {
    // a thread of falling water: columns of pale streaks running down at their own pace, a little
    // of the sky through it, lost in spray over the clouds
    float lane = floor((vWorld.x + vWorld.z) * 3.0);
    float s = fract(vWorld.y * 0.32 + uTime * (0.7 + 0.4 * skHash(vec2(lane, 7.0))) + skHash(vec2(lane, 3.0)));
    // (white water: by day a white, a touch warm, never cyan — as the near falls, SkyFall.js)
    vec3 water = mix(vec3(1.0, 0.98, 0.97), vec3(0.92, 0.96, 1.0), uNight) * (A * 0.5 + S * 0.58);
    col = water * (0.78 + 0.22 * step(0.42, s));
    col = mix(col, A, 0.18);
    col = mix(col, skCloudBand(4.0), smoothstep(uSeaY + 14.0, uSeaY + 1.0, vWorld.y));
  }
  if (vFx.y > 0.5) {
    float tw = 0.55 + 0.45 * sin(uTime * 2.1 + vWorld.x * 1.3 + vWorld.z * 0.7);
    col = mix(col, vec3(1.32, 0.86, 0.34) * mix(1.0, 0.7, uNight), tw);
  }
  // the air of distance, deeper far off (the far islands and the peaks recede into it): by day a
  // lavender white — the sky's light part neutral, a touch rose and violet, as the painting's far
  // mountains (never the sky's blue) —, by night the night's blue; then the haze
  float viewZ = -(viewMatrix * vec4(vWorld, 1.0)).z;
  vec3 air = mix(mix(vec3(skLuma(A)), A, 0.35) * vec3(1.07, 1.03, 1.04), A * vec3(0.92, 0.97, 1.06) * 1.08, uNight);
  col = mix(col, air, 0.06 + 0.4 * smoothstep(120.0, 340.0, viewZ));
  col = skHaze(col, viewZ, 1.0);
  gl_FragColor = vec4(col, 1.0);
${ENDING}
}
`;

/**
 * The distant scenery's material (geometry: position, flat normals, `color`, `aFx`: x 1 a thread
 * of falling water, −1 rock — the shard grain and the warm rim light —, y a gold glint).
 * @param {SkyUniforms} uniforms
 */
export function createDistantMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    name: 'luminati:sky-distant',
    uniforms,
    vertexShader: DISTANT_VERT,
    fragmentShader: DISTANT_FRAG,
    fog: true,
    vertexColors: true,
  });
}
