// Critic shot set: 4 comparable 1920x1080 frames (scale 2). node mv/tools/shoot_set.mjs <prefix>
// 1 exploration (mossbound), 2 combat with a mid-swing slash, 3 boss fight, 4 second biome (catacombs).
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const prefix = process.argv[2] || 'shots/tmp/c0';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:5174/?notitle&fresh&scale=2&abil=dash,walljump,doublejump,grapple,bow,spell&rosaries=342&shards=3&silk=58');
await page.waitForFunction(() => window.__game && window.__sim, null, { timeout: 30000 });
await page.waitForTimeout(800);
const frame = async (fn, file, arg) => {
  await page.evaluate(() => { window.__freeze = false; });
  await page.evaluate(fn, arg);
  await page.evaluate(() => { __game.card = null; __game.toast = null; __game.player.hurtT = 0; __game.player.invul = 0; if (__game.player.anim === 'hurt') { __game.player.anim = 'idle'; __game.player.animT = 0; } for (const e of __game.enemies) if (e.flash > 0) e.flash = 0.008; if (__game.boss && __game.boss.flash > 0) __game.boss.flash = 0.01; window.__freeze = true; });
  await page.waitForTimeout(900);
  await page.screenshot({ path: file });
};
const S = JSON.parse(process.env.SCENES || '{}');
// 1. exploration: hero running and jumping through a mossbound room
await frame((s) => {
  const g = __game; g.loadRoom(s.room || 'mossbound_10', {}); __sim(5);
  const p = g.player; p.x = s.x || 94; p.y = s.y || 20; __sim(40); g.snapCamera(); __sim(14, ['right']);   // running along the floor: grounded, scarf streaming
}, prefix + '_1.png', S.explore || {});
// 2. combat: hero mid-swing into an enemy, with hit sparks
await frame((s) => {
  const g = __game; g.loadRoom(s.room || 'mossbound_08', {}); __sim(5);
  const e = g.enemies.find((e) => e.ai === (s.ai || 'crawler')) || g.enemies[0]; const p = g.player; const gap = (e.w || 1) / 2 + 1.35;
  for (const o of g.enemies) if (o !== e && Math.abs(o.x - e.x) < 6 && Math.abs(o.y - e.y) < 3) { o.x = e.x + 6.5; if (o.home) o.home.x = o.x; }   // no two bodies piled into one shape
  p.x = e.x - gap; p.y = e.y; p.face = 1; p.invul = 99; g.snapCamera(); __sim(20);
  p.x = e.x - gap; p.vx = 0; p.face = 1; p.hurtT = 0; p.invul = 0; __sim(1, [], ['attack']); __sim(3);
}, prefix + '_2.png', S.combat || {});
// 3. boss fight: the Warden on the ground in its charge windup, the hero striking it
await frame(() => {
  const g = __game; g.save.flags = {}; g.loadRoom('mossbound_22', {}); __sim(3);
  const A = g.arenaDef; const p = g.player; p.x = A.x - 5; p.y = A.y; p.invul = 99; __sim(200);
  const b = g.boss; if (b) { b.hurt(40, 1, 0, 'needle'); }
  __sim(40);
  if (b) {
    const R = g.room, fy = Math.floor(p.y) - 1, grounded = (x) => { for (let q = Math.floor(x - b.w / 2); q <= Math.floor(x + b.w / 2); q++) if (!R.solid(q, fy) || R.solid(q, fy + 1) || R.solid(q, fy + 2)) return false; return true; };
    const heroOk = (x) => R.solid(Math.floor(x), fy) && !R.solid(Math.floor(x), fy + 1) && !R.solid(Math.floor(x), fy + 2);
    let best = null, bd = 1e9;
    for (let x = A.box[0] + 3; x < A.box[2] - 3; x += 0.25) for (const side of [-1, 1]) { const hx = x + side * (b.w / 2 + 1.0); if (grounded(x) && heroOk(hx) && Math.abs(x - A.x) < bd) { bd = Math.abs(x - A.x); best = [x, hx]; } }
    if (best) {   // the Warden comes down from a leap slam; the hero, airborne over the shockwave, strikes its head
      const floorY = p.y; b.x = best[0]; b.y = floorY + 1.0; b.vx = 0; b.vy = -12; b.ground = false; b.state = 'leap'; b.sub = 1; b.st = 0.2; b.face = -(Math.sign(best[1] - b.x) || 1);   // it lands facing away: the hero dodged behind it
      p.x = best[1]; p.vx = 0; g.snapCamera();
      for (let i = 0; i < 60 && b.sub !== 2; i++) { p.x = best[1]; p.y = floorY; p.vy = 0; __sim(1); }
      p.x = best[1] + Math.sign(best[1] - b.x) * 0.8; p.y = floorY; p.vy = 0; p.invul = 99;   // planted on the floor beside the boss
    }
  }
  p.hurtT = 0; p.face = Math.sign((b ? b.x : A.x) - p.x) || 1; __sim(1, [], ['attack']); __sim(3);
}, prefix + '_3.png');
// 4. second biome: violet catacombs, a fight on the floor beneath a weeping statue
await frame((s) => {
  const g = __game; g.loadRoom(s.room || 'catacombs_14', {}); __sim(5);
  const R = g.room, p = g.player; p.invul = 99; const st = (R.landmarks || []).find((l) => l.kind === 'statue');
  let e = g.enemies[0];
  if (st) {
    const sx = Math.floor(st.x0 / 32); let fy = null;
    for (let y = Math.floor(st.y0 / 32) - 6; y > 1 && fy == null; y--) if (R.solid(sx, y - 1) && !R.solid(sx, y) && !R.solid(sx, y + 1) && !R.solid(sx, y + 2)) fy = y;
    const ros = (R.zone && R.zone.roster) || []; const pick = ros.find((q) => /knight|charger|crawler|hopper/.test(q.ai)) || ros[0];
    if (fy != null && pick) { for (const q of g.enemies) q.dead = true; g.enemies = []; e = g.spawnArenaEnemy(pick.name, sx + 2.2, fy); __sim(70); if (e) { e.aggro = false; e.x = sx + 2.2; e.y = fy; } }
  }
  if (e) { p.x = e.x - 5; p.y = e.y; } __sim(20); g.snapCamera(); __sim(6, ['right']);
  if (e) { p.x = e.x - ((e.w || 1) / 2 + 1.35); p.y = e.y; p.vx = 0; p.face = 1; p.hurtT = 0; p.invul = 0; __sim(2); __sim(1, [], ['attack']); __sim(3); }
}, prefix + '_4.png', S.biome || {});
console.log(errs.length ? errs.slice(0, 5) : 'ok');
await browser.close();
