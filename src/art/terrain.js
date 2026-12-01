// Procedural terrain baker: turns a tile map into pixel-art layers.
// Ground (cobble floor, grass, dirt, pits) is baked as one large image so stones flow
// across tile borders with no visible repetition. Walls are baked per tile row so they
// can be depth-sorted against sprites in the 3/4 view.
import { Img } from './img.js';
import { RGB } from './palette.js';
import { hash2, fbm, valueNoise, bayer } from './rng.js';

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
  const S = RGB.stone, SL = RGB.slate, MO = RGB.moss, DI = RGB.dirt, V = RGB.void, BR = RGB.brick, G = RGB.grass;

  const wallBase = new Uint8Array(W * H);
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    if (cellAt(map, tx, ty) === WALL) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) wallBase[(ty * T + y) * W + tx * T + x] = 1;
  }
  const wallD = distField(wallBase, W, H, 10);

  // cache stone ids (-1 = grout)
  const ids = new Int32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) ids[y * W + x] = cobbleId(x, y, seed);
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
    p = { tone: 3 + (r < 0.25 ? -1 : r > 0.82 ? 1 : 0), ramp: nearPit ? S : blue ? SL : S, missing: missing && !nearPit, rim: nearPit, mossy, crack: hash2(cx, cy, 91) < 0.07, cx: pt[0], cy: pt[1] };
    stoneProp.set(id, p); return p;
  };

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (pit[i]) continue;
    const id = ids[i];
    let col;
    // flagstone plaza zones (large bevelled slabs), with a ragged noisy border into the cobbles
    let inZone = false;
    if (map.zones) for (const z of map.zones) {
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
    // ambient occlusion at wall bases
    const wd = wallD[i];
    if (wd < 5) { const t = (5 - wd) / 5; const f = 1 - 0.5 * t * (bayer(x, y) < 0.35 + t * 0.65 ? 1 : 0.5); col = [col[0] * f, col[1] * f, col[2] * f]; }
    img.set(x, y, col);
  }

  // ---- grass clumps: rounded tufts with lit tops and dark bases
  const clumps = [];
  for (let y = 4; y < H - 2; y += 5) for (let x = 2; x < W - 2; x += 5) {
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

  // ---- pits: far inner wall then void
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!pit[i]) continue;
    let dn = 0; while (dn < 40 && y - dn - 1 >= 0 && pit[(y - dn - 1) * W + x]) dn++;
    let col;
    const faceH = 22;
    if (dn < faceH) {
      const row = Math.floor(dn / 5), off = (row & 1) * 5;
      const mortar = dn % 5 === 4 || (x + off) % 10 === 0;
      const fade = dn / faceH;
      let k = mortar ? 1 : (dn % 5 === 0 ? 4 : 3);
      k -= Math.floor(fade * 3.2 + bayer(x, y) * 0.9);
      col = BR[clampi(k, 0, 5)];
      if (fade > 0.6 && bayer(x, y) < (fade - 0.6) * 2.5) col = V[0];
    } else col = V[0];
    // side walls of the pit also darken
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

// ---------------------------------------------------------------- walls
// Returns [{img, x0, y0, sortY}] one per tile row containing walls.
export function bakeWalls(map) {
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
  for (let ty = 0; ty < map.h; ty++) {
    let any = false;
    for (let tx = 0; tx < map.w; tx++) if (cellAt(map, tx, ty) === WALL) { any = true; break; }
    if (!any) continue;
    const H = T + WALL_H; // cap (16) + face (WALL_H) shifted up so total spans y0..y0+H
    const img = new Img(W, H);
    const y0 = ty * T - WALL_H + 0; // cap drawn starting here
    for (let tx = 0; tx < map.w; tx++) {
      if (cellAt(map, tx, ty) !== WALL) continue;
      const faceVisible = cellAt(map, tx, ty + 1) !== WALL;
      const capN = cellAt(map, tx, ty - 1) === WALL, capW = cellAt(map, tx - 1, ty) === WALL, capE = cellAt(map, tx + 1, ty) === WALL;
      // ---- cap (top surface): dungeon walls read as solid darkness framed by a stone trim
      const tier = tierAt(tx, ty);
      // a neighbour continues this cap only if it is at least as high
      const nb = (dx, dy) => tierAt(tx + dx, ty + dy) >= tier;
      const capS = nb(0, 1);
      const capNx = nb(0, -1), capWx = nb(-1, 0), capEx = nb(1, 0);
      const stepFaceN = tier === 1 && tierAt(tx, ty - 1) === 2; // upper tier's face drops onto this ledge
      for (let ly = 0; ly < T; ly++) for (let lx = 0; lx < T; lx++) {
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
        } else if (d === 4) col = V[0];
        else if (d <= 9 && fbm(wx / 7, wy / 7, seed + 95, 2) > 0.58) {
          // rubble and roots spilling along the inside of the trim
          const h = hash2(wx >> 1, wy >> 1, seed + 96);
          col = h < 0.35 ? S[1] : h < 0.55 ? S[2] : h < 0.7 ? RGB.moss[1] : V[1];
          if (hash2(wx, wy, seed + 97) < 0.08) col = S[3];
        }
        else if (tier === 1) {
          // lower ledge top: bumpy rock boulders with dark gaps (reads as raised rocky rim, not floor)
          const gx = Math.floor(wx / 7), gy = Math.floor(wy / 6); let best = 9, bx2 = 0, by2 = 0;
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = (gx + i + 0.5 + (hash2(gx + i, gy + j, seed + 98) - 0.5) * 0.5) * 7, cy = (gy + j + 0.5 + (hash2(gx + i, gy + j, seed + 103) - 0.5) * 0.5) * 6;
            const dd = Math.hypot((wx + 0.5 - cx) / 3.8, (wy + 0.5 - cy) / 3.2); if (dd < best) { best = dd; bx2 = (wx + 0.5 - cx) / 3.8; by2 = (wy + 0.5 - cy) / 3.2; } }
          if (best > 1) col = V[1];
          else { const lit = -(bx2 * 0.6 + by2 * 0.8); let k = 2 + (lit > 0.2 ? 1 : 0) + (lit > 0.6 ? 1 : 0) - (best > 0.85 ? 1 : 0); col = BR[clampi(k, 1, 5)]; }
          if (fbm(wx / 9, wy / 9, seed + 99, 2) > 0.62 && best < 1 && hash2(wx, wy, seed + 100) < 0.6) col = MO[(wy & 1) ? 2 : 3];
        }
        else {
          // faint root veins and cracks so big raised masses read as solid ground, not missing art
          const v = fbm(wx / 14, wy / 14, seed + 90, 3), band = Math.abs(v - 0.5);
          col = band < 0.014 ? V[1] : V[0];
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
        let col = BR[clampi(k, 0, 6)];
        // cracks
        if (br > 0.93 && hash2(wx, fy, 5) < 0.5 && !mortarH) col = BR[1];
        // moss & grass at base
        const mb = fbm(wx / 14, ty * 3.1, seed + 7, 2);
        const mossH = Math.floor(mb * 10) - 3;
        if (WALL_H - fy <= mossH && hash2(wx, fy, 8) < 0.8) col = MO[clampi(2 + ((WALL_H - fy) === mossH ? 2 : (fy & 1)), 0, 6)];
        // hanging vines from lip
        const vine = hash2(wx, ty, seed + 11);
        if (vine < 0.09 && fy < 4 + Math.floor(vine * 120)) col = (fy & 1) ? G[3] : G[4];
        img.set(lx + tx * T, T + fy, col);
      }
      // base contact line
      for (let lx = 0; lx < T; lx++) img.set(tx * T + lx, T + WALL_H - 1, V[1]);
    }
    rows.push({ img, x0: 0, y0, sortY: (ty + 1) * T });
  }
  return rows;
}
