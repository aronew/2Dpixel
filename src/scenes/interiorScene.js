// Building interiors: small on the outside, big on the inside. One baked image holds the floor,
// the tall north wall (panelled wood or masonry with windows and shelves), and black-topped
// side walls with trim; furniture comes from the PixelLab interior pack.
import { Img } from '../art/img.js';
import { hash2, fbm, bayer } from '../art/rng.js';
import { T, WALL, FLOOR } from '../art/terrain.js';
import * as SP from '../art/sprites.js';
import { loadImg, opaqueBounds, emissiveFrom } from '../art/sheets.js';
import { drawHud } from '../render/hud.js';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = (a) => a.map(hex);
const clampi = (v, a, b) => (v < a ? a : v > b ? b : v);

export const THEMES = {
  forge: { name: 'Ironbark Forge', floor: 'stone', wall: 'stone', rug: false, light: [1.0, 0.55, 0.25],
    props: [['fireplace', 0.5, 0], ['anvil', 0.42, 0.45], ['weapons', 0.2, 0], ['weapons', 0.8, 0], ['crates', 0.1, 0.8], ['crates', 0.9, 0.75], ['table', 0.7, 0.55], ['chair', 0.75, 0.62]] },
  apothecary: { name: 'Deep-Glow Apothecary', floor: 'plank', wall: 'wood', rug: true, light: [0.45, 1.0, 0.8],
    props: [['alchemy', 0.3, 0], ['jars', 0.55, 0], ['books', 0.8, 0], ['alchemy', 0.15, 0.55], ['cauldron', 0.72, 0.6], ['plant', 0.9, 0.4], ['plant', 0.08, 0.2], ['jars', 0.85, 0.85]] },
  tavern: { name: 'The Rootling Hearth', floor: 'plank', wall: 'wood', rug: true, light: [1.0, 0.65, 0.35],
    props: [['bar', 0.25, 0.08], ['fireplace', 0.75, 0], ['table', 0.3, 0.5], ['chair', 0.24, 0.5], ['chair', 0.36, 0.55], ['table', 0.6, 0.6], ['chair', 0.54, 0.62], ['chair', 0.66, 0.65], ['table', 0.85, 0.4], ['crates', 0.08, 0.85], ['cauldron', 0.92, 0.85]] },
  shrine: { name: 'Hall of Memories', floor: 'stone', wall: 'stone', rug: true, light: [0.75, 0.5, 1.0],
    props: [['altar', 0.5, 0.12], ['tapestry', 0.25, 0], ['tapestry', 0.75, 0], ['books', 0.1, 0], ['books', 0.9, 0], ['plant', 0.3, 0.6], ['plant', 0.7, 0.6], ['altar', 0.15, 0.7], ['altar', 0.85, 0.7]] },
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

// Room: 40x23 tiles. Rows 0..1 black cap, rows 2..5 north wall face, side walls 2 tiles, bottom wall 2 tiles with a door.
export function buildInteriorMap(id) {
  const w = 40, h = 23, cells = new Uint8Array(w * h).fill(FLOOR);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (y < 6 || x < 2 || x >= w - 2 || y >= h - 2) cells[y * w + x] = WALL;
  for (let x = 19; x <= 20; x++) cells[(h - 2) * w + x] = FLOOR; // doorway
  return { w, h, cells, seed: 31 + id.length * 7, interior: id, rooms: null, start: { cx: 20, cy: h - 4 } };
}

function bake(map, th) {
  const W = map.w * T, H = map.h * T, img = new Img(W, H);
  const PL = ramp(['#2a1612', '#3d2018', '#56301f', '#6e4128', '#8a5532', '#a56c40']);
  const ST = ramp(['#1e1c24', '#2c2a34', '#3d3b47', '#504e5a', '#67656f', '#807e88']);
  const WD = ramp(['#24120e', '#3a1d14', '#53291a', '#6c3822', '#86482b', '#a35d37']);
  const WP = ramp(['#1f1424', '#2c1c33', '#3c2745', '#4e3358']); // wallpaper
  const RUG = ramp(['#3a0f16', '#5c1820', '#7f2429', '#9e3834', '#c5a160']);
  const V = [6, 4, 9];
  const fx0 = 2 * T, fx1 = (map.w - 2) * T, fy0 = 6 * T, fy1 = (map.h - 2) * T;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let col = V;
    const inFloor = x >= fx0 && x < fx1 && y >= fy0 && y < fy1, door = y >= fy1 && x >= 19 * T && x < 21 * T;
    if (inFloor || door) {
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
        col = ST[clampi(k, 0, 5)];
      }
      // big central rug with border pattern
      if (th.rug) {
        const rx0 = fx0 + 9 * T, rx1 = fx1 - 9 * T, ry0 = fy0 + 4 * T, ry1 = fy1 - 4 * T;
        if (x >= rx0 && x < rx1 && y >= ry0 && y < ry1) {
          const e = Math.min(x - rx0, rx1 - 1 - x, y - ry0, ry1 - 1 - y);
          col = e < 1 ? RUG[0] : e < 3 ? RUG[4] : e < 4 ? RUG[1] : ((Math.floor(x / 6) + Math.floor(y / 6)) & 1) ? RUG[2] : RUG[3];
          if (e >= 4 && (x + y) % 12 === 0) col = RUG[4];
        }
      }
      // wall-base AO
      const dw = Math.min(y - fy0, x - fx0, fx1 - 1 - x);
      if (dw < 6 && inFloor) { const f = 0.55 + dw * 0.075; col = [col[0] * f, col[1] * f, col[2] * f]; }
    } else if (y >= 2 * T && y < fy0 && x >= fx0 && x < fx1) {
      // north wall face: wainscot below, wallpaper/masonry above, a crown beam
      const fy = y - 2 * T;
      if (fy < 3) col = (th.wall === 'wood' ? WD : ST)[fy === 0 ? 1 : 4];
      else if (fy > 44) { const k = (x % 12 === 0) ? 1 : (fy === 45 ? 5 : fy > 60 ? 2 : 3); col = (th.wall === 'wood' ? WD : ST)[k]; }
      else if (th.wall === 'wood') { const k = (x % 18 === 0 || x % 18 === 1) ? 0 : 1 + ((x >> 3) + (fy >> 2)) % 2 + (fy < 8 ? 1 : 0); col = WP[clampi(k, 0, 3)]; if ((x % 18) === 9 && fy % 8 === 4) col = hex('#8a5e34'); }
      else { const row = Math.floor(fy / 6), o = (row & 1) * 6, lx = (x + o) % 12; let k = fy % 6 === 5 || lx === 0 ? 1 : 2 + (hash2(Math.floor((x + o) / 12), row, 8) < 0.4 ? 1 : 0); if (fy < 8) k += 1; col = ST[clampi(k, 0, 5)]; }
      // windows with moonlight
      const wx = (x - fx0) % 96;
      if (fy > 10 && fy < 34 && wx > 40 && wx < 56) { const e = Math.min(wx - 40, 55 - wx, fy - 10, 33 - fy); col = e < 1 ? hex('#1a1220') : e < 2 ? WD[4] : (wx === 48 || fy === 22) ? WD[2] : hex(fy < 16 ? '#9fc6e8' : '#5f86b8'); }
    } else {
      // black tops with a lit stone trim along the inner edge
      const d = Math.min(Math.abs(x - fx0 + 1), Math.abs(fx1 - x), Math.abs(y - 2 * T + 1), Math.abs(fy1 - y));
      col = d < 1 ? [11, 8, 13] : d < 3 ? ST[d < 2 ? 5 : 3] : V;
      if (x < fx0 - 3 || x >= fx1 + 3 || y < 2 * T - 3 || y >= fy1 + 3) col = V;
    }
    img.set(x, y, col);
  }
  return img;
}

export function setupInteriorScene(R, id, F, profile) {
  const map = buildInteriorMap(id), th = THEMES[id];
  const meshes = [], lights = [], solid = [], interact = [], anim = [];
  meshes.push(R.sprite(bake(map, th), { x: 0, y: 0, ax: 0, ay: 0, layer: -1, sortY: 0 }));
  const light = (x, y, r, c, i, flicker = 0) => { const L = { x, y, r, c, i, base: i, flicker }; lights.push(L); return L; };
  const fx0 = 2 * T, fx1 = (map.w - 2) * T, fy0 = 6 * T, fy1 = (map.h - 2) * T;
  const sh = {};
  for (const [name, u, v] of th.props) {
    const s = F[name]; if (!s) continue;
    const x = Math.round(fx0 + 16 + u * (fx1 - fx0 - 32)), y = v === 0 ? fy0 + 10 : Math.round(fy0 + 24 + v * (fy1 - fy0 - 40));
    const sw = Math.max(10, Math.round(s.w * 0.9)), si = sh[sw] || (sh[sw] = SP.shadowBlob(sw, Math.max(4, Math.round(sw / 3.4))));
    if (name !== 'tapestry' && name !== 'rug') meshes.push(R.sprite(si, { kind: 2, x: x + Math.round(sw * 0.06), y, ax: sw >> 1, ay: si.h - 2 }));
    meshes.push(R.sprite(s.img, { emi: s.emi, x, y: name === 'tapestry' ? fy0 - 4 : y, ax: s.ax, ay: s.ay, sortY: name === 'tapestry' ? fy0 - 4 : y }));
    if (name !== 'tapestry' && name !== 'rug') solid.push([x, y - 2, Math.min(14, s.w * 0.4)]);
    if (name === 'fireplace' || name === 'cauldron' || name === 'altar' || name === 'alchemy' || name === 'anvil') light(x, y - 14, name === 'fireplace' ? 200 : 110, name === 'alchemy' || name === 'altar' ? th.light : [1, 0.55, 0.25], name === 'fireplace' ? 1.6 : 0.9, 0.1);
  }
  // ceiling lamps
  for (let i = 0; i < 3; i++) light(fx0 + (i + 0.5) * (fx1 - fx0) / 3, fy0 + (fy1 - fy0) * 0.45, 190, th.light, 0.7, 0.05);
  // window moonlight
  for (let x = fx0 + 48; x < fx1; x += 96) light(x, fy0 + 6, 70, [0.55, 0.7, 1.0], 0.5, 0);
  // the keeper stands mid-room; talking to them opens the building panel
  const kx = (map.w / 2) * T, ky = fy0 + (fy1 - fy0) * 0.32;
  interact.push({ kind: 'building', id, x: kx, y: ky + 6, r: 26, label: 'Talk', keeper: true });
  interact.push({ kind: 'exit', x: 20 * T, y: fy1 - 4, r: 22, label: 'Leave' });
  return { map, anim, lights, meshes, solid, interact, camX: 0, camY: 0, hud: drawHud, town: true, interior: id, keeperAt: [kx, ky], buildings: {} };
}
