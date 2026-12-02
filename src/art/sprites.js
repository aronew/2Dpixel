// Characters (hand-authored grids) and props (shaped procedurally, then outlined).
// Every sprite returns { img, emi? , ax, ay } where (ax, ay) is the foot pivot.
import { Img, fromGrid } from './img.js';
import { RGB, hex, OUTLINE } from './palette.js';
import { hash2, bayer } from './rng.js';

const O = hex(OUTLINE);
const clampi = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------------------------------------------------------------- player
const PPAL = {
  o: O, j: hex('#5a4660'), h: hex('#3e3046'), H: hex('#2a2030'), s: RGB.skin[4], S: RGB.skin[3], n: RGB.skin[2], e: hex('#1a1220'),
  t: RGB.teal[2], T: RGB.teal[3], L: RGB.wood[5], l: RGB.wood[4], c: RGB.wood[3], C: RGB.wood[2], b: RGB.wood[1], B: RGB.metal[5],
  p: hex('#3a3448'), P: hex('#4e4862'), d: RGB.wood[1], D: RGB.wood[3], m: RGB.metal[2], M: RGB.metal[4],
};
const FRONT_TOP = [
  '.....oooo.....',
  '...oojjhhoo...',
  '..ojjhhhhhHo..',
  '.ojhhhhhhhhHo.',
  '.ohjhhhhhhhHo.',
  '.ohhjsssshhHo.',
  '.ohssssssssHo.',
  '.ohseSssSesHo.',
  '..osssssssSo..',
  '..oHSssnsSHo..',
  '..otTTttttto..',
  '.oLtTttttttCo.',
  'oLLlttttttlCco',
  'oLlLltttllcCco',
  'osLlLlllllcCso',
  'osolbbbBbbbos.',
  '.ooLlllllccoo.',
  '..oLlllcccCo..',
];
const BACK_TOP = [
  '.....oooo.....',
  '...oojjhhoo...',
  '..ojjhhhhhHo..',
  '.ojhjhhhhhhHo.',
  '.ohjhhhhhhhHo.',
  '.ohhjhhhhhhHo.',
  '.ohhhhhhhhhHo.',
  '.oHhhhhhhhHHo.',
  '..oHhhhhhHHo..',
  '..otHHHHHHto..',
  '..otTTtttttto.',
  '.oLtTttttttCo.',
  'oLLlLlllllcCco',
  'oLlLllllllcCco',
  'osLlLlllllcCso',
  'osolbbbbbbbos.',
  '.ooLlllllccoo.',
  '..oLlllcccCo..',
];
const SIDE_TOP = [
  '....ooooo.....',
  '...ojjhhhoo...',
  '..ojhhhhhhho..',
  '.ojhhhhhhhhHo.',
  '.ohhhhhjssHo..',
  '.oHhhhhsssss o',
  '.oHhhhsssesso.',
  '..oHhhsssssSo.',
  '..oHhSsssnSo..',
  '...oHtTTTto...',
  '..oLtTttttCo..',
  '.oLLlttttlCo..',
  '.oLlllttllCo..',
  '.oLlLlllllCo..',
  '.osllllllcso..',
  '.oobbbBbbboo..',
  '..oLllllcco...',
  '..oLlllcCCo...',
].map((r) => r.replace(' ', 's'));
const LEGS_FRONT = [
  ['..oPppopppo...', '..oPpo.oppo...', '..oDdo.odDo...', '..oooo.oooo...'],
  ['..oPppopppo...', '..oPpo.oppo...', '..oooo.odDo...', '.......oooo...'],
  ['..oPppopppo...', '..oPpo.oppo...', '..oDdo.odDo...', '..oooo.oooo...'],
  ['..oPppopppo...', '..oPpo.oppo...', '..oDdo.oooo...', '..oooo........'],
];
const LEGS_SIDE = [
  ['..oPppopppo...', '..oPpo.oppo...', '..oDdo.odDo...', '..oooo.oooo...'],
  ['..oPpppppo....', '.oPpo..oppo...', '.oDdo...odDo..', '.oooo...oooo..'],
  ['...oPpppo.....', '...oPppo......', '...oDdDo......', '...ooooo......'],
  ['..oPpppppo....', '..oppo.oPpo...', '.odDo...oDdo..', '.oooo...oooo..'],
];
const BOB = [0, 1, 0, 1];
function mkFrames(top, legs, emitKeys = 'T') {
  return legs.map((lg, i) => {
    const rows = BOB[i] ? ['.'.repeat(14), ...top, ...lg.slice(1)] : [...top, ...lg];
    const img = fromGrid(rows, PPAL);
    const emi = new Img(img.w, img.h);
    rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (emitKeys.includes(r[x])) emi.set(x, y, RGB.teal[2], 120); });
    return { img, emi, ax: 7, ay: img.h - 1 };
  });
}
export function playerFrames() {
  const front = mkFrames(FRONT_TOP, LEGS_FRONT), back = mkFrames(BACK_TOP, LEGS_FRONT), side = mkFrames(SIDE_TOP, LEGS_SIDE);
  return { front, back, side, idleFront: front[0], idleSide: side[0], idleBack: back[0] };
}

// weapon: arcane repeater, drawn pointing right, pivot at grip
export function gunSprite() {
  const rows = [
    '..oooo.........',
    '.oMMMMoooooooo.',
    'oMmmmMMMMMMMMEo',
    'ommmmmmmmmmmmeo',
    '.oommbboooooo..',
    '...obbo........',
    '...oboo........',
  ];
  const img = fromGrid(rows, { ...PPAL, E: RGB.teal[4], e: RGB.teal[3] });
  const emi = new Img(img.w, img.h); emi.set(13, 2, RGB.teal[4]); emi.set(13, 3, RGB.teal[3]);
  return { img, emi, ax: 4, ay: 4 };
}

// ---------------------------------------------------------------- hollow (gaunt bone husk enemy)
const BPAL = { o: O, w: RGB.bone[5], W: RGB.bone[4], g: RGB.bone[3], G: RGB.bone[2], d: RGB.bone[1], r: RGB.ember[3], R: RGB.ember[4], c: RGB.cloth[2], C: RGB.cloth[3] };
const HOLLOW = [
  '....ooooo...',
  '...owwwWgo..',
  '..owwWWggGo.',
  '..owoRWoRGo.',
  '..oWWWWggGo.',
  '...oWdWdGo..',
  '....oggGo...',
  '..ooWWgGGoo.',
  '.oWwoWggoGGo',
  'oWgoWwWggoGo',
  'oWgoWgdgGoGo',
  'oggocWggCodo',
  'oWo.oCccCo.o',
  'oWo.ocCcco..',
  '.o..occcCo..',
  '....oCcccCo.',
  '...ocCcocCo.',
  '...oWgo.oGo.',
  '...oWgo.oGo.',
  '...oWgo.oGo.',
  '..oWgGo.oGGo',
  '..ooooo.oooo',
];
export function hollowFrames() {
  const base = fromGrid(HOLLOW, BPAL);
  const mkEmi = (img, rows) => { const e = new Img(img.w, img.h);
    rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === 'R') e.set(x, y, RGB.ember[4]); }); return e; };
  const f0 = { img: base, emi: mkEmi(base, HOLLOW), ax: 6, ay: HOLLOW.length - 1 };
  // sway frame: upper body shifted 1px right
  const shifted = HOLLOW.map((r, y) => (y < 12 ? '.' + r.slice(0, -1) : r));
  const im1 = fromGrid(shifted, BPAL);
  const f1 = { img: im1, emi: mkEmi(im1, shifted), ax: 6, ay: HOLLOW.length - 1 };
  return [f0, f1];
}

// ---------------------------------------------------------------- props
function shade(ramp, k) { return ramp[clampi(Math.round(k), 0, ramp.length - 1)]; }

export function barrel(seed = 0) {
  const w = 12, h = 15, img = new Img(w, h); const Wd = RGB.wood, M = RGB.metal;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / (w / 2);
    const bulge = 1 - 0.12 * Math.pow((y - h / 2) / (h / 2), 2);
    if (Math.abs(nx) > bulge) continue;
    let col;
    if (y < 4) { // top ellipse
      const ey = (y + 0.5 - 2) / 2; if (nx * nx + ey * ey > 1.05) continue;
      const rim = nx * nx + ey * ey > 0.55;
      col = rim ? shade(Wd, 4) : shade(Wd, ((x + y) % 3 === 0 ? 2 : 3));
    } else {
      const stave = Math.floor((nx + 1) * 3);
      let k = 3 + (nx < -0.3 ? 1 : 0) - (nx > 0.4 ? 1 : 0) - (nx > 0.75 ? 1 : 0);
      if (Math.abs(((nx + 1) * 3) - Math.round((nx + 1) * 3)) < 0.18) k -= 1;
      col = shade(Wd, k);
      if (y === 5 || y === 11) col = shade(M, 3 - (nx > 0.3 ? 1 : 0) + (nx < -0.4 ? 1 : 0));
      if (y === 6 || y === 12) col = shade(M, 1);
      if (stave === 1 && hash2(x, y, seed) < 0.12) col = shade(Wd, 1);
    }
    img.set(x, y, col);
  }
  img.outline(O);
  return { img, ax: 6, ay: h };
}

export function crate(seed = 0) {
  const w = 14, h = 15, img = new Img(w, h); const Wd = RGB.wood;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let col;
    if (y < 5) { // top face
      const plank = Math.floor(x / 4.6);
      col = shade(Wd, (x % 5 === 4) ? 2 : 4 - (plank === 2 ? 1 : 0));
      if (y === 0 || x === 0 || x === w - 1) col = shade(Wd, 5);
    } else { // front face
      const frame = x <= 1 || x >= w - 2 || y <= 6 || y >= h - 2;
      const diag = Math.abs((x - 2) - (y - 7) * (w - 4) / (h - 9)) < 1.2;
      col = shade(Wd, frame ? 3 : diag ? 3 : 2 - (y % 3 === 0 ? 1 : 0));
      if (frame && y === 5) col = shade(Wd, 1);
      if (x >= w - 2) col = shade(Wd, 1);
    }
    if (hash2(x, y, seed + 3) < 0.04) col = shade(Wd, 1);
    img.set(x, y, col);
  }
  img.outline(O);
  return { img, ax: 7, ay: h };
}

// wall-mounted torch (on face) or standing brazier; flame frames are emissive
export function flameFrames(n = 6, w = 7, h = 11, big = false) {
  const E = RGB.ember; const frames = [];
  for (let f = 0; f < n; f++) {
    const img = new Img(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = y / h; // 0 top
      const sway = Math.sin(f / n * Math.PI * 2 + y * 0.6) * (1 - t) * 1.2;
      const cx = w / 2 - 0.5 + sway;
      const r = (big ? 3.2 : 2.6) * Math.pow(t, 0.75) + 0.25;
      const d = Math.abs(x - cx) / r;
      const flick = hash2(x, y, f * 13) * 0.35;
      if (d + flick * (1 - t) > 1) continue;
      const heat = (1 - d) * 0.6 + t * 0.7 - flick;
      let k = heat > 1.05 ? 5 : heat > 0.85 ? 4 : heat > 0.62 ? 3 : heat > 0.42 ? 2 : 1;
      img.set(x, y, E[k]);
    }
    // ember sparks above
    if (f % 2 === 0) img.set(Math.floor(w / 2 + (hash2(f, 1, 3) - 0.5) * 4), 0, E[4]);
    frames.push(img);
  }
  return frames;
}

export function wallTorch() {
  const rows = ['..oo..', '.oMMo.', '.oMmo.', 'ommmmo', '.oddo.', '.odo..', '..oo..'];
  const img = fromGrid(rows, { ...PPAL, d: RGB.wood[2] });
  return { img, ax: 3, ay: 7 };
}

export function brazier() {
  const w = 14, h = 14, img = new Img(w, h); const M = RGB.metal, R = RGB.rust;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / (w / 2);
    let col = null;
    if (y < 6) { // bowl
      const bw = 1 - (y / 6) * 0.25; if (Math.abs(nx) > bw) continue;
      col = y === 0 ? (Math.abs(nx) > 0.75 ? M[4] : R[0]) : y < 2 ? (Math.abs(nx) > 0.7 ? M[3] : RGB.ember[1]) : shade(M, 3 - (nx > 0.2 ? 1 : 0) - (nx > 0.6 ? 1 : 0) + (nx < -0.5 ? 1 : 0));
      if (y === 4) col = R[2];
    } else { // legs
      const leg = (Math.abs(x - 3) <= 0) || (Math.abs(x - 10) <= 0) || (x === 6 || x === 7) && y < 9;
      if (!leg) continue;
      col = shade(M, x < 7 ? 3 : 2);
    }
    img.set(x, y, col);
  }
  img.outline(O);
  const emi = new Img(img.w, img.h);
  for (let x = 3; x < 13; x++) emi.set(x, 2, RGB.ember[2]);
  return { img, emi, ax: 7, ay: h };
}

// cluster of glowing fungus caps (orange, soft emissive)
export function fungus(seed = 0) {
  const w = 16, h = 14, img = new Img(w, h), emi = new Img(w, h); const F = RGB.fungus;
  const caps = [[5, 7, 4.2, 3], [11, 9, 3.2, 2.4], [2, 11, 2.4, 1.8]];
  // stems
  for (const [cx, cy, rx] of caps) for (let y = cy; y < h; y++) for (let x = Math.round(cx - rx * 0.3); x <= Math.round(cx + rx * 0.3); x++) img.set(x, y, shade(RGB.bone, x < cx ? 4 : 3));
  for (const [cx, cy, rx, ry] of caps) {
    for (let y = Math.floor(cy - ry * 2); y <= cy; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / (ry * 1.6);
      if (nx * nx + ny * ny > 1 || y > cy) continue;
      const lit = -(nx * 0.6 + ny * 0.8);
      let k = 2 + (lit > 0.3 ? 1 : 0) + (lit > 0.8 ? 1 : 0) - (y === cy ? 1 : 0);
      if (hash2(x, y, seed + 1) < 0.12 && y < cy - 1) k = 5; // spots
      img.set(x, y, F[clampi(k, 0, 5)]);
      if (k >= 3) emi.set(x, y, F[clampi(k - 1, 0, 5)], 150);
    }
  }
  img.outline(O);
  const pad = new Img(img.w, img.h); pad.blit(emi, 0, 0);
  return { img, emi: pad, ax: 8, ay: h };
}

export function rocks(seed = 0) {
  const w = 18, h = 11, img = new Img(w, h); const S = RGB.stone;
  const blobs = [[5, 6, 4.5, 3.6], [12, 7, 4, 3.2], [9, 4, 3.4, 3]];
  for (const [cx, cy, rx, ry] of blobs) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry; const d = nx * nx + ny * ny;
    if (d > 1) continue;
    const lit = -(nx * 0.6 + ny * 0.9);
    let k = 3 + (lit > 0.25 ? 1 : 0) + (lit > 0.7 ? 1 : 0) - (lit < -0.4 ? 1 : 0) - (d > 0.75 && ny > 0 ? 1 : 0);
    if (hash2(x, y, seed) < 0.08) k -= 1;
    img.set(x, y, shade(S, k));
  }
  img.outline(O);
  return { img, ax: 9, ay: h };
}

export function bones(seed = 0) {
  const rows = [
    '.....oo.........',
    '....owWo..oo....',
    '...owgWo.owwo...',
    '..owWgo.owgWgo..',
    '.owgoo..oWgggo..',
    '.ooo....oorggo..',
    '..........ooo...',
  ];
  return { img: fromGrid(rows, { ...BPAL, r: RGB.void[1] }), ax: 8, ay: 7 };
}

export function pillar(seed = 0) {
  const w = 16, h = 40, img = new Img(w, h); const S = RGB.brick;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const capital = y < 6 || y > h - 6;
    const shaftW = capital ? 8 : 6;
    const nx = (x + 0.5 - w / 2) / shaftW; if (Math.abs(nx) > 1) continue;
    let k = 3 + (nx < -0.4 ? 1 : 0) + (nx < -0.75 ? 1 : 0) - (nx > 0.35 ? 1 : 0) - (nx > 0.75 ? 1 : 0);
    if (capital) { if (y === 0 || y === h - 6) k += 1; if (y === 5 || y === h - 1) k -= 2; }
    else { if ((x - 4) % 3 === 0) k -= 1; if (hash2(x, y, seed) < 0.05) k -= 1; }
    if (!capital && y > h - 16 && hash2(x, y, seed + 2) < (y - (h - 16)) / 16 * 0.6) img.set(x, y, shade(RGB.moss, 3 + (x & 1)));
    else img.set(x, y, shade(S, k));
  }
  img.outline(O);
  return { img, ax: 8, ay: h };
}

export function chest() {
  const rows = [
    '..oooooooooooo..',
    '.oLLLLLLLLLLLLo.',
    'oLlllMMlllllllLo',
    'oLllmMMmllllllLo',
    'oddddMMddddddddo',
    'oLlllYYlllllllLo',
    'oLlllYylllllllLo',
    'oLllllllllllllLo',
    'odddddddddddddddo',
    '.oooooooooooooo.',
  ];
  const img = fromGrid(rows, { o: O, L: RGB.wood[4], l: RGB.wood[3], d: RGB.wood[1], M: RGB.metal[4], m: RGB.metal[2], Y: RGB.ember[4], y: RGB.ember[3] });
  const emi = new Img(img.w, img.h); emi.set(5, 5, RGB.ember[3]); emi.set(6, 5, RGB.ember[3]);
  return { img, emi, ax: 8, ay: 10 };
}

export function banner() {
  // hanging cloth banner for wall faces
  const w = 10, h = 18, img = new Img(w, h); const C = RGB.rust;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const tail = y > h - 4 && Math.abs(x - 4.5) < (y - (h - 4)) * 1.4;
    if (tail) continue;
    let k = 2 + (x < 3 ? 1 : 0) - (x > 7 ? 1 : 0) - (y > 10 ? 0 : 0);
    if (y === 0) { img.set(x, y, RGB.metal[3]); continue; }
    if (x === 4 || x === 5) { if (y > 4 && y < 11) k = (y === 7 ? 5 : 4); }
    if (y === 7 && x > 2 && x < 7) k = 4;
    img.set(x, y, shade(C, k));
  }
  img.outline(O);
  return { img, ax: 5, ay: 0 };
}

export function shadowBlob(w = 12, h = 5) {
  const img = new Img(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / (w / 2), ny = (y + 0.5 - h / 2) / (h / 2);
    const d = nx * nx + ny * ny; if (d > 1) continue;
    if (d > 0.7 && ((x + y) & 1)) continue; // dithered soft rim
    img.set(x, y, [10, 6, 14], d < 0.45 ? 175 : 125);
  }
  return img;
}

// projectile bolt (emissive): long violet streak with a white-hot head and a fading tail
export function bolt() {
  const w = 18, h = 7, img = new Img(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5) / w, ny = Math.abs(y + 0.5 - h / 2) / (h / 2);
    const head = nx > 0.72, r = head ? Math.sqrt(Math.max(0, 1 - Math.pow((nx - 0.72) / 0.28, 2))) : Math.pow(nx / 0.72, 1.4) * 0.75;
    if (ny > r) continue;
    const k = head && ny < r * 0.55 ? 5 : head ? 4 : ny < r * 0.4 && nx > 0.35 ? 4 : nx > 0.3 ? 3 : 2;
    img.set(x, y, RGB.violet[k]);
  }
  return img;
}

// enemy orb projectile (emissive): hot core, ember body
export function orb(ramp = RGB.ember, r = 3.5) {
  const n = Math.ceil(r * 2) + 1, img = new Img(n, n), c = (n - 1) / 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - c, y - c) / r; if (d > 1) continue;
    img.set(x, y, ramp[d < 0.35 ? 5 : d < 0.7 ? 4 : 3]);
  }
  return img;
}

// ground splat decal left by dead enemies
export function splat(cols, seed = 1, w = 18, h = 9) {
  const img = new Img(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / (w / 2), ny = (y + 0.5 - h / 2) / (h / 2);
    const wob = hash2(Math.floor(x / 2), Math.floor(y / 2), seed) * 0.5;
    const d = nx * nx + ny * ny + wob * 0.6; if (d > 1) continue;
    img.set(x, y, cols[d < 0.4 ? 0 : 1], d < 0.7 ? 220 : 170);
  }
  // droplets
  for (let i = 0; i < 5; i++) { const a = hash2(i, seed, 3) * Math.PI * 2; const rr = 0.9 + hash2(i, seed, 4) * 0.3;
    img.set(Math.round(w / 2 + Math.cos(a) * w / 2 * rr), Math.round(h / 2 + Math.sin(a) * h / 2 * rr), cols[1], 200); }
  return img;
}

// floor puddle decal: dark reflective water with a lit rim and a highlight streak
export function puddle(seed = 1, w = 22, h = 9) {
  const img = new Img(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / (w / 2), ny = (y + 0.5 - h / 2) / (h / 2);
    const d = nx * nx + ny * ny + (hash2(x >> 2, y >> 1, seed) - 0.5) * 0.35; if (d > 1) continue;
    let c = [22, 26, 40], a = 210;
    if (d > 0.78) { c = [70, 78, 100]; a = 170; }
    else if (Math.abs(ny + 0.35) < 0.18 && nx > -0.5 && nx < 0.2) c = [96, 110, 140];
    img.set(x, y, c, a);
  }
  return img;
}
// iron drain grate set into the floor
export function grate() {
  const rows = [
    'oooooooooooooo',
    'oMmMmMmMmMmMmo',
    'om.m.m.m.m.mMo',
    'oMmMmMmMmMmMmo',
    'om.m.m.m.m.mMo',
    'oMmMmMmMmMmMmo',
    'om.m.m.m.m.mMo',
    'oMmMmMmMmMmMmo',
    'oooooooooooooo',
  ];
  const img = fromGrid(rows, { o: hex('#120c14'), M: RGB.metal[3], m: RGB.metal[2] });
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (!img.alpha(x, y)) img.set(x, y, [6, 4, 8]);
  return img;
}
// faint ground ring under the player (glow layer)
export function footRing(w = 16, h = 6) {
  const img = new Img(w, h);
  for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI * 2; img.set(Math.round(w / 2 - 0.5 + Math.cos(t) * (w / 2 - 1)), Math.round(h / 2 - 0.5 + Math.sin(t) * (h / 2 - 1)), [110, 60, 170]); }
  return img;
}

// a soft halo behind the hero: falls away smoothly to nothing (no rim, no disc), stepped through an ordered
// dither so it stays pixel art. Drawn additively into the glow pass, where the bloom softens it further.
export function softGlow(w = 46, h = 42, col = [150, 112, 232]) {
  const img = new Img(w, h), B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / (w / 2), ny = (y + 0.5 - h / 2) / (h / 2), d = Math.sqrt(nx * nx + ny * ny); if (d >= 1) continue;
    const a = Math.pow(1 - d, 2.2), q = Math.floor(a * 9 + (B[(y & 3) * 4 + (x & 3)] + 0.5) / 16) / 9;
    if (q > 0) img.set(x, y, col, Math.round(Math.min(1, q) * 255));
  }
  return img;
}

// tiny gold coin (ground pickup)
export function coin() {
  const rows = ['.ooo.', 'oYyYo', 'oyYyo', 'oYyyo', '.ooo.'];
  return fromGrid(rows, { o: hex('#3a2416'), Y: RGB.ember[4], y: RGB.ember[3] });
}

// rune-iron gate that rises from the floor to seal a doorway (16 wide, 26 tall)
export function gate() {
  const w = 16, h = 26, img = new Img(w, h), emi = new Img(w, h); const M = RGB.metal, V = RGB.violet;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const bar = x % 4 === 1 || x % 4 === 2, rail = y === 3 || y === 4 || y === h - 6 || y === h - 5;
    let col = null;
    if (rail) col = M[y === 3 || y === h - 6 ? 4 : 2];
    else if (bar) col = M[x % 4 === 1 ? 3 : 2];
    if (bar && y < 3) { const tip = y === 0 ? (x % 4 === 1) : true; if (tip) col = M[y === 0 ? 4 : 3]; else col = null; }
    if (col) img.set(x, y, col);
    if (rail && x % 4 === 3 && x > 0 && x < w - 1) { img.set(x, y, V[4]); emi.set(x, y, V[4]); }
  }
  // glowing rune in the middle panel
  for (const [x, y] of [[7, 11], [8, 11], [7, 12], [8, 12], [6, 13], [9, 13], [7, 14], [8, 14], [7, 10], [8, 15]]) { img.set(x, y, V[5]); emi.set(x, y, V[4]); }
  img.outline(hex('#120c14'));
  const e2 = new Img(img.w, img.h); e2.blit(emi, 0, 0);
  return { img, emi: e2 };
}
