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
  await page.evaluate(() => { __game.card = null; __game.toast = null; __game.player.hurtT = 0; __game.player.invul = 0; for (const e of __game.enemies) e.flash = 0; if (__game.boss) __game.boss.flash = 0; window.__freeze = true; });
  await page.waitForTimeout(900);
  await page.screenshot({ path: file });
};
const S = JSON.parse(process.env.SCENES || '{}');
// 1. exploration: hero running and jumping through a mossbound room
await frame((s) => {
  const g = __game; g.loadRoom(s.room || 'mossbound_10', {}); __sim(5);
  const p = g.player; p.x = s.x || 40; p.y = s.y || 8; __sim(40); g.snapCamera(); __sim(10, ['right']); __sim(9, ['right', 'jump'], ['jump']);
}, prefix + '_1.png', S.explore || {});
// 2. combat: hero mid-swing into an enemy, with hit sparks
await frame((s) => {
  const g = __game; g.loadRoom(s.room || 'mossbound_08', {}); __sim(5);
  const e = g.enemies.find((e) => e.ai === (s.ai || 'crawler')) || g.enemies[0]; const p = g.player; p.x = e.x - 1.9; p.y = e.y; p.face = 1; p.invul = 0; g.snapCamera(); __sim(20);
  p.x = e.x - 1.9; p.face = 1; __sim(1, [], ['attack']); __sim(3);
}, prefix + '_2.png', S.combat || {});
// 3. boss fight: the Warden mid-attack with the boss bar
await frame(() => {
  const g = __game; g.save.flags = {}; g.loadRoom('mossbound_22', {}); __sim(3);
  const A = g.arenaDef; const p = g.player; p.x = A.x - 5; p.y = A.y; p.invul = 99; __sim(200);
  const b = g.boss; if (b) { b.hurt(40, 1, 0, 'needle'); }
  __sim(40); if (b) for (let i = 0; i < 600; i++) { __sim(1); if (b.ground && b.state === 'charge' && b.sub === 0 && b.st > 0.2) break; }
  if (b) { const side = p.x < b.x ? -1 : 1; const fx = b.x + side * 3.4; if (g.room.solid(Math.floor(fx), Math.floor(b.y) - 1) && !g.room.solid(Math.floor(fx), Math.floor(b.y))) { p.x = fx; p.y = b.y; p.vy = 0; } }
  p.invul = 0; p.face = Math.sign((b ? b.x : A.x) - p.x) || 1; __sim(1, [], ['attack']); __sim(2); if (b) b.flash = 0; for (const e of g.enemies) e.flash = 0;
}, prefix + '_3.png');
// 4. second biome: violet catacombs with enemies
await frame((s) => {
  const g = __game; g.loadRoom(s.room || 'catacombs_20', {}); __sim(5);
  const e = g.enemies[0]; const p = g.player; if (e) { p.x = e.x - 6; p.y = e.y; } __sim(30); g.snapCamera(); __sim(8, ['right']);
  if (e) { p.x = e.x - 2.3; p.y = e.y; p.face = 1; p.invul = 0; __sim(2); __sim(1, [], ['attack']); __sim(3); }
}, prefix + '_4.png', S.biome || {});
console.log(errs.length ? errs.slice(0, 5) : 'ok');
await browser.close();
