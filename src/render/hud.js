// Pixel HUD drawn at native resolution onto a 2D canvas (unlit, crisp).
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
};
export function text(ctx, s, x, y, col, shadow = '#0b080d') {
  s = String(s).toUpperCase();
  const draw = (ox, oy, c) => { ctx.fillStyle = c; let cx = ox;
    for (const ch of s) { const g = F[ch] || F[' ']; for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(cx + (i % 3), oy + Math.floor(i / 3), 1, 1); cx += 4; } };
  if (shadow) draw(x + 1, y + 1, shadow);
  draw(x, y, col);
  return s.length * 4;
}

const IRON = ['#0b080d', '#1d1922', '#2d2833', '#433c48', '#5f5562', '#857a86'];
function frame(ctx, x, y, w, h) {
  ctx.fillStyle = IRON[0]; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = IRON[3]; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = IRON[4]; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y, 1, h);
  ctx.fillStyle = IRON[2]; ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x + w - 1, y, 1, h);
  ctx.fillStyle = IRON[1]; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  ctx.fillStyle = IRON[0]; ctx.fillRect(x + 2, y + 2, w - 4, 1);
}
function rivet(ctx, x, y) { ctx.fillStyle = IRON[0]; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = IRON[5]; ctx.fillRect(x, y, 1, 1); }
function bar(ctx, x, y, w, h, t, ramp, ghost = 0) {
  frame(ctx, x, y, w, h);
  const iw = w - 4, ih = h - 4, fw = Math.round(iw * t);
  if (ghost > t) { ctx.fillStyle = '#e8d8c0'; ctx.fillRect(x + 2 + fw, y + 2, Math.round(iw * (ghost - t)), ih); }
  for (let j = 0; j < ih; j++) {
    const k = j === 0 ? 4 : j === 1 ? 3 : j >= ih - 1 ? 1 : 2;
    ctx.fillStyle = ramp[k]; ctx.fillRect(x + 2, y + 2 + j, fw, 1);
  }
  // segment ticks
  ctx.fillStyle = 'rgba(11,8,13,0.55)';
  for (let sx = 12; sx < fw; sx += 12) ctx.fillRect(x + 2 + sx, y + 3, 1, ih - 2);
  ctx.fillStyle = ramp[5] || ramp[4]; if (fw > 2) ctx.fillRect(x + 2 + fw - 1, y + 2, 1, ih);
}
function slot(ctx, x, y, s = 16, key = null, icon = null, cd = 0) {
  frame(ctx, x, y, s, s);
  if (icon) icon(ctx, x + 2, y + 2, s - 4);
  if (cd > 0) { ctx.fillStyle = 'rgba(11,8,13,0.7)'; const hh = Math.round((s - 4) * cd); ctx.fillRect(x + 2, y + 2 + (s - 4 - hh), s - 4, hh); }
  if (key) text(ctx, key, x + s - 4, y + s + 2, '#857a86');
}

// --- tiny procedural icons
const icons = {
  flask: (col) => (ctx, x, y, s) => {
    const m = [
      '...oo...', '...oo...', '..oWWo..', '.oCCCCo.', 'oCcCCCco', 'oCCCCCco', '.occcco.', '..oooo..'];
    const pal = { o: '#0b080d', W: '#9a959a', C: col[3], c: col[1] };
    m.forEach((r, j) => [...r].forEach((k, i) => { if (pal[k]) { ctx.fillStyle = pal[k]; ctx.fillRect(x + 2 + i, y + 2 + j, 1, 1); } }));
    ctx.fillStyle = col[5]; ctx.fillRect(x + 4, y + 6, 1, 1);
  },
  burst: (col) => (ctx, x, y, s) => {
    const cx = x + s / 2, cy = y + s / 2;
    for (let a = 0; a < 8; a++) { const ang = a * Math.PI / 4; for (let r = 1; r < 6; r++) { ctx.fillStyle = r < 3 ? col[5] : col[3]; ctx.fillRect(Math.round(cx + Math.cos(ang) * r) - 0.5 | 0, Math.round(cy + Math.sin(ang) * r) | 0, 1, 1); } }
  },
  dash: (col) => (ctx, x, y, s) => {
    for (let i = 0; i < 3; i++) { ctx.fillStyle = col[3 + i > 5 ? 5 : 3 + i]; ctx.fillRect(x + 2 + i * 3, y + 3 + i, 4, 2); ctx.fillRect(x + 2 + i * 3, y + 9 - i, 4, 1); }
  },
  orb: (col) => (ctx, x, y, s) => {
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const dx = i - s / 2 + 0.5, dy = j - s / 2 + 0.5, d = Math.hypot(dx, dy);
      if (d < s / 2 - 1) { ctx.fillStyle = d < 2 ? col[5] : (dx + dy < -1 ? col[4] : col[2]); ctx.fillRect(x + i, y + j, 1, 1); } }
  },
};

export function drawHud(ctx, W, H, st = {}) {
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = false;
  const hp = st.hp ?? 0.72, en = st.en ?? 0.85;
  // ---- left cluster: portrait socket + health + flasks
  const lx = 8, ly = H - 34;
  frame(ctx, lx, ly, 26, 26);
  icons.orb(RAMPS.rust)(ctx, lx + 3, ly + 3, 20);
  bar(ctx, lx + 28, ly + 2, 120, 10, hp, RAMPS.rust, st.ghost ?? hp);
  text(ctx, st.hpText || `${Math.round(hp * 240)}/240`, lx + 31, ly - 5, '#c4c0bf');
  for (let i = 0; i < 4; i++) slot(ctx, lx + 28 + i * 19, ly + 15, 15, null, i < 3 ? icons.flask(RAMPS.rust) : null);
  rivet(ctx, lx + 1, ly + 1); rivet(ctx, lx + 24, ly + 1);
  // ---- right cluster: energy + skills
  const rx = W - 8 - 26, ry = H - 34;
  frame(ctx, rx, ry, 26, 26);
  icons.orb(RAMPS.teal)(ctx, rx + 3, ry + 3, 20);
  bar(ctx, rx - 2 - 120, ry + 2, 120, 10, en, RAMPS.teal);
  const sk = [icons.dash(RAMPS.teal), icons.burst(RAMPS.ember), icons.burst(RAMPS.violet), icons.orb(RAMPS.violet)];
  sk.forEach((ic, i) => slot(ctx, rx - 2 - 120 + 44 + i * 19, ry + 15, 15, null, ic, i === 2 ? 0.55 : 0));
  rivet(ctx, rx + 1, ry + 1); rivet(ctx, rx + 24, ry + 1);
  // ---- xp strip
  ctx.fillStyle = IRON[0]; ctx.fillRect(170, H - 6, W - 340, 3);
  ctx.fillStyle = RAMPS.violet[3]; ctx.fillRect(170, H - 6, Math.round((W - 340) * 0.43), 2);
  ctx.fillStyle = RAMPS.violet[5]; ctx.fillRect(170 + Math.round((W - 340) * 0.43) - 1, H - 6, 1, 2);
  // ---- boss bar
  if (st.boss) {
    const bw = 200, bx = Math.round(W / 2 - bw / 2), by = 12;
    const nm = st.boss.name; text(ctx, nm, Math.round(W / 2 - nm.length * 2), by - 8, '#e6c6ff');
    bar(ctx, bx, by, bw, 8, st.boss.hp, RAMPS.violet, st.boss.hp + 0.05);
    rivet(ctx, bx - 3, by + 4); rivet(ctx, bx + bw + 2, by + 4);
  }
  // ---- area tag
  if (st.area) { text(ctx, st.area, W - 8 - st.area.length * 4, 8, '#9ffff0'); text(ctx, st.sub || '', W - 8 - (st.sub || '').length * 4, 16, '#6a7c94'); }
  // ---- combo / buffs list
  if (st.buffs) st.buffs.forEach((b, i) => { slot(ctx, 8, 40 + i * 14, 11, null, icons.orb(b.ramp)); text(ctx, b.name, 22, 43 + i * 14, '#c4c0bf'); });
}
