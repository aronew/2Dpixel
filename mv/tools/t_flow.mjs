// Flow regression: hazards + respawn, arena waves, boss fight, ability grant, death + shade, bench.
// node mv/tools/t_flow.mjs  (dev server on :5174). Prints one line per check; exits 1 on failure.
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto('http://localhost:5174/?notitle&fresh&scale=1&abil=dash,walljump,doublejump,grapple,bow,spell');
await page.waitForFunction(() => window.__game && window.__sim, null, { timeout: 30000 });
await page.waitForTimeout(500);
let fail = 0;
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fail++; };
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = process.env.SHOTS ? (f) => page.screenshot({ path: 'shots/tmp/' + f }) : async () => {};

// 1. hazard: drop the hero into the first spike pit of the first zone (not a ceiling strip) -> loses masks, is put back on a marker
let r = await ev(() => {
  const g = __game; const rd = g.world.data.rooms.find((q) => q.zone === g.world.data.rooms[0].zone && (q.hz || []).some((h) => !h.ceiling && !h.lock));
  const hz = rd.hz.find((h) => !h.ceiling && !h.lock); g.loadRoom(rd.id, { x: hz.marker[0] + 0.5, y: hz.marker[1] }); g.trans = null; __sim(3);
  const h = { h: hz.type, b: hz.box }; const m0 = g.save.masks;
  const p = g.player; p.x = (h.b[0] + h.b[2] + 1) / 2; p.y = h.b[3] + 0.6; p.vy = -5; p.invul = 0;
  __sim(60); return { room: rd.id, m0, m1: g.save.masks, x: p.x, y: p.y, h: h.h, b: h.b };
});
check('hazard damages + respawns', r.m1 < r.m0 && !(r.x >= r.b[0] && r.x <= r.b[2] + 1 && r.y <= r.b[3] + 1), r);

// 2. arena: walk into the arena box of mossbound_06 -> seals, waves spawn, clearing all opens it
r = await ev(() => {
  const g = __game; g.save.masks = g.save.maxMasks; g.loadRoom('mossbound_06', {}); __sim(3);
  const A = g.arenaDef; if (!A) return { none: true };
  const p = g.player; p.x = A.x; p.y = A.y; p.invul = 999; __sim(30);
  const started = !!g.arena; let waves = 0, guard = 0;
  while (g.arena && guard++ < 40) { for (const e of g.enemies) if (!e.dead && e.spawnT <= 0) { const res = e.hurt(999, 1, 0, 'needle'); if (res) g.onEnemyHit(e, res, 1, 0, 999); } __sim(90); waves = Math.max(waves, g.arena ? g.arena.wave : waves); }
  return { started, waves, open: !g.arena, flag: !!g.save.flags['arena:' + g.room.id] };
});
check('arena seals, runs waves, opens', r.started && r.waves >= 2 && r.open && r.flag, r);
await shot('flow_arena.png');

// 3. boss: mossbound_22 -> boss spawns, takes damage, phases, dies, flag set
r = await ev(() => {
  const g = __game; g.loadRoom('mossbound_22', {}); __sim(3);
  const A = g.arenaDef; if (!A) return { none: true };
  const p = g.player; p.x = A.x - 4; p.y = A.y; p.invul = 999; __sim(240);
  const b = g.boss; if (!b) return { noBoss: true, arena: !!g.arena };
  const hp0 = b.hp; const moves = new Set(); let guard = 0;
  while (!b.dead && guard++ < 400) { moves.add(b.state); if (guard % 20 === 0) b.hurt ? b.hurt(Math.ceil(hp0 / 18), 1, 0, 'needle') : (b.hp -= hp0 / 18); __sim(6); }
  __sim(400);
  return { name: b.name, hp0, dead: b.dead, moves: [...moves], flag: !!g.save.flags['boss:' + g.room.id], arena: !!g.arena };
});
check('boss fight runs to a kill', r.dead && r.flag && !r.arena && r.moves.length >= 3, r);
await shot('flow_boss.png');

// 4. grant: mossbound_27 shrine -> touching it grants dash (start without it)
r = await ev(() => {
  const g = __game; delete g.save.abilities.dash; g.loadRoom('mossbound_27', {}); __sim(3);
  const gr = g.room.grants[0]; const p = g.player; p.x = gr.x + 0.5; p.y = gr.y; __sim(10, ['up'], ['up']); __sim(400);
  return { has: !!g.save.abilities.dash, gr };
});
check('shrine grants dash', r.has, r);

// 5. death: drain masks in a plain room -> shade spawns, hero back at the bench with full masks
r = await ev(() => {
  const g = __game; g.save.rosaries = 77; g.loadRoom('mossbound_02', { gate: 'left1' }); __sim(3);
  g.player.invul = 0; g.damage(99, false); __sim(400);
  return { room: g.room.id, masks: g.save.masks, ros: g.save.rosaries, shade: g.save.shade };
});
check('death returns to bench and leaves a shade', r.masks > 0 && !!r.shade, r);

// slashes in every direction (and the combo row) render without errors and hit an enemy
r = await page.evaluate(() => { try { const g = __game; g.loadRoom('mossbound_08', {}); __sim(5); const e = g.enemies[0]; const p = g.player; p.x = e.x - 1.8; p.y = e.y; p.face = 1; p.invul = 99; const hp0 = e.hp;
  for (const held of [[], [], ['up'], []]) { __sim(1, held, ['attack']); __sim(22, held); }
  p.y += 3; p.vy = 0; __sim(1, ['down'], ['attack']); __sim(20); return { ok: true, hit: e.hp < hp0 || e.dead }; } catch (err) { return { ok: false, err: String(err) }; } });
check('slashes render and connect', r.ok && r.hit, r);

check('no page errors', errs.length === 0, errs.slice(0, 5));
await browser.close();
process.exit(fail ? 1 : 0);
