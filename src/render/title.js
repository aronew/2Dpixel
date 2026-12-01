// Title screen: painted key art, a hand-built chiselled wordmark, and a clean list menu.
// Everything is drawn at native pixels on the 640x360 canvas: nothing is ever scaled with smoothing.
import { T, TW, PAL, panel, divider, rect as R } from './ui.js';
import { bayer } from '../art/rng.js';

export function titleItems(hasSave, confirm) { return [hasSave ? 'Continue' : null, confirm ? 'Erase save?' : 'New Game', 'Settings', 'Controls'].filter(Boolean); }

// ---- key art (optional; the live town shows through when it is missing)
let ART = null;
export async function loadTitleArt() {
  try { const r = await fetch('/ui/title.png'); if (!r.ok) return; const b = await createImageBitmap(await r.blob()); const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; c.getContext('2d').drawImage(b, 0, 0); ART = c; } catch (e) { ART = null; }
}

// ---- wordmark: 13-row serif capitals, smoothed 4x with Scale2x so diagonals stay crisp at native
// pixel density, then bevelled, graded gold-to-violet, outlined and shadowed.
const GLYPH = {
  V: ['###.....###', '.##.....##.', '.##.....##.', '.##.....##.', '..##...##..', '..##...##..', '..##...##..', '...##.##...', '...##.##...', '...##.##...', '....###....', '....###....', '.....#.....'],
  A: ['.....#.....', '....###....', '....###....', '...##.##...', '...##.##...', '..##...##..', '..##...##..', '..#######..', '.#########.', '.##.....##.', '.##.....##.', '.##.....##.', '###.....###'],
  E: ['#########', '.##....##', '.##.....#', '.##......', '.##...#..', '.######..', '.######..', '.##...#..', '.##......', '.##.....#', '.##....##', '.##...###', '#########'],
  L: ['####.....', '.##......', '.##......', '.##......', '.##......', '.##......', '.##......', '.##......', '.##......', '.##.....#', '.##....##', '.##...###', '#########'],
  O: ['...#####...', '..##...##..', '.##.....##.', '.##.....##.', '##.......##', '##.......##', '##.......##', '##.......##', '##.......##', '.##.....##.', '.##.....##.', '..##...##..', '...#####...'],
  R: ['#######...', '.##...##..', '.##....##.', '.##....##.', '.##....##.', '.##...##..', '.######...', '.##.##....', '.##..##...', '.##..##...', '.##...##..', '.##...##..', '###....###'],
};
function scale2x(src, w, h) {
  const out = new Uint8Array(w * 2 * h * 2), g = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const P = g(x, y), A = g(x, y - 1), B = g(x + 1, y), C = g(x - 1, y), D = g(x, y + 1), o = (y * 2) * (w * 2) + x * 2;
    out[o] = C === A && C !== D && A !== B ? A : P; out[o + 1] = A === B && A !== C && B !== D ? B : P;
    out[o + w * 2] = D === C && D !== B && C !== A ? C : P; out[o + w * 2 + 1] = B === D && B !== A && D !== C ? D : P;
  }
  return out;
}
let LOGO = null;
function buildLogo(word = 'VAELORA') {
  const gap = 2, rows = 13; let w0 = 0; for (const ch of word) w0 += GLYPH[ch][0].length + gap; w0 -= gap;
  let m = new Uint8Array(w0 * rows), x0 = 0, oAt = 0;
  for (const ch of word) { const g = GLYPH[ch]; if (ch === 'O') oAt = x0 + g[0].length / 2; for (let y = 0; y < rows; y++) for (let x = 0; x < g[y].length; x++) if (g[y][x] === '#') m[y * w0 + x0 + x] = 1; x0 += g[0].length + gap; }
  m = scale2x(m, w0, rows); m = scale2x(m, w0 * 2, rows * 2);
  const w = w0 * 4, h = rows * 4, pad = 6, W = w + pad * 2, H = h + pad * 2 + 4;
  const M = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : m[y * w + x]);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d'), id = ctx.createImageData(W, H), d = id.data;
  const put = (x, y, r, g, b, a = 255) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a; };
  // drop shadow, then a 2px dark outline with a faint violet rim outside it
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (M(x, y)) for (let k = 1; k <= 4; k++) put(x + pad + 1, y + pad + k + 1, 6, 3, 9, 200);
  for (let y = -3; y < h + 3; y++) for (let x = -3; x < w + 3; x++) {
    if (M(x, y)) continue; let near = 9;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (M(x + i, y + j)) near = Math.min(near, Math.hypot(i, j));
    if (near <= 2.3) put(x + pad, y + pad, 18, 10, 22); else if (near <= 3.2) put(x + pad, y + pad, 74, 40, 110);
  }
  // graded metal face with dithered band edges, lit from the top-left
  const ramp = [[255, 246, 220], [248, 226, 176], [238, 200, 134], [222, 170, 104], [196, 138, 84], [160, 102, 78], [124, 72, 92]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!M(x, y)) continue;
    const f = (y / (h - 1)) * (ramp.length - 1), fr = f - Math.floor(f), k = Math.min(ramp.length - 1, Math.floor(f) + (fr > 0.62 || (fr > 0.38 && bayer(x, y) < 0.5) ? 1 : 0));
    let [r, g, b] = ramp[k];
    if (!M(x, y - 1) || !M(x - 1, y)) { r = 255; g = 252; b = 236; } else if (!M(x, y + 1) || !M(x + 1, y)) { r = 70; g = 36; b = 62; }
    else if (!M(x, y - 2) || !M(x - 2, y)) { r = Math.min(255, r + 18); g = Math.min(255, g + 16); b = Math.min(255, b + 10); }
    put(x + pad, y + pad, r, g, b);
  }
  ctx.putImageData(id, 0, 0);
  return { c, W, H, gemX: pad + Math.round(oAt * 4), gemY: pad + (h >> 1) };
}
// the prism set in the O: a faceted violet gem with a breathing glow
function gem(ctx, cx, cy, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 1.6);
  for (let r = 16; r >= 6; r -= 2) { ctx.fillStyle = `rgba(170,110,240,${0.035 + pulse * 0.03})`; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); }
  const rows = [[0, 1], [1, 3], [2, 5], [3, 7], [4, 9], [5, 9], [6, 9], [7, 7], [8, 5], [9, 3], [10, 1]];
  for (const [j, wd] of rows) for (let i = 0; i < wd; i++) {
    const x = cx - (wd >> 1) + i, y = cy - 5 + j, left = i < wd / 2 - 0.5, top = j < 5;
    ctx.fillStyle = i === 0 || i === wd - 1 ? '#2a1640' : top ? (left ? '#f2dcff' : '#c79af0') : (left ? '#a56fe0' : '#6a3aa6');
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 2, cy - 3, 1, 2); ctx.fillRect(cx - 1, cy - 4, 1, 1);
  if (pulse > 0.8) { ctx.fillStyle = '#ffffff'; ctx.fillRect(cx + 2, cy - 6, 1, 3); ctx.fillRect(cx + 1, cy - 5, 3, 1); }
}

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

export function drawTitle(ctx, W, H, st, mouse, time) {
  ctx.clearRect(0, 0, W, H); ctx.imageSmoothingEnabled = false;
  if (ART) ctx.drawImage(ART, 0, 0);
  // readable top and bottom: soft dark washes, heavier where the logo and the menu sit
  let g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, ART ? 'rgba(6,3,10,0.3)' : 'rgba(6,3,10,0.62)'); g.addColorStop(0.42, 'rgba(6,3,10,0.0)'); g.addColorStop(0.7, 'rgba(6,3,10,0.1)'); g.addColorStop(1, 'rgba(6,3,10,0.82)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (!ART) { ctx.fillStyle = 'rgba(6,3,10,0.45)'; ctx.fillRect(0, 0, W, H); }
  if (ART) {
    // the painting breathes: the prism pulses and the village lanterns flicker
    const pp = 0.5 + 0.5 * Math.sin(time * 1.3), glow = (x, y, r, col, a) => { const q = ctx.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = q; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    ctx.globalCompositeOperation = 'lighter';
    glow(456, 72, 46 + pp * 10, '150,90,230', 0.16 + pp * 0.14); glow(456, 72, 16, '230,200,255', 0.12 + pp * 0.12);
    glow(358, 297, 20, '255,150,70', 0.14 + 0.08 * Math.sin(time * 9 + 1) * Math.sin(time * 5.3)); glow(497, 293, 20, '255,150,70', 0.14 + 0.08 * Math.sin(time * 8 + 2) * Math.sin(time * 4.1));
    ctx.globalCompositeOperation = 'source-over';
  }
  // drifting embers and prism motes
  for (let i = 0; i < 46; i++) {
    const sp = 6 + hash(i) * 16, life = (time * sp / 60 + hash(i + 9)) % 1, x = Math.round(hash(i + 3) * W + Math.sin(time * 0.7 + i) * 6), y = Math.round(H + 6 - life * (H * 0.9));
    const a = Math.sin(life * Math.PI); if (a < 0.25) continue;
    ctx.fillStyle = i % 3 === 0 ? `rgba(200,150,255,${a * 0.9})` : `rgba(255,${150 + (i % 5) * 14},90,${a * 0.85})`; ctx.fillRect(x, y, 1, 1);
    if (i % 7 === 0) ctx.fillRect(x + 1, y, 1, 1);
  }
  // wordmark eases in over the first second, then sits with a slow sheen
  const L = LOGO || (LOGO = buildLogo()), LCX = ART ? 204 : W / 2, lx = Math.round(LCX - L.W / 2), intro = Math.min(1, time / 0.9), ly = 34 - Math.round((1 - intro) * (1 - intro) * 10);
  ctx.globalAlpha = Math.min(1, Math.floor(intro * 5) / 4);
  ctx.drawImage(L.c, lx, ly);
  const sh = ((time * 0.22) % 1.5) * (L.W + 80) - 40;
  ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.restore();
  for (let i = 0; i < 7; i++) { const sx = Math.round(lx + sh + i - (L.H >> 2)); for (let y = 8; y < L.H - 10; y += 1) { const X = sx + ((L.H - y) >> 2); if (X > lx + 6 && X < lx + L.W - 6 && (i > 1 && i < 5 || bayer(X, y) < 0.5)) R(ctx, 'rgba(255,250,235,0.16)', X, ly + y, 1, 1); } }
  gem(ctx, lx + L.gemX, ly + L.gemY, time);
  // tagline between two flourishes
  const tag = 'Echoes of the Sovereign Prism', tw = TW(tag), ty = ly + L.H + 4;
  T(ctx, tag, LCX, ty, { a: 'c', c: PAL.gold });
  for (const s of [-1, 1]) { const ex = LCX + s * (tw / 2 + 8); for (let i = 0; i < 46; i++) R(ctx, i < 30 ? '#af835e' : i < 40 ? '#6c4e42' : '#43261c', Math.round(ex + s * i), ty + 4, 1, 1); R(ctx, '#d7b2f6', Math.round(ex + s * 2) - 1, ty + 3, 3, 3); R(ctx, '#f3d7a4', Math.round(ex + s * 2), ty + 4, 1, 1); }
  ctx.globalAlpha = 1;
  // menu: a plain list, the selected row lit by a soft bar with gold brackets
  const items = titleItems(st.hasSave, st.confirm > 0), rowH = 19, mx = 34, my = H - 46 - items.length * rowH, mw = 150;
  let hover = -1;
  items.forEach((label, i) => {
    const y = my + i * rowH, hov = mouse.x >= mx - 14 && mouse.x < mx + mw && mouse.y >= y - 4 && mouse.y < y + rowH - 4; if (hov) hover = i;
    const sel = hov || (hover < 0 && st.sel === i), warn = label === 'Erase save?';
    if (sel) {
      const bar = ctx.createLinearGradient(mx - 14, 0, mx + mw, 0); bar.addColorStop(0, warn ? 'rgba(200,70,60,0.55)' : 'rgba(126,72,196,0.6)'); bar.addColorStop(1, 'rgba(126,72,196,0)');
      ctx.fillStyle = bar; ctx.fillRect(mx - 14, y - 4, mw + 14, rowH - 3);
      R(ctx, warn ? '#e8604a' : '#f3d7a4', mx - 14, y - 4, 2, rowH - 3); R(ctx, '#f3d7a4', mx - 8, y + 2, 3, 3); R(ctx, '#fff6dc', mx - 7, y + 3, 1, 1);
      const nudge = Math.round(Math.sin(time * 5) * 1);
      T(ctx, label, mx + 2 + nudge, y, { f: 'b', c: warn ? '#ffb4a6' : '#fff1cf' });
    } else T(ctx, label, mx, y, { f: 'b', c: '#a79db0' });
    if (label === 'Continue' && st.info) T(ctx, st.info, mx + TW('Continue', 'b') + 12, y, { c: sel ? PAL.gold : '#6f6678', sh: false });
    if (warn) T(ctx, 'This cannot be undone. Select again to confirm.', mx + TW(label, 'b') + 12, y, { c: '#e8604a', sh: false });
  });
  if (st.sub === 'controls') {
    const lines = [['WASD', 'Move'], ['Mouse', 'Aim'], ['LMB', 'Anima bolts'], ['RMB / V', 'Melee combo'], ['Space', 'Wing-dash'], ['Q', 'Ember Nova'], ['E', 'Tide Lance (hold aim to sweep)'], ['R', 'Prism Orb'], ['F', 'Draught'], ['I / Tab', 'Inventory'], ['Esc', 'Pause']];
    const cw = 250, ch = 58 + lines.length * 11, cx = W - cw - 28, cy = H - ch - 30;
    panel(ctx, cx, cy, cw, ch, { skull: false });
    T(ctx, 'Controls', cx + cw / 2, cy + 22, { a: 'c', f: 'b', c: PAL.gold }); divider(ctx, cx + cw / 2 - 50, cy + 34, 100);
    lines.forEach(([k, v], i) => { T(ctx, k, cx + 30, cy + 42 + i * 11, { c: PAL.gold }); T(ctx, v, cx + cw - 30, cy + 42 + i * 11, { a: 'r', sh: false }); });
  }
  T(ctx, 'W S or mouse to choose    Enter or click to select', W / 2, H - 13, { a: 'c', c: '#7d7488', sh: false, o: null });
  T(ctx, 'v0.10', W - 8, 6, { a: 'r', c: '#5d5568', sh: false, o: null });
  return hover;
}
