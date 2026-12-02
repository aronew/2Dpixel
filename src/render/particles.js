// CPU-rasterised pixel particles. Two screen-sized layers are redrawn every frame:
// a glow layer (emissive, additive, blooms) and a matter layer (smoke, gibs, feathers; lit albedo).
// Everything snaps to the native pixel grid so effects stay crisp pixel art.
import { Img } from '../art/img.js';
import { RGB } from '../art/palette.js';
import { bayer } from '../art/rng.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export class Particles {
  constructor(R, NW, NH) {
    this.R = R; this.NW = NW; this.NH = NH; this.list = [];
    this.glow = R.dynamicLayer(NW, NH, 1);
    this.matter = R.dynamicLayer(NW, NH, 2);
  }
  add(p) { p.age = 0; p.z = p.z || 0; p.vz = p.vz || 0; this.list.push(p); return p; }

  // ---- emitters
  sparks(x, y, ang, n, ramp = RGB.violet, spd = 140, spread = 0.9) {
    for (let i = 0; i < n; i++) { const a = ang + rnd(-spread, spread), s = rnd(0.35, 1) * spd;
      this.add({ t: 'spark', x, y, z: rnd(6, 14), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.8, vz: rnd(10, 60), g: 260, life: rnd(0.15, 0.4), ramp, drag: 4 }); }
  }
  ring(x, y, r0, r1, life, ramp, z = 8) { this.add({ t: 'ring', x, y, z, r0, r1, life, ramp }); }
  flash(x, y, r, life, ramp, z = 10) { this.add({ t: 'flash', x, y, z, r, life, ramp }); }
  embers(x, y, n, ramp = RGB.ember) {
    for (let i = 0; i < n; i++) this.add({ t: 'spark', x: x + rnd(-6, 6), y: y + rnd(-3, 3), z: rnd(2, 16), vx: rnd(-20, 20), vy: rnd(-10, 10), vz: rnd(20, 70), g: -10, life: rnd(0.5, 1.2), ramp, drag: 1.5 });
  }
  smoke(x, y, n, col = [40, 36, 48], spd = 30) {
    for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), s = rnd(0.3, 1) * spd;
      this.add({ t: 'smoke', x, y, z: rnd(4, 14), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vz: rnd(4, 20), g: -6, life: rnd(0.4, 0.9), r: rnd(2, 4), col, drag: 3 }); }
  }
  gibs(x, y, n, cols, spd = 90) {
    for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), s = rnd(0.3, 1) * spd;
      this.add({ t: 'gib', x, y, z: rnd(6, 16), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vz: rnd(40, 110), g: 320, life: rnd(1.2, 2.4), col: cols[(Math.random() * cols.length) | 0], size: Math.random() < 0.3 ? 2 : 1, drag: 1.2 }); }
  }
  feathers(x, y, n, ang) {
    const cols = [RGB.metal[2], RGB.metal[3], RGB.violet[3]];
    for (let i = 0; i < n; i++) { const a = ang + Math.PI + rnd(-1, 1), s = rnd(20, 60);
      this.add({ t: 'gib', x, y, z: rnd(8, 18), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rnd(5, 30), g: 40, life: rnd(0.5, 1.0), col: cols[(Math.random() * 3) | 0], size: 1, drag: 3, flutter: true }); }
  }

  // melee crescent: sweeps from (ang - arc/2) to (ang + arc/2) in `dir`, thick white-hot edge
  slash(x, y, ang, dir, r0, r1, arc, ramp, life = 0.2, z = 12) { return this.add({ t: 'slash', x, y, z, ang, dir, r0, r1, arc, ramp, life }); }
  // big muzzle flash: forward spike + side petals + hot core, 3 beats
  muzzle(x, y, ang, size, ramp, z = 12, big = false) { this.add({ t: 'muzzle', x, y, z, ang, size, ramp, big, seed: Math.random() * 100, life: big ? 0.11 : 0.09 }); }
  // thick expanding shockwave band
  shock(x, y, r0, r1, life, ramp, z = 6, thick = 3) { this.add({ t: 'shock', x, y, z, r0, r1, life, ramp, thick }); }
  // directional impact star: a 3-beat burst (pip -> star -> scattered pixels) oriented along `ang`
  star(x, y, ang, size, ramp, z = 12) { this.add({ t: 'star', x, y, z, ang, size: size * 1.5, life: 0.2, ramp }); }
  // danger telegraph: a ground lane (len>0) or disc (len=0) in a reserved red-orange, filling as `fill` 0->1
  tele(x, y, ang, len, wid, life) { return this.add({ t: 'tele', x, y, ang, len, wid, life, fill: 0 }); }
  scorch(x, y, r = 3) { this.add({ t: 'scorch', x, y, r, life: 2.2 }); }
  // ambient dust motes kept alive around the camera
  motes(camX, camY, n = 45) {
    let c = 0; for (const p of this.list) if (p.t === 'mote') c++;
    for (; c < n; c++) this.add({ t: 'mote', x: camX + rnd(0, this.NW), y: camY + rnd(0, this.NH + 20), z: rnd(4, 30), vx: rnd(-4, 4), vy: rnd(-3, 1), life: rnd(3, 7), ph: rnd(0, 6) });
  }

  // ---- shatter: slice a sprite into its own pixel chunks and throw them. Each chunk starts exactly
  // where it sat in the sprite (z = its height above the base), so the object visibly bursts apart,
  // tumbles in 90-degree steps, bounces and settles before dithering away.
  shatter(img, ax, ay, x, y, o = {}) {
    const { dirX = 0, dirY = 0, power = 1, min = 3, max = 6, flip = false, life = 3, white = 0.06, up = 1, bright = 0 } = o;
    const W = img.w, H = img.h, d = img.d; let n = 0;
    const cols = []; for (let px = 0; px < W;) { const s = min + ((Math.random() * (max - min + 1)) | 0); cols.push([px, Math.min(W, px + s)]); px += s; }
    for (let py = 0; py < H;) {
      const sh = min + ((Math.random() * (max - min + 1)) | 0), y1 = Math.min(H, py + sh);
      for (const [x0, x1] of cols) {
        const cw = x1 - x0, ch = y1 - py, px = new Uint8ClampedArray(cw * ch * 4); let any = 0;
        for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
          const si = ((py + j) * W + (flip ? W - 1 - (x0 + i) : x0 + i)) * 4, di = (j * cw + i) * 4;
          if (d[si + 3] > 127) { px[di] = d[si] * (1 + bright) + bright * 40; px[di + 1] = d[si + 1] * (1 + bright) + bright * 30; px[di + 2] = d[si + 2] * (1 + bright) + bright * 30; px[di + 3] = 255; any++; }
        }
        if (any < 2) continue;
        const cx = x0 + cw / 2 - (flip ? W - ax : ax), cz = ay - (py + ch / 2);
        const ox = cx / Math.max(4, W / 2), sp = rnd(30, 90) * power;
        const vx = (ox * 0.8 + dirX * 1.1 + rnd(-0.5, 0.5)) * sp, vy = (rnd(-0.6, 0.6) + dirY * 0.9) * sp * 0.7;
        this.add({ t: 'chunk', px, w: cw, h: ch, x: x + cx, y: y + rnd(-2, 3), z: Math.max(0, cz), vx, vy, vz: rnd(30, 110) * power * up * (0.6 + 0.4 * Math.max(0, cz) / Math.max(8, ay)), g: 420, life: life * rnd(0.75, 1.25), glow: bright, rot: 0, spin: rnd(6, 16) * (Math.random() < 0.5 ? -1 : 1), ra: 0, white, drag: 1.4 });
        n++;
      }
      py = y1;
    }
    return n;
  }
  // soul wisp: rises out of a kill, hangs a beat, then streaks into `target` and calls onHit
  soul(x, y, target, ramp, onHit) {
    this.add({ t: 'soul', x: x + rnd(-4, 4), y, z: rnd(10, 18), vx: rnd(-40, 40), vy: rnd(-20, 10), vz: rnd(40, 80), life: 3, ramp, target, onHit, trail: [] });
  }

  clearTelegraphs() { this.list = this.list.filter((p) => p.t !== 'tele' && p.t !== 'pool'); }
  update(dt) {
    for (const p of this.list) {
      if (p.once) { if (p.ticked) p.age = p.life + 1; p.ticked = true; continue; } // one-frame primitives: drawn once, gone on the next update
      p.age += dt;
      if (p.t === 'soul') {
        p.trail.push([p.x, p.y - p.z]); if (p.trail.length > 6) p.trail.shift();
        if (p.age < 0.35) { p.vz *= Math.exp(-4 * dt); p.z += p.vz * dt; p.vx *= Math.exp(-3 * dt); p.vy *= Math.exp(-3 * dt); }
        else { const tx = p.target.x - p.x, ty = (p.target.y - 10) - (p.y - p.z), dd = Math.hypot(tx, ty) || 1, a = 900 * Math.min(1, (p.age - 0.35) * 3);
          p.vx += tx / dd * a * dt; p.vy += ty / dd * a * dt; const k = Math.exp(-2.5 * dt); p.vx *= k; p.vy *= k;
          if (dd < 7) { p.age = p.life; if (p.onHit) p.onHit(p); } }
        p.x += p.vx * dt; p.y += p.vy * dt; continue;
      }
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
      p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt;
      if (p.g !== undefined) { p.vz -= p.g * dt; p.z += p.vz * dt; if (p.z < 0) { p.z = 0; if (p.t === 'chunk' && Math.abs(p.vz) > 25) p.spin *= 0.5; else if (p.t === 'chunk') p.spin = 0; p.vz = -p.vz * 0.35; p.vx *= 0.6; p.vy *= 0.6; } }
      if (p.t === 'chunk' && p.spin) { p.ra += p.spin * dt; p.rot = ((Math.round(p.ra) % 4) + 4) % 4; }
      if (p.flutter) p.x += Math.sin(p.age * 14 + p.y) * 0.4;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(camX, camY) {
    const G = this.glow.img, M = this.matter.img;
    G.d.fill(0); M.d.fill(0);
    const cx = Math.round(camX), cy = Math.round(camY);
    for (const p of this.list) {
      const t = p.once ? 0 : p.age / p.life;
      const sx = Math.round(p.x - cx), sy = Math.round(p.y - p.z - cy);
      if (p.t === 'spark') {
        const k = Math.max(0, Math.min(p.ramp.length - 1, Math.round((1 - t) * (p.ramp.length - 1))));
        G.set(sx, sy, p.ramp[k]);
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > 60) G.set(Math.round(sx - p.vx / sp), Math.round(sy - p.vy / sp), p.ramp[Math.max(0, k - 2)]);
      } else if (p.t === 'beam') {
        // thick energy beam: white-hot core, bright sheath, dithered edge, pulses racing down its length
        const c = Math.cos(p.ang), s2 = Math.sin(p.ang), tm = p.ph || 0;
        for (let a = 0; a <= p.len; a += 0.5) {
          const ww = Math.max(0.6, p.w * (a < 8 ? 0.45 + a / 14.5 : 1) + Math.sin(a * 0.33 - tm * 40) * Math.min(1.1, p.w * 0.22));
          const band = (((a - tm * 460) % 52) + 52) % 52 < 6, n = Math.ceil(ww + 1);
          for (let b = -n; b <= n; b += 0.5) {
            const k = Math.abs(b) / ww; if (k > 1.25) continue;
            const X = Math.round(sx + a * c - b * s2), Y = Math.round(sy + a * s2 + b * c);
            const col = k < 0.24 ? p.ramp[5] : k < 0.5 ? (band ? p.ramp[5] : p.ramp[4]) : k < 0.8 ? p.ramp[band ? 4 : 3] : k < 1 ? p.ramp[2] : bayer(X, Y) < 0.5 ? p.ramp[1] : null;
            if (col) G.set(X, Y, col);
          }
        }
      } else if (p.t === 'arc') {
        // jagged lightning, re-rolled every frame so it crackles
        const x0 = p.x - cx, y0 = p.y - cy, x1 = p.x1 - cx, y1 = p.y1 - cy, d = Math.hypot(x1 - x0, y1 - y0) || 1, n = Math.max(2, Math.ceil(d / 8)), nx = -(y1 - y0) / d, ny = (x1 - x0) / d;
        let px = x0, py = y0; const hot = t < 0.55;
        for (let i = 1; i <= n; i++) {
          const u = i / n, j = i === n ? 0 : (Math.random() - 0.5) * 11 * Math.sin(u * Math.PI), tx = x0 + (x1 - x0) * u + nx * j, ty = y0 + (y1 - y0) * u + ny * j, sl = Math.ceil(Math.hypot(tx - px, ty - py));
          for (let q = 0; q <= sl; q++) { const X = Math.round(px + (tx - px) * q / sl), Y = Math.round(py + (ty - py) * q / sl); G.set(X, Y, hot ? [255, 255, 255] : p.ramp[4]); if (hot) { G.set(X + 1, Y, p.ramp[4]); G.set(X, Y + 1, p.ramp[3]); G.set(X - 1, Y, p.ramp[3]); } }
          if (hot && i < n && Math.random() < 0.3) { const bx = tx + (Math.random() - 0.5) * 14, by = ty + (Math.random() - 0.5) * 10, bl = Math.ceil(Math.hypot(bx - tx, by - ty)); for (let q = 0; q <= bl; q++) G.set(Math.round(tx + (bx - tx) * q / bl), Math.round(ty + (by - ty) * q / bl), p.ramp[3]); }
          px = tx; py = ty;
        }
      } else if (p.t === 'halo') {
        // orbiting ring around a hovering sphere: two tilted ellipses with bright beads
        for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2 + p.ph; G.set(Math.round(sx + Math.cos(a) * p.r), Math.round(sy + Math.sin(a) * p.r * 0.38), p.ramp[i % 10 < 3 ? 5 : 3]); G.set(Math.round(sx + Math.cos(-a) * p.r * 0.5), Math.round(sy + Math.sin(-a) * p.r), p.ramp[i % 10 < 2 ? 4 : 2]); }
      } else if (p.t === 'slash') {
        const prog = Math.min(1, t / 0.45), fade = t < 0.45 ? 1 : 1 - (t - 0.45) / 0.55;
        const a0 = p.ang - p.dir * p.arc / 2, sweep = p.arc * prog;
        const steps = Math.ceil(p.r1 * p.arc * 1.6);
        for (let i = 0; i <= steps; i++) {
          const u = i / steps; if (u * p.arc > sweep) break;
          const a = a0 + p.dir * u * p.arc, age = (sweep - u * p.arc) / p.arc; // 0 at the leading edge
          const taper = Math.sin(Math.PI * Math.min(1, u * p.arc / Math.max(0.001, sweep))) ;
          const w = Math.max(0, (p.r1 - p.r0) * (0.35 + 0.65 * taper) * (1 - age * 0.8) * fade);
          for (let r = p.r1 - w; r <= p.r1; r += 0.7) {
            const k = (r - (p.r1 - w)) / Math.max(1, w); // 0 inner .. 1 outer edge
            const ci = k > 0.82 ? 5 : k > 0.6 ? 4 : k > 0.3 ? 3 : 2;
            const c = age > 0.55 ? Math.max(1, ci - 2) : age > 0.3 ? Math.max(1, ci - 1) : ci;
            G.set(Math.round(sx + Math.cos(a) * r), Math.round(sy + Math.sin(a) * r * 0.78), p.ramp[c]);
          }
        }
      } else if (p.t === 'muzzle') {
        const c = Math.cos(p.ang), s2 = Math.sin(p.ang), beat = t < 0.34 ? 0 : t < 0.67 ? 1 : 2, L = p.size * (beat === 0 ? 1.15 : beat === 1 ? 1 : 0.6);
        const put = (a, b, col) => G.set(Math.round(sx + a * c - b * s2), Math.round(sy + (a * s2 + b * c)), col);
        for (let a = -2; a <= L; a++) { const wdt = Math.max(0, Math.round((1 - a / L) * (beat === 2 ? 1 : 2.5))); for (let b = -wdt; b <= wdt; b++) put(a, b, p.ramp[Math.abs(b) < wdt * 0.5 && a < L * 0.6 ? 5 : a < L * 0.75 ? 4 : 3]); }
        if (beat < 2) for (const sgn of [-1, 1]) for (let i = 1; i <= L * 0.45; i++) put(i * 0.6, sgn * i * 0.75, p.ramp[i < 3 ? 5 : 3]);
        for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (a * a + b * b <= (beat === 0 ? 9 : 4)) put(a, b, p.ramp[a * a + b * b < 3 ? 5 : 4]);
        if (p.big) {
          // big gun flash: a fan of long tapering blades around the barrel line, white-hot at the root,
          // re-rolled per shot (p.seed) so every flash has its own shape, plus a hot bloom at the muzzle
          const W = [255, 255, 255], k = beat === 0 ? 1 : beat === 1 ? 0.8 : 0.4, sd = p.seed || 0;
          const blades = [[0, 2.1, 2], [0.42, 1.25, 1], [-0.42, 1.25, 1], [0.9, 0.85, 1], [-0.9, 0.85, 1], [1.5, 0.5, 0], [-1.5, 0.5, 0], [2.5, 0.35, 0], [-2.5, 0.35, 0]];
          blades.forEach(([off, len, wd], bi) => {
            const j = Math.sin(sd * 12.9898 + bi * 78.233) * 43758.5453, r = j - Math.floor(j), an = off + (r - 0.5) * 0.22, ln = p.size * len * (0.75 + r * 0.5) * k;
            const ca = Math.cos(an), sa = Math.sin(an);
            for (let d = 2; d <= ln; d += 0.5) { const u = d / ln, w = Math.max(0, wd * (1 - u)); for (let o = -w; o <= w; o += 0.5) put(d * ca - o * sa, d * sa + o * ca, u < 0.35 ? W : u < 0.6 ? p.ramp[5] : u < 0.85 ? p.ramp[4] : p.ramp[3]); }
          });
          const R = beat === 0 ? 5 : beat === 1 ? 4 : 2; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const d2 = a * a + b * b; if (d2 <= R * R) put(a + 1, b, d2 < R * R * 0.45 ? W : p.ramp[5]); }
        }
      } else if (p.t === 'shock') {
        const r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - t, 3)), th = Math.max(1, p.thick * (1 - t)), n = Math.ceil(r * 7);
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; for (let d = 0; d < th; d++) { const rr = r - d, k = d === 0 ? 5 : d < th * 0.5 ? 4 : 2; G.set(Math.round(sx + Math.cos(a) * rr), Math.round(sy + Math.sin(a) * rr * 0.7), p.ramp[Math.max(1, Math.round(k - t * 3))]); } }
      } else if (p.t === 'star') {
        const c = Math.cos(p.ang), s2 = Math.sin(p.ang), L = p.size;
        const beat = t < 0.3 ? 0 : t < 0.7 ? 1 : 2;
        const put = (a, b, col) => G.set(Math.round(sx + a * c - b * s2), Math.round(sy + a * s2 + b * c), col);
        if (beat === 0) { put(0, 0, p.ramp[5]); put(1, 0, p.ramp[4]); put(-1, 0, p.ramp[4]); put(0, 1, p.ramp[4]); put(0, -1, p.ramp[4]); }
        else if (beat === 1) {
          put(0, 0, p.ramp[5]);
          for (let i = 1; i <= L; i++) { const k = i < L * 0.5 ? 5 : 3; put(i, 0, p.ramp[k]); put(-i * 0.6, 0, p.ramp[3]); put(0, i * 0.6, p.ramp[i < 2 ? 5 : 3]); put(0, -i * 0.6, p.ramp[i < 2 ? 5 : 3]); }
          for (let i = 1; i <= L * 0.5; i++) { put(i * 0.7, i * 0.7, p.ramp[2]); put(i * 0.7, -i * 0.7, p.ramp[2]); }
        } else { for (const [a, b] of [[L, 0], [L * 0.6, L * 0.6], [L * 0.6, -L * 0.6], [-L * 0.5, 0], [0, L * 0.7], [0, -L * 0.7]]) put(a, b, p.ramp[2]); }
      } else if (p.t === 'tele') {
        const fill = Math.min(1, p.age / p.life), c = Math.cos(p.ang), s2 = Math.sin(p.ang);
        const pul = 0.75 + 0.25 * Math.sin(p.age * 40);
        const rim = [255 * pul, 92 * pul, 60 * pul], inner = [120, 32, 20], core = [200, 60, 30];
        if (p.len > 0) {
          for (let a = 0; a <= p.len; a++) for (let b = -p.wid; b <= p.wid; b++) {
            const px = Math.round(sx + a * c - b * s2), py = Math.round(sy + (a * s2 + b * c) * 0.8);
            const edge = Math.abs(b) === p.wid || a === p.len;
            if (edge) G.set(px, py, rim);
            else if (a <= p.len * fill) G.set(px, py, core.map((v) => v * 0.55));
            else G.set(px, py, inner.map((v) => v * 0.45));
          }
        } else {
          const R = p.wid; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
            const d = Math.hypot(x, y * 1.4); if (d > R) continue;
            if (d > R - 1) G.set(sx + x, sy + y, rim);
            else if (d < R * fill) G.set(sx + x, sy + y, core.map((v) => v * 0.55));
            else G.set(sx + x, sy + y, inner.map((v) => v * 0.45));
          }
        }
      } else if (p.t === 'pool') {
        // Blight pool: bubbling toxic green, bright rim, dithered body
        const R = p.r, a = p.a ?? 1;
        for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
          const d = Math.hypot(x, y * 1.6) / R; if (d > 1) continue;
          const wob = Math.sin((x + y) * 0.7 + p.x * 0.1 + performance.now() * 0.004) * 0.06;
          if (d > 0.88 + wob) G.set(sx + x, sy + y, [60 * a, 200 * a, 90 * a]);
          else if (bayer(sx + x, sy + y) < 0.55 * a) G.set(sx + x, sy + y, d < 0.4 ? [40 * a, 150 * a, 70 * a] : [24 * a, 100 * a, 50 * a]);
        }
      } else if (p.t === 'scorch') {
        const a = 1 - t; for (let y = -p.r; y <= p.r; y++) for (let x = -p.r; x <= p.r; x++) {
          if (x * x + y * y * 2 > p.r * p.r) continue; if (bayer(sx + x, sy + y) < a * 0.7) M.set(sx + x, sy + y, [20, 14, 22], 200);
        }
      } else if (p.t === 'mote') {
        const fade = Math.sin(Math.min(1, t) * Math.PI);
        const tw = 0.6 + 0.4 * Math.sin(p.age * 3 + p.ph);
        const v = Math.round(70 * fade * tw);
        if (v > 8) G.set(sx, sy, [v * 0.8, v * 0.75, v]);
      } else if (p.t === 'ring') {
        const r = p.r0 + (p.r1 - p.r0) * Math.sqrt(t), k = Math.round((1 - t) * (p.ramp.length - 1));
        const n = Math.ceil(r * 7);
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; G.set(Math.round(sx + Math.cos(a) * r), Math.round(sy + Math.sin(a) * r * 0.7), p.ramp[k]); }
      } else if (p.t === 'flash') {
        const r = p.r * (1 - t * 0.5), k = Math.round((1 - t) * (p.ramp.length - 1));
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
          const d = (x * x + y * y) / (r * r); if (d > 1) continue;
          G.set(sx + x, sy + y, p.ramp[Math.max(0, k - (d > 0.5 ? 1 : 0))]);
        }
      } else if (p.t === 'smoke') {
        const r = p.r * (1 + t), a = (1 - t) * 0.8;
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
          if (x * x + y * y > r * r) continue;
          if (bayer(sx + x, sy + y) < a) M.set(sx + x, sy + y, p.col, 220);
        }
      } else if (p.t === 'chunk') {
        if (t > 0.75 && bayer(sx, sy) > (1 - t) * 4) continue;
        const w = p.w, h = p.h, r = p.rot, wt = p.age < p.white;
        const bw = r & 1 ? h : w, bh = r & 1 ? w : h, ox = sx - (bw >> 1), oy = sy - bh;
        if (p.z > 2) for (let i = 0; i < bw; i++) M.set(ox + i, Math.round(p.y - cy), [8, 6, 10], 150);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const k = (j * w + i) * 4; if (!p.px[k + 3]) continue;
          const X = r === 0 ? i : r === 1 ? h - 1 - j : r === 2 ? w - 1 - i : j, Y = r === 0 ? j : r === 1 ? i : r === 2 ? h - 1 - j : w - 1 - i;
          if (wt) G.set(ox + X, oy + Y, [255, 240, 225]); else { M.set(ox + X, oy + Y, [p.px[k], p.px[k + 1], p.px[k + 2]]); if (p.glow) { const gk = p.glow * 0.5 * Math.max(0.35, 1 - t * 1.2); G.set(ox + X, oy + Y, [p.px[k] * gk, p.px[k + 1] * gk, p.px[k + 2] * gk]); } }
        }
      } else if (p.t === 'soul') {
        for (let i = 0; i < p.trail.length; i++) { const [tx, ty] = p.trail[i]; G.set(Math.round(tx - cx), Math.round(ty - cy), p.ramp[Math.min(p.ramp.length - 1, 1 + i >> 1)]); }
        const b = p.ramp[p.ramp.length - 1]; G.set(sx, sy, [255, 255, 255]); G.set(sx + 1, sy, b); G.set(sx - 1, sy, b); G.set(sx, sy + 1, b); G.set(sx, sy - 1, b);
      } else if (p.t === 'gib') {
        const fade = t > 0.8 ? bayer(sx, sy) < (1 - t) * 5 : true; if (!fade) continue;
        M.set(sx, sy, p.col); if (p.size > 1) { M.set(sx + 1, sy, p.col); M.set(sx, sy + 1, p.col.map((v) => v * 0.7)); }
      }
    }
    this.glow.upload(cx, cy); this.matter.upload(cx, cy);
  }
}
