// The Alchemist: Vexari boss of the Vat Depths. Three phases:
//  P1 (100-60%) Blight flasks (lobbed, telegraphed, leave poison pools) + scythe dash
//  P2 (60-25%)  + summons Blight Imps from the vats, Anima orb spirals
//  P3 (<25%)    enraged: faster cadence, radial bursts and a sweeping teal beam
import * as SP from '../art/sprites.js';
import { RGB } from '../art/palette.js';
import { audio } from '../audio/audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export const ALCHEMIST = { hp: 2600, r: 14, speed: 30, range: 110, fps: 6, glow: [0.3, 1.0, 0.85], rim: [0.6, 1.0, 0.9], gib: [RGB.moss[3], RGB.moss[4], RGB.teal[3], RGB.metal[3], RGB.wood[3]], splat: [[24, 60, 50], [40, 120, 100]], xp: 250, boss: true };

export function bossUpdate(g, e, dt) {
  const p = g.player, P = g.P;
  const hpT = e.hp / e.maxHp;
  const phase = hpT > 0.6 ? 1 : hpT > 0.25 ? 2 : 3;
  if (phase !== e.phase) {
    e.phase = phase;
    if (phase > 1) {
      g.banner = { text: phase === 2 ? 'The Vats Awaken' : 'Unstable Anima', sub: phase === 2 ? 'The Alchemist calls its brood' : 'It injects the last of the Blight', t: 0, col: '#3fe0c8' };
      g.stop(0.12); g.addTrauma(0.6); audio.play('boss_phase'); P.ring(e.x, e.y, 4, 70, 0.6, RGB.teal, 0); P.flash(e.x, e.y - 30, 14, 0.2, RGB.teal);
      g.pulse(e.x, e.y - 30, 260, [0.3, 1, 0.85], 2.5, 3);
      e.cd = 1.2; e.state = 'move'; e.dashing = 0;
    }
  }
  const haste = phase === 3 ? 1.45 : 1;
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
  e.cd -= dt * haste; e.st -= dt * haste;
  let tx = 0, ty = 0, speed = e.D.speed * haste;
  if (e.state === 'move') {
    // circle the player at range
    e.orbit = e.orbit || (Math.random() < 0.5 ? 1 : -1);
    const want = d > 140 ? 1 : d < 80 ? -1 : 0;
    tx = ux * want - uy * e.orbit * 0.8; ty = uy * want + ux * e.orbit * 0.8;
    if (Math.random() < dt * 0.3) e.orbit *= -1;
    if (e.cd <= 0 && !p.dead) {
      const pool = ['flask', 'flask', 'dash'];
      if (phase >= 2) pool.push('spiral', 'summon');
      if (phase >= 3) pool.push('burst', 'beam', 'beam');
      let pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick === 'summon' && g.enemies.filter((q) => q.kind === 'imp' && !q.dead).length > 4) pick = 'spiral';
      e.state = pick; e.st = { flask: 0.6, dash: 0.75, spiral: 2.2, summon: 1.0, burst: 0.7, beam: 2.6 }[pick]; e.step = 0; e.cast = 0;
      if (pick === 'dash') { e.dashDir = [ux, uy];  }
      if (pick === 'beam') { audio.play('lance', { x: e.x, y: e.y, rate: 0.6 }); e.beamA = Math.atan2(dy, dx) - 1.1 * e.orbit; e.beamTele = 0.8; }
    }
  } else if (e.state === 'flask') {
    speed = 0; e.cast += dt;
    if (e.step < (phase === 1 ? 3 : 5) && e.cast > e.step * 0.18) {
      const lead = 0.6, txp = p.x + p.vx * lead + rnd(-30, 30) * e.step * 0.4, typ = p.y + p.vy * lead + rnd(-20, 20) * e.step * 0.4;
      // clamp the landing spot inside the boss room
      const R0 = e.room, cx = R0 ? Math.max((R0.x + 1) * 16, Math.min((R0.x + R0.w - 1) * 16, txp)) : txp, cy = R0 ? Math.max((R0.y + 1) * 16, Math.min((R0.y + R0.h - 1) * 16, typ)) : typ;
      g.bossFlask(e, cx, cy); e.step++; audio.play('spit', e);
    }
    if (e.st <= 0) { e.state = 'move'; e.cd = rnd(1.4, 2.2); }
  } else if (e.state === 'dash') {
    if (e.st > 0.0 && !e.dashing) { speed = 0; if (Math.random() < dt * 30) P.add({ t: 'spark', x: e.x + rnd(-10, 10), y: e.y - rnd(10, 40), z: 0, vx: 0, vy: 0, vz: 20, g: 0, life: 0.3, ramp: RGB.teal, drag: 1 }); }
    if (e.st <= 0 && !e.dashing) { e.dashing = 0.42; audio.play('scythe', e); g.addTrauma(0.2); }
    if (e.dashing) {
      e.dashing -= dt; speed = -1; e.vx = e.dashDir[0] * 330; e.vy = e.dashDir[1] * 330;
      if (Math.random() < dt * 60) g.spawnAfterimage(e);
      if (d < 20) g.hurtPlayer(32, ux, uy, 'high');
      if (e.dashing <= 0) { e.dashing = 0; e.state = 'move'; e.cd = rnd(1.2, 1.8); P.smoke(e.x, e.y, 10, [30, 50, 46], 40); }
    }
  } else if (e.state === 'spiral') {
    speed = 0; e.cast += dt * haste;
    while (e.step < e.cast / 0.06) {
      const a = e.step * 0.42 + (e.spin = (e.spin || 0) + 0.02);
      g.enemyShoot(e, a, 85, g.orbTeal, 14, [0.3, 1, 0.85]); g.enemyShoot(e, a + Math.PI, 85, g.orbTeal, 14, [0.3, 1, 0.85]);
      e.step++;
    }
    if (e.st <= 0) { e.state = 'move'; e.cd = rnd(1.0, 1.6); }
  } else if (e.state === 'summon') {
    speed = 0;
    if (e.step === 0) { e.step = 1; audio.play('portal', { x: e.x, y: e.y, rate: 1.4 }); P.ring(e.x, e.y, 4, 50, 0.6, RGB.teal, 0); g.pulse(e.x, e.y - 30, 200, [0.3, 1, 0.85], 2, 4); }
    if (e.st <= 0) {
      for (let i = 0; i < 3; i++) { const a = Math.random() * Math.PI * 2; const x = e.x + Math.cos(a) * 60, y = e.y + Math.sin(a) * 40; if (!g.solidAt(x, y)) { g.spawnEnemy(x, y, 'imp'); const m = g.enemies[g.enemies.length - 1]; m.room = e.room; } }
      e.state = 'move'; e.cd = rnd(1.5, 2.2);
    }
  } else if (e.state === 'burst') {
    speed = 0;
    if (e.st <= 0) {
      const n = 18, off = Math.random();
      for (let i = 0; i < n; i++) g.enemyShoot(e, off + i / n * Math.PI * 2, 105, g.orbTeal, 16, [0.3, 1, 0.85]);
      for (let i = 0; i < n; i++) g.enemyShoot(e, off + (i + 0.5) / n * Math.PI * 2, 70, g.orbTeal, 16, [0.3, 1, 0.85]);
      g.addTrauma(0.3); P.flash(e.x, e.y - 30, 10, 0.12, RGB.teal); audio.play('acolyte_cast', { x: e.x, y: e.y, rate: 0.7, vol: 1.6 }); e.state = 'move'; e.cd = rnd(1.2, 1.8);
    }
  } else if (e.state === 'beam') {
    speed = 0;
    const len = 260, ox = e.x, oy = e.y - 30;
    if (e.beamTele > 0) {
      e.beamTele -= dt;
      for (let L = 10; L < len; L += 6) if (Math.random() < 0.5) P.add({ t: 'spark', x: ox + Math.cos(e.beamA) * L, y: oy + Math.sin(e.beamA) * L + 12, z: 12, vx: 0, vy: 0, life: 0.05, ramp: [[90, 20, 10], [150, 40, 20], [220, 70, 40], [255, 92, 60], [255, 92, 60], [255, 92, 60]], drag: 0 });
    } else {
      e.beamA += dt * 0.9 * e.orbit * haste;
      let hitLen = len; for (let L = 10; L < len; L += 3) if (g.wallAt(ox + Math.cos(e.beamA) * L, oy + Math.sin(e.beamA) * L + 12)) { hitLen = L; break; }
      for (let L = 8; L < hitLen; L += 2) for (let o = -2; o <= 2; o++) P.add({ t: 'spark', x: ox + Math.cos(e.beamA) * L - Math.sin(e.beamA) * o, y: oy + Math.sin(e.beamA) * L + Math.cos(e.beamA) * o + 12, z: 12, vx: 0, vy: 0, life: 0.03, ramp: [RGB.teal[2], RGB.teal[3], RGB.teal[4], RGB.teal[5], RGB.teal[5], Math.abs(o) < 1 ? RGB.teal[5] : RGB.teal[3]], drag: 0 });
      const ex = ox + Math.cos(e.beamA) * hitLen, ey = oy + Math.sin(e.beamA) * hitLen + 12;
      if (Math.random() < dt * 40) P.sparks(ex, ey, e.beamA + Math.PI, 2, RGB.teal, 120, 1);
      e.beamL = e.beamL || { x: ex, y: ey, r: 90, c: [0.3, 1, 0.85], i: 1.3, base: 1.3 }; if (!g.S.lights.includes(e.beamL)) g.S.lights.push(e.beamL); e.beamL.x = ex; e.beamL.y = ey - 12;
      // damage: point-to-segment distance from player's chest
      const qx = p.x - ox, qy = p.y - 12 - oy, along = qx * Math.cos(e.beamA) + qy * Math.sin(e.beamA), perp = Math.abs(-qx * Math.sin(e.beamA) + qy * Math.cos(e.beamA));
      if (along > 0 && along < hitLen && perp < 7) g.hurtPlayer(22, Math.cos(e.beamA + Math.PI / 2), Math.sin(e.beamA + Math.PI / 2));
      g.trauma = Math.max(g.trauma, 0.18);
    }
    if (e.st <= 0) { e.state = 'move'; e.cd = rnd(1.0, 1.5); if (e.beamL) { g.dropLight(e.beamL); e.beamL = null; } }
  }
  return { tx, ty, speed, tint: e.state !== 'move' && e.state !== 'dash' ? (Math.floor(e.st * 12) % 2) : 0 };
}

// lobbed flask: arcs toward the target with a ground telegraph; bursts into a lingering Blight pool
export function makeFlask(g, e, x, y, o = {}) {
  const img = g.flaskImg || (g.flaskImg = SP.orb(RGB.moss, 3));
  const m = g.R.sprite(img, { kind: 1, x: e.x, y: e.y - (o.small ? 10 : 40), ax: img.w >> 1, ay: img.h >> 1 });
  const T = 0.85;
  g.flasks.push({ x0: e.x, y0: e.y, x1: x, y1: y, t: 0, T, m, small: o.small });
}
export function updateFlasks(g, dt) {
  const P = g.P, p = g.player;
  for (const f of g.flasks) {
    f.t += dt; const k = Math.min(1, f.t / f.T);
    const x = f.x0 + (f.x1 - f.x0) * k, y = f.y0 + (f.y1 - f.y0) * k, z = (f.small ? 10 : 40) * (1 - k) + Math.sin(k * Math.PI) * (f.small ? 36 : 60);
    g.R.place(f.m, x, y - z, y);
    if (Math.random() < dt * 30) P.add({ t: 'spark', x, y, z, vx: 0, vy: 0, life: 0.25, ramp: RGB.moss, drag: 1 });
    if (k >= 1) {
      f.done = true; g.remove(f.m); audio.play('acid', { x, y });
      P.flash(x, y, 7, 0.12, RGB.moss, 4); P.gibs(x, y, 10, [RGB.teal[3], RGB.moss[4], [200, 230, 220]], 80); P.ring(x, y, 3, 20, 0.3, RGB.moss, 0);
      g.pulse(x, y - 6, 100, [0.4, 1, 0.5], 1.2, 5); g.addTrauma(0.12);
      if (Math.hypot(p.x - x, (p.y - y) * 1.3) < (f.small ? 12 : 18)) g.hurtPlayer(f.small ? 16 : 18, 0, 0, 'none', f.small ? ['poison', 5] : ['burn', 5]);
      g.pools.push({ x, y, r: f.small ? 12 : 18, t: 0, life: f.small ? 3 : 4.5, tick: 0 });
    }
  }
  g.flasks = g.flasks.filter((f) => !f.done);
  for (const q of g.pools) {
    q.t += dt; q.tick -= dt;
    const fade = Math.min(1, q.t / 0.2) * Math.min(1, (q.life - q.t) / 0.6);
    P.add({ t: 'pool', x: q.x, y: q.y, r: q.r * (0.9 + 0.1 * fade), life: 0.02, a: fade });
    if (Math.random() < dt * 10) P.add({ t: 'spark', x: q.x + rnd(-q.r, q.r) * 0.8, y: q.y + rnd(-q.r, q.r) * 0.5, z: 0, vx: 0, vy: 0, vz: rnd(10, 30), g: 0, life: 0.5, ramp: RGB.moss, drag: 1 });
    if (q.tick <= 0 && Math.hypot(p.x - q.x, (p.y - q.y) * 1.4) < q.r && !p.dead) { q.tick = 0.45; g.hurtPlayerDot(7); }
  }
  g.pools = g.pools.filter((q) => q.t < q.life);
}

export function clearBossEffects(g, e) {
  for (const f of g.flasks) g.remove(f.m); g.flasks = [];
  g.pools = [];
  if (e.beamL) { g.dropLight(e.beamL); e.beamL = null; }
  for (const s of g.eshots) s.life = 0;
}
