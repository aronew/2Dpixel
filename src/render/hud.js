// Vaelora HUD: liquid health/Anima orbs in horned PixelLab rings, three-slice ornate bars,
// skill and quick slots with keybinds and radial cooldowns, area plate, minimap, boss bar,
// and the slash-in stinger banner. Everything is drawn at native 640x360 resolution.
import { T, TW, PAL, plate, panel, wrap, barFrame, barFill, orb, slot, divider, rect as R, uiReady } from './ui.js';

// legacy helpers (kept for older call sites); now render with the Silkscreen pixel font
export function text(ctx, s, x, y, col, shadow = '#0b080d') { return T(ctx, s, x, y - 1, { c: col, o: shadow ? PAL.ink : null, sh: !!shadow }); }
export function textOutlined(ctx, s, x, y, col) { return T(ctx, s, x, y - 1, { c: col }); }

export const HP = ['#2a070c', '#5c0f18', '#8f1b22', '#c4302c', '#ec6a4c', '#ffc1a4'];
export const AN = ['#1f0f36', '#3e1d68', '#6331a0', '#9150d0', '#bd8af0', '#f0dcff'];

// --- tiny procedural icons sized to the 16px slot window
const px = (ctx, c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const grid = (ctx, x, y, m, pal) => m.forEach((r, j) => [...r].forEach((k, i) => { if (pal[k]) px(ctx, pal[k], x + i, y + j); }));
export const icons = {
  flask: (ctx, x, y) => { grid(ctx, x + 2, y + 2, ['.....oo.....', '.....WW.....', '....oWWo....', '...oCCCCo...', '..oCcCCCCo..', '.oCCCCCCCCo.', '.oCCCCCCcCo.', '.oCcCCCCCCo.', '..occccccco.', '...oooooo...'], { o: '#0b080d', W: '#d8d2cc', C: HP[3], c: HP[2] }); px(ctx, HP[5], x + 5, y + 6); px(ctx, HP[4], x + 6, y + 7); },
  coin: (ctx, x, y) => { for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const d = Math.hypot(i - 5.5, j - 5.5); if (d < 6) px(ctx, d > 5 ? '#5e3c22' : (i + j < 9 ? '#f6dc9c' : d > 3.6 ? '#b9874a' : '#e0b56c'), x + 2 + i, y + 2 + j); } px(ctx, '#8a5e34', x + 7, y + 5, 2, 6); },
  shard: (ctx, x, y) => grid(ctx, x + 3, y + 3, ['....o....', '...oHo...', '..oHVvo..', '..oHVvo..', '.oHVVvvo.', '.oHVVvvo.', '..oVvvo..', '...oVo...', '....o....'], { o: '#0b080d', H: '#e6c6ff', V: '#9150d0', v: '#5e3285' }),
  dash: (ctx, x, y) => { for (let i = 0; i < 3; i++) { px(ctx, AN[3 + i > 5 ? 5 : 3 + i], x + 2 + i * 4, y + 4 + i, 5, 2); px(ctx, AN[2], x + 2 + i * 4, y + 11 - i, 4, 1); } },
  nova: (ctx, x, y) => { const cx = x + 8, cy = y + 8; for (let a = 0; a < 8; a++) { const g = a * Math.PI / 4; for (let r = 1; r < 8; r++) px(ctx, r < 2 ? '#fff3c4' : r < 4 ? '#f0a040' : '#d9622b', Math.round(cx + Math.cos(g) * r - 0.5), Math.round(cy + Math.sin(g) * r - 0.5)); } },
  lance: (ctx, x, y) => { for (let i = 0; i < 13; i++) { px(ctx, '#1f8f8a', x + 1 + i, y + 14 - i); px(ctx, '#3fe0c8', x + 2 + i, y + 14 - i); px(ctx, '#9ffff0', x + 2 + i, y + 13 - i); } px(ctx, '#eafffb', x + 12, y + 2, 3, 3); },
  orb: (ctx, x, y) => { for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) { const d = Math.hypot(i - 6.5, j - 6.5); if (d < 6.5) px(ctx, d < 2 ? '#f0dcff' : (i + j < 11 ? '#bd8af0' : d > 5.5 ? '#3e1d68' : '#6331a0'), x + 1 + i, y + 1 + j); } },
};

let miniCache = null;
function minimap(ctx, map, st, x, y, w, h) {
  if (!map || !map.rooms) return;
  if (!miniCache || miniCache.map !== map || miniCache.rev !== (map.rev || 0)) {
    const c = document.createElement('canvas'); c.width = map.w; c.height = map.h; const g = c.getContext('2d');
    g.fillStyle = '#5a5262';
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) if (!map.cells[ty * map.w + tx]) g.fillRect(tx, ty, 1, 1);
    miniCache = { map, c, rev: map.rev || 0 };
  }
  plate(ctx, x - 4, y - 4, w + 8, h + 8);
  const blinkM = Math.floor(performance.now() / 400) % 2;
  const ptx = Math.floor(st.px / 16), pty = Math.floor(st.py / 16);
  const ox = Math.max(0, Math.min(map.w - w, ptx - (w >> 1))), oy = Math.max(0, Math.min(map.h - h, pty - (h >> 1)));
  R(ctx, '#07050a', x, y, w, h);
  ctx.drawImage(miniCache.c, ox, oy, w, h, x, y, w, h);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (const r of map.rooms) {
    if (r.cleared) { ctx.fillStyle = 'rgba(145,80,208,0.35)'; ctx.fillRect(r.x - ox + x, r.y - oy + y, r.w, r.h); }
    if (r.isExit) { R(ctx, PAL.ink, r.cx - ox + x - 2, r.cy - oy + y - 2, 5, 5); R(ctx, r.cleared ? PAL.violet : PAL.red, r.cx - ox + x - 1, r.cy - oy + y - 1, 3, 3); }
  }
  for (const e of st.enemies || []) R(ctx, '#ec6a4c', Math.floor(e.x / 16) - ox + x, Math.floor(e.y / 16) - oy + y, 1, 1);
  // wards that still hold: a teal bar across the doorway; the ones the current beat will bring down blink
  if (st.objective) for (const w of st.objective.wards || []) { const wx = Math.floor(w.x / 16) - ox + x, wy = Math.floor((w.y - 4) / 16) - oy + y, nx = w.sec === st.objective.wardNext; R(ctx, PAL.ink, wx - 1, wy - 1, 3, 3); }
  if (st.objective) for (const w of st.objective.wards || []) { const wx = Math.floor(w.x / 16) - ox + x, wy = Math.floor((w.y - 4) / 16) - oy + y, nx = w.sec === st.objective.wardNext; R(ctx, nx ? (blinkM ? '#eafffb' : '#3fe0c8') : '#1f8f8a', wx, wy, 1, 1); }
  for (const mk of (st.objective && st.objective.marks) || []) { const mx = Math.floor(mk.x) - ox + x, my = Math.floor(mk.y) - oy + y; R(ctx, PAL.ink, mx - 2, my - 2, 5, 5); R(ctx, mk.c, mx - 1, my - 1, 3, 3); if (blinkM) R(ctx, '#ffffff', mx, my, 1, 1); }
  // the current goal: a gold diamond where it is, or, when it lies off the map window, a chevron on the frame
  // edge pointing the way
  const tg = st.objective && st.objective.target;
  if (tg) {
    const gx = Math.floor(tg.x) - ox, gy = Math.floor(tg.y) - oy, inside = gx >= 2 && gy >= 2 && gx < w - 2 && gy < h - 2, col = blinkM ? '#fff3c4' : PAL.gold;
    if (inside) { const mx = gx + x, my = gy + y; R(ctx, PAL.ink, mx - 3, my - 1, 7, 3); R(ctx, PAL.ink, mx - 1, my - 3, 3, 7); R(ctx, PAL.ink, mx - 2, my - 2, 5, 5); R(ctx, col, mx - 2, my, 5, 1); R(ctx, col, mx, my - 2, 1, 5); R(ctx, col, mx - 1, my - 1, 3, 3); }
    else {
      // clamp along the ray from the hero to the goal
      const px0 = ptx - ox, py0 = pty - oy, dx = gx - px0, dy = gy - py0, k = Math.min(dx > 0 ? (w - 4 - px0) / dx : dx < 0 ? (3 - px0) / dx : 9, dy > 0 ? (h - 4 - py0) / dy : dy < 0 ? (3 - py0) / dy : 9);
      const ex = Math.round(px0 + dx * k) + x, ey = Math.round(py0 + dy * k) + y, hz = Math.abs(dx) * h > Math.abs(dy) * w, sx = Math.sign(dx) || 1, sy = Math.sign(dy) || 1;
      for (const [c, g] of [[PAL.ink, 1], [col, 0]]) for (let i = 0; i < 4; i++) { if (hz) R(ctx, c, ex - sx * i - g, ey - i - g, 1 + g * 2, i * 2 + 1 + g * 2); else R(ctx, c, ex - i - g, ey - sy * i - g, i * 2 + 1 + g * 2, 1 + g * 2); }
    }
  }
  ctx.restore();
  const blink = Math.floor(performance.now() / 300) % 2;
  R(ctx, PAL.ink, ptx - ox + x - 1, pty - oy + y - 1, 3, 3); R(ctx, blink ? '#ffffff' : PAL.violet, ptx - ox + x, pty - oy + y, 1, 1);
}

export function drawHud(ctx, W, H, st = {}) {
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = false;
  if (!uiReady()) return;
  const time = performance.now() / 1000;
  const hp = st.hp ?? 1, en = st.en ?? 1;
  // ---- LEFT: health orb + life bar + XP + quick slots
  const oy = H - 68;
  orb(ctx, 2, oy, hp, HP, time, { low: hp < 0.3 });
  const tr = barFrame(ctx, 56, H - 64, 190);
  barFill(ctx, tr, hp, HP, st.ghost ?? hp, time, st.hpText);
  const xpT = Math.max(0, Math.min(1, st.xp ?? 0));
  R(ctx, PAL.ink, tr.x, tr.y + 12, tr.w, 4); R(ctx, '#1a1222', tr.x + 1, tr.y + 13, tr.w - 2, 2);
  R(ctx, AN[3], tr.x + 1, tr.y + 13, Math.round((tr.w - 2) * xpT), 2); R(ctx, AN[5], tr.x + 1, tr.y + 13, Math.round((tr.w - 2) * xpT), 1);
  T(ctx, 'LV ' + (st.level ?? 1), tr.x + tr.w, tr.y + 19, { a: 'r', f: 'b', c: PAL.gold });
  const qs = [[icons.flask, st.potions ?? 0, 'F'], [icons.coin, st.gold ?? 0, null], [icons.shard, st.shards ?? 0, null]];
  qs.forEach(([ic, n, key], i) => slot(ctx, 60 + i * 34, H - 38, { icon: ic, count: n > 999 ? '999+' : n, key }));
  // ---- RIGHT: Anima orb + bar + skill slots
  orb(ctx, W - 66, oy, en, AN, time + 1.3, { mirror: true });
  const tr2 = barFrame(ctx, W - 56 - 190, H - 64, 190);
  barFill(ctx, tr2, en, AN, en, time + 0.7, st.enText);
  const sk = [['SPC', icons.dash], ['Q', icons.nova], ['E', icons.lance], ['R', icons.orb]];
  const cds = st.cds || [0, 0, 0, 0];
  sk.forEach(([k, ic], i) => slot(ctx, W - 56 - 190 + 36 + i * 34, H - 38, { icon: ic, cd: cds[i], key: k }));
  // ---- TOP RIGHT: area plate + minimap
  if (st.area) {
    const t1 = st.area, t2 = st.sub || '';
    const pw = Math.max(TW(t1, 'b'), TW(t2)) + 22, x0 = W - 8 - pw;
    plate(ctx, x0, 6, pw, 27);
    T(ctx, t1, x0 + pw - 10, 10, { a: 'r', f: 'b', c: PAL.violet });
    T(ctx, t2, x0 + pw - 10, 21, { a: 'r', c: PAL.dim, sh: false });
    if (st.map) minimap(ctx, st.map, st, W - 8 - 76, 44, 72, 48);
    // the goal tracker under the minimap: the ONE thing to do now and, under it, why. Small, left-aligned,
    // and it flashes once when the goal changes.
    const ob = st.objective;
    if (ob && ob.goal) {
      const MAXW = 104, goal = wrap(ob.goal, MAXW, 's'), why = ob.why ? wrap(ob.why, MAXW, 's') : [], opt = ob.optional ? wrap(ob.optional, MAXW, 's') : [];
      const bw = Math.max(...[...goal, ...why, ...opt].map((t) => TW(t)), 60) + 19, bh = 9 + goal.length * 9 + (why.length ? why.length * 8 + 2 : 0) + (opt.length ? opt.length * 8 + 4 : 0);
      const x0 = W - 8 - bw, y0 = st.map ? 101 : 38;
      plate(ctx, x0, y0, bw, bh, { rivets: false });
      if (ob.fresh > 0 && Math.floor(time * 10) % 2) R(ctx, PAL.gold, x0 + 3, y0 + 3, bw - 6, 1);
      let y = y0 + 5;
      const bl = Math.floor(time * 2.5) % 2; R(ctx, PAL.ink, x0 + 5, y, 5, 5); R(ctx, bl ? '#fff3c4' : PAL.gold, x0 + 6, y + 1, 3, 3);
      for (const t of goal) { T(ctx, t, x0 + 13, y - 1, { c: '#fff3c4' }); y += 9; }
      if (why.length) { y += 1; for (const t of why) { T(ctx, t, x0 + 13, y - 1, { c: PAL.dim, sh: false }); y += 8; } }
      if (opt.length) { R(ctx, PAL.bronze1, x0 + 6, y + 1, bw - 12, 1); y += 4; for (const t of opt) { T(ctx, t, x0 + 13, y - 1, { c: '#8f7fa8', sh: false }); y += 8; } }
    }
  }
  // ---- TOP CENTRE: boss bar
  if (st.boss) {
    const bw = 300, bx = Math.round(W / 2 - bw / 2);
    const btr = barFrame(ctx, bx, 12, bw);
    barFill(ctx, btr, st.boss.hp, AN, st.boss.ghost ?? st.boss.hp, time);
    T(ctx, st.boss.name, W / 2, 5, { a: 'c', f: 'b', c: PAL.violet });
  }
  if (st.buffs) st.buffs.forEach((b, i) => T(ctx, b.name, 12, 44 + i * 12, { c: PAL.text }));
}

// A memory or a journal page: an ornate panel with a few lines, held until dismissed.
export function drawReading(ctx, W, H, rd) {
  if (!uiReady()) return;
  ctx.fillStyle = `rgba(6,3,9,${Math.min(0.6, rd.t * 2)})`; ctx.fillRect(0, 0, W, H);
  const lines = rd.lines.flatMap((l) => wrap(l, 300)), pw = 360, ph = 78 + lines.length * 12, x = Math.round(W / 2 - pw / 2), y = Math.round(H / 2 - ph / 2) - 10;
  const inn = panel(ctx, x, y, pw, ph, { skull: false });
  T(ctx, rd.title, W / 2, inn.iy - 2, { a: 'c', f: 'b', c: rd.col || PAL.gold }); divider(ctx, W / 2 - 60, inn.iy + 10, 120, rd.col || PAL.violet);
  const shown = Math.floor(rd.t * 60);  let n = 0;
  lines.forEach((l, i) => { const part = l.slice(0, Math.max(0, shown - n)); n += l.length; if (part) T(ctx, part, W / 2 - Math.round(TW(l) / 2), inn.iy + 20 + i * 12, { c: PAL.text, sh: false }); });
  if (rd.t > 0.5 && Math.floor(rd.t * 2) % 2) T(ctx, 'E to continue', W / 2, y + ph - 26, { a: 'c', c: PAL.dim, sh: false });
}

// Stinger banner: an ornate plate slashes open from the centre with title + subtitle.
export function drawStinger(ctx, W, b) {
  if (!uiReady()) return;
  const hold = b.hold || 1.5, t = b.t, open = Math.min(1, t / 0.15), close = t > hold ? Math.max(0, 1 - (t - hold) / 0.22) : 1;
  const k = open * close; if (k <= 0) return;
  // a long line (someone speaking) wraps onto a second row
  const subs = b.sub ? wrap(b.sub, 330, 's') : [], extra = Math.max(0, subs.length - 1) * 9;
  const tw = Math.max(TW(b.text, 'T'), ...subs.map((q) => TW(q))) + 70, bw = Math.max(24, Math.round(tw * k)), x = Math.round(W / 2 - bw / 2), y = 34;
  plate(ctx, x, y, bw, 36 + extra, { fill: '#140c18' });
  R(ctx, b.col || PAL.violet, x + 3, y + 3, bw - 6, 1);
  if (k < 0.95) return;
  T(ctx, b.text, W / 2, y + 6, { a: 'c', f: 'T', c: PAL.text });
  divider(ctx, Math.round(W / 2 - 40), y + 23, 80, b.col || PAL.violet);
  subs.forEach((q, i) => T(ctx, q, W / 2, y + 27 + i * 9, { a: 'c', c: PAL.gold, sh: false }));
}
