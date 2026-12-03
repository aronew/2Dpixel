// Loads the processed biome kits and builds every procedural sheet once.
import { buildDecor, BIOME_STYLE } from './decorArt.js';
import { buildDetail } from './bgArt.js';
import { buildHero } from './heroArt.js';
import { buildWindow, buildStatue } from './landmarkArt.js';
import { hex, mixc, toHex } from '../core/util.js';

const BIOMES = ['mossbound-ruins', 'fungal-grotto', 'drowned-cistern', 'frozen-archive', 'violet-catacombs', 'amber-foundry'];
const base = (p) => (import.meta.env.BASE_URL || '/') + p;
// single-file build: assets are packed into window.__ASSETS ({path: [mime, data, enc]}) by tools/singlefile.mjs
const packed = (p) => (typeof window !== 'undefined' && window.__ASSETS && window.__ASSETS[p]) || null;
const url = (p) => { const a = packed(p); return a ? 'data:' + a[0] + ';base64,' + a[1] : base(p); };
const json = async (p) => { const a = packed(p); return a ? JSON.parse(a[2] === 'raw' ? a[1] : atob(a[1])) : (await fetch(base(p))).json(); };

const loadImg_ = (p) => loadImg(url(p));
function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('load ' + src)); i.src = src; });
}

export async function loadAssets(R, onProgress) {
  const index = await json('kit/index.json');
  const world = await json('world.json');
  const A = { kit: {}, decor: {}, index, world };
  let done = 0; const total = BIOMES.length;
  await Promise.all(BIOMES.map(async (b) => {
    const m = index[b]; const dir = 'kit/' + b + '/';
    const [tiles, baseImg, far, mid, near, ...rest] = await Promise.all([
      loadImg_(dir + 'tiles.png'), loadImg_(dir + 'base.png'), loadImg_(dir + 'far.png'), loadImg_(dir + 'mid.png'), loadImg_(dir + 'near.png'),
      ...m.plats.map((_, i) => loadImg_(dir + 'plat' + i + '.png')), ...m.props.map((p) => loadImg_(dir + 'prop' + p.i + '.png')),
    ]);
    const up2 = (im) => { const c = document.createElement('canvas'); c.width = im.width * 2; c.height = im.height * 2; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0, c.width, c.height); return c; };   // the kit's props were drawn for a figure half the hero's size: doubled, pixel for pixel
    const plats = rest.slice(0, m.plats.length), props = rest.slice(m.plats.length).map(up2); for (const p of m.props) { p.w *= 2; p.h *= 2; }
    A.kit[b] = { tiles: R.tex(tiles, b + 'tiles'), base: R.tex(baseImg, b + 'base'), far: R.tex(far, b + 'far'), mid: R.tex(mid, b + 'mid'), near: R.tex(near, b + 'near'), platImgs: plats, props, meta: m };
    { const cv = document.createElement('canvas'); cv.width = tiles.width; cv.height = tiles.height; const cx = cv.getContext('2d'); cx.drawImage(tiles, 0, 0); const t = m.tiles.find((q) => q.c.join('') === '1111'); m.rockPx = [...cx.getImageData(t.x + 16, t.y + 16, 1, 1).data]; }
    { // tone for the procedural detail layer: between the kit's mid and near layers
      const avg = (img) => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const cx = cv.getContext('2d'); cx.imageSmoothingEnabled = false; cx.drawImage(img, 0, 0, 64, 36); const d = cx.getImageData(0, 0, 64, 36).data; let r = 0, g = 0, bb = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { r += d[i]; g += d[i + 1]; bb += d[i + 2]; n++; } return n ? [r / n, g / n, bb / n] : [40, 40, 40]; };
      const a1 = avg(mid), a2 = avg(near); const tone = a1.map((v, i) => Math.round((v * 0.7 + a2[i] * 0.3) * 0.78));
      A.kit[b].detail = R.tex(buildDetail(b, BIOME_STYLE[b].feature, tone, 11 + BIOMES.indexOf(b) * 7), b + 'detail');
      { // the biome's landmark: a ruined stained-glass window throwing a shaft of coloured light
        const st = BIOME_STYLE[b]; const stone = toHex(mixc(tone, hex(m.rim), 0.4));
        const glass = ['#ffb347', '#ffd98a', st.accent, '#e8705a', '#3d64c2', '#b52a3c'];
        const w = buildWindow(stone, st.leaf, st.leafL, glass, 3 + BIOMES.indexOf(b));
        const mk = (r, k) => ({ tex: R.tex(r.canvas(), k), fw: w.W, fh: w.H, cols: 1, n: 1, ax: w.ax, ay: w.ay });
        A.kit[b].window = { sheet: mk(w.A, b + 'win'), glow: mk(w.G, b + 'wing'), glass: hex('#ffb347').map((v) => v / 255), H: w.H, glassBot: w.glassBot };
        const s2 = buildStatue(toHex(mixc(hex(stone), [128, 128, 128], 0.15)), st.leaf, st.leafL, st.glow, 5 + BIOMES.indexOf(b));
        const mk2 = (r, k) => ({ tex: R.tex(r.canvas(), k), fw: s2.W, fh: s2.H, cols: 1, n: 1, ax: s2.ax, ay: s2.ay });
        A.kit[b].statue = { sheet: mk2(s2.A, b + 'stat'), glow: mk2(s2.G, b + 'statg'), tear: hex(st.glow).map((v) => v / 255), H: s2.H };
      }
    }
    const d = buildDecor(b, m, 7);
    A.decor[b] = { ...d, tex: R.tex(d.canvas, b + 'decor'), gtex: R.tex(d.glow, b + 'decorg') };
    onProgress && onProgress(++done / total);
  }));
  A.hero = await loadHeroPack(R).catch(() => null);   // the player's own hero sheets (mv/public/hero, built by tools/build_hero.py)
  if (!A.hero) { const hero = buildHero(); A.hero = { sheet: { ...hero.sheet, tex: R.tex(hero.sheet.canvas, 'hero') }, glow: { ...hero.glow, tex: R.tex(hero.glow.canvas, 'herog') }, anims: hero.anims }; }   // fallback: the procedural placeholder
  const cache = new Map();
  A.platSheet = (b, i) => { const k = 'plat' + b + i; if (!cache.has(k)) { const img = A.kit[b].platImgs[i]; const p = A.kit[b].meta.plats[i]; cache.set(k, { tex: R.tex(img, k), fw: img.width, fh: img.height, cols: 1, ax: Math.round((p.left + p.right) / 2), ay: p.top }); } return cache.get(k); };
  A.propSheet = (b, i) => { const k = 'prop' + b + i; if (!cache.has(k)) { const img = A.kit[b].props[i]; const p = A.kit[b].meta.props[i]; cache.set(k, { tex: R.tex(img, k), fw: img.width, fh: img.height, cols: 1, ax: Math.floor(img.width / 2), ay: p.kind === 'hang' ? 0 : img.height }); } return cache.get(k); };
  return A;
}

// Hero pack: body.png (hard-edged frames), fx.png (soft slash / grapple effects, drawn additively) and
// hero.json (cells, anchors, animations with per-frame durations). The eyes' glow is lifted from the body.
async function loadHeroPack(R) {
  const H = await json('hero/hero.json'); if (!H || !H.anims) return null;
  const [body, fx, vimg] = await Promise.all([loadImg_('hero/body.png'), loadImg_('hero/fx.png'), H.vfx && Object.keys(H.vfx).length ? loadImg_('hero/vfx.png').catch(() => null) : null]);
  const vfx = {}; if (vimg) { const vt = R.tex(vimg, 'herovfx'); for (const [k, v] of Object.entries(H.vfx)) vfx[k] = { tex: vt, fw: v.fw, fh: v.fh, cols: v.n, n: v.n, ax: v.ax, ay: v.ay, ox: v.x, oy: v.y, dt: v.dt, loop: v.loop }; }   // the pack's standalone effects: one atlas, each effect a row of frames
  const cv = document.createElement('canvas'); cv.width = body.width; cv.height = body.height; const cx = cv.getContext('2d'); cx.drawImage(body, 0, 0);
  const id = cx.getImageData(0, 0, cv.width, cv.height), d = id.data; const g = new ImageData(cv.width, cv.height), q = g.data;
  for (let i = 0; i < d.length; i += 4) {   // the hood's red eyes and ember accents: saturated warm reds become emissive
    const r = d[i], gg = d[i + 1], b = d[i + 2]; if (d[i + 3] < 128) continue;
    if (r > 150 && r - gg > 85 && r - b > 70) { const k = Math.min(1, (r - 150) / 90); q[i] = 255; q[i + 1] = Math.round(34 + 40 * k); q[i + 2] = Math.round(30 + 26 * k); q[i + 3] = Math.round(140 + 115 * k); }
  }
  const gc = document.createElement('canvas'); gc.width = cv.width; gc.height = cv.height; gc.getContext('2d').putImageData(g, 0, 0);
  const B = H.body, F = H.fx; const anims = {};
  for (const [k, a] of Object.entries(H.anims)) { let t = 0; const ends = a.durs.map((v) => (t += v)); anims[k] = { start: a.start, n: a.n, fps: a.n / t, loop: a.loop, ends, off: a.off }; }
  return {
    pack: true,
    sheet: { tex: R.tex(body, 'hero'), fw: B.fw, fh: B.fh, cols: B.cols, n: B.n, ax: B.ax, ay: B.ay, canvas: cv },
    glow: { tex: R.tex(gc, 'herog'), fw: B.fw, fh: B.fh, cols: B.cols, n: B.n, ax: B.ax, ay: B.ay },
    fx: { tex: R.tex(fx, 'herofx'), fw: F.fw, fh: F.fh, cols: F.cols, n: F.n, ax: F.ax, ay: F.ay, map: F.map },
    vfx, anims,
  };
}
