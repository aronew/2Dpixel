// Procedural Spire floors.
//
// generateFloor builds a floor from chunks (world/chunks.js) with the chunk-and-socket pipeline in
// world/chunkgen.js, then rasterises the placed chunks into the tile map the rest of the game
// uses. Everything not carved is raised, unwalkable ground (drawn as dark wall tops with trim).
// Returns the tile map plus room metadata used for encounters and set dressing.
import { FLOOR, WALL, PIT } from '../art/terrain.js';
import { mulberry32 } from '../art/rng.js';
import { CS, DIRS, doorTiles } from './chunks.js';
import { generateChunks, populate, GenFail } from './chunkgen.js';

// The recipe for one Spire floor: a main line from the entrance through a handful of rooms to the
// exit, side branches that end in treasure or a quiet room, a couple of loops, then the WFC fill.
// The main line always holds the floor's cavern and its gated ambush hall(s); the rest is open
// ground with roaming camps.
export function floorRecipe(floor = 1) {
  const branch = (o) => ({ type: 'LinearRegion', from: 'placed', featureMin: 0, featureMax: 1, featureMinDistance: 0, featureMaxDistance: 2, fill: 'roam', ...o });
  return {
    grid: { w: 14, h: 10 }, floor, maxTries: 60,
    steps: [
      { type: 'LinearRegion', featureMin: floor >= 3 ? 5 : 4, featureMax: floor >= 3 ? 6 : 5, featureMinDistance: 0, featureMaxDistance: 2,
        require: floor >= 3 ? ['arena', 'arena', 'cavern'] : ['arena', 'cavern'], fill: 'roam', openWith: 'roam', exit: true },
      branch({ end: ['treasure'] }),
      branch({ end: ['treasure'], optional: true }),
      branch({ end: ['quiet'], optional: true }),
      branch({ featureMin: 1, optional: true }),
      { type: 'ConnectChunks', count: 2, maxDistance: 3, optional: true },
      { type: 'WFC' },
    ],
  };
}

const ROOM_ROLES = new Set(['entrance', 'exit', 'feature', 'filler']);

// Stamp the placed chunks into a tile map and derive the room list from them.
function rasterise(S, seed, floor) {
  const ox = 2, oy = 3, W = S.w * CS + ox * 2, H = S.h * CS + oy * 2;
  const cells = new Uint8Array(W * H).fill(WALL);
  const get = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? WALL : cells[y * W + x]);
  for (const p of S.placed) {
    const b = p.chunk.art;
    for (const c of p.chunk.cells) for (let j = 0; j < CS; j++) for (let i = 0; i < CS; i++)
      cells[(oy + (p.ay + c.pos[1]) * CS + j) * W + ox + (p.ax + c.pos[0]) * CS + i] = b.t[(c.pos[1] * CS + j) * b.w + c.pos[0] * CS + i];
  }
  // Open rooms, corridors and shores simply run together wherever their art meets. Walled rooms
  // need their ring cut: a doorway opens where the neighbour offers an open edge and is a corridor
  // or a nook, or a room the generator linked to this one. A gated room (ambush hall, exit) gets a
  // single doorway per neighbouring room so its gates stay readable.
  const cellAtGrid = (x, y) => { if (x < 0 || y < 0 || x >= S.w || y >= S.h) return null; const q = S.placed[S.occ[y * S.w + x]]; const c = q && q.chunk.cells.find((k) => q.ax + k.pos[0] === x && q.ay + k.pos[1] === y); return c ? { q, c } : null; };
  const isRoom = (q) => ROOM_ROLES.has(q.role), gated = (q) => q.chunk.kind === 'arena' || q.chunk.kind === 'exit';
  const cut = (q, x, y, dir) => { for (let k = 0; k < (q.chunk.ring || 1); k++) for (const [tx, ty] of doorTiles(ox + x * CS, oy + y * CS, dir, k)) if (cells[ty * W + tx] === WALL) cells[ty * W + tx] = FLOOR; };
  const joins = new Map(); // room pair -> facing edges
  for (const p of S.placed) for (const c of p.chunk.cells) for (const [dir, D] of Object.entries(DIRS)) {
    if (!(c.portal & D.bit)) continue;
    const x = p.ax + c.pos[0], y = p.ay + c.pos[1], n = cellAtGrid(x + D.d[0], y + D.d[1]);
    if (!n || !(n.c.portal & DIRS[D.opp].bit)) continue;
    if (!(isRoom(p) && isRoom(n.q))) { if (p.chunk.ring || p.chunk.kind === 'nook') cut(p, x, y, dir); continue; }
    if (!p.chunk.ring && !n.q.chunk.ring) continue; // two open rooms: nothing to cut
    if (p.idx > n.q.idx || !S.links.has(p.idx + '|' + n.q.idx)) continue;
    const k = p.idx + '|' + n.q.idx; if (!joins.has(k)) joins.set(k, { a: p, b: n.q, edges: [] });
    joins.get(k).edges.push([x, y, dir, x + D.d[0], y + D.d[1], D.opp]);
  }
  for (const { a, b, edges } of joins.values()) {
    const open = gated(a) || gated(b) ? [edges[edges.length >> 1]] : edges;
    for (const [x, y, dir, nx, ny, opp] of open) { cut(a, x, y, dir); cut(b, nx, ny, opp); }
  }
  // remove 1-tile wall slivers so walls read as solid masses
  for (let pass = 0; pass < 2; pass++) for (let y = 3; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    if (get(x, y) !== WALL) continue;
    if ((get(x, y - 1) !== WALL && get(x, y + 1) !== WALL) || (get(x - 1, y) !== WALL && get(x + 1, y) !== WALL)) cells[y * W + x] = FLOOR;
  }

  // ---- rooms
  const rooms = [];
  const nearestFloor = (cx, cy) => { for (let r = 0; r < 8; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (get(cx + i, cy + j) === FLOOR) return [cx + i, cy + j]; return [cx, cy]; };
  for (const p of S.placed) {
    const ch = p.chunk;
    if (!ROOM_ROLES.has(p.role) && ch.kind !== 'nook') continue;
    const g = ch.ring || 1, x = ox + p.ax * CS + g, y = oy + p.ay * CS + g, w = ch.cw * CS - g * 2, h = ch.ch * CS - g * 2;
    const [cx, cy] = nearestFloor(x + (w >> 1), y + (h >> 1));
    const role = ch.kind === 'nook' ? 'nook' : ch.kind;
    rooms.push({ x, y, w, h, cx, cy, big: !!ch.big, cavern: !!ch.cavern, role, chunk: ch.name, theme: ch.theme, placed: p.idx, open: !ch.ring && ch.kind !== 'nook',
      setPieces: (ch.setPieces || []).map((q) => ({ prop: q.prop, x: (x - g + q.x) * 16, y: (y - g + q.y) * 16 })) });
  }
  rooms.sort((a, b) => (b.role === 'start') - (a.role === 'start'));
  rooms.forEach((r, i) => { r.id = i; });
  const start = rooms[0], exit = rooms.find((r) => r.role === 'exit');
  if (!start || start.role !== 'start' || !exit) throw new GenFail('missing start or exit');

  // ---- everything must be reachable from the start; sealed-off floor goes back to rock
  const seen = new Uint8Array(W * H), q = [start.cy * W + start.cx]; seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + dy) * W + x + dx; if (!seen[n] && get(x + dx, y + dy) === FLOOR) { seen[n] = 1; q.push(n); } } }
  for (const r of rooms) if (!seen[r.cy * W + r.cx]) throw new GenFail('room ' + r.chunk + ' is cut off');
  for (let i = 0; i < W * H; i++) if (cells[i] === FLOOR && !seen[i]) cells[i] = WALL;

  // ---- doorways: floor cells just outside each room rectangle (where gates rise)
  for (const r of rooms) {
    r.doors = [];
    for (let x = r.x; x < r.x + r.w; x++) { if (get(x, r.y - 1) === FLOOR) r.doors.push([x, r.y - 1]); if (get(x, r.y + r.h) === FLOOR) r.doors.push([x, r.y + r.h]); }
    for (let y = r.y; y < r.y + r.h; y++) { if (get(r.x - 1, y) === FLOOR) r.doors.push([r.x - 1, y]); if (get(r.x + r.w, y) === FLOOR) r.doors.push([r.x + r.w, y]); }
    r.depth = Math.hypot(r.cx - start.cx, r.cy - start.cy) / Math.hypot(W, H);
    r.isExit = r === exit;
    r.cleared = !(r.role === 'arena' || r.role === 'exit');
  }

  // ---- paved plazas (the Flagstone variation) and camps
  const zones = [];
  for (const p of S.placed) {
    if (!p.chunk.paved) continue;
    const x = ox + p.ax * CS, y = oy + p.ay * CS, room = p.role !== 'path';
    zones.push(room ? { x: x + 3, y: y + 3, w: p.chunk.cw * CS - 6, h: p.chunk.ch * CS - 6, mat: 'flag' } : { x: x + 2, y: y + 2, w: 6, h: 6, mat: 'flag' });
  }
  // corridor cells, for set dressing: which cut, and which sides are closed (alcoves sit there)
  const corridors = S.placed.filter((p) => p.role === 'path').map((p) => ({ x: ox + p.ax * CS, y: oy + p.ay * CS, cut: p.chunk.name.split('_')[0], mask: p.chunk.mask }));
  const spawns = populate(S, seed, floor).map((c) => {
    const p = S.placed[c.placed];
    return { x: (ox + p.ax * CS + c.area.x) * 16, y: (oy + p.ay * CS + c.area.y) * 16, r: c.area.r * 16, type: c.type, group: c.group, enemies: c.enemies };
  });
  return { w: W, h: H, cells, seed, rooms, start, exit, zones, spawns, corridors, gen: 'chunks', attempts: S.attempts, chunks: S.placed.map((p) => ({ name: p.chunk.name, role: p.role, at: [p.ax, p.ay] })) };
}

export function generateFloor(seed = 1, opts = {}) {
  if (opts.legacy) return generateFloorLegacy(seed, opts);
  const floor = opts.floor || 1;
  try { return generateChunks(seed, floorRecipe(floor), (S) => rasterise(S, seed, floor)); }
  catch (e) { if (!(e instanceof GenFail)) throw e; console.warn(e.message + ' (seed ' + seed + '); using the room generator'); return generateFloorLegacy(seed, opts); }
}

// The earlier rooms-and-corridors generator. Kept as the fallback (and behind ?gen=rooms).
export function generateFloorLegacy(seed = 1, opts = {}) {
  const R = mulberry32(seed);
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const W = opts.w || 140, H = opts.h || 104;
  const cells = new Uint8Array(W * H).fill(WALL);
  const set = (x, y, v) => { if (x > 1 && y > 2 && x < W - 2 && y < H - 2) cells[y * W + x] = v; };
  const get = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? WALL : cells[y * W + x]);

  // ---- rooms (rejection sampling with margins)
  const rooms = [];
  const want = opts.rooms || 13;
  for (let tries = 0; tries < 600 && rooms.length < want; tries++) {
    const cavern = rooms.length === 1 && tries < 400; // every floor gets one huge open cavern
    const big = cavern || (rooms.length === 0 ? false : R() < 0.35);
    const w = cavern ? ri(36, 44) : big ? ri(22, 30) : ri(14, 20), h = cavern ? ri(26, 32) : big ? ri(15, 20) : ri(11, 15);
    const x = ri(3, W - w - 4), y = ri(4, H - h - 4);
    if (rooms.some((r) => x < r.x + r.w + 3 && x + w + 3 > r.x && y < r.y + r.h + 4 && y + h + 4 > r.y)) continue;
    rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1), big, cavern, id: rooms.length });
  }
  for (const r of rooms) for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) set(r.x + i, r.y + j, FLOOR);

  // ---- connections: Prim MST over room centres + ~25% extra loop edges
  const dist = (a, b) => Math.hypot(a.cx - b.cx, (a.cy - b.cy) * 1.2);
  const inTree = new Set([0]); const edges = [];
  while (inTree.size < rooms.length) {
    let best = null;
    for (const i of inTree) for (let j = 0; j < rooms.length; j++) if (!inTree.has(j)) {
      const d = dist(rooms[i], rooms[j]); if (!best || d < best[2]) best = [i, j, d];
    }
    inTree.add(best[1]); edges.push(best);
  }
  const extra = [];
  for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) if (!edges.some((e) => (e[0] === i && e[1] === j) || (e[0] === j && e[1] === i))) extra.push([i, j, dist(rooms[i], rooms[j])]);
  extra.sort((a, b) => a[2] - b[2]);
  for (const e of extra.slice(0, Math.ceil(rooms.length * 0.25))) if (R() < 0.7) edges.push(e);

  const carve = (x0, y0, x1, y1, wid) => {
    const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
    let x = x0, y = y0;
    const stamp = () => { for (let j = 0; j < wid; j++) for (let i = 0; i < wid; i++) set(x + i - (wid >> 1), y + j - (wid >> 1), FLOOR); };
    while (x !== x1) { stamp(); x += dx; } while (y !== y1) { stamp(); y += dy; } stamp();
  };
  for (const [a, b] of edges) {
    const A = rooms[a], B = rooms[b], wid = R() < 0.5 ? 3 : 4;
    if (R() < 0.5) { carve(A.cx, A.cy, B.cx, A.cy, wid); carve(B.cx, A.cy, B.cx, B.cy, wid); }
    else { carve(A.cx, A.cy, A.cx, B.cy, wid); carve(A.cx, B.cy, B.cx, B.cy, wid); }
  }

  // ---- break the rectangles: chamfered corners and wall alcoves
  for (const r of rooms) {
    if (R() < 0.7) {
      const c = R() < 0.5 ? 2 : 3;
      for (const [cx, cy, sx, sy] of [[r.x, r.y, 1, 1], [r.x + r.w - 1, r.y, -1, 1], [r.x, r.y + r.h - 1, 1, -1], [r.x + r.w - 1, r.y + r.h - 1, -1, -1]])
        for (let j = 0; j < c; j++) for (let i = 0; i < c - j; i++) { const x = cx + i * sx, y = cy + j * sy; if (get(x - sx, y) === WALL || get(x, y - sy) === WALL || (i + j) < c - 1) set(x, y, WALL); }
    }
    // alcoves pushed into the north wall (vary the wall face line)
    const na = r.w > 12 ? 2 : 1;
    for (let k = 0; k < na; k++) { const ax = r.x + 3 + Math.floor(R() * (r.w - 7)), aw = 2 + Math.floor(R() * 2), ad = 1 + Math.floor(R() * 2); for (let j = 1; j <= ad; j++) for (let i = 0; i < aw; i++) if (get(ax + i, r.y - j - 1) === WALL) set(ax + i, r.y - j, FLOOR); }
  }

  // ---- caverns: huge open halls broken up by irregular raised plateaus (terraced islands)
  for (const r of rooms) {
    if (!r.cavern) continue;
    const n = 3 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const pw = 4 + Math.floor(R() * 6), ph = 3 + Math.floor(R() * 4);
      const px = r.x + 4 + Math.floor(R() * (r.w - pw - 8)), py = r.y + 4 + Math.floor(R() * (r.h - ph - 8));
      if (Math.abs(px + pw / 2 - r.cx) < 5 && Math.abs(py + ph / 2 - r.cy) < 4) continue;
      for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) set(px + i, py + j, WALL);
      // L / plus-shaped spurs so plateaus read as organic, stepped masses
      if (R() < 0.6) { const sx = px + Math.floor(R() * pw), sl = 2 + Math.floor(R() * 3); for (let j = 0; j < sl; j++) { set(sx, py + ph + j, WALL); set(sx + 1, py + ph + j, WALL); } }
      if (R() < 0.5) { const sy = py + Math.floor(R() * ph), sl = 2 + Math.floor(R() * 4); for (let i = 0; i < sl; i++) { set(px + pw + i, sy, WALL); set(px + pw + i, sy + 1, WALL); } }
    }
  }

  // ---- interior features: raised blocks / pillar pairs in most rooms
  for (const r of rooms) {
    if (r.id === 0 || r.cavern || r.w < 12 || (!r.big && R() < 0.4)) continue;
    const kind = R();
    if (kind < 0.5) { // central raised dais block
      const bw = ri(3, 5), bh = ri(2, 3), bx = r.cx - (bw >> 1), by = r.cy - (bh >> 1);
      for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) set(bx + i, by + j, WALL);
    } else { // four pillar blocks
      for (const [fx, fy] of [[0.28, 0.3], [0.72, 0.3], [0.28, 0.72], [0.72, 0.72]]) { const px = r.x + Math.round(r.w * fx), py = r.y + Math.round(r.h * fy); set(px, py, WALL); set(px + 1, py, WALL); }
    }
  }

  // ---- doorways: floor cells just outside each room rectangle (corridor mouths)
  const computeDoors = () => { for (const r of rooms) {
    r.doors = [];
    for (let x = r.x; x < r.x + r.w; x++) { if (get(x, r.y - 1) === FLOOR) r.doors.push([x, r.y - 1]); if (get(x, r.y + r.h) === FLOOR) r.doors.push([x, r.y + r.h]); }
    for (let y = r.y; y < r.y + r.h; y++) { if (get(r.x - 1, y) === FLOOR) r.doors.push([r.x - 1, y]); if (get(r.x + r.w, y) === FLOOR) r.doors.push([r.x + r.w, y]); }
  } };
  computeDoors();
  const nearDoor = (r, x, y, d) => r.doors.some(([dx, dy]) => Math.abs(dx - x) <= d && Math.abs(dy - y) <= d);
  // ---- cover in the southern half of rooms: broken pillar stubs (2x1 raised blocks), never near a doorway
  for (const r of rooms) {
    if (r.id === 0 || r.h < 10 || R() < 0.35) continue;
    const n = r.w > 15 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const px = r.x + 3 + Math.floor(R() * (r.w - 7)), py = r.y + Math.floor(r.h * 0.62) + Math.floor(R() * 2);
      if (Math.abs(px - r.cx) < 2 && Math.abs(py - r.cy) < 2) continue;
      if (nearDoor(r, px, py, 4) || nearDoor(r, px + 1, py, 4) || py >= r.y + r.h - 2) continue;
      set(px, py, WALL); set(px + 1, py, WALL);
    }
  }

  // ---- clean-up: remove 1-tile wall slivers and floor nubs so walls read as solid masses
  for (let pass = 0; pass < 2; pass++) for (let y = 3; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    if (get(x, y) !== WALL) continue;
    const vert = get(x, y - 1) !== WALL && get(x, y + 1) !== WALL;
    const horz = get(x - 1, y) !== WALL && get(x + 1, y) !== WALL;
    if (vert || horz) cells[y * W + x] = FLOOR;
  }

  // ---- water: pools in some rooms, and a river with a ford across the cavern
  const pool = (x0, y0, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const ex = Math.abs(i + 0.5 - w / 2) / (w / 2), ey = Math.abs(j + 0.5 - h / 2) / (h / 2); if (ex * ex + ey * ey <= 1.15 && get(x0 + i, y0 + j) === FLOOR) cells[(y0 + j) * W + x0 + i] = PIT; } };
  for (const r of rooms) {
    if (r.id === 0) continue;
    if (r.cavern) {
      const ry = r.y + Math.floor(r.h * 0.62), fx = r.cx - 1;
      for (let x = r.x; x < r.x + r.w; x++) { if (Math.abs(x - fx) <= 2) continue; const wob = Math.round(Math.sin(x * 0.45) * 1.2); for (let j = 0; j < 3; j++) if (get(x, ry + wob + j) === FLOOR) cells[(ry + wob + j) * W + x] = PIT; }
      continue;
    }
    if (R() < 0.45 && r.w > 11 && r.h > 9) {
      const pw = 3 + Math.floor(R() * 4), ph = 2 + Math.floor(R() * 2);
      const px = R() < 0.5 ? r.x + 2 : r.x + r.w - pw - 2, py = r.y + r.h - ph - 2;
      if (!nearDoor(r, px + (pw >> 1), py + (ph >> 1), 4)) pool(px, py, pw, ph);
    }
  }
  computeDoors();
  // alcoves carved into the north wall are not doorways unless they lead somewhere
  for (const r of rooms) r.doors = r.doors.filter(([x, y]) => { const out = y < r.y ? get(x, y - 1) : y >= r.y + r.h ? get(x, y + 1) : x < r.x ? get(x - 1, y) : get(x + 1, y); return out === FLOOR; });

  // ---- distances from start room for difficulty + exit placement
  const start = rooms[0];
  const order = rooms.map((r) => ({ r, d: Math.hypot(r.cx - start.cx, r.cy - start.cy) })).sort((a, b) => b.d - a.d);
  const exit = order[0].r;
  for (const r of rooms) { r.depth = Math.hypot(r.cx - start.cx, r.cy - start.cy) / Math.hypot(W, H); r.cleared = r === start; r.isExit = r === exit; }
  // ---- room roles: most of the Spire is open ground to explore, with roaming packs to pick fights
  // with (or sneak past). Only one or two big halls (and the exit) slam their gates for a set-piece
  // ambush; a couple of quiet side rooms hold treasure and give the player a breather.
  const mid = rooms.filter((r) => r !== start && r !== exit && !r.cavern);
  const arenas = mid.filter((r) => r.big && r.depth > 0.18).sort(() => R() - 0.5).slice(0, mid.filter((r) => r.big).length >= 4 ? 2 : 1);
  const smalls = mid.filter((r) => !arenas.includes(r)).sort((a, b) => a.w * a.h - b.w * b.h);
  const treasure = smalls.slice(0, 2);
  for (const r of rooms) {
    r.role = r === start ? 'start' : r === exit ? 'exit' : arenas.includes(r) ? 'arena' : treasure.includes(r) ? 'treasure' : (R() < 0.2 && !r.cavern) ? 'quiet' : 'roam';
    r.cleared = !(r.role === 'arena' || r.role === 'exit');
  }

  // ---- floor material zones: flagstone plazas under room centres
  const zones = [];
  for (const r of rooms) if (R() < 0.65) zones.push({ x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4, mat: 'flag' });
  return { w: W, h: H, cells, seed, rooms, start, exit, zones };
}

// Is this wall cell's south face visible (wall above floor)? Used to mount torches/banners.
export function faceCells(map) {
  const out = [];
  for (let y = 1; y < map.h - 1; y++) for (let x = 1; x < map.w - 1; x++) {
    if (map.cells[y * map.w + x] === WALL && map.cells[(y + 1) * map.w + x] === FLOOR) out.push([x, y]);
  }
  return out;
}
