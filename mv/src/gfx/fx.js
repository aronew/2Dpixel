// Visual effects: pixel particles (an additive glow pool in the emissive pass and a lit matter pool in
// the albedo pass), slash crescents, dash afterimages, impact flashes and rings, ambient biome motes.
// World units here are pixels, y up.
import { Raster, sheetOf } from './raster.js';
import { hex } from '../core/util.js';

const rnd = (a, b) => a + Math.random() * (b - a);

// --- slash crescent sheet: hand-stepped pixel crescents (white edge, pale cyan, sky, deep blue), tapered at
// both tips and held in front of the hero. Rows: side (sweeps down), side (sweeps up, combo), up, down. ---
function slashSheet() {
  const FW = 168, FH = 168, PX = 84, PY = 84; const frames = [];
  const COOL = [[255, 255, 255, 255], [200, 238, 255, 255], [112, 176, 238, 255], [50, 84, 172, 255]];
  const WARM = [[255, 255, 255, 255], [255, 240, 204, 255], [255, 186, 104, 255], [190, 88, 46, 255]];   // the combo's rising swing burns gold, a heavier arc
  const draw = (dirRot, k, rev, RAMP = COOL, big = 1) => {
    const R = new Raster(FW, FH);
    const rx = 62 * big, ry = 44 * big, cx = -6, cy = -4, TM = 1.1;          // ellipse in the canonical right-facing frame (y down)
    const head = [0.62, 1.0, 1.0, 1.0][k], tail = [0.0, 0.0, 0.28, 0.58][k];
    const thick = [0.3, 0.36, 0.24, 0.12][k], shift = [0, 0, 1, 2][k];
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      let dx = x + 0.5 - PX, dy = y + 0.5 - PY;
      if (dirRot === 1) { const t = dx; dx = -dy; dy = t; }        // up
      else if (dirRot === 2) { const t = dx; dx = dy; dy = -t; }   // down
      const ex = (dx - cx) / rx, ey = (dy - cy) / ry; if (ex <= 0) continue;
      const r = Math.hypot(ex, ey); if (r > 1) continue;
      const th = Math.atan2(ey, ex); if (Math.abs(th) > TM) continue;
      let sw = (th + TM) / (2 * TM); if (rev) sw = 1 - sw;          // 0 = where the sweep starts
      if (sw < tail || sw > head) continue;
      const span = (sw - tail) / (head - tail);
      const prof = Math.pow(Math.sin(Math.PI * Math.min(1, span * (k === 0 ? 0.62 : 1) + (k === 0 ? 0.38 : 0))), 0.75) * Math.pow(Math.min(1, span * 3.5), 0.6);
      const t = thick * prof; if (t < 0.018) continue;
      const u = (1 - r) / t; if (u > 1) {
        if (u < 1.35 && k < 3 && ((x + y) & 1) === 0) { R.px(x, y, RAMP[3], 1); continue; }   // dithered trailing fringe
        // two broken wind lines trailing inside the crescent
        if (k === 1 || k === 2) { const w = (1 - r - t); const lane = Math.round(w / 0.055); if (lane >= 1 && lane <= 2 && Math.abs(w - lane * 0.055) < 0.012 && span > 0.25 + lane * 0.12 && ((Math.floor(span * 26) + lane) % 4 !== 0)) R.px(x, y, RAMP[Math.min(3, 2 + lane - 1 + shift)], 1); }
        continue;
      }
      let band = u < 0.24 ? 0 : u < 0.46 ? 1 : u < 0.72 ? 2 : 3;
      band = Math.min(3, band + shift);
      if (k === 3 && ((x + y) & 1) && band === 3) continue;
      R.px(x, y, RAMP[band], 1);
    }
    frames.push(R);
  };
  for (let k = 0; k < 4; k++) draw(0, k, false);
  for (let k = 0; k < 4; k++) draw(0, k, true, WARM, 1.12);
  for (let k = 0; k < 4; k++) draw(1, k, false);
  for (let k = 0; k < 4; k++) draw(2, k, false);
  const s = sheetOf(frames, 4); return { ...s, ax: PX, ay: PY };
}

export class FX {
  constructor(game, R) {
    this.g = game; this.R = R;
    this.G = R.points(9000, true); this.M = R.points(7000, false);
    this.G.p.position.z = 160; this.M.p.position.z = 150;
    this.parts = [];
    const sl = slashSheet(); this.slashSheet = { ...sl, tex: R.tex(sl.canvas, 'slash') };
    this.slashPool = []; for (let i = 0; i < 6; i++) {
      const s = R.sprite(this.slashSheet, { z: 118, lit: 2, occlude: false }); s.g = R.sprite(this.slashSheet, { glow: true, z: 210, glowMul: 0.13 });   // the arc sits between the enemies and the hero: the blade leads its own smear
      s.tr = [0, 1].map((j) => { const q = R.sprite(this.slashSheet, { z: 117 - j, lit: 2, occlude: false }); q.u.dissolve.value = j ? 0.72 : 0.45; q.u.tint.value.set(...(j ? [0.32, 0.5, 0.9] : [0.55, 0.75, 1.0])); q.show(false); return q; });   // dithered afterimages of the previous frames
      s.show(false); s.g.show(false); s.t = 1; this.slashPool.push(s); }
    this.ghosts = []; this.ambient = []; this.ambT = 0;
  }
  setHero(heroSheetGlow) {
    if (this.ghostsReady) return; this.ghostsReady = true;
    for (let i = 0; i < 10; i++) { const s = this.R.sprite(heroSheetGlow, { glow: true, z: 90 }); s.u.mode.value = 3; s.show(false); s.t = 0; this.ghosts.push(s); }
  }
  add(p) { if (this.parts.length > 9000) return; p.t = 0; p.max = p.life; p.size ??= 2; p.grav ??= 0; p.drag ??= 0; this.parts.push(p); return p; }
  // ---------- presets ----------
  slash(x, y, dir, face, combo) {   // x,y = hero pivot px
    const s = this.slashPool.find((q) => q.t >= 0.19) || this.slashPool[0];
    s.t = 0; s.dir = dir; s.face = face; s.x = x; s.y = y; s.combo = combo; s.show(true); s.g.show(true);
  }
  ghost(frame, x, y, flip, col = [0.35, 0.8, 1.0], a = 0.7, life = 0.22) {
    const s = this.ghosts.find((q) => q.t <= 0); if (!s) return; s.t = life; s.life = life; s.a = a; s.setFrame(frame); s.place(x, y, flip); s.u.tint.value.set(...col); s.u.alpha.value = a; s.show(true);
  }
  spark(x, y, ang, n = 10, col = [1, 0.95, 0.8], spd = 340, life = 0.25) {
    for (let i = 0; i < n; i++) { const a = ang + rnd(-0.7, 0.7), v = rnd(0.35, 1) * spd; this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.4, 1) * life, size: Math.random() < 0.3 ? 3 : 2, c: col, glow: true, drag: 5, streak: true }); }
  }
  streaks(x, y, n, col, len = 60, life = 0.12) {   // radial light streaks for impacts
    for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2); this.add({ x, y, vx: Math.cos(a) * len / life, vy: Math.sin(a) * len / life, life, size: 2, c: col, glow: true, drag: 14, streak: true, sl: 3 }); }
  }
  burst(x, y, ang, n = 8, col = [1, 1, 1], r0 = 10, len = 34, life = 0.13) {   // impact lines: thick rays thrown out from the contact point, long along the blow
    for (let i = 0; i < n; i++) { const a = ang + (i / n) * Math.PI * 2 + rnd(-0.18, 0.18); const along = Math.abs(Math.cos(a - ang)); this.add({ x, y, vx: 0, vy: 0, life: life * rnd(0.8, 1.1), size: 2, c: col, glow: true, ray: [a, r0 + rnd(0, 4), len * (0.45 + 0.75 * along) * rnd(0.8, 1.15), along > 0.7 ? 5 : 3] }); }
  }
  flash(x, y, r, col = [1, 1, 1], life = 0.09, ang) { this.add({ x, y, vx: 0, vy: 0, life, size: 2, c: col, glow: true, disc: r, rot: ang ?? rnd(0, Math.PI) }); }
  ring(x, y, r0, r1, col, life = 0.25, w = 2, flat = 1) { this.add({ x, y, vx: 0, vy: 0, life, size: w, c: col, glow: true, ring: [r0, r1], flat }); }
  dust(x, y, n = 6, col = [0.72, 0.68, 0.6], spread = 1, up = 1) {
    for (let i = 0; i < n; i++) { const s = rnd(-1, 1); this.add({ x: x + s * 8 * spread, y: y + rnd(0, 4), vx: s * rnd(40, 120) * spread, vy: rnd(10, 60) * up, life: rnd(0.25, 0.55), size: Math.random() < 0.4 ? 3 : 2, c: col, grav: -30, drag: 4, fadeShrink: true }); }
  }
  chunks(x, y, n, cols, spd = 260, up = 220, life = 1.6, size = [2, 4]) {   // debris that bounces on the room
    for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2); const v = rnd(0.3, 1) * spd; this.add({ x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: Math.cos(a) * v, vy: Math.abs(Math.sin(a)) * v * 0.5 + rnd(0.3, 1) * up, life: rnd(0.6, 1) * life, size: Math.floor(rnd(size[0], size[1] + 1)), c: cols[Math.floor(Math.random() * cols.length)], grav: 900, drag: 0.6, bounce: 0.38 }); }
  }
  blood(x, y, ang, n, col, spd = 260) {   // ichor spray along the blow
    for (let i = 0; i < n; i++) { const a = ang + rnd(-0.55, 0.55), v = rnd(0.3, 1) * spd; this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 60, life: rnd(0.35, 0.8), size: Math.random() < 0.3 ? 3 : 2, c: col, grav: 800, drag: 1.5, bounce: 0.1 }); }
  }
  wisps(x, y, n, col, target) {   // silk / soul wisps that home onto the hero
    for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), v = rnd(80, 220); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.4, size: 2, c: col, glow: true, home: target, drag: 2.5, trail: true }); }
  }
  focusSwirl(p, t) {
    const x = p.x * 32, y = p.y * 32 + 30; if (Math.random() < 0.7) { const a = rnd(0, Math.PI * 2), r = rnd(26, 44); this.add({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.cos(a) * r * 3, vy: -Math.sin(a) * r * 3, life: 0.3, size: 2, c: [1, 0.95, 0.75], glow: true }); }
  }
  // ---------- ambient motes per biome, spawned around the camera ----------
  ambientUpdate(dt, kind, col, cx, cy, room, st) {
    this.ambT += dt; const want = kind === 'snow' ? 70 : kind === 'drip' ? 26 : 46;
    const jump = this.lastCX == null || Math.abs(cx - this.lastCX) > 200 || Math.abs(cy - this.lastCY) > 200; const cdx = jump ? 0 : cx - this.lastCX, cdy = jump ? 0 : cy - this.lastCY; this.lastCX = cx; this.lastCY = cy;
    { // depth motes: big soft out-of-focus motes drifting in front of the play plane (parallax 1.25-1.5) and a few behind it
      let nb = 0; for (const p of this.ambient) if (p.bokeh) nb++;
      while (nb < 10) { const par = Math.random() < 0.6 ? rnd(1.25, 1.5) : rnd(0.72, 0.86); const p = { x: cx + rnd(-60, 1020), y: cy + rnd(-40, 580), vx: rnd(-9, 9), vy: rnd(-5, 7), life: rnd(6, 12), size: par > 1 ? 3 : 2, c: col, glow: true, wander: 4, bokeh: par, blink: rnd(0, 6) }; p.t = 0; p.max = p.life; p.amb = true; p.grav = 0; p.drag = 0; this.ambient.push(p); nb++; }
      for (const p of this.ambient) if (p.bokeh) { p.x -= cdx * (p.bokeh - 1); p.y -= cdy * (p.bokeh - 1); }
    }
    if (st && st.leaves) { // falling leaves, lit by the room: they tumble (flat, edge-on, flat) and sway as they drop
      let nl = 0; for (const p of this.ambient) if (p.leaf) nl++;
      while (nl < st.leaves) { const lc = Math.random() < 0.5 ? st.leafC : st.leafLC; const p = { x: cx + rnd(-40, 1000), y: cy + rnd(200, 640), vx: rnd(-10, 6), vy: -rnd(14, 26), life: rnd(7, 12), size: 2, c: lc, c2: lc.map((v) => v * 0.6), glow: false, leaf: true, ph: rnd(0, 6), spin: rnd(2.5, 5), lit: true }; p.t = 0; p.max = p.life; p.amb = true; p.grav = 0; p.drag = 0; this.ambient.push(p); nl++; }
      for (const p of this.ambient) if (p.leaf) p.vx = Math.sin(p.t * 1.3 + p.ph) * 22 - 4;
    }
    if (room && room.lights) for (const L of room.lights) {   // embers lifting off every candle and lantern flame in view
      if (!L.flick || L.c[0] < L.c[2] * 1.5 || L.x < cx - 40 || L.x > cx + 1000 || L.y < cy - 40 || L.y > cy + 580) continue;
      if (Math.random() < dt * 0.9) { const p = { x: L.x + rnd(-5, 5), y: L.y + rnd(-2, 8), vx: rnd(-8, 8), vy: rnd(18, 42), life: rnd(1.2, 2.6), size: Math.random() < 0.25 ? 2 : 1, c: [1, 0.62, 0.3], glow: true, wander: 16, blink: rnd(0, 6) }; p.t = 0; p.max = p.life; p.amb = true; p.grav = 0; p.drag = 0; this.ambient.push(p); }
    }
    this.ambient = this.ambient.filter((p) => p.t < p.max);
    let nd = 0; for (const p of this.ambient) if (p.dust) nd++;
    while (nd < 44) {   // fine dust in the air everywhere: 1px, pale, lit by the room's lights, settling slowly
      const p = { x: cx + rnd(-40, 1000), y: cy + rnd(-40, 580), vx: rnd(-6, 4), vy: -rnd(3, 11), life: rnd(5, 10), size: Math.random() < 0.15 ? 2 : 1, c: [0.92, 0.9, 0.8], glow: false, wander: 6, dust: true };
      p.t = 0; p.max = p.life; p.amb = true; p.grav = 0; p.drag = 0; this.ambient.push(p); nd++;
    }
    let nk = 0; for (const p of this.ambient) if (p.bio) nk++;
    while (nk++ < want) {
      const x = cx + rnd(-40, 1000), y = cy + rnd(-40, 580); let p;
      if (kind === 'firefly') p = { x, y, vx: rnd(-10, 10), vy: rnd(-8, 8), life: rnd(3, 7), size: 2, c: col, glow: true, wander: 30, blink: rnd(0, 6) };
      else if (kind === 'spore') p = { x, y, vx: rnd(-6, 6), vy: rnd(6, 18), life: rnd(4, 8), size: Math.random() < 0.3 ? 2 : 1, c: col, glow: true, wander: 10, blink: rnd(0, 6) };
      else if (kind === 'snow') p = { x, y: cy + rnd(0, 600), vx: rnd(-20, -6), vy: rnd(-30, -14), life: rnd(4, 9), size: Math.random() < 0.25 ? 2 : 1, c: [0.9, 0.95, 1], glow: false, wander: 12, lit: true };
      else if (kind === 'drip') { p = { x, y: cy + rnd(200, 560), vx: 0, vy: -rnd(120, 200), life: rnd(1, 3), size: 1, c: col, glow: true, grav: 300, splash: true }; }
      else if (kind === 'ember') p = { x, y: cy + rnd(-40, 300), vx: rnd(-12, 12), vy: rnd(18, 50), life: rnd(2, 5), size: Math.random() < 0.3 ? 2 : 1, c: col, glow: true, wander: 25, blink: rnd(0, 6) };
      else p = { x, y, vx: rnd(-5, 5), vy: rnd(-4, 10), life: rnd(4, 8), size: Math.random() < 0.3 ? 2 : 1, c: col, glow: true, wander: 8, blink: rnd(0, 6) };
      p.t = 0; p.max = p.life; p.amb = true; p.bio = true; p.grav ??= 0; p.drag ??= 0; this.ambient.push(p);
    }
    for (const p of this.ambient) {
      p.t += dt; if (p.wander) { p.vx += rnd(-1, 1) * p.wander * dt * 4; p.vy += rnd(-1, 1) * p.wander * dt * 4; }
      p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.splash && room && room.solid(Math.floor(p.x / 32), Math.floor(p.y / 32))) { p.t = p.max; for (let i = 0; i < 3; i++) this.add({ x: p.x, y: Math.ceil(p.y / 32) * 32, vx: rnd(-40, 40), vy: rnd(30, 70), life: 0.3, size: 1, c: p.c, glow: true, grav: 400 }); }
      if (room && (p.lit || p.dust) && room.solid(Math.floor(p.x / 32), Math.floor(p.y / 32))) p.t = p.max;
    }
  }
  clearAmbient() { this.ambient.length = 0; }
  clear() { this.parts.length = 0; this.ambient.length = 0; for (const s of this.slashPool) { s.t = 1; s.show(false); s.g.show(false); for (const q of s.tr) q.show(false); } for (const g of this.ghosts) { g.t = 0; g.show(false); } }

  update(dt) {
    const room = this.g.room; const hero = this.g.player;
    for (const p of this.parts) {
      p.t += dt;
      if (p.home && hero) { const tx = hero.x * 32, ty = hero.y * 32 + 30; const dx = tx - p.x, dy = ty - p.y; const d = Math.hypot(dx, dy) || 1; const k = Math.min(1, p.t * 1.6); p.vx += (dx / d) * 1900 * k * dt; p.vy += (dy / d) * 1900 * k * dt; if (d < 14 && p.t > 0.25) { p.t = p.max; p.onArrive && p.onArrive(); } }
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
      p.vy -= p.grav * dt;
      const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
      if (p.bounce != null && room) {
        if (room.solid(Math.floor(nx / 32), Math.floor(p.y / 32))) { p.vx = -p.vx * p.bounce; } else p.x = nx;
        if (room.solid(Math.floor(p.x / 32), Math.floor(ny / 32))) { if (p.vy < 0 && Math.abs(p.vy) < 60) { p.vy = 0; p.vx *= 0.8; p.rest = true; } else p.vy = -p.vy * p.bounce; p.vx *= 0.7; } else p.y = ny;
      } else { p.x = nx; p.y = ny; }
    }
    this.parts = this.parts.filter((p) => p.t < p.max);
    for (const s of this.slashPool) {
      if (s.t >= 0.19) { if (s.vis) { s.show(false); s.g.show(false); for (const q of s.tr) q.show(false); } continue; }
      s.t += dt; const k = s.t < 0.03 ? 0 : s.t < 0.1 ? 1 : s.t < 0.15 ? 2 : 3; const base = s.dir === 'up' ? 8 : s.dir === 'down' ? 12 : s.combo ? 4 : 0;   // the full crescent holds longest
      const hx = this.g.player.x * 32, hy = this.g.player.y * 32;
      const px = s.dir === 'side' ? hx + s.face * 4 : hx, py = s.dir === 'up' ? hy + 34 : s.dir === 'down' ? hy + 18 : hy + 32;
      for (const q of [s, s.g]) { q.setFrame(base + k); q.place(Math.round(px), Math.round(py), s.face < 0); }
      s.g.u.alpha.value = k < 2 ? 1 : 0.5;
      s.tr.forEach((q, j) => { const kk = k - 1 - j; if (kk < 0) { q.show(false); return; } q.show(true); q.setFrame(base + kk); q.place(Math.round(px - s.face * (3 + j * 3)), Math.round(py - (s.dir === 'up' ? 3 + j * 3 : s.dir === 'down' ? -3 - j * 3 : 0)), s.face < 0); });
    }
    for (const g of this.ghosts) { if (g.t <= 0) { if (g.vis) g.show(false); continue; } g.t -= dt; g.u.alpha.value = g.a * Math.max(0, g.t / g.life); if (g.t <= 0) g.show(false); }
  }
  draw() {
    const fill = (pool, glow) => {
      let n = 0; const { pos, col, size, al, max } = pool;
      const put = (x, y, c, s, a) => { if (n >= max) return; pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = 0; col[n * 3] = c[0]; col[n * 3 + 1] = c[1]; col[n * 3 + 2] = c[2]; size[n] = s; al[n] = a; n++; };
      const list = glow ? this.parts.concat(this.ambient) : this.parts.concat(this.ambient);
      for (const p of list) {
        const g = !!p.glow; if (g !== glow) continue;
        const life = 1 - p.t / p.max; let a = glow ? Math.min(1, life * 1.6) : 1; if (p.blink != null) a *= 0.45 + 0.55 * Math.max(0, Math.sin(p.t * 2.2 + p.blink)); if (p.amb) a *= Math.min(1, p.t * 2, (p.max - p.t) * 2);
        let s = p.size; if (p.fadeShrink && life < 0.5) s = Math.max(1, s - 1);
        if (!glow && p.fadeShrink && life < 0.25) continue;
        if (p.disc) {   // impact star: a small hot core and four tapered rays (long along the hit, short across it)
          const r = p.disc * (0.55 + 0.45 * life); const rc = Math.max(2, r * 0.2); const st = 2;
          for (let yy = -rc; yy <= rc; yy += st) for (let xx = -rc; xx <= rc; xx += st) if (xx * xx + yy * yy <= rc * rc) put(p.x + xx, p.y + yy, p.c, st, a);
          for (let k = 0; k < 4; k++) { const an = p.rot + k * Math.PI / 2; const L = r * (k % 2 ? 0.8 : 1.8) * (0.6 + 0.4 * life); const cx = Math.cos(an), cy = Math.sin(an);
            for (let d = rc; d < L; d += 1) { const f = 1 - d / L; put(Math.round(p.x + cx * d), Math.round(p.y + cy * d), p.c, f > 0.6 ? 2 : 1, a * 0.9); } }
          continue; }
        if (p.ray) { const [an, r0, L, w] = p.ray; const u = 1 - life; const cx = Math.cos(an), cy = Math.sin(an); const d0 = r0 + L * 0.55 * u * u, d1 = r0 + L * Math.min(1, 0.35 + u * 2.2);
          for (let d = d0; d < d1; d += 1) { const f = (d - d0) / Math.max(1, d1 - d0); put(Math.round(p.x + cx * d), Math.round(p.y + cy * d), p.c, f < 0.45 ? w : f < 0.8 ? Math.max(1, w - 1) : 1, a); } continue; }
        if (p.ring) { const r = p.ring[0] + (p.ring[1] - p.ring[0]) * (1 - life * life); const nn = Math.max(8, Math.floor(r * 0.9)); for (let i = 0; i < nn; i++) { const an = (i / nn) * Math.PI * 2; put(p.x + Math.cos(an) * r, p.y + Math.sin(an) * r * (p.flat || 1), p.c, p.size, a); } continue; }
        if (p.streak || p.trail) { const L = p.sl || 2; const sp = Math.hypot(p.vx, p.vy) || 1; const steps = Math.min(8, Math.ceil(sp * 0.012 * L)); for (let i = 0; i <= steps; i++) put(p.x - p.vx / sp * i * 2, p.y - p.vy / sp * i * 2, p.c, Math.max(1, s - (i > steps / 2 ? 1 : 0)), a * (1 - i / (steps + 1))); continue; }
        if (p.bokeh) { const k = p.bokeh > 1 ? 1 : 0.6; put(p.x, p.y, p.c, s, a * 0.5 * k); for (const [ox, oy] of [[-s, 0], [s, 0], [0, -s], [0, s]]) put(p.x + ox, p.y + oy, p.c, s, a * 0.2 * k); continue; }   // a soft out-of-focus disc
        if (p.leaf) { const ph = Math.sin(p.t * p.spin + p.ph); if (Math.abs(ph) < 0.35) { put(p.x, p.y, p.c2, 1, 1); put(p.x, p.y + 1, p.c, 1, 1); } else { const dx = ph > 0 ? 1 : -1; put(p.x, p.y, p.c, 2, 1); put(p.x + dx * 2, p.y + (ph > 0 ? -1 : 1), p.c2, 1, 1); } continue; }
        put(p.x, p.y, p.c, s, a);
      }
      if (glow && this.onGlow) this.onGlow(put); if (!glow && this.onMatter) this.onMatter(put);
      pool.n = n; pool.g.setDrawRange(0, n);
      for (const k of ['position', 'color', 'size', 'alpha']) pool.g.attributes[k].needsUpdate = true;
    };
    fill(this.G, true); fill(this.M, false);
  }
}
export const colf = (h) => hex(h).map((v) => v / 255);
