// An outing end to end, by script: the Fallen Quarter, a chosen cellar door, the run below, home.
// node tools/qa/t_exped.mjs [vat|cache|shrine]
import { browser, open, STEP } from './h.mjs';
const type = process.argv[2] || 'vat';
const { page, logs } = await open('/?notitle&scene=dungeon&scale=1&fresh&seed=5'); await page.evaluate(STEP);
const raf = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const out = {};
out.district = await page.evaluate((type) => { const g = window.__game; const doors = g.S.interact.filter((i) => i.kind === 'descent'); const d = doors.find((q) => q.type === type);
  const r = { outing: g.outing, doors: doors.map((q) => q.type), wards: g.wards.length, locks: (g.locks || []).length, goal: g.stageInfo().text };
  if (!d) return r; g.player.x = d.x; g.player.y = d.y + 10; g.player.iframes = 1e9; g.enemies.forEach((e) => { e.dormant = true; }); g.input.pressed.add('KeyE'); window.__step(3); r.leaving = g.leaving > 0; window.__step(60); return r; }, type);
await raf(); await raf();
out.below = await page.evaluate(() => { const g = window.__game; return { floor: g.floor, outing: g.outing, biome: g.map.biome, goal: g.stageInfo().text, captives: g.obj.total }; });
out.run = await page.evaluate((type) => { const g = window.__game, p = g.player, T = 16; p.iframes = 1e9; const r = {};
  if (type === 'vat') { window.__step(30); for (const c of g.S.captives) if (!c.freed && c.req !== false) g.freeCaptive(c); window.__step(30); r.goal = g.stageInfo().text; }
  if (type === 'shrine') { const m = g.S.interact.find((i) => i.kind === 'memory'); r.sealed = !!m.sealed; if (g.puz) for (const n of [1, 2, 3]) g.strikeStone(g.puz.stones.find((q) => q.n === n)); r.solved = g.puz && g.puz.solved; p.x = m.x; p.y = m.y + 8; window.__step(3); g.input.pressed.add('KeyE'); window.__step(3); g.reading = null; window.__step(5); r.escape = g.escape && Math.round(g.escape.t); r.goal = g.stageInfo().text; }
  if (type === 'cache') { r.goal = g.stageInfo().text; r.stage = g.stage; return r; }
  r.lift = !!(g.portal && g.portal.lift); if (g.portal) { p.x = g.portal.x; p.y = g.portal.y; window.__step(90); } return r; }, type);
await raf(); await raf();
out.home = await page.evaluate(() => { const g = window.__game; return { mode: g.mode, reading: g.reading && g.reading.title, shards: g.profile.shards, rescued: g.profile.rescued }; });
out.logs = logs; console.log(JSON.stringify(out, null, 1)); await browser.close();
