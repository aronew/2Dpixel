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
  await page.evaluate(() => { const g = __game, p = g.player; p.iframes = 1e9; setInterval(() => { if (__game.perkChoice) { __game.perkChoice = null; __game.levelUps = 0; } }, 30); let i = 0; for (const e of g.enemies) { e.x = p.x + 60 + i * 8; e.y = p.y; e.hp = 5; e.cd = 99; i++; } g.input.mouse.x = p.x - g.cam.x + 100; g.input.mouse.y = p.y - 12 - g.cam.y; g.input.mouse.down = true; });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { __game.input.mouse.down = false; __game.anima = 100; }); for (const k of ['KeyQ', 'KeyE', 'KeyR', 'Space']) { await page.keyboard.press(k); await page.waitForTimeout(700); await page.evaluate(() => { __game.anima = 100; }); }
  await page.waitForTimeout(3500);
  out.arena = await page.evaluate(() => ({ plays: { ...__audio.plays }, music: __audio.music, track: __audio.track, errors: __audio.errors, kills: __game.kills }));
  out.logs3 = logs.slice(0, 3); await ctx.close(); }
// voices: the hero grunts once per melee swing (not per hit), enemies speak when they attack / get hurt / die / notice
{ const { page, logs, ctx } = await open('/?notitle&scene=arena&scale=1&fresh'); await page.mouse.click(700, 20); await page.waitForTimeout(2500);
  const kinds = await page.evaluate(() => { const g = __game, p = g.player; p.iframes = 1e9; setInterval(() => { if (__game.perkChoice) { __game.perkChoice = null; __game.levelUps = 0; } }, 30); for (const e of g.enemies.slice()) if (!e.dead) g.killEnemy(e, 1, 0);
    const ks = ['acolyte', 'penitent', 'biter', 'spitter', 'imp', 'warden'].filter((k) => g.chars[k]); ks.forEach((k, i) => { const a = i / ks.length * 6.283, r = k === 'acolyte' || k === 'spitter' ? 70 : 28; g.spawnEnemy(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, k, true); const e = g.enemies[g.enemies.length - 1]; e.spawnT = 0; e.cd = 0.2 + i * 0.25; e.hp = e.maxHp = 9999; }); return ks; });
  await page.waitForTimeout(9000);
  const atk = await page.evaluate(() => ({ ...__audio.plays })); await page.evaluate(() => { for (const e of __game.enemies) { e.cd = 99; e.state = 'move'; } });
  // hurt them repeatedly (chance-gated), then kill them one at a time
  for (let i = 0; i < 12; i++) { await page.evaluate(() => { for (const e of __game.enemies) if (!e.dead) __game.hurtEnemy(e, 1, 1, 0, false); }); await page.waitForTimeout(260); }
  const hurt = await page.evaluate(() => ({ ...__audio.plays }));
  for (let i = 0; i < kinds.length; i++) { await page.evaluate(() => { const e = __game.enemies.find((q) => !q.dead); if (e) __game.killEnemy(e, 1, 0); }); await page.waitForTimeout(450); }
  const die = await page.evaluate(() => ({ ...__audio.plays }));
  // six swings into empty air: 4 light + 2 cleaves, each with exactly one grunt and no melee_hit
  const before = await page.evaluate(() => { __game.input.mouse.down = false; return { ...__audio.plays }; });
  for (let i = 0; i < 6; i++) { await page.keyboard.press('KeyV'); await page.waitForTimeout(330); }
  await page.keyboard.press('Space'); await page.waitForTimeout(300); await page.evaluate(() => { __game.player.iframes = 0; __game.player.dashT = 0; __game.hurtPlayer(1, 1, 0); }); await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ plays: { ...__audio.plays }, errors: __audio.errors }));
  const d = (k) => (after.plays[k] || 0) - (before[k] || 0), sum = (o, re) => Object.keys(o).filter((k) => re.test(k)).reduce((n, k) => n + o[k], 0);
  out.voices = { kinds, attack: Object.fromEntries(Object.entries(atk).filter(([k]) => /^(cult|crit|warden)_/.test(k))), hurtPlays: sum(hurt, /_hurt$/) + (hurt.warden_rattle || 0) - (atk.warden_rattle || 0), diePlays: sum(die, /_die$/) - sum(hurt, /_die$/),
    swings: d('swing') + d('cleave'), grunts: d('hero_swing') + d('hero_heavy'), light: d('hero_swing'), heavy: d('hero_heavy'), meleeHit: d('melee_hit'), heroDash: d('hero_dash'), heroHurt: d('hero_hurt'), deathSting: d('player_death'), errors: after.errors };
  out.logs5 = logs.slice(0, 3); await ctx.close(); }
{ const { page, logs, ctx } = await open('/?notitle&scene=dungeon&scale=1&fresh&seed=5'); await page.mouse.click(700, 20); await page.waitForTimeout(3000);
  out.dungeon = await page.evaluate(() => ({ music: __audio.music, track: __audio.track, loaded: __audio.loaded, total: __audio.total })); out.logs4 = logs.slice(0, 3); await ctx.close(); }
const v = out.voices, A = out.arena.plays, fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };
need(out.title.loaded === out.title.total && out.title.errors === 0, 'every sound decodes');
need((A.bolt || 0) >= 3, 'bolts register'); need(!A.hero_swing && !A.hero_heavy, 'no grunts from shooting');
need(v.light >= 3 && v.heavy >= 1, 'melee swings grunt (light + heavy)'); need(v.grunts === v.swings, 'one grunt per swing'); need(v.meleeHit === 0, 'grunts come from the swing, not the hit');
need(v.heroDash >= 1, 'dash exhale'); need(v.heroHurt >= 1, 'hero hurt grunt'); need(!v.deathSting, 'death sting only on death');
need((v.attack.cult_cast || 0) >= 1, 'acolyte cast voice'); need((v.attack.cult_roar || 0) >= 1, 'penitent roar'); need((v.attack.crit_snarl || 0) + (v.attack.crit_spit || 0) >= 1, 'creature attack voice');
if (v.kinds.includes('warden')) need((v.attack.warden_rattle || 0) + (v.attack.warden_screech || 0) >= 1, 'warden voice');
need(v.hurtPlays >= 1, 'hurt voices (chance-gated)'); need(v.diePlays >= 1, 'death cries'); need(v.errors === 0 && out.arena.errors === 0, 'no engine errors');
need(![out.logs1, out.logs2, out.logs3, out.logs4, out.logs5].flat().length, 'no console errors');
out.fails = fails; console.log(JSON.stringify(out, null, 1)); await browser.close(); process.exit(fails.length ? 1 : 0);
