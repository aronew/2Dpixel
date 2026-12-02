// Procedural Spire floors. generateFloor builds a floor from chunks (world/chunks.js) with the
// chunk-and-socket pipeline in world/chunkgen.js, rasterises the placed chunks into the tile map,
// and furnishes it with what the game expects (room kinds, the vat, the stair, hazards).
// Everything not carved is raised, unwalkable ground (drawn as dark wall tops with trim).
import { FLOOR, WALL, PIT } from '../art/terrain.js';
import { mulberry32 } from '../art/rng.js';
import { CS, DIRS, doorTiles } from './chunks.js';
import { generateChunks, populate, GenFail } from './chunkgen.js';

// ---- hazard set pieces. Layout-independent: give it any map ({ w, h, cells } with FLOOR = 0, WALL = 1, plus the
// arrays spikes / arrows / plates / sets, created here if missing) and a tile to build around. Returns the
// set's record (also pushed to map.sets) or null when the piece does not fit there; nothing is left half-laid.
//   placeHazardSet(map, 'ring', tx, ty, { name, ph })       spikes in a ring two tiles out, rising together
//   placeHazardSet(map, 'plates', tx, ty)                    three pressure plates on the row south of (tx, ty),
//                                                            wired to launchers in the walls east and west of it
//   placeHazardSet(map, 'gauntlet', tx, ty)                  (tx, ty) boxed in by four arrow lanes loosing in turn
//   placeHazardSet(map, 'spikeRun', tx, ty, { horiz, wid, len })  a rippling run of spikes `len` rows long across
//                                                            a corridor `wid` wide whose centre line passes (tx, ty)
// opts.blocked(x, y) vetoes single tiles (doorways, locks, anything that must stay clear).
export function placeHazardSet(map, kind, tx, ty, o = {}) {
  const W = map.w, spikes = map.spikes || (map.spikes = []), arrows = map.arrows || (map.arrows = []), plates = map.plates || (map.plates = []), sets = map.sets || (map.sets = []);
  const get = (x, y) => (x < 0 || y < 0 || x >= W || y >= map.h ? WALL : map.cells[y * W + x]);
  const blocked = o.blocked || (() => false), ok = (x, y) => get(x, y) === FLOOR && (!map.reach || map.reach[y * W + x]) && !blocked(x, y);
  const name = o.name || kind, n0 = [spikes.length, arrows.length, plates.length];
  const undo = () => { spikes.length = n0[0]; arrows.length = n0[1]; plates.length = n0[2]; return null; };
  const spike = (x, y, ph) => { if (ok(x, y) && !spikes.some((q) => q.tx === x && q.ty === y)) spikes.push({ tx: x, ty: y, ph, set: name }); };
  // a launcher at the end of a lane: walk from (x, y) against the firing direction to the wall it is let into
  const launcher = (x, y, dir, past, ph, plate) => {
    const [bx, by] = dir === 'S' ? [0, -1] : dir === 'E' ? [-1, 0] : [1, 0];
    let lx = x, ly = y, n = 0; while (n < 16 && ok(lx + bx, ly + by)) { lx += bx; ly += by; n++; }
    if (!ok(x, y) || get(lx + bx, ly + by) !== WALL || n < 2 || (dir === 'S' && get(lx, ly - 2) !== WALL)) return false;
    arrows.push({ dir, tx: lx, ty: ly, len: n + past, ph, plate, set: name }); return true;
  };
  const firstOf = (tries) => tries.some((t) => launcher(...t));
  const done = (extra) => { const rec = { kind: name, tx, ty, ...extra }; sets.push(rec); return rec; };
  if (kind === 'ring') {
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.max(Math.abs(i), Math.abs(j)) === 2) spike(tx + i, ty + j, o.ph || 0);
    return spikes.length - n0[0] >= 12 ? done({}) : undo();
  }
  if (kind === 'plates') {
    const id = plates.length;
    for (const row of [ty + 1, ty + 2]) { launcher(tx - 2, row, 'E', 3, 0, id); launcher(tx + 2, row, 'W', 3, 0, id); if (arrows.length > n0[1]) { plates.push({ id, cells: [[tx - 1, row], [tx, row], [tx + 1, row]], set: name }); return done({ lanes: arrows.length - n0[1] }); } }
    return undo();
  }
  if (kind === 'gauntlet') {
    firstOf([[tx - 2, ty, 'S', 3, 0, -1], [tx - 3, ty, 'S', 3, 0, -1]]); firstOf([[tx + 3, ty - 2, 'W', 4, 0.25, -1], [tx + 3, ty - 3, 'W', 4, 0.25, -1]]);
    firstOf([[tx + 2, ty, 'S', 3, 0.5, -1], [tx + 3, ty, 'S', 3, 0.5, -1]]); firstOf([[tx - 3, ty + 2, 'E', 4, 0.75, -1], [tx - 3, ty + 3, 'E', 4, 0.75, -1]]);
    return arrows.length - n0[1] >= 3 ? done({ lanes: arrows.length - n0[1] }) : undo();
  }
  if (kind === 'spikeRun') {
    const wid = o.wid || 4, len = o.len || 5, horiz = !!o.horiz;
    for (let i = 0; i < len; i++) for (let j = 0; j < wid; j++) { const a = i - (len >> 1), b = j - (wid >> 1); spike(horiz ? tx + a : tx + b, horiz ? ty + b : ty + a, i * 0.16); }
    return spikes.length > n0[0] ? done({ horiz, ...(o.info || {}) }) : undo();
  }
  return null;
}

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
      // one side region picked the reference's way: at most one counted room (here a quiet one) and two fillers
      branch({ pick: 'kit', counted: ['quiet'], optional: true }),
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
  // chasm tiles become unwalkable pits; the scene draws them as a dark drop instead of brine
  const chasm = [];
  for (let i = 0; i < W * H; i++) if (cells[i] === 3) { cells[i] = PIT; chasm.push(i); }
  // Barrier variation, the reference's way of keeping chunk edges from reading as straight lines: where
  // open floor meets a solid rock cell along a cell edge, one of 16 profiles bites alcoves into the rock.
  { const prof = Array.from({ length: 16 }, (_, k) => { const r = mulberry32(700 + k), out = new Array(CS).fill(0); if (k < 4) return out; for (let n = 0; n < 1 + (k % 3); n++) { const a = 1 + Math.floor(r() * (CS - 4)), w = 2 + Math.floor(r() * 3), d = 1 + (r() < 0.4 ? 1 : 0); for (let t = a; t < Math.min(CS - 1, a + w); t++) out[t] = d; } return out; });
    const rb = mulberry32((seed ^ 0x2c1b3c6d) >>> 0), rock = (x, y) => { if (x < 0 || y < 0 || x >= S.w || y >= S.h) return false; const q = S.placed[S.occ[y * S.w + x]]; return !!q && q.chunk.name === 'Bulwark'; };
    for (let gy = 0; gy < S.h; gy++) for (let gx = 0; gx < S.w; gx++) { if (!rock(gx, gy)) continue;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const q = S.placed[S.occ[(gy + dy) * S.w + gx + dx]]; if (gx + dx < 0 || gy + dy < 0 || gx + dx >= S.w || gy + dy >= S.h || !q || q.role === 'border') continue;
        const p = prof[Math.floor(rb() * 16)];
        for (let t = 0; t < CS; t++) for (let d = 0; d < p[t]; d++) {
          const tx = ox + gx * CS + (dx ? (dx > 0 ? CS - 1 - d : d) : t), ty = oy + gy * CS + (dy ? (dy > 0 ? CS - 1 - d : d) : t);
          const nx = tx + dx * (d + 1), ny = ty + dy * (d + 1);   // the tile just outside the rock cell must be open floor
          if (cells[ny * W + nx] === FLOOR) cells[ty * W + tx] = FLOOR;
        } } } }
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
  return furnish({ w: W, h: H, floorN: floor, cells, seed, rooms, start, exit, zones, spawns, corridors, chasm, reach: seen, gen: 'chunks', attempts: S.attempts, chunks: S.placed.map((p) => ({ name: p.chunk.name, role: p.role, at: [p.ax, p.ay] })) });
}

export function generateFloor(seed = 1, opts = {}) {
  if (opts.legacy) return generateFloorLegacy(seed, { ...opts, open: !!opts.open });
  const floor = opts.floor || 1;
  try { return generateChunks(seed, floorRecipe(floor), (S) => rasterise(S, seed, floor)); }
  catch (e) { if (!(e instanceof GenFail)) throw e; console.warn(e.message + ' (seed ' + seed + '); using the room generator'); return generateFloorLegacy(seed, { ...opts, open: false }); }
}

// What the rest of the game expects of a floor beyond its tiles: what each room is (for dressing and
// the section cards), where the hero's vat and the stair stand, and a few hazards. The story
// objectives of the older floors (captives, the gate key, wards, secret rooms) are left empty.
const SECTIONS = [['waking', 'The Waking Vats'], ['pens', 'The Holding Pens'], ['labs', 'The Laboratories'], ['chapel', 'The Choir Chapel'], ['pump', 'The Pump Works'], ['gate', "The Warden's Gate"]];
function furnish(map) {
  const { w: W, cells, rooms, start, exit, reach } = map;
  const ok = (x, y) => x >= 0 && y >= 0 && x < W && y < map.h && cells[y * W + x] === FLOOR && reach[y * W + x];
  const open = (x, y) => ok(x, y) && ok(x - 1, y) && ok(x + 1, y) && ok(x, y - 1) && ok(x, y + 1);
  const nearest = (cx, cy, test) => { for (let r = 0; r < 12; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r && test(cx + i, cy + j)) return [cx + i, cy + j]; return [cx, cy]; };
  // sections run with distance from the start; kinds follow the room's job first, its section second
  const mid = rooms.filter((r) => r !== start && r !== exit).sort((a, b) => a.depth - b.depth);
  mid.forEach((r, i) => { r.sec = 1 + Math.min(3, Math.floor(i * 4 / Math.max(1, mid.length))); r.ord = i + 1; });
  start.sec = 0; start.ord = 0; exit.sec = 5; exit.ord = rooms.length;
  for (const r of rooms) {
    const [id, name] = SECTIONS[r.sec]; r.section = id; r.sectionName = name;
    r.kind = r.role === 'start' ? 'vathall' : r.role === 'treasure' || r.role === 'nook' ? 'store' : r.cavern ? 'pump' : r.role !== 'roam' ? 'chapel' : ['store', 'lab', 'lab', 'pump'][r.sec - 1];
    if (r.role === 'treasure') r.chest = nearest(r.cx, r.cy, open);
  }
  // the vat the hero woke in stands against the start room's back wall; the hero stands clear of it
  let woke = null; for (let d = 0; d < start.w && !woke; d++) for (const x of [start.cx + d, start.cx - d]) if (cells[(start.y - 1) * W + x] === WALL && open(x, start.y + 1)) { woke = [x, start.y]; break; }
  map.wokeAt = woke || [start.cx, start.y];
  map.spawnAt = nearest(map.wokeAt[0] + 3, map.wokeAt[1] + 4, open);
  // Floors join through doors, the way the reference links its areas: an exit chunk whose door leads on,
  // and an entrance chunk with a spawn point just inside its own door. A door needs solid back wall
  // behind it and clear floor in front; the nearest such spot to the middle of the room's back wall.
  const backWall = (r, avoid) => { for (let d = 0; d < r.w; d++) for (const x of [r.cx + d, r.cx - d]) { if (x < r.x + 1 || x > r.x + r.w - 2) continue; let fine = !(avoid && Math.abs(avoid[0] - x) < 5); for (let i = -1; i <= 1 && fine; i++) if (cells[(r.y - 1) * W + x + i] !== WALL || cells[(r.y - 2) * W + x + i] !== WALL || !ok(x + i, r.y) || !ok(x + i, r.y + 1)) fine = false; if (fine) return [x, r.y]; } return null; };
  map.exitDoor = backWall(exit);
  map.stairAt = map.exitDoor ? [map.exitDoor[0], map.exitDoor[1]] : nearest(exit.cx, exit.cy, open);
  if (map.floorN > 1) { // below the first floor the hero walks in through a door instead of waking in a vat
    const at = backWall(start); if (at) { map.entryDoor = at; map.spawnAt = nearest(at[0], at[1] + 2, open); map.wokeAt = null; }
  }
  Object.assign(map, { biome: 'vat', captives: [], memory: null, keepers: [], locks: [], key: null, secrets: [], spikes: [], arrows: [], plates: [], sets: [], sections: SECTIONS.map(([id, name]) => ({ id, name })) });
  // hazards guard treasure or tax a corridor; each can be read from outside and passed by timing or a dash.
  // No pressure plates: arrow lanes loose on a steady beat, spikes rise on theirs.
  const nearDoor = (x, y) => rooms.some((r) => r.doors.some(([dx, dy]) => Math.abs(dx - x) < 2 && Math.abs(dy - y) < 2));
  rooms.filter((r) => r.chest).forEach((r, i) => {
    const rec = (i === 0 && placeHazardSet(map, 'gauntlet', r.chest[0], r.chest[1], { blocked: nearDoor })) || placeHazardSet(map, 'ring', r.chest[0], r.chest[1], { name: 'chestring', ph: 0.8, blocked: nearDoor });
    if (rec) rec.room = r.id;
  });
  const runs = (map.corridors || []).filter((c) => c.cut === 'Passage' && (c.mask === 5 || c.mask === 10) && !nearDoor(c.x + 5, c.y + 5));
  if (runs.length) { const c = runs[map.seed % runs.length]; placeHazardSet(map, 'spikeRun', c.x + 5, c.y + 5, { name: 'shortcut', horiz: c.mask === 10, wid: 4, len: 5, blocked: nearDoor }); }
  return map;
}

// The earlier generator (rooms on an MST, the open district, and the floor's story objectives). Kept as
// the fallback when the chunk pipeline cannot place a floor, and behind ?gen=rooms.
export function generateFloorLegacy(seed = 1, opts = {}) {
  const R = mulberry32(seed);
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const OPEN = opts.open !== false;   // open district: a few very large organic grounds joined by broad passages
  const W = opts.w || (OPEN ? 232 : 208), H = opts.h || (OPEN ? 168 : 150);
  const cells = new Uint8Array(W * H).fill(WALL);
  const set = (x, y, v) => { if (x > 1 && y > 2 && x < W - 2 && y < H - 2) cells[y * W + x] = v; };
  const get = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? WALL : cells[y * W + x]);

  // ---- rooms (rejection sampling with margins)
  const rooms = [];
  const want = opts.rooms || (OPEN ? 14 : 19);
  for (let tries = 0; tries < (OPEN ? 5000 : 1400) && rooms.length < want; tries++) {
    const cavern = rooms.length === 1 && tries < 400; // every floor gets one huge open cavern
    const big = cavern || (rooms.length === 0 ? false : R() < 0.35);
    const first = rooms.length === 0; // the vat hall the hero wakes in: wide enough for a row of vats
    const late = OPEN && tries > 2500;   // still short of grounds: fit smaller ones in the gaps
    const w = OPEN ? (late ? ri(26, 34) : cavern ? ri(54, 62) : first ? ri(36, 42) : big ? ri(42, 52) : ri(32, 42)) : cavern ? ri(42, 50) : big ? ri(27, 35) : first ? ri(30, 34) : ri(18, 24);
    const h = OPEN ? (late ? ri(18, 24) : cavern ? ri(36, 42) : first ? ri(22, 26) : big ? ri(28, 36) : ri(22, 30)) : cavern ? ri(28, 34) : big ? ri(18, 23) : first ? ri(17, 19) : ri(13, 18);
    const x = ri(3, W - w - 4), y = ri(4, H - h - 4);
    const gapX = OPEN ? 2 : 3, gapY = OPEN ? 3 : 4;
    if (rooms.some((r) => x < r.x + r.w + gapX && x + w + gapX > r.x && y < r.y + r.h + gapY && y + h + gapY > r.y)) continue;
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
  const nTree = edges.length;   // edges past this index are loops: shortcuts, never the only way round
  for (const e of extra.slice(0, Math.ceil(rooms.length * 0.25))) if (R() < 0.7) edges.push(e);
  const loopRuns = [];          // centre lines of the loop corridors: [{ pts: [[x, y]], horiz, wid }]

  const keep = new Uint8Array(W * H);   // passage cells: later shaping never walls these in
  const carve = (x0, y0, x1, y1, wid, rec) => {
    const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
    let x = x0, y = y0;
    const run = rec ? { pts: [], horiz: dx !== 0, wid } : null; if (run) loopRuns.push(run);
    const stamp = () => { if (run) run.pts.push([x, y]); for (let j = 0; j < wid; j++) for (let i = 0; i < wid; i++) { const X = x + i - (wid >> 1), Y = y + j - (wid >> 1); set(X, Y, FLOOR); if (X >= 0 && Y >= 0 && X < W && Y < H) keep[Y * W + X] = 1; } };
    while (x !== x1) { stamp(); x += dx; } while (y !== y1) { stamp(); y += dy; } stamp();
  };
  edges.forEach(([a, b], ei) => {
    const A = rooms[a], B = rooms[b], wid = OPEN ? ri(10, 14) : R() < 0.5 ? 4 : 5, rec = ei >= nTree;
    if (R() < 0.5) { carve(A.cx, A.cy, B.cx, A.cy, wid, rec); carve(B.cx, A.cy, B.cx, B.cy, wid, rec); }
    else { carve(A.cx, A.cy, A.cx, B.cy, wid, rec); carve(A.cx, B.cy, B.cx, B.cy, wid, rec); }
  });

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

  // ---- open grounds: ragged, bitten edges and heavily rounded corners instead of straight walls, and
  // a few organic raised islands standing in the open (never near an edge, so no way through is sealed)
  const setW = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H && !keep[y * W + x]) set(x, y, WALL); };
  if (OPEN) for (const r of rooms) {
    const ph1 = R() * 9, ph2 = R() * 9, wallOut = (x, y) => get(x, y) === WALL;
    const depth = (t, len, s) => { const e = Math.min(t, len - 1 - t), corner = Math.max(0, 7 - e); return Math.max(0, Math.round(1.6 + Math.sin(t * 0.33 + s) * 1.3 + Math.sin(t * 0.11 + s * 2) * 1.2 + corner * 0.9)); };
    for (let i = 0; i < r.w; i++) {
      const x = r.x + i;
      // only bite where solid rock lies outside for three tiles each way (so passage mouths stay full width)
      if ([-3, -2, -1, 0, 1, 2, 3].every((o) => wallOut(x + o, r.y - 1))) for (let j = 0; j < depth(i, r.w, ph1); j++) setW(x, r.y + j);
      if ([-3, -2, -1, 0, 1, 2, 3].every((o) => wallOut(x + o, r.y + r.h))) for (let j = 0; j < depth(i, r.w, ph2); j++) setW(x, r.y + r.h - 1 - j);
    }
    for (let j = 0; j < r.h; j++) {
      const y = r.y + j;
      if ([-3, -2, -1, 0, 1, 2, 3].every((o) => wallOut(r.x - 1, y + o))) for (let i = 0; i < depth(j, r.h, ph1 + 4); i++) setW(r.x + i, y);
      if ([-3, -2, -1, 0, 1, 2, 3].every((o) => wallOut(r.x + r.w, y + o))) for (let i = 0; i < depth(j, r.h, ph2 + 4); i++) setW(r.x + r.w - 1 - i, y);
    }
    if (r.id === 0) continue;
    const n = r.cavern ? ri(3, 4) : r.big ? ri(1, 3) : ri(0, 2);
    for (let k = 0; k < n; k++) {
      const bx = r.x + 9 + Math.floor(R() * Math.max(1, r.w - 18)), by = r.y + 8 + Math.floor(R() * Math.max(1, r.h - 16));
      if (Math.abs(bx - r.cx) < 7 && Math.abs(by - r.cy) < 6) continue;
      const lobes = ri(2, 4);
      for (let q = 0; q < lobes; q++) {
        const ox = bx + ri(-3, 3), oy = by + ri(-2, 2), rx = ri(2, 4), ry = ri(1, 3);
        for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) { const X = ox + i, Y = oy + j; if ((i * i) / (rx * rx + 0.5) + (j * j) / (ry * ry + 0.5) <= 1 && X > r.x + 5 && X < r.x + r.w - 6 && Y > r.y + 5 && Y < r.y + r.h - 6 && !(Math.abs(X - r.cx) < 4 && Math.abs(Y - r.cy) < 3)) setW(X, Y); }
      }
    }
  }
  // ---- caverns: huge open halls broken up by irregular raised plateaus (terraced islands)
  for (const r of rooms) {
    if (!r.cavern || OPEN) continue;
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

  // the exit is the room farthest from the start; its centre must stay open for the stair
  const exit0 = rooms.reduce((a, r) => (Math.hypot(r.cx - rooms[0].cx, r.cy - rooms[0].cy) > Math.hypot(a.cx - rooms[0].cx, a.cy - rooms[0].cy) ? r : a), rooms[0]);
  // ---- interior features: raised blocks / pillar pairs in most rooms
  for (const r of rooms) {
    if (OPEN || r.id === 0 || r.cavern || r.w < 12 || (!r.big && R() < 0.4)) continue;
    const kind = R();
    if (kind < 0.5 && r !== exit0) { // central raised dais block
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
      const ry = r.y + Math.floor(r.h * 0.62);
      // the ford goes where both banks are open ground (plateaus may sit on the centre line)
      const clearAt = (c) => { for (let x = c - 2; x <= c + 2; x++) for (let y = ry - 2; y <= ry + 4; y++) if (get(x, y) !== FLOOR) return false; return true; };
      let fx = r.cx - 1;
      for (let o = 0; o < r.w; o++) { const a = r.cx - 1 + o, b = r.cx - 1 - o; if (a < r.x + r.w - 3 && clearAt(a)) { fx = a; break; } if (b > r.x + 2 && clearAt(b)) { fx = b; break; } }
      for (let x = r.x; x < r.x + r.w; x++) { if (Math.abs(x - fx) <= 2) continue; const wob = Math.round(Math.sin(x * 0.45) * 1.2); for (let j = 0; j < 3; j++) if (get(x, ry + wob + j) === FLOOR) cells[(ry + wob + j) * W + x] = PIT; }
      continue;
    }
    if (R() < 0.45 && r.w > 11 && r.h > 9) {
      const pw = 3 + Math.floor(R() * 4), ph = 2 + Math.floor(R() * 2);
      const px = R() < 0.5 ? r.x + 2 : r.x + r.w - pw - 2, py = r.y + r.h - ph - 2;
      if (!nearDoor(r, px + (pw >> 1), py + (ph >> 1), 4)) pool(px, py, pw, ph);
    }
  }
  // ---- safety net: every bit of open ground must be walkable from the start. Where water cuts a
  // region off, lay stepping-stone fords (water -> floor) along the shortest crossing.
  for (let guard = 0; guard < 60; guard++) {
    const seen = new Uint8Array(W * H), q = [rooms[0].cy * W + rooms[0].cx]; seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) { const k = q[h], x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + dy) * W + x + dx; if (!seen[n] && get(x + dx, y + dy) === FLOOR) { seen[n] = 1; q.push(n); } } }
    // breadth-first out of the reachable set through water until we touch unreached floor
    const prev = new Int32Array(W * H).fill(-1), q2 = []; let hit = -1;
    for (const k of q) { const x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + dy) * W + x + dx; if (get(x + dx, y + dy) === PIT && prev[n] < 0) { prev[n] = n; q2.push(n); } } }
    for (let h = 0; h < q2.length && hit < 0; h++) { const k = q2[h], x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + dy) * W + x + dx, c = get(x + dx, y + dy); if (c === FLOOR && !seen[n]) { hit = k; break; } if (c === PIT && prev[n] < 0) { prev[n] = k; q2.push(n); } } }
    if (hit < 0) break;
    for (let k = hit; ; k = prev[k]) { const x = k % W, y = (k / W) | 0; cells[k] = FLOOR; if (get(x + 1, y) === PIT) cells[k + 1] = FLOOR; if (get(x, y + 1) === PIT) cells[k + W] = FLOOR; if (prev[k] === k) break; }
  }
  computeDoors();
  // alcoves carved into the north wall are not doorways: a real doorway opens onto ground that
  // keeps going outside the room (more than an alcove's worth of cells)
  for (const r of rooms) {
    const inR = (x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    r.doors = r.doors.filter(([x, y]) => {
      const seen = new Set([y * W + x]), q = [[x, y]];
      let other = false;
      while (q.length && seen.size < 14 && !other) { const [cx, cy] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy, k = ny * W + nx; if (inR(nx, ny) || get(nx, ny) !== FLOOR || seen.has(k)) continue; if (rooms.some((o) => o !== r && nx >= o.x && nx < o.x + o.w && ny >= o.y && ny < o.y + o.h)) other = true; seen.add(k); q.push([nx, ny]); } }
      return other || seen.size >= 14;
    });
  }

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

  // ---- what each room IS (drives set dressing and the floor's story beats)
  const hasWater = (r) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (cells[y * W + x] === PIT) return true; return false; };
  // every floor keeps one quiet room for the memory shard
  let memoryRoom = rooms.find((r) => r.role === 'quiet');
  if (!memoryRoom) { memoryRoom = rooms.filter((r) => r.role === 'roam' && !r.cavern && !r.big).sort((a, b) => a.w * a.h - b.w * b.h)[0] || rooms.find((r) => r.role === 'roam'); if (memoryRoom) memoryRoom.role = 'quiet'; }
  // ---- the floor's story: named sections in a fixed order, laid out by distance from the start.
  // The beats are always the same; which rooms carry them, and the route between, is the procedural part.
  const SECTIONS = [['waking', 'The Waking Vats', 'vathall'], ['pens', 'The Holding Pens', 'store'], ['labs', 'The Laboratories', 'lab'], ['chapel', 'The Choir Chapel', 'chapel'], ['pump', 'The Pump Works', 'pump'], ['gate', "The Warden's Gate", 'chapel']];
  // Which room belongs to which section is decided by DISCOVERY ORDER, not by distance: starting from the
  // waking hall with every other room's doorways sealed, the nearest room that can be walked to is opened
  // next, and so on. Cutting that order into runs gives sections that can be sealed one behind another:
  // with the doorways of every later section shut, every earlier room is still reachable.
  const floodFrom = (blocked) => { const seen = new Uint8Array(W * H), q = [start.cy * W + start.cx]; seen[q[0]] = 1; for (let h = 0; h < q.length; h++) { const k = q[h], x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + dy) * W + x + dx; if (!seen[n] && !blocked.has(n) && get(x + dx, y + dy) === FLOOR) { seen[n] = 1; q.push(n); } } } return seen; };
  const found = [];
  { const pending = new Set(rooms.filter((r) => r !== start)), blocked = new Set();
    for (const r of pending) for (const [x, y] of r.doors) blocked.add(y * W + x);
    while (pending.size) {
      const seen = floodFrom(blocked);
      const touch = (r) => seen[r.cy * W + r.cx] || r.doors.some(([x, y]) => seen[y * W + x - 1] || seen[y * W + x + 1] || seen[(y - 1) * W + x] || seen[(y + 1) * W + x]);
      // a room counts as found only if opening its own doorways really lets the hero onto its floor
      const enters = (r) => { for (const [x, y] of r.doors) blocked.delete(y * W + x); const s2 = floodFrom(blocked); for (const [x, y] of r.doors) blocked.add(y * W + x); for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (s2[y * W + x]) return true; return false; };
      const cands = [...pending].filter((r) => touch(r) && enters(r)); if (!cands.length) break;
      const pool = cands.some((r) => r !== exit) ? cands.filter((r) => r !== exit) : cands;
      const r = pool.reduce((a, b) => (b.depth < a.depth ? b : a));
      pending.delete(r); found.push(r); for (const [x, y] of r.doors) blocked.delete(y * W + x);
    }
    for (const r of pending) found.push(r);   // (never expected) anything left over joins the last section
  }
  { const ei = found.indexOf(exit), pre = found.slice(0, ei), n = pre.length;
    pre.forEach((r, i) => { r.sec = i < 1 ? 0 : 1 + Math.min(3, Math.floor((i - 1) * 4 / Math.max(1, n - 1))); });
    for (let i = ei; i < found.length; i++) found[i].sec = 5;
    found.forEach((r, i) => { r.ord = i + 1; }); start.ord = 0; }
  start.sec = 0; exit.sec = 5;
  for (const r of rooms) {
    const [id, name, kind] = SECTIONS[r.sec]; r.section = id; r.sectionName = name;
    r.kind = r === memoryRoom ? 'memory' : r.role === 'treasure' ? 'store' : r.cavern && r !== start && r !== exit ? 'pump' : kind === 'store' && r.role !== 'treasure' ? 'pens' : kind;
  }
  // lockdown set pieces belong to the Chapel where one exists
  { const chap = rooms.filter((r) => r.section === 'chapel' && r.role === 'roam' && !r.cavern).sort((a, b) => b.w * b.h - a.w * a.h)[0]; if (chap && !rooms.some((r) => r.role === 'arena' && r.section === 'chapel')) { chap.role = 'arena'; chap.cleared = false; } }
  // ---- reachable ground (after every edit above), used to place objectives where the hero can stand
  const reach = new Uint8Array(W * H); { const q = [start.cy * W + start.cx]; reach[q[0]] = 1; for (let h = 0; h < q.length; h++) { const k = q[h], x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + dy) * W + x + dx; if (!reach[n] && get(x + dx, y + dy) === FLOOR) { reach[n] = 1; q.push(n); } } } }
  const ok = (x, y) => get(x, y) === FLOOR && reach[y * W + x];
  // a spot against the north wall with open floor in front: where a captive's vat or cage stands
  const wallSpot = (r, avoid = []) => {
    const c = [];
    for (let x = r.x + 2; x < r.x + r.w - 2; x++) for (let y = r.y; y < r.y + (OPEN ? 14 : 4); y++) {
      if (get(x, y - 1) !== WALL || !ok(x, y) || !ok(x - 1, y) || !ok(x + 1, y) || !ok(x, y + 1) || !ok(x - 1, y + 1) || !ok(x + 1, y + 1) || !ok(x, y + 2)) continue;
      if (nearDoor(r, x, y, 3) || avoid.some(([ax, ay]) => Math.abs(ax - x) < 4 && Math.abs(ay - y) < 3)) continue;
      c.push([x, y, Math.abs(x - r.cx)]);
    }
    c.sort((a, b) => a[2] - b[2]); return c.length ? [c[0][0], c[0][1]] : null;
  };
  // the vat the hero woke in: against the start room's north wall, close to the middle
  const wokeAt = wallSpot(start) || (() => { for (let d = 0; d < start.w; d++) for (const x of [start.cx + d, start.cx - d]) for (let y = start.y - 2; y < start.y + 4; y++) if (get(x, y - 1) === WALL && ok(x, y) && ok(x, y + 1)) return [x, y]; return [start.cx, start.cy - 2]; })();
  // where the hero stands when the floor begins: just clear of the vat, to one side of what runs out of it
  let spawnAt = [start.cx, start.cy];
  { const side = wokeAt[0] <= start.cx ? 1 : -1; for (const [ox, oy] of [[3, 3], [3, 4], [-3, 3], [-3, 4], [4, 3], [-4, 3], [2, 4]]) { const x = wokeAt[0] + ox * side, y = wokeAt[1] + oy; if (ok(x, y) && ok(x - 1, y) && ok(x + 1, y) && ok(x, y - 1) && ok(x, y + 1) && x > start.x && x < start.x + start.w - 1 && y < start.y + start.h - 1) { spawnAt = [x, y]; break; } } }
  // ---- the floor's first task: the captives. All of them are held in the Holding Pens, the first section
  // past the vat hall, in vats and cages against the back walls (two to a room where it has to be).
  const captives = [];
  // a cage can also stand in the open when no stretch of back wall is free
  const openSpot = (r, avoid) => { let best = null, bd = -1; for (let y = r.y + 3; y < r.y + r.h - 3; y++) for (let x = r.x + 3; x < r.x + r.w - 3; x++) { let clear = true; for (let j = -1; j <= 2 && clear; j++) for (let i = -1; i <= 1; i++) if (!ok(x + i, y + j)) { clear = false; break; } if (!clear || nearDoor(r, x, y, 4) || avoid.some(([ax, ay]) => Math.abs(ax - x) < 5 && Math.abs(ay - y) < 4)) continue; const d = Math.min(Math.hypot(x - r.cx, y - r.cy), 9) + ((x * 7 + y * 13) % 5) * 0.1; if (d > bd) { bd = d; best = [x, y]; } } return best; };
  const hold = (r, req) => { const av = [...(r.captives || []), ...(r === start ? [wokeAt] : [])]; const at = wallSpot(r, av) || (OPEN ? openSpot(r, av) : null); if (!at) return false; (r.captives || (r.captives = [])).push(at); r.captive = r.captives[0]; captives.push({ room: r, tx: at[0], ty: at[1], kind: captives.length % 2 ? 'cage' : 'vat', req }); return true; };
  const pens = rooms.filter((r) => r.sec === 1 && r !== memoryRoom && r.role !== 'treasure').sort((a, b) => a.depth - b.depth);
  for (const r of pens) if (captives.length < 3) hold(r, true);
  for (const r of pens) if (captives.length < 3) hold(r, true);
  for (const r of rooms.filter((q) => q.sec === 1 && !pens.includes(q))) if (captives.length < 3) hold(r, true);
  if (captives.length < 3) hold(start, true);
  if (captives.length < 3) hold(start, true);
  // the memory shard's pedestal: the open middle of the quiet room
  let memory = null;
  if (memoryRoom) { let best = null; for (let y = memoryRoom.y + 2; y < memoryRoom.y + memoryRoom.h - 2; y++) for (let x = memoryRoom.x + 2; x < memoryRoom.x + memoryRoom.w - 2; x++) { if (!ok(x, y) || !ok(x - 1, y) || !ok(x + 1, y) || !ok(x, y + 1) || !ok(x, y - 1)) continue; const d = Math.hypot(x - memoryRoom.cx, y - memoryRoom.cy); if (!best || d < best[2]) best = [x, y, d]; } if (best) memory = { room: memoryRoom, tx: best[0], ty: best[1] }; }
  // the stair down: the reachable open tile nearest the exit room's centre (sealed until the floor's work is done)
  let stairAt = null; { let bd = 1e9; for (let y = exit.y + 1; y < exit.y + exit.h - 1; y++) for (let x = exit.x + 1; x < exit.x + exit.w - 1; x++) { if (!ok(x, y)) continue; const roomy = ok(x - 1, y) && ok(x + 1, y) && ok(x, y - 1) && ok(x, y + 1); const d = Math.hypot(x - exit.cx, y - exit.cy) + (roomy ? 0 : 4); if (d < bd) { bd = d; stairAt = [x, y]; } } }
  // ---- the Warden's Gate is locked: every doorway of the exit room is barred until the gate key is found.
  // The key lies in a room the hero can reach WITHOUT passing those bars (preferably in the Laboratories).
  const locks = exit.doors.map(([x, y]) => [x, y]), lockSet = new Set(locks.map(([x, y]) => y * W + x));
  const reach2 = new Uint8Array(W * H); { const q = [start.cy * W + start.cx]; reach2[q[0]] = 1; for (let h = 0; h < q.length; h++) { const k = q[h], x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + dy) * W + x + dx; if (!reach2[n] && !lockSet.has(n) && get(x + dx, y + dy) === FLOOR) { reach2[n] = 1; q.push(n); } } } }
  const ok2 = (x, y) => ok(x, y) && reach2[y * W + x];
  let key = null;
  { const cand = rooms.filter((r) => r !== start && r !== exit && r.sec <= 4 && r !== memoryRoom).sort((a, b) => (b.sec === 2) - (a.sec === 2) || (b.sec === 1) - (a.sec === 1) || (a.sec > 2) - (b.sec > 2) || (b.role === 'arena') - (a.role === 'arena') || b.depth - a.depth);
    const clear5 = (x, y) => { for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (!ok2(x + i, y + j)) return false; return true; };
    for (const ring of [true, false]) { if (key) break; for (const r of cand) { let best = null; for (let y = r.y + 2; y < r.y + r.h - 2; y++) for (let x = r.x + 2; x < r.x + r.w - 2; x++) { if (!ok2(x, y) || !ok2(x + 1, y) || !ok2(x - 1, y) || !ok2(x, y + 1)) continue; if ((r.captives || []).some((c) => Math.abs(c[0] - x) < (ring ? 6 : 4) && Math.abs(c[1] - y) < (ring ? 6 : 4))) continue; if (ring && (!clear5(x, y) || nearDoor(r, x, y, 6) || y - r.y < 5)) continue; const d = Math.hypot(x - (r.cx + 3), y - (r.cy - 2)); if (!best || d < best[2]) best = [x, y, d]; } if (best) { key = { room: r, tx: best[0], ty: best[1], ring }; r.hasKey = true; break; } } } }
  // ---- secret rooms: small sealed chambers behind the north wall of a room. Their cells stay WALL in
  // `cells` until the cracked stretch of wall is broken (the game then carves `door` and the chamber).
  const secrets = [];
  { const solidBox = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x < 3 || y < 4 || x >= W - 3 || y >= H - 3 || cells[y * W + x] !== WALL) return false; return true; };
    const hostsS = rooms.filter((r) => !r.cavern).map((r) => [R(), r]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
    const tryAt = (r, dx, y0, sw, sh, mg) => {
      const sx = dx - ri(1, sw - 3), sy = y0 - 2 - sh;
      if (!ok(dx, y0) || !ok(dx + 1, y0) || !ok(dx, y0 + 1) || !ok(dx + 1, y0 + 1) || nearAnyDoor0(dx, y0, 4)) return false;
      if (!solidBox(sx - mg, sy - mg - 1, sx + sw + mg - 1, y0 - 1) || !solidBox(dx - 2, y0 - 1, dx + 3, y0 - 1)) return false;
      if ([...captives.map((c) => [c.tx, c.ty]), wokeAt, key ? [key.tx, key.ty] : null, memory ? [memory.tx, memory.ty] : null].some((q) => q && Math.abs(q[0] - dx) < 5 && Math.abs(q[1] - y0) < 4)) return false;
      if (secrets.some((q) => Math.abs(q.x - sx) < 14 && Math.abs(q.y - sy) < 12)) return false;
      if (rooms.some((o) => sx < o.x + o.w + 2 && sx + sw + 2 > o.x && sy < o.y + o.h + 1 && sy + sh + 1 > o.y)) return false;
      const cellsS = []; for (let y = sy; y < sy + sh; y++) for (let x = sx; x < sx + sw; x++) cellsS.push([x, y]);
      const door = [[dx, y0 - 1], [dx + 1, y0 - 1], [dx, y0 - 2], [dx + 1, y0 - 2]];
      secrets.push({ id: secrets.length, x: sx, y: sy, w: sw, h: sh, cx: sx + (sw >> 1), cy: sy + (sh >> 1), door, cells: cellsS, host: r, dx, dy: y0, loot: secrets.length === 0 ? 'chest' : 'lore' });
      if (r) r.secret = [dx, y0];
      return true;
    };
    const nearAnyDoor0 = (x, y, d) => rooms.some((r) => r.doors.some(([ax, ay]) => Math.abs(ax - x) < d && Math.abs(ay - y) < d) || (lockSet.has(y * W + x)));
    for (const pass of [0, 1]) for (const r of hostsS) {
      if (secrets.length >= 2 || (pass === 0 && r === start) || r === exit || secrets.some((q) => q.host === r)) continue;
      for (let tries = 0; tries < 30; tries++) if (tryAt(r, ri(r.x + 3, r.x + r.w - 5), r.y, ri(7, 9), ri(5, 6), 3)) break;
    }
    // nothing fitted behind a room: any stretch of north wall will do (corridors too), with a smaller chamber
    if (!secrets.length) { const spots = []; for (let y = 12; y < H - 6; y++) for (let x = 8; x < W - 10; x++) if (get(x, y) === FLOOR && get(x + 1, y) === FLOOR && get(x, y - 1) === WALL && get(x + 1, y - 1) === WALL && get(x, y - 4) === WALL) spots.push([x, y]);
      for (let k = 0; k < 4000 && spots.length && !secrets.length; k++) { const [x, y] = spots[ri(0, spots.length - 1)]; tryAt(rooms.find((r) => x >= r.x && x < r.x + r.w && y >= r.y - 2 && y < r.y + r.h) || null, x, y, ri(5, 6), 4, 2); } }
  }
  const nearSecret = (x, y) => secrets.some((q) => Math.abs(q.dx + 0.5 - x) < 3.5 && Math.abs(q.dy - y) < 4);
  // ---- hazards: a handful of set pieces, each guarding something or taxing a shortcut. Nothing is laid in
  // ordinary corridors, in doorways, in the vat hall or loose about a room. Every one can be read from
  // outside it and passed unhurt, by timing or with a dash.
  //   keyring   the gate key rests inside a ring of floor spikes that rise together on a slow beat
  //   plates    a treasure chest with pressure plates before it, wired to launchers in the side walls
  //   gauntlet  the other treasure chest, boxed in by four arrow lanes loosing in turn
  //   shortcut  a loop corridor (there is always a longer way round) with a rippling run of spikes
  const inRoom = (x, y) => rooms.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  const nearAnyDoor = (x, y, d) => rooms.some((r) => r.doors.some(([dx, dy]) => Math.abs(dx - x) < d && Math.abs(dy - y) < d));
  const hz = { w: W, h: H, cells, reach, spikes: [], arrows: [], plates: [], sets: [] }, { spikes, arrows, plates, sets } = hz;
  const veto = (x, y) => lockSet.has(y * W + x) || nearAnyDoor(x, y, 2) || nearSecret(x, y);
  if (key && key.ring) { const rec = placeHazardSet(hz, 'ring', key.tx, key.ty, { name: 'keyring', blocked: veto }); if (rec) rec.room = key.room.id; }
  // each treasure room's chest stands on the open tile nearest the middle with clear floor all round it
  const chestRooms = rooms.filter((r) => r.role === 'treasure');
  for (const r of chestRooms) { let best = null; for (let y = r.y + 3; y < r.y + r.h - 3; y++) for (let x = r.x + 3; x < r.x + r.w - 3; x++) { let clear = true; for (let j = -2; j <= 2 && clear; j++) for (let i = -2; i <= 2; i++) if (!ok(x + i, y + j)) { clear = false; break; } if (!clear) continue; const d = Math.hypot(x - r.cx, y - r.cy); if (!best || d < best[2]) best = [x, y, d]; } r.chest = best ? [best[0], best[1]] : null; }
  chestRooms.forEach((r, i) => { if (!r.chest || i > 1) return; const rec = placeHazardSet(hz, i ? 'gauntlet' : 'plates', r.chest[0], r.chest[1], { blocked: veto }) || placeHazardSet(hz, 'ring', r.chest[0], r.chest[1], { name: 'chestring', ph: 0.8, blocked: veto }); if (rec) rec.room = r.id; });
  // the shortcut: of the loop corridors, the clean straight stretch whose way round is longest
  { let best = null;
    const cross = (run, [x, y]) => { const out = []; for (let j = -1; j <= run.wid; j++) out.push(run.horiz ? [x, y - (run.wid >> 1) + j] : [x - (run.wid >> 1) + j, y]); return out; };
    const clean = (run, pt) => { const c = cross(run, pt); return get(...c[0]) === WALL && get(...c[c.length - 1]) === WALL && c.slice(1, -1).every(([x, y]) => ok(x, y) && !inRoom(x, y) && !nearAnyDoor(x, y, 5) && !lockSet.has(y * W + x) && !nearSecret(x, y)); };
    for (const run of loopRuns) {
      let a = -1;
      for (let i = 0; i <= run.pts.length; i++) {
        const good = i < run.pts.length && clean(run, run.pts[i]);
        if (good && a < 0) a = i;
        if (!good && a >= 0) { const n = i - a; if (n >= 9) { const m = a + ((n - 5) >> 1), rows = run.pts.slice(m, m + 5), blk = new Set(); for (const pt of rows) for (const [x, y] of cross(run, pt).slice(1, -1)) blk.add(y * W + x);
            // how far is it round the other way? (never laid where there is no other way)
            const from = run.pts[m - 1], to = run.pts[m + 5], dist = new Int32Array(W * H).fill(-1), q = [from[1] * W + from[0]]; dist[q[0]] = 0;
            for (let h = 0; h < q.length && dist[to[1] * W + to[0]] < 0; h++) { const k = q[h], x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nk = (y + dy) * W + x + dx; if (dist[nk] < 0 && !blk.has(nk) && get(x + dx, y + dy) === FLOOR) { dist[nk] = dist[k] + 1; q.push(nk); } } }
            const round = dist[to[1] * W + to[0]];
            if (round >= 24 && (!best || round > best.round)) best = { run, rows, round }; }
          a = -1; }
      }
    }
    if (best) { const mid = best.rows[2], wid = best.run.wid, hzn = best.run.horiz;
      placeHazardSet(hz, 'spikeRun', mid[0], mid[1], { name: 'shortcut', horiz: hzn, wid, len: 5, blocked: veto, info: { round: best.round } }); } }
  // idle keepers of the vat hall: two of the Choir at the far end from the hero's vat, in plain view
  const keepers = [];
  { const side = spawnAt[0] <= start.cx ? 1 : -1; let best = null;
    for (let y = start.y + 4; y < start.y + start.h - 3; y++) for (let x = start.x + 3; x < start.x + start.w - 4; x++) { if (!ok(x, y) || !ok(x + 1, y) || !ok(x - 1, y) || !ok(x, y + 1) || !ok(x + 2, y) || nearDoor(start, x, y, 3)) continue; const dx = (x - spawnAt[0]) * side, far = Math.abs(x - spawnAt[0]); if (far < 9 || far > 15) continue; const sc = (dx > 0 ? 0 : 3) + Math.abs(far - 12) + Math.abs(y - (start.y + 5)) * 0.5; if (!best || sc < best[2]) best = [x, y, sc]; }
    if (best) keepers.push([best[0], best[1]], [best[0] + 2, best[1] + 1]); }
  // ---- floor material zones (the lab bake uses room kinds instead; kept for other biomes)
  const zones = [];
  for (const r of rooms) if (R() < 0.65) zones.push({ x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4, mat: 'flag' });
  return { w: W, h: H, cells, seed, rooms, start, exit, zones, biome: OPEN ? 'ward' : 'vat', captives, memory, wokeAt, spawnAt, keepers, stairAt, reach, locks, key, spikes, arrows, plates, sets, secrets, sections: SECTIONS.map(([id, name]) => ({ id, name })) };
}

// Is this wall cell's south face visible (wall above floor)? Used to mount torches/banners.
export function faceCells(map) {
  const out = [];
  for (let y = 1; y < map.h - 1; y++) for (let x = 1; x < map.w - 1; x++) {
    if (map.cells[y * map.w + x] === WALL && map.cells[(y + 1) * map.w + x] === FLOOR) out.push([x, y]);
  }
  return out;
}
