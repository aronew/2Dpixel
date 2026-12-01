// Builds a playable floor of the Vat Depths: bakes the lab terrain for a generated map and dresses
// every room by what it IS (vat hall, laboratory, Choir chapel, store room, pump room, the quiet
// room with the memory shard). Furniture hugs the walls and corners so the middle stays open for
// fighting. Also places the floor's story objects: the vat the hero woke in, the captives' vats and
// cages, the memory pedestal and the Alchemist's journal notes.
import { makeBreakable } from '../game/breakables.js';
import { bakeGround, bakeWalls, T, WALL_H, FLOOR, WALL, cellAt, labWallFeature } from '../art/terrain.js';
import * as SP from '../art/sprites.js';
import { Img } from '../art/img.js';
import { mulberry32, fbm, bayer } from '../art/rng.js';
import { drawHud } from '../render/hud.js';
import { faceCells } from '../world/dungeon.js';

// ---- small procedural sprites that belong to this biome
function wallLantern() {
  const rows = ['..ooo..', '.oMMMo.', '.oGgGo.', 'oGgLgGo', 'oGLLLGo', 'oGgLgGo', '.oGgGo.', '.oMMMo.', '..omo..', '...o...'];
  const pal = { o: [14, 12, 20], M: [78, 86, 104], m: [52, 58, 74], G: [60, 150, 80], g: [110, 210, 110], L: [210, 255, 190] };
  const img = new Img(7, rows.length), emi = new Img(7, rows.length);
  rows.forEach((r, y) => [...r].forEach((k, x) => { if (pal[k]) { img.set(x, y, pal[k]); if (k === 'G' || k === 'g' || k === 'L') emi.set(x, y, pal[k], 230); } }));
  return { img, emi, ax: 3, ay: rows.length };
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
  return (arrowSprites.c = { slot, arrow: { img: arrow, emi }, key: { img: key, emi: kemi } });
}

export function setupDungeonScene(R, map, PR = null) {
  const rand = mulberry32(map.seed * 7 + 3);
  const ri = (n) => Math.floor(rand() * n), pickOf = (a) => a[ri(a.length)];
  const ground = bakeGround(map);
  const meshes = [];
  meshes.push(R.sprite(ground, { x: 0, y: 0, ax: 0, ay: 0, layer: -1, sortY: 0, ctr: 0.72 }));
  for (const row of bakeWalls(map)) meshes.push(R.sprite(row.img, { x: 0, y: row.y0, ax: 0, ay: 0, sortY: row.sortY }));
  PR = PR || {};

  const anim = [], lights = [], solid = [], breakables = [], interact = [], captives = [];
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
    if (bk) { bk.cols = cols; bk.pname = s.name; breakables.push(bk); }
    const out = bk || { mesh: m };
    if (s.light && !o.noLight) { const L = light(x, y - Math.min(30, (s.h || 20) * 0.5), s.light[3], s.light.slice(0, 3), s.light[4], o.flicker ?? 0.03); if (bk) bk.L = L; out.L = L; }
    return out;
  };
  const decal = (img, x, y) => meshes.push(R.sprite(img, { kind: 2, x: Math.round(x), y: Math.round(y), ax: img.w >> 1, ay: img.h >> 1 }));
  const flameOn = (x, y, sortY, big, bk) => { const fr = big ? bigFlames : flames; const fm = R.sprite(fr[0], { kind: 1, x, y, ax: big ? 5 : 3, ay: big ? 14 : 10, sortY }); meshes.push(fm); anim.push({ m: fm, frames: fr, rate: 10, off: (x * 0.37) | 0 }); if (bk && bk.mesh && bk.hp !== undefined) bk.extra = [fm]; return fm; };

  // ---- wall fixtures: green lanterns between the windows and pipe runs
  const lan = wallLantern(); const lastLan = new Map();
  for (const [tx, ty] of faceCells(map)) {
    if (labWallFeature(map, tx, ty) !== 'plain' || !isFloor(tx, ty + 2)) continue;
    const prev = lastLan.get(ty) ?? -99; if (tx - prev < 5 || rand() > 0.6) continue;
    lastLan.set(ty, tx);
    const x = tx * T + 8, y = (ty + 1) * T - 9;
    meshes.push(R.sprite(lan.img, { emi: lan.emi, x, y, ax: lan.ax, ay: lan.ay, sortY: (ty + 1) * T + 1 }));
    light(x, y + 6, 130, [0.5, 1.0, 0.55], 1.15, 0.05);
  }

  // ---- per-room dressing
  const br = SP.brazier();
  let notes = 0;
  for (const r of map.rooms) {
    const placed = []; // [x, y, halfWidth] footprints already taken in this room
    const doors = r.doors || [];
    const keepOut = [];  // [tx, ty, rx, ry] tile boxes nothing may stand in
    if (r.captive) keepOut.push([r.captive[0], r.captive[1], 2, 2]);
    if (map.memory && map.memory.room === r) keepOut.push([map.memory.tx, map.memory.ty, 2, 2]);
    if (r === map.start && map.wokeAt) keepOut.push([map.wokeAt[0], map.wokeAt[1], 2, 2]);
    keepOut.push([r.cx, r.cy, r.isExit ? 4 : 2, r.isExit ? 3 : 2]);              // the centre lane stays open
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
      const s = PR.wokeVat; if (s) { placed.push([x, y, 20]); const w = prop(s, x, y, { fixed: true, flicker: 0.18 }); if (w.L) w.L.i = w.L.base = 0.9; }
      decal(spill(map.seed + 5, 46, 17), x + 2, y + 9); decal(spill(map.seed + 9, 22, 9), x + 22, y + 20);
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
    if (K === 'vathall') {
      // rows of harvesting vats under the pipes, the odd one dark or burst
      let last = -1e9, n = 0;
      for (const [tx, ty] of north) {
        const x = tx * T + 8; if (x < last + 40) continue;
        const roll = rand(), name = n % 5 === 3 ? pickOf(['pipes', 'boiler']) : roll < 0.14 ? 'vatBroken' : roll < 0.24 ? 'vatHusk' : 'vat';
        const got = put(name, x, ty * T + 9, { noLight: name === 'vat' && n % 2 === 1 });
        if (got) { last = x; n++; onPlaced(name, got, x, ty * T + 9); }
      }
      if (r.w >= 18 && r.h >= 12) for (const fx of [0.24, 0.76]) {
        const x = (r.x + r.w * fx) * T, y = (r.y + r.h * 0.56) * T;
        const got = put(rand() < 0.75 ? 'bigVat' : 'tank', x, y);
        if (got) cluster(x + (fx < 0.5 ? 22 : -22), y + 6, ['specimenJar', 'barrelBottles', 'flasks', 'valve', 'bucket'], 3);
      }
      for (const i of [2, 3]) { const [x, y] = corner(i); cluster(x, y, ['crates2', 'barrel', 'carboy', 'bucket', 'spilledBarrel', 'toolBucket'], 3); }
      if (rand() < 0.7) { const [x, y] = corner(ri(2)); cluster(x, y + 22, ['barrelBottles', 'valve', 'carboy'], 2); }
    } else if (K === 'lab') {
      wallRun(['longBench', 'jarShelf', 'distiller', 'desk', 'bookshelfM', 'alchemyTable', 'condenser', 'jarShelfS', 'bookshelf', 'distillerM'], 4);
      const lx = (r.x + r.w * 0.26) * T, rx = (r.x + r.w * 0.74) * T, my = (r.y + r.h * 0.58) * T;
      if (r.w >= 16) { if (put('slab', lx, my)) { put('lamp', lx - 30, my - 8); put('stool', lx + 30, my + 4); put('toolBucket', lx + 4, my + 16); } if (put('cauldron', rx, my)) cluster(rx + 20, my + 8, ['testTubes', 'burner', 'potions', 'mortar', 'flasks'], 3); }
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
      for (const i of [0, 1, 2, 3]) { const [x, y] = corner(i); cluster(x, y + (i < 2 ? 20 : 0), ['smallCage', 'sack', 'chainPile', 'bucket', 'crate', 'bonePile', 'hangCage'], 3); }
    } else if (K === 'store') {
      wallRun(['barrelStack', 'crateStack', 'crates2', 'sacks', 'jarShelfS', 'webCrate', 'barrel', 'urn', 'crate', 'firewood'], 2);
      for (const i of [0, 1, 2, 3]) { const [x, y] = corner(i); cluster(x, y + (i < 2 ? 20 : 0), ['crates2', 'barrel', 'sack', 'crate', 'sacks', 'wheelbarrow', 'webCrate', 'coalPile'], 4); }
      if (r.role === 'treasure') {
        // a quiet reward: the chest on its own under candlelight
        const x = (r.cx + 0.5) * T, y = (r.cy + 0.5) * T + 6; keepOut.length = 0;
        if (put('chest', x, y, { force: true })) { for (const [ox, oy] of [[-26, -6], [26, -6]]) put('candelabra', x + ox, y + oy, { force: true }); for (const [ox, oy] of [[-16, 12], [18, 12]]) put('candles', x + ox, y + oy, { force: true }); light(x, y - 14, 150, [1.0, 0.72, 0.35], 1.3, 0.06); }
      }
    } else if (K === 'pump') {
      wallRun(['tank', 'pump', 'boiler', 'pipes', 'valve', 'pump', 'boiler', 'crates2'], 8, 0.85);
      for (const i of [0, 1, 2, 3]) { const [x, y] = corner(i); cluster(x, y + (i < 2 ? 20 : 0), ['valve', 'bucket', 'barrel', 'toolBucket', 'chainPile', 'coalPile', 'rubble'], 3); }
      if (r.cavern) for (let k = 0; k < 6; k++) { const x = (r.x + 3 + rand() * (r.w - 6)) * T, y = (r.y + 3 + rand() * (r.h - 6)) * T; if (put(pickOf(['pump', 'boiler', 'pipes', 'tank']), x, y)) cluster(x + 20, y + 8, ['valve', 'bucket', 'barrel', 'rubble'], 2); }
    } else if (K === 'memory') {
      wallRun(['bookshelfM', 'bannerM', 'lectern', 'candelabra', 'bookshelf', 'bannerM', 'urn'], 6);
      for (const i of [2, 3]) { const [x, y] = corner(i); cluster(x, y, ['bookPile', 'scrollBox', 'urn', 'bookRow', 'candles'], 3); }
    }
    // warm braziers flank the middle of the big halls and the stair room
    if ((r.big || r.isExit) && K !== 'pump') for (const dx of [-3, 3]) {
      const x = (r.cx + dx) * T + 8, y = (r.y + 2) * T + 12; if (!free(x, y, 8)) continue;
      placed.push([x, y, 8]);
      const bz = prop({ ...br, name: 'brazier', r: 5, w: 14, h: 14, brk: 'brazier' }, x, y);
      const fm = flameOn(x, y - 12, y + 1, true, bz); const bl = light(x, y - 14, 190, [1.0, 0.48, 0.16], 1.6, 0.1); if (bz.hp !== undefined) { bz.L = bl; bz.extra = [fm]; }
    }
    // loose life on the open floor: fluid, drains, debris, a few props drifting off the walls
    const nP = 1 + ri(3);
    for (let i = 0; i < nP; i++) { const tx = r.x + 2 + ri(Math.max(1, r.w - 4)), ty = r.y + 3 + ri(Math.max(1, r.h - 5)); if (isFloor(tx, ty) && isFloor(tx + 1, ty) && isFloor(tx - 1, ty)) decal(K === 'vathall' || K === 'lab' || K === 'pump' ? spill(ri(999), 14 + ri(14), 6 + ri(4)) : SP.puddle(ri(999), 16 + ri(14), 7 + ri(4)), tx * T + 8, ty * T + 8); }
    if (rand() < 0.7) { const tx = r.x + 3 + ri(Math.max(1, r.w - 6)), ty = r.y + r.h - 3; if (isFloor(tx, ty) && isFloor(tx, ty + 1)) decal(SP.grate(), tx * T + 8, ty * T + 8); }
    const loose = { pens: ['chainPile', 'bonePile', 'debris', 'sack'], vathall: ['shards', 'debris', 'bucket', 'chainPile'], lab: ['bookPile', 'shards', 'stool', 'debris'], chapel: ['bonePile', 'candles', 'debris'], store: ['sack', 'crate', 'debris', 'barrel'], pump: ['rubble', 'debris', 'chainPile', 'bucket'], memory: ['bookPile', 'candles'] }[K] || ['debris'];
    for (let i = 0; i < 2 + ri(3); i++) { const x = (r.x + 1.5 + rand() * (r.w - 3)) * T, y = (rand() < 0.6 ? r.y + r.h - 1.4 - rand() * 1.5 : r.y + 2 + rand() * (r.h - 3)) * T; put(pickOf(loose), x, y); }
  }

  // hazards: spike tiles (animated by the game) and arrow slots on the wall faces
  const SF = spikeFrames(), AS = arrowSprites(), spikes = [], arrows = [];
  for (const sp of map.spikes || []) { const x = sp.tx * T + 8, y = sp.ty * T + 8; const m = R.sprite(SF[0].img, { x, y, ax: SF[0].ax, ay: SF[0].ay, sortY: 2 }); meshes.push(m); spikes.push({ ...sp, x, y, mesh: m, st: 0 }); }
  for (const a of map.arrows || []) { const x = a.tx * T + 8, y = a.ty * T - 9; meshes.push(R.sprite(AS.slot, { x, y, ax: 5, ay: 4, sortY: a.ty * T + 1 })); arrows.push({ ...a, x, y0: a.ty * T + 2, t: a.ph * 2.6 }); }
  let stair = null;
  if (map.stairAt) { const x = map.stairAt[0] * T + 8, y = map.stairAt[1] * T + 8, im = stairSprite(false); const m = R.sprite(im.img, { emi: im.emi, x, y, ax: 15, ay: 11, sortY: 2 }); meshes.push(m); stair = { x, y, mesh: m }; light(x, y - 6, 70, [0.7, 0.4, 1.0], 0.5, 0.1); }
  const water = []; for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (map.cells[y * map.w + x] === 2) water.push([x, y]);
  for (let k = 0; k < water.length; k += 6) { const [x, y] = water[k]; light(x * T + 8, y * T + 8, 40, [0.3, 0.9, 0.8], 0.25, 0.08); }
  return { water, map, anim, lights, meshes, solid, breakables, interact, captives, stair, spikes, arrows, camX: 0, camY: 0, hud: drawHud };
}
