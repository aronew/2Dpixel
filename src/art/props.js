// PixelLab prop pack (public/props/pN.png) with per-prop metadata: glow masks, lights,
// collider radius and the room themes each prop belongs to.
import { loadImg, opaqueBounds, emissiveFrom } from './sheets.js';

const teal = ([r, g, b]) => g > 170 && b > 130 && r < 150;
const green = ([r, g, b]) => g > 160 && r < 160 && b < 150;
const warm = ([r, g, b]) => r > 220 && g > 150 && b < 130;
const amber = ([r, g, b]) => r > 200 && g > 140 && b < 110;
const violet = ([r, g, b]) => b > 180 && r > 140 && g < 120;

export const PROP_DEFS = [
  { name: 'vat', glow: teal, light: [0.3, 1.0, 0.85, 120, 0.9], r: 9, themes: ['lab'], wall: true },
  { name: 'brokenVat', glow: teal, light: [0.3, 1.0, 0.85, 80, 0.6], r: 8, themes: ['lab'] },
  { name: 'alchemyTable', glow: green, light: [0.5, 1.0, 0.4, 60, 0.45], r: 10, themes: ['lab'], wall: true },
  { name: 'cage', r: 8, themes: ['crypt', 'lab'] },
  { name: 'pipeValve', r: 7, themes: ['lab'], wall: true },
  { name: 'crateStack', r: 11, themes: ['store'] },
  { name: 'barrels', r: 11, themes: ['store', 'lab'] },
  { name: 'candles', glow: warm, light: [1.0, 0.65, 0.3, 70, 0.75], r: 0, themes: ['crypt', 'store', 'lab'] },
  { name: 'statue', r: 8, themes: ['crypt'], wall: true },
  { name: 'bookshelf', r: 10, themes: ['lab', 'crypt'], wall: true },
  { name: 'coffin', r: 11, themes: ['crypt'] },
  { name: 'chest', r: 9, themes: ['store', 'crypt'] },
  { name: 'crystals', glow: amber, light: [1.0, 0.62, 0.2, 110, 0.9], r: 9, themes: ['crypt', 'store'] },
  { name: 'chains', r: 6, themes: ['crypt', 'lab'], wall: true },
  { name: 'violetBrazier', glow: violet, light: [0.7, 0.4, 1.0, 150, 1.1], r: 7, themes: ['crypt', 'lab'], flicker: 0.1 },
  { name: 'rubble', r: 0, themes: ['crypt', 'store', 'lab'] },
];

export async function loadProps() {
  const out = {};
  await Promise.all(PROP_DEFS.map(async (d, i) => {
    const img = await loadImg(`/props/p${i}.png`);
    const b = opaqueBounds(img);
    out[d.name] = { ...d, img, emi: d.glow ? emissiveFrom(img, d.glow) : null, ax: Math.round((b.x0 + b.x1 + 1) / 2), ay: b.y1, w: b.x1 - b.x0 + 1 };
  }));
  return out;
}
