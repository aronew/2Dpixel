// Per-biome decoration atlas, drawn in code from the biome kit's own colours (rock, rim, sky):
// floor tufts, hanging strands, stones, signature features (mushrooms, crystals, icicles, pipes,
// chains, bones) and dark foreground silhouettes. The room builder scatters these along rock edges the
// way the reference rooms do (foreground hugs the rock outline; room-construction.md §9).
import { Raster } from './raster.js';
import { hex, mixc, scalec, rng } from '../core/util.js';

export const BIOME_STYLE = {
  'mossbound-ruins': { accent: '#c8e07a', glow: '#d9ff9a', leaf: '#5d7a3a', leafL: '#8fae55', feature: 'ruin', particle: 'firefly', light: [1.0, 0.86, 0.6], hang: 'moss' },
  'fungal-grotto': { accent: '#f2a7c3', glow: '#ff9fd0', leaf: '#8a4a63', leafL: '#c97a98', feature: 'mushroom', particle: 'spore', light: [1.0, 0.6, 0.85], hang: 'mycel' },
  'drowned-cistern': { accent: '#9fe0d0', glow: '#8ff7e8', leaf: '#2f5e57', leafL: '#4f8d80', feature: 'pipe', particle: 'drip', light: [0.6, 1.0, 0.92], hang: 'chain' },
  'frozen-archive': { accent: '#d7f1ff', glow: '#bfe8ff', leaf: '#6f8fa3', leafL: '#a9c9da', feature: 'icicle', particle: 'snow', light: [0.75, 0.9, 1.0], hang: 'icicle' },
  'violet-catacombs': { accent: '#c79cf0', glow: '#d59bff', leaf: '#5a3f70', leafL: '#8b64aa', feature: 'crystal', particle: 'mote', light: [0.85, 0.6, 1.0], hang: 'root' },
  'amber-foundry': { accent: '#ffc46b', glow: '#ffb347', leaf: '#6a4a24', leafL: '#a8763a', feature: 'pipeworks', particle: 'ember', light: [1.0, 0.7, 0.35], hang: 'chain' },
};

function pack(items, W = 512) {
  let x = 1, y = 1, rowH = 0; const out = [];
  items.sort((a, b) => b.r.h - a.r.h);
  for (const it of items) {
    if (x + it.r.w + 1 > W) { x = 1; y += rowH + 1; rowH = 0; }
    out.push({ ...it, x, y }); x += it.r.w + 1; rowH = Math.max(rowH, it.r.h);
  }
  const H = 1 << Math.ceil(Math.log2(y + rowH + 2));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const ge = document.createElement('canvas'); ge.width = W; ge.height = H; const gg = ge.getContext('2d');
  for (const it of out) { g.putImageData(new ImageData(it.r.d, it.r.w, it.r.h), it.x, it.y); if (it.e) gg.putImageData(new ImageData(it.e.d, it.e.w, it.e.h), it.x, it.y); }
  return { canvas: c, glow: ge, items: out, W, H };
}

export function buildDecor(biome, meta, seed = 1) {
  const S = BIOME_STYLE[biome]; const R0 = rng(seed);
  const rock = hex(meta.rock), rim = hex(meta.rim), sky = hex(meta.sky[1]);
  const acc = hex(S.accent), leaf = hex(S.leaf), leafL = hex(S.leafL);
  const dark = mixc(rock, [0, 0, 0], 0.3), fgc = mixc(rock, sky, 0.06);
  const items = [];
  const push = (kind, r, e, extra = {}) => items.push({ kind, r, e, ...extra });
  // --- floor tufts (grass / spores / frost / grit) ---
  for (let v = 0; v < 10; v++) {
    const w = 6 + Math.floor(R0() * 10), h = 4 + Math.floor(R0() * 8); const r = new Raster(w, h);
    const n = 3 + Math.floor(R0() * 5);
    for (let i = 0; i < n; i++) {
      const x0 = Math.floor(R0() * w), hh = 2 + Math.floor(R0() * (h - 1)); const lean = (R0() - 0.5) * 3;
      for (let k = 0; k < hh; k++) r.px(Math.round(x0 + lean * k / hh), h - 1 - k, k > hh * 0.6 ? leafL : mixc(leaf, rim, 0.3), 1);
    }
    push('tuft', r);
  }
  // --- hanging strands from ceilings ---
  for (let v = 0; v < 10; v++) {
    const len = 8 + Math.floor(R0() * 34); const w = S.hang === 'icicle' ? 5 : 3; const r = new Raster(w + 2, len); const e = new Raster(w + 2, len);
    if (S.hang === 'icicle') { for (let k = 0; k < len; k++) { const ww = Math.max(1, Math.round((1 - k / len) * w)); r.rect(Math.round((w + 2 - ww) / 2), k, ww, 1, k % 5 === 0 ? acc : mixc(acc, rock, 0.45), 1); } }
    else if (S.hang === 'chain') { for (let k = 0; k < len; k++) r.px(2 + (k % 4 < 2 ? 0 : 1) * 0, k, k % 3 === 0 ? mixc(rim, [200, 200, 200], 0.2) : mixc(rock, rim, 0.6), 1); if (R0() < 0.5) { r.rect(0, len - 4, 5, 4, mixc(rim, acc, 0.4), 1); e.rect(1, len - 3, 3, 2, hex(S.glow), 1); } }
    else { let x = 2; for (let k = 0; k < len; k++) { if (R0() < 0.25) x += R0() < 0.5 ? -1 : 1; x = Math.max(0, Math.min(w + 1, x)); r.px(x, k, k > len - 3 ? leafL : mixc(leaf, rock, 0.35), 1); if (R0() < 0.12) r.px(x + 1, k, leaf, 1); } if (S.hang === 'mycel' && R0() < 0.6) { r.px(x, len - 1, acc, 1); e.px(x, len - 1, hex(S.glow), 1); } }
    push('hang', r, e);
  }
  // --- small stones / debris ---
  for (let v = 0; v < 6; v++) {
    const w = 4 + Math.floor(R0() * 9), h = 3 + Math.floor(R0() * 4); const r = new Raster(w, h);
    r.ellipse(w / 2, h, w / 2, h, mixc(rock, rim, 0.35), 1); r.shade(1.6, 0.8); push('stone', r);
  }
  // --- signature features ---
  const feat = [];
  for (let v = 0; v < 8; v++) {
    let r, e = null; const glow = hex(S.glow);
    if (S.feature === 'mushroom') {
      const h = 10 + Math.floor(R0() * 30), cw = 8 + Math.floor(R0() * 18); r = new Raster(cw + 2, h + 2); e = new Raster(cw + 2, h + 2);
      r.rect(Math.floor(cw / 2), Math.floor(h * 0.35), 2 + (cw > 16 ? 1 : 0), h, mixc(rock, acc, 0.45), 1);
      r.ellipse(cw / 2 + 1, h * 0.35, cw / 2, h * 0.22 + 2, acc, 2); r.ellipse(cw / 2 + 1, h * 0.35 + 2, cw / 2 - 1, 2, mixc(acc, rock, 0.5), 2);
      for (let i = 0; i < 3; i++) { const sx = 2 + Math.floor(R0() * (cw - 3)); r.px(sx, Math.floor(h * 0.3), [255, 230, 240], 2); e.px(sx, Math.floor(h * 0.3), glow, 1); }
      e.ellipse(cw / 2 + 1, h * 0.35 + 2, cw / 2 - 2, 1.2, scalec(glow, 0.5), 1);
    } else if (S.feature === 'crystal') {
      const h = 8 + Math.floor(R0() * 26); r = new Raster(16, h + 1); e = new Raster(16, h + 1);
      for (let i = 0; i < 3; i++) { const cx = 4 + i * 4 + Math.floor(R0() * 2), hh = Math.floor(h * (0.4 + R0() * 0.6)); r.poly([[cx - 2, h], [cx, h - hh], [cx + 2, h]], i === 1 ? acc : mixc(acc, rock, 0.35), 2); e.poly([[cx - 1, h], [cx, h - hh + 2], [cx + 1, h]], scalec(glow, 0.7), 1); }
      r.shade(1.4, 0.75);
    } else if (S.feature === 'icicle') {
      const h = 6 + Math.floor(R0() * 14), w = 10 + Math.floor(R0() * 14); r = new Raster(w, h);   // snow drift on floors
      r.ellipse(w / 2, h, w / 2, h * 0.7, mixc(acc, [255, 255, 255], 0.3), 1); r.shade(1.15, 0.8);
      if (R0() < 0.5) { r.rect(Math.floor(w / 2) - 2, 0, 4, h - 2, mixc(rock, rim, 0.6), 2); r.rect(Math.floor(w / 2) - 3, 0, 6, 2, mixc(acc, rock, 0.3), 2); }
    } else if (S.feature === 'pipe' || S.feature === 'pipeworks') {
      const h = 10 + Math.floor(R0() * 26), w = 6 + Math.floor(R0() * 4); r = new Raster(w + 6, h); e = new Raster(w + 6, h);
      r.rect(3, 0, w, h, mixc(rim, rock, 0.3), 2); r.rect(1, 2 + Math.floor(R0() * (h - 6)), w + 4, 3, mixc(rim, acc, 0.25), 2);
      if (S.feature === 'pipeworks') { r.rect(3, 3, w, 2, acc, 2); e.rect(3, 3, w, 2, scalec(glow, 0.6), 1); } r.shade(1.3, 0.7);
    } else { // ruin pieces: broken columns, carved stones
      const h = 8 + Math.floor(R0() * 26), w = 6 + Math.floor(R0() * 8); r = new Raster(w + 4, h + 1);
      r.rect(2, 2, w, h - 1, mixc(rock, rim, 0.45), 2); r.rect(0, h - 2, w + 4, 3, mixc(rock, rim, 0.5), 2); r.rect(1, 0, w + 2, 3, mixc(rock, rim, 0.55), 2);
      for (let k = 4; k < h - 3; k += 3) r.px(2 + Math.floor(R0() * w), k, mixc(rock, [0, 0, 0], 0.4), 2);
      for (let k = 0; k < h; k++) if (R0() < 0.3) r.px(2 + (k % 2 ? 0 : w - 1), k, leafL, 1);
      r.shade(1.35, 0.7);
    }
    r.outline(dark); feat.push(r); push('feature', r, e);
  }
  // --- big foreground silhouettes (drawn near-black in front of the play layer) ---
  for (let v = 0; v < 8; v++) {
    const up = v % 2 === 0; const w = 30 + Math.floor(R0() * 70), h = 24 + Math.floor(R0() * 70); const r = new Raster(w, h);
    const blades = 6 + Math.floor(R0() * 10);
    for (let i = 0; i < blades; i++) {
      const bx = R0() * w, bh = h * (0.3 + R0() * 0.7), bw = 2 + R0() * 5, lean = (R0() - 0.5) * w * 0.5;
      if (up) r.poly([[bx - bw, h], [bx + lean, h - bh], [bx + bw, h]], fgc, 1); else r.poly([[bx - bw, 0], [bx + lean * 0.3, bh], [bx + bw, 0]], fgc, 1);
    }
    r.ellipse(w / 2, up ? h : 0, w / 2, h * 0.18, fgc, 1);
    push(up ? 'fgUp' : 'fgDown', r);
  }
  return pack(items);
}
