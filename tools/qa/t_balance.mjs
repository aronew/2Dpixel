// Difficulty numbers: time-to-kill per enemy with starting gear (bolts only), and what the
// autopilot (?sim=2: walks to rooms, strafes, dashes, uses everything) suffers on floor 1.
import { browser, open, STEP } from './h.mjs';
const out = {};
{ const { page, ctx } = await open('/?notitle&scene=dungeon&scale=1&fresh&seed=5'); await page.evaluate(STEP);
  out.ttkBoltsSeconds = await page.evaluate(() => { const g = window.__game, p = g.player, res = {}; const st = g.map.start; g.enemies.forEach((e) => { e.dead = true; }); window.__step(2);
    for (const k of ['biter', 'imp', 'spitter', 'acolyte', 'penitent', 'warden']) { p.x = (st.cx + 0.5) * 16 - 40; p.y = (st.cy + 2.5) * 16; g.spawnEnemy(p.x + 70, p.y, k, true); const e = g.enemies[g.enemies.length - 1]; e.dormant = true; e.guard = true; e.home = [e.x, e.y]; e.wt = 99; const hp = e.hp; let t = 0; g.hitstop = 0; g.settings.hitstop = false;
      while (!e.dead && t < 60) { p.iframes = 9; e.dormant = true; e.x = p.x + 70; e.y = p.y; e.vx = e.vy = 0; g.input.mouse.x = e.x - g.cam.x; g.input.mouse.y = e.y - 12 - g.cam.y; g.input.mouse.down = true; g.update(1 / 60); if (g.perkChoice) { g.perkChoice = null; g.levelUps = 0; } t += 1 / 60; }
      res[k] = { hp, s: +t.toFixed(2) }; g.input.mouse.down = false; window.__step(5); }
    return res; }); await ctx.close(); }
out.autopilot = [];
for (const seed of [3, 21, 44]) { const { page, logs, ctx } = await open(`/?scene=dungeon&scale=1&fresh&seed=${seed}&sim=2`);
  let last = { t: 0 }, dead = null, dmg = 0, prevHp = null, kills = 0;
  for (let k = 0; k < 60; k++) { await page.waitForTimeout(2000); const s = await page.evaluate(() => { const g = window.__game; return { t: g.t, mode: g.mode, hp: g.player.hp, max: g.player.maxHp, kills: g.kills, dead: g.player.dead > 0, freed: g.obj ? g.obj.freed : 0, pot: g.profile.potions }; }).catch(() => null); if (!s) break;
    if (s.mode !== 'dungeon' || s.dead) { dead = last.t; break; } if (prevHp != null && s.hp < prevHp) dmg += prevHp - s.hp; prevHp = s.hp; kills = s.kills; last = s; if (s.t > 150) break; }
  out.autopilot.push({ seed, simSeconds: Math.round(last.t), died: dead != null, diedAt: dead && Math.round(dead), kills, dmgTaken: Math.round(dmg), dmgPerMin: Math.round(dmg / Math.max(1, last.t) * 60), hpEnd: Math.round(last.hp || 0), errors: logs.slice(0, 2) }); await ctx.close(); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
