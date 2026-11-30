import { PixelRenderer } from './render/renderer.js';
import { setupTestScene } from './scenes/vistest.js';

const NW = 640, NH = 360;
const params = new URLSearchParams(location.search);
const scale = Number(params.get('scale')) || Math.max(1, Math.floor(Math.min(innerWidth / NW, innerHeight / NH)));
const glc = document.getElementById('gl'), hudc = document.getElementById('hud'), stage = document.getElementById('stage');
stage.style.width = NW * scale + 'px'; stage.style.height = NH * scale + 'px';
for (const c of [glc, hudc]) { c.style.width = NW * scale + 'px'; c.style.height = NH * scale + 'px'; }
hudc.width = NW; hudc.height = NH;

const R = new PixelRenderer(glc, NW, NH, scale);
const S = setupTestScene(R);
R.lights = S.lights;
const hctx = hudc.getContext('2d');
S.hud(hctx, NW, NH, { hp: 0.68, en: 0.8, boss: { name: 'The Rot Matron', hp: 0.62 }, area: 'Sunken Crypt', sub: 'Depth 3', buffs: [{ name: 'Overcharge', ramp: ['#0f2f33','#145a5a','#1f8f8a','#3fe0c8','#9ffff0','#eafffb'] }] });

let t0 = performance.now();
const fixedT = params.has('t') ? Number(params.get('t')) : null;
function frame(now) {
  const t = fixedT ?? (now - t0) / 1000;
  for (const a of S.anim) {
    const i = Math.floor(t * a.rate + a.off) % a.frames.length;
    R.setImage(a.m, a.frames[i], a.emis ? a.emis[i] : null);
  }
  for (const L of S.lights) L.i = L.base * (1 + (L.flicker ? (Math.sin(t * 13 + L.x) * 0.5 + Math.sin(t * 7.3 + L.y) * 0.5) * L.flicker : 0));
  R.render(S.camX, S.camY, t);
  window.__frames = (window.__frames || 0) + 1;
  if (fixedT == null) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
