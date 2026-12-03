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
    const plats = rest.slice(0, m.plats.length), props = rest.slice(m.plats.length);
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
  const hero = buildHero();
  A.hero = { sheet: { ...hero.sheet, tex: R.tex(hero.sheet.canvas, 'hero') }, glow: { ...hero.glow, tex: R.tex(hero.glow.canvas, 'herog') }, anims: hero.anims };
  const cache = new Map();
  A.platSheet = (b, i) => { const k = 'plat' + b + i; if (!cache.has(k)) { const img = A.kit[b].platImgs[i]; const p = A.kit[b].meta.plats[i]; cache.set(k, { tex: R.tex(img, k), fw: img.width, fh: img.height, cols: 1, ax: Math.round((p.left + p.right) / 2), ay: p.top }); } return cache.get(k); };
  A.propSheet = (b, i) => { const k = 'prop' + b + i; if (!cache.has(k)) { const img = A.kit[b].props[i]; const p = A.kit[b].meta.props[i]; cache.set(k, { tex: R.tex(img, k), fw: img.width, fh: img.height, cols: 1, ax: Math.floor(img.width / 2), ay: p.kind === 'hang' ? 0 : img.height }); } return cache.get(k); };
  return A;
}
