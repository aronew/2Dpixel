// Core twin-stick game: player, aim, Anima bolts, wing-dash, enemies with attacks,
// and the "juice" layer: hit-stop, trauma shake, particles, damage numbers, light pulses.
import { T, WALL, cellAt } from '../art/terrain.js';
import * as SP from '../art/sprites.js';
import { RGB } from '../art/palette.js';
import { framesFor } from '../art/sheets.js';
import { Particles } from '../render/particles.js';
import { text, drawStinger } from '../render/hud.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

export const ENEMIES = {
  acolyte: { hp: 34, r: 5, speed: 34, range: 95, fps: 7, glow: [1.0, 0.5, 0.2], rim: [1.0, 0.72, 0.45], gib: [RGB.metal[2], RGB.metal[3], RGB.ember[3], RGB.cloth[1]], splat: [[30, 22, 30], [52, 40, 46]], xp: 6 },
  penitent: { hp: 90, r: 7, speed: 40, range: 14, fps: 6, glow: [0.5, 1.0, 0.3], rim: [1.0, 0.6, 0.45], gib: [RGB.rust[2], RGB.rust[3], RGB.metal[3], RGB.skin[2]], splat: [[60, 16, 22], [96, 28, 30]], xp: 14 },
  carapax: { hp: 280, r: 11, speed: 24, range: 18, fps: 5, glow: [1.0, 0.5, 0.15], rim: [1.0, 0.7, 0.4], gib: [RGB.metal[2], RGB.metal[3], RGB.rust[3], RGB.ember[3]], splat: [[34, 26, 24], [70, 44, 30]], xp: 40, big: true },
  imp: { hp: 16, r: 4, speed: 82, range: 8, fps: 12, glow: [1.0, 0.7, 0.2], rim: [1.0, 0.85, 0.5], gib: [RGB.violet[1], RGB.violet[2], RGB.fungus[4], RGB.fungus[3]], splat: [[40, 22, 56], [120, 70, 20]], xp: 4 },
};

export class Game {
  constructor(R, scene, chars, input, NW, NH, opts = {}) {
    this.mode = opts.mode || 'arena';
    this.R = R; this.S = scene; this.map = scene.map; this.input = input; this.NW = NW; this.NH = NH;
    this.chars = chars; this.t = 0; this.hitstop = 0; this.trauma = 0; this.flashRed = 0;
    this.shadow = SP.shadowBlob(12, 5); this.shadowL = SP.shadowBlob(16, 6);
    this.boltImg = SP.bolt(); this.orbImg = SP.orb(RGB.ember);
    this.P = new Particles(R, NW, NH);
    const st = scene.map.start;
    const p = this.player = { x: st ? (st.cx + 0.5) * T : 18 * T, y: st ? (st.cy + 0.5) * T : 14 * T, vx: 0, vy: 0, aim: 0, face: Math.PI / 2, dashT: 0, dashCd: 0, fireCd: 0, moving: false, animT: 0, r: 4, hp: 240, maxHp: 240, iframes: 0, ghostT: 0, dead: 0 };
    p.shadow = R.sprite(SP.shadowBlob(14, 6), { kind: 2, x: p.x, y: p.y, ax: 7, ay: 3 });
    p.ring = R.sprite(SP.footRing(18, 7), { kind: 1, x: p.x, y: p.y, ax: 9, ay: 3, alpha: 0.55 });
    const f0 = chars.hero.rot.south;
    p.mesh = R.sprite(f0.img, { emi: f0.emi, x: p.x, y: p.y, ax: f0.ax ?? chars.hero.ax, ay: f0.ay ?? chars.hero.ay, rim: 0.45, rimCol: [0.85, 0.7, 1.0] });
    p.light = { x: p.x, y: p.y, r: 60, c: [0.8, 0.7, 1.0], i: 0.3, base: 0.3 };
    scene.lights.push(p.light);
    this.bolts = []; this.enemies = []; this.eshots = []; this.ghosts = []; this.nums = []; this.pulses = []; this.decals = [];
    this.kills = 0; this.wave = 0;
    if (this.mode === 'arena') for (const [ex, ey, k] of [[24.5, 15.2, 'acolyte'], [27, 12.5, 'penitent'], [22, 19.5, 'imp'], [10, 9.5, 'acolyte'], [32, 13, 'imp'], [29, 20, 'imp'], [14, 18, 'penitent']]) this.spawnEnemy(ex * T, ey * T, k, true);
    this.floor = opts.floor || 1; this.onExit = opts.onExit; this.portal = null;
    this.cam = { x: p.x - NW / 2, y: p.y - NH / 2 }; this.shake = { x: 0, y: 0 };
  }

  // ------------------------------------------------------------------ helpers
  spawnEnemy(x, y, kind = 'acolyte', quiet = false) {
    const D = ENEMIES[kind]; const ch = this.chars[kind];
    const e = { kind, D, ch, x, y, hp: D.hp, maxHp: D.hp, r: D.r, flash: 0, animT: Math.random() * 3, face: Math.PI / 2, vx: 0, vy: 0, think: Math.random(), strafe: 0, state: 'move', st: 0, cd: rnd(1, 2.5), spawnT: quiet ? 0 : 0.45 };
    const shImg = kind === 'carapax' ? (this.shadowXL || (this.shadowXL = SP.shadowBlob(30, 9))) : kind === 'penitent' ? this.shadowL : this.shadow;
    e.shadow = this.R.sprite(shImg, { kind: 2, x, y, ax: shImg.w >> 1, ay: Math.round(shImg.h * 0.6) });
    const f = ch.rot.south;
    e.mesh = this.R.sprite(f.img, { emi: f.emi, x, y, ax: f.ax ?? ch.ax, ay: f.ay ?? ch.ay, rim: kind === 'imp' ? 0.55 : 0.35, rimCol: D.rim });
    e.light = { x, y: y - 10, r: kind === 'carapax' ? 80 : 34, c: D.glow, i: kind === 'carapax' ? 0.9 : 0.35, base: kind === 'carapax' ? 0.9 : 0.35 };
    this.S.lights.push(e.light);
    this.enemies.push(e);
    if (!quiet) { this.P.ring(x, y, 2, 14, 0.4, RGB.violet, 1); this.P.smoke(x, y, 6, [30, 22, 40]); }
  }
  pulse(x, y, r, c, i, decay) { const L = { x, y, r, c, i, base: i }; this.S.lights.push(L); this.pulses.push({ L, decay }); }
  addTrauma(a) { this.trauma = Math.min(1, this.trauma + a); }
  stop(s) { this.hitstop = Math.max(this.hitstop, s); }
  solidAt(px, py) { return cellAt(this.map, Math.floor(px / T), Math.floor(py / T)) === WALL; }
  collide(o, nx, ny) {
    const r = o.r;
    const hit = (x, y) => this.solidAt(x - r, y - r * 0.6) || this.solidAt(x + r, y - r * 0.6) || this.solidAt(x - r, y + 1) || this.solidAt(x + r, y + 1);
    if (!hit(nx, o.y)) o.x = nx; else o.vx = 0;
    if (!hit(o.x, ny)) o.y = ny; else o.vy = 0;
    for (const [px, py, pr] of this.S.solid || []) {
      const dx = o.x - px, dy = (o.y - py) * 1.4, d = Math.hypot(dx, dy), m = pr + r;
      if (d < m && d > 0.01) { o.x = px + dx / d * m; o.y = py + dy / d * m / 1.4; }
    }
  }
  remove(mesh) { this.R.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }
  dropLight(L) { const i = this.S.lights.indexOf(L); if (i >= 0) this.S.lights.splice(i, 1); }
  num(x, y, v, crit, col, who) {
    // merge rapid hits on the same target into one ticking number
    const prev = who && this.nums.find((n) => n.who === who && n.t < 0.35);
    if (prev) { prev.v += v; prev.crit = prev.crit || crit; prev.t = Math.min(prev.t, 0.04); prev.y = y; return; }
    this.nums.push({ x: x + rnd(-3, 3), y, v, crit, col, t: 0, vx: rnd(-18, 18), who });
  }
  randomFloor(minD) {
    for (let k = 0; k < 200; k++) {
      const x = rnd(3, this.map.w - 3) * T, y = rnd(4, this.map.h - 2) * T;
      if (this.solidAt(x, y) || this.solidAt(x + 8, y) || this.solidAt(x - 8, y) || this.solidAt(x, y - 8)) continue;
      if (Math.hypot(x - this.player.x, y - this.player.y) < minD) continue;
      return [x, y];
    }
    return [this.player.x + 100, this.player.y];
  }

  // ------------------------------------------------------------------ combat events
  hurtEnemy(e, dmg, dirX, dirY, crit) {
    const heavy = e.kind === 'carapax' ? 8 : e.kind === 'penitent' ? 2.5 : 1;
    e.hp -= dmg; e.flash = 0.06; e.squash = 0.08; e.vx += dirX * (crit ? 110 : 60) / heavy; e.vy += dirY * (crit ? 110 : 60) / heavy;
    this.num(e.x, e.y - 30, dmg, crit, null, e);
    if (crit) { this.stop(0.035); this.addTrauma(0.12); }
    if (e.hp <= 0) this.killEnemy(e, dirX, dirY);
  }
  killEnemy(e, dx, dy) {
    e.dead = true; this.kills++;
    const big = e.kind === 'penitent' || e.kind === 'carapax';
    if (e.kind === 'carapax') { this.stop(0.14); this.addTrauma(0.7); this.P.gibs(e.x, e.y, 30, e.D.gib, 140); this.P.ring(e.x, e.y, 4, 48, 0.5, RGB.ember); }
    this.stop(big ? 0.09 : 0.05); this.addTrauma(big ? 0.45 : 0.25);
    const cx = e.x, cy = e.y;
    this.P.gibs(cx, cy, big ? 28 : 16, e.D.gib, big ? 110 : 90);
    this.P.sparks(cx, cy, Math.atan2(dy, dx), big ? 22 : 14, RGB.ember, 170, 1.3);
    this.P.ring(cx, cy, 3, big ? 30 : 20, 0.35, RGB.ember);
    this.P.flash(cx, cy, big ? 9 : 6, 0.12, RGB.ember);
    this.P.smoke(cx, cy, big ? 14 : 8);
    this.P.embers(cx, cy, 10);
    this.pulse(cx, cy - 8, big ? 150 : 110, [1.0, 0.55, 0.25], 1.6, 5);
    const d = this.R.sprite(SP.splat(e.D.splat, (Math.random() * 999) | 0, big ? 24 : 18, big ? 11 : 9), { kind: 2, x: cx, y: cy + 2, ax: big ? 12 : 9, ay: big ? 6 : 5 });
    this.decals.push(d); if (this.decals.length > 40) this.remove(this.decals.shift());
  }
  hurtPlayer(dmg, dx, dy) {
    const p = this.player; if (p.iframes > 0 || p.dashT > 0 || p.dead) return;
    p.hp -= dmg; p.iframes = 0.7; this.flashRed = 0.35; this.stop(0.06); this.addTrauma(0.5);
    p.vx += dx * 160; p.vy += dy * 160;
    this.num(p.x, p.y - 30, dmg, false, '#ff5a4a');
    this.P.sparks(p.x, p.y, Math.atan2(dy, dx), 10, RGB.rust, 120, 1.2);
    this.P.gibs(p.x, p.y, 6, [RGB.rust[2], RGB.rust[3]], 70);
    if (p.hp <= 0) { p.hp = 0; p.dead = 2.2; this.P.ring(p.x, p.y, 3, 40, 0.6, RGB.violet); this.P.sparks(p.x, p.y, 0, 30, RGB.violet, 160, 3.2); this.addTrauma(0.8); }
  }
  enemyShoot(e, ang, spd, img, dmg) {
    const x = e.x + Math.cos(ang) * 6, y = e.y - 12;
    const m = this.R.sprite(img, { kind: 1, x, y, ax: img.w >> 1, ay: img.h >> 1 });
    const L = { x, y, r: 40, c: [1.0, 0.5, 0.2], i: 0.6, base: 0.6 }; this.S.lights.push(L);
    this.eshots.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 4, m, L, dmg });
  }

  // ------------------------------------------------------------------ update
  update(rawDt) {
    let dt = rawDt;
    if (this.hitstop > 0) { this.hitstop -= rawDt; dt = rawDt * 0.04; }
    this.t += dt; const p = this.player, inp = this.input, P = this.P;
    inp.poll();
    // ---- aim
    if (inp.usingPad && inp.padAim && Math.hypot(inp.padAim.x, inp.padAim.y) > 0.3) p.aim = Math.atan2(inp.padAim.y, inp.padAim.x);
    else if (!inp.usingPad) p.aim = Math.atan2(inp.mouse.y + this.cam.y - (p.y - 12), inp.mouse.x + this.cam.x - p.x);
    // ---- death / respawn
    if (p.dead) { p.dead -= dt; if (p.dead <= 0) { p.dead = 0; p.hp = p.maxHp; p.iframes = 1.5; P.ring(p.x, p.y, 2, 24, 0.5, RGB.violet); } }
    // ---- move / dash
    const mv = p.dead ? { x: 0, y: 0 } : inp.move();
    p.dashCd -= dt; p.fireCd -= dt; p.iframes -= dt;
    if (!p.dead && inp.dash() && p.dashCd <= 0) {
      const dl = Math.hypot(mv.x, mv.y);
      const dx = dl > 0.1 ? mv.x / dl : Math.cos(p.aim), dy = dl > 0.1 ? mv.y / dl : Math.sin(p.aim);
      p.dashT = 0.17; p.dashCd = 0.6; p.dashDir = [dx, dy];
      P.feathers(p.x, p.y - 10, 14, Math.atan2(dy, dx)); P.ring(p.x, p.y, 2, 12, 0.25, RGB.violet, 2); P.smoke(p.x, p.y, 4, [44, 38, 56], 20);
      this.addTrauma(0.08);
    }
    const SPEED = 96;
    if (p.dashT > 0) {
      p.dashT -= dt; p.vx = p.dashDir[0] * 340; p.vy = p.dashDir[1] * 340;
      p.ghostT -= dt; if (p.ghostT <= 0) { p.ghostT = 0.03; this.spawnGhost(); }
    } else { const acc = 1 - Math.exp(-dt * 18); p.vx += (mv.x * SPEED - p.vx) * acc; p.vy += (mv.y * SPEED - p.vy) * acc; }
    this.collide(p, p.x + p.vx * dt, p.y + p.vy * dt);
    p.moving = Math.hypot(p.vx, p.vy) > 12; p.face = p.aim;
    // ---- fire
    if (!p.dead && inp.fire() && p.fireCd <= 0 && p.dashT <= 0) {
      p.fireCd = 0.13;
      const a = p.aim + rnd(-0.035, 0.035), sp = 360;
      const mx = p.x + Math.cos(a) * 10, my = p.y - 12 + Math.sin(a) * 7;
      const m = this.R.sprite(this.boltImg, { kind: 1, x: mx, y: my, ax: 9, ay: 3, rot: a });
      const L = { x: mx, y: my, r: 54, c: [0.7, 0.35, 1.0], i: 0.55, base: 0.55 }; this.S.lights.push(L);
      this.bolts.push({ x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.85, m, L, a });
      P.flash(mx, my + 12, 4, 0.07, RGB.violet, 12); P.star(mx, my + 12, a, 5, RGB.violet); P.sparks(mx, my + 12, a, 4, RGB.violet, 110, 0.45);
      this.pulse(mx, my, 70, [0.75, 0.45, 1.0], 0.5, 14);
      p.vx -= Math.cos(a) * 8; p.vy -= Math.sin(a) * 8; this.addTrauma(0.035);
    }
    // ---- bolts (sub-stepped so fast bolts never tunnel through thin enemies)
    for (const b of this.bolts) {
      let hit = false;
      for (let s = 0; s < 3 && !hit; s++) {
        b.x += b.vx * dt / 3; b.y += b.vy * dt / 3;
        if (this.solidAt(b.x, b.y + 12)) { hit = true; P.sparks(b.x, b.y + 12, b.a + Math.PI, 6, RGB.violet, 110, 1.0); P.star(b.x, b.y + 12, b.a + Math.PI, 5, RGB.violet); this.pulse(b.x, b.y, 50, [0.75, 0.45, 1.0], 0.6, 16); P.smoke(b.x, b.y + 12, 2, [50, 44, 60], 12); }
        for (const e of this.enemies) if (!e.dead && Math.abs(b.x - e.x) < e.r + 3 && b.y + 12 > e.y - (e.kind === 'carapax' ? 46 : e.kind === 'penitent' ? 30 : 22) && b.y + 12 < e.y + 3) {
          const crit = Math.random() < 0.15; const dmg = Math.round(rnd(6, 9) * (crit ? 2.2 : 1));
          const l = Math.hypot(b.vx, b.vy); this.hurtEnemy(e, dmg, b.vx / l, b.vy / l, crit);
          P.sparks(b.x, b.y + 12, b.a, crit ? 12 : 7, crit ? RGB.ember : RGB.violet, 160, 0.7); P.star(b.x, b.y + 12, b.a, crit ? 9 : 6, crit ? RGB.ember : RGB.violet); P.scorch(b.x, b.y + 13, 2); this.pulse(b.x, b.y, crit ? 90 : 60, crit ? [1, 0.6, 0.3] : [0.75, 0.45, 1.0], crit ? 1.2 : 0.7, 16);
          hit = true; break;
        }
      }
      P.add({ t: 'spark', x: b.x - b.vx * 0.012, y: b.y + 12 - b.vy * 0.012, z: 12, vx: b.vx * 0.05 + rnd(-8, 8), vy: b.vy * 0.05 + rnd(-8, 8), life: rnd(0.1, 0.2), ramp: RGB.violet, drag: 6 });
      b.life -= dt; if (hit) b.life = 0;
      b.L.x = b.x; b.L.y = b.y; this.R.place(b.m, b.x, b.y, b.y + 12, false, b.a);
    }
    for (const b of this.bolts) if (b.life <= 0) { this.remove(b.m); this.dropLight(b.L); }
    this.bolts = this.bolts.filter((b) => b.life > 0);
    // ---- enemy shots
    for (const s of this.eshots) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (Math.random() < dt * 30) P.add({ t: 'spark', x: s.x, y: s.y + 12, z: 12, vx: rnd(-10, 10), vy: rnd(-10, 10), vz: 0, life: 0.25, ramp: RGB.ember, drag: 2 });
      if (this.solidAt(s.x, s.y + 12)) { s.life = 0; P.flash(s.x, s.y + 12, 3, 0.08, RGB.ember, 12); P.sparks(s.x, s.y + 12, 0, 5, RGB.ember, 70, 3); }
      if (!p.dead && Math.hypot(s.x - p.x, (s.y + 12) - (p.y - 2)) < 6) { s.life = 0; this.hurtPlayer(s.dmg, s.vx / 120, s.vy / 120); P.flash(s.x, s.y + 12, 4, 0.1, RGB.ember, 12); }
      s.L.x = s.x; s.L.y = s.y; this.R.place(s.m, s.x, s.y, s.y + 12);
    }
    for (const s of this.eshots) if (s.life <= 0) { this.remove(s.m); this.dropLight(s.L); }
    this.eshots = this.eshots.filter((s) => s.life > 0);
    // ---- enemies
    for (const e of this.enemies) if (!e.dead) this.updateEnemy(e, dt);
    for (const e of this.enemies) if (e.dead) { this.remove(e.mesh); this.remove(e.shadow); this.dropLight(e.light); }
    this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.mode === 'arena') {
      if (this.enemies.length === 0 && !this.waveT) this.waveT = 1.2;
      if (this.waveT) { this.waveT -= dt; if (this.waveT <= 0) { this.waveT = 0; this.nextWave(); } }
    } else this.updateEncounters(dt);
    // ---- dash ghosts
    for (const g of this.ghosts) { g.t -= dt; g.m.material.uniforms.alpha.value = Math.max(0, g.t / 0.22) * 0.32; }
    for (const g of this.ghosts) if (g.t <= 0) this.remove(g.m);
    this.ghosts = this.ghosts.filter((g) => g.t > 0);
    // ---- light pulses
    for (const q of this.pulses) q.L.i *= Math.exp(-q.decay * dt);
    for (const q of this.pulses) if (q.L.i < 0.03) this.dropLight(q.L);
    this.pulses = this.pulses.filter((q) => q.L.i >= 0.03);
    // ---- player anim
    p.animT += dt;
    const { frames, flip } = framesFor(this.chars.hero, p.moving ? 'run' : 'idle', p.face);
    const f = frames[Math.floor(p.animT * (p.moving ? 12 : 6)) % frames.length];
    this.R.setImage(p.mesh, f.img, f.emi); this.R.setPivot(p.mesh, f); p.cur = { f, flip };
    const blink = p.iframes > 0 && Math.floor(this.t * 20) % 2 === 0;
    p.mesh.visible = !p.dead && !blink; p.mesh.material.uniforms.flash.value = p.iframes > 0.6 ? 0.45 : 0;
    this.R.place(p.mesh, p.x, p.y, p.y, flip); this.R.place(p.shadow, p.x, p.y - 1, p.y); this.R.place(p.ring, p.x, p.y - 1, p.y - 30); p.ring.visible = !p.dead;
    p.light.x = p.x; p.light.y = p.y - 12;
    // ---- particles, numbers
    P.motes(this.cam.x, this.cam.y); P.update(dt);
    for (const n of this.nums) n.t += rawDt;
    this.nums = this.nums.filter((n) => n.t < 0.8);
    // ---- camera: lead toward aim + trauma shake
    const lead = 30;
    let tx = p.x + Math.cos(p.aim) * lead - this.NW / 2, ty = p.y - 12 + Math.sin(p.aim) * lead * 0.7 - this.NH / 2;
    // room framing: bias toward the current room's centre and keep its bounds on screen (less dead black)
    const room = this.roomAt ? this.roomAt(p.x, p.y) : null;
    if (room) {
      const rcx = (room.cx + 0.5) * T - this.NW / 2, rcy = (room.cy + 0.5) * T - 10 - this.NH / 2;
      tx += (rcx - tx) * 0.35; ty += (rcy - ty) * 0.35;
      const minX = (room.x - 2) * T, maxX = (room.x + room.w + 2) * T - this.NW, minY = (room.y - 3) * T, maxY = (room.y + room.h + 2) * T - this.NH;
      if (maxX > minX) tx = clamp(tx, minX, maxX); else tx = (minX + maxX) / 2;
      if (maxY > minY) ty = clamp(ty, minY, maxY); else ty = (minY + maxY) / 2;
    }
    const k = 1 - Math.exp(-rawDt * 6);
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
    this.cam.x = clamp(this.cam.x, 0, this.map.w * T - this.NW); this.cam.y = clamp(this.cam.y, -24, this.map.h * T - this.NH);
    this.trauma = Math.max(0, this.trauma - rawDt * 1.6);
    const sh = this.trauma * this.trauma * 7, tt = performance.now() / 1000;
    this.shake.x = (Math.sin(tt * 91.3) + Math.sin(tt * 57.1)) * 0.5 * sh; this.shake.y = (Math.sin(tt * 77.7 + 1) + Math.sin(tt * 43.9)) * 0.5 * sh;
    this.flashRed = Math.max(0, this.flashRed - rawDt * 1.8);
    this.R.compMat.uniforms.flashAmt.value = this.flashRed * 0.35; this.R.compMat.uniforms.flashCol.value.setRGB(0.7, 0.05, 0.08);
    inp.endFrame();
  }

  roomAt(x, y) {
    const tx = x / T, ty = y / T;
    return (this.map.rooms || []).find((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h);
  }
  updateEncounters(dt) {
    const p = this.player, room = this.roomAt(p.x, p.y);
    // engage when the player is well inside an uncleared room
    if (room && !room.cleared && !room.active && p.x / T > room.x + 1 && p.x / T < room.x + room.w - 1 && p.y / T > room.y + 1 && p.y / T < room.y + room.h - 1) {
      room.active = true; this.activeRoom = room; this.banner = room.isExit ? { text: 'Guardians of the Stair', sub: 'The way down is sealed', t: 0, col: '#c2664a' } : { text: 'Ambush', sub: 'The Choir stirs', t: 0, col: '#c2664a' };
      const n = Math.round((room.big ? 7 : 4) + room.depth * 10 + (this.floor - 1) * 2);
      for (let i = 0; i < n; i++) {
        let x, y, k = 0;
        do { x = (room.x + 1 + Math.random() * (room.w - 2)) * T; y = (room.y + 1.5 + Math.random() * (room.h - 2.5)) * T; k++; }
        while (k < 40 && (this.solidAt(x, y) || Math.hypot(x - p.x, y - p.y) < 70));
        const r = Math.random();
        this.spawnEnemy(x, y, r < 0.42 ? 'imp' : r < 0.74 ? 'acolyte' : 'penitent');
        this.enemies[this.enemies.length - 1].room = room;
        this.enemies[this.enemies.length - 1].spawnT = 0.45 + i * 0.06;
      }
      if (this.chars.carapax && (room.big || room.depth > 0.3 || room.isExit)) {
        const [cx, cy] = [(room.cx + 0.5) * T, (room.y + 2.5) * T];
        if (!this.solidAt(cx, cy)) { this.spawnEnemy(cx, cy, 'carapax'); const el = this.enemies[this.enemies.length - 1]; el.room = room; el.spawnT = 0.9; }
      }
      this.addTrauma(0.15);
    }
    if (this.activeRoom && !this.enemies.some((e) => e.room === this.activeRoom)) {
      const r = this.activeRoom; r.cleared = true; r.active = false; this.activeRoom = null;
      this.banner = { text: 'Room Cleared', sub: 'The Anima settles', t: 0 };
      this.pulse((r.cx + 0.5) * T, (r.cy + 0.5) * T, 260, [0.75, 0.5, 1.0], 1.2, 1.5);
      if (r.isExit) this.openPortal(r);
    }
    if (this.portal) {
      const q = this.portal; q.t += dt;
      if (Math.random() < dt * 40) this.P.add({ t: 'spark', x: q.x + rnd(-10, 10), y: q.y + rnd(-4, 4), z: rnd(0, 6), vx: 0, vy: 0, vz: rnd(20, 50), g: 0, life: rnd(0.5, 1), ramp: RGB.violet, drag: 1 });
      if (Math.random() < dt * 6) this.P.ring(q.x, q.y, 2, 16, 0.8, RGB.violet, 0);
      if (!this.leaving && Math.hypot(p.x - q.x, (p.y - q.y) * 1.4) < 12) { this.leaving = 1.0; this.P.ring(p.x, p.y, 2, 50, 0.8, RGB.violet); this.addTrauma(0.4); }
    }
    if (this.leaving) { this.leaving -= dt; if (this.leaving <= 0 && this.onExit) { this.leaving = 0; this.onExit(); } }
  }
  openPortal(r) {
    const x = (r.cx + 0.5) * T, y = (r.cy + 0.5) * T;
    const L = { x, y: y - 10, r: 160, c: [0.75, 0.45, 1.0], i: 1.4, base: 1.4 }; this.S.lights.push(L);
    this.portal = { x, y, t: 0, L };
    this.banner = { text: 'The Stair Opens', sub: 'Descend deeper into the Spire', t: 0 };
  }

  spawnGhost() {
    const p = this.player; if (!p.cur) return;
    const f = p.cur.f;
    const m = this.R.sprite(f.img, { kind: 1, x: p.x, y: p.y, ax: f.ax ?? this.chars.hero.ax, ay: f.ay ?? this.chars.hero.ay, flip: p.cur.flip, alpha: 0.55, sortY: p.y - 1 });
    m.material.uniforms.tint.value.setRGB(0.45, 0.22, 0.9);
    this.ghosts.push({ m, t: 0.22 });
  }

  nextWave() {
    this.wave++;
    const n = 5 + this.wave * 2;
    for (let i = 0; i < n; i++) {
      const [x, y] = this.randomFloor(110);
      const r = Math.random();
      this.spawnEnemy(x, y, r < 0.45 ? 'imp' : r < 0.75 ? 'acolyte' : 'penitent');
    }
  }

  updateEnemy(e, dt) {
    const p = this.player, P = this.P;
    e.flash = Math.max(0, e.flash - dt); e.animT += dt; e.cd -= dt; e.st -= dt;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    let tx = 0, ty = 0, speed = e.D.speed, tint = 0;
    if (e.spawnT > 0) e.spawnT -= dt;
    // separation from other enemies
    let sx = 0, sy = 0;
    for (const o of this.enemies) if (o !== e && !o.dead) { const ox = e.x - o.x, oy = e.y - o.y, od = Math.hypot(ox, oy); if (od < 14 && od > 0.01) { sx += ox / od * (14 - od); sy += oy / od * (14 - od); } }
    if (e.kind === 'acolyte') {
      if (e.state === 'move') {
        e.think -= dt; if (e.think <= 0) { e.think = rnd(0.6, 1.4); e.strafe = rnd(-1, 1); }
        const want = d > e.D.range + 10 ? 1 : d < e.D.range - 15 ? -1 : 0;
        tx = ux * want - uy * e.strafe * 0.6; ty = uy * want + ux * e.strafe * 0.6;
        if (e.cd <= 0 && d < 220 && !p.dead) { e.state = 'wind'; e.st = 0.55; P.tele(e.x, e.y, 0, 0, 9, 0.55); }
      } else if (e.state === 'wind') {
        speed = 0; tint = 1; e.light.i = 0.35 + (0.55 - e.st) * 2.2;
        if (Math.random() < dt * 40) P.add({ t: 'spark', x: e.x + rnd(-4, 4), y: e.y - 6, z: rnd(2, 10), vx: 0, vy: 0, vz: rnd(15, 40), g: 0, life: 0.3, ramp: RGB.ember, drag: 1 });
        if (e.st <= 0) {
          const a = Math.atan2(p.y - 8 - (e.y - 12), p.x - e.x);
          for (const o of [-0.22, 0, 0.22]) this.enemyShoot(e, a + o, 95, this.orbImg, 16);
          P.flash(e.x, e.y - 6, 5, 0.1, RGB.ember, 8); this.pulse(e.x, e.y - 12, 90, [1, 0.5, 0.2], 1.0, 8);
          e.state = 'move'; e.cd = rnd(2.0, 3.0); e.light.i = 0.35;
        }
      }
    } else if (e.kind === 'penitent') {
      if (e.state === 'move') {
        tx = ux; ty = uy;
        if (e.cd <= 0 && d < 85 && !p.dead) { e.state = 'wind'; e.st = 0.55; e.chargeDir = [ux, uy]; e.tele = P.tele(e.x, e.y, Math.atan2(uy, ux), 96, 5, 0.55); }
      } else if (e.state === 'wind') {
        speed = 0; tint = Math.floor(e.st * 16) % 2; if (e.st > 0.2) { e.chargeDir = [ux, uy]; if (e.tele) e.tele.ang = Math.atan2(uy, ux); }
        if (Math.random() < dt * 30) P.add({ t: 'spark', x: e.x + ux * rnd(10, 60), y: e.y + uy * rnd(10, 60), z: 0, vx: 0, vy: 0, vz: 10, g: 0, life: 0.2, ramp: RGB.rust, drag: 1 });
        if (e.st <= 0) { e.state = 'charge'; e.st = 0.38; this.addTrauma(0.1); }
      } else if (e.state === 'charge') {
        e.vx = e.chargeDir[0] * 250; e.vy = e.chargeDir[1] * 250; speed = -1;
        if (Math.random() < dt * 40) P.smoke(e.x, e.y, 1, [50, 40, 40], 10);
        if (d < 13) this.hurtPlayer(26, ux, uy);
        if (e.st <= 0) { e.state = 'move'; e.cd = rnd(1.6, 2.6); }
      }
    } else if (e.kind === 'carapax') {
      if (e.state === 'move') {
        tx = ux; ty = uy;
        if (e.cd <= 0 && d < 70 && !p.dead) { e.state = 'wind'; e.st = 0.85; e.tele = P.tele(e.x, e.y, 0, 0, 34, 0.85); }
      } else if (e.state === 'wind') {
        speed = 0; tint = Math.floor(e.st * 10) % 2;
        if (Math.random() < dt * 30) P.add({ t: 'spark', x: e.x + rnd(-14, 14), y: e.y + rnd(-6, 6), z: rnd(20, 34), vx: 0, vy: 0, vz: rnd(-30, -10), g: 0, life: 0.3, ramp: RGB.ember, drag: 1 });
        if (e.st <= 0) {
          e.state = 'recover'; e.st = 0.6; e.cd = rnd(2.4, 3.2);
          this.stop(0.08); this.addTrauma(0.6);
          P.ring(e.x, e.y, 4, 40, 0.4, RGB.ember, 0); P.ring(e.x, e.y, 2, 28, 0.3, RGB.rust, 0);
          P.smoke(e.x, e.y, 14, [46, 38, 36], 60); P.gibs(e.x, e.y, 14, [RGB.stone[2], RGB.stone[3], RGB.dirt[2]], 120);
          this.pulse(e.x, e.y - 10, 160, [1, 0.5, 0.2], 1.8, 6);
          if (Math.hypot(dx, dy * 1.4) < 36) this.hurtPlayer(34, ux, uy);
        }
      } else if (e.state === 'recover') { speed = 0; if (e.st <= 0) e.state = 'move'; }
    } else if (e.kind === 'imp') {
      if (e.state === 'move') {
        e.think -= dt; if (e.think <= 0) { e.think = rnd(0.3, 0.7); e.strafe = rnd(-1, 1); }
        tx = ux - uy * e.strafe * 0.7; ty = uy + ux * e.strafe * 0.7;
        if (e.cd <= 0 && d < 40 && !p.dead) { e.state = 'wind'; e.st = 0.3; P.tele(e.x, e.y, Math.atan2(uy, ux), 44, 3, 0.3); }
      } else if (e.state === 'wind') { speed = 0; tint = 1; if (e.st <= 0) { e.state = 'lunge'; e.st = 0.2; e.lungeDir = [ux, uy]; } }
      else if (e.state === 'lunge') {
        e.vx = e.lungeDir[0] * 230; e.vy = e.lungeDir[1] * 230; speed = -1;
        if (d < 9) this.hurtPlayer(10, ux, uy);
        if (e.st <= 0) { e.state = 'move'; e.cd = rnd(0.9, 1.6); }
      }
    }
    if (e.spawnT > 0) speed = 0;
    if (speed >= 0) {
      const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; if (speed === 0) { tx = 0; ty = 0; }
      const acc = 1 - Math.exp(-dt * 8);
      e.vx += (tx * speed + sx * 4 - e.vx) * acc; e.vy += (ty * speed + sy * 4 - e.vy) * acc;
    }
    this.collide(e, e.x + e.vx * dt, e.y + e.vy * dt);
    e.face = Math.atan2(dy, dx);
    const moving = Math.hypot(e.vx, e.vy) > 8;
    const { frames, flip } = framesFor(e.ch, moving ? 'walk' : 'idle', e.face);
    const f = frames[Math.floor(e.animT * (moving ? e.D.fps : 5)) % frames.length];
    this.R.setImage(e.mesh, f.img, f.emi); this.R.setPivot(e.mesh, f);
    const u = e.mesh.material.uniforms;
    u.flash.value = e.flash > 0 ? 1 : 0;
    u.tint.value.setRGB(1, tint ? 0.55 : 1, tint ? 0.5 : 1);
    if (e.spawnT > 0) u.tint.value.setRGB(0.35, 0.2, 0.6);
    this.R.place(e.mesh, e.x, e.y, e.y, flip); this.R.place(e.shadow, e.x, e.y - 1, e.y);
    e.squash = Math.max(0, (e.squash || 0) - dt);
    if (e.squash > 0) { e.mesh.scale.x *= 1.18; e.mesh.scale.y = 0.84; } else e.mesh.scale.y = 1;
    e.light.x = e.x; e.light.y = e.y - (e.kind === 'carapax' ? 30 : 12);
  }

  // ------------------------------------------------------------------ overlay (HUD layer)
  drawOverlay(ctx) {
    const cx = Math.round(this.cam.x + this.shake.x), cy = Math.round(this.cam.y + this.shake.y);
    for (const e of this.enemies) {
      if (e.hp >= e.maxHp) continue;
      const w = e.kind === 'carapax' ? 34 : e.kind === 'penitent' ? 22 : 16;
      const x = Math.round(e.x - cx) - (w >> 1), y = Math.round(e.y - cy) + 4;
      ctx.fillStyle = '#0b080d'; ctx.fillRect(x - 1, y - 1, w + 2, 4);
      ctx.fillStyle = '#45191f'; ctx.fillRect(x, y, w, 2);
      const fw = Math.max(1, Math.round(w * e.hp / e.maxHp));
      ctx.fillStyle = '#c2664a'; ctx.fillRect(x, y, fw, 2); ctx.fillStyle = '#f0a040'; ctx.fillRect(x, y, fw, 1);
    }
    for (const n of this.nums) {
      const k = n.t / 0.8, rise = 16 * Math.sqrt(k) + (n.crit ? 6 : 0) - 10 * k * k;
      const x = Math.round(n.x + n.vx * n.t - cx), y = Math.round(n.y - cy - rise);
      const col = n.col || (n.crit ? '#f7d27a' : '#e6e2da');
      if (k > 0.8 && Math.floor(n.t * 30) % 2) continue;
      const sc = n.crit && n.t < 0.09 ? 2 : 1;
      const s = String(n.v), w = s.length * 4 * sc;
      ctx.save(); ctx.translate(x - (w >> 1), y - 2 * sc); ctx.scale(sc, sc);
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) text(ctx, s, ox, oy, '#0b080d', null);
      text(ctx, s, 0, 0, col, '#0b080d'); ctx.restore();
    }
    if (this.banner) { this.banner.t += 1 / 60; if (this.banner.t > 1.75) this.banner = null; else drawStinger(ctx, this.NW, this.banner); }
    this.drawCursor(ctx);
  }

  drawCursor(ctx) {
    const inp = this.input; if (inp.usingPad) return;
    const x = Math.round(inp.mouse.x), y = Math.round(inp.mouse.y);
    const sp = this.player.fireCd > 0.07 ? 6 : 4;
    // four corner brackets + centre pip, dark-outlined so it reads on any floor
    const br = (sx, sy) => [[x + sx * sp, y + sy * sp], [x + sx * sp - sx, y + sy * sp], [x + sx * sp, y + sy * sp - sy], [x + sx * sp - 2 * sx, y + sy * sp], [x + sx * sp, y + sy * sp - 2 * sy]];
    const pts = [...br(-1, -1), ...br(1, -1), ...br(-1, 1), ...br(1, 1)];
    ctx.fillStyle = '#0b080d'; for (const [px, py] of pts) ctx.fillRect(px - 1, py - 1, 3, 3); ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = '#b97fe0'; for (const [px, py] of pts) ctx.fillRect(px, py, 1, 1);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1);
  }
}
