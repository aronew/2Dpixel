// Placeholder hero, drawn in code: a small hooded lantern-bearer. Teal cloak, bone face-plate with an
// ember eye slit, ember scarf, a slim blade and a hip lantern whose glow is the room kit's "hero light".
// Every frame is posed from a handful of parameters, then outlined and shaded as pixel art.
import { Raster, SRaster, sheetOf } from './raster.js';
const toHexC = (a, b) => { const h = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); const x = h(a), y = h(b); return '#' + x.map((v, i) => Math.round((v + y[i]) / 2).toString(16).padStart(2, '0')).join(''); };
export const HERO_K = 1.3;   // the art's detail scale, and so its size on screen: ~2.2 tiles tall, the kit's 2.08-tile hero plus the hood

const FW = 72, FH = 80, AX = 36, AY = 76;   // frame size, anchor at the feet
const P = {
  ol: '#0a0910', cloakD: '#2a3560', cloak: '#4a5c9c', cloakL: '#7890d4', cloakH: '#c4d8ff',
  mask: '#ebe4d2', maskS: '#b9ae97', eye: '#ffd27a', scarf: '#ea4f2c', scarfL: '#ff9a4a', scarfD: '#9a2c1a',
  leg: '#26222e', legL: '#3b3646', boot: '#191620', blade: '#d9e3ea', bladeD: '#8a98a6', hilt: '#c79a4a',
  lantern: '#c79a4a', lanternG: '#ffcf6b', inner: '#0f1c22',
};
const rad = (d) => (d * Math.PI) / 180;

function drawHero(p) {
  const SR = new SRaster(FW, FH, HERO_K), SE = new SRaster(FW, FH, HERO_K); const R = SR, E = SE;
  const cx = AX + (p.dx || 0), fy = AY - (p.crouch || 0) + (p.dy || 0);
  const bob = p.bob || 0; const lean = p.lean || 0;
  const hipY = fy - 20 + bob, hipX = cx;
  const shY = fy - 42 + bob + (p.crouch ? p.crouch * 0.3 : 0), shX = cx + lean;
  // --- scarf tail (behind everything) ---
  // a tapered cloth in four segments: it hangs and sways at rest and streams out behind in motion (wind 0..1)
  const sw = p.scarf || 0; const sl = (p.scarfLen ?? 18) + 7; const wind = p.wind ?? 0.15; const ls = p.scarfLift || 0;
  const tail = [[shX - 1, shY + 1]]; let tx0 = shX - 1, ty0 = shY + 1;
  for (let k = 1; k <= 4; k++) {
    const hang = rad(18 + k * 12), stream = rad(90 - k * 9); const wave = rad(((k & 1) ? 1 : -1) * (16 + 12 * wind) * (0.55 + 0.45 * Math.sin(sw + k * 1.25)) + Math.sin(sw + k) * 7);   // alternating bends make an S; at speed the ribbon droops as it trails, never a rigid rod
    const th = hang + (stream - hang) * wind + wave; const seg = sl / 4;
    tx0 -= Math.sin(th) * seg; ty0 += Math.cos(th) * seg - ls * k * 1.6; tail.push([tx0, ty0]);
  }
  { const t2 = [tail[0]]; let x2 = tail[0][0], y2 = tail[0][1];   // a second, shorter tail behind the first, out of phase
    for (let k = 1; k <= 3; k++) { const hang = rad(8 + k * 10), stream = rad(96 + k * 4); const th = hang + (stream - hang) * wind + rad(Math.sin(sw + 0.9 + k * 1.4) * (8 + 12 * wind)); const seg = sl * 0.19; x2 -= Math.sin(th) * seg; y2 += Math.cos(th) * seg - ls * k * 1.3; t2.push([x2, y2]); }
    R.stroke(t2, 2.6, 1, P.scarfD, 3); }
  R.stroke(tail, 3.6, 1.2, P.scarfD, 3); R.stroke(tail.slice(0, 4).map(([x, y]) => [x + 0.4, y - 0.7]), 2.2, 1, P.scarf, 3);
  R.stroke(tail.slice(0, 2).map(([x, y]) => [x + 0.6, y - 1.2]), 1.2, 1, P.scarfL, 3);   // a lit fold where it leaves the neck
  for (let k = 1; k < 4; k++) { const [ax, ay] = tail[k]; R.px(ax, ay + 1, P.scarfD, 3); R.px(ax - 1, ay - 1, P.scarfL, 3); }   // twists catch the light at each bend
  // --- back leg ---
  const leg = (a, k, col, colL, tag) => {
    const kx = hipX + Math.sin(rad(a)) * 11, ky = hipY + Math.cos(rad(a)) * 11;
    const fx = kx + Math.sin(rad(a - k)) * 11, fyy = ky + Math.cos(rad(a - k)) * 11;
    R.stroke([[hipX, hipY], [kx, ky]], 5, 4, col, tag); R.stroke([[kx, ky], [fx, fyy]], 4, 3, colL, tag);
    R.ellipse(fx + 2, fyy - 0.5, 3.5, 2, P.boot, tag);
    return [fx, fyy];
  };
  leg(p.legB?.[0] ?? -4, p.legB?.[1] ?? 6, P.leg, P.leg, 4);
  // --- lantern at the back hip ---
  const lx = hipX - 7 + (p.lanternDx || 0), ly = hipY - 2 + (p.lanternDy || 0);
  R.line(lx, ly - 4, lx + 1, ly - 1, P.ol); R.rect(lx - 2, ly, 5, 6, P.lantern, 5); R.rect(lx - 1, ly + 1, 3, 4, P.lanternG, 6); R.px(lx, ly + 6, P.lantern, 5);
  E.rect(lx - 1, ly + 1, 3, 4, P.lanternG, 6); E.px(lx, ly + 2, '#fff2c0', 6);
  // --- cloak body ---
  const fl = p.flare || 0, lift = p.cloakLift || 0;
  const hemB = [shX - 10 - fl * 9, fy - 12 - fl * 5 - lift * 9], hemF = [shX + 6 - fl * 2, fy - 13 - lift * 4];
  const body = [[shX - 4, shY - 1], [shX + 4, shY - 1], [shX + 7, shY + 6], hemF, [shX + 2, fy - 11 - lift * 3], [shX - 3, fy - 10 - fl * 3 - lift * 6], hemB, [shX - 8, shY + 8]];
  R.poly(body, P.cloak, 2);
  for (const [t, L] of [[0.06, 6], [0.3, 4], [0.52, 7], [0.78, 3]]) {   // a ragged hem: torn tails of different lengths that trail behind in motion
    const x = hemB[0] + (hemF[0] - hemB[0]) * t, y = hemB[1] + (hemF[1] - hemB[1]) * t; const tip = [x - 1 - fl * (2 + L * 0.5) - lift * 2, y + L - fl * 1.5];
    R.poly([[x - 2.2, y - 1], [x + 2, y - 1], [tip[0] + 0.5, tip[1] - L * 0.45], tip], P.cloakD, 2); R.line(x - 1.5, y, tip[0] + 0.3, tip[1] - 1, P.cloak, 1, 2); }
  // value ramp, lit from the upper left: a shaded band along the hem, a lit shoulder panel with a highlight edge
  const hm = [shX - 3, fy - 10 - fl * 3 - lift * 6], hf = [shX + 2, fy - 11 - lift * 3];
  R.poly([[hemB[0] + 2, hemB[1] - 4], [hm[0], hm[1] - 4], [hf[0], hf[1] - 4], [hemF[0] - 1, hemF[1] - 4], hemF, hf, hm, hemB], P.cloakD, 2);
  R.poly([[shX - 4, shY], [shX + 3, shY], [shX + 1, shY + 4], [shX - 5, shY + 9], [shX - 8, shY + 8]], P.cloakL, 2);
  R.line(shX - 3, shY, shX + 2, shY, P.cloakH, 1, 2); R.line(shX - 4, shY + 1, shX - 7, shY + 7, toHexC(P.cloakL, P.cloakH), 1, 2);
  R.line(shX + 4, shY - 1, shX + 7, shY + 6, P.cloakL, 1, 2); R.line(shX + 7, shY + 6, hemF[0], hemF[1] - 1, P.cloakL, 1, 2);   // front trim
  // cloak folds
  R.line(shX - 3, shY + 6, hemB[0] + 3, hemB[1] - 1, P.cloakD, 1, 2); R.line(shX + 1, shY + 8, shX - 1 - fl * 3, fy - 11 - lift * 4, P.cloakD, 1, 2); R.line(shX - 6, shY + 7, hemB[0] + 6, hemB[1] + 1, P.cloakD, 1, 2);
  R.line(shX - 6, hipY - 7, shX + 6, hipY - 8, P.leg, 2, 4); R.rect(Math.round(shX + 2), Math.round(hipY - 9), 2, 2, P.hilt, 10);   // belt and buckle
  // --- front leg ---
  leg(p.legF?.[0] ?? 4, p.legF?.[1] ?? 4, P.legL, P.legL, 4);
  // --- head: pointed hood + face-plate ---
  const hx = shX + 1 + (p.headDx || 0), hy = shY - 9 + (p.headDy || 0);
  R.ellipse(hx, hy, 8.5, 9, P.cloak, 2);
  R.poly([[hx - 7, hy - 3], [hx - 13 - fl * 3, hy - 10 - lift * 2], [hx - 2, hy - 8]], P.cloak, 2);      // hood tip, swept back
  R.ellipse(hx - 2, hy - 4, 5, 3.5, P.cloakL, 2); R.line(hx - 5, hy - 7, hx, hy - 8, P.cloakH, 1, 2); R.line(hx - 6, hy - 6, hx - 11 - fl * 3, hy - 9 - lift * 2, P.cloakL, 1, 2);   // lit crown of the hood
  R.ellipse(hx - 1, hy + 6, 6, 2, P.cloakD, 2);   // shadow under the hood's rim
  R.ellipse(hx + 3, hy + 1, 5, 6, P.inner, 7);                                                       // shadowed opening
  R.ellipse(hx + 3.5, hy + 1.5, 3.8, 5, P.mask, 8);                                                  // face plate
  R.rect(Math.round(hx + 2), Math.round(hy + 4), 4, 2, P.maskS, 8);
  R.line(hx + 6.8, hy - 1, hx + 6.3, hy + 4.5, P.maskS, 1, 8); R.px(hx + 1.6, hy - 2.2, '#ffffff', 8); R.px(hx + 2.4, hy - 2.8, '#ffffff', 8);   // the mask: a shaded far edge, a lit crown
  R.ellipse(hx + 5, hy + 0.6, 1.7, 2.9, P.inner, 9);   // a deep oval socket so the ember eye reads at a glance
  R.line(hx + 5.2, hy + 3, hx + 4.6, hy + 5.6, P.scarfD, 1, 9); R.px(hx + 5.2, hy + 3, P.scarf, 9);   // a red war-mark painted down from the eye: the mask reads as a face, not a blank disc
  R.rect(Math.round(hx + 4), Math.round(hy - 1.5), 2, 4, P.eye, 9); E.rect(Math.round(hx + 4), Math.round(hy - 1.5), 2, 4, P.eye, 9); R.px(Math.round(hx + 6), Math.round(hy), P.eye, 9); E.px(Math.round(hx + 6), Math.round(hy), P.eye, 9);
  R.px(Math.round(hx + 4), Math.round(hy - 1), '#fff6d8', 9); E.px(Math.round(hx + 4), Math.round(hy - 1), '#ffffff', 9);   // a glint in the eye
  // --- scarf wrap at the neck ---
  R.ellipse(shX, shY + 1, 6, 2.5, P.scarf, 3); R.line(shX - 3, shY, shX + 3, shY, P.scarfL, 1, 3);
  // --- arm + blade ---
  const aa = rad(p.arm ?? 15), ab = rad((p.arm ?? 15) + (p.armBend ?? 25));
  const ex = shX + 3 + Math.sin(aa) * 7, ey = shY + 3 + Math.cos(aa) * 7;
  const hx2 = ex + Math.sin(ab) * 7, hy2 = ey + Math.cos(ab) * 7;
  if (p.blade !== null) {
    const ba = rad(p.blade ?? 160); const bl = p.bladeLen ?? 22;
    const tx = hx2 + Math.sin(ba) * bl, ty = hy2 + Math.cos(ba) * bl;
    R.line(hx2 - Math.sin(ba) * 3, hy2 - Math.cos(ba) * 3, hx2, hy2, P.hilt, 2, 10);
    R.line(hx2, hy2, tx, ty, P.bladeD, 2.4, 11); R.line(hx2, hy2, tx - Math.sin(ba) * 2, ty - Math.cos(ba) * 2, P.blade, 1, 11);
    R.px(tx, ty, '#ffffff', 11);   // a lit tip
    R.line(hx2 - Math.cos(ba) * 3, hy2 + Math.sin(ba) * 3, hx2 + Math.cos(ba) * 3, hy2 - Math.sin(ba) * 3, P.hilt, 1.6, 10);   // crossguard
  }
  if (p.bow) {   // bow held forward
    const bx = hx2 + 2, by = hy2;
    R.stroke([[bx - 2, by - 11], [bx + 3, by - 6], [bx + 4, by], [bx + 3, by + 6], [bx - 2, by + 11]], 2, 2, '#7a5230', 12);
    R.line(bx - 2 - (p.draw || 0), by, bx - 2, by - 11, '#d8d0c0', 1, 12); R.line(bx - 2 - (p.draw || 0), by, bx - 2, by + 11, '#d8d0c0', 1, 12);
  }
  R.stroke([[shX + 3, shY + 2], [ex, ey]], 4, 3, P.cloakL, 2);
  R.stroke([[ex, ey], [hx2, hy2]], 3, 3, P.leg, 4);
  R.ellipse(shX + 3, shY + 2.5, 4.6, 3.2, P.maskS, 10); R.ellipse(shX + 2.4, shY + 1.6, 3.2, 1.7, P.mask, 10); R.line(shX - 1, shY + 5, shX + 7, shY + 5, P.hilt, 1, 10);   // bone pauldron, brass rim
  if (p.castGlow) { E.ellipse(hx2 + 2, hy2, 3, 3, '#a8f0ff', 13); R.ellipse(hx2 + 2, hy2, 2, 2, '#e6fbff', 13); }
  SR.inner.form({ reachS: 6, reachR: 3, skip: [0, 6, 10, 11, 12, 13], bands: [0.6, 0.78, 1.0, 1.2, 1.42] });
  SR.inner.shade(1.28, 0.86, (t) => t === 2 || t === 3 || t === 4);   // crisp 1px rim where the light catches the silhouette
  SR.inner.selout(P.ol);
  return { R: SR.inner, E: SE.inner };
}

const anims = {};
function add(name, poses, fps, loop = true) { anims[name] = { poses, fps, loop }; }

export function buildHero() {
  // idle: slow breath, scarf sway
  add('idle', [0, 1, 2, 3, 4, 5].map((i) => ({ bob: [0, 0, 1, 1, 1, 0][i], scarf: i * 1.05, wind: 0.12, flare: 0.05, arm: 10, armBend: 14, blade: 38 })), 6);   // blade lowered, tip toward the floor ahead
  // run: 8-frame cycle
  const run = [];
  for (let i = 0; i < 8; i++) {
    const ph = (i / 8) * Math.PI * 2; const s = Math.sin(ph);
    run.push({ bob: Math.abs(Math.cos(ph)) > 0.7 ? 1 : 0, lean: 3, flare: 0.65 + 0.15 * Math.sin(ph * 2), legF: [s * 32, 12 + Math.max(0, -s) * 40], legB: [-s * 32, 12 + Math.max(0, s) * 40], arm: -10 - s * 22, armBend: 30, blade: 302, scarf: i * 0.9, wind: 0.85, scarfLift: 0.2, lanternDx: -1 - s, headDy: Math.abs(Math.cos(ph)) > 0.7 ? 0 : 0 });
  }
  add('run', run, 14);
  add('rise', [{ flare: 0.2, lift: 0, cloakLift: 0.1, legF: [20, 50], legB: [-12, 30], arm: 40, armBend: 20, blade: 300, scarf: 1, wind: 0.35, scarfLift: -0.5 }, { flare: 0.3, cloakLift: 0.25, legF: [24, 60], legB: [-8, 34], arm: 50, armBend: 20, blade: 296, scarf: 2, wind: 0.35, scarfLift: -0.4 }], 10, false);
  add('apex', [{ flare: 0.4, cloakLift: 0.6, legF: [18, 40], legB: [-6, 30], arm: 10, armBend: 30, blade: 330, scarf: 3, wind: 0.45, scarfLift: 0.4 }], 1, false);
  add('fall', [{ flare: 0.45, cloakLift: 1, legF: [10, 20], legB: [-10, 16], arm: -18, armBend: 26, blade: 318, scarf: 4, wind: 0.6, scarfLift: 0.45 }, { flare: 0.5, cloakLift: 1.1, legF: [12, 22], legB: [-12, 18], arm: -22, armBend: 26, blade: 322, scarf: 5, wind: 0.6, scarfLift: 0.5 }], 10);
  add('land', [{ crouch: 5, flare: 0.3, legF: [30, 70], legB: [-20, 60], arm: 25, armBend: 30, blade: 60, scarf: 0, wind: 0.3, scarfLift: -0.6 }], 1, false);
  add('dash', [{ lean: 8, flare: 1.1, cloakLift: 0.3, legF: [40, 60], legB: [-50, 40], arm: -40, armBend: 20, blade: 250, scarf: 0, scarfLen: 20, wind: 1, scarfLift: 0.1, headDx: 2 }, { lean: 9, flare: 1.2, cloakLift: 0.4, legF: [44, 64], legB: [-54, 44], arm: -44, armBend: 20, blade: 252, scarf: 1.5, scarfLen: 22, wind: 1, scarfLift: 0.05, headDx: 2 }], 16);
  add('wall', [{ dx: 3, lean: -2, flare: 0.2, cloakLift: 0.5, legF: [20, 40], legB: [-6, 50], arm: 150, armBend: -20, blade: 200, scarf: 2, scarfLift: 1 }, { dx: 3, lean: -2, flare: 0.25, cloakLift: 0.6, legF: [22, 44], legB: [-6, 52], arm: 152, armBend: -20, blade: 202, scarf: 3, scarfLift: 1.1 }], 8);
  // ground slashes: no backswing frame, so the pose the hit-stop freezes on is the blade already out along the arc.
  // 'slash' sweeps top to bottom (the cool arc), 'slash2' is the combo's rising cut (the gold arc); both lunge.
  add('slash', [
    { dx: 2, lean: 6, flare: 0.6, cloakLift: 0.2, arm: 112, armBend: -8, blade: 100, legF: [34, 22], legB: [-30, 14], scarf: 1, wind: 0.5, scarfLift: 0.25 },
    { dx: 3, lean: 7, flare: 0.7, cloakLift: 0.25, arm: 84, armBend: -6, blade: 62, legF: [36, 26], legB: [-32, 18], scarf: 2, wind: 0.55, scarfLift: 0.3 },
    { dx: 3, lean: 6, flare: 0.55, cloakLift: 0.15, arm: 58, armBend: 0, blade: 40, legF: [32, 24], legB: [-30, 16], scarf: 3, wind: 0.45, scarfLift: 0.2 },
    { dx: 2, lean: 4, flare: 0.4, arm: 36, armBend: 10, blade: 30, legF: [24, 20], legB: [-22, 14], scarf: 4, wind: 0.5, scarfLift: 0.1 }], 22, false);
  add('slash2', [
    { dx: 2, lean: 6, flare: 0.6, cloakLift: 0.2, arm: 82, armBend: -6, blade: 78, legF: [34, 22], legB: [-30, 14], scarf: 1, wind: 0.5, scarfLift: 0.3 },
    { dx: 3, lean: 7, flare: 0.7, cloakLift: 0.3, arm: 112, armBend: -6, blade: 122, legF: [36, 26], legB: [-32, 18], scarf: 2, wind: 0.55, scarfLift: 0.4 },
    { dx: 3, lean: 5, flare: 0.55, cloakLift: 0.25, arm: 128, armBend: -4, blade: 148, legF: [32, 24], legB: [-30, 16], scarf: 3, wind: 0.45, scarfLift: 0.3 },
    { dx: 2, lean: 3, flare: 0.4, cloakLift: 0.1, arm: 112, armBend: 6, blade: 150, legF: [24, 20], legB: [-22, 14], scarf: 4, wind: 0.5, scarfLift: 0.1 }], 22, false);
  add('slashUp', [
    { lean: 0, flare: 0.2, arm: 60, armBend: 10, blade: 70, legF: [10, 20], legB: [-10, 16] },
    { lean: 1, flare: 0.3, arm: 170, armBend: 0, blade: 178, legF: [12, 20], legB: [-12, 18], headDy: -1 },
    { lean: 0, flare: 0.3, arm: 190, armBend: -10, blade: 200, legF: [10, 20], legB: [-10, 16], headDy: -1 }], 20, false);
  add('slashDown', [
    { flare: 0.4, cloakLift: 0.6, arm: 120, armBend: 10, blade: 110, legF: [30, 70], legB: [-10, 60] },
    { flare: 0.5, cloakLift: 0.8, arm: 20, armBend: 0, blade: 2, legF: [34, 80], legB: [-14, 70] },
    { flare: 0.5, cloakLift: 0.9, arm: 10, armBend: 0, blade: 355, legF: [34, 80], legB: [-14, 70] }], 20, false);
  add('hurt', [{ lean: -5, flare: 0.8, cloakLift: 0.6, arm: 140, armBend: 30, blade: 120, legF: [-10, 30], legB: [-30, 20], headDx: -2, scarf: 4, scarfLift: 1 }], 1, false);
  add('cast', [{ lean: 2, flare: 0.5, cloakLift: 0.3, arm: 90, armBend: -10, blade: null, castGlow: true, legF: [18, 20], legB: [-18, 16] }, { lean: 4, flare: 0.7, cloakLift: 0.4, arm: 88, armBend: -6, blade: null, castGlow: true, legF: [20, 22], legB: [-20, 18] }], 12);
  add('bow', [{ lean: 0, flare: 0.2, arm: 88, armBend: 0, blade: null, bow: true, draw: 6, legF: [16, 16], legB: [-16, 12] }, { lean: -1, flare: 0.3, arm: 88, armBend: 0, blade: null, bow: true, draw: 1, legF: [16, 16], legB: [-16, 12] }], 10, false);
  add('grapple', [{ lean: 6, flare: 1, cloakLift: 0.6, arm: 120, armBend: 0, blade: null, legF: [30, 50], legB: [-30, 40], scarfLift: 0.8, scarfLen: 20 }], 1, false);
  add('sit', [{ crouch: 9, flare: 0.1, legF: [80, 90], legB: [70, 90], arm: 20, armBend: 40, blade: 120, scarf: 0 }], 1, false);
  add('focus', [{ crouch: 2, flare: 0.3, arm: 40, armBend: 90, blade: null, castGlow: true, legF: [8, 10], legB: [-8, 10], scarf: 0 }, { crouch: 2, flare: 0.35, arm: 40, armBend: 92, blade: null, castGlow: true, legF: [8, 10], legB: [-8, 10], scarf: 1 }], 8);
  add('dead', [{ crouch: 18, flare: 0.1, cloakLift: -0.2, legF: [90, 100], legB: [80, 100], arm: 0, armBend: 0, blade: null }], 1, false);

  const frames = [], glow = []; const index = {};
  for (const [name, a] of Object.entries(anims)) {
    index[name] = { start: frames.length, n: a.poses.length, fps: a.fps, loop: a.loop };
    for (const p of a.poses) { const { R, E } = drawHero(p); frames.push(R); glow.push(E); }
  }
  const s = sheetOf(frames, 8), g = sheetOf(glow, 8);
  const ax = Math.round(AX * HERO_K), ay = Math.round(AY * HERO_K);
  return { sheet: { ...s, ax, ay }, glow: { ...g, ax, ay }, anims: index };
}
