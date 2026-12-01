import * as THREE from 'three';
import { globalUniforms } from '../../render/GlobalUniforms.js';
import { cloudSettings } from './CloudSea.js';

/**
 * Sheen — the sky city's polished surfaces (docs/contracts/SKY_CITY.md §13.3; the gilding pass's
 * polished amber gold and the gold's mark §14.3): gold as polished metal, marble's polish and soft
 * light, the floors' sheen and their reflectivity mask. One
 * `onBeforeCompile` patch chained onto a `MeshLambertMaterial`'s own (the TileMap's bounce, the
 * library's none) before the snow patch, with a program key of its own: `…|luminati:sky-sheen` for
 * the stone (marble, polished marble, the floors) and `…|luminati:sky-sheen:metal` for the gold
 * (`SH_METAL`, a define: each kind's branch is compiled only where it is drawn — the stone never
 * runs the gold's studio, key light or lamp glints, the gold never the stone's environment). Every
 * patched material of one feature set and branch shares one program: the TileMap's (+ the snow,
 * stone only), the library's textured Lambert (stone and gold) and its emissive-map variant (gold
 * only) — four programs, compiled at load. No MeshStandardMaterial, no PMREM, no
 * `scene.environment`, no cube capture: the environment the surfaces reflect is procedural, read
 * from live uniforms, so it follows the hour, the weather and the level's clouds.
 *
 * What it adds after three's Lambert lighting (`<aomap_fragment>`), per fragment:
 *  - a sun lobe, the sun's light after its shadow (`directLight` after the light loop): the stone's
 *    Phong on R·L at a quarter of the Blinn-Phong exponent n (no half vector: R is there already),
 *    normalized as Blinn-Phong's, `(n + 8) / 8π · (R·L)^(n/4) · N·L`, at F0, x^m drawn as
 *    x · e^((m − 1)(x − 1)) (one transcendental); the gold's two GGX lobes (Trowbridge–Reitz D × the
 *    height-correlated Smith visibility × Schlick on L·H, `lobes`): a sharp coat (α 0.08) and a broad
 *    body (α 0.3, a share `lobes[2]` of the sun's sheen over all of the gold: its polished-metal sheen
 *    in the sun, held under 0.8), every α² widened by the pixel's footprint — 2σ² of the normal map
 *    (σ² from the texel footprint, Toksvig's idea) and the mesh's curvature over the pixel
 *    (min(½(|∂n/∂x|² + |∂n/∂y|²), 0.18), Kaplanyan and Tokuyoshi): a far or a thin gold trim's lobe is
 *    broad and dim instead of twinkling from pixel to pixel as the camera moves;
 *  - a Fresnel reflection (Schlick on N·V) of the environment along R, dimmed by the vertex colours'
 *    baked occlusion (their green) and in the sun's cast shadows by a kind's `shade` (the floors'
 *    0.6: a polished floor keeps most of its shadows' contrast instead of filling them, and still
 *    mirrors what stands in them). Every environment is a function of R's world height (and, for the
 *    gold's, R·sun), so R is never taken back to world space: one dot with world up in view space;
 *  - metal (the gold, `SH_METAL`): F0 the painted albedo's (pushed toward amber) and, a share
 *    `own`, the gold's own creamy F0; Schlick's grazing rise toward white damped (`rim`); a warm
 *    banded "studio" environment — never the dome's azure, which turns gold olive — lighter toward
 *    the zenith and on the side that reflects toward the sun (`sunSide`), its light the city's white
 *    in the studio's tint (`tint`: a touch of blue and less green than the city's own, the painting's
 *    amber at hue ≈ 32° and its creamy bands); the band's profile (`profile`): the studio brighter
 *    where a rounded moulding's normal tilts up from its facet (a crown: the light above) and down (a
 *    lip: the bright floors and clouds below), on rims only (the mesh's curvature over 2.5 … 5 rad per
 *    unit: GoldTrim's rounded strips, bands, rims and finials, never a dome's or a smooth roof's
 *    facets) and only where a band is 2.5 px or more (a narrower one would alias); a key light fixed
 *    to the view (upper left, the textures' painted key light) scaled by the light the surface gets;
 *    the sun's coat and the key light on the ramp's bright rows (`polish`: a mid-gold roof plane never
 *    turns white whole); the rims' glints: the sun's coat on the rims (those same rims, from 2 px) into
 *    the HDR range, white-gold at their core and kneed to `lobes[3]` (2.2, linear luminance before the
 *    exposure: over the bloom's threshold, so a polished rim's hottest few pixels may bloom); the
 *    lamps' sheen (their Lambert light on the gold, less the sun's, × F0: no per-lamp loop); the
 *    painted glints (the ramp's white-gold texels lit as the surface is, where a texel spans 1.4
 *    pixels or more); part of the painted diffuse kept (the pixel art's own gold; half of it by night,
 *    when the studio is dark); the gold's shoulder: its colour, all but the rims' glints, kneed in
 *    luminance from 0.55 toward 0.78 (sunlit gold stays gold, under L ≈ 230, instead of washing out);
 *  - the metal's sub-pixel fallback (`sub`): where a texel of the gold is smaller than a pixel — a far
 *    or thin trim, the resolution governor's reduced render scale (from 1 texel per pixel, whole at
 *    1.4: the front façade's spire rings are ≈ 1.4–1.6 at render scale 0.7) — the normal map's relief
 *    is filtered away and the dark metal aliases against the marble as the camera moves, so the
 *    studio flattens to one level (× the sun-side factor) and more of the painted gold is kept: the
 *    trim as light as its painted gold (the painting's far gold is light too); not where the reflection
 *    climbs into the zenith's broad light (roofs, crowns), which never aliases;
 *  - the coat on the painted rows, the key light, the lamps' sheen and the painted glints held at a
 *    luminance of 0.7 and turned white-gold at their core: a few hot texels, never a bloom over a dome
 *    (only the rims' glints go over it);
 *  - the hue mask (the stone): the gold texels inside the marble and floor textures — linear blue
 *    under 0.55 of red (`clamp((0.55 r − b) · 20)`: a chroma (r − b) / r over ≈ 0.5, more for dark
 *    texels; every marble and floor ramp entry stays dielectric) — are metal too (the floors' seams,
 *    the lips' gold line): the gold's own F0 × the city's warm white at the kind's inlay level
 *    (studio[0]), the sun lobe at the gold's F0, the kind's `keep` of the painted gold;
 *  - marble: a broad soft lobe, the city in its Fresnel rim, a rosy wrap on the terminator (a soft
 *    one, as in the painting), and a broad sheen of the sun over its sunlit faces (`lit`, × the kind's
 *    `spec`: from N·L 0.3, whole at 0.9; never in shade, by night, on the gold inlay or the floors) —
 *    the painting's lit marble a quarter of it at L ≥ 240, its shade untouched;
 *  - the floors: F0 0.15 (a reflectivity of ≈ 0.17 under the play camera, ≈ 0.45–0.5 at the vistas'
 *    grazing views), the diffuse lowered by what they reflect, and the mask: while `SHEEN_MASK` is
 *    on, an up-facing floor texel writes `1 − reflectivity` into the scene target's alpha (the floor
 *    reflections' stage, src/engine/world/sky/FloorReflections.js, reads it; it puts the city it
 *    finds in the depth buffer where the environment stood).
 *
 * The environment (`SHEEN_ENV_GLSL`, its uniforms `SHEEN_ENV_UNIFORMS`; shared with the reflection
 * stage, whose ray falls back to `shFloorEnv` where it misses, so a miss and a hit-less sheen look
 * alike), every colour linear, before exposure:
 *  - the dome's own zenith and horizon colours at the hour (`uShTop`, `uShHorizon`: the bound dome's
 *    `uTop` / `uHorizon` — `bindSheenDome`; the sky kit's hook binds the game's and the editor's);
 *  - the city's white (`shCity`, the uniform `uShCity`): a marble wall in the sun and the sky's light
 *    at the hour — `globalUniforms.uSunColor` (the sun's colour × its intensity × the weather's
 *    `sunMul` / 3.5, the moon's at night) and the dome's horizon —, held under the bloom's knee;
 *  - the cloud sea's sunlit white (`shCloudSea`, `uShCloudSea`): the level's cloud colour
 *    (`uShCloud`, `cloudSettings(sky).color`, the colour the cloud sea's `uCloudColor` holds) in the
 *    same light, a touch warm (the sea's own lit white is peach).
 * The two whites depend on uniforms alone, so they are computed once per upload in JS (getters on
 * the live values: three reads them each time a material's uniforms are uploaded) instead of once
 * per fragment. So a night reflects a moonlit city under a deep blue dome and never brightens the
 * frame.
 *
 * Kinds (`SHEEN_KINDS`): `gold` (the library's gold), `glow` (its glowing gold and the magic's: the
 * gold's metal with less of its painted diffuse and fainter white-gold lobes, so its emission's
 * saturated amber stays), `marble` (walls, lips, the TileMap's sides),
 * `polished` (columns, trims, statues), `floor` (the TileMap's
 * tops and the library's floor slabs: the viaducts' decks, terrace tops). Per-material uniforms
 * (`uShA` … `uShI`) hold a kind's numbers (and uShF.xy the material's normal map size);
 * `sheenOf(material)` returns them (live: a tuning sandbox writes them; only `metal`'s program is
 * chosen at patch time).
 *
 * Cost (GTX 1060, 1600 × 900, the scene pass with the sheen's code against without it, programs
 * recompiled): 0.30–0.38 ms in the standard views at the GPU's full clock (10–11 % of the scene
 * pass; the metal's branch 0.01–0.04 of it, the stone's 0.26–0.34; round 1's sheen, every branch and
 * a 16-lamp loop in every program, cost 51–93 %). The gilding pass's metal (two GGX lobes, the
 * profile, the rims' glints, the shoulder) is metal programs only: the metal's branch 0.05–0.12 ms
 * on the gilded city, +0.03–0.06 over round 3's (an estimate at the boost clock, one stripped A/B per
 * tree).
 *
 * The reflectivity mask (the scene target's alpha): written only while `SHEEN_MASK.value` is 1 — the
 * reflection stage sets it round its scene pass —, never otherwise: every other path to the screen
 * (`postfx.settings.enabled = false`, the editor's preview, a sandbox) keeps alpha 1, three's OPAQUE.
 * A reflectivity is written by `floor` only, and only where the surface faces up (world normal y ≥
 * 0.92 … 0.99), where the stage's mirror about world up holds; a metal texel there (a gold seam)
 * writes 0 (its studio is its reflection): alpha 1. The gold writes its mark, `GOLD_MARK` (5): the
 * metal's programs everywhere, the stone's gold texels (the hue mask from ½) off the floors' faces
 * (a lip's gold line) — the stage reads it as "nothing reflects", as it reads 1, and keys its warm
 * bounce on it. Opaque materials only (three's OPAQUE, without premultiplied alpha). Transparent
 * effects drawn over a floor raise the alpha toward 1: their glow fades the reflection under them.
 *
 * Other levels: nothing — only the sky kit's materials are patched, by this module of the sky kit's
 * chunk (`skyMaterials`, the hook `addSkySheen` for the TileMap's sky materials).
 *
 * @import { TileMap } from '../TileMap.js'
 */

/** The program key the sheen adds to a material's own (after its patches, before the snow's). */
export const SHEEN_KEY = 'luminati:sky-sheen';

/**
 * A kind's numbers (per-material uniforms; `sheenOf(m)` gives them live):
 * @typedef {object} SheenSpec
 * @property {number} f0 a dielectric's reflectance at normal incidence (0.04: marble)
 * @property {number} metal 1: the metal's program (`SH_METAL`, chosen when the material is patched)
 *   and in it the metal's share (0 there: the identity, for a tuning page); 0: the stone's program
 * @property {number} gloss the stone's sun lobe's exponent (Blinn-Phong's; drawn as Phong on R·L at a
 *   quarter of it, normalized as Blinn's); the metal's lobes are `lobes` (the metal's program reads no gloss)
 * @property {number} spec the sun lobe's strength (the metal's: its two GGX lobes' and the rims' glints')
 * @property {number} env the environment's strength (× F)
 * @property {number} rough the environment's softness (0 sharp bands … 1 broad)
 * @property {number} keep the share of the painted diffuse a metal keeps (by day; ≥ 0.5 by night)
 * @property {number} hue 1: the texels' gold is metal (the hue mask), 0: the kind's own `metal`
 * @property {number} skyShare a dielectric's share of the sky in its environment (the rest the city)
 * @property {number} polish a floor's reflectivity over its Fresnel
 * @property {number} wrap the marble's wrap on the terminator (0: Lambert's)
 * @property {number} floor 1: writes the reflectivity mask (up-facing texels)
 * @property {number} key the metal's view key light, strength
 * @property {number} keyN the key light's exponent
 * @property {number} amber a metal's F0 pushed toward amber (0 … 1)
 * @property {number} shade the share of the environment a cast shadow takes away (0 … 1)
 * @property {readonly number[]} studio the metal's studio (× the city's white): [above, the bright
 *   band over the horizon, the dark band under it, below]; the stone's: [its gold texels' level, —]
 * @property {number} lamps the metal's sheen of the lamps' light (× F0 × their irradiance / π)
 * @property {number} glints the metal's painted glints: its ramp's white-gold texels lit as the
 *   surface is (× the light it gets), where a texel is a pixel or more
 * @property {readonly number[]} sub the metal's fallback where a texel of its normal map is smaller
 *   than a pixel: [the footprint (texels per pixel) where it starts, where it is whole, the painted
 *   diffuse kept there, the studio's one level there (× the sun-side factor)]
 * @property {readonly number[]} lit the stone's sheen on its sunlit faces: [strength (× `spec` × the
 *   sun's light × the albedo; never by night), the N·L where it starts, where it is whole]
 * @property {readonly number[]} lobes the metal's GGX sun lobes: [the coat's α, the body's α, the
 *   body's weight (× `spec`), the rims' glints' cap (linear luminance before the exposure: over the
 *   bloom's threshold they may bloom)]; unused by the stone
 * @property {readonly number[]} profile the metal's rims: [the crown's lift (the studio × 1 + it where
 *   a rounded band's normal tilts up), the lip's (tilted down), the rims' glints (the sun's coat on
 *   the rims, × `spec`, into the HDR range)]; unused by the stone
 */

/**
 * The metal's numbers (the gold kind's per-material numbers, and GLSL constants): `f0` the gold's
 * own reflectance (a share `own` of its F0, the rest the albedo's, pushed by `amber`; the stone's
 * gold texels take it alone), the studio's `tint` (× the city's white).
 */
const METAL = Object.freeze({
  // (the gilding pass: the studio [above, the band over the horizon, the dark band under it — where the
  // vistas' vertical gold reflects —, below] lifted from round 3's [0.19, 0.25, 0.06, 0.9] and the painted
  // diffuse kept 0.15 → 0.2: the painting's gold is bright amber with its mode at L 140–170, ours had 37–50 %
  // at 100–140; the lift also cut the walks' flicker, the thin gold no longer dark against the marble)
  keep: 0.2, amber: 0.5, key: 0.5, keyN: 90, studio: Object.freeze([0.23, 0.36, 0.3, 0.81]), lamps: 1.0, glints: 0.05,
  // the sub-pixel fallback: from 1 texel per pixel, whole at 1.4 (a far trim at the governor's 0.7
  // render scale is ≈ 1.4–1.6), keeping 0.45 of the painted gold and the studio at one level of 0.32
  // (× the sun-side factor; about the dark band's, so a far trim reads as a near one's body): a moving
  // sub-pixel trim does not flicker against the marble (the painting's far gold, too, is light)
  sub: Object.freeze([1.0, 1.4, 0.45, 0.32]),
  // (the painting's gold bands' colours: a creamy own F0 — the albedo's share is the saturated amber;
  // its blue gives the gold's dark and mid bands the painting's) and the studio's tint: the city's white
  // with a touch more blue and less green (× (1, 0.95, 1.2) of round 3's (1, 0.95, 0.86)), the painting's
  // gold at hue ≈ 32° and saturation ≈ 0.62 (ours read 34–35° and 0.66–0.70: a few degrees too yellow,
  // its bands' blue short)
  f0: Object.freeze([1.0, 0.85, 0.64]), tint: Object.freeze([1.0, 0.9025, 1.032]),
  // GLSL constants: `own` the share of F0 that is the gold's own (the rest the painted albedo's:
  // its dark rows reflect darker), `rim` the share of Schlick's rise toward white at grazing angles
  // kept (a far dome's rim stays gold), `zenith` the studio's lift toward the zenith (an up-facing
  // roof under the play camera), `sunSide` the studio's contrast between the sides of a face turned
  // toward the sun and away from it (× (1 − sunSide / 2 + sunSide · max(R·L, 0)²)), and `polish`
  // the painted brightness over which the sun lobe and the key light take a texel (smoothstep: the
  // ramp's bright rims and ribs glint, its mid-gold planes far less — a flat roof facet never turns
  // white whole), `low` the dark band's lower edge (the reflection's world height where the floors
  // and the clouds below give way to it: a steep reflection — the play camera's — sees them)
  own: 0.3, rim: 0.4, zenith: 1.25, sunSide: 0.8, polish: Object.freeze([0.35, 0.75]), low: Object.freeze([-0.46, -0.32]),
  // the reflection's world height over which the sub-pixel fallback gives way to the zenith's light
  subUp: Object.freeze([0.35, 0.7]),
  // the sun's GGX lobes ([coat α, body α, body weight, the rims' glints' cap]) and the rims
  // ([crown lift, lip lift, the rims' glints]); the gold's shoulder (its luminance kneed from [0] toward
  // [1], linear before the exposure: L ≈ 230 lies near 0.8); a rim's curvature (radians per unit: a
  // rim from [0], whole at [1]); the band profile's ramps: the tilt from the facet ([2], [3]) and the
  // tilt's change over a pixel where it fades out ([0] whole, [1] none: a band of 2.5 … 2 px)
  lobes: Object.freeze([0.08, 0.3, 0.15, 2.2]), profile: Object.freeze([0.4, 0.3, 2.5]), shoulder: Object.freeze([0.55, 0.78]),
  // the rims' glints: the part of the rims' coat over this luminance (linear, before the exposure): its
  // peaks only, so a broad lobe (a rim's curvature widens it over a pixel) never brightens a whole band
  glintT: 0.5,
  rimK: Object.freeze([2.5, 5.0]), band: Object.freeze([0.5, 0.65, 0.05, 0.4]),
});

/**
 * The stone kinds' `studio`: their gold texels' (the floors' seams, the lips' gold line) one level,
 * × the city's white (studio[0]; the stone's program reads no other).
 */
const INLAY = Object.freeze([0.45, 0, 0, 0]);
/**
 * The stone's gold texels' tint (× the city's white): round 3's studio tint — the metal's own bluer one
 * (`METAL.tint`) took the inlays' gold out of the gold's colour (their saturation under 0.5: the one gold
 * mask read the play camera's floor gold 4.4 → 0.7 %)
 */
const INLAY_TINT = Object.freeze([1.0, 0.95, 0.86]);

/** The kinds without a metal's sub-pixel fallback (`sub`) or a stone's lit sheen (`lit`). */
const NO_SUB = Object.freeze([99, 100, 1, 0]);
const NO_LIT = Object.freeze([0, 0, 1]);
/** The stone kinds' metal lobes and rims (the stone's program reads neither). */
const NO_LOBES = Object.freeze([0.08, 0.3, 0, 0.7]);
const NO_PROFILE = Object.freeze([0, 0, 0]);

/**
 * The marble's lit sheen (`lit`, × the kind's `spec`): its sunlit faces from N·L 0.3, whole at 0.9 —
 * the painting's lit marble a quarter of it at L ≥ 240 (ours was 18–21 %, crowded at 225–240), its
 * shade untouched. 0.35 since the gilding's tone pass (0.25 before; with the sky grade's highlight
 * lift × 1.3, SkyLook.js `SKY_POST`): the gold rails, rims and the warm bounce beside the gold had
 * taken the marble's whites back under the painting's — L ≥ 240 at the vistas, the front, the Court,
 * the play camera and the Court at eye level 25 / 28 / 24 / 13 / 22 % → 30 / 33 / 29 / 18 / 28 %.
 */
const MARBLE_LIT = Object.freeze([0.35, 0.3, 0.9]);

/**
 * The floors' environment numbers: the material's (`SHEEN_KINDS.floor`) and the reflection stage's
 * miss colour (`shFloorEnv` in `SHEEN_ENV_GLSL`) — one source, so the two can never differ.
 */
export const SHEEN_FLOOR_ENV = Object.freeze({ rough: 0.3, skyShare: 0.3 });

/**
 * The kinds (`addSheen(m, kind)`).
 * @type {Readonly<Record<'gold' | 'glow' | 'marble' | 'polished' | 'floor', Readonly<SheenSpec>>>}
 */
export const SHEEN_KINDS = Object.freeze({
  /** gold metal: bands, ridges, finials, domes */
  gold: Object.freeze({
    f0: 0.04, metal: 1, gloss: 120, spec: 0.8, env: 1.0, rough: 0.3, keep: METAL.keep, hue: 0, skyShare: 0, polish: 0, wrap: 0,
    floor: 0, key: METAL.key, keyN: METAL.keyN, amber: METAL.amber, shade: 0.3, studio: METAL.studio, lamps: METAL.lamps,
    glints: METAL.glints, sub: METAL.sub, lit: NO_LIT, lobes: METAL.lobes, profile: METAL.profile,
  }),
  /**
   * the glowing gold (the architecture's stars, lamps, glyphs and bands; the magic's): the gold's
   * metal, its emission keeping its glyphs and stars lit from within; less of its painted diffuse
   * and fainter white-gold lobes than the gold's, so it keeps its saturated amber (the painted gold
   * under the lavender fill and the white-gold glints both pale it; its studio at three quarters of the
   * gold's strength, `env` 0.75: the studio's light, a touch of blue in its tint, pales it as much — at
   * 0.5 the play camera's floor circle flickered 2.9 % more; no rims' glints: its glyphs and stars stay
   * lit from within, never washed out) — the metal's program: numbers only
   */
  glow: Object.freeze({
    f0: 0.04, metal: 1, gloss: 120, spec: 0.5, env: 0.75, rough: 0.3, keep: 0.35, hue: 0, skyShare: 0, polish: 0, wrap: 0,
    floor: 0, key: 0.4, keyN: METAL.keyN, amber: METAL.amber, shade: 0.3, studio: METAL.studio, lamps: METAL.lamps,
    glints: 0, sub: METAL.sub, lit: NO_LIT, lobes: METAL.lobes, profile: Object.freeze([METAL.profile[0], METAL.profile[1], 0]),
  }),
  /** marble walls (ashlar panels, lips, the TileMap's sides and risers): a broad soft gloss */
  marble: Object.freeze({
    f0: 0.04, metal: 0, gloss: 10, spec: 0.7, env: 0.35, rough: 0.8, keep: 0.4, hue: 1, skyShare: 0.2, polish: 0, wrap: 0.08,
    floor: 0, key: METAL.key, keyN: METAL.keyN, amber: METAL.amber, shade: 0.5, studio: INLAY, lamps: 0, glints: 0,
    sub: NO_SUB, lit: MARBLE_LIT, lobes: NO_LOBES, profile: NO_PROFILE,
  }),
  /** polished marble (columns, trims, statues): a tighter gloss than the walls' */
  polished: Object.freeze({
    f0: 0.04, metal: 0, gloss: 16, spec: 0.9, env: 0.4, rough: 0.7, keep: 0.4, hue: 1, skyShare: 0.2, polish: 0, wrap: 0.1,
    floor: 0, key: METAL.key, keyN: METAL.keyN, amber: METAL.amber, shade: 0.5, studio: INLAY, lamps: 0, glints: 0,
    sub: NO_SUB, lit: MARBLE_LIT, lobes: NO_LOBES, profile: NO_PROFILE,
  }),
  /** the floors (the TileMap's tops, the floor slabs of props): polished, reflective, the mask */
  floor: Object.freeze({
    f0: 0.15, metal: 0, gloss: 60, spec: 0.35, env: 1.0, rough: SHEEN_FLOOR_ENV.rough, keep: 0.5, hue: 1,
    skyShare: SHEEN_FLOOR_ENV.skyShare, polish: 0, wrap: 0, floor: 1, key: METAL.key, keyN: METAL.keyN, amber: METAL.amber, shade: 0.6,
    studio: INLAY, lamps: 0, glints: 0, sub: NO_SUB, lit: NO_LIT, lobes: NO_LOBES, profile: NO_PROFILE,
  }),
});

/** @typedef {keyof typeof SHEEN_KINDS} SheenKind */

// ---------------------------------------------------------------------------------------------
// The environment: shared uniforms and GLSL (also the reflection stage's)
// ---------------------------------------------------------------------------------------------

/** The dome the environment reads (`bindSheenDome`); its own defaults until one is bound. */
let dome = { uTop: { value: new THREE.Color(0x3a7ee0) }, uHorizon: { value: new THREE.Color(0xc4e0f2) } };

/** The level's cloud colour (the sky kit's hook writes it; `uShCloud`). */
const cloudColor = new THREE.Color(1, 1, 1);
/** The cloud sea's lit white as the floors reflect it: a touch warm, as the sea's own (CloudSea.js). */
const CLOUD_TINT = Object.freeze([1.0, 0.99, 0.94]);

/**
 * `c` held at a luminance of `l` (the GLSL `shCap`).
 * @param {THREE.Color} c @param {number} l
 */
function capLuma(c, l) {
  const y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (y > l) c.multiplyScalar(l / y);
  return c;
}

const cityWhite = new THREE.Color();
const cloudSeaWhite = new THREE.Color();

/**
 * The environment's uniforms, by reference (spread them into a shader's uniforms): `uShTop` /
 * `uShHorizon` read the bound dome's `uTop` / `uHorizon` (live, whatever was bound when), `uShCloud`
 * the level's cloud colour (the sky kit's hook writes it), `uShSun` is `globalUniforms.uSunColor`,
 * `uShSunDir` `globalUniforms.uSunDirection`, `uShNight` `globalUniforms.uNight`; `uShCity` and
 * `uShCloudSea`, the city's and the cloud sea's whites (`shCity()`, `shCloudSea()`), are computed
 * from those on every read (three reads a uniform's value when it uploads a material's uniforms).
 */
export const SHEEN_ENV_UNIFORMS = Object.freeze({
  uShTop: { get value() { return dome.uTop.value; } },
  uShHorizon: { get value() { return dome.uHorizon.value; } },
  uShCloud: { value: cloudColor },
  uShSun: globalUniforms.uSunColor,
  uShSunDir: globalUniforms.uSunDirection,
  uShNight: globalUniforms.uNight,
  // the city's white: (1, 0.97, 0.93) × (the sun × 0.72 + the horizon × 0.42), held at 0.95
  uShCity: {
    get value() {
      const s = globalUniforms.uSunColor.value, h = dome.uHorizon.value;
      cityWhite.setRGB(s.r * 0.72 + h.r * 0.42, (s.g * 0.72 + h.g * 0.42) * 0.97, (s.b * 0.72 + h.b * 0.42) * 0.93);
      return capLuma(cityWhite, 0.95);
    },
  },
  // the cloud sea's sunlit white: the cloud colour × (the horizon × 0.42 + the sun × 0.7) × its tint, held at 0.92
  uShCloudSea: {
    get value() {
      const s = globalUniforms.uSunColor.value, h = dome.uHorizon.value, c = cloudColor;
      cloudSeaWhite.setRGB(c.r * (h.r * 0.42 + s.r * 0.7) * CLOUD_TINT[0], c.g * (h.g * 0.42 + s.g * 0.7) * CLOUD_TINT[1], c.b * (h.b * 0.42 + s.b * 0.7) * CLOUD_TINT[2]);
      return capLuma(cloudSeaWhite, 0.92);
    },
  },
});

/**
 * The reflectivity mask's switch, shared by every patched material: 1 while the floor reflections'
 * stage renders the scene it reads (the floors then write `1 − reflectivity` into the scene
 * target's alpha, the gold `GOLD_MARK`), 0 — the default — every other time, so the mask never
 * reaches a canvas.
 */
export const SHEEN_MASK = { value: 0 };

/**
 * The gold's mark in the reflectivity mask: while `SHEEN_MASK` is on, the metal's programs (the gold
 * and glow kinds) and the stone's gold texels off the floors (a lip's gold line; never a floor's gold
 * seam, which keeps the floor's `1 − k`, its k 0) write it as the scene target's alpha, so the floor
 * reflections' stage finds the gold exactly (its warm bounce, ./GoldBounce.js). It lies in the stage's
 * "nothing reflects" band (./FloorReflections.js): over any glow over the marble (`1 + alpha²`, 2.06
 * at most measured), with a glow over it (6.06 at most) under the pools' 9. Only opaque materials
 * write it (three's `OPAQUE`): a blended one's alpha is its opacity.
 */
export const GOLD_MARK = 5;

/**
 * Bind the environment to a sky dome: anything holding the dome's uniforms — a `Sky`
 * (src/engine/lighting/Sky.js) or its `ShaderMaterial` (`{ uniforms: { uTop, uHorizon } }`). The
 * environment then reads them live (bound once per page: the game's dome lives as long as it).
 * @param {{ uniforms?: Record<string, { value: any }> } | null | undefined} source
 */
export function bindSheenDome(source) {
  const u = source?.uniforms;
  if (u?.uTop?.value?.isColor && u?.uHorizon?.value?.isColor) dome = /** @type {any} */ (u);
}

/**
 * The city's white as a dielectric reflects it (× `shCity()`): its sunlit and its shaded faces
 * together, darker than a sunlit floor, so a polished floor's reflection keeps its cast shadows'
 * contrast instead of filling them.
 */
const SHEEN_CITY_REFLECTED = 0.62;

/** A GLSL vec3 of three numbers. @param {readonly number[]} v */
const glslVec3 = (v) => `vec3(${v.map((x) => x.toFixed(3)).join(', ')})`;

/**
 * The environment, GLSL (the uniforms of `SHEEN_ENV_UNIFORMS` and the functions; self-contained:
 * no three.js chunk needed). Every environment is a function of the reflection's world height
 * (`y`, a normalized direction's; the `…Y` forms) — the vector forms take a world-space direction
 * `r` (normalized) — and returns a linear colour before exposure:
 *  - `shCity()`: the white city at the hour; `shCloudSea()`: the sunlit cloud sea (uniforms);
 *  - `shSky(r, rough)` / `shSkyY(y, rough)`: the dome's gradient over the horizon, the white city in
 *    a band round it, the cloud sea below;
 *  - `shEnvDielectric(r, rough, skyShare)` / `shEnvDielectricY`: marble's and the floors' — the
 *    city, the sky by its share;
 *  - `shFloorEnv(r)` / `shFloorEnvY(y)`: the floors' (`SHEEN_FLOOR_ENV`), the reflection stage's
 *    miss colour;
 *  - `shStudio(r, levels)` / `shStudioY(y, sun, levels, soft)`: the gold's — a warm neutral above, a
 *    bright band of the sunlit city just over the horizon, a dark band just under it (the islands'
 *    shade, the cypresses, the void), the floors and the clouds below, each × the city's white
 *    (`levels`: above, band, dark, below), and a broad warm light round the sun (`sun`: R · the sun's
 *    direction; the vector form reads `globalUniforms.uSunDirection`), its bands softened by `soft`
 *    (0 sharp; the gold's texel footprint); never the dome's azure.
 */
export const SHEEN_ENV_GLSL = /* glsl */ `
uniform vec3 uShTop;
uniform vec3 uShHorizon;
uniform vec3 uShCloud;
uniform vec3 uShSun;
uniform vec3 uShSunDir;
uniform float uShNight;
uniform vec3 uShCity;
uniform vec3 uShCloudSea;
float shLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 shCap(vec3 c, float l) { return c * min(1.0, l / max(shLuma(c), 1e-4)); }
vec3 shCity() { return uShCity; }
vec3 shCloudSea() { return uShCloudSea; }
vec3 shSkyY(float y, float rough) {
  if (y < 0.0) return mix(uShHorizon, uShCloudSea, smoothstep(0.0, mix(0.12, 0.3, rough), -y));
  float up = smoothstep(0.0, 1.0, pow(min(y, 1.0), mix(0.35, 0.7, rough)));
  return mix(mix(uShHorizon, uShTop, up), uShCity, exp(-abs(y - 0.06) * mix(9.0, 4.0, rough)) * 0.55);
}
vec3 shSky(vec3 r, float rough) { return shSkyY(r.y, rough); }
// mix(the city × ${SHEEN_CITY_REFLECTED.toFixed(2)}, shSkyY(y, rough), skyShare), summed as the four colours' weights
vec3 shEnvDielectricY(float y, float rough, float skyShare) {
  float wC = ${SHEEN_CITY_REFLECTED.toFixed(3)} * (1.0 - skyShare);
  float wH;
  float wT = 0.0;
  float wS = 0.0;
  if (y < 0.0) {
    float c = smoothstep(0.0, mix(0.12, 0.3, rough), -y);
    wH = skyShare * (1.0 - c);
    wS = skyShare * c;
  } else {
    float up = smoothstep(0.0, 1.0, pow(min(y, 1.0), mix(0.35, 0.7, rough)));
    float b = exp(-abs(y - 0.06) * mix(9.0, 4.0, rough)) * 0.55;
    wC += skyShare * b;
    wH = skyShare * (1.0 - b) * (1.0 - up);
    wT = skyShare * (1.0 - b) * up;
  }
  return uShCity * wC + uShHorizon * wH + uShTop * wT + uShCloudSea * wS;
}
vec3 shEnvDielectric(vec3 r, float rough, float skyShare) { return shEnvDielectricY(r.y, rough, skyShare); }
vec3 shFloorEnvY(float y) {
  return shEnvDielectricY(y, ${SHEEN_FLOOR_ENV.rough.toFixed(3)}, ${SHEEN_FLOOR_ENV.skyShare.toFixed(3)});
}
vec3 shFloorEnv(vec3 r) { return shFloorEnvY(r.y); }
float shStudioY(float y, float sun, vec4 lv, float soft) {
  float hi = smoothstep(-0.03 - soft, 0.03 + soft, y) * (1.0 - smoothstep(0.12, 0.3 + soft, y));
  float lo = smoothstep(${METAL.low[0].toFixed(2)} - soft, ${METAL.low[1].toFixed(2)}, y) * (1.0 - smoothstep(-0.1 - soft, -0.03 + soft, y));
  float k = mix(lv.x * (1.0 + ${METAL.zenith.toFixed(2)} * smoothstep(0.35, 0.95, y)), lv.w, 1.0 - smoothstep(${METAL.low[0].toFixed(2)}, 0.05, y));
  k = mix(k, lv.y, hi);
  k = mix(k, lv.z, lo);
  // the world brightest on the sun's side: a face whose reflection turns toward the sun sees the
  // sunlit city and sky, one turned away their shade (the gold's light and dark sides)
  float s = max(sun, 0.0);
  return k * (${(1 - METAL.sunSide / 2).toFixed(3)} + ${METAL.sunSide.toFixed(3)} * s * s);
}
vec3 shStudio(vec3 r, vec4 lv) { return uShCity * ${glslVec3(METAL.tint)} * shStudioY(r.y, dot(r, uShSunDir), lv, 0.0); }
`;

// ---------------------------------------------------------------------------------------------
// The patch
// ---------------------------------------------------------------------------------------------

/**
 * The specular anti-aliasing: σ² = SPREAD × (texels² per pixel − 1), at most SPREAD_MAX (0 where a
 * texel of the normal map is at least a pixel); a lobe's exponent n becomes n / (1 + n σ²).
 */
const SPREAD = 0.01;
const SPREAD_MAX = 0.2;

/** The patch's declarations (after `<common>`): the environment, the material's numbers, the mask. */
const PARS = /* glsl */ `
${SHEEN_ENV_GLSL}
uniform vec4 uShA; // x F0 (dielectric), y metal, z sun lobe exponent, w sun lobe strength
uniform vec4 uShB; // x environment strength, y its roughness, z a metal's diffuse kept, w hue mask (1: on)
uniform vec4 uShC; // x the dielectric's sky share, y polish, z wrap, w floor (1: writes the mask)
uniform vec4 uShD; // x key light strength, y key exponent, z amber, w the share a cast shadow takes away
uniform vec4 uShE; // the metal's studio levels (× the city's white): above, band, dark, below
uniform vec4 uShF; // xy the normal map's size (texels; the metal's footprint), z the lamps' sheen, w the painted glints
uniform vec4 uShG; // the metal's sub-pixel fallback (x, y its footprint ramp, z the diffuse kept, w the studio's level); the stone's lit sheen (x strength, y, z its N·L ramp)
uniform vec4 uShH; // the metal's GGX lobes: x the coat's α, y the body's α, z the body's weight, w the rims' glints' cap (linear luminance)
uniform vec4 uShI; // the metal's rims: x the crown's lift, y the lip's, z the rims' glints, w unused
uniform float uShMask;
// the gold's mark in the mask (GOLD_MARK)
#define SH_GOLD_MARK ${GOLD_MARK.toFixed(1)}
// the gold's own reflectance (half of its F0), the studio's tint, a glint's white-gold
#define SH_GOLD_F0 ${glslVec3(METAL.f0)}
#define SH_TINT ${glslVec3(METAL.tint)}
#define SH_WHITE_GOLD vec3(1.06, 0.98, 0.78)
#define SH_INLAY_TINT ${glslVec3(INLAY_TINT)}
// GGX (Trowbridge–Reitz) D × the height-correlated Smith visibility (Heitz 2014), from α²: D·V, F apart
float shDV(float nh, float nv, float nl, float a2) {
  float d = (nh * a2 - nh) * nh + 1.0;
  float gv = nl * sqrt(nv * nv * (1.0 - a2) + a2);
  float gl = nv * sqrt(nl * nl * (1.0 - a2) + a2);
  return a2 / (PI * d * d) * 0.5 / max(gv + gl, 1e-5);
}
// a luminance knee: unchanged up to a, then rolled off toward m (never above)
vec3 shKnee(vec3 c, float a, float m) {
  float l = shLuma(c);
  float k = l <= a ? l : a + (l - a) / (1.0 + (l - a) / max(m - a, 1e-3));
  return c * (k / max(l, 1e-5));
}
`;

/**
 * The sheen (after `<aomap_fragment>`: the Lambert light is summed, `directLight` holds the sun after
 * its shadow), between the markers `sheen:begin` / `sheen:end`. `SH_METAL` (the gold's programs)
 * compiles the metal's branch, else the stone's. Identity with `spec`, `env`, `wrap`, `key` and
 * `metal` 0 and `keep` 1.
 */
const APPLY = /* glsl */ `
// sheen:begin
{
  vec3 shN = normal;
  vec3 shV = geometryViewDir;
  vec3 shAlb = diffuseColor.rgb;
  // R (view space) and its world height: world up in view space is viewMatrix[1].xyz, and every
  // environment reads R's height alone (the gold's also R · the sun)
  vec3 shRv = reflect(-shV, shN);
  float shRy = dot(shRv, viewMatrix[1].xyz);
  float shX = 1.0 - clamp(dot(shN, shV), 0.0, 1.0);
  float shX2 = shX * shX;
  float shFw = shX2 * shX2 * shX;
  // the baked occlusion (the vertex colours' green: their tints are near grey)
  #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
    float shAO = clamp(vColor.g, 0.0, 1.0);
  #else
    float shAO = 1.0;
  #endif
  // the sun: its light here (after the shadow), its direction, how much of it the shadow lets through
  // (the shadow scales the light's colour evenly: one channel's ratio is it)
  vec3 shSunC = vec3(0.0);
  vec3 shSunL = vec3(0.0, 1.0, 0.0);
  float shVis = 1.0;
  #if NUM_DIR_LIGHTS > 0
    shSunC = directLight.color;
    shSunL = directLight.direction;
    shVis = clamp(directLight.color.g / max(directionalLights[ NUM_DIR_LIGHTS - 1 ].color.g, 1e-4), 0.0, 1.0);
  #endif
  // the environment's strength here: the kind's, the baked occlusion, a cast shadow's share of it
  float shEs = uShB.x * shAO * (1.0 - uShD.w * (1.0 - shVis));
  float shNL = dot(shN, shSunL);
  float shRL = max(dot(shRv, shSunL), 0.0);
#ifdef SH_METAL
  // the footprint: σ² of the normals one pixel covers (0 where a texel of the normal map is a pixel or more)
  #if defined( USE_NORMALMAP )
    vec2 shTx = vNormalMapUv * uShF.xy;
  #else
    vec2 shTx = vec2(0.0);
  #endif
  vec2 shDx = dFdx(shTx);
  vec2 shDy = dFdy(shTx);
  float shFp = max(dot(shDx, shDx), dot(shDy, shDy));
  float shSig = min(max(shFp - 1.0, 0.0) * ${SPREAD.toFixed(4)}, ${SPREAD_MAX.toFixed(3)});
  // the sub-pixel fallback: where a texel is smaller than a pixel (a far or thin trim, a reduced render
  // scale) the normal map's relief is filtered away and the studio's dark band and the dark metal
  // alias against the marble — the studio flattens to one level and more of the painted gold is kept;
  // not where R climbs into the zenith's broad light (roofs and crowns: nothing there to alias)
  float shSub = smoothstep(uShG.x, uShG.y, sqrt(shFp)) * (1.0 - smoothstep(${METAL.subUp[0].toFixed(2)}, ${METAL.subUp[1].toFixed(2)}, shRy));
  // the mesh without the relief: its interpolated normal (GoldTrim's rims tilt it across a band), the
  // facet's own (the view position's derivatives), their change over a pixel and over a unit (a rim
  // curves at 5–15 radians per unit, a dome or a smooth roof under 1)
  vec3 shNg = nonPerturbedNormal;
  vec3 shPx = dFdx(vViewPosition);
  vec3 shPy = dFdy(vViewPosition);
  vec3 shNf = normalize(cross(shPx, shPy));
  vec3 shGx = dFdx(shNg);
  vec3 shGy = dFdy(shNg);
  float shGx2 = dot(shGx, shGx);
  float shGy2 = dot(shGy, shGy);
  float shCv = 0.5 * (shGx2 + shGy2);
  float shRim = smoothstep(${METAL.rimK[0].toFixed(2)}, ${METAL.rimK[1].toFixed(2)}, sqrt(max(shGx2 / max(dot(shPx, shPx), 1e-10), shGy2 / max(dot(shPy, shPy), 1e-10))));
  // the gold: F0 the albedo's (pushed toward amber) and its own; the grazing rise toward white damped
  float shMetal = uShA.y;
  vec3 shGold = mix(shAlb, shAlb * vec3(1.0, 0.86, 0.62), uShD.z);
  vec3 shF0 = mix(vec3(uShA.x), clamp(mix(shGold * 1.25, SH_GOLD_F0, ${METAL.own.toFixed(2)}), 0.0, 1.0), shMetal);
  vec3 shF = shF0 + (vec3(1.0) - shF0) * (shFw * ${METAL.rim.toFixed(2)});
  // the polish: the ramp's bright rows (rims, ribs) take the sun's coat and the key light, its mid gold less
  float shPol = smoothstep(${METAL.polish[0].toFixed(2)}, ${METAL.polish[1].toFixed(2)}, shLuma(shAlb));
  // the studio along R (its bands as soft as the footprint; one level where a texel is sub-pixel, × the
  // sun-side factor)
  float shSide = ${(1 - METAL.sunSide / 2).toFixed(3)} + ${METAL.sunSide.toFixed(3)} * shRL * shRL;
  float shStu = mix(shStudioY(shRy, shRL, uShE, 0.5 * sqrt(shSig)), uShG.w * shSide, shSub);
  // the band's profile: a rim's crown (its normal tilted up from the facet's) lit from above, its lip
  // (tilted down) by the floors and clouds below — on rims 2.5 px wide or more (the tilt's change over a
  // pixel: a narrower band would alias)
  float shTu = dot(shNg - shNf, viewMatrix[1].xyz);
  float shPw = shRim * (1.0 - smoothstep(${METAL.band[0].toFixed(2)}, ${METAL.band[1].toFixed(2)}, fwidth(shTu)));
  shStu *= 1.0 + (uShI.x * smoothstep(${METAL.band[2].toFixed(2)}, ${METAL.band[3].toFixed(2)}, shTu) + uShI.y * smoothstep(${METAL.band[2].toFixed(2)}, ${METAL.band[3].toFixed(2)}, -shTu)) * shPw;
  vec3 shEnv = uShCity * SH_TINT * (shStu * shEs) * shF;
  // the sun: two GGX lobes, Schlick on L·H, α² widened by the footprint (2σ²) and the curvature over the
  // pixel — a sharp coat, a broad body over all of the gold (its sheen in the sun)
  float shK = 2.0 * shSig + min(shCv, 0.18);
  float shNV = clamp(dot(shN, shV), 1e-3, 1.0);
  vec3 shH = normalize(shSunL + shV);
  float shNH = clamp(dot(shN, shH), 0.0, 1.0);
  float shNLc = clamp(shNL, 0.0, 1.0);
  float shLH = 1.0 - clamp(dot(shSunL, shH), 0.0, 1.0);
  float shLH2 = shLH * shLH;
  vec3 shSunF = shSunC * (shF0 + (vec3(1.0) - shF0) * (shLH2 * shLH2 * shLH)) * (shNLc * uShA.w * shMetal);
  vec3 shCoat = shSunF * shDV(shNH, shNV, shNLc, min(uShH.x * uShH.x + shK, 1.0));
  vec3 shBody = shSunF * (shDV(shNH, shNV, shNLc, min(uShH.y * uShH.y + shK, 1.0)) * uShH.z);
  // the light the surface gets (its painted albedo's share): the key light's and the glints' scale
  float shLit = clamp(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.3333)) / max(dot(shAlb, vec3(0.3333)), 0.05), 0.0, 1.5);
  // the coat on the ramp's bright rows; the key light, fixed to the view (upper left)
  vec3 shSpec = shCoat * shPol;
  float shKN = uShD.y / (1.0 + uShD.y * shSig);
  shSpec += shF0 * (pow(max(dot(shRv, vec3(-0.4511, 0.7018, 0.5514)), 0.0), 0.25 * shKN) * uShD.x * shLit * shMetal * shPol);
  // the lamps in the gold: their light on it (Lambert's, less the sun's) reflected as the metal's sheen
  vec3 shLamp = max(reflectedLight.directDiffuse - shSunC * (shNLc * RECIPROCAL_PI) * shAlb, vec3(0.0)) / max(shAlb, vec3(0.04));
  shSpec += shF0 * shLamp * (uShF.z * shMetal);
  // the ramp's white-gold texels: painted glints, lit as the surface is, where a texel spans 1.4 pixels
  // or more (none where one is a pixel or less: a far trim's glints would twinkle)
  shSpec += SH_WHITE_GOLD * (smoothstep(0.62, 0.8, shLuma(shAlb)) * (1.0 - smoothstep(0.5, 1.0, shFp)) * shLit * uShF.w * shMetal);
  // a glint: white-gold at its core and held at a luminance of 0.7 (the painting's (255, 242, 205)),
  // so the sun in polished gold is a few hot texels, never a bloom over the whole dome; the body under
  // the bloom's knee
  float shGl = shLuma(shSpec);
  shSpec = mix(shSpec, vec3(shGl) * SH_WHITE_GOLD, smoothstep(0.35, 1.6, shGl)) * min(1.0, 0.7 / max(shGl, 1e-4));
  shSpec += shKnee(shBody, 0.45, 0.8);
  // the rims' glints: the peaks of the sun's coat on the rims (its part over glintT; from 2 px: under that
  // the curvature over a pixel widens it away anyway), white-gold at their core, kneed to the cap — over
  // the bloom's threshold
  vec3 shGlint = shCoat * (shRim * (1.0 - smoothstep(0.12, 0.25, shCv)));
  float shGh = shLuma(shGlint);
  shGlint *= max(shGh - ${METAL.glintT.toFixed(2)}, 0.0) / max(shGh, 1e-5) * uShI.z;
  shGh = shLuma(shGlint);
  shGlint = shKnee(mix(shGlint, vec3(shGh) * SH_WHITE_GOLD, smoothstep(0.35, 1.6, shGh)), 0.6 * uShH.w, uShH.w);
  // a metal keeps part of its painted diffuse (more where sub-pixel; half of it by night: under the
  // dark sky its studio alone turns it black)
  float shKeep = mix(uShB.z, uShG.z, shSub);
  float shKd = mix(1.0 - uShB.x * max(shF.g - 0.04, 0.0), mix(shKeep, max(shKeep, 0.5), uShNight), shMetal);
  // the gold's shoulder: its colour, all but the rims' glints, kneed in luminance (sunlit gold stays gold)
  reflectedLight.directDiffuse = shKnee((reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * shKd + shSpec + shEnv, ${METAL.shoulder[0].toFixed(2)}, ${METAL.shoulder[1].toFixed(2)}) + shGlint;
#else
  // the stone: the hue mask makes the gold texels inside the marble and the floors metal — blue
  // under 0.55 of red by 0.05 (linear; a chroma (r − b) / r over ≈ 0.5, the darker the more), the
  // marble's and the floors' ramps never (≤ 0.29) — (the inlay: the gold's own F0, the city's warm
  // white at the kind's inlay level, studio[0])
  float shMetal = uShB.w * clamp((0.55 * shAlb.r - shAlb.b) * 20.0, 0.0, 1.0);
  float shFd = uShA.x + (1.0 - uShA.x) * shFw;
  // the stone's reflectivity (the floors' mask is exactly it)
  float shKs = min(shFd + uShC.y, 1.0) * shEs;
  vec3 shEnv = shEnvDielectricY(shRy, uShB.y, uShC.x) * ((1.0 - shMetal) * shKs) + uShCity * ((SH_INLAY_TINT * SH_GOLD_F0) * (uShE.x * shMetal * shEs));
  // the sun lobe: Phong on R·L at a quarter of the Blinn exponent (x^n as x · e^((n − 1)(x − 1)):
  // one transcendental), normalized as Blinn's, at F0 (the stone's lobes are broad and faint; the
  // inlay's the gold's F0); a glint held at the white-gold of luminance 0.7
  float shLobeS = shRL * exp2((0.25 * uShA.z - 1.0) * 1.4427 * (shRL - 1.0));
  vec3 shSpec = min(shSunC * (clamp(shNL, 0.0, 1.0) * shLobeS * (uShA.z + 8.0) * 0.0397887 * uShA.w) * mix(vec3(uShA.x), SH_GOLD_F0, shMetal), SH_WHITE_GOLD * 0.7);
  // marble's soft terminator: a rosy wrap of the sun round it (0 on the floors)
  float shW = clamp((shNL + uShC.z) / (1.0 + uShC.z), 0.0, 1.0) - clamp(shNL, 0.0, 1.0);
  reflectedLight.directDiffuse += shSunC * shAlb * vec3(0.3183, 0.2961, 0.2928) * shW;
  // polished marble's sunlit faces: a broad sheen of the sun over its lit side, × the lobe's strength
  // (the lit whites; never in shade, by night, on the gold inlay or the floors)
  reflectedLight.directDiffuse += shSunC * shAlb * (RECIPROCAL_PI * uShG.x * uShA.w * smoothstep(uShG.y, uShG.z, shNL) * (1.0 - shMetal) * (1.0 - uShNight));
  // a dielectric loses what it reflects over the bare marble's (F0 0.04: its painted albedo is the
  // unpolished stone's); the inlay keeps the metal's share of its painted gold
  float shKd = mix(1.0 - uShB.x * (max(shFd - 0.04, 0.0) + uShC.y), mix(uShB.z, max(uShB.z, 0.5), uShNight), shMetal);
  // the floors' reflectivity, where they face up (the mask): exactly the factor on their environment
  // (the face's normal read again from its varying: nothing held through the light loop for it)
  #ifdef FLAT_SHADED
    float shUpN = dot(nonPerturbedNormal, viewMatrix[1].xyz);
  #else
    float shUpN = dot(vNormal, viewMatrix[1].xyz) * inversesqrt(dot(vNormal, vNormal));
  #endif
  shRefl = uShC.w * (1.0 - shMetal) * shKs * clamp((shUpN - 0.92) * 14.3, 0.0, 1.0);
  // the gold's mark (MASK): a gold texel (the hue mask's half and over) off the floors' faces — a lip's gold
  // line —; a floor's gold seam keeps the floor's 1 − k (its k 0)
  shGoldMk = step(0.5, shMetal) * step(uShC.w * clamp((shUpN - 0.92) * 14.3, 0.0, 1.0), 0.5);
  // (Lambert's two terms summed here: three adds them right after)
  reflectedLight.directDiffuse = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * shKd + shSpec + shEnv;
#endif
  reflectedLight.indirectDiffuse = vec3(0.0);
}
// sheen:end
`;

/**
 * The mask (after `<opaque_fragment>`, the stone's programs): only while the reflection stage reads it —
 * a floor's `1 − reflectivity`, 1 elsewhere, the gold's mark on its gold texels off the floors (opaque
 * materials only: a blended one's alpha is its opacity).
 */
const MASK = /* glsl */ `
if (uShMask > 0.5) gl_FragColor.a = 1.0 - min(shRefl, 0.98);
#if defined( OPAQUE ) && !defined( PREMULTIPLIED_ALPHA )
if (uShMask > 0.5 && shGoldMk > 0.5) gl_FragColor.a = SH_GOLD_MARK;
#endif
`;

/** The gold's mark (after `<opaque_fragment>`, the metal's programs): only while the reflection stage reads it. */
const METAL_MASK = /* glsl */ `
#if defined( OPAQUE ) && !defined( PREMULTIPLIED_ALPHA )
if (uShMask > 0.5) gl_FragColor.a = SH_GOLD_MARK;
#endif
`;

/**
 * The per-material uniforms of every patched material.
 * @typedef {{ kind: SheenKind, uShA: { value: THREE.Vector4 }, uShB: { value: THREE.Vector4 },
 *   uShC: { value: THREE.Vector4 }, uShD: { value: THREE.Vector4 }, uShE: { value: THREE.Vector4 },
 *   uShF: { value: THREE.Vector4 }, uShG: { value: THREE.Vector4 }, uShH: { value: THREE.Vector4 },
 *   uShI: { value: THREE.Vector4 } }} SheenUniforms
 * @type {WeakMap<THREE.Material, SheenUniforms>}
 */
const PATCHED = new WeakMap();

/**
 * Write a kind's numbers into a patched material's uniforms (uShF's size, the material's own, stays).
 * @param {SheenUniforms} U @param {Readonly<SheenSpec>} s
 */
function setSpec(U, s) {
  U.uShA.value.set(s.f0, s.metal, s.gloss, s.spec);
  U.uShB.value.set(s.env, s.rough, s.keep, s.hue);
  U.uShC.value.set(s.skyShare, s.polish, s.wrap, s.floor);
  U.uShD.value.set(s.key, s.keyN, s.amber, s.shade);
  U.uShE.value.set(s.studio[0], s.studio[1], s.studio[2], s.studio[3]);
  U.uShF.value.z = s.lamps;
  U.uShF.value.w = s.glints;
  // (the metal's sub-pixel fallback, the stone's lit sheen: one uniform, each branch reads its own)
  if (s.metal > 0.5) U.uShG.value.set(s.sub[0], s.sub[1], s.sub[2], s.sub[3]);
  else U.uShG.value.set(s.lit[0], s.lit[1], s.lit[2], 0);
  // (the metal's lobes and rims; the stone's program reads neither)
  U.uShH.value.set(s.lobes[0], s.lobes[1], s.lobes[2], s.lobes[3]);
  U.uShI.value.set(s.profile[0], s.profile[1], s.profile[2], 0);
}

/**
 * Chain the sheen onto a Lambert material (once; a material patched already, or carrying the snow
 * patch — the sheen goes on before it —, is left as it is).
 * @param {THREE.Material | null | undefined} material
 * @param {SheenKind} kind
 * @returns {boolean} whether it was patched now
 */
export function addSheen(material, kind) {
  if (!material || !(/** @type {any} */ (material).isMeshLambertMaterial) || PATCHED.has(material) || material.userData.luminatiSnow) return false;
  const spec = Object.hasOwn(SHEEN_KINDS, kind) ? SHEEN_KINDS[kind] : SHEEN_KINDS.marble;
  // (the normal map's size in texels: the metal's footprint, a uniform, so no texture query per fragment)
  const nm = /** @type {{ width?: number, height?: number } | undefined} */ (/** @type {THREE.MeshLambertMaterial} */ (material).normalMap?.image);
  /** @type {SheenUniforms} */
  const U = {
    kind,
    uShA: { value: new THREE.Vector4() },
    uShB: { value: new THREE.Vector4() },
    uShC: { value: new THREE.Vector4() },
    uShD: { value: new THREE.Vector4() },
    uShE: { value: new THREE.Vector4() },
    uShF: { value: new THREE.Vector4(nm?.width ?? 0, nm?.height ?? 0, 0, 0) },
    uShG: { value: new THREE.Vector4() },
    uShH: { value: new THREE.Vector4() },
    uShI: { value: new THREE.Vector4() },
  };
  setSpec(U, spec);
  PATCHED.set(material, U);
  const prev = material.onBeforeCompile;
  const baseKey = material.customProgramCacheKey();
  // (the gold compiles the metal's branch, the stone its own and the floors' mask: two programs per
  // feature set at most, each drawing only the code of its kind)
  const metal = spec.metal > 0.5;
  material.onBeforeCompile = function onBeforeCompileSheen(shader, renderer) {
    prev.call(this, shader, renderer);
    Object.assign(shader.uniforms, SHEEN_ENV_UNIFORMS, { uShA: U.uShA, uShB: U.uShB, uShC: U.uShC, uShD: U.uShD, uShE: U.uShE, uShF: U.uShF, uShG: U.uShG, uShH: U.uShH, uShI: U.uShI, uShMask: SHEEN_MASK });
    let fs = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${metal ? '#define SH_METAL\n' : ''}${PARS}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${APPLY}`);
    if (!metal) fs = fs.replace('void main() {', 'void main() {\n\tfloat shRefl = 0.0;\n\tfloat shGoldMk = 0.0;').replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${MASK}`);
    else fs = fs.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${METAL_MASK}`);
    shader.fragmentShader = fs;
  };
  material.customProgramCacheKey = () => `${baseKey}|${SHEEN_KEY}${metal ? ':metal' : ''}`;
  material.needsUpdate = true;
  return true;
}

/**
 * A patched material's live uniforms and kind (null when it carries no sheen). Its numbers are the
 * vectors of `SHEEN_KINDS[kind]`: uShA (f0, metal, gloss, spec), uShB (env, rough, keep, hue), uShC
 * (skyShare, polish, wrap, floor), uShD (key, keyN, amber, shade), uShE (the studio's four levels),
 * uShF (the normal map's width and height — the material's own —, lamps, glints), uShG (a metal's
 * `sub`, a stone's `lit` and 0), uShH (a metal's `lobes`), uShI (a metal's `profile` and 0).
 * @param {THREE.Material | null | undefined} material
 * @returns {SheenUniforms | null}
 */
export function sheenOf(material) {
  return (material && PATCHED.get(material)) ?? null;
}

/** The TileMap's sky materials (`TileMap:<texture>`) and their kinds. */
const TERRAIN = new Map(/** @type {[string, SheenKind][]} */ ([
  ['TileMap:sky_paving', 'floor'],
  ['TileMap:sky_plaza', 'floor'],
  ['TileMap:sky_inlay', 'floor'],
  ['TileMap:sky_marble', 'marble'],
  ['TileMap:sky_marble_lip', 'marble'],
]));

/**
 * The sky kit's hook for the terrain (World.buildSteps beside the undersides, the editor's
 * TerrainPreview with its snow patch): the sheen on the TileMap's sky floors (`sky_paving`,
 * `sky_plaza`, `sky_inlay`: `floor`) and marble (`sky_marble`, `sky_marble_lip`: `marble`), chained
 * before the snow patch — call it before `addSnowCover` / `addGroundSnowCover`; again is harmless
 * (patched materials are skipped), so a terrain that gains materials can call it after every
 * rebuild. `dome` binds the environment to the sky dome (`bindSheenDome`), `sky` (`skyOf(env)`, raw)
 * sets its cloud colour; a level without sky materials is left as it is.
 * @param {TileMap | null | undefined} tileMap
 * @param {{ dome?: { uniforms?: Record<string, { value: any }> } | null,
 *   sky?: import('../../level/types.js').LevelSky | null }} [opts]
 */
export function addSkySheen(tileMap, { dome: source = null, sky } = {}) {
  if (source) bindSheenDome(source);
  if (sky !== undefined) SHEEN_ENV_UNIFORMS.uShCloud.value.copy(cloudSettings(sky).color);
  tileMap?.object.traverse((o) => {
    const m = /** @type {THREE.Mesh} */ (o).isMesh ? /** @type {THREE.Mesh} */ (o).material : null;
    if (!m || Array.isArray(m)) return;
    const kind = TERRAIN.get(m.name);
    if (kind) addSheen(m, kind);
  });
}
