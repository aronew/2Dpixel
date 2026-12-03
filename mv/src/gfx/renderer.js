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
uniform float alpha; uniform float mode; uniform float dissolve; uniform float glowMul;
varying vec2 vUv;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec2 uv = vUv; if (flip > 0.5) uv.x = 1.0 - uv.x;
  vec4 c = texture2D(map, uvr.xy + uv * uvr.zw);
  if (mode > 1.5) {                              // additive glow (emissive scene)
    if (c.a < 0.02) discard;
    gl_FragColor = vec4(c.rgb * c.a * alpha * tint * glowMul, 1.0); return;
  }
  if (c.a < 0.5) discard;
  if (dissolve > 0.0 && h21(floor(gl_FragCoord.xy)) < dissolve) discard;
  if (mode > 0.5) { gl_FragColor = vec4(flashCol * flash * 0.16, 1.0); return; }   // occluder in emissive scene
  vec3 col = mix(c.rgb * tint, flashCol, flash);
  gl_FragColor = vec4(col, 1.0);
}`;

const tileFS = `
uniform sampler2D map; uniform float mode; uniform vec3 tint; varying vec2 vUv;
void main(){ vec4 c = texture2D(map, vUv); if (c.a < 0.5) discard; gl_FragColor = mode > 0.5 ? vec4(0.0,0.0,0.0,1.0) : vec4(c.rgb * tint, 1.0); }`;

// parallax layer: full-screen quad; UV = (screen px + camera offset) / layer size, mirrored in x
const layerVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const layerFS = `
uniform sampler2D map; uniform vec2 lsize; uniform vec2 off; uniform vec3 haze; uniform float hazeAmt; uniform float scale; uniform float mode; uniform float litK;
uniform vec2 nres; varying vec2 vUv;
void main(){
  vec2 sp = floor(vUv * nres);
  vec2 p = (sp + off) / scale;
  float u = p.x / lsize.x; float v = p.y / lsize.y;
  if (v < 0.0 || v > 1.0) discard;
  float k = floor(u); float fu = u - k; if (mod(k, 2.0) > 0.5) fu = 1.0 - fu;
  vec4 c = texture2D(map, vec2(fu, v));
  if (c.a < 0.5) discard;
  if (mode > 0.5) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }
  gl_FragColor = vec4(mix(c.rgb, haze, hazeAmt), litK);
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
uniform vec3 ambient; uniform int nl; uniform vec4 lpos[MAXL]; uniform vec3 lcol[MAXL];
uniform vec3 fogCol; uniform float fogAmt; uniform float vign; uniform float sat; uniform vec3 gr; uniform vec3 gg; uniform vec3 gb;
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
  vec3 acc = vec3(0.0);
  for (int i=0;i<MAXL;i++){
    if (i >= nl) break;
    vec2 d = wp - lpos[i].xy; float r = lpos[i].z;
    float t = clamp(1.0 - length(d) / r, 0.0, 1.0);
    acc += lcol[i] * (t * t * (1.0 + lpos[i].w * t));
  }
  vec3 L = mix(bgLight + acc * 0.25, ambient + acc, litK);
  L = L / (1.0 + max(vec3(0.0), L - 1.15) * 0.7);
  // quantise light into soft bands with an ordered dither (pixel-art lighting)
  float lum = max(max(L.r, L.g), L.b) + 1e-4;
  float q = floor(lum * 14.0 + bayer4(np) * 0.9) / 14.0;
  vec3 col = alb * L * (q / lum);
  // light shafts from above, drifting
  if (rays > 0.0) {
    float x = (wp.x * 0.9 + wp.y * 0.35) * 0.011;
    float band = pow(max(0.0, sin(x + sin(x * 0.37 + time * 0.07) * 1.7)), 6.0) * smoothstep(0.0, 1.0, uv.y);
    band *= 0.6 + 0.4 * vnoise(vec2(x * 3.0, time * 0.2));
    col += rayCol * band * rays * (0.55 + 0.45 * bayer4(np + 7.0));
  }
  // drifting fog banks, lit by the lights
  float f = fbm(wp * 0.0045 + vec2(time * 0.012, time * 0.004));
  float f2 = fbm(wp * 0.013 - vec2(time * 0.025, -time * 0.008));
  float bank = smoothstep(0.42, 0.85, f * 0.72 + f2 * 0.42) * fogAmt * (1.0 - 0.72 * litK);
  bank = floor(bank * 8.0 + bayer4(np + 3.0)) / 8.0;
  col = mix(col, fogCol * (0.5 + ambient * 0.5) + acc * fogCol * 1.4, clamp(bank, 0.0, 0.7));
  // emissive + bloom
  vec3 bl = texture2D(tB1, vUv).rgb * 0.9 + texture2D(tB2, vUv).rgb * 0.8;
  bl = bl / (1.0 + bl * 0.6);
  col += emi + bl * bloomAmt;
  // grade: kit curves + saturation
  col = clamp(col, 0.0, 1.0);
  col = vec3(curve(col.r, gr), curve(col.g, gg), curve(col.b, gb));
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, sat);
  // vignette + darkness
  vec2 c = uv - 0.5; float v = 1.0 - dot(c * vec2(1.0, 1.25), c * vec2(1.0, 1.25)) * vign;
  col *= clamp(v, 0.0, 1.0);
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
    this.lpos = Array.from({ length: MAXL }, () => new THREE.Vector4()); this.lcol = Array.from({ length: MAXL }, () => new THREE.Vector3());
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: fullVS, fragmentShader: compFS, depthTest: false, depthWrite: false,
      uniforms: {
        tAlb: { value: this.rtA.texture }, tEmi: { value: this.rtE.texture }, tB1: { value: this.rtB2.texture }, tB2: { value: this.rtB4.texture }, tHud: { value: this.hudTex },
        nres: { value: new THREE.Vector2(NW, NH) }, scale: { value: 1 }, offs: { value: new THREE.Vector2() }, cam: { value: new THREE.Vector2() }, time: { value: 0 },
        ambient: { value: new THREE.Vector3(0.7, 0.7, 0.75) }, nl: { value: 0 }, lpos: { value: this.lpos }, lcol: { value: this.lcol },
        fogCol: { value: new THREE.Vector3(0.6, 0.6, 0.6) }, fogAmt: { value: 0.3 }, vign: { value: 0.9 }, sat: { value: 0.85 },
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
      flash: { value: 0 }, flashCol: { value: new THREE.Vector3(1, 1, 1) }, alpha: { value: opt.alpha ?? 1 }, mode: { value: 0 }, dissolve: { value: 0 }, glowMul: { value: opt.glowMul ?? 1 },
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
      const fx = (i % cols) * sh.fw, fy = Math.floor(i / cols) * sh.fh; const W = sh.tex.image.width, H = sh.tex.image.height;
      u.uvr.value.set(fx / W, 1 - (fy + sh.fh) / H, sh.fw / W, sh.fh / H);
    };
    s.setSheet = (sh) => { s.sheet = sh; u.map.value = sh.tex; m.scale.set(sh.fw / 2, sh.fh / 2, 1); if (occ) occ.scale.copy(m.scale); s.frame = -1; };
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
  // ---------- parallax layer ----------
  layer(tex, opt) {
    const u = { map: { value: tex }, lsize: { value: new THREE.Vector2(tex.image.width, tex.image.height) }, off: { value: new THREE.Vector2() }, haze: { value: new THREE.Vector3(...(opt.haze || [0, 0, 0])) }, hazeAmt: { value: opt.hazeAmt || 0 }, scale: { value: opt.scale || 1 }, nres: { value: new THREE.Vector2(NW, NH) }, mode: { value: 0 }, litK: { value: opt.litK ?? 1 } };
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
      const k = L.i ?? 1; this.lpos[n].set(L.x, L.y, L.r, L.core ?? 0.6); this.lcol[n].set(L.c[0] * k, L.c[1] * k, L.c[2] * k); n++;
    }
    U.nl.value = n; U.cam.value.set(cx, cy); U.time.value = this.time;
    U.scale.value = 1; U.offs.value.set(0, 0);
    U.ambient.value.set(...look.ambient); U.fogCol.value.set(...look.fogCol); U.fogAmt.value = look.fog; U.sat.value = look.sat;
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
