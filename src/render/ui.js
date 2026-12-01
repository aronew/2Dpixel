// Vaelora UI kit: crisp pixel text (Silkscreen, thresholded), PixelLab-painted ornate frames
// (nine-slice window, three-slice bar, orb ring, slot), animated liquid orbs, buttons and plates.
import '@fontsource/silkscreen/400.css';
import '@fontsource/silkscreen/700.css';

const A = {}; // loaded UI images as canvases
export const PAL = {
  ink: '#0b080d', iron0: '#1e1d21', iron1: '#2b2a31', iron2: '#4e4c56', iron3: '#78767f', iron4: '#9fa2aa',
  bronze0: '#43261c', bronze1: '#6c4e42', bronze2: '#af835e', bronze3: '#d9ad7c', bronze4: '#f3d7a4',
  panel: '#160e1b', panel2: '#1e1424', text: '#efe6da', dim: '#9c94a3', gold: '#f3d7a4', violet: '#d7b2f6', red: '#e8604a', green: '#8fe07f',
};

const toCanvas = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); return c; };
async function loadPng(url) { const r = await fetch(url); const b = await createImageBitmap(await r.blob()); return toCanvas(b); }

export async function loadUI() {
  const [orb, bar, slot, win] = await Promise.all(['/ui/orb.png', '/ui/bar.png', '/ui/slot.png', '/ui/window.png'].map(loadPng));
  Object.assign(A, { orb, bar, slot, win });
  await Promise.all(['8px Silkscreen', '700 8px Silkscreen', '16px Silkscreen', '700 16px Silkscreen'].map((f) => document.fonts.load(f)));
}
export const uiReady = () => !!A.win;

// ---------------------------------------------------------------- text
const FONTS = { s: '8px Silkscreen', b: '700 8px Silkscreen', t: '16px Silkscreen', T: '700 16px Silkscreen' };
const tcache = new Map();
function glyphs(str, f, col, out, shadow) {
  const key = f + '|' + col + '|' + out + '|' + shadow + '|' + str;
  let c = tcache.get(key); if (c) return c;
  const font = FONTS[f] || FONTS.s, big = f === 't' || f === 'T';
  const m = document.createElement('canvas').getContext('2d'); m.font = font;
  const w = Math.ceil(m.measureText(str).width) + 4, h = big ? 20 : 11;
  const o = document.createElement('canvas'); o.width = w; o.height = h; const g = o.getContext('2d');
  g.font = font; g.textBaseline = 'top'; g.fillStyle = '#fff'; g.fillText(str, 2, big ? 2 : 1);
  const d = g.getImageData(0, 0, w, h), a = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = d.data[i * 4 + 3] > 110 ? 1 : 0;
  // compose: shadow (down-right), outline ring, then fill (+1px top highlight for big text)
  const R = parseInt(col.slice(1, 3), 16), G = parseInt(col.slice(3, 5), 16), B = parseInt(col.slice(5, 7), 16);
  const hiR = Math.min(255, R + 40), hiG = Math.min(255, G + 40), hiB = Math.min(255, B + 40);
  const loR = R * 0.72, loG = G * 0.72, loB = B * 0.72;
  const od = d.data; od.fill(0);
  const put = (x, y, r, gg, b) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; od[i] = r; od[i + 1] = gg; od[i + 2] = b; od[i + 3] = 255; };
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[y * w + x];
  const oc = out ? [parseInt(out.slice(1, 3), 16), parseInt(out.slice(3, 5), 16), parseInt(out.slice(5, 7), 16)] : null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (on(x, y)) continue;
    if (shadow && on(x - 1, y - 1) && !on(x, y)) put(x, y, 6, 4, 8);
    if (oc && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) put(x, y, oc[0], oc[1], oc[2]);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) {
    const top = !on(x, y - 1), bot = !on(x, y + 1);
    if (big && top) put(x, y, hiR, hiG, hiB); else if (big && bot) put(x, y, loR, loG, loB); else put(x, y, R, G, B);
  }
  g.putImageData(d, 0, 0);
  c = { cv: o, w: w - 4, big };
  if (tcache.size > 900) tcache.clear();
  tcache.set(key, c);
  return c;
}
/** Draw text. o: { f: 's'|'b'|'t'|'T', c: color, o: outline|null, a: 'l'|'c'|'r', sh: shadow } -> width */
export function T(ctx, str, x, y, o = {}) {
  str = String(str);
  const f = o.f || 's', g = glyphs(f === 's' || f === 'b' ? str.toUpperCase() : str, f, o.c || PAL.text, o.o === undefined ? PAL.ink : o.o, o.sh !== false);
  const ax = o.a === 'c' ? Math.round(x - g.w / 2) : o.a === 'r' ? Math.round(x - g.w) : Math.round(x);
  ctx.drawImage(g.cv, ax - 2, Math.round(y) - (g.big ? 2 : 1));
  return g.w;
}
export const TW = (str, f = 's') => glyphs(f === 's' || f === 'b' ? String(str).toUpperCase() : String(str), f, '#ffffff', PAL.ink, true).w;
/** word-wrap into lines no wider than w */
export function wrap(str, w, f = 's') {
  const words = String(str).split(' '), lines = []; let ln = '';
  for (const wd of words) { const t = ln ? ln + ' ' + wd : wd; if (TW(t, f) > w && ln) { lines.push(ln); ln = wd; } else ln = t; }
  if (ln) lines.push(ln); return lines;
}

// ---------------------------------------------------------------- primitives
const R = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
export const rect = R;

/** Small bevelled iron plate with bronze inlay — for tooltips, chips, plates, buttons. */
export function plate(ctx, x, y, w, h, o = {}) {
  x = Math.round(x); y = Math.round(y);
  R(ctx, PAL.ink, x - 1, y - 1, w + 2, h + 2);
  R(ctx, PAL.iron2, x, y, w, h);
  R(ctx, PAL.iron4, x + 1, y, w - 2, 1); R(ctx, PAL.iron3, x, y + 1, 1, h - 2);
  R(ctx, PAL.iron1, x + 1, y + h - 1, w - 2, 1); R(ctx, PAL.iron1, x + w - 1, y + 1, 1, h - 2);
  R(ctx, PAL.ink, x + 2, y + 2, w - 4, h - 4);
  R(ctx, o.hot ? PAL.bronze3 : PAL.bronze2, x + 2, y + 2, w - 4, 1); R(ctx, PAL.bronze1, x + 2, y + h - 3, w - 4, 1);
  R(ctx, o.hot ? PAL.bronze2 : PAL.bronze1, x + 2, y + 3, 1, h - 6); R(ctx, PAL.bronze0, x + w - 3, y + 3, 1, h - 6);
  // interior with a soft vertical gradient
  const ih = h - 6;
  for (let j = 0; j < ih; j++) { const t = j / Math.max(1, ih - 1); R(ctx, o.fill || `rgb(${30 - 12 * t | 0},${21 - 9 * t | 0},${38 - 14 * t | 0})`, x + 3, y + 3 + j, w - 6, 1); }
  if (o.alpha !== undefined) { /* reserved */ }
  // rivets in the corners
  if (w > 24 && h > 14 && o.rivets !== false) for (const [rx, ry] of [[x + 1, y + 1], [x + w - 2, y + 1], [x + 1, y + h - 2], [x + w - 2, y + h - 2]]) { R(ctx, PAL.iron4, rx, ry, 1, 1); }
}

/** Ornate PixelLab window, nine-sliced to any size >= 128x96. */
export function panel(ctx, x, y, w, h, o = {}) {
  const S = A.win; if (!S) return plate(ctx, x, y, w, h);
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  const SW = S.width, SH = S.height, C = 64, segX = [64, 120], segY = [70, 110];
  const tile = (sx, sy, sw, sh, dx, dy, dw, dh) => { // tile a source strip over a destination span
    if (dw <= 0 || dh <= 0) return;
    if (sw >= dw && sh >= dh) { ctx.drawImage(S, sx, sy, dw, dh, dx, dy, dw, dh); return; }
    for (let yy = 0; yy < dh; yy += sh) for (let xx = 0; xx < dw; xx += sw) { const cw = Math.min(sw, dw - xx), ch = Math.min(sh, dh - yy); ctx.drawImage(S, sx, sy, cw, ch, dx + xx, dy + yy, cw, ch); }
  };
  R(ctx, 'rgb(22,14,27)', x + 24, y + 32, w - 48, h - 60);
  // edges
  tile(segX[0], 0, segX[1] - segX[0], C, x + C, y, w - 2 * C, C);                 // top
  tile(segX[0], SH - C, segX[1] - segX[0], C, x + C, y + h - C, w - 2 * C, C);      // bottom
  tile(0, segY[0], C, segY[1] - segY[0], x, y + C, C, h - 2 * C);                  // left
  tile(SW - C, segY[0], C, segY[1] - segY[0], x + w - C, y + C, C, h - 2 * C);     // right
  // corners
  ctx.drawImage(S, 0, 0, C, C, x, y, C, C); ctx.drawImage(S, SW - C, 0, C, C, x + w - C, y, C, C);
  ctx.drawImage(S, 0, SH - C, C, C, x, y + h - C, C, C); ctx.drawImage(S, SW - C, SH - C, C, C, x + w - C, y + h - C, C, C);
  // repaint the interior last (corner/edge tiles carry the source's own interior shading)
  const ih = h - 71;
  for (let j = 0; j < ih; j++) { const t = j / Math.max(1, ih); R(ctx, `rgb(${24 - 7 * t | 0},${15 - 5 * t | 0},${29 - 8 * t | 0})`, x + 28, y + 42 + j, w - 56, 1); }
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 28, y + 42, w - 56, 2);
  // horned skull crest
  if (o.skull !== false && w >= 150) ctx.drawImage(S, 122, 0, 64, 40, Math.round(x + w / 2 - 32), y, 64, 40);
  return { ix: x + 30, iy: y + 42, iw: w - 60, ih: h - 70 };
}

/** Three-slice ornate bar frame; returns the trough rect. */
export function barFrame(ctx, x, y, w) {
  const S = A.bar; x = Math.round(x); y = Math.round(y); w = Math.max(80, Math.round(w));
  const L = 26, Rr = 26, mid = [60, 100];
  ctx.drawImage(S, 0, 0, L, 32, x, y, L, 32);
  for (let xx = L; xx < w - Rr; xx += mid[1] - mid[0]) { const cw = Math.min(mid[1] - mid[0], w - Rr - xx); ctx.drawImage(S, mid[0], 0, cw, 32, x + xx, y, cw, 32); }
  ctx.drawImage(S, 176 - Rr, 0, Rr, 32, x + w - Rr, y, Rr, 32);
  return { x: x + 20, y: y + 12, w: w - 45, h: 7 };
}

/** Liquid fill inside a bar trough with sheen, ghost chunk and segment ticks. */
export function barFill(ctx, tr, t, ramp, ghost, time = 0, label) {
  t = Math.max(0, Math.min(1, t)); const fw = Math.round(tr.w * t);
  R(ctx, '#07050a', tr.x, tr.y, tr.w, tr.h);
  if (ghost > t) R(ctx, '#f0e2c8', tr.x + fw, tr.y, Math.round(tr.w * (Math.min(1, ghost) - t)), tr.h);
  const rows = [4, 3, 3, 2, 2, 1, 0];
  for (let j = 0; j < tr.h; j++) R(ctx, ramp[rows[j] ?? 2], tr.x, tr.y + j, fw, 1);
  // moving sheen
  if (fw > 4) { const sx = tr.x + ((time * 60) % (tr.w + 40)) - 20; for (let i = 0; i < 6; i++) { const X = Math.round(sx + i); if (X > tr.x && X < tr.x + fw) R(ctx, 'rgba(255,255,255,0.22)', X, tr.y + 1, 1, tr.h - 2); } }
  if (fw > 1) R(ctx, ramp[5] || ramp[4], tr.x + fw - 1, tr.y, 1, tr.h);
  for (let sx = 22; sx < fw; sx += 22) R(ctx, 'rgba(7,5,10,0.4)', tr.x + sx, tr.y + 1, 1, tr.h - 2);
  if (label) T(ctx, label, tr.x + tr.w / 2, tr.y + 1, { a: 'c', c: PAL.text });
}

/** Animated liquid orb inside the PixelLab horned ring. (x,y) = top-left of the 64x64 ring. */
export function orb(ctx, x, y, t, ramp, time = 0, o = {}) {
  x = Math.round(x); y = Math.round(y);
  const cx = x + 32, cy = y + 30, r = 15;
  t = Math.max(0, Math.min(1, t));
  const level = cy + r - 2 * r * t;
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const d = Math.hypot(i + 0.5, j + 0.5) / r; if (d > 1) continue;
    const X = cx + i, Y = cy + j;
    const wave = Math.sin((i + time * 7) * 0.45) * 1.1 + Math.sin((i - time * 4) * 0.8) * 0.5;
    let c;
    if (Y < level + wave) { // empty glass
      c = d > 0.85 ? '#120c16' : '#0b080e';
      if (o.low && Math.floor(time * 4) % 2) c = '#1a0a0e';
    } else {
      const surf = Y < level + wave + 1.5;
      const lit = -(i * 0.5 + j * 0.85) / r;
      let k = 2 + (lit > 0.2 ? 1 : 0) + (lit > 0.6 ? 1 : 0) - (d > 0.78 ? 1 : 0) - (d > 0.92 ? 1 : 0);
      if (surf) k = 4;
      c = ramp[Math.max(0, Math.min(ramp.length - 1, k))];
      // rising bubbles
      const bx = Math.floor((time * 0.7 + (i + 20) * 0.13) * 10) % 9;
      if (bx === 0 && ((Y + Math.floor(time * 18)) % 7 === 0) && d < 0.8) c = ramp[5] || ramp[4];
    }
    R(ctx, c, X, Y, 1, 1);
  }
  // glass sheen arc (top-left) and a little catch-light
  for (let a = 3.6; a < 4.7; a += 0.05) { const X = Math.round(cx + Math.cos(a) * (r - 3)), Y = Math.round(cy + Math.sin(a) * (r - 3)); R(ctx, 'rgba(255,255,255,0.35)', X, Y, 1, 1); }
  R(ctx, 'rgba(255,255,255,0.7)', cx - 7, cy - 9, 2, 1); R(ctx, 'rgba(255,255,255,0.5)', cx - 8, cy - 8, 1, 1);
  if (o.mirror) { ctx.save(); ctx.translate(x + 64, y); ctx.scale(-1, 1); ctx.drawImage(A.orb, 0, 0); ctx.restore(); }
  else ctx.drawImage(A.orb, x, y);
  if (o.label) T(ctx, o.label, cx, cy - 3, { a: 'c', f: 'b', c: PAL.text });
}

/** Ornate skill/item slot (32x32 frame, 16x16 window). */
export function slot(ctx, x, y, o = {}) {
  x = Math.round(x); y = Math.round(y);
  R(ctx, '#0d0a10', x + 7, y + 6, 18, 18);
  for (let j = 0; j < 16; j++) R(ctx, `rgb(${34 - j | 0},${26 - j | 0},${44 - j | 0})`, x + 8, y + 7 + j, 16, 1);
  if (o.icon) { ctx.save(); ctx.beginPath(); ctx.rect(x + 8, y + 7, 16, 16); ctx.clip(); o.icon(ctx, x + 8, y + 7, 16); ctx.restore(); }
  if (o.cd > 0) { // radial sweep
    const c0 = x + 16, c1 = y + 15, ang = o.cd * Math.PI * 2;
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
      let a = Math.atan2(i - 7.5, -(j - 7.5)); if (a < 0) a += Math.PI * 2;
      if (a < ang) R(ctx, 'rgba(8,5,12,0.75)', x + 8 + i, y + 7 + j, 1, 1);
    }
    if (o.cdText) T(ctx, o.cdText, c0, c1 - 3, { a: 'c', f: 'b' });
  }
  if (o.ready) { ctx.fillStyle = `rgba(255,240,200,${o.ready})`; ctx.fillRect(x + 8, y + 7, 16, 16); }
  ctx.drawImage(A.slot, x, y);
  if (o.hot) { R(ctx, PAL.bronze4, x + 3, y + 2, 26, 1); R(ctx, PAL.bronze4, x + 3, y + 29, 26, 1); }
  if (o.count != null) T(ctx, o.count, x + 26, y + 18, { a: 'r', f: 'b', c: PAL.text });
  if (o.key) { const w = TW(o.key) + 6; plate(ctx, x + 16 - w / 2, y + 27, w, 10, { rivets: false }); T(ctx, o.key, x + 16, y + 29, { a: 'c', c: PAL.gold, o: null, sh: false }); }
}

/** Menu button: bronze-framed plate with hover glow. */
export function button(ctx, x, y, w, h, label, o = {}) {
  plate(ctx, x, y, w, h, { hot: o.hover, fill: o.hover ? '#3a2448' : undefined });
  if (o.hover) { R(ctx, 'rgba(215,178,246,0.10)', x + 3, y + 3, w - 6, h - 6); R(ctx, PAL.bronze4, x - 5, y + h / 2 - 1, 3, 3); R(ctx, PAL.bronze4, x + w + 2, y + h / 2 - 1, 3, 3); }
  T(ctx, label, x + w / 2, y + Math.round(h / 2) - 3, { a: 'c', f: 'b', c: o.disabled ? '#6a6074' : o.hover ? PAL.gold : PAL.text });
}

/** Thin bronze divider with a centre jewel. */
export function divider(ctx, x, y, w, col = PAL.violet) {
  R(ctx, PAL.bronze1, x, y, w, 1); R(ctx, PAL.bronze2, x + 6, y, w - 12, 1);
  R(ctx, PAL.ink, x + w / 2 - 3, y - 2, 6, 5); R(ctx, col, x + w / 2 - 2, y - 1, 4, 3); R(ctx, '#ffffff', x + w / 2 - 1, y - 1, 1, 1);
}
