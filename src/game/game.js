// Core twin-stick game loop: player, aim, Anima bolts, wing-dash, collision, camera.
import { T, WALL, cellAt } from '../art/terrain.js';
import * as SP from '../art/sprites.js';
import { framesFor } from '../art/sheets.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Game {
  constructor(R, scene, chars, input, NW, NH) {
    this.R = R; this.S = scene; this.map = scene.map; this.input = input; this.NW = NW; this.NH = NH;
    this.chars = chars; this.t = 0;
    this.shadow = SP.shadowBlob(12, 5); this.boltImg = SP.bolt();
    const p = this.player = { x: 18 * T, y: 14 * T, vx: 0, vy: 0, aim: 0, face: Math.PI / 2, dashT: 0, dashCd: 0, fireCd: 0, moving: false, animT: 0, r: 4 };
    p.shadow = R.sprite(this.shadow, { kind: 2, x: p.x, y: p.y, ax: 6, ay: 3 });
    const f0 = chars.hero.rot.south;
    p.mesh = R.sprite(f0.img, { emi: f0.emi, x: p.x, y: p.y, ax: chars.hero.ax, ay: chars.hero.ay });
    p.light = { x: p.x, y: p.y, r: 72, c: [0.45, 0.8, 0.85], i: 0.45, base: 0.45 };
    scene.lights.push(p.light);
    this.bolts = []; this.enemies = [];
    for (const [ex, ey] of [[24.5, 15.2], [27, 12.5], [22, 19.5], [10, 9.5], [32, 13]]) this.spawnEnemy(ex * T, ey * T);
    this.cam = { x: p.x - NW / 2, y: p.y - NH / 2 };
  }

  spawnEnemy(x, y) {
    const ch = this.chars.acolyte;
    const e = { x, y, hp: 30, r: 5, flash: 0, animT: Math.random() * 3, face: Math.PI / 2, vx: 0, vy: 0 };
    e.shadow = this.R.sprite(this.shadow, { kind: 2, x, y, ax: 6, ay: 3 });
    const f = ch.rot.south;
    e.mesh = this.R.sprite(f.img, { emi: f.emi, x, y, ax: ch.ax, ay: ch.ay });
    e.light = { x, y: y - 10, r: 34, c: [1.0, 0.5, 0.2], i: 0.35, base: 0.35 };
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
      const L = { x: mx, y: my, r: 64, c: [0.2, 1.0, 0.85], i: 0.7, base: 0.7 };
      this.S.lights.push(L);
      this.bolts.push({ x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.9, m, L, a });
    }
    // ---- bolts
    for (const b of this.bolts) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (this.solidAt(b.x, b.y + 12)) b.life = 0;
      for (const e of this.enemies) if (e.hp > 0 && Math.abs(b.x - e.x) < 7 && b.y + 12 > e.y - 22 && b.y + 12 < e.y + 2) { e.hp -= 6; e.flash = 0.08; e.vx += b.vx * 0.15; e.vy += b.vy * 0.15; b.life = 0; }
      b.L.x = b.x; b.L.y = b.y;
      this.R.place(b.m, b.x, b.y, b.y + 12, false, b.a);
    }
    for (const b of this.bolts) if (b.life <= 0) { this.remove(b.m); this.S.lights.splice(this.S.lights.indexOf(b.L), 1); }
    this.bolts = this.bolts.filter((b) => b.life > 0);
    // ---- enemies (placeholder AI: idle, face player, knockback)
    for (const e of this.enemies) {
      e.flash = Math.max(0, e.flash - dt); e.animT += dt;
      e.vx *= Math.exp(-dt * 10); e.vy *= Math.exp(-dt * 10);
      this.collide(e, e.x + e.vx * dt, e.y + e.vy * dt);
      e.face = Math.atan2(p.y - e.y, p.x - e.x);
      const { frames, flip } = framesFor(this.chars.acolyte, 'idle', e.face);
      const f = frames[Math.floor(e.animT * 6) % frames.length];
      this.R.setImage(e.mesh, f.img, f.emi); e.mesh.material.uniforms.flash.value = e.flash > 0 ? 1 : 0;
      this.R.place(e.mesh, e.x, e.y, e.y, flip); this.R.place(e.shadow, e.x, e.y - 1, e.y);
      e.light.x = e.x; e.light.y = e.y - 12;
      if (e.hp <= 0) { this.remove(e.mesh); this.remove(e.shadow); this.S.lights.splice(this.S.lights.indexOf(e.light), 1); }
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    // ---- player anim
    p.animT += dt;
    const { frames, flip } = framesFor(this.chars.hero, p.moving ? 'run' : 'idle', p.face);
    const f = frames[Math.floor(p.animT * (p.moving ? 12 : 6)) % frames.length];
    this.R.setImage(p.mesh, f.img, f.emi);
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

  drawCursor(ctx) {
    const inp = this.input; if (inp.usingPad) return;
    const x = Math.round(inp.mouse.x), y = Math.round(inp.mouse.y);
    ctx.fillStyle = '#0b080d'; for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.fillRect(x + dx - 1, y + dy - 1, 3, 3);
    ctx.fillStyle = '#9ffff0'; for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.fillRect(x + dx, y + dy, 1, 1);
    ctx.fillStyle = '#eafffb'; ctx.fillRect(x, y, 1, 1);
  }
}
