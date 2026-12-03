// HUD and menus, drawn on the native-resolution HUD canvas with the bitmap font: masks, silk spool,
// rosaries, prompts, zone and boss title cards, ability cinematics, dialogue, shop, pause and the map.
import { text, wrap, textWidth } from '../gfx/font.js';
import { T } from '../world/room.js';
import { sfx } from '../core/audio.js';
import { writeSave } from '../world/world.js';

const ZC = { mossbound: '#8fae55', cinderwick: '#e0a24a', fungal: '#d27aa0', cistern: '#4fb3a2', catacombs: '#9a6fd0', archive: '#a9d2ea' };
const NEEDLE_COST = [120, 300, 600, 1000];

export class HUD {
  constructor(game) { this.g = game; this.bump = 0; this.hurtT = 0; this.pauseSel = 0; this.silkShow = 0; this.mapCache = null; }
  draw(c, dt) {
    const g = this.g; c.clearRect(0, 0, 960, 540); this.bump = Math.max(0, this.bump - dt); this.hurtT = Math.max(0, this.hurtT - dt);
    if (g.titleMode) { g.titleDraw && g.titleDraw(c, dt); return; }
    const sv = g.save;
    // ---- silk spool ----
    const sx = 40, sy = 44, R = 22; const mx = sv.silkMax || 99; this.silkShow += (sv.silk - this.silkShow) * Math.min(1, dt * 10);
    c.fillStyle = '#07060a'; this.disc(c, sx, sy, R + 3); c.fillStyle = '#e8e2d2'; this.ring(c, sx, sy, R + 2, 2);
    c.fillStyle = '#15121c'; this.disc(c, sx, sy, R);
    const lvl = this.silkShow / mx; const top = sy + R - lvl * 2 * R;
    for (let y = Math.ceil(sy - R); y <= sy + R; y++) { if (y < top) continue; const w = Math.floor(Math.sqrt(Math.max(0, R * R - (y - sy) * (y - sy)))); const wave = Math.sin(y * 0.6 + g.time * 3) > 0.6 && y < top + 2; c.fillStyle = sv.silk >= 33 ? (y < top + 3 ? '#ffffff' : '#d9d2f0') : (y < top + 3 ? '#cfc8e0' : '#8f88a8'); c.fillRect(sx - w, y, w * 2 + (wave ? 1 : 0), 1); }
    for (let k = 1; k < 3; k++) { const yy = Math.round(sy + R - (33 * k / mx) * 2 * R); c.fillStyle = '#07060a'; c.fillRect(sx - R, yy, 5, 1); c.fillRect(sx + R - 5, yy, 5, 1); }
    // spool spokes
    c.fillStyle = '#07060a'; c.fillRect(sx - 1, sy - R - 6, 3, 6); c.fillStyle = '#e8e2d2'; c.fillRect(sx, sy - R - 5, 1, 4);
    if (sv.silk >= 33) { c.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.2 * Math.sin(g.time * 6)) + ')'; this.ring(c, sx, sy, R + 5, 1); }
    // ---- masks ----
    for (let i = 0; i < sv.maxMasks; i++) { const x = 74 + i * 19, y = 22; const full = i < sv.masks; this.mask(c, x, y, full, this.hurtT > 0 && i === sv.masks); }
    // ---- rosaries + shards ----
    const ry = 52; this.bead(c, 78, ry + 3); text(c, String(sv.rosaries), 88, ry, { sc: 1, col: this.bump > 0 ? '#ffffff' : '#f0d9a0', shadow: '#000000' });
    const sx2 = 88 + textWidth(String(sv.rosaries)) + 14; c.fillStyle = '#c8d8e8'; c.fillRect(sx2, ry + 1, 2, 5); c.fillRect(sx2 - 1, ry + 2, 4, 3); text(c, String(sv.shards), sx2 + 6, ry, { col: '#c8d8e8', shadow: '#000000' });
    // ability glyphs
    const ab = ['dash', 'walljump', 'doublejump', 'grapple', 'bow', 'spell']; const ac = { dash: '#7fd4ff', walljump: '#c8f08a', doublejump: '#f0f0ff', grapple: '#c79cf0', bow: '#ffc46b', spell: '#8ff7e8' };
    let ax = 78; for (const a of ab) { if (!sv.abilities[a]) continue; c.fillStyle = '#07060a'; c.fillRect(ax - 1, 66, 9, 9); c.fillStyle = ac[a]; c.fillRect(ax, 67, 7, 7); c.fillStyle = '#07060a'; c.fillRect(ax + 2, 69, 3, 3); ax += 11; }
    // needle level
    text(c, 'NEEDLE ' + ['I', 'II', 'III', 'IV', 'V'][sv.needle || 0], 78, 80, { col: '#9a9488', shadow: '#000000' });
    // ---- prompt ----
    if (g.prompt && !g.dialog && !g.shop && !g.cinematic) { const p = g.prompt; const x = p.x * T - g.R.camX, y = 540 - (p.y * T - g.R.camY); this.promptBox(c, x, y, p.label); }
    // ---- boss bar (thin, bottom) ----
    if (g.boss && !g.boss.dead && g.boss.state !== 'intro') { const b = g.boss; const w = 360, x = 480 - w / 2, y = 510; c.fillStyle = '#07060a'; c.fillRect(x - 2, y - 2, w + 4, 7); c.fillStyle = '#3a2430'; c.fillRect(x, y, w, 3); c.fillStyle = '#e8e2d2'; c.fillRect(x, y, Math.round(w * Math.max(0, b.hp / b.maxHp)), 3); text(c, b.name, 480, y - 12, { align: 'center', col: '#d8d0c0', shadow: '#000000' }); }
    // ---- title cards ----
    if (g.card) this.drawCard(c, g.card);
    if (g.toast) { const t = g.toast; const a = Math.min(1, t.t * 5, (t.dur - t.t) * 3); c.globalAlpha = Math.max(0, a); text(c, t.text, 480, t.big ? 150 : 430, { align: 'center', sc: t.big ? 3 : 2, col: '#f2ead8', outline: '#07060a' }); c.globalAlpha = 1; }
    if (g.cinematic) this.drawCinematic(c, g.cinematic);
    if (g.dialog) this.drawDialog(c, g.dialog);
    if (g.shop) this.drawShop(c);
    if (g.mode === 'pause') this.drawPause(c);
    if (g.mode === 'map') this.drawMap(c);
  }
  disc(c, x, y, r) { for (let yy = -r; yy <= r; yy++) { const w = Math.floor(Math.sqrt(r * r - yy * yy)); c.fillRect(x - w, y + yy, w * 2 + 1, 1); } }
  ring(c, x, y, r, w) { for (let a = 0; a < 360; a += 2) { const xx = Math.round(x + Math.cos(a * Math.PI / 180) * r), yy = Math.round(y + Math.sin(a * Math.PI / 180) * r); c.fillRect(xx, yy, w, w); } }
  mask(c, x, y, full, crack) {   // a small bone mask: rounded crown, two eye holes, pointed chin
    const rows = ['00111100', '01111110', '11111111', '11111111', '11011011', '11011011', '11111111', '01111110', '01111110', '00111100', '00011000'];
    c.fillStyle = '#07060a'; for (let r = 0; r < rows.length; r++) for (let k = 0; k < 8; k++) if (rows[r][k] === '1') c.fillRect(x + k * 2 - 1, y + r * 2 - 1, 4, 4);
    for (let r = 0; r < rows.length; r++) for (let k = 0; k < 8; k++) if (rows[r][k] === '1') { c.fillStyle = full ? (r < 2 ? '#ffffff' : '#ece6d6') : crack ? '#ffffff' : '#2a2632'; c.fillRect(x + k * 2, y + r * 2, 2, 2); }
    if (full) { c.fillStyle = '#c4bca8'; c.fillRect(x + 2, y + 16, 12, 2); }
  }
  bead(c, x, y) { c.fillStyle = '#07060a'; c.fillRect(x - 3, y - 3, 7, 7); c.fillStyle = '#e8b04a'; c.fillRect(x - 2, y - 2, 5, 5); c.fillStyle = '#fff0b8'; c.fillRect(x - 1, y - 1, 2, 2); }
  promptBox(c, x, y, label) {
    const w = textWidth(label) + 18; const bx = Math.round(x - w / 2), by = Math.round(y - 26);
    c.fillStyle = 'rgba(7,6,10,0.85)'; c.fillRect(bx, by, w, 15); c.fillStyle = '#e8e2d2'; c.fillRect(bx, by, w, 1); c.fillRect(bx, by + 14, w, 1);
    c.fillStyle = '#f0d9a0'; c.fillRect(bx + 5, by + 9, 5, 1); c.fillRect(bx + 6, by + 8, 3, 1); c.fillRect(bx + 7, by + 7, 1, 1);
    text(c, label, bx + 13, by + 4, { col: '#f2ead8' });
  }
  ornament(c, cx, y, w, col) { c.fillStyle = col; c.fillRect(cx - w, y, w * 2, 1); c.fillRect(cx - 3, y - 3, 7, 7); c.fillStyle = '#07060a'; c.fillRect(cx - 1, y - 1, 3, 3); c.fillStyle = col; c.fillRect(cx - w - 4, y - 1, 3, 3); c.fillRect(cx + w + 2, y - 1, 3, 3); }
  drawCard(c, k) {
    const a = Math.max(0, Math.min(1, k.t * 1.6, (k.dur - k.t) * 1.5)); c.globalAlpha = a;
    if (k.boss) { text(c, k.pre || '', 480, 352, { align: 'center', sc: 2, col: '#d8d0c0', outline: '#07060a' }); text(c, k.title, 480, 372, { align: 'center', sc: 4, col: '#ffffff', outline: '#07060a' }); this.ornament(c, 480, 412, 150, '#d8d0c0'); if (k.sub) text(c, k.sub.toUpperCase(), 480, 424, { align: 'center', sc: 1, col: '#b8b0a0', outline: '#07060a' }); }
    else { this.ornament(c, 480, 122, 120, '#e8e2d2'); text(c, k.title, 480, 134, { align: 'center', sc: 4, col: '#f6f0e2', outline: '#07060a' }); this.ornament(c, 480, 174, 120, '#e8e2d2'); if (k.sub) text(c, k.sub.toUpperCase(), 480, 184, { align: 'center', col: '#c8c0b0', outline: '#07060a' }); }
    c.globalAlpha = 1;
  }
  drawCinematic(c, k) {
    const a = Math.max(0, Math.min(1, (k.t - 0.6) * 2, (k.dur - k.t) * 2)); if (a <= 0) return; c.globalAlpha = a;
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, 150, 960, 140);
    if (k.kind === 'grant') text(c, 'YOU HAVE GAINED', 480, 166, { align: 'center', col: '#c8c0b0' });
    text(c, k.title, 480, 184, { align: 'center', sc: 4, col: '#ffffff', outline: '#07060a' }); this.ornament(c, 480, 224, 160, '#e8e2d2');
    const lines = wrap(k.sub, 560); lines.forEach((l, i) => text(c, l, 480, 236 + i * 12, { align: 'center', col: '#e2dacb' }));
    if (k.key) text(c, 'PRESS  ' + k.key, 480, 266, { align: 'center', col: '#f0d9a0' });
    c.globalAlpha = 1;
  }
  panel(c, x, y, w, h) { c.fillStyle = 'rgba(8,7,12,0.92)'; c.fillRect(x, y, w, h); c.fillStyle = '#e8e2d2'; c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h); c.fillStyle = '#07060a'; c.fillRect(x + 2, y + 2, w - 4, 1); for (const [px, py] of [[x, y], [x + w - 5, y], [x, y + h - 5], [x + w - 5, y + h - 5]]) { c.fillStyle = '#e8e2d2'; c.fillRect(px, py, 5, 5); c.fillStyle = '#07060a'; c.fillRect(px + 1, py + 1, 3, 3); } }
  drawDialog(c, d) {
    const w = 560, h = 74, x = 480 - w / 2, y = 400; this.panel(c, x, y, w, h);
    text(c, d.who || '', x + 16, y + 10, { col: '#f0d9a0' });
    wrap(d.lines[d.i] || '', w - 32).forEach((l, i) => text(c, l, x + 16, y + 26 + i * 12, { col: '#f2ead8' }));
    if (Math.floor(this.g.time * 3) % 2) text(c, '>', x + w - 18, y + h - 14, { col: '#f0d9a0' });
  }
  shopItems() { const sv = this.g.save; const lvl = sv.needle || 0; const items = []; if (lvl < 4) items.push({ id: 'needle', name: 'Hone the Needle  (' + ['I', 'II', 'III', 'IV', 'V'][lvl] + ' > ' + ['I', 'II', 'III', 'IV', 'V'][lvl + 1] + ')', cost: NEEDLE_COST[lvl], desc: 'Needle damage ' + [5, 9, 13, 17, 21][lvl] + ' > ' + [5, 9, 13, 17, 21][lvl + 1] + '.' }); items.push({ id: 'shard', name: 'Mask Shard', cost: 220, desc: 'Three shards form a new mask.' }); items.push({ id: 'leave', name: 'Leave', cost: 0, desc: '' }); return items; }
  drawShop(c) {
    const items = this.shopItems(); const s = this.g.shop; const w = 420, h = 40 + items.length * 18 + 30, x = 480 - w / 2, y = 150; this.panel(c, x, y, w, h);
    text(c, 'WARES', 480, y + 12, { align: 'center', sc: 2, col: '#f0d9a0' });
    items.forEach((it, i) => { const yy = y + 40 + i * 18; const sel = i === s.sel; if (sel) { c.fillStyle = 'rgba(232,226,210,0.12)'; c.fillRect(x + 8, yy - 4, w - 16, 15); text(c, '>', x + 14, yy, { col: '#f0d9a0' }); } text(c, it.name, x + 26, yy, { col: sel ? '#ffffff' : '#b8b0a0' }); if (it.cost) { const ok = this.g.save.rosaries >= it.cost; this.bead(c, x + w - 70, yy + 3); text(c, String(it.cost), x + w - 60, yy, { col: ok ? '#f0d9a0' : '#7a5a4a' }); } });
    const it = items[s.sel]; if (it && it.desc) text(c, it.desc, 480, y + h - 18, { align: 'center', col: '#c8c0b0' });
  }
  shopInput(inp) {
    const items = this.shopItems(); const s = this.g.shop; const sv = this.g.save;
    if (inp.hit('down')) { s.sel = (s.sel + 1) % items.length; sfx('ui'); } if (inp.hit('up')) { s.sel = (s.sel + items.length - 1) % items.length; sfx('ui'); }
    if (inp.hit('pause') || inp.hit('dash')) { this.g.shop = null; return; }
    if (inp.hit('jump') || inp.hit('attack') || inp.hit('confirm')) {
      const it = items[s.sel]; if (it.id === 'leave') { this.g.shop = null; sfx('ui'); return; }
      if (sv.rosaries < it.cost) { sfx('hurt'); return; }
      sv.rosaries -= it.cost; sfx('uiOk');
      if (it.id === 'needle') { sv.needle = (sv.needle || 0) + 1; this.g.toast = { text: 'NEEDLE HONED  -  DAMAGE ' + [5, 9, 13, 17, 21][sv.needle], t: 0, dur: 2.4 }; }
      else { sv.maskShards = (sv.maskShards || 0) + 1; if (sv.maskShards >= 3) { sv.maskShards = 0; sv.maxMasks++; sv.masks = sv.maxMasks; } }
      writeSave(sv); s.sel = Math.min(s.sel, this.shopItems().length - 1);
    }
  }
  drawPause(c) {
    c.fillStyle = 'rgba(4,3,8,0.7)'; c.fillRect(0, 0, 960, 540); const w = 380, h = 300, x = 480 - w / 2, y = 120; this.panel(c, x, y, w, h);
    text(c, 'PAUSED', 480, y + 16, { align: 'center', sc: 3, col: '#f6f0e2' }); this.ornament(c, 480, y + 48, 120, '#e8e2d2');
    const opts = ['RESUME', 'MAP', 'QUIT TO TITLE']; opts.forEach((o, i) => { const sel = i === this.pauseSel; text(c, (sel ? '> ' : '  ') + o, 480, y + 66 + i * 16, { align: 'center', col: sel ? '#ffffff' : '#a8a090' }); });
    const ctl = ['MOVE  ARROWS / WASD', 'JUMP  SPACE / Z', 'ATTACK  J / X   (HOLD UP OR DOWN TO AIM)', 'DASH  K / SHIFT', 'FOCUS (HEAL)  HOLD R / Q', 'SPELL  L / F      BOW  I / V', 'TETHER  E / U      MAP  M / TAB', 'INTERACT  UP'];
    ctl.forEach((l, i) => text(c, l, 480, y + 130 + i * 14, { align: 'center', col: '#8f887a' }));
    const sv = this.g.save; text(c, 'RELICS ' + Object.keys(sv.tokens).length + '/5    DEATHS ' + sv.deaths + '    TIME ' + Math.floor(sv.time / 60) + 'M', 480, y + h - 20, { align: 'center', col: '#c8c0b0' });
  }
  pauseInput(inp) {
    if (inp.hit('down')) { this.pauseSel = (this.pauseSel + 1) % 3; sfx('ui'); } if (inp.hit('up')) { this.pauseSel = (this.pauseSel + 2) % 3; sfx('ui'); }
    if (inp.hit('pause')) { this.g.mode = 'play'; return; }
    if (inp.hit('jump') || inp.hit('attack') || inp.hit('confirm')) { sfx('uiOk'); if (this.pauseSel === 0) this.g.mode = 'play'; else if (this.pauseSel === 1) this.g.mode = 'map'; else { this.g.mode = 'play'; this.g.onQuit && this.g.onQuit(); } }
  }
  drawMap(c) {
    const g = this.g; const sv = g.save; c.fillStyle = 'rgba(6,5,9,0.94)'; c.fillRect(0, 0, 960, 540);
    const rooms = g.world.data.rooms; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of rooms) { if (!r.rect) continue; x0 = Math.min(x0, r.rect.x); y0 = Math.min(y0, r.rect.y); x1 = Math.max(x1, r.rect.x + r.rect.w); y1 = Math.max(y1, r.rect.y + r.rect.h); }
    const cw = Math.floor(Math.min(900 / (x1 - x0), 11)), ch = Math.floor(Math.min(440 / (y1 - y0), 9)); const ox = Math.floor(480 - (x1 - x0) * cw / 2), oy = Math.floor(280 - (y1 - y0) * ch / 2);
    text(c, 'VESPER REACH', 480, 18, { align: 'center', sc: 2, col: '#f6f0e2' }); this.ornament(c, 480, 40, 120, '#e8e2d2');
    for (const r of rooms) {
      if (!r.rect || !sv.visited[r.id]) continue; const x = ox + (r.rect.x - x0) * cw, y = oy + (r.rect.y - y0) * ch, w = r.rect.w * cw, h = r.rect.h * ch;
      c.fillStyle = '#07060a'; c.fillRect(x, y, w, h); c.fillStyle = ZC[r.zone] || '#888'; c.globalAlpha = 0.55; c.fillRect(x + 1, y + 1, w - 2, h - 2); c.globalAlpha = 1; c.fillStyle = ZC[r.zone] || '#888'; c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h);
      if (r.bench) { c.fillStyle = '#ffd27a'; c.fillRect(x + Math.floor(w / 2) - 1, y + Math.floor(h / 2) - 1, 3, 3); }
      if (r.id === g.room.id && Math.floor(g.time * 4) % 2) { c.fillStyle = '#ffffff'; c.fillRect(x + 1, y + 1, w - 2, h - 2); }
    }
    let lx = 120; for (const [z, col] of Object.entries(ZC)) { const zz = g.world.zones.get(z); c.fillStyle = col; c.fillRect(lx, 512, 8, 8); text(c, zz ? zz.name : z, lx + 12, 513, { col: '#c8c0b0' }); lx += textWidth(zz ? zz.name : z) + 32; }
  }
}
