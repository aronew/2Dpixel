// Chunk-and-socket floor generator.
//
// The pipeline: one or more linear regions (entrance, then feature chunks a few cells apart, then
// the exit, each pair joined by path chunks along an A* route), optional loop connections, and a
// wave-function-collapse fill of every leftover cell with border chunks. Spawn areas on the placed
// chunks are then rolled into enemy camps with a separate RNG.
//
// Sockets live on a shared lattice of (2W+1) x (2H+1) points: a cell's MiddleRight is the same point
// as its right neighbour's MiddleLeft, and corners are shared by four cells. Writes are "first
// writer wins"; a chunk fits where each of its sockets can connect to what is already there.
import { mulberry32 } from '../art/rng.js';
import { CONNECTION_TYPES as TYPES, DEFAULT_CONNECTION, SOCKETS, DIRS, CHUNKS, byRole } from './chunks.js';
import { pickGroup } from '../game/spawns.js';

export class GenFail extends Error {}
// Treasure rooms stay dead ends, and gated halls keep to the doors the main line gave them, so
// neither hosts a side branch or a loop.
const DEAD_END = new Set(['treasure', 'arena']);
const fail = (msg) => { throw new GenFail(msg); };

const base = (t) => (TYPES[t] && TYPES[t].baseValue) || t; // variations compare as their base type
// a = socket of the chunk being placed, b = what the lattice already holds. One-directional.
export function canConnect(a, b) {
  if (!a || !b) return true;
  const A = base(a), B = base(b);
  if (A === B) return true;
  return TYPES[B].category === 'Wall' ? TYPES[A].allowedWalls.includes(B) : TYPES[A].allowedFloors.includes(B);
}
const isFloor = (t) => !!t && TYPES[base(t)].category === 'Floor';

export function generateChunks(seed, recipe, build = (S) => S) {
  const rnd = mulberry32(seed);
  const W = recipe.grid.w, H = recipe.grid.h, floor = recipe.floor || 1;
  const randInt = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const weighted = (items) => { let r = rnd() * items.reduce((s, x) => s + x.weight, 0); for (const x of items) { r -= x.weight; if (r < 0) return x; } return items[items.length - 1]; };
  const inGrid = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const lkey = (x, y, s) => (2 * y + 1 + SOCKETS[s][1]) * 512 + 2 * x + 1 + SOCKETS[s][0];
  const onFloor = (c) => !c.floors || (floor >= c.floors[0] && floor <= c.floors[1]);

  let S;
  const newState = () => ({ w: W, h: H, occ: new Int16Array(W * H).fill(-1), lat: new Map(), placed: [], uses: new Map(), links: new Set() });
  const snapshot = () => ({ occ: S.occ.slice(), lat: new Map(S.lat), placed: S.placed.map((p) => (p.role === 'path' ? { ...p } : p)), uses: new Map(S.uses), links: new Set(S.links) });
  const restore = (snap) => Object.assign(S, snap);
  const occAt = (x, y) => (inGrid(x, y) ? S.occ[y * W + x] : -2);
  const isPath = (x, y) => { const i = occAt(x, y); return i >= 0 && S.placed[i].role === 'path'; };
  const walkable = (x, y) => occAt(x, y) === -1 || isPath(x, y); // free, or an existing corridor to join
  const link = (a, b) => S.links.add(a < b ? a + '|' + b : b + '|' + a);
  const linked = (a, b) => S.links.has(a < b ? a + '|' + b : b + '|' + a);
  const cellOf = (p, x, y) => p.chunk.cells.find((c) => p.ax + c.pos[0] === x && p.ay + c.pos[1] === y);

  function fits(chunk, ax, ay) {
    for (const c of chunk.cells) {
      const x = ax + c.pos[0], y = ay + c.pos[1];
      if (occAt(x, y) !== -1) return false;
      for (const s in c.sockets) if (!canConnect(c.sockets[s], S.lat.get(lkey(x, y, s)))) return false;
    }
    // restriction flags: these sides must connect to an open edge of whatever is already there
    if (chunk.must) for (const D of Object.values(DIRS)) {
      if (!(chunk.must & D.bit)) continue;
      const nx = ax + D.d[0], ny = ay + D.d[1], i = occAt(nx, ny);
      if (i < 0 || S.placed[i].role === 'path' || S.placed[i].role === 'border') return false;
      if (chunk.mustOpen && S.placed[i].chunk.ring) return false; // shores hang off open rooms only
      const nc = cellOf(S.placed[i], nx, ny);
      if (!nc || !(nc.portal & DIRS[D.opp].bit)) return false;
    }
    return true;
  }
  function writeSockets(chunk, ax, ay) {
    for (const c of chunk.cells) for (const s in c.sockets) { const k = lkey(ax + c.pos[0], ay + c.pos[1], s); if (!S.lat.has(k)) S.lat.set(k, c.sockets[s]); }
  }
  function place(chunk, ax, ay) {
    const idx = S.placed.length, cells = chunk.cells.map((c) => [ax + c.pos[0], ay + c.pos[1]]);
    for (const [x, y] of cells) S.occ[y * W + x] = idx;
    writeSockets(chunk, ax, ay);
    S.placed.push({ idx, chunk, role: chunk.role, ax, ay, cells });
    S.uses.set(chunk.name, (S.uses.get(chunk.name) || 0) + 1);
    return idx;
  }
  // Doors: open outer edges of a placed room whose outside cell is free or a corridor.
  function doors(idx) {
    const p = S.placed[idx], out = [];
    for (const c of p.chunk.cells) for (const [dir, D] of Object.entries(DIRS)) {
      if (!(c.portal & D.bit)) continue;
      const x = p.ax + c.pos[0], y = p.ay + c.pos[1], nx = x + D.d[0], ny = y + D.d[1];
      if (walkable(nx, ny)) out.push({ from: [x, y], cell: [nx, ny], dir });
    }
    return out;
  }
  // do two placed rooms offer each other an open edge across a shared wall?
  function facing(a, b) {
    const A = S.placed[a], B = S.placed[b];
    for (const c of A.chunk.cells) for (const D of Object.values(DIRS)) {
      if (!(c.portal & D.bit)) continue;
      const nx = A.ax + c.pos[0] + D.d[0], ny = A.ay + c.pos[1] + D.d[1];
      if (occAt(nx, ny) !== b) continue;
      const nc = cellOf(B, nx, ny);
      if (nc && nc.portal & DIRS[D.opp].bit) return true;
    }
    return false;
  }
  const footDist = (a, b) => { let m = 1e9; for (const [x, y] of a) for (const [u, v] of b) m = Math.min(m, Math.abs(x - u) + Math.abs(y - v)); return m; };

  // A* over cells with a Manhattan heuristic. Existing corridors are cheaper, so routes merge.
  function astar(start, goals) {
    const gk = new Set(goals.map(([x, y]) => y * W + x)), sk = start[1] * W + start[0];
    const h = (x, y) => { let m = 1e9; for (const [u, v] of goals) m = Math.min(m, Math.abs(x - u) + Math.abs(y - v)); return m; };
    const open = [[h(start[0], start[1]), 0, sk]], came = new Map([[sk, -1]]), cost = new Map([[sk, 0]]);
    while (open.length) {
      open.sort((a, b) => a[0] - b[0]);
      const [, g, k] = open.shift(), x = k % W, y = (k / W) | 0;
      if (gk.has(k)) { const p = []; let c = k; while (c >= 0) { p.unshift([c % W, (c / W) | 0]); c = came.get(c); } return p; }
      if (g > cost.get(k)) continue;
      for (const [dx, dy] of shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]])) {
        const nx = x + dx, ny = y + dy, nk = ny * W + nx;
        if (!walkable(nx, ny)) continue;
        const ng = g + (isPath(nx, ny) ? 0.6 : 1);
        if (!cost.has(nk) || ng < cost.get(nk)) { cost.set(nk, ng); came.set(nk, k); open.push([ng + h(nx, ny), ng, nk]); }
      }
    }
    return null;
  }
  // Corridor cells are placed as bare masks while regions grow, so later routes can add arms to
  // them; `finalisePaths` swaps each mask for a path chunk before the WFC fill.
  function pathCell(x, y) {
    let i = occAt(x, y);
    if (i === -1) { i = S.placed.length; S.occ[y * W + x] = i; S.placed.push({ idx: i, chunk: null, role: 'path', mask: 0, ax: x, ay: y, cells: [[x, y]] }); const k = lkey(x, y, 'Center'); if (!S.lat.has(k)) S.lat.set(k, DEFAULT_CONNECTION); }
    return S.placed[i];
  }
  function openArm(x, y, dir) {
    const k = lkey(x, y, DIRS[dir].s), cur = S.lat.get(k);
    if (cur && !isFloor(cur)) fail('corridor arm meets a wall');
    if (!cur) S.lat.set(k, DEFAULT_CONNECTION);
    pathCell(x, y).mask |= DIRS[dir].bit;
  }
  const dirBetween = ([x, y], [u, v]) => Object.keys(DIRS).find((d) => x + DIRS[d].d[0] === u && y + DIRS[d].d[1] === v);
  function layPath(route, entryDoor, exitDoor) {
    openArm(route[0][0], route[0][1], DIRS[entryDoor.dir].opp);
    for (let i = 0; i + 1 < route.length; i++) { const d = dirBetween(route[i], route[i + 1]); openArm(route[i][0], route[i][1], d); openArm(route[i + 1][0], route[i + 1][1], DIRS[d].opp); }
    const last = route[route.length - 1];
    openArm(last[0], last[1], DIRS[exitDoor.dir].opp);
  }
  function finalisePaths() {
    const pool = byRole('path');
    for (const p of S.placed) {
      if (p.role !== 'path' || p.chunk) continue;
      p.chunk = weighted(pool.filter((c) => c.mask === p.mask));
      writeSockets(p.chunk, p.ax, p.ay);
    }
  }

  // ---------- step: linear region
  function pickChunk(slot, chain) {
    const pool = CHUNKS.filter((c) => (c.role === 'feature' || c.role === 'filler') && c.slot === slot && onFloor(c)
      && (c.maxUses == null || (S.uses.get(c.name) || 0) + chain.filter((q) => q === c).length < c.maxUses));
    return pool.length ? weighted(pool) : null;
  }
  function placeNext(prev, chunk, step) {
    const minD = step.featureMinDistance, maxD = step.featureMaxDistance;
    for (let tries = 0; tries < (step.placeTries ?? 60); tries++) {
      const pd = doors(prev); if (!pd.length) return -1;
      const d = pd[Math.floor(rnd() * pd.length)];
      const ax = d.cell[0] + randInt(-(maxD + chunk.cw), maxD + 1), ay = d.cell[1] + randInt(-(maxD + chunk.ch), maxD + 1);
      if (!fits(chunk, ax, ay)) continue;
      const foot = chunk.cells.map((c) => [ax + c.pos[0], ay + c.pos[1]]);
      const gap = footDist(S.placed[prev].cells, foot) - 1; // free cells between the two chunks
      if (gap < minD || gap > maxD) continue;
      const snap = snapshot();
      const idx = place(chunk, ax, ay), nd = doors(idx);
      if (gap === 0) { // the rooms share a wall: they join through facing doorways, no corridor
        if (facing(prev, idx)) { link(prev, idx); return idx; }
        restore(snap); continue;
      }
      const route = nd.length && walkable(d.cell[0], d.cell[1]) ? astar(d.cell, nd.map((q) => q.cell)) : null;
      if (route && route.length - 1 <= maxD + (step.slack ?? 4)) {
        const last = route[route.length - 1];
        layPath(route, d, nd.find((q) => q.cell[0] === last[0] && q.cell[1] === last[1]));
        link(prev, idx);
        return idx;
      }
      restore(snap);
    }
    return -1;
  }
  function linearRegion(step) {
    let prev;
    if (step.from === 'placed') {
      // a side branch: hang the chain off a room that is already down
      const hosts = shuffle(S.placed.filter((p) => (p.role === 'entrance' || p.role === 'feature' || p.role === 'filler') && !DEAD_END.has(p.chunk.kind) && doors(p.idx).length));
      if (!hosts.length) fail('no host for branch');
      prev = hosts[0].idx;
    } else {
      const ents = byRole('entrance').filter(onFloor);
      const ent = weighted(ents);
      const cx = step.center ? step.center[0] : randInt(1, W - ent.cw - 1), cy = step.center ? step.center[1] : randInt(1, H - ent.ch - 1);
      if (!fits(ent, cx, cy)) fail('entrance does not fit');
      prev = place(ent, cx, cy);
    }
    const chain = [];
    if (step.pick === 'kit') {
      // the reference's candidate list: at most one counted room and two fillers, shuffled together
      const counted = shuffle(CHUNKS.filter((c) => c.role === 'feature' && (step.counted || []).includes(c.slot) && onFloor(c) && (S.uses.get(c.name) || 0) < (c.maxUses ?? 99))).slice(0, 1);
      const fillers = shuffle(CHUNKS.filter((c) => c.role === 'filler' && onFloor(c))).slice(0, 2);
      for (const c of shuffle(counted.concat(fillers))) { const idx = placeNext(prev, c, step); if (idx >= 0) prev = idx; }
      return;
    }
    const k = randInt(step.featureMin, step.featureMax);
    const slots = (step.require || []).slice();
    while (slots.length < k) slots.push(step.fill || 'roam');
    shuffle(slots);
    if (step.openWith) { const i = slots.indexOf(step.openWith); if (i > 0) [slots[0], slots[i]] = [slots[i], slots[0]]; }
    for (const s of slots.concat(step.end || [])) { const c = pickChunk(s, chain); if (c) chain.push(c); else if (s !== (step.fill || 'roam')) fail('no chunk for slot ' + s); }
    if (step.exit) chain.push(weighted(byRole('exit').filter(onFloor)));
    for (const chunk of chain) {
      const idx = placeNext(prev, chunk, step);
      if (idx < 0) fail('could not place ' + chunk.name);
      prev = idx;
    }
  }

  // ---------- step: extra connections (loops) between rooms that sit near each other
  function connectChunks(step) {
    const rooms = S.placed.filter((p) => (p.role === 'entrance' || p.role === 'feature' || p.role === 'filler') && !DEAD_END.has(p.chunk.kind));
    const pairs = [];
    for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i], b = rooms[j];
      if (!linked(a.idx, b.idx) && footDist(a.cells, b.cells) - 1 <= step.maxDistance) pairs.push([a, b]);
    }
    let made = 0;
    for (const [a, b] of shuffle(pairs)) {
      if (made >= step.count) break;
      const da = shuffle(doors(a.idx)), db = doors(b.idx);
      if (!da.length || !db.length) continue;
      for (const d of da.slice(0, 3)) {
        const route = astar(d.cell, db.map((q) => q.cell));
        if (!route || route.length - 1 > step.maxDistance + (step.slack ?? 2)) continue;
        const last = route[route.length - 1];
        layPath(route, d, db.find((q) => q.cell[0] === last[0] && q.cell[1] === last[1]));
        link(a.idx, b.idx); made++;
        break;
      }
    }
  }

  // ---------- step: WFC fill
  // Each free cell holds the border chunks that still fit. Lowest "entropy" first, where entropy is
  // the summed weight of the remaining options, then a weighted collapse, then propagation to the
  // neighbours through the shared lattice. A cell with no option left fails the whole attempt.
  function wfc() {
    finalisePaths();
    const pool = byRole('border').filter((c) => c.cells.length === 1 && onFloor(c));
    const opts = new Map();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (occAt(x, y) === -1) opts.set(y * W + x, pool.filter((c) => fits(c, x, y)));
    const queue = [];
    const refresh = (k) => { const x = k % W, y = (k / W) | 0, o = opts.get(k), now = o.filter((c) => fits(c, x, y)); opts.set(k, now); return now.length !== o.length; };
    while (opts.size) {
      let best = -1, bestE = Infinity;
      for (const [k, o] of opts) {
        if (!o.length) fail('WFC contradiction');
        const e = o.reduce((s, c) => s + c.weight, 0) + rnd() * 1e-6;
        if (e < bestE) { bestE = e; best = k; }
      }
      const x = best % W, y = (best / W) | 0;
      place(weighted(opts.get(best)), x, y);
      opts.delete(best);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) if (inGrid(x + dx, y + dy)) queue.push((y + dy) * W + x + dx);
      while (queue.length) {
        const k = queue.shift();
        if (!opts.has(k) || !refresh(k)) continue;
        const u = k % W, v = (k / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inGrid(u + dx, v + dy)) queue.push((v + dy) * W + u + dx);
      }
    }
  }

  const STEPS = { LinearRegion: linearRegion, ConnectChunks: connectChunks, WFC: wfc };
  let err = null;
  for (let attempt = 1; attempt <= (recipe.maxTries ?? 40); attempt++) {
    S = newState();
    try {
      for (const st of recipe.steps) {
        if (st.enabled === false) continue;
        if (!st.optional) { STEPS[st.type](st); continue; }
        const snap = snapshot();
        try { STEPS[st.type](st); } catch (e) { if (!(e instanceof GenFail)) throw e; restore(snap); }
      }
      S.attempts = attempt; S.seed = seed; S.floor = floor;
      return build(S);
    } catch (e) { if (!(e instanceof GenFail)) throw e; err = e; }
  }
  throw new GenFail('Could not generate map: ' + (err && err.message));
}

// Roll every spawn area of the placed chunks into camps. Uses its own RNG so that changing the
// population never changes the layout. A camp spawns when roll < chance; its group is a uniform
// pick from the area's size class.
export function populate(S, seed, floor = 1) {
  const rnd = mulberry32((seed ^ 0x5bd1e995) >>> 0), camps = [];
  for (const p of S.placed) for (const a of p.chunk.spawnAreas || []) {
    if (rnd() >= a.chance) continue;
    const g = a.type === 'Custom' ? pickGroup(a.custom, floor, rnd) : pickGroup(a.type, floor, rnd); // an area may name its own collection
    if (g) camps.push({ placed: p.idx, area: a, type: a.type, group: g.name, enemies: g.enemies });
  }
  return camps;
}

// Debug view of the socket lattice: '.' floor, '#' wall, '~' brine; S start, X exit, letters for rooms.
export function asciiLattice(S) {
  const rows = [], glyph = { start: 'S', exit: 'X', arena: 'A', treasure: 'T', quiet: 'Q', roam: 'r', nook: 'n' };
  for (let ly = 0; ly <= 2 * S.h; ly++) {
    let r = '';
    for (let lx = 0; lx <= 2 * S.w; lx++) {
      const t = S.lat.get(ly * 512 + lx);
      let ch = !t ? ' ' : isFloor(t) ? '.' : base(t) === 'Brine' ? '~' : '#';
      if (lx % 2 && ly % 2) { const p = S.placed[S.occ[((ly - 1) / 2) * S.w + (lx - 1) / 2]]; if (p && p.chunk.kind && ch === '.') ch = glyph[p.chunk.kind] || ch; }
      r += ch;
    }
    rows.push(r);
  }
  return rows;
}
