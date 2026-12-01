import { generateFloor } from '../../src/world/dungeon.js';
const N = Number(process.argv[2]) || 3000; const T = 16;
const stat = { noSecret: 0, secretsAvg: 0, secretOverlap: 0, secretUnreachable: 0, secretDoorOpen: 0, platesAvg: 0, sideArrowsAvg: 0, plateUnwired: 0, arrowInWall: 0, stageBlocked: 0, stageLeak: 0, keyTooDeep: 0, captiveTooDeep: 0, noPensCaptive: 0, noKey: 0, keyBehindOwnDoor: 0, noLocks: 0, spikesAvg: 0, arrowsAvg: 0, sectionsMissing: 0, fewCaptives: 0, captiveUnreachable: 0, noMemory: 0, memoryUnreachable: 0, noWokeVat: 0, roomsTotal: 0, ms: 0, portalInWall: 0, portalUnreachable: 0, exitUnreachable: 0, roomUnreachable: 0, arenaLeak: 0, treasureUnreach: 0, startInWall: 0, noArena: 0, bossSpawnSolid: 0, fewRooms: 0, exitIsCavern: 0, exitNoDoors: 0, arenaNoDoors:0 };
const ex = {};
const note = (k, s) => { stat[k]++; (ex[k] ||= []).length < 6 && ex[k].push(s); };
for (let seed = 1; seed <= N; seed++) {
  const t0 = performance.now(); const m = generateFloor(seed); stat.ms += performance.now() - t0; const W = m.w, H = m.h, c = m.cells; stat.roomsTotal += m.rooms.length;
  const walk = (x, y) => x >= 0 && y >= 0 && x < W && y < H && c[y * W + x] === 0;
  const bfs = (sx, sy, blocked) => { const seen = new Uint8Array(W * H); if (!walk(sx, sy)) return seen; const q = [sy * W + sx]; seen[q[0]] = 1; while (q.length) { const k = q.pop(), x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x + dx, ny = y + dy, n = ny * W + nx; if (!walk(nx, ny) || seen[n] || (blocked && blocked.has(n))) continue; seen[n] = 1; q.push(n); } } return seen; };
  if (m.rooms.length < 14) note('fewRooms', seed + ':' + m.rooms.length);
  const st = m.start, e = m.exit;
  if (!walk(st.cx, st.cy)) note('startInWall', seed);
  const seen = bfs(st.cx, st.cy);
  // portal: centre cell of the exit room; pickup needs hypot(dx, dy*1.4) < 12 px
  if (!walk((m.stairAt || [e.cx, e.cy])[0], (m.stairAt || [e.cx, e.cy])[1])) note('portalInWall', seed);
  // precise reachability: any reachable floor cell with a standable point within the ellipse
  // the stair stands on map.stairAt (the generator's pick); older maps used the room centre
  const sa = m.stairAt || [e.cx, e.cy]; let ok = false; const px = (sa[0] + 0.5) * T, py = (sa[1] + 0.5) * T;
  const solidPx = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return !(tx >= 0 && ty >= 0 && tx < W && ty < H) || c[ty * W + tx] !== 0; };
  const stand = (x, y) => !(solidPx(x - 4, y - 2.4) || solidPx(x + 4, y - 2.4) || solidPx(x - 4, y + 1) || solidPx(x + 4, y + 1));
  for (let y = py - 10; y <= py + 10 && !ok; y += 0.5) for (let x = px - 12; x <= px + 12; x += 0.5) { if (Math.hypot(x - px, (y - py) * 1.4) < 12 && stand(x, y) && seen[Math.floor(y / T) * W + Math.floor(x / T)]) { ok = true; break; } }
  if (!ok) note('portalUnreachable', seed);
  if (e.cavern) stat.exitIsCavern++;
  // each room: is any interior floor cell reachable
  for (const r of m.rooms) {
    let any = false, tot = 0, reach = 0;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (walk(x, y)) { tot++; if (seen[y * W + x]) { reach++; any = true; } }
    if (!any) { note(r === e ? 'exitUnreachable' : r.role === 'treasure' ? 'treasureUnreach' : 'roomUnreachable', seed + ':' + r.role); }
    if (r.role === 'arena' || r.role === 'exit') {
      if (!r.doors.length) note(r.role === 'exit' ? 'exitNoDoors' : 'arenaNoDoors', seed);
      // sealed? BFS from a cell well inside with gates blocked must stay within the room rect (+alcoves)
      const blocked = new Set(r.doors.map(([x, y]) => y * W + x));
      let sx = -1, sy = -1; for (let y = r.y + 2; y < r.y + r.h - 2 && sx < 0; y++) for (let x = r.x + 2; x < r.x + r.w - 2; x++) if (walk(x, y) && seen[y * W + x]) { sx = x; sy = y; break; }
      if (sx >= 0) { const s2 = bfs(sx, sy, blocked); let leak = false; for (const o of m.rooms) if (o !== r && s2[o.cy * W + o.cx]) leak = true; if (s2[st.cy * W + st.cx]) leak = true; if (leak) note('arenaLeak', seed + ':' + r.role); }
    }
  }
  if (!m.rooms.some((r) => r.role === 'arena')) stat.noArena++;
  // objectives: 3+ captives, each standing on ground the hero can reach, a memory pedestal, the hero's own vat
  if ((m.captives || []).length < 3) note('fewCaptives', seed + ':' + (m.captives || []).length);
  for (const cp of m.captives || []) if (!seen[(cp.ty + 1) * W + cp.tx] || !walk(cp.tx, cp.ty)) note('captiveUnreachable', seed);
  if (!m.memory) note('noMemory', seed); else if (!seen[m.memory.ty * W + m.memory.tx]) note('memoryUnreachable', seed);
  if (!m.wokeAt) note('noWokeVat', seed);
  // lock and key: the key must be reachable from the start with every locked doorway treated as a wall
  if (!(m.locks || []).length) note('noLocks', seed);
  if (!m.key) note('noKey', seed); else { const lk = new Set(m.locks.map(([x, y]) => y * W + x)); const s2 = bfs(st.cx, st.cy, lk); if (!s2[m.key.ty * W + m.key.tx]) note('keyBehindOwnDoor', seed); }
  // secret rooms: at least one, sealed (all wall) until opened, and fully walkable from the start once opened
  const secs = m.secrets || []; stat.secretsAvg += secs.length; if (!secs.length) note('noSecret', seed);
  for (const q of secs) {
    if ([...q.cells, ...q.door].some(([x, y]) => c[y * W + x] !== 1)) note('secretDoorOpen', seed);
    for (const r of m.rooms) if (q.x < r.x + r.w + 2 && q.x + q.w + 2 > r.x && q.y < r.y + r.h + 1 && q.y + q.h + 1 > r.y) note('secretOverlap', seed + ':' + r.id);
    const c2 = c.slice(); for (const [x, y] of [...q.cells, ...q.door]) c2[y * W + x] = 0;
    const s3 = new Uint8Array(W * H), qq = [st.cy * W + st.cx]; s3[qq[0]] = 1; while (qq.length) { const k = qq.pop(), x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const n = (y + dy) * W + x + dx; if (c2[n] === 0 && !s3[n]) { s3[n] = 1; qq.push(n); } } }
    if (q.cells.some(([x, y]) => !s3[y * W + x])) note('secretUnreachable', seed);
  }
  // traps: plates are wired to launchers, every launcher stands on walkable ground with wall behind it
  stat.platesAvg += (m.plates || []).length; stat.sideArrowsAvg += m.arrows.filter((a) => a.dir !== 'S').length;
  for (const p of m.plates || []) { if (!m.arrows.some((a) => a.plate === p.id) || p.cells.some(([x, y]) => !seen[y * W + x])) note('plateUnwired', seed); }
  for (const a of m.arrows) { const [bx, by] = a.dir === 'S' ? [0, -1] : a.dir === 'E' ? [-1, 0] : [1, 0]; if (!walk(a.tx, a.ty) || c[(a.ty + by) * W + a.tx + bx] !== 1) note('arrowInWall', seed + ':' + a.dir); }
  // forced story order: with the doorways of every section >= k sealed, every room of an earlier section can
  // still be walked to, and no room of a sealed section can
  for (let k = 1; k <= 5; k++) {
    const bl = new Set(); for (const r of m.rooms) if (r.sec >= k) for (const [x, y] of r.doors) bl.add(y * W + x);
    const s4 = bfs(st.cx, st.cy, bl);
    for (const r of m.rooms) { let any = false; for (let y = r.y; y < r.y + r.h && !any; y++) for (let x = r.x; x < r.x + r.w; x++) if (s4[y * W + x]) { any = true; break; } if (r.sec < k && !any) note('stageBlocked', seed + ':k' + k + ':r' + r.id); if (r.sec >= k && any) note('stageLeak', seed + ':k' + k + ':r' + r.id); }
  }
  if (m.key && m.key.room.sec > 4) note('keyTooDeep', seed);
  for (const cp of m.captives || []) if (cp.room.sec > 4) note('captiveTooDeep', seed);
  if (!(m.captives || []).some((cp) => cp.room.sec <= 1)) stat.noPensCaptive++;
  stat.spikesAvg += (m.spikes || []).length; stat.arrowsAvg += (m.arrows || []).length;
  if (new Set(m.rooms.map((r) => r.section)).size < 5) note('sectionsMissing', seed);
  // boss spawn point
  if (solidPx((e.cx + 0.5) * T, (e.y + 3.5) * T)) note('bossSpawnSolid', seed);
}
stat.secretsAvg = +(stat.secretsAvg / N).toFixed(2); stat.platesAvg = +(stat.platesAvg / N).toFixed(1); stat.sideArrowsAvg = +(stat.sideArrowsAvg / N).toFixed(1); stat.spikesAvg = Math.round(stat.spikesAvg / N); stat.arrowsAvg = Math.round(stat.arrowsAvg / N); stat.roomsAvg = +(stat.roomsTotal / N).toFixed(1); stat.msAvg = +(stat.ms / N).toFixed(1); delete stat.roomsTotal; delete stat.ms;
console.log(N, 'seeds'); console.log(stat); console.log(ex);
const HARD = ['noSecret', 'secretOverlap', 'secretUnreachable', 'secretDoorOpen', 'plateUnwired', 'arrowInWall', 'stageBlocked', 'stageLeak', 'keyTooDeep', 'captiveTooDeep', 'noKey', 'keyBehindOwnDoor', 'noLocks', 'sectionsMissing', 'fewCaptives', 'captiveUnreachable', 'noMemory', 'memoryUnreachable', 'noWokeVat', 'portalInWall', 'portalUnreachable', 'exitUnreachable', 'roomUnreachable', 'arenaLeak', 'treasureUnreach', 'startInWall', 'bossSpawnSolid', 'fewRooms', 'exitNoDoors', 'arenaNoDoors'];
const bad = HARD.filter((k) => stat[k] > 0); if (bad.length) { console.log('FAIL', bad.join(', ')); process.exit(1); } else console.log('PASS');
