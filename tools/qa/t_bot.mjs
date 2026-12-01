// The bot plays whole outings: the Fallen Quarter, a chosen cellar door, the run below, home.
// node tools/qa/t_bot.mjs [seconds per run] [seeds, comma separated]
// Reports, per door and seed: how far it got, deaths (where), damage taken per minute on each level,
// siphons used and kills. It is a tuning aid, not a pass/fail test.
import { browser, open } from './h.mjs';
const secs = Number(process.argv[2]) || 150, seeds = (process.argv[3] || '5,21').split(',').map(Number), only = process.argv[4], out = [];
for (const door of ['vat', 'cache', 'shrine']) for (const seed of seeds) { if (only && only !== door) continue;
  const { page, logs, ctx } = await open(`/?scene=dungeon&scale=1&fresh&seed=${seed}&sim=2&door=${door}`);
  const lv = {}; let end = 'time ran out', prev = null;
  for (let k = 0; k < secs / 3; k++) {
    await page.waitForTimeout(3000);
    const s = await page.evaluate(() => { const g = window.__game; return { mode: g.mode, floor: g.floor, outing: g.outing, t: g.t, hp: g.player.hp, max: g.player.maxHp, took: g.tookDmg || 0, siph: g.siphons || 0, kills: g.kills, goal: g.obj && g.stageInfo ? g.stageInfo().text : '', deaths: window.__deaths || [] }; }).catch(() => null);
    if (!s) continue; prev = s;
    if (s.mode === 'town') { end = s.deaths.length ? 'died' : 'home'; break; }
    lv[s.floor] = { outing: s.outing, simSeconds: Math.round(s.t), dmgTaken: Math.round(s.took), dmgPerMin: Math.round(s.took / Math.max(1, s.t) * 60), siphons: s.siph, kills: s.kills, hpLow: Math.min(lv[s.floor]?.hpLow ?? 999, Math.round(s.hp)), goal: s.goal };
  }
  out.push({ door, seed, end, deaths: prev ? prev.deaths : [], levels: lv, errors: logs.slice(0, 2) }); await ctx.close();
}
for (const r of out) console.log(JSON.stringify(r));
await browser.close();
