// Landmarks: one large set piece per screen-width of open room, drawn in code as native pixel art.
// A ruined gothic window (pointed arch, rose tracery, two mullions, leaded quarries of coloured glass, broken panes,
// moss on the sill) and a dithered shaft of coloured light falling from it. The albedo sheet holds the stonework
// and glass; the glow sheet holds the lit glass and the shaft, so the window reads as the warm light of the scene.
import { Raster } from './raster.js';
import { hex, mixc } from '../core/util.js';

const h2 = (x, y, s = 0) => { const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (B4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
const sc = (c, k) => c.map((v) => Math.max(0, Math.min(255, Math.round(v * k))));

export function buildWindow(stoneHex, leafHex, leafLHex, glassHex, seed = 1) {
  const W = 300, H = 620; const A = new Raster(W, H), G = new Raster(W, H);
  const cx = 104, top = 8, ww = 150, spring = top + Math.round(ww * 0.866), bot = spring + 170, fr = 11;
  const stone = hex(stoneHex), leaf = hex(leafHex), leafL = hex(leafLHex), glass = glassHex.map(hex);
  const S = [sc(stone, 1.45), sc(stone, 1.15), stone, sc(stone, 0.78), sc(stone, 0.55)];   // lit .. deep
  // pointed (equilateral) arch: inside when below the springing line, or inside both arcs above it
  const inArch = (x, y, half) => { if (y > bot || x < cx - half || x > cx + half) return false; if (y >= spring) return true;
    const r = half * 2; const dl = Math.hypot(x - (cx - half), y - spring), dr = Math.hypot(x - (cx + half), y - spring); return dl <= r && dr <= r && y >= top + (ww / 2 - half) * 1.7; };
  const rose = { x: cx, y: spring - 46, r: 40 }; const SPK = [6, 8, 12][seed % 3];
  const isStone = (x, y) => {
    if (!inArch(x, y, ww / 2)) return false;
    if (!inArch(x, y, ww / 2 - fr)) return true;                                                                       // outer frame
    const dr = Math.hypot(x - rose.x, y - rose.y);
    if (Math.abs(dr - rose.r) < 2.5) return true;                                                                       // rose ring
    if (dr < 7) return true;                                                                                            // hub
    if (dr < rose.r) { const a = Math.atan2(y - rose.y, x - rose.x); const k = ((a / (Math.PI * 2)) * SPK + SPK) % 1; if (Math.min(k, 1 - k) * dr * (6.283 / SPK) < 1.1) return true; if (Math.abs(dr - rose.r * 0.55) < 1.2) return true; }
    if (y > spring + 6) { for (const mx of [cx - 25, cx + 25]) if (Math.abs(x - mx) < 2.5) return true; if ((y - spring - 6) % 46 < 3) return true; }   // mullions, transoms
    if (y > spring - 6 && y <= spring + 6) return true;                                                                 // springing band
    return false;
  };
  // the window sits in a ruined wall: running-bond blocks behind the frame, its top broken into steps, darker than the
  // carved frame so the tracery still leads; moss on the block tops
  { const x0 = Math.max(0, cx - ww / 2 - 34), x1 = Math.min(W - 1, cx + ww / 2 + 34);
    const topAt = (x) => { const col = Math.floor((x - x0) / 12); return spring - 64 + Math.floor(h2(col, 5, seed) * 4) * 9 + Math.abs(x - cx) * 0.16 + (x < cx ? 22 : 0) * h2(col, 8, seed); };
    for (let y = 0; y <= bot + 9; y++) for (let x = x0; x <= x1; x++) {
      const ty = Math.floor(topAt(x) / 8) * 8; if (y < ty || inArch(x, y, ww / 2 - fr)) continue;
      const edgeX = Math.min(x - x0, x1 - x); if (edgeX < 10 && h2(Math.floor(y / 8), Math.floor(x / 6) + 40, seed) > 0.55 + edgeX * 0.05) continue;   // crumbled flanks
      const row = Math.floor((y - ty) / 8), by = (y - ty) % 8, bx = (x + (row & 1) * 6 + Math.floor(h2(row, 3, seed) * 6)) % 12;
      let c = 3; if (by === 7 || bx === 11) c = 4; else if (by === 0 || bx === 0) c = 2; if (y === ty) c = 2;
      if (c === 3 && h2(Math.floor((x + (row & 1) * 6) / 12), row, seed + 2) > 0.86) c = 4;   // a missing or sunken block
      A.px(x, y, sc(S[c], 0.86), 1);
      if (y === ty && h2(x, 7, seed) > 0.4) { A.px(x, y - 1, leaf, 1); if (h2(x, 9, seed) > 0.7) A.px(x, y, leafL, 1); }
    } }
  // stonework, shaded: lit toward the upper left of each member, a dark lower lip, worn speckle
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isStone(x, y)) continue;
    const up = !isStone(x, y - 1), lf = !isStone(x - 1, y), dn = !isStone(x, y + 1), rt = !isStone(x + 1, y);
    let c = up || lf ? 1 : dn || rt ? 3 : 2; if (up && lf) c = 0;
    const n = h2(x, y, seed); if (c === 2 && n > 0.9) c = 3; if (c === 2 && n < 0.05) c = 1;
    if (!inArch(x, y, ww / 2 - fr) && (x + y * 3) % 23 === 0) c = 4;                                                    // block joints on the frame
    A.px(x, y, S[c], 1);
  }
  // sill
  for (let y = bot + 1; y <= bot + 9; y++) for (let x = cx - ww / 2 - 10; x <= cx + ww / 2 + 10; x++) A.px(x, y, S[y === bot + 1 ? 0 : y > bot + 7 ? 4 : y > bot + 5 ? 3 : 2], 1);
  // glass. Thick 2px leads. The centre lancet holds a haloed, robed figure (its robe colour and what it holds vary by window); the side
  // lancets each carry a climbing vine; behind them all, diamond quarries in warm amber and gold framed by a cool jewel border.
  const desat = (c, a = 0.2) => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return c.map((v) => v + (l - v) * a); };
  const GL = glass.map((c) => desat(c, 0.48));   // old glass: muted, not candy
  const LEAD = [24, 20, 19], FACE = [236, 222, 190], HALO = desat(hex('#ffcf5a'), 0.1), BLADE = [214, 226, 236], VINE = desat(hex('#7fae4e'), 0.25), VINEL = desat(hex('#b4d36a'), 0.25);
  const robe = GL[[4, 5, 2][seed % 3] % GL.length], robeD = sc(robe, 0.72), held = seed % 3;   // 0 a sword, 1 a lantern, 2 an open book
  const figTop = spring + 12;
  const figure = (x, y) => {   // returns a colour, LEAD, or null for background
    if (Math.abs(x - cx) > 22.5 || y < spring + 7) return null;
    const hd = Math.hypot(x - cx, y - (figTop + 14));
    if (hd < 5.5) return FACE; if (hd < 7.5) return LEAD; if (hd < 13) return HALO; if (hd < 15) return LEAD;
    const r0 = figTop + 22, r1 = bot - 3; if (y < r0 - 1 || y > r1) return null;
    const t = (y - r0) / (r1 - r0), hw = 6 + t * 15, dx = x - cx;
    if (Math.abs(dx) > hw + 1) return null; if (Math.abs(dx) > hw - 1) return LEAD;
    if (y < r0 + 1) return LEAD;
    const hy0 = r0 + 16;   // hands and the held object at the chest
    if (held === 0 && Math.abs(dx) < 1.5 && y > r0 - 18 && y < r1 - 20) return Math.abs(dx) < 0.6 ? LEAD : BLADE;
    if (held === 0 && Math.abs(dx) < 6 && Math.abs(y - (hy0 - 6)) < 1.2) return LEAD;   // crossguard
    if (held === 1 && Math.abs(dx) < 5 && y > hy0 + 2 && y < hy0 + 12) return Math.abs(dx) > 3.5 || y < hy0 + 3.5 || y > hy0 + 10.5 ? LEAD : HALO;
    if (held === 2 && Math.abs(dx) < 9 && y > hy0 + 2 && y < hy0 + 9) return Math.abs(dx) < 0.8 || Math.abs(dx) > 7.8 || y < hy0 + 3 || y > hy0 + 8 ? LEAD : FACE;
    if (Math.abs(dx) < 6 && Math.abs(y - hy0) < 3) return Math.abs(y - hy0) > 2 ? LEAD : FACE;
    for (const f of [-0.5, 0.5]) if (t > 0.25 && Math.abs(dx - f * hw * 0.9 * t) < 0.8) return LEAD;   // robe folds
    return dx < -hw * 0.3 ? robe : dx > hw * 0.45 ? robeD : sc(robe, 0.86 + ((y >> 3) & 1) * 0.08);
  };
  const vine = (x, y) => {   // a climbing vine up each side lancet
    for (const lc of [cx - 45, cx + 45]) {
      if (Math.abs(x - lc) > 19 || y < spring + 8 || y > bot - 3) continue;
      const sx = lc + Math.sin(y * 0.07 + lc) * 7; const d = Math.abs(x - sx);
      if (d < 1.2) return VINE; if (d < 2.4) return LEAD;
      const k = Math.floor((y - spring) / 20), side = k % 2 ? 1 : -1, ly = spring + k * 20 + 10, lx = lc + Math.sin(ly * 0.07 + lc) * 7 + side * 7;
      const e = Math.hypot((x - lx) / 6, (y - ly) / 3.2); if (e < 0.75) return (x - lx) * side < 0 ? VINEL : VINE; if (e < 1) return LEAD;
    }
    return null;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inArch(x, y, ww / 2 - fr) || isStone(x, y)) continue;
    const rr = Math.hypot(x - rose.x, y - rose.y), inRose = rr < rose.r; const seg = Math.floor(Math.atan2(y - rose.y, x - rose.x) / (Math.PI * 2 / SPK) + SPK);
    let c = figure(x, y) || vine(x, y), glowK = 0.75;
    if (!c) {
      const u = x + y, v = x - y; if (((u % 13) + 13) % 13 < 2 || ((v % 13) + 13) % 13 < 2) { A.px(x, y, LEAD, 1); continue; }
      const cu = Math.floor(u / 13), cv = Math.floor(v / 13);
      if (!inRose && h2(cu, cv, seed + 3) > 0.83) { A.px(x, y, [18, 16, 15], 1); continue; }   // a broken pane: the dark behind
      let edgeD = 99; for (let k = 1; k <= 6; k++) if (isStone(x - k, y) || isStone(x + k, y) || isStone(x, y - k) || isStone(x, y + k)) { edgeD = k; break; }
      const border = !inRose && edgeD <= 5, hp = h2(cv, cu, seed + 7);
      const gi = inRose ? (rr < rose.r * 0.55 ? (seg % 2 ? 4 : 5) : seg % 2 ? 0 : 1) : border ? (((cu + cv) & 1) ? 4 : 5) : hp < 0.5 ? 0 : hp < 0.9 ? 1 : 3;
      c = sc(GL[gi % GL.length], 0.82 + h2(cu, cv, seed + 9) * 0.26); glowK = border || gi >= 4 ? 0.5 : 0.75;
    }
    if (c === LEAD) { A.px(x, y, LEAD, 1); continue; }
    const grime = (y > bot - 40 ? 0.16 * (y - bot + 40) / 40 : 0) + (h2(x >> 2, y >> 2, seed + 11) > 0.8 ? 0.14 : 0);   // soot gathered low and in patches
    const kk = 1 - grime + (((x + y) & 7) === 0 ? 0.08 : 0);
    if (c === FACE || c === HALO || c === BLADE) glowK = 0.85;
    A.px(x, y, sc(c, kk * 0.62), 1); G.px(x, y, sc(c, kk * glowK), 1);
  }
  // moss on the sill and frame shoulders, dripping
  for (let x = cx - ww / 2 - 8; x <= cx + ww / 2 + 8; x++) {
    if (h2(x, 1, seed) < 0.32) continue; const L = 1 + Math.floor(h2(x, 2, seed) ** 2 * 9);
    for (let j = -1; j < L; j++) A.px(x, bot + 1 + j, j < 1 ? leafL : leaf, 1);
  }
  for (let y = top + 30; y < spring + 40; y++) for (const side of [-1, 1]) { const x0 = cx + side * (ww / 2 - 2); if (h2(y, side, seed) > 0.7 && inArch(x0, y, ww / 2)) for (let k = 0; k < 3; k++) A.px(x0 + side * k - side, y + k, k ? leaf : leafL, 1); }
  // the shaft: light falling down and to the right from the glass, three bands (one per light), dithered falloff
  const dir = [0.34, 1]; const L = H - bot - 4;
  for (let y = spring; y < H; y++) for (let x = 0; x < W; x++) {
    const t = (y - spring) / (L + bot - spring); if (t <= 0) continue;
    const xs = x - (y - spring) * dir[0]; const half = ww / 2 - fr + 6 + t * 18; if (Math.abs(xs - cx) > half) continue;
    if (y < bot + 2 && inArch(x, y, ww / 2)) continue;
    const band = 0.8 + 0.2 * Math.cos(((xs - cx) / 25) * Math.PI);   // a little brighter under each light
    const edge = 1 - Math.abs(xs - cx) / half;
    const k = Math.pow(1 - t, 1.6) * band * Math.pow(Math.min(1, edge * 1.4), 1.6) * 0.42;   // the shaft fades out over its outer third: no hard sides
    const lane = glass[1].map((v, i) => v * 0.6 + 255 * [1, 0.86, 0.6][i] * 0.4);   // one warm wash of coloured light, not stripes per lancet
    const kb = k > 0.22 ? 0.5 : k > 0.15 ? 0.41 : k > 0.09 ? 0.31 : k > 0.045 ? 0.21 : k > 0.02 ? 0.12 : 0;   // five soft steps
    if (kb > 0) G.px(x, y, sc(lane, kb), 1);
  }
  return { A, G, W, H, ax: cx, ay: top, glassBot: bot, cx };
}

// A colossal weeping statue: a hooded, praying figure gripping a downturned sword, carved in stepped stone lit from the upper left,
// cracked, a notch broken from its cowl, moss on every upward face. Two thin glowing tears run from the shadowed face down the robe.
// Drawn tall enough that its base sinks behind the ground: it rises out of the room rather than hanging in it.
export function buildStatue(stoneHex, leafHex, leafLHex, tearHex, seed = 1) {
  const W = 280, H = 560; const A = new Raster(W, H), G = new Raster(W, H);
  const cx = 140, stone = hex(stoneHex), leaf = hex(leafHex), leafL = hex(leafLHex), tear = hex(tearHex);
  const S = [sc(stone, 1.62), sc(stone, 1.22), sc(stone, 0.92), sc(stone, 0.66), sc(stone, 0.44), sc(stone, 0.26)];
  const hoodTop = 22, hoodCy = 132, faceX = cx + 6, faceY = 132, base = 500;
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const robeHW = (y) => 60 + 44 * smooth(168, 250, y) + Math.max(0, y - 250) * 0.07;
  const notch = (x, y) => { const d = Math.hypot(x - (cx + 34), y - 58); return d < 20 + (h2(Math.floor(x / 3), Math.floor(y / 3), seed) - 0.5) * 7; };
  const hoodHW = (y) => { const t = (y - hoodTop) / 120; return y < hoodTop + 120 ? 60 * Math.pow(Math.sin(Math.min(1, t) * Math.PI / 2), 0.75) : 60 + (y - hoodTop - 120) * 0.42; };
  const hemY = (x) => 200 + 40 * Math.min(1, ((x - cx) / 80) ** 2) + Math.sin((x - cx) * 0.21) * 2.5;   // the capelet's hem: draped low over the shoulders, scalloped
  const inHood = (x, y) => y >= hoodTop && y <= hemY(x) && Math.abs(x - cx) < hoodHW(y);
  const inRobe = (x, y) => y >= 168 && y <= base && Math.abs(x - cx) < robeHW(y) - (y < 200 ? 30 * (1 - smooth(168, 200, y)) * (Math.abs(x - cx) > 40 ? 1 : 0) : 0);
  const inPlinth = (x, y) => y > base - 6 && y < H && Math.abs(x - cx) < (y < base + 8 ? 124 : 116);
  const inRaw = (x, y) => (inHood(x, y) || inRobe(x, y) || inPlinth(x, y)) && !notch(x, y);
  const chip = (x, y) => h2(Math.floor(x / 5), Math.floor(y / 4), seed + 11) > 0.8 && (!inRaw(x - 5, y) || !inRaw(x + 5, y) || !inRaw(x, y - 5));   // chipped edges along the silhouette
  const inside = (x, y) => inRaw(x, y) && !chip(x, y);
  const inFace = (x, y) => ((x - faceX) / 27) ** 2 + ((y - faceY) / 34) ** 2 < 1 && y > faceY - 30;
  const hands = (x, y) => { const t = (y - 236) / 58; if (t < 0 || t > 1) return false; return Math.abs(x - cx - 2) < 6 + 14 * Math.sin(t * Math.PI * 0.85); };
  const sword = (x, y) => (Math.abs(x - cx - 2) < 5 && y > 296 && y < base - 8) || (Math.abs(x - cx - 2) < 26 && y > 292 && y < 300) || Math.hypot(x - cx - 2, y - 228) < 7;
  const folds = []; for (let i = 0; i < 6; i++) folds.push(cx - 80 + i * 32 + (h2(i, 1, seed) - 0.5) * 8);
  const cracks = []; for (let i = 0; i < 5; i++) { let x = cx + (h2(i, 3, seed) - 0.5) * 150, y = 60 + h2(i, 4, seed) * 400; const pts = []; for (let k = 0; k < 22; k++) { pts.push([Math.round(x), Math.round(y)]); x += (h2(i, k, seed + 1) - 0.5) * 4; y += 1 + h2(i, k, seed + 2) * 2.2; } cracks.push(pts); }
  const crackAt = new Set(); for (const c of cracks) for (const [x, y] of c) crackAt.add(x + ',' + y);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inside(x, y)) continue;
    let c;
    if (inPlinth(x, y)) {   // plinth: a moulded cornice, then dressed blocks
      const r = y - base; c = r < 2 ? 0 : r < 5 ? 1 : r < 8 ? 3 : r < 10 ? 4 : 2; if (r >= 10 && ((r - 10) % 18 < 1 || (x + Math.floor((r - 10) / 18) * 17) % 34 < 1)) c = 4; if (r >= 10 && x - cx < -100) c = 1;
    } else if (inFace(x, y) && inHood(x, y)) {   // the cowl's opening: deep shadow, a pale chin catching a little light
      const mask = ((x - faceX) / 17) ** 2 + ((y - faceY - 6) / 22) ** 2 < 1; c = mask ? ((x - faceX) < -5 ? 0 : (x - faceX) < 5 ? 1 : 2) : 5;   // a pale, lit face set deep in the cowl
      if (mask && Math.abs(y - (faceY - 2) + Math.abs(x - faceX) * 0.12) < 1.6 && (Math.abs(x - (faceX - 8)) < 5 || Math.abs(x - (faceX + 9)) < 4.5)) c = 5;   // downcast eyes, closed
      if (mask && Math.abs(y - (faceY - 6) + Math.abs(x - faceX) * 0.1) < 1 && (Math.abs(x - (faceX - 8)) < 5.5 || Math.abs(x - (faceX + 9)) < 5)) c = 3;   // the brow's shadow
      if (mask && x - faceX >= 0 && x - faceX < 2 && y > faceY - 1 && y < faceY + 9) c = x - faceX < 1 ? 0 : 3;   // the nose: a lit ridge, a shadowed side
      if (mask && Math.abs(y - (faceY + 15)) < 1 && Math.abs(x - faceX - 1) < 5) c = 4;   // a closed mouth
      if (mask && y > faceY + 22 && (x - faceX) > -2) c = Math.max(c, 3);   // the chin turns into shadow
      const rimD = 1 - (((x - faceX) / 27) ** 2 + ((y - faceY) / 34) ** 2); if (rimD < 0.12 && x < faceX && y < faceY) c = 1;   // the lit inner edge of the cowl
    } else if (hands(x, y) && !sword(x, y)) {
      const nx = (x - cx - 2) / 18; c = nx < -0.3 ? 0 : nx < 0.25 ? 1 : 3; if (Math.abs(x - cx - 2) < 0.8) c = 4; if (!hands(x, y - 2)) c = 0;
    } else if (sword(x, y)) {
      const dx = x - cx - 2; c = y > 296 && y < 300 ? (y < 298 ? 0 : 3) : Math.abs(dx) < 1 ? 3 : dx < 0 ? 0 : 2; if (Math.hypot(dx, y - 228) < 7) c = Math.hypot(dx + 2, y - 226) < 3 ? 0 : 2;
    } else if (inHood(x, y)) {   // cowl and capelet: a rounded mass lit from the upper left, a lit lip and a dark underside at the hem
      const nx = (x - cx) / hoodHW(Math.min(y, 200)), ny = (y - hoodCy) / 100; const l = -0.85 * nx - 0.5 * ny + (h2(x >> 3, y >> 3, seed) - 0.5) * 0.06;
      c = l > 0.55 ? 0 : l > 0.2 ? 1 : l > -0.15 ? 2 : l > -0.5 ? 3 : 4;
      const hd = hemY(x) - y; if (hd < 2) c = 4; else if (hd < 4) c = Math.min(c, 1);
      for (let i = 0; i < 5; i++) { const fx = cx - 54 + i * 27 + Math.sin(y * 0.05 + i) * 2; if (y > 150 && Math.abs(x - fx) < 1 && hd > 4) c = Math.max(c, 3); }   // creases in the capelet
    } else {   // robe: a cylinder lit from the left, darkening toward the ground, cut by deep tapering folds with a lit lip
      const hw = robeHW(y); const nx = (x - cx) / hw; const l = -0.95 * nx + 0.15 - Math.max(0, y - 330) / 380 + (h2(x >> 3, y >> 3, seed) - 0.5) * 0.05;   // clean bands, no stipple
      c = l > 0.6 ? 0 : l > 0.25 ? 1 : l > -0.1 ? 2 : l > -0.5 ? 3 : 4;
      if (y - hemY(x) < 5) c = 5;   // the capelet's cast shadow on the robe
      else for (let i = 0; i < folds.length; i++) {   // sculpted folds: an S-curve sweep, a lit lip, a deep groove, a shadow that eases off across the next panel
        const f = folds[i]; const y0 = hemY(f) + h2(i, 2, seed) * 40; if (y < y0) continue; const ty = y - y0;
        const fx = f + Math.sin(ty * 0.016 + i * 1.7) * (5 + h2(i, 6, seed) * 5) + (y - 214) * (f - cx) * 0.0016; const w = Math.min(4, 2 + ty * 0.012); const d = x - fx;
        if (d >= 0 && d < w) c = Math.max(c, 4); else if (d >= -2.2 && d < 0) c = Math.min(c, ty > 30 ? 0 : 1); else if (d >= w && d < w + 5) c = Math.max(c, d < w + 2.5 ? 3 : Math.min(3, c + 1)); }
    }
    if (crackAt.has(x + ',' + y)) c = 5; else if (crackAt.has((x + 1) + ',' + y)) c = Math.min(c, 1);
    if (notch(x + 2, y + 2) || notch(x + 1, y + 1)) c = Math.min(c, 0) === 0 ? 0 : 1;   // the broken face catches light
    if (!inside(x + 1, y) || !inside(x, y + 1)) c = Math.max(c, 4);   // shadowed lower and right silhouette edges
    A.px(x, y, S[c], 1);
  }
  // moss on every upward face, hanging in strands
  for (let x = 0; x < W; x++) for (let y = 1; y < H - 1; y++) {
    if (!inside(x, y) || inside(x, y - 1) || inFace(x, y)) continue;
    if (h2(x, y, seed + 5) < 0.25) continue; const L = 2 + Math.floor(h2(x, 7, seed) ** 2 * 12);
    for (let j = -1; j < L; j++) if (inside(x, y + j) || j < 1) A.px(x, y + j, j < 1 ? leafL : sc(leaf, j > L * 0.6 ? 0.75 : 1), 1);
  }
  // the tears: two thin glowing streams from the shadowed eyes, down the chest and the robe
  for (const ex of [faceX - 8, faceX + 9]) { let x = ex; for (let y = faceY; y < 420; y++) { x += (h2(ex, y >> 3, seed + 9) - 0.5) * 0.5; const k = Math.max(0.25, 1 - (y - faceY) / 330); if (hands(Math.round(x), y) || sword(Math.round(x), y)) continue;
    for (const dx of [-1, 0, 1]) { const o = dx === 0 ? 1 : 0.7; A.px(Math.round(x) + dx, y, sc(tear, (0.7 + k * 0.4) * o), 1); G.px(Math.round(x) + dx, y, sc(tear, (0.4 + k * 0.6) * o), 1); } if ((y & 15) === 0) G.px(Math.round(x) + 1, y, sc(tear, 0.5 * k), 1); } }
  for (let y = base - 6; y < base + 4; y++) for (let x = faceX - 34; x <= faceX + 34; x++) { const e = ((x - faceX) / 34) ** 2 + ((y - base + 1) / 5) ** 2; if (e < 1 && inside(x, y)) { A.px(x, y, sc(tear, 0.5 + (1 - e) * 0.5), 1); G.px(x, y, sc(tear, 0.25 + (1 - e) * 0.6), 1); } }   // the tears gather in a glowing pool on the plinth
  return { A, G, W, H, ax: cx, ay: 0 };
}
