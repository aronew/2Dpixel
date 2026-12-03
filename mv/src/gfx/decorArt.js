// Per-biome decoration atlas, drawn in code from the biome kit's own colours (rock, rim, sky):
// floor tufts, hanging strands, stones, signature features (mushrooms, crystals, icicles, pipes,
// chains, bones) and dark foreground silhouettes. The room builder scatters these along rock edges the
// way the reference rooms do (foreground hugs the rock outline; room-construction.md §9).
import { Raster, SRaster } from './raster.js';
import { hex, mixc, scalec, rng } from '../core/util.js';

export const BIOME_STYLE = {
  'mossbound-ruins': { gems: 0.04, cool: '#5f9fb4', accent: '#c8e07a', glow: '#d9ff9a', leaf: '#5d7a3a', leafL: '#8fae55', feature: 'ruin', particle: 'firefly', light: [1.0, 0.86, 0.6], hang: 'moss' },
  'fungal-grotto': { gems: 0.09, cool: '#7f86b8', accent: '#f2a7c3', glow: '#ff9fd0', leaf: '#8a4a63', leafL: '#c97a98', feature: 'mushroom', particle: 'spore', light: [1.0, 0.6, 0.85], hang: 'mycel' },
  'drowned-cistern': { gems: 0.05, cool: '#8aa0c8', accent: '#9fe0d0', glow: '#8ff7e8', leaf: '#2f5e57', leafL: '#4f8d80', feature: 'pipe', particle: 'drip', light: [0.6, 1.0, 0.92], hang: 'chain' },
  'frozen-archive': { gems: 0.07, cool: '#b8c4e8', accent: '#d7f1ff', glow: '#bfe8ff', leaf: '#6f8fa3', leafL: '#a9c9da', feature: 'icicle', particle: 'snow', light: [0.75, 0.9, 1.0], hang: 'icicle' },
  'violet-catacombs': { gems: 0.12, cool: '#6f8fb8', accent: '#c79cf0', glow: '#d59bff', leaf: '#5a3f70', leafL: '#8b64aa', feature: 'crystal', particle: 'mote', light: [0.85, 0.6, 1.0], hang: 'root' },   // warm amber flames: violet's complement, one warm accent in a cool hall
  'amber-foundry': { gems: 0.06, cool: '#8a7aa0', accent: '#ffc46b', glow: '#ffb347', leaf: '#6a4a24', leafL: '#a8763a', feature: 'pipeworks', particle: 'ember', light: [1.0, 0.7, 0.35], hang: 'chain' },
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
  const FL = S.flame || { core: [255, 246, 220], mid: [255, 214, 140], glow: [255, 160, 60], glow2: [255, 240, 200], dim: [120, 50, 10] };   // flame colours: warm, except where a biome burns its own fire
  const DK = 1.6;   // standing dressing is drawn at the hero's scale (a 74 px figure), not the kit preview's half-size one
  const push = (kind, r, e, extra = {}) => items.push({ kind, r: r && r.inner || r, e: e && e.inner || e, ...extra });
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
      const h = 10 + Math.floor(R0() * 30), cw = 8 + Math.floor(R0() * 18); r = new SRaster(cw + 2, h + 2, DK); e = new SRaster(cw + 2, h + 2, DK);
      r.rect(Math.floor(cw / 2), Math.floor(h * 0.35), 2 + (cw > 16 ? 1 : 0), h, mixc(rock, acc, 0.45), 1);
      r.ellipse(cw / 2 + 1, h * 0.35, cw / 2, h * 0.22 + 2, acc, 2); r.ellipse(cw / 2 + 1, h * 0.35 + 2, cw / 2 - 1, 2, mixc(acc, rock, 0.5), 2);
      for (let i = 0; i < 3; i++) { const sx = 2 + Math.floor(R0() * (cw - 3)); r.px(sx, Math.floor(h * 0.3), [255, 230, 240], 2); e.px(sx, Math.floor(h * 0.3), glow, 1); }
      e.ellipse(cw / 2 + 1, h * 0.35 + 2, cw / 2 - 2, 1.2, scalec(glow, 0.5), 1);
    } else if (S.feature === 'crystal') {
      const h = 8 + Math.floor(R0() * 26); r = new SRaster(16, h + 1, DK); e = new SRaster(16, h + 1, DK);
      for (let i = 0; i < 3; i++) { const cx = 4 + i * 4 + Math.floor(R0() * 2), hh = Math.floor(h * (0.4 + R0() * 0.6)); r.poly([[cx - 2, h], [cx, h - hh], [cx + 2, h]], i === 1 ? acc : mixc(acc, rock, 0.35), 2); e.poly([[cx - 1, h], [cx, h - hh + 2], [cx + 1, h]], scalec(glow, 0.7), 1); }
      r.shade(1.4, 0.75);
    } else if (S.feature === 'icicle') {
      const h = 6 + Math.floor(R0() * 14), w = 10 + Math.floor(R0() * 14); r = new SRaster(w, h, DK);   // snow drift on floors
      r.ellipse(w / 2, h, w / 2, h * 0.7, mixc(acc, [255, 255, 255], 0.3), 1); r.shade(1.15, 0.8);
      if (R0() < 0.5) { r.rect(Math.floor(w / 2) - 2, 0, 4, h - 2, mixc(rock, rim, 0.6), 2); r.rect(Math.floor(w / 2) - 3, 0, 6, 2, mixc(acc, rock, 0.3), 2); }
    } else if (S.feature === 'pipe' || S.feature === 'pipeworks') {
      const h = 10 + Math.floor(R0() * 26), w = 6 + Math.floor(R0() * 4); r = new SRaster(w + 6, h, DK); e = new SRaster(w + 6, h, DK);
      r.rect(3, 0, w, h, mixc(rim, rock, 0.3), 2); r.rect(1, 2 + Math.floor(R0() * (h - 6)), w + 4, 3, mixc(rim, acc, 0.25), 2);
      if (S.feature === 'pipeworks') { r.rect(3, 3, w, 2, acc, 2); e.rect(3, 3, w, 2, scalec(glow, 0.6), 1); } r.shade(1.3, 0.7);
    } else { // ruin pieces: broken columns, carved stones
      const h = 8 + Math.floor(R0() * 26), w = 6 + Math.floor(R0() * 8); r = new SRaster(w + 4, h + 1, DK);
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
  // --- ground-front mounds: rubble, roots and grass in the near foreground, seen over the ground band ---
  for (let v = 0; v < 4; v++) {
    const w = 150 + Math.floor(R0() * 110), h = 170; const r = new Raster(w, h); const rimC = mixc(fgc, sky, 0.22), lf = mixc(fgc, leaf, 0.2);
    const top = []; const a = 34 + R0() * 34, ph = R0() * 6;
    for (let x = 0; x < w; x++) { const t = x / (w - 1); const hill = Math.pow(Math.sin(Math.PI * t), 0.7) * a + Math.sin(x * 0.11 + ph) * 4 + Math.sin(x * 0.31 + ph * 2) * 2; top.push(Math.round(h - 96 - hill)); }
    for (let x = 0; x < w; x++) r.rect(x, top[x], 1, h - top[x], fgc, 1);
    for (let i = 0; i < 4; i++) { const cx = w * (0.15 + R0() * 0.7), cy = top[Math.floor(cx)] + 4; const rr = 5 + R0() * 9; r.ellipse(cx, cy, rr, rr * 0.75, fgc, 1); r.line(cx - rr * 0.6, cy - rr * 0.65, cx + rr * 0.2, cy - rr * 0.75, rimC, 1, 2); }
    const blades = 18 + Math.floor(R0() * 16);
    for (let i = 0; i < blades; i++) { const bx = R0() * w; const t0 = top[Math.floor(bx)]; const bh = 8 + R0() * 26, bw = 1 + R0() * 2.2, lean = (R0() - 0.5) * 14; r.poly([[bx - bw, t0 + 3], [bx + lean, t0 - bh], [bx + bw, t0 + 3]], R0() < 0.25 ? lf : fgc, 1); }
    for (let x = 1; x < w - 1; x++) { let y = 0; while (y < h && !r.a(x, y)) y++; if (y < h - 2 && r.a(x, y + 1) && x % 3 !== 0) r.px(x, y, rimC, 2); }
    push('fgMound', r);
  }
  // --- framing silhouettes: broken pillars rising from below, vine curtains and chains hanging from above.
  //     Near-black with a faint edge, drawn in front of the play layer at parallax 1.15 ---
  const fgE = mixc(fgc, sky, 0.12), leafC = mixc(fgc, hex(S.leaf), 0.18);
  for (let v = 0; v < 3; v++) {   // pillars
    const w = 76 + v * 14, h = 300 + v * 40; const r = new Raster(w, h); const cx = w / 2; const sw = 26 + v * 5;
    const brk = 10 + Math.floor(R0() * 18);
    r.poly([[cx - sw, h], [cx - sw + 2, brk + 6], [cx - 2, brk], [cx + 4, brk + 9], [cx + sw - 2, brk + 3], [cx + sw, h]], fgc, 1);
    r.rect(cx - sw - 4, h - 16, sw * 2 + 8, 16, fgc, 1); r.rect(cx - sw - 2, h - 22, sw * 2 + 4, 6, fgc, 1);
    for (let k = -1; k <= 1; k++) r.rect(Math.round(cx + k * sw * 0.55), brk + 14, 1, h - brk - 40, fgE, 1);
    r.line(cx - sw + 2, brk + 6, cx - 2, brk, fgE, 1, 1);
    for (let i = 0; i < 14; i++) { const yy = brk + 20 + i * ((h - brk - 40) / 14); const xx = cx + Math.sin(i * 1.3) * sw * 0.9; r.ellipse(xx, yy, 5 + (i % 3), 3.5, leafC, 1); }
    push('fgUp', r);
  }
  const leafH = mixc(fgc, hex(S.leafL), 0.32);
  for (let v = 0; v < 5; v++) {   // vine curtains: uneven spacing and lengths, kinked strands, leaves of several sizes, root tangles
    const w = 60 + Math.floor(R0() * 70), h = 190 + Math.floor(R0() * 130); const r = new Raster(w, h); const n = 3 + Math.floor(w / 18 + R0() * 3);
    r.rect(0, 0, w, 14, fgc, 1); for (let x = 0; x < w; x += 5) r.ellipse(x + 3, 14, 4 + R0() * 4, 3 + R0() * 8, fgc, 1);   // lumpy overhang
    const xs = []; for (let i = 0; i < n; i++) xs.push(4 + R0() * (w - 8)); xs.sort((p, q) => p - q);
    xs.forEach((x0, i) => {
      const L = h * (0.3 + Math.pow(R0(), 0.7) * 0.7); const amp = 1.5 + R0() * 5, f1 = 0.03 + R0() * 0.05, f2 = 0.11 + R0() * 0.08, ph = R0() * 6; const th = R0() < 0.3 ? 4 : R0() < 0.6 ? 3 : 2;
      const X = (y) => x0 + Math.sin(y * f1 + ph) * amp + Math.sin(y * f2 + ph * 2) * amp * 0.35;
      const pts = []; for (let y = 0; y <= L; y += 5) pts.push([X(y), y]); r.stroke(pts, th, 1, fgc, 1);
      let y = 8 + R0() * 10; while (y < L - 5) { const sd = R0() < 0.5 ? 1 : -1; const big = R0() < 0.25; const lw = big ? 4.5 : 2.5 + R0() * 1.5;
        r.ellipse(X(y) + sd * (lw - 0.5), y, lw, big ? 2.6 : 1.8, leafC, 1); if (big) r.ellipse(X(y) + sd * (lw - 1.5), y - 1, lw * 0.55, 1, leafH, 1);
        y += 7 + R0() * 13; }
      if (R0() < 0.3) { for (let k = 0; k < 4; k++) r.stroke([[X(L), L], [X(L) + (R0() - 0.5) * 10, L + 4 + R0() * 8], [X(L) + (R0() - 0.5) * 14, L + 10 + R0() * 10]], 2, 1, fgc, 1); }   // root tangle
      else r.ellipse(X(L), L, 2, 2.5, leafC, 1);
    });
    push('fgDown', r);
  }
  for (let v = 0; v < 2; v++) {   // chains with a hanging cage or hook
    const w = 30, h = 170 + v * 50; const r = new Raster(w, h); const cx = 15;
    for (let y = 0; y < h - 34; y += 7) { if ((y / 7) % 2) r.rect(cx - 1, y, 3, 7, fgc, 1); else { r.rect(cx - 3, y, 7, 7, fgc, 1); r.rect(cx - 1, y + 2, 3, 3, [0, 0, 0, 0], 1); } }
    let e = null;
    if (v === 0) { r.rect(4, h - 34, 22, 30, fgc, 1); for (let x = 6; x < 26; x += 4) r.rect(x, h - 30, 2, 22, [0, 0, 0, 0], 1); r.rect(2, h - 6, 26, 6, fgc, 1); r.poly([[6, h - 34], [15, h - 42], [24, h - 34]], fgc, 1);
      e = new Raster(w, h); r.rect(11, h - 22, 8, 14, [...FL.mid, 255], 3); r.rect(13, h - 19, 4, 8, [...FL.core, 255], 3); for (let x = 6; x < 26; x += 4) r.rect(x + 2, h - 30, 2, 22, fgc, 1);   // a caged lantern burning inside: bars in front of the flame
      for (let y = h - 44; y < h + 2; y++) for (let x = 0; x < w; x++) { const d = Math.hypot((x - 15) / 1.1, y - (h - 16)); if (d < 17 && d > 9 && ((x + y) & 1) && !r.a(x, y)) e.px(x, y, FL.dim); }   // a dithered halo round the cage
      e.rect(11, h - 22, 8, 14, FL.glow); e.rect(13, h - 19, 4, 8, FL.glow2); e.rect(14, h - 17, 2, 4, FL.core); for (let x = 6; x < 26; x += 4) e.rect(x + 2, h - 30, 2, 22, [0, 0, 0]); }
    else { r.stroke([[cx, h - 34], [cx, h - 14], [cx + 8, h - 6], [cx + 12, h - 14]], 4, 3, fgc, 1); }
    push('fgDown', r, e, e ? { lit: true } : {});
  }
  // --- candle clusters on stone or skull bases: the warm hot-core lights at ground level ---
  for (let v = 0; v < 3; v++) {
    const w = 34, h = 30; const r = new SRaster(w, h, 1.8), e = new SRaster(w, h, 1.8); const wax = [226, 214, 186], waxD = [168, 152, 126], base = mixc(rock, rim, 0.45);
    if (v === 1) { r.ellipse(17, h - 6, 10, 6, [214, 204, 180], 2); r.ellipse(13, h - 7, 2.5, 2.5, [30, 24, 22], 2); r.ellipse(21, h - 7, 2.5, 2.5, [30, 24, 22], 2); r.rect(14, h - 3, 6, 2, [180, 170, 150], 2); }
    else r.rect(4, h - 5, 26, 5, base, 2);
    const cs = [[8, 10], [14, 16], [20, 8], [26, 12]].slice(0, 3 + (v % 2));
    for (const [x, ch] of cs) { const top = h - (v === 1 ? 10 : 5) - ch; r.rect(x - 1, top, 3, ch, wax, 2); r.rect(x + 1, top, 1, ch, waxD, 2); r.px(x - 2, top + 3, wax, 2); r.px(x - 2, top + 4, wax, 2);
      r.px(x, top - 1, [60, 40, 30], 2); r.rect(x - 1, top - 4, 3, 3, [...FL.mid, 255], 3); r.rect(x, top - 6, 1, 4, [...FL.core, 255], 3); r.px(x, top - 7, [...FL.mid, 255], 3);   // a teardrop flame, three px wide at its belly
      e.rect(x - 1, top - 4, 3, 3, FL.glow); e.rect(x, top - 6, 1, 4, FL.glow2); e.px(x, top - 7, FL.glow); e.px(x - 2, top - 3, FL.dim); e.px(x + 2, top - 3, FL.dim); }
    push('candles', r, e);
  }
  // --- silhouette fringe in the exact rock colour: ceiling drips, floor clumps, wall bumps (kit style:
  //     dark terrain with organic dripping edges and a faint rim) ---
  const rk = meta.rockPx ? meta.rockPx.slice(0, 3) : rock; const rimL = mixc(rk, rim, 0.55), rimS = mixc(rk, rim, 0.28);
  const mossy = S.hang === 'moss' || S.hang === 'mycel' || S.hang === 'root';
  for (let v = 0; v < 14; v++) {
    const w = 14 + Math.floor(R0() * 22), h = 8 + Math.floor(R0() * 26); const r = new Raster(w, h); const e = new Raster(w, h);
    r.rect(0, 0, w, 3, rk, 1);
    const n = 2 + Math.floor(R0() * 4);
    for (let i = 0; i < n; i++) { const cx = 2 + R0() * (w - 4), len = 4 + R0() * (h - 4), bw = 2 + R0() * 5; const lean = (R0() - 0.5) * 3; r.poly([[cx - bw, 2], [cx + lean, len], [cx + bw, 2]], rk, 1); if (R0() < 0.6) r.px(Math.round(cx - bw * 0.5), Math.floor(len * 0.4), rimS, 2); }
    for (let i = 0; i < 2 + R0() * 3; i++) { let x = Math.floor(R0() * w); const len = 4 + Math.floor(R0() * (h - 2)); for (let k = 2; k < len; k++) { if (R0() < 0.2) x += R0() < 0.5 ? -1 : 1; r.px(x, k, rk, 1); } if (R0() < 0.5) { r.rect(x - 1, len - 1, 2, 2, rk, 1); } if (mossy && R0() < 0.5) { r.px(x, len, leafL, 3); r.px(x, len - 1, mixc(leafL, rk, 0.4), 3); } if (S.hang === 'mycel' && R0() < 0.5) e.px(x, len, hex(S.glow)); }
    for (let x = 0; x < w; x++) if (R0() < 0.25) r.px(x, 3, rimS, 2);
    push('drip', r, e);
  }
  for (let v = 0; v < 12; v++) {
    const w = 12 + Math.floor(R0() * 22), h = 9; const r = new Raster(w, h);
    let y = 6 - Math.floor(R0() * 2); const top = [];
    for (let x = 0; x < w; x++) { if (R0() < 0.35) y += R0() < 0.5 ? -1 : 1; y = Math.max(3, Math.min(6, y)); const edge = Math.min(x, w - 1 - x); const yy = Math.max(y, 6 - edge); top.push(yy); r.rect(x, yy, 1, h - yy, rk, 1); }
    for (let x = 0; x < w; x++) { r.px(x, top[x], mossy ? (R0() < 0.6 ? leafL : leaf) : rimL, 2); if (R0() < 0.35) r.px(x, top[x] + 1, rimS, 2); if (mossy && R0() < 0.25) r.px(x, top[x] - 1, leafL, 2); }
    push('clump', r);
  }
  for (let v = 0; v < 8; v++) {
    const w = 7, h = 10 + Math.floor(R0() * 20); const r = new Raster(w, h);   // bump protruding to +x from a wall on its left
    let x = 2; for (let y = 0; y < h; y++) { if (R0() < 0.3) x += R0() < 0.5 ? -1 : 1; const edge = Math.min(y, h - 1 - y); const xx = Math.max(0, Math.min(x, edge, 5)); r.rect(0, y, xx + 1, 1, rk, 1); if (R0() < 0.4) r.px(xx, y, rimS, 2); }
    if (mossy) for (let y = 2; y < h - 2; y += 3 + Math.floor(R0() * 3)) r.px(1 + Math.floor(R0() * 3), y, leafL, 3);
    push('side', r);
  }
  // ledge railings (posts, rails, balusters), drawn just lighter than the rock so they read on the haze
  for (let v = 0; v < 4; v++) {
    const w = 34 + Math.floor(R0() * 40), h = 12 + Math.floor(R0() * 4); const r = new SRaster(w, h, DK); const c = mixc(rk, rim, 0.22), cl = mixc(rk, rim, 0.5);
    r.rect(0, 0, 3, h, c, 1); r.rect(w - 3, 0, 3, h, c, 1); r.rect(0, 0, w, 2, c, 1); r.rect(0, 1, 3, 1, cl, 2); r.rect(w - 3, 1, 3, 1, cl, 2); r.rect(3, 0, w - 6, 1, cl, 2);
    for (let x = 5; x < w - 4; x += 4) { r.rect(x, 2, 1, h - 3, c, 1); r.px(x, Math.floor(h / 2), cl, 2); }
    r.rect(0, h - 2, w, 2, c, 1); if (v % 2) { const mx = Math.floor(w / 2); r.rect(mx - 1, 0, 3, h, c, 1); }
    push('railing', r);
  }
  // chandeliers (tiered, with candles) and a chain link piece
  const glow = hex(S.glow);
  for (let v = 0; v < 3; v++) {
    const w = 24 + v * 10, h = 22 + v * 8; const r = new SRaster(w, h, 1.7); const e = new SRaster(w, h, 1.7); const c = mixc(rk, rim, 0.25), cl = mixc(rk, rim, 0.55); const cx = w / 2;
    r.rect(Math.floor(cx) - 1, 0, 2, 5, c, 1);
    const tiers = 2 + v; for (let t = 0; t < tiers; t++) { const ty = 5 + t * Math.floor((h - 10) / tiers); const tw = (w / 2 - 2) * (1 - t * 0.18); r.ellipse(cx, ty + 3, tw, 2.5, c, 1); r.rect(Math.round(cx - tw), ty + 2, Math.round(tw * 2), 1, cl, 2); for (let k = -tw + 2; k <= tw - 2; k += 4) { const fx = Math.round(cx + k); r.rect(fx, ty - 1, 1, 3, [214, 200, 170, 255], 2); r.px(fx, ty - 2, [255, 248, 220, 255], 2); r.px(fx, ty - 3, [255, 214, 120, 255], 2); r.px(fx, ty - 4, [255, 150, 60, 255], 2); e.px(fx, ty - 2, [255, 250, 220]); e.px(fx, ty - 3, [255, 200, 110]); e.px(fx, ty - 4, [255, 130, 40]); e.px(fx - 1, ty - 3, [110, 50, 12]); e.px(fx + 1, ty - 3, [110, 50, 12]); } }   // three-px flames with a faint halo
    r.poly([[cx - 3, h - 6], [cx, h], [cx + 3, h - 6]], c, 1);
    push('chand', r, e);
  }
  { const r = new Raster(3, 8); const c = mixc(rk, rim, 0.3); r.rect(1, 0, 1, 8, c, 1); r.rect(0, 1, 3, 2, c, 1); r.rect(0, 5, 3, 2, c, 1); push('chain', r); }
  // lantern posts: an iron post with a crook arm and a caged warm lantern (doorway lights)
  for (let v = 0; v < 2; v++) {
    const w = 22, h = 52 + v * 10; const r = new SRaster(w, h, 2.2), e = new SRaster(w, h, 2.2); const iron = mixc(rk, rim, 0.3), ironL = mixc(rk, rim, 0.6);
    r.rect(4, 8, 3, h - 8, iron, 1); r.rect(4, 8, 1, h - 10, ironL, 2); r.rect(2, h - 4, 7, 4, iron, 1); r.rect(1, h - 2, 9, 2, iron, 1);
    r.rect(4, 6, 12, 2, iron, 1); r.rect(14, 6, 2, 5, iron, 1);
    r.rect(11, 11, 8, 2, iron, 1); r.rect(11, 22, 8, 2, iron, 1); r.rect(11, 13, 1, 9, iron, 1); r.rect(18, 13, 1, 9, iron, 1); r.rect(13, 9, 4, 2, iron, 1);
    r.rect(12, 13, 6, 9, [...FL.mid, 255], 3); r.rect(14, 14, 2, 6, [...FL.core, 255], 3); r.rect(15, 13, 1, 9, iron, 1);
    e.rect(12, 13, 6, 9, FL.glow); e.rect(14, 15, 2, 5, FL.glow2);
    push('lamp', r.inner, e.inner);
  }
  return pack(items);
}
