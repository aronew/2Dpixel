// The game: one room scene at a time (room kit scene-anatomy.md). Gates on the room edges hand the
// hero to the paired gate of the next room; camera-lock boxes clamp the view; hazards send the hero back
// to the respawn marker of the last trigger they crossed; seals open when the save holds every flag in
// their lock; levers and breakable walls set flags shared by both rooms of a shortcut; arenas and boss
// rooms raise barriers until cleared. All progression is boolean flags on the save.
import { Room, T, AIR, ROCK, SPIKE, SEAL, BRK, LGATE } from '../world/room.js';
import { freshSave, writeSave } from '../world/world.js';
import { Player, MV } from './player.js';
import { Enemy, spawnEnemy, needleDamage, NEEDLE } from './enemies.js';
import { Boss } from './boss.js';
import { FX, colf } from '../gfx/fx.js';
import { Raster, sheetOf } from '../gfx/raster.js';
import { buildEnemy, buildBoss, buildProps, PAL } from '../gfx/enemyArt.js';
import { buildSpecial, SP } from '../gfx/specialArt.js';
import { BIOME_STYLE } from '../gfx/decorArt.js';
import { clamp, approach, sign, hex, lerp, mixc } from '../core/util.js';
import { sfx, setMusic } from '../core/audio.js';
import { HUD } from './hud.js';

const rnd = (a, b) => a + Math.random() * (b - a);
export const ABIL = {
  dash: { name: 'Dash', key: 'K / SHIFT', desc: 'Burst forward through the air. Crosses wide gaps.' },
  walljump: { name: 'Clinging Spurs', key: 'JUMP ON A WALL', desc: 'Cling to walls and leap from them to climb sheer shafts.' },
  doublejump: { name: 'Second Wind', key: 'JUMP IN THE AIR', desc: 'Leap again in mid-air to reach high ledges.' },
  grapple: { name: 'Amethyst Tether', key: 'E / U', desc: 'Pull yourself to a tether ring up to 13 tiles away.' },
  bow: { name: 'Fletcher Bow', key: 'I / V', desc: 'Loose arrows at range. Hold UP to aim high.' },
  spell: { name: 'Undertow Sigil', key: 'L / F', desc: 'Spend silk to unleash a piercing tide.' },
};
const HAZ_DMG = { SPIKES: 1, COAL_SPIKES: 1, ZAP: 1, STEAM: 2, ACID: 1, LAVA: 2 };

// contact shadow: three widths of a flat dithered ellipse, laid on the floor top under big bodies
function shadowSheet(W = 150, rx0 = 68, ry = 4.2) {
  const H = 10; const frames = [];
  for (const k of [1, 0.72, 0.46]) { const R = new Raster(W, H); const rx = rx0 * k;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = (x + 0.5 - W / 2) / rx, dy = (y + 0.5 - H / 2) / ry; const d = dx * dx + dy * dy; if (d > 1) continue; if (d > 0.55 && ((x + y) & 1)) continue; R.px(x, y, d < 0.3 ? [6, 5, 8, 255] : [14, 12, 16, 255], 1); }
    frames.push(R); }
  const s = sheetOf(frames, 1); return { ...s, ax: W / 2, ay: H / 2 };
}

export class Game {
  constructor(R, A, input, world, save) {
    this.R = R; this.A = A; this.assets = A; this.input = input; this.world = world; this.kit = A.index;
    this.save = save; this.fx = new FX(this, R); this.hud = new HUD(this);
    this.player = new Player(this); this.room = null; this.enemies = []; this.shots = []; this.arrows = []; this.loot = []; this.hazFx = []; this.vfxPool = [];
    this.roomSprites = []; this.pulses = []; this.time = 0; this.hitstopT = 0; this.trauma = 0; this.whiteFlash = 0; this.flashCol = [1, 1, 1];
    this.fade = 1; this.trans = null; this.dead = false; this.cam = { x: 0, y: 0, box: null }; this.mode = 'play'; this.dialog = null; this.shop = null; this.toast = null; this.card = null; this.cinematic = null;
    this.enemySheets = new Map(); this.bossSheets = new Map(); this.propSheets = new Map(); this.specialTex = new Map();
    { const ss = shadowSheet(40, 12, 2.6); this.heroShadow = R.sprite({ ...ss, tex: R.tex(ss.canvas, 'hshadow') }, { z: 119, occlude: false }); }   // contact shadow under the hero's feet
    const h = A.hero; this.heroSpr = R.sprite(h.sheet, { z: 120 }); this.heroGlow = R.sprite(h.glow, { glow: true, z: 121 }); this.fx.setHero(h.sheet); this.heroBloom = R.sprite(h.sheet, { glow: true, z: 119, glowMul: 0.09 }); this.heroBloom.u.tint.value.set(1, 0.9, 0.82);   // the hero's silhouette fed faintly into the bloom pass: a soft halo with no edge
    if (h.fx) { this.heroFxA = R.sprite(h.fx, { z: 122, lit: 2, occlude: false }); this.heroFxG = R.sprite(h.fx, { glow: true, z: 212, glowMul: 0.32 }); this.heroFxA.show(false); this.heroFxG.show(false); }   // the hero pack's own slash arcs: a crisp core in the albedo pass, the soft painted glow added on top
    this.fx.onGlow = (put) => this.drawShots(put, true); this.fx.onMatter = (put) => this.drawShots(put, false);
    this.slowmo = 1; this.slowT = 0;
  }
  get zone() { return this.room.zone; }

  // ---------------- rooms ----------------
  loadRoom(id, entry = {}) {
    const R = this.R; const rd = this.world.rooms.get(id);
    if (this.room) { this.room.dispose(R); for (const s of this.roomSprites) s.dispose(); this.roomSprites = []; for (const e of this.enemies) this.disposeEnemy(e); if (this.boss) this.disposeEnemy(this.boss); if (this.specMesh) this.disposeSpecial(); }
    this.enemies = []; this.shots = []; this.arrows = []; this.loot = []; this.boss = null; this.arena = null; this.pulses = []; this.fx.clear(); this.clearVfx();
    const room = new Room(this, rd); this.room = room; room.applyFlags(this.save); room.build(R);
    this.save.room = id; const firstVisit = !this.save.visited[id]; this.save.visited[id] = 1;
    // look
    const L = rd.look || {}; const st = BIOME_STYLE[room.biome]; const meta = room.meta;
    const amb = hex(L.ambient || '#9fa0ae').map((v) => v / 255); const inten = (L.intensity ?? 0.75) * (rd.dark ? 0.6 : 1);
    const sky = hex(meta.sky[1]).map((v) => v / 255); const gc = L.gradeCurve || { r: [0.25, 0.5, 0.75], g: [0.25, 0.5, 0.75], b: [0.25, 0.5, 0.75] };
    this.look = {
      ambient: amb.map((v) => v * inten * 0.95), fogCol: mixc(sky, [1, 1, 1], 0.1), fog: rd.dark ? 0.16 : 0.26, sat: Math.min(1.1, (L.saturation ?? 0.8) * 1.12),
      gr: gc.r, gg: gc.g, gb: gc.b, vign: rd.dark ? 1.25 : 0.95, rays: ({ 'mossbound-ruins': 0.2, 'frozen-archive': 0.16, 'amber-foundry': 0.1, 'drowned-cistern': 0.12, 'fungal-grotto': 0.1, 'violet-catacombs': 0.22 })[room.biome] * (rd.dark ? 0.2 : 1),
      rayCol: st.light.map((v) => v * 0.16), bloom: 1.0, clear: 0x000000, bgLight: rd.dark ? [0.56, 0.56, 0.62] : [0.92, 0.92, 0.92],
      heroCol: hex(L.heroLight || '#d6d6d6').map((v) => v / 255), heroA: L.heroLightAlpha ?? 0.6,
      split: (() => { const c = hex(st.cool || '#8aa0c8'); const l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) || 1; return c.map((v) => 1 + (v / l - 1) * 2.2); })(), splitAmt: 0.7,
    };
    this.buildRoomObjects(); this.buildSpecialMesh(); this.spawnRoomEnemies();
    // place the hero
    const p = this.player; p.vx = 0; p.vy = 0; p.grap = null; p.ledge = null; p.dashT = 0; p.atk = null; p.hold = 0; p.djHold = 0; this.autoWalk = 0;
    if (entry.gate) {
      const g = room.gates.find((q) => q.id === entry.gate) || room.gates[0]; const d = g.dir;
      if (d === 'left' || d === 'right') { p.x = g.x + 0.5; p.y = g.y; p.face = d === 'left' ? 1 : -1; p.vx = p.face * MV.RUN; this.autoWalk = 0.22; this.fixFloor(p); }
      else if (d === 'bot') { p.x = g.x + 0.5; p.y = 0.3; p.vy = 21; p.hold = 0.12; p.face = p.face || 1; this.freeSpot(p); }
      else { p.x = g.x + 0.5; p.y = room.H - 2.3; p.vy = -4; this.freeSpot(p); }
      this.lastTrig = null; p.lastSafe = { x: p.x, y: p.y };
    } else if (entry.bench && room.bench) { p.x = room.bench.x + 0.5; p.y = room.bench.y; this.fixFloor(p); p.sitting = true; }
    else if (entry.x != null) { p.x = entry.x; p.y = entry.y; this.fixFloor(p); }
    else { const g = room.gates[0]; p.x = (room.bench ? room.bench.x : g.x) + 0.5; p.y = room.bench ? room.bench.y : g.y; this.fixFloor(p); }
    p.lastSafe = { x: p.x, y: p.y }; p.ground = false;
    this.snapCamera();
    // zone title card on entering a new zone
    if (this.lastZone !== room.zone.id) { if (this.lastZone) { this.card = { title: room.zone.name, sub: room.zone.town ? 'A haven in the deep' : '', t: 0, dur: 3.4 }; } this.lastZone = room.zone.id; }
    setMusic(room.biome, 0);
    if (firstVisit) this.save.map = this.save.map || {};
    writeSave(this.save);
  }
  fixFloor(p) { const r = this.room; let k = 0; while (k < 6 && p.hitsSolid(p.x - MV.W / 2, p.y, p.x + MV.W / 2, p.y + MV.H)) { p.y += 1; k++; } }
  freeSpot(p) { const r = this.room; if (!p.hitsSolid(p.x - MV.W / 2, p.y, p.x + MV.W / 2, p.y + MV.H)) return; for (let d = 1; d < 6; d++) for (const s of [-1, 1]) { const x = p.x + s * d * 0.5; if (!p.hitsSolid(x - MV.W / 2, p.y, x + MV.W / 2, p.y + MV.H)) { p.x = x; return; } } }

  buildRoomObjects() {
    const R = this.R; const room = this.room; const b = room.biome; const S = this.propSheet(b); const sv = this.save;
    const add = (name, x, y, opt = {}) => { const sh = S[name]; const a = R.sprite(sh.a, { z: opt.z ?? 40 }); a.place(x, y, !!opt.flip); this.roomSprites.push(a); const g = R.sprite(sh.e, { glow: true, z: (opt.z ?? 40) + 1 }); g.place(x, y, !!opt.flip); this.roomSprites.push(g); return { a, g }; };
    this.interact = [];
    if (room.bench) { add('bench', room.bench.x * T + 16, room.bench.y * T); this.interact.push({ kind: 'bench', x: room.bench.x + 0.5, y: room.bench.y, label: 'REST' }); }
    for (const n of room.npcs) {
      const isGrantNpc = room.grants.some((g) => g.via === 'npc' && Math.abs(g.x - n.x) < 14);
      if (isGrantNpc) continue;
      add(n.shop ? 'shop' : 'npc', n.x * T + 16, n.y * T, { flip: n.x > room.W / 2 });
      this.interact.push({ kind: n.shop ? 'shop' : 'npc', x: n.x + 0.5, y: n.y, label: n.shop ? 'SHOP' : 'LISTEN', id: room.id + ':' + n.x });
    }
    for (const g of room.grants) {
      const owned = sv.abilities[g.ability];
      if (g.via === 'boss') continue;
      if (g.via === 'npc') { add('fletcher', g.x * T + 16, g.y * T, { flip: g.x > room.W / 2 }); this.interact.push({ kind: 'grant', g, x: g.x + 0.5, y: g.y, label: owned ? 'LISTEN' : 'TALK', owned }); continue; }
      if (g.via === 'shrine') { const s = add('shrine', g.x * T + 16, g.y * T, { z: 30 }); if (owned) s.g.u.alpha.value = 0.25; this.interact.push({ kind: 'grant', g, x: g.x + 0.5, y: g.y, label: owned ? '' : 'PRAY', owned }); continue; }
      if (!owned) { const s = add('item', g.x * T + 16, g.y * T + 18); this.interact.push({ kind: 'grant', g, x: g.x + 0.5, y: g.y, label: 'TAKE', owned, spr: s }); }
    }
    for (const t of room.tokens) { const got = sv.tokens[t.token]; const s = add('altar', t.x * T + 16, t.y * T, { z: 30 }); if (got) s.g.u.alpha.value = 0.15; if (!got) this.interact.push({ kind: 'token', t, x: t.x + 0.5, y: t.y, label: 'TAKE', spr: s }); }
    for (const it of room.items) { const k = 'item:' + room.id + ':' + it.x + ',' + it.y; if (sv.flags[k]) continue; const s = add('item', it.x * T + 16, it.y * T + 14); this.interact.push({ kind: 'item', key: k, x: it.x + 0.5, y: it.y, auto: true, spr: s, bob: Math.random() * 6 }); }
    this.levers = [];
    for (const L of room.levers) { const on = !!sv.flags[L.key]; const s = add(on ? 'leverOn' : 'lever', L.x * T + 16, L.y * T); this.levers.push({ L, on, s, x: L.x + 0.5, y: L.y }); }
    for (const h of room.hooks) add('hook', h.x * T, h.y * T - 10);
    // lights for npcs/shrines
    for (const it of this.interact) if (it.kind === 'grant' && !it.owned) room.lights.push({ x: it.x * T, y: it.y * T + 50, r: 240, c: colf(BIOME_STYLE[room.biome].glow), i: 1.0, flick: 2 });
    // shade (lost rosaries)
    if (sv.shade && sv.shade.room === room.id) { this.shade = { x: sv.shade.x, y: sv.shade.y + 1, t: 0 }; } else this.shade = null;
  }
  propSheet(b) {
    if (this.propSheets.has(b)) return this.propSheets.get(b);
    const P = buildProps(b); const out = {};
    for (const [k, f] of Object.entries(P)) { const w = f.R.w, h = f.R.h; const ax = Math.floor(w / 2), ay = h - 1; out[k] = { a: { tex: this.R.tex(f.R.canvas(), 'p' + b + k), fw: w, fh: h, cols: 1, ax, ay }, e: { tex: this.R.tex(f.E.canvas(), 'pe' + b + k), fw: w, fh: h, cols: 1, ax, ay } }; }
    this.propSheets.set(b, out); return out;
  }
  // spikes / seals / breakables / lever bars / barriers as one tile mesh, rebuilt when a flag changes
  buildSpecialMesh() {
    const R = this.R; const room = this.room; const b = room.biome;
    if (!this.specialTex.has(b)) { const s = buildSpecial(b, room.meta); this.specialTex.set(b, { a: R.tex(s.canvas, 'sp' + b), e: R.tex(s.glow, 'spe' + b), n: s.n }); }
    const tx = this.specialTex.get(b); const qa = [], qe = []; const W = 32 * tx.n;
    const q = (arr, i, x, y) => arr.push(x * T, y * T, T, T, (i * 32) / W, 0, (i * 32 + 32) / W, 1);
    const hzType = (x, y) => { for (const h of room.hazardBoxes) { const bb = h.b; if (x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3]) return h.h; } return 'SPIKES'; };
    this.zapCells = []; this.steamCells = [];
    for (let y = 0; y < room.H; y++) for (let x = 0; x < room.W; x++) {
      const c = room.cell(x, y);
      if (c === SPIKE) {
        const h = hzType(x, y); room.hzAt ||= new Map(); room.hzAt.set(x + ',' + y, h);
        if (h === 'ACID') { const top = !room.solid(x, y + 1) && room.cell(x, y + 1) !== SPIKE; q(qa, top ? SP.ACID_TOP : SP.ACID, x, y); q(qe, top ? SP.ACID_TOP : SP.ACID, x, y); continue; }
        if (h === 'STEAM') { q(qa, SP.STEAM, x, y); q(qe, SP.STEAM, x, y); this.steamCells.push([x, y]); continue; }
        if (h === 'ZAP') { q(qa, SP.ZAP, x, y); q(qe, SP.ZAP, x, y); this.zapCells.push([x, y]); continue; }
        let o = SP.UP; if (room.solid(x, y - 1)) o = SP.UP; else if (room.solid(x, y + 1)) o = SP.DOWN; else if (room.solid(x - 1, y)) o = SP.RIGHT; else if (room.solid(x + 1, y)) o = SP.LEFT;
        if (h === 'COAL_SPIKES' && o === SP.UP) o = SP.COAL; q(qa, o, x, y); if (o === SP.COAL) q(qe, o, x, y);
      } else if (c === SEAL) { q(qa, SP.SEAL, x, y); q(qe, SP.SEAL, x, y); }
      else if (c === BRK) { const t = room.solid(x, y + 1) ? SP.BRK : SP.BRK_TOP; q(qa, t, x, y); q(qe, t, x, y); }
      else if (c === LGATE) { const bar = this.arena && this.arena.cells && this.arena.cells.has(x + ',' + y); const hz = (room.cell(x - 1, y) === LGATE || room.cell(x + 1, y) === LGATE) && room.cell(x, y - 1) !== LGATE && room.cell(x, y + 1) !== LGATE; const t = bar ? (hz ? SP.BARRIER_H : SP.BARRIER) : (hz ? SP.LGATE_H : SP.LGATE); q(qa, t, x, y); if (bar) q(qe, t, x, y); }
    }
    if (this.specMesh) this.disposeSpecial();
    const ma = qa.length ? R.tileMesh(tx.a, new Float32Array(qa), 5) : null; const me = qe.length ? R.tileMesh(tx.e, new Float32Array(qe), 5) : null;
    if (ma) { R.sceneA.add(ma.a); R.sceneE.add(ma.e); }
    if (me) { me.e.material.uniforms.mode.value = 0; me.e.material.blending = 2; me.e.material.transparent = true; me.e.material.depthWrite = false; R.sceneE.add(me.e); }
    this.specMesh = { ma, me };
  }
  disposeSpecial() { const { ma, me } = this.specMesh; if (ma) { ma.a.parent?.remove(ma.a); ma.e.parent?.remove(ma.e); ma.geo.dispose(); } if (me) { me.e.parent?.remove(me.e); me.geo.dispose(); } this.specMesh = null; }

  spawnRoomEnemies() {
    const room = this.room; const sv = this.save;
    // arena and boss boxes
    const boxOf = (x, y) => { let best = null, ba = 1e9; for (const c of room.cams) { const b = c.b; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) { const a = (b[2] - b[0]) * (b[3] - b[1]); if (a < ba && (b[2] - b[0]) > 8) { ba = a; best = b; } } } return best; };
    if (room.bossSpawn && !sv.flags['boss:' + room.id]) { const b = room.bossSpawn; this.arenaDef = { boss: true, box: boxOf(b.x, b.y), x: b.x, y: b.y, name: b.name }; }
    else if (room.arena && !sv.flags['arena:' + room.id]) { const a = room.arena; this.arenaDef = { boss: false, box: boxOf(a.x, a.y), x: a.x, y: a.y, waves: Math.min(6, Math.max(2, a.waves)) }; }
    else this.arenaDef = null;
    if (this.arenaDef && !this.arenaDef.box) this.arenaDef = null;
    for (const s of room.enemySpawns) {
      if (this.arenaDef && !this.arenaDef.boss) { const b = this.arenaDef.box; if (s.x >= b[0] && s.x <= b[2] && s.y >= b[1] && s.y <= b[3]) continue; }
      const e = spawnEnemy(this, s.name, s.x + 0.5, s.y + (s.up ? 0.2 : 0)); if (e) this.addEnemy(e);
    }
  }
  addEnemy(e) {
    if (e.ai !== 'wallcrawler' && e.ai !== 'flyer') {   // a body that spawns overlapping rock is nudged to the nearest free spot on the same floor
      const r = this.room; const hit = (x, y) => { for (let yy = Math.floor(y + 0.1); yy <= Math.floor(y + e.h - 0.1); yy++) for (let xx = Math.floor(x - e.w / 2 + 0.1); xx <= Math.floor(x + e.w / 2 - 0.1); xx++) if (r.solid(xx, yy)) return true; return false; };
      if (hit(e.x, e.y)) { let done = false; for (const dy of [0, 1, 2]) { for (let k = 1; k <= 10 && !done; k++) for (const sg of [1, -1]) { const nx = e.x + sg * k * 0.5, ny = e.y + dy; if (!hit(nx, ny)) { e.x = nx; e.y = ny; if (e.home) { e.home.x = nx; e.home.y = ny; } done = true; break; } } if (done) break; } }
    }
    const key = (e.ai) + '|' + this.room.biome; let sh = this.enemySheets.get(key);
    if (!sh) { const b = buildEnemy(e.ai, this.room.biome); sh = { ...b, sheet: { ...b.sheet, tex: this.R.tex(b.sheet.canvas, 'e' + key) }, glow: { ...b.glow, tex: this.R.tex(b.glow.canvas, 'eg' + key) } }; this.enemySheets.set(key, sh); }
    e.sh = sh; e.spr = this.R.sprite(sh.sheet, { z: 100 }); e.gspr = this.R.sprite(sh.glow, { glow: true, z: 101 }); this.enemies.push(e);
    if (e.ai === 'wallcrawler') { e.spr.sheet = { ...sh.sheet, ay: Math.floor(sh.h / 2) }; e.spr.setSheet(e.spr.sheet); e.gspr.setSheet({ ...sh.glow, ay: Math.floor(sh.h / 2) }); }
    return e;
  }
  disposeEnemy(e) { e.spr?.dispose(); e.gspr?.dispose(); e.shadow?.dispose(); e.spr = e.gspr = e.shadow = null; }
  enemyAnimName(e, a) { return e.sh && e.sh.anims[a] ? a : Object.keys(e.sh.anims)[0]; }
  bossAnims(b) { return b.sh.anims; }
  bossFrame(b) { const a = b.sh.anims[b.anim] || b.sh.anims.idle; let i = Math.floor(b.animT * a.fps); i = a.loop ? i % a.n : Math.min(i, a.n - 1); return a.start + i; }
  spawnArenaEnemy(name, x, y) { const e = spawnEnemy(this, name, x, y, { arena: true, spawnIn: true }); if (!e) return null; this.addEnemy(e); e.aggro = true; this.summonFx(e); return e; }
  summonFx(e) { const c = colf(PAL[this.room.biome].acc); this.fx.ring(e.x * T, e.cy * T, 6, 40, c, 0.5); this.fx.flash(e.x * T, e.cy * T, 14, c, 0.2); for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28; this.fx.add({ x: e.x * T + Math.cos(a) * 40, y: e.cy * T + Math.sin(a) * 40, vx: -Math.cos(a) * 120, vy: -Math.sin(a) * 120, life: 0.35, size: 2, c, glow: true }); } sfx('seal'); }

  // ---------------- update ----------------
  update(dt) {
    this.time += dt; this.R.time = this.time; const inp = this.input; const p = this.player;
    this.save.time += dt;
    this.whiteFlash = Math.max(0, this.whiteFlash - dt * 4); this.trauma = Math.max(0, this.trauma - dt * 1.6);
    if (this.card) { this.card.t += dt; if (this.card.t > this.card.dur) this.card = null; }
    if (this.toast) { this.toast.t += dt; if (this.toast.t > this.toast.dur) this.toast = null; }
    // transitions
    if (this.trans) { const tr = this.trans; tr.t += dt; if (tr.phase === 'out') { this.fade = Math.min(1, tr.t / tr.dur); if (tr.t >= tr.dur) { tr.then(); tr.phase = 'in'; tr.t = 0; } } else { this.fade = 1 - Math.min(1, tr.t / 0.28); if (tr.t >= 0.28) { this.trans = null; this.fade = 0; } } if (tr.phase === 'out' || tr.hold) { this.fx.update(dt); return; } }
    else if (this.fade > 0) this.fade = Math.max(0, this.fade - dt * 3);
    // menus
    if (this.mode === 'map') { if (inp.hit('map') || inp.hit('pause') || inp.hit('attack')) this.mode = 'play'; return; }
    if (this.mode === 'pause') { this.hud.pauseInput(inp); return; }
    if (this.dialog) { this.updateDialog(inp); this.fx.update(dt); this.updateVfx(dt); this.player.setAnim('idle'); return; }
    if (this.shop) { this.hud.shopInput(inp); return; }
    if (this.cinematic) { this.updateCinematic(dt); this.fx.update(dt); this.updateVfx(dt); return; }
    if (inp.hit('pause')) { this.mode = 'pause'; this.hud.pauseSel = 0; sfx('ui'); return; }
    if (inp.hit('map')) { this.mode = 'map'; sfx('ui'); return; }
    if (this.hitstopT > 0) { this.hitstopT -= dt; return; }
    if (this.slowT > 0) { this.slowT -= dt; dt *= this.slowmo; }
    if (this.dead) { this.updateDeath(dt); this.fx.update(dt); this.updateVfx(dt); return; }
    // hero
    if (this.autoWalk > 0) { this.autoWalk -= dt; p.vx = p.face * MV.RUN; const fake = { held: (k) => (k === 'right' && p.face > 0) || (k === 'left' && p.face < 0), hit: () => false, up: () => false }; p.update(dt, fake); }
    else p.update(dt, inp);
    if (p.grap) this.drawTether = true;
    this.checkExits(); if (this.trans) return;
    this.updateTriggers(dt);
    this.updateInteract(inp);
    this.updateArena(dt);
    // enemies
    for (const e of this.enemies) { if (!e.dead) e.update(dt); }
    if (this.boss && !this.boss.dead) this.boss.update(dt);
    this.updateShots(dt); this.updateArrows(dt); this.updateLoot(dt); this.contactDamage();
    this.enemies = this.enemies.filter((e) => { if (e.dead && e.spr) this.disposeEnemy(e); return !e.dead; });
    // hazard ambience
    this.updateHazardFx(dt);
    this.fx.update(dt); this.updateVfx(dt);
    const st = BIOME_STYLE[this.room.biome]; const ao = (this.ambOpt ||= {})[this.room.biome] ||= { leaves: { 'mossbound-ruins': 12, 'fungal-grotto': 0, 'amber-foundry': 0 }[this.room.biome] || 0, leafC: colf(st.leaf), leafLC: colf(st.leafL) };
    this.fx.ambientUpdate(dt, st.particle, colf(st.glow), this.R.camX, this.R.camY, this.room, ao); this.heroParticles(dt);
    this.updateCamera(dt);
    if (this.shade) this.updateShade(dt);
  }
  checkExits() {
    const p = this.player; const r = this.room; let dir = null;
    if (p.x < 0.15) dir = 'left'; else if (p.x > r.W - 0.15) dir = 'right'; else if (p.y < -0.3) dir = 'bot'; else if (p.y + MV.H > r.H + 0.2) dir = 'top';
    if (!dir) return;
    let best = null, bd = 1e9; for (const g of r.gates) { if (g.dir !== dir) continue; const d = dir === 'left' || dir === 'right' ? Math.abs(g.y - p.y) : Math.abs(g.x - p.x); if (d < bd) { bd = d; best = g; } }
    if (!best) { p.x = clamp(p.x, 0.3, r.W - 0.3); p.y = Math.max(p.y, 0); return; }
    const to = best.to, entry = best.entry; const keep = { vx: p.vx, vy: p.vy, face: p.face };
    this.trans = { phase: 'out', t: 0, dur: 0.16, then: () => { this.loadRoom(to, { gate: entry }); if (dir === 'top' || dir === 'bot') p.vx = keep.vx * 0.5; } };
  }
  updateTriggers() {
    const p = this.player; const r = this.room;
    for (let i = 0; i < r.rtrigs.length; i++) { const b = r.rtrigs[i].b; if (p.x >= b[0] && p.x <= b[2] + 1 && p.y >= b[1] && p.y <= b[3] + 1) { this.lastTrig = r.rmarks[i] || this.lastTrig; } }
  }
  // ---------------- interaction ----------------
  updateInteract(inp) {
    const p = this.player; this.prompt = null; if (!p.ground && !p.sitting) { /* allow item pickup in air */ }
    for (const it of this.interact) {
      if (it.done) continue; const dx = Math.abs(it.x - p.x), dy = p.y - it.y;
      if (it.auto) { if (dx < 1 && dy > -1.5 && dy < 2.5) this.collectItem(it); continue; }
      if (dx < 1.6 && dy > -1 && dy < 2.5 && it.label) {
        this.prompt = { x: it.x, y: it.y + (it.kind === 'grant' && it.g.via === 'shrine' ? 3.6 : 2.6), label: it.label };
        if (inp.hit('up') && p.ground && !p.atk) { this.doInteract(it); inp.consume('up'); }
      }
    }
  }
  doInteract(it) {
    const p = this.player; const sv = this.save;
    if (it.kind === 'bench') { p.sitting = true; p.vx = 0; p.x = it.x; sv.bench = { room: this.room.id }; sv.masks = sv.maxMasks; this.whiteFlash = 0.3; this.flashCol = [1, 0.9, 0.7]; sfx('bench'); this.fx.ring(p.x * T, p.y * T + 20, 10, 80, [1, 0.85, 0.6], 0.6); writeSave(sv); this.toast = { text: 'RESTED  -  PROGRESS SAVED', t: 0, dur: 2.2 }; this.respawnEnemies(); return; }
    if (it.kind === 'npc') { this.dialog = { lines: this.npcLines(it), i: 0, who: this.npcName(it) }; sfx('ui'); return; }
    if (it.kind === 'shop') { this.shop = { sel: 0 }; sfx('uiOk'); return; }
    if (it.kind === 'token') { sv.tokens[it.t.token] = true; it.done = true; it.spr.g.u.alpha.value = 0.15; const n = Object.keys(sv.tokens).length; this.grantFx(it.x, it.y + 1.5, [1, 0.85, 0.5]); this.cinematic = { kind: 'token', t: 0, dur: 2.6, title: 'RELIC OF ' + this.room.zone.name.toUpperCase(), sub: n + ' OF 5 RELICS GATHERED' + (n >= 5 ? '  -  THE FROZEN ARCHIVE AWAKENS' : '') }; writeSave(sv); return; }
    if (it.kind === 'grant') {
      if (it.owned) { if (it.g.via === 'npc') this.dialog = { lines: ['Keep the string dry and the shaft straight. The deep is no place for a careless shot.'], i: 0, who: it.g.name }; return; }
      if (it.g.via === 'npc') { this.dialog = { lines: this.fletcherLines(), i: 0, who: it.g.name, after: () => this.giveAbility(it) }; return; }
      this.giveAbility(it); return;
    }
  }
  giveAbility(it) {
    const a = it.g.ability; this.save.abilities[a] = true; it.owned = true; it.label = it.g.via === 'npc' ? 'LISTEN' : ''; if (it.spr) { it.spr.a.show(false); it.spr.g.show(false); }
    this.grantFx(it.x, it.y + 1.5, colf(BIOME_STYLE[this.room.biome].glow)); this.vfx('Power_Burst', this.player.x * T, this.player.y * T, { glow: 0.4 });
    this.cinematic = { kind: 'grant', t: 0, dur: 3.6, title: ABIL[a].name.toUpperCase(), sub: ABIL[a].desc, key: ABIL[a].key, ability: a };
    this.room.applyFlags(this.save); this.buildSpecialMesh(); writeSave(this.save);
  }
  grantFx(x, y, c) { sfx('grant'); this.whiteFlash = 0.6; this.flashCol = c.map((v) => Math.min(1, v * 0.5 + 0.5)); this.pulse(x * T, y * T, 420, c, 2.5, 1.6); for (let i = 0; i < 4; i++) setTimeout(() => this.fx.ring(x * T, y * T, 10, 160 + i * 50, c, 0.9, 2), i * 180); this.fx.streaks(x * T, y * T, 40, c, 140, 0.4); this.shake(0.5); }
  collectItem(it) {
    it.done = true; this.save.flags[it.key] = 1; it.spr.a.show(false); it.spr.g.show(false); sfx('pickup');
    const sv = this.save; const roll = (it.key.length + it.x) % 3;
    if (roll === 0) { sv.maskShards = (sv.maskShards || 0) + 1; if (sv.maskShards >= 3) { sv.maskShards = 0; sv.maxMasks++; sv.masks = sv.maxMasks; this.toast = { text: 'MASK COMPLETE  -  ' + sv.maxMasks + ' MASKS', t: 0, dur: 2.6 }; sfx('heal'); } else this.toast = { text: 'MASK SHARD  ' + sv.maskShards + ' / 3', t: 0, dur: 2.2 }; }
    else if (roll === 1) { sv.rosaries += 60; this.toast = { text: 'ROSARY STRING  +60', t: 0, dur: 2 }; }
    else { sv.shards += 25; sv.silkMax = Math.min(132, (sv.silkMax || 99) + 11); this.toast = { text: 'SILK SPOOL  -  SILK CAPACITY UP', t: 0, dur: 2.4 }; }
    this.fx.ring(it.x * T, it.y * T + 20, 6, 50, [0.8, 0.9, 1], 0.4); writeSave(sv);
  }
  respawnEnemies() { for (const e of this.enemies) this.disposeEnemy(e); this.enemies = []; this.spawnRoomEnemies(); }
  updateDialog(inp) { if (inp.hit('up') || inp.hit('attack') || inp.hit('jump') || inp.hit('confirm')) { sfx('ui'); this.dialog.i++; if (this.dialog.i >= this.dialog.lines.length) { const after = this.dialog.after; this.dialog = null; after && after(); } } }
  updateCinematic(dt) { const c = this.cinematic; c.t += dt; this.player.setAnim(c.kind === 'grant' ? 'focus' : 'idle'); if (c.t > 0.5 && c.t < 1.6 && Math.random() < 0.6) this.fx.focusSwirl(this.player, c.t); if (c.t >= c.dur || (c.t > 1.2 && (this.input.hit('jump') || this.input.hit('attack') || this.input.hit('confirm')))) this.cinematic = null; }

  // ---------------- arenas and bosses ----------------
  updateArena(dt) {
    const p = this.player; const A = this.arenaDef;
    if (A && !this.arena) {
      const b = A.box; if (p.x > b[0] + 2 && p.x < b[2] - 1 && p.y >= b[1] + 0.5 && p.y < b[3] - 1 && (p.ground || A.boss)) {
        const dx = Math.abs(p.x - A.x); if (!A.boss || dx < 14) this.startArena(A);
      }
      return;
    }
    if (!this.arena) return;
    const ar = this.arena;
    if (ar.boss) { if (this.boss && this.boss.dead && !ar.ending) { ar.ending = true; } if (ar.ending) { ar.endT = (ar.endT || 0) + dt; if (ar.endT > 2.2) this.endArena(); } return; }
    const alive = this.enemies.filter((e) => e.arena && !e.dead).length;
    if (alive === 0) { ar.gap = (ar.gap || 0) + dt; if (ar.gap > 0.9) { ar.gap = 0; if (ar.wave >= ar.waves) this.endArena(); else this.spawnWave(); } }
  }
  startArena(A) {
    const r = this.room; const b = A.box; const cells = new Set();
    const seal = (x, y) => { if (x < 0 || y < 0 || x >= r.W || y >= r.H) return; if (r.cell(x, y) === AIR) { r.grid[y * r.W + x] = LGATE; cells.add(x + ',' + y); } };
    for (let x = b[0]; x <= b[2]; x++) { seal(x, b[1]); seal(x, b[3]); } for (let y = b[1]; y <= b[3]; y++) { seal(b[0], y); seal(b[2], y); }
    // keep the hero outside the sealed ring
    this.arena = { ...A, cells, wave: 0, waves: A.waves || 0, boss: A.boss }; this.buildSpecialMesh(); sfx('seal'); this.shake(0.4);
    for (const c of cells) { const [x, y] = c.split(',').map(Number); this.fx.dust(x * T + 16, y * T + 16, 2); }
    this.lockCam = A.boss ? null : null;
    if (A.boss) {
      const z = this.room.zone; const spec = this.world.roster.get(A.name) || { ...z.boss, isBoss: true };
      const bs = new Boss(this, { ...z.boss, ...spec }, A.x + 0.5, A.y + 0.2, b); this.addBoss(bs);
      this.card = { title: bs.name.replace(/^The /, '').toUpperCase(), pre: 'THE', sub: z.name, t: 0, dur: 3.2, boss: true }; sfx('roar'); this.shake(0.6); setMusic(this.room.biome + ':boss', 1);
    } else { this.spawnWave(); this.toast = { text: 'AMBUSH!', t: 0, dur: 1.2, big: true }; }
  }
  addBoss(bs) {
    let sh = this.bossSheets.get(bs.ai);
    if (!sh) { const b = buildBoss(bs.ai); sh = { ...b, sheet: { ...b.sheet, tex: this.R.tex(b.sheet.canvas, 'b' + bs.ai) }, glow: { ...b.glow, tex: this.R.tex(b.glow.canvas, 'bg' + bs.ai) } }; this.bossSheets.set(bs.ai, sh); }
    bs.sh = sh; bs.spr = this.R.sprite(sh.sheet, { z: 95 }); bs.gspr = this.R.sprite(sh.glow, { glow: true, z: 96 }); this.boss = bs;
    if (!this.shadowSheet) { const ss = shadowSheet(); this.shadowSheet = { ...ss, tex: this.R.tex(ss.canvas, 'cshadow') }; }
    bs.shadow = this.R.sprite(this.shadowSheet, { z: 94, occlude: false });
  }
  spawnWave() {
    const ar = this.arena; ar.wave++; const z = this.room.zone; const b = ar.box; const roster = z.roster;
    const n = Math.min(4, 2 + Math.floor(ar.wave / 2)); const pool = []; for (const e of roster) for (let i = 0; i < (e.weight || 1); i++) pool.push(e);
    for (let i = 0; i < n; i++) {
      const e = pool[Math.floor(Math.random() * pool.length)]; if (ar.wave < 2 && (e.ai === 'knight' || e.ai === 'charger') && i > 0) continue;
      let x = 0, y = 0; for (let k = 0; k < 40; k++) { x = rnd(b[0] + 2, b[2] - 2); y = rnd(b[1] + 2, b[3] - 2); if (!this.room.solid(Math.floor(x), Math.floor(y)) && !this.room.solid(Math.floor(x), Math.floor(y) + 1) && Math.abs(x - this.player.x) > 4) break; }
      this.spawnArenaEnemy(e.name, x, y);
    }
  }
  endArena() {
    const ar = this.arena; const r = this.room;
    for (const c of ar.cells) { const [x, y] = c.split(',').map(Number); r.grid[y * r.W + x] = AIR; this.fx.dust(x * T + 16, y * T + 16, 3); }
    this.save.flags[(ar.boss ? 'boss:' : 'arena:') + r.id] = 1; this.arena = null; this.arenaDef = null; this.buildSpecialMesh(); sfx('door'); this.shake(0.3);
    if (!ar.boss) { this.toast = { text: 'THE WAY IS CLEAR', t: 0, dur: 2 }; this.dropLoot(this.player.x, this.player.y + 4, 12, 2, 0); }
    setMusic(r.biome, 0); writeSave(this.save);
  }
  onBossPhase(b) { sfx('roar'); this.shake(0.8); this.whiteFlash = 0.35; this.flashCol = [1, 1, 1]; this.fx.ring(b.x * T, b.cy * T, 20, 220, colf(PAL[this.room.biome].acc), 0.6, 3); this.hitstopT = 0.25; }
  bossKilled(b) {
    const room = this.room; sfx('bossDie'); this.slowmo = 0.25; this.slowT = 1.6; this.whiteFlash = 1; this.flashCol = [1, 1, 1]; this.shake(1.2); this.hitstopT = 0.35;
    const acc = colf(PAL[room.biome].acc);
    for (let i = 0; i < 5; i++) setTimeout(() => { this.fx.ring(b.x * T, b.cy * T, 10, 140 + i * 70, acc, 0.9, 3); this.fx.streaks(b.x * T, b.cy * T, 20, [1, 1, 1], 200, 0.3); this.shake(0.5); }, i * 160);
    this.shatter(b, b.spr, b.sh.sheet, this.bossFrame(b), b.face, 0, 3, true); this.disposeEnemy(b);
    this.pulse(b.x * T, b.cy * T, 600, acc, 3, 2.5);
    const z = room.zone; this.dropLoot(b.x, b.cy, 40 + z.tier * 25, 6 + z.tier * 2, 0);
    for (const g of room.grants) if (g.via === 'boss' && !this.save.abilities[g.ability]) { setTimeout(() => this.giveAbility({ g, x: b.x, y: b.y, owned: false }), 1900); }
    this.save.bosses = this.save.bosses || {}; this.save.bosses[b.name] = true;
  }

  // ---------------- combat ----------------
  slashBox(p, atk) {
    const x = p.x, y = p.y, f = atk.face;
    if (atk.dir === 'up') return [x - 1.25, y + 1.2, x + 1.25, y + 4.1];
    if (atk.dir === 'down') return [x - 1.1, y - 1.9, x + 1.1, y + 0.7];
    const rch = this.A.hero.pack ? 2.9 : 2.25; return f > 0 ? [x - 0.2, y + 0.1, x + rch, y + 2.3] : [x - rch, y + 0.1, x + 0.2, y + 2.3];   // the hero pack's arc reaches ~3 tiles: the blow lands wherever it is drawn
  }
  resolveSlash(p, atk) {
    const b = this.slashBox(p, atk); const lvl = this.save.needle || 0; let hitAny = false, pogo = false;
    const dirx = atk.dir === 'side' ? atk.face : 0, diry = atk.dir === 'up' ? 1 : atk.dir === 'down' ? -1 : 0;
    const overl = (q) => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1];
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue; const eb = e.box(); if (!overl(eb)) continue;
      const dmg = needleDamage(lvl, e.scaling); const res = e.hurt(dmg, dirx || sign(e.x - p.x), diry, 'needle'); if (!res) continue;
      hitAny = true; if (atk.dir === 'down') pogo = true;
      if (res === 'block') continue;
      this.onEnemyHit(e, res, dirx || sign(e.x - p.x), diry, dmg);
    }
    if (this.boss && !this.boss.dead && overl(this.boss.box())) {
      const bs = this.boss; const dmg = needleDamage(lvl, bs.scaling); const res = bs.hurt(dmg, dirx);
      if (res) { hitAny = true; if (atk.dir === 'down') pogo = true; this.onBossHit(bs, res, dirx || sign(bs.x - p.x), diry); }
    }
    // shots: globs, orbs and rocks can be cut out of the air
    for (const s of this.shots) { if (s.dead || s.delay > 0 || s.kind === 'wave' || s.kind === 'geyser' || s.kind === 'lance') continue; if (s.x > b[0] && s.x < b[2] && s.y > b[1] && s.y < b[3]) { s.dead = true; hitAny = true; if (atk.dir === 'down') pogo = true; this.fx.spark(s.x * T, s.y * T, Math.atan2(diry, dirx || 1), 12, [1, 1, 1], 300); sfx('parry'); this.hitstopT = Math.max(this.hitstopT, 0.05); } }
    // breakable walls
    const r = this.room; const hit = new Set();
    for (let ty = Math.floor(b[1]); ty <= Math.floor(b[3]); ty++) for (let tx = Math.floor(b[0]); tx <= Math.floor(b[2]); tx++) if (r.cell(tx, ty) === BRK) { for (const gr of r.groups[BRK]) if (!gr.open && gr.cells.some(([cx, cy]) => cx === tx && cy === ty)) hit.add(gr); }
    for (const gr of hit) { hitAny = true; if (atk.dir === 'down') pogo = true; this.hitBreakable(gr, dirx, diry); }
    // levers
    for (const L of this.levers) { if (L.on) continue; if (L.x > b[0] - 0.3 && L.x < b[2] + 0.3 && L.y + 0.6 > b[1] && L.y < b[3]) { hitAny = true; this.pullLever(L); } }
    // shade
    if (this.shade && Math.abs(this.shade.x - (b[0] + b[2]) / 2) < 2 && this.shade.y > b[1] - 1 && this.shade.y < b[3] + 1) this.collectShade();
    // terrain clank (side slash into rock)
    if (!hitAny && atk.dir !== 'up') { const tx = atk.dir === 'down' ? Math.floor(p.x) : Math.floor(p.x + atk.face * 1.4), ty = atk.dir === 'down' ? Math.floor(p.y - 0.6) : Math.floor(p.y + 1); if (r.solid(tx, ty) && r.cell(tx, ty) === ROCK) { sfx('clang', 0); this.fx.spark(atk.dir === 'down' ? p.x * T : (tx + (atk.face > 0 ? 0 : 1)) * T, atk.dir === 'down' ? (ty + 1) * T : p.y * T + 34, atk.dir === 'down' ? Math.PI / 2 : atk.face > 0 ? Math.PI : 0, 7, [1, 0.9, 0.7], 220, 0.2); if (atk.dir === 'side') p.vx -= atk.face * 4; } }
    // spikes never give a pogo (a pogo on spikes would cross dash locks)
    if (pogo) { p.vy = 12.5; p.hold = 0.06; p.canDJ = true; p.canAirDash = true; p.dashCD = 0; }
    else if (hitAny && atk.dir === 'side') { p.vx -= atk.face * (p.ground ? 5 : 3); }
  }
  onEnemyHit(e, res, dirx, diry, dmg) {
    const P = PAL[this.room.biome]; const ichor = colf(P.sh); const acc = colf(P.acc);
    const ang = Math.atan2(diry, dirx || 1); const kill = res === 'kill';
    this.vfx(kill ? 'Shot_Basic_Impact' : 'Shot_Rapid_Impact', e.x * T - (dirx || 0) * (e.w || 1) * 10, e.cy * T, { flip: dirx < 0, glow: kill ? 0.3 : 0.22 });   // the hero pack's hit burst: a small one per blow, the larger one on the kill
    // the impact sits on the struck edge, not over the body, so the enemy stays readable under the blow
    const hw = Math.min(16, (e.w || 1) * T * 0.38), hh = Math.min(16, (e.h || 1) * T * 0.38);
    const x = e.x * T - Math.cos(ang) * hw, y = e.cy * T - Math.sin(ang) * hh;
    if (!e.spec.doNotGiveSilk) this.gainSilk(11);
    sfx(res === 'kill' ? 'kill' : 'hit', clamp((e.x - this.player.x) / 15, -1, 1), res === 'kill');
    // a tight white core, gold rays that open away from the body, directional sparks and shell chips (two tones, no white blob)
    this.fx.flash(x, y, kill ? 16 : 11, [1, 1, 1], 0.09, ang); this.fx.spark(x, y, ang, kill ? 18 : 10, [1, 0.9, 0.6], 380);   // a crisp star at the contact point, small enough that its bloom never hides the target
    this.fx.burst(x, y, ang, kill ? 7 : 4, [1, 0.86, 0.52], 12, kill ? 36 : 24); this.fx.ring(x, y, 6, kill ? 34 : 22, acc.map((v) => Math.min(1, v * 1.2)), 0.14, 1);
    this.fx.blood(x, y, ang, kill ? 26 : 10, ichor.map((v) => v * 1.2)); this.fx.chunks(x + Math.cos(ang) * 6, y, kill ? 10 : 5, [colf(P.shL), colf(P.shH), colf(P.sh)], 220, 170, 0.9, [2, 3]);
    this.pulse(x, y, 110, [1, 0.86, 0.6], 0.45, 0.1);
    for (let i = 0; i < (kill ? 9 : 5); i++) this.fx.add({ x: x + rnd(-6, 6), y: y + rnd(-4, 6), vx: Math.cos(ang) * rnd(40, 140) + rnd(-30, 30), vy: rnd(60, 180), life: rnd(0.45, 0.8), size: Math.random() < 0.3 ? 2 : 1, c: [1, 0.78, 0.4], glow: true, grav: 520 });   // embers that arc up and fall away
    if (!e.flying && this.room.solid(Math.floor(e.x), Math.floor(e.y - 0.3))) for (let i = 0; i < (kill ? 8 : 4); i++) { const sd = Math.random() < 0.5 ? -1 : 1; this.fx.add({ x: e.x * T + sd * rnd(4, 16), y: Math.floor(e.y) * T + T + 2, vx: sd * rnd(30, 90), vy: rnd(10, 40), life: rnd(0.35, 0.6), size: 3, c: [0.62, 0.58, 0.5], drag: 4, grav: -30, fadeShrink: true }); }   // a puff of dust off the ground under a struck walker
    if (res === 'kill') {
      this.hitstopT = 0.085; this.shake(0.32); this.fx.ring(x, y, 8, 54, acc, 0.3, 2);
      this.shatter(e, e.spr, e.sh.sheet, e.spr.frame, e.face, dirx, diry);
      this.dropLoot(e.x, e.cy, (e.spec.rosaries ? e.spec.rosaries[0] + e.spec.rosaries[1] * 5 : 0), e.spec.shellShards || 0, 0);
      sfx('growl', 0, 1.8); this.fx.wisps(x, y, 4, acc, true);
    } else { this.hitstopT = 0.045; this.shake(0.14); }
  }
  onBossHit(b, res, dirx, diry) {
    const x = this.player.x * T + Math.sign(b.x - this.player.x || 1) * 46, y = this.player.y * T + 34; const acc = colf(PAL[this.room.biome].acc);
    this.vfx(res === 'kill' ? 'Shot_Basic_Impact' : 'Shot_Rapid_Impact', x, y, { flip: dirx < 0, glow: 0.22 });
    this.gainSilk(11); sfx('hit', 0, true); this.fx.flash(x, y, 11, [1, 1, 1], 0.05, Math.atan2(diry, dirx || 1)); this.fx.burst(x, y, Math.atan2(diry, dirx || 1), 8, [1, 0.86, 0.52], 15, 40); this.fx.spark(x, y, Math.atan2(diry, dirx || 1), 14, [1, 0.9, 0.6], 380); this.fx.blood(x, y, Math.atan2(diry, dirx || 1), 12, acc);
    this.hitstopT = 0.05; this.shake(0.16); this.pulse(x, y, 130, [1, 0.86, 0.6], 0.8, 0.1);
    if (res === 'kill') this.bossKilled(b);
  }
  hitBreakable(gr, dirx, diry) {
    gr.hp--; const cx = (gr.x0 + gr.x1 + 1) / 2 * T, cy = (gr.y0 + gr.y1 + 1) / 2 * T; const rock = hex(this.room.meta.rim).map((v) => v / 255);
    this.shake(0.18); this.hitstopT = 0.04; this.fx.chunks(cx, cy, 8, [rock, rock.map((v) => v * 0.6)], 200, 120, 1.0, [2, 3]); sfx('chip', 0);
    if (gr.hp <= 0) {
      this.room.openGroup(gr); this.save.flags[gr.key] = 1; sfx('break', 0); this.shake(0.5); this.hitstopT = 0.08;
      for (const [x, y] of gr.cells) this.fx.chunks(x * T + 16, y * T + 16, 6, [rock, rock.map((v) => v * 0.6), rock.map((v) => v * 1.3)], 300, 200, 1.6, [2, 5]);
      this.fx.dust(cx, cy, 20, undefined, 3, 2); this.buildSpecialMesh(); writeSave(this.save);
    }
  }
  pullLever(L) {
    L.on = true; this.save.flags[L.L.key] = 1; sfx('lever'); this.shake(0.3); L.s.a.setSheet(this.propSheet(this.room.biome).leverOn.a); L.s.a.place(L.x * T, L.y * T, false);
    for (const gr of this.room.groups[LGATE]) if (gr.key === L.L.key) { this.room.openGroup(gr); for (const [x, y] of gr.cells) this.fx.dust(x * T + 16, y * T + 16, 3); }
    this.toast = { text: 'A GATE GRINDS OPEN', t: 0, dur: 2 }; this.buildSpecialMesh(); writeSave(this.save);
  }
  gainSilk(n) { const mx = this.save.silkMax || 99; const before = this.save.silk; this.save.silk = Math.min(mx, this.save.silk + n); if (Math.floor(before / 33) < Math.floor(this.save.silk / 33)) sfx('silk'); }
  shatter(e, spr, sheet, frame, face, dirx, diry, big) {
    // slice the sprite frame into pixel chunks that fly along the killing blow
    const cv = sheet.canvas; if (!cv) return; let px = sheet._px; if (!px) { px = sheet._px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height); }
    const cols = sheet.cols || 1; const fx0 = (frame % cols) * sheet.fw, fy0 = Math.floor(frame / cols) * sheet.fh; const step = big ? 4 : 3;
    const ox = spr.m.position.x - sheet.fw / 2, oy = spr.m.position.y + sheet.fh / 2; const flip = spr.u.flip.value > 0.5;
    for (let y = 0; y < sheet.fh; y += step) for (let x = 0; x < sheet.fw; x += step) {
      const sx = fx0 + (flip ? sheet.fw - 1 - x : x), i = ((fy0 + y) * cv.width + sx) * 4; if (px.data[i + 3] < 128) continue;
      const c = [px.data[i] / 255, px.data[i + 1] / 255, px.data[i + 2] / 255]; const wx = ox + x, wy = oy - y;
      const a = Math.atan2(wy - (oy - sheet.fh / 2), wx - (ox + sheet.fw / 2)); const v = rnd(60, big ? 420 : 300);
      this.fx.add({ x: wx, y: wy, vx: Math.cos(a) * v * 0.6 + dirx * rnd(120, 320), vy: Math.sin(a) * v * 0.6 + diry * 150 + rnd(80, 260), life: rnd(0.8, 1.8), size: step - 1 + (Math.random() < 0.3 ? 1 : 0), c, grav: 900, drag: 0.5, bounce: 0.35 });
      if (Math.random() < 0.18) this.fx.add({ x: wx, y: wy, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 80, life: rnd(0.2, 0.5), size: 2, c: [1, 1, 1], glow: true, drag: 3 });
    }
  }
  dropLoot(x, y, rosaries, shards) {
    let n = Math.min(24, rosaries); const big = rosaries > 24 ? Math.floor((rosaries - 20) / 5) : 0;
    for (let i = 0; i < n; i++) this.loot.push({ x, y, vx: rnd(-6, 6), vy: rnd(5, 13), kind: 'r', val: 1, t: 0 });
    for (let i = 0; i < big; i++) this.loot.push({ x, y, vx: rnd(-5, 5), vy: rnd(6, 12), kind: 'R', val: 5, t: 0 });
    for (let i = 0; i < Math.min(10, shards); i++) this.loot.push({ x, y, vx: rnd(-5, 5), vy: rnd(5, 11), kind: 's', val: 1, t: 0 });
  }
  updateLoot(dt) {
    const p = this.player; const r = this.room;
    for (const l of this.loot) {
      l.t += dt; const dx = p.x - l.x, dy = p.y + 0.9 - l.y; const d = Math.hypot(dx, dy);
      if (l.t > 0.45 && d < 3.2) { l.vx = approach(l.vx, dx / d * 18, 70 * dt); l.vy = approach(l.vy, dy / d * 18, 70 * dt); l.mag = true; }
      else { l.vy -= 40 * dt; }
      const nx = l.x + l.vx * dt, ny = l.y + l.vy * dt;
      if (!l.mag && r.solid(Math.floor(nx), Math.floor(l.y))) l.vx = -l.vx * 0.4; else l.x = nx;
      if (!l.mag && r.solid(Math.floor(l.x), Math.floor(ny))) { if (l.vy < 0) { if (l.vy < -4) sfx('rosary', 0); l.vy = Math.abs(l.vy) < 3 ? 0 : -l.vy * 0.45; l.vx *= 0.6; } else l.vy = 0; } else l.y = ny;
      if (d < 0.9 && l.t > 0.3) { l.dead = true; if (l.kind === 's') this.save.shards += 1; else this.save.rosaries += l.val; sfx('rosary', 0); this.hud.bump = 0.2; }
      if (l.t > 25) l.dead = true;
    }
    this.loot = this.loot.filter((l) => !l.dead);
  }
  castSpell(p) {
    sfx('spell'); this.shake(0.4); this.hitstopT = 0.06; const pk = !!(this.A.hero.vfx && this.A.hero.vfx.Shot_Big_Projectile); const c = pk ? [1, 0.38, 0.32] : [0.55, 0.95, 1.0];
    const a = { x: p.x + p.face * 0.6, y: p.y + 1.0, vx: p.face * 20, vy: 0, kind: 'tide', life: 0.65, t: 0, dmg: 15 + (this.save.needle || 0) * 6, hit: new Set(), face: p.face, c }; this.arrows.push(a);
    if (pk) { this.vfx('Shot_Big_Muzzle', p.x * T + p.face * 30, p.y * T + 36, { flip: p.face < 0, glow: 0.2 }); a.v = this.vfx('Shot_Big_Projectile', a.x * T, a.y * T, { flip: p.face < 0, loop: true, glow: 0.2 }); }   // the hero pack's own cast: muzzle burst at the hand, the big shot riding the projectile
    if (!pk) this.fx.flash(p.x * T + p.face * 20, p.y * T + 32, 30, c, 0.12); this.fx.ring(p.x * T, p.y * T + 32, 10, 70, c, 0.3, 2); this.pulse(p.x * T, p.y * T + 32, 260, c, pk ? 1.1 : 2, 0.4);
  }
  fireArrow(p, up) {
    sfx('bow'); const vx = up ? p.face * 6 : p.face * 30, vy = up ? 28 : 0;
    const a = { x: p.x + p.face * 0.5, y: p.y + 1.15, vx, vy, kind: 'arrow', life: 1.2, t: 0, dmg: Math.max(3, Math.round(NEEDLE[this.save.needle || 0] * 0.7)), hit: new Set(), face: p.face }; this.arrows.push(a);
    if (this.vfx('Shot_Arrow_Release', p.x * T + p.face * 24, p.y * T + 39, { flip: p.face < 0 }) && !up) a.v = this.vfx('Shot_Arrow_Projectile', a.x * T, a.y * T, { flip: p.face < 0, loop: true, glow: 0.22 });   // the pack's release flash at the bow hand and its arrow on a level shot
    this.fx.spark(p.x * T + p.face * 18, p.y * T + 36, up ? Math.PI / 2 : p.face > 0 ? 0 : Math.PI, 5, [1, 0.9, 0.7], 160, 0.12);
  }
  updateArrows(dt) {
    const r = this.room;
    for (const a of this.arrows) {
      a.t += dt; if (a.kind === 'arrow') a.vy -= 14 * dt; a.x += a.vx * dt; a.y += a.vy * dt;
      if (a.kind === 'tide') { if (Math.random() < (a.v ? 0.5 : 0.9)) this.fx.add({ x: a.x * T, y: a.y * T + rnd(-22, 22), vx: -a.face * rnd(40, 160), vy: rnd(-30, 60), life: 0.35, size: Math.random() < 0.4 ? 3 : 2, c: a.c || [0.5, 0.95, 1], glow: true, drag: 3 }); }
      if (a.v) { a.v.x = a.x * T; a.v.y = a.y * T; }
      if (r.solid(Math.floor(a.x), Math.floor(a.y)) && a.kind === 'arrow') { a.dead = true; sfx('arrowHit', 0); this.vfx('Shot_Arrow_Impact', a.x * T, a.y * T, { flip: a.vx < 0 }); this.fx.spark(a.x * T, a.y * T, a.vx > 0 ? Math.PI : 0, 6, [1, 0.9, 0.7], 180, 0.15); continue; }
      if (a.t > a.life) { a.dead = true; continue; }
      const hb = a.kind === 'tide' ? [a.x - 0.9, a.y - 1.0, a.x + 0.9, a.y + 1.0] : [a.x - 0.3, a.y - 0.25, a.x + 0.3, a.y + 0.25];
      const ov = (q) => q[0] < hb[2] && q[2] > hb[0] && q[1] < hb[3] && q[3] > hb[1];
      for (const e of this.enemies) { if (e.dead || a.hit.has(e) || !ov(e.box())) continue; a.hit.add(e); const res = e.hurt(a.dmg, sign(a.vx) || 1, 0, a.kind); if (res && res !== 'block') this.onEnemyHit(e, res, sign(a.vx), 0, a.dmg); this.vfx(a.kind === 'arrow' ? 'Shot_Arrow_Impact' : 'Shot_Big_Impact', e.x * T, e.cy * T, { flip: a.vx < 0, glow: 0.3 }); if (a.kind === 'arrow') { a.dead = true; break; } }
      if (this.boss && !this.boss.dead && !a.hit.has(this.boss) && ov(this.boss.box())) { a.hit.add(this.boss); const res = this.boss.hurt(a.dmg, sign(a.vx)); if (res) this.onBossHit(this.boss, res, sign(a.vx), 0); this.vfx(a.kind === 'arrow' ? 'Shot_Arrow_Impact' : 'Shot_Big_Impact', a.x * T, a.y * T, { flip: a.vx < 0, glow: 0.4 }); if (a.kind === 'arrow') a.dead = true; }
      if (a.kind === 'tide') { for (let ty = Math.floor(hb[1]); ty <= Math.floor(hb[3]); ty++) for (let tx = Math.floor(hb[0]); tx <= Math.floor(hb[2]); tx++) if (r.cell(tx, ty) === BRK) for (const gr of r.groups[BRK]) if (!gr.open && !a.hit.has(gr) && gr.cells.some(([cx, cy]) => cx === tx && cy === ty)) { a.hit.add(gr); this.hitBreakable(gr, sign(a.vx), 0); } }
    }
    for (const a of this.arrows) if (a.dead && a.v) { this.killVfx(a.v); if (a.kind === 'tide' && !a.hit.size) this.vfx('Shot_Big_Impact', a.x * T, a.y * T, { flip: a.vx < 0, glow: 0.4 }); }   // a spent shot bursts where it ends
    this.arrows = this.arrows.filter((a) => !a.dead);
  }
  // enemy projectiles and attack objects
  shoot(o) { o.t = 0; o.delay = o.delay || 0; this.shots.push(o); return o; }
  slamFx(x, y) {   // a boss landing: rock thrown up, flat light rays skimming the floor, a dust wall, a light pulse
    const X = x * T, Y = y * T; const rk = hex(this.room.meta.rim).map((v) => v / 255);
    this.fx.chunks(X, Y + 8, 18, [rk, rk.map((v) => v * 0.6), rk.map((v) => Math.min(1, v * 1.35))], 380, 460, 1.4, [2, 5]);
    for (const a of [0, Math.PI]) this.fx.add({ x: X + Math.cos(a) * 26, y: Y + 4, vx: 0, vy: 0, life: 0.2, size: 2, c: [1, 0.78, 0.45], glow: true, ray: [a, 8, 130, 4] });   // two amber rays skim the floor
    const ac = colf(PAL[this.room.biome].acc); const sp = BIOME_STYLE[this.room.biome].glow ? colf(BIOME_STYLE[this.room.biome].glow) : ac;
    for (let i = 0; i < 26; i++) { const a = rnd(0.25, Math.PI - 0.25); const v = rnd(60, 220); this.fx.add({ x: X + rnd(-50, 50), y: Y + rnd(2, 14), vx: Math.cos(a) * v * 0.7, vy: Math.sin(a) * v, life: rnd(0.7, 1.5), size: Math.random() < 0.3 ? 3 : 2, c: sp, glow: true, drag: 2.2, grav: -30 }); }   // spores shaken loose, drifting up
    this.fx.chunks(X, Y + 10, 10, [rk.map((v) => v * 0.45), rk.map((v) => v * 0.7), rk], 260, 520, 1.6, [3, 6]);   // heavy slabs of floor
    this.fx.dust(X - 60, Y, 14, undefined, 3, 1.6); this.fx.dust(X + 60, Y, 14, undefined, 3, 1.6); this.fx.ring(X, Y + 2, 10, 110, [1, 0.85, 0.6], 0.24, 2, 0.16);
  }
  shockwave(x, y, dmg, len) { for (const d of [-1, 1]) this.shoot({ x: x + d * 1.4, y: y + 0.5, vx: d * 11, vy: 0, r: 0.5, dmg, kind: 'wave', life: len / 11 }); }
  geyser(x, fy, dmg, ai) { this.shoot({ x, y: fy, vx: 0, vy: 0, r: 0.6, dmg, kind: 'geyser', life: 1.25, warnT: 0.65, ai }); }
  lance(x, y, dir, dmg) { this.shoot({ x, y, vx: 0, vy: 0, r: 0.3, dmg, kind: 'lance', life: 1.6, warnT: 0.6, dir }); }
  updateShots(dt) {
    const r = this.room; const p = this.player; const pb = [p.x - MV.W / 2 + 0.08, p.y + 0.1, p.x + MV.W / 2 - 0.08, p.y + MV.H - 0.15];
    for (const s of this.shots) {
      if (s.delay > 0) { s.delay -= dt; if (s.warn && Math.random() < 0.3) this.fx.add({ x: s.x * T + rnd(-6, 6), y: s.y * T, vx: 0, vy: -60, life: 0.4, size: 1, c: [0.7, 0.65, 0.6], grav: 200 }); continue; }
      s.t += dt; if (s.t > s.life) { s.dead = true; continue; }
      if (s.kind === 'geyser') { const live = s.t > s.warnT; if (!live && Math.random() < 0.5) this.fx.add({ x: s.x * T + rnd(-14, 14), y: s.y * T, vx: rnd(-10, 10), vy: rnd(40, 120), life: 0.3, size: 2, c: s.ai === 'boss_matron' ? [1, 0.6, 0.85] : [0.55, 0.95, 1], glow: true }); if (live && !s.boomed) { s.boomed = true; this.shake(0.3); sfx('spell'); this.pulse(s.x * T, s.y * T + 60, 180, [0.6, 0.95, 1], 1.4, 0.4); } if (live && s.t < s.warnT + 0.45) { for (let i = 0; i < 6; i++) this.fx.add({ x: s.x * T + rnd(-16, 16), y: s.y * T + rnd(0, 20), vx: rnd(-20, 20), vy: rnd(300, 520), life: 0.35, size: Math.random() < 0.5 ? 3 : 2, c: s.ai === 'boss_matron' ? [1, 0.7, 0.9] : [0.6, 0.97, 1], glow: true, drag: 2 }); if (pb[0] < s.x + 0.8 && pb[2] > s.x - 0.8 && pb[1] < s.y + 5 && pb[3] > s.y) p.hurt(s, s.dmg, sign(p.x - s.x) || 1); } continue; }
      if (s.kind === 'lance') { const live = s.t > s.warnT; if (!live) { if (Math.random() < 0.5) this.fx.add({ x: s.x * T, y: s.y * T + rnd(-6, 6), vx: s.dir * 60, vy: 0, life: 0.2, size: 2, c: [0.75, 0.9, 1], glow: true }); continue; } if (!s.go) { s.go = true; s.vx = s.dir * 26; sfx('dash'); } s.x += s.vx * dt; if (pb[0] < s.x + 1.2 && pb[2] > s.x - 1.2 && pb[1] < s.y + 0.3 && pb[3] > s.y - 0.3) p.hurt(s, s.dmg, s.dir); if (r.solid(Math.floor(s.x + s.dir * 1.2), Math.floor(s.y)) && s.t > s.warnT + 0.1) { s.dead = true; this.fx.spark(s.x * T, s.y * T, s.dir > 0 ? Math.PI : 0, 10, [0.8, 0.95, 1], 260); this.shake(0.15); } continue; }
      if (s.home) { const dx = p.x - s.x, dy = p.y + 1 - s.y, d = Math.hypot(dx, dy) || 1; if (s.t < 1.4) { s.vx = approach(s.vx, dx / d * s.home, 9 * dt); s.vy = approach(s.vy, dy / d * s.home, 9 * dt); } }
      if (s.grav) s.vy -= s.grav * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.kind === 'wave') { const fy = Math.floor(s.y - 0.6); if (!r.solid(Math.floor(s.x), fy) || r.solid(Math.floor(s.x), Math.floor(s.y))) { s.dead = true; continue; } if (Math.random() < 0.8) this.fx.add({ x: s.x * T + rnd(-8, 8), y: (fy + 1) * T, vx: rnd(-20, 20), vy: rnd(60, 160), life: 0.3, size: 2, c: [0.85, 0.75, 0.6], grav: 300 }); for (let i = 0; i < 2; i++) this.fx.add({ x: s.x * T + rnd(-10, 10), y: (fy + 1) * T + 1, vx: -sign(s.vx) * rnd(10, 40), vy: rnd(140, 300), life: rnd(0.1, 0.2), size: 2, c: [1, 0.88, 0.6], glow: true, streak: true, sl: 2, drag: 7 }); }   // the crest: sparks and grit kicked up as it rolls
      else if (r.solid(Math.floor(s.x), Math.floor(s.y))) { s.dead = true; this.splash(s); continue; }
      const rr = s.kind === 'wave' ? 0.6 : s.r; const hy = s.kind === 'wave' ? 1.1 : rr;
      if (pb[0] < s.x + rr && pb[2] > s.x - rr && pb[1] < s.y + hy && pb[3] > s.y - (s.kind === 'wave' ? 0.6 : rr)) { if (p.hurt(s, s.dmg, sign(s.vx) || sign(p.x - s.x) || 1) && s.kind !== 'wave') { s.dead = true; this.splash(s); } }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }
  splash(s) { const c = this.shotCol(s); this.fx.spark(s.x * T, s.y * T, Math.PI / 2, 8, c, 160, 0.3); if (s.kind === 'rock' || s.kind === 'icicle') { this.fx.chunks(s.x * T, s.y * T, 5, [[0.5, 0.48, 0.45], [0.35, 0.33, 0.3]], 140, 120, 0.8, [2, 3]); sfx('chip', 0); } }
  shotCol(s) { const P = PAL[this.room.biome]; return s.kind === 'glob' ? colf(P.acc) : s.kind === 'orb' ? colf(P.acc) : s.kind === 'bolt' ? colf(P.eye) : s.kind === 'shard' ? [0.85, 0.65, 1] : s.kind === 'icicle' ? [0.8, 0.95, 1] : [0.9, 0.8, 0.65]; }
  drawShots(put, glow) {
    for (const s of this.shots) {
      if (s.delay > 0 || s.kind === 'geyser' || s.kind === 'wave') continue; const c = this.shotCol(s); const x = s.x * T, y = s.y * T;
      if (s.kind === 'lance') { if (s.t < s.warnT) continue; if (glow) for (let i = -36; i <= 36; i += 2) put(x + i, y, [0.75, 0.92, 1], 2, 1); else for (let i = -40; i <= 40; i += 2) put(x + i, y + (Math.abs(i) > 30 ? 0 : 0), [0.85, 0.95, 1], 3, 1); continue; }
      const r = s.r * T;
      if (s.kind === 'rock' || s.kind === 'icicle') { if (!glow) for (let yy = -r; yy <= r; yy += 2) for (let xx = -r; xx <= r; xx += 2) if (xx * xx + yy * yy <= r * r) put(x + xx, y + yy, yy > 0 ? c : c.map((v) => v * 0.6), 2, 1); continue; }
      if (glow) { for (let yy = -r; yy <= r; yy += 2) for (let xx = -r; xx <= r; xx += 2) { const d = (xx * xx + yy * yy) / (r * r); if (d <= 1) put(x + xx, y + yy, d < 0.35 ? [1, 1, 1] : c, 2, 1); } put(x - s.vx * 0.8, y - s.vy * 0.8, c, 2, 0.6); }
    }
    if (glow) {
      for (const a of this.arrows) {
        const x = a.x * T, y = a.y * T;
        if (a.v) continue; if (a.kind === 'arrow') { const sp = Math.hypot(a.vx, a.vy) || 1; for (let i = 0; i < 9; i++) put(x - a.vx / sp * i * 2, y - a.vy / sp * i * 2, i < 2 ? [1, 1, 1] : [1, 0.85, 0.55], 2, 1 - i / 10); }
        else { const k = 1 - a.t / a.life; for (let yy = -34; yy <= 34; yy += 2) { const w = (1 - Math.abs(yy) / 36) * 22; for (let xx = -w; xx <= 4; xx += 2) put(x + xx * a.face, y + yy, xx > -4 ? [1, 1, 1] : [0.45, 0.9, 1], 2, k); } }
      }
      // grapple tether
      const p = this.player; if (p.grap) { const a = p.grap.a; const x0 = p.x * T, y0 = p.y * T + 36, x1 = a.x * T, y1 = a.y * T; const k = Math.min(1, p.grap.t / p.grap.shoot); const ex = lerp(x0, x1, k), ey = lerp(y0, y1, k); const n = Math.ceil(Math.hypot(ex - x0, ey - y0) / 2); for (let i = 0; i <= n; i++) put(lerp(x0, ex, i / n), lerp(y0, ey, i / n), [0.85, 0.65, 1], 1, 1); put(ex, ey, [1, 1, 1], 3, 1); }
      // loot glints
      for (const l of this.loot) { const c = l.kind === 's' ? [0.9, 0.95, 1] : l.kind === 'R' ? [1, 0.85, 0.4] : [1, 0.78, 0.35]; put(l.x * T, l.y * T + 2, c, l.kind === 'R' ? 3 : 2, 0.9); }
      // shade
      if (this.shade) { const s = this.shade; for (let i = 0; i < 10; i++) { const a = this.time * 2 + i * 0.63; put(s.x * T + Math.cos(a) * 12, s.y * T + Math.sin(a * 1.3) * 16, [0.6, 0.5, 1], 2, 0.8); } }
    } else {
      for (const l of this.loot) { const c = l.kind === 's' ? [0.75, 0.8, 0.9] : [0.95, 0.75, 0.3]; put(l.x * T, l.y * T, c, l.kind === 'R' ? 4 : 3, 1); }
      for (const a of this.arrows) if (a.kind === 'arrow' && !a.v) { const sp = Math.hypot(a.vx, a.vy) || 1; for (let i = 0; i < 12; i++) put(a.x * T - a.vx / sp * i * 2, a.y * T - a.vy / sp * i * 2, i < 2 ? [0.8, 0.8, 0.85] : [0.55, 0.38, 0.22], 2, 1); }
      if (this.shade) { const s = this.shade; for (let yy = -14; yy <= 14; yy += 2) for (let xx = -8; xx <= 8; xx += 2) if ((xx * xx) / 64 + (yy * yy) / 196 <= 1) put(s.x * T + xx, s.y * T + yy + Math.sin(this.time * 2) * 3, [0.08, 0.06, 0.12], 2, 1); }
    }
  }
  contactDamage() {
    const p = this.player; if (p.invul > 0) return; const pb = [p.x - MV.W / 2 + 0.1, p.y + 0.1, p.x + MV.W / 2 - 0.1, p.y + MV.H - 0.2];
    const ov = (q, s = 0.15) => q[0] + s < pb[2] && q[2] - s > pb[0] && q[1] + s < pb[3] && q[3] - s > pb[1];
    for (const e of this.enemies) { if (e.dead || e.spawnT > 0 || e.kb > 0) continue; if (ov(e.box())) { p.hurt(e, e.contact, sign(p.x - e.x) || 1); return; } if (e.atkBox && ov(e.atkBox, 0)) { p.hurt(e, e.contact, sign(p.x - e.x) || 1); return; } }
    const b = this.boss; if (b && !b.dead && b.state !== 'intro' && b.fade < 0.5) { if (ov(b.box(), 0.3)) { p.hurt(b, b.atkBox ? b.atkDmg : b.contact, sign(p.x - b.x) || 1); return; } if (b.atkBox && ov(b.atkBox, 0)) p.hurt(b, b.atkDmg, sign(p.x - b.x) || 1); }
  }
  updateHazardFx(dt) {
    for (const [x, y] of this.steamCells || []) if (Math.random() < dt * 8) this.fx.add({ x: x * T + rnd(6, 26), y: y * T + 20, vx: rnd(-10, 10), vy: rnd(70, 140), life: rnd(0.6, 1.1), size: Math.random() < 0.5 ? 3 : 2, c: [0.8, 0.78, 0.75], grav: -20, drag: 1, fadeShrink: true });
    for (const [x, y] of this.zapCells || []) if (Math.random() < dt * 6) { const a = rnd(0, 6.28); let px = x * T + 16, py = y * T + 22; for (let i = 0; i < 6; i++) { px += Math.cos(a) * 4 + rnd(-3, 3); py += Math.sin(a) * 4 + rnd(-3, 3); this.fx.add({ x: px, y: py, vx: 0, vy: 0, life: 0.07, size: 1, c: [0.7, 0.9, 1], glow: true }); } }
  }
  shake(a) { this.trauma = Math.min(1.2, this.trauma + a); }
  pulse(x, y, r, c, i, life) { this.pulses.push({ x, y, r, c, i, life, t: 0 }); }
  lineClear(x0, y0, x1, y1) { const r = this.room; const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2); for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (r.solid(Math.floor(x), Math.floor(y))) return false; } return true; }

  // ---------------- hero events ----------------
  onJump(p, kind) {
    if (kind === 'double') { sfx('dj'); if (this.vfx('AirJump_Ring', p.x * T, p.y * T, { z: 117, glow: 0.35 })) return; const c = [0.85, 0.9, 1]; this.fx.ring(p.x * T, p.y * T + 4, 4, 26, c, 0.22, 1); for (let i = 0; i < 10; i++) { const a = Math.PI * (1.15 + 0.7 * i / 9); this.fx.add({ x: p.x * T, y: p.y * T, vx: Math.cos(a) * 140, vy: Math.sin(a) * 90, life: 0.3, size: 2, c, glow: true, drag: 4 }); } }
    else if (kind === 'wall') { sfx('wall'); this.fx.dust(p.x * T - p.face * -10, p.y * T + 20, 5, undefined, 0.6); }
    else { sfx('jump'); if (!this.vfx('Dust_Jump', p.x * T, p.y * T, { z: 117, lit: 1, glow: 0 })) this.fx.dust(p.x * T, p.y * T, 4, undefined, 0.6, 0.5); }
  }
  onLand(p, v) { const k = clamp(v / 30, 0, 1); sfx('land', 0, k); if (k > 0.3) { if (!this.vfx('Dust_Land', p.x * T, p.y * T, { z: 117, lit: 1, glow: 0 }) || k > 0.75) this.fx.dust(p.x * T, p.y * T, Math.round(4 + k * 10), undefined, 0.6 + k); if (k > 0.75) this.shake(0.12); } }
  onDash(p) { sfx('dash'); if (!(p.ground && this.vfx('Dust_Dash', p.x * T, p.y * T, { z: 117, lit: 1, glow: 0, flip: p.dashDir < 0 }))) this.fx.dust(p.x * T - p.dashDir * 8, p.y * T + 4, 6, undefined, 0.8); this.fx.ring(p.x * T, p.y * T + 30, 4, 24, [0.7, 0.9, 1], 0.15, 1); }
  onClamber() { sfx('step'); }
  onLedge(p, k) { sfx('step'); if (k === 'grab') this.fx.sparks && this.vfx('Dust_Land', p.ledge.x * T, p.ledge.y * T, { z: 117, lit: 1, glow: 0 }); }
  // The hero pack's standalone effects (hero.json vfx): pooled sprite pairs, a crisp core in the albedo pass plus the painted glow added on top.
  vfx(name, x, y, o = {}) {   // x, y: world px of the effect's anchor. Returns the instance (move it by setting .x/.y), or null without the pack
    const V = this.A.hero.vfx, sh = V && V[name]; if (!sh) return null;
    let q = this.vfxPool.find((s) => !s.on);
    if (!q) { if (this.vfxPool.length >= 20) return null; q = { a: this.R.sprite(sh, { z: 123, lit: 2, occlude: false }), g: this.R.sprite(sh, { glow: true, z: 213, glowMul: 0.3 }) }; this.vfxPool.push(q); }
    q.a.setSheet(sh); q.g.setSheet(sh); q.a.z = o.z ?? 123; q.a.u.lit.value = o.lit ?? 2; q.g.u.glowMul.value = q.glow = o.glow ?? 0.3;
    q.on = true; q.sh = sh; q.t = 0; q.f = 0; q.x = x; q.y = y; q.flip = !!o.flip; q.loop = o.loop ?? sh.loop; return q;
  }
  killVfx(q) { q.on = false; q.a.show(false); q.g.show(false); }
  clearVfx() { for (const q of this.vfxPool) this.killVfx(q); this.focA = null; this.focN = false; }
  updateVfx(dt) { for (const q of this.vfxPool) { if (!q.on) continue; q.t += dt; let f = Math.floor(q.t / q.sh.dt); if (f >= q.sh.n) { if (q.loop) f %= q.sh.n; else { this.killVfx(q); continue; } } q.f = f; } }
  drawVfx() { for (const q of this.vfxPool) { if (!q.on) continue; q.a.setFrame(q.f); q.a.place(Math.round(q.x), Math.round(q.y), q.flip); q.a.show(true); if (q.glow > 0) { q.g.setFrame(q.f); q.g.place(Math.round(q.x), Math.round(q.y), q.flip); q.g.show(true); } else q.g.show(false); } }
  heroParticles(dt) {   // the hero's own particles: footfall dust, dash embers, wall-slide grit, a faint ember now and then off the cloak
    const p = this.player; if (this.dead || !p) return; const X = p.x * T, Y = p.y * T; const red = [1, 0.32, 0.26];
    if (p.ground && Math.abs(p.vx) > 4 && !(p.dashT > 0)) { this.stepT = (this.stepT ?? 0) - dt; if (this.stepT <= 0) { this.stepT = 0.25; this.fx.dust(X - p.face * 4, Y + 1, 2, undefined, 0.35, 0.35); } } else this.stepT = 0.05;
    if (p.dashT > 0) for (let i = 0; i < 2; i++) this.fx.add({ x: X - p.dashDir * rnd(4, 14), y: Y + rnd(14, 46), vx: -p.dashDir * rnd(40, 120), vy: rnd(-10, 30), life: rnd(0.25, 0.5), size: Math.random() < 0.3 ? 2 : 1, c: red, glow: true, drag: 3 });
    if (p.wall && p.vy < -2) { this.wallT = (this.wallT ?? 0) - dt; if (this.wallT <= 0) { this.wallT = 0.07; this.fx.add({ x: X + p.wall * 9, y: Y + rnd(30, 44), vx: -p.wall * rnd(10, 40), vy: rnd(10, 40), life: rnd(0.3, 0.5), size: 1, c: [0.75, 0.7, 0.62], grav: 200, drag: 2 }); } }
    const foc = p.focusT > 0;   // focusing (heal): the pack's aura rises around the hero; the burst plays when the mask comes back (onHeal)
    if (foc) { if (!this.focA || !this.focA.on) this.focA = this.vfx('Aura_Loop', X, Y, { z: 117, loop: true, glow: 0.55 }); this.focN = true; if (this.focA) { this.focA.x = X; this.focA.y = Y; } }
    else if (this.focN) { this.focN = false; if (this.focA) this.killVfx(this.focA); this.focA = null; }
    this.cloakT = (this.cloakT ?? 0.4) - dt; if (this.cloakT <= 0) { this.cloakT = rnd(0.35, 0.8); this.fx.add({ x: X + rnd(-8, 8), y: Y + rnd(10, 50), vx: rnd(-6, 6) - p.vx * 3, vy: rnd(12, 26), life: rnd(0.8, 1.5), size: 1, c: red, glow: true, drag: 0.5 }); }
  }
  onSlash(p, atk) { sfx('slash', 0); const pk = this.A.hero.pack; if (!pk) this.fx.slash(p.x * T, p.y * T, atk.dir, atk.face, atk.combo); if (this.heroSpr) this.fx.ghost(this.heroSpr.frame, Math.round(p.x * T - atk.face * 7), Math.round(p.y * T), p.face < 0, pk ? [1, 0.45, 0.4] : [0.55, 0.75, 1], 0.4, 0.1); }   // the hero pack draws its own arcs
  onGrapple(p, a) { sfx('grapple'); setTimeout(() => sfx('grappleGo'), 70); }
  onGrappleMiss(p) { sfx('ui'); }
  onGrappleEnd(p) { this.fx.ring(p.x * T, p.y * T + 30, 4, 30, [0.85, 0.65, 1], 0.2, 1); }
  onStand() {}
  onHeal() { sfx('heal'); this.vfx('Power_Burst', this.player.x * T, this.player.y * T, { glow: 0.4 }); this.vfx('Charge_Release', this.player.x * T + this.player.face * 6, this.player.y * T + 34, { glow: 0.35 }); this.fx.ring(this.player.x * T, this.player.y * T + 30, 6, 60, [1, 0.95, 0.75], 0.4, 2); this.whiteFlash = 0.15; this.flashCol = [1, 0.95, 0.8]; this.pulse(this.player.x * T, this.player.y * T + 30, 200, [1, 0.9, 0.7], 1.5, 0.5); }
  onNotice(e) { if (Math.random() < 0.7) sfx(e.flying ? 'screech' : 'growl', clamp((e.x - this.player.x) / 15, -1, 1), e.ai === 'knight' ? 0.7 : 1.3); e.noticeT = 0.6; }
  onBlock(e) { sfx('parry'); this.fx.spark(e.x * T + e.face * 14, e.cy * T + 6, e.face > 0 ? 0 : Math.PI, 14, [1, 0.95, 0.75], 300, 0.2); this.player.vx = -e.face * -1 * 0; this.player.vx = sign(this.player.x - e.x) * 9; this.hitstopT = 0.07; this.shake(0.2); }
  onHazard(p) {
    const room = this.room; const h = room.hzAt ? room.hzAt.get(Math.floor(p.x) + ',' + Math.floor(p.y + 0.3)) || 'SPIKES' : 'SPIKES';
    const dmg = HAZ_DMG[h] || 1; sfx('hazard'); this.damage(dmg, true);
    if (this.save.masks <= 0) return;
    this.hitstopT = 0.15; this.player.frozen = 0.5; this.player.invul = 1.3;
    const m = this.lastTrig || p.lastSafe; const tx = m.x + 0.5, ty = m.y;
    this.trans = { phase: 'out', t: 0, dur: 0.35, then: () => { p.x = m === p.lastSafe ? m.x : tx; p.y = ty; p.vx = 0; p.vy = 0; this.fixFloor(p); this.snapCamera(); } };
  }
  onPlayerHurt(p, dmg, src) {
    sfx('hurt'); this.damage(dmg, false); this.hitstopT = 0.18; this.shake(0.6); this.whiteFlash = 0.5; this.flashCol = [1, 1, 1];
    this.fx.flash(p.x * T, p.y * T + 30, 24, [1, 1, 1], 0.1); this.fx.streaks(p.x * T, p.y * T + 30, 12, [1, 1, 1], 70, 0.12); this.fx.blood(p.x * T, p.y * T + 30, Math.PI / 2, 14, [0.12, 0.1, 0.14]);
  }
  damage(n, hazard) { const sv = this.save; sv.masks = Math.max(0, sv.masks - n); this.hud.hurtT = 0.5; if (sv.masks <= 0) this.die(); }
  die() {
    const p = this.player; this.dead = true; this.deathT = 0; sfx('kill'); this.slowmo = 0.3; this.slowT = 1; this.shake(1);
    this.shatter(p, this.heroSpr, this.A.hero.sheet, this.heroSpr.frame, p.face, 0, 1, true); this.heroSpr.show(false); this.heroGlow.show(false);
    const sv = this.save; sv.deaths++; if (sv.rosaries > 0) sv.shade = { room: this.room.id, x: p.lastSafe ? p.lastSafe.x : p.x, y: p.lastSafe ? p.lastSafe.y : p.y, rosaries: sv.rosaries }; sv.rosaries = 0;
  }
  updateDeath(dt) {
    this.deathT += dt; if (this.deathT > 2.2 && !this.trans) {
      this.trans = { phase: 'out', t: 0, dur: 0.6, then: () => { const sv = this.save; sv.masks = sv.maxMasks; sv.silk = 0; this.dead = false; this.player.invul = 0; this.player.hurtT = 0; this.heroSpr.show(true); this.heroGlow.show(true); this.arena = null; this.loadRoom(sv.bench.room, { bench: true }); writeSave(sv); } };
    }
  }
  updateShade(dt) { const s = this.shade; s.t += dt; const p = this.player; if (Math.abs(p.x - s.x) < 1 && Math.abs(p.y + 1 - s.y) < 1.6) this.collectShade(); }
  collectShade() { const sv = this.save; if (!sv.shade) return; sv.rosaries += sv.shade.rosaries; this.toast = { text: 'ROSARIES RECOVERED  +' + sv.shade.rosaries, t: 0, dur: 2.2 }; this.fx.ring(this.shade.x * T, this.shade.y * T, 6, 70, [0.6, 0.5, 1], 0.5, 2); sfx('heal'); sv.shade = null; this.shade = null; writeSave(sv); }

  // ---------------- camera ----------------
  camTarget() {
    const p = this.player; const r = this.room; const hw = 15, hh = 540 / 64;
    this.lookAhead = approach(this.lookAhead || 0, p.face * (Math.abs(p.vx) > 1 ? 2.2 : 1.2), 0.06);
    let tx = p.x + this.lookAhead, ty = p.y + 2.2;   // Silksong-style framing: the hero sits just below the middle of the frame, so ceilings and the space above read as clearly as the floor
    if (p.ground && this.input.held('down') && Math.abs(p.vx) < 0.5) { this.lookDownT = (this.lookDownT || 0) + 1 / 60; if (this.lookDownT > 0.45 && !(this.cam.box && this.cam.box.nd)) ty -= 5; } else this.lookDownT = 0;
    if (!p.ground && p.vy < -14) ty -= 2.5;
    let box = null, ba = 1e9; for (const c of r.cams) { const b = c.b; if (p.x >= b[0] && p.x <= b[2] + 1 && p.y + 0.5 >= b[1] && p.y + 0.5 <= b[3] + 1) { const a = (b[2] - b[0]) * (b[3] - b[1]); if (a < ba) { ba = a; box = c; } } }
    if (box) this.cam.box = box; const cb = this.cam.box;
    if (this.arena && this.arena.box) { const b = this.arena.box; const cx = (b[0] + b[2] + 1) / 2, cy = (b[1] + b[3] + 1) / 2; if (b[2] - b[0] + 1 <= 31) tx = cx; if (b[3] - b[1] + 1 <= 17.5) ty = cy; }
    const padB = 2.6;   // tiles of ground the camera may show below the room's bottom row, so the action sits mid-frame
    if (cb) { const c = cb.cam; if (c[0] != null) tx = Math.max(tx, c[0]); if (c[2] != null) tx = Math.min(tx, c[2]); if (c[1] != null) ty = Math.max(ty, c[1] <= hh + 0.6 ? c[1] - padB : c[1]); if (c[3] != null) ty = Math.min(ty, c[3]); }
    ty = Math.min(ty, p.y + hh - 2.3);   // keep the hero's feet at least ~14% up the frame even inside a locked beat
    tx = r.W <= 30 ? r.W / 2 : clamp(tx, hw, r.W - hw); ty = r.H <= 16.875 ? clamp(ty, r.H / 2 - padB, r.H / 2) : clamp(ty, hh - padB, r.H - hh);
    return [tx, ty];
  }
  snapCamera() { this.cam.box = null; const [x, y] = this.camTarget(); this.cam.x = x; this.cam.y = y; }
  updateCamera(dt) { const [tx, ty] = this.camTarget(); const k = 1 - Math.exp(-dt * 7); const ky = 1 - Math.exp(-dt * (this.player.vy < -14 ? 12 : 6)); this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * ky; }

  // ---------------- render ----------------
  render(dt) {
    const R = this.R; const p = this.player; const room = this.room; const A = this.A;
    const sh = this.trauma * this.trauma; const ox = (Math.random() * 2 - 1) * sh * 10, oy = (Math.random() * 2 - 1) * sh * 8;
    R.camX = Math.round(this.cam.x * T - 480 + ox); R.camY = Math.round(this.cam.y * T - 270 + oy);
    room.updateLayers(R.camX, R.camY); room.updateFg(R.camX, R.camY);
    { const bd = this.boss && !this.boss.dead ? 1 : 0; this.bossDim = (this.bossDim || 0) + (bd - (this.bossDim || 0)) * Math.min(1, dt * 1.5);   // during a boss fight the backdrop sinks a step, so the boss owns the frame
      for (const L of room.layers) { if (L.baseDim == null) L.baseDim = L.u.dim.value; L.u.dim.value = L.baseDim * (1 - 0.3 * this.bossDim); } }
    // hero
    const fr = p.frame(A.hero.anims); this.heroSpr.setFrame(fr); this.heroGlow.setFrame(fr); this.heroBloom.setFrame(fr); this.heroBloom.show(this.heroSpr.vis);
    let hx = Math.round(p.x * T), hy = Math.round(p.y * T); if (p.ledge) { const la = A.hero.anims[p.anim], o = la && la.off && la.off[fr - la.start]; if (o) { hx = Math.round(p.ledge.x * T) + p.ledge.side * o[0]; hy = Math.round(p.ledge.y * T) + o[1]; } }   // ledge frames hang off the held corner, not the feet
    this.heroSpr.place(hx, hy, p.face < 0); this.heroGlow.place(hx, hy, p.face < 0); this.heroBloom.place(hx, hy, p.face < 0);
    if (this.heroFxA) { const fm = this.dead ? null : A.hero.fx.map[fr]; for (const q of [this.heroFxA, this.heroFxG]) { if (fm == null) { if (q.vis) q.show(false); continue; } q.setFrame(fm); q.place(hx, hy, p.face < 0); q.show(true); } }
    this.drawVfx();
    { let fy = Math.floor(p.y + 0.01); for (let k = 0; k < 5 && fy > 0 && !room.solid(Math.floor(p.x), fy - 1); k++) fy--; const hgt = p.y - fy;   // shadow on the floor below, shrinking with height
      if (hgt < 4 && !this.dead && room.solid(Math.floor(p.x), fy - 1)) { this.heroShadow.setFrame(hgt < 0.3 ? 0 : hgt < 2 ? 1 : 2); this.heroShadow.place(hx, fy * T + 1, false); this.heroShadow.show(true); } else this.heroShadow.show(false); }
    const blink = p.invul > 0 && !this.dead && Math.floor(this.time * 20) % 2 === 0; this.heroSpr.u.dissolve.value = blink ? 0.6 : 0; this.heroSpr.u.flash.value = p.hurtT > 0.45 ? 1 : 0; this.heroSpr.u.flashCol.value.set(1, 1, 1);
    if ((p.dashT > 0 || p.grap) && Math.floor(this.time * 60) % 2 === 0) this.fx.ghost(fr, hx, hy, p.face < 0, p.grap ? [0.8, 0.55, 1] : [0.4, 0.8, 1], 0.55, 0.2);
    // enemies
    for (const e of this.enemies) {
      if (!e.spr) continue; const a = e.sh.anims[e.anim] || e.sh.anims[Object.keys(e.sh.anims)[0]]; let i = Math.floor(e.animT * a.fps); i = a.loop ? i % a.n : Math.min(i, a.n - 1); let f = a.start + i;
      let ex = Math.round(e.x * T), ey = Math.round(e.y * T), flip = e.face < 0;
      if (e.ai === 'wallcrawler' && e.n) { const [nx, ny] = e.n; const [tx2, ty2] = e.tg; const cross = tx2 * ny - ty2 * nx; const mirror = cross < 0; const t2 = mirror ? [-tx2, ty2] : [tx2, ty2]; const k = t2[0] === 1 ? 0 : t2[1] === 1 ? 1 : t2[0] === -1 ? 2 : 3; f = e.sh.rotStarts[k] + (f - a.start) % a.n + a.start; flip = mirror; const k2 = Math.min(1, e.prog); const fx2 = e.from[0] + (e.to[0] - e.from[0]) * k2, fy2 = e.from[1] + (e.to[1] - e.from[1]) * k2; const off = e.sh.h / 2 - 16; ex = Math.round((fx2 + 0.5) * T - nx * off); ey = Math.round((fy2 + 0.5) * T - ny * off); }
      e.spr.setFrame(f); e.gspr.setFrame(f); e.spr.place(ex, ey, flip); e.gspr.place(ex, ey, flip);
      e.spr.u.flash.value = clamp(e.flash / 0.09, 0, 1) ** 0.7;   // blanches on the hit frame, fades over the next few e.spr.u.flashCol.value.set(1, 1, 1); e.spr.u.dissolve.value = e.spawnT > 0 ? Math.min(1, e.spawnT / 0.6) : e.fade || 0; e.gspr.u.alpha.value = 1 - (e.fade || 0);
      const warn = e.state === 'windup' || e.state === 'leapWind' || e.state === 'crouch'; e.spr.u.tint.value.set(warn ? 1.25 : 1, warn ? 1.15 : 1, warn ? 1.15 : 1);
    }
    const b = this.boss; if (b && b.shadow) { const fy = b.dead ? null : b.floorY(b.x); const hgt = fy == null ? 99 : b.y - fy; if (hgt < 7 && !(b.fade > 0.5)) { b.shadow.setFrame(hgt < 1.5 ? 0 : hgt < 4 ? 1 : 2); b.shadow.place(Math.round(b.x * T), fy * T + 1, false); b.shadow.show(true); } else b.shadow.show(false); }
    if (b && b.spr) { const f = this.bossFrame(b); b.spr.setFrame(f); b.gspr.setFrame(f); const bx = Math.round(b.x * T), by = Math.round(b.y * T); b.spr.place(bx, by, b.face < 0); b.gspr.place(bx, by, b.face < 0); b.spr.u.flash.value = clamp(b.flash / 0.08, 0, 1) ** 0.7; b.spr.u.dissolve.value = b.fade || 0; b.gspr.u.alpha.value = 1 - (b.fade || 0); const warn = b.state !== 'idle' && b.sub === 0 && b.st < 0.7; b.spr.u.tint.value.set(warn ? 1.2 : 1, warn ? 1.12 : 1, warn ? 1.12 : 1); }
    // interactables bob
    for (const it of this.interact) if (it.spr && !it.done && it.kind !== 'token') { const y = it.y * T + 14 + Math.round(Math.sin(this.time * 2 + (it.bob || 0)) * 3); it.spr.a.place(it.x * T, y, false); it.spr.g.place(it.x * T, y, false); }
    // lights
    const lights = []; const t = this.time;
    const wk = room.rd.dark ? 0.75 : 0.55; const hc = this.look.heroCol.map((v, i) => v * (1 - wk) + [1, 0.7, 0.4][i] * wk); const hk = 0.35 + this.look.heroA * 0.9; lights.push({ x: p.x * T - p.face * 6, y: p.y * T + 26, r: room.rd.dark ? 300 : 240, c: hc, i: hk * (room.rd.dark ? 1.3 : 0.95), core: 0.4 });
    if (!this.dead) lights.push({ x: p.x * T, y: p.y * T + 36, r: 105, c: [1, 0.88, 0.8], i: 0.13, core: 0, air: 1.4 });   // a soft haze of light in the air around the hero (t^3 falloff: no visible rim)
    for (const L of room.lights) lights.push({ x: L.x, y: L.y, r: L.r, c: L.c, i: L.i * (1 + Math.sin(t * 7 + (L.flick || 0)) * 0.04 + Math.sin(t * 13.3 + (L.flick || 0) * 2) * 0.03), core: 0.7, air: L.air || 0 });
    for (const pl of this.pulses) { pl.t += dt; const k = 1 - pl.t / pl.life; if (k > 0) lights.push({ x: pl.x, y: pl.y, r: pl.r, c: pl.c, i: pl.i * k * k, core: 1 }); }
    this.pulses = this.pulses.filter((q) => q.t < q.life);
    for (const e of this.enemies) if (!e.dead) lights.push({ x: e.x * T, y: e.cy * T, r: 60, c: colf(PAL[room.biome].eye), i: 0.25, core: 0.2, self: e });
    for (const s of this.shots) if (s.delay <= 0 && (s.kind === 'orb' || s.kind === 'glob' || s.kind === 'bolt' || s.kind === 'shard')) lights.push({ x: s.x * T, y: s.y * T, r: 70, c: this.shotCol(s), i: 0.7, core: 0.5 });
    for (const a of this.arrows) if (a.kind === 'tide') lights.push({ x: a.x * T, y: a.y * T, r: 200, c: a.c || [0.5, 0.9, 1], i: a.v ? 0.8 : 1.6, core: a.v ? 0.3 : 0.6 });
    if (b && !b.dead) lights.push({ x: b.x * T, y: b.cy * T + 20, r: 160, c: colf(PAL[room.biome].acc), i: 0.4, core: 0.3, self: b });
    if (b && !b.dead) lights.push({ x: b.x * T - b.face * 80, y: b.y * T + 230, r: 300, c: [1, 0.8, 0.5], i: 0.5, core: 0.15, air: 0.5 });   // a warm haze behind the boss so its silhouette separates from the wall
    if (b && !b.dead && b.ai === 'boss_warden' && b.state !== 'stagger') lights.push({ x: b.x * T + b.face * 74, y: b.y * T + 204, r: 110, c: [1, 0.74, 0.36], i: 0.42, core: 0.5, self: b });   // the Warden's burning eyes light its horn and the air around its head
    // sort by distance to the hero so the nearest lights survive the cap
    lights.sort((A1, B1) => Math.hypot(A1.x - p.x * T, A1.y - p.y * T) - A1.r * 0.5 - (Math.hypot(B1.x - p.x * T, B1.y - p.y * T) - B1.r * 0.5)); lights.unshift(lights.splice(lights.findIndex((L) => L.core === 0.4), 1)[0]);
    // rim light: each character's silhouette edge facing its strongest lights takes their colour; a cool
    // backlight from above keeps every actor separated from the background even far from any lamp
    const coolC = colf(BIOME_STYLE[room.biome].cool || '#8aa0c8');
    const rimOf = (spr, x, y, self, amt = 1) => {
      if (!spr) return; let dx = 0.25, dy = 0.75, w0 = 0.6, cr = coolC[0] * w0, cg = coolC[1] * w0, cb = coolC[2] * w0, ws = 0;
      for (const L of lights) { if (L.self === self || (self === p && L.core === 0.4)) continue; const ddx = L.x - x, ddy = L.y - y; const d = Math.hypot(ddx, ddy); const R1 = L.r * 1.15; if (d > R1 || d < 2) continue;
        const w = L.i * (1 - d / R1) ** 2 * 2.4; dx += ddx / d * w; dy += ddy / d * w; cr += L.c[0] * w; cg += L.c[1] * w; cb += L.c[2] * w; ws += w; }
      const n = Math.hypot(dx, dy) || 1; spr.u.rimDir.value.set(dx / n, dy / n); const m = Math.max(cr, cg, cb) || 1;
      spr.u.rimCol.value.set(cr / m * 0.75 + 0.25, cg / m * 0.75 + 0.25, cb / m * 0.75 + 0.25); spr.u.rimAmt.value = clamp((self === p ? 0.78 : 0.38) + ws * 0.3, self === p ? 0.78 : 0.38, 0.9) * amt;   // the hero always keeps a readable rim
    };
    rimOf(this.heroSpr, p.x * T, p.y * T + 30, p);
    for (const e of this.enemies) if (e.spr && !e.dead) rimOf(e.spr, e.x * T, e.cy * T, e, e.ai === 'wallcrawler' ? 0 : 1);
    if (b && b.spr && !b.dead) rimOf(b.spr, b.x * T, b.cy * T, b, 0.9);   // a warm rim from the haze behind the boss
    R.setLights(lights);
    this.fx.draw();
    // HUD
    this.hud.draw(R.hud, dt);
    const look = this.look; const fade = Math.max(this.fade, this.trans ? (this.trans.phase === 'out' ? Math.min(1, this.trans.t / this.trans.dur) : 1 - Math.min(1, this.trans.t / 0.28)) : 0);
    look.flash = fade > 0.001 ? fade : this.whiteFlash * 0.5; look.flashCol = fade > 0.001 ? [0, 0, 0] : this.flashCol;
    look.chroma = this.player.hurtT > 0.3 ? 1 : 0;
    R.render(look);
  }

  // ---------------- text ----------------
  npcName(it) { const z = this.room.zone.id; return ({ mossbound: 'Moss Pilgrim', cinderwick: 'Bellwright', fungal: 'Spore Hermit', cistern: 'Sluice Keeper', catacombs: 'Ossuary Mourner', archive: 'Last Scribe' })[z] || 'Wanderer'; }
  npcLines(it) {
    const z = this.room.zone.id; const L = {
      mossbound: ['The roots remember every step taken through these halls. Walk softly, little lantern.', 'A shrine still hums somewhere past the broken arches. The old ones prayed for swiftness there.', 'Rest where the brazier burns. The ruins forgive those who rest.'],
      cinderwick: ['Cinderwick never sleeps, the bells see to that. Spend your rosaries well.', 'Old Orrin keeps a bow behind his workbench. He gives it only to those who listen.', 'The walls here are sheer. Climbers wear spurs; the rest of us take the lift.'],
      fungal: ['The Matron dreams beneath the caps. Do not wake her unless you mean to stay.', 'Spores remember. Spores forgive nothing.', 'Every path down here circles back. Look for the one that does not.'],
      cistern: ['The Abbess guards the sluice-gates. She leaps like the tide and falls like it, too.', 'The Undertow Sigil sleeps in a drowned chapel. Silk is its price.', 'Water finds the lowest way. You should find a higher one.'],
      catacombs: ['The tether-shrine lies deep among the violet bones. Rings of amethyst answer its call.', 'The Reliquary hoards the bones of kings. It does not share.', 'Mind the coal spikes; they glow when they are hungry.'],
      archive: ['Five relics, five seals. The Archive opens only to those who gathered them all.', 'The Archivist writes the names of everyone who falls here. Yours is not written yet.', 'Ice keeps everything. Even regret.'],
    }[z] || ['...'];
    const k = Math.abs(Math.floor(it.x * 7)) % L.length; return [L[k], L[(k + 1) % L.length]];
  }
  fletcherLines() { return ['You walk like a hunter but you carry no bow. That will not do in the deep.', 'Take this one. Cinderwick ash, silk string. Hold UP to loose high, and never waste the first arrow.']; }
}
