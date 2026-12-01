import { browser, open, STEP } from './h.mjs';
const out = {};
// ---------- T6 collision fuzz: random walk + dashes; count frames embedded in solids and hard-stuck streaks
const FUZZ = (opts) => {
  const g = window.__game, p = g.player, keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD']; let inSolid = 0, streak = 0, maxStreak = 0, stuckAt = null, moved = 0, lastX = p.x, lastY = p.y, nan = 0; const where = [];
  let seedR = opts.seed || 1; const R = () => { seedR = (seedR * 1664525 + 1013904223) >>> 0; return seedR / 4294967296; };
  g.input.mouse.down = false;
  for (let i = 0; i < opts.n; i++) {
    if (window.__game !== g) break;
    p.iframes = 5; p.hp = p.maxHp; g.hitstop = 0;
    if (i % 18 === 0) { g.input.keys.clear(); for (const k of keys) if (R() < 0.4) g.input.keys.add(k); g.input.mouse.x = R() * 640; g.input.mouse.y = R() * 360; }
    if (R() < 0.03) g.input.pressed.add('Space');
    g.leaving = 0; g.panel = null; g.pause = null; g.paused = false;
    g.update(1 / 60); if (g.perkChoice) { g.perkChoice = null; g.levelUps = 0; }
    if (!isFinite(p.x) || !isFinite(p.y)) nan++;
    const emb = window.__hit(g, p);
    if (emb) { inSolid++; streak++; if (streak > maxStreak) { maxStreak = streak; } if (streak === 90) { stuckAt = [Math.round(p.x), Math.round(p.y)]; where.push(stuckAt); // teleport out to keep sampling
        } if (streak > 240) { const st = g.map.start; p.x = opts.home[0]; p.y = opts.home[1]; streak = 0; } } else streak = 0;
  }
  g.input.keys.clear();
  const enemiesEmbedded = g.enemies.filter((e) => !e.dead && window.__hit(g, e)).length;
  return { frames: opts.n, inSolid, maxStreak, stuckSpots: where.slice(0, 5), stuckCount: where.length, nan, enemies: g.enemies.length, enemiesEmbedded };
};
{
  const res = {};
  for (const [name, path] of [['tavern', '/?notitle&scale=1&fresh&in=tavern&town=tavern:1'], ['forge', '/?notitle&scale=1&fresh&in=forge&town=forge:1'], ['town', '/?notitle&scale=1&fresh'], ['dungeon5', '/?notitle&scene=dungeon&scale=1&fresh&seed=5'], ['dungeon9', '/?notitle&scene=dungeon&scale=1&fresh&seed=9']]) {
    const { page, logs, ctx } = await open(path); await page.evaluate(STEP);
    res[name] = await page.evaluate(`(${FUZZ.toString()})({ n: 9000, seed: 7, home: [window.__game.player.x, window.__game.player.y] })`); res[name].logs = logs.slice(0, 3); await ctx.close();
  }
  out.T6_collisionFuzz = res;
}
// ---------- T6b targeted: walk into the gap between a prop collider and a wall
{
  const { page, logs, ctx } = await open('/?notitle&scale=1&fresh&in=tavern&town=tavern:1'); await page.evaluate(STEP);
  out.T6b_propWallWedge = await page.evaluate(() => {
    const g = window.__game, p = g.player, T = 16; const res = { props: g.S.solid.length, cases: 0, embedded: 0, stuck: 0, ex: [] };
    for (const [px, py, pr] of g.S.solid) {
      // look for a wall within 14px of the prop circle, then push the hero through the pinch from each side
      for (let a = 0; a < 16; a++) { const ang = a / 16 * Math.PI * 2, ex = px + Math.cos(ang) * (pr + 8), ey = py + Math.sin(ang) * (pr + 8) / 1.4; if (!g.solidAt(ex, ey)) continue;
        for (const side of [-1, 1]) { const sa = ang + side * 1.2; const o = { x: px + Math.cos(sa) * (pr + 12), y: py + Math.sin(sa) * (pr + 12) / 1.4, r: 4, vx: 0, vy: 0 }; if (window.__hit(g, o)) continue; res.cases++;
          const tx = px + Math.cos(ang) * (pr + 3), ty = py + Math.sin(ang) * (pr + 3) / 1.4; let emb = false;
          for (let s = 0; s < 90; s++) { const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy) || 1; g.collide(o, o.x + dx / d * 1.6, o.y + dy / d * 1.6); if (window.__hit(g, o)) { emb = true; break; } }
          if (emb) { res.embedded++; // can it walk out at normal accel (0.42px first step, velocity zeroed on every blocked frame)?
            let free = false; for (let dir = 0; dir < 8 && !free; dir++) { const q = { ...o }; const da = dir / 8 * Math.PI * 2; for (let s = 0; s < 60; s++) { g.collide(q, q.x + Math.cos(da) * 0.42, q.y + Math.sin(da) * 0.42); } if (!window.__hit(g, q) && Math.hypot(q.x - o.x, q.y - o.y) > 3) free = true; }
            if (!free) { res.stuck++; if (res.ex.length < 4) res.ex.push([Math.round(o.x), Math.round(o.y)]); } } } }
    }
    return res;
  }); await ctx.close();
}
// ---------- T7 keys stay held when the window loses focus
{
  const { page, logs, ctx } = await open('/?notitle&scale=1&fresh');
  await page.keyboard.down('KeyD'); await page.waitForTimeout(100);
  const x0 = await page.evaluate(() => window.__game.player.x);
  await page.evaluate(() => { window.dispatchEvent(new Event('blur')); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(1200);
  out.T7_blur = await page.evaluate((x0) => ({ keyStillHeld: window.__game.input.keys.has('KeyD'), movedPxAfterBlur: Math.round(window.__game.player.x - x0) }), x0); await ctx.close();
}
// ---------- T8 inputs pressed during hit-stop are dropped (no buffering)
{
  const { page, logs, ctx } = await open('/?notitle&scene=arena&scale=1&fresh'); await page.evaluate(STEP);
  out.T8_hitstopInput = await page.evaluate(() => {
    const g = window.__game, p = g.player; g.enemies.forEach((e) => { e.x = p.x + 300; }); p.iframes = 1e9;
    const run = (hitstop) => { p.meleeCd = 0.05; p.dashCd = 0.05; p.comboT = 0; p.combo = 0; g.hitstop = hitstop; let swings = 0, dashes = 0; const c0 = g.P.list.filter((q) => q.t === 'slash').length;
      // player mashes melee + dash on frames 2..5 (33-83 ms after the hit), then stops pressing
      for (let i = 0; i < 30; i++) { if (i >= 2 && i <= 5) { g.input.pressed.add('KeyV'); g.input.pressed.add('Space'); } const m0 = p.meleeCd, d0 = p.dashT; g.update(1 / 60); if (p.meleeCd > m0 + 0.1) swings++; if (p.dashT > 0 && d0 <= 0) dashes++; }
      return { swings, dashes }; };
    return { noHitstop: run(0), withHitstop90ms: run(0.09) };
  }); await ctx.close();
}
// ---------- T9 save / load
{
  const r = {};
  { // progress made on a floor is not written until the next transition
    const { page, logs, ctx } = await open('/?notitle&scene=dungeon&scale=1&fresh&seed=5');
    await page.evaluate(() => { const g = window.__game; g.gold += 777; g.shards += 9; g.gainXp(500); g.perkChoice = null; g.levelUps = 0; g.profile.perks.push('edge'); });
    await page.waitForTimeout(300);
    r.midFloor = await page.evaluate(() => ({ liveGold: window.__game.gold, liveLevel: window.__game.profile.level, saved: localStorage.getItem('vaelora-save-v1') }));
    await page.goto('http://localhost:5173/?notitle&scale=1'); await page.waitForFunction(() => window.__game && window.__frames > 3);
    r.afterReload = await page.evaluate(() => ({ gold: window.__game.gold, level: window.__game.profile.level, perks: window.__game.profile.perks.length })); await ctx.close();
  }
  { // town inventory edits are not written either
    const { page, logs, ctx } = await open('/?notitle&scale=1&fresh&loot');
    await page.evaluate(() => { const g = window.__game; g.onEnter('x'); }).catch(() => {});
    await ctx.close();
  }
  for (const [name, val] of [['invNotArray', '{"inv":{}}'], ['equipNoStats', '{"equip":{"weapon":{"b":"Crystal Focus"}}}'], ['townNull', '{"town":null}'], ['perksNull', '{"perks":null,"level":null}'], ['truncated', '{"gold":12,"inv":[{"b":"Cry'], ['hugeLevel', '{"level":1e9,"xp":-5}']]) {
    const { page, logs, ctx } = await open('/?notitle&scale=1', { storage: { 'vaelora-save-v1': val } }); await page.waitForTimeout(1500);
    r[name] = { booted: await page.evaluate(() => !!window.__game && (window.__frames || 0) > 5), logs: logs.slice(0, 2).map((l) => l.slice(0, 160)) }; await ctx.close();
  }
  out.T9_save = r;
}
// ---------- T20/21 runtime confirmation of a leaking arena and an unreachable exit
{
  const tiles = `(g, sx, sy, blockGates) => { const W = g.map.w, H = g.map.h, seen = new Uint8Array(W * H), q = [sy * W + sx]; seen[q[0]] = 1; while (q.length) { const k = q.pop(), x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x + dx, ny = y + dy, n = ny * W + nx; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[n] || g.solidAt((nx + .5) * 16, (ny + .5) * 16)) continue; seen[n] = 1; q.push(n); } } return seen; }`;
  { const { page, logs, ctx } = await open('/?notitle&scene=dungeon&scale=1&fresh&seed=-971'); await page.evaluate(STEP); // generator seed 6
    out.T20_gateLeak = await page.evaluate((src) => { const bfs = eval(src); const g = window.__game, T = 16, p = g.player, st = g.map.start; const room = g.map.rooms.find((r) => r.role === 'arena'); if (!room) return 'no arena';
      let sx = 0, sy = 0; for (let y = room.y + 2; y < room.y + room.h - 2 && !sx; y++) for (let x = room.x + 2; x < room.x + room.w - 2; x++) if (!g.solidAt((x + .5) * T, (y + .5) * T)) { sx = x; sy = y; break; }
      p.x = (sx + .5) * T; p.y = (sy + .5) * T; p.iframes = 1e9; window.__step(40);
      const seen = bfs(g, sx, sy); return { genSeed: g.map.seed, roomActive: !!room.active, gatesRaised: (g.gates || []).length, startRoomReachableWhileLocked: !!seen[st.cy * g.map.w + st.cx] }; }, tiles); await ctx.close(); }
  { const { page, logs, ctx } = await open('/?notitle&scene=dungeon&scale=1&fresh&seed=-907'); await page.evaluate(STEP); // generator seed 70
    out.T21_exitUnreachable = await page.evaluate((src) => { const bfs = eval(src); const g = window.__game, st = g.map.start, ex = g.map.exit; g.lockCells = null; g.wardCells = null; /* the Warden's Gate is locked and the later sections warded by design; test the ground itself */ const seen = bfs(g, st.cx, st.cy); let any = false; for (let y = ex.y; y < ex.y + ex.h; y++) for (let x = ex.x; x < ex.x + ex.w; x++) if (seen[y * g.map.w + x]) any = true; return { genSeed: g.map.seed, exitRoomReachableFromStart: any }; }, tiles); await ctx.close(); }
}
console.log(JSON.stringify(out, null, 1)); await browser.close();
