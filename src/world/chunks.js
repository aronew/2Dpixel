// Vaelora's chunk library for the chunk-and-socket floor generator (chunkgen.js).
//
// A chunk is a hand-shaped piece of floor plan covering one or more grid cells of CS x CS tiles.
// Every cell carries nine sockets (corners, edge mids, centre) holding a connection type; the
// generator only ever looks at sockets, the rasteriser only ever looks at the tile art. Sockets
// are derived from the art here, so the two can never disagree.
//
// Roles: entrance, exit, feature (counted, limited uses), filler (free use), path (corridors, one
// per open-edge mask), border (what the wave-function-collapse fill puts in the leftover cells).
export const CS = 10; // tiles per chunk cell
export const FLOOR = 0, WALL = 1, PIT = 2; // same values as art/terrain.js

// ---- connection rules. The type being placed decides: floors accept each other, walls accept
// floors and their own kind, liquid accepts only plain floor and is never reported on a corner.
export const CONNECTION_TYPES = {
  Cobble: { category: 'Floor', allowedFloors: ['Cobble'], allowedWalls: ['Bulwark', 'Brine'] },
  Flagstone: { category: 'Floor', baseValue: 'Cobble' }, // cosmetic variation: paved plazas
  Bulwark: { category: 'Wall', allowedFloors: ['Cobble'], allowedWalls: ['Bulwark'] }, // raised, black-topped rock
  Brine: { category: 'Wall', allowedFloors: ['Cobble'], allowedWalls: ['Brine'] }, // vat run-off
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
export const doorTiles = (tileX, tileY, dir) => edgeTiles(tileX, tileY, dir);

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
    sockets.Center = c4.every((v) => v === PIT) ? 'Brine' : c4.filter((v) => v === WALL).length >= 2 ? 'Bulwark' : d.paved ? 'Flagstone' : 'Cobble';
    for (const [name, [dx, dy]] of Object.entries(SOCKETS)) {
      if (!dx || !dy) continue; // corners: liquid is prohibited there, so it reads as floor
      sockets[name] = at(b, x0 + (dx < 0 ? 0 : CS - 1), y0 + (dy < 0 ? 0 : CS - 1)) === WALL ? 'Bulwark' : 'Cobble';
    }
    for (const [dir, D] of Object.entries(DIRS)) {
      const outer = !has(i + D.d[0], j + D.d[1]);
      const edge = edgeTiles(x0, y0, dir).map(([x, y]) => at(b, x, y));
      let open;
      if (outer && room) {
        // rooms keep a wall ring; an outer edge is a potential doorway when the floor behind it is clear
        open = !blocked.has(`${i},${j},${dir}`) && edgeTiles(x0, y0, dir, 1).every(([x, y]) => at(b, x, y) === FLOOR);
      } else open = edge.every((v) => v === FLOOR);
      sockets[D.s] = open ? 'Cobble' : !outer && edge.every((v) => v === PIT) ? 'Brine' : !outer && edge.every((v) => v !== WALL) ? 'Cobble' : 'Bulwark';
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
// a walled room: the interior is open floor inside a one-tile ring, then `draw` shapes it
function room(name, cw, ch, o, draw) {
  const b = art(cw, ch);
  fill(b, 1, 1, b.w - 2, b.h - 2);
  if (o.chamfer) chamfer(b, 1, 1, b.w - 2, b.h - 2, o.chamfer);
  if (draw) draw(b);
  add({ name, art: b, ...o });
}
const pillars = (b, pts) => { for (const [x, y] of pts) block(b, x, y, 2, 2); };
const area = (type, chance, x, y, r = 4) => ({ type, chance, x, y, r });

// ================================================================== entrances
// Floor 1 opens in the harvest hall: the hero climbs out of a shattered vat.
room('VatCradle', 2, 2, { role: 'entrance', kind: 'start', floors: [1, 1], chamfer: 2, theme: 'lab',
  setPieces: [{ prop: 'brokenVat', x: 10.5, y: 9.1 }, { prop: 'vat', x: 5.5, y: 4.2 }, { prop: 'vat', x: 15.5, y: 4.2 }] });
room('StairLanding', 2, 2, { role: 'entrance', kind: 'start', floors: [2, 99], weight: 2, chamfer: 2 });
room('SluiceLanding', 2, 1, { role: 'entrance', kind: 'start', floors: [2, 99], chamfer: 2 });

// ================================================================== exits (guardian arena / boss)
room('StairSanctum', 3, 2, { role: 'exit', kind: 'exit', big: true, weight: 3, chamfer: 2, paved: true },
  (b) => pillars(b, [[7, 5], [21, 5], [7, 13], [21, 13]]));
room('GuardianRotunda', 3, 3, { role: 'exit', kind: 'exit', big: true, weight: 1, chamfer: 7, paved: true },
  (b) => pillars(b, [[9, 9], [19, 9], [9, 19], [19, 19]]));

// ================================================================== counted features
// Gated ambush halls: at most one of each per floor.
room('AmbushHall', 3, 2, { role: 'feature', slot: 'arena', kind: 'arena', big: true, maxUses: 1, weight: 3, chamfer: 2, paved: true },
  (b) => pillars(b, [[9, 6], [19, 6], [9, 12], [19, 12]]));
room('ChainGallery', 2, 2, { role: 'feature', slot: 'arena', kind: 'arena', big: true, maxUses: 1, weight: 2, chamfer: 2, paved: true },
  (b) => block(b, 8, 9, 4, 2));
// The floor's one huge open hall: raised plateaus, a brine river with two fords, several camps.
room('HarvestCavern', 4, 3, { role: 'feature', slot: 'cavern', kind: 'roam', big: true, cavern: true, maxUses: 1, weight: 3, chamfer: 4, mirror: true,
  spawnAreas: [area('Big', 1, 19, 9, 5), area('Big', 1, 19, 23, 5), area('Medium', 1, 34, 11), area('Medium', 1, 5, 21), area('Small', 0.7, 35, 26, 3)] },
  (b) => { block(b, 6, 5, 6, 4); block(b, 8, 9, 2, 2); block(b, 26, 5, 6, 3); block(b, 30, 8, 2, 3); block(b, 9, 22, 5, 3); block(b, 27, 22, 6, 3); block(b, 25, 23, 2, 2); river(b, 14, [[19, 2], [33, 1]]); });
room('DrainCavern', 4, 3, { role: 'feature', slot: 'cavern', kind: 'roam', big: true, cavern: true, maxUses: 1, weight: 2, chamfer: 5, mirror: true,
  spawnAreas: [area('Big', 1, 9, 8, 5), area('Big', 1, 31, 22, 5), area('Medium', 1, 31, 7), area('Medium', 1, 8, 23), area('Small', 0.5, 20, 4, 3)] },
  (b) => { pool(b, 20, 15, 8.5, 4.5); block(b, 18, 13, 4, 4); block(b, 5, 13, 4, 3); block(b, 31, 13, 4, 3); block(b, 14, 23, 5, 2); block(b, 22, 5, 5, 2); });
room('SunkenCistern', 3, 2, { role: 'feature', slot: 'roam', kind: 'roam', big: true, maxUses: 1, weight: 2, chamfer: 2,
  spawnAreas: [area('Medium', 1, 5, 10, 3), area('Small', 0.5, 25, 10, 3)] },
  (b) => pool(b, 15, 10, 8, 3.6));
room('SplitHall', 3, 2, { role: 'feature', slot: 'roam', kind: 'roam', big: true, maxUses: 1, weight: 2, chamfer: 2, paved: true,
  spawnAreas: [area('Medium', 1, 15, 5), area('Medium', 1, 15, 14), area('Small', 0.3, 4, 10, 3)] },
  (b) => { block(b, 6, 9, 7, 2); block(b, 17, 9, 7, 2); });
// Treasure: a chest on a candlelit dais. Quiet rooms: a breather with nothing in them.
room('ReliquaryVault', 1, 1, { role: 'feature', slot: 'treasure', kind: 'treasure', maxUses: 2, weight: 2, chamfer: 2 });
room('ReliquaryHall', 2, 1, { role: 'feature', slot: 'treasure', kind: 'treasure', maxUses: 1, weight: 1, chamfer: 2, paved: true });
room('ChoirOratory', 2, 2, { role: 'feature', slot: 'quiet', kind: 'quiet', maxUses: 1, weight: 2, chamfer: 2, paved: true, theme: 'crypt',
  setPieces: [{ prop: 'statue', x: 10.5, y: 5.2 }, { prop: 'violetBrazier', x: 6.5, y: 7.5 }, { prop: 'violetBrazier', x: 14.5, y: 7.5 }, { prop: 'candles', x: 8.5, y: 5.8 }, { prop: 'candles', x: 12.5, y: 5.8 }] });
room('Antechamber', 2, 1, { role: 'feature', slot: 'quiet', kind: 'quiet', maxUses: 1, weight: 1, chamfer: 2 });

// ================================================================== fillers (open rooms with camps)
// Camp chances follow the kit's spread: Medium and Big always spawn, Small ranges 0.3 to 1.0.
room('Cell', 1, 1, { role: 'filler', slot: 'roam', kind: 'roam', weight: 1, chamfer: 2, spawnAreas: [area('Small', 0.4, 5, 5, 2)] });
room('Barracks', 2, 1, { role: 'filler', slot: 'roam', kind: 'roam', weight: 3, chamfer: 2, spawnAreas: [area('Small', 1, 10, 5, 3)] });
room('Chamber', 2, 2, { role: 'filler', slot: 'roam', kind: 'roam', weight: 4, chamfer: 2,
  spawnAreas: [area('Medium', 1, 10, 9), area('Small', 0.5, 5, 15, 3)] });
room('PillarChamber', 2, 2, { role: 'filler', slot: 'roam', kind: 'roam', weight: 3, chamfer: 2, paved: true,
  spawnAreas: [area('Medium', 1, 10, 10), area('Small', 0.4, 15, 4, 3)] },
  (b) => pillars(b, [[5, 5], [13, 5], [5, 13], [13, 13]]));
room('PoolChamber', 2, 2, { role: 'filler', slot: 'roam', kind: 'roam', weight: 2, chamfer: 2, mirror: true,
  spawnAreas: [area('Medium', 1, 12, 7), area('Small', 0.3, 14, 15, 3)] },
  (b) => pool(b, 6, 14.5, 4.2, 2.6));
room('DaisChamber', 2, 2, { role: 'filler', slot: 'roam', kind: 'roam', weight: 2, chamfer: 2,
  spawnAreas: [area('Small', 1, 5, 6, 3), area('Small', 0.7, 15, 14, 3)] },
  (b) => block(b, 8, 9, 4, 3));
room('LongHall', 3, 1, { role: 'filler', slot: 'roam', kind: 'roam', weight: 2, chamfer: 2,
  spawnAreas: [area('Small', 1, 8, 5, 3), area('Small', 0.5, 22, 5, 3)] });
room('GreatHall', 3, 2, { role: 'filler', slot: 'roam', kind: 'roam', big: true, weight: 2, chamfer: 2, paved: true,
  spawnAreas: [area('Big', 1, 15, 9, 5), area('Small', 0.7, 5, 15, 3)] },
  (b) => pillars(b, [[8, 4], [20, 4]]));
room('Stack', 1, 2, { role: 'filler', slot: 'roam', kind: 'roam', weight: 1, chamfer: 2, spawnAreas: [area('Small', 0.7, 5, 13, 3)] });
room('TallHall', 2, 3, { role: 'filler', slot: 'roam', kind: 'roam', big: true, weight: 1, chamfer: 2,
  spawnAreas: [area('Medium', 1, 10, 8), area('Small', 0.5, 10, 23, 3), area('Small', 0.3, 5, 15, 3)] },
  (b) => { block(b, 5, 14, 3, 2); block(b, 12, 14, 3, 2); });
// An L-shaped hall: three cells, the fourth stays free for whatever the generator puts there.
(() => {
  const b = art(2, 2);
  fill(b, 1, 1, 8, 18); fill(b, 1, 11, 18, 8);
  corner(b, 1, 1, 1, 1, 2); corner(b, 8, 1, -1, 1, 2); corner(b, 1, 18, 1, -1, 2); corner(b, 18, 18, -1, -1, 2); corner(b, 18, 11, -1, 1, 2);
  add({ name: 'ElbowHall', art: b, role: 'filler', slot: 'roam', kind: 'roam', weight: 2, mirror: true, cellList: [[0, 0], [0, 1], [1, 1]],
    spawnAreas: [area('Medium', 1, 6, 14), area('Small', 0.5, 5, 4, 3)] });
})();

// ================================================================== paths
// Every combination of open edges (15 masks), in four cuts: a plain passage, a widened gallery,
// a small plaza where a patrol may wait, and a passage with alcoves on its closed sides.
function pathArt(mask, cut) {
  const b = art(1, 1);
  fill(b, DOOR_O, DOOR_O, DOOR_W, DOOR_W);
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
}

// ================================================================== borders (the WFC fill)
// Solid rock dominates (the kit's 500 + 300 + 150 for the plain pieces, folded into one). The rare
// pieces are a storage nook that must hang off an unused doorway, and a sump: a brine pool glinting
// inside the rock mass.
add({ name: 'Bulwark', role: 'border', weight: 950, art: art(1, 1) });
add({ name: 'Sump', role: 'border', weight: 12, art: sump() });
function sump() { const b = art(1, 1); fill(b, 2, 3, 6, 4); pool(b, 5, 5, 3.2, 2.1); for (let i = 0; i < b.t.length; i++) if (b.t[i] === FLOOR) b.t[i] = WALL; return b; }
for (const dir of Object.keys(DIRS)) {
  const b = art(1, 1);
  fill(b, 1, 1, 8, 8); chamfer(b, 1, 1, 8, 8, 2);
  for (const [x, y] of edgeTiles(0, 0, dir)) fill(b, x, y, 1, 1);
  add({ name: `Nook_${dir}`, role: 'border', kind: 'nook', weight: 90, must: DIRS[dir].bit, art: b, spawnAreas: [area('Small', 0.3, 5, 5, 2)] });
}

export const byRole = (r) => CHUNKS.filter((c) => c.role === r);
