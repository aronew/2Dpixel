// Vaelora hub: a terraced village under the Spire, dressed from the PixelLab town packs.
// Buildings swap from ruined to restored as the player rebuilds them; the town brightens and fills
// with life. Layout data lives in world/town.js, the ground is baked by art/townGround.js; this
// file places everything that stands on it (and everything that moves or glows).
import { T } from '../art/terrain.js';
import { bakeTownGround, MAT } from '../art/townGround.js';
import { Img } from '../art/img.js';
import { loadImg, opaqueBounds, emissiveFrom } from '../art/sheets.js';
import * as SP from '../art/sprites.js';
import { hash2 } from '../art/rng.js';
import { drawHud } from '../render/hud.js';
import { makeBreakable } from '../game/breakables.js';
import { BUILDINGS, COTTAGES, TOWN, streamX } from '../world/town.js';

const DECOR = ['lamp', 'campfire', 'fence', 'hay', 'signpost', 'stall', 'garden', 'cart', 'firewood', 'bush', 'tallgrass', 'flowers', 'rock', 'bench', 'notice', 'waterbarrel'];
const PACK_A = ['slantern', 'fence2', 'barrels', 'cratestack', 'sacks', 'stump', 'toadstools', 'cauldron', 'workbench', 'laundry', 'handcart', 'rack', 'pots', 'fishrack', 'boat', 'scarecrow'];
const PACK_C = ['log', 'fern', 'reeds', 'wildflowers', 'boulders', 'berrybush', 'pumpkins', 'cabbages', 'beehive', 'grave', 'signpost2', 'tableset', 'totem', 'coop', 'trough', 'planter'];
const MINI = { 0: 'hen', 1: 'henPeck', 2: 'henBrown', 3: 'chick', 4: 'crow', 5: 'frog', 6: 'rabbit', 7: 'cat', 8: 'duck', 9: 'lily', 10: 'shroomB', 11: 'shroomR', 12: 'pebbles', 13: 'tuft', 14: 'daisy', 15: 'violets',
  16: 'bucket', 17: 'apples', 18: 'stool', 19: 'oillamp', 20: 'kindling', 21: 'jug', 22: 'crateS', 23: 'sackS', 24: 'anvil', 25: 'slab', 26: 'planks', 27: 'rubble', 28: 'mallet', 29: 'rope', 30: 'fishing', 31: 'firepit',
  32: 'kettle', 33: 'herbs', 34: 'wheel', 35: 'barrow', 36: 'pitchfork', 37: 'henWalk', 38: 'henBrownWalk', 39: 'henBrownPeck', 40: 'chickWalk', 41: 'duckWalk', 42: 'rabbitHop', 43: 'catWalk', 46: 'catWalk2', 47: 'crowPeck', 44: 'barrelS', 45: 'coalsack', 48: 'fishbasket', 49: 'slab2', 50: 'hiderack', 53: 'ladder', 55: 'candles', 57: 'haystack', 58: 'coal', 59: 'potioncrate', 61: 'target', 62: 'grindstone', 63: 'washtub' };
// props that glow, and the pool of light each one throws: [dx, dy, radius, colour, intensity, flicker]
// The light sits near the FOOT of the prop so the pool lies on the ground around it. Colours are deep amber
// (little blue) so a pool reads warm against the cool dusk ambient instead of washing out to pale.
const WARM = [1.0, 0.6, 0.22], EMBER = [1.0, 0.46, 0.14], VIOLET = [0.72, 0.42, 1.0];
const GLOW = { lamp: [6, -4, 156, WARM, 2.0, 0.05], slantern: [0, -8, 128, WARM, 1.5, 0.05], oillamp: [0, -4, 72, WARM, 0.95, 0.08], firepit: [0, -4, 128, EMBER, 1.5, 0.16], kettle: [0, -4, 96, EMBER, 1.15, 0.16],
  cauldron: [0, -4, 104, EMBER, 1.15, 0.14], candles: [0, -4, 64, WARM, 0.8, 0.12], totem: [0, -18, 84, VIOLET, 0.95, 0.07], campfire: [0, -4, 168, EMBER, 1.8, 0.15] };
// small standing things placed with {flat} that still need a contact shadow (true ground decals do not)
const STANDS = new Set(['apples', 'fishbasket', 'bucket', 'jug', 'oillamp', 'candles', 'frog', 'kindling', 'fishing', 'herbs', 'pumpkins', 'shroomB', 'shroomR', 'mallet', 'wheel', 'coal']);
// tall thin or long low things take a thinner, narrower shadow than their sprite width
const SHSCALE = { slantern: 0.6, lamp: 0.34, totem: 0.6, laundry: 0.5, fishrack: 0.5, signpost: 0.4, signpost2: 0.4, scarecrow: 0.35, ladder: 0.6, notice: 0.8, rack: 0.8, reeds: 0.6, tallgrass: 0.7 };
// collision radius per prop (0 = walk through)
const SOLID = { lamp: 3, slantern: 5, barrels: 10, cratestack: 10, sacks: 8, stump: 8, toadstools: 0, cauldron: 9, workbench: 11, laundry: 0, handcart: 10, rack: 8, pots: 7, fishrack: 6, boat: 12, scarecrow: 3,
  log: 9, boulders: 11, berrybush: 8, beehive: 6, grave: 6, signpost2: 3, signpost: 4, tableset: 11, totem: 4, coop: 11, trough: 10, planter: 9, stall: 12, cart: 10, hay: 9, firewood: 6, bush: 6, rock: 6, bench: 0, notice: 6, waterbarrel: 5,
  anvil: 5, barrelS: 5, crateS: 5, grindstone: 5, washtub: 5, haystack: 6, firepit: 5, kettle: 5, target: 4, campfire: 8, well: 12 };
// props that break (name in the BRK table); everything else is scenery
const BREAK = new Set(['fence', 'fence2', 'hay', 'cart', 'firewood', 'bench', 'stall', 'notice', 'signpost', 'signpost2', 'waterbarrel', 'bush', 'barrels', 'cratestack', 'sacks', 'toadstools', 'workbench', 'laundry', 'handcart', 'rack', 'pots', 'fishrack', 'scarecrow',
  'fern', 'reeds', 'wildflowers', 'berrybush', 'pumpkins', 'cabbages', 'beehive', 'tableset', 'coop', 'trough', 'planter', 'tallgrass', 'flowers', 'bucket', 'apples', 'stool', 'kindling', 'jug', 'crateS', 'sackS', 'barrelS', 'coalsack', 'fishbasket', 'hiderack', 'ladder', 'haystack', 'potioncrate', 'target', 'washtub', 'barrow', 'herbs', 'shroomB', 'shroomR']);

export async function loadTownAssets() {
  const warm = ([r, g, b]) => r > 215 && g > 135 && b < 125;
  const violet = ([r, g, b]) => b > 170 && r > 110 && g < 110;
  const teal = ([r, g, b]) => g > 170 && b > 150 && r < 150;
  const prep = async (url, glow) => { const img = await loadImg(url); if (!img) return null; const b = opaqueBounds(img); return { img, emi: glow ? emissiveFrom(img, glow) : null, ax: Math.round((b.x0 + b.x1 + 1) / 2), ay: b.y1, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 }; };
  const A = { built: [], ruin: [], cottage: [], tree: [], decor: {} }, jobs = [];
  const into = (obj, key, url, glow) => jobs.push(prep(url, glow).then((s) => { obj[key] = s; }));
  for (let i = 0; i < 4; i++) { into(A.built, i, `/town/b${i}.png`, (c) => warm(c) || violet(c) || teal(c)); into(A.ruin, i, `/town/r${i}.png`); into(A.cottage, i, `/town/k${i}.png`); into(A.tree, i, `/town/t${i}.png`); }
  into(A, 'portal', '/town/l0.png', violet); into(A, 'oak', '/town/l1.png'); into(A, 'dead', '/town/l2.png'); into(A, 'well', '/town/l3.png'); into(A, 'tent', '/town/s0.png', warm);
  const glowOf = (n) => (GLOW[n] ? (GLOW[n][3] === VIOLET ? violet : warm) : null);
  DECOR.forEach((n, i) => into(A.decor, n, `/town/d${i}.png`, glowOf(n)));
  PACK_A.forEach((n, i) => into(A.decor, n, `/town/a${i}.png`, glowOf(n)));
  PACK_C.forEach((n, i) => into(A.decor, n, `/town/c${i}.png`, glowOf(n)));
  for (const [i, n] of Object.entries(MINI)) into(A.decor, n, `/town/m${i}.png`, glowOf(n));
  await Promise.all(jobs);
  return A;
}

// ---- small procedural sprites -------------------------------------------------------------
const hexc = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const RW = ['#241214', '#43201e', '#632e26', '#834232', '#a25840'].map(hexc);
// a run of bridge railing: posts joined by a top beam
function railImg(wpx) {
  const im = new Img(wpx, 13);
  for (let x = 0; x < wpx; x++) { im.set(x, 4, RW[3]); im.set(x, 5, RW[2]); im.set(x, 6, RW[0]); }
  for (let px = 1; px < wpx - 2; px += Math.max(12, Math.floor((wpx - 5) / Math.max(1, Math.round((wpx - 5) / 15))))) for (let y = 0; y < 13; y++) { im.set(px, y, RW[y === 0 ? 4 : 1]); im.set(px + 1, y, RW[y === 0 ? 4 : y < 3 ? 3 : 2]); im.set(px + 2, y, RW[0]); }
  for (let y = 0; y < 13; y++) { im.set(wpx - 3, y, RW[y === 0 ? 4 : 1]); im.set(wpx - 2, y, RW[y === 0 ? 4 : 2]); im.set(wpx - 1, y, RW[0]); }
  return im;
}
// falling water: light streaks sliding down a sheet, with churned foam at the foot
function fallFrames(wpx, hpx, n = 4, seed = 1) {
  const out = [];
  for (let f = 0; f < n; f++) {
    const im = new Img(wpx, hpx + 9);
    for (let x = 3; x < wpx - 3; x++) {
      const h = hash2(x, seed, 91); if (h > 0.62) continue;
      const per = 9 + Math.floor(hash2(x, seed, 92) * 7), len = 2 + Math.floor(hash2(x, seed, 93) * 4), off = Math.floor(hash2(x, seed, 94) * per);
      for (let y = 2; y < hpx; y++) { const p = (y - Math.floor(f * per / n) + off + per * 8) % per; if (p < len) im.set(x, y, p === 0 ? [226, 244, 248] : h < 0.3 ? [159, 208, 228] : [87, 150, 184]); }
    }
    for (let y = hpx - 2; y < hpx + 9; y++) for (let x = 0; x < wpx; x++) {
      const dx = (x + 0.5 - wpx / 2) / (wpx / 2), dy = (y - hpx - 1) / 8, d = dx * dx + dy * dy;
      if (d < 1 && hash2(x + f * 37, y + f * 11, 95 + seed) < 0.55 - d * 0.4) im.set(x, y, hash2(x, y + f, 96) < 0.5 ? [226, 244, 248] : [159, 208, 228]);
    }
    out.push(im);
  }
  return out;
}
// a ripple ring opening on still water
function rippleFrames() {
  const out = [];
  for (let f = 0; f < 5; f++) { const im = new Img(15, 7), r = 1.5 + f * 1.4; if (f < 4) for (let a = 0; a < 40; a++) { const g = a / 40 * Math.PI * 2; if (f > 1 && (a % 5) < 2) continue; im.set(Math.round(7 + Math.cos(g) * r), Math.round(3 + Math.sin(g) * r * 0.45), f < 2 ? [159, 208, 228] : [87, 150, 184]); } out.push(im); }
  return out;
}
// chimney smoke: a few soft puffs climbing and thinning
function smokeFrames(n = 8) {
  const out = [];
  for (let f = 0; f < n; f++) {
    const im = new Img(18, 34);
    for (let p = 0; p < 4; p++) {
      const t = ((f / n) + p / 4) % 1, cy = 31 - t * 28, cx = 8 + Math.sin(t * 5 + p) * 3, r = 1.5 + t * 3.2;
      for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const d = Math.hypot(x, y); if (d <= r && hash2(Math.round(cx) + x, Math.round(cy) + y + f * 3, 97) > t * 0.85) im.set(Math.round(cx) + x, Math.round(cy) + y, d < r - 1.2 ? [112, 106, 118] : [78, 74, 88]); }
    }
    out.push(im);
  }
  return out;
}
// A critter that wanders. The tiny critter pack is drawn facing east (the engine mirrors for west).
// stand/step alternate for the walk, so legs actually move; `rest` (sit, peck) breaks up the idle.
function critter(stand, step, rest, rest2) {
  if (!stand) return null;
  const f = (s) => ({ img: s.img, emi: null, ax: s.ax, ay: s.ay });
  const a = f(stand), b = step ? f(step) : { ...a, ay: a.ay + 1 }, r = rest ? f(rest) : a, r2 = rest2 ? f(rest2) : r;
  const walk = [a, b], idle = rest ? [a, a, a, r, r2, r, a, a, r, r2, r, r2] : [a, a, a, a, b, a];
  return { rot: { south: a }, anims: { walk: { east: walk, south: walk, north: walk }, idle: { east: idle, south: idle, north: idle } }, ax: a.ax, ay: a.ay };
}

export function setupTownScene(R, map, A, profile) {
  const ground = bakeTownGround(map);
  const meshes = [], lights = [], anim = [], solid = [], interact = [], buildings = {}, breakables = [], water = [];
  meshes.push(R.sprite(ground, { x: 0, y: 0, ax: 0, ay: 0, layer: -1, sortY: 0 }));
  const light = (x, y, r, c, i, flicker = 0) => { const L = { x, y, r, c, i, base: i, flicker }; lights.push(L); return L; };
  const shadows = {};
  const D = A.decor;
  const put = (s, x, y, o = {}) => {
    if (!s) return null;
    let shm = null;
    if (!o.noShadow) {
      // contact shadow sits UNDER the footprint: its bottom edge only 1-2px past the base line,
      // nudged right because the light comes from the top-left
      const sw = Math.max(8, Math.min(120, Math.round(s.w * (o.shadowScale || 0.9)))), sh = o.thin ? 4 : Math.max(4, Math.min(o.shadowMax || 99, Math.round(sw / 3.2)));
      const key = sw * 100 + sh, img = shadows[key] || (shadows[key] = SP.shadowBlob(sw, sh));
      shm = R.sprite(img, { kind: 2, x: x + Math.round(sw * 0.06), y, ax: sw >> 1, ay: sh - 2 }); meshes.push(shm);
    }
    const m = R.sprite(s.img, { emi: s.emi, x, y, ax: s.ax, ay: s.ay, flip: !!o.flip, sortY: o.sortY, layer: o.layer || 0 });
    meshes.push(m); let col = null; if (o.collide) { col = [x, y - 2, o.collide]; solid.push(col); }
    if (o.brk) { const bk = makeBreakable(o.brk, s, x, y, m, shm, col, o.flip); if (bk) breakables.push(bk); }
    return m;
  };
  // place a named prop at tile coordinates (fractions allowed); glow, collision and breakability come from the tables above
  const dressed = [], dressedAll = [];
  const lampGlow = new Img(6, 7);
  for (let j = 0; j < 7; j++) for (let i = 0; i < 6; i++) { const e = i === 0 || i === 5 || j === 0 || j === 6; if (e && (i === 0 || i === 5) && (j === 0 || j === 6)) continue; lampGlow.set(i, j, e ? [255, 150, 60] : j < 3 ? [255, 206, 120] : [255, 240, 190], e ? 200 : 255); }
  const P = (name, tx, ty, o = {}) => {
    const s = D[name]; if (!s) return null; if (s.h > 20) dressed.push([tx, ty]); dressedAll.push([tx, ty]);
    const x = Math.round(tx * T), y = Math.round(ty * T), g = GLOW[name];
    const m = put(s, x, y, { collide: SOLID[name] || 0, brk: BREAK.has(name) ? name : null, noShadow: (o.flat && !STANDS.has(name)) || s.h < 9, shadowScale: SHSCALE[name] || 0.9, shadowMax: s.h < 34 ? 7 : 99, thin: name === 'fence' || name === 'fence2', ...o, ...(name === 'fence' || name === 'fence2' ? { noShadow: false } : null) });
    if (g && !o.dark) light(x + g[0] * (o.flip ? -1 : 1), y + g[1], g[2], g[3], g[4], g[5]);
    if (name === 'lamp' && !o.dark) {
      // the hanging lantern burns: a lit pane (emissive, so it blooms) and a small light on the housing and post
      const gx = x + (o.flip ? -6 : 6), gy = y - 36;
      meshes.push(R.sprite(lampGlow, { kind: 1, x: gx, y: gy, ax: 3, ay: 6, sortY: y + 0.5 }));
      light(gx, gy - 2, 46, WARM, 1.1, 0.08);
    }
    return m;
  };
  const restored = BUILDINGS.filter((b) => (profile.town[b.id] || 0) > 0).length, ruinRatio = 1 - restored / BUILDINGS.length;
  const smoke = smokeFrames();

  // ---- the four Kindred buildings (ruined or restored)
  for (const b of BUILDINGS) {
    const lvl = profile.town[b.id] || 0, s = lvl > 0 ? A.built[b.sprite] : A.ruin[b.sprite];
    const x = b.cx * T, y = b.by * T + 2;
    const m = put(s, x, y, { shadowScale: 0.8 });
    const L = light(x, y + 4, 136, WARM, lvl > 0 ? 1.25 : 0, 0.05);   // the lit doorway spills onto the yard
    buildings[b.id] = { b, mesh: m, x, y, L };
    interact.push({ kind: lvl > 0 ? 'door' : 'building', id: b.id, x, y: y + 10, r: 30, label: lvl > 0 ? 'Enter ' + b.name : `Ruined ${b.name.split(' ').slice(-1)[0]}` });
    if (lvl > 0 && b.id !== 'shrine') { const sm = R.sprite(smoke[0], { x: x + (b.id === 'forge' ? 34 : -30), y: y - 104, ax: 9, ay: 33, sortY: y - 1 }); meshes.push(sm); anim.push({ m: sm, frames: smoke, rate: 5, off: b.cx }); }
  }
  // abandoned cottages
  for (const c of COTTAGES) put(A.cottage[c.sprite], c.cx * T, c.by * T + 2, { shadowScale: 0.8, flip: c.flip });

  // ---- the Spire gate
  const gx = TOWN.gate[0] * T, gy = TOWN.gate[1] * T + 4;
  put(A.portal, gx, gy, { shadowScale: 0.7 });
  light(gx, gy - 40, 180, VIOLET, 1.4, 0.06);
  interact.push({ kind: 'portal', x: gx, y: gy + 6, r: 26, label: 'Descend into the Spire' });

  // ---- bridges: railings stand in front of and behind whoever crosses
  for (const [bx, by, bw] of map.bridgeRects || []) {
    const rail = railImg(bw * T);
    meshes.push(R.sprite(rail, { x: bx * T, y: by * T - 9, ax: 0, ay: 0, sortY: by * T + 3 }));
    meshes.push(R.sprite(rail, { x: bx * T, y: (by + 2) * T - 12, ax: 0, ay: 0, sortY: (by + 2) * T + 2 }));
    light((bx + bw / 2) * T, (by + 1) * T, 70, [0.4, 0.6, 0.9], 0.35);
  }
  // ---- water: falls, ripples, and the list of water tiles the game sparkles
  const mAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h ? MAT.FOREST : map.mat[ty * map.w + tx]);
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    const m = mAt(tx, ty);
    if (m === MAT.WATER) { if (hash2(tx, ty, 5) < 0.5) water.push([tx, ty]); }
    else if (m === MAT.FALL && mAt(tx - 1, ty) !== MAT.FALL && mAt(tx, ty - 1) !== MAT.FALL) {
      let wv = 0, hv = 0; while (mAt(tx + wv, ty) === MAT.FALL) wv++; while (mAt(tx, ty + hv) === MAT.FALL) hv++;
      const fr = fallFrames(wv * T, hv * T, 4, tx + ty);
      const fm = R.sprite(fr[0], { x: tx * T, y: ty * T, ax: 0, ay: 0, layer: -1, sortY: ty * T + 1 }); meshes.push(fm); anim.push({ m: fm, frames: fr, rate: 9, off: tx });
      light((tx + wv / 2) * T, (ty + hv) * T + 4, 76, [0.45, 0.7, 1.0], 0.55);
    }
  }
  const rip = rippleFrames();
  for (const [tx, ty] of water) if (hash2(tx, ty, 6) < 0.16 && mAt(tx, ty + 1) === MAT.WATER && mAt(tx, ty - 1) === MAT.WATER && mAt(tx - 1, ty) === MAT.WATER && mAt(tx + 1, ty) === MAT.WATER) {
    const rm = R.sprite(rip[0], { x: tx * T + 8, y: ty * T + 8, ax: 7, ay: 3, layer: -1, sortY: ty * T + 2 }); meshes.push(rm); anim.push({ m: rm, frames: rip, rate: 2.2 + hash2(tx, ty, 7), off: hash2(tx, ty, 8) * 5 });
  }

  // =========================================================== the Spire terrace (north, highest)
  P('slantern', 47.5, 10.6); P('slantern', 56.5, 10.6); P('slantern', 45.5, 21.4); P('slantern', 58.5, 21.4);
  P('totem', 49.2, 13.6); P('totem', 54.8, 13.6);
  P('rubble', 46.5, 9.2, { flat: true }); P('planks', 58, 9.4, { flat: true }); P('rubble', 57.5, 12, { flat: true }); P('notice', 45.4, 17.5); P('bench', 59, 17.6, { flip: true });
  P('boulders', 43.2, 9.6); P('candles', 51.2, 10.4, { flat: true }); P('candles', 53, 10.6, { flat: true });
  // memorial garden west of the gate
  P('grave', 38.4, 9.8); P('grave', 40.4, 10.2, { flip: true }); P('grave', 36.6, 10.4); P('wildflowers', 39.4, 11.6); P('candles', 37.6, 11.4, { flat: true }); P('slantern', 41.6, 12.2); P('wildflowers', 35.6, 12.4, { flip: true });
  // the tarn
  P('reeds', 9.6, 16.4); P('reeds', 20.6, 16.2, { flip: true }); P('reeds', 8.4, 11.6); P('reeds', 22.2, 11); P('boat', 18.4, 17); P('fishing', 21.4, 16.4, { flat: true }); P('fishrack', 24.4, 12.6);
  P('lily', 12.4, 12.4, { flat: true, layer: -1, sortY: 12.4 * T }); P('lily', 16.6, 14, { flat: true, layer: -1, sortY: 14 * T, flip: true }); P('lily', 17.8, 11.4, { flat: true, layer: -1, sortY: 11.4 * T });
  P('frog', 11, 16.2, { flat: true }); P('log', 28.6, 10.4); P('fern', 30.4, 11.2); P('toadstools', 27.2, 11.6); P('stump', 30, 18);
  P('beehive', 22.6, 18.2); P('beehive', 24.2, 18.6); P('wildflowers', 20.6, 18.4); P('slantern', 24.6, 20.4); P('boulders', 13, 18);
  // the Hall of Memories grove
  P('totem', 81.6, 16.8); P('totem', 90.4, 16.8); P('slantern', 83.4, 18.8); P('slantern', 88.6, 18.8); P('wildflowers', 80, 18.6); P('wildflowers', 92.4, 18.4, { flip: true }); P('grave', 94.4, 12.4);
  P('candles', 84.6, 16.4, { flat: true }); P('candles', 87.6, 16.4, { flat: true }); P('fern', 78.6, 12.6); P('boulders', 76.2, 18.8); P('log', 95, 20.6, { flip: true }); P('lamp', 66, 16.4); P('lamp', 74.2, 12.6);
  P('reeds', 66.6, 9.4); P('reeds', 72.6, 18.6, { flip: true });

  // =========================================================== the market terrace (middle)
  put(A.well, TOWN.well[0] * T, TOWN.well[1] * T + 6, { collide: 12 });
  // West side: a row of stalls under one lantern. East side: the fire circle, with the traders' carts and
  // stores pushed up against it. Nothing is mirrored across the well.
  P('stall', 44.6, 30.4); P('stall', 48.2, 29.6, { flip: true }); P('apples', 46.4, 31.2, { flat: true }); P('crateS', 42.6, 31); P('sackS', 49.8, 30.6); P('fishbasket', 47.4, 31.6, { flat: true });
  P('slantern', 42.4, 28.6); P('slantern', 56.8, 27.2); P('slantern', 60.4, 36.6); P('signpost2', 46, 27.6);
  P('tableset', 45.2, 35.8); P('barrels', 42.4, 34.2); P('jug', 47.4, 36.6, { flat: true }); P('lamp', 48.8, 37.6);
  P('handcart', 60.4, 30.2); P('cratestack', 61.4, 33.2); P('pots', 57.6, 37.4); P('sacks', 57, 30.2); P('bucket', 54.4, 30.4, { flat: true });
  P('bench', 55.4, 32.2); P('bench', 63, 36.4);
  const fireX = 57.2, fireY = 34.6;
  P('campfire', fireX, fireY, { noShadow: true });
  const flames = SP.flameFrames(6, 9, 13, true); const fm0 = R.sprite(flames[0], { kind: 1, x: Math.round(fireX * T), y: Math.round(fireY * T) - 6, ax: 4, ay: 12, sortY: Math.round(fireY * T) + 1 }); meshes.push(fm0); anim.push({ m: fm0, frames: flames, rate: 10, off: 3 });
  P('stool', 54.8, 35.2); P('stool', 59, 36.6); P('kindling', 55.6, 36.4, { flat: true });
  // forge yard
  P('anvil', 24.6, 34.4); P('grindstone', 15.4, 34.8); P('firewood', 25.6, 32); P('coal', 14.4, 33.2, { flat: true }); P('rack', 27.6, 34); P('waterbarrel', 14.8, 32.6); P('barrels', 12.6, 35.2);
  P('lamp', 16.8, 36.6); P('lamp', 23.6, 36.6); P('coalsack', 24, 32.6); P('wheel', 13.2, 31.4, { flat: true }); P('stump', 27.6, 30.6);
  // lane between forge and market
  P('laundry', 31.6, 31.4); P('trough', 39.4, 31); P('barrelS', 32.6, 30.2); P('ladder', 39.8, 29.6); P('planter', 33.4, 36.6); P('cart', 40.4, 36.6); P('lamp', 30.4, 33.6); P('lamp', 37.4, 36);
  P('toadstools', 29, 26.6); P('fern', 31.4, 25); P('log', 12.8, 27.4); P('berrybush', 34.6, 25.4);
  // apothecary yard
  P('planter', 81.4, 35.4); P('planter', 90.8, 35.2, { flip: true }); P('herbs', 82.2, 33.4); P('potioncrate', 89.8, 36); P('toadstools', 92.4, 38); P('toadstools', 79.2, 38.6, { flip: true }); P('berrybush', 94.4, 33);
  P('slantern', 83, 37.8); P('slantern', 89, 37.8); P('beehive', 79.6, 31); P('wildflowers', 77.6, 30.4); P('jug', 88.4, 34.2, { flat: true }); P('bucket', 83.6, 34.4, { flat: true }); P('fern', 95, 28);
  P('lamp', 65.6, 34.8); P('lamp', 72.6, 31.4); P('reeds', 66, 28.4); P('reeds', 71.6, 37.4, { flip: true }); P('boulders', 64.4, 38.6); P('hiderack', 75.8, 36); P('fishrack', 62.6, 26.4);
  P('laundry', 90.4, 42.2); P('washtub', 99, 42.6); P('barrelS', 93.2, 41.6);

  // =========================================================== the low ground (south)
  // tavern yard
  P('tableset', 27.6, 61); P('barrels', 16.6, 58.8); P('cratestack', 27, 57); P('hay', 30.4, 56.4); P('lamp', 19, 60.8); P('lamp', 25.2, 60.8); P('bench', 31.8, 60); P('kettle', 15.6, 60.6); P('stool', 14.2, 60); P('jug', 28.4, 58.4, { flat: true });
  P('laundry', 13.4, 52.4); P('washtub', 15.4, 53.4); P('planks', 7.6, 57.6, { flat: true }); P('rubble', 13.6, 57, { flat: true });
  // duck pond and the hen run
  P('reeds', 5.6, 65); P('reeds', 15.8, 64, { flip: true }); P('reeds', 8, 60.6); P('lily', 9, 63, { flat: true, layer: -1, sortY: 63 * T }); P('lily', 12.4, 64.2, { flat: true, layer: -1, sortY: 64.2 * T, flip: true }); P('frog', 14.6, 65.8, { flat: true });
  P('coop', 19.4, 65.6); P('trough', 23.4, 66.4); P('haystack', 17, 67.4); P('bucket', 21.6, 67, { flat: true });
  for (const fx of [16.6, 20.1, 23.6]) P('fence', fx, 63.2, { noShadow: true });
  // farm plots
  for (let i = 0; i < 4; i++) { P(i % 2 ? 'cabbages' : 'garden', 39.6 + i * 2.1, 63.6, { flat: true }); P(i % 2 ? 'garden' : 'cabbages', 39.6 + i * 2.1, 65.6, { flat: true }); }
  for (let i = 0; i < 3; i++) { P('pumpkins', 58.4 + i * 2.6, 62.8, { flat: true }); P('garden', 58.4 + i * 2.6, 64.8, { flat: true }); }
  for (let i = 0; i < 3; i++) P(i === 1 ? 'cabbages' : 'garden', 41 + i * 2.2, 52.4, { flat: true });
  for (let i = 0; i < 4; i++) { P('fence', 38.6 + i * 3.4, 61.6, { noShadow: true }); P('fence', 57.6 + i * 3.4, 60.6, { noShadow: true }); }
  for (let i = 0; i < 3; i++) P('fence', 40.6 + i * 3.4, 49.6, { noShadow: true });
  P('scarecrow', 48.6, 64.6); P('haystack', 36.6, 64); P('hay', 66.4, 63.4); P('barrow', 49.4, 61.2); P('pitchfork', 56.2, 62.8, { flat: true }); P('sacks', 47.6, 51.6); P('beehive', 37.4, 51.2); P('stump', 35.6, 55.4);
  P('lamp', 50.4, 58); P('lamp', 54, 66.6); P('signpost', 54.2, 62.4); P('lamp', 44.4, 56.6); P('lamp', 62, 57.6); P('toadstools', 57, 47); P('fern', 47.6, 46.6); P('log', 43, 46.4);
  // the riverside camp
  put(A.tent, 92 * T, Math.round(52.8 * T), { shadowScale: 0.8, collide: 22 }); light(92 * T + 12, 53 * T, 104, WARM, 1.1, 0.06);
  P('cauldron', 96.4, 56.2); P('workbench', 86.6, 53.4); P('firepit', 91.6, 56.4, { noShadow: true }); P('stool', 89.6, 56.4); P('stool', 93.6, 57); P('sacks', 97.2, 53.2); P('cratestack', 85.8, 56.6);
  P('barrels', 98, 58); P('stump', 84.4, 51.2); P('rack', 88.6, 51.4); P('kindling', 94.4, 58, { flat: true }); P('oillamp', 87.8, 55.4, { flat: true }); P('mallet', 85.2, 54.6, { flat: true }); P('rope', 96, 58.6, { flat: true });
  P('slantern', 84, 58.6); P('laundry', 97, 49.6); P('log', 89, 59.6);
  // along the stream
  P('fishrack', 76.6, 61.4); P('fishing', 75.4, 59.6, { flat: true }); P('boat', 77.6, 64.6, { flip: true }); P('reeds', 66.2, 50.6); P('reeds', 73, 52.4, { flip: true }); P('reeds', 69.4, 62.6); P('reeds', 76.4, 66.4, { flip: true });
  P('boulders', 64.2, 47.4); P('lamp', 66, 59.4); P('lamp', 74.6, 55); P('fishbasket', 78.4, 60.6, { flat: true }); P('toadstools', 80.4, 48.6);

  // stepping stones: the ford, and worn slabs leading off the paths
  for (const [fx, fy] of map.fordStones || []) P('slab', fx, fy, { flat: true, layer: -1, sortY: fy * T });
  for (const [sx, sy] of [[69.6, 63.2], [74.4, 63.4], [39.6, 33.2], [38.2, 32.4], [36.8, 31.8], [62.6, 54.2], [61.4, 53.4], [32.6, 14.2], [31.4, 13.4], [12.4, 58.4], [11.2, 57.6], [95.4, 43.4], [96.6, 42.6], [49.4, 23.4], [48, 22.8]]) P(hash2(Math.round(sx * 4), Math.round(sy * 4), 3) < 0.5 ? 'slab' : 'slab2', sx, sy, { flat: true, layer: -1, sortY: sy * T });
  // training yard below the forge
  P('target', 15.4, 40.2); P('target', 18.6, 40.6); P('rack', 22.4, 40.8); P('haystack', 13.4, 41.6); P('stump', 25.4, 41.4); P('planks', 20.4, 42.2, { flat: true }); P('lamp', 12.2, 39.8); P('barrelS', 24, 39.8);
  for (const fx of [13.6, 17, 20.4, 23.8]) P('fence', fx, 43.4, { noShadow: true });
  // woodcutter's corner on the market terrace, a mushroom ring on the low ground, a fishing spot below the camp
  P('stump', 8.4, 27.2); P('firewood', 10.6, 26.6); P('kindling', 9.6, 28.4, { flat: true }); P('log', 7.6, 33.6, { flip: true }); P('fern', 12.4, 25.2); P('mallet', 11.6, 28.2, { flat: true });
  for (let a = 0; a < 7; a++) P(a % 3 ? 'shroomR' : 'shroomB', 83.6 + Math.cos(a * 0.9) * 2.2, 63.4 + Math.sin(a * 0.9) * 1.3, { flat: true }); P('toadstools', 83.6, 62.6);
  P('stool', 88.4, 64.2); P('fishing', 89.6, 64.6, { flat: true }); P('bucket', 87.2, 64.8, { flat: true }); P('lamp', 91.4, 63.6); P('pumpkins', 94.4, 62.4); P('berrybush', 96.6, 66);
  P('hay', 33.6, 54.4); P('barrow', 36.4, 57.6); P('cratestack', 32.6, 57.8); P('wildflowers', 35.6, 60.8); P('berrybush', 6.6, 46.2); P('boulders', 14.6, 49.6); P('log', 20.4, 50.4); P('fern', 24.6, 49.2); P('toadstools', 11.6, 44.6);
  P('wildflowers', 28.4, 13.6); P('boulders', 37.4, 16.8); P('fern', 40.6, 15.4); P('stump', 64.4, 18.6); P('berrybush', 62.6, 21.6); P('toadstools', 76.6, 9.6); P('wildflowers', 96.4, 22);
  P('planter', 45.6, 41.2); P('barrels', 58.6, 41); P('sacks', 42.6, 40.6); P('berrybush', 74.4, 43.4); P('boulders', 82.4, 27.6); P('wildflowers', 72.6, 26.4); P('fern', 96.2, 30.6);
  // a little orchard under the market wall, and the apothecary's herb beds
  P('apples', 55.4, 50.4, { flat: true }); P('apples', 60.6, 49.6, { flat: true }); P('ladder', 57.6, 49.2); P('crateS', 62.4, 50); P('cart', 64.2, 49.2, { flip: true }); P('haystack', 49.6, 48.6); P('wildflowers', 58.6, 47.2);
  P('planter', 88.4, 27.4); P('planter', 92.6, 27.2, { flip: true }); P('herbs', 90.4, 26.4); P('wildflowers', 86.4, 28.4); P('beehive', 95.4, 26.2); P('lamp', 93.6, 29.4); P('fern', 84.4, 26.2); P('jug', 91.2, 28.2, { flat: true });
  // fireflies: tiny blinking lights over reeds and long grass
  const ff = [[1, 0], [1, 1], [0, 0], [0, 0], [0, 0], [1, 0]].map(([on, big]) => { const im = new Img(3, 3); if (on) { im.set(1, 1, [226, 244, 150]); if (big) { im.set(0, 1, [150, 190, 90]); im.set(2, 1, [150, 190, 90]); im.set(1, 0, [150, 190, 90]); im.set(1, 2, [150, 190, 90]); } } return im; });
  for (let i = 0; i < 90; i++) {
    const tx = 5 + hash2(i, 0, 81) * (map.w - 10), ty = 7 + hash2(i, 1, 82) * (map.h - 12), m = mAt(Math.floor(tx), Math.floor(ty));
    if (m !== MAT.GRASS && m !== MAT.WATER) continue;
    const fm2 = R.sprite(ff[0], { kind: 1, x: Math.round(tx * T), y: Math.round(ty * T) - 8 - Math.floor(hash2(i, 2, 83) * 16), ax: 1, ay: 1, sortY: ty * T + 30 }); meshes.push(fm2); anim.push({ m: fm2, frames: ff, rate: 0.9 + hash2(i, 3, 84) * 1.3, off: hash2(i, 4, 85) * 6 });
  }

  // ---- fences along the lips of the terraces (on the upper side), leaving stairs and the stream clear
  const lipFence = (x0, x1, edge) => { for (let x = x0; x <= x1; x += 3.4) { const e = edge[Math.floor(x)], e2 = edge[Math.min(map.w - 1, Math.floor(x + 2))]; if (e === e2) P('fence', x + 1.2, e - 0.1, { noShadow: true }); } };
  lipFence(43, 48, map.edgeA); lipFence(54.6, 60, map.edgeA); lipFence(29, 39, map.edgeA); lipFence(78, 88, map.edgeA);
  lipFence(37, 49, map.edgeB); lipFence(55, 60, map.edgeB); lipFence(8, 26, map.edgeB); lipFence(82, 90, map.edgeB);

  // ---- trees: big crowns at the foot of the plateau, a few landmark trees inside town; dead ones while the town is ruined
  const occupied = (tx, ty) => { for (const b of BUILDINGS) if (Math.abs(tx - b.cx) < 6 && ty > b.by - 7 && ty < b.by + 3) return true; for (const c of COTTAGES) if (Math.abs(tx - c.cx) < 5 && ty > b0(c) && ty < c.by + 3) return true; if (dressed.some(([px, py]) => Math.abs(px - tx) < 3.2 && py > ty - 6.5 && py < ty + 2)) return true; return Math.abs(tx - TOWN.gate[0]) < 7 && ty < 12; };
  const b0 = (c) => c.by - 6;
  const tree = (tx, ty, kind, salt = 1, force = false) => {
    if (!force && occupied(tx, ty)) return;
    const dead = hash2(Math.round(tx * 3), Math.round(ty * 3), salt) < ruinRatio * 0.45;
    const s = dead ? A.dead : kind === 'oak' ? A.oak : A.tree[kind];
    put(s, Math.round(tx * T), Math.round(ty * T), { collide: kind === 1 ? 6 : 9, shadowScale: kind === 1 ? 0.45 : 0.55, flip: hash2(Math.round(tx), Math.round(ty), salt + 1) < 0.5 });
  };
  const free = (tx, ty) => { for (let j = -1; j <= 0; j++) for (let i = -1; i <= 1; i++) { const m = mAt(Math.floor(tx) + i, Math.floor(ty) + j); if (m !== MAT.GRASS || map.cells[(Math.floor(ty) + j) * map.w + Math.floor(tx) + i]) return false; } return !occupied(tx, ty); };
  // the tree line under the northern cliff and inside the side and south rims
  for (let tx = 6; tx < map.w - 6; tx += 4 + Math.floor(hash2(tx, 0, 1) * 4)) {
    let ty = 0; while (ty < map.h && (mAt(tx, ty) === MAT.FOREST || mAt(tx, ty) === MAT.CLIFF)) ty++;
    if (free(tx + 0.5, ty + 1.6)) tree(tx + 0.5, ty + 1.6, [1, 0, 1, 'oak', 3][Math.floor(hash2(tx, 1, 2) * 5)], 3);
    let by = map.h - 1; while (by > 0 && mAt(tx, by) === MAT.FOREST) by--;
    if (free(tx + 0.5, by - 0.2) && hash2(tx, 2, 4) < 0.75) tree(tx + 0.5, by - 0.2, [1, 0, 'oak', 1][Math.floor(hash2(tx, 3, 5) * 4)], 5);
  }
  for (let ty = 9; ty < map.h - 6; ty += 4 + Math.floor(hash2(0, ty, 6) * 3)) {
    let lx = 0; while (lx < map.w && mAt(lx, ty) === MAT.FOREST) lx++;
    if (free(lx + 1.6, ty)) tree(lx + 1.6, ty, [1, 'oak', 0, 1][Math.floor(hash2(1, ty, 7) * 4)], 7);
    let rx = map.w - 1; while (rx > 0 && mAt(rx, ty) === MAT.FOREST) rx--;
    if (free(rx - 0.6, ty)) tree(rx - 0.6, ty, [1, 0, 'oak', 3][Math.floor(hash2(2, ty, 8) * 4)], 8);
  }
  // landmark trees
  for (const [tx, ty, k] of [[23.6, 10.2, 2], [7.6, 17, 2], [42.4, 12.6, 3], [61.6, 12.4, 'oak'], [78.6, 9.6, 1], [95.6, 17.6, 3], [33.4, 17.4, 0], [10.4, 22.8, 'oak'],
    [41.4, 26.4, 'oak'], [63.4, 31, 2], [10.6, 30.4, 1], [12, 41.4, 0], [34.4, 41.4, 3], [44.4, 40.6, 'oak'], [60.4, 40.8, 0], [77.4, 28.6, 3], [97.6, 34.4, 1], [80.6, 42.6, 'oak'], [8, 37, 3], [74, 40.6, 2],
    [34, 50.6, 'oak'], [8.4, 50, 1], [56.4, 49.6, 3], [61.4, 48.8, 3], [31.6, 66.4, 0], [56.4, 54.6, 3], [70.6, 49.4, 2], [80.6, 62.4, 'oak'], [98.4, 64, 1], [83, 66.6, 3], [27.6, 51, 3], [63, 66.2, 2], [47.4, 58.6, 'oak']]) tree(tx, ty, k, 9);
  dressed.length = 0;

  const nDressed = dressedAll.length, keepClear = (tx, ty) => { for (let q = 0; q < nDressed; q++) if (Math.abs(dressedAll[q][0] - tx - 0.5) < 2.4 && Math.abs(dressedAll[q][1] - ty - 0.5) < 2) return true; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = mAt(tx + a, ty + b); if (m === MAT.SOIL || m === MAT.STAIR || m === MAT.BRIDGE) return true; } return false; };
  // ---- scatter: ferns, tufts, flowers, mushrooms and stones over open grass, thicker near walls and water
  for (let i = 0; i < 520; i++) {
    const tx = 4 + Math.floor(hash2(i, 0, 31) * (map.w - 8)), ty = 6 + Math.floor(hash2(i, 1, 32) * (map.h - 10));
    if (mAt(tx, ty) !== MAT.GRASS || map.cells[ty * map.w + tx] || occupied(tx, ty) || keepClear(tx, ty)) continue;
    const nearWall = mAt(tx, ty - 1) === MAT.FACE || mAt(tx, ty - 2) === MAT.FACE || mAt(tx, ty - 1) === MAT.CLIFF, nearWater = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0]].some(([a, b]) => mAt(tx + a, ty + b) === MAT.WATER);
    const r = hash2(i, 2, 33);
    const k = nearWater ? (r < 0.5 ? 'reeds' : r < 0.75 ? 'tallgrass' : 'tuft') : nearWall ? (r < 0.4 ? 'fern' : r < 0.6 ? 'tallgrass' : r < 0.8 ? 'bush' : 'shroomB')
      : ['tuft', 'tuft', 'tuft', 'daisy', 'violets', 'pebbles', 'fern', 'tallgrass', 'bush', 'flowers', 'shroomB', 'shroomR', 'rock', 'tuft', 'daisy', 'pebbles'][Math.floor(r * 16)];
    if (hash2(i, 3, 34) > (nearWall || nearWater ? 0.8 : 0.5)) continue;
    P(k, tx + 0.2 + hash2(i, 4, 35) * 0.6, ty + 0.3 + hash2(i, 5, 36) * 0.6, { flip: hash2(i, 6, 37) < 0.5, flat: !['bush', 'rock', 'fern', 'reeds', 'tallgrass'].includes(k) });
  }

  // ---- who stands where. Keepers work their yards; Rootlings take up posts as the town fills.
  const B = (x0, x1, y0, y1) => [x0 * T, x1 * T, y0 * T, y1 * T];
  const spots = {
    smith: [23 * T, 35 * T + 4], apoth: [84 * T, 36 * T + 2],
    rootlings: [
      { x: 44.6 * T, y: 31.8 * T },                               // minding the west stall
      { x: 52 * T, y: 35.4 * T, b: B(50, 53.6, 34, 36.6) },      // by the plaza fire
      { x: 44 * T, y: 67 * T, b: B(38, 48, 66.6, 67.6) },         // tending the plots
      { x: 90 * T, y: 58 * T, b: B(86, 96, 57.4, 59) },           // at the camp
      { x: 48.4 * T, y: 31.2 * T },                               // the second stall
      { x: 50 * T, y: 16 * T, b: B(46, 58, 14, 20) },             // staring up at the Spire
      { x: 26 * T, y: 62.4 * T, b: B(24, 31, 61.8, 63) },         // outside the Hearth
      { x: 76 * T, y: 58.4 * T, b: B(75, 80, 58, 59) },           // fishing the stream
      { x: 34 * T, y: 34.6 * T, b: B(29.2, 40.6, 34, 35.2) },         // on the forge road
      { x: 18 * T, y: 18.3 * T, b: B(15.5, 19.5, 18, 18.6) },         // by the tarn
      { x: 84 * T, y: 20 * T, b: B(80, 92, 19.4, 20.6) },         // at the Hall
      { x: 52 * T, y: 50 * T, b: B(50, 54, 46, 53) },             // the farm lane
    ],
  };
  const hen = critter(D.hen, D.henWalk, D.henPeck, D.hen), brown = critter(D.henBrown, D.henBrownWalk, D.henBrownPeck, D.henBrown), chick = critter(D.chick, D.chickWalk), duck = critter(D.duck, D.duckWalk), cat = critter(D.catWalk, D.catWalk2, D.cat), rabbit = critter(D.rabbit, D.rabbitHop), crow = critter(D.crow, null, D.crowPeck, D.crow);
  const critters = [
    { ch: hen, x: 18 * T, y: 68.4 * T, b: B(14, 24, 67.8, 68.8) }, { ch: brown, x: 21 * T, y: 68 * T, b: B(14, 24, 67.8, 68.8) }, { ch: chick, x: 19.6 * T, y: 68.6 * T, b: B(15, 23, 68, 68.8) }, { ch: hen, x: 44 * T, y: 60 * T, b: B(38, 50, 59.6, 60.6) },
    { ch: brown, x: 60 * T, y: 59 * T, b: B(56, 64, 58.6, 59.4) }, { ch: duck, x: 9 * T, y: 62.6 * T, b: B(7.4, 13.6, 62, 64) }, { ch: duck, x: 11.6 * T, y: 63.4 * T, b: B(7.4, 13.6, 62, 64) }, { ch: duck, x: 14 * T, y: 12.4 * T, b: B(11, 19, 11.4, 14) },
    { ch: cat, x: 50 * T, y: 33.6 * T, b: B(48.5, 53.5, 33, 34.6) }, { ch: rabbit, x: 39 * T, y: 45.8 * T, b: B(38, 41.5, 45.4, 46.2) }, { ch: rabbit, x: 78 * T, y: 27 * T, b: B(76.5, 80.5, 26.2, 27.6) }, { ch: crow, x: 49 * T, y: 19 * T, b: B(47, 51, 18, 20.6) },
    { ch: hen, x: 93 * T, y: 59.6 * T, b: B(90.5, 97, 59.4, 60.4) }, { ch: chick, x: 43 * T, y: 60.4 * T, b: B(38, 50, 59.6, 60.6) },
  ];
  return { map, anim, lights, meshes, solid, interact, buildings, assets: A, camX: 0, camY: 0, hud: drawHud, town: true, restored, breakables, water, spots, critters };
}
