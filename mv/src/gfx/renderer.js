// Pixel-perfect side-view renderer on Three.js.
// The world draws at a native 960x540 (30x17 tiles of 32px, the room kit's one-screen view) into two
// targets: albedo and emissive. A composite pass lights the albedo with the biome's ambient plus point
// lights, adds bloom from the emissive buffer, drifting fog, light shafts, the kit's grade curve and
// saturation, then integer-upscales with nearest sampling. Parallax background layers are drawn as
// full-screen quads whose UVs follow the camera, so each kit layer needs one draw call.
import * as THREE from 'three';

export const NW = 960, NH = 540;
const MAXL = 40;

const spriteVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const spriteFS = `
uniform sampler2D map; uniform vec4 uvr; uniform float flip; uniform vec3 tint; uniform float flash; uniform vec3 flashCol;
uniform float alpha; uniform float mode; uniform float dissolve; uniform float glowMul; uniform float lit;
uniform vec2 rimDir; uniform vec3 rimCol; uniform float rimAmt; uniform vec2 fpx;
varying vec2 vUv;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float aAt(vec2 q){ if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0; return texture2D(map, uvr.xy + q * uvr.zw).a; }
void main(){
  vec2 uv = vUv; if (flip > 0.5) uv.x = 1.0 - uv.x;
  vec4 c = texture2D(map, uvr.xy + uv * uvr.zw);
  if (mode > 1.5) {                              // additive glow (emissive scene)
    if (c.a < 0.02) discard;
    gl_FragColor = vec4(c.rgb * c.a * alpha * tint * glowMul, 1.0); return;
  }
  if (c.a < 0.5) discard;
  if (dissolve > 0.0 && h21(floor(gl_FragCoord.xy)) < dissolve) discard;
  // rim light: silhouette pixels facing the key light take its colour (selective outline)
  float rim = 0.0;
  if (rimAmt > 0.0) {
    vec2 d = rimDir; if (flip > 0.5) d.x = -d.x;
    vec2 sd = vec2(d.x > 0.45 ? 1.0 : d.x < -0.45 ? -1.0 : 0.0, d.y > 0.45 ? 1.0 : d.y < -0.45 ? -1.0 : 0.0);
    float ex = (sd.x != 0.0 && aAt(uv + vec2(sd.x * fpx.x, 0.0)) < 0.5) ? abs(d.x) : 0.0;
    float ey = (sd.y != 0.0 && aAt(uv + vec2(0.0, sd.y * fpx.y)) < 0.5) ? abs(d.y) : 0.0;
    float ed = (sd.x != 0.0 && sd.y != 0.0 && aAt(uv + sd * fpx) < 0.5) ? 0.8 : 0.0;
    rim = clamp(max(max(ex, ey), ed * 0.8), 0.0, 1.0);
  }
  if (mode > 0.5) { gl_FragColor = vec4(flashCol * flash * 0.08 + rimCol * rim * rimAmt * 0.18, 1.0); return; }   // occluder in emissive scene
  vec3 col = mix(c.rgb * tint, flashCol, flash * 0.85);   // a struck body blanches almost white for a frame or two
  col = mix(col, rimCol, rim * rimAmt);
  gl_FragColor = vec4(col, lit);
}`;

const tileFS = `
uniform sampler2D map; uniform float mode; uniform vec3 tint; varying vec2 vUv;
void main(){ vec4 c = texture2D(map, vUv); if (c.a < 0.5) discard; gl_FragColor = mode > 0.5 ? vec4(0.0,0.0,0.0,1.0) : vec4(c.rgb * tint, 1.0); }`;

// procedural terrain: one quad per room. The collision grid is sampled bilinearly (rounded corners), its
// edge displaced by 2px-chunky noise (walls), stalactite clusters (ceilings) and grass blades (floors, kept
// within ~1px of the walk line); bands inside the edge give a lit rim, a moss lip on floors and a faint
// stone texture in the near-black interior. mode 1 draws the same shape black into the emissive buffer.
const terrVS = `varying vec2 vW; void main(){ vW = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const terrFS = `
uniform sampler2D grid; uniform vec2 gsize; uniform float T; uniform float mode; uniform float seed;
uniform vec3 rock; uniform vec3 rim; uniform vec3 moss; uniform vec3 mossL; uniform vec3 deep; uniform float drip; uniform float blades; uniform vec3 glowCol; uniform float gemAmt; uniform float kerb;
varying vec2 vW;
float hash(float n){ return fract(sin(n * 12.9898 + seed) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + seed) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
float F(vec2 p){ return texture2D(grid, p / (T * gsize)).r; }
float DF(vec2 p){ return (texture2D(grid, p / (T * gsize)).g * 255.0 / 28.0 - 0.5) * T; }
// voronoi stones: x = distance to the seam (cell units), y = stone id
vec2 vor(vec2 p, float sc){ vec2 g = floor(p / sc), f = fract(p / sc); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)); vec2 r = o + vec2(h2(g + o), h2(g + o + 19.7)) * 0.8 + 0.1 - f; r.y *= 2.1; float dd = dot(r, r);
    if (dd < d1) { d2 = d1; d1 = dd; id = h2(g + o + 3.1); } else if (dd < d2) d2 = dd; }
  return vec2((sqrt(d2) - sqrt(d1)) * sc, id); }
// stone shade: per-stone value, a lit top edge, a dark seam (y is up)
float stoneAt(vec2 p, float sc){ vec2 v = vor(p, sc); if (v.x < 1.2) return -0.9; float up1 = vor(p + vec2(0.0, 2.0), sc).y; float dn1 = vor(p - vec2(0.0, 2.0), sc).y;
  return (v.y - 0.5) * 0.8 + (abs(up1 - v.y) > 0.001 ? 0.9 : 0.0) - (abs(dn1 - v.y) > 0.001 ? 0.5 : 0.0); }
// fitted stones with form: x = seam distance (px), y = id, zw = offset from the pixel to the stone's centre (cell units, y up)
vec4 vorS(vec2 p, float sc){ vec2 g = floor(p / sc), f = fract(p / sc); float d1 = 8.0, d2 = 8.0, id = 0.0; vec2 best = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)); vec2 r = o + vec2(h2(g + o), h2(g + o + 19.7)) * 0.8 + 0.1 - f; vec2 rs = r; rs.y *= 1.7; float dd = dot(rs, rs);
    if (dd < d1) { d2 = d1; d1 = dd; id = h2(g + o + 3.1); best = r; } else if (dd < d2) d2 = dd; }
  return vec4((sqrt(d2) - sqrt(d1)) * sc, id, best); }
// one stone's shade in [-1, 1]: dark seam, a 1px lit top edge, then a stepped ramp lit from the upper left
float stoneV(vec2 p, float sc){ vec4 v = vorS(p, sc); if (v.x < 1.1) return -1.0;
  if (abs(vorS(p + vec2(0.0, 1.5), sc).y - v.y) > 0.001) return 1.0;
  float r = clamp((-v.w + 0.45 * v.z) * 1.9, -1.0, 1.0); r = floor(r * 1.5 + 0.5) / 1.5;
  return clamp((v.y - 0.5) * 0.55 + r * 0.55, -0.85, 0.85); }
// mixed sizes: big blocks, a third of them split into small stones
float stoneMix(vec2 p){ vec4 b = vorS(p, 54.0); if (b.x < 1.1) return -1.0; if (b.y < 0.3) return stoneV(p + 77.0, 24.0); return stoneV(p, 54.0); }   // blocks sized to a 74 px hero: a big stone is knee to hip high
// stalactite cluster profile along x (0..1 of the max length)
float drips(float x){
  float c = floor(x / 11.0); float cx = c * 11.0 + 3.0 + hash(c) * 5.0; float w = 2.0 + hash(c + 7.1) * 4.0;
  float t = clamp(1.0 - abs(x - cx) / w, 0.0, 1.0); float L = pow(hash(c + 3.3), 2.0);
  float c2 = floor((x + 5.0) / 6.0); float cx2 = c2 * 6.0 - 5.0 + 3.0; float t2 = clamp(1.0 - abs(x - cx2) / 1.6, 0.0, 1.0);
  return max(L * pow(t, 1.3), 0.25 * hash(c2 + 9.0) * t2);
}
void main(){
  vec2 p = floor(vW) + 0.5;
  float f = F(p);
  if (f < 0.015) discard;
  vec2 q = floor(p / 2.0) * 2.0;
  float e = 5.0;
  vec2 g = vec2(F(p + vec2(e, 0.0)) - F(p - vec2(e, 0.0)), F(p + vec2(0.0, e)) - F(p - vec2(0.0, e))) / (2.0 * e);
  float gl = length(g);
  vec2 n = gl > 1e-5 ? -g / gl : vec2(0.0, 1.0);
  float up = smoothstep(0.6, 0.92, n.y), down = smoothstep(0.45, 0.9, -n.y);
  float nz = vn(q * 0.09) * 0.65 + vn(q * 0.27 + 17.0) * 0.35 - 0.5;
  float big = vn(p * vec2(0.018, 0.03) + 41.0) - 0.5;
  float s = f + nz * mix(0.11, 0.012, up) + big * mix(0.58, 0.0, up) * (1.0 - 0.3 * down);
  s += down * drips(floor(p.x / 2.0) * 2.0 + floor(p.y / 64.0) * 13.0) * drip;
  // grass blades on floors: single-pixel columns of varying height
  float bh = hash(floor(p.x) + floor(p.y / 32.0) * 91.0); float clump = 0.25 + 1.5 * smoothstep(0.38, 0.78, vn(vec2(p.x * 0.045, floor(p.y / 32.0) * 3.1)));
  float bl = bh > 0.6 ? (bh - 0.6) * blades * clump : 0.0;   // grass grows in clumps with bare stretches between
  s += up * bl;
  s += up * max(0.0, vn(vec2(p.x * 0.028, floor(p.y / 32.0) * 1.7 + 3.0)) - 0.5) * 0.34;   // low mounds of turf along a floor, so the walk line is never a ruler
  if (s < 0.5) discard;
  float d = (s - 0.5) / max(gl, 0.004);               // px inside the edge
  float dz = min(d, max(DF(p), 0.0) + 10.0);          // the same, but smooth deep inside masses
  // embedded glowing crystals / spores near the edge
  vec2 gc = floor(p / 26.0); float gh = h2(gc + 5.7);
  float gem = 0.0;
  if (gh > 1.0 - gemAmt && d > 2.0 && d < 16.0) {
    vec2 gp = gc * 26.0 + 6.0 + vec2(h2(gc + 1.3), h2(gc + 2.9)) * 14.0; vec2 dd = abs(p - gp);
    float r = 2.0 + floor(h2(gc + 8.1) * 3.0);
    if (dd.x + dd.y * 0.6 < r) gem = (dd.x + dd.y * 0.6 < r - 1.5) ? 1.0 : 0.6;
  }
  if (mode > 0.5) { gl_FragColor = vec4(glowCol * gem * 0.9, 1.0); return; }
  float bladePx = up * bl / max(gl, 0.004);
  vec3 col = rock;
  // near the edge: irregular fitted stones; deeper in: big dim stones and the odd root, never a flat void
  float sp = h2(floor(p / 2.0));
  float st1 = dz < 90.0 ? stoneMix(p) : 0.0;
  col = rock + (rim - rock) * (0.24 + 0.22 * st1 + (sp > 0.95 ? 0.06 : 0.0)) * smoothstep(1.5, 5.0, d);
  float st2 = 0.0;
  float root = abs(sin(p.x * 0.045 + vn(p * 0.02) * 6.0) * 30.0 - mod(p.y, 60.0) + 30.0) < 1.2 && vn(p * 0.013 + 5.0) > 0.55 ? 1.0 : 0.0;
  vec3 inner = rock * 0.97 + (rim - rock) * (0.1 + 0.1 * st1 * (1.0 - smoothstep(40.0, 86.0, dz)) + 0.12 * root);
  col = mix(col, inner, smoothstep(26.0, 62.0, dz));
  // far from any edge the mass falls away into a mottled dark that keeps deepening toward its centre (no crack net)
  float mott = 1.0 + (floor(vn(p * vec2(0.008, 0.012) + 9.0) * 5.0) / 5.0 - 0.45) * 0.3;
  float bigS = dz > 30.0 ? max(stoneV(p + 913.0, 120.0), -0.25) : 0.0;   // huge blocks with volume, seams barely there
  col = mix(col, deep * (1.02 - 0.4 * smoothstep(120.0, 320.0, dz)) * mott + (rim - rock) * 0.075 * bigS * (1.0 - 0.6 * smoothstep(120.0, 320.0, dz)), smoothstep(56.0, 150.0, dz));
  // the odd buried bone or skull in the band just inside an edge
  vec2 bc = floor(p / 46.0); float fos = 0.0;
  if (h2(bc + 11.3) > 0.6 && d > 7.0 && dz < 40.0 && F(p - vec2(0.0, 90.0)) > 0.5 && F(p + vec2(70.0, 0.0)) > 0.5 && F(p - vec2(70.0, 0.0)) > 0.5) {   // only in broad ground, never in a small floating island
    vec2 c0 = bc * 46.0 + 10.0 + vec2(h2(bc + 2.2), h2(bc + 4.4)) * 26.0; vec2 rel = floor(p) - floor(c0);
    if (h2(bc + 9.9) > 0.55) { float sk = length(rel * vec2(1.0, 1.2)); if (sk < 4.6) fos = (length(rel - vec2(-2.0, 0.6)) < 1.3 || length(rel - vec2(2.0, 0.6)) < 1.3 || (rel.y < -2.5 && mod(rel.x, 2.0) < 1.0)) ? 0.35 : 1.0; }
    else { float an = h2(bc + 6.6) * 3.14159; vec2 ax = vec2(cos(an), sin(an)); float tt = clamp(dot(rel, ax), -7.0, 7.0); float dist = length(rel - ax * tt);
      float knob = min(length(rel - ax * 7.5), length(rel + ax * 7.5)); if (dist < 1.2 || knob < 2.0) fos = 1.0; }
  }
  if (fos > 0.0) { vec3 bone = mix(rock, vec3(0.74, 0.69, 0.58), 0.62); col = mix(col, bone * (fos > 0.5 ? 1.0 : 0.35), 0.88); }
  // rubble packed into the soil just under a floor: small stones, lit on top, dark underneath
  if (dz > 3.0 && dz < 16.0 && F(p + vec2(0.0, dz + 7.0)) < 0.5) {
    vec2 rc2 = floor(p / 7.0); vec2 ro = rc2 * 7.0 + 1.0 + vec2(h2(rc2 + 3.3), h2(rc2 + 4.1)) * 3.0; vec2 rl2 = p - ro; float rr = 1.4 + h2(rc2 + 5.9) * 1.6;
    if (h2(rc2 + 1.9) > 0.55 && length(rl2 * vec2(0.8, 1.15)) < rr) col = rl2.y > rr * 0.35 ? mix(rock, rim, 0.62) : rl2.y < -rr * 0.4 ? rock * 0.5 : mix(rock, rim, 0.36);
  }
  // roots hanging into the soil under a floor (the point dz above is open air)
  if (dz > 3.0 && dz < 58.0 && F(p + vec2(0.0, dz + 7.0)) < 0.5) {
    float rc = floor(p.x / 29.0); float rx = rc * 29.0 + 4.0 + h2(vec2(rc, 7.0)) * 20.0 + sin(p.y * 0.09 + rc) * 2.5 + sin(p.y * 0.23) * 1.0;
    float rl = 18.0 + h2(vec2(rc, 3.0)) * 48.0; float w = 2.4 * (1.0 - dz / rl) + 0.5;
    bool on = h2(vec2(rc, 9.0)) > 0.22 && dz < rl;
    if (on && abs(p.x - rx) < w) col = mix(rock * 0.42, mix(rock, rim, 0.4), (p.x - rx) < -w + 1.0 ? 0.9 : 0.0);   // a dark root with a lit left edge
    if (on && abs(p.x - rx - w - 0.5) < 0.5) col = rock * 0.55;
  }
  // soil under a floor catches bounce light from the room above
  if (dz < 150.0) { float op = 0.0; for (int k = -2; k <= 2; k++) op += F(p + vec2(float(k) * 30.0, dz + 7.0)) < 0.5 ? 0.2 : 0.0;
    float bw = op * (1.0 - smoothstep(0.0, 75.0, dz)); col = col * (1.0 + 0.9 * bw) + (rim - rock) * 0.06 * bw;
    col = mix(col, deep * 0.5, op * smoothstep(80.0, 190.0, dz) * 0.7);   // lit soil right under the walk line, falling to dark below
    if (dz > 18.0 && dz < 190.0 && op > 0.3) {   // strata: wavy soil layers each with its own value, a dark seam and a lit lip, fading with depth
      float sy = dz + sin(p.x * 0.031 + floor(p.x / 211.0)) * 3.0 + sin(p.x * 0.11) * 1.0; float band = floor(sy / 13.0); float e = mod(sy, 13.0);
      float k = (1.0 - smoothstep(60.0, 190.0, dz)) * op;
      col *= mix(1.0, 0.84 + h2(vec2(band, 41.0)) * 0.34, k);
      if (e < 1.0) col = mix(col, rock * 0.45, 0.7 * k); else if (e < 2.0 && h2(vec2(floor(p.x / 9.0), band)) > 0.3) col = mix(col, mix(rock, rim, 0.4), 0.55 * k);
    } }
  // a buried course of masonry here and there
  vec2 mc = floor(p / 96.0); if (h2(mc + 21.7) > 0.8 && dz > 10.0 && dz < 70.0) {
    // a collapsed fragment of wall: a ragged blob, courses that sag, stones missing, worn toward the edge
    vec2 mo = mc * 96.0 + 18.0 + vec2(h2(mc + 1.1), h2(mc + 2.3)) * 30.0; vec2 ml = p - mo;
    vec2 hs = vec2(22.0 + h2(mc + 3.1) * 14.0, 10.0 + h2(mc + 4.7) * 7.0);
    float blob = length((ml - hs) / hs) + (vn(p * 0.09 + mc) - 0.5) * 0.9 + (vn(p * 0.33) - 0.5) * 0.3;
    if (blob < 1.0) {
      float yy = floor(ml.y + sin(ml.x * 0.06 + h2(mc) * 6.0) * 2.0 * h2(mc + 5.5));
      float row = floor(yy / 7.0); float sx = floor(ml.x) + mod(row, 2.0) * 7.0 + h2(vec2(row, 3.0) + mc) * 5.0;
      float sv = h2(vec2(floor(sx / 14.0), row) + mc); float wear = smoothstep(0.55, 1.0, blob);
      if (sv > 0.16 + wear * 0.5) {
        bool jt = mod(yy, 7.0) < 1.0 || mod(sx, 14.0) < 1.0;
        col = jt ? rock * 0.5 : mix(rock, rim, (0.16 + sv * 0.14 + (mod(yy, 7.0) > 5.0 ? 0.09 : 0.0)) * (1.0 - wear * 0.6));
      }
    }
  }
  // a course of fitted kerb stones under every floor: the ground reads as a thick lit band, not a line
  float dep = -1.0;   // true depth under a floor: probe straight up for the air (the smoothed edge distance d saturates a few px in)
  if (d > 1.5 && F(p + vec2(0.0, 60.0)) < 0.5 && F(p + vec2(-8.0, 60.0)) < 0.5 && F(p + vec2(8.0, 60.0)) < 0.5) {
    float k0 = 64.0; for (int k = 1; k <= 16; k++) { if (F(p + vec2(0.0, float(k) * 4.0)) < 0.5) { k0 = float(k) * 4.0; break; } }
    dep = k0 - 4.0; for (int j = 1; j <= 3; j++) { if (F(p + vec2(0.0, k0 - float(j))) >= 0.5) { dep = k0 - float(j); break; } }
    dep = max(dep, 1.0);
  }
  bool ks = abs(kerb - 1.0) < 0.5, kb = abs(kerb - 3.0) < 0.5, kf = abs(kerb - 4.0) < 0.5, kp = abs(kerb - 5.0) < 0.5;   // catacomb ashlar, cistern brick, archive slabs, foundry plates; cobbles otherwise
  float run = floor(p.x / 176.0); float g0 = run * 176.0 + 20.0 + h2(vec2(run, 61.0)) * 110.0, gL = 18.0 + h2(vec2(run, 63.0)) * 38.0;
  bool gapRun = h2(vec2(run, 65.0)) > 0.45; float gd = gapRun ? max(g0 - p.x, p.x - g0 - gL) : 99.0;   // a broken run: the course is missing here and the soil shows
  if (dep > 0.0 && dep < 64.0 && abs(kerb - 2.0) > 0.5) {
    const float KS = 1.7;   // kerb stones sized to a 74 px hero
    float mcx = floor(p.x / 2.0); float Lm = (4.0 + 8.0 * pow(vn(vec2(mcx * 0.09, 7.0 + floor(p.y / 32.0))), 2.0));   // the moss fringe above, so the stones start below it
    for (int crs = 0; crs < 2; crs++) {   // two courses: lit kerb stones, then a darker, older course beneath
      float sd = crs == 0 ? 31.0 : 57.0; float sp2 = floor(KS * (crs == 0 ? (ks ? 26.0 : kb ? 9.0 : kf ? 34.0 : kp ? 22.0 : 12.0) : (ks ? 30.0 : kb ? 11.0 : kf ? 28.0 : kp ? 22.0 : 15.0)));
      float jit = (ks || kf || kp) ? 0.15 : 0.55;
      float n0 = floor(p.x / sp2); float best = n0, bd = 1e9;   // stones of uneven length: a jittered 1D voronoi along the floor
      for (int k = -1; k <= 1; k++) { float n = n0 + float(k); float c = n * sp2 + sp2 * 0.5 + (h2(vec2(n, sd)) - 0.5) * sp2 * jit; float dd = abs(p.x - c); if (dd < bd) { bd = dd; best = n; } }
      float cB = best * sp2 + sp2 * 0.5 + (h2(vec2(best, sd)) - 0.5) * sp2 * jit;
      float cL = (best - 1.0) * sp2 + sp2 * 0.5 + (h2(vec2(best - 1.0, sd)) - 0.5) * sp2 * jit, cR = (best + 1.0) * sp2 + sp2 * 0.5 + (h2(vec2(best + 1.0, sd)) - 0.5) * sp2 * jit;
      float bl = floor((cL + cB) * 0.5), br = floor((cB + cR) * 0.5); float lx = p.x - bl, cw = br - bl; float cc = best + sd;
      float top0 = floor(Lm * 0.8) + 1.0 + floor(h2(vec2(cc, 6.0)) * 2.0) + floor(h2(vec2(run, 67.0)) * 3.0); float hgt = floor(KS * (ks ? 13.0 + floor(h2(vec2(cc, 4.0)) * 2.0) : kb ? 7.0 : kf ? 9.0 : kp ? 12.0 : 9.0 + floor(h2(vec2(cc, 4.0)) * 7.0)));
      if (crs == 1) { top0 += floor(KS * (kb ? 9.0 : 16.0)) + floor(h2(vec2(cc, 3.0)) * 3.0); hgt = floor(KS * (kb ? 7.0 : 10.0 + floor(h2(vec2(cc, 4.0)) * 5.0))); }
      if (crs == 0 && gd < 10.0 && gd > -2.0) top0 += 2.0 + floor(h2(vec2(cc, 5.0)) * 3.0);   // stones beside a break have sunk and tipped
      float yy = dep - top0;
      if (yy >= 0.0 && yy < hgt && h2(vec2(cc, 8.0)) > (crs == 0 ? 0.12 : 0.3) && !(crs == 0 && gd < 0.0)) {
        float ex = min(lx, cw - 1.0 - lx), ey = min(yy, hgt - 1.0 - yy); float chip = 2.0 + floor(h2(vec2(cc, 9.0)) * 3.0);
        if (ex < 1.0 || ey < 0.6 || (ex < 3.0 && ey < 3.0 && ex + ey < chip)) col = rock * 0.5;   // mortar joint, chipped corners
        else {
          float v = yy < 1.5 ? 0.78 : yy > hgt - 3.0 ? 0.14 : 0.5 + h2(vec2(cc, 2.0)) * 0.14 - yy * 0.026 + (h2(floor(p / 2.0) + 7.7) - 0.5) * 0.08;   // lit top edge, worn face falling to a shadowed foot, grain
          if (lx < 2.6 && yy > 1.0) v += 0.08; if (lx > cw - 2.6) v -= 0.08;   // lit left face, shaded right
          float ckx = floor(cw * (0.3 + 0.4 * h2(vec2(cc, 13.0)))) + floor(h2(vec2(cc, floor(yy / 3.0) + 20.0)) * 3.0) - 1.0;   // the odd jagged crack, part way down a stone
          if (abs(lx - ckx) < 0.6 && yy > 1.0 && yy < hgt * (0.4 + 0.4 * h2(vec2(cc, 14.0))) && h2(vec2(cc, 12.0)) > 0.8) v = 0.08;
          if (ks && crs == 0 && (abs(yy - 4.0) < 0.5 || abs(yy - hgt + 4.0) < 0.5) && lx > 2.0 && lx < cw - 3.0) v = 0.16;   // a cut moulding along the ashlar
          if (kp && (abs(lx - 3.0) < 0.6 || abs(lx - cw + 4.0) < 0.6) && (abs(yy - 3.0) < 0.6 || abs(yy - hgt + 4.0) < 0.6)) v = 1.05;   // rivets at the plate corners
          if (kf && yy < 2.0) v = 1.0;   // a frosted lip
          col = mix(rim, mossL, 0.15) * (0.3 + v * 1.75) * (crs == 0 ? 1.0 : 0.5);
          if (kb && yy < 3.0 + 3.0 * h2(vec2(floor(p.x / 3.0), cc))) col = mix(col, moss * 1.1, 0.45);   // algae over the wet brick
        }
      }
    }
  }
  col *= 0.8;   // gameplay rock sits darker than every backdrop plane; only its lit rim and moss lip carry light
  // inner bands: a lit rim, then a soft lighter band
  float lightDir = 0.55 + 0.45 * n.y;
  if (d < 7.0) col = mix(col, mix(rock, rim, 0.5), (1.0 - d / 7.0) * 0.42 * lightDir);
  if (d < 2.2) col = mix(rock, rim * 1.8, 0.25 + 0.75 * lightDir);
  // moss lip on floors and grass blades
  // moss lip on floors: a sunlit crown, a ragged fringe that hangs a few px down the face with the odd long strand, a shadow line under it
  if (up > 0.3) {
    float cx = floor(p.x / 2.0);
    float L = (4.0 + 8.0 * pow(vn(vec2(cx * 0.09, 7.0 + floor(p.y / 32.0))), 2.0) + (hash(cx + 51.0) > 0.84 ? 2.0 + hash(cx + 13.0) * 8.0 : 0.0)) * up;
    float dl = d - bladePx; float m = vn(q * 0.2 + 3.0);
    if (dl < L + 1.0) {
      vec3 mc = dl < 2.0 ? mossL * 1.35 : dl < L * 0.45 ? (m > 0.4 ? mossL : moss) : dl < L ? moss * (m > 0.55 ? 0.95 : 0.7) : rock * 0.45;
      if (dl >= 2.0 && dl < L && hash(cx * 1.7 + floor(dl / 2.0)) > 0.93) mc = mossL * 1.15;   // a few lit flecks in the fringe
      col = mix(col, mc, up * (dl < L ? 1.0 : 0.7));
    }
  }
  if (gem > 0.0) col = mix(col, glowCol, gem);
  gl_FragColor = vec4(col, 0.62);
}`;

// parallax layer: full-screen quad; UV = (screen px + camera offset) / layer size, mirrored in x
const layerVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const layerFS = `
uniform sampler2D map; uniform vec2 lsize; uniform vec2 off; uniform vec3 haze; uniform float hazeAmt; uniform float scale; uniform float mode; uniform float litK;
uniform vec2 nres; uniform float rimAmt; uniform vec3 cool; uniform float coolAmt; uniform float dim; uniform float texAmt; uniform float masonry; uniform float warm; uniform float shade; varying vec2 vUv;
float lh(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float lvn(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(lh(i), lh(i + vec2(1.0, 0.0)), f.x), mix(lh(i + vec2(0.0, 1.0)), lh(i + vec2(1.0, 1.0)), f.x), f.y); }
float aAt(vec2 q){   // layer alpha at a layer-space pixel, with the same mirrored tiling as the main lookup
  float u = q.x / lsize.x, v = q.y / lsize.y; if (v < 0.0 || v > 1.0) return 0.0;
  float k = floor(u); float fu = u - k; if (mod(k, 2.0) > 0.5) fu = 1.0 - fu; return texture2D(map, vec2(fu, v)).a;
}
float clumps(vec2 q){ return lvn(q * 0.085) * 0.62 + lvn(q * 0.21 + 5.3) * 0.38; }
void main(){
  vec2 sp = floor(vUv * nres);
  vec2 p = (sp + off) / scale;
  float u = p.x / lsize.x; float v = p.y / lsize.y;
  if (v < 0.0 || v > 1.0) discard;
  float k = floor(u); float fu = u - k; if (mod(k, 2.0) > 0.5) fu = 1.0 - fu;
  vec4 c = texture2D(map, vec2(fu, v));
  if (c.a < 0.5) discard;
  if (mode > 0.5) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }
  vec3 col = c.rgb;
  if (rimAmt > 0.0) {
    float px = 1.0 / lsize.y, pxx = 1.0 / lsize.x;
    float a1 = texture2D(map, vec2(fu, v + px)).a, a2 = texture2D(map, vec2(fu, v + px * 2.0)).a, a3 = texture2D(map, vec2(fu, v + px * 3.0)).a;
    float sl = texture2D(map, vec2(fu - pxx, v)).a, sr = texture2D(map, vec2(fu + pxx, v)).a, dn = texture2D(map, vec2(fu, v - px)).a;
    float top = a1 < 0.5 ? 1.0 : (a2 < 0.5 ? 0.55 : (a3 < 0.5 ? 0.25 : 0.0));
    float side = (sl < 0.5 || sr < 0.5) ? 0.35 : 0.0; float bot = dn < 0.5 ? 1.0 : 0.0;
    col = col * (1.0 + rimAmt * max(top, side)) - col * bot * 0.18;
    vec2 tp = floor(p / 2.0); float n = fract(sin(dot(tp, vec2(12.99, 78.23))) * 43758.5); float n2 = fract(sin(dot(floor(p / vec2(9.0, 5.0)), vec2(41.3, 17.9))) * 9631.7);
    col *= 1.0 + (n2 - 0.5) * 0.07 + (n > 0.97 ? 0.08 : 0.0);
  }
  if (shade > 0.0) {   // render the silhouette as a lit mass: a stepped ramp from the edge facing the light (up-left), a cool shadow side, lumpy clumps
    vec2 L = vec2(-0.7, 1.0);   // toward the light: left and up (layer y runs up)
    float lit = aAt(p + L * 2.0) < 0.5 ? 1.0 : aAt(p + L * 4.0) < 0.5 ? 0.72 : aAt(p + L * 7.0) < 0.5 ? 0.46 : aAt(p + L * 11.0) < 0.5 ? 0.24 : 0.0;
    float drk = aAt(p - L * 3.0) < 0.5 ? 1.0 : aAt(p - L * 6.0) < 0.5 ? 0.6 : 0.0;
    float deep = (aAt(p + vec2(0.0, 26.0)) > 0.5 && aAt(p + vec2(-22.0, 0.0)) > 0.5 && aAt(p + vec2(22.0, 0.0)) > 0.5 && aAt(p - vec2(0.0, 22.0)) > 0.5) ? 1.0 : 0.0;
    vec2 q = floor(p / 2.0) * 2.0; float c0 = clumps(q), cl = clumps(q + L * 3.0);   // clump relief: lit where the surface rises away from the light
    float nearE = (aAt(p + vec2(0.0, 15.0)) < 0.5 || aAt(p + vec2(-14.0, 0.0)) < 0.5 || aAt(p + vec2(14.0, 0.0)) < 0.5 || aAt(p - vec2(0.0, 12.0)) < 0.5) ? 1.0 : 0.0;   // clump relief only in a band along the silhouette's edge: broad faces stay calm
    float bump = clamp((c0 - cl) * 9.0, -1.0, 1.0); bump = floor(bump * 2.0 + 0.5) / 2.0 * nearE;
    float ridge = (nearE > 0.5 && c0 > 0.56 && clumps(q + L * 2.0) < 0.56) ? 1.0 : 0.0;   // a bright crescent on top of each clump
    float crease = (nearE > 0.5 && c0 > 0.56 && clumps(q - L * 2.0) < 0.56) ? 1.0 : 0.0;   // a dark fold under each clump
    float lum = 1.0 + shade * (0.8 * lit + 0.2 * bump + 0.34 * ridge - 0.28 * crease - 0.24 * deep);   // three clear values: lit rim, body, deep core
    vec3 hi = mix(col, col * vec3(1.12, 1.18, 0.86), 0.5 * shade * max(lit, ridge));   // lit faces lean to sunlit moss
    col = hi * lum;
    col = mix(col, col * vec3(0.72, 0.86, 1.02), shade * 0.55 * max(drk, 0.6 * deep));   // shadow side leans teal
    if (lit > 0.9) col = mix(col, haze * 1.1, 0.28 * shade);   // a thin haze-lit rim along the top edge separates the mass from the air behind
  }
  if (texAmt > 0.0) {   // mottling in 3px chunks so big silhouettes read as foliage / masonry, not flat fills
    vec2 tq = floor(p / 3.0); float m = lvn(tq * 0.22) * 0.6 + lvn(tq * 0.61 + 7.0) * 0.4;
    col *= 1.0 + (floor(m * 4.0) / 4.0 - 0.45) * texAmt;
  }
  if (masonry > 0.0) {   // worn masonry: courses of uneven stones, fallen stones, cracks, water stains, moss on the tops, piers with volume
    float row = floor(p.y / 7.0); float bw = 12.0 + floor(lh(vec2(row, 3.1)) * 3.0) * 3.0;   // 12, 15 or 18px stones per course
    float sx = p.x + lh(vec2(row, 9.7)) * bw; float my = mod(p.y, 7.0), mx = mod(sx, bw);
    float joint = (my < 1.0 || mx < 1.0) ? 1.0 : 0.0;
    float mk = smoothstep(0.3, 0.55, lvn(p * 0.011 + 3.7)) * masonry;   // brick only shows in organic patches, never a pasted panel
    vec2 sid = vec2(floor(sx / bw), row); float sv = lh(sid);
    float br = 1.0 - joint * 0.24 * mk + (sv - 0.5) * 0.14 * mk + (my > 5.0 ? 0.06 : 0.0) * mk - (mx > bw - 2.0 ? 0.05 : 0.0) * mk;
    if (lh(sid + 17.3) > 0.94 && mk > 0.3) br = my > 5.0 ? 0.48 : my < 2.0 ? 0.96 : 0.6;   // a fallen stone: a dark recess, shadowed lip, lit sill
    col *= br;
    float cc = floor(p.x / 70.0), cyy = floor(p.y / 56.0);   // hairline cracks wandering down through a few courses
    if (lh(vec2(cc, cyy) + 4.2) > 0.55) { float ext = fract(p.y / 56.0); float cx = cc * 70.0 + 12.0 + lh(vec2(cc, cyy)) * 46.0 + floor((lvn(vec2(p.y * 0.14, cc)) - 0.5) * 10.0);
      if (abs(p.x - cx) < 0.75 && ext > 0.15 && ext < 0.85) col *= 0.6; else if (abs(p.x - cx - 1.0) < 0.75 && ext > 0.15 && ext < 0.85) col *= 1.08; }
    float stn = lvn(vec2(floor(p.x / 2.0) * 0.31, p.y * 0.012));   // water stains streaking down the face
    col *= 1.0 - step(0.7, stn) * 0.09 - step(0.82, stn) * 0.08;
    float topE = aAt(p + vec2(0.0, 2.0)) < 0.5 ? 1.0 : aAt(p + vec2(0.0, 4.0)) < 0.5 ? 0.6 : 0.0;   // moss cushions on every top face, a few strands hanging
    float mz = lvn(vec2(p.x * 0.18, 2.0)); float hang = (aAt(p + vec2(0.0, 3.0 + floor(mz * 9.0))) < 0.5 && lh(vec2(floor(p.x / 2.0), 5.0)) > 0.8) ? 0.7 : 0.0;
    if (lvn(p * 0.2) > 0.38) col = mix(col, col * vec3(0.84, 1.24, 0.72), 0.6 * max(topE, hang));
    float lft = aAt(p - vec2(3.0, 0.0)) < 0.5 ? 1.0 : aAt(p - vec2(7.0, 0.0)) < 0.5 ? 0.5 : 0.0;   // piers turn: a lit left face, a shadowed right face
    float rgt = aAt(p + vec2(3.0, 0.0)) < 0.5 ? 1.0 : aAt(p + vec2(8.0, 0.0)) < 0.5 ? 0.55 : 0.0;
    col *= (1.0 + 0.12 * lft - 0.18 * rgt) * mix(0.74, 1.04, smoothstep(0.0, 0.75, v));   // and darken toward their footings
  }
  col *= dim * mix(vec3(1.0), vec3(1.09, 0.97, 0.8), warm);   // near planes warmer and darker, far planes cooler and lighter
  if (shade > 0.0) col *= mix(0.72, 1.0, smoothstep(0.0, 0.42, sp.y / nres.y));   // walls and masses darken toward the ground they stand on
  vec3 hz = mix(haze, cool, coolAmt);
  gl_FragColor = vec4(mix(col, hz, hazeAmt), litK);
}`;

const pointsVS = `
attribute float size; attribute vec3 color; attribute float alpha; varying vec3 vC; varying float vA; uniform vec2 camOff;
void main(){ vC = color; vA = alpha; vec3 p = position; p.xy = floor(p.xy) + 0.5; gl_PointSize = size; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
const pointsFS = `varying vec3 vC; varying float vA; uniform float additive;
void main(){ if (additive > 0.5) gl_FragColor = vec4(vC * vA, 1.0); else { if (vA < 0.5) discard; gl_FragColor = vec4(vC, 1.0); } }`;

const fullVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const blurFS = `
uniform sampler2D src; uniform vec2 dir; uniform vec2 res; uniform float thresh; varying vec2 vUv;
vec3 tap(vec2 uv){ vec3 c = texture2D(src, uv).rgb; return max(c - thresh, 0.0); }
void main(){
  float w[5]; w[0]=0.227; w[1]=0.194; w[2]=0.121; w[3]=0.054; w[4]=0.016;
  vec3 s = tap(vUv) * w[0];
  for (int i=1;i<5;i++){ vec2 o = dir * float(i) / res; s += (tap(vUv+o) + tap(vUv-o)) * w[i]; }
  gl_FragColor = vec4(s, 1.0);
}`;

const blitFS = `
uniform sampler2D src; uniform vec2 nres; uniform float scale; uniform vec2 offs;
void main(){ vec2 sp = (gl_FragCoord.xy - offs) / scale; if (sp.x < 0.0 || sp.y < 0.0 || sp.x >= nres.x || sp.y >= nres.y) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; } gl_FragColor = texture2D(src, (floor(sp) + 0.5) / nres); }`;

const compFS = `
#define MAXL ${MAXL}
uniform sampler2D tAlb; uniform sampler2D tEmi; uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tHud;
uniform vec2 nres; uniform float scale; uniform vec2 offs; uniform vec2 cam; uniform float time;
uniform vec3 ambient; uniform int nl; uniform vec4 lpos[MAXL]; uniform vec3 lcol[MAXL]; uniform float lair[MAXL];
uniform vec3 split; uniform float splitAmt; uniform vec3 fogCol; uniform float fogAmt; uniform float vign; uniform float sat; uniform vec3 gr; uniform vec3 gg; uniform vec3 gb;
uniform float flashAmt; uniform vec3 flashCol; uniform float rays; uniform vec3 rayCol; uniform float bloomAmt; uniform float hudOn;
uniform float chroma; uniform float darkness; uniform vec3 bgLight;
varying vec2 vUv;
float bayer2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 p){ return bayer2(0.5 * p) * 0.25 + bayer2(p); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<4;i++){ v+=vnoise(p)*a; p*=2.03; a*=0.5;} return v; }
// grade curve through (0,0) (.25,a) (.5,b) (.75,c) (1,1), piecewise linear
float curve(float x, vec3 k){
  if (x < 0.25) return mix(0.0, k.x, x / 0.25);
  if (x < 0.5) return mix(k.x, k.y, (x - 0.25) / 0.25);
  if (x < 0.75) return mix(k.y, k.z, (x - 0.5) / 0.25);
  return mix(k.z, 1.0, (x - 0.75) / 0.25);
}
void main(){
  vec2 sp = (gl_FragCoord.xy - offs) / scale;
  if (sp.x < 0.0 || sp.y < 0.0 || sp.x >= nres.x || sp.y >= nres.y) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }
  vec2 np = floor(sp);
  vec2 uv = (np + 0.5) / nres;
  vec4 alb4 = texture2D(tAlb, uv); vec3 alb = alb4.rgb; float litK = alb4.a;
  if (chroma > 0.0) { alb.r = texture2D(tAlb, uv + vec2(chroma/nres.x, 0.0)).r; alb.b = texture2D(tAlb, uv - vec2(chroma/nres.x, 0.0)).b; }
  vec3 emi = texture2D(tEmi, uv).rgb;
  vec2 wp = cam + np + 0.5;                       // world pixel, y up
  vec3 acc = vec3(0.0), airA = vec3(0.0);
  for (int i=0;i<MAXL;i++){
    if (i >= nl) break;
    vec2 d = wp - lpos[i].xy; float r = lpos[i].z;
    float t = clamp(1.0 - length(d) / r, 0.0, 1.0);
    acc += lcol[i] * (t * t * (1.0 + lpos[i].w * t));
    airA += lcol[i] * (t * t * t) * lair[i];   // light scattered in the air around candles and chandeliers (soft, no edge)
  }
  vec3 L = mix(bgLight + acc * 0.34, ambient + acc, litK);   // lamps also warm the walls behind them, softly
  L = L / (1.0 + max(vec3(0.0), L - 1.15) * 0.7);
  // quantise light into soft bands with an ordered dither (pixel-art lighting)
  float lum = max(max(L.r, L.g), L.b) + 1e-4;
  float q = mix(lum, floor(lum * 16.0 + 0.35 + bayer4(np) * 0.3) / 16.0, step(0.5, litK));   // clean light steps; dither only along a step's edge, never a dot screen
  vec3 col = alb * L * (q / lum);
  if (litK > 1.5) col = alb;                      // unlit albedo (crisp effects)
  // light shafts from above, drifting
  if (rays > 0.0) {
    float x = (wp.x * 0.9 + wp.y * 0.35) * 0.011;
    float band = pow(max(0.0, sin(x + sin(x * 0.37 + time * 0.07) * 1.7)), 6.0) * smoothstep(0.0, 1.0, uv.y);
    band *= 0.6 + 0.4 * vnoise(vec2(x * 3.0, time * 0.2));
    band = floor(band * 4.0 + 0.3) / 4.0;   // shafts step in four dithered bands, like painted pixel light, not a smooth gradient
    col += rayCol * band * rays * 0.85;
  }
  // drifting fog banks, lit by the lights
  float f = fbm(wp * 0.0045 + vec2(time * 0.012, time * 0.004));
  float f2 = fbm(wp * 0.013 - vec2(time * 0.025, -time * 0.008));
  float bank = smoothstep(0.42, 0.85, f * 0.72 + f2 * 0.42) * fogAmt * pow(1.0 - min(litK, 1.0), 1.6);
  col = mix(col, fogCol * (0.5 + ambient * 0.5) + acc * fogCol * 1.4, clamp(bank, 0.0, 0.7));
  float aL = max(max(airA.r, airA.g), airA.b) + 1e-4;   // the glow in the air steps in clean bands, barely dithered; banding the
  col += airA * (1.0 - 0.55 * min(litK, 1.0));   // brightness, not each channel, keeps the hue
  // emissive + bloom
  vec3 bl = texture2D(tB1, vUv).rgb * 0.9 + texture2D(tB2, vUv).rgb * 0.8;
  bl = bl / (1.0 + bl * 0.6);
  col += emi + bl * bloomAmt;
  // grade: kit curves + saturation
  col = clamp(col, 0.0, 1.0);
  col = vec3(curve(col.r, gr), curve(col.g, gg), curve(col.b, gb));
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, sat);
  // split tone: shadows lean to the biome's cool hue, highlights to warm amber (two hues in every frame)
  float sh = 1.0 - smoothstep(0.04, 0.42, l), hl = smoothstep(0.55, 0.95, l);
  col = mix(col, col * split, sh * splitAmt); col = mix(col, col * vec3(1.07, 1.0, 0.86), hl * splitAmt * 0.6);
  // vignette + darkness
  vec2 c = (uv - 0.5) * vec2(1.0, 0.8); float vd = length(c) * 1.45;   // 0 at the centre, ~0.93 in the corners
  float v = 1.0 - smoothstep(0.34, 1.02, vd + (bayer4(np) - 0.5) * 0.03) * clamp(vign * 0.7, 0.0, 0.92);   // the middle stays clean, the frame closes in toward the corners
  col *= v; col = mix(col, col * split, (1.0 - v) * 0.5);   // and the darkened edge leans to the biome's shadow hue
  col = mix(col, flashCol, flashAmt);
  // HUD (unlit) on top
  if (hudOn > 0.5) { vec4 h = texture2D(tHud, uv); col = mix(col, h.rgb, h.a); }
  // tiny dither so gradients never band into steps
  col += (bayer4(np) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(1);
    this.gl.autoClear = false;
    const rt = (w, h, lin) => new THREE.WebGLRenderTarget(w, h, { minFilter: lin ? THREE.LinearFilter : THREE.NearestFilter, magFilter: lin ? THREE.LinearFilter : THREE.NearestFilter, depthBuffer: true, type: THREE.HalfFloatType });
    this.rtA = rt(NW, NH); this.rtE = rt(NW, NH);
    this.rtB1 = rt(NW / 2, NH / 2, true); this.rtB2 = rt(NW / 2, NH / 2, true); this.rtB3 = rt(NW / 4, NH / 4, true); this.rtB4 = rt(NW / 4, NH / 4, true);
    this.sceneA = new THREE.Scene(); this.sceneE = new THREE.Scene();
    this.bgA = new THREE.Scene(); this.bgE = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(0, NW, NH, 0, -2000, 2000);
    this.cam.position.z = 1000;
    this.screenCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.PlaneGeometry(2, 2);
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: fullVS, fragmentShader: blurFS, uniforms: { src: { value: null }, dir: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2() }, thresh: { value: 0 } }, depthTest: false, depthWrite: false });
    this.blurScene = new THREE.Scene(); this.blurScene.add(new THREE.Mesh(quad, this.blurMat));
    this.hudCanvas = document.createElement('canvas'); this.hudCanvas.width = NW; this.hudCanvas.height = NH;
    this.hud = this.hudCanvas.getContext('2d'); this.hud.imageSmoothingEnabled = false;
    this.hudTex = new THREE.CanvasTexture(this.hudCanvas); this.hudTex.minFilter = this.hudTex.magFilter = THREE.NearestFilter; this.hudTex.flipY = true; this.hudTex.colorSpace = THREE.NoColorSpace;
    this.lpos = Array.from({ length: MAXL }, () => new THREE.Vector4()); this.lcol = Array.from({ length: MAXL }, () => new THREE.Vector3()); this.lair = new Float32Array(MAXL);
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: fullVS, fragmentShader: compFS, depthTest: false, depthWrite: false,
      uniforms: {
        tAlb: { value: this.rtA.texture }, tEmi: { value: this.rtE.texture }, tB1: { value: this.rtB2.texture }, tB2: { value: this.rtB4.texture }, tHud: { value: this.hudTex },
        nres: { value: new THREE.Vector2(NW, NH) }, scale: { value: 1 }, offs: { value: new THREE.Vector2() }, cam: { value: new THREE.Vector2() }, time: { value: 0 },
        ambient: { value: new THREE.Vector3(0.7, 0.7, 0.75) }, nl: { value: 0 }, lpos: { value: this.lpos }, lcol: { value: this.lcol }, lair: { value: this.lair },
        split: { value: new THREE.Vector3(1, 1, 1) }, splitAmt: { value: 0 }, fogCol: { value: new THREE.Vector3(0.6, 0.6, 0.6) }, fogAmt: { value: 0.3 }, vign: { value: 0.9 }, sat: { value: 0.85 },
        gr: { value: new THREE.Vector3(0.25, 0.5, 0.75) }, gg: { value: new THREE.Vector3(0.25, 0.5, 0.75) }, gb: { value: new THREE.Vector3(0.25, 0.5, 0.75) },
        flashAmt: { value: 0 }, flashCol: { value: new THREE.Vector3(1, 1, 1) }, rays: { value: 0 }, rayCol: { value: new THREE.Vector3(1, 1, 1) }, bloomAmt: { value: 1 }, hudOn: { value: 1 },
        chroma: { value: 0 }, darkness: { value: 0 }, bgLight: { value: new THREE.Vector3(1, 1, 1) },
      },
    });
    this.compScene = new THREE.Scene(); this.compScene.add(new THREE.Mesh(quad, this.compMat));
    this.rtC = new THREE.WebGLRenderTarget(NW, NH, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.blitMat = new THREE.ShaderMaterial({ vertexShader: fullVS, fragmentShader: blitFS, depthTest: false, depthWrite: false, uniforms: { src: { value: this.rtC.texture }, nres: { value: new THREE.Vector2(NW, NH) }, scale: { value: 1 }, offs: { value: new THREE.Vector2() } } });
    this.blitScene = new THREE.Scene(); this.blitScene.add(new THREE.Mesh(quad, this.blitMat));
    this.quad = quad;
    this.texCache = new Map();
    this.lights = [];
    this.camX = 0; this.camY = 0; this.time = 0;
    this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.gl.setSize(w, h, false);
    this.canvas.width = w; this.canvas.height = h;
    const forced = Number(new URLSearchParams(location.search).get('scale')) || 0;
    this.scale = forced || Math.max(1, Math.floor(Math.min(w / NW, h / NH)));
    if (!forced && Math.min(w / NW, h / NH) < 1) this.scale = Math.min(w / NW, h / NH);
    this.offX = Math.floor((w - NW * this.scale) / 2); this.offY = Math.floor((h - NH * this.scale) / 2);
    this.W = w; this.H = h;
  }
  // ---------- textures ----------
  tex(src, key) {
    if (key && this.texCache.has(key)) return this.texCache.get(key);
    const t = new THREE.Texture(src); t.needsUpdate = true;
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.flipY = true;
    if (key) this.texCache.set(key, t);
    return t;
  }
  // ---------- sprites ----------
  // sheet: { tex, fw, fh, cols, ax, ay } ; anchor (ax, ay) in px from the frame's top-left
  sprite(sheet, opt = {}) {
    const u = {
      map: { value: sheet.tex }, uvr: { value: new THREE.Vector4(0, 0, 1, 1) }, flip: { value: 0 }, tint: { value: new THREE.Vector3(1, 1, 1) },
      flash: { value: 0 }, flashCol: { value: new THREE.Vector3(1, 1, 1) }, alpha: { value: opt.alpha ?? 1 }, mode: { value: 0 }, dissolve: { value: 0 }, glowMul: { value: opt.glowMul ?? 1 }, lit: { value: opt.lit ?? 1 },
      rimDir: { value: new THREE.Vector2(0, 1) }, rimCol: { value: new THREE.Vector3(1, 1, 1) }, rimAmt: { value: 0 }, fpx: { value: new THREE.Vector2(1 / sheet.fw, 1 / sheet.fh) },
    };
    const glow = !!opt.glow;
    const mat = new THREE.ShaderMaterial({ vertexShader: spriteVS, fragmentShader: spriteFS, uniforms: u, transparent: glow, depthWrite: !glow, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending });
    if (glow) u.mode.value = 2;
    const m = new THREE.Mesh(this.quad, mat);
    m.frustumCulled = false;
    m.scale.set(sheet.fw / 2, sheet.fh / 2, 1);
    m.userData = { sheet, u, z: opt.z ?? 100 };
    let occ = null;
    if (!glow && opt.occlude !== false) {        // black twin in the emissive scene so glows behind it are hidden
      const u2 = { ...u, mode: { value: 1 } };
      occ = new THREE.Mesh(this.quad, new THREE.ShaderMaterial({ vertexShader: spriteVS, fragmentShader: spriteFS, uniforms: u2 }));
      occ.frustumCulled = false; occ.scale.copy(m.scale);
      (opt.bg ? this.bgE : this.sceneE).add(occ);
    }
    (glow ? (opt.bg ? this.bgE : this.sceneE) : (opt.bg ? this.bgA : this.sceneA)).add(m);
    const s = { m, occ, u, sheet, frame: -1, x: 0, y: 0, flipX: false, z: opt.z ?? 100, vis: true };
    s.setFrame = (i) => {
      if (i === s.frame) return; s.frame = i; const sh = s.sheet; const cols = sh.cols || 1;
      const fx = (sh.ox || 0) + (i % cols) * sh.fw, fy = (sh.oy || 0) + Math.floor(i / cols) * sh.fh; const W = sh.tex.image.width, H = sh.tex.image.height;
      u.uvr.value.set(fx / W, 1 - (fy + sh.fh) / H, sh.fw / W, sh.fh / H);
    };
    s.setSheet = (sh) => { s.sheet = sh; u.map.value = sh.tex; u.fpx.value.set(1 / sh.fw, 1 / sh.fh); m.scale.set(sh.fw / 2, sh.fh / 2, 1); if (occ) occ.scale.copy(m.scale); s.frame = -1; };
    s.place = (x, y, flip) => {     // x,y = world px of the anchor point (y up)
      const sh = s.sheet; s.x = x; s.y = y; s.flipX = !!flip;
      const ax = flip ? sh.fw - sh.ax : sh.ax;
      const cx = Math.round(x - ax) + sh.fw / 2, cy = Math.round(y + sh.ay) - sh.fh / 2;
      m.position.set(cx, cy, s.z); u.flip.value = flip ? 1 : 0;
      if (occ) occ.position.set(cx, cy, s.z);
    };
    s.show = (v) => { s.vis = v; m.visible = v; if (occ) occ.visible = v; };
    s.dispose = () => { m.parent && m.parent.remove(m); mat.dispose(); if (occ) { occ.parent && occ.parent.remove(occ); occ.material.dispose(); } };
    s.setFrame(0);
    return s;
  }
  // ---------- tiles ----------
  tileMesh(tex, quads, z = 0, tint = [1, 1, 1]) {
    // quads: Float32Array of [x, y, w, h, u0, v0, u1, v1] in world px / uv
    const n = quads.length / 8; const pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), idx = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const [x, y, w, h, u0, v0, u1, v1] = quads.subarray(i * 8, i * 8 + 8);
      pos.set([x, y, z, x + w, y, z, x + w, y + h, z, x, y + h, z], i * 12);
      uv.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mk = (mode) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: spriteVS, fragmentShader: tileFS, uniforms: { map: { value: tex }, mode: { value: mode }, tint: { value: new THREE.Vector3(...tint) } } })); m.frustumCulled = false; return m; };
    const a = mk(0), e = mk(1);
    return { a, e, geo: g };
  }
  // ---------- procedural terrain ----------
  terrainMesh(cells, W, H, opt) {
    // R = solid, G = chamfer distance to open air (tiles x 28), so interiors can fade smoothly far from any edge
    const data = new Uint8Array(W * H * 2);
    const fill = () => {
      const dist = new Float32Array(W * H); const INF = 1e6;
      for (let i = 0; i < W * H; i++) dist[i] = cells[i] > 127 ? INF : 0;
      const relax = (x, y, nx, ny, w) => { if (nx < 0 || ny < 0 || nx >= W || ny >= H) return; const v = dist[ny * W + nx] + w; if (v < dist[y * W + x]) dist[y * W + x] = v; };
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { relax(x, y, x - 1, y, 1); relax(x, y, x, y - 1, 1); relax(x, y, x - 1, y - 1, 1.414); relax(x, y, x + 1, y - 1, 1.414); }
      for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { relax(x, y, x + 1, y, 1); relax(x, y, x, y + 1, 1); relax(x, y, x + 1, y + 1, 1.414); relax(x, y, x - 1, y + 1, 1.414); }
      for (let i = 0; i < W * H; i++) { data[i * 2] = cells[i]; data[i * 2 + 1] = Math.min(255, Math.round((dist[i] >= INF ? 9 : dist[i]) * 28)); }
    };
    fill();
    const tex = new THREE.DataTexture(data, W, H, THREE.RGFormat, THREE.UnsignedByteType); tex.unpackAlignment = 1;
    tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true; tex.flipY = false;
    const T = opt.T; const pad = 24 * T;
    const geo = new THREE.PlaneGeometry(W * T + pad * 2, H * T + pad * 2); geo.translate(W * T / 2, H * T / 2, opt.z || 0);
    const v3 = (c) => new THREE.Vector3(c[0] / 255, c[1] / 255, c[2] / 255);
    const mk = (mode) => {
      const u = { grid: { value: tex }, gsize: { value: new THREE.Vector2(W, H) }, T: { value: T }, mode: { value: mode }, seed: { value: opt.seed || 0 },
        rock: { value: v3(opt.rock) }, rim: { value: v3(opt.rim) }, moss: { value: v3(opt.moss) }, mossL: { value: v3(opt.mossL) }, deep: { value: v3(opt.deep) },
        drip: { value: opt.drip ?? 0.42 }, blades: { value: opt.blades ?? 0.3 }, glowCol: { value: v3(opt.glow || [0, 0, 0]) }, gemAmt: { value: opt.gemAmt ?? 0.05 }, kerb: { value: opt.kerb ?? 0 } };
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: terrVS, fragmentShader: terrFS, uniforms: u })); m.frustumCulled = false; return m;
    };
    const a = mk(0), e = mk(1);
    return { a, e, geo, tex, refresh: () => { fill(); tex.needsUpdate = true; }, dispose: () => { geo.dispose(); tex.dispose(); a.material.dispose(); e.material.dispose(); } };
  }
  // ---------- parallax layer ----------
  layer(tex, opt) {
    const u = { map: { value: tex }, lsize: { value: new THREE.Vector2(tex.image.width, tex.image.height) }, off: { value: new THREE.Vector2() }, haze: { value: new THREE.Vector3(...(opt.haze || [0, 0, 0])) }, hazeAmt: { value: opt.hazeAmt || 0 }, scale: { value: opt.scale || 1 }, nres: { value: new THREE.Vector2(NW, NH) }, mode: { value: 0 }, litK: { value: opt.litK ?? 1 }, rimAmt: { value: opt.rimAmt || 0 }, dim: { value: opt.dim ?? 1 }, texAmt: { value: opt.texAmt || 0 }, masonry: { value: opt.masonry || 0 }, warm: { value: opt.warm || 0 }, shade: { value: opt.shade || 0 }, cool: { value: new THREE.Vector3(...(opt.cool || [0, 0, 0])) }, coolAmt: { value: opt.coolAmt || 0 } };
    const mat = new THREE.ShaderMaterial({ vertexShader: layerVS, fragmentShader: layerFS, uniforms: u, depthTest: false, depthWrite: false });
    const m = new THREE.Mesh(this.quad, mat); m.frustumCulled = false; m.renderOrder = opt.order || 0;
    this.bgA.add(m);
    let e = null;
    if (opt.occlude) { const u2 = { ...u, mode: { value: 1 } }; e = new THREE.Mesh(this.quad, new THREE.ShaderMaterial({ vertexShader: layerVS, fragmentShader: layerFS, uniforms: u2, depthTest: false, depthWrite: false })); e.renderOrder = opt.order || 0; e.frustumCulled = false; this.bgE.add(e); }
    return { m, e, u, opt, dispose: () => { this.bgA.remove(m); mat.dispose(); if (e) { this.bgE.remove(e); e.material.dispose(); } } };
  }
  // ---------- pixel particles ----------
  points(max, additive) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), size = new Float32Array(max), al = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(al, 1));
    const mat = new THREE.ShaderMaterial({ vertexShader: pointsVS, fragmentShader: pointsFS, uniforms: { additive: { value: additive ? 1 : 0 }, camOff: { value: new THREE.Vector2() } }, transparent: !!additive, depthWrite: !additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const p = new THREE.Points(g, mat); p.frustumCulled = false;
    (additive ? this.sceneE : this.sceneA).add(p);
    return { p, g, pos, col, size, al, max, n: 0 };
  }
  setLights(list) { this.lights = list; }
  // ---------- frame ----------
  render(look) {
    const gl = this.gl; const cx = Math.round(this.camX), cy = Math.round(this.camY);
    this.cam.left = cx; this.cam.right = cx + NW; this.cam.bottom = cy; this.cam.top = cy + NH; this.cam.updateProjectionMatrix();
    // albedo
    gl.setRenderTarget(this.rtA); gl.setClearColor(look.clear || 0x000000, 1); gl.clear();
    gl.render(this.bgA, this.cam); gl.clearDepth(); gl.render(this.sceneA, this.cam);
    // emissive
    gl.setRenderTarget(this.rtE); gl.setClearColor(0x000000, 1); gl.clear();
    gl.render(this.bgE, this.cam); gl.clearDepth(); gl.render(this.sceneE, this.cam);
    // bloom: two blur chains (half and quarter res)
    const blur = (src, a, b, w, h, th) => {
      this.blurMat.uniforms.res.value.set(w, h);
      this.blurMat.uniforms.src.value = src.texture; this.blurMat.uniforms.dir.value.set(1, 0); this.blurMat.uniforms.thresh.value = th; gl.setRenderTarget(a); gl.render(this.blurScene, this.screenCam);
      this.blurMat.uniforms.src.value = a.texture; this.blurMat.uniforms.dir.value.set(0, 1); this.blurMat.uniforms.thresh.value = 0; gl.setRenderTarget(b); gl.render(this.blurScene, this.screenCam);
    };
    blur(this.rtE, this.rtB1, this.rtB2, NW / 2, NH / 2, 0.05);
    blur(this.rtB2, this.rtB3, this.rtB4, NW / 4, NH / 4, 0.0);
    // lights -> uniforms (screen-culled)
    const U = this.compMat.uniforms; let n = 0;
    for (const L of this.lights) {
      if (n >= MAXL) break;
      if (L.x + L.r < cx || L.x - L.r > cx + NW || L.y + L.r < cy || L.y - L.r > cy + NH) continue;
      const k = L.i ?? 1; this.lpos[n].set(L.x, L.y, L.r, L.core ?? 0.6); this.lcol[n].set(L.c[0] * k, L.c[1] * k, L.c[2] * k); this.lair[n] = L.air || 0; n++;
    }
    U.nl.value = n; U.cam.value.set(cx, cy); U.time.value = this.time;
    U.scale.value = 1; U.offs.value.set(0, 0);
    U.ambient.value.set(...look.ambient); U.fogCol.value.set(...look.fogCol); U.fogAmt.value = look.fog * 0.78; U.sat.value = look.sat; U.split.value.set(...(look.split || [1, 1, 1])); U.splitAmt.value = look.splitAmt || 0;
    U.gr.value.set(...look.gr); U.gg.value.set(...look.gg); U.gb.value.set(...look.gb); U.vign.value = look.vign ?? 0.9;
    U.rays.value = look.rays || 0; U.rayCol.value.set(...(look.rayCol || [1, 1, 1])); U.bloomAmt.value = look.bloom ?? 1;
    U.flashAmt.value = look.flash || 0; U.flashCol.value.set(...(look.flashCol || [1, 1, 1])); U.chroma.value = look.chroma || 0; U.bgLight.value.set(...(look.bgLight || [1, 1, 1]));
    this.hudTex.needsUpdate = true;
    gl.setRenderTarget(this.rtC); gl.render(this.compScene, this.screenCam);
    const B = this.blitMat.uniforms; B.scale.value = this.scale; B.offs.value.set(this.offX, this.H - this.offY - NH * this.scale);
    gl.setRenderTarget(null); gl.setViewport(0, 0, this.W, this.H); gl.setClearColor(0, 1); gl.clear();
    gl.render(this.blitScene, this.screenCam);
  }
}
