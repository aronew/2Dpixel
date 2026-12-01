import { generateFloor } from '../../src/world/dungeon.js';
const N = 3000; let waterCause = 0, wallCause = 0, cavStart = 0; const leakKinds = {}; let leakSeeds = 0; const samples = [];
let unreachSeeds = 0, softlockSeeds = 0;
for (let seed = 1; seed <= N; seed++) {
  const m = generateFloor(seed); const W = m.w, H = m.h, c = m.cells;
  const walkF = (x, y) => x >= 0 && y >= 0 && x < W && y < H && c[y * W + x] === 0;
  const walkW = (x, y) => x >= 0 && y >= 0 && x < W && y < H && c[y * W + x] !== 1;
  const bfs = (sx, sy, walk, blocked) => { const seen = new Int32Array(W * H).fill(-1); const q = [sy * W + sx]; seen[q[0]] = q[0]; let h = 0; while (h < q.length) { const k = q[h++], x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x + dx, ny = y + dy, n = ny * W + nx; if (!walk(nx, ny) || seen[n] >= 0 || (blocked && blocked.has(n))) continue; seen[n] = k; q.push(n); } } return seen; };
  const a = bfs(m.start.cx, m.start.cy, walkF), b = bfs(m.start.cx, m.start.cy, walkW);
  const roomReach = (s, r) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (s[y * W + x] >= 0) return true; return false; };
  let un = false, exitUn = false;
  for (const r of m.rooms) if (!roomReach(a, r)) { un = true; if (r === m.exit) exitUn = true; if (roomReach(b, r)) waterCause++; else wallCause++; }
  if (un) unreachSeeds++; if (exitUn) softlockSeeds++;
  if (un && samples.length < 3) { const cav = m.rooms.find((r) => r.cavern); samples.push({ seed, cavern: cav && [cav.x, cav.y, cav.w, cav.h, cav.cx, cav.cy], ford: cav && [cav.cx - 3, cav.cx + 1, cav.y + Math.floor(cav.h * 0.62)], roles: m.rooms.filter((r) => !roomReach(a, r)).map((r) => r.role + '@' + r.cx + ',' + r.cy) });
    if (cav) { const ry = cav.y + Math.floor(cav.h * 0.62); let s = ''; for (let y = ry - 3; y <= ry + 5; y++) { for (let x = cav.x - 1; x <= cav.x + cav.w; x++) s += '.#~'[c[y * W + x]]; s += '\n'; } samples[samples.length - 1].map = s; } }
  // leaks
  let leaked = false;
  for (const r of m.rooms) if (r.role === 'arena' || r.role === 'exit') {
    const blocked = new Set(r.doors.map(([x, y]) => y * W + x));
    let sx = -1, sy = -1; for (let y = r.y + 2; y < r.y + r.h - 2 && sx < 0; y++) for (let x = r.x + 2; x < r.x + r.w - 2; x++) if (walkF(x, y)) { sx = x; sy = y; break; }
    if (sx < 0) continue; const s2 = bfs(sx, sy, walkF, blocked);
    // find escaping cells: reached cells outside rect whose parent is inside-or-adjacent
    const inRect = (x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    let esc = null; for (let k = 0; k < W * H && !esc; k++) if (s2[k] >= 0) { const x = k % W, y = (k / W) | 0; if (!inRect(x, y)) { const out = Math.max(r.x - x, x - (r.x + r.w - 1), r.y - y, y - (r.y + r.h - 1)); if (out >= 3) esc = [x, y]; } }
    if (esc) { leaked = true; // classify: walk back to find first cell outside rect
      let k = esc[1] * W + esc[0], first = null; while (s2[k] !== k) { const x = k % W, y = (k / W) | 0; if (!inRect(x, y)) first = [x, y]; k = s2[k]; }
      const [fx, fy] = first; const kind = (fx < r.x || fx >= r.x + r.w) && (fy < r.y || fy >= r.y + r.h) ? 'corner' : fy < r.y ? 'north' : fy >= r.y + r.h ? 'south' : fx < r.x ? 'west' : 'east';
      // was this cell a pre-filter door candidate whose outer neighbour is not floor?
      const outC = kind === 'north' ? c[(fy - 1) * W + fx] : kind === 'south' ? c[(fy + 1) * W + fx] : kind === 'west' ? c[fy * W + fx - 1] : kind === 'east' ? c[fy * W + fx + 1] : -1;
      const key = kind + ':outer=' + (outC === 1 ? 'wall' : outC === 2 ? 'water' : outC);
      leakKinds[key] = (leakKinds[key] || 0) + 1; }
  }
  if (leaked) leakSeeds++;
}
console.log({ unreachSeeds, softlockSeeds, waterCause, wallCause, leakSeeds, leakKinds });
for (const s of samples) { console.log(JSON.stringify({ ...s, map: undefined })); console.log(s.map); }
