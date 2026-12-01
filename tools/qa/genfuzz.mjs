import { generateFloor } from '../../src/world/dungeon.js';
const N = 3000; const T = 16;
const stat = { portalInWall: 0, portalUnreachable: 0, exitUnreachable: 0, roomUnreachable: 0, arenaLeak: 0, treasureUnreach: 0, startInWall: 0, noArena: 0, bossSpawnSolid: 0, fewRooms: 0, exitIsCavern: 0, exitNoDoors: 0, arenaNoDoors:0 };
const ex = {};
const note = (k, s) => { stat[k]++; (ex[k] ||= []).length < 6 && ex[k].push(s); };
for (let seed = 1; seed <= N; seed++) {
  const m = generateFloor(seed); const W = m.w, H = m.h, c = m.cells;
  const walk = (x, y) => x >= 0 && y >= 0 && x < W && y < H && c[y * W + x] === 0;
  const bfs = (sx, sy, blocked) => { const seen = new Uint8Array(W * H); if (!walk(sx, sy)) return seen; const q = [sy * W + sx]; seen[q[0]] = 1; while (q.length) { const k = q.pop(), x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x + dx, ny = y + dy, n = ny * W + nx; if (!walk(nx, ny) || seen[n] || (blocked && blocked.has(n))) continue; seen[n] = 1; q.push(n); } } return seen; };
  if (m.rooms.length < 8) note('fewRooms', seed + ':' + m.rooms.length);
  const st = m.start, e = m.exit;
  if (!walk(st.cx, st.cy)) note('startInWall', seed);
  const seen = bfs(st.cx, st.cy);
  // portal: centre cell of the exit room; pickup needs hypot(dx, dy*1.4) < 12 px
  if (!walk(e.cx, e.cy)) note('portalInWall', seed);
  // precise reachability: any reachable floor cell with a standable point within the ellipse
  let ok = false; const px = (e.cx + 0.5) * T, py = (e.cy + 0.5) * T;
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
  // boss spawn point
  if (solidPx((e.cx + 0.5) * T, (e.y + 3.5) * T)) note('bossSpawnSolid', seed);
}
console.log(N, 'seeds'); console.log(stat); console.log(ex);
