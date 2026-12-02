// Who hurts the bot in the Fallen Quarter: damage by source line of game.js, per seed.
// node tools/qa/t_dmgsrc.mjs [seconds] [seeds] [door]
import { browser, open } from './h.mjs';
const secs = Number(process.argv[2]) || 75, seeds = (process.argv[3] || '5,21').split(',').map(Number), door = process.argv[4] || 'shrine';
for (const seed of seeds) {
  const { page, ctx } = await open(`/?scene=dungeon&scale=1&fresh&seed=${seed}&sim=2&door=${door}`);
  await page.evaluate(() => { const g = window.__game, by = (window.__by = {}); for (const fn of ['hurtPlayer', 'hurtPlayerDot']) { const o = g[fn].bind(g); g[fn] = (d, ...a) => { const before = g.player.hp; o(d, ...a); const m = (new Error().stack.split('\n')[2] || '').match(/(\w+\.js)[^:]*:(\d+)/); const k = m ? m[1] + ':' + m[2] : '?'; by[k] = (by[k] || 0) + (before - g.player.hp); }; } });
  let s = null;
  for (let k = 0; k < secs / 3; k++) { await page.waitForTimeout(3000); const r = await page.evaluate(() => { const g = window.__game; return { floor: g.floor, t: Math.round(g.t), hp: Math.round(g.player.hp), kills: g.kills, by: window.__by, types: g.enemies.filter((e) => !e.dormant).map((e) => e.type).join(',') }; }).catch(() => null); if (!r || r.floor !== 1) break; s = r; }
  console.log(seed, JSON.stringify(s)); await ctx.close();
}
await browser.close();
