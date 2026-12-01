import { browser, open, STEP } from './h.mjs';
const out = {};
const FIND = (opts) => {
  const g = window.__game, p = g.player, keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD']; let seedR = opts.seed; const R = () => { seedR = (seedR * 1664525 + 1013904223) >>> 0; return seedR / 4294967296; };
  let prev = null;
  for (let i = 0; i < opts.n; i++) {
    p.iframes = 5; if (i % 18 === 0) { g.input.keys.clear(); for (const k of keys) if (R() < 0.4) g.input.keys.add(k); g.input.mouse.x = R() * 640; g.input.mouse.y = R() * 360; }
    if (R() < 0.03) g.input.pressed.add('Space'); g.leaving = 0; g.panel = null;
    prev = { x: +p.x.toFixed(2), y: +p.y.toFixed(2), vx: Math.round(p.vx), vy: Math.round(p.vy), dashT: +p.dashT.toFixed(3) };
    g.update(1 / 60);
    if (window.__hit(g, p)) {
      const emb = { x: +p.x.toFixed(2), y: +p.y.toFixed(2) }; g.input.keys.clear();
      let near = null, nd = 1e9; for (const s of g.S.solid) { const d = Math.hypot(p.x - s[0], (p.y - s[1]) * 1.4) - s[2] - 4; if (d < nd) { nd = d; near = s.map((v) => Math.round(v)); } }
      const brk = g.breakables.find((b) => b.col && Math.round(b.col[0]) === near[0] && Math.round(b.col[1]) === near[1]);
      // escape attempts from the embedded state, through the real update loop
      const tryEsc = (dash) => { const res = {}; for (const [name, ks] of [['W', ['KeyW']], ['A', ['KeyA']], ['S', ['KeyS']], ['D', ['KeyD']], ['WA', ['KeyW', 'KeyA']], ['WD', ['KeyW', 'KeyD']], ['SA', ['KeyS', 'KeyA']], ['SD', ['KeyS', 'KeyD']]]) {
          p.x = emb.x; p.y = emb.y; p.vx = p.vy = 0; p.dashT = 0; p.dashCd = 0; g.input.keys.clear(); for (const k of ks) g.input.keys.add(k);
          let freeAt = -1; for (let s = 0; s < 120; s++) { if (dash && s === 0) g.input.pressed.add('Space'); g.update(1 / 60); if (!window.__hit(g, p) && Math.hypot(p.x - emb.x, p.y - emb.y) > 6) { freeAt = s; break; } }
          res[name] = freeAt; } g.input.keys.clear(); return res; };
      return { frame: i, before: prev, embedded: emb, depthCells: ['L-top', 'R-top', 'L-bot', 'R-bot'].filter((_, k) => [g.solidAt(p.x - 4, p.y - 2.4), g.solidAt(p.x + 4, p.y - 2.4), g.solidAt(p.x - 4, p.y + 1), g.solidAt(p.x + 4, p.y + 1)][k]), nearestProp: near, propName: brk && brk.name, propGap: +nd.toFixed(2), walkEscapeFrame: tryEsc(false), dashEscapeFrame: tryEsc(true) };
    }
  }
  return null;
};
for (const [name, path] of [['tavern', '/?notitle&scale=1&fresh&in=tavern&town=tavern:1'], ['town', '/?notitle&scale=1&fresh']]) {
  const { page, logs, ctx } = await open(path); await page.evaluate(STEP);
  out[name] = await page.evaluate(`(${FIND.toString()})({ n: 9000, seed: 7 })`); await ctx.close();
}
// ---------- T14 autopilot soak in the Spire
{
  const res = {};
  for (const seed of [3, 21]) {
    const { page, logs, ctx } = await open(`/?scene=dungeon&scale=1&fresh&seed=${seed}&sim=2`);
    const samples = [];
    for (let k = 0; k < 9; k++) { await page.waitForTimeout(5000); samples.push(await page.evaluate(() => { const g = window.__game; return { t: +g.t.toFixed(0), mode: g.mode, floor: g.floor, kills: g.kills, hp: Math.round(g.player.hp), en: g.enemies.length, parts: g.P.list.length, lights: g.S.lights.length, children: g.R.scene.children.length, tex: g.R.gl.info.memory.textures, nan: !isFinite(g.player.x + g.player.y + g.cam.x + g.cam.y), frames: window.__frames }; }).catch((e) => ({ err: String(e).slice(0, 80) }))); }
    res[seed] = { first: samples[0], last: samples[samples.length - 1], maxParts: Math.max(...samples.map((s) => s.parts || 0)), maxLights: Math.max(...samples.map((s) => s.lights || 0)), deathsOrTown: samples.filter((s) => s.mode === 'town').length, logs: logs.slice(0, 4) }; await ctx.close();
  }
  out.T14_soak = res;
}
console.log(JSON.stringify(out, null, 1)); await browser.close();
