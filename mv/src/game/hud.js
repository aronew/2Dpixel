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
    // ---- silk vessel: bone frame with a crown and hooks, liquid silk with a glass glint ----
    const sx = 46, sy = 48, R = 24; const mx = sv.silkMax || 99; this.silkShow += (sv.silk - this.silkShow) * Math.min(1, dt * 10);
    const full = sv.silk >= 33; const BONE = '#ece4d0', BONED = '#9c937f', INK = '#07060a';
    // arm under the masks
    c.fillStyle = INK; c.fillRect(sx + R - 2, 31, 118 + sv.maxMasks * 4, 6); c.fillStyle = BONED; c.fillRect(sx + R, 33, 114 + sv.maxMasks * 4, 2); c.fillStyle = BONE; c.fillRect(sx + R, 33, 114 + sv.maxMasks * 4, 1);
    const armEnd = sx + R + 114 + sv.maxMasks * 4; c.fillStyle = INK; c.fillRect(armEnd - 1, 29, 7, 10); c.fillStyle = BONE; c.fillRect(armEnd, 30, 5, 8); c.fillStyle = INK; c.fillRect(armEnd + 1, 32, 3, 4);
    // frame
    c.fillStyle = INK; this.disc(c, sx, sy, R + 6);
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const hx = sx + dx * (R + 3), hy = sy + dy * (R + 3); c.fillStyle = INK; c.fillRect(hx - 3, hy - 3, 7, 7); c.fillStyle = BONE; c.fillRect(hx - 2, hy - 2, 5, 5); c.fillStyle = INK; c.fillRect(hx - 1 + dx, hy - 1 + dy, 2, 2); }
    // crown spikes
    c.fillStyle = INK; for (const [ox, h] of [[-8, 7], [0, 11], [8, 7]]) for (let k = 0; k < h + 2; k++) { const w = Math.max(1, Math.round((h + 2 - k) / 2.2)); c.fillRect(sx + ox - w, sy - R - 4 - k, w * 2 + 1, 1); }
    c.fillStyle = BONE; for (const [ox, h] of [[-8, 7], [0, 11], [8, 7]]) for (let k = 0; k < h; k++) { const w = Math.max(0, Math.round((h - k) / 2.6)); c.fillRect(sx + ox - w, sy - R - 4 - k, w * 2 + 1, 1); }
    c.fillStyle = full ? '#ffffff' : '#c9c0e6'; c.fillRect(sx - 1, sy - R - 10, 3, 3);
    // hanging needle tip
    c.fillStyle = INK; for (let k = 0; k < 12; k++) { const w = Math.max(1, Math.round((12 - k) / 3)); c.fillRect(sx - w, sy + R + 3 + k, w * 2 + 1, 1); }
    c.fillStyle = BONE; for (let k = 0; k < 10; k++) { const w = Math.max(0, Math.round((10 - k) / 4)); c.fillRect(sx - w, sy + R + 4 + k, w * 2 + 1, 1); }
    c.fillStyle = BONED; this.ring(c, sx, sy, R + 3, 2); c.fillStyle = BONE; this.ring(c, sx, sy, R + 3, 1);
    c.fillStyle = INK; this.ring(c, sx, sy, R + 1, 1);
    c.fillStyle = '#120f19'; this.disc(c, sx, sy, R);
    // liquid silk
    const lvl = this.silkShow / mx; const top = sy + R - lvl * 2 * R;
    for (let y = Math.ceil(sy - R); y <= sy + R; y++) {
      const w = Math.floor(Math.sqrt(Math.max(0, R * R - (y - sy) * (y - sy)))); if (w <= 0) continue;
      for (let x = sx - w; x <= sx + w; x++) {
        const surf = top + Math.sin(x * 0.45 + g.time * 3.2) * 1.2; if (y < surf) continue;
        const depth = (y - surf) / (2 * R); const dy = (y - sy) / R, dx = (x - sx) / R;
        const ramp = full ? ['#fff8ff', '#e4cfff', '#b897f2', '#8a66d6', '#5c41a8', '#3a2873'] : ['#e9defa', '#b9a4e0', '#8e74c4', '#6a52a0', '#4a3a7a', '#2e2452'];   // deep glowing silk, bright meniscus
        const k = depth < 0.05 ? 0 : Math.min(5, 1 + Math.floor((depth * 2.2 + Math.max(0, dx) * 0.6 + dy * 0.35) * 2.4));
        let col = ramp[Math.max(1, k) - (depth < 0.05 ? 1 : 0)];
        if (((x * 7 + y * 13 + Math.floor(g.time * 4)) % 97) === 0 && depth > 0.1) col = '#ffffff';   // a few sparks suspended in the silk
        c.fillStyle = col; c.fillRect(x, y, 1, 1);
      }
    }
    // idle silk threads drifting inside the vessel
    for (let i = 0; i < 3; i++) { const ph = g.time * (0.6 + i * 0.25) + i * 2.1; for (let k = 0; k < 26; k++) { const t = k / 26 * Math.PI * 2; const rr = (R - 6) * (0.45 + 0.4 * Math.sin(t * 2 + ph)); const xx = Math.round(sx + Math.cos(t + ph) * rr), yy = Math.round(sy + Math.sin(t + ph) * rr * 0.8); if (yy < top) { c.fillStyle = k % 3 === 0 ? 'rgba(220,214,250,0.55)' : 'rgba(160,150,200,0.35)'; c.fillRect(xx, yy, 1, 1); } } }
    for (let k = 1; k < 3; k++) { const yy = Math.round(sy + R - (33 * k / mx) * 2 * R); c.fillStyle = INK; c.fillRect(sx - R, yy, 4, 1); c.fillRect(sx + R - 3, yy, 4, 1); }
    // glass glint
    c.fillStyle = 'rgba(255,255,255,0.55)'; for (let a = 200; a < 250; a += 4) { const xx = Math.round(sx + Math.cos(a * Math.PI / 180) * (R - 4)), yy = Math.round(sy + Math.sin(a * Math.PI / 180) * (R - 4)); c.fillRect(xx, yy, 1, 1); }
    c.fillRect(sx - 14, sy - 10, 2, 2);
    if (full) { c.fillStyle = 'rgba(255,255,255,' + (0.3 + 0.25 * Math.sin(g.time * 6)) + ')'; this.ring(c, sx, sy, R + 8, 1); }
    // ---- masks on the arm ----
    for (let i = 0; i < sv.maxMasks; i++) { const x = sx + R + 12 + i * 21, y = 14; const fullM = i < sv.masks; this.mask(c, x, y, fullM, this.hurtT > 0 && i === sv.masks); }
    // ---- rosaries + shards ----
    const ry = 46; const rx = sx + R + 14;
    { // an ink plate with bone hairlines and a pointed tail carries the counters and ability glyphs
      let pw = 14 + textWidth(String(sv.rosaries)) * 2; if (sv.shards > 0) pw += 20 + textWidth(String(sv.shards)) * 2;
      const nab = ['dash', 'walljump', 'doublejump', 'grapple', 'bow', 'spell'].filter((a) => sv.abilities[a]).length; pw = Math.max(pw, nab * 13 + 2) + 10;
      const x0 = rx - 9, y0 = ry - 5, h = 38;
      c.fillStyle = 'rgba(9,7,13,0.78)'; c.fillRect(x0, y0, pw, h); for (let k = 0; k < h / 2; k++) { c.fillRect(x0 + pw + k * 0, y0 + k, Math.round(k * 0.5), 1); c.fillRect(x0 + pw, y0 + h - 1 - k, Math.round(k * 0.5), 1); }
      c.fillStyle = BONED; c.fillRect(x0, y0, pw, 1); c.fillRect(x0, y0 + h - 1, pw, 1);
      for (let k = 0; k < h / 2; k++) { const xx = x0 + pw + Math.round(k * 0.5); c.fillRect(xx, y0 + k, 1, 1); c.fillRect(xx, y0 + h - 1 - k, 1, 1); }
      c.fillStyle = BONE; c.fillRect(x0 + 2, y0, Math.round(pw * 0.6), 1);
      c.fillStyle = INK; c.fillRect(x0, y0 + 20, pw - 2, 1); c.fillStyle = 'rgba(232,220,190,0.18)'; c.fillRect(x0 + 3, y0 + 21, pw - 8, 1);
    }
    this.bead(c, rx, ry + 4); text(c, String(sv.rosaries), rx + 9, ry, { sc: 2, col: this.bump > 0 ? '#ffffff' : '#f2dca4', outline: INK });
    if (sv.shards > 0) { const sx2 = rx + 14 + textWidth(String(sv.rosaries)) * 2 + 12; this.shard(c, sx2, ry + 5); text(c, String(sv.shards), sx2 + 9, ry, { sc: 2, col: '#cfe0f0', outline: INK }); }
    // ability glyphs: small bone diamonds with a coloured core
    const ab = ['dash', 'walljump', 'doublejump', 'grapple', 'bow', 'spell']; const ac = { dash: '#7fd4ff', walljump: '#c8f08a', doublejump: '#f0f0ff', grapple: '#c79cf0', bow: '#ffc46b', spell: '#8ff7e8' };
    let ax = rx + 2; for (const a of ab) { if (!sv.abilities[a]) continue; this.diamond(c, ax, 72, 5, INK); this.diamond(c, ax, 72, 4, BONED); this.diamond(c, ax, 72, 3, ac[a]); c.fillStyle = '#ffffff'; c.fillRect(ax - 1, 70, 1, 1); ax += 13; }
    // ---- prompt ----
    if (g.prompt && !g.dialog && !g.shop && !g.cinematic) { const p = g.prompt; const x = p.x * T - g.R.camX, y = 540 - (p.y * T - g.R.camY); this.promptBox(c, x, y, p.label); }
    // ---- boss bar (bottom) ----
    if (g.boss && !g.boss.dead && g.boss.state !== 'intro') this.bossBar(c, g.boss, dt); else this.trail = null;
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
  diamond(c, x, y, r, col) { c.fillStyle = col; for (let k = -r; k <= r; k++) { const w = r - Math.abs(k); c.fillRect(x - w, y + k, w * 2 + 1, 1); } }
  shard(c, x, y) {   // a faceted crystal shard: wide enough that it never reads as a digit
    const rows = [[0, 0], [-1, 1], [-2, 1], [-3, 2], [-3, 3], [-3, 3], [-3, 3], [-2, 3], [-2, 2], [-1, 2], [-1, 1], [0, 1]];
    rows.forEach(([a, b], i) => { c.fillStyle = '#07060a'; c.fillRect(x + a - 1, y - 6 + i, b - a + 3, 1); });
    c.fillStyle = '#07060a'; c.fillRect(x - 1, y - 7, 3, 1); c.fillRect(x, y + 6, 2, 1);
    rows.forEach(([a, b], i) => { for (let xx = a; xx <= b; xx++) { c.fillStyle = xx < 0 ? '#cfe6ff' : xx === 0 ? '#ffffff' : xx === 1 ? '#7fa6cc' : '#4f6f94'; if (i > 8 && xx <= 0) c.fillStyle = '#a9c8e8'; c.fillRect(x + xx, y - 6 + i, 1, 1); } });
  }
  bossBar(c, b, dt) {   // a sculpted bar: horned bone end caps, a studded double frame, layered blood fill with a pale chip trail, a framed name plate
    const w = 460, x = 480 - w / 2, y = 502, hgt = 9, INK = '#07060a', BONE = '#ece4d0', BONED = '#9c937f', BONEDD = '#5e5749';
    const f = Math.max(0, b.hp / b.maxHp); this.trail = this.trail == null ? f : Math.max(f, this.trail - dt * 0.35); if (this.trail > f && this.trailHold > 0) this.trailHold -= dt; if (f < (this.lastF ?? 1)) this.trailHold = 0.45; this.lastF = f; if (this.trailHold > 0) this.trail = Math.max(this.trail, this.trailPrev ?? this.trail); this.trailPrev = this.trail;
    // frame: ink slab, bone outer line, dark inner line, studs
    c.fillStyle = INK; c.fillRect(x - 7, y - 6, w + 14, hgt + 12);
    c.fillStyle = BONE; c.fillRect(x - 5, y - 4, w + 10, 1); c.fillStyle = BONED; c.fillRect(x - 5, y + hgt + 3, w + 10, 1); c.fillRect(x - 5, y - 4, 1, hgt + 8); c.fillRect(x + w + 4, y - 4, 1, hgt + 8);
    c.fillStyle = BONEDD; c.fillRect(x - 2, y - 2, w + 4, 1); c.fillRect(x - 2, y + hgt + 1, w + 4, 1);
    const G = '#f0d08a', GM = '#c4994a', GD = '#7a5a26';   // gilt, to match the HUD orb's frame
    c.fillStyle = GM; c.fillRect(x - 5, y - 4, w + 10, 1); c.fillStyle = G; for (let xx = x - 5; xx < x + w + 5; xx += 7) c.fillRect(xx, y - 4, 2, 1); c.fillStyle = GD; c.fillRect(x - 5, y + hgt + 3, w + 10, 1);
    for (let k = 1; k < 10; k++) { const sx = x + Math.round(w * k / 10); c.fillStyle = G; c.fillRect(sx - 1, y - 5, 3, 2); c.fillStyle = GD; c.fillRect(sx - 1, y + hgt + 3, 3, 2); }
    for (const side of [-1, 1]) for (const q of [0.12, 0.3]) {   // scrollwork curling off the rules: a gilt S on top, a darker one below
      const cx = 480 + side * w * (0.5 - q); const curl = [[0, 0], [1, -1], [2, -2], [3, -2], [4, -1], [4, 0], [3, 1], [2, 0]];
      for (const [dx, dy] of curl) { c.fillStyle = INK; c.fillRect(cx + side * dx - 1, y - 7 + dy - 1, 3, 3); }
      for (const [dx, dy] of curl) { c.fillStyle = G; c.fillRect(cx + side * dx, y - 7 + dy, 1, 1); c.fillStyle = GD; c.fillRect(cx - side * dx, y + hgt + 6 - dy, 1, 1); }
    }
    // fill
    c.fillStyle = '#1e0a0e'; c.fillRect(x, y, w, hgt);
    const tw0 = Math.round(w * this.trail); c.fillStyle = '#f3d6b4'; c.fillRect(x, y, tw0, hgt); c.fillStyle = '#c9a888'; c.fillRect(x, y + hgt - 2, tw0, 2);
    const fw = Math.round(w * f);
    const rows = ['#ff9a78', '#f05a4a', '#e2433f', '#d0343a', '#b8242c', '#a51e27', '#8e1822', '#76131c', '#5c0f17'];
    for (let r = 0; r < hgt; r++) { c.fillStyle = rows[r]; c.fillRect(x, y + r, fw, 1); }
    const sh = (this.g.time * 140) % (w + 60) - 30; c.fillStyle = 'rgba(255,214,190,0.5)'; for (let r = 1; r < hgt - 2; r++) { const xx = Math.round(sh - r * 2); if (xx > 0 && xx < fw - 6) c.fillRect(x + xx, y + r, 6, 1); }   // a glint that runs along the blood
    for (let k = 1; k < 4; k++) { c.fillStyle = INK; c.fillRect(x + Math.round(w * k / 4), y, 1, hgt); }
    // horned bone end caps
    for (const side of [-1, 1]) {
      const ex = side < 0 ? x - 12 : x + w + 12, ey = y + Math.floor(hgt / 2);
      this.diamond(c, ex, ey, 11, INK); this.diamond(c, ex, ey, 9, BONED); this.diamond(c, ex - side, ey - 1, 7, BONE); this.diamond(c, ex, ey, 4, INK); this.diamond(c, ex, ey, 2, '#e2433f');
      c.fillStyle = '#ffd0b8'; c.fillRect(ex - 1, ey - 1, 1, 1);
      for (let k = 0; k < 9; k++) { const hx = ex + side * (4 + k), hy = ey - 9 - Math.round(k * k * 0.12) + Math.round(k * 0.6); c.fillStyle = INK; c.fillRect(hx - 1, hy - 1, 3, 4); }   // a horn curling outward over each cap
      for (let k = 0; k < 8; k++) { const hx = ex + side * (4 + k), hy = ey - 9 - Math.round(k * k * 0.12) + Math.round(k * 0.6); c.fillStyle = k < 2 ? BONED : BONE; c.fillRect(hx, hy, 1, 2); }
    }
    { const cx = 480, cy = y + hgt + 6; this.diamond(c, cx, cy, 7, INK); this.diamond(c, cx, cy, 5, GM); this.diamond(c, cx - 1, cy - 1, 3, G); this.diamond(c, cx, cy, 2, '#e2433f'); c.fillStyle = '#ffd0b8'; c.fillRect(cx - 1, cy - 1, 1, 1); }   // a gilt crest set with a blood gem under the bar's centre
    // name plate: an ink slab with bone rules and pointed ends
    const nm = b.name.toUpperCase(); const tw = textWidth(nm) * 2; const px = 480 - tw / 2 - 18, pw = tw + 36, py = y - 30;
    c.fillStyle = INK; c.fillRect(px, py - 2, pw, 24); for (let k = 0; k < 12; k++) { c.fillRect(px - k, py - 2 + k, 1, 24 - k * 2); c.fillRect(px + pw - 1 + k, py - 2 + k, 1, 24 - k * 2); }
    c.fillStyle = BONE; c.fillRect(px, py - 1, pw, 1); c.fillStyle = BONED; c.fillRect(px, py + 20, pw, 1);   // the rules sit clear of the letters, so no line shows between words
    this.diamond(c, px - 5, py + 10, 3, BONE); this.diamond(c, px + pw + 4, py + 10, 3, BONE);
    text(c, nm, 480, py + 3, { align: 'center', sc: 2, col: '#f4ecdc', outline: INK });
    c.fillStyle = BONED; c.fillRect(px - 72, py + 10, 56, 1); c.fillRect(px + pw + 16, py + 10, 56, 1);
  }
  bead(c, x, y) { c.fillStyle = '#07060a'; this.disc(c, x, y, 5); c.fillStyle = '#9a6a22'; this.disc(c, x, y, 4); c.fillStyle = '#e8b04a'; this.disc(c, x - 1, y - 1, 3); c.fillStyle = '#fff0b8'; c.fillRect(x - 2, y - 3, 2, 2); c.fillStyle = '#07060a'; c.fillRect(x - 1, y - 9, 1, 4); c.fillStyle = '#c8b890'; c.fillRect(x, y - 9, 1, 3); }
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
    const sv = this.g.save; text(c, 'NEEDLE ' + ['I', 'II', 'III', 'IV', 'V'][sv.needle || 0] + '    RELICS ' + Object.keys(sv.tokens).length + '/5    DEATHS ' + sv.deaths + '    TIME ' + Math.floor(sv.time / 60) + 'M', 480, y + h - 20, { align: 'center', col: '#c8c0b0' });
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
