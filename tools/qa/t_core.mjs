import { browser, open, STEP } from './h.mjs';
const out = {};
// ---------- T1 boot smoke
{
  const res = {};
  for (const p of ['/?notitle&scale=1&fresh', '/?scale=1&fresh', '/?notitle&scene=dungeon&scale=1&fresh&seed=5', '/?notitle&scene=dungeon&scale=1&fresh&seed=5&boss', '/?notitle&scene=arena&scale=1&fresh', '/?notitle&scale=1&fresh&in=tavern&town=tavern:1', '/?notitle&scale=1&fresh&in=forge&town=forge:1', '/?notitle&scale=1&fresh&in=apothecary&town=apothecary:1', '/?notitle&scale=1&fresh&in=shrine&town=shrine:1', '/?notitle&scale=1&fresh&loot&inv', '/?notitle&scale=1&fresh&pause', '/?notitle&scene=dungeon&scale=1&fresh&perk']) {
    const { page, logs, ctx } = await open(p); await page.waitForTimeout(2500);
    const ok = await page.evaluate(() => !!window.__game && window.__frames > 10);
    res[p] = { ok, logs: logs.slice(0, 3) }; await ctx.close();
  }
  out.T1_boot = res;
}
// ---------- T2 portal inside the dais (generator seed 2 => ?seed=-975)
{
  const { page, logs, ctx } = await open('/?notitle&scene=dungeon&scale=1&fresh&seed=-975'); await page.evaluate(STEP);
  out.T2_portalInWall = await page.evaluate(() => {
    const g = window.__game, ex = g.map.exit, T = 16, p = g.player; const r = { genSeed: g.map.seed, exit: [ex.x, ex.y, ex.w, ex.h, ex.cx, ex.cy] };
    // drop the hero well inside the exit room
    let sx = 0, sy = 0; for (let y = ex.y + 2; y < ex.y + ex.h - 2 && !sx; y++) for (let x = ex.x + 2; x < ex.x + ex.w - 2; x++) if (!g.solidAt((x + .5) * T, (y + .5) * T)) { sx = (x + .5) * T; sy = (y + .5) * T; break; }
    p.x = sx; p.y = sy; p.iframes = 1e9; (g.S.captives || []).forEach((c) => g.freeCaptive(c));
    window.__step(5); r.activated = !!ex.active; r.gates = (g.gates || []).length;
    for (let k = 0; k < 400 && !g.portal; k++) { for (const e of g.enemies) if (e.room === ex && !e.dead) { e.hp = 0; g.killEnemy(e, 1, 0); } window.__step(2); }
    r.portal = g.portal && [g.portal.x, g.portal.y]; if (!g.portal) return r;
    r.portalCellSolid = g.solidAt(g.portal.x, g.portal.y);
    // try to walk onto it from 16 directions using the real collider
    let best = 1e9;
    for (let a = 0; a < 16; a++) { const ang = a / 16 * Math.PI * 2; let x = g.portal.x + Math.cos(ang) * 60, y = g.portal.y + Math.sin(ang) * 60; if (g.solidAt(x, y)) continue; const o = { x, y, r: 4, vx: 0, vy: 0 };
      for (let s = 0; s < 200; s++) { const dx = g.portal.x - o.x, dy = g.portal.y - o.y, d = Math.hypot(dx, dy) || 1; g.collide(o, o.x + dx / d, o.y + dy / d); best = Math.min(best, Math.hypot(o.x - g.portal.x, (o.y - g.portal.y) * 1.4)); } }
    r.closestApproach = +best.toFixed(2); r.needed = 12; r.leaving = g.leaving || 0; return r;
  }); out.T2_portalInWall.logs = logs; await ctx.close();
}
// ---------- T3 die while the stair timer runs (generator seed 1 => ?seed=-976)
{
  const { page, logs, ctx } = await open('/?notitle&scene=dungeon&scale=1&fresh&seed=-976'); await page.evaluate(STEP);
  out.T3_dieWhileLeaving = await page.evaluate(async () => {
    const g = window.__game, ex = g.map.exit, T = 16, p = g.player; const r = { genSeed: g.map.seed, floor: g.floor };
    p.x = (ex.cx + .5) * T; p.y = (ex.y + ex.h - 3) * T; p.iframes = 1e9; (g.S.captives || []).forEach((c) => g.freeCaptive(c)); /* the stair also needs the captives freed */ window.__step(5);
    for (let k = 0; k < 400 && !g.portal; k++) { for (const e of g.enemies) if (e.room === ex && !e.dead) { e.hp = 0; g.killEnemy(e, 1, 0); } window.__step(2); }
    if (!g.portal) return { ...r, err: 'no portal' };
    r.portalSolid = g.solidAt(g.portal.x, g.portal.y);
    p.x = g.portal.x; p.y = g.portal.y; window.__step(2); r.leavingStarted = g.leaving;
    p.iframes = 0; g.hitstop = 0; g.hurtPlayer(99999, 0, 0); r.deadTimer = p.dead; r.hpAtDeath = p.hp;
    window.__step(90, 1 / 60);
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));   // transitions run between frames
    const n = window.__game; r.newGame = n !== g; r.newFloor = n.floor; r.newMode = n.mode; r.hp = n.player.hp; r.maxHp = n.player.maxHp; r.dead = n.player.dead;
    window.__step(120); r.hpAfter2s = window.__game.player.hp; r.modeAfter2s = window.__game.mode; return r;
  }); out.T3_dieWhileLeaving.logs = logs; await ctx.close();
}
// ---------- T4 GPU resource growth across transitions
{
  const { page, logs, ctx } = await open('/?notitle&scale=1&fresh&town=tavern:1'); await page.evaluate(STEP);
  out.T4_leak = await page.evaluate(async () => {
    const mem = () => { const g = window.__game, i = g.R.gl.info.memory; return { tex: i.textures, geo: i.geometries, children: g.R.scene.children.length, lights: g.S.lights.length }; };
    const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const r = { town0: mem(), interior: [], dungeon: [] };
    for (let k = 0; k < 6; k++) { window.__game.onEnter('tavern'); await raf(); window.__game.onLeaveInterior(); await raf(); r.interior.push(mem().tex); }
    window.__game.onDescend(); await raf(); r.dungeon.push(mem().tex);
    for (let k = 0; k < 4; k++) { window.__game.onDeath(true); await raf(); window.__game.onDescend(); await raf(); r.dungeon.push(mem().tex); }
    r.end = mem(); return r;
  }); out.T4_leak.logs = logs; await ctx.close();
}
// ---------- T5 inventory: stale hover acts when the pack is opened with LMB held
{
  const { page, logs, ctx } = await open('/?notitle&scale=1&fresh&loot'); await page.evaluate(STEP);
  const raf = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.evaluate(() => { const g = window.__game; g.paused = true; g.input.mouse.down = false; });
  let found = null;
  for (let y = 80; y < 260 && !found; y += 16) for (let x = 200; x < 560 && !found; x += 16) { await page.evaluate(([x, y]) => { window.__game.input.mouse.x = x; window.__game.input.mouse.y = y; }, [x, y]); await raf(); const h = await page.evaluate(() => window.__game.invHover); if (h && h.type === 'equip') found = { x, y, h }; }
  const r = { hoverFound: found };
  r.before = await page.evaluate(() => ({ inv: window.__game.inv.length, equip: Object.keys(window.__game.equip) }));
  await page.evaluate(() => { const g = window.__game; g.input.pressed.add('Tab'); }); await raf();   // close the pack, cursor still over the item
  r.closed = await page.evaluate(() => !window.__game.paused);
  await page.evaluate(() => { const g = window.__game; g.input.mouse.x = 30; g.input.mouse.y = 30; g.input.mouse.down = true; }); await raf(); await raf(); // back in play, holding fire far from any slot
  await page.evaluate(() => { window.__game.input.pressed.add('Tab'); }); await raf();
  r.after = await page.evaluate(() => ({ paused: window.__game.paused, inv: window.__game.inv.length, equip: Object.keys(window.__game.equip) }));
  r.logs = logs; out.T5_staleInvHover = r; await ctx.close();
}
console.log(JSON.stringify(out, null, 1)); await browser.close();
