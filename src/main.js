import { PixelRenderer } from './render/renderer.js';
import { setupTestScene } from './scenes/vistest.js';
import { setupDungeonScene } from './scenes/dungeonScene.js';
import { generateFloor } from './world/dungeon.js';
import { loadProps } from './art/props.js';
import { loadCharacter } from './art/sheets.js';
import { Input } from './game/input.js';
import { Game } from './game/game.js';
import { RAMPS } from './art/palette.js';

const NW = 640, NH = 360;
const params = new URLSearchParams(location.search);
const scale = Number(params.get('scale')) || Math.max(1, Math.floor(Math.min(innerWidth / NW, innerHeight / NH)));
const glc = document.getElementById('gl'), hudc = document.getElementById('hud'), stage = document.getElementById('stage');
stage.style.width = NW * scale + 'px'; stage.style.height = NH * scale + 'px';
for (const c of [glc, hudc]) { c.style.width = NW * scale + 'px'; c.style.height = NH * scale + 'px'; }
hudc.width = NW; hudc.height = NH; hudc.style.cursor = 'none';

const R = new PixelRenderer(glc, NW, NH, scale);
const hctx = hudc.getContext('2d');
const HUD_STATE = { hp: 0.68, en: 0.8, area: 'Vat Depths', sub: 'Spire Floor 1' };

const glowViolet = ([r, g, b]) => b > 200 && r > 150 && g < 100;          // hero's violet eyes / trim
const glowEmber = ([r, g, b]) => r > 200 && g > 90 && g < 200 && b < 90;   // ember eyes / censer

async function start() {
  const sceneName = params.get('scene') || 'dungeon';
  if (sceneName === 'static' || sceneName === 'arena') {
    const S0 = setupTestScene(R, { dynamic: sceneName !== 'static' }); R.lights = S0.lights;
    if (sceneName === 'static') return runStatic(S0);
  }
  const glowGreen = ([r, g, b]) => g > 170 && r < 170 && b < 120;
  const glowAmber = ([r, g, b]) => r > 210 && g > 140 && b < 110;
  const [hero, acolyte, penitent, imp, carapax, alchemist] = await Promise.all([
    loadCharacter({ name: 'wanderer', anims: { idle: { folder: 'idlev3', n: 8 }, run: { folder: 'runv3', n: 8 } }, emissive: glowViolet }),
    loadCharacter({ name: 'acolyte', anims: { idle: { folder: 'idle', n: 8 }, walk: { folder: 'walk', n: 8 } }, emissive: glowEmber }),
    loadCharacter({ name: 'penitent', anims: { walk: { folder: 'walk', n: 8 } }, emissive: glowGreen }),
    loadCharacter({ name: 'imp', anims: { walk: { folder: 'walk', n: 8 } }, emissive: glowAmber }),
    loadCharacter({ name: 'carapax', anims: { walk: { folder: 'walk', n: 8 } }, emissive: glowAmber }).catch(() => null),
    loadCharacter({ name: 'alchemist', anims: { walk: { folder: 'walk', n: 8 }, idle: { folder: 'idle', n: 8 } }, emissive: ([r, g, b]) => g > 180 && b > 150 && r < 160 }).catch(() => null),
  ]);
  const input = new Input(hudc, (cx, cy) => { const r = hudc.getBoundingClientRect(); return { x: (cx - r.left) / scale, y: (cy - r.top) / scale }; });
  const chars = { hero, acolyte, penitent, imp, carapax, alchemist };
  const PR = await loadProps();
  // item icons (PixelLab pack) as Img for world drops and canvases for the HUD
  const { loadImg } = await import('./art/sheets.js');
  const icons = await Promise.all(Array.from({ length: 64 }, (_, i) => loadImg(`/icons/i${i}.png`)));
  const iconCanvases = icons.map((im) => { if (!im) return null; const c = document.createElement('canvas'); c.width = im.w; c.height = im.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(im.d), im.w, im.h), 0, 0); return c; });
  const profile = { gold: 0, shards: 0, inv: [], equip: {}, potions: 3, hp: null };
  if (params.has('loot')) { const { rollItem } = await import('./game/loot.js'); for (let i = 0; i < 14; i++) profile.inv.push(rollItem(3, i % 5)); profile.gold = 412; profile.shards = 23; }
  let S, game, floorN = 1;
  const seed0 = Number(params.get('seed')) || ((Math.random() * 1e6) | 0);
  const build = () => {
    if (sceneName === 'arena') { S = setupTestScene(R, { dynamic: true }); }
    else { const map = generateFloor(seed0 + floorN * 977); S = setupDungeonScene(R, map, PR); }
    R.lights = S.lights;
    game = new Game(R, S, chars, input, NW, NH, { mode: sceneName === 'arena' ? 'arena' : 'dungeon', floor: floorN, onExit: nextFloor, profile, icons, iconCanvases });
    window.__game = game;
    if (params.get('sim') === '2' && !params.has('manual')) game.autoPick = true;
    if (params.has('boss') && game.map.exit) { const ex = game.map.exit; game.player.x = (ex.cx + 0.5) * 16; game.player.y = (ex.y + ex.h - 2.5) * 16; game.cam.x = game.player.x - NW / 2; game.cam.y = game.player.y - NH / 2; for (const r of game.map.rooms) if (r !== ex) r.cleared = true; }
    if (params.has('perk')) setTimeout(() => { game.gainXp(45); game.input.mouse.x = 320; game.input.mouse.y = 150; }, 1500);
    if (params.has('inv')) setTimeout(() => { game.paused = true; game.input.mouse.x = 300; game.input.mouse.y = 158; }, Number(params.get('inv')) || 1500);
    HUD_STATE.area = 'Vat Depths';
  };
  const nextFloor = () => {
    // tear the scene down completely and generate the next floor
    for (const m of [...R.scene.children]) { R.scene.remove(m); m.geometry?.dispose(); m.material?.dispose(); }
    R.texCache.clear(); floorN++; build();
  };
  build();
  // scripted input for automated screenshots: ?sim=1
  if (params.has('sim')) { input.mouse.x = 470; input.mouse.y = 215; input.mouse.down = true; }
  // auto-pilot for screenshots/critic captures: path to the nearest uncleared room (BFS on tiles),
  // aim at the nearest enemy, strafe while fighting, dash now and then.
  let path = [], pathT = 0;
  const bfs = (sx, sy, goal) => {
    const map = game.map, W = map.w, prev = new Int32Array(W * map.h).fill(-1), q = [sy * W + sx]; prev[q[0]] = q[0];
    while (q.length) { const c = q.shift(); const x = c % W, y = (c / W) | 0; if (goal(x, y)) { const out = []; let k = c; while (k !== prev[k]) { out.push([k % W, (k / W) | 0]); k = prev[k]; } return out.reverse(); }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, n = ny * W + nx; if (nx < 0 || ny < 0 || nx >= W || ny >= map.h || prev[n] >= 0 || map.cells[n]) continue; prev[n] = c; q.push(n); } }
    return [];
  };
  const autopilot = (dt) => {
    const p = game.player; let best = null, bd = 1e9;
    for (const e of game.enemies) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; best = e; } }
    input.keys.clear();
    let mx = 0, my = 0;
    if (best && bd < 260) {
      input.mouse.x = best.x - game.cam.x; input.mouse.y = best.y - 12 - game.cam.y; input.mouse.down = true;
      const a = game.t * 0.9; mx = Math.cos(a) * 0.7 - (best.x - p.x) / bd * (bd < 60 ? 1 : 0); my = Math.sin(a) * 0.7 - (best.y - p.y) / bd * (bd < 60 ? 1 : 0);
      if (Math.floor(game.t * 0.7) !== Math.floor((game.t - dt) * 0.7)) input.pressed.add('Space');
      if (bd < 60 && game.cds.nova <= 0) input.pressed.add('KeyQ'); if (game.cds.lance <= 0) input.pressed.add('KeyE'); if (game.cds.orb <= 0) input.pressed.add('KeyR');
    } else if (game.map.rooms) {
      input.mouse.down = false;
      pathT -= dt;
      if (pathT <= 0 || !path.length) {
        pathT = 0.6; const tx = Math.floor(p.x / 16), ty = Math.floor(p.y / 16);
        const target = game.map.rooms.find((r) => !r.cleared) || (game.portal ? null : null);
        path = target ? bfs(tx, ty, (x, y) => x > target.x + 2 && x < target.x + target.w - 3 && y > target.y + 2 && y < target.y + target.h - 3) : (game.portal ? bfs(tx, ty, (x, y) => x === Math.floor(game.portal.x / 16) && y === Math.floor(game.portal.y / 16)) : []);
      }
      const nxt = path.find(([x, y]) => Math.hypot((x + 0.5) * 16 - p.x, (y + 0.5) * 16 - p.y) > 10);
      if (nxt) { const dx = (nxt[0] + 0.5) * 16 - p.x, dy = (nxt[1] + 0.5) * 16 - p.y, l = Math.hypot(dx, dy); mx = dx / l; my = dy / l; input.mouse.x = p.x + dx / l * 60 - game.cam.x; input.mouse.y = p.y - 12 + dy / l * 60 - game.cam.y; }
    }
    if (mx > 0.35) input.keys.add('KeyD'); if (mx < -0.35) input.keys.add('KeyA'); if (my > 0.35) input.keys.add('KeyS'); if (my < -0.35) input.keys.add('KeyW');
  };
  let last = performance.now();
  function frame(now) {
    const real = Math.max(0, (now - last) / 1000); last = now;
    let dt = Math.min(0.033, real);
    if (params.get('sim') === '2') {
      // headless capture: keep simulation in real time even when rendering is slow
      const steps = Math.min(6, Math.max(1, Math.round(real / 0.033)));
      for (let k = 0; k < steps; k++) { autopilot(0.033); game.update(0.033); }
      dt = 0.033;
    } else game.update(dt);
    for (const a of S.anim) { const i = Math.floor(game.t * a.rate + a.off) % a.frames.length; R.setImage(a.m, a.frames[i], a.emis ? a.emis[i] : null); }
    for (const L of S.lights) if (L.flicker) L.i = L.base * (1 + (Math.sin(game.t * 13 + L.x) * 0.5 + Math.sin(game.t * 7.3 + L.y) * 0.5) * L.flicker);
    const cx = game.cam.x + game.shake.x, cy = game.cam.y + game.shake.y;
    game.P.draw(cx, cy);
    R.render(cx, cy, game.t);
    HUD_STATE.hp = game.player.hp / game.player.maxHp; HUD_STATE.ghost = Math.max(HUD_STATE.hp, (HUD_STATE.ghost ?? 1) - dt * 0.4); HUD_STATE.hpText = `${Math.ceil(game.player.hp)}/${game.player.maxHp}`;
    HUD_STATE.portrait = chars.hero.rot.south.img; HUD_STATE.map = game.map.rooms ? game.map : null; HUD_STATE.px = game.player.x; HUD_STATE.py = game.player.y; HUD_STATE.enemies = game.enemies; HUD_STATE.boss = game.boss && game.boss.spawnT <= 0 ? { name: 'The Alchemist', hp: Math.max(0, game.boss.hp / game.boss.maxHp), ghost: (HUD_STATE.bossGhost = Math.max(game.boss.hp / game.boss.maxHp, (HUD_STATE.bossGhost ?? 1) - dt * 0.25)) } : null; HUD_STATE.potions = profile.potions; HUD_STATE.gold = profile.gold; HUD_STATE.shards = profile.shards; HUD_STATE.iconCanvases = iconCanvases;
    HUD_STATE.en = 1 - Math.max(0, game.player.dashCd) / 0.6; HUD_STATE.enText = 'ANIMA'; HUD_STATE.cds = [Math.max(0, game.player.dashCd) / 0.6, game.cds.nova / 6, game.cds.lance / 4, game.cds.orb / 10]; HUD_STATE.level = profile.level; HUD_STATE.xp = profile.xp / (40 * Math.pow(1.35, profile.level - 1));
    HUD_STATE.sub = game.mode === 'arena' ? `Wave ${game.wave + 1}  Kills ${game.kills}` : `Spire Floor ${game.floor}  Kills ${game.kills}`;
    S.hud(hctx, NW, NH, HUD_STATE); game.drawOverlay(hctx);
    window.__frames = (window.__frames || 0) + 1;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function runStatic(S) {
  S.hud(hctx, NW, NH, { hp: 0.68, en: 0.8, boss: { name: 'The Rot Matron', hp: 0.62 }, area: 'Sunken Crypt', sub: 'Depth 3', buffs: [{ name: 'Overcharge', ramp: RAMPS.teal }] });
  const fixedT = params.has('t') ? Number(params.get('t')) : null; const t0 = performance.now();
  function frame(now) {
    const t = fixedT ?? (now - t0) / 1000;
    for (const a of S.anim) { const i = Math.floor(t * a.rate + a.off) % a.frames.length; R.setImage(a.m, a.frames[i], a.emis ? a.emis[i] : null); }
    for (const L of S.lights) L.i = L.base * (1 + (L.flicker ? (Math.sin(t * 13 + L.x) * 0.5 + Math.sin(t * 7.3 + L.y) * 0.5) * L.flicker : 0));
    R.render(S.camX, S.camY, t);
    if (fixedT == null) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start();
