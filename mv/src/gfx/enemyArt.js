// Placeholder enemies and bosses, drawn in code per archetype and tinted per biome. Every creature is
// posed frame by frame (legs, wings, wind-ups, lunges), outlined and shaded, with a separate glow sheet
// for eyes and cores so they read in dark rooms.
import { Raster, SRaster, sheetOf } from './raster.js';
import { hex, mixc, toHex } from '../core/util.js';

const OL = '#0b0a10';
export const PAL = {   // shells in the complement of each biome's haze (plum on olive, teal on violet), bone masks, glowing eyes
  'mossbound-ruins': { sh: '#3b1d36', shL: '#62305a', shH: '#c483b4', shD: '#1a0c18', belly: '#ece0c4', eye: '#ffb048', acc: '#ffc060' },
  'fungal-grotto': { sh: '#33271f', shL: '#4f3c2f', shH: '#a88a6c', shD: '#170f0b', belly: '#f0e3d0', eye: '#6dffd0', acc: '#8dffe0' },
  'drowned-cistern': { sh: '#36261f', shL: '#553a2c', shH: '#b08068', shD: '#170e0a', belly: '#e8ddcb', eye: '#ffc85a', acc: '#ffd27a' },
  'frozen-archive': { sh: '#36202a', shL: '#563243', shH: '#b47a90', shD: '#170c12', belly: '#f2ede3', eye: '#ff7d5a', acc: '#ff9a7a' },
  'violet-catacombs': { sh: '#1e3a34', shL: '#2f5a4e', shH: '#86c9b0', shD: '#0c1a17', belly: '#ede4d0', eye: '#b4ff6a', acc: '#c8ff8a' },
  'amber-foundry': { sh: '#1f2735', shL: '#323f55', shH: '#7d93b8', shD: '#0d111a', belly: '#eae0cd', eye: '#6fe2ff', acc: '#8ff0ff' },
};
// bioluminescent spots along the top of a shell (the one bright accent every bug carries)
function spots(R, E, cx, cy, rx, ry, n, P) { for (let i = 0; i < n; i++) { const a = rad(205 + (i + 0.5) * (130 / n)); const x = cx + Cc(a) * rx, y = cy + S(a) * ry; R.rect(Math.round(x), Math.round(y), 2, 1, P.acc, 6); E.rect(Math.round(x), Math.round(y), 2, 1, P.acc); } }
const rad = (d) => (d * Math.PI) / 180;
const S = Math.sin, Cc = Math.cos;

// Scaled drawing: art functions draw in their own small coordinates; SRaster renders every primitive at
// K times the size into a native-density raster, so bigger creatures keep 1px outlines and fine edges.
let K = 1;
function frame(w, h) { return K === 1 ? { R: new Raster(w, h), E: new Raster(w, h) } : { R: new SRaster(w, h, K), E: new SRaster(w, h, K) }; }
function texture(r) {   // faint speckle on shells and cloth so large bodies read as a material
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    const i = (y * r.w + x) * 4; if (!r.d[i + 3]) continue; const t = r.tag[y * r.w + x]; if (t !== 2 && t !== 3 && t !== 4) continue;
    const h = (((x >> 1) * 73856093) ^ ((y >> 1) * 19349663)) >>> 0; const n = (h % 1000) / 1000; const k = n > 0.93 ? 1.1 : n < 0.06 ? 0.88 : 1;   // 2x2 clusters: a material, not a grain
    if (k !== 1) { r.d[i] *= k; r.d[i + 1] *= k; r.d[i + 2] *= k; }
  }
}
function finish(f) { if (f.R.inner) { f.R = f.R.inner; f.E = f.E.inner; } f.R.form(K > 1.6 ? { reachS: 4, reachR: 3, mixR: 0.3 } : { reachS: 5, reachR: 3 }); f.R.selout(OL); return f; }   // form is a narrow bevel: edges facing the light lift, edges away sink; no pillow across the body
function rot90(r, k) {   // rotate a square raster by k * 90 degrees clockwise
  let src = r;
  for (let n = 0; n < (k & 3); n++) { const o = new Raster(src.h, src.w); for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const i = (y * src.w + x) * 4; if (!src.d[i + 3]) continue; const nx = src.h - 1 - y, ny = x; const j = (ny * o.w + nx) * 4; o.d.set(src.d.subarray(i, i + 4), j); o.tag[ny * o.w + nx] = src.tag[y * src.w + x]; } src = o; }
  return src;
}
// hand-stepped materials, drawn per native pixel (no form shading): light comes from the upper left
const hsh = (x, y) => { const h = ((x * 73856093) ^ (y * 19349663)) >>> 0; return (h % 1000) / 1000; };
function platedChest(R, cx, cy, rx, ry, C, tag = 6) {   // lamellar plates: crown highlight, body, shadow lip, rivets
  const k = R.k || 1, I = R.inner || R; const top = cy - ry, ph = Math.max(6, Math.min(11, ry * 0.46));
  for (let Y = Math.floor((cy - ry) * k); Y <= Math.ceil((cy + ry) * k); Y++) for (let X = Math.floor((cx - rx) * k); X <= Math.ceil((cx + rx) * k); X++) {
    const x = (X + 0.5) / k, y = (Y + 0.5) / k; const nx = (x - cx) / rx, ny = (y - cy) / ry; if (nx * nx + ny * ny > 1) continue;
    const yy = y - top - nx * nx * 4; const pl = Math.floor(yy / ph); const w = yy - pl * ph;   // plates curve like a smile
    let c = w < 1.0 ? (nx < 0.35 ? 0 : 1) : w > ph - 1.2 ? 4 : w > ph - 3.0 ? 3 : 2;   // 0 crown light, 2 body, 3 shadow, 4 seam
    if (nx < -0.5 && c === 2) c = 1; if (nx > 0.55 && c < 4) c++; if (nx > 0.85 && c < 4) c++;
    if (ny > 0.75 && c < 4) c++;
    if (c === 2 && hsh(X, Y) > 0.93) c = 3; if (c === 1 && hsh(X, Y) > 0.9) c = 2;   // pitting
    I.px(X, Y, C[c], tag);
  }
  for (let pl = 0, ph = Math.max(6, Math.min(11, ry * 0.46)); pl < Math.ceil(2 * ry / ph); pl++) for (const fx of [-0.45, 0.35]) {   // rivets on each plate's crown
    const x = cx + fx * rx, y = top + pl * ph + 2.0 + fx * fx * 4; const nx = (x - cx) / rx, ny = (y - cy) / ry; if (nx * nx + ny * ny > 0.8) continue;
    I.px(Math.round(x * k), Math.round(y * k), C[0], tag); I.px(Math.round(x * k) + 1, Math.round(y * k), C[3], tag); I.px(Math.round(x * k), Math.round(y * k) + 1, C[4], tag);
  }
}
function segShell(R, cx, cy, rx, ry, C, n, tag = 6) {   // overlapping armour segments across a body: seam, lit leading lip, body, trailing shadow; crown light on top, dark belly edge, a glint per plate
  const k = R.k || 1, I = R.inner || R; const sw = (2 * rx) / n;
  for (let Y = Math.floor((cy - ry) * k); Y <= Math.ceil((cy + ry) * k); Y++) for (let X = Math.floor((cx - rx) * k); X <= Math.ceil((cx + rx) * k); X++) {
    const x = (X + 0.5) / k, y = (Y + 0.5) / k; const nx = (x - cx) / rx, ny = (y - cy) / ry; if (nx * nx + ny * ny > 1) continue;
    const xx = x - (cx - rx) + ny * ny * 5.0; const sg = Math.floor(xx / sw); const w = (xx - sg * sw) / sw;   // seams bow round the dome
    let c = w < 0.08 ? 4 : w < 0.24 ? 1 : w > 0.78 ? 3 : 2;
    if (ny < -0.5 && c > 0 && c < 4) c--; if (ny < -0.78 && c === 1) c = 0;
    if (ny > 0.38 && c < 3) c++; if (ny > 0.72 && c < 3) c++;   // the belly darkens, but only the seams go black: no dark wedges
    if (nx > 0.8 && c < 3) c++;
    I.px(X, Y, C[c], tag);
  }
  for (let sg = 0; sg < n; sg++) {   // specular glint on each plate's crown and a pair of short bristles
    const x = cx - rx + (sg + 0.42) * sw, ny = -0.62; const y = cy + ny * ry; const nx = (x - cx) / rx; if (nx * nx + ny * ny > 0.9) continue;
    I.px(Math.round(x * k), Math.round(y * k), C[0], tag); I.px(Math.round(x * k) + 1, Math.round(y * k), C[0], tag);
    const ty = cy - ry * Math.sqrt(Math.max(0, 1 - nx * nx)); R.line(x - 1, ty + 0.5, x - 2, ty - 2.5, C[4], 1, 4);
  }
}
function spines(R, cx, cy, rx, ry, n, len, C, a0 = 200, a1 = 320) {   // sharp back-swept thorns along the top of a shell: dark body, one lit edge
  for (let i = 0; i < n; i++) {
    const a = rad(a0 + (i + 0.5) * ((a1 - a0) / n)); const bx = cx + Cc(a) * rx * 0.92, by = cy + S(a) * ry * 0.92;
    const L = len * (0.75 + 0.5 * S(((i + 0.5) / n) * Math.PI)); const tx = bx - L * 0.55, ty = by - L;
    R.poly([[bx - 2.2, by + 1], [bx + 2.2, by + 1], [tx, ty]], C[1], 4); R.line(bx - 1.6, by, tx, ty, C[0], 1, 6);
  }
}
function ramp(R, cx, cy, rx, ry, C, tag = 2, seed = 0) {   // a dome shaded in four stepped values, lit from the upper left, with a little stipple at each step edge
  const k = R.k || 1, I = R.inner || R;
  for (let Y = Math.floor((cy - ry) * k); Y <= Math.ceil((cy + ry) * k); Y++) for (let X = Math.floor((cx - rx) * k); X <= Math.ceil((cx + rx) * k); X++) {
    const x = (X + 0.5) / k, y = (Y + 0.5) / k; const nx = (x - cx) / rx, ny = (y - cy) / ry; const rr = nx * nx + ny * ny; if (rr > 1) continue;
    const l = -0.7 * nx - 0.95 * ny - rr * 0.12 + (hsh(Math.floor(X / 4) + seed, Math.floor(Y / 3)) - 0.5) * 0.14; const n = C.length; const c = n === 4 ? (l > 0.45 ? 0 : l > -0.15 ? 1 : l > -0.6 ? 2 : 3) : Math.max(0, Math.min(n - 1, Math.floor((0.85 - l) / 2.0 * n)));   // longer ramps step evenly
    I.px(X, Y, C[c], tag);
  }
}
function boneMask(R, cx, cy, rx, ry, P, tag = 6) {   // a bone face plate lit from the upper left: highlight crown, bone, two shade steps toward the jaw and the far cheek
  const k = R.k || 1, I = R.inner || R; const C = ['#fbf2dc', P.belly, toHex(mixc(hex(P.belly), [96, 72, 60], 0.32)), toHex(mixc(hex(P.belly), [44, 30, 30], 0.55))];
  for (let Y = Math.floor((cy - ry) * k); Y <= Math.ceil((cy + ry) * k); Y++) for (let X = Math.floor((cx - rx) * k); X <= Math.ceil((cx + rx) * k); X++) {
    const x = (X + 0.5) / k, y = (Y + 0.5) / k; const nx = (x - cx) / rx, ny = (y - cy) / ry; if (nx * nx + ny * ny > 1) continue;
    const l = -0.55 * nx - 0.8 * ny; let c = l > 0.55 ? 0 : l > -0.25 ? 1 : l > -0.7 ? 2 : 3;
    if (c === 1 && hsh(X, Y) > 0.95) c = 2;
    I.px(X, Y, C[c], tag);
  }
}
function bugHead(R, E, fx, fy, w, P, tag = 6) {   // a low chitin wedge head pointed forward: lit brow, dark jowl, a cluster of small burning eyes. Menace from shape, not a face
  const shM = toHex(mixc(hex(P.sh), hex(P.shL), 0.45));
  R.poly([[fx - w * 0.6, fy - 5], [fx + w * 0.3, fy - 6.5], [fx + w, fy - 1.5], [fx + w * 0.85, fy + 3], [fx - w * 0.5, fy + 4.5]], P.shD, tag);
  R.poly([[fx - w * 0.55, fy - 4.5], [fx + w * 0.3, fy - 6], [fx + w * 0.92, fy - 1.8], [fx + w * 0.2, fy - 1], [fx - w * 0.5, fy - 1]], P.sh, tag);
  R.line(fx - w * 0.5, fy - 5, fx + w * 0.3, fy - 6.5, P.shH, 1, tag); R.line(fx + w * 0.3, fy - 6.5, fx + w * 0.9, fy - 2.5, shM, 1, tag);   // lit brow edge
  R.line(fx - w * 0.3, fy - 2, fx + w * 0.75, fy - 1, '#120e10', 1, tag);   // brow crease over the eyes
  for (const [x, y, l] of [[w * 0.55, 0, 2], [w * 0.35, 1, 1], [w * 0.72, 1, 1], [w * 0.45, -1, 1]]) { R.rect(fx + x, fy + y, l, 1, P.eye, tag); E.rect(fx + x, fy + y, l, 1, P.eye); }
  E.px(fx + w * 0.55, fy, '#ffffff');
}
function ribCage(R, cx, cy, rx, ry, C, tag = 6) {   // bone ribs over a dark carapace: crown light, bone, shadow; a sternum ridge
  const k = R.k || 1, I = R.inner || R; const gap = 10;
  for (let Y = Math.floor((cy - ry) * k); Y <= Math.ceil((cy + ry) * k); Y++) for (let X = Math.floor((cx - rx) * k); X <= Math.ceil((cx + rx) * k); X++) {
    const x = (X + 0.5) / k, y = (Y + 0.5) / k; const nx = (x - cx) / rx, ny = (y - cy) / ry; if (nx * nx + ny * ny > 1) continue;
    let c = nx < -0.4 ? 5 : nx > 0.5 ? 7 : 6;   // carapace under the ribs
    const yy = y - (cy - ry + 5) - nx * nx * 7; const i = Math.floor(yy / gap); const w = yy - i * gap; const half = 1 - i * 0.12;
    if (i >= 0 && i < 4 && Math.abs(nx) < half && w < 4.2) { c = w < 1 ? 0 : w < 3.2 ? 1 : 2; if (nx > 0.45 && c < 2) c++; if (Math.abs(nx) > half - 0.12) c = 2; }
    if (Math.abs(x - cx - 1) < 1.6 && ny > -0.75 && ny < 0.6) c = Math.abs(x - cx - 1) < 0.6 ? 0 : 1;   // sternum
    if (c === 1 && hsh(X, Y) > 0.93) c = 2;
    I.px(X, Y, C[c], tag);
  }
}
function ironHead(R, ex, ey, ux, uy, hh, hw, C, moss, tag = 6) {   // beveled maul head: striking caps, banded and riveted, moss on the crown
  const k = R.k || 1, I = R.inner || R; const px = -uy, py = ux; const ext = hh + hw + 2;
  const L = [-0.6, -0.8];
  for (let Y = Math.floor((ey - ext) * k); Y <= Math.ceil((ey + ext) * k); Y++) for (let X = Math.floor((ex - ext) * k); X <= Math.ceil((ex + ext) * k); X++) {
    const x = (X + 0.5) / k - ex, y = (Y + 0.5) / k - ey; const u = x * ux + y * uy, v = x * px + y * py;
    // a hewn, broken outline: chunks bitten out of the long faces and the striking caps, so the block never reads as a box
    const bv = hsh(Math.floor((u + 60) / 5), v > 0 ? 3 : 4), bu = hsh(Math.floor((v + 60) / 6), u > 0 ? 5 : 6);
    const hwE = hw - (bv > 0.72 ? 2.6 : bv > 0.5 ? 1.2 : 0), hhE = hh - (bu > 0.7 ? 2.2 : bu > 0.45 ? 1 : 0);
    if (Math.abs(u) > hhE || Math.abs(v) > hwE) continue; if (Math.abs(u) + Math.abs(v) > hh + hw - 5 - bv * 3) continue;   // chamfered, uneven corners
    const du = hhE - Math.abs(u), dv = hwE - Math.abs(v); const cap = dv < 6;
    if (du < 0.7 || dv < 0.7 || Math.abs(u) + Math.abs(v) > hh + hw - 3.7) { I.px(X, Y, '#0b0a10', tag); continue; }
    let n = null; if (du < 2.6 && du < dv) n = [ux * Math.sign(u), uy * Math.sign(u)]; else if (dv < 2.6) n = [px * Math.sign(v), py * Math.sign(v)];
    const edge = Math.min(du, dv); if (edge < 3.2 && hsh(Math.floor(X / (3 * k)), Math.floor(Y / (3 * k))) > 0.84) { I.px(X, Y, edge < 1.8 ? '#0b0a10' : C[4], tag); continue; }   // chips knocked out of the rim
    const gl = -(x * L[0] + y * L[1]) / ext + (hsh(X, Y) - 0.5) * 0.12;   // face shading falls across the block from the light
    let c = gl > 0.18 ? 1 : gl < -0.22 ? 3 : 2; if (cap) c = Math.min(3, c + 1);
    if (n) { const lit = -(n[0] * L[0] + n[1] * L[1]); c = lit > 0.35 ? (edge < 1.6 ? 5 : 0) : lit < -0.35 ? 4 : 3; }
    else if (cap && dv < 6 && dv > 5) c = 4;   // seam between cap and core
    else if (!cap && (Math.abs(Math.abs(v) - 7) < 1.3)) c = Math.abs(Math.abs(v) - 7) < 0.5 ? 4 : 3;   // iron bands
    else if (hsh(X, Y) > 0.93) c = Math.min(4, c + 1);
    const st = hsh(Math.floor(X / (2 * k)), Math.floor(Y / (5 * k))); if (!n && st > 0.86) c = Math.min(4, c + 1); else if (!n && st < 0.08) c = Math.max(1, c - 1);   // weathered strata in the stone
    I.px(X, Y, C[c] || '#f4f2fa', tag);
  }
  for (const v of [-7, 7]) for (const u of [-hh + 4, 0, hh - 4]) { const x = ex + ux * u + px * v, y = ey + uy * u + py * v; const X = Math.round(x * k), Y = Math.round(y * k); I.rect(X, Y, 2, 2, C[4], tag); I.px(X, Y, C[0], tag); }   // rivets: a lit head over its shadow
  for (let i = 0; i < 7; i++) {   // moss slung over the outer face, strands hanging world-down
    const v = -hw + 7 + i * ((2 * hw - 14) / 6); const x = ex + ux * (hh - 1) + px * v, y = ey + uy * (hh - 1) + py * v;
    R.ellipse(x, y, 3, 2, moss[0], tag); R.px(x - 1, y - 1, moss[1], tag); if (i % 2 === 0) R.line(x, y, x + 0.5, y + 3 + (i % 3) * 2, moss[0], 1, tag);
  }
}
function legs(R, pts, col, w = 2) { for (const p of pts) R.stroke(p, w, Math.max(1, w - 1), col, 4); }

// ---------- regular archetypes ----------
let FORM = 'mossbound-ruins';   // the biome being built: regular archetypes change silhouette per biome, not only colour
function crawler(P, t, pose) {   // plated grub high on jointed legs, a chitin wedge head with hooked pale pincers, faces right. 56x38, anchor bottom centre
  const f = frame(56, 38); const { R, E } = f; const b = pose === 'hurt' ? 2 : Math.round(S(t * Math.PI * 2) * 0.6);
  const ph = t * Math.PI * 2; const base = 36;
  const V = { 'mossbound-ruins': 'thorn', 'violet-catacombs': 'louse', 'fungal-grotto': 'cap', 'drowned-cistern': 'isopod', 'frozen-archive': 'shard', 'amber-foundry': 'rhino' }[FORM] || 'thorn';
  const low = V === 'isopod' ? 5 : V === 'louse' ? 2 : 0;                     // isopods hug the ground, lice sit a little lower
  const by = base - 15 + b + low; const rx = V === 'isopod' ? 20 : V === 'rhino' ? 15 : 17, ry = V === 'isopod' ? 7 : V === 'rhino' ? 11 : 9.5; const cx = V === 'rhino' ? 24 : 25;
  const farC = toHex(mixc(hex(P.shD), [0, 0, 0], 0.35));
  const nLeg = V === 'isopod' ? 5 : 3, gap = V === 'isopod' ? 7 : 9, legH = V === 'isopod' ? 4 : 7;
  const leg = (x, i, near) => { const sw = S(ph + i * 1.9) * (V === 'isopod' ? 2 : 3.2); const lift = Math.max(0, S(ph + i * 1.9)) * 2; const kx = x + 3 + sw * 0.5, ky = by + 3 - lift * 0.6 + (V === 'isopod' ? 2 : 0); const fx = x + 6 + sw, fy = base - lift * 0.5;   // knees at the flank: legs come out from under the shell, never across it
    R.stroke([[x, by + 4], [kx, ky]], near ? 3 : 2.5, 2, near ? P.shD : farC, 4); R.stroke([[kx, ky], [fx, fy]], 2, 1, near ? P.shD : farC, 4); if (near) R.px(kx, ky - 1, P.shL, 4); };
  for (let i = 0; i < nLeg; i++) leg(14 + i * gap - (V === 'isopod' ? 6 : 0), i + 3, false);
  if (V === 'louse' || V === 'isopod') {   // a segmented tail: the louse curls a pale stinger up over its back, the isopod spreads a flat fan
    const tx = cx - rx + 1, ty = by;
    if (V === 'louse') { const sw = S(ph) * 1.2; const seg = [[tx + 3, ty - 2], [tx - 3, ty - 7], [tx - 3, ty - 14 + sw], [tx + 3, ty - 19 + sw], [tx + 11, ty - 21 + sw]];   // a scorpion tail: thick segments rising off the rump and arching forward over the back
      for (let i = 0; i < seg.length - 1; i++) { R.stroke([seg[i], seg[i + 1]], 5.5 - i * 0.9, 4.6 - i * 0.9, P.sh, 4); R.ellipse(seg[i + 1][0], seg[i + 1][1], 2.6 - i * 0.4, 1.6, P.shL, 6); R.px(seg[i + 1][0] - 1, seg[i + 1][1] - 1, P.shH, 6); }
      const [bx, by2] = seg[seg.length - 1]; R.poly([[bx - 1, by2 - 2], [bx + 7, by2 + 3], [bx, by2 + 2]], P.belly, 6); R.px(bx + 6, by2 + 2, '#fbf2dc', 6); E.px(bx + 2, by2, P.acc); }   // a bone barb aimed ahead
    else { R.poly([[tx + 2, ty - 3], [tx - 7, ty - 6], [tx - 8, ty + 1], [tx - 6, ty + 5], [tx + 2, ty + 3]], P.shD, 4); for (const dy of [-4, 0, 3]) R.line(tx + 1, ty, tx - 6, ty + dy, P.sh, 1, 4); }
  }
  // plated, segmented shell: dark underside, lit plates, a highlight on each crown, glowing pores
  R.ellipse(cx, by + 1, rx + 1, ry - 0.5, P.shD, 2);
  if (V === 'thorn') spines(R, cx, by - 1, rx, ry, 5, 7, [P.shL, P.shD], 205, 300);
  if (V === 'shard') for (let i = 0; i < 4; i++) {   // ice crystals grown out of the shell: pale angular shards, a lit face and a dark face, cold glow at the root
    const a = rad(212 + i * 26); const x0 = cx + Cc(a) * (rx - 2), y0 = by - 1 + S(a) * (ry - 2); const L = 8 + (i % 2) * 5, w = 2.6;
    const tip = [x0 + Cc(a) * L * 0.5 - 2, y0 + S(a) * L]; R.poly([[x0 - w, y0], tip, [x0 + w, y0 + 1]], '#5a7488', 4); R.poly([[x0 - w, y0], tip, [x0, y0 + 0.5]], '#d8eef6', 6); R.px(tip[0], tip[1], '#ffffff', 6); E.px(x0, y0, '#7fd4ff');
  }
  const nSeg = V === 'isopod' ? 7 : V === 'louse' ? 4 : V === 'rhino' ? 3 : 5;
  segShell(R, cx, by - 1, rx, ry, [P.shH, toHex(mixc(hex(P.shL), hex(P.shH), 0.4)), P.shL, P.sh, P.shD], nSeg);
  if (V === 'louse') for (let i = 0; i < 4; i++) { const x = cx - rx + 6 + i * 7; R.line(x, by - ry + 1, x - 1, by + 3, P.belly, 1, 6); R.px(x, by - ry + 1, '#fbf2dc', 6); }   // bone ribs over the dome
  if (V === 'cap') for (const [ox, oy, r] of [[-7, -9, 7], [4, -11, 5.5], [11, -6, 4]]) {   // a crop of fungus riding the shell: stalk, gilled underside, a lit cap with glowing freckles
    const x = cx + ox, y = by + oy; R.rect(x - 1, y, 2, 5, P.belly, 4); R.ellipse(x, y + 0.5, r, r * 0.38, '#3a2a22', 4); R.ellipse(x, y - r * 0.25, r, r * 0.55, '#7d4a3a', 6); R.ellipse(x - r * 0.25, y - r * 0.45, r * 0.6, r * 0.3, '#b8735a', 6);
    for (let k = 0; k < 3; k++) { const sx = x - r * 0.5 + k * r * 0.5, sy = y - r * 0.3 - (k === 1 ? 1 : 0); R.px(sx, sy, P.acc, 6); E.px(sx, sy, P.acc); }
  }
  if (V === 'rhino') for (const ox of [-8, 2]) { R.rect(cx + ox, by - ry + 3, 4, 2, '#2a0b05', 6); R.rect(cx + ox + 1, by - ry + 3, 2, 1, P.acc, 6); E.rect(cx + ox, by - ry + 3, 4, 2, P.acc); }   // furnace vents glowing in the back plates
  spots(R, E, cx, by - 1, rx - 2, ry - 2.5, V === 'thorn' ? 4 : 3, P);
  for (let i = 0; i < nLeg; i++) leg(10 + i * gap - (V === 'isopod' ? 6 : 0), i, true);
  // face: brow ridge, burning eyes, a pair of hooked pincers thrust forward; each biome its own crest
  const fx = cx + rx + 1, fy = by + 1;
  const pin = (dy, sp) => { R.stroke([[fx + 4, fy + dy], [fx + 10 + sp, fy + dy + 1], [fx + 13 + sp, fy + dy + 4], [fx + 10 + sp, fy + dy + 6]], 2.4, 1.2, P.belly, 6); R.px(fx + 9 + sp, fy + dy, '#fbf2dc', 6); };
  const open = pose === 'hurt' ? 0 : Math.round(Math.max(0, S(ph * 2)) * 2);
  if (V !== 'rhino' && V !== 'louse') { pin(1 - open, 0); pin(4 + open, -2); }
  if (V === 'louse') for (const sd of [0, 1]) R.stroke([[fx + 3, fy + 3 + sd * 2], [fx + 7 + open, fy + 5 + sd * 2], [fx + 8, fy + 7 + sd]], 1.8, 1, P.belly, 6);   // short mandibles under the head
  bugHead(R, E, fx - 1, fy, V === 'isopod' ? 8 : 10, P);
  if (V === 'thorn') { R.stroke([[fx - 2, fy - 6], [fx - 1, fy - 11], [fx + 3, fy - 14], [fx + 7, fy - 13]], 2.6, 0.8, P.shD, 4); R.line(fx - 1, fy - 10, fx + 3, fy - 13, P.shL, 1, 6); }
  if (V === 'rhino') { R.stroke([[fx + 2, fy - 2], [fx + 9, fy - 5], [fx + 13, fy - 11], [fx + 12, fy - 16]], 5, 1, P.shD, 4); R.stroke([[fx + 3, fy - 3], [fx + 9, fy - 6], [fx + 12, fy - 12]], 1, 1, P.shH, 6); R.px(fx + 12, fy - 16, '#fbf2dc', 6); }   // a great hooked horn instead of pincers
  if (V === 'isopod') for (const [dx, dy] of [[0, 0], [2, 3]]) { const sw = S(ph * 1.5 + dx) * 1.2; R.stroke([[fx + 1, fy - 4 + dy], [fx + 8, fy - 10 + dy + sw], [fx + 15, fy - 9 + dy + sw]], 1.2, 1, P.shL, 4); }   // long feelers sweeping forward
  if (V === 'shard') { R.poly([[fx - 3, fy - 5], [fx + 2, fy - 15], [fx + 4, fy - 5]], '#5a7488', 4); R.poly([[fx - 3, fy - 5], [fx + 2, fy - 15], [fx, fy - 5]], '#d8eef6', 6); }
  if (V === 'cap') { R.ellipse(fx + 1, fy - 6, 3.5, 1.5, '#7d4a3a', 6); R.px(fx + 1, fy - 7, P.acc, 6); E.px(fx + 1, fy - 7, P.acc); }
  return finish(f);
}
function wallcrawler(P, t, pose) {   // spiked crawler, square frame so it can be rotated onto walls/ceilings
  const f = frame(44, 44); const { R, E } = f; const ph = t * Math.PI * 2; const base = 42; const b = pose === 'hurt' ? 2 : 0;
  for (let i = 0; i < 4; i++) { const x = 10 + i * 7, sw = S(ph + i * 1.7) * 3; legs(R, [[[x, base - 5], [x + sw - 2, base - 2], [x + sw - 2, base]]], P.shD, 2); }
  R.ellipse(21, base - 8 + b, 15, 7.5, P.sh, 2); R.ellipse(21, base - 10 + b, 12, 5, P.shL, 2);
  for (let i = 0; i < 4; i++) { const x = 12 + i * 6; R.poly([[x - 2, base - 13 + b], [x + 1, base - 22 - (i % 2) * 4 + b], [x + 3, base - 13 + b]], P.shH, 7); E.poly([[x, base - 14 + b], [x + 1, base - 20 - (i % 2) * 4 + b], [x + 2, base - 14 + b]], mixc(hex(P.acc), [0, 0, 0], 0.55)); }
  R.ellipse(35, base - 6 + b, 5, 4, P.belly, 2); R.px(38, base - 7 + b, P.eye, 6); E.px(38, base - 7 + b, P.eye); E.px(38, base - 6 + b, P.eye); R.px(38, base - 6 + b, P.eye, 6);
  return finish(f);
}
function flyer(P, t, pose) {   // winged bug, 46x40, anchor centre-bottom of body
  const f = frame(46, 40); const { R, E } = f; const ph = t * Math.PI * 2; const flap = pose === 'windup' ? -1 : pose === 'dive' ? 0.2 : S(ph * 2);
  const cy = 20 + (pose === 'hurt' ? 1 : Math.round(S(ph) * 1.2));
  const wing = (dx, back) => { const a = rad(-60 + flap * 55); const L = 17; const x1 = 20 + dx + Cc(a) * L * 0.4, y1 = cy - 4 - S(-a) * L; R.poly([[20 + dx, cy - 4], [x1 - 6, y1 + 1], [x1 + 2, y1 - 2], [24 + dx, cy - 3]], back ? mixc(hex(P.shH), hex(P.sh), 0.5) : P.shH, 8); };
  wing(-4, true);
  legs(R, [[[19, cy + 5], [17, cy + 10], [15, cy + 12]], [[24, cy + 5], [24, cy + 11], [22, cy + 13]]], P.shD, 1);
  R.ellipse(22, cy + 1, 10, 7, P.sh, 2); R.ellipse(21, cy - 1, 8, 4.5, P.shL, 2);
  R.poly([[12, cy + 2], [4, cy + 4 + (pose === 'dive' ? 2 : 0)], [13, cy + 5]], P.shD, 2);   // stinger tail
  R.ellipse(32, cy + 1, 6, 5.5, P.belly, 2); R.rect(34, cy - 1, 2, 2, P.eye, 6); E.rect(34, cy - 1, 2, 2, P.eye);
  R.line(35, cy + 4, 40, cy + 6 + (pose === 'dive' ? 2 : 0), P.shD); R.line(34, cy + 5, 38, cy + 8, P.shD);
  wing(2, false);
  return finish(f);
}
function hopper(P, t, pose) {   // squat leaper: a ridged shell over a bone-masked toad face, thick hind legs, clawed forelegs. 46x42
  const f = frame(46, 42); const { R, E } = f; const base = 40;
  const cr = pose === 'crouch' ? 5 : pose === 'jump' ? -4 : pose === 'land' ? 3 : Math.round(S(t * Math.PI * 2) * 1);
  const st = pose === 'jump' ? 4 : 0; const cy = base - 15 + cr - st / 2; const jawD = toHex(mixc(hex(P.belly), [60, 40, 30], 0.4));
  // hind leg: a heavy thigh with a lit crown, the shin, a splayed clawed foot
  if (pose === 'jump') { R.ellipse(12, cy + 4, 6, 5, P.shD, 4); R.stroke([[10, cy + 7], [5, base - 6], [2, base - 2]], 3.4, 2.2, P.shD, 4); }
  else { R.ellipse(14, cy + 5, 7.5, 6.5, P.shD, 4); R.ellipse(12, cy + 3, 4, 2.5, P.sh, 4); R.stroke([[9, cy + 9], [11, base - 2]], 3.4, 2.6, P.shD, 4); R.rect(6, base - 2, 10, 2, P.shD, 4); for (const x of [6, 9, 14]) R.px(x, base - 1, P.belly, 6); }
  // body dome with three ridged plates, each lit on its crown, glowing pores between
  R.ellipse(22, cy, 14, 11 + st / 2, P.shD, 2);
  spines(R, 22, cy - 1, 13, 10 + st / 2, 4, 6, [P.shL, P.shD], 200, 290);
  segShell(R, 22, cy - 1, 13, 10 + st / 2, [P.shH, toHex(mixc(hex(P.shL), hex(P.shH), 0.4)), P.shL, P.sh, P.shD], 4);
  spots(R, E, 21, cy - 1, 12, 8, 3, P);
  // clawed foreleg
  R.stroke([[29, cy + 5], [33, cy + 10], [32, base - 1]], 3, 2, P.shD, 4); for (const x of [31, 33, 35]) R.px(x, base - 1, P.belly, 6);
  // bone mask: brow, deep sockets with burning eyes, a wide toothed jaw; two hooked horns
  const fx = 34, fy = cy - 2;
  bugHead(R, E, fx - 2, fy, 10, P);
  R.poly([[fx - 4, fy + 4], [fx + 8, fy + 2], [fx + 7, fy + 5], [fx - 3, fy + 6]], '#120e10', 6);   // the jaw gapes under the head
  R.stroke([[fx - 3, fy - 5], [fx - 8, fy - 9], [fx - 13, fy - 9], [fx - 16, fy - 6]], 3, 0.8, P.shD, 4); R.line(fx - 4, fy - 6, fx - 12, fy - 10, P.shL, 1, 6);   // horns swept back
  R.stroke([[fx + 2, fy - 6], [fx + 1, fy - 12], [fx - 3, fy - 16]], 2.6, 0.8, P.shD, 4);
  for (const x of [fx - 2, fx + 2, fx + 5]) R.line(x, fy + 3, x + 0.5, fy + 5, '#e9dcc0', 1, 6);   // fangs in the gape
  return finish(f);
}
function spitter(P, t, pose) {   // rooted sac creature that lobs globs, 44x46
  const f = frame(44, 46); const { R, E } = f; const base = 45; const inf = pose === 'windup' ? 3 + t * 3 : pose === 'spit' ? -2 : S(t * Math.PI * 2) * 1.2;
  for (let i = 0; i < 5; i++) R.stroke([[10 + i * 6, base], [12 + i * 5, base - 6]], 3, 2, P.shD, 4);
  R.ellipse(22, base - 15, 13 + inf * 0.6, 13 + inf, P.sh, 2); R.ellipse(20, base - 19 - inf * 0.5, 9 + inf * 0.4, 8 + inf * 0.5, P.shL, 2);
  for (let i = 0; i < 4; i++) { const a = rad(200 + i * 40); R.ellipse(22 + Cc(a) * 10, base - 15 + S(a) * 10, 2, 2, P.shH, 7); E.px(22 + Cc(a) * 10, base - 15 + S(a) * 10, mixc(hex(P.acc), [0, 0, 0], 0.4)); }
  const my = base - 28 - inf; R.ellipse(22, my, pose === 'spit' ? 7 : 5, pose === 'spit' ? 5 : 3, P.shD, 2); R.ellipse(22, my, pose === 'spit' ? 5 : 3, pose === 'spit' ? 3 : 1.5, P.acc, 6); E.ellipse(22, my, pose === 'spit' ? 5 : 3, pose === 'spit' ? 3 : 1.5, P.acc);
  R.rect(15, base - 21, 2, 2, P.eye, 6); R.rect(27, base - 21, 2, 2, P.eye, 6); E.rect(15, base - 21, 2, 2, P.eye); E.rect(27, base - 21, 2, 2, P.eye);
  return finish(f);
}
function charger(P, t, pose) {   // horned heavy beetle, 64x44
  const f = frame(64, 44); const { R, E } = f; const base = 42; const ph = t * Math.PI * 2;
  const low = pose === 'charge' ? 5 : pose === 'windup' ? -3 : pose === 'stun' ? 3 : 0; const sp = pose === 'charge' ? 2.2 : 1;
  for (let i = 0; i < 3; i++) { const x = 18 + i * 11, sw = S(ph * sp + i * 2.1) * (pose === 'charge' ? 6 : 3); legs(R, [[[x, base - 10], [x + sw - 3, base - 5], [x + sw - 5, base]]], P.shD, 3); }
  R.ellipse(28, base - 17 + low * 0.3, 20, 13, P.sh, 2); R.ellipse(26, base - 21 + low * 0.3, 16, 8, P.shL, 2); R.ellipse(22, base - 25 + low * 0.3, 8, 2.5, P.shH, 2); spots(R, E, 28, base - 17 + low * 0.3, 17, 11, 5, P);
  R.line(28, base - 30, 28, base - 6, P.shD);
  const hx = 46, hy = base - 14 + low;
  R.ellipse(hx, hy, 8, 7, P.belly, 2);
  R.poly([[hx + 2, hy - 4], [hx + 17, hy - 12 - low * 0.8], [hx + 7, hy + 1]], P.shH, 7);   // horn
  R.rect(hx + 3, hy - 2, 2, 2, P.eye, 6); E.rect(hx + 3, hy - 2, 2, 2, P.eye);
  if (pose === 'stun') { for (let i = 0; i < 3; i++) E.px(hx - 2 + i * 4, hy - 12 - (i % 2) * 2, P.acc); }
  return finish(f);
}
function knight(P, t, pose) {   // shielded bug knight with a long blade, 64x64, anchor bottom centre (32)
  const f = frame(64, 64); const { R, E } = f; const base = 62; const ph = t * Math.PI * 2;
  const walk = pose === 'walk'; const sw = walk ? S(ph) * 5 : 0; const lunge = pose === 'slash' ? 6 : pose === 'windup' ? -4 : 0; const cr = pose === 'leap' ? -2 : pose === 'land' ? 4 : 0;
  const hipY = base - 16 + cr, hipX = 30 + lunge * 0.5;
  legs(R, [[[hipX - 2, hipY], [hipX - 4 - sw, hipY + 8], [hipX - 3 - sw, base]], [[hipX + 3, hipY], [hipX + 5 + sw, hipY + 8], [hipX + 6 + sw, base]]], P.shD, 4);
  // cape
  R.poly([[hipX - 6, hipY - 22], [hipX - 14 - (walk ? 2 : 0), hipY + 6], [hipX - 2, hipY + 2]], mixc(hex(P.shD), [20, 10, 20], 0.4), 3);
  R.ellipse(hipX, hipY - 10, 9, 12, P.sh, 2); R.ellipse(hipX - 1, hipY - 13, 7, 8, P.shL, 2);
  // head with horned helm
  const hx = hipX + 3 + lunge * 0.3, hy = hipY - 26;
  // horned skull helm: crisp bone (no soft shading), a lit brow, deep sockets with burning eyes, swept horns of dark keratin
  const horn = toHex(mixc(hex(P.belly), [40, 26, 30], 0.62)), hornL = toHex(mixc(hex(P.belly), [40, 26, 30], 0.25)), boneD = toHex(mixc(hex(P.belly), [70, 50, 40], 0.35));
  R.stroke([[hx - 4, hy - 4], [hx - 9, hy - 9], [hx - 14, hy - 10], [hx - 17, hy - 7]], 3.2, 1, horn, 6); R.stroke([[hx - 5, hy - 5], [hx - 10, hy - 10], [hx - 14, hy - 11]], 1, 1, hornL, 6);
  R.stroke([[hx + 3, hy - 5], [hx + 6, hy - 11], [hx + 4, hy - 16], [hx + 1, hy - 18]], 3, 1, horn, 6); R.px(hx + 6, hy - 12, hornL, 6);
  R.ellipse(hx, hy, 7, 7, boneD, 6); boneMask(R, hx - 0.5, hy - 0.8, 6.2, 6, P);
  R.poly([[hx - 1, hy + 3], [hx + 7, hy + 3], [hx + 6, hy + 8], [hx, hy + 7]], boneD, 6); for (const x of [hx, hx + 2, hx + 4]) R.line(x, hy + 4, x + 0.5, hy + 6, '#fbf2dc', 1, 6); R.line(hx, hy + 7, hx + 6, hy + 7, '#140f0c', 1, 6);   // a long fanged jaw
  R.poly([[hx - 2, hy - 3], [hx + 3, hy - 1], [hx + 3, hy + 2], [hx - 1, hy + 1]], '#140f0c', 6); R.poly([[hx + 4, hy - 1], [hx + 7, hy - 3], [hx + 7, hy + 1], [hx + 4, hy + 2]], '#140f0c', 6);   // angular sockets
  R.rect(hx - 1, hy, 3, 1, P.eye, 6); R.rect(hx + 4, hy, 2, 1, P.eye, 6); E.rect(hx - 1, hy, 3, 1, P.eye); E.rect(hx + 4, hy, 2, 1, P.eye); E.px(hx, hy, '#ffffff');
  // blade arm
  let a = pose === 'windup' ? -150 : pose === 'slash' ? 15 : pose === 'leap' ? -110 : -40; if (walk) a += S(ph) * 6;
  const sx = hipX + 5, sy = hipY - 18; const ex = sx + Cc(rad(a)) * 22, ey = sy + S(rad(a)) * 22;
  R.stroke([[sx, sy], [sx + Cc(rad(a)) * 6, sy + S(rad(a)) * 6]], 4, 3, P.shD, 4);
  R.line(sx + Cc(rad(a)) * 5, sy + S(rad(a)) * 5, ex, ey, '#d8dee6', 2, 7); R.line(sx + Cc(rad(a)) * 6, sy + S(rad(a)) * 6 + 1, ex, ey + 1, '#8792a0', 1, 7);
  // shield on the front arm
  if (pose !== 'slash') { const shx = hipX + 9 + (pose === 'block' ? 4 : 0), shy = hipY - 12; R.ellipse(shx, shy, 4, 9, P.shH, 7); R.ellipse(shx + 1, shy, 2, 6, P.sh, 7); }
  return finish(f);
}
function thrower(P, t, pose) {   // hunched lobber, 48x52
  const f = frame(48, 52); const { R, E } = f; const base = 50; const ph = t * Math.PI * 2; const walk = pose === 'walk'; const sw = walk ? S(ph) * 4 : 0;
  legs(R, [[[20, base - 14], [18 - sw, base - 6], [18 - sw, base]], [[26, base - 14], [28 + sw, base - 6], [29 + sw, base]]], P.shD, 4);
  R.ellipse(23, base - 22, 11, 11, P.sh, 2); R.ellipse(20, base - 26, 9, 6, P.shL, 2); R.ellipse(16, base - 29, 5, 2, P.shH, 2);
  R.ellipse(32, base - 22, 6, 5, P.belly, 2); R.rect(34, base - 24, 2, 2, P.eye, 6); E.rect(34, base - 24, 2, 2, P.eye);
  const a = pose === 'windup' ? -160 : pose === 'throw' ? -20 : -70 + S(ph) * 5; const sx = 22, sy = base - 28; const ex = sx + Cc(rad(a)) * 15, ey = sy + S(rad(a)) * 15;
  R.stroke([[sx, sy], [ex, ey]], 4, 3, P.shD, 4);
  if (pose === 'windup') { R.ellipse(ex, ey, 4, 4, P.acc, 6); E.ellipse(ex, ey, 3, 3, P.acc); }
  return finish(f);
}
function caster(P, t, pose) {   // floating robed wraith, 46x58
  const f = frame(46, 58); const { R, E } = f; const ph = t * Math.PI * 2; const by = Math.round(S(ph) * 2);
  const robe = [[23, 12 + by], [10, 44 + by], [14 + S(ph * 2) * 2, 54 + by], [20, 48 + by], [26, 55 + by], [31 - S(ph * 2) * 2, 50 + by], [36, 44 + by]];
  R.poly(robe, P.sh, 2); R.poly([[23, 14 + by], [15, 40 + by], [31, 40 + by]], P.shL, 2);
  R.ellipse(23, 13 + by, 8, 8, P.shD, 2); R.ellipse(23, 15 + by, 5, 5, '#120e16', 2);
  R.rect(20, 14 + by, 2, 2, P.eye, 6); R.rect(25, 14 + by, 2, 2, P.eye, 6); E.rect(20, 14 + by, 2, 2, P.eye); E.rect(25, 14 + by, 2, 2, P.eye);
  const cast = pose === 'cast'; const ax = cast ? 40 : 34, ay = cast ? 22 + by : 30 + by;
  R.stroke([[29, 24 + by], [ax, ay]], 3, 2, P.sh, 4); R.stroke([[17, 24 + by], [8, 30 + by]], 3, 2, P.sh, 4);
  const orb = cast ? 4.5 : 2.5; R.ellipse(ax + 2, ay - 1, orb, orb, P.acc, 6); E.ellipse(ax + 2, ay - 1, orb, orb, P.acc); E.px(ax + 2, ay - 1, '#ffffff');
  R.ellipse(23, 32 + by, 3, 3, P.acc, 6); E.ellipse(23, 32 + by, 3, 3, P.acc);
  return finish(f);
}

const ARCH = {
  crawler: { fn: crawler, anims: { walk: ['walk', 4, 8], hurt: ['hurt', 1, 1] } },
  wallcrawler: { fn: wallcrawler, anims: { walk: ['walk', 4, 8], hurt: ['hurt', 1, 1] }, rot: true },
  flyer: { fn: flyer, anims: { fly: ['fly', 4, 12], windup: ['windup', 1, 1], dive: ['dive', 2, 10], hurt: ['hurt', 1, 1] } },
  hopper: { fn: hopper, anims: { idle: ['idle', 4, 4], crouch: ['crouch', 1, 1], jump: ['jump', 1, 1], land: ['land', 1, 1], hurt: ['land', 1, 1] } },
  spitter: { fn: spitter, anims: { idle: ['idle', 4, 5], windup: ['windup', 3, 6], spit: ['spit', 1, 1], hurt: ['spit', 1, 1] } },
  charger: { fn: charger, anims: { walk: ['walk', 4, 7], windup: ['windup', 2, 10], charge: ['charge', 4, 16], stun: ['stun', 1, 1], hurt: ['stun', 1, 1] } },
  knight: { fn: knight, anims: { idle: ['idle', 2, 2], walk: ['walk', 6, 9], windup: ['windup', 1, 1], slash: ['slash', 1, 1], block: ['block', 1, 1], leap: ['leap', 1, 1], land: ['land', 1, 1], hurt: ['land', 1, 1] } },
  thrower: { fn: thrower, anims: { idle: ['idle', 3, 4], walk: ['walk', 4, 7], windup: ['windup', 1, 1], throw: ['throw', 1, 1], hurt: ['idle', 1, 1] } },
  caster: { fn: caster, anims: { float: ['float', 6, 6], cast: ['cast', 2, 6], hurt: ['float', 1, 1] } },
};

export const ENEMY_K = 1.5, BOSS_K = 1.8;
export const ESCALE = { crawler: 1.75, hopper: 1.7, charger: 1.4, spitter: 1.4, knight: 1.3, thrower: 1.3, caster: 1.3, flyer: 1.35, wallcrawler: 1.1 };
export function buildEnemy(ai, biome) {
  const A = ARCH[ai] || ARCH.crawler; const P = PAL[biome] || PAL['mossbound-ruins']; K = ENEMY_K * (ESCALE[ai] || 1); FORM = biome;
  const frames = [], glows = [], anims = {};
  for (const [name, [pose, n, fps]] of Object.entries(A.anims)) {
    anims[name] = { start: frames.length, n, fps, loop: n > 1 };
    for (let i = 0; i < n; i++) { const f = A.fn(P, i / n, pose); frames.push(f.R.inner || f.R); glows.push(f.E.inner || f.E); }
  }
  let rotStarts = null;
  if (A.rot) {   // three extra copies rotated onto right wall, ceiling, left wall
    const n = frames.length; rotStarts = [0];
    for (let k = 1; k < 4; k++) { rotStarts.push(frames.length); for (let i = 0; i < n; i++) { frames.push(rot90(frames[i], 4 - k)); glows.push(rot90(glows[i], 4 - k)); } }
  }
  const s = sheetOf(frames, 8), g = sheetOf(glows, 8); const off = Math.round(K); K = 1;
  const w = frames[0].w, h = frames[0].h;
  return { sheet: { ...s, ax: Math.floor(w / 2), ay: h - off }, glow: { ...g, ax: Math.floor(w / 2), ay: h - off }, anims, rotStarts, w, h };
}

// ---------- bosses ----------
function warden(P, t, pose) {   // The Mossback Warden: a hulking beetle knight with a skull mask, a garden of moss on its shell and a stone maul
  const f = frame(160, 142); const { R, E } = f; const base = 140; const ph = t * Math.PI * 2;
  const walk = pose === 'walk'; const sw = walk ? S(ph) * 7 : 0; const cr = pose === 'windup' ? 6 : pose === 'slam' ? 9 : pose === 'leap' ? -6 : pose === 'stagger' ? 10 : Math.round(S(ph) * 1.2);
  const lean = pose === 'charge' ? 12 : pose === 'windup' ? -6 : pose === 'slam' ? 8 : 0;
  const carap = '#17142a', carapL = '#2b3149', moss = '#3b6446', mossL = '#6fa06a', rust = '#93461f', rustL = '#c4652f', rustD = '#5a2814', bone = '#ebe0c5', boneD = '#a89c80', socket = '#140f0c', wood = '#4a3826', stone = '#8a8576', stoneD = '#5d5a52', iron = '#34333a';
  const hipX = 64 + lean * 0.4, hipY = base - 34 + cr;
  // back leg, then the shell, then the front leg
  legs(R, [[[hipX - 6, hipY], [hipX - 16 - sw, hipY + 18], [hipX - 12 - sw, base - 1]]], carap, 12);
  R.poly([[hipX - 22 - sw, base], [hipX - 4 - sw, base], [hipX - 8 - sw, base - 5], [hipX - 18 - sw, base - 6]], carap, 4);
  const shx = hipX - 10 + lean * 0.3, shy = hipY - 30;
  R.ellipse(shx, shy, 36, 33, carap, 2); segShell(R, shx - 1, shy - 1, 34, 31, ['#7d98a2', '#4f6b7a', '#344a5c', '#222842', '#100c1e'], 5, 2);   // a carapace of overlapping plates, hard-edged, not a smooth dome
  for (let k = 0; k < 4; k++) {   // cracks and chips: a jagged dark split with a lit lip, and bites out of the plate edges
    let x = shx - 22 + k * 13 + hsh(k, 31) * 6, y = shy - 18 + hsh(k, 33) * 10; const pts = [[x, y]]; for (let j = 0; j < 5; j++) { x += (hsh(k * 9 + j, 35) - 0.5) * 6; y += 2.2 + hsh(k * 9 + j, 37) * 2; pts.push([x, y]); }
    R.stroke(pts, 1.3, 1, '#100c1e', 2); R.stroke(pts.map(([a, b]) => [a - 1, b]), 1, 1, '#7f9fa8', 2);
  }
  for (let k = 0; k < 6; k++) { const a = rad(200 + k * 24 + hsh(k, 41) * 10); const cx0 = shx + Cc(a) * 33, cy0 = shy + S(a) * 30; R.ellipse(cx0, cy0, 2.4, 1.8, carap, 2); R.px(cx0 + 1, cy0 + 1, '#7f9fa8', 2); }
  for (let k = 0; k < 7; k++) { const a0 = rad(190 + k * 22); R.px(shx + Cc(a0) * 27, shy + S(a0) * 24, '#6f93a0', 2); }   // worn glints
  // moss garden: a thick cushion along the crest with hanging fringe, ferns and a few glowing spores
  const mossD = '#203a2c';
  { const out = [], inn = [];   // one mantle of moss draped over the crest: a ragged top edge, a shadowed underside, lit clumps facing the light
    for (let d = 190; d <= 352; d += 5) { const r = rad(d); const ro = 31.5 + hsh(d, 41) * 4.5 + ((d / 5) % 2) * 1.2; out.push([shx + Cc(r) * ro, shy + S(r) * ro * 0.92]); const ri = 23 + hsh(d, 43) * 4; inn.push([shx + Cc(r) * ri, shy + S(r) * ri * 0.92]); }
    R.poly([...out, ...inn.slice().reverse()], moss, 7); R.stroke(inn, 2.6, 2.2, mossD, 7);
    inn.forEach(([x, y], i) => { if (i % 3 === 1) { const L = 3 + hsh(i, 47) * 7; R.stroke([[x, y], [x + (hsh(i, 49) - 0.5) * 1.5, y + L]], 2, 0.8, i % 2 ? moss : mossD, 7); } });   // drips where it hangs off the plates
    out.forEach(([x, y], i) => { const d = 190 + i * 5; if (d < 300 && hsh(i, 53) > 0.35) { const w = 2 + hsh(i, 55) * 3.5; R.line(x - w * 0.5 + 1, y + 1.2, x + w * 0.5 + 1, y + 1.6 + hsh(i, 57), mossL, 1.4, 7); if (hsh(i, 59) > 0.6) R.px(x + 0.5, y + 0.6, '#a6d49a', 7); } });   // lit clumps on the side the light falls from
    for (let i = 0; i < 6; i++) { const [x, y] = out[3 + i * 5] || out[0]; for (let k = -1; k <= 1; k++) R.stroke([[x + k * 1.5, y + 1], [x + k * 2.6 + (hsh(i, k + 5) - 0.5), y - 4 - hsh(i * 3 + k, 23) * 5]], 1.2, 0.8, k ? moss : mossL, 7); } }   // a few thin blades standing up
  for (let i = 0; i < 13; i++) { const x = shx - 31 + i * 5 + hsh(i, 9) * 2; const y = shy + 17 - Math.abs(i - 6) * 1.3; const L = 3 + Math.floor(hsh(i, 11) * 11); R.stroke([[x, y - 3], [x - 0.5, y + L * 0.5], [x + (hsh(i, 2) - 0.5) * 2, y + L]], 2.4, 0.8, i % 3 ? moss : mossD, 7); }   // hanging strands of varied length
  for (let i = 0; i < 4; i++) { const fx = shx - 22 + i * 13 + hsh(i, 13) * 4, fy = shy - 31 + Math.abs(i - 1.5) * 3; for (let k = 0; k < 3; k++) R.stroke([[fx, fy + 3], [fx - 4 + k * 4, fy - 6 - (k === 1 ? 4 : 0)], [fx - 7 + k * 7, fy - 9 - (k === 1 ? 5 : 0)]], 1.6, 0.8, k === 1 ? mossL : moss, 7); }   // fern fronds
  for (let i = 0; i < 3; i++) { const ex = shx - 20 + i * 17, ey = shy - 27 + (i % 2) * 5; R.px(ex, ey, '#ffb35a', 6); E.px(ex, ey, '#ff8a2a'); }   // a few ember spores
  legs(R, [[[hipX + 8, hipY], [hipX + 18 + sw, hipY + 17], [hipX + 14 + sw, base - 1]]], carapL, 12);
  R.poly([[hipX + 6 + sw, base], [hipX + 26 + sw, base], [hipX + 22 + sw, base - 5], [hipX + 10 + sw, base - 6]], carapL, 4);
  R.stroke([[hipX + 12, hipY + 2], [hipX + 21 + sw, hipY + 17], [hipX + 18 + sw, base - 7]], 1.2, 1, '#5d7c86', 4);   // the near leg's lit front edge
  for (const [fx0, k] of [[hipX + 24 + sw, 1], [hipX - 4 - sw, 0]]) for (let c = 0; c < 3; c++) { const cx0 = fx0 - c * 5; R.poly([[cx0 - 2, base - 3], [cx0 + 2, base - 3], [cx0 + 4, base]], k ? '#cfc5a6' : '#8a836c', 4); R.px(cx0 - 1, base - 3, k ? '#f2ead2' : '#a9a58e', 4); }   // bone claws gripping the floor
  R.ellipse(hipX + 17 + sw, hipY + 16, 6.5, 5.5, '#1f1d33', 2); R.ellipse(hipX + 16 + sw, hipY + 15, 4.5, 3.5, '#465f70', 2); R.px(hipX + 14 + sw, hipY + 13, '#6f93a0', 2);   // knee guard
  // rust armour: plated chest and belly segments
  const tx = hipX + 18 + lean * 0.6, ty = hipY - 22;
  // carapace breastplate: one domed plate with a lit crown, two curved seams and a sternum keel, moss caught in the seams
  R.ellipse(tx, ty, 19, 24, carap, 2); ramp(R, tx - 1, ty - 1, 17.5, 22.5, ['#86a6ae', '#5d7c86', '#41586a', '#2f3852', '#231f3a', '#17132a'], 2, 3); R.px(tx - 9, ty - 16, '#8fb0bc', 2); R.px(tx - 8, ty - 16, '#6f93a0', 2);
  for (const k of [-0.25, 0.32]) { const pts = []; for (let a = -0.9; a <= 0.9; a += 0.15) pts.push([tx + Math.sin(a) * 18, ty + k * 46 + (1 - Math.cos(a)) * 6]); R.stroke(pts, 1.2, 1.2, '#120f1f', 2); for (let i = 1; i < pts.length - 1; i += 3) R.ellipse(pts[i][0], pts[i][1] + 1.5, 2, 1.4, moss, 7); }
  R.line(tx + 5, ty - 21, tx + 7, ty + 20, '#120f1f', 1, 2); R.line(tx + 4, ty - 21, tx + 6, ty + 20, '#4a6352', 1, 2);
  // an ember heart glowing through a split in the breastplate: the Warden's signature colour
  const crack = [[tx - 9, ty - 6], [tx - 4, ty - 1], [tx - 5, ty + 4], [tx + 1, ty + 8], [tx + 3, ty + 14], [tx + 8, ty + 18]];   // the ember heart shows only through a jagged split
  R.stroke(crack, 3.2, 2.2, '#3a0f06', 6); R.stroke(crack, 1.6, 1, '#ff7a1e', 6); R.line(tx - 4, ty - 1, tx + 1, ty + 8, '#ffd27a', 1, 6); R.line(tx - 5, ty + 4, tx - 10, ty + 7, '#ff7a1e', 1, 6); R.line(tx + 1, ty + 8, tx + 6, ty + 6, '#ff7a1e', 1, 6);
  E.stroke(crack, 2.6, 1.6, '#ff6a10'); E.line(tx - 4, ty - 1, tx + 1, ty + 8, '#ffe0a0', 1);
  for (const [ox, oy] of [[-11, 2], [-6, 14], [9, -6], [-14, -9]]) { R.px(tx + ox, ty + oy, '#ff9a3a', 6); E.px(tx + ox, ty + oy, '#ff8a2a'); }
  // head: an angular bone skull sunk under a spiked carapace cowl that grows out of the shell; slit eyes burn in the shadow of the brow
  const hx = tx + 17 + lean * 0.5, hy = ty - 15 + cr * 0.4 + (pose === 'stagger' ? 8 : 0);
  for (let k = 0; k < 3; k++) { const bx = hx - 14 + k * 9, by = hy - 18 - (k === 1 ? 3 : 0); R.poly([[bx - 4, by + 3], [bx + 4, by + 2], [bx - 12, by - 12 - k * 2]], carap, 6); R.line(bx - 3, by + 1, bx - 11, by - 11 - k * 2, '#3f5a66', 1, 6); }   // back-swept cowl spikes
  R.poly([[hx - 24, hy + 6], [hx - 20, hy - 13], [hx - 7, hy - 22], [hx + 8, hy - 21], [hx + 18, hy - 13], [hx + 11, hy - 9], [hx - 3, hy - 11], [hx - 13, hy - 2]], carap, 6);
  R.poly([[hx - 19, hy - 12], [hx - 7, hy - 20], [hx + 8, hy - 19], [hx + 15, hy - 13], [hx + 5, hy - 14], [hx - 8, hy - 13]], carapL, 6); R.line(hx - 17, hy - 13, hx + 6, hy - 20, '#5a7f8c', 1, 6);
  for (let i = 0; i < 4; i++) R.ellipse(hx - 16 + i * 8, hy - 11 + Math.abs(i - 1.5) * 1.5, 2.4, 1.6, moss, 7);   // moss along the cowl's lip
  const boneM = '#a9a58e', boneS = '#76735f', boneDD = '#4a4a3d';   // weathered bone, greyed toward the shell and moss
  R.poly([[hx + 6, hy - 7], [hx + 18, hy - 5], [hx + 26, hy + 1], [hx + 29, hy + 8], [hx + 23, hy + 6], [hx + 14, hy + 10], [hx + 6, hy + 9]], boneDD, 6);   // a hooked, beak-like snout
  R.poly([[hx + 7, hy - 6], [hx + 18, hy - 4], [hx + 25, hy + 1], [hx + 27, hy + 6], [hx + 21, hy + 4], [hx + 12, hy + 6], [hx + 6, hy + 3]], boneS, 6); R.poly([[hx + 8, hy - 6], [hx + 17, hy - 4.5], [hx + 13, hy - 2], [hx + 7, hy - 3]], boneM, 6);
  ramp(R, hx + 2, hy - 1, 11, 9.5, ['#d9d3b8', boneM, boneS, boneDD], 6, 5);   // cranium
  R.stroke([[hx - 5, hy - 6], [hx - 2, hy - 2], [hx - 3, hy + 2]], 1, 1, boneDD, 6); R.line(hx + 9, hy - 5, hx + 12, hy - 1, boneDD, 1, 6);   // cracks
  for (const [mx, my, r] of [[hx - 7, hy + 2, 3], [hx - 4, hy + 6, 2.4], [hx + 15, hy - 5, 2]]) { R.ellipse(mx, my, r, r * 0.7, moss, 7); R.px(mx - 1, my - 1, mossL, 7); }   // moss grown onto the bone
  R.line(hx + 1, hy - 5, hx + 10, hy - 4, boneDD, 1, 6); R.line(hx + 13, hy - 4, hx + 19, hy - 3, boneDD, 1, 6);   // a brow ridge over each socket: two eyes, not one band
  R.poly([[hx + 1, hy - 4], [hx + 10, hy - 3], [hx + 9, hy + 1], [hx + 2, hy + 1]], socket, 6); R.poly([[hx + 13, hy - 3], [hx + 19, hy - 2], [hx + 18, hy + 1], [hx + 13, hy + 1]], socket, 6);
  R.poly([[hx + 12, hy - 8], [hx + 19, hy - 7], [hx + 30, hy - 19], [hx + 24, hy - 9]], boneD, 6); R.line(hx + 14, hy - 8, hx + 28, hy - 18, '#fbf2dc', 1, 6);   // a short horn hooked forward off the snout
  for (let x = hx + 7; x <= hx + 18; x += 3) R.poly([[x, hy + 6 + (x > hx + 14 ? -1 : 0)], [x + 2, hy + 6], [x + 1, hy + 11]], '#e9dfc4', 6);   // fangs along the snout
  R.stroke([[hx + 9, hy + 9], [hx + 16, hy + 12], [hx + 19, hy + 10]], 3.4, 1.2, boneD, 7); R.line(hx + 10, hy + 9, hx + 17, hy + 11, '#e9dfc4', 1, 7);   // a short tusk under the jaw
  const eyeOn = pose !== 'stagger' || S(ph * 6) > 0;
  if (eyeOn) for (const [ex, ey] of [[hx + 6, hy - 1.5], [hx + 16, hy - 1]]) { R.ellipse(ex, ey, 2.2, 1.6, '#a8420f', 6); R.rect(ex - 1, ey - 1, 2, 2, '#ffb347', 6); R.px(ex - 1, ey - 1, '#fff2d0', 6); E.ellipse(ex, ey, 2.4, 1.8, '#ff6a10'); E.rect(ex - 1, ey - 1, 2, 2, '#ffd27a'); E.px(ex - 1, ey - 1, '#ffffff'); }   // embers burning deep in the sockets, not flat slits
  // maul: a pauldroned arm swinging a stone block on a long haft, with a glowing rune
  const a = pose === 'windup' ? -138 : pose === 'slam' ? 62 : pose === 'leap' ? -158 : pose === 'charge' ? 38 : pose === 'stagger' ? 80 : 48 + S(ph) * 3;
  const sx = tx + 6, sy = ty - 12; const L = 60; const ux = Cc(rad(a)), uy = S(rad(a)); const ex = sx + ux * L, ey = sy + uy * L;
  const gx = sx + ux * 21, gy = sy + uy * 21; let pnx = -uy, pny = ux; if (pny < 0) { pnx = -pnx; pny = -pny; }   // a bent arm: shoulder, elbow dropped below the line, a fist gripping the haft
  const elx = (sx + gx) / 2 + pnx * 8, ely = (sy + gy) / 2 + pny * 8;
  R.stroke([[sx, sy], [elx, ely]], 14, 12, carapL, 4); R.stroke([[elx, ely], [gx, gy]], 12, 10, carapL, 4); R.stroke([[sx - 2, sy - 2], [elx - 2, ely - 1]], 1.2, 1, '#5d7c86', 4);
  R.ellipse(elx, ely, 5, 4.5, '#1f1d33', 4); R.ellipse(elx - 1, ely - 1, 3.4, 2.8, '#465f70', 4);   // elbow guard
  R.line(gx - ux * 8, gy - uy * 8, ex, ey, wood, 4, 4); R.line(gx - ux * 8 - pnx, gy - uy * 8 - pny, ex - pnx, ey - pny, '#6b5236', 1, 4); R.ellipse(gx - ux * 9, gy - uy * 9, 2.6, 2.6, iron, 4);   // haft with a lit edge and an iron pommel
  ironHead(R, ex, ey, ux, uy, 13, 21, ['#d2c7a6', '#9f957c', '#6f6857', '#47413a', '#191613', '#f6eed6'], [moss, mossL]);
  { // an ember fault splits the stone, the same fire that burns in the Warden's chest
    const pxu = -uy, pyu = ux; const at = (u, v) => [ex + ux * u + pxu * v, ey + uy * u + pyu * v];
    const fault = [at(-9, -16), at(-4, -9), at(-6, -3), at(1, 2), at(-1, 8), at(4, 14)];
    for (const u of [-7, 7]) { R.stroke([at(u, -20), at(u, 20)], 3.2, 3.2, '#2a2830', 6); R.stroke([at(u - 1, -20), at(u - 1, 20)], 1, 1, '#6a6876', 6);   // two iron bands bound round the stone, riveted
      for (const v of [-14, -2, 10]) { const [rx, ry] = at(u, v); R.px(rx, ry, '#c9c4d2', 6); R.px(rx + 0.6, ry + 0.6, '#141218', 6); } }
    R.stroke(fault, 2.6, 1.8, '#2a0b05', 6); R.stroke(fault, 1.2, 0.8, '#ff7a1e', 6); E.stroke(fault, 2.2, 1.4, '#ff6a10');
    const [gx, gy] = at(-1, 2); R.px(gx, gy, '#ffd27a', 6); E.px(gx, gy, '#ffe0a0');
  }
  for (let k = 2; k >= 0; k--) { const yy = sy - 9 + k * 5, ins = k * 1.5;   // pauldron: three overlapping lames, the top one lit, each with a dark under-lip
    R.poly([[sx - 12 + ins, yy + 1], [sx - 4, yy - 2], [sx + 8, yy - 2], [sx + 14 - ins, yy + 2], [sx + 12 - ins, yy + 7], [sx - 10 + ins, yy + 7]], k === 0 ? '#3c5160' : '#2b3149', 2);
    R.line(sx - 11 + ins, yy + 1, sx - 4, yy - 2, k === 0 ? '#9db8be' : '#5d7c86', 1, 2); R.line(sx - 4, yy - 2, sx + 8, yy - 2, k === 0 ? '#7f9fa8' : '#46606f', 1, 2); R.line(sx - 10 + ins, yy + 7, sx + 12 - ins, yy + 7, '#100c1e', 1, 2); R.px(sx + 9 - ins, yy + 2, '#c9c4d2', 2); }
  for (let i = 0; i < 4; i++) R.ellipse(sx - 7 + i * 5, sy + 5 + (i % 2), 2.2, 1.6, moss, 7);   // pauldron: one domed plate with moss along its lip
  R.ellipse(gx, gy, 6, 5.5, carap, 4); R.ellipse(gx - 1, gy - 1.5, 4, 3, '#465f70', 4); for (let k = -1; k <= 1; k++) R.px(gx + pnx * k * 2 + ux * 3, gy + pny * k * 2 + uy * 3, '#8fb0bc', 4);   // the gauntleted fist closed round the haft, knuckles lit
  if (pose === 'stagger') { for (let i = 0; i < 4; i++) E.px(hx - 6 + i * 5, hy - 26 - (i % 2) * 3, P.acc); }
  return finish(f);
}
function matron(P, t, pose) {   // The Mycelial Matron: a vast cap-crowned fungal queen with gilled skirts
  const f = frame(150, 130); const { R, E } = f; const base = 128; const ph = t * Math.PI * 2;
  const cr = pose === 'windup' ? 8 : pose === 'slam' ? 12 : pose === 'leap' ? -8 : pose === 'stagger' ? 12 : Math.round(S(ph) * 2);
  const puff = pose === 'spit' ? 6 : pose === 'summon' ? 4 : 0;
  // gilled skirt
  for (let i = 0; i < 12; i++) { const x = 40 + i * 6; R.stroke([[75, base - 46 + cr], [x + S(ph + i) * 2, base]], 4, 6, i % 2 ? P.shD : P.sh, 3); }
  R.ellipse(75, base - 40 + cr, 26, 22, P.sh, 2); R.ellipse(73, base - 46 + cr, 18, 14, P.belly, 2);
  // arms
  const arm = (dir) => { const a = pose === 'summon' ? -60 - dir * 30 : pose === 'spit' ? 10 : 30 + S(ph + dir) * 8; const sx = 75 + dir * 18, sy = base - 56 + cr; const ex = sx + dir * Cc(rad(a)) * 22, ey = sy + S(rad(a)) * 22; R.stroke([[sx, sy], [ex, ey]], 6, 3, P.shD, 4); R.ellipse(ex, ey, 4, 4, P.shL, 4); if (pose === 'summon') { E.ellipse(ex, ey, 3, 3, P.acc); } };
  arm(-1); arm(1);
  // head and cap
  const hy = base - 72 + cr;
  R.ellipse(75, hy, 11, 12, P.belly, 2); R.rect(68, hy - 2, 14, 4, '#1a1016', 2); R.rect(70, hy - 1, 3, 2, P.eye, 6); R.rect(78, hy - 1, 3, 2, P.eye, 6); E.rect(70, hy - 1, 3, 2, P.eye); E.rect(78, hy - 1, 3, 2, P.eye);
  const cw = 56 + puff, ch = 22 + puff * 0.5;
  R.ellipse(75, hy - 16, cw, ch, P.sh, 2); R.ellipse(73, hy - 21, cw - 8, ch - 8, P.shL, 2); R.ellipse(68, hy - 28, 20, 5, P.shH, 2);
  for (let x = 22; x < 128; x += 3) R.px(x, hy - 2 - Math.abs(x - 75) * 0.12, P.shD, 2);
  for (let i = 0; i < 9; i++) { const x = 30 + i * 11, y = hy - 22 - S(i * 1.7) * 7; R.ellipse(x, y, 3, 2, '#fff0f6', 7); E.ellipse(x, y, 2, 1, P.acc); }
  if (pose === 'spit') { R.ellipse(75, hy + 7, 5, 4, P.acc, 6); E.ellipse(75, hy + 7, 5, 4, P.acc); }
  return finish(f);
}
function abbess(P, t, pose) {   // The Sluice Abbess: a tall veiled sister with a hooked sluice-key staff
  const f = frame(130, 130); const { R, E } = f; const base = 128; const ph = t * Math.PI * 2;
  const lean = pose === 'dash' ? 16 : pose === 'slash' ? 10 : pose === 'windup' ? -6 : 0; const cr = pose === 'stagger' ? 10 : pose === 'cast' ? -4 : 0;
  const cx = 60 + lean * 0.3;
  const hem = [[cx - 22 - lean * 0.6, base], [cx - 6 + S(ph) * 3, base - 4], [cx + 6, base], [cx + 18 - lean * 0.2, base - 2]];
  R.poly([[cx - 4 + lean * 0.5, base - 92 + cr], ...hem.reverse(), [cx + 12 + lean * 0.3, base - 60 + cr]], P.sh, 2);
  R.poly([[cx + lean * 0.5, base - 90 + cr], [cx - 10 - lean * 0.4, base - 10], [cx + 8, base - 30]], P.shL, 2);
  // veil + head
  const hx = cx + 4 + lean * 0.6, hy = base - 96 + cr;
  R.poly([[hx - 12, hy + 4], [hx - 2, hy - 16], [hx + 12, hy - 8], [hx + 14, hy + 20], [hx - 18, hy + 26]], P.shD, 2);
  R.ellipse(hx + 3, hy - 1, 7, 8, P.belly, 2); R.rect(hx + 3, hy - 2, 5, 2, '#0e1a18', 2); R.rect(hx + 5, hy - 2, 2, 2, P.eye, 6); E.rect(hx + 5, hy - 2, 2, 2, P.eye);
  R.poly([[hx - 4, hy - 10], [hx + 2, hy - 22], [hx + 9, hy - 10]], P.shH, 7);
  // staff
  const a = pose === 'windup' ? -150 : pose === 'slash' ? 25 : pose === 'dash' ? -10 : pose === 'cast' ? -95 : -80; const sx = cx + 10 + lean * 0.4, sy = base - 70 + cr;
  const ex = sx + Cc(rad(a)) * 50, ey = sy + S(rad(a)) * 50, bx = sx - Cc(rad(a)) * 30, by2 = sy - S(rad(a)) * 30;
  R.line(bx, by2, ex, ey, '#3a3328', 3, 4); R.ellipse(ex, ey, 6, 6, P.shH, 7); R.ellipse(ex, ey, 3, 3, P.acc, 6); E.ellipse(ex, ey, 4, 4, P.acc);
  R.stroke([[ex, ey], [ex + Cc(rad(a + 90)) * 10, ey + S(rad(a + 90)) * 10], [ex + Cc(rad(a + 150)) * 12, ey + S(rad(a + 150)) * 12]], 3, 2, P.shH, 7);
  // water veil glow at hem
  for (let i = 0; i < 6; i++) E.px(cx - 18 + i * 7, base - 3 - (i % 2), mixc(hex(P.acc), [0, 0, 0], 0.4));
  return finish(f);
}
function reliquary(P, t, pose) {   // The Hollow Reliquary: a floating ossuary cage of bone around an amethyst heart
  const f = frame(140, 140); const { R, E } = f; const ph = t * Math.PI * 2; const by = Math.round(S(ph) * 3) + (pose === 'slam' ? 8 : pose === 'stagger' ? 6 : 0);
  const cx = 70, cy = 66 + by; const open = pose === 'cast' ? 6 : 0;
  // ribs
  for (let i = 0; i < 7; i++) { const a = rad(-160 + i * 23.3); R.stroke([[cx, cy - 44 - open], [cx + Cc(a) * (36 + open), cy + S(a) * 30 - 10], [cx + Cc(a) * 28, cy + 36 + open]], 4, 3, P.belly, 7); }
  R.ellipse(cx, cy, 16 + open, 18 + open, mixc(hex(P.acc), [0, 0, 0], 0.25), 6);
  R.poly([[cx, cy - 18 - open], [cx + 11 + open, cy], [cx, cy + 20 + open], [cx - 11 - open, cy]], P.acc, 6); E.poly([[cx, cy - 15 - open], [cx + 9 + open, cy], [cx, cy + 17 + open], [cx - 9 - open, cy]], P.acc); E.ellipse(cx, cy, 4, 6, '#ffffff');
  // skull crown
  R.ellipse(cx, cy - 52 - open, 18, 15, P.belly, 2); R.ellipse(cx, cy - 46 - open, 12, 6, mixc(hex(P.belly), [0, 0, 0], 0.2), 2);
  R.ellipse(cx - 7, cy - 54 - open, 5, 4, '#120c18', 2); R.ellipse(cx + 7, cy - 54 - open, 5, 4, '#120c18', 2); R.rect(cx - 8, cy - 55 - open, 2, 2, P.eye, 6); R.rect(cx + 6, cy - 55 - open, 2, 2, P.eye, 6); E.rect(cx - 8, cy - 55 - open, 2, 2, P.eye); E.rect(cx + 6, cy - 55 - open, 2, 2, P.eye);
  for (let i = 0; i < 5; i++) { const x = cx - 16 + i * 8; R.poly([[x - 3, cy - 62 - open], [x, cy - 76 - (i % 2) * 6 - open], [x + 3, cy - 62 - open]], P.shH, 7); E.px(x, cy - 70 - open, mixc(hex(P.acc), [0, 0, 0], 0.4)); }
  // dangling chains and crystals below
  for (let i = 0; i < 4; i++) { const x = cx - 18 + i * 12; for (let k = 0; k < 14 + (i % 2) * 8; k += 2) R.px(x + S(ph + k * 0.3 + i) * 1.5, cy + 34 + k + open, P.shL, 4); R.poly([[x - 3, cy + 50 + (i % 2) * 8], [x, cy + 60 + (i % 2) * 8], [x + 3, cy + 50 + (i % 2) * 8]], P.acc, 6); }
  return finish(f);
}
function archivist(P, t, pose) {   // The Frozen Archivist: a towering frost-robed scholar with a quill-lance and an open tome
  const f = frame(140, 140); const { R, E } = f; const base = 138; const ph = t * Math.PI * 2;
  const lean = pose === 'dash' ? 18 : pose === 'windup' ? -8 : pose === 'slam' ? 8 : 0; const cr = pose === 'stagger' ? 12 : pose === 'slam' ? 8 : 0;
  const cx = 66 + lean * 0.3;
  R.poly([[cx - 8 + lean * 0.4, base - 100 + cr], [cx - 34 - lean * 0.5, base], [cx - 10 + S(ph) * 3, base - 6], [cx + 6, base], [cx + 26 - lean * 0.2, base - 2], [cx + 16 + lean * 0.4, base - 96 + cr]], P.sh, 2);
  R.poly([[cx + lean * 0.4, base - 98 + cr], [cx - 18, base - 10], [cx + 12, base - 40]], P.shL, 2);
  for (let i = 0; i < 6; i++) R.poly([[cx - 30 + i * 10, base - 2], [cx - 27 + i * 10, base - 12 - (i % 3) * 4], [cx - 24 + i * 10, base - 2]], P.shH, 7);   // frost fringe
  // mantle and hood
  const hx = cx + 4 + lean * 0.6, hy = base - 104 + cr;
  R.ellipse(hx - 2, hy + 14, 22, 12, P.shD, 2);
  R.poly([[hx - 14, hy + 8], [hx - 6, hy - 18], [hx + 10, hy - 22], [hx + 16, hy + 6]], P.shL, 2); R.ellipse(hx + 3, hy - 2, 8, 9, '#0e1620', 2);
  R.rect(hx, hy - 3, 3, 2, P.eye, 6); R.rect(hx + 6, hy - 3, 3, 2, P.eye, 6); E.rect(hx, hy - 3, 3, 2, P.eye); E.rect(hx + 6, hy - 3, 3, 2, P.eye);
  for (let i = 0; i < 4; i++) R.poly([[hx - 8 + i * 6, hy - 18], [hx - 6 + i * 6, hy - 30 - (i % 2) * 5], [hx - 4 + i * 6, hy - 18]], P.shH, 7);
  // tome
  const tx = cx - 24, ty = base - 66 + cr + Math.round(S(ph) * 2); R.rect(tx - 10, ty - 6, 20, 12, '#3a2d40', 4); R.rect(tx - 9, ty - 5, 8, 10, '#e8e2d4', 7); R.rect(tx + 1, ty - 5, 8, 10, '#e8e2d4', 7);
  if (pose === 'cast') { E.rect(tx - 9, ty - 5, 18, 10, mixc(hex(P.acc), [0, 0, 0], 0.4)); for (let i = 0; i < 5; i++) E.px(tx - 6 + i * 3, ty - 12 - (i % 2) * 4, P.acc); }
  // quill lance
  const a = pose === 'windup' ? -160 : pose === 'slam' ? 70 : pose === 'dash' ? 0 : -60; const sx = cx + 14 + lean * 0.4, sy = base - 78 + cr;
  const ex = sx + Cc(rad(a)) * 56, ey = sy + S(rad(a)) * 56; R.line(sx - Cc(rad(a)) * 10, sy - S(rad(a)) * 10, ex, ey, '#cfe8f5', 3, 7);
  R.poly([[ex, ey], [ex - Cc(rad(a - 20)) * 14, ey - S(rad(a - 20)) * 14], [ex - Cc(rad(a + 20)) * 14, ey - S(rad(a + 20)) * 14]], P.acc, 6); E.poly([[ex, ey], [ex - Cc(rad(a - 15)) * 10, ey - S(rad(a - 15)) * 10], [ex - Cc(rad(a + 15)) * 10, ey - S(rad(a + 15)) * 10]], P.acc);
  return finish(f);
}
const BOSS = {
  boss_warden: { fn: warden, biome: 'mossbound-ruins', k: 2.55, anims: { idle: ['idle', 4, 4], walk: ['walk', 6, 8], windup: ['windup', 1, 1], charge: ['charge', 4, 14], leap: ['leap', 1, 1], slam: ['slam', 1, 1], stagger: ['stagger', 1, 1] } },
  boss_matron: { fn: matron, biome: 'fungal-grotto', anims: { idle: ['idle', 4, 4], windup: ['windup', 1, 1], spit: ['spit', 1, 1], summon: ['summon', 2, 4], leap: ['leap', 1, 1], slam: ['slam', 1, 1], stagger: ['stagger', 1, 1], walk: ['idle', 4, 8], charge: ['slam', 1, 1] } },
  boss_abbess: { fn: abbess, biome: 'drowned-cistern', anims: { idle: ['idle', 4, 4], windup: ['windup', 1, 1], slash: ['slash', 1, 1], dash: ['dash', 1, 1], cast: ['cast', 2, 4], stagger: ['stagger', 1, 1], walk: ['idle', 4, 8], leap: ['cast', 1, 1], slam: ['slash', 1, 1], charge: ['dash', 1, 1] } },
  boss_reliquary: { fn: reliquary, biome: 'violet-catacombs', anims: { idle: ['idle', 6, 5], cast: ['cast', 2, 4], slam: ['slam', 1, 1], stagger: ['stagger', 1, 1], windup: ['cast', 1, 1], walk: ['idle', 6, 8], leap: ['idle', 1, 1], charge: ['slam', 1, 1] } },
  boss_archivist: { fn: archivist, biome: 'frozen-archive', anims: { idle: ['idle', 4, 4], windup: ['windup', 1, 1], cast: ['cast', 2, 4], dash: ['dash', 1, 1], slam: ['slam', 1, 1], stagger: ['stagger', 1, 1], walk: ['idle', 4, 8], leap: ['windup', 1, 1], charge: ['dash', 1, 1] } },
};
export function buildBoss(ai) {
  const B = BOSS[ai] || BOSS.boss_warden; const P = PAL[B.biome]; K = B.k || BOSS_K;
  const frames = [], glows = [], anims = {};
  for (const [name, [pose, n, fps]] of Object.entries(B.anims)) {
    anims[name] = { start: frames.length, n, fps, loop: n > 1 };
    for (let i = 0; i < n; i++) { const f = B.fn(P, i / n, pose); frames.push(f.R.inner || f.R); glows.push(f.E.inner || f.E); }
  }
  const s = sheetOf(frames, 6), g = sheetOf(glows, 6); const w = frames[0].w, h = frames[0].h; const off = Math.round(2 * K); K = 1;
  return { sheet: { ...s, ax: Math.floor(w / 2), ay: h - off }, glow: { ...g, ax: Math.floor(w / 2), ay: h - off }, anims, w, h };
}

// ---------- NPCs, shrines, benches, pickups ----------
export function buildProps(biome) {
  const P = PAL[biome]; const out = {}; K = 1.6; FORM = biome;   // people and furniture at the hero's scale
  // bench: carved stone seat with a small brazier
  { const f = frame(64, 34); const { R, E } = f; R.rect(6, 18, 52, 5, '#5b5246', 7); R.rect(4, 16, 56, 3, '#857a68', 7); R.rect(10, 23, 5, 11, '#4a4238', 7); R.rect(49, 23, 5, 11, '#4a4238', 7); R.rect(8, 6, 48, 4, '#6e6455', 7); R.rect(10, 10, 3, 6, '#4a4238', 7); R.rect(51, 10, 3, 6, '#4a4238', 7);
    for (let i = 0; i < 5; i++) R.px(14 + i * 9, 7, '#a89a80', 7); R.ellipse(32, 4, 5, 3, '#2a221c', 4); R.ellipse(32, 2, 3, 2, '#ffb347', 6); E.ellipse(32, 2, 3, 2, '#ffb347'); E.px(32, 0, '#fff0c0');
    finish(f); out.bench = f; }
  // shrine: tall arch with a floating glyph
  { const f = frame(80, 110); const { R, E } = f; const st = '#4f5560', stL = '#78808c';
    R.rect(8, 100, 64, 10, st, 7); R.rect(12, 96, 56, 5, stL, 7); R.rect(14, 22, 10, 74, st, 7); R.rect(56, 22, 10, 74, st, 7); R.ellipse(40, 24, 26, 18, st, 7);
    for (let y = 14; y < 96; y++) for (let x = 24; x < 56; x++) { const d = ((x - 40) / 16) ** 2 + ((y - 30) / 16) ** 2; if (y > 30 || d < 1) { R.px(x, y, '#141821', 2); } }
    for (let i = 0; i < 6; i++) { R.rect(15, 30 + i * 11, 8, 1, stL, 7); R.rect(57, 30 + i * 11, 8, 1, stL, 7); }
    R.poly([[40, 40], [48, 56], [40, 72], [32, 56]], P.acc, 6); E.poly([[40, 42], [46, 56], [40, 70], [34, 56]], P.acc); E.ellipse(40, 56, 3, 5, '#ffffff');
    for (let i = 0; i < 9; i++) E.px(28 + i * 3, 90 - (i % 3) * 2, mixc(hex(P.acc), [0, 0, 0], 0.5));
    finish(f); out.shrine = f; }
  // token altar: smaller pedestal with a relic
  { const f = frame(48, 56); const { R, E } = f; R.rect(10, 44, 28, 12, '#5a5048', 7); R.rect(14, 26, 20, 18, '#6e6458', 7); R.rect(12, 24, 24, 4, '#8a7f70', 7);
    R.ellipse(24, 14, 7, 9, '#e9d9a8', 6); R.ellipse(24, 14, 4, 6, '#ffe8a0', 6); E.ellipse(24, 14, 6, 8, '#ffd27a'); E.ellipse(24, 14, 3, 4, '#ffffff'); finish(f); out.altar = f; }
  // NPC: hooded wanderer (generic), fletcher variant gets a bow
  const npc = (bow) => { const f = frame(48, 60); const { R, E } = f; const cl = bow ? '#7a5a3a' : mixc(hex(P.sh), [90, 80, 70], 0.4);
    R.poly([[24, 10], [10, 58], [38, 58]], cl, 2); R.poly([[24, 12], [16, 50], [30, 46]], mixc(hex(cl), [255, 255, 255], 0.15), 2);
    R.ellipse(24, 14, 8, 8, mixc(hex(cl), [0, 0, 0], 0.2), 2); R.ellipse(25, 16, 5, 5, '#16121a', 2); R.rect(26, 15, 2, 2, '#ffe2a0', 6); E.rect(26, 15, 2, 2, '#ffd27a');
    if (bow) { R.stroke([[36, 14], [42, 30], [36, 46]], 2, 2, '#c8a06a', 7); R.line(36, 14, 36, 46, '#e8e0d0'); R.rect(10, 22, 4, 18, '#5a3a20', 4); for (let i = 0; i < 3; i++) R.line(11 + i, 22, 10 + i, 16, '#d0d0c0'); }
    else { R.line(36, 8, 34, 58, '#5a4a3a', 2, 4); R.ellipse(36, 8, 3, 3, '#ffc15a', 6); E.ellipse(36, 8, 3, 3, '#ffb347'); }
    finish(f); return f; };
  out.npc = npc(false); out.fletcher = npc(true);
  // shopkeeper with a lantern pack
  { const f = frame(56, 60); const { R, E } = f; R.ellipse(28, 40, 16, 18, '#6a4f3a', 2); R.ellipse(26, 36, 12, 12, '#8a6a4a', 2); R.rect(10, 22, 12, 20, '#4a3a2a', 4); R.ellipse(16, 20, 5, 4, '#ffc15a', 6); E.ellipse(16, 20, 5, 4, '#ffb347');
    R.ellipse(34, 22, 8, 8, '#e6dccb', 2); R.rect(34, 21, 5, 2, '#1a1418', 2); R.px(37, 21, '#ffe2a0', 6); E.px(37, 21, '#ffd27a'); finish(f); out.shop = f; }
  // grapple anchor ring
  { const f = frame(20, 20); const { R, E } = f; R.ellipse(10, 10, 8, 8, '#8a8f9a', 7);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) { const d = Math.hypot(x + 0.5 - 10, y + 0.5 - 10); if (d < 5) R.px(x, y, [0, 0, 0, 0], 0); }
    R.ellipse(10, 10, 2, 2, P.acc, 6); E.ellipse(10, 10, 2, 2, P.acc); for (let a = 0; a < 8; a++) E.px(10 + Cc(a * 0.785) * 7, 10 + S(a * 0.785) * 7, mixc(hex(P.acc), [0, 0, 0], 0.55)); finish(f); out.hook = f; }
  // lever
  { const f = frame(24, 40); const { R, E } = f; R.rect(4, 32, 16, 8, '#4a4540', 7); R.rect(6, 30, 12, 3, '#6a645a', 7); R.line(12, 31, 18, 6, '#8a7a5a', 3, 4); R.ellipse(18, 6, 4, 4, '#c79a4a', 7); E.px(18, 6, '#ffd27a'); finish(f); out.lever = f; }
  { const f = frame(24, 40); const { R } = f; R.rect(4, 32, 16, 8, '#4a4540', 7); R.rect(6, 30, 12, 3, '#6a645a', 7); R.line(12, 31, 5, 8, '#8a7a5a', 3, 4); R.ellipse(5, 8, 4, 4, '#7a6a4a', 7); finish(f); out.leverOn = f; }
  // item orb (mask shard / relic)
  { const f = frame(20, 24); const { R, E } = f; R.ellipse(10, 12, 7, 9, '#e9e2cf', 7); R.ellipse(9, 10, 3, 4, '#ffffff', 7); E.ellipse(10, 12, 6, 8, '#a8c8ff'); finish(f); out.item = f; }
  return out;
}
export { toHex };
