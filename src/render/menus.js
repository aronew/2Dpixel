// Full-screen menus on the Vaelora UI kit: pause menu (with settings + controls), inventory,
// Echo perk cards, town building panel and item tooltips.
import { T, TW, PAL, plate, panel, button, divider, wrap, rect as R } from './ui.js';
import { RARITY, SLOTS, itemLines, deriveStats } from '../game/loot.js';
import { difficultyOf } from '../game/spawns.js';

const dim = (ctx, W, H, a = 0.55) => { ctx.fillStyle = `rgba(6,3,9,${a})`; ctx.fillRect(0, 0, W, H); };
const inside = (m, x, y, w, h) => m.x >= x && m.x < x + w && m.y >= y && m.y < y + h;

// ---------------------------------------------------------------- PAUSE
export const PAUSE_ITEMS = (mode) => ['Resume', 'Inventory', 'Settings', 'Controls', mode === 'dungeon' ? 'Retreat to Vaelora' : null].filter(Boolean);
export function drawPause(ctx, W, H, g) {
  const m = g.input.mouse, P = g.pause; dim(ctx, W, H, 0.35);
  const pw = 300, ph = 250, x = Math.round(W / 2 - pw / 2), y = Math.round(H / 2 - ph / 2) - 4;
  const inn = panel(ctx, x, y, pw, ph);
  let hover = -1;
  if (P.sub === 'settings' || P.sub === 'controls') {
    T(ctx, P.sub === 'settings' ? 'Settings' : 'Controls', W / 2, inn.iy - 2, { a: 'c', f: 'T', c: PAL.text });
    divider(ctx, W / 2 - 60, inn.iy + 18, 120);
    if (P.sub === 'settings') {
      const S = g.settings, rows = [['Screen shake', 'shake'], ['Damage numbers', 'numbers'], ['Hit-stop', 'hitstop'], ['Screen flashes', 'flash'], ['Music volume', 'music'], ['Sound volume', 'sound'], ['Difficulty', 'difficulty']];
      rows.forEach(([label, key], i) => {
        const by = inn.iy + 28 + i * 22, bx = x + 50, bw = pw - 100;
        const hov = inside(m, bx, by, bw, 18); if (hov) hover = i;
        plate(ctx, bx, by, bw, 18, { hot: hov, fill: hov ? '#2c1d36' : undefined });
        T(ctx, label, bx + 10, by + 6, { c: hov ? PAL.gold : PAL.text });
        if (key === 'difficulty') { const D = difficultyOf(S); T(ctx, D.label, bx + bw - 10, by + 6, { a: 'r', c: D.life > 100 ? '#ec6a4c' : D.life < 100 ? '#7fe07f' : PAL.violet }); return; }
        if (key === 'music' || key === 'sound') { const v = Number.isFinite(S[key]) ? S[key] : key === 'music' ? 60 : 80; plate(ctx, bx + bw - 62, by + 3, 54, 12, { rivets: false, fill: '#1a1222' }); for (let q = 0; q < 4; q++) R(ctx, v > q * 25 ? '#bd8af0' : '#3a3340', bx + bw - 58 + q * 12, by + 6, 10, 6); T(ctx, v + '%', bx + bw - 68, by + 6, { a: 'r', c: v ? PAL.violet : PAL.dim, sh: false }); return; }
        const on = S[key] !== false; plate(ctx, bx + bw - 44, by + 3, 36, 12, { rivets: false, fill: on ? '#3e1d68' : '#1a1222' });
        R(ctx, on ? '#bd8af0' : '#4e4c56', on ? bx + bw - 22 : bx + bw - 40, by + 6, 12, 6);
        T(ctx, on ? 'ON' : 'OFF', bx + bw - 52, by + 6, { a: 'r', c: on ? PAL.violet : PAL.dim, sh: false });
      });
      P.rows = rows.length + 1;
      const by = inn.iy + 28 + rows.length * 22 + 6, hov = inside(m, W / 2 - 60, by, 120, 18); if (hov) hover = rows.length;
      button(ctx, W / 2 - 60, by, 120, 18, 'Back', { hover: hov || P.sel === rows.length });
    } else {
      const lines = [['WASD / Left stick', 'Move'], ['Mouse / Right stick', 'Aim'], ['LMB / RT', 'Fire Anima bolts'], ['Space / Shift / RB', 'Wing-dash'], ['Q  E  R', 'Ember Nova, Tide Lance, Prism Orb'], ['F', 'Healing draught'], ['I / Tab', 'Inventory'], ['E', 'Interact (town)'], ['Esc', 'Pause']];
      lines.forEach(([k, v], i) => { T(ctx, k, x + 40, inn.iy + 30 + i * 13, { c: PAL.gold }); T(ctx, v, x + pw - 40, inn.iy + 30 + i * 13, { a: 'r', c: PAL.text, sh: false }); });
      P.rows = 1;
      const by = y + ph - 46, hov = inside(m, W / 2 - 60, by, 120, 18); if (hov) hover = 0;
      button(ctx, W / 2 - 60, by, 120, 18, 'Back', { hover: hov || P.sel === 0 });
    }
  } else {
    T(ctx, 'Paused', W / 2, inn.iy - 2, { a: 'c', f: 'T', c: PAL.text });
    divider(ctx, W / 2 - 60, inn.iy + 18, 120);
    const items = PAUSE_ITEMS(g.mode); P.rows = items.length;
    items.forEach((label, i) => {
      const by = inn.iy + 28 + i * 24, bx = W / 2 - 80, hov = inside(m, bx, by, 160, 19); if (hov) hover = i;
      button(ctx, bx, by, 160, 19, label, { hover: hov || P.sel === i });
    });
    const pr = g.profile, info = g.mode === 'dungeon' ? `Spire floor ${g.floor}   Kills ${g.kills}` : `Vaelora   Rootlings saved ${pr.rescued || 0}`;
    T(ctx, info, W / 2, y + ph - 40, { a: 'c', c: PAL.dim, sh: false });
    T(ctx, `Level ${pr.level}   Gold ${pr.gold}   Shards ${pr.shards}`, W / 2, y + ph - 30, { a: 'c', c: PAL.gold, sh: false });
  }
  if (hover >= 0) P.sel = hover;
  return hover;
}

// ---------------------------------------------------------------- TOOLTIP
export function tooltip(ctx, W, H, it, mx, my, cmp) {
  const Rr = RARITY[it.rarity], ls = itemLines(it);
  const head = `${Rr.name} ${it.slot}  ilvl ${it.level}`; if (it.slot === 'weapon') ls.unshift({ text: ({ scatter: 'Scatter Prism: six short-range shards', lancer: 'Bone Lancer: slow heavy piercing bolts', arc: 'Arc Caster: bolts jump to two more', repeater: 'Repeater: fast steady bolts' })[it.base.gun || 'repeater'], col: '#f3d7a4' });
  const tw = Math.max(TW(it.name, 'b'), TW(head), ...ls.map((l) => TW(l.text)), 90) + 18;
  const th = 32 + ls.length * 10 + (cmp ? 12 : 0);
  const x = Math.min(W - tw - 4, mx + 12), y = Math.min(H - th - 4, my + 8);
  plate(ctx, x, y, tw, th, { fill: '#120b16' });
  R(ctx, Rr.col, x + 3, y + 3, tw - 6, 1);
  T(ctx, it.name, x + 9, y + 7, { f: 'b', c: Rr.col });
  T(ctx, head, x + 9, y + 17, { c: PAL.dim, sh: false });
  ls.forEach((l, i) => T(ctx, l.text, x + 9, y + 29 + i * 10, { c: l.col, sh: false }));
  if (cmp) T(ctx, 'Replaces ' + cmp.name, x + 9, y + th - 11, { c: '#6a6074', sh: false });
}

// ---------------------------------------------------------------- INVENTORY
function itemCell(ctx, x, y, s, it, icons, hov) {
  plate(ctx, x, y, s, s, { hot: hov, rivets: false, fill: '#140d18' });
  if (!it) return;
  const Rr = RARITY[it.rarity];
  if (it.rarity >= 1) { ctx.globalAlpha = 0.16 + it.rarity * 0.04; R(ctx, Rr.col, x + 3, y + 3, s - 6, s - 6); ctx.globalAlpha = 1; }
  R(ctx, Rr.col, x + 3, y + s - 4, s - 6, 1);
  const ic = icons[it.icon]; if (ic) { ctx.save(); ctx.beginPath(); ctx.rect(x + 2, y + 2, s - 4, s - 4); ctx.clip(); ctx.drawImage(ic, Math.round(x + s / 2 - ic.width / 2), Math.round(y + s / 2 - ic.height / 2)); ctx.restore(); }
}
export function drawInventory(ctx, W, H, g, icons) {
  const m = g.input.mouse; dim(ctx, W, H, 0.45);
  const PW = 520, PH = 296, X = Math.round(W / 2 - PW / 2), Y = Math.round(H / 2 - PH / 2) - 6;
  const inn = panel(ctx, X, Y, PW, PH);
  T(ctx, 'The Wanderer', inn.ix + 4, inn.iy - 6, { f: 'T', c: PAL.text });
  T(ctx, `Level ${g.profile.level}  -  Dusk-Drifter`, inn.ix + 6, inn.iy + 12, { c: PAL.dim, sh: false });
  T(ctx, `${g.gold} gold   ${g.shards} shards`, inn.ix + inn.iw - 4, inn.iy - 2, { a: 'r', c: PAL.gold });
  let hoverItem = null, hoverAct = null;
  const S = 32;
  // equipment: a paper-doll around the hero portrait
  const ex = inn.ix + 4, ey = inn.iy + 26;
  plate(ctx, ex + 38, ey + 6, 64, 96, { fill: '#100a14' });
  if (g.chars?.hero) { const f = g.chars.hero.rot.south.img; const c = g.portraitCanvas || (g.portraitCanvas = (() => { const cv = document.createElement('canvas'); cv.width = f.w; cv.height = f.h; cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(f.d), f.w, f.h), 0, 0); return cv; })()); ctx.save(); ctx.translate(ex + 70 - f.w, ey + 54 - f.h); ctx.scale(2, 2); ctx.drawImage(c, 0, 0); ctx.restore(); }
  const pos = { weapon: [0, 8], helm: [106, 8], chest: [0, 48], boots: [106, 48], ring: [0, 88], amulet: [106, 88] };
  for (const slotName of SLOTS) {
    const [dx, dy] = pos[slotName], x = ex + dx, y = ey + dy, it = g.equip[slotName], hov = inside(m, x, y, S, S);
    itemCell(ctx, x, y, S, it, icons, hov);
    if (!it) T(ctx, slotName.slice(0, 3), x + S / 2, y + 13, { a: 'c', c: '#4e4c56', o: null, sh: false });
    if (hov && it) { hoverItem = it; hoverAct = { type: 'unequip', slot: slotName }; }
  }
  // stats column under the doll
  const st = g.stats || deriveStats(g.equip), lines = [['Life', g.player.maxHp], ['Damage', `+${Math.round(st.dmg * 100)}%`], ['Rate', `+${Math.round(st.fireRate * 100)}%`], ['Crit', `${Math.round(st.crit * 100)}%`], ['Crit x', `${(1 + st.critDmg).toFixed(1)}`], ['Speed', `+${Math.round(st.moveSpeed * 100)}%`], ['Armor', `${Math.round(st.armor * 100)}%`], ['Pierce', st.pierce || 0]];
  divider(ctx, ex, ey + 128, 138);
  lines.forEach(([k, v], i) => { const col = i % 2, row = i >> 1; T(ctx, k, ex + col * 74, ey + 136 + row * 11, { c: PAL.dim, sh: false }); T(ctx, String(v), ex + col * 74 + 66, ey + 136 + row * 11, { a: 'r', c: PAL.text, sh: false }); });
  // backpack grid
  const cols = 8, rows = 4, GX = inn.ix + 162, GY = inn.iy + 26;
  T(ctx, 'Pack', GX, GY - 12, { f: 'b', c: PAL.gold });
  T(ctx, `${g.inv.length} / 32`, GX + cols * (S + 3) - 3, GY - 12, { a: 'r', c: PAL.dim, sh: false });
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, it = g.inv[k], x = GX + i * (S + 3), y = GY + j * (S + 3), hov = inside(m, x, y, S, S);
    itemCell(ctx, x, y, S, it, icons, hov);
    if (hov && it) { hoverItem = it; hoverAct = { type: 'equip', k }; }
  }
  T(ctx, 'LMB equip   RMB salvage   I close', X + PW / 2, Y + PH - 26, { a: 'c', c: '#7a7184', sh: false });
  if (hoverItem) tooltip(ctx, W, H, hoverItem, m.x, m.y, hoverAct.type === 'equip' ? g.equip[hoverItem.slot] : null);
  return hoverAct;
}

// ---------------------------------------------------------------- ECHO PERK CARDS
export function drawPerks(ctx, W, H, g) {
  const pc = g.perkChoice, k = Math.min(1, pc.t / 0.25), m = g.input.mouse;
  dim(ctx, W, H, 0.7 * k);
  T(ctx, 'A Memory Returns', W / 2, 34, { a: 'c', f: 'T', c: PAL.text });
  divider(ctx, W / 2 - 70, 54, 140);
  T(ctx, `Level ${g.profile.level}  -  Choose an Echo`, W / 2, 60, { a: 'c', c: PAL.gold, sh: false });
  const CW = 150, CH = 210, gap = 14, x0 = Math.round(W / 2 - (CW * 3 + gap * 2) / 2); pc.hover = -1;
  pc.options.forEach((o, i) => {
    const d = Math.max(0, Math.min(1, (pc.t - i * 0.07) / 0.2)); if (d <= 0) return;
    const x = x0 + i * (CW + gap), hov = inside(m, x, 76, CW, CH); if (hov) pc.hover = i;
    const y = 76 + Math.round((1 - d) * 40) - (hov ? 4 : 0);
    const inn = panel(ctx, x, y, CW, CH, { skull: true });
    // icon medallion
    const cx = x + CW / 2, cy = y + 74;
    for (let r = 24; r > 0; r -= 2) { ctx.fillStyle = `rgba(189,138,240,${(hov ? 0.06 : 0.035) * (24 - r) / 4})`; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }
    plate(ctx, cx - 21, cy - 21, 42, 42, { hot: hov, fill: hov ? '#3a2448' : '#24162c' });
    const ic = g.iconCanvases[o.icon]; if (ic) ctx.drawImage(ic, Math.round(cx - ic.width / 2), Math.round(cy - ic.height / 2));
    T(ctx, o.name, cx, y + 104, { a: 'c', f: 'b', c: o.cursed ? PAL.red : hov ? PAL.gold : PAL.violet });
    if (o.tag) T(ctx, o.tag, cx, y + 92, { a: 'c', c: o.cursed ? PAL.red : PAL.dim, sh: false });
    divider(ctx, cx - 40, y + 116, 80);
    wrap(o.desc, CW - 44).forEach((l, li) => T(ctx, l, cx, y + 124 + li * 10, { a: 'c', c: PAL.text, sh: false }));
    const owned = g.profile.perks.filter((p) => p === o.id).length;
    if (owned) T(ctx, `Owned ${owned}`, cx, y + CH - 46, { a: 'c', c: PAL.dim, sh: false });
    plate(ctx, cx - 9, y + CH - 34, 18, 14, { hot: hov, rivets: false });
    T(ctx, String(i + 1), cx, y + CH - 30, { a: 'c', f: 'b', c: PAL.gold, o: null });
  });
}

// ---------------------------------------------------------------- TOWN BUILDING PANEL
export function drawBuildingPanel(ctx, W, H, g, b, L, MAX, COSTS) {
  const pr = g.profile, PW = 300, PH = 196, x = Math.round(W / 2 - PW / 2), y = Math.round(H / 2 - PH / 2) - 26;
  const inn = panel(ctx, x, y, PW, PH);
  T(ctx, L ? b.name : 'Ruins of the ' + b.name.split(' ').slice(-1)[0], W / 2, inn.iy - 6, { a: 'c', f: 'b', c: PAL.gold });
  T(ctx, L ? `${b.keeper}   -   Level ${L} / ${MAX}` : 'Abandoned', W / 2, inn.iy + 5, { a: 'c', c: PAL.dim, sh: false });
  const line = L ? b.lines[Math.floor(g.t / 6) % b.lines.length] : 'Rubble, ivy and silence. It could live again.';
  wrap('"' + line + '"', inn.iw - 10).slice(0, 3).forEach((l, i) => T(ctx, l, W / 2, inn.iy + 19 + i * 10, { a: 'c', c: PAL.text, sh: false }));
  divider(ctx, inn.ix + 20, inn.iy + 52, inn.iw - 40, '#e0b56c');
  if (L) T(ctx, 'Now: ' + b.bonus(L), W / 2, inn.iy + 60, { a: 'c', c: PAL.green, sh: false });
  let act = false;
  if (L < MAX) {
    const c = COSTS[L], ok = pr.gold >= c.gold && pr.shards >= c.shards;
    T(ctx, (L ? 'Next: ' : 'Rebuild: ') + b.bonus(L + 1), W / 2, inn.iy + 72, { a: 'c', c: PAL.violet, sh: false });
    T(ctx, `${c.gold} gold`, W / 2 - 50, inn.iy + 86, { a: 'c', c: pr.gold >= c.gold ? PAL.gold : PAL.red });
    T(ctx, `${c.shards} shards`, W / 2 + 50, inn.iy + 86, { a: 'c', c: pr.shards >= c.shards ? PAL.violet : PAL.red });
    const bx = W / 2 - 70, by = inn.iy + 98, m = g.input.mouse, hov = inside(m, bx, by, 140, 19);
    const err = g.panel.err > 0 && Math.floor(g.t * 20) % 2;
    button(ctx, bx, by, 140, 19, (L ? 'Upgrade' : 'Rebuild') + '   [E]', { hover: hov || err, disabled: !ok });
    act = hov;
  } else T(ctx, 'Fully restored', W / 2, inn.iy + 80, { a: 'c', f: 'b', c: PAL.gold });
  T(ctx, 'Esc close', x + PW - 34, y + PH - 24, { a: 'r', c: '#6a6074', sh: false });
  return act;
}

// interaction prompt floating above a world object
export function prompt(ctx, x, y, label) {
  const w = TW(label) + 26; plate(ctx, x - w / 2, y, w, 15, { rivets: false });
  plate(ctx, x - w / 2 + 3, y + 2, 11, 11, { rivets: false, hot: true, fill: '#5e3c22' });
  T(ctx, 'E', x - w / 2 + 8.5, y + 4, { a: 'c', f: 'b', c: PAL.gold, o: null });
  T(ctx, label, x - w / 2 + 18, y + 4, { c: PAL.text });
}
