// Vaelora town ground: lush grass with tuft glyphs and flower specks, ragged dirt patches,
// red brick paths, plank walkways, a flagstone plaza, a pond with shoreline and tilled farm soil.
// Materials come from map.mat (one byte per pixel-tile cell): see MAT below.
import { Img } from './img.js';
import { hex } from './palette.js';
import { hash2, fbm, bayer } from './rng.js';

export const MAT = { GRASS: 0, BRICK: 1, DIRT: 2, PLANK: 3, PLAZA: 4, WATER: 5, SOIL: 6, FOREST: 7 };
const T = 16;
const C = (a) => a.map(hex);
const G = C(['#1c3a26', '#24492d', '#2f5c35', '#3c723d', '#4c8845', '#62a052', '#82bb62', '#a6d27a']);
const D = C(['#4a2e1c', '#5e3c24', '#7a5030', '#946540', '#ad7c4e', '#c4945e']);
const B = C(['#3e1714', '#5a201a', '#76302a', '#8f3e32', '#a84e3c', '#c0644a']);
const P = C(['#3a1c18', '#58281f', '#72362a', '#8a4434', '#a05442']);
const S = C(['#3c3f48', '#555a64', '#6b717b', '#828994', '#9aa1ab', '#b4bac2']);
const W = C(['#1c3a6e', '#25509a', '#2f68c0', '#3f80d6', '#62a0e6', '#a8d2f6']);
const SO = C(['#3a2418', '#4e3020', '#64402a', '#7a5034']);
const F = C(['#020a0c', '#021b22', '#022b2c', '#043c3a', '#064b44', '#0d5d54', '#147363', '#1f8b76', '#3fa58a']);
const clampi = (v, a, b) => (v < a ? a : v > b ? b : v);

export function bakeTownGround(map) {
  const Wd = map.w * T, H = map.h * T, img = new Img(Wd, H), seed = map.seed || 3;
  const matAt = (px, py) => { const tx = Math.floor(px / T), ty = Math.floor(py / T); if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return 0; return map.mat[ty * map.w + tx]; };
  // ragged material boundaries: sample the tile material at a noise-displaced position
  const mat = (x, y) => {
    const m0 = matAt(x, y);
    if (m0 === MAT.BRICK || m0 === MAT.PLANK || m0 === MAT.PLAZA) return m0; // crisp built edges
    const j = (fbm(x / 9, y / 9, seed + 1, 2) - 0.5) * 10, k = (fbm(x / 9 + 30, y / 9, seed + 2, 2) - 0.5) * 10;
    const m1 = matAt(x + j, y + k);
    return (m1 === MAT.BRICK || m1 === MAT.PLANK || m1 === MAT.PLAZA) ? m0 : m1;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) {
    const m = mat(x, y); let col;
    if (m === MAT.GRASS) {
      const n = fbm(x / 40, y / 40, seed + 5, 3), n2 = fbm(x / 12, y / 12, seed + 6, 2);
      let k = 4 + (n > 0.6 ? 1 : n < 0.38 ? -1 : 0);
      if (n2 > 0.62 && bayer(x, y) < (n2 - 0.6) * 4) k += 1;
      if (n2 < 0.36 && bayer(x, y) < (0.38 - n2) * 4) k -= 1;
      col = G[clampi(k, 2, 6)];
    } else if (m === MAT.DIRT) {
      const n = fbm(x / 14, y / 14, seed + 7, 3);
      let k = 3 + (n > 0.6 ? 1 : n < 0.4 ? -1 : 0); if (hash2(x, y, 8) < 0.05) k -= 1; if (hash2(x >> 1, y >> 1, 9) < 0.03) k = 5;
      col = D[clampi(k, 1, 5)];
    } else if (m === MAT.BRICK) {
      // herringbone-ish running bond of small red bricks
      const row = Math.floor(y / 4), off = (row & 1) * 4, bx = Math.floor((x + off) / 8);
      const lx = (x + off) % 8, ly = y % 4, h = hash2(bx, row, seed + 10);
      let k = 3 + (h < 0.3 ? -1 : h > 0.8 ? 1 : 0);
      if (ly === 0) k += 1; if (ly === 3 || lx === 7) k = 0;
      if (lx === 0 && ly < 3) k += 1;
      col = B[clampi(k, 0, 5)];
    } else if (m === MAT.PLANK) {
      const col0 = Math.floor(x / 5), off = hash2(col0, 0, seed + 11) * 16 | 0, seg = Math.floor((y + off) / 16);
      const lx = x % 5, ly = (y + off) % 16, h = hash2(col0, seg, seed + 12);
      let k = 2 + (h < 0.3 ? -1 : h > 0.75 ? 1 : 0);
      if (lx === 4 || ly === 15) k = 0; else if (lx === 0) k += 1;
      if (ly === 3 && (lx === 1 || lx === 3)) k = 0; // nails
      col = P[clampi(k, 0, 4)];
    } else if (m === MAT.PLAZA) {
      const row = Math.floor(y / 7), off = (row & 1) * 5, bx = Math.floor((x + off) / 10), lx = (x + off) % 10, ly = y % 7;
      const h = hash2(bx, row, seed + 13); let k = 3 + (h < 0.25 ? -1 : h > 0.8 ? 1 : 0);
      if (lx === 0 || ly === 0) k = 1; else { if (ly === 1 || lx === 1) k += 1; if (ly === 6 || lx === 9) k -= 1; }
      col = S[clampi(k, 0, 5)];
      if (fbm(x / 16, y / 16, seed + 14, 2) > 0.66 && hash2(x, y, 15) < 0.4) col = G[3]; // moss in the cracks
    } else if (m === MAT.WATER) {
      const n = fbm(x / 20 + performance.now() * 0, y / 20, seed + 16, 2);
      let k = 3 + (n > 0.6 ? 1 : n < 0.4 ? -1 : 0);
      if (hash2(x >> 2, y, seed + 17) < 0.02) k = 5;
      col = W[clampi(k, 1, 5)];
    } else if (m === MAT.SOIL) {
      const row = y % 6; let k = row < 2 ? 3 : row < 4 ? 2 : 1; if (hash2(x, y, 18) < 0.06) k -= 1;
      col = SO[clampi(k, 0, 3)];
    }
    img.set(x, y, col || G[3]);
  }
  // ---- edges: dark lip where water/soil/paths meet grass, sandy shore and lit grass rim
  const raw = (x, y) => mat(x, y);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < Wd - 1; x++) {
    const m = raw(x, y);
    const up = raw(x, y - 1), dn = raw(x, y + 1), lf = raw(x - 1, y), rt = raw(x + 1, y);
    if (m === MAT.WATER) {
      if (up !== MAT.WATER) img.set(x, y, W[0]); else if (raw(x, y - 2) !== MAT.WATER) img.set(x, y, W[1]);
      if (lf !== MAT.WATER || rt !== MAT.WATER || dn !== MAT.WATER) img.set(x, y, [214, 182, 112]);
    } else if (m === MAT.GRASS) {
      if (dn === MAT.WATER) img.set(x, y, [214, 182, 112]);
      else if (up === MAT.BRICK || up === MAT.PLANK || up === MAT.PLAZA || up === MAT.SOIL) img.set(x, y, G[1]); // shadow under built edges
      else if (dn === MAT.BRICK || dn === MAT.PLANK || dn === MAT.PLAZA) img.set(x, y, G[6]);
    } else if ((m === MAT.BRICK || m === MAT.PLAZA) && (up === MAT.GRASS || lf === MAT.GRASS || rt === MAT.GRASS || dn === MAT.GRASS)) {
      img.set(x, y, m === MAT.BRICK ? B[0] : S[0]);
    } else if (m === MAT.SOIL && (up !== MAT.SOIL || lf !== MAT.SOIL || rt !== MAT.SOIL || dn !== MAT.SOIL)) img.set(x, y, D[4]);
  }
  // ---- grass detail: tuft glyphs, flowers and pebbles
  for (let y = 4; y < H - 4; y += 7) for (let x = 3; x < Wd - 3; x += 7) {
    const gx = x + Math.floor(hash2(x, y, 21) * 6), gy = y + Math.floor(hash2(x, y, 22) * 6);
    if (raw(gx, gy) !== MAT.GRASS || raw(gx, gy + 2) !== MAT.GRASS) continue;
    const r = hash2(gx, gy, 23);
    if (r < 0.55) { // "w" tuft: two dark strokes with a lit tip
      img.set(gx, gy, G[2]); img.set(gx + 2, gy, G[2]); img.set(gx + 1, gy + 1, G[2]); img.set(gx + 3, gy + 1, G[2]);
      img.set(gx, gy - 1, G[6]); img.set(gx + 2, gy - 1, G[6]);
    } else if (r < 0.6) { const fc = [[240, 236, 220], [236, 150, 170], [240, 214, 96]][Math.floor(hash2(gx, gy, 24) * 3)]; img.set(gx, gy, fc); img.set(gx + 1, gy + 1, fc); img.set(gx - 1, gy + 1, fc); img.set(gx, gy + 1, [250, 230, 120]); }
    else if (r < 0.63) { img.set(gx, gy, S[3]); img.set(gx + 1, gy, S[4]); img.set(gx, gy + 1, S[1]); img.set(gx + 1, gy + 1, S[2]); }
  }
  // ---- forest plateau rim: a dense canopy mass with a bumpy edge, lit clump tops and a dark
  // foliage drop on its south face (the town sits in a clearing below it)
  const isF = (x, y) => {
    // bumpy boundary: jitter the tile lookup with a clumpy noise (radius ~5px bumps)
    const j = (fbm(x / 7, y / 7, seed + 40, 2) - 0.5) * 12, k = (fbm(x / 7 + 50, y / 7, seed + 41, 2) - 0.5) * 12;
    return matAt(x + j, y + k) === MAT.FOREST;
  };
  const fm = new Uint8Array(Wd * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) fm[y * Wd + x] = isF(x, y) ? 1 : 0;
  const FM = (x, y) => (x < 0 || y < 0 || x >= Wd || y >= H) ? 1 : fm[y * Wd + x];
  const CS = 13; // canopy clump grid (big round tree crowns)
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) {
    if (!FM(x, y)) continue;
    // crowns are drawn back-to-front: the lowest crown covering this pixel wins (overlapping canopy)
    const gx = Math.floor(x / CS), gy = Math.floor(y / CS); let win = null;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const X = gx + i, Y = gy + j, px = (X + 0.15 + hash2(X, Y, 61) * 0.7) * CS, py = (Y + 0.15 + hash2(X, Y, 62) * 0.7) * CS, r = 8 + hash2(X, Y, 63) * 4;
      const d = Math.hypot(x + 0.5 - px, (y + 0.5 - py) * 1.15) / r;
      // lumpy crown outline
      const ang = Math.atan2(y - py, x - px), lump = 1 + 0.12 * Math.sin(ang * 5 + X * 3.1 + Y * 1.7);
      if (d < lump && (!win || py > win.py)) win = { px, py, r, d: d / lump };
    }
    let col;
    if (!win) col = F[0]; // deep gaps between crowns
    else {
      const nx = (x + 0.5 - win.px) / win.r, ny = (y + 0.5 - win.py) / win.r, lit = -(nx * 0.55 + ny * 0.85);
      // sub-clumps of leaves inside each crown
      const sub = fbm(x / 3.2, y / 3.2, seed + 66, 2);
      let kk = 4 + (lit > 0.2 ? 1 : 0) + (lit > 0.55 ? 1 : 0) + (lit > 0.85 ? 1 : 0) - (lit < -0.35 ? 1 : 0) - (lit < -0.7 ? 1 : 0);
      if (sub > 0.6 && lit > -0.2) kk += 1; if (sub < 0.38) kk -= 1;
      if (win.d > 0.9) kk = Math.min(kk, 2); // crown rim darkens into the gap
      if (win.d > 0.97) kk = 1;
      col = F[clampi(kk, 1, 8)];
    }
    // south face: where grass is just below, a darker foliage drop + contact line
    let below = 0; for (let t = 1; t <= 6; t++) if (!FM(x, y + t)) { below = t; break; }
    if (below && below <= 3) col = F[below <= 1 ? 0 : 1];
    img.set(x, y, col);
  }
  // shadow cast onto the grass just south of the forest
  for (let y = 1; y < H; y++) for (let x = 0; x < Wd; x++) {
    if (FM(x, y)) continue;
    let d = 0; for (let t = 1; t <= 4; t++) if (FM(x, y - t)) { d = t; break; }
    if (d) { const f = d <= 2 ? 0.55 : (bayer(x, y) < 0.5 ? 0.7 : 0.85); img.mul(x, y, [f, f, f * 1.05]); }
  }
  return img;
}
