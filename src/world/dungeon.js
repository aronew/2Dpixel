// Procedural Spire floor: scattered rooms joined by an MST (+ a few loops) of wide corridors.
// Everything not carved is raised, unwalkable ground (drawn as dark wall tops with trim).
// Returns the tile map plus room metadata used for encounters and set dressing.
import { FLOOR, WALL, PIT } from '../art/terrain.js';
import { mulberry32 } from '../art/rng.js';

export function generateFloor(seed = 1, opts = {}) {
  const R = mulberry32(seed);
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const W = opts.w || 208, H = opts.h || 150;
  const cells = new Uint8Array(W * H).fill(WALL);
  const set = (x, y, v) => { if (x > 1 && y > 2 && x < W - 2 && y < H - 2) cells[y * W + x] = v; };
  const get = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? WALL : cells[y * W + x]);

  // ---- rooms (rejection sampling with margins)
  const rooms = [];
  const want = opts.rooms || 19;
  for (let tries = 0; tries < 1400 && rooms.length < want; tries++) {
    const cavern = rooms.length === 1 && tries < 400; // every floor gets one huge open cavern
    const big = cavern || (rooms.length === 0 ? false : R() < 0.35);
    const first = rooms.length === 0; // the vat hall the hero wakes in: wide enough for a row of vats
    const w = cavern ? ri(42, 50) : big ? ri(27, 35) : first ? ri(22, 26) : ri(18, 24), h = cavern ? ri(28, 34) : big ? ri(18, 23) : first ? ri(15, 17) : ri(13, 18);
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
    const A = rooms[a], B = rooms[b], wid = R() < 0.5 ? 4 : 5;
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

  // the exit is the room farthest from the start; its centre must stay open for the stair
  const exit0 = rooms.reduce((a, r) => (Math.hypot(r.cx - rooms[0].cx, r.cy - rooms[0].cy) > Math.hypot(a.cx - rooms[0].cx, a.cy - rooms[0].cy) ? r : a), rooms[0]);
  // ---- interior features: raised blocks / pillar pairs in most rooms
  for (const r of rooms) {
    if (r.id === 0 || r.cavern || r.w < 12 || (!r.big && R() < 0.4)) continue;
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
      while (q.length && seen.size < 14) { const [cx, cy] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy, k = ny * W + nx; if (inR(nx, ny) || get(nx, ny) !== FLOOR || seen.has(k)) continue; seen.add(k); q.push([nx, ny]); } }
      return seen.size >= 14;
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
  const ranked = rooms.filter((r) => r !== start && r !== exit).sort((a, b) => a.depth - b.depth);
  ranked.forEach((r, i) => { r.sec = i < 2 ? 0 : 1 + Math.min(3, Math.floor((i - 2) / Math.max(1, (ranked.length - 2) / 4))); });
  start.sec = 0; exit.sec = 5;
  for (const r of rooms) {
    const [id, name, kind] = SECTIONS[r.sec]; r.section = id; r.sectionName = name;
    r.kind = r === memoryRoom ? 'memory' : r.role === 'treasure' ? 'store' : (r.cavern || hasWater(r)) && r !== start && r !== exit ? 'pump' : kind === 'store' && r.role !== 'treasure' ? 'pens' : kind;
  }
  // lockdown set pieces belong to the Chapel where one exists
  { const chap = rooms.filter((r) => r.section === 'chapel' && r.role === 'roam' && !r.cavern).sort((a, b) => b.w * b.h - a.w * a.h)[0]; if (chap && !rooms.some((r) => r.role === 'arena' && r.section === 'chapel')) { chap.role = 'arena'; chap.cleared = false; } }
  // ---- reachable ground (after every edit above), used to place objectives where the hero can stand
  const reach = new Uint8Array(W * H); { const q = [start.cy * W + start.cx]; reach[q[0]] = 1; for (let h = 0; h < q.length; h++) { const k = q[h], x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + dy) * W + x + dx; if (!reach[n] && get(x + dx, y + dy) === FLOOR) { reach[n] = 1; q.push(n); } } } }
  const ok = (x, y) => get(x, y) === FLOOR && reach[y * W + x];
  // a spot against the north wall with open floor in front: where a captive's vat or cage stands
  const wallSpot = (r, avoid = []) => {
    const c = [];
    for (let x = r.x + 2; x < r.x + r.w - 2; x++) for (let y = r.y; y < r.y + 4; y++) {
      if (get(x, y - 1) !== WALL || !ok(x, y) || !ok(x - 1, y) || !ok(x + 1, y) || !ok(x, y + 1) || !ok(x - 1, y + 1) || !ok(x + 1, y + 1) || !ok(x, y + 2)) continue;
      if (nearDoor(r, x, y, 3) || avoid.some(([ax, ay]) => Math.abs(ax - x) < 4 && Math.abs(ay - y) < 3)) continue;
      c.push([x, y, Math.abs(x - r.cx)]);
    }
    c.sort((a, b) => a[2] - b[2]); return c.length ? [c[0][0], c[0][1]] : null;
  };
  // ---- the floor's objective: captives held in vats and cages, spread through the deeper rooms
  const captives = [];
  const hosts = rooms.filter((r) => r !== start && r !== exit && r !== memoryRoom && r.role !== 'treasure').sort((a, b) => (a.section === 'pens' ? -1 : 0) - (b.section === 'pens' ? -1 : 0) || a.depth - b.depth);
  const wantC = hosts.length >= 8 ? 4 : 3;
  for (const r of hosts) {
    if (captives.length >= wantC) break;
    if (captives.filter((c) => c.room.section === r.section).length >= 2) continue;   // spread them through the sections
    const at = wallSpot(r); if (!at) continue;
    r.captive = at; captives.push({ room: r, tx: at[0], ty: at[1], kind: captives.length % 2 ? 'cage' : 'vat' });
  }
  for (const r of hosts) { if (captives.length >= 3) break; if (r.captive) continue; const at = wallSpot(r); if (at) { r.captive = at; captives.push({ room: r, tx: at[0], ty: at[1], kind: 'cage' }); } }
  // the memory shard's pedestal: the open middle of the quiet room
  let memory = null;
  if (memoryRoom) { let best = null; for (let y = memoryRoom.y + 2; y < memoryRoom.y + memoryRoom.h - 2; y++) for (let x = memoryRoom.x + 2; x < memoryRoom.x + memoryRoom.w - 2; x++) { if (!ok(x, y) || !ok(x - 1, y) || !ok(x + 1, y) || !ok(x, y + 1) || !ok(x, y - 1)) continue; const d = Math.hypot(x - memoryRoom.cx, y - memoryRoom.cy); if (!best || d < best[2]) best = [x, y, d]; } if (best) memory = { room: memoryRoom, tx: best[0], ty: best[1] }; }
  // the vat the hero woke in: against the start room's north wall, close to the middle
  const wokeAt = wallSpot(start) || (() => { for (let d = 0; d < start.w; d++) for (const x of [start.cx + d, start.cx - d]) for (let y = start.y - 2; y < start.y + 4; y++) if (get(x, y - 1) === WALL && ok(x, y) && ok(x, y + 1)) return [x, y]; return [start.cx, start.cy - 2]; })();
  // the stair down: the reachable open tile nearest the exit room's centre (sealed until the floor's work is done)
  let stairAt = null; { let bd = 1e9; for (let y = exit.y + 1; y < exit.y + exit.h - 1; y++) for (let x = exit.x + 1; x < exit.x + exit.w - 1; x++) { if (!ok(x, y)) continue; const roomy = ok(x - 1, y) && ok(x + 1, y) && ok(x, y - 1) && ok(x, y + 1); const d = Math.hypot(x - exit.cx, y - exit.cy) + (roomy ? 0 : 4); if (d < bd) { bd = d; stairAt = [x, y]; } } }
  // ---- the Warden's Gate is locked: every doorway of the exit room is barred until the gate key is found.
  // The key lies in a room the hero can reach WITHOUT passing those bars (preferably in the Laboratories).
  const locks = exit.doors.map(([x, y]) => [x, y]), lockSet = new Set(locks.map(([x, y]) => y * W + x));
  const reach2 = new Uint8Array(W * H); { const q = [start.cy * W + start.cx]; reach2[q[0]] = 1; for (let h = 0; h < q.length; h++) { const k = q[h], x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + dy) * W + x + dx; if (!reach2[n] && !lockSet.has(n) && get(x + dx, y + dy) === FLOOR) { reach2[n] = 1; q.push(n); } } } }
  const ok2 = (x, y) => ok(x, y) && reach2[y * W + x];
  let key = null;
  { const cand = rooms.filter((r) => r !== start && r !== exit && r !== memoryRoom).sort((a, b) => (b.section === 'labs') - (a.section === 'labs') || (b.role === 'arena') - (a.role === 'arena') || b.depth - a.depth);
    for (const r of cand) { let best = null; for (let y = r.y + 2; y < r.y + r.h - 2; y++) for (let x = r.x + 2; x < r.x + r.w - 2; x++) { if (!ok2(x, y) || !ok2(x + 1, y) || !ok2(x - 1, y) || !ok2(x, y + 1)) continue; if (r.captive && Math.abs(r.captive[0] - x) < 4 && Math.abs(r.captive[1] - y) < 4) continue; const d = Math.hypot(x - (r.cx + 3), y - (r.cy - 2)); if (!best || d < best[2]) best = [x, y, d]; } if (best) { key = { room: r, tx: best[0], ty: best[1] }; r.hasKey = true; break; } } }
  // ---- hazards. Floor spikes: bands across corridors and patterns in the deeper rooms, each with a phase so
  // a row ripples. Arrow slots: launchers on north wall faces firing down a lane on a rhythm.
  const inRoom = (x, y) => rooms.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  const spikes = [], arrows = [], spikeSet = new Set();
  const addSpike = (x, y, ph) => { const k = y * W + x; if (spikeSet.has(k) || !ok(x, y) || lockSet.has(k)) return; if (captives.some((c) => Math.abs(c.tx - x) < 3 && Math.abs(c.ty - y) < 3) || (key && Math.abs(key.tx - x) < 2 && Math.abs(key.ty - y) < 2) || (stairAt && Math.abs(stairAt[0] - x) < 3 && Math.abs(stairAt[1] - y) < 3) || Math.hypot(x - start.cx, y - start.cy) < 14) return; spikeSet.add(k); spikes.push({ tx: x, ty: y, ph }); };
  // corridor cells and the direction they run
  for (let y = 4; y < H - 4; y += 1) for (let x = 3; x < W - 3; x++) {
    if (get(x, y) !== FLOOR || inRoom(x, y) || rooms.some((r) => r.doors.some(([dx, dy]) => Math.abs(dx - x) < 3 && Math.abs(dy - y) < 3))) continue;
    const horiz = get(x - 1, y) === FLOOR && get(x + 1, y) === FLOOR && get(x - 2, y) === FLOOR && get(x + 2, y) === FLOOR, vert = get(x, y - 1) === FLOOR && get(x, y + 1) === FLOOR && get(x, y - 2) === FLOOR && get(x, y + 2) === FLOOR;
    // a band every so often, two tiles thick, rippling along the corridor's width
    if (horiz && !vert && x % 13 < 2 && ((x / 13) | 0) % 2 === ((y / 9) | 0) % 2) addSpike(x, y, (y % 5) * 0.12 + (x % 13) * 0.5);
    else if (vert && !horiz && y % 13 < 2 && ((y / 13) | 0) % 2 === 0) addSpike(x, y, (x % 5) * 0.12 + (y % 13) * 0.5);
    // arrow gauntlets: a horizontal corridor with its north wall right above gets a run of slots
    if (horiz && get(x, y - 1) === WALL && get(x, y - 2) === WALL && x % 3 === 0 && ((x / 30) | 0) % 2 === 1) { let len = 0; while (len < 7 && get(x, y + len) === FLOOR) len++; if (len >= 3) arrows.push({ tx: x, ty: y, len, ph: (x % 15) / 15 }); }
  }
  // spike patterns inside the Pump Works and the Chapel: checker fields flanking the centre
  for (const r of rooms) {
    if (r === start || r === memoryRoom || !(r.section === 'pump' || r.section === 'chapel' || r.section === 'gate')) continue;
    for (const fx of [0.3, 0.7]) { const x0 = Math.floor(r.x + r.w * fx) - 2, y0 = r.cy - 1; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2 === 0 || r.section === 'pump') addSpike(x0 + i, y0 + j, ((i + j) % 4) * 0.25); }
    // and a few arrow slots watching the room from its north wall
    if (r.section !== 'gate') for (let x = r.x + 3; x < r.x + r.w - 3; x += 5) { if (get(x, r.y - 1) === WALL && get(x, r.y - 2) === WALL && ok(x, r.y) && !nearDoor(r, x, r.y, 3) && R() < 0.5 && !(r.captive && Math.abs(r.captive[0] - x) < 4)) { let len = 0; while (len < 9 && get(x, r.y + len) === FLOOR) len++; arrows.push({ tx: x, ty: r.y, len, ph: R() }); } }
  }
  // ---- floor material zones (the lab bake uses room kinds instead; kept for other biomes)
  const zones = [];
  for (const r of rooms) if (R() < 0.65) zones.push({ x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4, mat: 'flag' });
  return { w: W, h: H, cells, seed, rooms, start, exit, zones, biome: 'vat', captives, memory, wokeAt, stairAt, reach, locks, key, spikes, arrows, sections: SECTIONS.map(([id, name]) => ({ id, name })) };
}

// Is this wall cell's south face visible (wall above floor)? Used to mount torches/banners.
export function faceCells(map) {
  const out = [];
  for (let y = 1; y < map.h - 1; y++) for (let x = 1; x < map.w - 1; x++) {
    if (map.cells[y * map.w + x] === WALL && map.cells[(y + 1) * map.w + x] === FLOOR) out.push([x, y]);
  }
  return out;
}
