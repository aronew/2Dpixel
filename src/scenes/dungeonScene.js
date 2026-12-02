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
function leakFrames(seed, len = 78, side = 0) {
  const w = 60, h = len + 16, pts = []; let x = w / 2;
  for (let y = 0; y < len; y++) { x += Math.sin(y / 9 + seed) * 0.45 + (fbm(y / 13, seed * 0.37, seed + 1, 2) - 0.5) * 1.2 + side * 0.3; x = Math.max(19, Math.min(w - 20, x)); pts.push([x, y]); }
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

// The way between floors is a door in the back wall that you walk through. Shut: banded timber under a
// stone arch with a violet seal. Open: the leaves are gone and warm light spills from the passage beyond.
// `plain` is a shut door with no seal: the one the hero came in by.
export function doorSprite(open, plain = false) {
  const key = open ? 'o' : plain ? 'p' : 's'; if (doorSprite[key]) return doorSprite[key];
  const w = 40, h = 46, img = new Img(w, h), emi = new Img(w, h), cx = w / 2 - 0.5;
  const ST = [[22, 20, 30], [48, 52, 68], [78, 86, 104], [118, 128, 146]], WD = [[30, 18, 14], [58, 36, 24], [84, 54, 34], [112, 76, 46]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = Math.abs(x - cx), top = 14, arch = y < top ? Math.hypot(dx, (top - y) * 1.15) : dx;   // distance from the opening's centre line, rounded at the top
    if (arch > 19.5) continue;
    if (arch > 18.5 || y === h - 1) { img.set(x, y, ST[0]); continue; }
    if (arch > 13.5) { // the stone arch: blocks with a lit upper edge and a keystone
      const blk = y < top ? Math.floor(Math.atan2(top - y, x - cx) * 5) : Math.floor(y / 7), seam = y >= top ? y % 7 === 0 : false;
      let c = seam ? ST[1] : arch > 17 ? ST[3] : (blk & 1) ? ST[2] : ST[1]; if (y < 6 && dx < 3) c = ST[3];
      img.set(x, y, c); continue;
    }
    if (arch > 12.5) { img.set(x, y, ST[0]); continue; }
    if (open) { // the passage: dark, with warm light rising from the threshold
      const g = Math.max(0, (y - 18) / (h - 18)), lit = Math.max(0, 1 - dx / 11) * g;
      const c = [14 + lit * 190, 10 + lit * 120, 20 + lit * 50]; img.set(x, y, c); if (lit > 0.25) emi.set(x, y, [c[0], c[1] * 0.9, c[2]], 220);
    } else {
      const plank = Math.floor((x - 2) / 5), band = y === 20 || y === 21 || y === 36 || y === 37, gap = Math.abs(x - cx) < 0.6;
      let c = gap ? WD[0] : band ? [70, 74, 90] : (x - 2) % 5 === 0 ? WD[0] : (plank & 1) ? WD[2] : WD[1]; if (band && (x % 6 === 2)) c = [150, 156, 170];
      if (y < 16 && !band) c = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8];
      img.set(x, y, c);
      if (!plain) { const r = Math.hypot(x - cx, (y - 28) * 1.1); if (Math.abs(r - 5) < 0.9 || (Math.abs(x - cx) < 0.9 && Math.abs(y - 28) < 5) || (Math.abs(y - 28) < 0.9 && Math.abs(x - cx) < 5)) { img.set(x, y, [176, 116, 236]); emi.set(x, y, [130, 78, 190], 230); } }
    }
  }
  return (doorSprite[key] = { img, emi });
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

export function setupDungeonScene(R, map, PR = null, TA = null) {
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
  const stats = { props: 0, decals: 0, byRoom: {}, cur: 'corridor' };
  const prop = (s, x, y, o = {}) => {
    x = Math.round(x); y = Math.round(y); stats.props++; stats.byRoom[stats.cur] = (stats.byRoom[stats.cur] || 0) + 1;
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
  const decal = (img, x, y) => (stats.decals++, meshes.push(R.sprite(img, { kind: 2, x: Math.round(x), y: Math.round(y), ax: img.w >> 1, ay: img.h >> 1 })));
  const flameOn = (x, y, sortY, big, bk) => { const fr = big ? bigFlames : flames; const fm = R.sprite(fr[0], { kind: 1, x, y, ax: big ? 5 : 3, ay: big ? 14 : 10, sortY }); meshes.push(fm); anim.push({ m: fm, frames: fr, rate: 10, off: (x * 0.37) | 0 }); if (bk && bk.mesh && bk.hp !== undefined) bk.extra = [fm]; return fm; };

  // ---- wall fixtures. Light is what shapes these rooms, so it is rationed: the vats and the glowing windows
  // pool cyan, one fire per room answers them in amber, and the wall lanterns are few and low so the corners
  // fall away into the dark.
  const lastLan = new Map();
  const roomBelow = (tx, ty) => map.rooms.find((r) => tx >= r.x - 1 && tx <= r.x + r.w && ty + 1 >= r.y - 2 && ty + 1 < r.y + r.h);
  const TONE = { pens: 1, store: 1, chapel: 2, memory: 2 }, TCOL = [[0.5, 1.0, 0.55], [1.0, 0.66, 0.3], [0.72, 0.46, 1.0]];
  for (const [tx, ty] of faceCells(map)) {
    const F = labFeat(map, tx, ty), bx = tx * T + 8, by = (ty + 1) * T;
    if (F.win && F.glow && isFloor(tx, ty + 1)) light(bx, by + 8, 70, F.glow === 1 ? [0.3, 0.95, 0.85] : [0.7, 0.42, 1.0], 0.8, 0.06);
    if (F.drip && isFloor(tx, ty + 1)) emit.push({ k: 'drip', x: tx * T + 11, y: by + 2, h: 28 });
    if (labWallFeature(map, tx, ty) !== 'plain' || !isFloor(tx, ty + 2)) continue;
    const rm = roomBelow(tx, ty); if (!rm) continue;   // corridors carry their own bracket lanterns
    const prev = lastLan.get(ty) ?? -99; if (tx - prev < 11 || rand() > 0.5 || Math.abs(tx - rm.cx) < 3) continue;
    lastLan.set(ty, tx);
    const tone = TONE[rm.kind] || 0, lan = wallLantern(tone);
    const x = bx, y = by - 15;
    meshes.push(R.sprite(lan.img, { emi: lan.emi, x, y, ax: lan.ax, ay: lan.ay, sortY: by + 1 }));
    light(x, y + 12, 84, TCOL[tone], 0.75, 0.05);
  }

  // ---- per-room dressing. Every room gets two or three deliberate groups that say what it is, set against
  // the back wall or in one corner, and clean floor everywhere else. Nothing is sprinkled.
  const br = SP.brazier();
  let notes = 0;
  for (const r of map.rooms) {
    stats.cur = r.id + ':' + r.kind;
    const placed = []; // [x, y, halfWidth] footprints already taken in this room
    const doors = r.doors || [];
    const keepOut = [];  // [tx, ty, rx, ry] tile boxes nothing may stand in
    for (const c of r.captives || []) keepOut.push([c[0], c[1], 2, 2]);
    if (map.memory && map.memory.room === r) keepOut.push([map.memory.tx, map.memory.ty, 2, 2]);
    if (r === map.start && map.wokeAt) keepOut.push([map.wokeAt[0], map.wokeAt[1], 2, 2]);
    if (r === map.start && map.spawnAt) keepOut.push([map.spawnAt[0], map.spawnAt[1], 2, 2]);
    keepOut.push([r.cx, r.cy, r.isExit ? 4 : 2, r.isExit ? 3 : 2]);              // the centre lane stays open
    // launchers need a clear lane, plates and spikes a clear top
    for (const a of map.arrows || []) { const dx = a.dir === 'E' ? 1 : a.dir === 'W' ? -1 : 0, dy = dx ? 0 : 1; for (let k = 0; k <= (a.len || 6); k++) keepOut.push([a.tx + dx * k, a.ty + dy * k, 1, 1]); }
    for (const pl of map.plates || []) for (const [px, py] of pl.cells) keepOut.push([px, py, 1, 1]);
    for (const sp of map.spikes || []) if (sp.tx >= r.x && sp.tx < r.x + r.w && sp.ty >= r.y && sp.ty < r.y + r.h) keepOut.push([sp.tx, sp.ty, 1, 1]);
    if (map.key && map.key.room === r) keepOut.push([map.key.tx, map.key.ty, 3, 3]);
    if (r.chest) keepOut.push([r.chest[0], r.chest[1], 3, 3]);
    if (r.secret) { keepOut.push([r.secret[0], r.secret[1], 2, 2]); keepOut.push([r.secret[0] + 1, r.secret[1], 2, 2]); }   // nothing stands in front of the hollow wall
    if (r.isExit && map.stairAt) keepOut.push([map.stairAt[0], map.stairAt[1], 2, 2]);
    if (r === map.start && map.entryDoor) keepOut.push([map.entryDoor[0], map.entryDoor[1], 2, 3]);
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
      const got = prop(s, x, y, o); onPlaced(name, got, x, y); return got;
    };
    // columns along the north wall: the first floor row under a wall face
    const north = [];
    for (let tx = r.x + 1; tx < r.x + r.w - 1; tx++) for (let ty = r.y - 2; ty <= r.y + 3; ty++) if (isFloor(tx, ty) && cellAt(map, tx, ty - 1) === WALL) { north.push([tx, ty]); break; }
    // one bank of pieces shoulder to shoulder against the back wall, starting near fx (0..1 across the room).
    // `dir` -1 lays it leftward. Returns how many went down.
    const bank = (names, fx, count, gap = 4, dir = 1, again = true) => {
      const x0 = (r.x + r.w * fx) * T, cols = north.filter(([tx]) => (tx * T + 8 - x0) * dir >= 0).sort((a, b) => (a[0] - b[0]) * dir);
      let edge = -1e9, n = 0;
      for (const [tx, ty] of cols) {
        if (n >= count) break;
        const s = PR[names[n % names.length]]; if (!s) { n++; continue; }
        const x = tx * T + 8, hw = (s.w || 14) / 2; if (x * dir - hw < edge + gap) continue;
        if (put(s.name, x, ty * T + 9)) { edge = x * dir + hw; n++; }
      }
      // a broken-up back wall can leave the middle without room: start again from the far end
      if (n < Math.min(2, count) && again) n += bank(names.slice(n), dir > 0 ? 0 : 1, count - n, gap, dir, false);
      return n;
    };
    const at = (fx, fy) => [Math.round((r.x + r.w * fx) * T), Math.round((r.y + r.h * fy) * T)];
    // the room's one fire: an iron brazier, the amber answer to all the cyan
    const fire = (x, y) => {
      if (!free(x, y, 8)) return null;
      placed.push([x, y, 8]);
      const bz = prop({ ...br, name: 'brazier', r: 5, w: 14, h: 14, brk: 'brazier' }, x, y);
      const fm = flameOn(x, y - 12, y + 1, true, bz); const bl = light(x, y - 8, 210, [1.0, 0.52, 0.16], 2.8, 0.1); if (bz.hp !== undefined) { bz.L = bl; bz.extra = [fm]; }
      return bz;
    };
    // the fire goes on the side of the room with no doorway beside it, a third of the way up from the south wall
    const fireSide = () => { for (const [fx, fy] of [[0.76, 0.66], [0.24, 0.66], [0.76, 0.4], [0.24, 0.4], [0.66, 0.74], [0.34, 0.74]]) { const [x, y] = at(fx, fy); if (fire(x, y)) return true; } return false; };
    // things that need a flame, a note or a spill once they are down
    function onPlaced(name, got, x, y) {
      if (name === 'brazierTall') { flameOn(x, y - 34, y + 1, true, got); const L = light(x, y - 34, 180, [1.0, 0.5, 0.18], 1.7, 0.1); if (got.hp !== undefined) got.L = L; }
      if (name === 'coals') { flameOn(x, y - 14, y + 1, false, got); const L = light(x, y - 14, 170, [1.0, 0.5, 0.18], 1.8, 0.1); if (got.hp !== undefined) got.L = L; }
      if (name === 'furnace') { const L = light(x, y - 10, 180, [1.0, 0.5, 0.18], 1.9, 0.1); if (got.hp !== undefined) got.L = L; }
      if (name === 'vatBroken') decal(spill(ri(999), 24, 10), x + 3, y + 3);
      if ((name === 'desk' || name === 'lectern' || name === 'alchemyTable') && notes < 3 && r !== map.start && !r.note) { r.note = true; interact.push({ kind: 'note', id: notes++, x, y: y + 4, r: 22, label: 'Read the journal' }); light(x, y - 16, 44, [1.0, 0.9, 0.6], 0.55, 0.06); }
    }
    // a keeper's desk against the back wall: its chair pulled out, a few papers dropped beside it
    const station = (fx, dir = 1) => { const cols = north.filter(([tx]) => (tx - (r.x + r.w * fx)) * dir >= 0).sort((a, b) => (a[0] - b[0]) * dir); for (const [tx, ty] of cols) { const x = tx * T + 8, y = ty * T + 9; if (put('desk', x, y)) { put('chair', x - 5, y + 16); decal(papers(ri(999)), x + 14, y + 12); return true; } } return false; };

    // --- story pieces first, so nothing else takes their spot
    if (r === map.start && map.wokeAt) {
      const [tx, ty] = map.wokeAt, x = tx * T + 8, y = ty * T + 10, side = map.spawnAt && map.spawnAt[0] < tx ? 1 : -1;   // the fluid runs away from where the hero stands
      const s = PR.wokeVat; if (s) { placed.push([x, y, 20]); const w = prop(s, x, y, { fixed: true, flicker: 0.18 }); if (w.L) w.L.i = w.L.base = 1.3; }
      decal(spill(map.seed + 5, 46, 17), x + 2, y + 9);
      // what is left in the vat is still running out across the floor
      { const lf = leakFrames(map.seed + 3, 60, side), lm = R.sprite(lf[0].img, { emi: lf[0].emi, x: x + 2, y: y + 8, ax: 30, ay: 0, sortY: 3 }); meshes.push(lm);
        anim.push({ m: lm, frames: lf.map((f) => f.img), emis: lf.map((f) => f.emi), rate: 7, off: 0 });
        light(x + 2 + side * 6, y + 40, 90, [0.3, 1.0, 0.88], 0.9, 0.12); light(x + 2 + side * 16, y + 74, 100, [0.3, 1.0, 0.88], 1.05, 0.15);
        emit.push({ k: 'leak', x: x + 2 + side * 8, y: y + 6, len: 66 }); keepOut.push([tx + side, ty + 3, 2, 3]); }
      if (PR.shards) { prop(PR.shards, x - 12, y + 12, { noShadow: true, fixed: true }); prop(PR.shards, x + 16, y + 17, { noShadow: true, fixed: true, flip: true }); }
    }
    for (const cp of (map.captives || []).filter((c) => c.room === r)) {
      const tx = cp.tx, ty = cp.ty, x = tx * T + 8, y = ty * T + 10, cage = cp.kind === 'cage';
      const s = cage ? PR.rootCage : PR.rootVat;
      if (s) {
        placed.push([x, y, 22]);
        const bk = prop(s, x, y, { brk: cage ? 'captiveCage' : 'captiveVat', flicker: 0.08 });
        if (cage) bk.L = light(x, y - 20, 110, [1.0, 0.72, 0.4], 1.0, 0.08);
        bk.captive = true; bk.room = r; captives.push({ x, y, bk, room: r, tx, ty, req: cp.req !== false });
        put(cage ? 'chainPile' : 'valve', x + (cage ? 26 : -30), y + (cage ? 6 : 2), { force: true });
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
      for (const [ox, oy] of [[-26, -4], [26, -4], [-18, 14], [18, 14]]) put('candles', x + ox, y + oy, { force: true });
    }

    // --- the room by kind
    const K = r.kind, wide = r.w >= 26;
    let lit = false;
    if (K === 'vathall') {
      // the harvest: banks of vats under the pipes along the back wall, and the desk of whoever tends them
      if (r === map.start && map.wokeAt) {
        const fx = (map.wokeAt[0] + 0.5 - r.x) / r.w, gapT = 3.2 / r.w;
        // the keepers' desk at their end of the hall, and their fire, where two of the Choir stand warming their hands
        const kp = (map.keepers || [])[0], kl = kp ? kp[0] < map.wokeAt[0] : true;
        station(kl ? 0.03 : 0.97, kl ? 1 : -1);
        bank(['vat', 'vat', 'vatHusk'], fx - gapT, 3, 12, -1); bank(['vat', 'vat', 'vat'], fx + gapT, 3, 12, 1); if (kp) lit = !!fire((kp[0] + 1) * T + 8, (kp[1] - 1) * T + 12);
      } else { bank(['vat', 'vat', 'vatBroken', 'vat', 'vat'], 0.5 - 6.5 / r.w, 5, 12); station(0.86, -1); }
    } else if (K === 'lab') {
      // the benches: glassware and books in one run on the back wall, and one slab out on the floor with its lamp
      bank(['longBench', 'distiller', 'jarShelf', 'alchemyTable', 'bookshelfM'], 0.5 - (wide ? 6 : 4.5) / r.w, wide ? 5 : 4, 5);
      const [x, y] = at(0.27, 0.62); if (put('slab', x, y)) { put('lamp', x - 30, y - 6); put('stool', x + 30, y + 4); }
    } else if (K === 'chapel') {
      // the Choir's hall: a hooded Shepherd between banners and fires, pews in two files facing it
      const mid = north.length ? north.reduce((a, b) => (Math.abs(b[0] - r.cx) < Math.abs(a[0] - r.cx) ? b : a)) : null;
      if (r.isExit && map.exitDoor) { // the door on stands where the Shepherd would: banners and fires flank it instead
        const x = map.exitDoor[0] * T + 8, y = map.exitDoor[1] * T + 9, save = keepOut.splice(0, keepOut.length);
        for (const sx of [-1, 1]) { put('bannerM', x + sx * 32, y); if (put('brazierTall', x + sx * 56, y + 2)) lit = true; }
        keepOut.push(...save);
      } else if (mid) { const x = mid[0] * T + 8, y = mid[1] * T + 9; const save = keepOut.splice(0, keepOut.length); if (put('statue', x, y)) { for (const sx of [-1, 1]) { put('bannerM', x + sx * 26, y); if (put('brazierTall', x + sx * 50, y + 2)) lit = true; } } keepOut.push(...save); }
      const cols = r.isExit ? [r.x + 3.5, r.x + r.w - 3.5] : [r.cx - 3.5, r.cx + 4.5];
      for (const cxT of cols) for (let k = 0; k < 3; k++) put('pew', cxT * T, (r.y + 5 + k * 2) * T + 8);
    } else if (K === 'pens') {
      // the holding pens: a row of cages along the back wall, the feed and the gaoler's coals in one corner
      bank(['cage', 'smallCage', 'cage', 'hangCage'], 0.5 - 5 / r.w, 4, 8);
      for (const [fx, fy, sx] of [[0.8, 0.72, -1], [0.2, 0.72, 1]]) { const [x, y] = at(fx, fy); if (put('coals', x, y)) { lit = true; put('sacks', x - sx * 24, y + 8); put('bucket', x + sx * 2, y + 18); break; } }
    } else if (K === 'store') {
      if (r.role === 'treasure') {
        // a quiet reward: the chest on its own under candlelight (and whatever guards it)
        const [cx, cy] = r.chest || [r.cx, r.cy], x = (cx + 0.5) * T, y = (cy + 0.5) * T + 6;
        if (put('chest', x, y, { force: true })) { for (const ox of [-22, 22]) put('candelabra', x + ox, y - 8, { force: true }); light(x, y - 14, 150, [1.0, 0.72, 0.35], 1.4, 0.06); lit = true; }
        bank(['barrelStack', 'crateStack', 'sacks'], 0.5 - 3.5 / r.w, 3, 3);
      } else {
        // stores: one stack of barrels, crates and sacks along the back wall, one pile by the corner
        bank(['barrelStack', 'crateStack', 'crates2', 'sacks', 'barrel'], 0.5 - 5 / r.w, 5, 3);
        const [x, y] = at(0.2, 0.78); if (put('crate', x, y)) { put('sack', x + 20, y + 4); put('barrel', x - 2, y - 16); }
      }
    } else if (K === 'pump') {
      // the works: pumps and boilers piped into the back wall, and the furnace that drives them
      bank(['pump', 'boiler', 'pipes', 'tank'], (wide ? 0.3 : 0.5) - 5 / r.w, 4, 8);
      if (r.cavern) bank(['tank', 'pipes', 'boiler', 'pump'], 0.7 - 5 / r.w, 4, 8);
      for (const [fx, fy] of [[0.26, 0.4], [0.74, 0.4], [0.26, 0.3], [0.74, 0.3]]) { const [x, y] = at(fx, fy); if (put('furnace', x, y)) { lit = true; put('coalPile', x + 30, y + 6); put('anvil', x - 32, y + 6); break; } }
    } else if (K === 'memory') {
      // a reading room someone kept: shelves and a lectern behind the shard
      bank(['bookshelfM', 'lectern', 'bookshelf'], 0.5 - 3.5 / r.w, 3, 6); lit = true;
    }
    if (!lit) fireSide();
  }

  stats.cur = 'corridor';
  // hazards: spike tiles (animated by the game) and arrow slots on the wall faces
  const SF = spikeFrames(), AS = arrowSprites(), spikes = [], arrows = [];
  for (const sp of map.spikes || []) { const x = sp.tx * T + 8, y = sp.ty * T + 8; const m = R.sprite(SF[0].img, { x, y, ax: SF[0].ax, ay: SF[0].ay, sortY: 2 }); meshes.push(m); spikes.push({ ...sp, x, y, mesh: m, st: 0 }); }
  for (const a of map.arrows || []) {
    if (!a.dir || a.dir === 'S') { const x = a.tx * T + 8, y = a.ty * T - 13; meshes.push(R.sprite(AS.slot, { x, y, ax: 5, ay: 4, sortY: a.ty * T + 1 })); arrows.push({ ...a, dir: 'S', x, y, sx: x, sy: a.ty * T + 2, vx: 0, vy: 1, dist: a.len * T - 6, t: a.ph * 2.6 }); }
    else { const e = a.dir === 'E', x = e ? a.tx * T : (a.tx + 1) * T, y = a.ty * T + 12; meshes.push(R.sprite(AS.side, { x, y, ax: 0, ay: 11, flip: !e, sortY: a.ty * T + 3 })); arrows.push({ ...a, x: x + (e ? 4 : -4), y: y - 6, sx: x + (e ? 7 : -7), sy: a.ty * T + 11, vx: e ? 1 : -1, vy: 0, dist: a.len * T - 12, t: (a.ph % 1) * 2.6 }); }
  }
  // every launcher's lane is scored into the floor (a line of bronze studs from the slot to where the bolt
  // lands) and the slot itself glows faintly, so a gauntlet reads from across the room
  for (const a of arrows) {
    const n = Math.max(2, Math.round(a.dist / 8)), h = a.vx !== 0, im = new Img(h ? n * 8 : 4, h ? 4 : n * 8);
    for (let k = 0; k < n; k++) { const u = k * 8 + 2; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const edge = i === 0 || j === 0 || i === 3 || j === 3; if (edge && (i + j) % 3 === 0) continue; im.set(h ? u + i : i, h ? j : u + j, edge ? [20, 16, 22] : i === 1 && j === 1 ? [226, 170, 104] : [150, 100, 64]); } }
    meshes.push(R.sprite(im, { x: h ? (a.vx > 0 ? a.sx : a.sx - n * 8) : a.sx - 2, y: h ? a.sy - 4 : a.sy, ax: 0, ay: 0, sortY: 1 }));
    light(a.x, a.y + (h ? 0 : 6), 34, [1.0, 0.6, 0.3], 0.7, 0.08);
  }
  const plates = [];
  for (const pl of map.plates || []) plates.push({ id: pl.id, down: 0, cells: pl.cells.map(([tx, ty]) => { const x = tx * T + 8, y = ty * T + 8, m = R.sprite(AS.plate[0], { x, y, ax: 8, ay: 8, sortY: 2 }); meshes.push(m); return { x, y, mesh: m }; }) });

  // ---- the fallen district: ruined cottages stand in the open grounds, one to a ground at most, each
  // with a clear apron in front of its door. They are landmarks first; nothing else is set near them.
  if (map.biome === 'ward' && TA && TA.cottage) {
    const busy = new Set(), mark = (x, y, r = 3) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) busy.add((y + j) * map.w + x + i); };
    const pt = (q) => (Array.isArray(q) ? [q[0], q[1]] : q && q.tx != null ? [q.tx, q.ty] : q && q.x != null ? [q.x, q.y] : null);
    for (const list of [map.captives, map.spikes, map.plates, map.arrows, map.locks, map.keepers, [map.memory, map.key, map.wokeAt, map.spawnAt, map.stairAt]]) for (const q of list || []) { const c = pt(q); if (c) mark(c[0], c[1]); }
    for (const [px, py, pr] of solid) mark(Math.floor(px / T), Math.floor(py / T), 2 + Math.ceil(pr / T));
    let n = 0;
    for (const r of map.rooms) {
      if (r === map.start || n >= 7 || r.w < 26) continue;
      let best = null;
      for (let y = r.y + 4; y < r.y + r.h - 9 && !best; y++) for (let x = r.x + 4 + ri(6); x < r.x + r.w - 13; x += 3) {
        let ok = !(r.doors || []).some(([dx, dy]) => Math.abs(dx - (x + 4)) < 9 && Math.abs(dy - (y + 3)) < 8);
        for (let j = -1; j < 8 && ok; j++) for (let i = -1; i < 10; i++) if (!isFloor(x + i, y + j) || busy.has((y + j) * map.w + x + i)) { ok = false; break; }
        if (ok && !(Math.abs(x + 4 - r.cx) < 6 && Math.abs(y + 3 - r.cy) < 5)) { best = [x, y]; break; }
      }
      if (!best) continue;
      const s0 = TA.cottage[(r.id + n) % TA.cottage.length] || TA.ruin[n % 4]; if (!s0) continue;
      const hx = (best[0] + 4.5) * T, hy = (best[1] + 5) * T;
      const sw = Math.min(110, Math.round(s0.w * 0.8)), shImg = SP.shadowBlob(sw, Math.round(sw / 3.4));
      meshes.push(R.sprite(shImg, { kind: 2, x: hx + 4, y: hy, ax: sw >> 1, ay: shImg.h - 2 }));
      meshes.push(R.sprite(s0.img, { emi: s0.emi, x: hx, y: hy, ax: s0.ax, ay: s0.ay, flip: (r.id & 1) === 1 }));
      const half = Math.max(16, (s0.w >> 1) - 12);
      for (let o = -half; o <= half; o += 14) { solid.push([hx + o, hy - 8, 12]); solid.push([hx + o, hy - 26, 12]); }
      // the first three cottages hide cellar doors, each marked by the colour of its lamp
      const DOORS = [['vat', 'Cellar: the Holding Vats', 'Go down: free the captives', '#f2b154', [1.0, 0.7, 0.3]], ['cache', "Cellar: the Alchemist's Vault", 'Go down: the locked vault', '#f3d7a4', [1.0, 0.9, 0.5]], ['shrine', 'Cellar: the Orun Shrine', 'Go down: your stolen memory', '#d7b2f6', [0.8, 0.5, 1.0]]];
      if (n < 3) { const D = DOORS[n]; interact.push({ kind: 'descent', type: D[0], head: D[1], label: D[2], col: D[3], x: hx, y: hy + 6, r: 26 }); light(hx, hy - 4, 96, D[4], 1.25, 0.08); }
      else light(hx, hy - 4, 70, [1.0, 0.62, 0.32], 0.55, 0.06);
      mark(best[0] + 4, best[1] + 3, 6); n++;
    }
    stats.houses = n;
  }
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
      P2('chest', cx, top + 12); P2('candelabra', cx - 28, top + 6); P2('candelabra', cx + 28, top + 6); P2('crystals', q.x * T + 14, (q.y + q.h) * T - 8);
      L2(cx, top, 150, [1.0, 0.72, 0.35], 1.35, 0.06);
    } else {
      P2('lectern', cx, top + 10, { fixed: true }); P2('candles', cx - 22, top + 12); P2('candles', cx + 22, top + 12); P2('bookshelfM', q.x * T + 20, top + 4); P2('chestS', (q.x + q.w) * T - 16, (q.y + q.h) * T - 8);
      made.interact = { kind: 'lore', id: q.id, x: cx, y: top + 14, r: 24, label: 'Read the hidden page' }; interact.push(made.interact);
      L2(cx, top - 6, 130, [0.75, 0.5, 1.0], 1.3, 0.1);
    }
    return made;
  };
  let stair = null;
  if (map.exitDoor) {
    // chunk-built floors: the way on is a door in the exit room's back wall, and the hero came in by another
    const [dx, dy] = map.exitDoor, x = dx * T + 8, y = dy * T, im = doorSprite(false);
    const m = R.sprite(im.img, { emi: im.emi, x, y: y + 2, ax: 20, ay: 45, sortY: y + 2 }); meshes.push(m);
    stair = { x, y: y + 8, mesh: m, door: true }; light(x, y - 8, 90, [0.7, 0.4, 1.0], 0.7, 0.1);
    if (map.entryDoor) { const [ex, ey] = map.entryDoor, e2 = doorSprite(false, true); meshes.push(R.sprite(e2.img, { emi: e2.emi, x: ex * T + 8, y: ey * T + 2, ax: 20, ay: 45, sortY: ey * T + 2 })); }
  } else if (map.stairAt) { const x = map.stairAt[0] * T + 8, y = map.stairAt[1] * T + 8, im = stairSprite(false); const m = R.sprite(im.img, { emi: im.emi, x, y, ax: 15, ay: 11, sortY: 2 }); meshes.push(m); stair = { x, y, mesh: m }; light(x, y - 6, 70, [0.7, 0.4, 1.0], 0.5, 0.1); }
  // chasms: baked like brine, then drowned in a dark sheet per tile so they read as a drop into nothing
  // (a cold violet-black, never the flat black of a raised wall top), with a faint mote here and there
  const chasmSet = new Set(map.chasm || []);
  if (chasmSet.size) {
    const tiles = [0, 1, 2, 3].map((v) => { const im = new Img(T, T); for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const h = (x * 7 + y * 13 + v * 5) % 23; im.set(x, y, h === 0 ? [34, 22, 58] : (x + y + v) % 9 === 0 ? [16, 11, 30] : [9, 6, 18]); } return im; });
    for (const i of chasmSet) { const x = i % map.w, y = (i / map.w) | 0; meshes.push(R.sprite(tiles[(x * 3 + y * 5) % 4], { x: x * T, y: y * T, ax: 0, ay: 0, layer: -1, sortY: 0.5 })); }
  }
  const water = []; for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (map.cells[y * map.w + x] === 2 && !chasmSet.has(y * map.w + x)) water.push([x, y]);
  for (let k = 0; k < water.length; k += 6) { const [x, y] = water[k]; light(x * T + 8, y * T + 8, 40, [0.3, 0.9, 0.8], 0.25, 0.08); }
  // ---- corridors are kept clean: bracket lanterns on the side walls throwing amber pools to walk between,
  // and the odd copper pipe run along the foot of a wall. Nothing stands in the way.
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
    const lan = wallLantern(1), lastLan = new Map();
    const pipeImg = (len) => { const im = new Img(5, len); for (let y = 0; y < len; y++) { const br = y % 16 === 7 || y % 16 === 8, st = (y * 7) % 23 < 3;
      const cols = br ? [[40, 44, 58], [96, 104, 124], [134, 150, 164], [70, 80, 98], [40, 44, 58]] : [[22, 16, 22], st ? [64, 96, 76] : [124, 78, 56], [168, 112, 78], st ? [50, 74, 60] : [92, 56, 42], [22, 16, 22]];
      for (let x = 0; x < 5; x++) im.set(x, y, cols[x]); } for (let x = 0; x < 5; x++) { im.set(x, 0, [22, 16, 22]); im.set(x, len - 1, [22, 16, 22]); } return im; };
    const runs = new Map();   // side walls: 'W12' -> consecutive rows
    for (let y = 2; y < map.h - 2; y++) for (let x = 2; x < map.w - 2; x++) {
      if (!corr(x, y)) continue;
      const vert = isFloor(x, y - 1) && isFloor(x, y + 1), horiz = isFloor(x - 1, y) && isFloor(x + 1, y);
      for (const [side, sx] of [['W', -1], ['E', 1]]) {
        if (isFloor(x + sx, y) || !vert || !isFloor(x - sx, y) || !isFloor(x - 2 * sx, y) || !isFloor(x - 3 * sx, y)) continue;
        const key = side + x; (runs.get(key) || runs.set(key, []).get(key)).push(y);
        if (!ok(x, y)) continue;
        const prev = lastLan.get(key) ?? -99, any = [...lastLan.entries()].some(([k, v]) => k !== key && Math.abs(Number(k.slice(1)) - x) < 9 && Math.abs(v - y) < 5);
        if (y - prev >= 9 && !any && rand() < 0.6) {
          lastLan.set(key, y); const lx = sx < 0 ? x * T + 9 : (x + 1) * T - 10, ly = y * T + 12;
          // an iron bracket out of the wall, the lantern hanging from it
          const bkt = new Img(11, 2); for (let i = 0; i < 11; i++) { bkt.set(i, 0, [96, 104, 124]); bkt.set(i, 1, [40, 44, 58]); }
          meshes.push(R.sprite(bkt, { x: sx < 0 ? x * T : (x + 1) * T - 11, y: ly - lan.ay - 2, ax: 0, ay: 0, sortY: ly }));
          meshes.push(R.sprite(lan.img, { emi: lan.emi, x: lx, y: ly, ax: lan.ax, ay: lan.ay, sortY: ly }));
          light(lx - sx * 12, ly + 2, 140, [1.0, 0.62, 0.26], 1.5, 0.06);
        }
      }
    }
    // pipe runs down the foot of the longer side walls
    for (const [key, ys] of runs) {
      let a = 0;
      for (let i = 1; i <= ys.length; i++) if (i === ys.length || ys[i] !== ys[i - 1] + 1) {
        const n = i - a; if (n >= 5 && rand() < 0.5) { const x = Number(key.slice(1)), y0 = ys[a], len = n * T - 6, im = pipeImg(len);
          meshes.push(R.sprite(im, { x: key[0] === 'W' ? x * T + 1 : (x + 1) * T - 6, y: y0 * T + 3, ax: 0, ay: 0, sortY: y0 * T + 4 })); }
        a = i;
      }
    }
  }
  return { water, map, anim, lights, meshes, solid, breakables, interact, captives, stair, spikes, arrows, plates, emit, secrets: secretList, openSecret, stats, ambient: map.biome === 'ward' ? [0.62, 0.62, 0.7] : [0.45, 0.5, 0.66], camX: 0, camY: 0, hud: drawHud };
}
