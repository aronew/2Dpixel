import { PixelRenderer } from './render/renderer.js';
import { setupTestScene } from './scenes/vistest.js';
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
  const S = setupTestScene(R, { dynamic: params.get('scene') !== 'static' });
  R.lights = S.lights;
  if (params.get('scene') === 'static') return runStatic(S);
  const glowGreen = ([r, g, b]) => g > 170 && r < 170 && b < 120;
  const glowAmber = ([r, g, b]) => r > 210 && g > 140 && b < 110;
  const [hero, acolyte, penitent, imp] = await Promise.all([
    loadCharacter({ name: 'wanderer', anims: { idle: { folder: 'idlev3', n: 8 }, run: { folder: 'runv3', n: 8 } }, emissive: glowViolet }),
    loadCharacter({ name: 'acolyte', anims: { idle: { folder: 'idle', n: 8 }, walk: { folder: 'walk', n: 8 } }, emissive: glowEmber }),
    loadCharacter({ name: 'penitent', anims: { walk: { folder: 'walk', n: 8 } }, emissive: glowGreen }),
    loadCharacter({ name: 'imp', anims: { walk: { folder: 'walk', n: 8 } }, emissive: glowAmber }),
  ]);
  const input = new Input(hudc, (cx, cy) => { const r = hudc.getBoundingClientRect(); return { x: (cx - r.left) / scale, y: (cy - r.top) / scale }; });
  const game = new Game(R, S, { hero, acolyte, penitent, imp }, input, NW, NH);
  window.__game = game;
  // scripted input for automated screenshots: ?sim=1
  if (params.has('sim')) { input.mouse.x = 470; input.mouse.y = 215; input.mouse.down = true; }
  let last = performance.now();
  function frame(now) {
    const dt = Math.max(0, Math.min(0.033, (now - last) / 1000)); last = now;
    game.update(dt);
    for (const a of S.anim) { const i = Math.floor(game.t * a.rate + a.off) % a.frames.length; R.setImage(a.m, a.frames[i], a.emis ? a.emis[i] : null); }
    for (const L of S.lights) if (L.flicker) L.i = L.base * (1 + (Math.sin(game.t * 13 + L.x) * 0.5 + Math.sin(game.t * 7.3 + L.y) * 0.5) * L.flicker);
    R.render(game.cam.x, game.cam.y, game.t);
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
