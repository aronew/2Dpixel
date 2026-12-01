// Title screen / main menu drawn over a slow pan of Vaelora at night.
import { T, TW, PAL, panel, button, divider, rect as R } from './ui.js';

export function titleItems(hasSave, confirm) { return [hasSave ? 'Continue' : null, confirm ? 'Erase save?' : 'New Game', 'Settings', 'Controls'].filter(Boolean); }

export function drawTitle(ctx, W, H, st, mouse, time) {
  ctx.clearRect(0, 0, W, H);
  // cinematic letterbox + vignette wash
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(6,3,9,0.75)'); g.addColorStop(0.45, 'rgba(6,3,9,0.15)'); g.addColorStop(1, 'rgba(6,3,9,0.85)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  R(ctx, '#050307', 0, 0, W, 14); R(ctx, '#050307', 0, H - 14, W, 14);
  // logo: big title with a glow underlay and a slow shimmer
  const title = 'VAELORA', sc = 4, tw = TW(title, 'T') * sc, x0 = Math.round(W / 2 - tw / 2), y0 = 46;
  ctx.save(); ctx.globalAlpha = 0.35 + 0.15 * Math.sin(time * 1.3);
  for (let r = 18; r > 0; r -= 3) { ctx.fillStyle = `rgba(145,80,208,${0.05})`; ctx.beginPath(); ctx.ellipse(W / 2, y0 + 30, tw / 2 + r * 2, 26 + r, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  ctx.save(); ctx.translate(x0, y0); ctx.scale(sc, sc); T(ctx, title, 0, 0, { f: 'T', c: '#efe6da' }); ctx.restore();
  const shimmer = ((time * 0.35) % 1.6) * (tw + 60) - 30;
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, tw, 18 * sc); ctx.clip(); ctx.globalCompositeOperation = 'source-atop';
  ctx.restore();
  for (let i = 0; i < 10; i++) { const sx = Math.round(x0 + shimmer + i); if (sx > x0 && sx < x0 + tw) R(ctx, 'rgba(255,240,210,0.18)', sx, y0 + 6, 1, 18 * sc - 14); }
  T(ctx, 'Echoes of the Sovereign Prism', W / 2, y0 + 74, { a: 'c', c: PAL.gold });
  divider(ctx, W / 2 - 80, y0 + 88, 160);
  // menu panel
  const items = titleItems(st.hasSave, st.confirm > 0), pw = 220, ph = 70 + items.length * 24, px = Math.round(W / 2 - pw / 2), py = 168;
  const inn = panel(ctx, px, py, pw, ph, { skull: false });
  let hover = -1;
  items.forEach((label, i) => {
    const by = inn.iy - 8 + i * 24, bx = W / 2 - 80, hov = mouse.x >= bx && mouse.x < bx + 160 && mouse.y >= by && mouse.y < by + 19;
    if (hov) hover = i;
    button(ctx, bx, by, 160, 19, label, { hover: hov || st.sel === i });
  });
  if (st.sub === 'controls') {
    const lines = [['WASD', 'Move'], ['Mouse', 'Aim'], ['LMB', 'Anima bolts'], ['RMB / V', 'Melee combo'], ['Space', 'Wing-dash'], ['Q E R', 'Skills'], ['F', 'Draught'], ['I', 'Inventory'], ['Esc', 'Pause']];
    const cw = 200, ch = 40 + lines.length * 11, cx = W - cw - 24, cy = 150;
    panel(ctx, cx, cy, cw, ch + 30, { skull: false });
    lines.forEach(([k, v], i) => { T(ctx, k, cx + 34, cy + 40 + i * 11, { c: PAL.gold }); T(ctx, v, cx + cw - 34, cy + 40 + i * 11, { a: 'r', sh: false }); });
  }
  T(ctx, 'v0.9  -  an original Vaelora prototype', 10, H - 11, { c: '#6a6074', sh: false, o: null });
  T(ctx, 'Enter / Click to select', W - 10, H - 11, { a: 'r', c: '#6a6074', sh: false, o: null });
  return hover;
}
