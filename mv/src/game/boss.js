// Bosses. HP, contact damage, phase count and damage scaling come from the zone's boss entry in the world
// file. Each boss picks from a move list (charge, leap slam with shockwaves, spore volley, ceiling rain,
// geysers, summons, dash slash, homing orbs, blink, wall lances); later phases add moves and speed.
import { clamp, approach, sign } from '../core/util.js';
import { sfx } from '../core/audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const MOVES = {
  boss_warden: { size: [3.7, 3.75], fly: false, p: [['charge', 'leap', 'leap', 'charge'], ['charge', 'leap', 'rain', 'leap']] },
  boss_matron: { size: [3.4, 3.6], fly: false, p: [['volley', 'leap', 'geyser', 'volley'], ['volley', 'leap', 'geyser', 'summon', 'rain']] },
  boss_abbess: { size: [1.6, 3.6], fly: false, p: [['dash', 'geyser', 'dash', 'orbs'], ['dash', 'geyser', 'orbs', 'leap'], ['dash', 'dash', 'geyser', 'orbs', 'rain']] },
  boss_reliquary: { size: [2.6, 3.4], fly: true, p: [['volley', 'blink', 'slam', 'volley'], ['volley', 'blink', 'slam', 'rain', 'summon']] },
  boss_archivist: { size: [1.8, 3.8], fly: false, p: [['dash', 'lances', 'orbs', 'blink'], ['dash', 'lances', 'rain', 'orbs', 'blink', 'dash']] },
};

export class Boss {
  constructor(game, spec, x, y, arena) {
    this.g = game; this.spec = spec; this.ai = spec.ai; this.name = spec.name; this.maxHp = spec.hp; this.hp = spec.hp;
    this.contact = spec.contact || 1; this.scaling = spec.scaling || 'none'; this.phases = spec.phases || 2; this.phase = 0;
    const M = MOVES[this.ai] || MOVES.boss_warden; this.M = M; [this.w, this.h] = M.size.map((v) => v * 1.55); this.flying = M.fly;
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.face = -1; this.ground = false; this.arena = arena;
    this.state = 'intro'; this.st = 0; this.t = 0; this.anim = 'idle'; this.animT = 0; this.flash = 0; this.dead = false; this.isBoss = true;
    this.queue = []; this.speed = 1; this.atkDmg = Math.max(this.contact, 2); this.fade = 0; this.hover = y;
    if (!this.flying) this.settle();
  }
  settle() { const r = this.g.room; let y = Math.floor(this.y + 0.5); for (let k = 0; k < 60 && y > 0 && !r.solid(Math.floor(this.x), y - 1); k++) y--; this.y = y; }
  get cy() { return this.y + this.h / 2; }
  box() { return [this.x - this.w / 2, this.y, this.x + this.w / 2, this.y + this.h]; }
  solidBox(x0, y0, x1, y1) { const r = this.g.room; for (let ty = Math.floor(y0); ty <= Math.floor(y1 - 1e-6); ty++) for (let tx = Math.floor(x0); tx <= Math.floor(x1 - 1e-6); tx++) if (r.solid(tx, ty)) return true; return false; }
  move(dx, dy) {
    let hitX = 0, hitY = 0;
    const sx = Math.ceil(Math.abs(dx) / 0.3) || 1; for (let i = 0; i < sx; i++) { const nx = this.x + dx / sx; if (this.solidBox(nx - this.w / 2, this.y + 0.05, nx + this.w / 2, this.y + this.h)) { hitX = sign(dx); break; } this.x = nx; }
    const sy = Math.ceil(Math.abs(dy) / 0.3) || 1; for (let i = 0; i < sy; i++) { const ny = this.y + dy / sy; if (this.solidBox(this.x - this.w / 2 + 0.05, ny, this.x + this.w / 2 - 0.05, ny + this.h)) { hitY = sign(dy); if (dy < 0) this.y = Math.floor(ny) + 1; break; } this.y = ny; }
    this.ground = hitY < 0 || this.solidBox(this.x - this.w / 2 + 0.1, this.y - 0.06, this.x + this.w / 2 - 0.1, this.y);
    return [hitX, hitY];
  }
  setAnim(a) { if (a !== this.anim) { this.anim = a; this.animT = 0; } }
  pan() { return clamp((this.x - this.g.player.x) / 15, -1, 1); }
  floorY(x) { const r = this.g.room; let y = Math.floor(this.y + 1); for (let k = 0; k < 40 && y > 0 && !r.solid(Math.floor(x), y - 1); k++) y--; return y; }
  ceilY(x) { const r = this.g.room; const b = this.arena; let y = Math.floor(this.g.player.y + 2); for (let k = 0; k < 30 && y < b[3] && !r.solid(Math.floor(x), y + 1); k++) y++; return y; }
  nextMove() {
    if (!this.queue.length) { const list = this.M.p[Math.min(this.phase, this.M.p.length - 1)].slice(); for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } if (list[0] === this.last) list.push(list.shift()); this.queue = list; }
    this.move_ = this.queue.shift(); this.last = this.move_; this.state = this.move_; this.st = 0; this.sub = 0; this.n = 0;
  }
  update(dt) {
    const g = this.g; const p = g.player; dt *= this.speed; this.t += dt; this.st += dt; this.animT += dt; this.flash = Math.max(0, this.flash - dt);
    const dx = p.x - this.x; const grav = () => { if (!this.flying) { this.vy = Math.max(-30, this.vy - 60 * dt); } };
    const step = () => { const r = this.move(this.vx * dt, this.vy * dt); if (this.ground && this.vy < 0) this.vy = 0; return r; };
    this.atkBox = null;
    if (this.flying && !['slam', 'stagger'].includes(this.state)) { this.vy = (this.hover + Math.sin(this.t * 1.6) * 0.6 - this.y) * 3; }
    switch (this.state) {
      case 'intro': this.setAnim('idle'); grav(); step(); if (this.st > 1.6) { this.state = 'idle'; this.st = 0; } return;
      case 'idle': {
        this.face = sign(dx) || this.face; grav(); this.vx = approach(this.vx, 0, 30 * dt); step(); this.setAnim('idle');
        if (this.st > (this.phase ? 0.35 : 0.6)) this.nextMove(); return;
      }
      case 'stagger': grav(); this.vx = approach(this.vx, 0, 20 * dt); step(); this.setAnim('stagger'); if (this.st > 1.1) { this.state = 'idle'; this.st = 0; } return;
      case 'charge': {
        grav();
        if (this.sub === 0) { this.face = sign(dx) || this.face; this.vx = 0; step(); this.setAnim('windup'); if (Math.random() < 0.4) g.fx.dust(this.x * 32 - this.face * 40, this.y * 32, 2, undefined, 1.2); if (this.st > 0.65) { this.sub = 1; this.st = 0; sfx('roar'); g.shake(0.2); } return; }
        if (this.sub === 1) { this.vx = this.face * 15; this.setAnim('charge'); const [hx] = step(); this.atkBox = this.box(); if (Math.random() < 0.6) g.fx.dust(this.x * 32 - this.face * 50, this.y * 32, 2, undefined, 0.8);
          if (hx || this.st > 2) { this.sub = 2; this.st = 0; g.shake(0.6); sfx('stomp'); g.fx.dust(this.x * 32 + this.face * 50, this.y * 32 + 40, 18, undefined, 2); this.vx = -this.face * 4; this.vy = 8;
            if (this.phase > 0) for (let i = 0; i < 6; i++) this.dropRock(this.arena[0] + 2 + Math.random() * (this.arena[2] - this.arena[0] - 4), i * 0.12); } return; }
        this.setAnim('stagger'); this.vx = approach(this.vx, 0, 20 * dt); step(); if (this.st > 0.8) this.endMove(); return;
      }
      case 'leap': {
        grav();
        if (this.sub === 0) { this.face = sign(dx) || this.face; this.vx = 0; step(); this.setAnim('windup'); if (this.st > 0.4) { this.sub = 1; this.st = 0; const T = 1.0; this.vy = 30 * T; this.vx = clamp((p.x - this.x) / T, -14, 14); this.ground = false; this.y += 0.1; sfx('jump'); } return; }
        if (this.sub === 1) { this.setAnim('leap'); step(); this.atkBox = this.box(); if (this.ground && this.st > 0.15) { this.sub = 2; this.st = 0; this.vx = 0; g.shake(0.7); sfx('stomp'); g.fx.dust(this.x * 32, this.y * 32, 24, undefined, 3); g.shockwave(this.x, this.y, this.atkDmg, 9); g.slamFx(this.x, this.y); g.pulse(this.x * 32, this.y * 32 + 20, 220, [1, 0.8, 0.5], 1.2, 0.3); } return; }
        this.setAnim('slam'); step(); if (this.st > 0.5) this.endMove(); return;
      }
      case 'slam': {   // floating: rise above the hero, then drop
        if (this.sub === 0) { this.setAnim('idle'); this.vx = approach(this.vx, clamp(dx * 3, -12, 12), 40 * dt); this.vy = (p.y + 6 - this.y) * 4; this.move(this.vx * dt, this.vy * dt); if (this.st > 0.9) { this.sub = 1; this.st = 0; sfx('screech', this.pan(), 0.6); } return; }
        if (this.sub === 1) { this.setAnim('slam'); this.vx = 0; this.vy = Math.max(-28, this.vy - 90 * dt); const [, hy] = this.move(0, this.vy * dt); this.atkBox = this.box(); if (hy < 0 || this.st > 1.2) { this.sub = 2; this.st = 0; g.shake(0.7); sfx('stomp'); g.fx.dust(this.x * 32, this.y * 32, 24, undefined, 3); g.shockwave(this.x, this.y, this.atkDmg, 9); g.slamFx(this.x, this.y); for (let i = 0; i < 8; i++) { const a = Math.PI * (0.1 + 0.8 * i / 7); this.g.shoot({ x: this.x, y: this.y + 1, vx: Math.cos(a) * 9, vy: Math.sin(a) * 9, grav: 12, r: 0.3, dmg: this.atkDmg, kind: 'shard', life: 3 }); } } return; }
        this.setAnim('stagger'); if (this.st > 0.7) { this.hover = clamp(p.y + 4, this.arena[1] + 3, this.arena[3] - 4); this.endMove(); } return;
      }
      case 'volley': {
        grav(); this.vx = approach(this.vx, 0, 30 * dt); step(); this.face = sign(dx) || this.face;
        this.setAnim(this.sub ? (this.ai === 'boss_matron' ? 'spit' : 'cast') : 'windup');
        if (this.sub === 0 && this.st > 0.5) { this.sub = 1; this.st = 0; }
        if (this.sub === 1 && this.st > 0.22 * this.n && this.n < (this.phase ? 4 : 3)) {
          this.n++; const ox = this.x + this.face * 1.2, oy = this.y + this.h * 0.8;
          if (this.ai === 'boss_matron') { for (let i = 0; i < 5; i++) { const T = 1.1 + i * 0.05; const tx = p.x + (i - 2) * 2.2 + rnd(-0.5, 0.5); this.g.shoot({ x: ox, y: oy, vx: (tx - ox) / T, vy: ((p.y) - oy + 0.5 * 26 * T * T) / T, grav: 26, r: 0.35, dmg: this.atkDmg, kind: 'glob', life: 4 }); } }
          else { const a0 = Math.atan2(p.y + 1 - oy, p.x - ox); for (let i = -3; i <= 3; i++) { const a = a0 + i * 0.16 + (this.n % 2) * 0.08; this.g.shoot({ x: ox, y: oy, vx: Math.cos(a) * 10, vy: Math.sin(a) * 10, r: 0.28, dmg: this.atkDmg, kind: 'shard', life: 3 }); } }
          sfx('enemyShot', this.pan()); g.shake(0.1);
        }
        if (this.sub === 1 && this.st > 1.1) this.endMove(); return;
      }
      case 'rain': {
        grav(); this.vx = 0; step(); this.setAnim(this.sub ? 'cast' : 'windup');
        if (this.sub === 0 && this.st > 0.55) { this.sub = 1; this.st = 0; sfx('roar'); g.shake(0.5); const n = 8 + this.phase * 3; for (let i = 0; i < n; i++) this.dropRock(this.arena[0] + 2 + Math.random() * (this.arena[2] - this.arena[0] - 4), 0.2 + i * 0.16); }
        if (this.sub === 1 && this.st > 1.6) this.endMove(); return;
      }
      case 'geyser': {
        grav(); this.vx = 0; step(); this.setAnim(this.sub === 0 ? 'windup' : 'cast');
        if (this.sub === 0 && this.st > 0.4) { this.sub = 1; this.st = 0; }
        if (this.sub === 1 && this.st > 0.45 * this.n && this.n < 3 + this.phase) { this.n++; const x = this.n === 1 ? p.x : p.x + p.vx * 0.35; this.g.geyser(x, this.floorY(x), this.atkDmg, this.ai); }
        if (this.sub === 1 && this.st > 0.45 * (3 + this.phase) + 0.7) this.endMove(); return;
      }
      case 'summon': {
        grav(); this.vx = 0; step(); this.setAnim('summon' in this.g.bossAnims(this) ? 'summon' : 'cast');
        if (this.st > 0.7 && !this.sub) { this.sub = 1; sfx('roar'); const roster = this.g.zone.roster.filter((e) => e.ai !== 'charger' && e.ai !== 'knight'); for (let i = 0; i < 2; i++) { const e = roster[Math.floor(Math.random() * roster.length)]; this.g.spawnArenaEnemy(e.name, clamp(this.x + (i ? 4 : -4), this.arena[0] + 2, this.arena[2] - 2), this.y + 3); } }
        if (this.st > 1.4) this.endMove(); return;
      }
      case 'dash': {
        grav();
        if (this.sub === 0) { this.face = sign(dx) || this.face; this.vx = 0; step(); this.setAnim('windup'); if (this.st > (this.phase ? 0.38 : 0.5)) { this.sub = 1; this.st = 0; sfx('dash'); sfx('slash', this.pan()); } return; }
        if (this.sub === 1) { this.setAnim('dash'); this.vx = this.face * 22; const [hx] = step(); this.atkBox = [this.x - this.w / 2 - 0.5, this.y, this.x + this.w / 2 + 0.5, this.y + this.h]; this.g.fx.ghost(this.g.bossFrame(this), this.x * 32, this.y * 32, this.face < 0, [0.5, 0.9, 1], 0.5, 0.25);
          if (hx || this.st > 0.55) { this.sub = 2; this.st = 0; this.vx = 0; if (hx) { g.shake(0.3); sfx('stomp'); } } return; }
        this.setAnim('slash'); step(); if (this.st > 0.45) this.endMove(); return;
      }
      case 'orbs': {
        grav(); this.vx = 0; step(); this.setAnim('cast'); this.face = sign(dx) || this.face;
        if (this.st > 0.55 && !this.sub) { this.sub = 1; sfx('spell'); const n = 4 + this.phase * 2; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; this.g.shoot({ x: this.x + Math.cos(a) * 2, y: this.cy + Math.sin(a) * 2, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, r: 0.32, dmg: this.atkDmg, kind: 'orb', life: 4.5, home: 5.5, delay: 0.25 + i * 0.08 }); } }
        if (this.st > 1.5) this.endMove(); return;
      }
      case 'blink': {
        this.setAnim('idle');
        if (this.sub === 0) { this.fade = Math.min(1, this.st / 0.35); if (this.st > 0.4) { this.sub = 1; this.st = 0; const a = this.arena; const side = p.x - a[0] > a[2] - p.x ? -1 : 1; this.x = clamp(p.x + side * rnd(5, 8), a[0] + 2.5, a[2] - 2.5); if (this.flying) { this.hover = clamp(p.y + rnd(3, 5), a[1] + 3, a[3] - 4); this.y = this.hover; } else this.y = this.floorY(this.x); this.face = sign(p.x - this.x) || 1; } return; }
        this.fade = 1 - Math.min(1, this.st / 0.3); if (this.st > 0.35) { this.fade = 0; this.endMove(); } return;
      }
      case 'lances': {
        grav(); this.vx = 0; step(); this.setAnim('cast');
        if (this.st > 0.35 * this.n + 0.4 && this.n < 3 + this.phase) { this.n++; const y = p.y + 0.6 + rnd(-0.3, 1.2); const fromL = Math.random() < 0.5; const a = this.arena; this.g.lance(fromL ? a[0] + 1 : a[2] - 1, y, fromL ? 1 : -1, this.atkDmg); }
        if (this.st > 0.35 * (3 + this.phase) + 1.2) this.endMove(); return;
      }
    }
  }
  dropRock(x, delay) { const y = this.ceilY(x) + 0.5; this.g.shoot({ x, y, vx: 0, vy: 0, grav: 40, r: 0.4, dmg: this.atkDmg, kind: this.ai === 'boss_archivist' ? 'icicle' : this.ai === 'boss_reliquary' ? 'shard' : 'rock', life: 3, delay, warn: true }); }
  endMove() { this.state = 'idle'; this.st = 0; }
  hurt(dmg, dirx) {
    if (this.dead || this.state === 'intro' || this.fade > 0.5) return false;
    this.hp -= dmg; this.flash = 0.08;
    const th = this.phases === 3 ? [0.66, 0.33] : [0.5];
    if (this.phase < th.length && this.hp / this.maxHp <= th[this.phase]) { this.phase++; this.speed = 1 + this.phase * 0.14; this.state = 'stagger'; this.st = 0; this.queue = []; this.g.onBossPhase(this); }
    if (this.hp <= 0) { this.dead = true; return 'kill'; }
    return 'hit';
  }
}
