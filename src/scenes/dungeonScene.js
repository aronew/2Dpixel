// Builds a playable floor of the Vat Depths: bakes the lab terrain for a generated map and dresses
// every room by what it IS (vat hall, laboratory, Choir chapel, store room, pump room, the quiet
// room with the memory shard). Furniture hugs the walls and corners so the middle stays open for
// fighting. Also places the floor's story objects: the vat the hero woke in, the captives' vats and
// cages, the memory pedestal and the Alchemist's journal notes.
import { makeBreakable } from '../game/breakables.js';
import { bakeGround, bakeWalls, T, WALL_H, FLOOR, WALL, cellAt, labWallFeature, labFeat, LAB_FACE_H } from '../art/terrain.js';
import * as SP from '../art/sprites.js';
import { Img } from '../art/img.js';
import { mulberry32, fbm, bayer } from '../art/rng.js';
import { drawHud } from '../render/hud.js';
import { faceCells } from '../world/dungeon.js';

// ---- small procedural sprites that belong to this biome
function wallLantern(tone = 0) {
  if (wallLantern[tone]) return wallLantern[tone];
  const rows = ['..ooo..', '.oMMMo.', '.oGgGo.', 'oGgLgGo', 'oGLLLGo', 'oGgLgGo', '.oGgGo.', '.oMMMo.', '..omo..', '...o...'];
  const G = [[[60, 150, 80], [110, 210, 110], [210, 255, 190]], [[170, 96, 40], [236, 160, 70], [255, 232, 170]], [[104, 60, 170], [170, 116, 232], [236, 214, 255]]][tone];
  const pal = { o: [14, 12, 20], M: [78, 86, 104], m: [52, 58, 74], G: G[0], g: G[1], L: G[2] };
  const img = new Img(7, rows.length), emi = new Img(7, rows.length);
  rows.forEach((r, y) => [...r].forEach((k, x) => { if (pal[k]) { img.set(x, y, pal[k]); if (k === 'G' || k === 'g' || k === 'L') emi.set(x, y, pal[k], 230); } }));
  return (wallLantern[tone] = { img, emi, ax: 3, ay: rows.length });
}
// the fluid running out of the hero's burst vat: a rivulet winding down the floor into a pool, with
// glints travelling along it (four frames)
function leakFrames(seed, len = 78) {
  const w = 60, h = len + 16, pts = []; let x = w / 2;
  for (let y = 0; y < len; y++) { x += Math.sin(y / 9 + seed) * 0.55 + (fbm(y / 13, seed * 0.37, seed + 1, 2) - 0.5) * 1.6; x = Math.max(8, Math.min(w - 16, x)); pts.push([x, y]); }
  const ex = pts[len - 1][0] + 2, ey = len + 5;
  return [0, 1, 2, 3].map((f) => {
    const img = new Img(w, h), emi = new Img(w, h);
    const px = (X, Y, c, e) => { X = Math.round(X); Y = Math.round(Y); img.set(X, Y, c); emi.set(X, Y, c, e); };
    for (let j = -8; j <= 8; j++) for (let i = -17; i <= 17; i++) { const d = (i * i) / 289 + (j * j) / 64 + (fbm((ex + i) / 5, (ey + j) / 4, seed + 4, 2) - 0.5) * 0.5; if (d > 1) continue; const rip = Math.abs(d - ((f * 0.22 + 0.15) % 1)) < 0.07; px(ex + i, ey + j, d > 0.78 ? [18, 80, 84] : rip ? [120, 226, 210] : [30, 128, 124], d > 0.78 ? 30 : rip ? 150 : 64); }
    pts.forEach(([cx, y], i) => { const wd = 2.2 + (i / len) * 1.8 + Math.sin(i / 7 + seed) * 0.9; for (let dx = -Math.ceil(wd) - 1; dx <= Math.ceil(wd) + 1; dx++) { const a = Math.abs(dx); if (a > wd + 1) continue; const gl = (((i - f * 6) % 24) + 24) % 24 < 3 && a < wd * 0.6; px(cx + dx, y, a > wd ? [18, 80, 84] : gl ? [170, 244, 232] : (dx < 0 && a > wd - 1.2) ? [54, 170, 158] : [30, 128, 124], a > wd ? 16 : gl ? 170 : 40); } });
    return { img, emi };
  });
}
// loose sheets of paper dropped around a desk
function papers(seed) {
  const img = new Img(22, 12), rnd = mulberry32(seed + 77);
  for (let k = 0; k < 3 + ((rnd() * 3) | 0); k++) { const x = (rnd() * 16) | 0, y = (rnd() * 8) | 0, tall = rnd() < 0.5; for (let j = 0; j < (tall ? 4 : 3); j++) for (let i = 0; i < (tall ? 3 : 5); i++) img.set(x + i, y + j, j === (tall ? 3 : 2) ? [150, 140, 120] : (j === 1 && i > 0 && i < (tall ? 2 : 4)) ? [120, 110, 100] : [222, 212, 186]); }
  return img;
}
// the tell on a hollow stretch of wall: hairline cracks, a loosened brick or two, dust at the foot
function crackOverlay(seed) {
  const img = new Img(32, 44), rnd = mulberry32(seed * 31 + 9), D = [10, 10, 18], H = [150, 164, 176];
  let x = 13 + rnd() * 6, y = 4;
  const walk = (x0, y0, len, drift) => { let cx = x0, cy = y0; for (let i = 0; i < len && cy < 40; i++) { img.set(Math.round(cx), Math.round(cy), D); if (len > 30 && i > 3 && i < 30 && i % 3) img.set(Math.round(cx) - 1, Math.round(cy), D); /* the main crack gapes a little */ if (rnd() < 0.3) img.set(Math.round(cx) + 1, Math.round(cy), H); cy += 1; cx += drift + (rnd() - 0.5) * 1.8; cx = Math.max(2, Math.min(29, cx)); if (i > 4 && rnd() < 0.09) walk(cx, cy, len * 0.4, rnd() < 0.5 ? -0.9 : 0.9); } };
  walk(x, y, 36, 0.1); walk(6 + rnd() * 4, 12, 16, 0.5); walk(24 + rnd() * 4, 9, 20, -0.4);
  for (const [bx, by] of [[4 + ((rnd() * 5) | 0), 15], [19 + ((rnd() * 5) | 0), 20]]) for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) img.set(bx + i, by + j, j === 3 || i === 7 ? D : j === 0 ? [122, 138, 156] : [88, 104, 126]);
  for (let i = 0; i < 16; i++) img.set(3 + ((rnd() * 26) | 0), 39 + ((rnd() * 3) | 0), i % 3 ? [96, 100, 112] : [134, 150, 164]);
  return img;
}
// spilled vat fluid: a ragged teal pool with a bright rim and a few glass glints
function spill(seed, w, h) {
  const img = new Img(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / (w / 2), ny = (y + 0.5 - h / 2) / (h / 2), d = nx * nx + ny * ny + (fbm(x / 5, y / 4, seed, 2) - 0.5) * 0.7;
    if (d > 0.95) continue;
    const rim = d > 0.72, hi = fbm(x / 7, y / 3, seed + 3, 2) > 0.62;
    img.set(x, y, rim ? [22, 96, 98] : hi ? [70, 196, 176] : [30, 128, 124], rim ? 200 : 235);
    if (bayer(x, y) < 0.07 && !rim) img.set(x, y, [200, 250, 240]);
  }
  return img;
}
// the Anima Shard: a faceted violet crystal, three frames of shimmer
function shardFrames() {
  const rows = ['....o....', '...oHo...', '..oHVvo..', '..oHVvo..', '.oHHVvvo.', '.oHVVvvo.', '.oHVVvvo.', '..oVVvo..', '..oVvvo..', '...ovo...', '....o....'];
  const base = { o: [30, 14, 48], H: [240, 222, 255], V: [176, 120, 236], v: [112, 62, 176] };
  return [0, 1, 2].map((f) => {
    const img = new Img(9, rows.length), emi = new Img(9, rows.length);
    rows.forEach((r, y) => [...r].forEach((k, x) => { if (!base[k]) return; let c = base[k]; if (k !== 'o' && (x + y + f * 3) % 7 === 0) c = [255, 255, 255]; img.set(x, y, c); if (k !== 'o') emi.set(x, y, c, 230); }));
    return { img, emi };
  });
}

// the stair down: a stone hatch, sealed under a violet ward until the floor's work is done
export function stairSprite(open) {
  const key = open ? 'o' : 's'; if (stairSprite[key]) return stairSprite[key];
  const w = 30, h = 22, img = new Img(w, h), emi = new Img(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const rim = x < 2 || y < 2 || x >= w - 2 || y >= h - 2, edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
    if (edge) { img.set(x, y, [14, 12, 20]); continue; }
    if (rim) { img.set(x, y, (x + y) % 8 === 0 ? [40, 44, 58] : y < 2 || x < 2 ? [112, 124, 140] : [70, 80, 98]); continue; }
    if (open) { const step = Math.floor((y - 2) / 3), d = step / 6; let c = (y - 2) % 3 === 0 ? [96 - d * 70, 100 - d * 70, 122 - d * 76] : [60 - d * 50, 62 - d * 50, 84 - d * 60]; if (step >= 4) { c = [50 + (step - 4) * 26, 22 + (step - 4) * 10, 90 + (step - 4) * 40]; emi.set(x, y, c, 200); } img.set(x, y, c); }
    else { let c = (x + (y >> 2) * 5) % 10 === 0 || y % 4 === 1 ? [30, 32, 44] : [58, 64, 82]; const dx = x - w / 2 + 0.5, dy = (y - h / 2 + 0.5) * 1.3, r = Math.hypot(dx, dy); if (Math.abs(r - 6) < 0.8 || (Math.abs(dx) < 0.8 && Math.abs(dy) < 5) || (Math.abs(dy) < 0.8 && Math.abs(dx) < 5)) { c = [170, 110, 230]; emi.set(x, y, [120, 70, 180], 220); } img.set(x, y, c); }
  }
  return (stairSprite[key] = { img, emi });
}

// floor spikes: [retracted holes, tips showing with a glint, fully risen]
export function spikeFrames() {
  if (spikeFrames.c) return spikeFrames.c;
  const mk = (h) => { const H = 16 + Math.max(0, h - 3), img = new Img(16, H), oy = H - 16;
    // an iron trap plate set into the floor: riveted rim, five sockets
    for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) { const rim = x === 1 || y === 1 || x === 14 || y === 14; img.set(x, oy + y, rim ? (x === 1 || y === 1 ? [96, 104, 124] : [40, 44, 58]) : (x + y) % 5 === 0 ? [52, 56, 72] : [62, 68, 86]); }
    for (const [cx2, cy2] of [[2, 2], [13, 2], [2, 13], [13, 13]]) img.set(cx2, oy + cy2, [150, 120, 80]);
    for (const [hx, hy] of [[4, 4], [10, 4], [7, 8], [4, 12], [10, 12]]) {
      for (let j = -1; j <= 0; j++) for (let i = -1; i <= 2; i++) img.set(hx + i, oy + hy + j, [8, 6, 12]);
      for (let k = 0; k < h; k++) { const y = oy + hy - 1 - k, tip = k >= h - 2, w2 = k >= h - 1 ? 0 : 1; img.set(hx, y, tip ? [244, 248, 252] : [176, 186, 204]); if (w2) img.set(hx + 1, y, tip ? [176, 186, 204] : [96, 104, 126]); if (!tip && k < h - 4) img.set(hx - 1, y, [22, 20, 30]); }
    }
    return { img, ax: 8, ay: H - 8 }; };
  return (spikeFrames.c = [mk(0), mk(3), mk(11)]);
}
export function arrowSprites() {
  if (arrowSprites.c) return arrowSprites.c;
  const slot = new Img(10, 9); for (let y = 0; y < 9; y++) for (let x = 0; x < 10; x++) slot.set(x, y, x === 0 || y === 0 || x === 9 || y === 8 ? [20, 16, 22] : x === 1 || y === 1 ? [206, 150, 96] : x === 8 || y === 7 ? [112, 70, 50] : x === 2 || y === 2 || x === 7 || y === 6 ? [160, 104, 70] : (x + y) % 2 ? [6, 5, 10] : [30, 16, 16]);
  const arrow = new Img(3, 10), emi = new Img(3, 10); for (let y = 0; y < 10; y++) { arrow.set(1, y, y > 6 ? [226, 232, 240] : [150, 110, 70]); if (y > 6) emi.set(1, y, [200, 210, 230], 200); } arrow.set(0, 7, [200, 208, 220]); arrow.set(2, 7, [200, 208, 220]); arrow.set(0, 0, [190, 60, 50]); arrow.set(2, 0, [190, 60, 50]); arrow.set(0, 1, [190, 60, 50]); arrow.set(2, 1, [190, 60, 50]);
  const key = new Img(7, 13), kemi = new Img(7, 13); const KR = ['.ooooo.', 'oYYYYYo', 'oYo.oYo', 'oYo.oYo', 'oYYYYYo', '.ooYoo.', '..oYo..', '..oYo..', '..oYoo.', '..oYYYo', '..oYoo.', '..oYYo.', '..ooo..'];
  KR.forEach((r, y) => [...r].forEach((k, x) => { if (k === 'o') key.set(x, y, [60, 36, 14]); if (k === 'Y') { key.set(x, y, [248, 214, 120]); kemi.set(x, y, [230, 180, 80], 220); } }));
  // a launcher let into a side wall (drawn for the west wall; flipped for the east), and its bolt
  const side = new Img(7, 12); for (let y = 0; y < 12; y++) for (let x = 0; x < 7; x++) side.set(x, y, x === 6 || y === 0 || y === 11 ? [20, 16, 22] : y === 1 || x === 0 ? [206, 150, 96] : y === 10 ? [112, 70, 50] : (y >= 4 && y <= 7 && x >= 3) ? (x === 5 && (y === 5 || y === 6) ? [6, 5, 10] : [30, 16, 16]) : [160, 104, 70]);
  const arrowH = new Img(10, 3), emiH = new Img(10, 3); for (let x = 0; x < 10; x++) { arrowH.set(x, 1, x > 6 ? [226, 232, 240] : [150, 110, 70]); if (x > 6) emiH.set(x, 1, [200, 210, 230], 200); } for (const y of [0, 2]) { arrowH.set(7, y, [200, 208, 220]); arrowH.set(0, y, [190, 60, 50]); arrowH.set(1, y, [190, 60, 50]); }
  // pressure plate: a bronze slab proud of the floor, and the same slab pressed in
  const mkPlate = (down) => { const im = new Img(16, 16); for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) { const rim = x === 1 || y === 1 || x === 14 || y === 14, in2 = x >= 4 && x <= 11 && y >= 4 && y <= 11, edge = in2 && (x === 4 || y === 4 || x === 11 || y === 11);
    im.set(x, y, rim ? [22, 18, 24] : down ? (edge ? [40, 30, 28] : in2 ? [92, 62, 44] : [70, 50, 40]) : (y === 2 || x === 2 ? [226, 170, 104] : y === 13 || x === 13 ? [96, 62, 44] : edge ? [112, 74, 50] : in2 ? [176, 122, 76] : [150, 100, 64])); }
    for (const [cx2, cy2] of [[3, 3], [12, 3], [3, 12], [12, 12]]) im.set(cx2, cy2, down ? [120, 90, 60] : [250, 214, 150]);
    if (!down) for (const [cx2, cy2] of [[7, 6], [8, 6], [6, 7], [9, 7], [7, 8], [8, 8], [7, 9], [8, 9]]) im.set(cx2, cy2, [80, 46, 36]);   // an arrowhead mark warns the wary
    return im; };
  return (arrowSprites.c = { slot, side, arrow: { img: arrow, emi }, arrowH: { img: arrowH, emi: emiH }, plate: [mkPlate(false), mkPlate(true)], key: { img: key, emi: kemi } });
}

export function setupDungeonScene(R, map, PR = null) {
  const rand = mulberry32(map.seed * 7 + 3);
  const ri = (n) => Math.floor(rand() * n), pickOf = (a) => a[ri(a.length)];
  // the ground is baked with the secret rooms' floors in place (they lie hidden under the wall tops until
  // their cracked wall is broken); the walls are baked with them sealed
  const secretList = map.secrets || [], setSecret = (q, v) => { for (const [x, y] of q.cells) map.cells[y * map.w + x] = v; for (const [x, y] of q.door) map.cells[y * map.w + x] = v; };
  for (const q of secretList) setSecret(q, FLOOR);
  const ground = bakeGround(map);
  for (const q of secretList) if (!q.open) setSecret(q, WALL);
  const meshes = [], wallRows = new Map();
  meshes.push(R.sprite(ground, { x: 0, y: 0, ax: 0, ay: 0, layer: -1, sortY: 0, ctr: 0.72 }));
  for (const row of bakeWalls(map)) { const m = R.sprite(row.img, { x: 0, y: row.y0, ax: 0, ay: 0, sortY: row.sortY }); meshes.push(m); wallRows.set(row.ty, { img: row.img, m }); }
  PR = PR || {};

  const anim = [], lights = [], solid = [], breakables = [], interact = [], captives = [], emit = [];
  let brkSink = breakables;   // where new breakables go (the live game list once a secret room is dressed mid-run)
  const light = (x, y, r, c, i, flicker = 0) => { const L = { x, y, r, c, i, base: i, flicker }; lights.push(L); return L; };
  const flames = SP.flameFrames(6, 7, 11), bigFlames = SP.flameFrames(6, 11, 15, true);
  const shadowCache = {};
  const isFloor = (tx, ty) => cellAt(map, tx, ty) === FLOOR;
  const floorPx = (x, y) => isFloor(Math.floor(x / T), Math.floor(y / T));

  // place one prop: contact shadow under the footprint, collider(s), breakable, own light
  const prop = (s, x, y, o = {}) => {
    x = Math.round(x); y = Math.round(y);
    let shm = null;
    if (!o.noShadow && s.r !== 0) {
      const sw = Math.max(10, Math.min(46, Math.round((s.w || 12) * 0.9))), img = shadowCache[sw] || (shadowCache[sw] = SP.shadowBlob(sw, Math.max(5, Math.round(sw / 3.4))));
      shm = R.sprite(img, { kind: 2, x: x + Math.round(sw * 0.05), y, ax: sw >> 1, ay: img.h - 2 }); meshes.push(shm);
    }
    const m = R.sprite(s.img, { emi: s.emi, x, y, ax: s.ax, ay: s.ay, flip: !!o.flip, sortY: o.sortY }); meshes.push(m);
    let col = null; const cols = [];
    if (s.r && !o.noCollide) { col = [x, y - 2, s.r]; solid.push(col); if (s.wide) for (const sx of [-1, 1]) { const c2 = [x + sx * s.wide, y - 2, Math.max(4, s.r - 2)]; solid.push(c2); cols.push(c2); } }
    const bk = o.fixed ? null : makeBreakable(o.brk || s.brk, s, x, y, m, shm, col, o.flip);
    if (bk) { bk.cols = cols; bk.pname = s.name; brkSink.push(bk); }
    const out = bk || { mesh: m };
    // things that move: fluid bubbling in the vats, steam off the machinery
    if (s.name === 'vat' || s.name === 'bigVat' || s.name === 'rootVat' || s.name === 'vatHusk' || s.name === 'wokeVat' || s.name === 'specimenJar') emit.push({ k: 'bubble', x, y, h: s.h, w: s.w, bk });
    else if (s.name === 'boiler' || s.name === 'pipes' || s.name === 'pump' || s.name === 'condenser' || s.name === 'cauldron' || s.name === 'cauldronS' || s.name === 'furnace' || s.name === 'distiller') emit.push({ k: 'steam', x, y, h: s.h, bk });
    if (s.light && !o.noLight) { const L = light(x, y - Math.min(30, (s.h || 20) * 0.5), s.light[3], s.light.slice(0, 3), s.light[4], o.flicker ?? 0.03); if (bk) bk.L = L; out.L = L; }
    return out;
  };
  const decal = (img, x, y) => meshes.push(R.sprite(img, { kind: 2, x: Math.round(x), y: Math.round(y), ax: img.w >> 1, ay: img.h >> 1 }));
  const flameOn = (x, y, sortY, big, bk) => { const fr = big ? bigFlames : flames; const fm = R.sprite(fr[0], { kind: 1, x, y, ax: big ? 5 : 3, ay: big ? 14 : 10, sortY }); meshes.push(fm); anim.push({ m: fm, frames: fr, rate: 10, off: (x * 0.37) | 0 }); if (bk && bk.mesh && bk.hp !== undefined) bk.extra = [fm]; return fm; };

  // ---- wall fixtures: lanterns between the windows and pipe runs (green in the labs, amber in the pens and
  // stores, violet where the Choir keeps its rites), glowing windows that spill onto the floor, dripping pipes
  const lastLan = new Map();
  const roomBelow = (tx, ty) => map.rooms.find((r) => tx >= r.x - 1 && tx <= r.x + r.w && ty + 1 >= r.y - 2 && ty + 1 < r.y + r.h);
  const TONE = { pens: 1, store: 1, chapel: 2, memory: 2 }, TCOL = [[0.5, 1.0, 0.55], [1.0, 0.66, 0.3], [0.72, 0.46, 1.0]];
  for (const [tx, ty] of faceCells(map)) {
    const F = labFeat(map, tx, ty), bx = tx * T + 8, by = (ty + 1) * T;
    if (F.win && F.glow && isFloor(tx, ty + 1)) light(bx, by + 8, 74, F.glow === 1 ? [0.3, 0.95, 0.85] : [0.7, 0.42, 1.0], 0.85, 0.06);
    if (F.drip && isFloor(tx, ty + 1)) emit.push({ k: 'drip', x: tx * T + 11, y: by + 2, h: 28 });
    if (labWallFeature(map, tx, ty) !== 'plain' || !isFloor(tx, ty + 2)) continue;
    const prev = lastLan.get(ty) ?? -99; if (tx - prev < 5 || rand() > 0.6) continue;
    lastLan.set(ty, tx);
    const rm = roomBelow(tx, ty), tone = rm ? (TONE[rm.kind] || 0) : 0, lan = wallLantern(tone);
    const x = bx, y = by - 15;
    meshes.push(R.sprite(lan.img, { emi: lan.emi, x, y, ax: lan.ax, ay: lan.ay, sortY: by + 1 }));
    light(x, y + 12, 130, TCOL[tone], 1.15, 0.05);
  }

  // ---- per-room dressing
  const br = SP.brazier();
  let notes = 0;
  for (const r of map.rooms) {
    const placed = []; // [x, y, halfWidth] footprints already taken in this room
    const L0 = lights.length;
    const doors = r.doors || [];
    const keepOut = [];  // [tx, ty, rx, ry] tile boxes nothing may stand in
    if (r.captive) keepOut.push([r.captive[0], r.captive[1], 2, 2]);
    if (map.memory && map.memory.room === r) keepOut.push([map.memory.tx, map.memory.ty, 2, 2]);
    if (r === map.start && map.wokeAt) keepOut.push([map.wokeAt[0], map.wokeAt[1], 2, 2]);
    keepOut.push([r.cx, r.cy, r.isExit ? 4 : 2, r.isExit ? 3 : 2]);              // the centre lane stays open
    // launchers need a clear lane and plates a clear top
    for (const a of map.arrows || []) if ((!a.dir || a.dir === 'S') && a.tx >= r.x && a.tx < r.x + r.w && a.ty >= r.y - 2 && a.ty < r.y + r.h) keepOut.push([a.tx, a.ty + 2, 1, 3]);
    for (const pl of map.plates || []) for (const [px, py] of pl.cells) if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) keepOut.push([px, py, 0, 0]);
    if (r.secret) { keepOut.push([r.secret[0], r.secret[1], 2, 2]); keepOut.push([r.secret[0] + 1, r.secret[1], 2, 2]); }   // nothing stands in front of the hollow wall
    if (r.isExit && map.stairAt) keepOut.push([map.stairAt[0], map.stairAt[1], 2, 2]);
    const free = (x, y, hw) => {
      const tx = Math.floor(x / T), ty = Math.floor((y - 3) / T);
      if (!floorPx(x, y - 3) || !floorPx(x - hw, y - 3) || !floorPx(x + hw, y - 3) || !floorPx(x, y + 2)) return false;
      if (doors.some(([dx, dy]) => Math.abs(dx - tx) <= 2 && Math.abs(dy - ty) <= 2)) return false;
      if (keepOut.some(([kx, ky, rx, ry]) => Math.abs(kx - tx) <= rx && Math.abs(ky - ty) <= ry)) return false;
      return !placed.some(([px, py, pw]) => Math.abs(px - x) < pw + hw + 2 && Math.abs(py - y) < 11);
    };
    const put = (name, x, y, o = {}) => {
      const s = PR[name]; if (!s) return null;
      const hw = Math.max(4, (s.w || 12) / 2 - 1);
      if (!o.force && !free(x, y, hw)) return null;
      placed.push([x, y, hw]);
      return prop(s, x, y, o);
    };
    // columns along the north wall: the first floor row under a wall face
    const north = [];
    for (let tx = r.x + 1; tx < r.x + r.w - 1; tx++) for (let ty = r.y - 2; ty <= r.y + 3; ty++) if (isFloor(tx, ty) && cellAt(map, tx, ty - 1) === WALL) { north.push([tx, ty]); break; }
    // lay a run of pieces left to right against the north wall
    const wallRun = (names, gap = 3, fill = 1) => {
      let last = -1e9, k = ri(names.length);
      for (const [tx, ty] of north) {
        const s = PR[names[k % names.length]]; if (!s) { k++; continue; }
        const x = tx * T + 8, hw = (s.w || 14) / 2; if (x - hw < last + gap) continue;
        if (rand() > fill) { last = x; continue; }
        const got = put(s.name, x, ty * T + 9);
        if (got) { last = x + hw; k++; onPlaced(s.name, got, x, ty * T + 9); }
      }
    };
    // a knot of small things around a point (corners, table sides)
    const cluster = (cx, cy, names, n = 3) => {
      for (let i = 0; i < n; i++) { const a = rand() * 6.28, d = i === 0 ? 0 : 9 + rand() * 9; const name = pickOf(names); const got = put(name, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.6); if (got) onPlaced(name, got, cx, cy); }
    };
    // a piece standing out on the open floor with its own clutter (kept off the centre and the doorways)
    const island = (fx, fy, main, extras, n = 2) => { const x = Math.round((r.x + r.w * fx) * T), y = Math.round((r.y + r.h * fy) * T); const got = put(main, x, y); if (!got) return false; onPlaced(main, got, x, y); const side = fx < 0.5 ? 1 : -1;
      if (main === 'smallTable' || main === 'slab' || main === 'desk') { if (put('chair', x - side * 4, y + 15) || put('stool', x + side * 22, y + 6)) {} decal(papers(ri(999)), x + side * 16, y + 9); }
      if (extras && extras.length) cluster(x + side * 24, y + 5, extras, n); return true; };
    // a desk against the wall with its chair pulled out and papers on the floor
    const station = (x, y) => { const name = rand() < 0.6 ? 'desk' : 'alchemyTable', got = put(name, x, y); if (!got) return false; onPlaced(name, got, x, y); put('chair', x + (rand() < 0.5 ? -5 : 5), y + 16); decal(papers(ri(999)), x + ri(21) - 10, y + 12); put(rand() < 0.5 ? 'candles' : 'bookPile', x + 26, y + 3); return true; };
    const corner = (i) => { const [fx, fy] = [[0, 0], [1, 0], [0, 1], [1, 1]][i]; return [(fx ? r.x + r.w - 2.6 : r.x + 2.6) * T, (fy ? r.y + r.h - 1.6 : r.y + 2.6) * T]; };
    // things that need a flame, a note or a spill once they are down
    function onPlaced(name, got, x, y) {
      if (name === 'brazierTall') { flameOn(x, y - 34, y + 1, true, got); const L = light(x, y - 34, 170, [1.0, 0.5, 0.18], 1.5, 0.1); if (got.hp !== undefined) got.L = L; }
      if (name === 'coals') { flameOn(x, y - 14, y + 1, false, got); const L = light(x, y - 14, 120, [1.0, 0.5, 0.18], 1.1, 0.1); if (got.hp !== undefined) got.L = L; }
      if (name === 'vatBroken' || name === 'spilledBarrel') decal(spill(ri(999), 20 + ri(10), 8 + ri(4)), x + ri(9) - 4, y + 3);
      if ((name === 'desk' || name === 'lectern' || name === 'alchemyTable') && notes < 3 && r !== map.start && rand() < 0.75 && !r.note) { r.note = true; interact.push({ kind: 'note', id: notes++, x, y: y + 4, r: 22, label: 'Read the journal' }); light(x, y - 16, 44, [1.0, 0.9, 0.6], 0.55, 0.06); }
    }

    // --- story pieces first, so nothing else takes their spot
    if (r === map.start && map.wokeAt) {
      const [tx, ty] = map.wokeAt, x = tx * T + 8, y = ty * T + 10;
      const s = PR.wokeVat; if (s) { placed.push([x, y, 20]); const w = prop(s, x, y, { fixed: true, flicker: 0.18 }); if (w.L) w.L.i = w.L.base = 1.2; }
      decal(spill(map.seed + 5, 46, 17), x + 2, y + 9); decal(spill(map.seed + 9, 22, 9), x + 22, y + 20);
      // what is left in the vat is still running out across the floor
      { const lf = leakFrames(map.seed + 3), lm = R.sprite(lf[0].img, { emi: lf[0].emi, x: x + 2, y: y + 8, ax: 30, ay: 0, sortY: 3 }); meshes.push(lm);
        anim.push({ m: lm, frames: lf.map((f) => f.img), emis: lf.map((f) => f.emi), rate: 7, off: 0 });
        light(x + 2, y + 50, 96, [0.3, 1.0, 0.88], 1.0, 0.12); light(x + 4, y + 92, 110, [0.3, 1.0, 0.88], 1.15, 0.15);
        emit.push({ k: 'leak', x: x + 2, y: y + 6, len: 84 }); keepOut.push([tx, ty + 3, 1, 3]); }
      if (PR.shards) { prop(PR.shards, x - 12, y + 12, { noShadow: true, fixed: true }); prop(PR.shards, x + 16, y + 17, { noShadow: true, fixed: true, flip: true }); }
    }
    if (r.captive) {
      const [tx, ty] = r.captive, x = tx * T + 8, y = ty * T + 10, cp = (map.captives || []).find((c) => c.room === r), cage = cp && cp.kind === 'cage';
      const s = cage ? PR.rootCage : PR.rootVat;
      if (s) {
        placed.push([x, y, 22]);
        const bk = prop(s, x, y, { brk: cage ? 'captiveCage' : 'captiveVat', flicker: 0.08 });
        if (cage) bk.L = light(x, y - 20, 110, [1.0, 0.72, 0.4], 1.0, 0.08);
        bk.captive = true; bk.room = r; captives.push({ x, y, bk, room: r, tx, ty });
        if (!cage) { put('valve', x - 30, y + 2, { force: true }); put('specimenJar', x + 28, y + 3, { force: true }); }
        else { put('skullCandle', x - 30, y + 4, { force: true }); put('chainPile', x + 26, y + 6, { force: true }); }
      }
    }
    if (map.memory && map.memory.room === r) {
      const x = map.memory.tx * T + 8, y = map.memory.ty * T + 12, s = PR.pedestal || PR.pedestalS;
      if (s) { placed.push([x, y, 16]); prop(s, x, y, { fixed: true }); }
      const fr = shardFrames(), top = y - (s ? s.h : 16) - 9;
      const sm = R.sprite(fr[0].img, { emi: fr[0].emi, x, y: top, ax: 4, ay: 5, sortY: y + 1 }); meshes.push(sm);
      anim.push({ m: sm, frames: fr.map((f) => f.img), emis: fr.map((f) => f.emi), rate: 5, off: 0 });
      const L = light(x, top, 150, [0.75, 0.45, 1.0], 1.5, 0.12);
      interact.push({ kind: 'memory', x, y: y + 4, r: 26, label: 'Touch the Anima Shard', mesh: sm, L });
      for (const [ox, oy] of [[-26, -4], [26, -4], [-18, 14], [18, 14]]) put(rand() < 0.5 ? 'candles' : 'skullCandle', x + ox, y + oy, { force: true });
    }

    // --- the room by kind
    const K = r.kind;
    const anchors = r.w >= 20 ? [[0.36, 0.36], [0.64, 0.36], [0.35, 0.78], [0.65, 0.78]] : [[0.3, 0.72], [0.7, 0.38]];
    const isles = (list, chance = 0.8) => { let k = ri(list.length); for (const [fx, fy] of anchors) { if (rand() > (r.role === 'arena' || r.isExit ? chance * 0.5 : chance)) continue; const [main, extras] = list[k++ % list.length]; island(fx + (rand() - 0.5) * 0.04, fy + (rand() - 0.5) * 0.04, main, extras); } };
    if (K === 'vathall') {
      // rows of harvesting vats under the pipes, the odd one dark or burst, with the keepers' desks between
      let last = -1e9, n = 0;
      for (const [tx, ty] of north) {
        const x = tx * T + 8; if (x < last + 40) continue;
        if (n % 4 === 2) { if (station(x, ty * T + 9)) { last = x + 4; n++; } continue; }
        const roll = rand(), name = n % 7 === 5 ? pickOf(['pipes', 'boiler']) : roll < 0.14 ? 'vatBroken' : roll < 0.24 ? 'vatHusk' : 'vat';
        const got = put(name, x, ty * T + 9);
        if (got) { last = x; n++; onPlaced(name, got, x, ty * T + 9); }
      }
      if (r.w >= 18 && r.h >= 12) for (const fx of [0.2, 0.8]) {
        const x = (r.x + r.w * fx) * T, y = (r.y + r.h * 0.56) * T;
        const got = put(rand() < 0.75 ? 'bigVat' : 'tank', x, y);
        if (got) cluster(x + (fx < 0.5 ? 22 : -22), y + 6, ['specimenJar', 'barrelBottles', 'flasks', 'valve', 'bucket'], 3);
      }
      isles([['slab', ['lamp', 'toolBucket', 'bonePile']], ['smallTable', ['flasks', 'bookPile', 'carboy']], ['tank', ['valve', 'bucket', 'chainPile']], ['basin', ['specimenJar', 'bonePile']]], 0.9);
      for (const i of [2, 3]) { const [x, y] = corner(i); cluster(x, y, ['crates2', 'barrel', 'carboy', 'bucket', 'spilledBarrel', 'toolBucket'], 3); }
      if (rand() < 0.7) { const [x, y] = corner(ri(2)); cluster(x, y + 22, ['barrelBottles', 'valve', 'carboy'], 2); }
    } else if (K === 'lab') {
      wallRun(['longBench', 'jarShelf', 'distiller', 'desk', 'bookshelfM', 'alchemyTable', 'condenser', 'jarShelfS', 'bookshelf', 'distillerM'], 4);
      const lx = (r.x + r.w * 0.26) * T, rx = (r.x + r.w * 0.74) * T, my = (r.y + r.h * 0.58) * T;
      if (r.w >= 16) { if (put('slab', lx, my)) { put('lamp', lx - 30, my - 8); put('stool', lx + 30, my + 4); put('toolBucket', lx + 4, my + 16); } if (put('cauldron', rx, my)) cluster(rx + 20, my + 8, ['testTubes', 'burner', 'potions', 'mortar', 'flasks'], 3); }
      isles([['smallTable', ['testTubes', 'potions', 'bookPile']], ['cauldronS', ['mortar', 'burner', 'flasks']], ['armillary', ['bookPile', 'stool']], ['basin', ['flasks', 'carboy']]], 0.7);
      for (const i of [2, 3, ri(2)]) { const [x, y] = corner(i); cluster(x, y, ['barrelBottles', 'bottleCrate', 'carboy', 'flasks', 'potions', 'bookPile', 'hourglass', 'armillary'], 3); }
    } else if (K === 'chapel') {
      // the Choir's hall: a hooded Shepherd between banners, fires, pews off to the sides
      const mid = north.length ? north.reduce((a, b) => (Math.abs(b[0] - r.cx) < Math.abs(a[0] - r.cx) ? b : a)) : null;
      if (mid) { const x = mid[0] * T + 8, y = mid[1] * T + 9; const save = keepOut.pop(); if (put('statue', x, y)) { for (const sx of [-1, 1]) { put('bannerM', x + sx * 26, y); const b = put('brazierTall', x + sx * 50, y + 2); if (b) onPlaced('brazierTall', b, x + sx * 50, y + 2); } } keepOut.push(save); }
      wallRun(['banner', 'candelabra', 'bannerM', 'urn', 'candelabra'], 14, 0.8);
      const cols = r.isExit ? [r.x + 3.5, r.x + r.w - 3.5] : [r.cx - 4.5, r.cx + 5.5];
      for (const cxT of cols) for (let ty = r.y + 4; ty < r.y + r.h - 2; ty += 2) put('pew', cxT * T, ty * T + 8);
      for (const i of [0, 1, 2, 3]) { const [x, y] = corner(i); cluster(x, y + (i < 2 ? 18 : 0), ['skullCandle', 'candles', 'bonePile', 'urn', 'bookPile'], 2); }
    } else if (K === 'pens') {
      // the holding pens: cages, hooks and chains, sacks of whatever they feed them
      wallRun(['cage', 'hookRack', 'smallCage', 'barrelStack', 'cage', 'hangCage', 'crateStack', 'sacks'], 6, 0.9);
      for (const fx of [0.27, 0.73]) { const x = (r.x + r.w * fx) * T, y = (r.y + r.h * 0.6) * T; if (put(rand() < 0.5 ? 'cage' : 'slab', x, y)) cluster(x + 24, y + 6, ['chainPile', 'bucket', 'bonePile', 'sack', 'skullCandle'], 3); }
      isles([['butcherSlab', ['bucket', 'bonePile', 'chainPile']], ['smallCage', ['chainPile', 'bonePile']], ['weaponRack', ['sack', 'bucket']]], 0.6);
      for (const i of [0, 1, 2, 3]) { const [x, y] = corner(i); cluster(x, y + (i < 2 ? 20 : 0), ['smallCage', 'sack', 'chainPile', 'bucket', 'crate', 'bonePile', 'hangCage'], 3); }
    } else if (K === 'store') {
      wallRun(['barrelStack', 'crateStack', 'crates2', 'sacks', 'jarShelfS', 'webCrate', 'barrel', 'urn', 'crate', 'firewood'], 2);
      for (const i of [0, 1, 2, 3]) { const [x, y] = corner(i); cluster(x, y + (i < 2 ? 20 : 0), ['crates2', 'barrel', 'sack', 'crate', 'sacks', 'wheelbarrow', 'webCrate', 'coalPile'], 4); }
      if (r.role !== 'treasure') isles([['crateStack', ['sack', 'barrel']], ['wheelbarrow', ['crate', 'sack']], ['barrelStack', ['bucket', 'sack']]], 0.6);
      if (r.role === 'treasure') {
        // a quiet reward: the chest on its own under candlelight
        const x = (r.cx + 0.5) * T, y = (r.cy + 0.5) * T + 6; keepOut.length = 0;
        if (put('chest', x, y, { force: true })) { for (const [ox, oy] of [[-26, -6], [26, -6]]) put('candelabra', x + ox, y + oy, { force: true }); for (const [ox, oy] of [[-16, 12], [18, 12]]) put('candles', x + ox, y + oy, { force: true }); light(x, y - 14, 150, [1.0, 0.72, 0.35], 1.3, 0.06); }
      }
    } else if (K === 'pump') {
      wallRun(['tank', 'pump', 'boiler', 'pipes', 'valve', 'pump', 'boiler', 'crates2'], 8, 0.85);
      for (const i of [0, 1, 2, 3]) { const [x, y] = corner(i); cluster(x, y + (i < 2 ? 20 : 0), ['valve', 'bucket', 'barrel', 'toolBucket', 'chainPile', 'coalPile', 'rubble'], 3); }
      if (!r.cavern) isles([['furnace', ['coalPile', 'anvil', 'toolBucket']], ['valve', ['toolBucket', 'bucket']], ['anvil', ['coalPile', 'bucket']]], 0.6);
      if (r.cavern) for (let k = 0; k < 6; k++) { const x = (r.x + 3 + rand() * (r.w - 6)) * T, y = (r.y + 3 + rand() * (r.h - 6)) * T; if (put(pickOf(['pump', 'boiler', 'pipes', 'tank']), x, y)) cluster(x + 20, y + 8, ['valve', 'bucket', 'barrel', 'rubble'], 2); }
    } else if (K === 'memory') {
      wallRun(['bookshelfM', 'bannerM', 'lectern', 'candelabra', 'bookshelf', 'bannerM', 'urn'], 6);
      for (const i of [2, 3]) { const [x, y] = corner(i); cluster(x, y, ['bookPile', 'scrollBox', 'urn', 'bookRow', 'candles'], 3); }
    }
    // warm braziers flank the middle of the big halls and the stair room
    if ((r.big || r.isExit || r === map.start) && K !== 'pump') for (const dx of r === map.start ? [-5, 5] : [-3, 3]) {
      const x = (r.cx + dx) * T + 8, y = (r === map.start ? r.cy + 3 : r.y + 2) * T + 12; if (!free(x, y, 8)) continue;
      placed.push([x, y, 8]);
      const bz = prop({ ...br, name: 'brazier', r: 5, w: 14, h: 14, brk: 'brazier' }, x, y);
      const fm = flameOn(x, y - 12, y + 1, true, bz); const bl = light(x, y - 8, 210, [1.0, 0.5, 0.18], 2.1, 0.1); if (bz.hp !== undefined) { bz.L = bl; bz.extra = [fm]; }
    }
    // no room is left dim: where the dressing brought few lights of its own, lamps stand out on the floor
    if (lights.length - L0 < 4) for (const fx of [0.2, 0.8]) put(K === 'chapel' || K === 'memory' || K === 'store' ? 'candelabra' : 'lamp', (r.x + r.w * fx) * T, (r.y + r.h * 0.48) * T);
    // loose life on the open floor: fluid, drains, debris, a few props drifting off the walls
    const nP = 1 + ri(3);
    for (let i = 0; i < nP; i++) { const tx = r.x + 2 + ri(Math.max(1, r.w - 4)), ty = r.y + 3 + ri(Math.max(1, r.h - 5)); if (isFloor(tx, ty) && isFloor(tx + 1, ty) && isFloor(tx - 1, ty)) decal(K === 'vathall' || K === 'lab' || K === 'pump' ? spill(ri(999), 14 + ri(14), 6 + ri(4)) : SP.puddle(ri(999), 16 + ri(14), 7 + ri(4)), tx * T + 8, ty * T + 8); }
    for (let i = 0; i < 1 + ri(3); i++) { const tx = r.x + 3 + ri(Math.max(1, r.w - 6)), ty = r.y + 3 + ri(Math.max(1, r.h - 5)); if (isFloor(tx, ty) && isFloor(tx, ty + 1)) decal(SP.grate(), tx * T + 8, ty * T + 8); }
    const loose = { pens: ['chainPile', 'bonePile', 'debris', 'sack'], vathall: ['shards', 'debris', 'bucket', 'chainPile'], lab: ['bookPile', 'shards', 'stool', 'debris'], chapel: ['bonePile', 'candles', 'debris'], store: ['sack', 'crate', 'debris', 'barrel'], pump: ['rubble', 'debris', 'chainPile', 'bucket'], memory: ['bookPile', 'candles'] }[K] || ['debris'];
    for (let i = 0; i < 2 + ri(3); i++) { const x = (r.x + 1.5 + rand() * (r.w - 3)) * T, y = (rand() < 0.6 ? r.y + r.h - 1.4 - rand() * 1.5 : r.y + 2 + rand() * (r.h - 3)) * T; put(pickOf(loose), x, y); }
  }

  // hazards: spike tiles (animated by the game) and arrow slots on the wall faces
  const SF = spikeFrames(), AS = arrowSprites(), spikes = [], arrows = [];
  for (const sp of map.spikes || []) { const x = sp.tx * T + 8, y = sp.ty * T + 8; const m = R.sprite(SF[0].img, { x, y, ax: SF[0].ax, ay: SF[0].ay, sortY: 2 }); meshes.push(m); spikes.push({ ...sp, x, y, mesh: m, st: 0 }); }
  for (const a of map.arrows || []) {
    if (!a.dir || a.dir === 'S') { const x = a.tx * T + 8, y = a.ty * T - 13; meshes.push(R.sprite(AS.slot, { x, y, ax: 5, ay: 4, sortY: a.ty * T + 1 })); arrows.push({ ...a, dir: 'S', x, y, sx: x, sy: a.ty * T + 2, vx: 0, vy: 1, dist: a.len * T - 6, t: a.ph * 2.6 }); }
    else { const e = a.dir === 'E', x = e ? a.tx * T : (a.tx + 1) * T, y = a.ty * T + 12; meshes.push(R.sprite(AS.side, { x, y, ax: 0, ay: 11, flip: !e, sortY: a.ty * T + 3 })); arrows.push({ ...a, x: x + (e ? 4 : -4), y: y - 6, sx: x + (e ? 7 : -7), sy: a.ty * T + 11, vx: e ? 1 : -1, vy: 0, dist: a.len * T - 12, t: (a.ph % 1) * 2.6 }); }
  }
  const plates = [];
  for (const pl of map.plates || []) plates.push({ id: pl.id, down: 0, cells: pl.cells.map(([tx, ty]) => { const x = tx * T + 8, y = ty * T + 8, m = R.sprite(AS.plate[0], { x, y, ax: 8, ay: 8, sortY: 2 }); meshes.push(m); return { x, y, mesh: m }; }) });

  // ---- secret rooms. Sealed: a cracked stretch of the host room's north wall that breaks like any prop.
  // Opened: the chamber's cells are carved, the walls around it re-baked, and its hoard set out.
  for (const q of secretList) {
    const x = (q.dx + 1) * T, y = q.dy * T, row = wallRows.get(q.dy - 1), crack = crackOverlay(map.seed + q.id * 13), face = new Img(32, 44);
    if (row) for (let j = 0; j < LAB_FACE_H; j++) for (let i = 0; i < 32; i++) { const c = row.img.get(q.dx * T + i, j); if (c && c[3]) face.set(i, j, c); }
    face.blit(crack, 0, 0);
    const m2 = R.sprite(crack, { x, y: y - 10, ax: 16, ay: 32, sortY: y + 1 }); meshes.push(m2);
    // the tell, kept quiet: fallen chips of mortar on the floor under the crack and a breath of violet light through it
    { const chips = new Img(30, 9), cr = mulberry32(map.seed * 7 + q.id * 5 + 3); for (let i = 0; i < 13; i++) { const cx = 2 + ((cr() * 25) | 0), cy = (cr() * cr() * 8) | 0, big = cr() < 0.4; chips.set(cx, cy, [122, 138, 156]); if (big) { chips.set(cx + 1, cy, [88, 104, 126]); chips.set(cx, cy + 1, [50, 60, 82]); } }
      const cm = R.sprite(chips, { x, y: y + 1, ax: 15, ay: 0, sortY: 1 }); meshes.push(cm); q.tell = { chips: cm, L: light(x, y - 8, 30, [0.72, 0.46, 1.0], 0.55, 0.12) }; }
    // the hit point sits inside the wall face, so a swing lands whether the hero stands back or hugs the wall
    const bk = makeBreakable('crackedWall', { img: face, ax: 16, ay: 32, h: 42, w: 32 }, x, y - 10, m2, null, null, false);
    if (bk) { bk.r = 15; bk.h = 34; bk.secret = q; bk.sortY = y + 1; bk.pname = 'crackedWall'; breakables.push(bk); q.bk = bk; emit.push({ k: 'draught', x, y: y + 3, bk }); }
  }
  const openSecret = (q, liveBreakables) => {
    if (q.open) return; q.open = true; setSecret(q, FLOOR); map.rev = (map.rev || 0) + 1;
    if (q.tell) { const i = lights.indexOf(q.tell.L); if (i >= 0) lights.splice(i, 1); q.tell.L = null; }
    const rect = { x0: Math.max(0, q.x - 4), y0: Math.max(0, q.y - 5), x1: Math.min(map.w - 1, q.x + q.w + 3), y1: q.dy };
    const fresh = new Map(bakeWalls(map, rect).map((rw) => [rw.ty, rw.img]));
    for (let ty = rect.y0; ty <= rect.y1; ty++) {
      const cur = wallRows.get(ty); if (!cur) continue; const src = fresh.get(ty), W4 = cur.img.w * 4, a = rect.x0 * T * 4, n = (rect.x1 + 1 - rect.x0) * T * 4;
      for (let j = 0; j < cur.img.h; j++) { if (src) cur.img.d.set(src.d.subarray(j * W4 + a, j * W4 + a + n), j * W4 + a); else cur.img.d.fill(0, j * W4 + a, j * W4 + a + n); }
      const old = R.texCache.get(cur.img); if (old) { old.dispose(); R.texCache.delete(cur.img); }
      R.setImage(cur.m, cur.img, null);
    }
    if (liveBreakables) brkSink = liveBreakables;
    // the hoard
    const cx = (q.x + q.w / 2) * T, top = (q.y + 1) * T + 4, lan = wallLantern(2), made = { lights: [], interact: null };
    const L2 = (x, y, r, c, i, f) => { const L = light(x, y, r, c, i, f); made.lights.push(L); return L; };
    meshes.push(R.sprite(lan.img, { emi: lan.emi, x: cx, y: q.y * T - 15, ax: lan.ax, ay: lan.ay, sortY: q.y * T + 1 }));
    L2(cx, q.y * T, 120, [0.72, 0.46, 1.0], 1.1, 0.06);
    const P2 = (name, x, y, o) => (PR[name] ? prop(PR[name], x, y, o) : null);
    if (q.loot === 'chest') {
      P2('chest', cx, top + 12); P2('candelabra', cx - 28, top + 6); P2('candelabra', cx + 28, top + 6); P2('crystals', q.x * T + 14, (q.y + q.h) * T - 8); P2('urn', (q.x + q.w) * T - 12, top + 4); P2('ironChest', (q.x + q.w) * T - 16, (q.y + q.h) * T - 8);
      L2(cx, top, 150, [1.0, 0.72, 0.35], 1.35, 0.06);
    } else {
      P2('lectern', cx, top + 10, { fixed: true }); P2('candles', cx - 22, top + 12); P2('candles', cx + 22, top + 12); P2('bookshelfM', q.x * T + 20, top + 4); P2('scrollBox', (q.x + q.w) * T - 14, top + 6); P2('chestS', (q.x + q.w) * T - 16, (q.y + q.h) * T - 8); P2('bookPile', q.x * T + 14, (q.y + q.h) * T - 10);
      made.interact = { kind: 'lore', id: q.id, x: cx, y: top + 14, r: 24, label: 'Read the hidden page' }; interact.push(made.interact);
      L2(cx, top - 6, 130, [0.75, 0.5, 1.0], 1.3, 0.1);
    }
    P2('bonePile', cx + 30, (q.y + q.h) * T - 12); P2('webCrate', q.x * T + 12, top + 6);
    return made;
  };
  let stair = null;
  if (map.stairAt) { const x = map.stairAt[0] * T + 8, y = map.stairAt[1] * T + 8, im = stairSprite(false); const m = R.sprite(im.img, { emi: im.emi, x, y, ax: 15, ay: 11, sortY: 2 }); meshes.push(m); stair = { x, y, mesh: m }; light(x, y - 6, 70, [0.7, 0.4, 1.0], 0.5, 0.1); }
  const water = []; for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (map.cells[y * map.w + x] === 2) water.push([x, y]);
  for (let k = 0; k < water.length; k += 6) { const [x, y] = water[k]; light(x * T + 8, y * T + 8, 40, [0.3, 0.9, 0.8], 0.25, 0.08); }
  // ---- corridors. The walls either side are black tops, so the passage itself carries the dressing: bracket
  // lanterns on the side walls throwing amber pools, copper pipe runs along the foot of the wall, and rubble,
  // crates and sacks pushed against the edges (all breakable, none ever narrowing the way below three tiles)
  {
    const inRoom = (x, y) => map.rooms.some((r) => x >= r.x - 1 && x <= r.x + r.w && y >= r.y - 1 && y <= r.y + r.h);
    const corr = (x, y) => isFloor(x, y) && !inRoom(x, y);
    const bad = new Set(), mark = (x, y, d) => { for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) bad.add((y + j) * 4096 + x + i); };
    for (const sp of map.spikes || []) mark(sp.tx, sp.ty, 1);
    for (const pl of map.plates || []) for (const [x, y] of pl.cells) mark(x, y, 1);
    for (const a of map.arrows || []) { const dx = a.dir === 'E' ? 1 : a.dir === 'W' ? -1 : 0, dy = dx ? 0 : 1; for (let k = 0; k <= (a.len || 6); k++) mark(a.tx + dx * k, a.ty + dy * k, 1); }
    for (const r of map.rooms) for (const [x, y] of r.doors || []) mark(x, y, 2);
    for (const [x, y] of map.locks || []) mark(x, y, 2);
    for (const q of map.secrets || []) mark(q.dx, q.dy, 3);
    const ok = (x, y) => corr(x, y) && !bad.has(y * 4096 + x);
    const lan = wallLantern(1), put = [], lastLan = new Map(), LOOSE = ['rubble', 'crate', 'sack', 'bucket', 'bonePile', 'coalPile', 'webCrate', 'firewood', 'rubble', 'sacks', 'spilledBarrel'];
    const pipeImg = (len) => { const im = new Img(5, len); for (let y = 0; y < len; y++) { const br = y % 16 === 7 || y % 16 === 8, st = (y * 7) % 23 < 3;
      const cols = br ? [[40, 44, 58], [96, 104, 124], [134, 150, 164], [70, 80, 98], [40, 44, 58]] : [[22, 16, 22], st ? [64, 96, 76] : [124, 78, 56], [168, 112, 78], st ? [50, 74, 60] : [92, 56, 42], [22, 16, 22]];
      for (let x = 0; x < 5; x++) im.set(x, y, cols[x]); } for (let x = 0; x < 5; x++) { im.set(x, 0, [22, 16, 22]); im.set(x, len - 1, [22, 16, 22]); } return im; };
    const loose = (x, y, flip) => { if (put.some(([px, py]) => Math.abs(px - x) < 44 && Math.abs(py - y) < 44)) return; const name = pickOf(LOOSE); if (!PR || !PR[name]) return; prop(PR[name], x, y, { flip }); put.push([x, y]); };
    const runs = new Map();   // side walls: 'W12' -> consecutive rows
    for (let y = 2; y < map.h - 2; y++) for (let x = 2; x < map.w - 2; x++) {
      if (!corr(x, y)) continue;
      const vert = isFloor(x, y - 1) && isFloor(x, y + 1), horiz = isFloor(x - 1, y) && isFloor(x + 1, y);
      for (const [side, sx] of [['W', -1], ['E', 1]]) {
        if (isFloor(x + sx, y) || !vert || !isFloor(x - sx, y) || !isFloor(x - 2 * sx, y) || !isFloor(x - 3 * sx, y)) continue;
        const key = side + x; (runs.get(key) || runs.set(key, []).get(key)).push(y);
        if (!ok(x, y)) continue;
        const prev = lastLan.get(key) ?? -99, any = [...lastLan.entries()].some(([k, v]) => k !== key && Math.abs(Number(k.slice(1)) - x) < 9 && Math.abs(v - y) < 5);
        if (y - prev >= 6 && !any && rand() < 0.6) {
          lastLan.set(key, y); const lx = sx < 0 ? x * T + 9 : (x + 1) * T - 10, ly = y * T + 12;
          // an iron bracket out of the wall, the lantern hanging from it
          const bkt = new Img(11, 2); for (let i = 0; i < 11; i++) { bkt.set(i, 0, [96, 104, 124]); bkt.set(i, 1, [40, 44, 58]); }
          meshes.push(R.sprite(bkt, { x: sx < 0 ? x * T : (x + 1) * T - 11, y: ly - lan.ay - 2, ax: 0, ay: 0, sortY: ly }));
          meshes.push(R.sprite(lan.img, { emi: lan.emi, x: lx, y: ly, ax: lan.ax, ay: lan.ay, sortY: ly }));
          light(lx - sx * 12, ly + 2, 150, [1.0, 0.62, 0.26], 1.7, 0.06);
        } else if (rand() < 0.3) loose(sx < 0 ? x * T + 9 : x * T + 7, y * T + 12, sx > 0);
      }
      // the south edge of a passage running east-west, and the foot of its north face
      if (horiz && ok(x, y) && !isFloor(x, y + 1) && isFloor(x, y - 1) && isFloor(x, y - 2) && isFloor(x, y - 3) && rand() < 0.16) loose(x * T + 8, y * T + 13, rand() < 0.5);
      else if (horiz && ok(x, y) && !isFloor(x, y - 1) && isFloor(x, y + 1) && isFloor(x, y + 2) && isFloor(x, y + 3) && rand() < 0.1) loose(x * T + 8, y * T + 9, rand() < 0.5);
    }
    // pipe runs down the foot of the longer side walls
    for (const [key, ys] of runs) {
      let a = 0;
      for (let i = 1; i <= ys.length; i++) if (i === ys.length || ys[i] !== ys[i - 1] + 1) {
        const n = i - a; if (n >= 4 && rand() < 0.7) { const x = Number(key.slice(1)), y0 = ys[a], len = n * T - 6, im = pipeImg(len);
          meshes.push(R.sprite(im, { x: key[0] === 'W' ? x * T + 1 : (x + 1) * T - 6, y: y0 * T + 3, ax: 0, ay: 0, sortY: y0 * T + 4 })); }
        a = i;
      }
    }
  }
  return { water, map, anim, lights, meshes, solid, breakables, interact, captives, stair, spikes, arrows, plates, emit, secrets: secretList, openSecret, camX: 0, camY: 0, hud: drawHud };
}
