// Procedural terrain baker: turns a tile map into pixel-art layers.
// Ground (cobble floor, grass, dirt, pits) is baked as one large image so stones flow
// across tile borders with no visible repetition. Walls are baked per tile row so they
// can be depth-sorted against sprites in the 3/4 view.
import { Img } from './img.js';
import { RGB } from './palette.js';
import { hash2, fbm, valueNoise, bayer, mulberry32 } from './rng.js';

export const T = 16;       // tile size in pixels
export const WALL_H = 26;  // visible height of a wall front face
export const FLOOR = 0, WALL = 1, PIT = 2;

const clampi = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerpc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function cellAt(map, x, y) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return WALL;
  return map.cells[y * map.w + x];
}

// ---------------------------------------------------------------- masks
function pixelMasks(map) {
  const W = map.w * T, H = map.h * T;
  const pit = new Uint8Array(W * H);
  // pit mask with rounded corners: start from tile mask, then erode convex corners by noise
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const tx = x >> 4, ty = y >> 4;
    if (cellAt(map, tx, ty) !== PIT) continue;
    const lx = x & 15, ly = y & 15;
    let inside = true;
    // corner rounding where both orthogonal neighbours are not pits
    const n = (dx, dy) => cellAt(map, tx + dx, ty + dy) === PIT;
    const r = 4;
    const corners = [[-1, -1, r - lx, r - ly], [1, -1, lx - (15 - r), r - ly], [-1, 1, r - lx, ly - (15 - r)], [1, 1, lx - (15 - r), ly - (15 - r)]];
    for (const [dx, dy, ox, oy] of corners) {
      if (ox > 0 && oy > 0 && !n(dx, 0) && !n(0, dy)) { if (ox * ox + oy * oy > r * r + 1) inside = false; }
    }
    // ragged edge jitter on borders
    const edgeJ = hash2(x, y, 7) < 0.25;
    if ((!n(-1, 0) && lx === 0 && edgeJ) || (!n(1, 0) && lx === 15 && edgeJ)) inside = false;
    if (inside) pit[y * W + x] = 1;
  }
  return { W, H, pit };
}

function distField(mask, W, H, maxD) {
  // chamfer distance (in pixels) to nearest set pixel, capped
  const D = new Float32Array(W * H).fill(maxD);
  for (let i = 0; i < W * H; i++) if (mask[i]) D[i] = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; let v = D[i];
    if (x > 0) v = Math.min(v, D[i - 1] + 1);
    if (y > 0) v = Math.min(v, D[i - W] + 1);
    if (x > 0 && y > 0) v = Math.min(v, D[i - W - 1] + 1.414);
    if (x < W - 1 && y > 0) v = Math.min(v, D[i - W + 1] + 1.414);
    D[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; let v = D[i];
    if (x < W - 1) v = Math.min(v, D[i + 1] + 1);
    if (y < H - 1) v = Math.min(v, D[i + W] + 1);
    if (x < W - 1 && y < H - 1) v = Math.min(v, D[i + W + 1] + 1.414);
    if (x > 0 && y < H - 1) v = Math.min(v, D[i + W - 1] + 1.414);
    D[i] = v;
  }
  return D;
}

// ---------------------------------------------------------------- cobble voronoi
// Big chunky stones (≈10px) with clean 1px bevels, like hand-placed cobbles.
const SX = 8, SY = 7;
function cobblePoint(gx, gy, seed) {
  const off = (gy & 1) ? SX * 0.5 : 0;
  return [gx * SX + off + 1.5 + hash2(gx, gy, seed) * (SX - 3), gy * SY + 1.5 + hash2(gx, gy, seed + 1) * (SY - 3)];
}
function cobbleId(x, y, seed) {
  const gx = Math.floor(x / SX), gy = Math.floor(y / SY);
  let d1 = 1e9, d2 = 1e9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -2; i <= 2; i++) {
    const cx = gx + i, cy = gy + j; const p = cobblePoint(cx, cy, seed);
    const dx = (x + 0.5 - p[0]), dy = (y + 0.5 - p[1]) * 1.1;
    const d = dx * dx + dy * dy;
    if (d < d1) { d2 = d1; d1 = d; id = ((cy & 0xffff) << 16) | (cx & 0xffff); } else if (d < d2) d2 = d;
  }
  // grout where the two nearest sites are almost equidistant
  return (Math.sqrt(d2) - Math.sqrt(d1) < 1.05) ? -1 : id;
}

// ---------------------------------------------------------------- ground
export function bakeGround(map, opts = {}) {
  const seed = map.seed || 1;
  const { W, H, pit } = pixelMasks(map);
  const img = new Img(W, H);
  const pitD = distField(pit, W, H, 12);
  const notPit = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) notPit[i] = pit[i] ? 0 : 1;
  const pitD2 = distField(notPit, W, H, 12);
  const S = RGB.stone, SL = RGB.slate, MO = RGB.moss, DI = RGB.dirt, V = RGB.void, BR = RGB.brick, G = RGB.grass;

  const wallBase = new Uint8Array(W * H);
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    if (cellAt(map, tx, ty) === WALL) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) wallBase[(ty * T + y) * W + tx * T + x] = 1;
  }
  const wallD = distField(wallBase, W, H, 10);

  // the Vat Depths: dark rough stone, with worn teal glazed tile laid only where the work is done. Each room
  // gets one or two deliberate tiled zones (an apron under the vats, a work floor, an aisle to the altar);
  // everything else, and every corridor, is plain cobble. A few tiles are missing along a zone's rim.
  const lab = map.biome === 'vat', ward = map.biome === 'ward';
  const GW = [[30, 44, 40], [38, 56, 48], [48, 68, 54], [74, 98, 70]], ED = [[52, 42, 40], [66, 54, 48], [80, 66, 56]];
  const TL = [[16, 30, 38], [24, 50, 56], [34, 72, 76], [46, 94, 94], [62, 118, 114], [92, 148, 138]];
  const tiled = new Uint8Array(map.w * map.h);
  if (lab) for (const r of map.rooms || []) {
    const zones = [], K = r.kind, aisle = (w2) => [r.cx - (w2 >> 1), r.y - 2, w2, r.h + 2];
    if (K === 'vathall') { zones.push([r.x + 1, r.y - 2, r.w - 2, 6]); zones.push([r.cx - 3, r.y + 4, 7, r.h - 6]); }
    else if (K === 'lab') zones.push([r.x + 3, r.y - 2, r.w - 6, Math.min(r.h - 2, 9)]);
    else if (K === 'chapel') { zones.push(aisle(5)); zones.push([r.cx - 6, r.y - 2, 13, 6]); }
    else if (K === 'memory' && map.memory) zones.push([map.memory.tx - 4, map.memory.ty - 3, 9, 7]);
    else if (K === 'pens') zones.push([r.x + 2, r.y - 2, r.w - 4, 5]);
    for (const [zx, zy, zw, zh] of zones) for (let ty = zy; ty < zy + zh; ty++) for (let tx = zx; tx < zx + zw; tx++) {
      if (tx < r.x || tx >= r.x + r.w || ty < r.y - 2 || ty >= r.y + r.h || cellAt(map, tx, ty) !== FLOOR) continue;
      const rim = tx === zx || ty === zy + zh - 1 || tx === zx + zw - 1, h = hash2(tx, ty, seed + 202);
      if (rim && h < 0.22) continue;                             // a missing tile here and there along the edge
      tiled[ty * map.w + tx] = h > 0.93 ? 2 : h > 0.84 ? 3 : 1;   // 2 = cracked / chipped, 3 = plain worn slab
    }
  }
  // cache stone ids (-1 = grout); ground under raised cells is never seen, so it is skipped
  const ids = new Int32Array(W * H).fill(-2);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!wallBase[y * W + x]) ids[y * W + x] = cobbleId(x, y, seed);
  const idAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? -2 : ids[y * W + x];
  // per-stone properties
  const stoneProp = new Map();
  const prop = (id) => {
    let p = stoneProp.get(id); if (p) return p;
    const cx = (id << 16) >> 16, cy = id >> 16, r = hash2(cx, cy, seed + 5);
    const pt = cobblePoint(cx, cy, seed);
    const blue = fbm(pt[0] / 70 + 40, pt[1] / 70, seed + 9, 3) > 0.55;
    const dirt = fbm(pt[0] / 40, pt[1] / 40, seed + 21, 3);
    const missing = dirt > 0.6 && hash2(cx, cy, seed + 6) < (dirt - 0.56) * 5;
    const nearPit = pitD[Math.min(H - 1, Math.max(0, pt[1] | 0)) * W + Math.min(W - 1, Math.max(0, pt[0] | 0))] < 7;
    const mossy = fbm(pt[0] / 30, pt[1] / 30, seed + 33, 3) > 0.62;
    p = { tone: 3 + (r < 0.25 ? -1 : r > 0.82 ? 1 : 0), ramp: nearPit ? S : blue ? SL : S, missing: missing && !nearPit && !lab, rim: nearPit, mossy: mossy && !lab, crack: hash2(cx, cy, 91) < 0.07, cx: pt[0], cy: pt[1] };
    stoneProp.set(id, p); return p;
  };

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (pit[i] || wallBase[i]) continue;
    const id = ids[i];
    let col;
    if (ward) {
      // the fallen district is outdoors: broad swards of dark grass and worn earth between the cobbles
      const g = fbm(x / 120, y / 120, seed + 301, 3) + (fbm(x / 15, y / 15, seed + 302, 2) - 0.5) * 0.1;
      if (g > 0.5) {
        const earth = g < 0.535 || fbm(x / 60 + 9, y / 60, seed + 305, 2) > 0.66, n = fbm(x / 21, y / 21, seed + 303, 2);
        let c = earth ? ED[n > 0.6 ? 2 : n < 0.4 ? 0 : 1] : GW[n > 0.62 ? 2 : n < 0.38 ? 0 : 1];
        if (!earth) { const hx = x >> 3, hy = y >> 3, h = hash2(hx, hy, seed + 304), lx = x & 7, ly = y & 7; if (h < 0.16 && ((lx === 2 && ly > 2 && ly < 6) || (lx === 4 && ly > 1 && ly < 6) || (lx === 6 && ly > 3 && ly < 6))) c = GW[3]; else if (h > 0.985 && lx === 3 && ly === 3) c = [150, 140, 96]; }
        else if (hash2(x, y, seed + 306) < 0.03) c = ED[0];
        const wd0 = wallD[i]; if (wd0 < 6) { const f = 1 - 0.45 * (6 - wd0) / 6; c = [c[0] * f, c[1] * f, c[2] * f]; }
        img.set(x, y, c); continue;
      }
    }
    const tk = lab ? tiled[(y >> 4) * map.w + (x >> 4)] : 0;
    if (tk) {
      const lx = x & 15, ly = y & 15, tx = x >> 4, ty = y >> 4, h = hash2(tx, ty, seed + 203);
      // chipped corner on worn tiles lets the stone show through
      const chip = tk === 2 && Math.hypot(lx - (h < 0.5 ? 0 : 15), ly - (h * 7 % 1 < 0.5 ? 0 : 15)) < 5 + h * 4;
      if (!chip) {
        // two teal values on a checker, nudged per tile so no two neighbours match exactly
        const h2 = hash2(tx, ty, seed + 207), base = 3 - (h2 < 0.2 ? 1 : 0);   // one teal, the odd darker tile
        let k = base;
        if (lx === 0 || ly === 0) k = 0;
        else if (lx === 15 || ly === 15) k -= 1;
        else if (lx === 1 || ly === 1) k += 1;
        else if (tk === 3) { if (hash2(x >> 1, y >> 1, seed + 208) < 0.16) k -= 1; }                                         // plain slab, pitted
        else if ((lx === 3 || lx === 12) && ly >= 3 && ly <= 12 || (ly === 3 || ly === 12) && lx >= 3 && lx <= 12) k -= 1;   // inset frame
        else if (lx > 3 && lx < 12 && ly > 3 && ly < 12) k += (lx === 4 || ly === 4) ? 2 : 1;                              // raised centre
        if (tk === 2 && Math.abs((lx - 2) - (ly - 1) * (0.6 + h)) < 0.7) k -= 2;                                        // crack
        if (tk === 2 && h2 > 0.5 && Math.abs((14 - lx) - ly * (0.4 + h2)) < 0.6) k -= 2;
        if (k > 0 && hash2(x, y, seed + 204) < 0.05) k -= 1;
        const grime = fbm(x / 13, y / 13, seed + 205, 2);
        col = TL[clampi(k, 0, 5)]; if (grime > 0.6 && bayer(x, y) < 0.6) col = [col[0] * 0.7, col[1] * 0.74, col[2] * 0.78];
        const wd0 = wallD[i]; if (wd0 < 5) { const t = (5 - wd0) / 5; const f = 1 - 0.5 * t; col = [col[0] * f, col[1] * f, col[2] * f]; }
        img.set(x, y, col); continue;
      }
    }
    // flagstone plaza zones (large bevelled slabs), with a ragged noisy border into the cobbles
    let inZone = false;
    if (map.zones && !lab && !ward) for (const z of map.zones) {
      const zx = (x / T - z.x) / z.w, zy = (y / T - z.y) / z.h;
      if (zx < -0.1 || zx > 1.1 || zy < -0.1 || zy > 1.1) continue;
      const ex = Math.min(zx, 1 - zx) * z.w, ey = Math.min(zy, 1 - zy) * z.h, e = Math.min(ex, ey);
      if (e + (fbm(x / 9, y / 9, seed + 61, 2) - 0.5) * 2.2 > 0.2) { inZone = true; break; }
    }
    if (inZone) {
      const FW = 14, FH = 11, row = Math.floor(y / FH), off = (row & 1) * 7, col0 = Math.floor((x + off) / FW);
      const lx = (x + off) % FW, ly = y % FH, h = hash2(col0, row, seed + 70);
      const SR = h < 0.5 ? SL : S;
      let k = 3 + (h < 0.2 ? -1 : h > 0.8 ? 1 : 0);
      if (lx === 0 || ly === 0) col = S[0];
      else {
        if (ly === 1 || lx === 1) k += 1; if (ly === FH - 1 || lx === FW - 1) k -= 1;
        if (hash2(x, y, seed + 71) < 0.03) k -= 1;
        if (h > 0.9 && Math.abs(lx - ly * 1.2 - 2) < 0.7) k -= 2; // crack
        col = SR[clampi(k, 1, SR.length - 1)];
        const wear = fbm(x / 20, y / 20, seed + 72, 2); if (wear > 0.62 && hash2(x, y, 5) < 0.5) col = DI[2];
      }
      const wd0 = wallD[i]; if (wd0 < 5) { const t = (5 - wd0) / 5; const f = 1 - 0.5 * t; col = [col[0] * f, col[1] * f, col[2] * f]; }
      img.set(x, y, col); continue;
    }
    if (id === -1) {
      const n = idAt(x - 1, y) >= 0 ? prop(idAt(x - 1, y)) : idAt(x + 1, y) >= 0 ? prop(idAt(x + 1, y)) : null;
      col = n && n.mossy ? MO[2] : n && n.missing ? DI[1] : S[0];
    } else {
      const p = prop(id);
      if (p.missing) {
        let k = 2 + (hash2(x >> 1, y >> 1, seed + 8) < 0.25 ? 1 : 0);
        if (idAt(x, y - 1) !== id) k = 1;
        if (hash2(x, y, seed + 12) < 0.04) k = 4;
        col = DI[k];
      } else {
        const R = p.ramp;
        let k = p.tone + (p.rim ? 1 : 0);
        const tl = idAt(x - 1, y - 1) !== id || idAt(x, y - 1) !== id;
        const tl2 = idAt(x - 1, y - 2) !== id || idAt(x - 2, y - 1) !== id;
        const br = idAt(x, y + 1) !== id || idAt(x + 1, y + 1) !== id;
        const r1 = idAt(x + 1, y) !== id;
        if (br) k -= 1; else if (tl) k += 2; else if (tl2) k += 1; else if (r1) k -= 1;
        if (p.crack && Math.abs((x - p.cx) - (y - p.cy) * 0.7) < 0.6 && !tl && !br) k -= 2;
        col = R[clampi(k, 1, R.length - 1)];
        if (p.mossy && (br || r1) && hash2(x, y, 4) < 0.7) col = MO[3 + (hash2(x, y, 5) < 0.3 ? 1 : 0)];
      }
    }
    if (lab) {
      col = [col[0] * 0.74, col[1] * 0.76, col[2] * 0.86];   // dark rough stone so tiles, vats and vines carry the colour
    }
    // ambient occlusion at wall bases
    const wd = wallD[i];
    if (wd < 5) { const t = (5 - wd) / 5; const f = 1 - 0.5 * t * (bayer(x, y) < 0.35 + t * 0.65 ? 1 : 0.5); col = [col[0] * f, col[1] * f, col[2] * f]; }
    img.set(x, y, col);
  }

  // ---- grass clumps: rounded tufts with lit tops and dark bases
  const clumps = [];
  if (!lab) for (let y = 4; y < H - 2; y += 5) for (let x = 2; x < W - 2; x += 5) {
    const gx = x + Math.floor(hash2(x, y, 51) * 5), gy = y + Math.floor(hash2(x, y, 52) * 4);
    if (gx >= W || gy >= H) continue;
    const g = fbm(gx / 52, gy / 52, seed + 40, 4) + (opts.grassBias || 0);
    const near = wallD[gy * W + gx] < 2 ? 0.1 : 0;
    const dens = g - 0.55 + near;
    if (dens <= 0 || pit[gy * W + gx] || pitD[gy * W + gx] < 5) continue;
    if (hash2(gx, gy, 53) > dens * 6) continue;
    clumps.push([gx, gy, 2 + Math.floor(hash2(gx, gy, 56) * 2.5 + dens * 6)]);
  }
  clumps.sort((a, b) => a[1] - b[1]);
  for (const [cx, cy, r] of clumps) {
    const h = r + 1;
    for (let y = cy - h - 2; y <= cy; y++) for (let x = cx - r - 1; x <= cx + r + 1; x++) {
      const nx = (x + 0.5 - cx) / (r + 0.5), ny = (y + 0.5 - cy) / h;
      // blade-y silhouette: jagged top
      const jag = hash2(x, 0, cx * 7 + cy) * 0.5;
      if (nx * nx + ny * ny > 1 - jag * (ny < -0.2 ? 1 : 0)) continue;
      if (ny > 0) continue;
      const lit = -(nx * 0.5 + ny * 1.0);
      let k = 2 + (lit > 0.35 ? 1 : 0) + (lit > 0.8 ? 1 : 0) + (lit > 1.05 ? 1 : 0);
      if (ny > -0.18) k = 1;
      if ((x + (cx & 1)) % 3 === 0 && ny < -0.2 && k < 5) k += 1;   // blade streaks
      img.set(x, y, G[clampi(k, 0, 6)]);
    }
    // dark contact line
    for (let x = cx - r; x <= cx + r; x++) if (hash2(x, cy, 9) < 0.85) img.set(x, cy + 1, G[0]);
  }

  // ---- lab floor dressing: cables snaking out from the north walls and creeping Blight vines
  if (lab) {
    const rnd = mulberry32(seed * 13 + 5), open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !wallBase[(y | 0) * W + (x | 0)] && !pit[(y | 0) * W + (x | 0)];
    const VN = [[36, 10, 22], [74, 20, 36], [108, 32, 48], [146, 50, 64], [186, 82, 88]];
    const tendril = (x, y, a, len) => {
      for (let i = 0; i < len; i++) {
        a += (rnd() - 0.5) * 1.1; x += Math.cos(a); y += Math.sin(a) * 0.8;
        if (!open(x, y)) break;
        img.set(x, y, VN[i % 5 === 0 ? 3 : 2]); if (open(x, y + 1) && rnd() < 0.7) img.set(x, y + 1, VN[0]);
        if (i > 4 && rnd() < 0.09) { img.set(x + 1, y, VN[4]); img.set(x, y - 1, VN[3]); }      // bud
        if (i > 6 && rnd() < 0.07) tendril(x, y, a + (rnd() < 0.5 ? 1.3 : -1.3), len * 0.5);
      }
    };
    for (const r of map.rooms || []) {
      // the Blight creeps in only where it is damp and nobody works: one growth in a corner of the pens,
      // stores and pump rooms. The vat halls, labs and chapels are kept swept.
      const nV = r.kind === 'pump' || r.kind === 'pens' || r.kind === 'store' ? 1 + (r.cavern ? 2 : 0) : 0;
      for (let k = 0; k < nV; k++) {
        const side = (rnd() * 2) | 0, u = rnd();
        const cx = (side === 0 ? r.x + 0.6 + rnd() * 1.6 : side === 1 ? r.x + r.w - 0.6 - rnd() * 1.6 : r.x + u * r.w) * T, cy = (side === 2 ? r.y + 0.6 + rnd() * 1.2 : side === 3 ? r.y + r.h - 0.6 - rnd() * 1.6 : r.y + u * r.h) * T;
        const n = 7 + ((rnd() * 9) | 0);
        for (let j = 0; j < n; j++) tendril(cx + (rnd() - 0.5) * 10, cy + (rnd() - 0.5) * 8, rnd() * 6.28, 9 + rnd() * 24);
      }
      if (r.kind === 'pump') {
        // gutters: a channel cut into the floor from under the north wall to a round drain
        const nG = 1;
        for (let k = 0; k < nG; k++) {
          const gx = Math.round((r.x + 3 + rnd() * (r.w - 6)) * T), y0 = r.y * T + 4, len = Math.round((3 + rnd() * (r.h - 7)) * T), turn = rnd() < 0.6 ? Math.round((rnd() < 0.5 ? -1 : 1) * (2 + rnd() * 4) * T) : 0;
          const seg = (x, y) => { if (!open(x - 2, y) || !open(x + 2, y) || !open(x, y + 2)) return false; img.set(x - 1, y, [86, 104, 112]); img.set(x, y, [8, 12, 20]); img.set(x + 1, y, (x + y) % 5 < 2 ? [26, 96, 96] : [12, 40, 48]); img.set(x + 2, y, [30, 38, 50]); return true; };
          let x = gx, y = y0, okk = true;
          for (let i = 0; i < len && okk; i++, y++) okk = seg(x, y);
          if (okk && turn) { const sx = Math.sign(turn); for (let i = 0; i < Math.abs(turn) && okk; i++, x += sx) { okk = open(x, y - 2) && open(x, y + 3) && open(x + sx * 3, y); if (okk) { img.set(x, y - 1, [86, 104, 112]); img.set(x, y, [8, 12, 20]); img.set(x, y + 1, (x + y) % 5 < 2 ? [26, 96, 96] : [12, 40, 48]); img.set(x, y + 2, [30, 38, 50]); } } }
          if (!open(x - 6, y) || !open(x + 6, y) || !open(x, y + 6) || !open(x, y - 5)) continue;
          for (let j = -5; j <= 5; j++) for (let i2 = -5; i2 <= 5; i2++) { const d = Math.hypot(i2, j * 1.15); if (d > 5.4) continue; img.set(x + i2, y + j, d > 4.2 ? (i2 + j < 0 ? [112, 128, 136] : [44, 52, 66]) : (i2 & 1) ? [6, 8, 14] : j % 3 === 0 ? [30, 36, 48] : [58, 66, 82]); }
        }
        const nC = 0;
        for (let k = 0; k < nC; k++) {
          let x = (r.x + 1.5 + rnd() * (r.w - 3)) * T, y = r.y * T + 2, a = Math.PI / 2; const len = 40 + rnd() * 90;
          for (let i = 0; i < len; i++) {
            a += (rnd() - 0.5) * 0.5; a += (Math.PI / 2 - a) * 0.06; x += Math.cos(a); y += Math.sin(a);
            if (!open(x, y)) break;
            img.set(x, y, [14, 12, 20]); img.set(x + 1, y, [14, 12, 20]); if (i % 3) img.set(x, y, [44, 48, 64]);
            if (i % 17 === 9) { img.set(x - 1, y, [70, 44, 40]); img.set(x + 2, y, [70, 44, 40]); }   // clamp
          }
        }
      }
    }
  }
  // ---- water pools: short lit stone bank face, then deep water with ripple bands and glints
  const WA = lab ? [[8, 26, 34], [12, 44, 54], [18, 68, 78], [30, 100, 104], [72, 156, 148], [176, 232, 218]] : [[14, 30, 62], [20, 48, 96], [28, 70, 132], [44, 100, 168], [86, 150, 210], [180, 222, 246]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!pit[i]) continue;
    let dn = 0; while (dn < 12 && y - dn - 1 >= 0 && pit[(y - dn - 1) * W + x]) dn++;
    const dEdge = pitD2[i];
    let col;
    if (dn < 5) { const k = dn === 0 ? 4 : dn < 3 ? 3 : 2; col = S[k]; if ((x + (dn >> 1)) % 7 === 0) col = S[1]; }
    else {
      const rip = fbm(x / 10, y / 4, seed + 120, 2), depth = Math.min(1, dEdge / 10);
      let k = 3 + (rip > 0.58 ? 1 : 0) - (depth > 0.7 ? 1 : 0);
      if (dn < 7) k = 1; // shadow under the bank
      if (rip > 0.66 && hash2(x >> 2, y, seed + 121) < 0.3) k = 4;
      if (hash2(x, y, seed + 122) < 0.004) k = 5;
      col = WA[clampi(k, 0, 5)];
    }
    img.set(x, y, col);
  }
  // pit lip: chunky capstone rim (dark outline, bright top edge, seams), like a well curb
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (pit[i]) continue;
    const d = pitD[i]; if (d > 4.5) continue;
    const seg = Math.floor((x + y) / 7);
    const seam = (x + y) % 7 === 0;
    let col;
    if (d <= 1) col = V[0];
    else if (seam) col = S[1];
    else if (d <= 2) col = S[4];
    else if (d <= 3) col = S[5 - (hash2(seg, 0, 3) < 0.3 ? 1 : 0)];
    else if (d <= 4) col = S[6];
    else col = S[0];
    img.set(x, y, col);
  }
  // shade the first rows of the inner face (lit lip)
  for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!pit[i] || pit[i - W]) continue;
    img.set(x, y, BR[5]); if (y + 1 < H && pit[i + W]) img.set(x, y + 1, BR[4]);
  }
  return img;
}

// What the lab bake paints on a wall-face tile, so set dressing can hang lanterns between windows.
const isFaceT = (map, x, y) => cellAt(map, x, y) === WALL && cellAt(map, x, y + 1) !== WALL;
const labWin = (map, x, y) => { const seed = (map.seed || 1) + 100; return isFaceT(map, x, y) && isFaceT(map, x - 1, y) && isFaceT(map, x + 1, y) && hash2(x, y, seed + 140) < 0.3 && !(hash2(x - 1, y, seed + 140) < 0.3 && (x & 1)); };
const labPipe = (map, x, y) => { const seed = (map.seed || 1) + 100; return isFaceT(map, x, y) && !labWin(map, x, y) && fbm(x / 5, y * 5.3, seed + 150, 2) > 0.47; };
// one record per face tile: what hangs on this stretch of lab wall
export function labFeat(map, x, y) {
  const seed = (map.seed || 1) + 100, win = labWin(map, x, y), pipe = labPipe(map, x, y), h1 = hash2(x, y, seed + 151), h2 = hash2(x, y, seed + 152), h3 = hash2(x, y, seed + 170);
  const drop = pipe && h1 < 0.3, plainT = !win && !pipe;
  return { win, pipe, drop, gauge: pipe && !drop && h2 < 0.25, glow: win ? (hash2(x, y, seed + 141) < 0.3 ? 1 : hash2(x, y, seed + 141) > 0.86 ? 2 : 0) : 0,
    shelf: plainT && h3 < 0.17, poster: plainT && h3 > 0.9, low: !win && fbm(x / 6, y * 3.7, seed + 171, 2) > 0.57 && !(plainT && h3 < 0.17), drip: drop && h2 < 0.6 };
}
export function labWallFeature(map, x, y) { if (map.biome !== 'vat' || !isFaceT(map, x, y)) return null; const f = labFeat(map, x, y); return f.win ? 'window' : f.pipe ? 'pipe' : f.shelf || f.poster ? 'shelf' : 'plain'; }
export const LAB_FACE_H = 42;   // the lab's north wall faces are drawn tall (cap rows included)

// ---------------------------------------------------------------- walls
// Returns [{img, x0, y0, sortY}] one per tile row containing walls.
// `rect` ({x0, y0, x1, y1} in tiles) limits the bake to that patch (rows outside it are skipped and cells
// outside it left transparent); used to re-bake around a secret room when it is opened.
export function bakeWalls(map, rect = null) {
  const seed = (map.seed || 1) + 100;
  const W = map.w * T;
  const rows = [];
  const BR = RGB.brick, S = RGB.stone, MO = RGB.moss, V = RGB.void, G = RGB.grass;
  // terraces: wall cells within 2 tiles of walkable floor form a lit lower ledge (tier 1);
  // deeper raised ground steps up to a dark upper tier (tier 2) with its own brick face.
  const dist = new Uint8Array(map.w * map.h).fill(255), q = [];
  for (let i = 0; i < map.w * map.h; i++) if (map.cells[i] !== WALL) { dist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) { const i = q[h], x = i % map.w, y = (i / map.w) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= map.w || Y >= map.h) continue; const j = Y * map.w + X; if (dist[j] > dist[i] + 1) { dist[j] = dist[i] + 1; q.push(j); } } }
  const terr = map.terraces !== false;
  const lab = map.biome === 'vat';
  const WB = [[20, 22, 36], [34, 40, 58], [50, 60, 82], [66, 80, 104], [84, 100, 124], [106, 124, 144], [134, 150, 164]];   // grey-blue lab brick
  const VN = [[36, 10, 22], [74, 20, 36], [108, 32, 48], [146, 50, 64], [186, 82, 88]];
  // per-tile wall features: arched barred windows, a pipe run with drops and gauges
  const winAt = (x, y) => lab && labWin(map, x, y), pipeAt = (x, y) => lab && labPipe(map, x, y);
  // only large raised masses get a terrace; small islands/pillars stay single dark tops
  const comp = new Int32Array(map.w * map.h).fill(-1), compMax = [];
  for (let i = 0; i < map.w * map.h; i++) {
    if (map.cells[i] !== WALL || comp[i] >= 0) continue;
    const id = compMax.length; let mx = 0; const st = [i]; comp[i] = id;
    while (st.length) { const c = st.pop(); mx = Math.max(mx, dist[c] === 255 ? 99 : dist[c]); const x = c % map.w, y = (c / map.w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= map.w || Y >= map.h) continue; const j = Y * map.w + X; if (map.cells[j] === WALL && comp[j] < 0) { comp[j] = id; st.push(j); } } }
    compMax.push(mx);
  }
  const tierAt = (x, y) => { if (x < 0 || y < 0 || x >= map.w || y >= map.h) return 2; if (map.cells[y * map.w + x] !== WALL) return 0; const i = y * map.w + x; if (!terr || compMax[comp[i]] < 5) return 2; return dist[i] >= 3 ? 2 : 1; };
  // ---- the lab's tall north face: brick over a riveted iron band and a stone plinth, hung with arched
  // barred windows, copper pipe runs with drops and gauges, shelves of bottles and pinned notes
  const labFace = (img, tx, ty, capW, capE) => {
    const FH = LAB_FACE_H, F = labFeat(map, tx, ty), pL = pipeAt(tx - 1, ty), pR = pipeAt(tx + 1, ty);
    const lowL = labFeat(map, tx - 1, ty).low && isFaceT(map, tx - 1, ty), lowR = labFeat(map, tx + 1, ty).low && isFaceT(map, tx + 1, ty);
    const BOT = [[70, 196, 176], [120, 200, 96], [226, 160, 70], [170, 110, 226], [200, 80, 70]];
    for (let fy = 0; fy < FH; fy++) for (let lx = 0; lx < T; lx++) {
      const wx = tx * T + lx;
      const row = Math.floor(fy / 5), off = (row & 1) * 5 + (hash2(row, tx, seed + 2) < 0.3 ? 2 : 0), bi = Math.floor((wx + off) / 9);
      const mV = (wx + off) % 9 === 0, mH = fy % 5 === 4, br = hash2(bi, row + ty * 13, seed + 3);
      let k = mH || mV ? 1 : 3 + (br < 0.3 ? -1 : br > 0.8 ? 1 : 0) + (fy % 5 === 0 ? 1 : 0) - (fy % 5 === 3 ? 1 : 0);
      if (!(mH || mV) && (wx + off) % 9 === 1 && fy % 5 < 2) k += 1;
      const t = fy / FH; k += t < 0.22 ? 1 : 0; k -= t > 0.5 ? 1 : 0;
      let col = WB[clampi(k, 0, 6)];
      if (br > 0.93 && hash2(wx, fy, 5) < 0.5 && !mH) col = WB[1];
      // damp patches darken whole stretches of brick
      if (fbm(wx / 19, ty * 2.1 + fy / 23, seed + 172, 2) > 0.63 && bayer(wx, fy) < 0.7) col = [col[0] * 0.74, col[1] * 0.8, col[2] * 0.84];
      if (fy === 0) col = WB[6]; else if (fy === 1) col = (wx % 11 === 0) ? WB[2] : WB[5]; else if (fy === 2) col = WB[1];
      // iron band with rivets, then the plinth
      if (fy >= 30 && fy <= 36) {
        col = fy === 30 || fy === 36 ? [14, 16, 26] : fy === 31 ? [96, 114, 126] : fy === 35 ? [30, 40, 54] : [46, 58, 72];
        if (fy === 33 && wx % 8 === 3) col = [128, 146, 152]; if (fy === 34 && wx % 8 === 3) col = [18, 22, 32];
        if (wx % 32 === 0 && fy > 30 && fy < 36) col = [22, 28, 40];
        if (fy > 31 && fy < 35 && hash2(wx >> 1, fy + ty * 7, seed + 173) < 0.07) col = [120, 70, 48];   // rust
      } else if (fy >= 37) { col = WB[fy === 37 ? 5 : fy === 38 ? 4 : fy === 41 ? 1 : 2]; if ((wx + 4) % 12 === 0 && fy > 37) col = WB[1]; }
      if (F.win) {
        // tall arched window: stone surround, iron bars, a deep recess; some glow with what is kept behind
        const inX = (y2) => (y2 < 5 || y2 > 26 ? [99, -99] : y2 === 5 ? [6, 9] : y2 === 6 ? [5, 10] : [4, 11]);
        const [a, b] = inX(fy);
        if (lx >= a && lx <= b) {
          col = fy < 9 ? [5, 6, 12] : [9, 11, 20];
          if (F.glow === 1 && fy > 15) { const g = fy - 15; col = [8 + g * 2, 26 + g * 6, 32 + g * 5]; }
          if (F.glow === 2 && fy > 15) { const g = fy - 15; col = [20 + g * 5, 10 + g * 2, 34 + g * 7]; }
          if (lx === 6 || lx === 9) col = fy < 10 ? [44, 50, 66] : [74, 82, 100];
          if (fy === 13 || fy === 20) col = [58, 66, 84];
          if (lx === a && fy > 7) col = [4, 4, 9];
        } else if (fy >= 4 && fy <= 28) {
          const [a1, b1] = inX(fy + 1), side = fy >= 5 && fy <= 26 && (lx === a - 1 || lx === b + 1), top = lx >= a1 && lx <= b1 && fy < 8;
          if (top || (side && lx < 8)) col = WB[6]; else if (side) col = WB[2];
          if (fy === 27 && lx >= 3 && lx <= 12) col = WB[6]; if (fy === 28 && lx >= 3 && lx <= 12) col = WB[1];
          if (fy === 4 && lx >= 6 && lx <= 9) col = WB[6];
        }
      } else {
        if (F.pipe) {
          const x0 = pL ? 0 : 3, x1 = pR ? 15 : 12;
          if (lx >= x0 && lx <= x1) {
            if (fy === 8) col = [206, 132, 86]; else if (fy === 9) col = [164, 94, 64]; else if (fy === 10) col = [112, 58, 46]; else if (fy === 11) col = [70, 36, 38]; else if (fy === 12) col = [col[0] * 0.5, col[1] * 0.5, col[2] * 0.55];
            if (fy >= 7 && fy <= 12 && ((!pL && lx <= x0 + 1) || (!pR && lx >= x1 - 1) || lx === 8)) col = fy === 7 ? [128, 136, 150] : fy === 12 ? [30, 32, 44] : [80, 88, 106];
            if (fy >= 8 && fy <= 10 && hash2(wx, fy, seed + 153) < 0.1) col = [70, 150, 130];
          }
          if (F.drop && lx >= 10 && lx <= 13 && fy >= 12 && fy < 40) { col = lx === 10 ? [196, 124, 82] : lx === 11 ? [160, 92, 62] : lx === 12 ? [110, 58, 46] : [28, 18, 24]; if (fy % 11 === 5 || fy % 11 === 6) col = lx === 13 ? [30, 32, 44] : fy % 11 === 5 ? [128, 136, 150] : [70, 78, 96]; if (hash2(wx, fy, seed + 154) < 0.12 && lx < 13) col = [70, 150, 130]; }
          if (F.gauge) { const dx = lx - 5, dy = fy - 18, r2 = dx * dx + dy * dy; if (lx === 5 && fy > 11 && fy < 16) col = [80, 88, 106]; if (r2 <= 10) col = r2 >= 6 ? [62, 68, 86] : [214, 220, 208]; if (r2 <= 10 && dx === 0 && dy === 0) col = [40, 40, 50]; if (r2 < 6 && ((dx === 1 && dy === -1) || (dx === 2 && dy === -2))) col = [206, 60, 50]; }
        }
        if (F.low || (lowL && lx < 3) || (lowR && lx > 12)) {
          // a thin iron conduit lower down, with a valve wheel now and then
          if (!F.low ? true : true) { if (fy === 22) col = [96, 106, 124]; else if (fy === 23) col = [54, 60, 78]; else if (fy === 24) col = [col[0] * 0.5, col[1] * 0.5, col[2] * 0.55]; }
          if (F.low && hash2(tx, ty, seed + 174) < 0.3) { const dx = lx - 8, dy = fy - 22.5, r2 = dx * dx + dy * dy; if (r2 < 14 && r2 > 5) col = [176, 60, 50]; else if (r2 <= 1.5) col = [226, 110, 80]; else if (r2 <= 5 && (Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6)) col = [120, 40, 40]; }
        }
        if (F.shelf) {
          if (lx >= 1 && lx <= 14) { if (fy === 20) col = [150, 100, 60]; else if (fy === 21) col = [96, 60, 40]; else if (fy === 22) col = [col[0] * 0.5, col[1] * 0.5, col[2] * 0.55]; }
          if ((lx === 3 || lx === 12) && fy >= 22 && fy <= 24) col = [60, 40, 30];
          for (let q = 0; q < 4; q++) { const bx = 2 + q * 3 + (q > 1 ? 1 : 0), hgt = 3 + ((hash2(tx * 4 + q, ty, seed + 175) * 4) | 0), c = BOT[(hash2(tx * 4 + q, ty, seed + 176) * BOT.length) | 0];
            if (hash2(tx * 4 + q, ty, seed + 177) < 0.2) continue;
            if (lx >= bx && lx <= bx + 1 && fy < 20 && fy >= 20 - hgt) col = fy === 20 - hgt ? [150, 120, 90] : lx === bx ? c : [c[0] * 0.6, c[1] * 0.6, c[2] * 0.66]; }
        }
        if (F.poster && lx >= 4 && lx <= 11 && fy >= 10 && fy <= 21) { col = fy === 21 || lx === 11 ? [150, 138, 112] : [212, 200, 170]; if ((fy === 12 || fy === 14 || fy === 16 || fy === 18) && lx >= 5 && lx <= 9 - (fy === 18 ? 2 : 0)) col = [96, 84, 76]; if (fy === 10 && lx === 7) col = [200, 60, 50]; if (hash2(wx, fy, seed + 178) < 0.05) col = [170, 150, 120]; }
      }
      if (!capW && lx === 0) col = WB[0]; if (!capE && lx === 15) col = WB[0];
      // moss creeping up from the floor, and the red Blight creeper hanging from the lip
      const mb = fbm(wx / 14, ty * 3.1, seed + 7, 2), mossH = Math.floor(mb * 12) - 4;
      if (FH - fy <= mossH && hash2(wx, fy, 8) < 0.8) col = MO[clampi(2 + ((FH - fy) === mossH ? 2 : (fy & 1)), 0, 6)];
      const vine = hash2(wx, ty, seed + 11), patch = fbm(wx / 22, ty * 2.7, seed + 160, 2);
      if (!F.win && patch > 0.58 && vine < 0.2 && fy < 6 + Math.floor(vine * 140)) col = VN[(fy + wx) % 3 === 0 ? 3 : 2];
      const climb = Math.floor((patch - 0.55) * 80);
      if (patch > 0.58 && FH - fy <= climb && hash2(wx + ((fy / 3) | 0), ty, seed + 161) < 0.3) col = VN[hash2(wx, fy, seed + 162) < 0.2 ? 4 : (fy & 1) ? 2 : 1];
      if (fy === FH - 1) col = V[1];
      img.set(wx, fy, col);
    }
  };
  for (let ty = rect ? rect.y0 : 0; ty < (rect ? rect.y1 + 1 : map.h); ty++) {
    let any = false;
    for (let tx = 0; tx < map.w; tx++) if (cellAt(map, tx, ty) === WALL) { any = true; break; }
    if (!any) continue;
    const H = T + WALL_H; // cap (16) + face (WALL_H) shifted up so total spans y0..y0+H
    const img = new Img(W, H);
    const y0 = ty * T - WALL_H + 0; // cap drawn starting here
    for (let tx = rect ? rect.x0 : 0; tx < (rect ? rect.x1 + 1 : map.w); tx++) {
      if (cellAt(map, tx, ty) !== WALL) continue;
      const faceVisible = cellAt(map, tx, ty + 1) !== WALL;
      const capN = cellAt(map, tx, ty - 1) === WALL, capW = cellAt(map, tx - 1, ty) === WALL, capE = cellAt(map, tx + 1, ty) === WALL;
      // ---- cap (top surface): dungeon walls read as solid darkness framed by a stone trim
      const tier = tierAt(tx, ty);
      // a neighbour continues this cap only if it is at least as high
      const nb = (dx, dy) => tierAt(tx + dx, ty + dy) >= tier && !(lab && isFaceT(map, tx + dx, ty + dy));
      const capS = nb(0, 1);
      const capNx = nb(0, -1), capWx = nb(-1, 0), capEx = nb(1, 0);
      const stepFaceN = tier === 1 && tierAt(tx, ty - 1) === 2; // upper tier's face drops onto this ledge
      if (!(lab && faceVisible)) for (let ly = 0; ly < T; ly++) for (let lx = 0; lx < T; lx++) {
        const wx = tx * T + lx, wy = ty * T + ly;
        // distance to the nearest exposed edge of this cap (including diagonal corners)
        let d = 99;
        const capN = capNx, capW = capWx, capE = capEx;
        if (!capN) d = Math.min(d, ly);
        if (!capS) d = Math.min(d, 15 - ly);
        if (!capW) d = Math.min(d, lx);
        if (!capE) d = Math.min(d, 15 - lx);
        if (!nb(-1, -1) && capN && capW) d = Math.min(d, Math.max(lx, ly));
        if (!nb(1, -1) && capN && capE) d = Math.min(d, Math.max(15 - lx, ly));
        if (!nb(-1, 1) && capS && capW) d = Math.min(d, Math.max(lx, 15 - ly));
        if (!nb(1, 1) && capS && capE) d = Math.min(d, Math.max(15 - lx, 15 - ly));
        let col;
        if (d === 0) col = V[0];
        else if (d <= 3) {
          // trim blocks, segmented every 8px along the edge
          const along = (d === 15 - ly || d === ly) ? wx : wy;
          const seam = along % 8 === 0;
          const k = seam ? 2 : d === 1 ? 6 : d === 2 ? 5 : 3;
          col = S[k];
          if (!seam && d === 3) col = S[2];
          // in the lab the trim is old mossy stone: whole blocks gone green
          if (lab && !seam && hash2(Math.floor(along / 8), (d === 15 - ly || d === ly) ? ty : tx, seed + 98) < 0.42) col = MO[d === 1 ? 6 : d === 2 ? 5 : 3];
        } else if (d === 4) col = V[0];
        else if (d <= 9 && fbm(wx / 7, wy / 7, seed + 95, 2) > 0.58) {
          // rubble and roots spilling along the inside of the trim
          const h = hash2(wx >> 1, wy >> 1, seed + 96);
          col = h < 0.35 ? S[1] : h < 0.55 ? S[2] : h < 0.7 ? RGB.moss[1] : V[1];
          if (hash2(wx, wy, seed + 97) < 0.08) col = S[3];
        }
        else {
          // faint root veins and cracks so big raised masses read as solid ground, not missing art
          if (dist[ty * map.w + tx] > 7) col = V[0];   // deep inside a mass nothing is ever lit: skip the noise
          else { const v = fbm(wx / 14, wy / 14, seed + 90, 3), band = Math.abs(v - 0.5); col = band < 0.014 ? V[1] : V[0]; }
        }
        // pipes and conduits run across the tops near the rooms
        if (lab && d > 4 && dist[ty * map.w + tx] <= 3) {
          const hp = hash2(ty, 7, seed + 180) < 0.1, vp = hash2(tx, 9, seed + 181) < 0.1;
          if (hp && ly >= 6 && ly <= 8) col = ly === 6 ? [112, 70, 52] : ly === 7 ? [78, 46, 40] : [30, 18, 22];
          if (vp && lx >= 5 && lx <= 7 && !(hp && ly >= 5 && ly <= 9)) col = lx === 5 ? [84, 96, 110] : lx === 6 ? [52, 60, 76] : [20, 22, 32];
          if (hp && ly >= 5 && ly <= 9 && wx % 24 < 2) col = ly === 5 ? [120, 128, 144] : [62, 68, 84];
          if (vp && lx >= 4 && lx <= 8 && wy % 28 < 2) col = lx === 4 ? [120, 128, 144] : [62, 68, 84];
        }
        // upper-tier brick face stepping down onto the ledge (top 11 rows of this ledge cell)
        if (stepFaceN && ly < 11 && d > 0) {
          const row = Math.floor(ly / 4), off = (row & 1) * 5, mortar = ly % 4 === 3 || (wx + off) % 9 === 0;
          let k = mortar ? 1 : (ly % 4 === 0 ? 4 : 3) - (ly > 7 ? 1 : 0);
          if (ly === 10) k = 0;
          col = BR[clampi(k, 0, 6)];
          if (fbm(wx / 10, ty * 2.3, seed + 102, 2) > 0.6 && ly > 6) col = MO[2 + (ly & 1)];
        }
        img.set(wx, ly, col);
      }
      // ---- face
      if (!faceVisible) continue;
      if (lab) { labFace(img, tx, ty, capW, capE); continue; }
      for (let fy = 0; fy < WALL_H; fy++) for (let lx = 0; lx < T; lx++) {
        const wx = tx * T + lx;
        const row = Math.floor(fy / 5), off = (row & 1) * 5 + (hash2(row, tx, seed + 2) < 0.3 ? 2 : 0);
        const bwid = 9;
        const bi = Math.floor((wx + off) / bwid);
        const mortarV = (wx + off) % bwid === 0;
        const mortarH = fy % 5 === 4;
        const br = hash2(bi, row + ty * 13, seed + 3);
        let k;
        if (mortarH || mortarV) k = 1;
        else {
          k = 3 + (br < 0.3 ? -1 : br > 0.8 ? 1 : 0);
          if (fy % 5 === 0) k += 1;                    // top edge of brick catches light
          if (fy % 5 === 3) k -= 1;
          if ((wx + off) % bwid === 1 && fy % 5 < 2) k += 1;
        }
        // vertical gradient: lit top, occluded base
        const t = fy / WALL_H;
        k += t < 0.25 ? 1 : 0;
        k -= (t > 0.6 ? 1 : 0) + (t > 0.85 && bayer(wx, fy) < 0.6 ? 1 : 0);
        // pilaster insert every few tiles: lit stone column with capital and base
        const pil = hash2(tx, ty, seed + 77) < 0.24;
        if (pil && lx >= 5 && lx <= 10) { k = lx === 5 ? 5 : lx === 10 ? 1 : lx === 6 ? 4 : 3; if (fy < 3 || fy > WALL_H - 4) k = fy === 0 || fy === WALL_H - 4 ? 6 : 4; if (lx === 5 && (fy < 3 || fy > WALL_H - 4)) k = 5; }
        // corner shading where face meets nothing on side
        if (!capW && lx === 0) k = 0; if (!capE && lx === 15) k = 0;
        if (!capE && lx === 14) k -= 1;
        let col = (lab ? WB : BR)[clampi(k + (lab && fy < 2 ? 1 : 0) - (lab && fy > 20 ? 1 : 0), 0, 6)];
        if (lab && fy === 21 && !mortarV) col = WB[4];                       // plinth course catches the light
        // cracks
        if (br > 0.93 && hash2(wx, fy, 5) < 0.5 && !mortarH) col = (lab ? WB : BR)[1];
        if (lab) {
          if (winAt(tx, ty)) {
            // arched, barred window: stone surround, deep dark recess, iron bars, sometimes a sick glow behind
            const inX = (y2) => (y2 === 4 ? [6, 9] : y2 === 5 ? [5, 10] : [4, 11]);
            if (fy >= 3 && fy <= 21) {
              const [a, b] = fy >= 4 && fy <= 19 ? inX(fy) : [99, -99], glow = hash2(tx, ty, seed + 141) < 0.3;
              if (lx >= a && lx <= b) {
                col = fy < 7 ? [5, 6, 12] : glow && fy > 13 ? [10 + (fy - 13) * 2, 34 + (fy - 13) * 5, 38 + (fy - 13) * 4] : [9, 11, 20];
                if (lx === 6 || lx === 9) col = fy < 8 ? [44, 50, 66] : [70, 78, 96];
                if (fy === 12) col = [58, 66, 84];
              } else {
                const [a1, b1] = fy + 1 >= 4 && fy + 1 <= 19 ? inX(fy + 1) : [99, -99], [a0, b0] = fy - 1 >= 4 && fy - 1 <= 19 ? inX(fy - 1) : [99, -99];
                const side = fy >= 4 && fy <= 19 && (lx === a - 1 || lx === b + 1), top = lx >= a1 && lx <= b1 && !(lx >= a && lx <= b) && fy < 8, sill = fy === 20 && lx >= 3 && lx <= 12;
                if (top || (side && lx < 8)) col = WB[6]; else if (side) col = WB[2];
                if (sill) col = WB[6]; if (fy === 21 && lx >= 3 && lx <= 12) col = WB[1];
              }
            }
          } else if (pipeAt(tx, ty)) {
            // copper pipe run: flanged ends, brackets, the odd drop to the floor and a pressure gauge
            const L = pipeAt(tx - 1, ty), Rr = pipeAt(tx + 1, ty), drop = hash2(tx, ty, seed + 151) < 0.3, gauge = hash2(tx, ty, seed + 152) < 0.22;
            const x0 = L ? 0 : 3, x1 = Rr ? 15 : 12;
            if (lx >= x0 && lx <= x1) {
              if (fy === 8) col = [196, 124, 82]; else if (fy === 9) col = [150, 84, 60]; else if (fy === 10) col = [98, 50, 44]; else if (fy === 11) col = [col[0] * 0.55, col[1] * 0.55, col[2] * 0.6];
              if (fy >= 7 && fy <= 11 && ((!L && lx <= x0 + 1) || (!Rr && lx >= x1 - 1) || lx === 8)) col = fy === 7 ? [120, 128, 144] : fy === 11 ? [30, 32, 44] : [78, 86, 104];
              if (fy >= 8 && fy <= 10 && hash2(wx, fy, seed + 153) < 0.1) col = [70, 150, 130];                          // verdigris
            }
            if (drop && lx >= 11 && lx <= 13 && fy >= 11) { col = lx === 11 ? [176, 110, 76] : lx === 12 ? [136, 76, 56] : [88, 46, 42]; if (fy % 9 === 4) col = [78, 86, 104]; }
            if (gauge && !drop) { const dx = lx - 5, dy = fy - 4, r2 = dx * dx + dy * dy; if (r2 <= 6) col = r2 >= 4 ? [60, 66, 84] : [206, 214, 204]; if (dx === 0 && dy === 0) col = [40, 40, 50]; if (dx === 1 && dy === -1) col = [200, 60, 50]; if (lx === 5 && fy === 7) col = [78, 86, 104]; }
          }
        }
        // moss & grass at base
        const mb = fbm(wx / 14, ty * 3.1, seed + 7, 2);
        const mossH = Math.floor(mb * 10) - 3;
        if (WALL_H - fy <= mossH - (lab ? 2 : 0) && hash2(wx, fy, 8) < 0.8) col = MO[clampi(2 + ((WALL_H - fy) === mossH ? 2 : (fy & 1)), 0, 6)];
        // hanging vines from lip (green outside the lab; in the Vat Depths it is the red Blight creeper)
        const vine = hash2(wx, ty, seed + 11);
        if (!lab && vine < 0.09 && fy < 4 + Math.floor(vine * 120)) col = (fy & 1) ? G[3] : G[4];
        if (lab) {
          const patch = fbm(wx / 22, ty * 2.7, seed + 160, 2);
          if (patch > 0.6 && vine < 0.2 && fy < 5 + Math.floor(vine * 90)) col = VN[(fy + wx) % 3 === 0 ? 3 : 2];
          const climb = Math.floor((patch - 0.55) * 60);
          if (patch > 0.58 && WALL_H - fy <= climb && hash2(wx + ((fy / 3) | 0), ty, seed + 161) < 0.3) col = VN[hash2(wx, fy, seed + 162) < 0.2 ? 4 : (fy & 1) ? 2 : 1];
        }
        img.set(lx + tx * T, T + fy, col);
      }
      // base contact line
      for (let lx = 0; lx < T; lx++) img.set(tx * T + lx, T + WALL_H - 1, V[1]);
    }
    rows.push({ img, x0: 0, y0, ty, sortY: (ty + 1) * T });
  }
  return rows;
}
