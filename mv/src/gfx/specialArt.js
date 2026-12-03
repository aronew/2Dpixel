// Special cells drawn in code per biome: spikes (four orientations), coal spikes, acid, steam vents,
// zap emitters, ability seals, breakable rock, lever bars and arena barriers. One 32px tile each in an
// albedo atlas plus a matching glow atlas.
import { Raster } from './raster.js';
import { hex, mixc, scalec } from '../core/util.js';
import { PAL } from './enemyArt.js';

export const SP = { UP: 0, DOWN: 1, RIGHT: 2, LEFT: 3, COAL: 4, ACID_TOP: 5, ACID: 6, STEAM: 7, ZAP: 8, SEAL: 9, BRK: 10, LGATE: 11, BARRIER: 12, BRK_TOP: 13, BARRIER_H: 14, LGATE_H: 15 };
const N = 16;

export function buildSpecial(biome, meta) {
  const P = PAL[biome]; const rock = hex(meta.rock), rim = hex(meta.rim); const acc = hex(P.acc);
  const A = new Raster(32 * N, 32), E = new Raster(32 * N, 32);
  const put = (i, fn) => { const r = new Raster(32, 32), e = new Raster(32, 32); fn(r, e); A.blit(r, i * 32, 0); E.blit(e, i * 32, 0); };
  const spikeCol = [232, 222, 198], spikeS = [150, 138, 116], spikeD = [16, 13, 14], rust = [130, 46, 30];
  const spikes = (r, e, glow) => {
    for (let k = 0; k < 4; k++) { const x0 = k * 8; const h = 18 + ((k * 7) % 3) * 4; r.poly([[x0 - 0.5, 32], [x0 + 4, 32 - h - 1], [x0 + 8.5, 32]], spikeD, 2); r.poly([[x0 + 1, 32], [x0 + 4, 32 - h + 1], [x0 + 7, 32]], spikeS, 2); r.poly([[x0 + 1, 32], [x0 + 4, 32 - h + 1], [x0 + 4.5, 32]], spikeCol, 2); r.px(x0 + 4, 32 - h + 1, rust, 2); r.px(x0 + 4, 32 - h + 2, rust, 2); if (!glow) { e.px(x0 + 4, 32 - h + 1, [70, 50, 40]); } if (glow) { e.poly([[x0 + 2, 32 - h * 0.45], [x0 + 4, 32 - h + 3], [x0 + 6, 32 - h * 0.45]], [255, 120, 40]); r.poly([[x0 + 2, 32 - h * 0.45], [x0 + 4, 32 - h + 3], [x0 + 6, 32 - h * 0.45]], [255, 170, 80], 2); } }
    r.rect(0, 29, 32, 3, mixc(rock, rim, 0.3), 2);
  };
  const rotate = (src, k) => { let s = src; for (let n = 0; n < k; n++) { const o = new Raster(32, 32); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const i = (y * 32 + x) * 4; if (!s.d[i + 3]) continue; const j = (x * 32 + (31 - y)) * 4; o.d.set(s.d.subarray(i, i + 4), j); o.tag[x * 32 + (31 - y)] = s.tag[y * 32 + x]; } s = o; } return s; };
  const base = new Raster(32, 32), baseE = new Raster(32, 32); spikes(base, baseE, false);
  put(SP.UP, (r, e) => { r.blit(base, 0, 0); e.blit(baseE, 0, 0); });
  put(SP.DOWN, (r, e) => { r.blit(rotate(base, 2), 0, 0); e.blit(rotate(baseE, 2), 0, 0); });
  put(SP.RIGHT, (r, e) => { r.blit(rotate(base, 1), 0, 0); e.blit(rotate(baseE, 1), 0, 0); });
  put(SP.LEFT, (r, e) => { r.blit(rotate(base, 3), 0, 0); e.blit(rotate(baseE, 3), 0, 0); });
  put(SP.COAL, (r, e) => spikes(r, e, true));
  const acid = [120, 230, 90]; const acidD = [40, 90, 40];
  put(SP.ACID_TOP, (r, e) => { r.rect(0, 10, 32, 22, mixc(acidD, rock, 0.3), 2); r.rect(0, 8, 32, 3, acid, 2); for (let x = 0; x < 32; x += 6) r.px(x + 2, 7, [200, 255, 160], 2); e.rect(0, 8, 32, 3, scalec(acid, 0.8)); e.rect(0, 11, 32, 8, scalec(acid, 0.18)); for (let i = 0; i < 4; i++) { r.ellipse(4 + i * 8, 18 + (i % 2) * 6, 1.5, 1.5, [170, 255, 120], 2); e.px(4 + i * 8, 18 + (i % 2) * 6, scalec(acid, 0.6)); } });
  put(SP.ACID, (r, e) => { r.rect(0, 0, 32, 32, mixc(acidD, rock, 0.35), 2); e.rect(0, 0, 32, 32, scalec(acid, 0.12)); for (let i = 0; i < 3; i++) r.ellipse(6 + i * 10, 8 + (i % 2) * 12, 1.5, 1.5, [140, 220, 100], 2); });
  put(SP.STEAM, (r, e) => { r.rect(2, 22, 28, 10, mixc(rim, [80, 70, 60], 0.4), 2); r.rect(6, 18, 20, 5, mixc(rim, [120, 110, 90], 0.4), 2); for (let x = 8; x < 26; x += 4) r.rect(x, 19, 2, 3, [30, 24, 20], 2); e.rect(8, 20, 16, 1, [255, 140, 60]); r.shade(1.3, 0.7); });
  put(SP.ZAP, (r, e) => { r.rect(10, 20, 12, 12, mixc(rim, [60, 60, 80], 0.5), 2); r.rect(13, 12, 6, 9, [140, 140, 170], 2); r.ellipse(16, 10, 5, 4, [200, 230, 255], 2); e.ellipse(16, 10, 5, 4, [140, 200, 255]); e.px(16, 10, [255, 255, 255]); r.shade(1.3, 0.7); });
  put(SP.SEAL, (r, e) => { r.rect(0, 0, 32, 32, mixc(rock, [40, 34, 50], 0.5), 2); for (let y = 0; y < 32; y += 8) r.rect(0, y, 32, 1, mixc(rock, rim, 0.5), 2); for (let x = 0; x < 32; x += 16) r.rect(x + (0), 0, 1, 32, mixc(rock, rim, 0.4), 2);
    const rune = [[16, 6], [22, 16], [16, 26], [10, 16]]; for (let i = 0; i < 4; i++) { const [a, b] = rune[i], [c, d] = rune[(i + 1) % 4]; r.line(a, b, c, d, acc, 1, 2); e.line(a, b, c, d, scalec(acc, 0.9)); } r.px(16, 16, [255, 255, 255], 2); e.px(16, 16, [255, 255, 255]); });
  // breakable rubble: a packed wall of irregular rounded stones, lit from above, with dark gaps and chips
  const STONES = [[1, 1, 13, 9], [15, 0, 16, 8], [0, 11, 9, 9], [10, 10, 12, 11], [23, 9, 9, 10], [2, 21, 15, 11], [18, 21, 13, 11]];
  const rubble = (r, y0) => {
    const gap = mixc(rock, [0, 0, 0], 0.6), st = mixc(rock, rim, 0.5), st2 = mixc(rock, rim, 0.38), hi = mixc(rock, rim, 0.85), sh = mixc(rock, [0, 0, 0], 0.25);
    r.rect(0, y0, 32, 32 - y0, gap, 2);
    STONES.forEach(([x, y, w, h], k) => { if (y + h <= y0) return; const yy = Math.max(y, y0); const hh = y + h - yy; const c = k % 3 === 1 ? st2 : st;
      r.ellipse(x + w / 2, yy + hh / 2, w / 2, hh / 2, c, 2); r.ellipse(x + w / 2 - 1, yy + hh / 2 - 1, w / 2 - 2, hh / 2 - 2.5, mixc(c, hi, 0.25), 2);
      r.line(x + 3, yy + 1, x + w - 4, yy + 1, hi, 1, 2); r.line(x + 3, yy + hh - 1, x + w - 3, yy + hh - 1, sh, 1, 2);
      if (k % 2 === 0) r.line(x + w * 0.4, yy + 2, x + w * 0.55, yy + hh - 3, gap, 1, 2); });
  };
  put(SP.BRK, (r) => rubble(r, 0));
  put(SP.BRK_TOP, (r) => { rubble(r, 4); for (let x = 2; x < 30; x += 7) r.ellipse(x + 2, 4, 2.5, 1.5, mixc(rock, rim, 0.6), 2); });
  put(SP.LGATE, (r, e) => { const iron = [70, 66, 74], ironL = [130, 124, 136]; for (let x = 3; x < 32; x += 9) { r.rect(x, 0, 4, 32, iron, 2); r.rect(x, 0, 1, 32, ironL, 2); } r.rect(0, 12, 32, 3, iron, 2); r.rect(0, 12, 32, 1, ironL, 2); for (let x = 3; x < 32; x += 9) r.px(x + 2, 13, [200, 180, 120], 2); });
  { const r0 = new Raster(32, 32), e0 = new Raster(32, 32); ((r, e) => { const iron = [70, 66, 74], ironL = [130, 124, 136]; for (let x = 3; x < 32; x += 9) { r.rect(x, 0, 4, 32, iron, 2); r.rect(x, 0, 1, 32, ironL, 2); } r.rect(0, 12, 32, 3, iron, 2); r.rect(0, 12, 32, 1, ironL, 2); for (let x = 3; x < 32; x += 9) r.px(x + 2, 13, [200, 180, 120], 2); })(r0, e0); put(SP.LGATE_H, (r, e) => { r.blit(rotate(r0, 1), 0, 0); e.blit(rotate(e0, 1), 0, 0); }); }
  // arena seal: two black thorn vines twisting around each other, bone-tipped thorns, a faint glowing core thread
  const thornV = (r, e) => { const th = [22, 18, 26], thL = [74, 64, 86], tip = [214, 204, 182];
    for (const sg of [1, -1]) for (let y = 0; y < 32; y++) { const x = 16 + sg * Math.sin((y / 32) * Math.PI * 2) * 6; r.rect(Math.round(x - 2), y, 4, 1, th, 2); r.px(Math.round(x - 2), y, thL, 2); }
    for (let k = 0; k < 4; k++) { const y = 4 + k * 8, sg = k % 2 ? 1 : -1; const x = 16 + Math.sin((y / 32) * Math.PI * 2) * 6 * (k % 2 ? 1 : -1); r.poly([[x, y - 2], [x + sg * 8, y + 1], [x, y + 2]], th, 2); r.px(Math.round(x + sg * 7), y + 1, tip, 2); r.px(Math.round(x + sg * 6), y + 1, tip, 2); }
    r.rect(15, 0, 2, 32, scalec(acc, 0.55), 2); e.rect(15, 0, 2, 32, scalec(acc, 0.5)); e.rect(16, 0, 1, 32, scalec(acc, 0.9)); };
  put(SP.BARRIER, thornV);
  { const r0 = new Raster(32, 32), e0 = new Raster(32, 32); thornV(r0, e0); put(SP.BARRIER_H, (r, e) => { r.blit(rotate(r0, 1), 0, 0); e.blit(rotate(e0, 1), 0, 0); }); }
  return { canvas: A.canvas(), glow: E.canvas(), n: N };
}
