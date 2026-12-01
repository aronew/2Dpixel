// Plays one whole floor by the book, one goal at a time: leave the vat hall, free the captives in the
// Holding Pens, take the gate key, open the Warden's Gate, defeat the stair's keeper, take the stair.
// Checks that every later section is warded until its turn (the Laboratories open when the captives are
// free, the rest when the key is taken), that the tracker shows one goal with a reason and a target, that
// hazards are a handful of set pieces, that a secret room opens when its cracked wall is broken, that a
// pressure plate looses its launchers, and fails loudly on any miss.
import { browser, open, STEP } from './h.mjs';
const seed = process.argv[2] || '5', shots = process.argv[3];
const { page, logs, ctx } = await open(`/?notitle&scene=dungeon&scale=${shots ? 3 : 1}&fresh&seed=${seed}`);
if (shots) await page.setViewportSize({ width: 1920, height: 1080 });
await page.evaluate(STEP);
const raf = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const snap = async (name) => { if (!shots) return; await page.evaluate(() => { window.__game.player.iframes = 0; window.__game.banner = null; }); await raf(); await raf(); await page.screenshot({ path: `shots/tmp_dun_${name}.png` }); };
const res = { seed }, fails = [];
const need = (ok, what) => { if (!ok) fails.push(what); };
res.start = await page.evaluate(() => { const g = window.__game, m = g.map; return { rooms: m.rooms.length, size: [m.w, m.h], sections: [...new Set(m.rooms.map((r) => r.sectionName))], captives: g.obj.total, locks: g.locks.length, key: !!g.keyObj, spikes: g.S.spikes.length, arrows: g.S.arrows.length, sideArrows: g.S.arrows.filter((a) => a.dir !== 'S').length, plates: g.S.plates.length, secrets: m.secrets.length, wards: g.wards.length, stage: g.stage, enemies: g.enemies.length, kinds: [...new Set(g.enemies.map((e) => e.kind))], stairSealed: !g.portal }; });
need(res.start.secrets >= 1, 'no secret room'); need(res.start.wards > 0, 'no wards'); need(res.start.stage === 0, 'stage should start at 0'); need(res.start.stairSealed, 'stair open at start');
need(res.start.spikes <= 90 && res.start.arrows <= 8 && res.start.plates <= 1, 'too many hazards: ' + JSON.stringify([res.start.spikes, res.start.arrows, res.start.plates]));
res.hazards = await page.evaluate(() => { const g = window.__game, m = g.map, st = m.start, inS = (x, y) => x >= st.x && x < st.x + st.w && y >= st.y && y < st.y + st.h, nearDoor = (x, y) => m.rooms.some((r) => r.doors.some(([dx, dy]) => Math.abs(dx - x) <= 2 && Math.abs(dy - y) <= 2));
  const cells = [...m.spikes.map((s) => [s.tx, s.ty]), ...m.plates.flatMap((p) => p.cells)]; return { sets: m.sets.map((s) => s.kind), inStart: cells.filter(([x, y]) => inS(x, y)).length, atDoors: cells.filter(([x, y]) => nearDoor(x, y)).length, loose: m.spikes.filter((s) => !s.set).length + m.arrows.filter((a) => !a.set).length }; });
need(res.hazards.sets.length >= 2 && !res.hazards.inStart && !res.hazards.atDoors && !res.hazards.loose, 'hazards must be set pieces, none in the vat hall or at doorways: ' + JSON.stringify(res.hazards));
res.goal0 = await page.evaluate(() => { const g = window.__game; window.__step(200); const h = g.objectiveHud(); return { goal: h.goal, why: h.why, target: !!h.target, optional: h.optional, keepers: g.enemies.filter((e) => e.kind === 'acolyte' && Math.hypot(e.x - g.player.x, e.y - g.player.y) < 300).length, stage: g.stage }; });
need(res.goal0.stage === 0 && res.goal0.goal && res.goal0.why && res.goal0.target && !res.goal0.optional, 'the first goal should be one line with a reason: ' + JSON.stringify(res.goal0)); need(res.goal0.keepers >= 1, 'no keepers in view of the vat');
await page.evaluate(() => {
  window.__go = (x, y) => { const g = window.__game, p = g.player; p.x = x; p.y = y; p.iframes = 1e9; g.cam.x = x - 320; g.cam.y = y - 180; window.__step(20); };
  // is a section still sealed off? Walk the floor from the vat hall through everything but walls, wards and
  // the Warden's bars: sealed means none of its rooms can be walked into.
  window.__sealed = (sec) => { const g = window.__game, m = g.map, W = m.w, seen = new Uint8Array(W * m.h), q = [m.start.cy * W + m.start.cx]; seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) { const k = q[h], x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, n = Y * W + X, kk = Y * 10000 + X; if (seen[n] || m.cells[n] !== 0 || g.wardCells.has(kk) || (g.lockCells && g.lockCells.has(kk))) continue; seen[n] = 1; q.push(n); } }
    return !m.rooms.filter((r) => r.sec === sec && r !== m.exit).some((r) => { for (let y = r.y + 1; y < r.y + r.h - 1; y++) for (let x = r.x + 1; x < r.x + r.w - 1; x++) if (seen[y * W + x]) return true; return false; }); };
  window.__sections = () => [2, 3, 4].map((s) => window.__sealed(s));
  window.__free = (c) => { const g = window.__game; window.__go(c.x, c.y + 26); for (let k = 0; k < 6 && !c.freed; k++) { c.bk.hp = 1; g.input.mouse.x = c.x - g.cam.x; g.input.mouse.y = c.y - 20 - g.cam.y; g.input.pressed.add('KeyV'); window.__step(30); } return !!c.freed; };
  window.__lockSpot = () => { const g = window.__game, ex = g.map.exit, L = g.locks[0], tx = Math.floor(L.x / 16), ty = Math.floor((L.y - 4) / 16), cx = tx * 16 + 8, cy = ty * 16 + 8; return ty < ex.y ? [cx, cy - 18] : ty >= ex.y + ex.h ? [cx, cy + 18] : tx < ex.x ? [cx - 18, cy] : [cx + 18, cy]; };
  window.__visit = (sec) => { const g = window.__game, r = g.map.rooms.find((q) => q.sec === sec && q.role !== 'arena' && q !== g.map.exit) || g.map.rooms.find((q) => q.sec === sec); if (r) { const k = g.map.reach, W = g.map.w; let at = null; for (let y = r.y + 2; y < r.y + r.h - 2 && !at; y++) for (let x = r.x + 2; x < r.x + r.w - 2; x++) if (k[y * W + x] && !g.solidAt(x * 16 + 8, y * 16 + 8)) { at = [x, y]; break; } if (at) window.__go(at[0] * 16 + 8, at[1] * 16 + 8); } };
});
await page.waitForTimeout(shots ? 3000 : 0); await page.evaluate(() => window.__step(200)); await snap('start');
res.sealedAtStart = await page.evaluate(() => window.__sections());
need(res.sealedAtStart.every((v) => v), 'sections 2-4 should be warded at the start: ' + res.sealedAtStart);
// a secret room: break the cracked wall with melee, walk in
res.secret = await page.evaluate(() => { const g = window.__game, q = g.map.secrets[0], T = 16, x = (q.dx + 1) * T, y = q.dy * T; const closed = g.solidAt(x, y - 8) && g.map.cells[q.cy * g.map.w + q.cx] === 1;
  window.__go(x, y + 12); for (let k = 0; k < 12 && !q.open; k++) { g.input.mouse.x = x - g.cam.x; g.input.mouse.y = y - 30 - g.cam.y; g.input.pressed.add('KeyV'); window.__step(30); }
  const opened = !!q.open, walk = !g.solidAt(x, y - 8) && !g.solidAt((q.cx + 0.5) * T, (q.cy + 0.5) * T), rev = g.map.rev || 0;
  window.__go((q.cx + 0.5) * T, (q.cy + 1.5) * T); const lore = g.S.interact.some((i) => i.kind === 'lore');
  return { closed, opened, walk, rev, loot: q.loot, lore, host: q.host && q.host.sectionName }; });
need(res.secret.closed && res.secret.opened && res.secret.walk && res.secret.rev > 0, 'secret room did not open: ' + JSON.stringify(res.secret));
await snap('secret');
// a pressure plate: stepping on it looses the launchers wired to it; dashing would not
res.plate = await page.evaluate(() => { const g = window.__game, pl = g.S.plates[0]; if (!pl) return 'none'; const c = pl.cells[0], mine = g.S.arrows.filter((a) => a.plate === pl.id), p = g.player; p.x = c.x; p.y = c.y - 40; window.__step(5); const idle = mine.every((a) => !(a.fireIn > 0)); p.x = c.x; p.y = c.y + 2; p.iframes = 1e9; window.__step(1); const armed = mine.filter((a) => a.fireIn > 0).length; let mx = 0; for (let i = 0; i < 40; i++) { window.__step(1); mx = Math.max(mx, g.shots.length); } return { wired: mine.length, idle, armed, loosed: mine.filter((a) => a.fireIn <= 0).length, shotsSeen: mx, down: pl.down > 0 }; });
need(res.plate === 'none' || (res.plate.wired > 0 && res.plate.idle && res.plate.armed === res.plate.wired && res.plate.loosed === res.plate.wired && res.plate.shotsSeen > 0 && res.plate.down), 'pressure plate did not fire: ' + JSON.stringify(res.plate));
await snap('plate');
// goal 1: stepping out of the vat hall turns the goal to the captives; freeing them opens the Laboratories only
res.beat1 = await page.evaluate(() => { const g = window.__game, mine = g.S.captives.filter((c) => c.req !== false); window.__go(mine[0].x, mine[0].y + 26); window.__step(10); const s1 = g.stage, goal1 = g.objectiveHud().goal; for (const c of mine) window.__free(c); window.__step(30); const h = g.objectiveHud(); return { pens: mine.length, allInPens: mine.every((c) => c.room.sec <= 1), s1, goal1, stage: g.stage, sealed: window.__sections(), keySec: g.keySec, goal: h.goal, why: h.why, banner: (g.goalBanner || g.banner || {}).sub }; });
need(res.beat1.s1 === 1 && res.beat1.pens >= 3 && res.beat1.allInPens && res.beat1.stage === 2, 'goal 1 should be the captives of the Pens: ' + JSON.stringify(res.beat1));
need(res.beat1.keySec !== 2 || (!res.beat1.sealed[0] && res.beat1.sealed[1] && res.beat1.sealed[2]), 'freeing the captives should open the Laboratories only: ' + JSON.stringify(res.beat1));
need(/Rootling/.test(res.beat1.banner || ''), 'the key goal should come with the Rootling\'s words: ' + res.beat1.banner);
await snap('goal2');
// goal 2: the gate key. Before it is taken the Warden's Gate stays barred; taking it drops every ward left
res.beat2 = await page.evaluate(() => { const g = window.__game, k = g.keyObj, L = g.locks[0], lockSolid = g.solidAt(L.x, L.y - 4), tg = g.goalTarget(), onKey = Math.hypot(tg.x * 16 - k.x, tg.y * 16 - k.y) < 2; window.__go(k.x, k.y + 2); window.__step(30); return { lockSolid, onKey, pickedKey: g.hasKey, stage: g.stage, sealed: window.__sections(), wards: g.wards.length, goal: g.objectiveHud().goal }; });
need(res.beat2.lockSolid && res.beat2.onKey && res.beat2.pickedKey && res.beat2.stage === 3 && res.beat2.wards === 0 && !res.beat2.sealed.some((v) => v), 'taking the key should drop every ward: ' + JSON.stringify(res.beat2));
// memory
res.memory = await page.evaluate(() => { const g = window.__game, it = g.S.interact.find((i) => i.kind === 'memory'); if (!it) return 'none'; window.__go(it.x, it.y + 8); g.input.pressed.add('KeyE'); g.update(1 / 60); const r = { reading: !!g.reading, lines: g.reading && g.reading.lines.length, saved: (g.profile.memories || []).length, lance: g.beams.length }; return r; });
need(res.memory === 'none' || res.memory.reading, 'memory shard could not be read');
await snap('memory');
res.memoryClosed = await page.evaluate(() => { const g = window.__game; if (g.reading) { g.reading.t = 1; g.input.pressed.add('KeyE'); g.update(1 / 60); } const closed = !g.reading; g.reading = null; g.input.pressed.clear(); return closed; });
// goal 3: the Warden's Gate opens to the key
res.gate = await page.evaluate(() => { const g = window.__game; const has = g.hasKey; window.__go(...window.__lockSpot()); window.__step(10); return { hadKey: has, opened: !g.lockCells, stage: g.stage, goal: g.objectiveHud().goal, dbg: [g.stage, !!g.reading, g.player.x | 0, g.player.y | 0, g.locks[0] && [g.locks[0].x, g.locks[0].y], g.hasKey, g.obj.freed, g.obj.total, g.wards.length] }; });
need(res.gate.hadKey && res.gate.opened && res.gate.stage === 4, "the Warden's Gate did not open: " + JSON.stringify(res.gate));
// stair room
res.stair = await page.evaluate(() => { const g = window.__game, ex = g.map.exit, T = 16; window.__go((ex.cx + 0.5) * T, (ex.y + ex.h - 3) * T); const act = !!ex.active, guards = g.enemies.filter((e) => e.room === ex).length, kinds = [...new Set(g.enemies.filter((e) => e.room === ex).map((e) => e.kind))]; return { act, guards, kinds, gates: (g.gates || []).length }; });
await page.evaluate(() => window.__step(40)); await snap('lockdown');
res.clear = await page.evaluate(() => { const g = window.__game, ex = g.map.exit; for (let k = 0; k < 600 && !g.portal; k++) { for (const e of g.enemies) if (e.room === ex && !e.dead) { e.hp = 0; g.killEnemy(e, 1, 0); } window.__step(2); } window.__step(5); return { portal: !!g.portal, cleared: !!ex.cleared, stage: g.stage, goal: g.objectiveHud().goal }; });
need(res.clear.portal && res.clear.stage === 5, 'the stair did not open');
await snap('stair');
res.descend = await page.evaluate(async () => { const g = window.__game; if (!g.portal) return 'no portal'; g.player.x = g.portal.x; g.player.y = g.portal.y; window.__step(80); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const n = window.__game; return { newGame: n !== g, floor: n.floor, hp: n.player.hp, captives: n.obj && n.obj.total }; });
need(res.descend.newGame && res.descend.floor === 2, 'did not reach floor 2');
need(!logs.length, 'page errors: ' + logs.join(' / '));
res.logs = logs; res.fails = fails; console.log(JSON.stringify(res)); console.log(fails.length ? 'FAIL ' + fails.length : 'PASS');
await browser.close(); process.exit(fails.length ? 1 : 0);
