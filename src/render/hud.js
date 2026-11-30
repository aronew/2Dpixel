// Pixel HUD drawn at native resolution onto a 2D canvas (unlit, crisp).
// Dark iron frames with bronze trim and horned end caps, a portrait socket, numeric bars,
// skill slots with keybinds and cooldown sweeps, potion counts, area plate and minimap.
import { RAMPS } from '../art/palette.js';

// 3x5 pixel font (uppercase, digits, a few symbols)
const F = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110',
  ' ': '000000000000000', '/': '001001010100100', ':': '000010000010000', '-': '000000111000000', '.': '000000000000010', "'": '010010000000000',
  '!': '010010010000010', '+': '000010111010000', '%': '101001010100101', ',': '000000000010100', '(': '010100100100010', ')': '010001001001010',
};
export function text(ctx, s, x, y, col, shadow = '#0b080d') {
  s = String(s).toUpperCase();
  const draw = (ox, oy, c) => { ctx.fillStyle = c; let cx = ox;
    for (const ch of s) { const g = F[ch] || F[' ']; for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(cx + (i % 3), oy + Math.floor(i / 3), 1, 1); cx += 4; } };
  if (shadow) draw(x + 1, y + 1, shadow);
  draw(x, y, col);
  return s.length * 4;
}
export function textOutlined(ctx, s, x, y, col, out = '#0b080d') {
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) text(ctx, s, x + ox, y + oy, out, null);
  text(ctx, s, x, y, col, null);
}

const IRON = ['#0b080d', '#16121b', '#221d28', '#332c3a', '#4a4150', '#655a6c'];
const BRONZE = ['#3a2416', '#5e3c22', '#8a5e34', '#b9874a', '#e0b56c', '#f6dc9c'];

function px(ctx, c, x, y, w = 1, h = 1) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }

// bevelled iron frame with a 1px bronze inner trim
function frame(ctx, x, y, w, h, trim = true) {
  px(ctx, IRON[0], x - 1, y - 1, w + 2, h + 2);
  px(ctx, IRON[3], x, y, w, h);
  px(ctx, IRON[5], x, y, w, 1); px(ctx, IRON[4], x, y + 1, 1, h - 1);
  px(ctx, IRON[2], x, y + h - 1, w, 1); px(ctx, IRON[2], x + w - 1, y, 1, h);
  if (trim) { px(ctx, BRONZE[2], x + 1, y + 1, w - 2, 1); px(ctx, BRONZE[1], x + 1, y + h - 2, w - 2, 1); px(ctx, BRONZE[2], x + 1, y + 1, 1, h - 2); px(ctx, BRONZE[1], x + w - 2, y + 1, 1, h - 2); }
  px(ctx, IRON[1], x + 2, y + 2, w - 4, h - 4);
  px(ctx, IRON[0], x + 2, y + 2, w - 4, 1);
}
function stud(ctx, x, y) { px(ctx, IRON[0], x - 1, y - 1, 3, 3); px(ctx, BRONZE[4], x, y, 1, 1); }
// horned bronze end cap (mirrored on the left)
function horn(ctx, x, y, dir) {
  const rows = ['..XX....', '.XHHX...', 'XHhhHX..', 'XhHhhHX.', '.XhhhhHX', '..XXhhhX', '....XXhX', '......XX'];
  rows.forEach((r, j) => [...r].forEach((k, i) => {
    if (k === '.') return; const c = k === 'X' ? IRON[0] : k === 'H' ? BRONZE[4] : BRONZE[2];
    px(ctx, c, dir > 0 ? x + i : x - i, y + j);
  }));
}
function bar(ctx, x, y, w, h, t, ramp, ghost, label) {
  frame(ctx, x, y, w, h);
  const iw = w - 6, ih = h - 6, ix = x + 3, iy = y + 3, fw = Math.round(iw * Math.max(0, Math.min(1, t)));
  px(ctx, '#0b080d', ix, iy, iw, ih);
  if (ghost > t) px(ctx, '#e8d8c0', ix + fw, iy, Math.round(iw * (Math.min(1, ghost) - t)), ih);
  for (let j = 0; j < ih; j++) px(ctx, ramp[j === 0 ? 4 : j === 1 ? 3 : j >= ih - 1 ? 1 : 2], ix, iy + j, fw, 1);
  if (fw > 2) { px(ctx, ramp[5] || ramp[4], ix + fw - 1, iy, 1, ih); px(ctx, 'rgba(255,255,255,0.18)', ix, iy, fw, 1); }
  for (let sx = 16; sx < fw; sx += 16) px(ctx, 'rgba(11,8,13,0.45)', ix + sx, iy + 1, 1, ih - 1);
  if (label) { const lw = String(label).length * 4; textOutlined(ctx, label, ix + Math.round(iw / 2 - lw / 2), iy + Math.round(ih / 2) - 2, '#f2e8dc'); }
}
function slot(ctx, x, y, s, key, icon, cd, count) {
  frame(ctx, x, y, s, s);
  if (icon) icon(ctx, x + 3, y + 3, s - 6);
  if (cd > 0) { // clockwise sweep from 12 o'clock
    const c = s / 2, ang = cd * Math.PI * 2;
    for (let j = 3; j < s - 3; j++) for (let i = 3; i < s - 3; i++) {
      let a = Math.atan2(i + 0.5 - c, -(j + 0.5 - c)); if (a < 0) a += Math.PI * 2;
      if (a < ang) px(ctx, 'rgba(11,8,13,0.72)', x + i, y + j);
    }
  }
  if (count != null) textOutlined(ctx, count, x + s - 5, y + s - 7, '#f2e8dc');
  if (key) { const kw = String(key).length * 4; px(ctx, IRON[0], x + s / 2 - kw / 2 - 2, y + s - 1, kw + 3, 7); text(ctx, key, x + s / 2 - kw / 2, y + s, BRONZE[4], null); }
}

// --- tiny procedural icons
const icons = {
  flask: (col) => (ctx, x, y) => {
    const m = ['...oo...', '...WW...', '..oWWo..', '.oCCCCo.', 'oCcCCCCo', 'oCCCCCco', '.occcco.', '..oooo..'];
    const pal = { o: '#0b080d', W: '#c4c0bf', C: col[3], c: col[1] };
    m.forEach((r, j) => [...r].forEach((k, i) => { if (pal[k]) px(ctx, pal[k], x + 1 + i, y + 1 + j); }));
    px(ctx, col[5], x + 3, y + 5);
  },
  burst: (col) => (ctx, x, y, s) => {
    const cx = x + s / 2, cy = y + s / 2;
    for (let a = 0; a < 8; a++) { const ang = a * Math.PI / 4; for (let r = 1; r < s / 2; r++) px(ctx, r < 2 ? col[5] : r < 3 ? col[4] : col[3], Math.round(cx + Math.cos(ang) * r - 0.5), Math.round(cy + Math.sin(ang) * r - 0.5)); }
  },
  dash: (col) => (ctx, x, y) => { for (let i = 0; i < 3; i++) { px(ctx, col[3 + i > 5 ? 5 : 3 + i], x + 1 + i * 3, y + 2 + i, 4, 2); px(ctx, col[2], x + 1 + i * 3, y + 8 - i, 3, 1); } },
  orb: (col) => (ctx, x, y, s) => {
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const dx = i - s / 2 + 0.5, dy = j - s / 2 + 0.5, d = Math.hypot(dx, dy);
      if (d < s / 2 - 0.5) px(ctx, d < s * 0.14 ? col[5] : (dx + dy < -1 ? col[4] : d > s / 2 - 1.5 ? col[1] : col[2]), x + i, y + j); }
  },
};

let portraitCanvas = null;
function drawPortrait(ctx, img, x, y, s) {
  if (!img) return;
  if (!portraitCanvas) {
    const c = document.createElement('canvas'); c.width = img.w; c.height = img.h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.d), img.w, img.h), 0, 0);
    portraitCanvas = c;
  }
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip();
  ctx.drawImage(portraitCanvas, Math.round(x + s / 2 - img.w / 2), y - 1);
  ctx.restore();
}

let miniCache = null;
function minimap(ctx, map, st, x, y, w, h) {
  if (!map || !map.rooms) return;
  if (!miniCache || miniCache.map !== map) {
    const c = document.createElement('canvas'); c.width = map.w; c.height = map.h; const g = c.getContext('2d');
    g.fillStyle = '#6a6074';
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) if (!map.cells[ty * map.w + tx]) g.fillRect(tx, ty, 1, 1);
    miniCache = { map, c };
  }
  frame(ctx, x - 3, y - 3, w + 6, h + 6);
  const ptx = Math.floor(st.px / 16), pty = Math.floor(st.py / 16);
  const ox = Math.max(0, Math.min(map.w - w, ptx - (w >> 1))), oy = Math.max(0, Math.min(map.h - h, pty - (h >> 1)));
  px(ctx, '#0b080d', x, y, w, h);
  ctx.drawImage(miniCache.c, ox, oy, w, h, x, y, w, h);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (const r of map.rooms) {
    const rx = r.x - ox + x, ry = r.y - oy + y;
    if (r.cleared) { ctx.fillStyle = 'rgba(138,79,184,0.35)'; ctx.fillRect(rx, ry, r.w, r.h); }
    if (r.isExit) px(ctx, r.cleared ? '#e6c6ff' : '#c2664a', r.cx - ox + x - 1, r.cy - oy + y - 1, 3, 3);
  }
  for (const e of st.enemies || []) { const ex = Math.floor(e.x / 16) - ox + x, ey = Math.floor(e.y / 16) - oy + y; if (ex >= x && ey >= y && ex < x + w && ey < y + h) px(ctx, '#e0603a', ex, ey); }
  ctx.restore();
  const blink = Math.floor(performance.now() / 300) % 2;
  px(ctx, '#0b080d', ptx - ox + x - 1, pty - oy + y - 1, 3, 3); px(ctx, blink ? '#ffffff' : '#b97fe0', ptx - ox + x, pty - oy + y);
}

export function drawHud(ctx, W, H, st = {}) {
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = false;
  const hp = st.hp ?? 0.72, en = st.en ?? 0.85;
  // ---- left cluster: portrait socket + health + flasks + xp
  const lx = 10, ly = H - 40;
  frame(ctx, lx, ly, 30, 30);
  px(ctx, '#140f18', lx + 3, ly + 3, 24, 24);
  drawPortrait(ctx, st.portrait, lx + 3, ly + 3, 24);
  stud(ctx, lx + 1, ly + 1); stud(ctx, lx + 28, ly + 1); stud(ctx, lx + 1, ly + 28); stud(ctx, lx + 28, ly + 28);
  bar(ctx, lx + 34, ly + 1, 132, 13, hp, RAMPS.rust, st.ghost ?? hp, st.hpText);
  horn(ctx, lx + 167, ly - 1, 1);
  const pots = st.potions ?? 3;
  // quick slots: potion (F), gold, anima shards, keys
  const IC = st.iconCanvases || [];
  const iconDraw = (k) => (IC[k] ? (c, x, y, s) => c.drawImage(IC[k], 8, 8, 16, 16, x - 3, y - 3, s + 6, s + 6) : null);
  const qs = [[iconDraw(24) || icons.flask(RAMPS.rust), pots, 'F'], [iconDraw(29), st.gold ?? 0, null], [iconDraw(30), st.shards ?? 0, null], [iconDraw(35), st.keys ?? 0, null]];
  qs.forEach(([ic, n, key], i) => slot(ctx, lx + 34 + i * 20, ly + 17, 16, null, ic, 0, n > 99 ? '99+' : n));
  const xx = lx + 118, xw = 48, xpT = st.xp ?? 0.43;
  frame(ctx, xx, ly + 19, xw, 7, false);
  px(ctx, RAMPS.violet[3], xx + 2, ly + 21, Math.round((xw - 4) * xpT), 2); px(ctx, RAMPS.violet[5], xx + 2, ly + 21, Math.round((xw - 4) * xpT), 1);
  textOutlined(ctx, 'LV ' + (st.level ?? 1), xx + 2, ly + 29, BRONZE[4]);
  // ---- right cluster: energy + skills
  const rx = W - 10 - 30, ry = H - 40;
  frame(ctx, rx, ry, 30, 30);
  icons.orb(RAMPS.violet)(ctx, rx + 4, ry + 4, 22);
  stud(ctx, rx + 1, ry + 1); stud(ctx, rx + 28, ry + 1); stud(ctx, rx + 1, ry + 28); stud(ctx, rx + 28, ry + 28);
  bar(ctx, rx - 4 - 132, ry + 1, 132, 13, en, RAMPS.violet, en, st.enText);
  horn(ctx, rx - 4 - 133, ry - 1, -1);
  const sk = [['SPC', icons.dash(RAMPS.violet)], ['Q', icons.burst(RAMPS.ember)], ['E', icons.burst(RAMPS.teal)], ['R', icons.orb(RAMPS.ember)]];
  const cds = st.cds || [0, 0, 0, 0];
  sk.forEach(([k, ic], i) => slot(ctx, rx - 4 - 132 + 52 + i * 20, ry + 17, 16, k, ic, cds[i], null));
  // ---- area plate + minimap (top right)
  if (st.area) {
    const t1 = st.area.toUpperCase(), t2 = (st.sub || '').toUpperCase();
    const pw = Math.max(t1.length, t2.length) * 4 + 14, pxx = W - 8 - pw;
    frame(ctx, pxx, 6, pw, 24);
    textOutlined(ctx, t1, pxx + pw - 7 - t1.length * 4, 10, '#e6c6ff');
    text(ctx, t2, pxx + pw - 7 - t2.length * 4, 19, '#a09aa8', null);
    if (st.map) minimap(ctx, st.map, st, W - 8 - 64, 38, 64, 44);
  }
  // ---- boss bar
  if (st.boss) {
    const bw = 220, bx = Math.round(W / 2 - bw / 2), by = 14;
    bar(ctx, bx, by, bw, 11, st.boss.hp, RAMPS.violet, st.boss.ghost ?? st.boss.hp, null);
    horn(ctx, bx - 2, by - 2, -1); horn(ctx, bx + bw + 1, by - 2, 1);
    const nm = st.boss.name.toUpperCase(); textOutlined(ctx, nm, Math.round(W / 2 - nm.length * 2), by - 8, '#e6c6ff');
  }
  if (st.buffs) st.buffs.forEach((b, i) => { slot(ctx, 10, 40 + i * 16, 12, null, icons.orb(b.ramp), 0, null); textOutlined(ctx, b.name, 26, 44 + i * 16, '#c4c0bf'); });
}

// Animated stinger banner: ribbon slashes open from the centre, title + subtitle, then closes.
export function drawStinger(ctx, W, b) {
  const t = b.t, open = Math.min(1, t / 0.15), close = t > 1.5 ? Math.max(0, 1 - (t - 1.5) / 0.22) : 1;
  const k = open * close; if (k <= 0) return;
  const s = b.text.toUpperCase(), sub = (b.sub || '').toUpperCase();
  const tw = s.length * 8, bw = Math.round((tw + 60) * k), x = Math.round(W / 2 - bw / 2), y = 30;
  px(ctx, 'rgba(11,8,13,0.78)', x, y, bw, 26);
  px(ctx, b.col || RAMPS.violet[3], x, y, bw, 1); px(ctx, b.col || RAMPS.violet[3], x, y + 25, bw, 1);
  px(ctx, BRONZE[3], x, y + 1, bw, 1); px(ctx, BRONZE[1], x, y + 24, bw, 1);
  if (bw > 12) { horn(ctx, x - 1, y + 9, -1); horn(ctx, x + bw, y + 9, 1); }
  if (k < 0.95) return;
  ctx.save(); ctx.translate(Math.round(W / 2 - tw / 2), y + 4); ctx.scale(2, 2);
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) text(ctx, s, ox / 2, oy / 2, '#0b080d', null);
  text(ctx, s, 0, 0, '#f2e8dc', null); ctx.restore();
  if (sub) text(ctx, sub, Math.round(W / 2 - sub.length * 2), y + 17, BRONZE[4], '#0b080d');
  const gx = x + ((t - 0.18) * 420) % (bw + 40) - 20;
  if (gx > x && gx < x + bw) for (let i = 0; i < 22; i++) px(ctx, 'rgba(255,255,255,0.3)', Math.round(gx + i * 0.5), y + 2 + i, 1, 1);
}
