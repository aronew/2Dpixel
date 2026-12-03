// Procedural background detail layer, one per biome, drawn between the kit's mid and near layers: crisp
// architectural and natural silhouettes (colonnades and statues, giant mushrooms, aqueducts, shelf towers,
// ossuary arches with crystal clusters, chimneys and gears) in a tone between the two kit layers. The layer
// shader adds a lit top rim, so every shape reads as a material instead of a flat blob.
import { Raster } from './raster.js';
import { rng, mixc } from '../core/util.js';

const W = 1600, H = 940;

export function buildDetail(biome, feature, tone, seed) {
  const r = new Raster(W, H); const R = rng(seed);
  const c0 = [...tone.slice(0, 3), 255];
  const lit = [...mixc(tone, [255, 255, 255], 0.08), 255], dk = [...mixc(tone, [0, 0, 0], 0.14), 255];
  const clear = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; r.d[i + 3] = 0; };
  const clearRect = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) clear(x + i, y + j); };
  const clearEll = (cx, cy, rx, ry) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) clear(x, y); };
  const archOpening = (x, top, w, bottom, pointed) => {   // round or pointed arch cut out of a wall
    const rr = w / 2; clearRect(Math.round(x - rr), Math.round(top + rr), Math.round(w), Math.round(bottom - top - rr));
    if (pointed) { for (let y = 0; y <= rr * 1.3; y++) { const k = y / (rr * 1.3); const half = rr * Math.sqrt(1 - (1 - k) ** 2); clearRect(Math.round(x - half), Math.round(top + rr * 1.3 - (rr * 1.3 - y)) - Math.round(rr * 0.3), Math.round(half * 2), 1); } }
    else clearEll(x, top + rr, rr, rr);
  };
  const vines = (x0, x1, y, n, maxL) => { for (let i = 0; i < n; i++) { const x = Math.round(x0 + R() * (x1 - x0)); const L = 8 + R() * maxL; for (let k = 0; k < L; k++) r.px(x + Math.round(Math.sin(k * 0.2 + i) * 1.2), Math.round(y + k), c0, 1); if (R() < 0.5) r.ellipse(x, y + L, 2, 3, c0, 1); } };
  const column = (x, top, bottom, w) => { r.rect(x - w / 2, top, w, bottom - top, c0, 1); r.rect(x - w / 2 - 4, top - 6, w + 8, 6, c0, 1); r.rect(x - w / 2 - 2, top - 10, w + 4, 4, c0, 1); r.rect(x - w / 2 - 4, bottom - 6, w + 8, 6, c0, 1); for (let k = 0; k < 2; k++) r.rect(x - w / 2 + 3 + k * (w - 7), top + 2, 1, bottom - top - 10, lit, 2); };
  const statue = (x, base, h) => {   // a towering hooded figure holding a lantern: the zone's landmark
    const w = h * 0.28; r.rect(x - w * 0.7, base - 22, w * 1.4, 22, c0, 1); r.rect(x - w * 0.6, base - 30, w * 1.2, 8, c0, 1);
    r.poly([[x - w * 0.5, base - 30], [x - w * 0.36, base - h * 0.78], [x + w * 0.36, base - h * 0.78], [x + w * 0.5, base - 30]], c0, 1);
    r.ellipse(x, base - h * 0.82, w * 0.3, w * 0.34, c0, 1); r.poly([[x - w * 0.3, base - h * 0.84], [x + w * 0.05, base - h], [x + w * 0.32, base - h * 0.8]], c0, 1);
    r.ellipse(x + w * 0.1, base - h * 0.81, w * 0.12, w * 0.15, dk, 2);
    const ax = x + w * 0.46, ay = base - h * 0.62; r.stroke([[x + w * 0.25, base - h * 0.72], [ax + 8, ay - 10], [ax + 14, ay + 6]], 9, 6, c0, 1);
    r.rect(ax + 12, ay + 6, 2, 18, c0, 1); r.rect(ax + 6, ay + 24, 14, 18, c0, 1); r.rect(ax + 8, ay + 27, 10, 11, lit, 2); r.rect(ax + 4, ay + 22, 18, 3, c0, 1);
    for (let k = 0; k < 6; k++) r.line(Math.round(x - w * 0.4 + k * w * 0.16), Math.round(base - h * 0.7), Math.round(x - w * 0.45 + k * w * 0.18), base - 32, dk, 1, 2);
  };
  const stalactites = (n) => { for (let i = 0; i < n; i++) { const x = R() * W, w = 6 + R() * 18, L = 30 + R() * 120; r.poly([[x - w, -1], [x + w, -1], [x + (R() - 0.5) * 4, L]], c0, 1); } };
  const crystal = (x, base, h, lean) => { const w = h * 0.22; r.poly([[x - w, base], [x - w * 0.8 + lean, base - h * 0.8], [x + lean, base - h], [x + w * 0.8 + lean, base - h * 0.8], [x + w, base]], lit, 2); r.poly([[x + lean * 0.5, base - h * 0.9], [x + w * 0.8 + lean, base - h * 0.8], [x + w, base], [x + 1, base]], c0, 1); };

  if (feature === 'ruin') {
    const y0 = 380, yb = H; let x = -20;
    while (x < W + 40) {
      const span = 110 + Math.floor(R() * 40); const broken = R() < 0.25;
      if (!broken) { r.rect(x, y0, span + 20, yb - y0, c0, 1); archOpening(x + 10 + span / 2 + 10, y0 + 40, span - 30, yb, false); column(x + 10, y0, yb, 22); vines(x, x + span, y0 + 40, 4, 70); r.rect(x - 4, y0 - 14, span + 28, 14, c0, 1); for (let k = 0; k < span; k += 12) r.rect(x + k, y0 - 22, 8, 8, c0, 1); }
      else { column(x + 10, y0 + 60 + R() * 120, yb, 22); r.ellipse(x + span / 2, yb - 20, 50, 26, c0, 1); }
      x += span + 20;
    }
    statue(1150, H - 120, 560);
    // a broken bell tower and a great overgrown tree break the arcade's rhythm
    { const tx = 300, tw = 150, top = 150; r.rect(tx - tw / 2, top, tw, H - top, c0, 1);
      for (let x = -tw / 2; x <= tw / 2; x += 6) { const j = Math.floor(Math.abs(Math.sin(x * 0.37) * 34) + R() * 22 + (x > 10 ? 40 : 0)); clearRect(Math.round(tx + x), top, 6, j); }
      archOpening(tx, top + 120, 56, top + 230, true); archOpening(tx - 30, top + 320, 26, top + 380, false); archOpening(tx + 32, top + 320, 26, top + 380, false);
      r.rect(tx - tw / 2 - 10, top + 250, tw + 20, 10, c0, 1); r.rect(Math.round(tx - tw / 2 + 2), top + 70, 1, H - top - 70, lit, 2);
      vines(tx - tw / 2, tx + tw / 2, top + 60, 6, 120); }
    { const gx = 1460, base = H; const trunk = (y) => 46 + Math.max(0, (y - (base - 150))) * 0.9 + Math.sin(y * 0.03) * 4;
      for (let y = 60; y < base; y++) { const hw = trunk(y); const off = Math.sin(y * 0.012) * 18; r.rect(Math.round(gx + off - hw), y, Math.round(hw * 2), 1, c0, 1); }
      for (let i = 0; i < 6; i++) { const sd = i % 2 ? 1 : -1; const y = base - 40 - R() * 60; r.stroke([[gx + sd * 40, y], [gx + sd * (110 + R() * 90), base - 10 + R() * 10]], 26, 8, c0, 1); }   // flaring roots
      for (let i = 0; i < 5; i++) { const sd = i % 2 ? 1 : -1; const y = 120 + i * 60; r.stroke([[gx, y + 30], [gx + sd * (120 + R() * 120), y - 40 - R() * 60]], 22, 6, c0, 1); }   // boughs
      for (let i = 0; i < 9; i++) { const cx = gx + (R() - 0.5) * 520, cy = 40 + R() * 150; r.ellipse(cx, cy, 70 + R() * 60, 34 + R() * 24, c0, 1); for (let x = cx - 60; x < cx + 60; x += 3) if (R() < 0.5) r.rect(Math.round(x), Math.round(cy + 20), 2, Math.round(20 + R() * 70), c0, 1); }   // canopy with hanging moss
      for (let y = 200; y < base - 20; y += 3) r.px(Math.round(gx + Math.sin(y * 0.012) * 18 - trunk(y) + 3), y, lit, 2); }
    for (let i = 0; i < 6; i++) {   // moss curtains hanging from unseen beams
      const cx = 100 + i * 270 + R() * 80, w = 120 + R() * 120, y = 60 + R() * 120;
      r.rect(cx - w / 2 - 10, y - 10, w + 20, 12, c0, 1);
      for (let x = cx - w / 2; x < cx + w / 2; x += 2) { const L = 20 + Math.abs(Math.sin(x * 0.07 + i)) * 90 + R() * 30; r.rect(x, y, 2, L, c0, 1); if (R() < 0.15) r.ellipse(x, y + L, 2, 3, c0, 1); }
    }
  } else if (feature === 'crystal') {   // an ossuary nave: uneven pointed arches, skull-stacked piers, one great window, crystal growths
    const y0 = 300; const bone = [...mixc(tone, [255, 255, 255], 0.22), 255], hole = [...mixc(tone, [0, 0, 0], 0.35), 255];
    r.rect(0, y0, W, H - y0, c0, 1);
    r.rect(0, y0 - 12, W, 12, c0, 1); for (let x = 0; x < W; x += 22) { const gone = R() < 0.18; if (!gone) r.rect(x, y0 - 30, 13, 18, c0, 1); else r.rect(x, y0 - 18 - Math.floor(R() * 8), 13, 8, c0, 1); }   // ruined battlement
    const skulls = (x0, x1, yA, yB) => { for (let y = yA; y < yB; y += 9) for (let x = x0 + ((y / 9) % 2) * 4; x < x1 - 6; x += 9) { r.ellipse(x + 3, y + 3, 3.5, 3, bone, 2); r.rect(x + 1, y + 5, 5, 2, bone, 2); r.px(x + 1, y + 3, hole, 2); r.px(x + 5, y + 3, hole, 2); r.px(x + 3, y + 5, hole, 2); } };
    const win = 760; let x = 30;
    while (x < W - 40) {
      const span = 90 + Math.floor(R() * 80); const cx = x + span / 2;
      if (Math.abs(cx - win) < 170) { x = win + 160; continue; }
      if (R() < 0.22) { for (let k = 0; k < 7; k++) clearEll(cx + (R() - 0.5) * span * 0.5, y0 + 70 + R() * 120, 14 + R() * span * 0.25, 18 + R() * 40); r.ellipse(cx, H - 10, span * 0.5, 30, c0, 1); for (let k = 0; k < 5; k++) r.rect(Math.round(cx - span * 0.4 + R() * span * 0.8), H - 40 - Math.floor(R() * 20), 10 + Math.floor(R() * 12), 8, c0, 1); }   // collapsed bay with rubble
      else { archOpening(cx, y0 + 60 + R() * 40, span - 34, H, true); }
      skulls(x + span - 22, x + span + 6, y0 + 70, H - 40);
      column(x + span - 8, y0 + 40, H, 30); x += span + 14;
    }
    // the great window: tall pointed opening with circular tracery, the room's focal point
    r.rect(win - 150, y0 - 160, 300, 200, c0, 1); r.poly([[win - 160, y0 - 160], [win, y0 - 290], [win + 160, y0 - 160]], c0, 1); r.rect(win - 6, y0 - 330, 12, 50, c0, 1); r.rect(win - 20, y0 - 314, 40, 10, c0, 1);   // gable with a cross finial
    archOpening(win, y0 - 120, 210, H - 140, true); r.rect(win - 120, H - 140, 240, 140, c0, 1);
    r.rect(win - 2, y0 - 60, 4, H - 140 - (y0 - 60), c0, 1); r.rect(win - 100, y0 + 120, 200, 4, c0, 1);
    for (const [ox, oy, rr] of [[0, y0 - 40, 34], [-50, y0 + 40, 22], [50, y0 + 40, 22]]) { for (let a = 0; a < 64; a++) { const an = a / 64 * Math.PI * 2; r.rect(Math.round(win + ox + Math.cos(an) * rr), Math.round(oy + Math.sin(an) * rr), 3, 3, c0, 1); } }
    skulls(win - 118, win - 84, H - 130, H - 20); skulls(win + 84, win + 118, H - 130, H - 20);
    // crystal growths with a lit face
    const lit2 = [...mixc(tone, [255, 255, 255], 0.3), 255];
    for (let i = 0; i < 6; i++) { const cx = 60 + R() * (W - 120), base = H - R() * 30; for (let k = 0; k < 4; k++) { const xx = cx + (k - 1.5) * 20 + R() * 8, hh = 60 + R() * 120, lean = (k - 1.5) * 9, w = hh * 0.2;
      r.poly([[xx - w, base], [xx - w * 0.8 + lean, base - hh * 0.8], [xx + lean, base - hh], [xx + w * 0.8 + lean, base - hh * 0.8], [xx + w, base]], c0, 1);
      r.poly([[xx - w * 0.8 + lean, base - hh * 0.8], [xx + lean, base - hh], [xx + lean * 0.5, base - hh * 0.2], [xx - w * 0.6, base]], lit2, 2); } }
    for (let i = 0; i < 7; i++) { const cx = 40 + R() * (W - 80); const L = 60 + R() * 200; for (let y = 0; y < L; y += 6) r.rect(cx - 1 + ((y / 6) % 2), y, 2 + ((y / 6) % 2), 5, c0, 1); }   // hanging chains
    stalactites(22);
  } else if (feature === 'mushroom') {
    for (let i = 0; i < 9; i++) {
      const x = 80 + i * 180 + R() * 60, h = 260 + R() * 420, bend = (R() - 0.5) * 120, capW = 70 + R() * 110; const top = H - h;
      r.stroke([[x, H], [x + bend * 0.3, H - h * 0.45], [x + bend, top]], 30 + R() * 16, 14, c0, 1);
      r.ellipse(x + bend, top, capW, capW * 0.42, c0, 1); clearRect(Math.round(x + bend - capW - 2), Math.round(top + capW * 0.18), Math.round(capW * 2 + 4), Math.round(capW * 0.3));
      for (let k = -capW + 8; k < capW - 8; k += 7) r.line(Math.round(x + bend + k), Math.round(top + 4), Math.round(x + bend + k * 0.6), Math.round(top + capW * 0.16), dk, 1, 2);
      for (let k = 0; k < 6; k++) r.ellipse(x + bend + (R() - 0.5) * capW * 1.4, top - capW * 0.18 + R() * 10, 3 + R() * 5, 2 + R() * 3, lit, 2);
    }
    for (let i = 0; i < 40; i++) { const x = R() * W, h = 30 + R() * 70; r.rect(x, H - h, 6, h, c0, 1); r.ellipse(x + 3, H - h, 16 + R() * 10, 8, c0, 1); }
    stalactites(18);
  } else if (feature === 'pipe') {
    const y0 = 260; r.rect(0, y0, W, 50, c0, 1); r.rect(0, y0 + 280, W, 40, c0, 1);
    for (let x = 0; x < W; x += 200) { r.rect(x, y0, 40, H - y0, c0, 1); r.rect(x - 6, y0 + 50, 52, 12, c0, 1); r.rect(x + 40, y0 + 50, 160, 230, c0, 1); archOpening(x + 120, y0 + 60, 140, y0 + 280, false); r.rect(x + 40, y0 + 320, 160, H - y0 - 320, c0, 1); archOpening(x + 120, y0 + 340, 140, H, false); r.rect(x + 18, y0, 4, H - y0, lit, 2); }
    for (let i = 0; i < 6; i++) { const y = 120 + R() * 600; r.rect(0, y, W, 14, c0, 1); for (let x = R() * 80; x < W; x += 90 + R() * 60) r.rect(x, y - 3, 8, 20, c0, 1); }
    for (let i = 0; i < 7; i++) { const x = R() * W, w = 10 + R() * 24; for (let y = y0 + 60; y < H; y++) for (let k = 0; k < w; k++) if (((y * 3 + k * 7 + i) % 11) < 6) r.px(Math.round(x + k), y, lit, 2); }
  } else if (feature === 'icicle') {
    for (let x = 0; x < W; x += 150 + R() * 40) {
      const w = 90 + R() * 40, top = 140 + R() * 260; r.rect(x, top, w, H - top, c0, 1); r.rect(x - 8, top - 10, w + 16, 10, c0, 1);
      for (let y = top + 20; y < H; y += 26) { r.rect(x + 4, y, w - 8, 2, lit, 2); for (let k = x + 6; k < x + w - 8; k += 3 + Math.floor(R() * 4)) r.rect(k, y - 16 + Math.floor(R() * 5), 2, 16 - Math.floor(R() * 5), R() < 0.5 ? dk : c0, 2); }
      for (let k = 0; k < w; k += 6) if (R() < 0.6) r.poly([[x + k, top], [x + k + 5, top], [x + k + 2.5, top + 8 + R() * 30]], lit, 2);
      if (R() < 0.5) { r.rect(x + w + 10, top + 40, 3, H, c0, 1); r.rect(x + w + 26, top + 40, 3, H, c0, 1); for (let y = top + 50; y < H; y += 14) r.rect(x + w + 10, y, 19, 2, c0, 1); }
    }
    stalactites(36);
  } else {   // pipeworks
    for (let i = 0; i < 7; i++) { const x = 60 + i * 230 + R() * 60, w = 40 + R() * 40, top = 80 + R() * 300; r.rect(x, top, w, H - top, c0, 1); r.rect(x - 8, top, w + 16, 14, c0, 1); for (let y = top + 30; y < H; y += 40) r.rect(x - 4, y, w + 8, 6, c0, 1); r.rect(x + 6, top + 16, 3, H, lit, 2); }
    for (let i = 0; i < 6; i++) { const cx = R() * W, cy = 200 + R() * 600, rr = 40 + R() * 70; r.ellipse(cx, cy, rr, rr, c0, 1); for (let a = 0; a < 12; a++) { const t = a / 12 * Math.PI * 2; r.rect(cx + Math.cos(t) * (rr + 6) - 6, cy + Math.sin(t) * (rr + 6) - 6, 12, 12, c0, 1); } clearEll(cx, cy, rr * 0.35, rr * 0.35); for (let a = 0; a < 5; a++) { const t = a / 5 * Math.PI * 2 + 0.3; clearEll(cx + Math.cos(t) * rr * 0.65, cy + Math.sin(t) * rr * 0.65, rr * 0.14, rr * 0.14); } }
    for (let i = 0; i < 4; i++) { const y = 250 + i * 170 + R() * 40; r.rect(0, y, W, 10, c0, 1); r.rect(0, y + 34, W, 6, c0, 1); for (let x = 0; x < W; x += 34) r.line(x, y + 10, x + 34, y + 34, c0, 3, 1); }
  }
  return r.canvas();
}
