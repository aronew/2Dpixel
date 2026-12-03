// Landmarks: one large set piece per screen-width of open room, drawn in code as native pixel art.
// A ruined gothic window (pointed arch, rose tracery, two mullions, leaded quarries of coloured glass, broken panes,
// moss on the sill) and a dithered shaft of coloured light falling from it. The albedo sheet holds the stonework
// and glass; the glow sheet holds the lit glass and the shaft, so the window reads as the warm light of the scene.
import { Raster } from './raster.js';
import { hex, mixc } from '../core/util.js';

const h2 = (x, y, s = 0) => { const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (B4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
const sc = (c, k) => c.map((v) => Math.max(0, Math.min(255, Math.round(v * k))));

export function buildWindow(stoneHex, leafHex, leafLHex, glassHex, seed = 1) {
  const W = 300, H = 620; const A = new Raster(W, H), G = new Raster(W, H);
  const cx = 104, top = 8, ww = 150, spring = top + Math.round(ww * 0.866), bot = spring + 170, fr = 11;
  const stone = hex(stoneHex), leaf = hex(leafHex), leafL = hex(leafLHex), glass = glassHex.map(hex);
  const S = [sc(stone, 1.45), sc(stone, 1.15), stone, sc(stone, 0.78), sc(stone, 0.55)];   // lit .. deep
  // pointed (equilateral) arch: inside when below the springing line, or inside both arcs above it
  const inArch = (x, y, half) => { if (y > bot || x < cx - half || x > cx + half) return false; if (y >= spring) return true;
    const r = half * 2; const dl = Math.hypot(x - (cx - half), y - spring), dr = Math.hypot(x - (cx + half), y - spring); return dl <= r && dr <= r && y >= top + (ww / 2 - half) * 1.7; };
  const rose = { x: cx, y: spring - 46, r: 40 };
  const isStone = (x, y) => {
    if (!inArch(x, y, ww / 2)) return false;
    if (!inArch(x, y, ww / 2 - fr)) return true;                                                                       // outer frame
    const dr = Math.hypot(x - rose.x, y - rose.y);
    if (Math.abs(dr - rose.r) < 2.5) return true;                                                                       // rose ring
    if (dr < 7) return true;                                                                                            // hub
    if (dr < rose.r) { const a = Math.atan2(y - rose.y, x - rose.x); const k = ((a / (Math.PI * 2)) * 8 + 8) % 1; if (Math.min(k, 1 - k) * dr * 0.785 < 1.1) return true; if (Math.abs(dr - rose.r * 0.55) < 1.2) return true; }
    if (y > spring + 6) { for (const mx of [cx - 25, cx + 25]) if (Math.abs(x - mx) < 2.5) return true; if ((y - spring - 6) % 46 < 3) return true; }   // mullions, transoms
    if (y > spring - 6 && y <= spring + 6) return true;                                                                 // springing band
    return false;
  };
  // stonework, shaded: lit toward the upper left of each member, a dark lower lip, worn speckle
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isStone(x, y)) continue;
    const up = !isStone(x, y - 1), lf = !isStone(x - 1, y), dn = !isStone(x, y + 1), rt = !isStone(x + 1, y);
    let c = up || lf ? 1 : dn || rt ? 3 : 2; if (up && lf) c = 0;
    const n = h2(x, y, seed); if (c === 2 && n > 0.9) c = 3; if (c === 2 && n < 0.05) c = 1;
    if (!inArch(x, y, ww / 2 - fr) && (x + y * 3) % 23 === 0) c = 4;                                                    // block joints on the frame
    A.px(x, y, S[c], 1);
  }
  // sill
  for (let y = bot + 1; y <= bot + 9; y++) for (let x = cx - ww / 2 - 10; x <= cx + ww / 2 + 10; x++) A.px(x, y, S[y === bot + 1 ? 0 : y > bot + 7 ? 4 : y > bot + 5 ? 3 : 2], 1);
  // glass: diamond quarries (lead lines on both diagonals), each pane its own hue and value, some broken out
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inArch(x, y, ww / 2 - fr) || isStone(x, y)) continue;
    const u = x + y, v = x - y; const lead = ((u % 11) + 11) % 11 === 0 || ((v % 11) + 11) % 11 === 0;
    if (lead) { A.px(x, y, [28, 24, 22], 1); continue; }
    const cu = Math.floor(u / 11), cv = Math.floor(v / 11); const hh = h2(cu, cv, seed + 3);
    const inRose = Math.hypot(x - rose.x, y - rose.y) < rose.r;
    if (!inRose && hh > 0.87) { A.px(x, y, [18, 16, 15], 1); continue; }                                                // a broken pane: the dark behind
    const seg = Math.floor(Math.atan2(y - rose.y, x - rose.x) / (Math.PI / 4) + 8), rr = Math.hypot(x - rose.x, y - rose.y);
    // lancets: a cobalt and crimson border band along the stone, warm amber and gold quarries inside with the odd rose or accent pane
    let edgeD = 99; for (let k = 1; k <= 6; k++) if (isStone(x - k, y) || isStone(x + k, y) || isStone(x, y - k) || isStone(x, y + k)) { edgeD = k; break; }
    const border = !inRose && edgeD <= 5;
    const hp = h2(cv, cu, seed + 7);
    const gi = inRose ? (rr < rose.r * 0.55 ? (seg % 2 ? 4 : 5) : seg % 2 ? 0 : 1) : border ? (((cu + cv) & 1) ? 4 : 5) : hp < 0.44 ? 0 : hp < 0.82 ? 1 : hp < 0.92 ? 3 : 2;
    const g = glass[gi % glass.length]; const k = 0.82 + h2(cu, cv, seed + 9) * 0.3 - (y > bot - 30 ? 0.1 : 0) + (((x + y) & 7) === 0 ? 0.12 : 0);
    const gk = border || gi >= 4 ? 0.5 : 0.75;   // cool border glass glows less than the warm field it frames
    A.px(x, y, sc(g, k * 0.62), 1); G.px(x, y, sc(g, k * gk), 1);
  }
  // moss on the sill and frame shoulders, dripping
  for (let x = cx - ww / 2 - 8; x <= cx + ww / 2 + 8; x++) {
    if (h2(x, 1, seed) < 0.32) continue; const L = 1 + Math.floor(h2(x, 2, seed) ** 2 * 9);
    for (let j = -1; j < L; j++) A.px(x, bot + 1 + j, j < 1 ? leafL : leaf, 1);
  }
  for (let y = top + 30; y < spring + 40; y++) for (const side of [-1, 1]) { const x0 = cx + side * (ww / 2 - 2); if (h2(y, side, seed) > 0.7 && inArch(x0, y, ww / 2)) for (let k = 0; k < 3; k++) A.px(x0 + side * k - side, y + k, k ? leaf : leafL, 1); }
  // the shaft: light falling down and to the right from the glass, three bands (one per light), dithered falloff
  const dir = [0.34, 1]; const L = H - bot - 4;
  for (let y = spring; y < H; y++) for (let x = 0; x < W; x++) {
    const t = (y - spring) / (L + bot - spring); if (t <= 0) continue;
    const xs = x - (y - spring) * dir[0]; const half = ww / 2 - fr + 6 + t * 18; if (Math.abs(xs - cx) > half) continue;
    if (y < bot + 2 && inArch(x, y, ww / 2)) continue;
    const band = 0.55 + 0.45 * Math.cos(((xs - cx) / 25) * Math.PI);   // brighter under each light
    const edge = 1 - Math.abs(xs - cx) / half;
    const k = Math.pow(1 - t, 1.6) * band * Math.min(1, edge * 3) * 0.42;
    const lane = xs < cx - 25 ? glass[0] : xs > cx + 25 ? glass[Math.min(3, glass.length - 1)] : glass[1];   // each lancet throws its own colour
    if (k > bayer(x, y) * 0.5 + 0.02) G.px(x, y, sc(lane, 0.32 + k * 0.5), 1);
  }
  return { A, G, W, H, ax: cx, ay: top, glassBot: bot, cx };
}
