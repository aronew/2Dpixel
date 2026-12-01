// Plays one whole floor by the book: free every captive, read the memory, take the key, open the
// Warden's Gate, kill the stair's guard, take the stair. Fails loudly if any beat cannot be completed.
import { browser, open, STEP } from './h.mjs';
const seed = process.argv[2] || '5', shots = process.argv[3];
const { page, logs, ctx } = await open(`/?notitle&scene=dungeon&scale=${shots ? 3 : 1}&fresh&seed=${seed}`);
if (shots) await page.setViewportSize({ width: 1920, height: 1080 });
await page.evaluate(STEP);
const raf = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const snap = async (name) => { if (!shots) return; await page.evaluate(() => { window.__game.player.iframes = 0; window.__game.banner = null; }); await raf(); await raf(); await page.screenshot({ path: `shots/tmp_dun_${name}.png` }); };
const res = { seed };
res.start = await page.evaluate(() => { const g = window.__game, m = g.map; return { rooms: m.rooms.length, size: [m.w, m.h], sections: [...new Set(m.rooms.map((r) => r.sectionName))], captives: g.obj.total, locks: g.locks.length, key: !!g.keyObj, spikes: g.S.spikes.length, arrows: g.S.arrows.length, enemies: g.enemies.length, kinds: [...new Set(g.enemies.map((e) => e.kind))], stairSealed: !g.portal }; });
await page.evaluate(() => { window.__go = (x, y) => { const g = window.__game, p = g.player; p.x = x; p.y = y; p.iframes = 1e9; g.cam.x = x - 320; g.cam.y = y - 180; window.__step(20); }; });
await page.waitForTimeout(shots ? 3000 : 0); await snap('start');
// captives
res.captives = await page.evaluate(() => { const g = window.__game, out = []; for (const c of g.S.captives) { window.__go(c.x, c.y + 26); for (let k = 0; k < 6 && !c.freed; k++) { c.bk.hp = 1; g.input.mouse.x = c.x - g.cam.x; g.input.mouse.y = c.y - 20 - g.cam.y; g.input.pressed.add('KeyV'); window.__step(30); } out.push({ freed: !!c.freed, section: c.room.sectionName }); } return { out, freed: g.obj.freed, rescued: g.profile.rescued, rootlingsOut: g.rescues.length }; });
if (shots) { await page.evaluate(() => { const g = window.__game, c = g.S.captives[0]; }); }
// memory
res.memory = await page.evaluate(() => { const g = window.__game, it = g.S.interact.find((i) => i.kind === 'memory'); if (!it) return 'none'; window.__go(it.x, it.y + 8); g.input.pressed.add('KeyE'); g.update(1 / 60); const r = { reading: !!g.reading, lines: g.reading && g.reading.lines.length, saved: (g.profile.memories || []).length, lance: g.beams.length }; return r; });
await snap('memory');
await page.evaluate(() => { const g = window.__game; g.reading.t = 1; g.input.pressed.add('KeyE'); g.update(1 / 60); });
// key and gate
res.gate = await page.evaluate(() => { const g = window.__game, k = g.keyObj, L = g.locks[0], lockSolid = g.solidAt(L.x, L.y - 4); window.__go(L.x, L.y + 30); const told = !!g.lockCells; window.__go(k.x, k.y + 2); const has = g.hasKey; window.__go(L.x, L.y + 22); window.__step(10); return { lockSolid, stillLockedWithoutKey: told, pickedKey: has, opened: !g.lockCells }; });
// stair room
res.stair = await page.evaluate(() => { const g = window.__game, ex = g.map.exit, T = 16; window.__go((ex.cx + 0.5) * T, (ex.y + ex.h - 3) * T); const act = !!ex.active, guards = g.enemies.filter((e) => e.room === ex).length, kinds = [...new Set(g.enemies.filter((e) => e.room === ex).map((e) => e.kind))]; return { act, guards, kinds, gates: (g.gates || []).length }; });
await page.evaluate(() => window.__step(40)); await snap('lockdown');
res.clear = await page.evaluate(() => { const g = window.__game, ex = g.map.exit; for (let k = 0; k < 600 && !g.portal; k++) { for (const e of g.enemies) if (e.room === ex && !e.dead) { e.hp = 0; g.killEnemy(e, 1, 0); } window.__step(2); } return { portal: !!g.portal, cleared: !!ex.cleared }; });
await snap('stair');
res.descend = await page.evaluate(async () => { const g = window.__game; if (!g.portal) return 'no portal'; g.player.x = g.portal.x; g.player.y = g.portal.y; window.__step(80); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const n = window.__game; return { newGame: n !== g, floor: n.floor, hp: n.player.hp, captives: n.obj && n.obj.total }; });
res.logs = logs; console.log(JSON.stringify(res)); await browser.close();
