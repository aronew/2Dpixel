// The Vat Depths prop pack (PixelLab, public/props/). Every piece is drawn front-on with a little
// top surface so it sits naturally in the 3/4 view. Four sheets by size: s = small (32 px),
// m = furniture (48 px), a/b = machinery and vats (64 px), v = the great vats (96 px).
// Per prop: collider radius `r` (0 = walk over it), `wide` (extra colliders left and right for long
// pieces), glow predicate, light [r, g, b, radius, intensity] and the breakable class in BRK.
import { loadImg, opaqueBounds, emissiveFrom } from './sheets.js';

const teal = ([r, g, b]) => g > 150 && b > 120 && r < 150 && g + b > r * 2 + 150;
const green = ([r, g, b]) => g > 150 && r < 170 && b < 170 && g > r + 30;
const warm = ([r, g, b]) => r > 215 && g > 150 && b < 150;
const ember = ([r, g, b]) => r > 200 && g > 80 && g < 190 && b < 90;
const TEAL = [0.3, 1.0, 0.85], GREEN = [0.5, 1.0, 0.45], WARM = [1.0, 0.68, 0.34];

export const PROP_DEFS = {
  // ---- great vats (96 px)
  bigVat: { f: 'v0', r: 13, glow: teal, light: [...TEAL, 130, 1.0], brk: 'vat' },
  rootVat: { f: 'v1', r: 13, glow: teal, light: [...TEAL, 140, 1.15], brk: 'vat' },
  wokeVat: { f: 'v2', r: 13, glow: teal, light: [...TEAL, 110, 0.7] },
  tank: { f: 'v3', r: 15, brk: 'tank' },
  // ---- machinery and tall pieces (64 px)
  vat: { f: 'a0', r: 9, glow: teal, light: [...TEAL, 100, 0.8], brk: 'vat' },
  vatHusk: { f: 'a1', r: 9, glow: teal, light: [...TEAL, 90, 0.6], brk: 'vat' },
  vatBroken: { f: 'a2', r: 9, glow: teal, light: [...TEAL, 70, 0.45], brk: 'brokenVat' },
  boiler: { f: 'a3', r: 12, brk: 'tank' },
  pipes: { f: 'a4', r: 9, wide: 14, brk: 'machine' },
  longBench: { f: 'a5', r: 9, wide: 18, glow: teal, light: [...TEAL, 70, 0.4], brk: 'alchemyTable' },
  cage: { f: 'a8', r: 10, wide: 12, brk: 'cage' },
  jarShelf: { f: 'a9', r: 9, wide: 16, brk: 'jarShelf' },
  hookRack: { f: 'a11', r: 6, wide: 18, brk: 'cage' },
  banner: { f: 'b1', r: 4, brk: 'banner' },
  distiller: { f: 'b3', r: 10, wide: 12, glow: green, light: [...GREEN, 70, 0.5], brk: 'glassware' },
  bookshelf: { f: 'b4', r: 9, wide: 16, brk: 'bookshelf' },
  rootCage: { f: 'b6', r: 11, wide: 10, brk: 'cage' },
  slab: { f: 'b8', r: 9, wide: 18, brk: 'statue' },
  pump: { f: 'b9', r: 11, wide: 12, brk: 'machine' },
  lamp: { f: 'b11', r: 3, glow: warm, light: [...GREEN, 120, 0.9], brk: 'lamp' },
  // ---- furniture (48 px)
  lectern: { f: 'm0', r: 6, brk: 'bookshelf' },
  bookshelfM: { f: 'm1', r: 9, wide: 11, brk: 'bookshelf' },
  crateStack: { f: 'm2', r: 10, wide: 9, brk: 'crateStack' },
  alchemyTable: { f: 'm3', r: 9, wide: 11, glow: teal, light: [...TEAL, 64, 0.45], brk: 'alchemyTable' },
  distillerM: { f: 'm4', r: 9, wide: 8, glow: teal, light: [...TEAL, 60, 0.45], brk: 'glassware' },
  bannerM: { f: 'm5', r: 3, brk: 'banner' },
  pedestal: { f: 'm6', r: 9 },
  brazierTall: { f: 'm7', r: 6, brk: 'brazier' },
  pew: { f: 'm8', r: 8, wide: 12, brk: 'bench' },
  cauldron: { f: 'm9', r: 10, glow: teal, light: [...GREEN, 80, 0.6], brk: 'cauldron' },
  condenser: { f: 'm10', r: 9, glow: teal, light: [...TEAL, 90, 0.8], brk: 'machine' },
  barrelStack: { f: 'm11', r: 10, wide: 9, brk: 'barrels' },
  statue: { f: 'm12', r: 8, brk: 'statue' },
  font: { f: 'm13', r: 10, glow: teal, light: [...TEAL, 90, 0.7], brk: 'statue' },
  chest: { f: 'm14', r: 10, wide: 8, brk: 'chest' },
  desk: { f: 'm15', r: 9, wide: 11, glow: teal, light: [...GREEN, 60, 0.45], brk: 'alchemyTable' },
  // ---- small clutter (32 px)
  chestS: { f: 's0', r: 8, brk: 'chest' }, barrel: { f: 's1', r: 6, brk: 'barrel' }, barrelBottles: { f: 's2', r: 7, brk: 'barrel' },
  crate: { f: 's3', r: 7, brk: 'crate' }, crates2: { f: 's4', r: 8, brk: 'crateStack' }, sacks: { f: 's5', r: 7, brk: 'sacks' },
  bottleCrate: { f: 's6', r: 7, brk: 'glassware' }, stool: { f: 's7', r: 4, brk: 'crate' }, urn: { f: 's8', r: 6, brk: 'urn' },
  candles: { f: 's9', r: 0, glow: warm, light: [...WARM, 70, 0.75], brk: 'candles' }, skullCandle: { f: 's10', r: 0, glow: warm, light: [...WARM, 56, 0.6], brk: 'candles' },
  bonePile: { f: 's11', r: 0 }, rubble: { f: 's12', r: 5, brk: 'rubble' }, coals: { f: 's13', r: 6, brk: 'brazier' },
  bucket: { f: 's14', r: 5, brk: 'bucket' }, smallTable: { f: 's15', r: 7, brk: 'crate' }, spilledBarrel: { f: 's16', r: 6, brk: 'barrel' },
  flasks: { f: 's17', r: 4, brk: 'glassware' }, chainPile: { f: 's18', r: 0 }, bookPile: { f: 's19', r: 0, brk: 'books' },
  chair: { f: 's20', r: 5, brk: 'crate' }, toolBucket: { f: 's21', r: 5, brk: 'bucket' }, specimenJar: { f: 's22', r: 5, glow: teal, light: [...TEAL, 50, 0.45], brk: 'glassware' },
  smallCage: { f: 's23', r: 7, brk: 'cage' }, pedestalS: { f: 's24', r: 6 }, valve: { f: 's25', r: 6, brk: 'machine' },
  carboy: { f: 's26', r: 6, brk: 'glassware' }, bench: { f: 's27', r: 6, brk: 'bench' }, candelabra: { f: 's28', r: 3, glow: warm, light: [...WARM, 80, 0.8], brk: 'lamp' },
  firewood: { f: 's29', r: 6, brk: 'crate' }, shards: { f: 's30', r: 0 }, scrollBox: { f: 's31', r: 6, brk: 'books' },
  cauldronS: { f: 's32', r: 7, brk: 'cauldron' }, mortar: { f: 's33', r: 5, brk: 'rubble' }, openBook: { f: 's34', r: 5, brk: 'books' },
  potions: { f: 's35', r: 4, brk: 'glassware' }, furnace: { f: 's36', r: 9, glow: ember, light: [1.0, 0.5, 0.2, 90, 0.9], brk: 'statue' }, anvil: { f: 's37', r: 7 },
  butcherSlab: { f: 's38', r: 8, brk: 'statue' }, weaponRack: { f: 's39', r: 7, brk: 'cage' }, hangCage: { f: 's40', r: 7, brk: 'cage' },
  wheelbarrow: { f: 's42', r: 7, brk: 'crate' }, jarShelfS: { f: 's43', r: 8, brk: 'jarShelf' }, hourglass: { f: 's44', r: 5, brk: 'glassware' },
  coalPile: { f: 's46', r: 5, brk: 'rubble' }, testTubes: { f: 's51', r: 5, brk: 'glassware' }, burner: { f: 's52', r: 5, brk: 'glassware' },
  armillary: { f: 's55', r: 6, brk: 'machine' }, basin: { f: 's57', r: 7, brk: 'urn' }, debris: { f: 's58', r: 0 },
  webCrate: { f: 's59', r: 7, brk: 'crate' }, bookRow: { f: 's60', r: 5, brk: 'books' }, ironChest: { f: 's61', r: 8, brk: 'chest' },
  sack: { f: 's62', r: 5, brk: 'sacks' }, crystals: { f: 's63', r: 6, glow: teal, light: [...TEAL, 70, 0.6], brk: 'crystals' },
};

export async function loadProps() {
  const out = {};
  await Promise.all(Object.entries(PROP_DEFS).map(async ([name, d]) => {
    const img = await loadImg(`/props/${d.f}.png`); if (!img) return;
    const b = opaqueBounds(img);
    // liquid glows softly: full-strength emissive bloomed the vats into white blobs and hid the glass
    let emi = null; if (d.glow) { emi = emissiveFrom(img, d.glow); const k = d.glowK ?? (d.glow === teal ? 0.42 : 0.75); for (let i = 0; i < emi.d.length; i += 4) { emi.d[i] *= k; emi.d[i + 1] *= k; emi.d[i + 2] *= k; } }
    out[name] = { ...d, name, img, emi, ax: Math.round((b.x0 + b.x1 + 1) / 2), ay: b.y1, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 };
  }));
  return out;
}
