/**
 * The sky city's texture set — Aurelis, the City Above the Clouds (docs/contracts/SKY_CITY.md §2,
 * §4.6; owner: package A): white marble panels with faint light joints, polished marble, warm
 * cream floors with gold seams, stars and inlay, the islands' rose-grey rock shards and their grassy
 * and marble lips, amber gold metal and
 * glowing gold, sky-blue stained glass, a villa's lit window, crystal, pale slates, the royal-blue banner
 * with its gold compass star, the golden magic circle, hanging moss, flowers and a cloud puff.
 * Registered by the sky kit's chunk (src/engine/world/SkyKitParts.js `registerTextureSet(skyTextures,
 * SKY_TEXTURE_NAMES)`), so a level without the kit paints none of them. The materials every builder
 * shares are src/engine/world/sky/materials.js (`skyMaterials(f)`).
 *
 * Every painter works like the library's own (the header of ../Textures.js): colour and a height
 * field painted together on a seamless `Surf`, the key light at the top-left baked into the forms,
 * ramps that lean cool (lavender-grey) in the shade and warm in the light. The art direction keeps
 * the city clean and calm: low normal strengths, large quiet planes, thin precise gold; the walls'
 * marble near neutral (its brightest albedo `#ebeae0`, the floors' `#eee9e0`: sunlit marble just under
 * the bloom knee), the floors a warmer cream, the gold a polished amber metal (the sky sheen,
 * src/engine/world/sky/Sheen.js, reads its texels' hue as metal), emissive masks carry the glows'
 * patterns. Retuned for the sky sheen and the painting (SKY_CITY.md §13): the ramps' values are
 * measured on screen against the painting's tone bands under the sky level's light.
 *
 * Layouts (canvas row 0 = texture v 1; `units = px / 16`):
 *  - `sky_marble` (64², 4 × 4 u): polished marble panels in two courses of 32 px (2 u; world UVs: the
 *    bed joints fall just above every even height), 22–42 px long and one course a single 4 u panel,
 *    each panel a soft cloud of its own tone, faint veins; the joints a 1 px light line (a half step
 *    under the panel) over a polished bevel — no dark grout, so walls read as marble, not masonry.
 *  - `sky_marble_smooth` (32²): polished marble, soft clouds, two grey veins and a pale gold one; no
 *    joints (columns, trims, statues, lathes).
 *  - `sky_paving` (256², a tile top: 16 × 16 u): 2 × 2 u slabs, each of its own tone (`FLOOR_TONES`
 *    dealt from `PAVING_DECK`: no two side by side alike, the darker ones scattered), crisp darker
 *    joints between them (canvas x, y ≡ 0 mod 32: a lit arris inside, a shaded one before the next);
 *    on the 4 u lines (x, y ≡ 0 mod 64) the joint is a thin gold seam, a gold diamond boss where two
 *    seams cross.
 *  - `sky_plaza` (128², a tile top: 8 × 8 u): diamonds 2 u across (lines x ± y ≡ 0 mod 32), cream and
 *    pale blue-grey alternating, each of its own tone (seeded per diamond), fine cool joints, a small
 *    gold star on every crossing.
 *  - The floors (paving, plaza, inlay) paint from their own warm ramps (`FLOOR`, `FLOOR_WARM`,
 *    `FLOOR_ROSE`; the plaza's blue-grey from `MARBLE_BLUE`), never the walls' neutral marble: the
 *    painting's terraces are polished slabs of differing tones, a yellow-white cream to a warm rose,
 *    every slab of the one warm family (a grey slab reads mauve against the cream on screen).
 *  - The two floors' highlights roll off above the slab body (luma 226): their brightest texel (a
 *    gold glint, (247, 233, 190)) is 3 % under its painted luma, the marble's lit arrises and cloud
 *    tops 0.9–1.7 % (the plaza's arris (234, 229, 218)), so the white floors stay under the clip in
 *    the opened views, whose day exposure is higher (SkyLook `viewExposure`).
 *  - `sky_inlay` (128², a tile top: 8 × 8 u): four 4 × 4 u panels, each of its own light tone: a bold
 *    gold band (2 px each side of the panel's edge: 4 px across a seam), a thin gold line 3 px inside
 *    it, a gold boss at the corners and a gold diamond with a star in the middle.
 *  - `sky_rock` (32 × 64, 2 × 4 u): upright shards of rose-grey taupe rock (olive brown-black darks
 *    against the bounce's magenta, pale lavender-grey lights; the haze lavenders it far off) — prisms
 *    6–12 px wide between jagged near-vertical cracks that wobble round their line but never lean
 *    away, broken into shards 1–4 u long by short slanting fractures; each shard a lit left face and
 *    a shaded right face, a lit top under its fracture; open cracks dark in runs, closed ones a soft
 *    line of shade; patches of light and shade; no moss. Seamless; world v = y / 4 (the faces of the
 *    TileMap, the undersides' facets and the islets all map it so).
 *  - `sky_lip` (32 × 16, v = 1 at the top, 1 u tall): grass (the sky lawns' olive, `LAWN`: a lawn's
 *    rim continues its top) over olive moss strands (`LEAF`) over the rock's shards — the same
 *    columns as `sky_rock` (laid out from its seed), so the rock below the lip continues them at the
 *    same u.
 *  - `sky_marble_lip` (32 × 16, v = 1 at the top): a cornice (lit edge, drip shadow), dentils every
 *    4 px, a gold band (rows 8–12: a bright crown, the even gold, a dark amber lip; every new texel of
 *    it metal under the sky sheen's hue mask, SKY-31), a plain frieze; its bottom row a joint.
 *  - `sky_gold` (16²): polished amber gold metal in two 8 px bands, each a rim's profile: a bright
 *    upper edge (rows 0–1, index 7), a dark amber reflection (rows 2–4), the even mid gold (rows
 *    5–6, index 5), a dark lower edge (row 7); a soft tone, a few bright specular pixels. Rows 9 and
 *    5 are flat colours read by v at their centres (Civic.js `goldSpire`: v 0.40625 the ribs;
 *    GoldTrim.js `GOLD_MID_V` 0.65625 the spires' planes and every gold trim).
 *  - `sky_gold_glow` (16², emissive): deep gold; bright rim lines on rows 0 and 15, a band of rune
 *    glyphs (rows 5–10, four 3 × 6 glyphs per tile) that glow brightest.
 *  - `sky_glass` (16 × 32, emissive, fit UV): a pointed lancet (apex ≈ row 2, springing row 10,
 *    sill rows 29–31) of sky-blue diamond quarries lit from behind — a deeper blue toward the sides,
 *    the head and the sill, a paler core and a light streak down the middle —, leaded by light blue
 *    cames, a few pale violet and gold quarries in the head; a dark outline, a gold rim round the
 *    opening and smooth marble beyond it (a plain quad reads as a framed window). The emissive mask
 *    is coloured (each pane's own colour × 0.5–0.78, brightest at the core; the cames × 0.5).
 *  - `sky_window` (16 × 32, emissive, fit UV): a round-headed window (apex row 3, sill rows 28–31),
 *    white mullion and transom, warm-lit panes with sheer curtains and a pale sky glint; gold rim,
 *    marble beyond. Grey mask. Both panes' openings are `PANE_OPENINGS` (their painters read it; the
 *    civic builders' gold window surround follows it).
 *  - `sky_crystal` (16², emissive): elongated facets (a periodic Voronoi), each with a white upper-left
 *    edge and a deep lower-right one; grey mask (the material gives the hue: cyan crystal, white-gold orb).
 *    The rock's crystals and the orbs wear it in world units.
 *  - `sky_crystal_facet` (16 × 32, emissive): ONE facet of a floating crystal, mapped once per facet
 *    (u 0 … 1 across it, v 0 … 1 along the whole crystal, canvas row 0 at its upper tip): pale,
 *    low-contrast blue-white, bluer and a little lavender toward the sides, a white core line down
 *    the middle (cols 7–8) brightest at mid-length, a lit bevel on col 0 and a deep blue one on col
 *    15 (neighbouring facets meet in a crisp ridge), two long faint cleavage lines and two sparkles on
 *    the core. Grey mask: the core line 1, the body 0.36–0.6 (so the sun still models the facets),
 *    the bevels 0.78 and 0.3.
 *  - `sky_roof` (32², canvas up = toward the ridge): fish-scale slates, rows of 8 px, 8 px wide,
 *    alternate rows offset 4 px; pale blue-grey with white highlights.
 *  - `sky_cloth` (16 × 32, fit UV): a royal-blue banner: a gold hem (rows 0–1), gold side borders,
 *    a gold compass star in a ring (centre between pixels (8, 14)), a gold band and fringe (rows 28–31).
 *  - `sky_awning` (32²): a market stall's awning (`marketStall` `opts.cloth`, cloth_stripe's layout):
 *    royal-blue and marble-white stripes 4 px wide, a gold hem across rows 4–5 (the valance).
 *  - `sky_rune` (64², emissive, alpha, fit UV): a golden magic circle on transparent, centre (32, 32),
 *    in three bands one may split into counter-rotating annuli: outer r 24.6–32 (rings at r 31 and
 *    25.6 and 32 glyphs between them), middle r 12.2–24.4 (a bold ring at 23.2, two squares making an
 *    eight-point star, a ring at 15.2, 24 ticks inside it), inner r < 12.2 (a ring at 11, twelve dots
 *    at 8.5, a ring at 6, a four-point star at the centre). Nothing is painted at r 24.2–24.8 and
 *    11.8–12.4, so annuli split there cut no line.
 *  - `sky_moss` (16², alpha; v = 1 at the top, tiles along u): a moss mat on rows 0–3, strands, leaves
 *    and a root hanging below it.
 *  - `sky_flowers` (16², alpha): a low flower bed for cards standing on soil (v 0 at the soil) —
 *    leaves and stems on rows 11–15 (v 0–0.3125; a ragged top on rows 11–12), round near-white bloom
 *    heads on rows 7–10 (v 0.3125–0.5625) and a few tall ones on rows 4–7, nothing above row 4. A card
 *    0.45 u tall at 16 px/u shows the leaves and the heads. A vertex tint colours the petals
 *    (`FLOWER_TINTS` in materials.js) but the leaves too: split the card at v 0.3125, the leaves'
 *    part untinted, the blooms' part tinted.
 *  - `sky_cloud` (64 × 32, alpha, fit UV): a cumulus puff lit from the upper right, flat underside at
 *    row 28; lavender-blue shade, a warm sunlit rim.
 *  - The sky plants (src/engine/world/sky/Plants.js) wear the olive palette (`CYPRESS_SHELL`,
 *    `CYPRESS_CARD`, `LAWN`, `MEADOW`, `LEAF`, `MOSS`): the painting's olive-khaki, never the
 *    library's greens.
 *  - `sky_cypress` (32², alpha, seamless; 2 × 2 u): the sky cypress's foliage shell — the arid
 *    cypress's painter: rows of 8 px of dense upward flames 6 px wide, staggered, lit on their
 *    upper-right, the shade of the row behind between them, six gaps.
 *  - `sky_cypress_leaves` (16 × 32, alpha, fit UV, canvas row 0 at the tip): one flame card of the sky
 *    cypress — dense upward tufts in staggered rows of 5 px, widest low down, a pointed tip; a dark
 *    olive body lit down its right side (the 10 h sun's), where every tuft's tip, shoulders and
 *    heart catch the light: the lit flank of the column a mass of bright tufts; its sunlit edge two
 *    texels a little lighter, never a one-texel bright rim (one flickers as the cards sway and the
 *    camera moves: a fifth of the cypresses' one-frame flicker).
 *  - `sky_lawn` / `sky_lawn_flowers` (64², tile tops, organic: turned per tile): the library's grass
 *    painter on the olive lawn ramp (`LAWN`, index-aligned with `grass_dark`'s; little straw), the
 *    second with little groups of white, yellow, pink and blue flowers.
 *  - `sky_meadow` (64², world UVs): the floating islets' lawn (their tops, brims, hanging teeth and
 *    tinted leaves) — the same painter on `MEADOW`, the lawn's olive a little lighter and warmer.
 *
 * @import { TextureKit, TexDef } from '../Textures.js'
 */

export { SKY_TEXTURE_NAMES } from './names.js';

const mod = (a, n) => ((a % n) + n) % n;

// ---------------------------------------------------------------------------------------------
// Ramps (dark → light)
// ---------------------------------------------------------------------------------------------

/**
 * The walls' white marble, near neutral (B/R ≈ 0.94–0.95 in the light: the painting's whites; the sky
 * level's mauve fill and white bounce make its shade the painting's mauve-rose); its darkest
 * accents (joints, the cornice's drip, dentil gaps) a mauve-grey. Index 6–7 the body, 8 the lit
 * edge (`#ebeae0`, its luminance under §2's `#eeeae2`: sunlit marble just under the bloom knee).
 */
const MARBLE = ['#645b62', '#837a80', '#9f969b', '#b1b0b0', '#c6c3bb', '#d5d1c5', '#dfdbcf', '#e6e3d8', '#ebeae0'];
/** A creamier marble (some panels). */
const MARBLE_WARM = ['#665e5c', '#887f7b', '#a49b94', '#bbb4a6', '#cec7b6', '#dbd4c1', '#e3ddcb', '#e9e4d4', '#edeadc'];
/** A cooler, greyer white (some panels). */
const MARBLE_COOL = ['#5d5960', '#7c787f', '#98949a', '#acacb3', '#c2c0c0', '#d1cecb', '#dbd9d4', '#e3e1dc', '#eae9e4'];
/**
 * The floors' marble (`sky_paving`, `sky_plaza`, `sky_inlay`): warmer than the walls' — the
 * painting's terraces are peach-cream, its walls neutral — and its cool slabs; ≤ #eee9de, the
 * highlights rolled off (`rollOff`). A slab takes its tone from `FLOOR_TONES` (in `skyTextures`).
 * The cream's light end (indices 5–8) a little yellow, as the painting's lit terraces (its floors'
 * blue / red ≈ 0.73 on screen); the warm ramp's darks (2–4: a warm slab's shaded arris, its veins
 * and cloud lows) lean rose, never khaki: the painting's darker floor tones turn rose as they darken.
 */
const FLOOR = ['#5e5c6b', '#7d7b89', '#9a97a2', '#b2aeae', '#c7c1b9', '#d6cfc2', '#e0d9cb', '#e7e1d4', '#eee9de'];
const FLOOR_WARM = ['#64605f', '#86807b', '#a39996', '#bcb0a9', '#cfc4b8', '#dcd2bf', '#e4dbc9', '#eae2d2', '#efe8db'];
const FLOOR_COOL = ['#5a5b6c', '#797b8b', '#9597a3', '#adacb3', '#c3c0c0', '#d2cecb', '#dcd9d4', '#e4e1dc', '#ebe9e4'];
/**
 * A rose marble (some slabs: the painting's rose-grey terraces): its body (indices 3–5) a warm
 * rose-peach — under the sky level's lavender fill a greyer rose reads mauve on screen —, every
 * entry's linear blue well over 0.55 of its red (the sky sheen's hue mask: never metal).
 */
const FLOOR_ROSE = ['#5f5963', '#7f777f', '#9c9297', '#b7a89f', '#ccbbad', '#d9c8b9', '#dfd3ca', '#e6dbd3', '#ece3dc'];
/** The plaza's second marble: a pale blue-grey (it keeps the floors' whites near neutral). */
const MARBLE_BLUE = ['#545a70', '#70778e', '#8c94a9', '#a6adbf', '#bcc2d0', '#cdd2dc', '#d8dce4', '#e0e3e9', '#e7e9ed'];

/**
 * Gold: a polished amber metal, deep → white-gold — hue ≈ 34–36° in the body, 39–41° at the
 * highlight, a near-white glint (the painting's gold, hue 35° on screen: the sky sheen's metal F0
 * leans it a few degrees more toward amber). Index 5 is the even "deep polished gold" of the faceted
 * roofs and planes, 7 the bright gold of their ribs (both read by v: `goldMetal`'s rows). The hue
 * mask of the sky sheen (linear (r − b) / max(r, g) ≥ 0.8) holds for indices 0–7.
 */
const GOLD = ['#3e280b', '#684415', '#8c6020', '#aa782c', '#c28e38', '#d6a244', '#e7b758', '#f5ce78', '#fff0c4'];
/** Glowing gold's albedo: deeper and more orange (the emission makes it bright). */
const GOLD_DEEP = ['#2c1a0a', '#553412', '#7d4f18', '#a0681f', '#bc822a', '#d29836', '#e4b052', '#f2ca7a', '#fbe7b2'];

/**
 * Stained glass lit from behind (the panes): the painting's luminous sky blue — the lancet's outer
 * panes take index 2, its core 5, the light streak down its middle 6, close together (its light is
 * the mask's); a cyan-leaning albedo, its blue held back: under the sky level's lavender fill and
 * its grade the panes show (146, 191, 237) without clipping their blue.
 */
const GLASS = ['#567fb1', '#648db8', '#769dbe', '#86aac3', '#96b6c7', '#9ab8ce', '#a0bed2'];
/** The light blue cames between the panes. */
const GLASS_CAME = '#7ea0dc';
const GLASS_VIOLET = ['#160f38', '#24195c', '#352680', '#4a37a6', '#6250c4', '#8070de', '#a194f0', '#c4bcfa'];
const GLASS_AMBER = ['#3a1a08', '#6a3410', '#a05a18', '#d08a26', '#eeb23e', '#fbd472', '#fff0b8'];
/** The lancet's outline (deep navy, never black). */
const LEAD = ['#0c0e1e'];

/** A lit interior seen through a window: warm amber → cream. */
const LAMPLIT = ['#3a2216', '#64391f', '#8e5a2c', '#b47e3e', '#cf9e52', '#e2bb6e', '#efd294', '#f8e6b8'];

/**
 * @typedef {object} PaneOpening the opening a window pane paints (canvas px of its 16 × 32 canvas, row
 *   0 at the top = v 1; a pixel is open when its centre is inside)
 * @property {number} cx the opening's middle (x)
 * @property {number} a its half width: open between cx − a and cx + a
 * @property {number} ys the springing row (its head above, its jambs below)
 * @property {number} yb the sill's first row (open above it)
 * @property {number} R 0: a round head of radius `a` about (cx, ys); else a pointed one — two arcs of
 *   radius R about (cx − a + R, ys) and (cx + a − R, ys), meeting at the apex on cx
 */

/**
 * The window panes' painted openings — `sky_window` (a villa's round-headed window) and `sky_glass`
 * (the stained-glass lancet) — which their painters below draw, and the civic builders' gold
 * surround follows (src/engine/world/sky/Civic.js `paneWindow`: up the jambs, round the head).
 * @type {Readonly<{ sky_window: Readonly<PaneOpening>, sky_glass: Readonly<PaneOpening> }>}
 */
export const PANE_OPENINGS = Object.freeze({
  sky_window: Object.freeze({ cx: 8, a: 6, ys: 9, yb: 28, R: 0 }),
  sky_glass: Object.freeze({ cx: 8, a: 6, ys: 10, yb: 29, R: 9.2 }),
});

/** Crystal: pale blue-white (SKY_CITY.md §2: #f2fbff #c6e8ff #86c2f2 #4f84cc). */
const CRYSTAL = ['#24407a', '#3459a0', '#4f84cc', '#6aa2e2', '#86c2f2', '#a4d6f8', '#c6e8ff', '#e0f4ff', '#f6fcff'];

/**
 * Island rock: a rose-grey taupe (the painting's near undersides: rose-tan mids, pale lavender-grey
 * lights ≈ #dbd2d1), its darks an olive brown-black — the rose-lavender bounce from below (the sky
 * level's `hemiGround`) lights the undersides' shade a magenta, so the darks hold more green (× (0.93,
 * 1.1, 0.95) in linear light against the first ramp) and the lights more blue (× (0.96, 1, 1.06): the
 * painting's sunlit rock is a lavender white, the bounce left it a pink one); the rock's tone bands
 * ΔE 7.0 → 4.1 at the same luminance — the haze turns far rock lavender; a lavender-grey and a warm
 * beige variant for some shards. Every entry × 1.09 in linear light since the gilding's tone pass: the
 * rock read darker than the painting's undersides (its band shares' mismatch over the viaduct, the
 * front and the Court .257 → .219, round 2's .217; 20 % → 17 % under L 80, the painting's 6 %).
 */
const ROCK = ['#28261c', '#3b372d', '#504c41', '#64615c', '#7d7874', '#98908c', '#b4a7a8', '#cdc0c0', '#e4dad9'];
const ROCK_COOL = ['#26261f', '#37372f', '#4c4c43', '#5e6062', '#79787b', '#949197', '#afa8b2', '#c5c2cb', '#dcdae2'];
const ROCK_WARM = ['#2a271c', '#3e382c', '#544e40', '#6a6457', '#857e6e', '#a1978a', '#bcafa7', '#d1c6bf', '#e7ddd6'];

/**
 * Moss, dark → light: the sky plants' olive (below; the painting's mossy rims, olive-black in the
 * shade, yellow-olive where the sun catches them — never the library's lime), an albedo hue of
 * ≈ 52–55° like the leaves'.
 */
const MOSS = ['#1a1906', '#26240a', '#37330f', '#4b4516', '#5d5520', '#74692a', '#8a7d34', '#ab9c46', '#cbbb66'];
const ROOT = ['#2a1f19', '#43352a', '#5e4c3a', '#7a6650'];

/** Pale blue-grey slates, white highlights. */
const ROOF = ['#262d40', '#3a4560', '#55617e', '#717e9a', '#8d99b3', '#a9b3c8', '#c3cbda', '#dbe1ea', '#eef1f6'];

/** Royal-blue banner cloth (SKY_CITY.md §2: #3555ad #26408a #1a2c66). */
const BANNER = ['#0c1438', '#141f50', '#1a2c66', '#213679', '#26408a', '#2e4b9c', '#3555ad', '#4566c0', '#5a7cd2'];

/** Flowers: near-white petals (a vertex tint colours them) and garden leaves. */
const PETAL = ['#8e8a98', '#b3aeb6', '#d2cdcc', '#e6e1d9', '#f3efe7', '#fbf8f1'];
/** The garden leaves: the sky plants' olive (below), near-black in the shade, yellow-olive lit tips. */
const LEAF = ['#181603', '#222005', '#343108', '#4b460e', '#6d6317', '#918522', '#b0a12f', '#c4b954'];

/**
 * The sky plants' olive palette: the painting's warm olive-khaki — near-black olive in the shade,
 * yellow-olive lit tufts —, at an albedo hue of ≈ 50° (the sky level's tone curve and grade turn
 * dark olives ≈ 5–9° toward red: copied raw, the painting's 42° reads brown here). The sky
 * cypress's are dark in the body and bright at the sunlit tufts (the painting's cypresses are half
 * below L 50, a seventh above L 120, its lit flank a mass of bright tufts): its darkest steps a
 * neutral olive-black (red no higher than green: the grade's contrast and saturation redden the
 * near-blacks), its tufts a warm yellow-olive (`#a88f46` … `#dcc26a`), a pale gold glint — the
 * half-lit body and the tufts with a little blue kept (the grade's saturation turns them orange
 * otherwise, away from the painting's olive-gold); its shell, the core seen between the cards,
 * darker still. The lawns' index-aligned with the built-in dark grass's (genGrass's `ramp`): a deep,
 * saturated olive, the painting's shrubs and mossy island tops rather than a dry khaki.
 */
const CYPRESS_SHELL = ['#0b0c02', '#131404', '#1f1e07', '#362e0a', '#4a4212', '#6e6220', '#9a8a30', '#c4b25a'];
const CYPRESS_CARD = ['#0e1002', '#181a05', '#25250a', '#3b3311', '#5b4f22', '#a88f46', '#dcc26a', '#f0e0a4'];
const LAWN = ['#25210e', '#342e13', '#443b1a', '#5d5223', '#8c7a35', '#af9a4c'];
/** The floating islets' meadow: the lawn's olive a little lighter and warmer (the painting's sunlit island tops). */
const MEADOW = ['#2c270e', '#3c3515', '#4e451e', '#6e612b', '#9c8840', '#c0aa5a'];

/** Cloud: lavender-blue shade → white, a warm sunlit rim (SKY_CITY.md §2). */
const CLOUD = ['#8f9ecb', '#a3b2da', '#b9c6e6', '#cfd8ef', '#e1e7f6', '#eff2fa', '#f8f9fc', '#fdf3e2'];

/**
 * @param {TextureKit} K
 * @returns {Record<string, TexDef>}
 */
export function skyTextures(K) {
  const { clamp, hash2, field, mixColor, parseColor, blendRamp } = K;

  /** Ramp lookup, clamped. @param {readonly any[]} R @param {number} i */
  const ri = (R, i) => R[i < 0 ? 0 : i >= R.length ? R.length - 1 : i | 0];
  /** A grey emissive-mask texel (v 0–1; the mask is sRGB, so its linear level is ≈ v^2.2). @param {number} v */
  const grey = (v) => { const g = Math.round(clamp(v, 0, 1) * 255); return [g, g, g, 255]; };
  /** A coloured emissive-mask texel: colour `c` scaled by `v`. @param {any} c @param {number} v */
  const shade = (c, v) => {
    const p = parseColor(c);
    const k = clamp(v, 0, 1);
    return [Math.round(p[0] * k), Math.round(p[1] * k), Math.round(p[2] * k), 255];
  };

  /**
   * Widths in [minW, maxW] that sum to `total`.
   * @param {number} total @param {number} minW @param {number} maxW @param {any} rng
   */
  const splitW = (total, minW, maxW, rng) => {
    /** @type {number[]} */
    const out = [];
    let rem = total;
    while (rem > 0) {
      if (rem <= maxW) {
        if (rem < minW && out.length) out[out.length - 1] += rem;
        else out.push(rem);
        break;
      }
      const bw = rng.int(minW, Math.min(maxW, rem - minW));
      out.push(bw);
      rem -= bw;
    }
    return out;
  };

  /**
   * Running-bond courses: rows of `rowH` px split into blocks of `minW`–`maxW` px whose joints stay
   * at least `gap` px from the joints of the course above. → per pixel the block (`id`) and the
   * pixel's place in it (`lu`, `lv`); the blocks.
   * @param {number} w @param {number} h @param {number} rowH @param {number} minW @param {number} maxW
   * @param {any} rng @param {number} [gap]
   */
  const courses = (w, h, rowH, minW, maxW, rng, gap = 3) => {
    const id = new Int32Array(w * h).fill(-1);
    const lu = new Int16Array(w * h);
    const lv = new Int16Array(w * h);
    /** @type {{ x: number, y: number, w: number, h: number, k: number }[]} */
    const blocks = [];
    /** @type {number[]} */
    let prev = [];
    for (let y0 = 0; y0 < h; y0 += rowH) {
      let best = null;
      let bestScore = -1;
      for (let t = 0; t < 24; t++) {
        const ws = splitW(w, minW, maxW, rng);
        const off = rng.int(0, w - 1);
        const js = [];
        let x = off;
        for (const bw of ws) { js.push(mod(x, w)); x += bw; }
        let score = 99;
        for (const p of js) for (const q of prev) { const d = Math.abs(p - q); score = Math.min(score, d, w - d); }
        if (score > bestScore) { bestScore = score; best = { ws, off, js }; }
        if (score >= gap) break;
      }
      let x = best.off;
      for (const bw of best.ws) {
        const b = { x, y: y0, w: bw, h: rowH, k: blocks.length };
        blocks.push(b);
        for (let v = 0; v < rowH && y0 + v < h; v++) {
          for (let u = 0; u < bw; u++) {
            const i = (y0 + v) * w + mod(x + u, w);
            id[i] = b.k;
            lu[i] = u;
            lv[i] = v;
          }
        }
        x += bw;
      }
      prev = best.js;
    }
    return { id, lu, lv, blocks };
  };

  /**
   * A periodic Voronoi of `cols` × `rows` jittered cells over w × h; `sy` < 1 stretches the cells
   * upright. → per pixel the cell (`id`) and the offset from its point (`ox`, `oy`).
   * @param {number} w @param {number} h @param {number} cols @param {number} rows @param {number} seed
   * @param {number} [sy] @param {number} [jitter]
   */
  const cells = (w, h, cols, rows, seed, sy = 1, jitter = 0.8) => {
    /** @type {number[][]} */
    const pts = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        pts.push([((i + 0.5 + (hash2(i, j, seed) - 0.5) * jitter) * w) / cols, ((j + 0.5 + (hash2(i, j, seed + 7) - 0.5) * jitter) * h) / rows]);
      }
    }
    const id = new Int32Array(w * h);
    const ox = new Float32Array(w * h);
    const oy = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let best = 0;
        let bd = Infinity;
        let bx = 0;
        let by = 0;
        for (let k = 0; k < pts.length; k++) {
          for (let wy = -1; wy <= 1; wy++) {
            for (let wx = -1; wx <= 1; wx++) {
              const dx = x + 0.5 - (pts[k][0] + wx * w);
              const dy = (y + 0.5 - (pts[k][1] + wy * h)) * sy;
              const d = dx * dx + dy * dy;
              if (d < bd) { bd = d; best = k; bx = dx; by = dy / sy; }
            }
          }
        }
        const i = y * w + x;
        id[i] = best;
        ox[i] = bx;
        oy[i] = by;
      }
    }
    return { id, ox, oy, count: pts.length };
  };

  // the marble variants a wall's panel picks from; the rock variants a shard picks from
  const MARBLES_SOFT = [MARBLE, blendRamp(MARBLE, MARBLE_WARM, 0.45), blendRamp(MARBLE, MARBLE_COOL, 0.45), blendRamp(MARBLE, MARBLE_WARM, 0.2)];
  const ROCKS = [ROCK, ROCK, blendRamp(ROCK, ROCK_COOL, 0.55), blendRamp(ROCK, ROCK_COOL, 0.3), blendRamp(ROCK, ROCK_WARM, 0.3)];

  /**
   * A smooth vein: a line from (x, y) whose heading drifts slowly (down and across), about `len` px
   * long, tinting toward `c` by up to `t` (fading in and out along its length, broken now and then)
   * while `keep(x, y)` holds.
   * @param {any} s @param {any} rng @param {number} x @param {number} y @param {number} len
   * @param {any} c @param {number} t @param {(x: number, y: number) => boolean} [keep]
   */
  const smoothVein = (s, rng, x, y, len, c, t, keep = () => true) => {
    let a = rng.range(0.4, 0.85);
    if (rng.chance(0.5)) a = Math.PI - a;
    const a0 = a;
    const n = Math.ceil(len / 0.7);
    let last = -1;
    for (let k = 0; k < n; k++) {
      const px = Math.floor(x);
      const py = Math.floor(y);
      const key = s.ix(px, py);
      if (key !== last) {
        if (!keep(px, py)) break;
        if (rng.next() > 0.05) s.tint(px, py, c, t * (0.45 + 0.55 * Math.sin((Math.PI * (k + 0.5)) / n)));
        last = key;
      }
      // a gentle meander that keeps its general heading
      a = clamp(a + rng.range(-0.07, 0.07), a0 - 0.35, a0 + 0.35);
      x += Math.cos(a) * 0.7;
      y += Math.sin(a) * 0.7;
    }
  };

  /**
   * The city's emblem, a compass star in a ring, on a 12 × 12 grid (centred between pixels 5 and 6):
   * the top-left quadrant, mirrored into the other three. N: the long points (two px wide, split into
   * a lit and a shaded half), r: the ring, d: the short diagonal points, C: the heart.
   */
  const STAR_Q = ['.....N', '...rrN', '..r..N', '.r.d.N', '.r..dN', 'NNNNNC'];
  /**
   * Paint the emblem with its top-left at (x0, y0): `put(x, y, tone)` with tone 'L' (lit), 'D'
   * (shaded), 'R' / 'r' (the ring's lit and shaded arcs), 'd1'–'d3' (the diagonals, lit → shaded),
   * 'C' (the heart).
   * @param {(x: number, y: number, tone: string) => void} put @param {number} x0 @param {number} y0
   */
  const compassStar = (put, x0, y0) => {
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 12; x++) {
        const right = x >= 6;
        const low = y >= 6;
        const qx = right ? 11 - x : x;
        const qy = low ? 11 - y : y;
        const ch = STAR_Q[qy][qx];
        if (ch === '.') continue;
        let tone;
        if (ch === 'C') tone = 'C';
        else if (ch === 'r') tone = !right && !low ? 'R' : right && low ? 'r' : 'R2';
        else if (ch === 'd') tone = !right && !low ? 'd1' : right && low ? 'd3' : 'd2';
        else {
          // a long point: vertical ones (qx 5) lit on the left half, horizontal ones (qy 5) on the top
          const vertical = qx === 5 && qy < 5;
          tone = vertical ? (right ? 'D' : 'L') : low ? 'D' : 'L';
        }
        put(x0 + x, y0 + y, tone);
      }
    }
  };

  /** A gold texel along a seam or a line: mostly mid gold, glints now and then. @param {number} x @param {number} y @param {number} seed */
  const seamGold = (x, y, seed) => {
    const q = hash2(x, y, seed);
    return q < 0.06 ? GOLD[8] : q < 0.22 ? GOLD[7] : q > 0.9 ? GOLD[4] : GOLD[6];
  };

  /**
   * A marble tone with soft clouds: half a step darker where `a` < lo, half a step lighter where
   * `a` > hi (a whole step reads as a stain).
   * @param {readonly any[]} R @param {number} k @param {number} a @param {number} lo @param {number} hi
   */
  const clouded = (R, k, a, lo, hi) => (a < lo ? mixColor(ri(R, k), ri(R, k - 1), 0.5) : a > hi ? mixColor(ri(R, k), ri(R, k + 1), 0.5) : ri(R, k));

  // ---------------------------------------------------------------------------------------------
  // Marble
  // ---------------------------------------------------------------------------------------------

  /**
   * Marble panels: polished slabs 2 u tall in two courses per repeat (32 px), 1.4–4 u long (two
   * panels a course, or one where a joint is left out; the courses' joints at least 0.75 u apart),
   * each a soft cloud of its own tone with now and then a faint vein; the joints a fine light line —
   * a half step under the slab, a polished bevel below the bed joint —, never dark grout, so a wall
   * reads as polished marble, not as brick.
   * @type {TexDef['gen']}
   */
  const ashlar = (s, ctx) => {
    const { w, h } = s;
    const { rng, seed } = ctx;
    const L = courses(w, h, 32, 22, 42, rng, 12);
    const A = field(w, h, 4, 4, seed + 1, { oct: 3 });
    const info = L.blocks.map(() => ({ R: rng.pick(MARBLES_SOFT), joint: true }));
    // one course of the two a single long panel: the joint between its two left out, one tone
    const merged = rng.int(0, 1) * 32;
    for (let k = 0; k + 1 < L.blocks.length; k++) {
      const a = L.blocks[k];
      const b = L.blocks[k + 1];
      if (a.y !== merged || b.y !== merged) continue;
      info[a.k].joint = false;
      info[b.k] = { ...info[b.k], R: info[a.k].R };
      break;
    }
    s.each((x, y, i) => {
      const b = L.blocks[L.id[i]];
      const st = info[b.k];
      const u = L.lu[i];
      const v = L.lv[i];
      if (v === b.h - 1) { s.set(x, y, mixColor(ri(st.R, 7), ri(MARBLE, 5), 0.55)); s.hf[i] = 0.5; return; } // the bed joint
      if (u === b.w - 1 && st.joint) { s.set(x, y, mixColor(ri(st.R, 7), ri(MARBLE, 5), 0.42)); s.hf[i] = 0.53; return; } // the head joint
      if (v === 0) { s.set(x, y, ri(st.R, 8)); s.hf[i] = 0.62; return; } // the bevel under the joint above
      s.set(x, y, clouded(st.R, 7, A[i], 0.26, 0.82));
      s.hf[i] = 0.6 + (A[i] - 0.5) * 0.04;
    });
    // a faint vein in some panels (never across a joint)
    for (const b of L.blocks) {
      if (!rng.chance(0.45)) continue;
      const st = info[b.k];
      smoothVein(s, rng, b.x + rng.range(3, b.w - 6), b.y + rng.range(2, 12), rng.int(14, 30), ri(st.R, 4), 0.26,
        (x, y) => { const i = s.ix(x, y); return L.id[i] === b.k && L.lv[i] > 0 && L.lv[i] < b.h - 1 && (L.lu[i] < b.w - 1 || !st.joint); });
    }
    return { normal: 0.45 };
  };

  /**
   * Polished marble: soft clouds of three tones, two faint grey veins and a pale gold one wandering
   * across the tile (seamless both ways).
   * @type {TexDef['gen']}
   */
  const polished = (s, ctx) => {
    const { w, h } = s;
    const { rng, seed } = ctx;
    const A = field(w, h, 2, 2, seed + 1, { oct: 3 });
    const B = field(w, h, 8, 8, seed + 2, { oct: 1 });
    s.each((x, y, i) => {
      s.set(x, y, B[i] < 0.02 ? ri(MARBLE, 6) : clouded(MARBLE, 7, A[i], 0.26, 0.8));
      s.hf[i] = 0.5 + (A[i] - 0.5) * 0.08;
    });
    // two faint grey veins and a pale gold one, wandering across the tile (round its edges)
    smoothVein(s, rng, rng.range(0, w), rng.range(0, h), 46, ri(MARBLE, 3), 0.34);
    smoothVein(s, rng, rng.range(0, w), rng.range(0, h), 30, ri(MARBLE, 4), 0.3);
    smoothVein(s, rng, rng.range(0, w), rng.range(0, h), 38, '#cdb682', 0.42);
    return { normal: 0.6 };
  };

  /**
   * The floors' highlight roll-off: the texels brighter than the slab body (Rec. 709 luma over
   * `knee`, sRGB bytes) are drawn toward it so that the brightest — a gold glint, a boss's or a
   * star's heart — ends `drop` (a share of its luma) lower and the marble's lit arrises and cloud
   * tops ≈ 0.9–1.7 % lower, hue and order kept; the body under the knee is untouched. An opened
   * view raises a sky level's day exposure (SkyLook `viewExposure`), and the white floors stay under
   * the clip there.
   * @param {any} s @param {number} [knee] @param {number} [drop]
   */
  const rollOff = (s, knee = 226, drop = 0.03) => {
    const luma = (/** @type {number[]} */ c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    let top = 0;
    s.each((x, y) => { top = Math.max(top, luma(s.get(x, y))); });
    if (top <= knee) return;
    const r = ((1 - drop) * top - knee) / (top - knee);
    s.each((x, y) => {
      const c = s.get(x, y);
      const l = luma(c);
      if (l <= knee) return;
      const k = (knee + (l - knee) * r) / l;
      s.set(x, y, [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k), c[3]]);
    });
  };

  /**
   * A floor's soft clouds: one seamless 64² field (4 u, as the floors' first repeats had) read
   * tiled over a larger texture — its clouds repeat every 4 u under slabs that do not, and a 256²
   * field would cost ten times its paint. → (x, y) ↦ 0 … 1.
   * @param {number} cells @param {number} seed @param {number} oct
   */
  const clouds64 = (cells, seed, oct) => {
    const F = field(64, 64, cells, cells, seed, { oct });
    return (/** @type {number} */ x, /** @type {number} */ y) => F[mod(y, 64) * 64 + mod(x, 64)];
  };

  /** rampAt's colours, per ramp and index (a floor paints a handful of them over 65k texels). @type {WeakMap<object, Map<number, any>>} */
  const rampMemo = new WeakMap();
  /** A ramp read at a fractional index (x.5: halfway between two steps). @param {readonly any[]} R @param {number} k */
  const rampAt = (R, k) => {
    let m = rampMemo.get(R);
    if (!m) rampMemo.set(R, (m = new Map()));
    let c = m.get(k);
    if (c === undefined) {
      const i = Math.floor(k);
      c = k > i ? mixColor(ri(R, i), ri(R, i + 1), k - i) : ri(R, i);
      m.set(k, c);
    }
    return c;
  };
  /**
   * `clouded` at a fractional index: half a step darker where `a` < lo, half a step lighter where `a` > hi.
   * @param {readonly any[]} R @param {number} k @param {number} a @param {number} lo @param {number} hi
   */
  const cloudedAt = (R, k, a, lo, hi) => rampAt(R, a < lo ? k - 0.5 : a > hi ? k + 0.5 : k);

  /**
   * The floors' slab tones (a ramp, its body index, whether it is one of the darker ones): the
   * painting's polished terraces, slab by slab, warm cream to rose — cream (the lit floor's own
   * white), a brighter cream (rolled off to ≈ +4 luma), a warm peach-cream two steps under it, a
   * rose and a warm greige (the rose and the warm ramp, half and half) three and a half and three
   * steps under it: the darker slabs the warm family's too (a grey one reads mauve-grey against the
   * cream under the lavender fill, a checkerboard of two stones). (The sky sheen's reflection
   * dilutes them: on screen a step reads ≈ 4 luma under the play camera, 2.5–3.5 at the vistas.)
   */
  const FLOOR_TONES = {
    bright: { R: FLOOR, k: 8, dark: false },
    cream: { R: FLOOR, k: 7, dark: false },
    warm: { R: FLOOR_WARM, k: 5, dark: false },
    rose: { R: FLOOR_ROSE, k: 3.5, dark: true },
    greige: { R: blendRamp(FLOOR_WARM, FLOOR_ROSE, 0.5), k: 4, dark: true },
  };
  /** @typedef {keyof typeof FLOOR_TONES} FloorTone */
  /** The paving's deck: sixteen slabs' tones, dealt four times over a repeat's 64 slabs. @type {FloorTone[]} */
  const PAVING_DECK = ['bright', 'cream', 'warm', 'rose', 'greige', 'cream', 'bright', 'warm', 'rose', 'cream', 'greige', 'warm', 'cream', 'rose', 'bright', 'greige'];

  /**
   * Deal `deck` (repeated to nx × ny cards) over an nx × ny grid that wraps, in reading order, each
   * slab a seeded pick among the tones its placed neighbours do not hold, weighted by the cards
   * left: no two side by side alike, and no two of the darker tones side by side where any other
   * tone is free, so the dark slabs scatter. (One pass: it never backtracks.)
   * @param {number} nx @param {number} ny @param {readonly FloorTone[]} deck @param {any} rng
   */
  const dealTones = (nx, ny, deck, rng) => {
    const N = nx * ny;
    /** @type {Partial<Record<FloorTone, number>>} */
    const left = {};
    for (let k = 0; k < N; k++) left[deck[k % deck.length]] = (left[deck[k % deck.length]] || 0) + 1;
    const names = /** @type {FloorTone[]} */ (Object.keys(left));
    /** @type {FloorTone[]} */
    const out = new Array(N);
    const dark = (/** @type {FloorTone | undefined} */ n) => n !== undefined && FLOOR_TONES[n].dark;
    for (let i = 0; i < N; i++) {
      const x = i % nx;
      const y = Math.floor(i / nx);
      const nb = [y * nx + ((x + 1) % nx), y * nx + ((x + nx - 1) % nx), ((y + 1) % ny) * nx + x, ((y + ny - 1) % ny) * nx + x].map((j) => out[j]);
      const free = names.filter((n) => !nb.includes(n));
      const scattered = free.filter((n) => !(dark(n) && nb.some(dark)));
      const cand = scattered.length ? scattered : free;
      const total = cand.reduce((t, n) => t + (left[n] || 0), 0);
      let pick = cand[cand.length - 1];
      if (total > 0) {
        let r = rng.next() * total;
        for (const n of cand) if ((r -= left[n] || 0) < 0) { pick = n; break; }
      } else pick = rng.pick(cand);
      out[i] = pick;
      left[pick] = Math.max(0, (left[pick] || 0) - 1);
    }
    return out.map((n) => FLOOR_TONES[n]);
  };

  /** The joint between two slabs: a crisp line of shade (polished slabs butted close, no grout). */
  const JOINT = ri(FLOOR, 3);

  /**
   * Paving: square slabs 2 × 2 u (a repeat of 16 × 16 u holds 64), each of its own tone
   * (`FLOOR_TONES`, dealt from `PAVING_DECK`: no two side by side alike), soft clouds — an eighth of
   * the slab a whole step under its body, a fifth half a step, a fifth half a step over — and two or
   * three veins; crisp darker joints between them (`JOINT`) — each slab's lit upper-left arris
   * inside the joint, its shaded lower-right one before the next —; on every 4 u line a thin gold
   * seam instead of the joint, a gold diamond boss where two seams cross; the highlights rolled off
   * (`rollOff`: the brightest texel 3 % under its painted luma).
   * @type {TexDef['gen']}
   */
  const paving = (s, ctx) => {
    const { w, h } = s;
    const { rng, seed } = ctx;
    const S = 32;
    const GL = 64;
    const nx = w / S;
    const slabs = dealTones(nx, h / S, PAVING_DECK, rng);
    const A = clouds64(4, seed + 1, 3);
    s.each((x, y, i) => {
      const u = x % S;
      const v = y % S;
      if (x % GL === 0 || y % GL === 0) { s.set(x, y, seamGold(x, y, seed)); s.hf[i] = 0.62; return; }
      if (u === 0 || v === 0) { s.set(x, y, JOINT); s.hf[i] = 0.4; return; }
      const sl = slabs[Math.floor(y / S) * nx + Math.floor(x / S)];
      if (u === 1 || v === 1) { s.set(x, y, rampAt(sl.R, sl.k + 1)); s.hf[i] = 0.64; return; } // the lit arris
      if (u === S - 1 || v === S - 1) { s.set(x, y, rampAt(sl.R, sl.k - 1.5)); s.hf[i] = 0.52; return; } // the shaded one
      // the clouds' lows a whole step under the body (an eighth of the slab: the marble's own
      // shading, large patches that never crawl as the camera moves), the rest half steps
      const a = A(x, y);
      s.set(x, y, a < 0.12 ? rampAt(sl.R, sl.k - 1) : cloudedAt(sl.R, sl.k, a, 0.35, 0.8));
      s.hf[i] = 0.6;
    });
    // veins, two or three per slab (clipped to it; toward three steps under the slab, two at least
    // above the ramp's dark end: as faint on a rose slab as on a cream one; one texel wide but long
    // and wandering, so they add no flicker in motion)
    for (let k = 0; k < slabs.length; k++) {
      const x0 = (k % nx) * S;
      const y0 = Math.floor(k / nx) * S;
      const sl = slabs[k];
      for (let n = 0; n < 3; n++) {
        if (n === 2 && rng.chance(0.5)) continue;
        smoothVein(s, rng, x0 + rng.range(4, S - 6), y0 + rng.range(3, 12), rng.range(18, 40), rampAt(sl.R, Math.max(sl.k - 3, 2)), 0.7,
          (x, y) => x > x0 + 1 && x < x0 + S - 1 && y > y0 + 1 && y < y0 + S - 1);
      }
    }
    // the bosses where the gold seams cross
    for (let cy = 0; cy < h; cy += GL) {
      for (let cx = 0; cx < w; cx += GL) {
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const m = Math.abs(dx) + Math.abs(dy);
            if (m > 2) continue;
            s.set(cx + dx, cy + dy, m === 0 ? GOLD[8] : m === 1 ? (dx + dy < 0 ? GOLD[7] : GOLD[6]) : dx + dy < 0 ? GOLD[6] : GOLD[3]);
            s.setH(cx + dx, cy + dy, 0.8 - m * 0.08);
          }
        }
      }
    }
    rollOff(s);
    return { normal: 0.9 };
  };

  /**
   * A small gold star (5 × 5, eight points) centred on pixel (cx, cy).
   * @param {any} s @param {number} cx @param {number} cy
   */
  const star5 = (s, cx, cy) => {
    const put = (dx, dy, c, hh) => { s.set(cx + dx, cy + dy, c); s.setH(cx + dx, cy + dy, hh); };
    put(0, 0, GOLD[8], 0.9);
    for (const [dx, dy] of [[-1, 0], [0, -1]]) put(dx, dy, GOLD[7], 0.82);
    for (const [dx, dy] of [[1, 0], [0, 1]]) put(dx, dy, GOLD[6], 0.78);
    for (const [dx, dy] of [[-2, 0], [0, -2]]) put(dx, dy, GOLD[6], 0.72);
    for (const [dx, dy] of [[2, 0], [0, 2]]) put(dx, dy, GOLD[4], 0.7);
    for (const [dx, dy] of [[-1, -1]]) put(dx, dy, GOLD[6], 0.72);
    for (const [dx, dy] of [[1, -1], [-1, 1]]) put(dx, dy, GOLD[5], 0.7);
    put(1, 1, GOLD[3], 0.66);
  };

  /**
   * The plaza's diamonds' tones: the cream ones' (the light tones and a pale rose: the diamonds are a
   * pattern already) and the pale blue-grey ones', each a little apart.
   */
  const PLAZA_CREAM = [FLOOR_TONES.cream, FLOOR_TONES.warm, { R: FLOOR_ROSE, k: 5.5 }, FLOOR_TONES.cream, FLOOR_TONES.bright];
  const PLAZA_BLUE = [{ R: MARBLE_BLUE, k: 6 }, { R: MARBLE_BLUE, k: 6.5 }, { R: blendRamp(MARBLE_BLUE, FLOOR_COOL, 0.5), k: 6 }];
  /**
   * The plaza's joints: a step lighter than the paving's (`JOINT`) — a diagonal line one texel wide
   * crawls as the camera moves (the darker joint measured +14 % one-frame flicker on the Athenaeum's
   * plaza walk at the play camera, this one +2 %).
   */
  const PLAZA_JOINT = ri(FLOOR, 4);

  /**
   * The plaza: a diamond lattice 2 u across (lines x ± y ≡ 0 mod 32), cream and pale blue-grey
   * diamonds alternating, each of its own tone (the cream ones cream, warm, pale rose or bright, the
   * blue-grey ones a little lighter or greyer: seeded per diamond), fine cool joints (`PLAZA_JOINT`),
   * a lit upper-left arris on each diamond, a small gold star on every crossing; the highlights rolled
   * off like the paving's (`rollOff`).
   * @type {TexDef['gen']}
   */
  const plaza = (s, ctx) => {
    const { w, h } = s;
    const { rng, seed } = ctx;
    const P = 32;
    const n = w / P; // a repeat shifts the diagonals' indices by n (both on x, opposite ways on y)
    const A = clouds64(4, seed + 1, 2);
    s.each((x, y, i) => {
      const p = mod(x + y, P);
      const q = mod(x - y, P);
      if (p === 0 || q === 0) { s.set(x, y, PLAZA_JOINT); s.hf[i] = 0.35; return; }
      const a = Math.floor((x + y) / P);
      const b = Math.floor((x - y + 2 * w) / P);
      const blue = (a + b) & 1;
      // the diamond's own key, the same on both sides of the repeat's wrap
      const a2 = mod(a, 2 * n);
      const t = hash2(a2 % n, mod(b - (a2 >= n ? n : 0), 2 * n), seed + 11);
      const T = blue ? PLAZA_BLUE[Math.floor(t * PLAZA_BLUE.length)] : PLAZA_CREAM[Math.floor(t * PLAZA_CREAM.length)];
      let k = T.k;
      if (p === 1) k += 1; else if (p === P - 1) k -= 1; // the lit upper-left arris, the shaded lower-right one
      s.set(x, y, cloudedAt(T.R, k, A(x, y), 0.06, 0.94));
      s.hf[i] = 0.6 + (p === 1 ? 0.05 : p === P - 1 ? -0.05 : 0);
    });
    // a faint vein through a few diamonds
    for (let m = 0; m < n * n; m++) {
      smoothVein(s, rng, rng.range(0, w), rng.range(0, h), rng.range(10, 18), ri(FLOOR, 4), 0.26,
        (x, y) => mod(x + y, P) > 1 && mod(x - y, P) > 1 && mod(x + y, P) < P - 1 && mod(x - y, P) < P - 1);
    }
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) if (mod(x + y, P) === 0) star5(s, x, y);
    rollOff(s);
    return { normal: 0.8 };
  };

  /** The inlay's panels' tones (a repeat of 8 × 8 u holds four; light ones: the gold frames them). @type {FloorTone[]} */
  const INLAY_DECK = ['cream', 'warm', 'bright', 'warm'];

  /**
   * The inlay: panels of 4 × 4 u (a repeat of 8 × 8 u holds four, each of its own tone, dealt from
   * `INLAY_DECK`) of polished marble framed by a bold gold band on the panel's edges (2 px each side
   * of a seam), a thin gold line inside it, a gold boss at the corners and a gold diamond with an
   * eight-point star in the middle.
   * @type {TexDef['gen']}
   */
  const inlay = (s, ctx) => {
    const { w, h } = s;
    const { rng, seed } = ctx;
    const Pn = 64;
    const nx = w / Pn;
    const tones = dealTones(nx, h / Pn, INLAY_DECK, rng);
    const A = clouds64(2, seed + 1, 3);
    const e = (/** @type {number} */ t) => (t < Pn / 2 ? t : Pn - 1 - t);
    const c = Pn / 2;
    /** the panel a texel is in @param {number} x @param {number} y */
    const panel = (x, y) => Math.floor(mod(y, h) / Pn) * nx + Math.floor(mod(x, w) / Pn);
    s.each((x, y, i) => {
      const lx = x % Pn;
      const ly = y % Pn;
      const ex = e(lx);
      const ey = e(ly);
      const m = Math.min(ex, ey);
      const T = tones[panel(x, y)];
      let col;
      let hh = 0.55;
      if (Math.max(ex, ey) <= 2) {
        // the corner boss (across the panel's corner): bright gold, a white-gold heart, a dark lower-right rim
        const toLowerRight = (lx < c ? ex : -ex) + (ly < c ? ey : -ey);
        col = Math.max(ex, ey) === 0 ? GOLD[8] : Math.max(ex, ey) === 1 ? GOLD[7] : toLowerRight > 0 ? GOLD[3] : GOLD[6];
        hh = 0.85;
      } else if (m === 0) { col = seamGold(x, y, seed); hh = 0.75; } // the bold band (2 + 2 px across a seam)
      else if (m === 1) { col = (ex === 1 ? lx < c : ly < c) ? GOLD[4] : GOLD[5]; hh = 0.7; } // its far side shaded
      else if (m === 2) { col = rampAt(T.R, T.k - 2); hh = 0.45; } // a groove of shade between band and line
      else if (m === 3) { col = ri(GOLD, 6); hh = 0.62; } // the thin inner line
      else {
        col = cloudedAt(T.R, m === 4 ? T.k - 1 : T.k, A(x, y), 0.24, 0.84);
      }
      s.set(x, y, col);
      s.hf[i] = hh;
    });
    // a faint vein or two in each field
    for (let k = 0; k < tones.length; k++) {
      const x0 = (k % nx) * Pn;
      const y0 = Math.floor(k / nx) * Pn;
      for (let n = 0; n < 2; n++) {
        smoothVein(s, rng, x0 + rng.range(10, Pn - 10), y0 + rng.range(8, 20), rng.range(14, 26), rampAt(tones[k].R, tones[k].k - 3), 0.28,
          (x, y) => Math.min(e(mod(x, Pn)), e(mod(y, Pn))) > 5 && panel(x, y) === k);
      }
    }
    // the middles: the city's compass star, inlaid in gold
    const TONE = { L: GOLD[7], D: GOLD[4], R: GOLD[6], R2: GOLD[5], r: GOLD[4], d1: GOLD[7], d2: GOLD[5], d3: GOLD[3], C: GOLD[8] };
    for (let py = 0; py < h; py += Pn) {
      for (let px = 0; px < w; px += Pn) {
        compassStar((x, y, tone) => { s.set(x, y, TONE[/** @type {keyof typeof TONE} */ (tone)]); s.setH(x, y, 0.72); }, px + c - 6, py + c - 6);
      }
    }
    return { normal: 0.9 };
  };

  // ---------------------------------------------------------------------------------------------
  // The islands: rock shards and lips
  // ---------------------------------------------------------------------------------------------

  /** Rows of `sky_rock`'s repeat (4 u): its shards' layout is laid out over them, also for the lip. */
  const ROCK_ROWS = 64;

  /**
   * Rock shards: upright prisms ≈ 0.5 u wide (5–11 px) between jagged near-vertical cracks that
   * wobble round their line (periodic over the repeat, so they never lean away), each prism broken
   * into shards 1–4 u long by short slanting fractures; every shard a lit left face and a shaded
   * right face either side of an arris (the key light at the top-left), a lit edge by the crack on
   * its left, a shaded one by the crack on its right, a lit top under the fracture above it; open
   * cracks dark, closed ones a soft line of shade; a rose-grey taupe ramp with warm darks (deep and
   * pale shards among the mid ones), broad soft patches. No moss: the lip (`sky_lip`) carries it under the grass. The layout comes from the
   * `sky_rock` seed alone, laid out over `ROCK_ROWS` rows, so the lip's rock continues the rock's
   * columns at the same u. Seamless; paints rows 0…h − 1 of the layout.
   * @type {TexDef['gen']}
   */
  const strata = (s, ctx) => {
    const { w, h } = s;
    const H = ROCK_ROWS;
    const seed = ctx.seedOf('sky_rock');
    const rng = new K.RNG(seed);
    const TAU = Math.PI * 2;
    // patches of light and shade across the prisms (the face reads as one rock), a little fine grain
    const P = field(w, H, 2, 4, seed + 5, { oct: 2 });
    const N = field(w, H, 4, 8, seed + 3, { oct: 2 });
    // the columns: each crack wobbles round its line (two periodic sines: never a net lean)
    const cols = [];
    let x0 = rng.int(0, w - 1);
    for (const cw of splitW(w, 6, 12, rng)) {
      const a1 = rng.range(0.4, 1.25);
      cols.push({ x: x0, a1, p1: rng.range(0, TAU), a2: rng.range(0, 1.35 - a1), p2: rng.range(0, TAU), ph: rng.range(0, 1), on: rng.range(0.45, 0.8) });
      x0 += cw;
    }
    const nc = cols.length;
    /** each crack's x on each row, at least 3 px from the one before it */
    const cx = cols.map(() => new Int32Array(H));
    for (let y = 0; y < H; y++) {
      for (let k = 0; k < nc; k++) {
        const c = cols[k];
        cx[k][y] = c.x + Math.round(c.a1 * Math.sin((TAU * y) / H + c.p1) + c.a2 * Math.sin((2 * TAU * y) / H + c.p2));
      }
      for (let k = 1; k < nc; k++) if (cx[k][y] < cx[k - 1][y] + 3) cx[k][y] = cx[k - 1][y] + 3;
    }
    /** is crack k open (dark) on row y: in runs along it */
    const openAt = (k, y) => {
      const c = cols[k];
      return mod(y / H + c.ph + 0.18 * Math.sin((TAU * 3 * y) / H + c.p2), 1) < c.on;
    };
    // the shards of each prism (between crack k and k + 1): slanting fractures across it
    const prisms = cols.map(() => {
      const nb = rng.pick([1, 2, 2, 2, 3]);
      const y0 = rng.range(0, H);
      const breaks = [];
      for (let m = 0; m < nb; m++) {
        breaks.push({ y: mod(y0 + (m * H) / nb + rng.range(-0.18, 0.18) * (H / nb), H), slope: rng.pick([-1, 1]) * rng.range(0.35, 0.9), open: rng.chance(0.6) });
      }
      breaks.sort((a, b) => a.y - b.y);
      // (the shards' tones spread a step wider than they were: the painting's rock has deep and pale shards)
      const shards = breaks.map(() => ({ R: rng.pick(ROCKS), base: rng.pick([6, 4, 6, 7, 5, 7, 5]), af: rng.range(0.38, 0.72), slant: rng.range(-1.5, 1.5) }));
      return { breaks, shards };
    });
    for (let y = 0; y < h; y++) {
      const yy = mod(y, H);
      for (let x = 0; x < w; x++) {
        // the prism: the last crack at or before x (round the tile)
        let k0 = 0;
        let u = Infinity;
        for (let k = 0; k < nc; k++) {
          const d = mod(x - cx[k][yy], w);
          if (d < u) { u = d; k0 = k; }
        }
        const k1 = (k0 + 1) % nc;
        const cw = mod(cx[k1][yy] - cx[k0][yy], w) || w;
        const pr = prisms[k0];
        const i = y * w + x;
        const ni = yy * w + x;
        // the shard: the last break line at or above this row (each line slants across the prism)
        let sb = pr.breaks.length - 1;
        let onBreak = -1;
        let underBreak = false;
        let overBreak = false;
        let bestD = Infinity;
        for (let m = 0; m < pr.breaks.length; m++) {
          const b = pr.breaks[m];
          const yl = Math.round(b.y + b.slope * (u - cw / 2));
          const d = mod(yy - yl, H);
          if (d === 0) onBreak = m;
          if (d < bestD) { bestD = d; sb = m; }
          if (mod(yl - yy, H) === 1) overBreak = true;
        }
        if (bestD === 1) underBreak = true;
        const sh = pr.shards[sb];
        const t = pr.breaks.length ? bestD / (mod(pr.breaks[(sb + 1) % pr.breaks.length].y - pr.breaks[sb].y, H) || H) : yy / H;
        let k = sh.base;
        let hh = 0.7;
        if (u === 0) {
          // the crack: open (dark) in runs, else a soft line of shade
          if (openAt(k0, yy)) { k = hash2(x, yy, seed + 6) < 0.3 ? 1 : 2; hh = 0.08; } else { k = sh.base - 2; hh = 0.36; }
        } else if (onBreak >= 0 && u < cw) {
          if (pr.breaks[onBreak].open) { k = 2; hh = 0.12; } else { k = sh.base - 2; hh = 0.4; }
        } else {
          const ua = sh.af * cw + sh.slant * (t - 0.5);
          if (u > ua + 0.5) { k -= 1; hh = 0.62; } // the face turned from the light
          if (u === 1 && openAt(k0, yy)) { k += 1; hh = 0.8; } // the lit edge by an open crack on the left
          if (underBreak && u < 0.7 * cw) { k += 1; hh = 0.86; } // the lit top under a fracture
          else if (overBreak) { k -= 1; hh = 0.5; } // the shaded end over the next one
          if (P[ni] > 0.8) k += 1; else if (P[ni] < 0.18) k -= 1;
          if (N[ni] > 0.96) k += 1; else if (N[ni] < 0.03) k -= 1;
        }
        s.set(x, y, ri(sh.R, k));
        s.hf[i] = hh + (N[ni] - 0.5) * 0.04;
      }
    }
    return { normal: 1.15 };
  };

  /**
   * The grassy lip (v = 1 at the top): the sky lawns' olive grass (`LAWN`, the lawn tops' own ramp:
   * a lawn's rim continues its top) on rows 0–5 (a ragged lower edge), the shadow it casts, olive
   * moss strands (`LEAF`) hanging over the rock's shards (`sky_rock`'s columns).
   * @type {TexDef['gen']}
   */
  const grassLip = (s, ctx) => {
    const { w, h } = s;
    strata(s, ctx);
    const { rng, seed } = ctx;
    const lip = new Int32Array(w);
    for (let x = 0; x < w; x++) lip[x] = clamp(3 + Math.round((hash2(x >> 2, 1, seed) - 0.5) * 2.4) + (hash2(x, 2, seed) < 0.3 ? 1 : 0), 2, 5);
    // the shadow the grass casts on the rock below it
    for (let x = 0; x < w; x++) {
      for (let d = 1; d <= 3; d++) {
        const y = lip[x] + d;
        if (y < h - 1) { s.tint(x, y, '#141018', d === 1 ? 0.55 : d === 2 ? 0.32 : 0.14); s.setH(x, y, s.H(x, y) * 0.7); }
      }
    }
    // the grass mass: lit top rows, darker toward its edge
    for (let x = 0; x < w; x++) {
      for (let y = 0; y <= lip[x]; y++) {
        let k;
        if (y === 0) k = hash2(x, 3, seed) < 0.35 ? 4 : 3;
        else if (y === lip[x]) k = 1;
        else if (y === lip[x] - 1) k = hash2(x, y, seed) < 0.5 ? 1 : 2;
        else k = hash2(x, y, seed + 5) < 0.3 ? 3 : 2;
        s.set(x, y, LAWN[k]);
        s.setH(x, y, 1 - y * 0.07);
      }
    }
    // moss strands and a few hanging blades
    for (let x = 0; x < w; x++) {
      if (hash2(x, 6, seed) < 0.45) continue;
      const len = 1 + Math.floor(hash2(x, 7, seed) ** 2 * 8);
      for (let d = 1; d <= len; d++) {
        const y = lip[x] + d;
        if (y >= h - 1) break;
        s.set(x, y, ri(LEAF, d === len ? 2 : d === 1 ? 5 : (d & 1) ? 4 : 3));
        s.setH(x, y, 0.75);
      }
    }
    for (let k = 0; k < 4; k++) {
      const x = rng.int(0, w - 1);
      s.set(x, lip[x] + 1, LAWN[2]);
      s.set(x, lip[x] + 2, LAWN[1]);
    }
    return { normal: 2.0 };
  };

  /**
   * The marble lip (v = 1 at the top): a cornice — its lit upper edge, the drip's shadow, dentils every
   * 4 px —, a gold band five texels tall (rows 8–12, the gilding pass's; rows 9–11 before it, under a
   * marble fillet and over a shadow line): its crown bright and raised, the even gold, a dark amber
   * lip — a rounded moulding —, a plain frieze, a joint on the bottom row. Every gold texel the band
   * gained is metal under the sky sheen's hue mask (SKY-31: indices ≤ 7, never the white-gold glint
   * of rows 9 and 10).
   * @type {TexDef['gen']}
   */
  const marbleLip = (s, ctx) => {
    const { w } = s;
    const { seed } = ctx;
    const A = field(w, 16, 4, 2, seed + 1, { oct: 2 });
    s.each((x, y, i) => {
      const n = A[i] > 0.92 ? 1 : A[i] < 0.07 ? -1 : 0;
      let c;
      let hh = 0.6;
      switch (y) {
        case 0: c = ri(MARBLE, 8); hh = 0.95; break; // the cornice's lit edge
        case 1: c = ri(MARBLE, 7 + Math.min(0, n)); hh = 0.9; break;
        case 2: c = ri(MARBLE, 6 + n); hh = 0.85; break;
        case 3: c = ri(MARBLE, 2); hh = 0.3; break; // the shadow under the drip
        case 4: case 5: case 6: { // dentils: 3 px blocks, 1 px gaps
          const d = mod(x, 4);
          if (d === 3) { c = ri(MARBLE, y === 4 ? 2 : 3); hh = 0.35; } else {
            c = ri(MARBLE, (y === 4 ? 7 : y === 5 ? 6 : 5) + (d === 0 && y < 6 ? 1 : 0) - (d === 2 && y > 4 ? 1 : 0));
            hh = 0.72;
          }
          break;
        }
        case 7: c = ri(MARBLE, 4); hh = 0.45; break; // their shadow
        case 8: c = ri(GOLD, 7); hh = 0.84; break; // the gold band: its crown
        case 9: c = ri(GOLD, hash2(x, 9, seed) < 0.18 ? 8 : 7); hh = 0.8; break;
        case 10: c = seamGold(x, 10, seed); hh = 0.76; break;
        case 11: c = ri(GOLD, 5); hh = 0.68; break;
        case 12: c = ri(GOLD, 3); hh = 0.62; break; // its lip
        case 15: c = ri(MARBLE, 4); hh = 0.4; break; // the joint
        default: c = ri(MARBLE, 6 + n); hh = 0.6; // the frieze
      }
      s.set(x, y, c);
      s.hf[i] = hh;
    });
    return { normal: 1.2 };
  };

  // ---------------------------------------------------------------------------------------------
  // Gold
  // ---------------------------------------------------------------------------------------------

  /**
   * Gold metal: two 8 px bands per tile, each a polished rim's profile — a bright upper edge (rows
   * 0–1), the light falling off into a dark amber reflection (rows 2–4: the islands' shade a polished
   * band mirrors, the painting's gold rims), the even mid gold of its return (rows 5–6) and a dark
   * lower edge (row 7) —, a soft tone, a few bright specular pixels. Rows 9 (index 7) and 5 (index
   * 5) are read by v at their centres as flat colours (Civic.js `goldSpire`'s ribs, v 0.40625;
   * GoldTrim.js `GOLD_MID_V`, 0.65625: the spires' planes and every gold trim); the height field gives
   * the sky sheen's metal its bright-and-dark sweep.
   * @type {TexDef['gen']}
   */
  const goldMetal = (s, ctx) => {
    const { w, h } = s;
    const { rng, seed } = ctx;
    const A = field(w, h, 2, 2, seed + 1, { oct: 2 });
    // a polished band: a bright upper edge, its light falling off into a dark reflection, the warm return, a dark lower edge
    const BAND = [7, 7, 4, 2, 1, 5, 5, 3];
    s.each((x, y, i) => {
      const r = y & 7;
      let k = BAND[r];
      if (r >= 2 && r <= 6) { if (A[i] > 0.85) k += 1; else if (A[i] < 0.1) k -= 1; }
      if (r === 0 && hash2(x, y, seed) < 0.18) k = 8;
      s.set(x, y, ri(GOLD, k));
      s.hf[i] = [0.75, 0.7, 0.62, 0.55, 0.45, 0.5, 0.48, 0.25][r];
    });
    // a few specular glints on the light rows
    for (let n = 0; n < 4; n++) {
      const x = rng.int(0, w - 1);
      const y = (rng.int(0, 1) * 8) + rng.int(1, 2);
      s.set(x, y, GOLD[8]);
      s.set(x - 1, y, GOLD[7]);
      s.set(x + 1, y, GOLD[7]);
    }
    return { normal: 1.0 };
  };

  /** Rune glyphs (3 × 6) for the glowing gold's band. */
  const GLYPHS = [
    ['.X.', 'XXX', '.X.', '.X.', 'X.X', '.X.'],
    ['X..', 'XX.', 'X.X', 'X..', 'XX.', 'X..'],
    ['XXX', 'X.X', '.X.', '.X.', 'X.X', 'XXX'],
    ['..X', '.XX', 'X.X', '..X', '.XX', '..X'],
    ['X.X', '.X.', 'X.X', '.X.', '.X.', '.X.'],
    ['.X.', 'X.X', '.X.', 'XXX', '.X.', '.X.'],
  ];

  /**
   * Glowing gold: deep gold with bright rim lines (rows 0 and 15) and a band of rune glyphs (rows
   * 5–10) that glow brightest; the mask grey (the material gives the gold).
   * @type {TexDef['gen']}
   */
  const goldGlow = (s, ctx) => {
    const { w, h } = s;
    const { seed } = ctx;
    const E = s.emissive();
    s.each((x, y, i) => {
      let k;
      let e;
      let hh = 0.6;
      if (y === 0 || y === h - 1) { k = 7; e = 1; hh = 0.85; } // the rims
      else if (y === 1 || y === h - 2) { k = 3; e = 0.55; hh = 0.45; }
      else if (y === 2 || y === h - 3) { k = 6; e = 0.85; hh = 0.7; }
      else { k = 4 + (hash2(x, y, seed) < 0.12 ? 1 : 0); e = 0.7; }
      s.set(x, y, ri(GOLD_DEEP, k));
      E.set(x, y, grey(e));
      s.hf[i] = hh;
    });
    for (let g = 0; g < w / 4; g++) {
      const glyph = GLYPHS[Math.floor(hash2(g, 1, seed) * GLYPHS.length)];
      for (let v = 0; v < 6; v++) {
        for (let u = 0; u < 3; u++) {
          if (glyph[v][u] !== 'X') continue;
          const x = g * 4 + u;
          const y = 5 + v;
          s.set(x, y, ri(GOLD_DEEP, 8));
          E.set(x, y, grey(1));
          s.setH(x, y, 0.85);
        }
      }
    }
    return { normal: 1.0 };
  };

  // ---------------------------------------------------------------------------------------------
  // Glass and windows
  // ---------------------------------------------------------------------------------------------

  /**
   * The stained-glass lancet (16 × 32, fit UV): a pointed opening (two arcs of radius 9.2 from
   * springing points 6 px either side of the middle, springing row 10) of sky-blue panes lit from
   * behind: the light `k` falls off from the middle toward the sides, the head and the sill (outer ≈
   * (118, 157, 190), core ≈ (154, 184, 206)), with a light streak down the middle; diamond quarries
   * (one ramp step lighter or darker now and then) leaded by light blue cames on lines x − y ≡ 0 and
   * x + y ≡ 3 (mod 6), symmetric about the middle; a few pale violet and gold quarries in the head; a
   * dark outline, a gold rim round the opening, smooth marble beyond, a sill. Emissive mask: the
   * pane's colour × (0.5 + 0.28 k), the cames × 0.5, the outline dark — the glass reads lit from
   * within by day, a luminous sky blue (the painting's (146, 191, 237)), and glows at night.
   * @type {TexDef['gen']}
   */
  const lancet = (s, ctx) => {
    const { w } = s;
    const { seed } = ctx;
    const E = s.emissive();
    const { cx, a, R, ys, yb } = PANE_OPENINGS.sky_glass;
    const open =(/** @type {number} */ x, /** @type {number} */ y) => {
      const px = x + 0.5;
      const py = y + 0.5;
      if (px <= cx - a || px >= cx + a || py >= yb || x < 0 || x >= w) return false;
      if (py >= ys) return true;
      return (px - (cx - a + R)) ** 2 + (py - ys) ** 2 < R * R && (px - (cx + a - R)) ** 2 + (py - ys) ** 2 < R * R;
    };
    s.each((x, y, i) => {
      if (open(x, y)) {
        const edge = !open(x - 1, y) || !open(x + 1, y) || !open(x, y - 1) || !open(x, y + 1);
        if (edge) { s.set(x, y, LEAD[0]); s.hf[i] = 0.55; return; }
        const p = mod(x - y, 6);
        const q = mod(x + y - 3, 6);
        if (p === 0 || q === 0) { s.set(x, y, GLASS_CAME); E.set(x, y, shade(GLASS_CAME, 0.5)); s.hf[i] = 0.5; return; }
        // the quarry (symmetric: the mirror swaps (A, 1 − B))
        const A = Math.floor((x - y) / 6);
        const B = Math.floor((x + y - 3) / 6);
        const qa = Math.min(A, 1 - B);
        const qb = Math.max(A, 1 - B);
        const hq = hash2(qa + 40, qb + 40, seed);
        // the light behind the glass: brightest in the middle, a streak down it
        const dx = Math.abs(x + 0.5 - cx) / (a + 1);
        const dy = Math.abs(y + 0.5 - 16) / 15;
        let k = clamp(1 - 0.8 * dx - 0.4 * dy, 0, 1);
        if (dx < 0.22 && y >= 5 && y <= 26) k = Math.min(1, k + 0.2);
        const step = 2 + Math.round(k * 3) + (k > 0.92 && dx < 0.22 ? 1 : 0) + (hq < 0.14 ? -1 : hq > 0.9 ? 1 : 0);
        let c = ri(GLASS, step);
        // a few pale violet and gold quarries in the head
        if (y < ys + 1) {
          if (qa === qb && hash2(qa, 3, seed) < 0.5) c = mixColor(c, GLASS_AMBER[6], 0.6);
          else if (hq > 0.8) c = mixColor(c, GLASS_VIOLET[7], 0.6);
        }
        s.set(x, y, c);
        s.hf[i] = 0.35;
        E.set(x, y, shade(c, 0.5 + 0.28 * k));
        return;
      }
      // outside: the sill, a gold rim round the opening, the marble beyond
      if (y >= yb) {
        const k = y === yb ? 8 : y === yb + 1 ? 6 : 4;
        s.set(x, y, ri(MARBLE, k - (x === w - 1 ? 1 : 0)));
        s.hf[i] = y === yb ? 0.9 : 0.7;
        return;
      }
      const rim = open(x - 1, y) || open(x + 1, y) || open(x, y + 1) || open(x - 1, y + 1) || open(x + 1, y + 1);
      if (rim) { s.set(x, y, x < cx ? GOLD[7] : GOLD[5]); s.hf[i] = 0.8; return; }
      const k = x === 0 ? 8 : x === w - 1 ? 5 : 7;
      s.set(x, y, ri(MARBLE, k));
      s.hf[i] = 0.7;
    });
    // a white-gold point at the apex
    s.set(7, 1, GOLD[8]);
    s.set(8, 1, GOLD[7]);
    return { normal: 1.2, wrap: false };
  };

  /**
   * A villa's window (16 × 32, fit UV): a round head (radius 6 round (8, 9)), a white marble mullion
   * and transom, warm lamplit panes with sheer curtains at their outer edges and a pale sky glint,
   * a gold rim round the opening, smooth marble beyond, a sill. Grey mask: the panes, brightest low
   * and in the middle.
   * @type {TexDef['gen']}
   */
  const villaWindow = (s, ctx) => {
    const { w } = s;
    const { seed } = ctx;
    const E = s.emissive();
    const { cx, a, ys, yb } = PANE_OPENINGS.sky_window;
    const open =(/** @type {number} */ x, /** @type {number} */ y) => {
      const px = x + 0.5;
      const py = y + 0.5;
      if (px <= cx - a || px >= cx + a || py >= yb || x < 0 || x >= w) return false;
      if (py >= ys) return true;
      return (px - cx) ** 2 + (py - ys) ** 2 < a * a;
    };
    s.each((x, y, i) => {
      if (open(x, y)) {
        const edge = !open(x - 1, y) || !open(x + 1, y) || !open(x, y - 1) || !open(x, y + 1);
        const mullion = x === 7 || x === 8;
        const transom = y === 14;
        if (edge || mullion || transom) {
          // the white frame: lit on its left and top, shaded on its right
          const k = edge ? (x < cx ? 7 : 5) : x === 7 || transom ? 7 : 5;
          s.set(x, y, ri(MARBLE, edge && y > ys && !open(x, y + 1) ? 6 : k));
          s.hf[i] = 0.8;
          return;
        }
        // a pane: warm light, brighter low in the middle; sheer curtains at the outer edges
        const outer = x === 2 || x === 13 || x === 3 || x === 12;
        const d = Math.abs(x + 0.5 - (x < cx ? 5 : 11)) / 3 + Math.abs(y - 20) / 14;
        let k = d < 0.5 ? 6 : d < 0.9 ? 5 : 4;
        if (outer) k = x === 2 || x === 13 ? 7 : 6;
        if (y < ys) k -= 1;
        if (y === 15 || (y === ys - 4 && x > 3 && x < 12)) k -= 1; // the shade under the transom / the head
        let c = ri(LAMPLIT, k);
        // the pale glint of the sky on the glass (two short diagonals)
        const gl = (x + y) % 9;
        if (!outer && y > 15 && y < 24 && (gl === 0) && hash2(x, y, seed) < 0.8) c = mixColor(c, '#dfe9f6', 0.55);
        s.set(x, y, c);
        s.hf[i] = 0.35;
        const e = clamp(1.02 - d * 0.32 - (y < ys ? 0.12 : 0) - (outer ? 0.08 : 0), 0.45, 1);
        E.set(x, y, grey(e));
        return;
      }
      if (y >= yb) {
        const k = y === yb ? 8 : y === yb + 1 ? 6 : y === yb + 2 ? 5 : 4;
        s.set(x, y, ri(MARBLE, k - (x === w - 1 ? 1 : 0)));
        s.hf[i] = y === yb ? 0.9 : 0.7;
        return;
      }
      const rim = open(x - 1, y) || open(x + 1, y) || open(x, y + 1) || open(x - 1, y + 1) || open(x + 1, y + 1);
      if (rim) { s.set(x, y, x < cx ? GOLD[7] : GOLD[5]); s.hf[i] = 0.8; return; }
      s.set(x, y, ri(MARBLE, x === 0 ? 8 : x === w - 1 ? 5 : 7));
      s.hf[i] = 0.7;
    });
    // the keystone: a gold point over the head
    s.set(7, 1, GOLD[8]);
    s.set(8, 1, GOLD[6]);
    return { normal: 1.2, wrap: false };
  };

  /**
   * Crystal: elongated facets (a periodic Voronoi stretched upright), each a flat pale tone with a
   * white upper-left edge and a deep lower-right one, white sparkles where three facets meet; grey
   * mask, the edges brightest.
   * @type {TexDef['gen']}
   */
  const crystal = (s, ctx) => {
    const { w, h } = s;
    const { rng, seed } = ctx;
    const E = s.emissive();
    const F = cells(w, h, 4, 2, seed + 5, 0.38, 0.8);
    const base = Array.from({ length: F.count }, () => rng.pick([4, 5, 5, 6, 3, 5]));
    const glow = Array.from({ length: F.count }, () => rng.range(0.6, 0.85));
    const idAt = (/** @type {number} */ x, /** @type {number} */ y) => F.id[s.ix(x, y)];
    s.each((x, y, i) => {
      const id = F.id[i];
      const ul = idAt(x - 1, y) !== id || idAt(x, y - 1) !== id;
      const lr = idAt(x + 1, y) !== id || idAt(x, y + 1) !== id;
      let k = base[id];
      let e = glow[id];
      let hh = 0.6;
      if (ul && !lr) { k = 8; e = 1; hh = 0.85; } else if (lr) { k = Math.max(1, k - 2); e = 0.38; hh = 0.4; } else {
        const g = F.ox[i] * 0.2 + F.oy[i] * 0.14;
        if (g < -0.55) { k += 1; e += 0.08; } else if (g > 0.6) { k -= 1; e -= 0.08; }
      }
      s.set(x, y, ri(CRYSTAL, k));
      E.set(x, y, grey(e));
      s.hf[i] = hh;
    });
    // sparkles where three facets meet
    let n = 0;
    s.each((x, y) => {
      if (n >= 3) return;
      const ids = new Set([idAt(x, y), idAt(x + 1, y), idAt(x, y + 1), idAt(x + 1, y + 1)]);
      if (ids.size >= 3 && hash2(x, y, seed + 3) < 0.6) {
        s.set(x, y, '#ffffff');
        E.set(x, y, grey(1));
        n++;
      }
    });
    return { normal: 1.4 };
  };

  /**
   * One facet of a floating crystal (16 × 32), mapped once per facet (Magic.js `spindle`: u 0 … 1
   * across the facet, v 0 … 1 along the whole crystal; canvas row 0 is its upper tip): pale,
   * low-contrast blue-white, brightest toward the middle and at mid-length, bluer and a little
   * lavender toward the sides; a white core line down the middle (cols 7–8); a lit bevel on col 0
   * and a deep blue one on col 15, so neighbouring facets meet in a crisp ridge; two long faint
   * cleavage lines; two sparkles on the core. Grey mask (the material gives the hue): the core line
   * 1, the body 0.36–0.6 (low enough that the sun still models the facets), the bevels 0.78 and 0.3.
   * @type {TexDef['gen']}
   */
  const crystalFacet = (s) => {
    const { w, h } = s;
    const E = s.emissive();
    const FACET = ['#8597da', '#94a7e2', '#a5b7ea', '#b6c7f1', '#c8d6f6', '#d9e4fa', '#eaf1fd', '#ffffff'];
    const LAVENDER = '#b4a9ec';
    const cleave = (/** @type {number} */ x, /** @type {number} */ y) => y >= 4 && y <= h - 5 && (x === Math.round(2.6 + y * 0.09) || x === Math.round(12.4 - y * 0.08));
    s.each((x, y, i) => {
      const dc = Math.abs(x + 0.5 - w / 2) / (w / 2);
      const along = Math.sin((Math.PI * (y + 0.5)) / h);
      let k;
      let e;
      let hh = 0.5;
      if (x === 0) { k = 6; e = 0.78; hh = 0.72; } else if (x === w - 1) { k = 0; e = 0.3; hh = 0.3; } else if (x === 7 || x === 8) {
        k = along > 0.3 ? 7 : 6; e = along > 0.3 ? 1 : 0.85; hh = 0.56;
      } else {
        k = Math.round(2.3 + 2.6 * (1 - dc) ** 1.3 + 1.0 * along);
        e = 0.36 + 0.18 * (1 - dc) ** 1.3 + 0.06 * along;
        if (cleave(x, y)) { k += 1; e += 0.06; hh = 0.54; }
      }
      let c = ri(FACET, k);
      if (dc > 0.55 && x !== 0) c = mixColor(c, LAVENDER, 0.22 * (dc - 0.55) / 0.45);
      s.set(x, y, c);
      E.set(x, y, grey(e));
      s.hf[i] = hh;
    });
    // two sparkles on the core
    for (const [x, y] of [[7, 11], [8, 21]]) {
      s.set(x, y, '#ffffff');
      E.set(x, y, grey(1));
    }
    return { normal: 0.6 };
  };

  // ---------------------------------------------------------------------------------------------
  // Roof, banner
  // ---------------------------------------------------------------------------------------------

  /**
   * Fish-scale slates: rows of 8 px (canvas up = toward the ridge), slates 8 px wide with a rounded
   * lower edge, every other row offset 4 px; the gaps between the scallops show the row below in
   * shade; pale blue-grey, lit left sides, white highlights.
   * @type {TexDef['gen']}
   */
  const slates = (s, ctx) => {
    const { seed } = ctx;
    /** inside a slate's scallop? (u 0–7 across, v 0–7 down) @param {number} u @param {number} v */
    const inside = (u, v) => v < 4 || ((u + 0.5 - 4) ** 2) / 16.5 + ((v + 0.5 - 3.6) ** 2) / 19 < 1;
    s.each((x, y, i) => {
      const r = y >> 3;
      const v = y & 7;
      const xs = x + (r & 1) * 4;
      const u = mod(xs, 8);
      const id = Math.floor(xs / 8);
      if (!inside(u, v)) { s.set(x, y, ri(ROOF, v === 7 ? 1 : 2)); s.hf[i] = 0.12; return; }
      const hq = hash2(id, r, seed);
      let k = hq < 0.22 ? 4 : hq > 0.82 ? 6 : 5;
      if (v === 0) k -= 2; else if (v === 1) k -= 1;
      if (u <= 1) k += 1; else if (u >= 6) k -= 1;
      if (!inside(u, v + 1) || v === 7) k += 1; // the scallop's rim catches the light
      s.set(x, y, ri(ROOF, k));
      s.hf[i] = 0.22 + v * 0.09;
    });
    // white highlights on a few slates' upper-left rims
    s.each((x, y) => {
      const r = y >> 3;
      const v = y & 7;
      const u = mod(x + (r & 1) * 4, 8);
      if (u === 1 && v === 2 && hash2(Math.floor((x + (r & 1) * 4) / 8), r, seed + 4) < 0.35) s.set(x, y, ROOF[8]);
    });
    return { normal: 1.6 };
  };

  /**
   * The banner (16 × 32, fit UV): royal-blue cloth with soft vertical folds, a gold hem on rows 0–1,
   * gold side borders with a deep line inside, a gold compass star in a gold ring (eight points, each
   * split into a lit and a shaded half, centred between pixels (8, 14)), a gold band and a fringe on
   * rows 28–31.
   * @type {TexDef['gen']}
   */
  const banner = (s, ctx) => {
    const { w, h } = s;
    const { seed } = ctx;
    const fold = Array.from({ length: w }, (_, x) => Math.sin((x / w) * Math.PI * 2 * 1.5 + hash2(1, 2, seed) * 6) * 0.5 + 0.5);
    s.each((x, y, i) => {
      let c;
      let hh = 0.5 + fold[x] * 0.3;
      const fk = fold[x] > 0.72 ? 1 : fold[x] < 0.25 ? -1 : 0;
      if (y <= 1) { c = ri(GOLD, y === 0 ? 7 : 5); hh = 0.9; } // the hem
      else if (y === 2) c = ri(BANNER, 2);
      else if (y >= h - 4) {
        // a gold band and the fringe below it
        if (y === h - 4) c = ri(BANNER, 2);
        else if (y === h - 3) c = ri(GOLD, x === 0 ? 7 : 6);
        else c = (x & 1) ? ri(BANNER, 1) : ri(GOLD, y === h - 2 ? 6 : 4);
        hh = 0.8;
      } else if (x === 0 || x === w - 1) { c = ri(GOLD, x === 0 ? 7 : 5); hh = 0.85; } // the borders
      else if (x === 1 || x === w - 2) c = ri(BANNER, 2);
      else {
        let k = 5 + fk;
        if (hash2(x, y, seed + 5) < 0.05) k -= 1; // a slub in the weave
        if (y === 3) k -= 1;
        c = ri(BANNER, k);
      }
      s.set(x, y, c);
      s.hf[i] = hh;
    });
    // the compass star (the city's emblem) on a deeper disc, centred between pixels (8, 14)
    for (let y = 8; y < 20; y++) {
      for (let x = 2; x < 14; x++) {
        if (Math.hypot(x + 0.5 - 8, y + 0.5 - 14) < 4.4) s.set(x, y, ri(BANNER, 3 + (x + y < 22 ? 1 : 0)));
      }
    }
    const TONE = { L: GOLD[7], D: GOLD[4], R: GOLD[6], R2: GOLD[5], r: GOLD[4], d1: GOLD[7], d2: GOLD[5], d3: GOLD[3], C: GOLD[8] };
    compassStar((x, y, tone) => { s.set(x, y, TONE[/** @type {keyof typeof TONE} */ (tone)]); s.setH(x, y, 0.95); }, 2, 8);
    return { normal: 1.6, wrap: false };
  };

  // ---------------------------------------------------------------------------------------------
  // The magic circle
  // ---------------------------------------------------------------------------------------------

  /**
   * The magic circle (64², alpha, emissive, fit UV): gold lines on transparent in three bands (see the
   * file's header: the radii), glyphs of seven kinds round the outer band; the mask brightest on the
   * rings and glyphs.
   * @type {TexDef['gen']}
   */
  const runeCircle = (s, ctx) => {
    const { w, h } = s;
    const { seed } = ctx;
    const E = s.emissive();
    s.pc.clear();
    const c = w / 2;
    const TAU = Math.PI * 2;
    const NG = 32;
    const glyphKinds = Array.from({ length: NG }, (_, g) => Math.floor(hash2(g, 5, seed) * 7));
    const ring = (/** @type {number} */ r, /** @type {number} */ R, /** @type {number} */ t = 0.55) => Math.abs(r - R) < t;
    /** a line from (x0, y0) to (x1, y1), within `t` px */
    const seg = (/** @type {number} */ px, /** @type {number} */ py, /** @type {number[]} */ p0, /** @type {number[]} */ p1, t = 0.6) => {
      const vx = p1[0] - p0[0];
      const vy = p1[1] - p0[1];
      const l2 = vx * vx + vy * vy;
      const k = clamp(((px - p0[0]) * vx + (py - p0[1]) * vy) / l2, 0, 1);
      return Math.hypot(px - (p0[0] + vx * k), py - (p0[1] + vy * k)) < t;
    };
    // the eight-point star: two squares inscribed at r 22.4
    const SQ = 22.4;
    /** @type {number[][][]} */
    const edges = [];
    for (const off of [0, Math.PI / 4]) {
      for (let k = 0; k < 4; k++) {
        const a0 = off + (k * Math.PI) / 2;
        const a1 = a0 + Math.PI / 2;
        edges.push([[Math.cos(a0) * SQ, Math.sin(a0) * SQ], [Math.cos(a1) * SQ, Math.sin(a1) * SQ]]);
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - c;
        const dy = y + 0.5 - c;
        const r = Math.hypot(dx, dy);
        const ang = mod(Math.atan2(dy, dx), TAU);
        let k = -1;
        let e = 0;
        // --- the outer band (r 24.6–32) ---
        if (ring(r, 31)) { k = 7; e = 1; } else if (ring(r, 25.6)) { k = 6; e = 0.92; } else if (r > 26.5 && r < 30) {
          // a glyph in each of the 32 sectors (a gap between them)
          const sa = (ang / TAU) * NG;
          const g = Math.floor(sa);
          const t = (sa - g - 0.5) * ((TAU * 28.2) / NG); // px along the arc from the sector's middle
          const rr = r - 28.25; // px from the band's middle (−1.75 … 1.75)
          let on = false;
          switch (glyphKinds[g]) {
            case 0: on = Math.abs(t) < 0.6; break; // a bar across the band
            case 1: on = Math.abs(t) < 0.6 || (Math.abs(rr) < 0.55 && Math.abs(t) < 1.8); break; // a cross
            case 2: on = (Math.abs(t) < 0.6 && rr > -0.3) || (Math.abs(rr + 1.2) < 0.55 && Math.abs(t) < 1.7); break; // a T
            case 3: on = Math.hypot(t, rr - 0.9) < 0.8 || Math.hypot(t, rr + 0.9) < 0.8; break; // two dots
            case 4: on = Math.abs(Math.abs(t) - 1.1) < 0.55 && Math.abs(rr) < 1.4; break; // two bars
            case 5: on = Math.abs(Math.abs(t) + Math.abs(rr) - 1.5) < 0.5; break; // a diamond
            default: on = (Math.abs(t) < 0.6 && rr < 0.4) || Math.hypot(t, rr - 1.1) < 0.75; break; // a bar and a dot
          }
          if (on) { k = 8; e = 1; }
        }
        // --- the middle band (r 12.2–24.4) ---
        else if (r > 12.2 && r < 24.4) {
          if (ring(r, 23.2, 0.75)) { k = 7; e = 1; } else if (ring(r, 15.2)) { k = 6; e = 0.9; } else if (r > 12.7 && r < 14.4) {
            // 24 ticks inside the ring at 15.2
            const sa = (ang / TAU) * 24;
            if (Math.abs(sa - Math.round(sa)) * ((TAU * 13.5) / 24) < 0.55) { k = 6; e = 0.8; }
          } else if (r > 15.8 && r < 22.6) {
            for (const [p0, p1] of edges) if (seg(dx, dy, p0, p1)) { k = 6; e = 0.85; break; }
          }
        }
        // --- the inner band (r < 11.8) ---
        else if (r < 11.8) {
          if (ring(r, 11)) { k = 7; e = 0.95; } else if (ring(r, 6)) { k = 6; e = 0.9; } else if (r > 7.2 && r < 9.8) {
            const sa = (ang / TAU) * 12;
            const t = (sa - Math.round(sa)) * ((TAU * 8.5) / 12);
            if (Math.hypot(t, r - 8.5) < 0.85) { k = 8; e = 1; }
          } else if (r < 5.2) {
            // the centre: a four-point star (2 px arms to 4.6, short diagonals)
            const ax = Math.abs(dx);
            const ay = Math.abs(dy);
            if ((Math.min(ax, ay) < 1 && Math.max(ax, ay) < 4.6) || (Math.abs(ax - ay) < 0.5 && r < 2.4)) { k = r < 1 ? 8 : Math.max(ax, ay) > 3 ? 6 : 7; e = 1; }
          }
        }
        if (k < 0) continue;
        // lit toward the upper-left, a touch deeper toward the lower-right; the albedo a deep gold
        // (sunlit on a floor it must not outshine its own glow, nor wash out against the marble)
        if (dx + dy > 18 && k > 5) k -= 1;
        s.set(x, y, ri(GOLD, k - 2));
        E.set(x, y, grey(e));
        s.setH(x, y, 0.8);
      }
    }
    return { normal: 0.8 };
  };

  // ---------------------------------------------------------------------------------------------
  // Moss, flowers, cloud
  // ---------------------------------------------------------------------------------------------

  /**
   * Hanging moss (16², alpha, v = 1 at the top, tiles along u): a moss mat on rows 0–3, strands of
   * 2–12 px with leaves, a root.
   * @type {TexDef['gen']}
   */
  const moss = (s, ctx) => {
    const { w, h } = s;
    const { rng, seed } = ctx;
    s.pc.clear();
    const mat = new Int32Array(w);
    for (let x = 0; x < w; x++) mat[x] = 1 + Math.round(hash2(x >> 1, 0, seed) * 2) + (hash2(x, 1, seed) < 0.25 ? 1 : 0);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y <= mat[x]; y++) {
        const k = y === 0 ? (hash2(x, 2, seed) < 0.4 ? 7 : 6) : y === mat[x] ? 2 : hash2(x, y, seed + 3) < 0.3 ? 5 : 4;
        s.set(x, y, ri(MOSS, k));
        s.setH(x, y, 0.85 - y * 0.08);
      }
    }
    // a root wandering down (drawn first: strands hang over it)
    {
      let x = rng.int(0, w - 1);
      for (let y = mat[x] + 1; y < h - 1; y++) {
        s.set(x, y, ri(ROOT, (y & 1) ? 2 : 1));
        s.setH(x, y, 0.55);
        if (hash2(x, y, seed + 11) < 0.3) x += hash2(x, y, seed + 12) < 0.5 ? -1 : 1;
      }
    }
    for (let x = 0; x < w; x++) {
      if (hash2(x, 4, seed) < 0.3) continue;
      const len = 2 + Math.floor(hash2(x, 5, seed) ** 1.5 * 11);
      let xx = x;
      for (let d = 1; d <= len; d++) {
        const y = mat[x] + d;
        if (y >= h) break;
        s.set(xx, y, ri(MOSS, d === len ? 2 : (d + x) & 1 ? 4 : 3));
        s.setH(xx, y, 0.65);
        if (hash2(xx, y, seed + 6) < 0.16) s.set(xx + 1, y, ri(MOSS, 6)); // a leaf
        if (hash2(xx, y, seed + 7) < 0.08) xx += hash2(xx, y, seed + 8) < 0.5 ? -1 : 1;
      }
    }
    return { normal: 1.2 };
  };

  /**
   * Flowers (16², alpha): near-white blooms on rows 0–7 (five-petal heads, a cream heart, short stems
   * to row 7), a leafy mass on rows 8–15 (a ragged top, opaque from row 11).
   * @type {TexDef['gen']}
   */
  const flowers = (s, ctx) => {
    const { w, h } = s;
    const { rng, seed } = ctx;
    s.pc.clear();
    // the leaves: a ragged top on rows 11–12 (none above the split at row 11), opaque below,
    // small leaves catching the light
    const top = Array.from({ length: w }, (_, x) => 11 + Math.floor(hash2(x >> 1, 0, seed) * 1.99));
    for (let x = 0; x < w; x++) {
      for (let y = top[x]; y < h; y++) {
        const lo = hash2(x >> 1, y >> 1, seed + 1);
        let k = 4 + (y - top[x] <= 1 ? 1 : 0) + (lo < 0.25 ? -1 : lo > 0.82 ? 1 : 0) - (y >= h - 3 ? 2 : y >= h - 5 ? 1 : 0);
        if ((x * 3 + y * 2) % 7 === 0 && y > top[x]) k -= 1; // the shade between leaves
        s.set(x, y, ri(LEAF, k));
        s.setH(x, y, 0.55 + (y === top[x] ? 0.2 : 0));
      }
      if (hash2(x, 9, seed) < 0.3) s.set(x, top[x], ri(LEAF, 7)); // a leaf tip in the sun
    }
    /** A bloom head (3 × 3, round): soft corners, a cream heart, its lower right in shade. */
    const head = (/** @type {number} */ x, /** @type {number} */ y) => {
      const P = [[PETAL[3], PETAL[4], PETAL[3]], [PETAL[4], '#f7edcb', PETAL[4]], [PETAL[2], PETAL[3], PETAL[1]]];
      for (let dy = 0; dy < 3; dy++) {
        for (let dx = 0; dx < 3; dx++) {
          if ((dx === 0 || dx === 2) && (dy === 0 || dy === 2) && hash2(x + dx, y + dy, seed + 3) < 0.35) continue; // a rounder head
          s.set(x - 1 + dx, y - 1 + dy, P[dy][dx]);
          s.setH(x - 1 + dx, y - 1 + dy, 0.9);
        }
      }
    };
    // the blooms: heads on rows 7–10 (their centres on rows 8–9) over the leaves, a few tall ones on
    // longer stems (rows 4–7); every stem runs down into the leaves
    let x = rng.int(0, 2);
    while (x < w) {
      const tall = rng.chance(0.25);
      const y = tall ? 5 + rng.int(0, 1) : 8 + rng.int(0, 1);
      for (let yy = y + 2; yy <= top[mod(x, w)]; yy++) s.set(x, yy, ri(LEAF, 3));
      if (tall) s.set(x + 1, y + 3, ri(LEAF, 5)); // a leaf on the stem
      head(x, y);
      x += rng.int(3, 4);
    }
    return { normal: 1.4 };
  };

  // ---------------------------------------------------------------------------------------------
  // The sky plants (src/engine/world/sky/Plants.js): the sky cypress, the lawns
  // ---------------------------------------------------------------------------------------------

  /**
   * The sky cypress's foliage shell (32², seamless, alpha at a few gaps; the dark core between the
   * cards): the arid cypress's painter — dense upward flames 6 px wide in staggered rows of 8 px,
   * the shade of the row behind between them — on the darker shell ramp, lit on their upper-right
   * (Aurelis's day sun comes from the front-right).
   * @type {TexDef['gen']}
   */
  const cypressShell = (s, ctx) => {
    const { w, h } = s;
    const { rng, seed } = ctx;
    s.pc.clear();
    const rows = 4;
    const rh = h / rows;
    const fw = 6;
    s.each((x, y, i) => {
      const row = Math.floor(y / rh);
      const shift = (row % 2) * (fw / 2) + Math.round(hash2(row, 7, seed) * 2);
      const u = mod(x + shift, fw);
      const v = (y % rh) / rh; // 0 at a flame's tip row … 1 at its base
      const half = (fw / 2) * (0.35 + 0.65 * v);
      const d = Math.abs(u + 0.5 - fw / 2);
      let k;
      let hh;
      if (d > half) { k = 1; hh = 0.2; } // between two flames: the shade of the row behind
      else {
        const lit = u + 0.5 > fw / 2;
        k = 2 + (lit ? 2 : 0) + (v < 0.3 ? 1 : 0) - (v > 0.85 ? 1 : 0);
        hh = 0.5 + (1 - d / Math.max(0.5, half)) * 0.4;
      }
      const q = hash2(x, y, seed + 2);
      if (q < 0.08) k += 1; else if (q > 0.94) k -= 1;
      s.set(x, y, ri(CYPRESS_SHELL, k));
      s.hf[i] = hh;
    });
    for (let n = 0; n < 6; n++) s.set(rng.int(0, w - 1), rng.int(0, h - 1), null);
    return { normal: 1.8 };
  };

  /**
   * One flame card of the sky cypress (16 × 32, alpha, fit UV; canvas row 0 at its tip): the arid
   * cypress's flame, slimmer (≤ 11 px across: the painting's cypresses are slender) — dense upward
   * tufts in staggered rows of 5 px, widest low down, a pointed tip —, a dark olive body lit down its
   * right side (Aurelis's day sun comes from the front-right), where each tuft catches the light
   * whole — its tip, its two shoulders and its heart bright, the seams between the tufts dark: the
   * painting's lit flank, a mass of yellow-olive tufts (its cypresses a seventh above L 120); on the
   * shaded side the body is near-black and the tips barely lighter. The sunlit side's body a touch
   * lighter (+0.15) and its silhouette's last two texels a step lighter (+0.7), where a one-texel
   * rim two steps up (+1.6) lit the edge before: that thin bright line stepping across the pixels
   * as the cards sway and the camera moves made a fifth of the cypresses' one-frame flicker (the
   * tufts' tips a tenth); the shaded silhouette one texel darker. The cards' normals (Plants.js)
   * light the column's sunlit side on top of it, whatever the hour.
   * @type {TexDef['gen']}
   */
  const cypressCard = (s, ctx) => {
    const { w, h } = s;
    const { rng, seed } = ctx;
    s.pc.clear();
    /** The flame's half width at a row (0 at the tip). @param {number} y */
    const half = (y) => {
      const t = y / (h - 1); // 0 top … 1 bottom
      return 5.2 * Math.pow(Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.5), 0.85) * (t > 0.86 ? 1 - (t - 0.86) * 3.2 : 1);
    };
    const cx = w / 2 + rng.range(-0.4, 0.4);
    for (let y = 0; y < h; y++) {
      const hw = half(y) + (hash2(0, y >> 1, seed) - 0.5) * 1.2;
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - cx;
        if (Math.abs(dx) > hw) continue;
        // tufts: upward chevrons in staggered rows of 5 px
        const row = Math.floor(y / 5);
        const u = mod(x + (row % 2) * 2, 4);
        const v = y % 5;
        const tuftEdge = v === 0 && u !== 1;
        const side = dx / Math.max(1, hw); // −1 the shaded left … 1 the lit right
        const sunny = side > -0.2;
        let k = 2.9 + side * 1.8 - (y / h) * 0.8 + (sunny ? 0.15 : 0);
        if (tuftEdge) k -= 1.4; // the seam between two tufts
        else if (v === 1 && u === 1) k += sunny ? 2.6 : 1; // a tuft's tip, bright in the sun
        else if (sunny && ((v === 1 && u === 2) || (v === 2 && u === 1))) k += 2; // … its sunlit shoulders
        else if (sunny && v === 2 && u === 2) k += 1.6; // … and its heart
        if (dx > 0 && dx > hw - 2) k += 0.7; // the sunlit edge: two texels a step lighter
        else if (dx <= 0 && -dx > hw - 1) k -= 1.2; // the shaded silhouette, one texel darker
        const q = hash2(x, y, seed + 4);
        if (q < 0.1) k += 1; else if (q > 0.92) k -= 1;
        s.set(x, y, ri(CYPRESS_CARD, Math.round(clamp(k, 0, CYPRESS_CARD.length - 1))));
        s.hf[y * w + x] = 0.4 + (1 - Math.abs(dx) / Math.max(1, hw)) * 0.4 + (tuftEdge ? -0.15 : 0);
      }
    }
    return { normal: 1.8 };
  };

  /**
   * A market awning (32 × 32, the stall's UV layout — cloth_stripe's): royal-blue and marble-white
   * stripes 4 px wide with stitched seams, a gold hem across canvas rows 4–5 (the valance, v ≈ 0.85).
   * @type {TexDef['gen']}
   */
  const awning = (s, ctx) => {
    const { seed } = ctx;
    s.each((x, y, i) => {
      if (y === 4 || y === 5) {
        // the hem
        s.set(x, y, ri(GOLD, y === 4 ? 7 : 5));
        s.hf[i] = 0.85;
        return;
      }
      const blue = Math.floor(x / 4) % 2 === 0;
      let k = blue ? 6 : 7;
      if (x % 4 === 3) k -= blue ? 2 : 1; // the stitched seam
      if (hash2(x, y, seed + 9) < 0.06) k -= 1; // a slub in the weave
      s.set(x, y, blue ? ri(BANNER, k) : ri(MARBLE, k));
      s.hf[i] = x % 4 === 3 ? 0.35 : 0.5;
    });
    return { normal: 4 };
  };

  /**
   * A cloud puff (64 × 32, alpha): seven overlapping round puffs over a flat underside at row 28, lit
   * from the upper right in five bands, a warm rim on the sunlit edge, lavender-blue shade below.
   * @type {TexDef['gen']}
   */
  const cloud = (s) => {
    const { w } = s;
    s.pc.clear();
    const puffs = [[32, 17.5, 11.5], [20, 19.5, 8.5], [44.5, 19, 9], [11, 23, 6], [53.5, 22.5, 6.5], [27, 10.5, 7.5], [38.5, 11.5, 7]];
    const base = 28;
    const L = [0.5, -0.62, 0.6];
    const ln = Math.hypot(L[0], L[1], L[2]);
    for (let y = 0; y < base; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        let best = -1;
        let nx = 0;
        let ny = 0;
        for (const [cx, cy, r] of puffs) {
          const ddx = (px - cx) / r;
          const ddy = (py - cy) / r;
          const d = 1 - Math.hypot(ddx, ddy);
          if (d > best) { best = d; nx = ddx; ny = ddy; }
        }
        if (best <= 0) continue;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        let lit = (nx * L[0] + ny * L[1] + nz * L[2]) / ln;
        lit -= clamp((py - (base - 7)) / 7, 0, 1) * 0.55; // the underside in shade
        let k = lit > 0.82 ? 6 : lit > 0.55 ? 5 : lit > 0.3 ? 4 : lit > 0.05 ? 3 : lit > -0.2 ? 2 : 1;
        if (best < 0.09 && lit > 0.5) k = 7; // the sunlit rim
        if (y === base - 1) k = Math.min(k, 1);
        s.set(x, y, ri(CLOUD, k));
        s.setH(x, y, 0.3 + nz * 0.5);
      }
    }
    return { normal: 0.6 };
  };

  return {
    sky_marble: { px: [64, 64], gen: ashlar, normalScale: 0.3 },
    sky_marble_smooth: { px: [32, 32], gen: polished, normalScale: 0.25 },
    sky_paving: { px: [256, 256], gen: paving, normalScale: 0.3 },
    sky_plaza: { px: [128, 128], gen: plaza, normalScale: 0.3 },
    sky_inlay: { px: [128, 128], gen: inlay, normalScale: 0.3 },
    sky_rock: { px: [32, 64], gen: strata, normalScale: 0.6 },
    sky_lip: { px: [32, 16], gen: grassLip, normalScale: 0.6 },
    sky_marble_lip: { px: [32, 16], gen: marbleLip, normalScale: 0.4 },
    sky_gold: { px: [16, 16], gen: goldMetal, normalScale: 0.4 },
    sky_gold_glow: { px: [16, 16], gen: goldGlow, normalScale: 0.35, emissive: true },
    sky_glass: { px: [16, 32], gen: lancet, normalScale: 0.4, emissive: true },
    sky_window: { px: [16, 32], gen: villaWindow, normalScale: 0.4, emissive: true },
    sky_crystal: { px: [16, 16], gen: crystal, normalScale: 0.4, emissive: true },
    sky_crystal_facet: { px: [16, 32], gen: crystalFacet, normalScale: 0.3, emissive: true },
    sky_roof: { px: [32, 32], gen: slates, normalScale: 0.5 },
    sky_cloth: { px: [16, 32], gen: banner, normalScale: 0.45 },
    sky_awning: { px: [32, 32], gen: awning, normalScale: 0.5 },
    sky_rune: { px: [64, 64], gen: runeCircle, normalScale: 0.3, emissive: true, alpha: true },
    sky_moss: { px: [16, 16], gen: moss, normalScale: 0.5, alpha: true, wrap: true },
    sky_flowers: { px: [16, 16], gen: flowers, normalScale: 0.5, alpha: true, wrap: true },
    sky_cloud: { px: [64, 32], gen: cloud, normalScale: 0.3, alpha: true },
    // the sky plants (the arid cypress's normal strengths; the lawns the built-in grass's)
    sky_cypress: { px: [32, 32], gen: cypressShell, normalScale: 0.6, alpha: true, wrap: true },
    sky_cypress_leaves: { px: [16, 32], gen: cypressCard, normalScale: 0.6, alpha: true },
    sky_lawn: { px: [64, 64], gen: (s, c) => K.genGrass(s, c, { ramp: LAWN, warm: 0.1, density: 0.85 }), normalScale: 0.45 },
    sky_lawn_flowers: { px: [64, 64], gen: (s, c) => K.genGrass(s, c, { ramp: LAWN, warm: 0.1, density: 0.72, flowers: 14 }), normalScale: 0.45 },
    sky_meadow: { px: [64, 64], gen: (s, c) => K.genGrass(s, c, { ramp: MEADOW, warm: 0.1, density: 0.8 }), normalScale: 0.45 },
  };
}
