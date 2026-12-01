// Procedural Spire floor: scattered rooms joined by an MST (+ a few loops) of wide corridors.
// Everything not carved is raised, unwalkable ground (drawn as dark wall tops with trim).
// Returns the tile map plus room metadata used for encounters and set dressing.
import { FLOOR, WALL, PIT } from '../art/terrain.js';
import { mulberry32 } from '../art/rng.js';

export function generateFloor(seed = 1, opts = {}) {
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
