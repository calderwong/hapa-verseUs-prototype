/**
 * The battlefield diorama (Master Requirements v3 Chapter 12; Design Companion v1 Chapters 3–6,
 * 15). A presentation adapter: it draws the authoritative state (territories, contact strips,
 * Capitals, the three banks, every member at its slot with its facing, party anchors) and turns
 * picks into territory / member / party ids. It never changes rules state.
 *
 * Coordinates: one rules member width = S world units; world X = x·S, world Z = −y·S (A's home is
 * the near edge in A's home view).
 */
import * as THREE from 'three';
import { shared, collectOwned, release } from './resources.js';
import { Sprite3D } from '../../../vendor/lumina/src/engine/sprite/Sprite3D.js';
import { createCharacterSheet } from '../../../vendor/lumina/src/engine/pixel/CharacterSprites.js';
import { supplyOf, territoryColors } from '../rules/economy.js';
import { surfaceBand } from '../rules/terrain.js';
import { TerrainView, bandY, textLabel, standingOf } from './terrain-view.js';
import { paintGround, PX } from './ground-painter.js';
import { HitFX } from './fx.js';
import { attachGear, placeGear } from './gear.js';
import { FACINGS } from '../rules/geometry.js';
import { friendlyWait } from './explain.js';
import { bodyVisible } from './playback.js';
import { ResourceSites } from './firepit.js';
import { buildBoardFrame } from './boardframe.js';
import { TerritoryDiorama } from './territory-diorama.js';
import { pieceOf, standardSprite, pieceTexture, zoomLevel, STANDARD_PX, STANDARD_OPACITY } from './pieces.js';

export const S = 1.5; // world units per member width
export const COLOR_HEX = {
  red: '#c8473c', green: '#4d9a4a', purple: '#7b4fa8', yellow: '#d9b840', blue: '#3f6fc4', orange: '#d9853b',
  black: '#2a2730', white: '#e9e4d6', rainbow: '#c08fd8',
};
export const OWNER_HEX = { A: '#7FB2E8', B: '#E8857A' }; // with single (A) / double (B) brackets
/** The player's reduced-motion preference (cosmetic motion only; state changes stay visible). */
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const SUIT_GLYPH = { wands: '♣', pentacles: '✪', cups: '♥', swords: '♠', wildcard: '✱' };

/** Sprite specs per role (procedural Luminati pixel characters; the owner color is the tabard). */
/**
 * Hapa party recipes — a provisional sample (addendum 01 §9, review 03 R3-04): the native Luminati
 * procedural painter (CharacterSprites at the vendored pin), no external media. One shared
 * proportion and material language per owner: A slate-blue, B oxblood, both with ivory trim and
 * brass accents (Design Companion's slate / ivory / brass); shields keep the owner value.
 */
const discTex = new Map();
/** The painted owner disc (A solid, B ring), 32×32 brush pixels; shared per owner. */
function ownerDiscTexture(owner) {
  if (discTex.has(owner)) return discTex.get(owner);
  const N = 32, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  const base = new THREE.Color(OWNER_HEX[owner]);
  const ramp = [0.55, 0.78, 1, 1.18].map((k) => base.clone().multiplyScalar(k));
  const ink = new THREE.Color(0x17212d);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - N / 2, dy = y + 0.5 - N / 2, r = Math.hypot(dx, dy) / (N / 2);
    const inner = owner === 'A' ? -1 : 0.52, outer = 0.86, rim = 0.98;
    let c = null, a = 0;
    if (r <= outer && r >= inner) {
      // two broad value planes (upper-left lit, lower-right shaded), stepped, not a smooth gradient
      const lit = -(dx + dy) / N; const step = lit > 0.18 ? 3 : lit > -0.05 ? 2 : lit > -0.28 ? 1 : 0;
      c = ramp[step]; a = 235;
    } else if (r <= rim && r > outer) { c = ink; a = 210; } else if (owner === 'B' && r < inner && r > inner - 0.12) { c = ink; a = 190; } else if (owner === 'B' && r < inner) { c = ink; a = 120; }
    if (!c) continue;
    const o = (y * N + x) * 4;
    d[o] = Math.min(255, c.r * 255); d[o + 1] = Math.min(255, c.g * 255); d[o + 2] = Math.min(255, c.b * 255); d[o + 3] = a;
  }
  g.putImageData(img, 0, 0);
  // one rubbed highlight on the lit shoulder
  g.fillStyle = 'rgba(255,248,232,0.55)'; g.fillRect(owner === 'A' ? 9 : 7, owner === 'A' ? 8 : 9, 5, 1); g.fillRect(owner === 'A' ? 8 : 6, owner === 'A' ? 9 : 10, 2, 1);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  discTex.set(owner, t);
  return t;
}

function spriteSpec(role, mount, owner) {
  const top = owner === 'A' ? '#2f4a6e' : '#7a2e2a';
  const trim = owner === 'A' ? '#e8e2d0' : '#efe3d0';
  const lining = owner === 'A' ? '#1d2f48' : '#4a1a18';
  const base = { outfit: { top, bottom: owner === 'A' ? '#363c4c' : '#3c3236', accent: 'gold', style: 'tabard', shirt: 'metal' }, cape: false, beard: false };
  switch (role) {
    case 'swordsman': return { ...base, preset: 'swordsman', weapon: 'sword', gear: { shield: owner === 'A' ? '#24405f' : '#6a2522', boots: 'black' } };
    case 'pikeman': return { ...base, preset: 'guard', weapon: 'spear', hat: 'helmet' };
    case 'archer': return { ...base, preset: 'hunter', weapon: 'bow', hat: 'hood', hatColor: top, outfit: { ...base.outfit, style: 'tunic', shirt: 'cream' } };
    case 'mage': return { ...base, preset: 'scholar', weapon: 'staff', hat: 'wide', hatColor: lining, outfit: { ...base.outfit, style: 'robe', shirt: 'cream' } };
    case 'priest': return { ...base, preset: 'cleric', weapon: 'holystaff', hat: 'circlet', outfit: { ...base.outfit, style: 'robe', top: trim, shirt: 'cream' } };
    default: {
      const hats = { castle: 'helmet', knight: 'helmet', bishop: 'circlet', queen: 'circlet', king: 'crown', commander: 'crown' };
      const weapon = mount === 'bishop' ? 'holystaff' : mount === 'queen' ? 'staff' : 'sword';
      return { ...base, preset: 'guard', hat: hats[mount] ?? 'helmet', weapon, cape: { color: trim, style: mount === 'commander' ? 'cloak' : 'short', lining } };
    }
  }
}

// Stack the label over the count so nine adjacent opening parties fit at Home zoom.
function supplyToken(have, plan) {
  const count = `${have}${have > 0 && have < 1 ? ' !' : ''}`;
  const header = plan ? `+${plan} PLAN` : 'SUPPLY';
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d');
  g.font = 'bold 21px system-ui, sans-serif';
  const headerWidth = g.measureText(header).width;
  g.font = 'bold 36px system-ui, sans-serif';
  cv.width = Math.ceil(Math.max(headerWidth, g.measureText(count).width)) + 20;
  cv.height = 68;
  g.fillStyle = 'rgba(23,33,45,0.96)';
  g.beginPath();
  g.roundRect(2, 2, cv.width - 4, cv.height - 4, 10);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = plan ? '#8FD3A0' : have ? '#C9A65E' : '#84909B';
  if (plan) g.setLineDash([7, 5]);
  g.stroke();
  g.textAlign = 'center';
  g.font = 'bold 21px system-ui, sans-serif';
  g.fillStyle = plan ? '#A8E8B8' : '#E1D6BF';
  g.fillText(header, cv.width / 2, 24);
  g.font = 'bold 36px system-ui, sans-serif';
  g.fillStyle = '#FFF9EC';
  g.fillText(count, cv.width / 2, 59);

  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true, toneMapped: false }));
  spr.userData.aspect = cv.width / cv.height;
  spr.center.set(0, 0.4); // to the right of the crest, within the same rank
  spr.userData.label = `Supply ${have}${plan ? ` +${plan} planned` : ''}`;
  spr.scale.setScalar(0.001);
  spr.renderOrder = 10;
  return spr;
}

const MOUNT_GLYPH = { castle: '♜', knight: '♞', bishop: '♝', queen: '♛', king: '♚', commander: '♚' };
const crestCache = new Map();
/** A flat round plaque with the Mount's movement glyph (a Commander's carries a brass star). */
function mountCrest(mount, ownerHex, commander) {
  const key = `${mount}:${ownerHex}:${commander}`;
  if (!crestCache.has(key)) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fillStyle = '#F5F0E3'; g.fill();
    g.lineWidth = 9; g.strokeStyle = ownerHex; g.stroke();
    g.lineWidth = 3; g.strokeStyle = '#17212D'; g.beginPath(); g.arc(64, 64, 63, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#17212D'; g.font = '76px "Apple Symbols", "Segoe UI Symbol", "DejaVu Sans", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(MOUNT_GLYPH[mount] ?? '•', 64, 70);
    if (commander) { g.fillStyle = '#C9A65E'; g.font = 'bold 30px sans-serif'; g.fillText('★', 100, 26); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    crestCache.set(key, shared(t));
  }
  // 0.46 S: legible at overview distance (UX-10)
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.46 * S, 24), new THREE.MeshBasicMaterial({ map: crestCache.get(key), transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 3;
  return m;
}

/** Four L-shaped corner brackets lying on the ground (half-size `half`, arm length `arm`). */
function cornerBrackets(half, arm, thick, color, opacity) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const h = new THREE.Mesh(new THREE.PlaneGeometry(arm, thick), mat);
    h.rotation.x = -Math.PI / 2; h.position.set(sx * (half - arm / 2), 0, sz * half);
    const v = new THREE.Mesh(new THREE.PlaneGeometry(thick, arm), mat);
    v.rotation.x = -Math.PI / 2; v.position.set(sx * half, 0, sz * (half - arm / 2));
    g.add(h, v);
  }
  g.renderOrder = 3;
  g.visible = true;
  return g;
}

export class BoardView {
  /** @param {THREE.Scene} scene @param {any} ctx rules context */
  constructor(scene, ctx) {
    this.scene = scene;
    this.ctx = ctx;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.cols = ctx.profile.board.columns;
    this.rows = ctx.profile.board.rows;
    this.w = this.cols * 4; // member widths
    this.h = this.rows * 4;
    this.sheets = new Map();
    this.sprites = new Map();
    this.markers = new Map();
    this.cardTiles = new Map();
    this._buildLights();
    this._buildGround();
    this._buildOverlays();
    this.terrain = new TerrainView(this.root, ctx, (x, y) => this.toWorld(x, y), S);
    this.terrain.onOpenCells = (cells) => this._punchGround(cells);
    this.fx = new HitFX(this.root);
    this.sites = new ResourceSites(this.root, (x, y) => new THREE.Vector3(x * S, 0, -y * S), { w: this.w, h: this.h, S });
    this.frame = buildBoardFrame(this.root, { w: this.w, h: this.h, S });
    this.diorama = new TerritoryDiorama(this.root, ctx, (x, y) => this.toWorld(x, y), { S, bandY });
    this._time = 0;
  }

  /**
   * World anchor of an inspectable subject (addendum 01 §3): a bank Card tile, a party's marker at
   * its height, a member body, or a Fire Pit / Mana basin. Null when it is not on the board.
   */
  anchorOf(subject, state) {
    if (!subject) return null;
    if (subject.kind === 'card') { const t = [...this.cardTiles.values()].find((x) => x.userData.cardId === subject.id); return t ? t.position.clone().setY(0.3) : null; }
    if (subject.kind === 'party') { const mk = this.markers.get(subject.id), p = state?.parties[subject.id]; return mk && p && !p.retired ? mk.position.clone().setY(this.partyY(p) + 1.6 * S) : null; }
    if (subject.kind === 'member') { const sp = this.sprites.get(subject.id); return sp?.visible ? sp.position.clone().setY(sp.position.y + 1.2) : null; }
    if (subject.kind === 'basin' || subject.kind === 'pit') return this.sites.anchor(subject.id, subject.kind);
    if (subject.kind === 'territory') { const [c, r] = subject.id.split(',').map(Number); const p = this.ctx.geo.center(c, r); return this.toWorld(p.x, p.y).setY(0.2); }
    return null;
  }

  /** Repaint the surface and clear the member squares open to the sky. */
  _punchGround(cells) {
    const { g, base, px, py, tex } = this.groundPaint;
    g.putImageData(base, 0, 0);
    for (const { x, y } of cells) g.clearRect(px(x - 0.5), py(y + 0.5), PX, PX);
    tex.needsUpdate = true;
  }

  /** Step the cutaway layer: null (all) → +3 … +1, −1 … −3 → null. */
  stepLayer(dir) {
    const order = [null, 3, 2, 1, -1, -2, -3];
    const i = order.indexOf(this.terrain.cutaway);
    const next = order[(i + dir + order.length) % order.length];
    this.setLayer(next);
    return next;
  }

  setLayer(band) { this.terrain.setCutaway(band, this.ground); this._layerDirty = true; }

  get center() { return new THREE.Vector3((this.w / 2) * S, 0, -(this.h / 2) * S); }
  get size() { return Math.max(this.w, this.h) * S; }
  /**
   * The camera's framing subject: the playable territory plus a one-member-width allowance (edge
   * labels, Capitals, active-column headers) plus both owners' real Card banks (Minor, Major, row
   * Enchantments), Fire Pits and Mana basins: with the hand ribbons gone the banks are the Card
   * surface, so the default view must reach them (addendum 01 §2; review 04, R4-01).
   */
  get subject() { const e = ResourceSites.extents(this.w, this.h); return { x0: e.x0 * S, x1: e.x1 * S, z0: -e.y1 * S, z1: -e.y0 * S }; }
  /**
   * The world height at which a party is drawn: its members' band (a flyer at its flight band, a
   * hilltop party on the hill, a tunnel party below ground). Overlays and focus use it so markers
   * sit with what the player sees.
   */
  partyY(p) { return bandY(p.band ?? 1); }

  /** The world height of a territory's walking surface (a hill top, or the ground); under a cutaway, the shown band's floor. */
  surfaceY(column, row) {
    const layer = this.terrain.cutaway;
    if (layer !== null && layer < 1) return bandY(layer);
    return bandY(surfaceBand(this._state?.terrain ?? { hills: {} }, column, row));
  }

  /** The height an overlay for travel to a territory sits at, for this party's movement mode. */
  travelY(party, column, row) {
    return party.movementMode === 'air' || (party.band ?? 1) < 1 ? this.partyY(party) : bandY(surfaceBand(this._state?.terrain ?? { hills: {} }, column, row));
  }

  /** rules units → world */
  toWorld(x, y) { return new THREE.Vector3((x / this.ctx.U) * S, 0, -(y / this.ctx.U) * S); }
  /** world → member-width board coordinates */
  toBoard(v) { return { x: v.x / S, y: -v.z / S }; }

  _buildLights() {
    // a stable warm key and a cool fill (Design Companion ch.2); the light stays with the world and
    // never follows the music. Dusk island (Assignment 13): a slightly cooler sky and darker bounce,
    // with the key kept strong enough that units, Cards and legal targets read as before
    const hemi = new THREE.HemisphereLight(0xbccbe2, 0x3a3430, 1.02);
    const fill = new THREE.DirectionalLight(0x93afef, 0.72);
    fill.position.set(-this.w * S * 0.6, 30, -this.h * S * 1.2);
    this.root.add(fill);
    const sun = new THREE.DirectionalLight(0xffd6a8, 2.85);
    sun.position.set(this.w * S * 0.2, 60, 30);
    sun.target.position.copy(this.center);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const half = this.size * 0.75;
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 200 });
    sun.shadow.bias = -0.0005;
    this.root.add(hemi, sun, sun.target);
  }

  /** The ground: painted slabs, earth strips, inlays, plaques, Capitals, labels and bank trays. */
  _buildGround() {
    const { ctx } = this;
    const paint = paintGround(ctx, { cols: this.cols, rows: this.rows });
    const { color: cv, emissive, px, py, W, H } = paint;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const glow = new THREE.CanvasTexture(emissive);
    glow.colorSpace = THREE.SRGBColorSpace;
    // open excavations are cut out of the surface so a pit is seen from above (alphaTest)
    const g = cv.getContext('2d');
    this.groundPaint = { g, base: g.getImageData(0, 0, cv.width, cv.height), px, py, tex, px1: PX };
    const geo = new THREE.PlaneGeometry(W * S, H * S);
    const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 0.9 });
    const ground = new THREE.Mesh(geo, mat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((this.w / 2) * S, 0, -(this.h / 2) * S);
    ground.receiveShadow = true;
    ground.name = 'ground';
    this.ground = ground;
    this.root.add(ground);
  }

  _buildOverlays() {
    // active columns: a patterned edge along both sides and a named header at each end (not a wash)
    const stripe = document.createElement('canvas');
    stripe.width = 16; stripe.height = 64;
    const sg = stripe.getContext('2d');
    for (let i = -4; i < 8; i++) { sg.fillStyle = i % 2 ? 'rgba(245,240,227,0.95)' : 'rgba(201,166,94,0.95)'; sg.beginPath(); sg.moveTo(0, i * 16); sg.lineTo(16, i * 16 - 16); sg.lineTo(16, i * 16); sg.lineTo(0, i * 16 + 16); sg.closePath(); sg.fill(); }
    const stripeTex = new THREE.CanvasTexture(stripe);
    stripeTex.wrapS = stripeTex.wrapT = THREE.RepeatWrapping;
    stripeTex.repeat.set(1, this.h / 1.2);
    stripeTex.colorSpace = THREE.SRGBColorSpace;
    this.activeCols = new Map();
    for (let c = 1; c <= this.cols; c++) {
      const grp = new THREE.Group();
      for (const x of [4 * c - 3.72, 4 * c - 0.28]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.22 * S, this.h * S), new THREE.MeshBasicMaterial({ map: stripeTex, transparent: true, depthWrite: false, toneMapped: false }));
        m.rotation.x = -Math.PI / 2;
        m.position.set(x * S, 0.025, -(this.h / 2) * S);
        m.renderOrder = 1;
        grp.add(m);
      }
      for (const y of [-0.05, this.h + 0.05]) {
        const lab = textLabel(`ACTIVE C${c}`, { color: '#F5F0E3', bg: 'rgba(201,166,94,0.92)', size: 0.55 });
        lab.material.color.set(0xffffff);
        lab.position.set((4 * c - 2) * S, 0.7, -y * S);
        grp.add(lab);
      }
      grp.visible = false;
      this.activeCols.set(c, grp);
      this.root.add(grp);
    }
    // legal destination squares (pooled)
    this.destGroup = new THREE.Group();
    this.root.add(this.destGroup);
    this.routeLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xfff2b0 }));
    this.routeLine.renderOrder = 3;
    this.root.add(this.routeLine);
    // a drafted route drawn as a ribbon with corner markers (readable at overview distance)
    this.pathGroup = new THREE.Group();
    this.root.add(this.pathGroup);
    // the selection: the heaviest outline (ivory brackets over a slate keyline, plus a soft footprint)
    this.selectRing = new THREE.Group();
    const keyline = cornerBrackets(2.2 * S, 0.8 * S, 0.26 * S, 0x17212d, 0.9), ivory = cornerBrackets(2.2 * S, 0.8 * S, 0.15 * S, 0xf5f0e3, 0.999);
    // both transparent, drawn keyline first, so the ivory always sits on top of its slate edge
    keyline.traverse((o) => { o.renderOrder = 4; }); ivory.traverse((o) => { o.renderOrder = 5; }); ivory.position.y = 0.006;
    this.selectRing.add(keyline, ivory);
    const foot = new THREE.Mesh(new THREE.PlaneGeometry(4.2 * S, 4.2 * S), new THREE.MeshBasicMaterial({ color: 0xf5f0e3, transparent: true, opacity: 0.07, depthWrite: false, toneMapped: false }));
    foot.rotation.x = -Math.PI / 2; foot.position.y = -0.01; foot.renderOrder = 2;
    this.selectRing.add(foot);
    this.selectRing.visible = false;
    this.root.add(this.selectRing);
    this.hoverRing = cornerBrackets(1.62 * S, 0.45 * S, 0.07 * S, 0xc8d2da, 1);
    this.hoverRing.visible = false;
    this.root.add(this.hoverRing);
  }

  setActiveColumns(cols) { for (const [c, g] of this.activeCols) g.visible = cols.includes(c); }

  _sheet(role, mount, owner) {
    const key = `${role}:${mount}:${owner}`;
    // the pinned engine's combat sheet keeps the plain frames and adds attack/aim/cast/hurt/down (VA-07)
    if (!this.sheets.has(key)) {
      const sheet = createCharacterSheet(spriteSpec(role, mount, owner), { combat: true });
      // a blocked hit (review 18): a short brace on the sheet's own compact 'tuck' pose, one frame per
      // direction, composed from the engine's sheet data (no engine change)
      if (sheet.poses?.tuck != null) for (const [k, a] of Object.entries(sheet.animations)) if (k.startsWith('hurt_')) sheet.animations[`brace_${k.slice(5)}`] = { frames: a.frames.map((f) => ({ col: sheet.poses.tuck, row: f.row })), fps: a.fps, loop: false };
      this.sheets.set(key, sheet);
    }
    return this.sheets.get(key);
  }

  /** Create or update every member sprite and party marker from a state (positions optional override). */
  sync(state, positions = null) {
    this._state = state;
    const seen = new Set();
    this.terrain.sync(state);
    const layer = this.terrain.cutaway;
    for (const m of Object.values(state.members)) {
      const party = state.parties[m.party];
      let spr = this.sprites.get(m.id);
      if (!spr) {
        spr = new Sprite3D(this._sheet(m.archetype, party?.mount ?? state.parties[m.homeParty]?.mount, m.owner), { scale: 0.82, blobSize: [0.9, 0.6] });
        spr.userData = { memberId: m.id };
        spr.play('idle_down');
        this.sprites.set(m.id, spr);
        this.root.add(spr);
        spr.add(this._ownerDisc(m.owner));
        // away markers: a gold diamond for a corner helper, a red triangle for a breach step
        spr.userData.awayCorner = this._awayMark(4, 0xf2c14e);
        spr.userData.awayBreach = this._awayMark(3, 0xff6b5b);
        spr.add(spr.userData.awayCorner, spr.userData.awayBreach);
        // the archetype's held gear (sword in the right hand, shield on the left arm), from catalog data
        spr.userData.gear = attachGear(spr, this.ctx.catalog.archetypes[m.archetype], m.owner);
      }
      spr.userData.awayCorner.visible = m.alive && m.helperAway?.kind === 'corner';
      spr.userData.awayBreach.visible = m.alive && m.helperAway?.kind === 'breach';
      seen.add(m.id);
      // during playback a pose (playback.js) says where the body is, whether it is alive yet and its
      // band at that moment; this is the one place a body's visibility is decided (R2-01)
      const pose = positions?.[m.id];
      const pos = pose ?? [m.x, m.y];
      const w = this.toWorld(pos[0], pos[1]);
      const band = pose ? pose[3] : (m.band ?? 1);
      const hgt = pose ? pose[4] : bandY(band);
      spr.position.set(w.x, hgt + 0.03, w.z);
      const aliveNow = pose ? pose[2] : m.alive;
      // a casualty shows a brief, restrained down pose as aftermath before it leaves the board
      const dying = !aliveNow && pose && spr.userData.dying && spr.userData.dying.until > this._time;
      spr.visible = bodyVisible(aliveNow || dying, band, layer);
      spr.userData.aftermath = !!dying;
      // a flyer keeps a line to the floor below it, so height is never the only cue
      const flying = party?.movementMode === 'air';
      if (flying && !spr.userData.flyLine) {
        const line = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), new THREE.MeshBasicMaterial({ color: 0x9fd8ff }));
        spr.add(line);
        spr.userData.flyLine = line;
      }
      if (spr.userData.flyLine) {
        spr.userData.flyLine.visible = flying;
        spr.userData.flyLine.scale.y = Math.max(0.01, hgt);
        spr.userData.flyLine.position.y = -hgt / 2;
      }
      spr.userData.facing = party?.facing ?? 'N';
      if (spr.userData.gear) {
        const F = FACINGS[spr.userData.facing] ?? FACINGS.N;
        // rules (x, y) → world (x, −z)
        // eligibility comes from the body as now displayed (alive, on a shown layer, visible); a pose
        // only suspends it, so gear returns with the idle body (review 18, R18-10)
        spr.userData.gearEligible = spr.visible;
        placeGear(spr.userData.gear, { x: F.fx, z: -F.fy }, { x: F.rx, z: -F.ry }, spr.visible);
      }
    }
    for (const [id, spr] of this.sprites) if (!seen.has(id)) { spr.visible = false; }
    // party markers
    for (const p of Object.values(state.parties)) {
      let mk = this.markers.get(p.id);
      if (!mk) { mk = this._partyMarker(p); this.markers.set(p.id, mk); this.root.add(mk); }
      const pose = positions?.[`party:${p.id}`];
      const pos = pose ?? [p.x, p.y];
      const w = this.toWorld(pos[0], pos[1]);
      mk.position.set(w.x, (p.movementMode === 'air' ? 0 : pose ? pose[4] : bandY(p.band ?? 1)) + 0.04, w.z);
      mk.visible = p.alive && !p.retired;
      // the chess standard replaces the small plaque (addendum 01 §5): one per party, at its
      // logical center, owner by value/shape; a lost Mount says so instead of implying travel
      if (mk.userData.crest) mk.userData.crest.visible = false;
      const standing = standingOf(state, this.ctx, p);
      const covered = layer === null && standing.kind === 'tunnel';
      const status = p.mountLost ? 'MOUNT LOST' : !covered && friendlyWait(p) ? 'Ⅱ WAIT' : null;
      const key = `${p.owner}:${pieceOf(p)}:${status ?? ''}`;
      if (mk.userData.standardKey !== key) {
        if (mk.userData.standard) { mk.remove(mk.userData.standard); mk.userData.standard.material.dispose(); }
        const sp = standardSprite(p.owner, pieceOf(p), { status });
        sp.position.set(0, 2.1 * S, 0);
        sp.scale.set(0.001, 0.001, 1);
        mk.add(sp);
        mk.userData.standard = sp; mk.userData.standardKey = key;
      }
      mk.userData.standard.visible = mk.visible && (layer === null || (p.band ?? 1) === layer || p.movementMode === 'air');
      // decisive terrain facts in words: hilltop, open pit, roofed tunnel or flying
      const st0 = standing;
      // a hilltop party needs no second sign: the hill's own label carries the height (R6-06)
      const st = st0.kind === 'hilltop' ? { ...st0, label: null } : st0;
      if (mk.userData.standing !== st.label) {
        if (mk.userData.standingLabel) mk.remove(mk.userData.standingLabel);
        mk.userData.standingLabel = null;
        mk.userData.standing = st.label;
        if (st.label) {
          const lab = textLabel(st.label, { color: st.kind === 'tunnel' ? '#c6b2ff' : st.kind === 'pit' ? '#ffb08a' : st.kind === 'flying' ? '#9fd8ff' : '#f0d49a', size: 0.5 });
          lab.position.set(0, 2.2, 1.9 * S);
          mk.add(lab);
          mk.userData.standingLabel = lab;
        }
      }
      const rot = { N: 0, E: -Math.PI / 2, S: Math.PI, W: Math.PI / 2 }[p.facing];
      mk.rotation.y = rot;
      mk.userData.empty.visible = !p.slots['5'] || !state.members[p.slots['5']]?.alive;
    }
  }

  _ownerDisc(owner) {
    // A: a solid disc; B: an open ring with a dark centre — ownership by shape and value as well as hue.
    // Painted in the scene's brush-pixel material language (VA-06 party materials, review 18): an
    // enamel ramp lit from the upper left, an inked rim and one rubbed highlight; one shared texture
    // per owner (nearest filtering), the same footprint and shape as before.
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(0.84 * S, 0.84 * S), new THREE.MeshBasicMaterial({ map: ownerDiscTexture(owner), transparent: true, opacity: 0.92, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.02;
    disc.renderOrder = 2;
    return disc;
  }

  _awayMark(sides, color) {
    const mk = new THREE.Mesh(new THREE.RingGeometry(0.48 * S, 0.58 * S, sides, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }));
    mk.rotation.x = -Math.PI / 2;
    mk.position.y = 0.025;
    mk.renderOrder = 3;
    mk.visible = false;
    return mk;
  }

  _partyMarker(p) {
    const g = new THREE.Group();
    g.userData.partyId = p.id;
    const color = new THREE.Color(OWNER_HEX[p.owner]);
    // ownership: single brackets for A, double brackets for B (shape, not only hue)
    // ownership is a quiet persistent baseline (review UX-10): same shapes, lower weight, so the
    // selection outline stays the strongest mark on the field
    // (the shapes must still read in grayscale: checked with a color-reduced capture, UX-10/UX-14)
    const own = [cornerBrackets(1.72 * S, 0.42 * S, 0.07 * S, color, 0.6)];
    if (p.owner === 'B') own.push(cornerBrackets(1.92 * S, 0.36 * S, 0.06 * S, color, 0.6));
    for (const b of own) { b.userData.framing = 'owner'; g.add(b); }
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(-0.45 * S, 0); arrowShape.lineTo(0.45 * S, 0); arrowShape.lineTo(0, 0.5 * S); arrowShape.closePath();
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), new THREE.MeshBasicMaterial({ color, depthWrite: false, side: THREE.DoubleSide }));
    arrow.rotation.x = -Math.PI / 2;
    arrow.position.set(0, 0.01, -1.95 * S);
    const arrowEdge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.45 * S, 0, 0), new THREE.Vector3(0.45 * S, 0, 0), new THREE.Vector3(0, 0.5 * S, 0)]), new THREE.LineBasicMaterial({ color: 0x0d131b }));
    arrow.add(arrowEdge);
    arrow.userData.framing = 'facing';
    // an empty center (Pawn) reads as a dashed square, never as a missing member
    const empty = new THREE.Mesh(new THREE.RingGeometry(0.3 * S, 0.42 * S, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: 0xe8dcc0, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
    empty.rotation.x = -Math.PI / 2;
    g.add(arrow, empty);
    // the Mount crest: its movement glyph on a round plaque in the strip at the formation's left
    // (clear of the facing arrow, the rear row and the edge labels; Pawns carry none)
    if (p.mount) {
      const crest = mountCrest(p.mount, OWNER_HEX[p.owner], p.commander);
      crest.position.set(-2.02 * S, 0.012, 0);
      g.add(crest);
      g.userData.crest = crest;
    }
    g.userData = { ...g.userData, partyId: p.id, empty };
    g.renderOrder = 2;
    return g;
  }

  /** Billboard + facing each frame. */
  update(dt, camera) {
    this.fx.update(dt);
    this._time += dt;
    this.sites.update(dt, this._time);
    this._sizeStandards(camera);
    const still = reducedMotion();
    if (this.dropRing?.visible) {
      this.dropRing.userData.t += dt;
      const k = still ? 1 : 1 + Math.sin(this.dropRing.userData.t * 7) * 0.05; // a steady frame under reduced motion
      this.dropRing.scale.set(k, 1, k);
    }
    // The Home camera fits both ranks. Labels share a row with their crest.
    const heightPx = this.zoom === 'overview' ? 22 : 26;
    const badgeHeight = 2 * heightPx / (camera.projectionMatrix.elements[5] * (this.viewportH || 720));
    for (const tok of this.supplyTokens?.values() ?? []) {
      tok.userData.pop = still ? 1 : Math.min(1, tok.userData.pop + dt * 2.2);
      const k = 1 + Math.sin(tok.userData.pop * Math.PI) * 0.15;
      tok.scale.set(badgeHeight * tok.userData.aspect * k, badgeHeight * k, 1);
    }
    for (const spr of this.sprites.values()) {
      if (!spr.visible) continue;
      const f = spr.userData.facing;
      const v = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[f] ?? [0, -1];
      spr.faceVector(v[0], v[1]);
      // reduced motion keeps positions informative without a compulsory walk cycle
      // an accepted event's action (attack, aim, cast, hurt, down) holds for its moment on the battle clock
      const act = spr.userData.aftermath ? { kind: 'down' } : spr.userData.act && spr.userData.act.until > this._time ? spr.userData.act : null;
      const want = act ? `${act.kind}_${spr.direction}` : `${spr.userData.walking && !still ? 'walk' : 'idle'}_${spr.direction}`;
      if (spr.animation !== want) spr.play(want, act ? {} : { keepPhase: true });
      // combat frames draw their own weapon: the separately attached gear steps aside meanwhile
      // a brace keeps its shield up; other combat frames draw their own weapon
      if (spr.userData.gear) for (const [name, g] of Object.entries(spr.userData.gear)) g.visible = spr.userData.gearEligible !== false && (!act || (act.kind === 'brace' && name === 'shield'));
      spr.update(dt, camera);
    }
  }

  /** Show an accepted action on one member for a moment of battle time (VA-07). */
  act(memberId, kind, hold = 0.5) {
    const spr = this.sprites.get(memberId);
    if (!spr || !spr.visible) return;
    spr.userData.act = { kind, until: this._time + hold };
  }

  /** Mark a member's death so its body shows the down pose briefly as aftermath. */
  down(memberId, hold = 0.7) {
    const spr = this.sprites.get(memberId);
    if (spr) spr.userData.dying = { until: this._time + hold };
  }

  setWalking(ids) { for (const [id, spr] of this.sprites) spr.userData.walking = ids.has(id); }

  /**
   * Quieter framing at close range (review 06, R6-06): as the inspected territory becomes a place
   * (`k` 0…1, the environment's fade), the selection apron disappears, the selection brackets and
   * the inspected party's ownership brackets recede to one clear legal rim, and facing arrows shrink
   * to a small cue (others' arrows dim). Display only; nothing here is picked or read by rules.
   */
  setCloseFraming(partyId, k) {
    const key = `${partyId}|${k.toFixed(2)}`;
    if (key === this._framingKey) return;
    this._framingKey = key;
    const fade = (obj, f) => obj.traverse((o) => { for (const m of [o.material].flat().filter(Boolean)) { m.userData.baseOpacity ??= m.opacity; m.transparent = true; m.opacity = m.userData.baseOpacity * f; } });
    const [keyline, ivory, foot] = this.selectRing.children;
    fade(keyline, 1 - 0.85 * k); fade(ivory, 1 - 0.7 * k); fade(foot, 1 - k);
    for (const [id, mk] of this.markers) {
      const mine = id === partyId;
      for (const c of mk.children) {
        if (c.userData.framing === 'owner') fade(c, mine ? 1 - 0.75 * k : 1);
        if (c.userData.framing === 'facing') { fade(c, mine ? 1 - 0.35 * k : 1 - 0.55 * k); const sc = mine ? 1 - 0.45 * k : 1; c.scale.set(sc, sc, sc); }
      }
    }
  }

  /** Highlight a selected party, its legal destinations and current route. */
  select(state, party, dests = [], block = null) {
    this.destGroup.clear();
    if (!party) { this.selectRing.visible = false; this.routeLine.visible = false; this.showPath(null); return; }
    this._state = state;
    const w = this.toWorld(party.x, party.y);
    this.selectRing.position.set(w.x, this.partyY(party) + 0.05, w.z);
    this.selectRing.visible = true;
    for (const d of dests) {
      const c = this.ctx.geo.center(d.column, d.row);
      const occupant = Object.values(state.parties).find((q) => q.alive && !q.retired && q.region.column === d.column && q.region.row === d.row);
      const color = occupant ? (occupant.owner === party.owner ? (occupant.mount ? 0x888888 : 0x9fe07a) : 0xff6b5b) : 0x7ad1ff;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.9 * S, 2.9 * S), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      const p = this.toWorld(c.x, c.y);
      m.position.set(p.x, this.travelY(party, d.column, d.row) + 0.03, p.z);
      m.renderOrder = 2;
      this.destGroup.add(m);
      // a destination whose route a friendly body physically blocks now: crossed, not only tinted
      if (d.blocked) for (const r of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.6 * S, 0.22 * S), new THREE.MeshBasicMaterial({ color: 0xe6a05d, transparent: true, opacity: 0.85, depthWrite: false }));
        bar.rotation.set(-Math.PI / 2, 0, r);
        bar.position.set(p.x, m.position.y + 0.01, p.z);
        bar.renderOrder = 3;
        this.destGroup.add(bar);
      }
    }
    this.showRoute(party, party.route.map((n) => [n.x, n.y]));
    // the known obstruction of the party's current travel, at the point of contact
    if (block?.at) this.markBlock(party, block.at, block.label ?? 'BLOCKED');
  }

  /** A small in-world "blocked" cue at a contact point (rules coordinates), with a short label. */
  markBlock(party, at, label) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(20,24,32,0.92)'; g.fillRect(0, 8, 256, 48);
    g.strokeStyle = '#e6a05d'; g.lineWidth = 4; g.strokeRect(2, 10, 252, 44);
    g.fillStyle = '#ffd9a8'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`✕ ${label}`.slice(0, 22), 128, 33);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(3.2 * S, 0.8 * S, 1);
    const w = this.toWorld(at.x, at.y);
    sp.position.set(w.x, this.partyY(party) + 2.4 * S, w.z);
    sp.renderOrder = 9;
    this.destGroup.add(sp);
  }

  showRoute(party, nodes) {
    if (!nodes.length) { this.routeLine.visible = false; return; }
    const U = this.ctx.U, geo = this.ctx.geo;
    const pts = [[party.x, party.y], ...nodes].map(([x, y], i) => {
      const v = this.toWorld(x, y);
      // each point at the surface it crosses (a hill top, the ground) or at a flyer / tunnel band
      const col = Math.floor(x / U / 4) + 1, row = Math.floor(y / U / 4) + 1;
      v.y = (i === 0 ? this.partyY(party) : geo.onBoard(col, row) ? this.travelY(party, col, row) : this.partyY(party)) + 0.12;
      return v;
    });
    this.routeLine.geometry.dispose();
    this.routeLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    this.routeLine.visible = true;
  }

  /**
   * The drafted route as a gold ribbon from the party to its endpoint, a marker on each corner
   * node and a ring on the endpoint (`nodes`: rules coordinates [x, y]). Null clears it.
   */
  showPath(party, nodes = [], arrival = null) {
    for (const c of this.pathGroup.children) { c.geometry.dispose(); c.material.dispose(); }
    this.pathGroup.clear();
    if (!party || !nodes.length) return;
    const mat = () => new THREE.MeshBasicMaterial({ color: 0xffd36e, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false });
    const pts = [[party.x, party.y], ...nodes].map(([x, y]) => this.toWorld(x, y));
    const y = this.partyY(party) + 0.2;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 1e-6) continue;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.42 * S), mat());
      strip.rotation.set(-Math.PI / 2, 0, -Math.atan2(b.z - a.z, b.x - a.x));
      strip.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2);
      strip.renderOrder = 8;
      this.pathGroup.add(strip);
    }
    pts.slice(1).forEach((p, i, all) => {
      const end = i === all.length - 1;
      const m = new THREE.Mesh(end ? new THREE.RingGeometry(0.9 * S, 1.25 * S, 32) : new THREE.CircleGeometry(0.42 * S, 20), mat());
      m.rotation.x = -Math.PI / 2;
      m.position.set(p.x, y + 0.01, p.z);
      m.renderOrder = 9;
      this.pathGroup.add(m);
    });
    // the facing it will arrive with: an arrow from the endpoint (gold when chosen, pale when as-moving)
    if (arrival?.face) {
      const f = { N: [0, 1], E: [1, 0], S: [0, -1], W: [-1, 0] }[arrival.face], end = nodes.at(-1), U = this.ctx.U;
      const a = this.toWorld(end[0], end[1]), b = this.toWorld(end[0] + f[0] * 2.2 * U, end[1] + f[1] * 2.2 * U);
      const ang = Math.atan2(b.z - a.z, b.x - a.x);
      const shape = new THREE.Shape();
      shape.moveTo(0.95 * S, 0); shape.lineTo(-0.15 * S, 0.6 * S); shape.lineTo(-0.15 * S, 0.22 * S); shape.lineTo(-0.9 * S, 0.22 * S); shape.lineTo(-0.9 * S, -0.22 * S); shape.lineTo(-0.15 * S, -0.22 * S); shape.lineTo(-0.15 * S, -0.6 * S); shape.closePath();
      const arrow = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: arrival.chosen ? 0xffb347 : 0xfff2c4, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
      arrow.rotation.set(-Math.PI / 2, 0, -ang);
      arrow.position.set((a.x + b.x) / 2, y + 0.03, (a.z + b.z) / 2);
      arrow.renderOrder = 10;
      this.pathGroup.add(arrow);
    }
  }

  hover(territory) {
    if (!territory) { this.hoverRing.visible = false; return; }
    const c = this.ctx.geo.center(territory.column, territory.row);
    const w = this.toWorld(c.x, c.y);
    this.hoverRing.position.set(w.x, this.surfaceY(territory.column, territory.row) + 0.035, w.z);
    this.hoverRing.visible = true;
  }

  /**
   * Pick what the pointer is over, by visible height (Design Companion "Seeing a six-band volume"):
   *  1. member bodies the player can see — drawn at their band, in the shown layer, and not under a
   *     roof while all layers are shown — nearest the ray wins within a party;
   *  2. otherwise the territory surface under the pointer (a hill top, the ground, or the shown
   *     band's floor in a cutaway) and the parties occupying it in the shown layers.
   * When more than one party qualifies the result is ambiguous: `party` is null and `candidates`
   * lists them for the player to choose. A filtered-out layer never wins. Presentation only: rules
   * collision and legality stay in the rules module.
   * @returns {{ territory: {column:number,row:number}|null, member: any, party: any, point: {x:number,y:number}|null, candidates: Array<{ party: any, member: any, band: number, covered: boolean }>, layer: number|null } | null}
   */
  pick(raycaster, state) {
    this._state = state;
    const U = this.ctx.U, ray = raycaster.ray, layer = this.terrain.cutaway;
    const shown = (band) => layer === null || band === layer;
    const coveredParty = (p) => layer === null && (p.band ?? 1) < 0 && standingOf(state, this.ctx, p).kind === 'tunnel';
    const reach = 0.55 * S, body = new THREE.Vector3();
    // 1. visible bodies
    const byParty = new Map();
    for (const m of Object.values(state.members)) {
      if (!m.alive) continue;
      const spr = this.sprites.get(m.id), p = state.parties[m.party];
      if (!spr || !p || !shown(m.band ?? 1) || coveredParty(p)) continue;
      body.copy(spr.position); body.y += 0.45;
      const d = Math.sqrt(ray.distanceSqToPoint(body));
      if (d > reach) continue;
      const along = body.clone().sub(ray.origin).dot(ray.direction);
      const prev = byParty.get(p.id);
      if (!prev || d < prev.d) byParty.set(p.id, { party: p, member: m, d, along, band: m.band ?? 1, covered: false });
    }
    // the surface under the pointer: hill tops first, then the ground (or the cutaway floor)
    let point = null;
    if (layer !== null && layer < 1) {
      const v = new THREE.Vector3();
      if (ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -bandY(layer)), v)) point = v;
    } else {
      const hit = raycaster.intersectObjects([...this.terrain.hillMeshes, this.ground], false)[0];
      point = hit?.point ?? null;
    }
    const b = point ? this.toBoard(point) : null;
    const column = b ? Math.floor(b.x / 4) + 1 : 0, row = b ? Math.floor(b.y / 4) + 1 : 0;
    const territory = b && this.ctx.geo.onBoard(column, row) ? { column, row } : null;
    let candidates = [...byParty.values()].sort((x, y) => x.along - y.along);
    // 2. no body under the pointer: the occupants of that territory body in the shown layers
    if (!candidates.length && b) {
      for (const p of Object.values(state.parties)) {
        if (!p.alive || p.retired || !shown(p.band ?? 1)) continue;
        if (Math.abs(p.x / U - b.x) >= 1.6 || Math.abs(p.y / U - b.y) >= 1.6) continue;
        let member = null, best = Infinity;
        for (const id of Object.values(p.slots)) {
          const m = id && state.members[id];
          if (!m?.alive) continue;
          const d = Math.max(Math.abs(m.x / U - b.x), Math.abs(m.y / U - b.y));
          if (d < best) { best = d; member = m; }
        }
        candidates.push({ party: p, member, d: best, band: p.band ?? 1, covered: coveredParty(p) });
      }
      candidates.sort((x, y) => (y.band - x.band) || (x.d - y.d));
    }
    candidates = candidates.map(({ party, member, band, covered }) => ({ party, member, band, covered }));
    const one = candidates.length === 1 ? candidates[0] : null;
    return { territory, member: one?.member ?? null, party: one?.party ?? null, point: b, candidates, layer };
  }

  /**
   * Semantic zoom for the chess standards and endpoint ghosts: one level for the board from the
   * projected territory size, with hysteresis; sizes stay constant on screen.
   */
  _sizeStandards(camera = this._camera) {
    if (!camera) return;
    this._camera = camera;
    const H = this.viewportH ?? 720;
    const P11 = camera.projectionMatrix.elements[5];
    const dist = camera.position.distanceTo(this.center);
    const territoryPx = (4 * S * P11 * H) / (2 * Math.max(1e-3, dist));
    this.zoom = zoomLevel(this.zoom ?? 'overview', territoryPx);
    const size = (px) => (px * 2) / (P11 * H);
    for (const mk of this.markers.values()) {
      const sp = mk.userData.standard;
      if (!sp) continue;
      const k = this.emphasis === mk.userData.partyId ? 1.15 : 1;
      const besideSupply = this.supplyTokens?.get(mk.userData.partyId)?.visible;
      sp.center.set(besideSupply ? 1 : 0.5, besideSupply ? 0.3 : 0);
      const px = besideSupply && this.zoom === 'overview' ? Math.min(STANDARD_PX.overview, Math.max(23, territoryPx * 0.48)) : STANDARD_PX[this.zoom];
      const h = size(px * (sp.userData.tall ? 1.17 : 1) * k);
      sp.scale.set(h * sp.userData.aspect, h, 1);
      sp.material.opacity = this.emphasis === mk.userData.partyId ? 1 : STANDARD_OPACITY[this.zoom];
    }
    for (const g of this.intents?.children ?? []) {
      // endpoint markers grow with the territory so their status stays legible up close
      const h = size(Math.max(40, Math.min(96, territoryPx * 0.6))) * (g.userData.emph ? 1.15 : 1);
      g.scale.set(h * g.userData.aspect, h, 1);
      g.material.opacity = g.userData.emph ? 0.95 : g.userData.quiet ? 0.5 : 0.75;
    }
  }

  /**
   * Public destination intent (addendum 01 §6): the party's chess glyph, hollow and dashed, at
   * each endpoint, with its status. Several intents on one territory and band fan out with a count.
   * Not pickable, not an occupant. `emphasis` brightens one party's pair.
   * @param {Array<{ partyId: string, owner: 'A'|'B', piece: string, target: {column:number,row:number}, band: number, status: string, bad?: boolean }>} list
   */
  syncIntents(list, emphasis = null) {
    this.intents ??= new THREE.Group();
    if (!this.intents.parent) this.root.add(this.intents);
    for (const c of this.intents.children) c.material.dispose();
    this.intents.clear();
    this.emphasis = emphasis;
    const groups = new Map();
    for (const it of list) { const k = `${it.target.column},${it.target.row},${it.band}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
    for (const [, items] of groups) {
      items.forEach((it, i) => {
        const tex = pieceTexture(it.owner, it.piece, { ghost: true, status: it.status, bad: it.bad, count: i === 0 ? items.length : 1 });
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false }));
        sp.center.set(0.5, 0);
        sp.renderOrder = 8;
        sp.userData = { aspect: tex.image.width / tex.image.height, partyId: it.partyId, emph: it.partyId === emphasis, quiet: !!emphasis && it.partyId !== emphasis };
        const c = this.ctx.geo.center(it.target.column, it.target.row), w = this.toWorld(c.x, c.y);
        const fan = (i - (items.length - 1) / 2) * 1.1 * S;
        sp.position.set(w.x + fan, bandY(it.band) + 0.25, w.z);
        sp.scale.set(0.001, 0.001, 1); // sized below, never drawn at the default world scale
        this.intents.add(sp);
      });
    }
    this._sizeStandards();
  }

  /** The bank card tile under the pointer, or null. */
  pickCard(raycaster) {
    const hit = raycaster.intersectObjects([...this.cardTiles.values()], false)[0];
    return hit ? hit.object.userData.cardId : null;
  }

  /**
   * A restrained tether from a HUD ribbon tile to its physical bank slot and generating column
   * (Design Companion "World banks remain attached…"; review UX-05). Null clears it.
   */
  tether(cardId, column) {
    if (!this.tetherBand) {
      this.tetherBand = new THREE.Mesh(new THREE.PlaneGeometry(3.6 * S, this.h * S), new THREE.MeshBasicMaterial({ color: 0xf2d98c, transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false }));
      this.tetherBand.rotation.x = -Math.PI / 2;
      this.tetherBand.renderOrder = 1;
      this.tetherMark = cornerBrackets(1.45 * S, 0.5 * S, 0.1 * S, 0xf5f0e3, 1);
      this.root.add(this.tetherBand, this.tetherMark);
    }
    this.tetherBand.visible = column != null;
    if (column != null) this.tetherBand.position.set((4 * column - 2) * S, 0.022, -(this.h / 2) * S);
    const tile = cardId ? [...this.cardTiles.values()].find((t) => t.userData.cardId === cardId) : null;
    this.tetherMark.visible = !!tile;
    if (tile) { this.tetherMark.position.set(tile.position.x, 0.08, tile.position.z); this.tetherMark.scale.set(tile.scale.x, 1, (3.2 / 2.4) * tile.scale.y); }
  }

  /** Hide or show one bank tile (while its card is picked up). */
  setCardLifted(cardId, lifted) { for (const t of this.cardTiles.values()) if (t.userData.cardId === cardId) t.visible = !lifted; }

  /**
   * Drop-target feedback: a pulsing bracket frame around a formation (green when the drop is
   * legal, red when it is not), or nothing.
   */
  dropHighlight(state, party, valid) {
    if (!this.dropRing) {
      this.dropRing = new THREE.Group();
      this.dropRing.add(cornerBrackets(2.3 * S, 0.9 * S, 0.16 * S, 0xffffff, 1));
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(4.2 * S, 4.2 * S), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false }));
      fill.rotation.x = -Math.PI / 2;
      this.dropRing.add(fill);
      this.dropRing.renderOrder = 4;
      this.root.add(this.dropRing);
    }
    if (!party) { this.dropRing.visible = false; return; }
    const w = this.toWorld(party.x, party.y);
    this.dropRing.position.set(w.x, 0.07 + (party.movementMode === 'air' ? 0 : bandY(party.band ?? 1)), w.z);
    const color = valid ? 0x8fd3a0 : 0xef6a5b;
    this.dropRing.traverse((o) => { if (o.material) o.material.color.setHex(color); });
    this.dropRing.visible = true;
    this.dropRing.userData.t = this.dropRing.userData.t ?? 0;
  }

  /**
   * Supply tokens beside each formation: loaded Supply and, if any, the Supply planned this Tick
   * (dashed rim, "+n"). A change pops the token. `planned` maps party id → planned units.
   */
  syncSupplyTokens(state, planned = {}) {
    this.supplyTokens ??= new Map();
    const U = this.ctx.U;
    for (const p of Object.values(state.parties)) {
      const have = supplyOf(p) / U;
      const plan = (planned[p.id] ?? 0) / U;
      const key = `${have}|${plan}`;
      let tok = this.supplyTokens.get(p.id);
      const mk = this.markers.get(p.id);
      const show = mk?.userData.standard?.visible && !(this.terrain.cutaway === null && p.band < 0 && standingOf(state, this.ctx, p).kind === 'tunnel');
      if (!show) { if (tok) tok.visible = false; continue; }
      if (!tok || tok.userData.key !== key) {
        if (tok) { this.root.remove(tok); tok.material.map.dispose(); tok.material.dispose(); }
        tok = supplyToken(have, plan);
        tok.userData.key = key;
        tok.userData.pop = 0; // pop on change
        this.supplyTokens.set(p.id, tok);
        this.root.add(tok);
      }
      tok.position.copy(mk.position);
      tok.position.y += mk.userData.standard.position.y;
      tok.visible = true;
    }
  }

  /**
   * Planned Supply as a visible, reversible relationship: a dashed mint line from the card's bank
   * slot to the recipient formation while the plan holds it (review UX-09). Cleared during playback
   * and when the order is removed; the resolved landing has its own effect.
   */
  syncPlanLinks(state, cmds) {
    this.planLinks ??= new THREE.Group();
    if (!this.planLinks.parent) this.root.add(this.planLinks);
    for (const l of this.planLinks.children) { l.geometry.dispose(); l.material.dispose(); }
    this.planLinks.clear();
    for (const c of cmds) {
      const tile = [...this.cardTiles.values()].find((t) => t.userData.cardId === c.cardId);
      const p = state.parties[c.partyId], mk = this.markers.get(c.partyId);
      if (!tile || !p || !mk) continue;
      const a = new THREE.Vector3(tile.position.x, 0.12, tile.position.z), b = mk.position.clone().setY(this.partyY(p) + 0.12);
      const mid = a.clone().lerp(b, 0.5).setY(Math.max(a.y, b.y) + 1.2);
      const pts = new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(24);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0x8fd3a0, dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.85, depthTest: false, toneMapped: false }));
      line.computeLineDistances();
      line.renderOrder = 7;
      this.planLinks.add(line);
    }
  }

  /** Small card tiles lying in the world bank slots (the ribbons in the HUD show the same instances). */
  syncBanks(state, drawCard) {
    const want = new Map();
    for (const seat of ['A', 'B']) {
      for (const [col, id] of Object.entries(state.players[seat].bank.minor)) if (id) want.set(`${seat}:minor:${col}`, { id, seat, kind: 'minor', column: Number(col) });
      for (const [lc, id] of Object.entries(state.players[seat].bank.major)) if (id) want.set(`${seat}:major:${lc}`, { id, seat, kind: 'major', column: state.cards[id].column });
      for (const [row, id] of Object.entries(state.players[seat].bank.rows)) if (id) want.set(`${seat}:row:${row}`, { id, seat, kind: 'row', row: Number(row) });
    }
    for (const [key, tile] of this.cardTiles) if (!want.has(key) || want.get(key).id !== tile.userData.cardId) { this.root.remove(tile); tile.material.map?.dispose(); tile.material.dispose(); this.cardTiles.delete(key); }
    for (const [key, w] of want) {
      if (this.cardTiles.has(key)) continue;
      const card = state.cards[w.id];
      const tex = new THREE.CanvasTexture(drawCard(card, state, 240, 320));
      tex.anisotropy = 8;
      tex.colorSpace = THREE.SRGBColorSpace;
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(2.4 * S, 3.2 * S), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      tile.rotation.x = -Math.PI / 2;
      let x, y;
      if (w.kind === 'row') { x = w.seat === 'A' ? -3.3 : this.w + 3.3; y = 4 * w.row - 2; tile.scale.set(0.8, 0.7, 1); }
      else if (w.kind === 'major') { x = 4 * w.column - 2; y = w.seat === 'A' ? -2.3 : this.h + 2.3; tile.scale.set(1, 0.8, 1); }
      else { x = 4 * w.column - 2; y = w.seat === 'A' ? -5.9 : this.h + 5.9; }
      if (w.seat === 'B') tile.rotation.z = Math.PI;
      tile.position.set(x * S, 0.06, -y * S);
      tile.userData = { cardId: w.id };
      this.cardTiles.set(key, tile);
      this.root.add(tile);
    }
  }
  /**
   * Release what this board created (R13-05), once. Order: the app disposes the social table (the
   * seated Avatar) and the setting first; both subtrees carry `userData.owner` and are skipped here
   * anyway. Each Sprite3D releases its own mesh, materials and sheet texture and its reference to
   * Luminati's shared blob; module caches (marked shared) and three's shared Sprite geometry stay.
   * Lights free their shadow maps. Nothing pending outlives this: effects and dressing advance only
   * from `update`, which the app no longer calls.
   * @returns {{ geometries: number, materials: number, textures: number, lights: number, sprites: number } | null}
   */
  dispose() {
    if (this.disposed) return null;
    this.disposed = true;
    this.scene.remove(this.root);
    // helpers that own resources independently of what is attached right now release them first
    // (R14-02: HitFX's reusable textures survive after every effect sprite has expired)
    const fx = this.fx?.dispose() ?? null;
    const sprites = [];
    this.root.traverse((o) => { if (o instanceof Sprite3D && !o.userData?.owner) sprites.push(o); });
    const internal = new Set(sprites.flatMap((s) => [s.mesh, s.shadowProxy, s.blob].filter(Boolean)));
    const owned = collectOwned(this.root, { skip: (n) => internal.has(n) });
    // three's Sprite shares one internal quad geometry across every THREE.Sprite: never released here
    this.root.traverse((o) => { if (o.isSprite) owned.geometries.delete(o.geometry); });
    for (const s of sprites) s.dispose();
    const n = release(owned);
    this.sprites.clear(); this.markers.clear(); this.cardTiles.clear(); this.sheets.clear();
    this.supplyTokens?.clear?.();
    return { ...n, sprites: sprites.length, fx };
  }
}
