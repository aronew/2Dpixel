// Vaelora hub: lush Emberville-style village built from the PixelLab town pack. Buildings swap
// from ruined to restored as the player rebuilds them; the town brightens and fills with life.
import { T } from '../art/terrain.js';
import { bakeTownGround } from '../art/townGround.js';
import { loadImg, opaqueBounds, emissiveFrom } from '../art/sheets.js';
import * as SP from '../art/sprites.js';
import { hash2 } from '../art/rng.js';
import { drawHud } from '../render/hud.js';
import { makeBreakable } from '../game/breakables.js';
import { BUILDINGS } from '../world/town.js';

const DECOR = ['lamp', 'campfire', 'fence', 'hay', 'signpost', 'stall', 'garden', 'cart', 'firewood', 'bush', 'tallgrass', 'flowers', 'rock', 'bench', 'notice', 'waterbarrel'];

export async function loadTownAssets() {
  const prep = async (url, glow) => { const img = await loadImg(url); if (!img) return null; const b = opaqueBounds(img); return { img, emi: glow ? emissiveFrom(img, glow) : null, ax: Math.round((b.x0 + b.x1 + 1) / 2), ay: b.y1, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 }; };
  const warm = ([r, g, b]) => r > 220 && g > 140 && b < 120;
  const violet = ([r, g, b]) => b > 170 && r > 110 && g < 110;
  const teal = ([r, g, b]) => g > 170 && b > 150 && r < 150;
  const A = { built: [], ruin: [], decor: {} };
  for (let i = 0; i < 4; i++) { A.built.push(await prep(`/town/b${i}.png`, (c) => warm(c) || violet(c) || teal(c))); A.ruin.push(await prep(`/town/r${i}.png`)); }
  A.portal = await prep('/town/l0.png', violet); A.oak = await prep('/town/l1.png'); A.dead = await prep('/town/l2.png'); A.well = await prep('/town/l3.png');
  for (let i = 0; i < 16; i++) A.decor[DECOR[i]] = await prep(`/town/d${i}.png`, DECOR[i] === 'lamp' || DECOR[i] === 'campfire' ? warm : null);
  return A;
}

export function setupTownScene(R, map, A, profile) {
  const ground = bakeTownGround(map);
  const meshes = [], lights = [], anim = [], solid = [], interact = [], buildings = {}, breakables = [];
  meshes.push(R.sprite(ground, { x: 0, y: 0, ax: 0, ay: 0, layer: -1, sortY: 0 }));
  const light = (x, y, r, c, i, flicker = 0) => { const L = { x, y, r, c, i, base: i, flicker }; lights.push(L); return L; };
  const shadows = {};
  const put = (s, x, y, o = {}) => {
    if (!s) return null;
    let shm = null;
    if (!o.noShadow) {
      // contact shadow sits UNDER the footprint: its bottom edge only 1-2px past the base line,
      // nudged right/down-right because the light comes from the top-left
      const sw = Math.max(10, Math.min(120, Math.round(s.w * (o.shadowScale || 0.9)))), sh = Math.max(5, Math.round(sw / 3.2));
      const img = shadows[sw] || (shadows[sw] = SP.shadowBlob(sw, sh));
      shm = R.sprite(img, { kind: 2, x: x + Math.round(sw * 0.06), y, ax: sw >> 1, ay: sh - 2 }); meshes.push(shm);
    }
    const m = R.sprite(s.img, { emi: s.emi, x, y, ax: s.ax, ay: s.ay, flip: !!o.flip, sortY: o.sortY });
    meshes.push(m); let col = null; if (o.collide) { col = [x, y - 2, o.collide]; solid.push(col); }
    if (o.brk) { const bk = makeBreakable(o.brk, s, x, y, m, shm, col, o.flip); if (bk) breakables.push(bk); }
    return m;
  };
  const restored = BUILDINGS.filter((b) => (profile.town[b.id] || 0) > 0).length, ruinRatio = 1 - restored / BUILDINGS.length;

  // ---- buildings (ruined or restored)
  for (const b of BUILDINGS) {
    const lvl = profile.town[b.id] || 0, s = lvl > 0 ? A.built[b.sprite] : A.ruin[b.sprite];
    const x = b.cx * T, y = b.by * T + 2;
    const m = put(s, x, y, { shadowScale: 0.8 });
    const L = light(x, y - 30, 120, [1.0, 0.7, 0.4], lvl > 0 ? 0.9 : 0, 0.05);
    buildings[b.id] = { b, mesh: m, x, y, L };
    interact.push({ kind: lvl > 0 ? 'door' : 'building', id: b.id, x, y: y + 10, r: 30, label: lvl > 0 ? 'Enter ' + b.name : `Ruined ${b.name.split(' ').slice(-1)[0]}` });
  }
  // ---- the Spire gate
  const gx = 32 * T, gy = 8 * T + 4;
  put(A.portal, gx, gy, { shadowScale: 0.7 });
  light(gx, gy - 40, 170, [0.7, 0.4, 1.0], 1.4, 0.06);
  interact.push({ kind: 'portal', x: gx, y: gy + 6, r: 26, label: 'Descend into the Spire' });
  // ---- well, plaza dressing, campfire
  put(A.well, 32 * T, 22 * T + 6, { collide: 12 });
  put(A.decor.stall, 26 * T, 20 * T, { brk: 'stall', collide: 12 }); put(A.decor.stall, 38 * T, 20 * T, { brk: 'stall', collide: 12, flip: true });
  put(A.decor.bench, 27 * T, 26 * T, { brk: 'bench' }); put(A.decor.bench, 37 * T, 26 * T, { brk: 'bench', flip: true });
  put(A.decor.notice, 28 * T, 15 * T, { brk: 'notice', collide: 6 }); put(A.decor.signpost, 33 * T + 10, 30 * T, { brk: 'signpost', collide: 4 });
  const cf = put(A.decor.campfire, 35 * T, 24 * T + 8, { noShadow: true, collide: 8 }); light(35 * T, 24 * T, 140, [1.0, 0.55, 0.25], 1.3, 0.15);
  const flames = SP.flameFrames(6, 9, 13, true); const fm = R.sprite(flames[0], { kind: 1, x: 35 * T, y: 24 * T + 2, ax: 4, ay: 12, sortY: 24 * T + 9 }); meshes.push(fm); anim.push({ m: fm, frames: flames, rate: 10, off: 3 });
  // ---- street lamps along the roads
  for (const [tx, ty] of [[9, 21], [20, 21], [44, 21], [55, 21], [9, 35], [20, 35], [44, 35], [55, 35], [30, 30], [34, 30], [29, 12], [35, 12]]) {
    put(A.decor.lamp, tx * T + 8, ty * T + 14, { collide: 3, shadowScale: 0.5 }); light(tx * T + 12, ty * T - 10, 110, [1.0, 0.72, 0.4], 0.95, 0.04);
  }
  // ---- building yards
  put(A.decor.firewood, 18 * T, 18 * T, { brk: 'firewood', collide: 6 }); put(A.decor.waterbarrel, 8 * T, 19 * T, { brk: 'waterbarrel', collide: 5 });
  put(A.decor.cart, 56 * T, 19 * T, { brk: 'cart', collide: 10 }); put(A.decor.hay, 18 * T, 33 * T + 6, { brk: 'hay', collide: 9 }); put(A.decor.waterbarrel, 8 * T, 33 * T, { brk: 'waterbarrel', collide: 5 });
  put(A.decor.flowers, 46 * T, 33 * T + 4); put(A.decor.flowers, 56 * T, 33 * T + 4);
  // ---- farm fields: crop beds and fences
  for (const fx of [20, 36]) {
    for (let i = 0; i < 4; i++) put(A.decor.garden, (fx + 1 + i * 2) * T, 41 * T + 4, { noShadow: true, sortY: 39 * T });
    for (let i = 0; i < 5; i++) put(A.decor.fence, (fx - 1 + i * 2) * T + 8, 38 * T + 10, { brk: 'fence', noShadow: true, collide: 0 });
  }
  put(A.decor.hay, 29 * T, 41 * T, { brk: 'hay', collide: 9 }); put(A.decor.hay, 46 * T, 42 * T, { brk: 'hay', collide: 9 });
  // reeds at the pond
  for (const [tx, ty] of [[3, 39], [12, 40], [12, 43], [5, 44], [9, 44]]) put(A.decor.tallgrass, tx * T + 8, ty * T + 8, { noShadow: true });
  // ---- trees: a dense forest rim, plus scattered trees; dead ones while the town is still ruined
  const tree = (x, y, salt) => { const dead = hash2(x, y, salt) < ruinRatio * 0.7; put(dead ? A.dead : A.oak, x, y, { collide: 9, shadowScale: 0.55, flip: hash2(x, y, salt + 1) < 0.5 }); };
  // a few big trees standing at the foot of the forest plateau, breaking up its edge
  const footOf = (tx) => { let ty = 0; while (ty < map.h && map.mat[ty * map.w + tx] === 7) ty++; return ty; };
  for (let tx = 6; tx < map.w - 6; tx += 7 + Math.floor(hash2(tx, 0, 1) * 5)) { if (tx > 23 && tx < 41) continue; tree((tx + 0.5) * T, (footOf(tx) + 1.3) * T, 3); }
  for (const [tx, ty] of [[22, 13], [42, 13], [24, 31], [41, 30], [8, 27], [56, 27]]) tree(tx * T, ty * T, 9);
  // scattered grass details
  for (let i = 0; i < 70; i++) {
    const tx = 4 + Math.floor(hash2(i, 0, 31) * (map.w - 8)), ty = 5 + Math.floor(hash2(i, 1, 32) * (map.h - 8));
    if (map.mat[ty * map.w + tx] !== 0 || map.cells[ty * map.w + tx]) continue;
    const k = ['bush', 'tallgrass', 'flowers', 'rock', 'bush', 'flowers'][i % 6];
    put(A.decor[k], tx * T + 8, ty * T + 12, { brk: k === 'bush' ? 'bush' : null, noShadow: k !== 'bush' && k !== 'rock', collide: k === 'rock' || k === 'bush' ? 6 : 0 });
  }
  return { map, anim, lights, meshes, solid, interact, buildings, assets: A, camX: 0, camY: 0, hud: drawHud, town: true, restored, breakables };
}
