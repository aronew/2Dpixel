// Plays the boss floor end to end with the ?sim=2 autopilot stepped by hand: floor 3 (the Alchemist holds the
// stair), wards and story beats in order, the gate key, the Warden's Gate, the boss, the stair. The hero is
// kept alive (this checks the floor's logic and that the autopilot never stalls, not the balance).
//   node tools/qa/t_boss.mjs [seed] [shots]
import { browser, open } from './h.mjs';
const seed = process.argv[2] || '5', shots = process.argv[3];
const { page, logs } = await open(`/?notitle&scene=dungeon&scale=${shots ? 3 : 1}&fresh&seed=${seed}&floor=3`);
if (shots) await page.setViewportSize({ width: 1920, height: 1080 });
const res = { seed }, fails = [], need = (ok, what) => { if (!ok) fails.push(what); };
res.start = await page.evaluate(() => { const g = window.__game; window.__g0 = g; window.__log = []; window.__seenBoss = false;
  return { floor: g.floor, wards: g.wards.length, stage: g.stage, captives: g.obj.total, locks: g.locks.length, key: !!g.keyObj, auto: typeof window.__autopilot }; });
need(res.start.floor === 3, 'not floor 3'); need(res.start.wards > 0, 'no wards'); need(res.start.auto === 'function', 'no autopilot hook'); need(res.start.locks > 0 && res.start.key, 'no gate or key');
const snap = async (name) => { if (shots) { await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await page.screenshot({ path: `shots/tmp_boss_${name}.png` }); } };
let steps = 0, done = false, lastStage = 1, lastMark = 0;
const mark = () => page.evaluate(() => { const g = window.__g0; return { stage: g.stage, freed: g.obj.freed, hasKey: g.hasKey, gateOpen: !!g.obj.gateOpen, boss: !!g.boss, bossSeen: window.__seenBoss, portal: !!g.portal, kills: g.kills, wards: g.wards.length, at: [Math.round(g.player.x / 16), Math.round(g.player.y / 16)], left: window.__game !== g || !!g.leaving }; });
while (!done && steps < 90000) {
  await page.evaluate(() => { const g = window.__g0, p = g.player;
    for (let i = 0; i < 1500; i++) {
      if (window.__game !== g || g.leaving) break;
      p.hp = p.maxHp; p.dead = 0; g.anima = g.maxAnima;
      window.__autopilot(1 / 30); g.update(1 / 30);
      if (g.perkChoice) { g.perkChoice = null; g.levelUps = 0; }
      if (g.boss) window.__seenBoss = true;
      // the fight itself is not under test: once the boss has been met and fought for a while, finish it
      if (g.boss && !g.boss.dead && (g.bossT = (g.bossT || 0) + 1) > 900) g.hurtEnemy(g.boss, 99999, 0, 1);
    } });
  steps += 1500; const m = await mark();
  if (m.stage !== lastStage) { res['stage' + m.stage] = { steps, wards: m.wards, freed: m.freed }; lastStage = m.stage; lastMark = steps; await snap('stage' + m.stage); }
  if (m.gateOpen && !res.gate) { res.gate = { steps }; lastMark = steps; await snap('gate'); }
  if (m.bossSeen && !res.boss) { res.boss = { steps }; lastMark = steps; await snap('boss'); }
  if (m.portal && !res.portal) { res.portal = { steps }; lastMark = steps; await snap('portal'); }
  if (m.left) { res.left = { steps }; done = true; }
  res.last = m;
  if (steps - lastMark > 30000) { fails.push('autopilot stalled for 30000 steps at ' + JSON.stringify(m)); break; }
}
need(res.last.stage === 5, 'story did not reach stage 5'); need(res.last.freed === res.start.captives, 'captives not all freed');
need(res.gate, "the Warden's Gate never opened"); need(res.boss, 'the Alchemist was never met'); need(res.portal, 'the stair never opened'); need(res.left, 'the hero never took the stair');
need(res.last.wards === 0, 'wards left standing: ' + res.last.wards);
res.steps = steps; res.logs = logs.slice(0, 5); need(!logs.length, 'page errors');
console.log(JSON.stringify(res, null, 1));
console.log(fails.length ? 'FAIL\n - ' + fails.join('\n - ') : 'PASS boss floor');
await browser.close(); process.exit(fails.length ? 1 : 0);
