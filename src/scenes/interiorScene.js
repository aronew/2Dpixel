// Building interiors: small on the outside, big on the inside. One baked image holds the floor,
// the tall north wall (panelled wood or masonry with windows and shelves), and black-topped
// side walls with trim; furniture comes from the PixelLab interior pack.
import { Img } from '../art/img.js';
import { hash2, fbm, bayer } from '../art/rng.js';
import { T, WALL, FLOOR } from '../art/terrain.js';
import * as SP from '../art/sprites.js';
import { loadImg, opaqueBounds, emissiveFrom } from '../art/sheets.js';
import { makeBreakable } from '../game/breakables.js';
import { drawHud } from '../render/hud.js';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = (a) => a.map(hex);
const clampi = (v, a, b) => (v < a ? a : v > b ? b : v);

// props: [name, room, u, v]  rooms: main hall, left wing, right wing. v = 0 hugs the room's north wall.
export const THEMES = {
  forge: { name: 'Ironbark Forge', floor: 'stone', wall: 'stone', rug: false, light: [1.0, 0.55, 0.25],
    props: [['fireplace', 'M', 0.5, 0], ['anvil', 'M', 0.45, 0.45], ['weapons', 'M', 0.12, 0], ['weapons', 'M', 0.88, 0], ['crates', 'M', 0.08, 0.85], ['crates', 'M', 0.92, 0.8],
      ['weapons', 'L', 0.5, 0], ['crates', 'L', 0.2, 0.7], ['crates', 'L', 0.8, 0.85], ['table', 'R', 0.5, 0.35], ['chair', 'R', 0.25, 0.4], ['chair', 'R', 0.75, 0.42], ['crates', 'R', 0.85, 0.9]] },
  apothecary: { name: 'Deep-Glow Apothecary', floor: 'plank', wall: 'wood', rug: true, light: [0.45, 1.0, 0.8],
    props: [['alchemy', 'M', 0.25, 0], ['jars', 'M', 0.75, 0], ['cauldron', 'M', 0.5, 0.55], ['plant', 'M', 0.06, 0.3], ['plant', 'M', 0.94, 0.3], ['jars', 'M', 0.9, 0.9],
      ['books', 'L', 0.5, 0], ['table', 'L', 0.5, 0.5], ['chair', 'L', 0.25, 0.55], ['plant', 'L', 0.85, 0.9], ['jars', 'R', 0.5, 0], ['alchemy', 'R', 0.5, 0.6], ['plant', 'R', 0.15, 0.9]] },
  tavern: { name: 'The Rootling Hearth', floor: 'plank', wall: 'wood', rug: true, light: [1.0, 0.65, 0.35],
    props: [['bar', 'M', 0.22, 0.04], ['fireplace', 'M', 0.78, 0], ['table', 'M', 0.3, 0.5], ['chair', 'M', 0.2, 0.5], ['chair', 'M', 0.4, 0.55], ['table', 'M', 0.68, 0.62], ['chair', 'M', 0.58, 0.64], ['chair', 'M', 0.78, 0.67],
      ['crates', 'L', 0.25, 0], ['crates', 'L', 0.75, 0.2], ['crates', 'L', 0.2, 0.85], ['plant', 'L', 0.85, 0.9], ['bed', 'R', 0.5, 0.15], ['table', 'R', 0.3, 0.75], ['chair', 'R', 0.15, 0.75], ['cauldron', 'R', 0.85, 0.85]] },
  shrine: { name: 'Hall of Memories', floor: 'stone', wall: 'stone', rug: true, light: [0.75, 0.5, 1.0],
    props: [['altar', 'M', 0.5, 0.1], ['tapestry', 'M', 0.25, 0], ['tapestry', 'M', 0.75, 0], ['plant', 'M', 0.2, 0.6], ['plant', 'M', 0.8, 0.6],
      ['books', 'L', 0.5, 0], ['altar', 'L', 0.5, 0.6], ['plant', 'L', 0.15, 0.9], ['books', 'R', 0.5, 0], ['altar', 'R', 0.5, 0.6], ['jars', 'R', 0.85, 0.9]] },
};
const FURN = ['table', 'chair', 'bar', 'rug', 'fireplace', 'books', 'bed', 'cauldron', 'anvil', 'weapons', 'alchemy', 'jars', 'altar', 'tapestry', 'crates', 'plant'];

export async function loadFurniture() {
  const out = {};
  const warm = ([r, g, b]) => r > 220 && g > 130 && b < 110, glow = ([r, g, b]) => (g > 180 && b > 150 && r < 160) || (b > 180 && r > 140 && g < 120);
  await Promise.all(FURN.map(async (n, i) => {
    const img = await loadImg(`/interior/f${i}.png`); if (!img) return;
    const b = opaqueBounds(img);
    out[n] = { img, emi: emissiveFrom(img, (c) => warm(c) || glow(c)), ax: Math.round((b.x0 + b.x1 + 1) / 2), ay: b.y1, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 };
  }));
  return out;
}

// Layout (44x30 tiles): a main hall, two side wings behind beamed partitions with doorways, and an
// entry corridor at the bottom. Walls render Emberville-style: black tops framed by orange timber
// beams with square post caps, and tall faces (masonry or wallpaper over plank wainscot) wherever a
// wall looks down onto floor.
export const ROOMS = { M: { x0: 12, x1: 32, y0: 5, y1: 23 }, L: { x0: 2, x1: 11, y0: 9, y1: 21 }, R: { x0: 33, x1: 42, y0: 9, y1: 21 } };
const FH = 3; // wall face height in tiles
export function buildInteriorMap(id) {
  const w = 44, h = 30, cells = new Uint8Array(w * h).fill(WALL);
  const open = (x0, x1, y0, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) cells[y * w + x] = FLOOR; };
  for (const r of Object.values(ROOMS)) open(r.x0, r.x1, r.y0, r.y1);
  open(11, 12, 15, 18); open(32, 33, 15, 18); // doorways through the partitions
  open(20, 24, 23, h - 1); // entry corridor
  return { w, h, cells, seed: 31 + id.length * 7, interior: id, rooms: null, start: { cx: 21.5, cy: h - 4 } };
}

function bake(map, th) {
  const W = map.w * T, H = map.h * T, img = new Img(W, H);
  const PL = ramp(['#2a1612', '#3d2018', '#56301f', '#6e4128', '#8a5532', '#a56c40']);
  const ST = ramp(['#1e1c24', '#2c2a34', '#3d3b47', '#504e5a', '#67656f', '#807e88']);
  const WD = ramp(['#24120e', '#3a1d14', '#53291a', '#6c3822', '#86482b', '#a35d37']);
  const WP = ramp(['#1f1424', '#2c1c33', '#3c2745', '#4e3358']);
  const RUG = ramp(['#3a0f16', '#5c1820', '#7f2429', '#9e3834', '#c5a160']);
  const BEAM = ramp(['#1c0c08', '#5a2a14', '#9a4a20', '#c8682c', '#e8904a']);
  const V = [7, 5, 9];
  const cell = (tx, ty) => (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h ? WALL : map.cells[ty * map.w + tx]);
  // per tile: 0 black top, 1 face (row index in .f), 2 floor
  const cls = new Uint8Array(map.w * map.h), frow = new Int8Array(map.w * map.h);
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    const i = ty * map.w + tx;
    if (cell(tx, ty) !== WALL) { cls[i] = 2; continue; }
    let dd = 0; for (let k = 1; k <= FH; k++) { if (cell(tx, ty + k) !== WALL) { dd = k; break; } }
    if (dd) { cls[i] = 1; frow[i] = FH - dd; } else cls[i] = 0;
  }
  const C = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx < 0 || ty < 0 || tx >= map.w || ty >= map.h ? 0 : cls[ty * map.w + tx]; };
  const fl = (x, y) => C(x, y) === 2;
  const M = ROOMS.M, rx0 = (M.x0 + 2) * T, rx1 = (M.x1 - 2) * T, ry0 = (M.y0 + 5) * T, ry1 = (M.y1 - 3) * T;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = C(x, y), tx = Math.floor(x / T), ty = Math.floor(y / T);
    let col = V;
    if (c === 2) {
      if (th.floor === 'plank') {
        const c0 = Math.floor(x / 7), off = (hash2(c0, 0, 3) * 24) | 0, seg = Math.floor((y + off) / 24), lx = x % 7, ly = (y + off) % 24;
        const hh = hash2(c0, seg, 4); let k = 3 + (hh < 0.3 ? -1 : hh > 0.8 ? 1 : 0);
        if (lx === 6 || ly === 23) k = 0; else if (lx === 0) k += 1;
        if (fbm(x / 16, y / 16, 5, 2) > 0.62) k -= 1;
        col = PL[clampi(k, 0, 5)];
      } else {
        const row = Math.floor(y / 10), o = (row & 1) * 7, bx = Math.floor((x + o) / 14), lx = (x + o) % 14, ly = y % 10, hh = hash2(bx, row, 6);
        let k = 3 + (hh < 0.25 ? -1 : hh > 0.8 ? 1 : 0);
        if (lx === 0 || ly === 0) k = 1; else { if (ly === 1 || lx === 1) k += 1; if (ly === 9 || lx === 13) k -= 1; }
        if (fbm(x / 22, y / 22, 9, 2) > 0.64) k -= 1;
        col = ST[clampi(k, 0, 5)];
      }
      if (th.rug && x >= rx0 && x < rx1 && y >= ry0 && y < ry1) {
        const e = Math.min(x - rx0, rx1 - 1 - x, y - ry0, ry1 - 1 - y);
        col = e < 1 ? RUG[0] : e < 3 ? RUG[4] : e < 4 ? RUG[1] : ((Math.floor(x / 6) + Math.floor(y / 6)) & 1) ? RUG[2] : RUG[3];
        if (e >= 4 && (x + y) % 12 === 0) col = RUG[4];
      }
      // ambient occlusion: strong under the north faces, softer beside side walls
      let ao = 1;
      for (let k = 1; k <= 10; k++) if (!fl(x, y - k)) { ao = Math.min(ao, 0.45 + k * 0.055); break; }
      for (let k = 1; k <= 5; k++) if (!fl(x - k, y) || !fl(x + k, y)) { ao = Math.min(ao, 0.6 + k * 0.08); break; }
      if (ao < 1) col = [col[0] * ao, col[1] * ao, col[2] * ao];
    } else if (c === 1) {
      const fy = frow[ty * map.w + tx] * T + (y % T), FHp = FH * T, wood = th.wall === 'wood';
      if (fy < 3) col = BEAM[fy === 0 ? 1 : fy === 1 ? 4 : 3];
      else if (fy >= FHp - 2) col = [14, 9, 12];
      else if (fy >= 27 && fy < 30) col = BEAM[fy === 27 ? 4 : fy === 28 ? 3 : 1];
      else if (fy >= 30) { const lx = x % 9; let k = lx === 0 ? 0 : lx === 1 ? 4 : 2 + (hash2(Math.floor(x / 9), 3, 7) < 0.4 ? 1 : 0); if (fy < 32) k = Math.max(0, k - 1); col = WD[clampi(k, 0, 5)]; }
      else if (wood) { const k = (x % 18 === 0 || x % 18 === 1) ? 0 : 1 + ((x >> 3) + (fy >> 2)) % 2 + (fy < 8 ? 1 : 0); col = WP[clampi(k, 0, 3)]; }
      else { const row = Math.floor(fy / 6), o = (row & 1) * 6, lx = (x + o) % 12; let k = fy % 6 === 5 || lx === 0 ? 1 : 2 + (hash2(Math.floor((x + o) / 12), row, 8) < 0.4 ? 1 : 0); if (fy < 8) k += 1; col = ST[clampi(k, 0, 5)]; }
      // timber posts every 5 tiles along the face
      const px = x % (5 * T); if (px < 4 && fy >= 3 && fy < FHp - 2) col = BEAM[px === 0 ? 0 : px === 3 ? 1 : 3];
      // windows with moonlight between posts
      const wx = x % (5 * T) - 32;
      const run = cls[ty * map.w + tx - 1] === 1 && cls[ty * map.w + tx + 1] === 1;
      if (run && fy > 6 && fy < 24 && wx > -8 && wx < 8) { const e = Math.min(wx + 8, 7 - wx, fy - 7, 23 - fy); col = e < 1 ? [20, 12, 16] : e < 2 ? BEAM[2] : (wx === 0 || fy === 15) ? BEAM[1] : hex(fy < 12 ? '#9fc6e8' : '#5f86b8'); }
    } else {
      // black top; timber beam along every edge that meets a face or the floor
      let d = 9;
      for (let k = 1; k <= 7 && d === 9; k++) if (C(x, y + k) || C(x, y - k) || C(x + k, y) || C(x - k, y)) d = k;
      if (d <= 7) col = [BEAM[0], BEAM[2], BEAM[4], BEAM[3], BEAM[3], BEAM[2], BEAM[0]][d - 1];
    }
    img.set(x, y, col);
  }
  // square post caps wherever the beams turn a corner
  for (let gy = 1; gy < map.h; gy++) for (let gx = 1; gx < map.w; gx++) {
    const a = cls[(gy - 1) * map.w + gx - 1] === 0, b = cls[(gy - 1) * map.w + gx] === 0, c2 = cls[gy * map.w + gx - 1] === 0, d2 = cls[gy * map.w + gx] === 0;
    const n = a + b + c2 + d2; if (n === 0 || n === 4 || (n === 2 && a === b) || (n === 2 && a === c2)) continue;
    const cx = gx * T, cy = gy * T;
    // centre the cap on the beam line (7px inside the black), toward the black side
    const ox = (a || c2) && !(b || d2) ? -4 : (b || d2) && !(a || c2) ? 4 : 0, oy = (a || b) && !(c2 || d2) ? -4 : (c2 || d2) && !(a || b) ? 4 : 0;
    for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
      const X = cx + ox + i, Y = cy + oy + j;
      const e = Math.max(Math.abs(i), Math.abs(j));
      img.set(X, Y, e === 6 ? BEAM[0] : e === 5 ? BEAM[4] : e >= 3 ? BEAM[3] : e === 2 ? BEAM[1] : BEAM[2]);
    }
  }
  return img;
}

export function setupInteriorScene(R, id, F, profile) {
  const map = buildInteriorMap(id), th = THEMES[id];
  const meshes = [], lights = [], solid = [], interact = [], anim = [], breakables = [];
  meshes.push(R.sprite(bake(map, th), { x: 0, y: 0, ax: 0, ay: 0, layer: -1, sortY: 0 }));
  const light = (x, y, r, c, i, flicker = 0) => { const L = { x, y, r, c, i, base: i, flicker }; lights.push(L); return L; };
  const sh = {};
  for (const [name, room, u, v] of th.props) {
    const s = F[name], rm = ROOMS[room]; if (!s || !rm) continue;
    const X0 = rm.x0 * T, X1 = rm.x1 * T, Y0 = rm.y0 * T, Y1 = rm.y1 * T;
    const x = Math.round(X0 + 16 + u * (X1 - X0 - 32)), y = v === 0 ? Y0 + 10 : Math.round(Y0 + 24 + v * (Y1 - Y0 - 40));
    const flat = name === 'tapestry' || name === 'rug';
    let shm = null;
    if (!flat) { const sw = Math.max(10, Math.round(s.w * 0.9)), si = sh[sw] || (sh[sw] = SP.shadowBlob(sw, Math.max(4, Math.round(sw / 3.4)))); shm = R.sprite(si, { kind: 2, x: x + Math.round(sw * 0.06), y, ax: sw >> 1, ay: si.h - 2 }); meshes.push(shm); }
    const m = R.sprite(s.img, { emi: s.emi, x, y: name === 'tapestry' ? Y0 - 4 : y, ax: s.ax, ay: s.ay, sortY: name === 'tapestry' ? Y0 - 4 : y }); meshes.push(m);
    let col = null; if (!flat) { col = [x, y - 2, Math.min(14, s.w * 0.4)]; solid.push(col); }
    const bk = makeBreakable(name, s, x, y, m, shm, col, false); if (bk) breakables.push(bk);
    if (name === 'fireplace' || name === 'cauldron' || name === 'altar' || name === 'alchemy' || name === 'anvil') light(x, y - 14, name === 'fireplace' ? 200 : 110, name === 'alchemy' || name === 'altar' ? th.light : [1, 0.55, 0.25], name === 'fireplace' ? 1.6 : 0.9, 0.1);
  }
  // hanging lamps: three over the hall, one per wing; moonlight under each window
  const M = ROOMS.M;
  for (let i = 0; i < 3; i++) light((M.x0 + (i + 0.5) * (M.x1 - M.x0) / 3) * T, (M.y0 + (M.y1 - M.y0) * 0.45) * T, 190, th.light, 0.7, 0.05);
  for (const k of ['L', 'R']) { const r = ROOMS[k]; light((r.x0 + r.x1) / 2 * T, (r.y0 + r.y1) / 2 * T, 150, th.light, 0.6, 0.05); }
  for (const r of Object.values(ROOMS)) for (let x = Math.ceil(r.x0 * T / 80) * 80 + 32; x < r.x1 * T; x += 80) light(x, r.y0 * T + 6, 60, [0.55, 0.7, 1.0], 0.45, 0);
  light(22 * T, (map.h - 2) * T, 90, [1.0, 0.7, 0.45], 0.6, 0.03);
  // the keeper stands mid-hall; talking to them opens the building panel
  const kx = 22 * T, ky = (M.y0 + (M.y1 - M.y0) * 0.3) * T;
  interact.push({ kind: 'building', id, x: kx, y: ky + 6, r: 26, label: 'Talk', keeper: true });
  interact.push({ kind: 'exit', x: 22 * T, y: (map.h - 2) * T, r: 22, label: 'Leave' });
  return { map, anim, lights, meshes, solid, interact, breakables, camX: 0, camY: 0, hud: drawHud, town: true, interior: id, keeperAt: [kx, ky], wander: [M.x0 * T + 16, M.x1 * T - 16, (M.y0 + 4) * T, (M.y1 - 2) * T], buildings: {} };
}
