// Town checks: every door, stair, bridge, the portal and every NPC post must be reachable on foot
// from the wake point (pixel-level flood with the real collider), wander boxes must be open ground,
// and a random walk with dashes must never leave the hero embedded in a solid.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 800, height: 480 } }); const logs = [];
page.on('pageerror', (e) => logs.push(String(e.stack).split('\n').slice(0, 3).join(' | ')));
// optional: serve missing /props files from a fallback dir (PROPS_FALLBACK) while another branch of work has them in flux
const fb = process.env.PROPS_FALLBACK;
if (fb) await page.route('**/props/**', async (route) => { const p = new URL(route.request().url()).pathname; if (!fs.existsSync(path.join(root, 'public', p)) && fs.existsSync(path.join(fb, p))) return route.fulfill({ body: fs.readFileSync(path.join(fb, p)), contentType: 'image/png' }); return route.continue(); });
if (page.routeWebSocket) await page.routeWebSocket(/.*/, () => {});   // no hot reload while other work edits the tree
await page.goto('http://localhost:5173/?notitle&scale=1&fresh&town=' + (process.argv[2] || ''));
await page.waitForFunction(() => window.__game && window.__frames > 3, null, { timeout: 240000 });
const out = await page.evaluate(async () => {
  const g = window.__game, town = { BUILDINGS: g.map.buildings, TOWN: { stairs: g.map.stairs, bridgeRects: g.map.bridgeRects, arrive: g.map.arrive, wake: g.map.wake } }, T = 16, W = g.map.w * T, H = g.map.h * T, p = g.player;
  const hit = (x, y) => { const r = 4; if (g.solidAt(x - r, y - r * 0.6) || g.solidAt(x + r, y - r * 0.6) || g.solidAt(x - r, y + 1) || g.solidAt(x + r, y + 1)) return true; for (const [px, py, pr] of g.S.solid) if (Math.hypot(x - px, (y - py) * 1.4) < pr + r - 0.5) return true; return false; };
  // 4px lattice flood from the hero
  const S = 4, gw = Math.floor(W / S), gh = Math.floor(H / S), seen = new Uint8Array(gw * gh), q = [];
  const start = [Math.floor(p.x / S), Math.floor(p.y / S)]; seen[start[1] * gw + start[0]] = 1; q.push(start);
  for (let h = 0; h < q.length; h++) { const [x, y] = q[h]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = ny * gw + nx; if (nx < 1 || ny < 1 || nx >= gw - 1 || ny >= gh - 1 || seen[k] || hit(nx * S + 2, ny * S + 2)) continue; seen[k] = 1; q.push([nx, ny]); } }
  const reach = (x, y, rad = 14) => { for (let j = -rad; j <= rad; j += 4) for (let i = -rad; i <= rad; i += 4) { const gx = Math.floor((x + i) / S), gy = Math.floor((y + j) / S); if (gx >= 0 && gy >= 0 && gx < gw && gy < gh && seen[gy * gw + gx]) return true; } return false; };
  const res = { reachablePx: q.length * 16, unreachable: [], badWander: [], interactOk: [] };
  for (const it of g.S.interact) { const ok = reach(it.x, it.y, Math.min(it.r - 6, 22)); res.interactOk.push((it.id || it.kind) + ':' + ok); if (!ok) res.unreachable.push('interact ' + (it.id || it.kind)); }
  for (const b of town.BUILDINGS) if (!reach(b.cx * T, (b.by + 2) * T, 6)) res.unreachable.push('leave-interior spawn ' + b.id);
  for (const s of town.TOWN.stairs) { if (!reach((s.x0 + s.w / 2) * T, (s.y0 - 0.5) * T, 8)) res.unreachable.push('stair top ' + s.x0); if (!reach((s.x0 + s.w / 2) * T, (s.y0 + 3.5) * T, 8)) res.unreachable.push('stair foot ' + s.x0); }
  for (const [bx, by, bw] of town.TOWN.bridgeRects) { if (!reach((bx - 0.5) * T, (by + 1) * T, 8) || !reach((bx + bw + 0.5) * T, (by + 1) * T, 8) || !reach((bx + bw / 2) * T, (by + 1) * T, 4)) res.unreachable.push('bridge ' + by); }
  for (const [n, [x, y]] of [['arrive', town.TOWN.arrive], ['wake', town.TOWN.wake]]) if (!reach(x * T, y * T, 4)) res.unreachable.push(n);
  const sp = g.S.spots; const posts = [['smith', { x: sp.smith[0], y: sp.smith[1] }], ['apoth', { x: sp.apoth[0], y: sp.apoth[1] }], ...sp.rootlings.map((r, i) => ['rootling' + i, r]), ...g.S.critters.map((c, i) => ['critter' + i, c])];
  for (const [n, s] of posts) {
    const duck = g.S.critters.some((c) => c === s && c.b && g.solidAt(c.x, c.y) && !g.wallAt(c.x, c.y));   // ducks live on water
    if (s.b) { let bad = 0, tot = 0; for (let y = s.b[2]; y <= s.b[3]; y += 4) for (let x = s.b[0]; x <= s.b[1]; x += 4) { tot++; const sol = g.solidAt(x, y), wat = sol && !g.wallAt(x, y); if (duck ? !wat : (sol || g.S.solid.some(([px, py, pr]) => Math.hypot(x - px, (y - py) * 1.4) < pr))) bad++; } if (bad) res.badWander.push(`${n} ${bad}/${tot}`); }
    else if (g.solidAt(s.x, s.y)) res.badWander.push(n + ' stands in a solid');
  }
  // collision fuzz
  let seedR = 7; const R = () => { seedR = (seedR * 1664525 + 1013904223) >>> 0; return seedR / 4294967296; };
  let inSolid = 0, maxStreak = 0, streak = 0; const keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD']; const spotsT = [[52, 35], [52, 14], [21, 35], [23, 60], [92, 56], [48, 60], [22, 17], [86, 18], [86, 37], [70, 33], [52, 44], [30, 46]];
  const emb = () => g.solidAt(p.x - 4, p.y - 2.4) || g.solidAt(p.x + 4, p.y - 2.4) || g.solidAt(p.x - 4, p.y + 1) || g.solidAt(p.x + 4, p.y + 1);
  for (let i = 0; i < 24000; i++) {
    if (window.__game !== g) break;
    if (i % 2000 === 0) { const [sx, sy] = spotsT[(i / 2000) % spotsT.length]; p.x = sx * T; p.y = sy * T; }
    if (i % 18 === 0) { g.input.keys.clear(); for (const k of keys) if (R() < 0.4) g.input.keys.add(k); g.input.mouse.x = R() * 640; g.input.mouse.y = R() * 360; }
    if (R() < 0.03) g.input.pressed.add('Space'); g.leaving = 0; g.panel = null;
    g.update(1 / 60);
    if (emb()) { inSolid++; streak++; maxStreak = Math.max(maxStreak, streak); } else streak = 0;
  }
  g.input.keys.clear();
  res.fuzz = { frames: 24000, inSolid, maxStreak }; res.children = g.R.scene.children.length; res.lights = g.S.lights.length; res.breakables = g.breakables.length; res.npcs = (g.S.npcs || []).length;
  return res;
});
console.log(JSON.stringify(out, null, 1)); if (logs.length) console.log(logs.slice(0, 5).join('\n'));
await browser.close();
