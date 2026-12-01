// Audio probe: unlock, decode, event plays, music states, volume settings.
import { browser, open, STEP } from './h.mjs';
const out = {};
{ const { page, logs, ctx } = await open('/?scale=1&fresh');
  await page.mouse.click(700, 20); await page.waitForTimeout(2500);
  out.title = await page.evaluate(() => ({ state: __audio.state, loaded: __audio.loaded, total: __audio.total, music: __audio.music, errors: __audio.errors }));
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(200); out.titleMove = await page.evaluate(() => __audio.plays.ui_move || 0);
  out.logs1 = logs.slice(0, 3); await ctx.close(); }
{ const { page, logs, ctx } = await open('/?notitle&scale=1&fresh'); await page.mouse.click(700, 20); await page.waitForTimeout(2500);
  out.town = await page.evaluate(() => ({ music: __audio.music, track: __audio.track }));
  await page.evaluate(() => { const g = __game, b = g.breakables[0]; g.player.x = b.x - 14; g.player.y = b.y + 4; g.input.mouse.x = b.x - g.cam.x; g.input.mouse.y = b.y - 12 - g.cam.y; });
  for (let i = 0; i < 6; i++) { await page.keyboard.press('KeyV'); await page.waitForTimeout(350); }
  out.townPlays = await page.evaluate(() => ({ ...__audio.plays }));
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); out.pause = await page.evaluate(() => ({ pause: __audio.plays.pause || 0, muffled: __audio.muffled }));
  await page.evaluate(() => { __game.pause = { sub: 'settings', sel: 4 }; }); await page.waitForTimeout(200); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  out.vol = await page.evaluate(() => ({ setting: __game.settings.music, engine: __audio.vol.music, saved: localStorage.getItem('vaelora-settings') }));
  out.logs2 = logs.slice(0, 3); await ctx.close(); }
{ const { page, logs, ctx } = await open('/?notitle&scene=arena&scale=1&fresh'); await page.mouse.click(700, 20); await page.waitForTimeout(2500); await page.evaluate(STEP);
  await page.evaluate(() => { const g = __game, p = g.player; p.iframes = 1e9; let i = 0; for (const e of g.enemies) { e.x = p.x + 60 + i * 8; e.y = p.y; e.hp = 5; e.cd = 99; i++; } g.input.mouse.x = p.x - g.cam.x + 100; g.input.mouse.y = p.y - 12 - g.cam.y; g.input.mouse.down = true; });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { __game.input.mouse.down = false; __game.anima = 100; }); for (const k of ['KeyQ', 'KeyE', 'KeyR', 'Space']) { await page.keyboard.press(k); await page.waitForTimeout(700); await page.evaluate(() => { __game.anima = 100; }); }
  await page.waitForTimeout(3500);
  out.arena = await page.evaluate(() => ({ plays: { ...__audio.plays }, music: __audio.music, track: __audio.track, errors: __audio.errors, kills: __game.kills }));
  out.logs3 = logs.slice(0, 3); await ctx.close(); }
{ const { page, logs, ctx } = await open('/?notitle&scene=dungeon&scale=1&fresh&seed=5'); await page.mouse.click(700, 20); await page.waitForTimeout(3000);
  out.dungeon = await page.evaluate(() => ({ music: __audio.music, track: __audio.track, loaded: __audio.loaded, total: __audio.total })); out.logs4 = logs.slice(0, 3); await ctx.close(); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
