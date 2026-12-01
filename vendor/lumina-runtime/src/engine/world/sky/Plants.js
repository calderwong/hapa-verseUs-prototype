import { clamp, lerp } from '../../utils/math.js';
import { GOLDEN, swayFn } from '../props/Trees.js';
import { registerTops } from '../TileMap.js';
import { registerTopColors } from '../../level/LevelMap.js';
import { registerMapClasses } from '../../ui/art/minimap.js';
import { createPropSprite, registerPropSprites, _spriteKit } from '../../pixel/PropSprites.js';
import { PixelCanvas, mixColor, parseColor } from '../../pixel/PixelCanvas.js';
import { PALETTE } from '../../pixel/Palette.js';
import { SKY_LAWN_TOPS } from '../../pixel/textures/names.js';
import { SKY_TREE_KINDS } from '../SkyKit.js';

/**
 * @import { PropFactory, PropResult } from '../Props.js'
 * @import { MeshBuilder } from '../props/MeshBuilder.js'
 * @import { RNG } from '../../utils/math.js'
 * @import { TreeOptions } from '../props/Trees.js'
 */

/**
 * Plants.js — the sky city's own plants (docs/contracts/SKY_CITY.md §2, §4.1; owner: the plants
 * package): the painting's olive-khaki greenery — near-black olive in the shade, yellow-olive tufts
 * in the sun — never the library's greens (its lime lawns and tufts, the arid kit's bottle-green
 * cypress), and no shared plant asset or shader touched, so every other level keeps its plants.
 *
 *  - the tree kind `skycypress` (`SKY_TREE_KINDS`, Owners.js `OWNED.skycity`): the arid cypress's
 *    form (props/AridTrees.js `buildCypress`: a lathe shell round a short trunk, flame cards climbing
 *    it in a spiral, the same profile and sway), slimmer and pointed — the painting's cypresses: a
 *    narrower core, the cards nearer the axis, a tip card on the axis, radial card normals, so the
 *    sun lights one side — in the sky textures `sky_cypress` / `sky_cypress_leaves`
 *    (pixel/textures/sky.js: a dark olive body, sunlit yellow tufts) — `buildSkyTree`, in the kit's
 *    table (../SkyKitParts.js), so PropFactory.tree reaches it through `needSkyKit`; the same materials' programs as every tree (the wind-swayed bark, the billboard
 *    foliage);
 *  - the sky lawns (`SKY_LAWN_TOPS`: `sky_lawn`, `sky_lawn_flowers`) in the engine's tables: the
 *    TileMap's organic and grass tops (turned per tile like the built-in grass: the same program),
 *    the painted map's flat colours and the minimap's classes;
 *  - the sky ground's sprites (`SKY_SPRITE_KINDS`): the library's tufts, tall grass, bush, fern and
 *    flowers repainted on the olive ramps — each the default sprite painted with its own seed, then
 *    its greens swapped index by index (the base sprites stay pixel-identical) —, which GroundDetail
 *    grows on a sky lawn top (src/game/GroundDetail.js);
 *  - the floating islets' lawn texture and plant tints (`ISLET_LAWN`: `sky_meadow`, `ISLET_TINTS`;
 *    ./FloatingIsles.js).
 *
 * Part of the sky kit's chunk (../SkyKitParts.js, through ./FloatingIsles.js): importing this module
 * registers the lawns, the sprites and the builder — additive, harmless to repeat.
 */

// ---------------------------------------------------------------------------------------------
// The sky cypress (the arid cypress's form, props/AridTrees.js)
// ---------------------------------------------------------------------------------------------

/**
 * The sky cypress's card normals: the column's own radial direction, at full length whatever the
 * card's distance from the axis (`radial`), so the sun lights one side of the column and leaves the
 * other in the shade whatever the hour or the view (the painting's cypresses: a lit flank and a dark
 * one; the texture's tufts, lit down the 10 h sun's side, carry the rest of the contrast over the
 * sky level's bright bounce), a little up (`up`), the height within the column weighed in (`dy`:
 * the low cards face down a little, the high ones up) and a slight tilt down each card (`tilt`: its
 * top a hair more up than its foot). The arid cypress's cards lean up 0.45 and forward 0.25, which
 * lights the whole tree alike; a stronger up or a tilt across the card lights every card's top or
 * one edge, a speckle instead of a lit side.
 */
const CARD_NORMAL = Object.freeze({ radial: 1, up: 0.1, dy: 0.25, tilt: 0.2 });

/**
 * One camera-facing leaf card (props/AridTrees.js `leafCard`): a card `size` = [w, h] units at `P`
 * whose normals point out of the clump volume centred at `C` (radii `R`; `CARD_NORMAL`'s biases),
 * so a crown of cards shades like one soft volume; `occ` darkens it (the interior, the underside);
 * `roll` turns it in its plane by up to that many radians.
 * @param {MeshBuilder} b @param {any} mat @param {number[]} P @param {number[]} C @param {number[]} R
 * @param {number[]} size @param {RNG} rng @param {number[]} tint @param {number} occ @param {number} [roll0]
 */
function leafCard(b, mat, P, C, R, size, rng, tint, occ, roll0 = 0.25) {
  const hw = size[0] / 2;
  const h = size[1] / 2;
  // the radial direction at `radial`'s length (a card on the axis, the tip, keeps its own small one)
  const rx0 = (P[0] - C[0]) / R[0];
  const rz0 = (P[2] - C[2]) / R[2];
  const rl = Math.hypot(rx0, rz0);
  const rk = CARD_NORMAL.radial / Math.max(rl, 0.25);
  const dx0 = rx0 * rk;
  const dy0 = ((P[1] - C[1]) / R[1]) * CARD_NORMAL.dy;
  const dz0 = rz0 * rk;
  b.phase = rng.range(0, 6.283);
  b.center = P;
  const roll = rng.range(-roll0, roll0);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const tv = rng.range(-0.07, 0.07);
  const pts = [];
  const normals = [];
  const colors = [];
  const sz = Math.max(size[0], size[1]);
  for (const [ox, oy] of [[-hw, -h], [hw, -h], [hw, h], [-hw, h]]) {
    const rx = ox * cr - oy * sr;
    const ry = ox * sr + oy * cr;
    pts.push([P[0] + rx, P[1] + ry, P[2]]);
    const nx = dx0;
    const ny = dy0 + (ry / sz) * CARD_NORMAL.tilt + CARD_NORMAL.up;
    const nz = dz0;
    const nl = Math.hypot(nx, ny, nz) || 1;
    normals.push([nx / nl, ny / nl, nz / nl]);
    const v = (oy < 0 ? 0.8 : 1.06) * occ * (1 + tv);
    colors.push([tint[0] * v, tint[1] * v, tint[2] * v]);
  }
  b.quad(mat, pts, [[0, 0], [1, 0], [1, 1], [0, 1]], { normals, colors });
  b.center = [0, 0, 0];
}

/**
 * The sky cypress: tall and slender — an olive flame of a column over a short trunk, pointed at the
 * top: a dark core (a lathe shell of dense foliage, so nothing shows through) wrapped in flame-shaped
 * cards (1 × 2 units: `sky_cypress_leaves`, a slim flame of tufts pointing up) climbing it in a
 * loose spiral, the top ones narrower, the low ones in the column's own shade; the cards' normals
 * radial (`CARD_NORMAL`), so the sun lights one side of the column and leaves the other dark.
 * The arid cypress's form, slimmer (its core 0.07–0.085 H, its cards nearer the axis).
 * @param {PropFactory} f @param {RNG} rng @param {number} H
 * @param {number} x @param {number} y @param {number} z @param {number} yaw
 * @returns {{ group: import('three').Group, trunkR: number }}
 */
function buildSkyCypress(f, rng, H, x, y, z, yaw) {
  const b = f.builder();
  const barkMat = f.windMaterial('bark');
  const shellMat = f.foliageMaterial('sky_cypress');
  const cardMat = f.foliageMaterial('sky_cypress_leaves', { billboard: true });
  const sway = swayFn(H, H * 0.25);
  b.sway = (px, py, pz) => sway(px, py, pz) * 0.55;
  b.lathe(barkMat, [{ y: -0.1, r: 0.2 }, { y: 0.15, r: 0.15 }, { y: 0.9, r: 0.12 }], { segments: 6, colorFn: (i) => (i === 0 ? [0.6, 0.6, 0.6] : [0.85, 0.85, 0.85]) });
  const R = H * rng.range(0.07, 0.085);
  const prof = [[0.45, 0.55], [H * 0.16, 0.92], [H * 0.34, 1], [H * 0.56, 0.86], [H * 0.76, 0.56], [H * 0.9, 0.26], [H * 0.98, 0.03]];
  /** @param {number} yy */
  const radiusAt = (yy) => {
    const pk = clamp(prof.findIndex(([py]) => py >= yy), 1, prof.length - 1);
    const [ya, ka] = prof[pk - 1];
    const [yb, kb] = prof[pk];
    return R * lerp(ka, kb, clamp((yy - ya) / Math.max(1e-3, yb - ya), 0, 1));
  };
  b.phase = rng.range(0, 6.283);
  b.lathe(shellMat, prof.map(([yy, k]) => ({ y: yy, r: R * k * 0.85 })), {
    segments: 8, phase: rng.range(0, Math.PI), uRepeat: 2, normalUp: 0.15,
    colorFn: (i) => { const k = lerp(0.45, 0.75, i / (prof.length - 1)); return [k, k, k]; },
  });
  // the flame cards, in a spiral round the core; overlapping, the column's outline ragged; the
  // upper ones smaller and nearer the axis, so the column narrows into its point
  const n = Math.round(12 + H * 2.6);
  const C = [0, H * 0.45, 0];
  const R3 = [R * 1.3, H * 0.55, R * 1.3];
  const off = rng.range(0, 6.28);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const yy = lerp(0.95, H * 0.8, Math.pow(t, 0.9));
    const r = radiusAt(yy) * rng.range(0.5, 0.8);
    const th = off + i * GOLDEN * 2;
    const k = yy > H * 0.66 ? 0.85 : 1;
    leafCard(b, cardMat, [Math.cos(th) * r, yy, Math.sin(th) * r], C, R3, [k, 2 * k], rng, [1, 1, 1], lerp(0.72, 1.0, t), 0.1);
  }
  // the tip: one card on the axis, standing above the spiral, its flame's point the tree's top
  leafCard(b, cardMat, [0, H - 0.95, 0], C, R3, [0.95, 1.9], rng, [1, 1, 1], 1.02, 0.04);
  const group = f.finish(b, 'tree:skycypress', x, y, z, yaw);
  return { group, trunkR: 0.22 };
}

/**
 * A tree of a sky kind (`SKY_TREE_KINDS`; PropFactory.tree hands them here through the kit's table):
 * its own random stream (`tree:<kind>`, like every kind), the height ± 6 %, a random yaw unless
 * `rotation`; one trunk collider.
 * @param {PropFactory} f
 * @param {number} x @param {number} y ground height @param {number} z
 * @param {TreeOptions} [opts]
 * @returns {PropResult}
 */
export function buildSkyTree(f, x, y, z, opts = {}) {
  const kind = SKY_TREE_KINDS.includes(opts.kind) ? opts.kind : SKY_TREE_KINDS[0];
  const rng = f.rng(`tree:${kind}`, x, z, opts.seed);
  const H = (opts.height ?? 4.5) * rng.range(0.94, 1.06);
  const yaw = opts.rotation ?? rng.range(0, Math.PI * 2);
  const { group, trunkR } = buildSkyCypress(f, rng, H, x, y, z, yaw);
  return f.result(group, { colliders: [{ type: 'circle', x, z, r: trunkR + 0.12 }] });
}

// ---------------------------------------------------------------------------------------------
// The floating islets' plants (./FloatingIsles.js: tints on the sky lawn's texture)
// ---------------------------------------------------------------------------------------------

/**
 * The islets' lawn texture (its top, brim, hanging teeth and every leaf: one material an islet) and
 * the tints of what grows on it (linear multipliers on that texture): bushes and round trees, their
 * shade side and the flower clumps' leaves, the faceted cypresses.
 */
export const ISLET_LAWN = 'sky_meadow';
export const ISLET_TINTS = Object.freeze({
  leaf: [0.7, 0.66, 0.46],
  leafDark: [0.48, 0.45, 0.33],
  cypress: [0.38, 0.35, 0.21],
});

// ---------------------------------------------------------------------------------------------
// The sky ground's sprites (GroundDetail on a sky lawn top): the library's, on olive ramps
// ---------------------------------------------------------------------------------------------

/** The olive ramps that take the place of the library's plant ramps (index by index). */
const SKY_GRASS = ['#2e2d14', '#423e22', '#56512e', '#6e683e', '#968a4c', '#bbae70'];
const SKY_LEAVES = ['#2a2806', '#45400c', '#675e15', '#928622', '#b7a732', '#c4b954'];
const SKY_GREEN = ['#201e06', '#3a360c', '#5a5214', '#857a22', '#ab9c34'];
/** The poppies' coral (the painting's red flowers: hue ≈ 15°, #882c0b … #b45032). */
const SKY_CORAL = ['#2e1008', '#5e220d', '#882c0b', '#b45032', '#d0704a', '#eca27c'];

/**
 * Every colour the swap changes, `rgb` key → the olive replacement: the library's grass, leaves,
 * green and red ramps (PropSprites' PALETTE ramps: blades, leaf clumps, fronds, poppies) and the
 * outlines its painters mix from their darkest tones (the bush's, the fern's, the poppy's).
 */
const SWAP = (() => {
  /** @type {Map<number, readonly number[]>} */
  const map = new Map();
  const key = (/** @type {readonly number[]} */ c) => (c[0] << 16) | (c[1] << 8) | c[2];
  /** @param {readonly string[]} from @param {readonly string[]} to */
  const ramp = (from, to) => from.forEach((c, i) => map.set(key(parseColor(c)), parseColor(to[i])));
  ramp(PALETTE.grass, SKY_GRASS);
  ramp(PALETTE.leaves, SKY_LEAVES);
  ramp(PALETTE.green, SKY_GREEN);
  ramp(PALETTE.red, SKY_CORAL);
  const OUT = _spriteKit.OUT;
  for (const [from, to, t] of /** @type {[string, string, number][]} */ ([[PALETTE.leaves[0], SKY_LEAVES[0], 0.5], [PALETTE.green[0], SKY_GREEN[0], 0.4], [PALETTE.red[0], SKY_CORAL[0], 0.4]])) {
    map.set(key(mixColor(from, OUT, t)), mixColor(to, OUT, t));
  }
  return { map, key };
})();

/**
 * A sky sprite kind: the library's `base` sprite painted with the kind's own seed, its greens (and a
 * poppy's red) swapped for the olive ramps; every other colour (petals, straw, stones) kept.
 * @param {string} kind @param {string} base
 */
const swapped = (kind, base) => (/** @type {number} */ seed) => {
  const src = createPropSprite(base, { seed });
  const pc = PixelCanvas.fromCanvas(src.canvas);
  src.dispose();
  pc.map((x, y, c) => {
    if (!c[3]) return undefined;
    const to = SWAP.map.get(SWAP.key(c));
    return to ? [to[0], to[1], to[2], c[3]] : undefined;
  });
  return _spriteKit.finish(pc, kind);
};

/** The sky ground's sprite kinds, by the library kind each repaints. */
const SKY_SPRITE_BASES = Object.freeze({
  sky_tuft: 'grass_tuft', sky_tall: 'grass_tall',
  sky_flower_red: 'flower_red', sky_flower_yellow: 'flower_yellow', sky_flower_white: 'flower_white', sky_flower_blue: 'flower_blue',
  sky_bush: 'bush', sky_fern: 'fern',
});
export const SKY_SPRITE_KINDS = Object.freeze(Object.keys(SKY_SPRITE_BASES));

const SKY_SPRITES = Object.freeze(Object.fromEntries(Object.entries(SKY_SPRITE_BASES).map(([kind, base]) => [kind, swapped(kind, base)])));

// ---------------------------------------------------------------------------------------------
// Registration (as the kit's chunk runs; additive)
// ---------------------------------------------------------------------------------------------

// the sky lawns: turned per tile and grass-like in the TileMap (the legend may still switch their
// fringes and brims off, as Aurelis's does), their flat colours on the painted map, their minimap
// classes (the dark lawn's, the flowers')
registerTops({ organic: [...SKY_LAWN_TOPS], grass: [...SKY_LAWN_TOPS], priority: { sky_lawn: 3, sky_lawn_flowers: 1 } });
registerTopColors({ sky_lawn: '#6a6438', sky_lawn_flowers: '#77703f' });
registerMapClasses({ sky_lawn: ['G', 't'], sky_lawn_flowers: ['f', 'f'] });
registerPropSprites(SKY_SPRITES);
