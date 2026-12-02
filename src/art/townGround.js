// Vaelora town ground, baked once as a single image: dark teal grass with tuft marks, cobble laid
// stone by stone (whole stones at ragged plaza edges), worn dirt, streams with earthen banks,
// tilled soil, stone retaining walls with a rounded cap between the terraces, stairs with wooden
// rails, plank bridges, waterfalls, and the black tree-covered plateau that rings the town.
// Materials come from map.mat (one byte per tile): see MAT below.
import { Img } from './img.js';
import { hex } from './palette.js';
import { hash2, fbm, bayer } from './rng.js';

export const MAT = { GRASS: 0, COBBLE: 1, DIRT: 2, PLANK: 3, PLAZA: 1, WATER: 5, SOIL: 6, FOREST: 7, STAIR: 8, BRIDGE: 9, FACE: 10, RIM: 11, FALL: 12, CLIFF: 13 };
const T = 16;
const C = (a) => a.map(hex);
const G = C(['#1a2a29', '#233834', '#2c463f', '#36544a', '#426355', '#52755f', '#688c6f', '#86a581']);
const D = C(['#2b201e', '#3d2e28', '#4f3d33', '#62503f', '#766350', '#8c7862']);
const S = C(['#262a31', '#353b44', '#474f58', '#5b656d', '#717c82', '#8a9698', '#a6b0ae']);
const CAP = C(['#3c3a38', '#57534b', '#746c5e', '#8f8672', '#aaa088', '#c2b89c']);
const FC = C(['#16141d', '#221f2c', '#302c3c', '#3f3a4d', '#504a60', '#645d74']);
const W = C(['#17324a', '#1e4664', '#285c80', '#33729a', '#5796b8', '#9fd0e4', '#e2f4f8']);
const ST = C(['#1f2a28', '#2e3d38', '#40524a', '#55685c', '#6c8070', '#88998a']);
const RW = C(['#241214', '#43201e', '#632e26', '#834232', '#a25840']);
const PW = C(['#261a16', '#3e261d', '#553625', '#6c462f', '#845839', '#9c6c46']);
const SO = C(['#2a1e1a', '#3a2a22', '#4c382c', '#5e4636']);
const RK = C(['#121319', '#1c1e27', '#282b36', '#353946', '#454a59', '#585e6c']);
const F = C(['#04080a', '#07110f', '#0a1a16', '#0e241d', '#133026', '#1a3f30', '#24523c', '#33694b', '#4a8660']);
const clampi = (v, a, b) => (v < a ? a : v > b ? b : v);
const HARD = new Uint8Array(16); for (const m of [7, 8, 9, 10, 11, 12, 13]) HARD[m] = 1;

let cache = null;
export function bakeTownGround(map) {
  if (cache && cache.w === map.w && cache.h === map.h && cache.seed === map.seed) return cache.img;
  const Wd = map.w * T, H = map.h * T, img = new Img(Wd, H), seed = map.seed || 3;
  const tm = (tx, ty) => (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h ? MAT.FOREST : map.mat[ty * map.w + tx]);
  const lv = (tx, ty) => (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h ? 0 : map.lvl[ty * map.w + tx]);
  // ---- per-pixel material: soft materials get ragged, noise-displaced borders; built ones stay crisp
  const pm = new Uint8Array(Wd * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) {
    const m0 = tm(x >> 4, y >> 4);
    if (HARD[m0]) { pm[y * Wd + x] = m0; continue; }
    const j = (fbm(x / 11, y / 11, seed + 1, 2) - 0.5) * 13, k = (fbm(x / 11 + 30, y / 11, seed + 2, 2) - 0.5) * 13;
    const m1 = tm((x + j) >> 4, (y + k) >> 4);
    pm[y * Wd + x] = HARD[m1] ? m0 : m1;
  }
  const P = (x, y) => (x < 0 || y < 0 || x >= Wd || y >= H ? MAT.FOREST : pm[y * Wd + x]);
  // ---- cobble: a jittered brick-offset lattice of rounded stones; a stone is laid only if its
  // centre is on cobble, so plaza edges end in whole stones instead of sliced ones
  const SW = 9, SH = 7;
  const site = (cx, cy) => { const ox = (cy & 1) * 4.5; return [(cx + 0.5) * SW + ox + (hash2(cx, cy, seed + 30) - 0.5) * 3.4, (cy + 0.5) * SH + (hash2(cx, cy, seed + 31) - 0.5) * 2.6]; };
  const stoneAt = (x, y) => {
    const cy0 = Math.floor(y / SH); let b1 = 1e9, b2 = 1e9, bx = 0, by = 0, bcx = 0, bcy = 0;
    for (let cy = cy0 - 1; cy <= cy0 + 1; cy++) { const cx0 = Math.floor((x - (cy & 1) * 4.5) / SW); for (let cx = cx0 - 1; cx <= cx0 + 1; cx++) { const [sx, sy] = site(cx, cy), d = Math.hypot(x + 0.5 - sx, (y + 0.5 - sy) * 1.18); if (d < b1) { b2 = b1; b1 = d; bx = sx; by = sy; bcx = cx; bcy = cy; } else if (d < b2) b2 = d; } }
    return { gap: b2 - b1, sx: bx, sy: by, cx: bcx, cy: bcy };
  };
  const cobbleNear = new Uint8Array(map.w * map.h);
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) { let n = 0; for (let j = -1; j <= 1 && !n; j++) for (let i = -1; i <= 1; i++) if (tm(tx + i, ty + j) === MAT.COBBLE) { n = 1; break; } cobbleNear[ty * map.w + tx] = n; }

  const grass = (x, y) => {
    const n = fbm(x / 46, y / 46, seed + 5, 3);
    return G[n > 0.585 ? 4 : n < 0.4 ? 2 : 3];
  };
  const dirt = (x, y) => {
    const n = fbm(x / 15, y / 15, seed + 7, 2); let k = 2 + (n > 0.6 ? 1 : n < 0.38 ? -1 : 0);
    if (hash2(x, y, 8) < 0.035) k -= 1; if (hash2(x >> 1, y >> 1, 9) < 0.018) k = 4;
    return D[clampi(k, 1, 5)];
  };
  // run length helper: how many tiles of material m sit directly above tile (tx,ty)
  const above = (tx, ty, a, b) => { let n = 0; while (n < 3 && (tm(tx, ty - 1 - n) === a || tm(tx, ty - 1 - n) === b)) n++; return n; };

  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) {
    const tx = x >> 4, ty = y >> 4, lx = x & 15, ly = y & 15; let m = pm[y * Wd + x], col;
    if (!HARD[m] && m !== MAT.WATER && cobbleNear[ty * map.w + tx]) {
      const s = stoneAt(x, y), ms = P(Math.round(s.sx), Math.round(s.sy));
      if (ms === MAT.COBBLE) {
        if (s.gap < 1.15) col = fbm(x / 13, y / 13, seed + 14, 2) > 0.6 ? G[1] : S[0];
        else {
          const h = hash2(s.cx, s.cy, seed + 13); let k = 3 + (h < 0.22 ? -1 : h > 0.8 ? 1 : 0);
          const vy = y + 0.5 - s.sy, vx = x + 0.5 - s.sx;
          if (s.gap < 2.6) k += (vy + vx * 0.5 < 0 ? 1 : -1);          // lit top-left rim, shaded bottom-right
          else if (vy < -1.4) k += 1;
          if (hash2(s.cx, s.cy, seed + 15) < 0.1) { col = [G[2], G[3], G[4]][clampi(k - 2, 0, 2)]; } // mossed-over stone
          else col = S[clampi(k, 1, 6)];
        }
        img.set(x, y, col); continue;
      }
      if (m === MAT.COBBLE) m = ms === MAT.DIRT ? MAT.DIRT : MAT.GRASS;
    }
    if (m === MAT.COBBLE) m = MAT.GRASS;
    if (m === MAT.GRASS) col = grass(x, y);
    else if (m === MAT.DIRT) col = dirt(x, y);
    else if (m === MAT.WATER) {
      const n = fbm(x / 26, y / 9, seed + 16, 2); let k = 2 + (n > 0.62 ? 1 : n < 0.36 ? -1 : 0);
      if (hash2(x >> 2, y, seed + 17) < 0.022) k = 4;
      col = W[clampi(k, 1, 5)];
    } else if (m === MAT.SOIL) {
      const row = (y + 2) % 6; let k = row < 2 ? 3 : row < 4 ? 2 : 1; if (hash2(x, y, 18) < 0.07) k -= 1;
      col = SO[clampi(k, 0, 3)];
    } else if (m === MAT.FACE || m === MAT.FALL) {
      const f = ly + (tm(tx, ty - 1) === MAT.FACE || tm(tx, ty - 1) === MAT.FALL ? 16 : 0);
      const endL = lx < 2 && !(tm(tx - 1, ty) === MAT.FACE || tm(tx - 1, ty) === MAT.FALL || tm(tx - 1, ty) === MAT.RIM || tm(tx - 1, ty) === MAT.STAIR);
      const endR = lx > 13 && !(tm(tx + 1, ty) === MAT.FACE || tm(tx + 1, ty) === MAT.FALL || tm(tx + 1, ty) === MAT.RIM || tm(tx + 1, ty) === MAT.STAIR);
      if (m === MAT.FALL) {
        const edge = (lx < 3 && tm(tx - 1, ty) !== MAT.FALL) || (lx > 12 && tm(tx + 1, ty) !== MAT.FALL);
        if (edge) col = FC[f < 8 ? 3 : 1];
        else { const h = hash2(x, (y + (x * 7 % 5)) >> 2, seed + 50); let k = 3 + (h > 0.7 ? 1 : h < 0.2 ? -1 : 0); if (hash2(x, y >> 3, seed + 51) < 0.12) k = 5; if (f < 3) k = 5 + (f < 1 ? 1 : 0); if (f > 26 && bayer(x, y) < (f - 26) / 6) k = 6; col = W[clampi(k, 2, 6)]; }
      } else if (f < 7) {                                        // rounded cobble cap, seen from above
        const off = Math.floor(hash2(0, ty, seed + 52) * 10), c0 = Math.floor((x + off) / 10), cx2 = (x + off) % 10, h = hash2(c0, ty, seed + 53);
        let k = 3 + (h < 0.3 ? -1 : h > 0.75 ? 1 : 0);
        if (f === 0) k += 1; if (cx2 === 0) k = 0; else if (cx2 === 1 && f > 0) k += 1; else if (cx2 === 9) k -= 1;
        if (f === 5) k = (cx2 < 2 || cx2 > 8) ? 0 : k - 2; if (f === 6) k = (cx2 > 1 && cx2 < 9) ? 1 : 0;
        col = CAP[clampi(k, 0, 5)];
        if (h > 0.88 && f < 5 && cx2 > 0) col = G[3 + (f === 0 ? 1 : 0)];
      } else if (f < 28) {                                       // stacked stone face
        const c = Math.floor((f - 7) / 7), cy2 = (f - 7) % 7, off = c * 7 + Math.floor(hash2(c, ty, seed + 54) * 6);
        // stones of uneven width: walk a short repeating pattern of widths
        const PATW = [9, 13, 8, 11, 14, 10, 7, 12], rowSalt = Math.floor(hash2(c, ty * 5, seed + 67) * 8), per = 84; let xx = ((x + off) % per + per) % per, wi = 0, cw = PATW[rowSalt];
        while (xx >= cw) { xx -= cw; wi++; cw = PATW[(rowSalt + wi) % 8]; }
        const cx2 = xx, c0 = Math.floor((x + off) / per) * 8 + wi, h = hash2(c0, c + ty * 3, seed + 55);
        let k = 3 - (c > 1 ? 1 : 0) + (h < 0.3 ? -1 : h > 0.78 ? 1 : 0);
        if (cy2 === 0) k += 1; if (cy2 === 6 || cx2 === 0) k = 0; else if (cx2 === cw - 1) k -= 1;
        if ((cx2 === 1 || cx2 === cw - 1) && (cy2 === 0 || cy2 === 5)) k = 0;   // clipped corners round each stone off
        else if (cx2 === 1 && cy2 < 5) k += 1;
        if (f < 9) k -= 1;                                       // shadow under the cap
        col = FC[clampi(k, 0, 5)];
        const mo = fbm(x / 9, y / 9, seed + 56, 2); if (mo > 0.63 && cy2 !== 6 && bayer(x, y) < (mo - 0.6) * 6) col = G[c > 1 ? 1 : 2];
      } else { col = f === 28 ? FC[0] : grass(x, y); if (f > 28) col = [col[0] * 0.55, col[1] * 0.55, col[2] * 0.62]; }
      if ((endL || endR) && f < 28) col = f < 7 ? CAP[0] : FC[0];
    } else if (m === MAT.RIM) {
      // side kerb of a terrace: a column of cap stones along whichever side drops away
      const L = lv(tx, ty), dl = lv(tx - 1, ty) < L, dr = lv(tx + 1, ty) < L, e = dl && lx < 7 ? lx : dr && lx > 8 ? 15 - lx : -1;
      if (e >= 0) {
        const off = Math.floor(hash2(tx, 0, seed + 57) * 8), c0 = Math.floor((y + off) / 8), cy2 = (y + off) % 8, h = hash2(tx, c0, seed + 58);
        let k = 3 + (h < 0.3 ? -1 : h > 0.75 ? 1 : 0);
        if (cy2 === 0) k = 0; else if (cy2 === 1) k += 1; else if (cy2 === 7) k -= 1;
        if (e === 0) k = 0; else if (e === 6) k = 1; else if (e === 1 && dl) k -= 1;
        col = CAP[clampi(k, 0, 5)];
      } else col = grass(x, y);
    } else if (m === MAT.STAIR) {
      const f = ly + above(tx, ty, MAT.STAIR, MAT.STAIR) * 16, tread = f >> 2, w4 = f & 3;
      const railL = tm(tx - 1, ty) !== MAT.STAIR && lx < 3, railR = tm(tx + 1, ty) !== MAT.STAIR && lx > 12;
      if (railL || railR) {
        const e = railL ? lx : 15 - lx, post = (f % 16) < 5;
        col = post ? RW[e === 1 ? ((f % 16) === 0 ? 4 : 3) : 1] : RW[e === 1 ? 2 : 0];
        if ((f % 16) === 5) col = RW[0];
      } else {
        const blk = Math.floor((x + (tread & 1) * 5) / 10), h = hash2(blk, tread + ty, seed + 59);
        let k = 3 + (h < 0.28 ? -1 : h > 0.8 ? 1 : 0) - (f > 30 ? 1 : 0);
        if (w4 === 0) k += 1; else if (w4 === 3) k = 0;
        if ((x + (tread & 1) * 5) % 10 === 0 && w4 !== 0) k -= 1;
        col = ST[clampi(k, 0, 5)];
        if ((railL === false && lx === 3 && tm(tx - 1, ty) !== MAT.STAIR) || (lx === 12 && tm(tx + 1, ty) !== MAT.STAIR)) col = ST[0];
      }
    } else if (m === MAT.BRIDGE) {
      const f = ly + (tm(tx, ty - 1) === MAT.BRIDGE ? 16 : 0), pl = Math.floor(x / 6), px6 = x % 6, h = hash2(pl, ty >> 1, seed + 60);
      let k = 3 + (h < 0.3 ? -1 : h > 0.78 ? 1 : 0);
      if (px6 === 5) k = 0; else if (px6 === 0) k += 1;
      if ((f === 6 || f === 25) && px6 === 2) k = 0;            // nails
      if (f < 4 || f > 27) { k = f === 0 || f === 28 ? 4 : f === 3 || f === 31 ? 0 : 2; }  // side beams under the rails
      col = PW[clampi(k, 0, 5)];
    } else if (m === MAT.FOREST) {
      col = tm(tx, ty + 1) === MAT.CLIFF || tm(tx, ty + 1) === MAT.FALL ? RK[1 + (hash2(x >> 2, y >> 1, seed + 65) < 0.4 ? 1 : 0)] : F[0];
    } else if (m === MAT.CLIFF) {
      const str = Math.floor(x / 5 + hash2(x >> 3, 0, seed + 61) * 2), h = hash2(str, ty, seed + 62), cr = hash2(x, y >> 2, seed + 63);
      let k = 2 + (h < 0.3 ? -1 : h > 0.75 ? 1 : 0) + (ly < 4 ? -1 : 0) + (ly > 5 && ly < 9 && h > 0.5 ? 1 : 0);
      if (cr < 0.07) k -= 1; if (ly === 15) k = 0; if ((x + Math.floor(hash2(str, 1, seed + 64) * 5)) % 5 === 0 && ly > 2) k -= 1;
      col = RK[clampi(k, 0, 5)];
    }
    img.set(x, y, col || G[3]);
  }
  // ---- edges: earthen banks round the water, lips where dirt meets grass, shade under bridges
  const isW = (x, y) => P(x, y) === MAT.WATER;
  const soft = (m) => m === MAT.GRASS || m === MAT.DIRT || m === MAT.SOIL || m === MAT.COBBLE;
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < Wd - 2; x++) {
    const m = pm[y * Wd + x];
    if (m === MAT.WATER) {
      const up1 = P(x, y - 1), up2 = P(x, y - 2), up3 = P(x, y - 3);
      if (up1 === MAT.BRIDGE || up2 === MAT.BRIDGE || up3 === MAT.BRIDGE || P(x, y - 5) === MAT.BRIDGE) img.set(x, y, W[up2 === MAT.BRIDGE || up1 === MAT.BRIDGE ? 0 : 1]);
      else if (up1 !== MAT.WATER && up1 !== MAT.FALL) img.set(x, y, W[0]);
      else if (up2 !== MAT.WATER && up2 !== MAT.FALL) img.set(x, y, W[0]);
      else if (up3 !== MAT.WATER && up3 !== MAT.FALL) img.set(x, y, W[1]);
      else if (!isW(x - 1, y) || !isW(x + 1, y)) img.set(x, y, W[1]);
      else if (!isW(x, y + 1)) img.set(x, y, W[4]);
      else if (!isW(x, y + 2) && hash2(x >> 1, y, seed + 19) < 0.6) img.set(x, y, W[3]);
      if (up1 === MAT.FALL || up2 === MAT.FALL) img.set(x, y, bayer(x, y) < 0.7 ? W[6] : W[5]);
      else if ((P(x, y - 4) === MAT.FALL || P(x, y - 6) === MAT.FALL) && bayer(x, y) < 0.45) img.set(x, y, W[5]);
    } else if (soft(m)) {
      let near = 9;
      for (let r = 1; r <= 3 && near > 3; r++) if (isW(x - r, y) || isW(x + r, y) || isW(x, y - r) || isW(x, y + r) || (r < 3 && (isW(x - r, y - r) || isW(x + r, y + r) || isW(x - r, y + r) || isW(x + r, y - r)))) near = r;
      if (near === 1) img.set(x, y, D[0]);
      else if (near === 2) img.set(x, y, D[hash2(x >> 1, y >> 1, seed + 20) < 0.3 ? 3 : 2]);
      else if (near === 3) img.set(x, y, hash2(x, y, seed + 21) < 0.5 ? D[1] : G[1]);
      else if (m === MAT.GRASS) {
        const up = P(x, y - 1), dn = P(x, y + 1), lf = P(x - 1, y), rt = P(x + 1, y);
        if (up === MAT.DIRT || lf === MAT.DIRT || up === MAT.SOIL) img.set(x, y, G[1]);        // grass lip overhanging the track
        else if (dn === MAT.DIRT || rt === MAT.DIRT || dn === MAT.SOIL) img.set(x, y, G[5]);
      } else if (m === MAT.SOIL && (P(x, y - 1) !== MAT.SOIL || P(x - 1, y) !== MAT.SOIL || P(x + 1, y) !== MAT.SOIL || P(x, y + 1) !== MAT.SOIL)) img.set(x, y, D[1]);
    }
  }
  // ---- ground detail: grass tuft marks, flowers, pebbles; grit on the tracks
  const onGrass = (x, y) => P(x, y) === MAT.GRASS && (!cobbleNear[(y >> 4) * map.w + (x >> 4)] || tm(x >> 4, y >> 4) === MAT.GRASS);
  for (let y = 4; y < H - 4; y += 6) for (let x = 3; x < Wd - 3; x += 6) {
    const gx = x + Math.floor(hash2(x, y, 21) * 5), gy = y + Math.floor(hash2(x, y, 22) * 5), r = hash2(gx, gy, 23);
    const m = P(gx, gy);
    if (m === MAT.GRASS) {
      if (!onGrass(gx, gy) || !onGrass(gx + 3, gy + 1) || !onGrass(gx, gy - 2)) continue;
      const base = img.get(gx, gy), near = (c) => Math.abs(base[0] - c[0]) < 3 && Math.abs(base[1] - c[1]) < 3;
      if (!(near(G[2]) || near(G[3]) || near(G[4]))) continue;      // keep marks off banks and lips
      const lit = near(G[4]) ? G[7] : near(G[2]) ? G[5] : G[6], dk = near(G[2]) ? G[0] : near(G[4]) ? G[1] : G[0];
      if (r < 0.38) { img.set(gx, gy, dk); img.set(gx + 1, gy + 1, dk); img.set(gx + 2, gy, dk); img.set(gx, gy - 1, lit); img.set(gx + 2, gy - 1, lit); img.set(gx + 3, gy - 2, lit); img.set(gx - 1, gy - 2, lit); }
      else if (r < 0.6) { img.set(gx, gy, lit); img.set(gx + 1, gy - 1, lit); img.set(gx + 2, gy, lit); img.set(gx + 1, gy, dk); }
      else if (r < 0.72) { img.set(gx, gy, dk); img.set(gx + 1, gy, dk); img.set(gx, gy - 1, lit); img.set(gx + 1, gy - 2, lit); }
      else if (r < 0.75) { const fc = [[226, 224, 208], [206, 150, 170], [226, 204, 110], [150, 170, 226]][Math.floor(hash2(gx, gy, 24) * 4)]; img.set(gx, gy, fc); img.set(gx + 1, gy + 1, fc); img.set(gx - 1, gy + 1, fc); img.set(gx, gy + 1, [246, 226, 130]); img.set(gx, gy + 2, dk); }
      else if (r < 0.77) { img.set(gx, gy, S[4]); img.set(gx + 1, gy, S[5]); img.set(gx, gy + 1, S[1]); img.set(gx + 1, gy + 1, S[2]); img.set(gx + 2, gy + 1, S[1]); }
    } else if (m === MAT.DIRT && r < 0.16 && P(gx + 2, gy + 1) === MAT.DIRT) {
      if (r < 0.07) { img.set(gx, gy, S[3]); img.set(gx + 1, gy, S[4]); img.set(gx, gy + 1, D[0]); img.set(gx + 1, gy + 1, D[0]); }
      else if (r < 0.12) { img.set(gx, gy, G[2]); img.set(gx + 2, gy, G[2]); img.set(gx + 1, gy + 1, G[1]); img.set(gx, gy - 1, G[4]); }
      else { img.set(gx, gy, D[4]); img.set(gx + 1, gy + 1, D[1]); }
    }
  }
  // ---- the forested plateau: near-black tree cover with a lit, leafy fringe along its edge
  const fm = new Uint8Array(Wd * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) {
    const j = (fbm(x / 7, y / 7, seed + 40, 2) - 0.5) * 12, k = (fbm(x / 7 + 50, y / 7, seed + 41, 2) - 0.5) * 12;
    const m = tm((x + j) >> 4, (y + k) >> 4);
    fm[y * Wd + x] = m === MAT.FOREST ? 1 : 0;
    if (tm(x >> 4, y >> 4) === MAT.WATER || tm(x >> 4, y >> 4) === MAT.FALL) fm[y * Wd + x] = 0;
  }
  const FM = (x, y) => (x < 0 || y < 0 || x >= Wd || y >= H) ? 1 : fm[y * Wd + x];
  const CS = 13;
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) {
    if (!FM(x, y)) continue;
    const gx = Math.floor(x / CS), gy = Math.floor(y / CS); let win = null;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const X = gx + i, Y = gy + j, px = (X + 0.15 + hash2(X, Y, 61) * 0.7) * CS, py = (Y + 0.15 + hash2(X, Y, 62) * 0.7) * CS, r = 8 + hash2(X, Y, 63) * 4;
      const d = Math.hypot(x + 0.5 - px, (y + 0.5 - py) * 1.15) / r;
      const ang = Math.atan2(y - py, x - px), lump = 1 + 0.12 * Math.sin(ang * 5 + X * 3.1 + Y * 1.7);
      if (d < lump && (!win || py > win.py)) win = { px, py, r, d: d / lump };
    }
    // how close is the edge of the plateau? (the fringe catches the light, the interior stays black)
    let edge = 3;
    for (const [r, v] of [[5, 0], [10, 1], [17, 2]]) { if (edge < 3) break; const q = Math.round(r * 0.7); if (!FM(x + r, y) || !FM(x - r, y) || !FM(x, y + r) || !FM(x, y - r) || !FM(x + q, y + q) || !FM(x - q, y + q) || !FM(x + q, y - q) || !FM(x - q, y - q)) edge = v; }
    let col;
    if (!win) col = F[0];
    else {
      const nx = (x + 0.5 - win.px) / win.r, ny = (y + 0.5 - win.py) / win.r, lit = -(nx * 0.55 + ny * 0.85);
      const sub = fbm(x / 3.2, y / 3.2, seed + 66, 2);
      let kk = 4 + (lit > 0.2 ? 1 : 0) + (lit > 0.55 ? 1 : 0) + (lit > 0.85 ? 1 : 0) - (lit < -0.35 ? 1 : 0) - (lit < -0.7 ? 1 : 0);
      if (sub > 0.6 && lit > -0.2) kk += 1; if (sub < 0.38) kk -= 1;
      if (win.d > 0.9) kk = Math.min(kk, 2); if (win.d > 0.97) kk = 1;
      kk -= edge === 3 ? 4 : edge === 2 ? 3 : edge === 1 ? 1 : 0;
      col = F[clampi(kk, edge === 3 ? 0 : 1, 8)];
    }
    let below = 0; for (let t = 1; t <= 4; t++) if (!FM(x, y + t)) { below = t; break; }
    if (below && below <= 2) col = F[below <= 1 ? 0 : 1];
    img.set(x, y, col);
  }
  // shade cast onto whatever lies just south of the tree line
  for (let y = 1; y < H; y++) for (let x = 0; x < Wd; x++) {
    if (FM(x, y)) continue;
    let d = 0; for (let t = 1; t <= 5; t++) if (FM(x, y - t)) { d = t; break; }
    if (d) { const f = d <= 2 ? 0.5 : (bayer(x, y) < 0.5 ? 0.66 : 0.82); img.mul(x, y, [f, f, f * 1.05]); }
  }
  cache = { w: map.w, h: map.h, seed: map.seed, img };
  return img;
}
