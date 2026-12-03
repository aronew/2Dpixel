// Loads the processed biome kits and builds every procedural sheet once.
import { buildDecor } from './decorArt.js';
import { buildHero } from './heroArt.js';

const BIOMES = ['mossbound-ruins', 'fungal-grotto', 'drowned-cistern', 'frozen-archive', 'violet-catacombs', 'amber-foundry'];
const base = (p) => (import.meta.env.BASE_URL || '/') + p;

function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('load ' + src)); i.src = src; });
}

export async function loadAssets(R, onProgress) {
  const index = await (await fetch(base('kit/index.json'))).json();
  const world = await (await fetch(base('world.json'))).json();
  const A = { kit: {}, decor: {}, index, world };
  let done = 0; const total = BIOMES.length;
  await Promise.all(BIOMES.map(async (b) => {
    const m = index[b]; const dir = base('kit/' + b + '/');
    const [tiles, baseImg, far, mid, near, ...rest] = await Promise.all([
      loadImg(dir + 'tiles.png'), loadImg(dir + 'base.png'), loadImg(dir + 'far.png'), loadImg(dir + 'mid.png'), loadImg(dir + 'near.png'),
      ...m.plats.map((_, i) => loadImg(dir + 'plat' + i + '.png')), ...m.props.map((p) => loadImg(dir + 'prop' + p.i + '.png')),
    ]);
    const plats = rest.slice(0, m.plats.length), props = rest.slice(m.plats.length);
    A.kit[b] = { tiles: R.tex(tiles, b + 'tiles'), base: R.tex(baseImg, b + 'base'), far: R.tex(far, b + 'far'), mid: R.tex(mid, b + 'mid'), near: R.tex(near, b + 'near'), platImgs: plats, props, meta: m };
    { const cv = document.createElement('canvas'); cv.width = tiles.width; cv.height = tiles.height; const cx = cv.getContext('2d'); cx.drawImage(tiles, 0, 0); const t = m.tiles.find((q) => q.c.join('') === '1111'); m.rockPx = [...cx.getImageData(t.x + 16, t.y + 16, 1, 1).data]; }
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
