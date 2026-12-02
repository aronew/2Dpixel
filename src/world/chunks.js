// Vaelora's chunk library for the chunk-and-socket floor generator (chunkgen.js).
//
// A chunk is a hand-shaped piece of floor plan covering one or more grid cells of CS x CS tiles.
// Every cell carries nine sockets (corners, edge mids, centre) holding a connection type; the
// generator only ever looks at sockets, the rasteriser only ever looks at the tile art. Sockets
// are derived from the art here, so the two can never disagree.
//
// Roles: entrance, exit, feature (counted, limited uses), filler (free use), path (corridors, one
// per open-edge mask), border (what the wave-function-collapse fill puts in the leftover cells).
import { mulberry32 } from '../art/rng.js';

export const CS = 10; // tiles per chunk cell
export const FLOOR = 0, WALL = 1, PIT = 2; // same values as art/terrain.js
export const CHASM = 3; // chunk art only: the rasteriser turns it into an unwalkable pit and lists it in map.chasm

// ---- connection rules. The type being placed decides: floors accept each other, walls accept
// floors and their own kind, liquid accepts only plain floor and is never reported on a corner.
export const CONNECTION_TYPES = {
  Cobble: { category: 'Floor', allowedFloors: ['Cobble'], allowedWalls: ['Bulwark', 'Brine'] },
  Flagstone: { category: 'Floor', baseValue: 'Cobble' }, // cosmetic variation: paved plazas
  Bulwark: { category: 'Wall', allowedFloors: ['Cobble'], allowedWalls: ['Bulwark'] }, // raised, black-topped rock
  Brine: { category: 'Wall', allowedFloors: ['Cobble'], allowedWalls: ['Brine'] }, // vat run-off
  Chasm: { category: 'Wall', allowedFloors: ['Cobble'], allowedWalls: ['Chasm'] }, // a drop into the dark; never touches brine
};
export const DEFAULT_CONNECTION = 'Cobble';

export const SOCKETS = { UpperLeft: [-1, -1], UpperCenter: [0, -1], UpperRight: [1, -1], MiddleLeft: [-1, 0], Center: [0, 0], MiddleRight: [1, 0], BottomLeft: [-1, 1], BottomCenter: [0, 1], BottomRight: [1, 1] };
// direction flags: Up 1, Right 2, Down 4, Left 8 (y grows downward, like the tile map)
export const DIRS = {
  Up: { d: [0, -1], s: 'UpperCenter', bit: 1, opp: 'Down' },
  Right: { d: [1, 0], s: 'MiddleRight', bit: 2, opp: 'Left' },
  Down: { d: [0, 1], s: 'BottomCenter', bit: 4, opp: 'Up' },
  Left: { d: [-1, 0], s: 'MiddleLeft', bit: 8, opp: 'Right' },
};
// Doorways and corridor arms are DOOR_W tiles wide, starting DOOR_O tiles along the cell edge.
export const DOOR_O = 3, DOOR_W = 4;

// ---- tile art helpers
function art(cw, ch) { return { cw, ch, w: cw * CS, h: ch * CS, t: new Uint8Array(cw * CS * ch * CS).fill(WALL) }; }
const at = (b, x, y) => (x < 0 || y < 0 || x >= b.w || y >= b.h ? WALL : b.t[y * b.w + x]);
function fill(b, x, y, w, h, v = FLOOR) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < b.w && Y < b.h) b.t[Y * b.w + X] = v; } }
const block = (b, x, y, w, h) => fill(b, x, y, w, h, WALL);
function corner(b, x, y, sx, sy, c) { for (let j = 0; j < c; j++) for (let i = 0; i < c - j; i++) fill(b, x + i * sx, y + j * sy, 1, 1, WALL); }
function chamfer(b, x, y, w, h, c) {
  corner(b, x, y, 1, 1, c); corner(b, x + w - 1, y, -1, 1, c); corner(b, x, y + h - 1, 1, -1, c); corner(b, x + w - 1, y + h - 1, -1, -1, c);
}
function pool(b, cx, cy, rx, ry) {
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const ex = (x + 0.5 - cx) / rx, ey = (y + 0.5 - cy) / ry;
    if (ex * ex + ey * ey <= 1 && at(b, x, y) === FLOOR) b.t[y * b.w + x] = PIT;
  }
}
// a brine channel across the chunk with gaps left as fords
function river(b, y0, fords) {
  for (let x = 0; x < b.w; x++) {
    if (fords.some(([fx, hw]) => Math.abs(x - fx) <= hw)) continue;
    const wob = Math.round(Math.sin(x * 0.45) * 1.2);
    for (let j = 0; j < 3; j++) if (at(b, x, y0 + wob + j) === FLOOR) b.t[(y0 + wob + j) * b.w + x] = PIT;
  }
}
const edgeTiles = (x0, y0, dir, inset = 0) => {
  const out = [];
  for (let k = 0; k < DOOR_W; k++) {
    if (dir === 'Up') out.push([x0 + DOOR_O + k, y0 + inset]);
    else if (dir === 'Down') out.push([x0 + DOOR_O + k, y0 + CS - 1 - inset]);
    else if (dir === 'Left') out.push([x0 + inset, y0 + DOOR_O + k]);
    else out.push([x0 + CS - 1 - inset, y0 + DOOR_O + k]);
  }
  return out;
};
// tiles of a cell's edge opening, in map space (used by the rasteriser to cut doorways)
export const doorTiles = (tileX, tileY, dir, inset = 0) => edgeTiles(tileX, tileY, dir, inset);

// ---- derive sockets and portal flags from the art
function finish(d) {
  const b = d.art, room = d.role !== 'path' && d.role !== 'border';
  const list = d.cellList || Array.from({ length: b.cw * b.ch }, (_, n) => [n % b.cw, (n / b.cw) | 0]);
  const has = (i, j) => list.some(([a, c]) => a === i && c === j);
  const blocked = new Set(d.blockedDoors || []);
  d.cw = b.cw; d.ch = b.ch; d.weight ??= 1;
  d.cells = list.map(([i, j]) => {
    const x0 = i * CS, y0 = j * CS, sockets = {};
    let portal = 0;
    const c4 = [at(b, x0 + 4, y0 + 4), at(b, x0 + 5, y0 + 4), at(b, x0 + 4, y0 + 5), at(b, x0 + 5, y0 + 5)];
    sockets.Center = c4.every((v) => v === PIT) ? 'Brine' : c4.every((v) => v === CHASM) ? 'Chasm' : c4.filter((v) => v === WALL).length >= 2 ? 'Bulwark' : d.paved ? 'Flagstone' : 'Cobble';
    for (const [name, [dx, dy]] of Object.entries(SOCKETS)) {
      if (!dx || !dy) continue; // corners: liquid is prohibited there, so it reads as floor
      sockets[name] = at(b, x0 + (dx < 0 ? 0 : CS - 1), y0 + (dy < 0 ? 0 : CS - 1)) === WALL ? 'Bulwark' : 'Cobble'; // liquid and void never sit on a corner point
    }
    for (const [dir, D] of Object.entries(DIRS)) {
      const outer = !has(i + D.d[0], j + D.d[1]);
      const edge = edgeTiles(x0, y0, dir).map(([x, y]) => at(b, x, y));
      let open;
      if (outer && room) {
        // walled rooms keep a ring; an outer edge is a potential doorway when the floor behind it is
        // clear. Open rooms (ring 0) are read like any other art: the edge is open where it is floor.
        open = d.ring ? !blocked.has(`${i},${j},${dir}`) && edgeTiles(x0, y0, dir, d.ring).every(([x, y]) => at(b, x, y) === FLOOR) : edge.every((v) => v === FLOOR);
      } else open = edge.every((v) => v === FLOOR);
      sockets[D.s] = open ? 'Cobble' : edge.every((v) => v === PIT) ? 'Brine' : edge.every((v) => v === CHASM) ? 'Chasm' : !outer && edge.every((v) => v !== WALL) ? 'Cobble' : 'Bulwark';
      if (outer && open) portal |= D.bit;
    }
    return { pos: [i, j], sockets, portal };
  });
  return d;
}
function mirrored(d) {
  const b = d.art, m = art(b.cw, b.ch);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) m.t[y * b.w + (b.w - 1 - x)] = b.t[y * b.w + x];
  const fx = (o) => ({ ...o, x: b.w - o.x });
  return { ...d, name: d.name + '_M', art: m, mirror: false,
    cellList: d.cellList && d.cellList.map(([i, j]) => [b.cw - 1 - i, j]),
    spawnAreas: d.spawnAreas && d.spawnAreas.map(fx), setPieces: d.setPieces && d.setPieces.map(fx) };
}

export const CHUNKS = [];
const add = (d) => { if (d.mirror) CHUNKS.push(finish(mirrored(d))); CHUNKS.push(finish(d)); };
// ---- Sizing follows the reference chunk set: big footprints (3x3 is the commonest large room, up
// to 4x4), and rooms that are mostly open at their edges, so neighbouring rooms run together and
// the leftover cells decide where the space ends (rock, or a brine shore). The share of open outer
// edges per footprint is the measured one. Only rooms that must control their doors keep a wall
// ring: the start, the gated halls, treasure and the oratory.
const OPEN_SHARE = { '1x2': 0.5, '2x1': 0.55, '2x2': 0.66, '2x3': 0.6, '3x2': 0.84, '3x3': 0.8, '3x4': 0.97, '4x2': 0.52, '4x3': 0.87, '4x4': 0.66 };
const RING = 2; // wall ring of a walled room (two tiles, so it never thins to a sliver beside open floor)
const pillars = (b, pts) => { for (const [x, y] of pts) block(b, x, y, 2, 2); };
const area = (type, chance, x, y, r = 4) => ({ type, chance, x, y, r });
function room(name, cw, ch, o, draw) {
  const b = art(cw, ch);
  fill(b, RING, RING, b.w - RING * 2, b.h - RING * 2);
  if (o.chamfer) chamfer(b, RING, RING, b.w - RING * 2, b.h - RING * 2, o.chamfer);
  if (draw) draw(b);
  add({ name, art: b, ring: RING, ...o });
}
// keep only floor that connects to the middle of the chunk
function prune(b) {
  let start = -1, best = 1e9;
  for (let i = 0; i < b.t.length; i++) if (b.t[i] === FLOOR) { const d = Math.abs((i % b.w) - b.w / 2) + Math.abs(((i / b.w) | 0) - b.h / 2); if (d < best) { best = d; start = i; } }
  const seen = new Uint8Array(b.t.length), q = [start]; seen[start] = 1;
  for (let h = 0; h < q.length; h++) { const c = q[h], x = c % b.w, y = (c / b.w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= b.w || Y >= b.h) continue; const n = Y * b.w + X; if (!seen[n] && b.t[n] === FLOOR) { seen[n] = 1; q.push(n); } } }
  for (let i = 0; i < b.t.length; i++) if (b.t[i] === FLOOR && !seen[i]) b.t[i] = WALL;
}
// An open room: floor to the chunk edge, with rock lobes closing some of its outer edges.
function cave(name, cw, ch, o, seed, draw) {
  const b = art(cw, ch), R = mulberry32(seed), share = OPEN_SHARE[`${cw}x${ch}`] ?? 0.7;
  fill(b, 0, 0, b.w, b.h);
  const edges = [];
  for (let i = 0; i < cw; i++) edges.push(['Up', i], ['Down', i]);
  for (let j = 0; j < ch; j++) edges.push(['Left', j], ['Right', j]);
  let closed = edges.filter(() => R() > share);
  if (edges.length - closed.length < 2) closed = closed.slice(0, edges.length - 2);
  const isClosed = (dir, k) => closed.some(([d, n]) => d === dir && n === k);
  for (const [dir, k] of closed) for (let t = 0; t < CS; t++) {
    const depth = 2 + (R() < 0.35 ? 1 : 0);
    if (dir === 'Up') fill(b, k * CS + t, 0, 1, depth, WALL); else if (dir === 'Down') fill(b, k * CS + t, b.h - depth, 1, depth, WALL);
    else if (dir === 'Left') fill(b, 0, k * CS + t, depth, 1, WALL); else fill(b, b.w - depth, k * CS + t, depth, 1, WALL);
  }
  // round off the corners where two closed edges meet
  if (isClosed('Up', 0) && isClosed('Left', 0)) corner(b, 0, 0, 1, 1, 5);
  if (isClosed('Up', cw - 1) && isClosed('Right', 0)) corner(b, b.w - 1, 0, -1, 1, 5);
  if (isClosed('Down', 0) && isClosed('Left', ch - 1)) corner(b, 0, b.h - 1, 1, -1, 5);
  if (isClosed('Down', cw - 1) && isClosed('Right', ch - 1)) corner(b, b.w - 1, b.h - 1, -1, -1, 5);
  if (draw) draw(b, R);
  prune(b);
  add({ name, art: b, ring: 0, role: 'filler', slot: 'roam', kind: 'roam', big: cw * ch >= 6, ...o });
}
// interior shapes for open rooms; all keep clear of the outer three tiles so edges stay passable
const DECO = [
  () => {},
  (b) => pillars(b, [[Math.round(b.w * 0.3) - 1, Math.round(b.h * 0.3) - 1], [Math.round(b.w * 0.7) - 1, Math.round(b.h * 0.3) - 1], [Math.round(b.w * 0.3) - 1, Math.round(b.h * 0.7) - 1], [Math.round(b.w * 0.7) - 1, Math.round(b.h * 0.7) - 1]]),
  (b, R) => block(b, (b.w >> 1) - 2, (b.h >> 1) - 1, 4, 2 + (R() < 0.5 ? 1 : 0)),
  (b, R) => pool(b, b.w * (0.35 + R() * 0.3), b.h * (0.4 + R() * 0.25), Math.min(8, b.w * 0.22), Math.min(4.5, b.h * 0.16)),
  (b, R) => { const n = 2 + Math.floor(R() * 3); for (let k = 0; k < n; k++) { const w = 3 + Math.floor(R() * 4), h = 2 + Math.floor(R() * 3); block(b, 4 + Math.floor(R() * Math.max(1, b.w - w - 8)), 4 + Math.floor(R() * Math.max(1, b.h - h - 8)), w, h); } },
  (b, R) => { pool(b, b.w * 0.3, b.h * 0.65, b.w * 0.14, b.h * 0.1); block(b, Math.round(b.w * 0.62), Math.round(b.h * 0.3), 3 + Math.floor(R() * 3), 2); },
];
// camps scale with the room: the reference spreads Small chances over 0.3 to 1.0
function camps(cw, ch, R) {
  const w = cw * CS, h = ch * CS, n = cw * ch, sm = [1, 0.7, 0.5, 0.4, 0.3], out = [];
  const at = (fx, fy) => [Math.round(w * fx), Math.round(h * fy)];
  if (n >= 12) out.push(area('Big', 1, ...at(0.3, 0.3), 5), area('Big', 1, ...at(0.7, 0.72), 5), area('Medium', 1, ...at(0.72, 0.28)), area('Medium', 1, ...at(0.26, 0.74)), area('Small', sm[Math.floor(R() * 5)], ...at(0.5, 0.5), 3));
  else if (n >= 8) out.push(area('Big', 1, ...at(0.5, 0.45), 5), area('Medium', 1, ...at(0.25, 0.72)), area('Small', sm[Math.floor(R() * 5)], ...at(0.76, 0.3), 3));
  else if (n >= 6) out.push(area('Big', 1, ...at(0.5, 0.5), 5), area('Small', sm[Math.floor(R() * 5)], ...at(0.22, 0.7), 3));
  else if (n >= 4) out.push(area('Medium', 1, ...at(0.5, 0.5)), area('Small', sm[Math.floor(R() * 5)], ...at(0.25, 0.75), 3));
  else out.push(area('Small', sm[Math.floor(R() * 3)], ...at(0.5, 0.5), 3));
  return out;
}

// ================================================================== entrances (walled)
// Floor 1 opens in the harvest hall: the hero climbs out of a shattered vat.
room('VatCradle', 2, 2, { role: 'entrance', kind: 'start', floors: [1, 1], chamfer: 1, theme: 'lab',
  setPieces: [{ prop: 'brokenVat', x: 10.5, y: 9.1 }, { prop: 'vat', x: 6.5, y: 4.6 }, { prop: 'vat', x: 14.5, y: 4.6 }] });
room('VatGallery', 3, 2, { role: 'entrance', kind: 'start', floors: [1, 1], chamfer: 1, theme: 'lab' }, (b) => pillars(b, [[8, 12], [20, 12]]));
room('VatWell', 2, 3, { role: 'entrance', kind: 'start', floors: [1, 1], chamfer: 1, theme: 'lab' }, (b) => block(b, 8, 18, 4, 2));
room('StairLanding', 2, 2, { role: 'entrance', kind: 'start', floors: [2, 99], weight: 2, chamfer: 1 });
room('StairHall', 3, 2, { role: 'entrance', kind: 'start', floors: [2, 99], chamfer: 1 }, (b) => pillars(b, [[9, 6], [19, 6], [9, 12], [19, 12]]));
room('StairWell', 2, 3, { role: 'entrance', kind: 'start', floors: [2, 99], chamfer: 1 });
room('StairCloister', 3, 3, { role: 'entrance', kind: 'start', floors: [2, 99], chamfer: 5 }, (b) => block(b, 13, 20, 4, 2));
room('LongLanding', 3, 1, { role: 'entrance', kind: 'start', floors: [2, 99], chamfer: 1 });
room('SluiceLanding', 2, 1, { role: 'entrance', kind: 'start', floors: [2, 99], chamfer: 1 });

// ================================================================== exits (guardian arena / boss)
room('StairSanctum', 3, 2, { role: 'exit', kind: 'exit', big: true, weight: 3, chamfer: 1, paved: true },
  (b) => pillars(b, [[7, 6], [21, 6], [7, 12], [21, 12]]));
room('GuardianRotunda', 3, 3, { role: 'exit', kind: 'exit', big: true, weight: 2, chamfer: 6, paved: true },
  (b) => pillars(b, [[9, 9], [19, 9], [9, 19], [19, 19]]));

// ================================================================== counted features
// Gated ambush halls: at most one of each per floor.
room('AmbushHall', 3, 2, { role: 'feature', slot: 'arena', kind: 'arena', big: true, maxUses: 1, weight: 3, chamfer: 1, paved: true },
  (b) => pillars(b, [[9, 6], [19, 6], [9, 12], [19, 12]]));
room('ChainGallery', 2, 2, { role: 'feature', slot: 'arena', kind: 'arena', big: true, maxUses: 1, weight: 2, chamfer: 1, paved: true },
  (b) => block(b, 8, 9, 4, 2));
room('CrucibleHall', 3, 3, { role: 'feature', slot: 'arena', kind: 'arena', big: true, maxUses: 1, weight: 2, chamfer: 5, paved: true },
  (b) => { pillars(b, [[8, 8], [20, 8], [8, 20], [20, 20]]); block(b, 13, 14, 4, 2); });
// Treasure: a chest on a candlelit dais. The oratory is a quiet room with nothing to fight.
room('ReliquaryVault', 1, 1, { role: 'feature', slot: 'treasure', kind: 'treasure', maxUses: 2, weight: 2 });
room('ReliquaryHall', 2, 1, { role: 'feature', slot: 'treasure', kind: 'treasure', maxUses: 1, weight: 1, chamfer: 1, paved: true });
room('ChoirOratory', 2, 2, { role: 'feature', slot: 'quiet', kind: 'quiet', maxUses: 1, weight: 2, chamfer: 1, paved: true, theme: 'crypt',
  setPieces: [{ prop: 'statue', x: 10.5, y: 5.6 }, { prop: 'violetBrazier', x: 6.5, y: 7.8 }, { prop: 'violetBrazier', x: 14.5, y: 7.8 }, { prop: 'candles', x: 8.5, y: 6.2 }, { prop: 'candles', x: 12.5, y: 6.2 }] });
room('Antechamber', 2, 1, { role: 'feature', slot: 'quiet', kind: 'quiet', maxUses: 1, weight: 1, chamfer: 1 });

// The floor's one huge open hall (counted): plateaus, and in the river cut a brine channel with fords.
[[4, 3, 3], [4, 4, 2], [3, 4, 1]].forEach(([cw, ch, n]) => { for (let v = 0; v < n; v++) {
  const R = mulberry32(900 + cw * 31 + ch * 7 + v);
  cave(`Cavern_${cw}x${ch}_${'abc'[v]}`, cw, ch, { role: 'feature', slot: 'cavern', cavern: true, maxUses: 1, weight: cw === 4 && ch === 3 ? 2 : 1, mirror: true, spawnAreas: camps(cw, ch, R) }, 500 + cw * 97 + ch * 13 + v,
    (b, Q) => { DECO[4](b, Q); if (v % 2 === 0) river(b, Math.round(b.h * 0.5), [[Math.round(b.w * 0.3), 2], [Math.round(b.w * 0.74), 2]]); else pool(b, b.w * 0.5, b.h * 0.52, b.w * 0.2, b.h * 0.14); });
} });

// ================================================================== fillers (open rooms with camps)
// Counts lean the way the reference's do: 2x2 and 3x3 carry the set, with a few long and tall ones.
[[2, 2, 10], [3, 3, 10], [3, 2, 4], [2, 1, 4], [1, 2, 3], [4, 2, 2], [2, 3, 2]].forEach(([cw, ch, n]) => { for (let v = 0; v < n; v++) {
  const seed = 100 + cw * 131 + ch * 17 + v * 7, R = mulberry32(seed + 1);
  const deco = cw * ch <= 2 ? DECO[0] : DECO[(v + cw) % DECO.length];
  cave(`Hollow_${cw}x${ch}_${'abcdefghij'[v]}`, cw, ch, { weight: cw * ch >= 9 ? 2 : 3, paved: v % 4 === 1, mirror: v % 3 === 0, spawnAreas: camps(cw, ch, R) }, seed, deco);
} });

// ================================================================== paths
// Every combination of open edges (15 masks), in four cuts: a plain passage, a widened gallery,
// a small plaza where a patrol may wait, and a passage with alcoves on its closed sides.
function pathArt(mask, cut) {
  const b = art(1, 1);
  fill(b, DOOR_O, DOOR_O, DOOR_W, DOOR_W);
  if (cut === 'Broad') { // a wide, cave-like passage: eight tiles across on every open arm
    fill(b, 1, 1, 8, 8); chamfer(b, 1, 1, 8, 8, 1);
    if (mask & 1) fill(b, 1, 0, 8, 1); if (mask & 2) fill(b, 9, 1, 1, 8); if (mask & 4) fill(b, 1, 9, 8, 1); if (mask & 8) fill(b, 0, 1, 1, 8);
    return b;
  }
  if (cut === 'Gallery') { fill(b, 2, 2, 6, 6); chamfer(b, 2, 2, 6, 6, 1); }
  if (cut === 'Crossing') { fill(b, 1, 1, 8, 8); chamfer(b, 1, 1, 8, 8, 2); }
  if (mask & 1) fill(b, DOOR_O, 0, DOOR_W, DOOR_O); else if (cut === 'Niche') fill(b, DOOR_O, 1, DOOR_W, 2);
  if (mask & 2) fill(b, DOOR_O + DOOR_W, DOOR_O, CS - DOOR_O - DOOR_W, DOOR_W); else if (cut === 'Niche') fill(b, 7, DOOR_O, 2, DOOR_W);
  if (mask & 4) fill(b, DOOR_O, DOOR_O + DOOR_W, DOOR_W, CS - DOOR_O - DOOR_W); else if (cut === 'Niche') fill(b, DOOR_O, 7, DOOR_W, 2);
  if (mask & 8) fill(b, 0, DOOR_O, DOOR_O, DOOR_W); else if (cut === 'Niche') fill(b, 1, DOOR_O, 2, DOOR_W);
  return b;
}
for (let m = 1; m < 16; m++) {
  const tag = m.toString(2).padStart(4, '0');
  add({ name: `Passage_${tag}`, role: 'path', mask: m, weight: 4, art: pathArt(m, 'Passage') });
  add({ name: `Gallery_${tag}`, role: 'path', mask: m, weight: 2, art: pathArt(m, 'Gallery') });
  add({ name: `Crossing_${tag}`, role: 'path', mask: m, weight: 1, paved: true, art: pathArt(m, 'Crossing'), spawnAreas: [area('Small', 0.4, 5, 5, 2)] });
  add({ name: `Niche_${tag}`, role: 'path', mask: m, weight: 2, art: pathArt(m, 'Niche') });
  // the reference's crossroads are mostly wide open: junctions favour the broad cut
  add({ name: `Broad_${tag}`, role: 'path', mask: m, weight: [0, 0, 2, 5, 8][[1, 2, 4, 8].filter((q) => m & q).length], art: pathArt(m, 'Broad') });
}

// ================================================================== borders (the WFC fill)
// What the wave-function collapse puts in the leftover cells. Solid rock dominates, as in the
// reference (500 + 300 + 150 for its plain pieces, folded into one here). The rest is brine:
//   Shore  a strip of floor that must hang off a room's open edge and falls away into brine
//   Deep   brine with no floor, which only ever continues a shore or another deep piece
// Each has every combination of brine on its other edges, so a lake can always be closed off and
// the fill cannot contradict itself. Fewer brine edges weigh more, which keeps lakes to a few cells.
// A nook is a storage closet that must hang off a doorway or an open edge.
add({ name: 'Bulwark', role: 'border', weight: 950, art: art(1, 1) });
const ORDER = ['Up', 'Right', 'Down', 'Left'];
// One border piece of liquid (PIT) or void (CHASM). `bits` are the edges the body runs out through.
// Bodies are rounded: a lobe reaches each open edge, so two adjacent open edges give a diagonal
// shoreline and a piece with none is a small rounded point of water.
function bodyArt(shoreDir, bits, tile, small) {
  const b = art(1, 1), n = [1, 2, 4, 8].filter((q) => bits & q).length;
  fill(b, 0, 0, CS, CS);
  const blob = (cx, cy, rx, ry) => { for (let y = 0; y < CS; y++) for (let x = 0; x < CS; x++) { const ex = (x + 0.5 - cx) / rx, ey = (y + 0.5 - cy) / ry; if (ex * ex + ey * ey <= 1) b.t[y * CS + x] = tile; } };
  blob(5, 5, small ? 2.3 : n ? 3.1 : 3.6, small ? 1.9 : n ? 3.1 : 3.0);
  for (const dir of ORDER) if (bits & DIRS[dir].bit) { const [cx, cy, rx, ry] = dir === 'Up' ? [5, 1, 3.3, 4.2] : dir === 'Down' ? [5, 9, 3.3, 4.2] : dir === 'Left' ? [1, 5, 4.2, 3.3] : [9, 5, 4.2, 3.3]; blob(cx, cy, rx, ry); }
  // two adjacent open edges: fill the corner between them, which makes the diagonal
  for (const [a, c, cx, cy] of [['Up', 'Right', 8, 2], ['Right', 'Down', 8, 8], ['Down', 'Left', 2, 8], ['Left', 'Up', 2, 2]]) if (bits & DIRS[a].bit && bits & DIRS[c].bit) blob(cx, cy, 3.2, 3.2);
  // everything that is not the body is rock, except the floor strip on the shore side
  const keep = (x, y) => shoreDir && (shoreDir === 'Up' ? y < 3 : shoreDir === 'Down' ? y > 6 : shoreDir === 'Left' ? x < 3 : x > 6);
  for (let y = 0; y < CS; y++) for (let x = 0; x < CS; x++) { const i = y * CS + x; if (keep(x, y)) b.t[i] = FLOOR; else if (b.t[i] !== tile) b.t[i] = WALL; }
  return b;
}
const bitCount = (m) => [1, 2, 4, 8].filter((q) => m & q).length;
// Weights keep the reference's order: straights and diagonals common, points rare, and void pieces at
// under half the weight of water ones (its water edges are 9 to 12, its void edges 4).
for (const [kind, tile, k] of [['Shore', PIT, 2.5], ['Ledge', CHASM, 1]]) for (const dir of ORDER) {
  for (let m = 0; m < 16; m++) {
    if (m & DIRS[dir].bit) continue;
    add({ name: `${kind}_${dir}_${m.toString(2).padStart(4, '0')}`, role: 'border', weight: [27, 27, 12, 6][bitCount(m)] * k, must: DIRS[dir].bit, mustOpen: true, art: bodyArt(dir, m, tile) });
  }
  add({ name: `${kind}Point_${dir}`, role: 'border', weight: 9 * k, must: DIRS[dir].bit, mustOpen: true, art: bodyArt(dir, 0, tile, true) });
}
for (const [kind, tile, k] of [['Deep', PIT, 1], ['Rift', CHASM, 2]]) for (let m = 0; m < 16; m++) add({ name: `${kind}_${m.toString(2).padStart(4, '0')}`, role: 'border', weight: [0.1, 0.6, 0.2, 0.1, 0.05][bitCount(m)] * k, art: bodyArt(null, m, tile) });
for (const dir of ORDER) {
  const b = art(1, 1);
  fill(b, 1, 1, 8, 8); chamfer(b, 1, 1, 8, 8, 2);
  for (const [x, y] of edgeTiles(0, 0, dir)) fill(b, x, y, 1, 1);
  add({ name: `Nook_${dir}`, role: 'border', kind: 'nook', weight: 30, must: DIRS[dir].bit, art: b, spawnAreas: [{ ...area('Custom', 0.3, 5, 5, 2), custom: 'Lurkers' }] });
}

export const byRole = (r) => CHUNKS.filter((c) => c.role === r);
