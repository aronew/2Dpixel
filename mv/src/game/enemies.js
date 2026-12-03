// Enemies. Values come from the zone roster in the world file (room kit config): hp, contact damage,
// damageScaling preset (incoming needle damage is multiplied by the preset's level multiplier), shell
// shards and rosary drops. Behaviour is per archetype (`ai`), each a small state machine with readable
// wind-ups: crawler, wallcrawler, flyer, hopper, spitter, charger, knight, thrower, caster.
// Units: tiles and seconds, y up, (x, y) = bottom centre of the body box.
import { clamp, approach, sign } from '../core/util.js';
import { sfx } from '../core/audio.js';

export const NEEDLE = [5, 9, 13, 17, 21];
export const SCALING = { none: [1, 1, 1, 1, 1], early125: [1.25, 1, 1, 1, 1], flat80: [1, 0.8, 0.8, 0.8, 0.8], early140: [1.4, 1.2, 1, 1, 1], early150: [1.5, 1.2, 1, 1, 1], late70: [1, 0.9, 0.9, 0.7, 0.7], steep: [1, 0.8, 0.75, 0.6, 0.6] };
export const needleDamage = (lvl, scaling) => Math.max(1, Math.round(NEEDLE[lvl] * (SCALING[scaling] || SCALING.none)[lvl]));

import { ESCALE } from '../gfx/enemyArt.js';
const SIZE = { crawler: [1.3, 0.8], wallcrawler: [0.9, 0.9], flyer: [0.9, 0.8], hopper: [1.0, 0.95], spitter: [1.0, 1.25], charger: [1.6, 1.15], knight: [0.9, 1.75], thrower: [0.9, 1.4], caster: [0.9, 1.5] };
const rnd = (a, b) => a + Math.random() * (b - a);

export class Enemy {
  constructor(game, spec, x, y, opt = {}) {
    this.g = game; this.spec = spec; this.ai = spec.ai; this.name = spec.name;
    this.maxHp = spec.hp; this.hp = spec.hp; this.contact = spec.contact || 1; this.scaling = spec.scaling || 'none';
    [this.w, this.h] = (SIZE[this.ai] || [1, 1]).map((v) => v * 1.4 * (ESCALE[this.ai] || 1));
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.face = Math.random() < 0.5 ? -1 : 1; this.ground = false;
    this.state = 'idle'; this.t = rnd(0, 1); this.st = 0; this.anim = 'idle'; this.animT = 0; this.flash = 0; this.stun = 0; this.dead = false;
    this.home = { x, y }; this.aggro = false; this.cd = rnd(0.5, 1.5); this.kb = 0; this.arena = opt.arena || false; this.spawnT = opt.spawnIn ? 0.6 : 0;
    this.flying = this.ai === 'flyer' || this.ai === 'caster';
    if (this.ai === 'wallcrawler') this.initCrawl();
    if (this.ai === 'spitter' || this.ai === 'charger' || this.ai === 'knight' || this.ai === 'thrower' || this.ai === 'crawler' || this.ai === 'hopper') this.settle();
  }
  settle() {   // drop onto the floor below the spawn point
    const r = this.g.room; let y = Math.floor(this.y + 0.5);
    for (let k = 0; k < 40 && y > 0 && !r.solid(Math.floor(this.x), y - 1); k++) y--;
    this.y = y;
  }
  get cx() { return this.x; } get cy() { return this.y + this.h / 2; }
  box() { return [this.x - this.w / 2, this.y, this.x + this.w / 2, this.y + this.h]; }
  solidBox(x0, y0, x1, y1) { const r = this.g.room; for (let ty = Math.floor(y0); ty <= Math.floor(y1 - 1e-6); ty++) for (let tx = Math.floor(x0); tx <= Math.floor(x1 - 1e-6); tx++) if (r.solid(tx, ty)) return true; return false; }
  move(dx, dy) {
    let hitX = 0, hitY = 0;
    const sx = Math.ceil(Math.abs(dx) / 0.3) || 1; for (let i = 0; i < sx; i++) { const nx = this.x + dx / sx; if (this.solidBox(nx - this.w / 2, this.y + 0.02, nx + this.w / 2, this.y + this.h)) { hitX = sign(dx); break; } this.x = nx; }
    const sy = Math.ceil(Math.abs(dy) / 0.3) || 1; for (let i = 0; i < sy; i++) { const ny = this.y + dy / sy; if (this.solidBox(this.x - this.w / 2 + 0.02, ny, this.x + this.w / 2 - 0.02, ny + this.h)) { hitY = sign(dy); if (dy < 0) this.y = Math.floor(ny) + 1; break; } this.y = ny; }
    this.ground = hitY < 0 || this.solidBox(this.x - this.w / 2 + 0.05, this.y - 0.06, this.x + this.w / 2 - 0.05, this.y);
    return [hitX, hitY];
  }
  ledgeAhead(dir) { const r = this.g.room; const fx = Math.floor(this.x + dir * (this.w / 2 + 0.15)); return !r.solid(fx, Math.floor(this.y - 0.5)) || r.cell(fx, Math.floor(this.y + 0.2)) === 2; }
  wallAhead(dir) { return this.solidBox(this.x + dir * (this.w / 2) - 0.05 + dir * 0.1, this.y + 0.1, this.x + dir * (this.w / 2) + 0.05 + dir * 0.1, this.y + this.h - 0.1); }
  playerDist() { const p = this.g.player; return [p.x - this.x, (p.y + 0.95) - this.cy]; }
  sees(range) { const [dx, dy] = this.playerDist(); if (Math.hypot(dx, dy) > range) return false; return this.g.lineClear(this.x, this.cy, this.g.player.x, this.g.player.y + 1.2); }
  setAnim(a) { if (a !== this.anim) { this.anim = a; this.animT = 0; } }
  gravity(dt, g = 60) { this.vy = Math.max(-30, this.vy - g * dt); }
  notice() { if (this.aggro) return; this.aggro = true; this.g.onNotice(this); }

  update(dt) {
    this.t += dt; this.st += dt; this.animT += dt; this.flash = Math.max(0, this.flash - dt); this.cd -= dt;
    if (this.spawnT > 0) { this.spawnT -= dt; return; }
    if (this.kb > 0) {   // knockback after a hit
      this.kb -= dt; if (!this.flying) this.gravity(dt); this.move(this.vx * dt, this.vy * dt); this.vx = approach(this.vx, 0, 30 * dt); if (this.flying) this.vy = approach(this.vy, 0, 30 * dt);
      if (this.kb <= 0 && this.ai === 'wallcrawler') this.initCrawl();
      return;
    }
    if (this.stun > 0) { this.stun -= dt; if (!this.flying) { this.gravity(dt); this.move(0, this.vy * dt); } this.setAnim(this.g.enemyAnimName(this, 'hurt')); return; }
    const fn = this['ai_' + this.ai] || this.ai_crawler; fn.call(this, dt);
  }
  // ---- crawler: patrols, turns at walls and ledges ----
  ai_crawler(dt) {
    this.gravity(dt); const sp = 2.1;
    if (this.ground && (this.wallAhead(this.face) || this.ledgeAhead(this.face))) this.face = -this.face;
    this.vx = this.face * sp; const [hx] = this.move(this.vx * dt, this.vy * dt); if (hx) this.face = -this.face;
    if (this.ground) this.vy = 0; this.setAnim('walk');
  }
  // ---- wallcrawler: follows the rock surface around corners ----
  initCrawl() {
    const r = this.g.room; let cx = Math.floor(this.x), cy = Math.floor(this.y + 0.3);
    for (let k = 0; k < 30 && r.solid(cx, cy); k++) cy++;
    const dirs = [[0, 1], [-1, 0], [0, -1], [1, 0]];   // n (away from rock)
    let n = null; for (const d of dirs) if (r.solid(cx - d[0], cy - d[1])) { n = d; break; }
    if (!n) { let k = 0; while (k < 40 && !r.solid(cx, cy - 1)) { cy--; k++; } n = [0, 1]; }
    this.c = [cx, cy]; this.n = n; this.tg = [n[1] * this.face, -n[0] * this.face]; if (this.tg[0] === 0 && this.tg[1] === 0) this.tg = [1, 0];
    this.prog = 0; this.from = [cx, cy]; this.to = [cx, cy]; this.next();
  }
  next() {
    const r = this.g.room; const [cx, cy] = this.c; const [nx, ny] = this.n; const [tx, ty] = this.tg;
    if (r.solid(cx + tx, cy + ty) || r.cell(cx + tx, cy + ty) === 2) { this.n = [-tx, -ty]; this.tg = [nx, ny]; this.from = this.to = [cx, cy]; this.prog = 1; this.turnT = 0.12; return; }
    if (!r.solid(cx + tx - nx, cy + ty - ny)) { this.from = [cx, cy]; this.to = [cx + tx - nx, cy + ty - ny]; this.pendingN = [tx, ty]; this.pendingT = [-nx, -ny]; this.prog = 0; this.corner = true; return; }
    this.from = [cx, cy]; this.to = [cx + tx, cy + ty]; this.prog = 0; this.corner = false;
  }
  ai_wallcrawler(dt) {
    if (this.turnT > 0) { this.turnT -= dt; }
    else {
      this.prog += dt * (this.corner ? 1.6 : 2.4) / (this.corner ? 1.4 : 1);
      if (this.prog >= 1) { this.c = this.to; if (this.corner) { this.n = this.pendingN; this.tg = this.pendingT; this.corner = false; } this.next(); }
    }
    const k = Math.min(1, this.prog); const fx = this.from[0] + (this.to[0] - this.from[0]) * k, fy = this.from[1] + (this.to[1] - this.from[1]) * k;
    // body sits against the surface: offset from the cell centre toward the rock
    this.x = fx + 0.5 - this.n[0] * 0.05; this.y = fy + 0.5 - this.n[1] * 0.5 - this.h / 2 + (this.n[1] > 0 ? this.h / 2 : this.n[1] < 0 ? -this.h / 2 + 0.5 : 0.05);
    if (this.n[1] > 0) this.y = fy; else if (this.n[1] < 0) this.y = fy + 1 - this.h; else this.y = fy + 0.05;
    this.setAnim('walk');
  }
  // ---- flyer: drifts at home, chases when it sees you, dives from close range ----
  ai_flyer(dt) {
    const [dx, dy] = this.playerDist(); const d = Math.hypot(dx, dy);
    if (!this.aggro && this.sees(9)) this.notice();
    if (this.aggro && d > 16) this.aggro = false;
    if (this.state === 'windup') { this.vx = approach(this.vx, -sign(dx) * 2, 30 * dt); this.vy = approach(this.vy, 1.5, 30 * dt); this.setAnim('windup'); if (this.st > 0.38) { this.state = 'dive'; this.st = 0; const k = 15 / (d || 1); this.vx = dx * k; this.vy = dy * k; sfx('screech', this.pan(), 1.2); } }
    else if (this.state === 'dive') { this.setAnim('dive'); const [hx, hy] = this.move(this.vx * dt, this.vy * dt); if (hx || hy || this.st > 0.32) { this.state = 'recover'; this.st = 0; if (hx) this.vx = -this.vx * 0.3; if (hy) this.vy = -this.vy * 0.3; } return; }
    else if (this.state === 'recover') { this.vx = approach(this.vx, 0, 25 * dt); this.vy = approach(this.vy, 0, 25 * dt); if (this.st > 0.5) { this.state = 'idle'; this.cd = rnd(1.4, 2.4); } this.setAnim('fly'); }
    else if (this.aggro) {
      const sp = 5.2; const wob = Math.sin(this.t * 3.1) * 1.6; const tx = dx / (d || 1) * sp, ty = dy / (d || 1) * sp + wob;
      this.vx = approach(this.vx, tx, 11 * dt); this.vy = approach(this.vy, ty, 11 * dt); this.face = sign(dx) || this.face; this.setAnim('fly');
      if (d < 5.5 && this.cd <= 0 && this.g.lineClear(this.x, this.cy, this.g.player.x, this.g.player.y + 1)) { this.state = 'windup'; this.st = 0; }
    } else {
      const hx = this.home.x + Math.sin(this.t * 0.6) * 2.5 - this.x, hy = this.home.y + Math.sin(this.t * 1.3) * 0.8 - this.y;
      this.vx = approach(this.vx, clamp(hx, -2, 2), 6 * dt); this.vy = approach(this.vy, clamp(hy, -2, 2), 6 * dt); if (Math.abs(this.vx) > 0.2) this.face = sign(this.vx); this.setAnim('fly');
    }
    const [hx, hy] = this.move(this.vx * dt, this.vy * dt); if (hx) this.vx = -this.vx * 0.5; if (hy) this.vy = -this.vy * 0.5;
  }
  // ---- hopper: crouches then leaps at you ----
  ai_hopper(dt) {
    this.gravity(dt); const [dx] = this.playerDist();
    if (!this.aggro && this.sees(10)) this.notice();
    if (this.state === 'air') { const [hx] = this.move(this.vx * dt, this.vy * dt); if (hx) this.vx = -this.vx * 0.3; this.setAnim('jump'); if (this.ground && this.vy <= 0) { this.state = 'land'; this.st = 0; this.vx = 0; this.g.fx.dust(this.x * 32, this.y * 32, 5); sfx('land', this.pan(), 0.4); } return; }
    this.move(0, this.vy * dt); if (this.ground) this.vy = 0;
    if (this.state === 'land') { this.setAnim('land'); if (this.st > 0.22) { this.state = 'idle'; this.st = 0; this.cd = this.aggro ? rnd(0.25, 0.6) : rnd(0.8, 1.8); } return; }
    if (this.state === 'crouch') { this.setAnim('crouch'); if (this.st > 0.26) { this.state = 'air'; this.st = 0; const tx = this.aggro ? clamp(dx * 1.6, -9, 9) : this.face * 3; this.vx = tx; this.vy = this.aggro ? 17 : 11; this.face = sign(tx) || this.face; this.ground = false; this.y += 0.05; sfx('jump'); } return; }
    this.setAnim('idle'); if (this.aggro) this.face = sign(dx) || this.face;
    if (this.cd <= 0) { this.state = 'crouch'; this.st = 0; if (!this.aggro && (this.wallAhead(this.face) || this.ledgeAhead(this.face))) this.face = -this.face; }
  }
  // ---- spitter: inflates, then lobs a spread of globs ----
  ai_spitter(dt) {
    this.gravity(dt); this.move(0, this.vy * dt); if (this.ground) this.vy = 0;
    const [dx] = this.playerDist(); this.face = sign(dx) || this.face;
    if (!this.aggro && this.sees(12)) this.notice(); if (this.aggro && !this.sees(16)) this.aggro = false;
    if (this.state === 'windup') { this.setAnim('windup'); if (this.st > 0.55) { this.state = 'spit'; this.st = 0; this.spit(); } return; }
    if (this.state === 'spit') { this.setAnim('spit'); if (this.st > 0.3) { this.state = 'idle'; this.cd = rnd(1.4, 2.0); } return; }
    this.setAnim('idle'); if (this.aggro && this.cd <= 0) { this.state = 'windup'; this.st = 0; sfx('growl', this.pan(), 1.6); }
  }
  spit() {
    const p = this.g.player; const ox = this.x, oy = this.y + this.h + 0.2; const n = this.maxHp > 40 ? 3 : 2;
    for (let i = 0; i < n; i++) { const tx = p.x + (i - (n - 1) / 2) * 1.8; const T = 0.9 + i * 0.08; const vx = (tx - ox) / T, vy = ((p.y + 0.4) - oy + 0.5 * 30 * T * T) / T; this.g.shoot({ x: ox, y: oy, vx, vy, grav: 30, r: 0.32, dmg: 1, kind: 'glob', life: 4 }); }
    sfx('enemyShot', this.pan());
  }
  // ---- charger: patrols, rears back, then charges until a wall ----
  ai_charger(dt) {
    this.gravity(dt); const [dx, dy] = this.playerDist();
    if (this.state === 'windup') { this.setAnim('windup'); this.vx = 0; this.move(0, this.vy * dt); if (this.ground) this.vy = 0; if (Math.random() < 0.3) this.g.fx.dust(this.x * 32 - this.face * 14, this.y * 32, 1); if (this.st > 0.5) { this.state = 'charge'; this.st = 0; sfx('dash'); } return; }
    if (this.state === 'charge') {
      this.setAnim('charge'); this.vx = this.face * 12.5; const [hx] = this.move(this.vx * dt, this.vy * dt); if (this.ground) this.vy = 0;
      if (Math.random() < 0.5) this.g.fx.dust(this.x * 32 - this.face * 18, this.y * 32, 1, undefined, 0.6);
      if (hx) { this.state = 'stun'; this.st = 0; this.g.shake(0.35); this.g.fx.dust(this.x * 32 + this.face * 24, this.y * 32 + 16, 10, undefined, 1.4); sfx('stomp'); this.vx = -this.face * 3; this.vy = 6; }
      else if (this.st > 1.2 || (this.ground && this.ledgeAhead(this.face))) { this.state = 'skid'; this.st = 0; }
      return;
    }
    if (this.state === 'skid') { this.setAnim('walk'); this.vx = approach(this.vx, 0, 40 * dt); this.move(this.vx * dt, this.vy * dt); if (this.ground) this.vy = 0; if (Math.random() < 0.6) this.g.fx.dust(this.x * 32 + this.face * 10, this.y * 32, 1); if (this.st > 0.35) { this.state = 'idle'; this.cd = 0.9; } return; }
    if (this.state === 'stun') { this.setAnim('stun'); this.vx = approach(this.vx, 0, 20 * dt); this.move(this.vx * dt, this.vy * dt); if (this.ground) this.vy = 0; if (this.st > 1.0) { this.state = 'idle'; this.cd = 0.6; } return; }
    if (!this.aggro && this.sees(10) && Math.abs(dy) < 3) this.notice();
    if (this.aggro && this.cd <= 0 && Math.abs(dy) < 2.5 && Math.abs(dx) < 11 && this.sees(12)) { this.face = sign(dx) || this.face; this.state = 'windup'; this.st = 0; sfx('growl', this.pan(), 0.8); return; }
    if (this.ground && (this.wallAhead(this.face) || this.ledgeAhead(this.face))) this.face = -this.face;
    this.vx = this.face * (this.aggro ? 3 : 1.8); const [hx] = this.move(this.vx * dt, this.vy * dt); if (hx) this.face = -this.face; if (this.ground) this.vy = 0; this.setAnim('walk');
  }
  // ---- knight: approaches behind a shield, lunges or leaps, blocks frontal hits ----
  ai_knight(dt) {
    this.gravity(dt); const [dx, dy] = this.playerDist(); const ad = Math.abs(dx);
    if (!this.aggro && this.sees(10)) this.notice();
    const ground = () => { const [hx] = this.move(this.vx * dt, this.vy * dt); if (this.ground && this.vy < 0) this.vy = 0; return hx; };
    switch (this.state) {
      case 'windup': this.vx = 0; ground(); this.setAnim('windup'); if (this.st > 0.42) { this.state = 'lunge'; this.st = 0; this.vx = this.face * 10; sfx('slash', this.pan()); } return;
      case 'lunge': this.setAnim('slash'); this.vx = approach(this.vx, 0, 30 * dt); ground(); this.atkBox = [this.x + this.face * 0.2, this.y + 0.3, this.x + this.face * 2.4, this.y + 1.7]; if (this.st > 0.32) { this.state = 'recover'; this.st = 0; this.atkBox = null; } return;
      case 'leapWind': this.vx = 0; ground(); this.setAnim('windup'); if (this.st > 0.3) { this.state = 'leap'; this.st = 0; this.vy = 17; this.vx = clamp(dx * 1.3, -8, 8); this.ground = false; this.y += 0.05; sfx('jump'); } return;
      case 'leap': this.setAnim('leap'); ground(); if (this.ground && this.st > 0.1) { this.state = 'recover'; this.st = 0; this.vx = 0; this.g.shake(0.3); this.g.fx.dust(this.x * 32, this.y * 32, 12, undefined, 2); sfx('stomp'); this.g.shockwave(this.x, this.y, 1, 6); this.atkBox = [this.x - 1.6, this.y, this.x + 1.6, this.y + 1.2]; setTimeout(() => { this.atkBox = null; }, 80); } return;
      case 'recover': this.vx = approach(this.vx, 0, 30 * dt); ground(); this.setAnim('land'); if (this.st > 0.45) { this.state = 'idle'; this.cd = rnd(0.5, 1.1); } return;
      case 'block': this.vx = approach(this.vx, 0, 30 * dt); ground(); this.setAnim('block'); if (this.st > 0.35) { this.state = 'idle'; this.cd = Math.min(this.cd, 0.15); } return;
    }
    this.vx = 0;
    if (this.aggro) {
      this.face = sign(dx) || this.face;
      if (this.cd <= 0 && Math.abs(dy) < 3) {
        if (ad < 3.2) { this.state = 'windup'; this.st = 0; sfx('growl', this.pan(), 1.1); return; }
        if (ad < 8 && Math.random() < 0.5) { this.state = 'leapWind'; this.st = 0; sfx('growl', this.pan(), 0.9); return; }
      }
      if (ad > 2.6 && !this.ledgeAhead(this.face) && !this.wallAhead(this.face)) this.vx = this.face * 3.2;
    }
    ground(); this.setAnim(Math.abs(this.vx) > 0.1 ? 'walk' : 'idle');
  }
  // ---- thrower: keeps its distance and lobs projectiles that land where you stand ----
  ai_thrower(dt) {
    this.gravity(dt); const [dx, dy] = this.playerDist(); const ad = Math.abs(dx);
    if (!this.aggro && this.sees(12)) this.notice();
    const ground = () => { const [hx] = this.move(this.vx * dt, this.vy * dt); if (this.ground && this.vy < 0) this.vy = 0; return hx; };
    if (this.state === 'windup') { this.vx = 0; ground(); this.setAnim('windup'); if (this.st > 0.5) { this.state = 'throw'; this.st = 0; this.throwIt(); } return; }
    if (this.state === 'throw') { this.vx = 0; ground(); this.setAnim('throw'); if (this.st > 0.35) { this.state = 'idle'; this.cd = rnd(1.4, 2.2); } return; }
    this.vx = 0;
    if (this.aggro) {
      this.face = sign(dx) || this.face;
      if (this.cd <= 0 && ad < 14) { this.state = 'windup'; this.st = 0; sfx('growl', this.pan(), 1.3); return; }
      const want = ad < 5 ? -this.face : ad > 10 ? this.face : 0;
      if (want && !this.ledgeAhead(want) && !this.wallAhead(want)) this.vx = want * 2.6;
    }
    ground(); this.setAnim(Math.abs(this.vx) > 0.1 ? 'walk' : 'idle');
  }
  throwIt() {
    const p = this.g.player; const ox = this.x + this.face * 0.4, oy = this.y + this.h + 0.3; const T = clamp(Math.abs(p.x - ox) / 9, 0.6, 1.2);
    const vx = (p.x + p.vx * 0.3 - ox) / T, vy = ((p.y + 0.5) - oy + 0.5 * 34 * T * T) / T;
    this.g.shoot({ x: ox, y: oy, vx, vy, grav: 34, r: 0.38, dmg: this.contact, kind: 'rock', life: 4, spin: true }); sfx('bow', this.pan());
  }
  // ---- caster: floats, blinks to a new spot, casts homing orbs or a fan of bolts ----
  ai_caster(dt) {
    const [dx, dy] = this.playerDist(); const d = Math.hypot(dx, dy); this.face = sign(dx) || this.face;
    if (!this.aggro && this.sees(12)) this.notice();
    this.vy = Math.sin(this.t * 2) * 0.6; this.vx = approach(this.vx, 0, 6 * dt); this.move(this.vx * dt, this.vy * dt);
    if (this.state === 'fadeout') { this.fade = Math.min(1, this.st / 0.3); if (this.st > 0.35) { this.blink(); this.state = 'fadein'; this.st = 0; } this.setAnim('float'); return; }
    if (this.state === 'fadein') { this.fade = 1 - Math.min(1, this.st / 0.3); if (this.st > 0.3) { this.state = 'idle'; this.fade = 0; this.cd = rnd(0.4, 0.8); } this.setAnim('float'); return; }
    if (this.state === 'cast') { this.setAnim('cast'); if (this.st > 0.55 && !this.casted) { this.casted = true; this.castIt(); } if (this.st > 0.9) { this.state = 'idle'; this.cd = rnd(1.2, 2); this.casts = (this.casts || 0) + 1; } return; }
    this.setAnim('float');
    if (this.aggro && this.cd <= 0) {
      if ((this.casts || 0) >= 2 || d < 3) { this.state = 'fadeout'; this.st = 0; this.casts = 0; sfx('focus'); }
      else { this.state = 'cast'; this.st = 0; this.casted = false; sfx('screech', this.pan(), 0.7); }
    }
  }
  blink() {
    const r = this.g.room; const p = this.g.player;
    for (let k = 0; k < 30; k++) { const a = Math.random() * Math.PI * 2, rr = rnd(5, 8); const x = p.x + Math.cos(a) * rr, y = p.y + 1 + Math.abs(Math.sin(a)) * rr * 0.7; if (x < 1 || y < 1 || x > r.W - 1 || y > r.H - 2) continue; if (this.solidBox(x - 0.6, y - 0.2, x + 0.6, y + this.h + 0.4)) continue; if (!this.g.lineClear(x, y + 0.7, p.x, p.y + 1)) continue; this.x = x; this.y = y; return; }
  }
  castIt() {
    const p = this.g.player; const ox = this.x + this.face * 0.6, oy = this.y + this.h * 0.6;
    if (Math.random() < 0.5) { for (let i = 0; i < 3; i++) this.g.shoot({ x: ox, y: oy + (i - 1) * 0.6, vx: this.face * 2 + (i - 1), vy: 2 + i, r: 0.3, dmg: 1, kind: 'orb', life: 3.2, home: 7, delay: i * 0.12 }); }
    else { const a0 = Math.atan2(p.y + 1 - oy, p.x - ox); for (let i = -2; i <= 2; i++) { const a = a0 + i * 0.22; this.g.shoot({ x: ox, y: oy, vx: Math.cos(a) * 9, vy: Math.sin(a) * 9, r: 0.26, dmg: 1, kind: 'bolt', life: 2.5 }); } }
    sfx('enemyShot', this.pan());
  }
  pan() { return clamp((this.x - this.g.player.x) / 15, -1, 1); }

  // ---- damage ----
  hurt(dmg, dirx, diry, src) {
    if (this.dead || this.spawnT > 0) return false;
    if (this.ai === 'knight' && src === 'needle' && (this.state === 'idle' || this.state === 'block') && sign(dirx) === -this.face && Math.random() < 0.45) {
      this.state = 'block'; this.st = 0; this.g.onBlock(this); return 'block';
    }
    this.hp -= dmg; this.flash = 0.09;
    const heavy = this.ai === 'charger' || this.ai === 'knight';
    if (this.ai !== 'wallcrawler' || this.hp <= 0) { this.kb = heavy ? 0.08 : 0.16; this.vx = sign(dirx) * (heavy ? 3 : 8); this.vy = this.flying ? diry * 4 : (diry > 0 ? 6 : 3); }
    if (this.ai === 'flyer' && (this.state === 'windup' || this.state === 'dive')) { this.state = 'recover'; this.st = 0; }
    if (!this.aggro) this.notice();
    if (this.hp <= 0) { this.dead = true; return 'kill'; }
    return 'hit';
  }
}

export function spawnEnemy(game, name, x, y, opt) {
  const spec = game.world.roster.get(name); if (!spec) return null;
  return new Enemy(game, spec, x, y, opt);
}
