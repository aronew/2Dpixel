// Core twin-stick game loop: player, aim, Anima bolts, wing-dash, collision, camera.
import { T, WALL, cellAt } from '../art/terrain.js';
import * as SP from '../art/sprites.js';
import { framesFor } from '../art/sheets.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const ENEMIES = {
  acolyte: { hp: 30, r: 5, speed: 34, range: 90, fps: 7, glow: [1.0, 0.5, 0.2], rim: [1.0, 0.72, 0.45] },
  penitent: { hp: 80, r: 7, speed: 40, range: 12, fps: 6, glow: [0.5, 1.0, 0.3], rim: [1.0, 0.6, 0.45] },
  imp: { hp: 16, r: 4, speed: 78, range: 10, fps: 12, glow: [1.0, 0.7, 0.2], rim: [0.9, 0.7, 1.0] },
};

export class Game {
  constructor(R, scene, chars, input, NW, NH) {
    this.R = R; this.S = scene; this.map = scene.map; this.input = input; this.NW = NW; this.NH = NH;
    this.chars = chars; this.t = 0;
    this.shadow = SP.shadowBlob(12, 5); this.boltImg = SP.bolt();
    const p = this.player = { x: 18 * T, y: 14 * T, vx: 0, vy: 0, aim: 0, face: Math.PI / 2, dashT: 0, dashCd: 0, fireCd: 0, moving: false, animT: 0, r: 4 };
    p.shadow = R.sprite(this.shadow, { kind: 2, x: p.x, y: p.y, ax: 6, ay: 3 });
    const f0 = chars.hero.rot.south;
    p.mesh = R.sprite(f0.img, { emi: f0.emi, x: p.x, y: p.y, ax: chars.hero.ax, ay: chars.hero.ay, rim: 0.45, rimCol: [0.85, 0.7, 1.0] });
    p.light = { x: p.x, y: p.y, r: 60, c: [0.8, 0.7, 1.0], i: 0.3, base: 0.3 };
    scene.lights.push(p.light);
    this.bolts = []; this.enemies = [];
    for (const [ex, ey, k] of [[24.5, 15.2, 'acolyte'], [27, 12.5, 'penitent'], [22, 19.5, 'imp'], [10, 9.5, 'acolyte'], [32, 13, 'imp'], [29, 20, 'imp'], [14, 18, 'penitent']]) this.spawnEnemy(ex * T, ey * T, k);
    this.cam = { x: p.x - NW / 2, y: p.y - NH / 2 };
  }

  spawnEnemy(x, y, kind = 'acolyte') {
    const D = ENEMIES[kind]; const ch = this.chars[kind];
    const e = { kind, D, ch, x, y, hp: D.hp, r: D.r, flash: 0, animT: Math.random() * 3, face: Math.PI / 2, vx: 0, vy: 0, think: Math.random() };
    e.shadow = this.R.sprite(this.shadow, { kind: 2, x, y, ax: 6, ay: 3 });
    const f = ch.rot.south;
    e.mesh = this.R.sprite(f.img, { emi: f.emi, x, y, ax: ch.ax, ay: ch.ay, rim: 0.35, rimCol: D.rim });
    e.maxHp = e.hp;
    e.light = { x, y: y - 10, r: 34, c: D.glow, i: 0.35, base: 0.35 };
    this.S.lights.push(e.light);
    this.enemies.push(e);
  }

  solidAt(px, py) { return cellAt(this.map, Math.floor(px / T), Math.floor(py / T)) === WALL; }
  collide(o, nx, ny) {
    // axis-separated circle-vs-tile resolution
    const r = o.r;
    const hit = (x, y) => this.solidAt(x - r, y - r * 0.6) || this.solidAt(x + r, y - r * 0.6) || this.solidAt(x - r, y + 1) || this.solidAt(x + r, y + 1);
    if (!hit(nx, o.y)) o.x = nx; else o.vx = 0;
    if (!hit(o.x, ny)) o.y = ny; else o.vy = 0;
  }

  remove(mesh) { this.R.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }

  update(dt) {
    this.t += dt; const p = this.player, inp = this.input;
    inp.poll();
    // ---- aim
    if (inp.usingPad && inp.padAim && Math.hypot(inp.padAim.x, inp.padAim.y) > 0.3) p.aim = Math.atan2(inp.padAim.y, inp.padAim.x);
    else if (!inp.usingPad) p.aim = Math.atan2(inp.mouse.y + this.cam.y - (p.y - 12), inp.mouse.x + this.cam.x - p.x);
    // ---- move / dash
    const mv = inp.move();
    p.dashCd -= dt; p.fireCd -= dt;
    if (inp.dash() && p.dashCd <= 0) {
      const dl = Math.hypot(mv.x, mv.y);
      const dx = dl > 0.1 ? mv.x / dl : Math.cos(p.aim), dy = dl > 0.1 ? mv.y / dl : Math.sin(p.aim);
      p.dashT = 0.16; p.dashCd = 0.55; p.dashDir = [dx, dy];
    }
    const SPEED = 92;
    if (p.dashT > 0) { p.dashT -= dt; p.vx = p.dashDir[0] * 330; p.vy = p.dashDir[1] * 330; }
    else { const acc = 1 - Math.exp(-dt * 18); p.vx += (mv.x * SPEED - p.vx) * acc; p.vy += (mv.y * SPEED - p.vy) * acc; }
    this.collide(p, p.x + p.vx * dt, p.y + p.vy * dt);
    p.moving = Math.hypot(p.vx, p.vy) > 12;
    p.face = p.aim;
    // ---- fire
    if (inp.fire() && p.fireCd <= 0 && p.dashT <= 0) {
      p.fireCd = 0.14;
      const sp = 330, spread = (Math.random() - 0.5) * 0.06, a = p.aim + spread;
      const mx = p.x + Math.cos(a) * 9, my = p.y - 12 + Math.sin(a) * 6;
      const m = this.R.sprite(this.boltImg, { kind: 1, x: mx, y: my, ax: 6, ay: 2, rot: a });
      const L = { x: mx, y: my, r: 64, c: [0.75, 0.35, 1.0], i: 0.8, base: 0.8 };
      this.S.lights.push(L);
      this.bolts.push({ x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.9, m, L, a });
    }
    // ---- bolts
    for (const b of this.bolts) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (this.solidAt(b.x, b.y + 12)) b.life = 0;
      for (const e of this.enemies) if (e.hp > 0 && Math.abs(b.x - e.x) < 7 && b.y + 12 > e.y - 22 && b.y + 12 < e.y + 2) { e.hp -= 6; e.flash = 0.06; e.vx += b.vx * 0.15; e.vy += b.vy * 0.15; b.life = 0; }
      b.L.x = b.x; b.L.y = b.y;
      this.R.place(b.m, b.x, b.y, b.y + 12, false, b.a);
    }
    for (const b of this.bolts) if (b.life <= 0) { this.remove(b.m); this.S.lights.splice(this.S.lights.indexOf(b.L), 1); }
    this.bolts = this.bolts.filter((b) => b.life > 0);
    // ---- enemies (placeholder AI: idle, face player, knockback)
    for (const e of this.enemies) {
      e.flash = Math.max(0, e.flash - dt); e.animT += dt;
      // simple steering: approach to preferred range, strafe a little
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      e.think -= dt; if (e.think <= 0) { e.think = 0.6 + Math.random() * 0.8; e.strafe = (Math.random() - 0.5) * 2; }
      const want = d > e.D.range + 8 ? 1 : d < e.D.range - 8 ? -1 : 0;
      const tx = (dx / d) * want + (-dy / d) * (e.strafe || 0) * 0.5, ty = (dy / d) * want + (dx / d) * (e.strafe || 0) * 0.5;
      const acc = 1 - Math.exp(-dt * 8);
      e.vx += (tx * e.D.speed - e.vx) * acc; e.vy += (ty * e.D.speed - e.vy) * acc;
      this.collide(e, e.x + e.vx * dt, e.y + e.vy * dt);
      e.face = Math.atan2(dy, dx);
      const moving = Math.hypot(e.vx, e.vy) > 8;
      const { frames, flip } = framesFor(e.ch, moving ? 'walk' : 'idle', e.face);
      const f = frames[Math.floor(e.animT * (moving ? e.D.fps : 5)) % frames.length];
      this.R.setImage(e.mesh, f.img, f.emi); this.R.setPivot(e.mesh, f); e.mesh.material.uniforms.flash.value = e.flash > 0 ? 1 : 0;
      this.R.place(e.mesh, e.x, e.y, e.y, flip); this.R.place(e.shadow, e.x, e.y - 1, e.y);
      e.light.x = e.x; e.light.y = e.y - 12;
      if (e.hp <= 0) { this.remove(e.mesh); this.remove(e.shadow); this.S.lights.splice(this.S.lights.indexOf(e.light), 1); }
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    // ---- player anim
    p.animT += dt;
    const { frames, flip } = framesFor(this.chars.hero, p.moving ? 'run' : 'idle', p.face);
    const f = frames[Math.floor(p.animT * (p.moving ? 12 : 6)) % frames.length];
    this.R.setImage(p.mesh, f.img, f.emi); this.R.setPivot(p.mesh, f);
    p.mesh.material.uniforms.alpha.value = 1;
    this.R.place(p.mesh, p.x, p.y, p.y, flip); this.R.place(p.shadow, p.x, p.y - 1, p.y);
    p.light.x = p.x; p.light.y = p.y - 12;
    // ---- camera: lead toward aim, smooth, clamp
    const lead = 28;
    const tx = p.x + Math.cos(p.aim) * lead - this.NW / 2, ty = p.y - 12 + Math.sin(p.aim) * lead * 0.7 - this.NH / 2;
    const k = 1 - Math.exp(-dt * 6);
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
    this.cam.x = clamp(this.cam.x, 0, this.map.w * T - this.NW); this.cam.y = clamp(this.cam.y, -24, this.map.h * T - this.NH);
    inp.endFrame();
  }

  drawOverlay(ctx) {
    for (const e of this.enemies) {
      if (e.hp >= e.maxHp) continue;
      const x = Math.round(e.x - this.cam.x) - 8, y = Math.round(e.y - this.cam.y) - 34;
      ctx.fillStyle = '#0b080d'; ctx.fillRect(x - 1, y - 1, 18, 4);
      ctx.fillStyle = '#45191f'; ctx.fillRect(x, y, 16, 2);
      ctx.fillStyle = '#c2664a'; ctx.fillRect(x, y, Math.max(1, Math.round(16 * e.hp / e.maxHp)), 2);
      ctx.fillStyle = '#f0a040'; ctx.fillRect(x, y, Math.max(1, Math.round(16 * e.hp / e.maxHp)), 1);
    }
    this.drawCursor(ctx);
  }

  drawCursor(ctx) {
    const inp = this.input; if (inp.usingPad) return;
    const x = Math.round(inp.mouse.x), y = Math.round(inp.mouse.y);
    ctx.fillStyle = '#0b080d'; for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.fillRect(x + dx - 1, y + dy - 1, 3, 3);
    ctx.fillStyle = '#9ffff0'; for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.fillRect(x + dx, y + dy, 1, 1);
    ctx.fillStyle = '#eafffb'; ctx.fillRect(x, y, 1, 1);
  }
}
