// Inventory / equipment screen drawn on the native HUD canvas.
import { RARITY, SLOTS, itemLines, deriveStats } from '../game/loot.js';
import { text, textOutlined } from './hud.js';

const IRON = ['#0b080d', '#16121b', '#221d28', '#332c3a', '#4a4150', '#655a6c'];
const BRONZE = ['#3a2416', '#5e3c22', '#8a5e34', '#b9874a', '#e0b56c', '#f6dc9c'];
const px = (ctx, c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
function frame(ctx, x, y, w, h) {
  px(ctx, IRON[0], x - 1, y - 1, w + 2, h + 2); px(ctx, IRON[3], x, y, w, h);
  px(ctx, IRON[5], x, y, w, 1); px(ctx, IRON[2], x, y + h - 1, w, 1);
  px(ctx, BRONZE[2], x + 1, y + 1, w - 2, 1); px(ctx, BRONZE[1], x + 1, y + h - 2, w - 2, 1); px(ctx, BRONZE[2], x + 1, y + 1, 1, h - 2); px(ctx, BRONZE[1], x + w - 2, y + 1, 1, h - 2);
  px(ctx, IRON[1], x + 2, y + 2, w - 4, h - 4);
}
function cell(ctx, x, y, s, it, icons, hover) {
  frame(ctx, x, y, s, s);
  if (it) {
    const R = RARITY[it.rarity];
    px(ctx, R.col, x + 2, y + s - 3, s - 4, 1);
    if (it.rarity >= 2) { ctx.globalAlpha = 0.18; px(ctx, R.col, x + 2, y + 2, s - 4, s - 4); ctx.globalAlpha = 1; }
    const ic = icons[it.icon]; if (ic) ctx.drawImage(ic, Math.round(x + s / 2 - ic.width / 2), Math.round(y + s / 2 - ic.height / 2));
  }
  if (hover) { px(ctx, '#e6c6ff', x - 1, y - 1, s + 2, 1); px(ctx, '#e6c6ff', x - 1, y + s, s + 2, 1); px(ctx, '#e6c6ff', x - 1, y - 1, 1, s + 2); px(ctx, '#e6c6ff', x + s, y - 1, 1, s + 2); }
}

export function drawInventory(ctx, W, H, g, icons) {
  const mx = g.input.mouse.x, my = g.input.mouse.y;
  ctx.fillStyle = 'rgba(8,5,10,0.72)'; ctx.fillRect(0, 0, W, H);
  const PW = 360, PH = 220, X = Math.round(W / 2 - PW / 2), Y = Math.round(H / 2 - PH / 2) - 10;
  frame(ctx, X, Y, PW, PH);
  textOutlined(ctx, 'THE WANDERER', X + 12, Y + 8, '#e6c6ff');
  text(ctx, `GOLD ${g.gold}   SHARDS ${g.shards}`, X + PW - 12 - `GOLD ${g.gold}   SHARDS ${g.shards}`.length * 4, Y + 8, BRONZE[4], null);
  const S = 28; let hoverItem = null, hoverAct = null;
  // equipment column
  const eq = [['weapon', 0, 0], ['helm', 1, 0], ['chest', 0, 1], ['boots', 1, 1], ['ring', 0, 2], ['amulet', 1, 2]];
  for (const [slot, cx, cy] of eq) {
    const x = X + 14 + cx * (S + 6), y = Y + 26 + cy * (S + 14);
    const it = g.equip[slot]; const hov = mx >= x && mx < x + S && my >= y && my < y + S;
    cell(ctx, x, y, S, it, icons, hov);
    text(ctx, slot.toUpperCase(), x + S / 2 - slot.length * 2, y + S + 2, '#8f8b98', null);
    if (hov && it) { hoverItem = it; hoverAct = { type: 'unequip', slot }; }
  }
  // backpack grid
  const GX = X + 92, GY = Y + 26, cols = 8, rows = 4;
  textOutlined(ctx, 'PACK', GX, GY - 10, BRONZE[4]);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, it = g.inv[k], x = GX + i * (S + 4), y = GY + j * (S + 4);
    const hov = mx >= x && mx < x + S && my >= y && my < y + S;
    cell(ctx, x, y, S, it, icons, hov);
    if (hov && it) { hoverItem = it; hoverAct = { type: 'equip', k }; }
  }
  // stats
  const st = deriveStats(g.equip), sy = Y + PH - 50;
  const lines = [`LIFE ${g.player.maxHp}`, `DAMAGE +${Math.round(st.dmg * 100)}%`, `FIRE RATE +${Math.round(st.fireRate * 100)}%`, `CRIT ${Math.round(st.crit * 100)}% X${(1 + st.critDmg).toFixed(1)}`,
    `SPEED +${Math.round(st.moveSpeed * 100)}%`, `ARMOR ${Math.round(st.armor * 100)}%`, `PIERCE ${st.pierce}`, `MULTISHOT ${st.multishot}`];
  lines.forEach((l, i) => text(ctx, l, X + 14 + (i % 4) * 86, sy + Math.floor(i / 4) * 10 + 12, '#c4c0bf', null));
  textOutlined(ctx, 'STATS', X + 14, sy, BRONZE[4]);
  text(ctx, 'LMB EQUIP   RMB SALVAGE   I CLOSE', X + PW / 2 - 66, Y + PH - 12, '#6a6074', null);
  // tooltip
  if (hoverItem) {
    const R = RARITY[hoverItem.rarity], ls = itemLines(hoverItem);
    const tw = Math.max(hoverItem.name.length, ...ls.map((l) => l.text.length), 14) * 4 + 12, th = 26 + ls.length * 8;
    let tx = Math.min(W - tw - 4, mx + 10), ty = Math.min(H - th - 4, my + 8);
    frame(ctx, tx, ty, tw, th); px(ctx, R.col, tx + 2, ty + 2, tw - 4, 1);
    textOutlined(ctx, hoverItem.name, tx + 6, ty + 6, R.col);
    text(ctx, `${R.name} ${hoverItem.slot}  ILVL ${hoverItem.level}`.toUpperCase(), tx + 6, ty + 14, '#8f8b98', null);
    ls.forEach((l, i) => text(ctx, l.text, tx + 6, ty + 24 + i * 8, l.col, null));
    const cur = g.equip[hoverItem.slot];
    if (hoverAct.type === 'equip' && cur) text(ctx, 'REPLACES ' + cur.name, tx + 6, ty + th - 2, '#6a6074', null);
  }
  return hoverAct;
}
