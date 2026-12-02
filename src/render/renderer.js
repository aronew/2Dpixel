// Pixel-perfect 2D renderer on Three.js.
// Pass 0 renders albedo, pass 1 renders emissive (with depth occlusion) into native-res
// targets. A composite pass applies banded, Bayer-dithered point lighting, bloom from the
// emissive buffer, fog, grading and vignette, then upscales with integer nearest scaling.
import * as THREE from 'three';
import { Img as Img2 } from '../art/img.js';

const MAX_LIGHTS = 48;

const spriteVS = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

const spriteFS = /* glsl */`
uniform sampler2D map; uniform sampler2D emap; uniform float hasE; uniform float uPass; uniform float kind;
uniform float flash; uniform float alpha; uniform vec3 tint; uniform vec2 texel; uniform float rim; uniform vec3 rimCol; uniform float ctr;
uniform float outl; uniform float rimE; uniform float lift; uniform float selfE;
varying vec2 vUv;
// silhouette edge weight: the lit upper-left edge gets the full rim, the rest of the outline gets
// the outl weight (1px, sampled on the native texel grid so it stays pixel art)
float edgeW(){
  if (rim <= 0.0) return 0.0;
  float n = texture2D(map, vUv + vec2(-texel.x, texel.y)).a * texture2D(map, vUv + vec2(0.0, texel.y)).a;
  if (n < 0.5) return rim;
  if (outl > 0.0) {
    float s = texture2D(map, vUv + vec2(texel.x, 0.0)).a * texture2D(map, vUv - vec2(texel.x, 0.0)).a * texture2D(map, vUv - vec2(0.0, texel.y)).a;
    if (s < 0.5) return outl;
  }
  return 0.0;
}
void main(){
  vec4 c = texture2D(map, vUv);
  if (kind < 0.5) {               // solid
    if (c.a < 0.5) discard;
    if (uPass < 0.5) {
      vec3 col = c.rgb;
      if (ctr < 0.999) { float l = dot(col, vec3(0.3, 0.59, 0.11)); col = mix(vec3(l), col, 0.9) ; col = mix(vec3(0.21, 0.21, 0.27), col, ctr); }
      if (lift > 0.0) col = col * (1.0 + lift) + vec3(0.05, 0.045, 0.07) * lift;
      float eg = edgeW(); if (eg > 0.0) col = mix(col, rimCol, eg);
      gl_FragColor = vec4(min(col * tint + vec3(0.55, 0.5, 0.5) * flash * flash, vec3(1.0)), 1.0);
    }
    else { vec4 e = hasE > 0.5 ? texture2D(emap, vUv) : vec4(0.0); gl_FragColor = vec4(e.rgb * e.a + vec3(0.12, 0.1, 0.1) * flash + rimCol * edgeW() * rimE + c.rgb * selfE, 1.0); }
  } else if (kind < 1.5) {        // glow (emissive only, additive)
    if (uPass < 0.5 || c.a < 0.02) discard;
    gl_FragColor = vec4(c.rgb * c.a * alpha * tint, 1.0);
  } else {                        // shadow / translucent albedo overlay
    if (uPass > 0.5 || c.a < 0.02) discard;
    gl_FragColor = vec4(c.rgb * tint, c.a * alpha);
  }
}`;

const fullVS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const blurFS = /* glsl */`
uniform sampler2D src; uniform vec2 dir; uniform vec2 res; varying vec2 vUv;
void main(){
  vec3 s = vec3(0.0); float w[5]; w[0]=0.227; w[1]=0.194; w[2]=0.121; w[3]=0.054; w[4]=0.016;
  s += texture2D(src, vUv).rgb * w[0];
  for (int i=1;i<5;i++){ vec2 o = dir * float(i) / res; s += (texture2D(src, vUv+o).rgb + texture2D(src, vUv-o).rgb) * w[i]; }
  gl_FragColor = vec4(s, 1.0);
}`;

const compFS = /* glsl */`
#define MAXL ${MAX_LIGHTS}
uniform sampler2D tAlb; uniform sampler2D tEmi; uniform sampler2D tBloom; uniform sampler2D tBloom2;
uniform vec2 nres; uniform float scale; uniform vec2 cam; uniform float time;
uniform vec3 ambient; uniform int nl;
uniform vec4 lpos[MAXL];  // x,y,radius,height
uniform vec3 lcol[MAXL];
uniform float steps; uniform float fogAmt; uniform vec3 fogCol; uniform float vign; uniform float shake;
uniform float flashAmt; uniform vec3 flashCol;
varying vec2 vUv;

float bayer4(vec2 p){
  int x = int(mod(p.x,4.0)); int y = int(mod(p.y,4.0)); int i = y*4+x;
  float m[16]; m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
  for (int k=0;k<16;k++){ if (k==i) return (m[k]+0.5)/16.0; } return 0.5;
}
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<4;i++){ v+=vnoise(p)*a; p*=2.03; a*=0.5;} return v; }

void main(){
  vec2 np = floor(gl_FragCoord.xy / scale);            // native pixel
  vec2 uv = (np + 0.5) / nres;
  vec3 alb = texture2D(tAlb, uv).rgb;
  vec3 emi = texture2D(tEmi, uv).rgb;
  vec2 wp = vec2(cam.x + np.x + 0.5, cam.y + (nres.y - 1.0 - np.y) + 0.5);  // world, y-down

  vec3 acc = vec3(0.0);
  for (int i=0;i<MAXL;i++){
    if (i >= nl) break;
    vec2 d = (wp - lpos[i].xy) * vec2(1.0, 1.25);
    float t = clamp(1.0 - length(d) / lpos[i].z, 0.0, 1.0);
    acc += lcol[i] * t * t;
  }
  vec3 L = ambient + acc;
  L = L / (1.0 + max(vec3(0.0), L - 1.2) * 0.6);  // soft-clip stacked lights so hits never blow out
  // banded light with ordered dither between bands
  float lum = max(max(L.r, L.g), L.b) + 1e-4;
  float q = floor(lum * steps + 0.25 + bayer4(np) * 0.5) / steps;
  vec3 Lq = L * (q / lum);
  vec3 col = alb * Lq;

  // volumetric fog: two layers of drifting banks (large rolling + fine wisps), dithered into
  // pixel bands, and lit by the scene lights so lamps glow through the mist
  float f = fbm(wp * 0.0075 + vec2(time * 0.018, time * 0.006));
  float f2 = fbm(wp * 0.022 - vec2(time * 0.03, -time * 0.01));
  float bank = smoothstep(0.38, 0.78, f * 0.75 + f2 * 0.4);
  float fog = bank * fogAmt;
  fog = floor(fog * 7.0 + bayer4(np + 3.0)) / 7.0;
  vec3 fogLit = fogCol * (0.55 + 0.25 * ambient) + acc * 0.55 * fogCol * 2.2;
  col = mix(col, fogLit, clamp(fog, 0.0, 0.85));

  // bloom (emissive)
  vec3 bl = texture2D(tBloom, vUv).rgb * 0.75 + texture2D(tBloom2, vUv).rgb * 0.6;
  bl = bl / (1.0 + bl * 0.8);
  col += emi * 1.0 + bl;

  // grading: lift blacks toward violet, gentle filmic shoulder, saturation trim
  col = col + vec3(0.016, 0.010, 0.026) * (1.0 - smoothstep(0.0, 0.25, col));
  col = col / (1.0 + col * 0.18) * 1.12;
  float g = dot(col, vec3(0.299,0.587,0.114));
  col = mix(vec3(g), col, 0.92);
  col += flashCol * flashAmt;

  // vignette (quantised so it stays pixel-art)
  vec2 vv = (np / nres - 0.5) * vec2(1.0, 1.15);
  float vg = 1.0 - smoothstep(0.38, 0.85, length(vv)) * vign;
  vg = floor(vg * 10.0 + bayer4(np + 2.0) * 0.999) / 10.0;
  col *= vg;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export class PixelRenderer {
  constructor(canvas, nw = 640, nh = 360, scale = 3) {
    this.nw = nw; this.nh = nh; this.scale = scale;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
    this.gl.setPixelRatio(1);
    this.gl.setSize(nw * scale, nh * scale, false);
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; // we work directly in display values
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, nw, 0, -nh, 0.1, 2000);
    this.camera.position.z = 1000;
    const rt = (w, h, filter) => new THREE.WebGLRenderTarget(w, h, { minFilter: filter, magFilter: filter, depthBuffer: true });
    this.rtAlb = rt(nw, nh, THREE.NearestFilter);
    this.rtEmi = rt(nw, nh, THREE.NearestFilter);
    this.rtB1 = rt(nw / 2, nh / 2, THREE.LinearFilter); this.rtB2 = rt(nw / 2, nh / 2, THREE.LinearFilter);
    this.rtC1 = rt(nw / 8, nh / 8, THREE.LinearFilter); this.rtC2 = rt(nw / 8, nh / 8, THREE.LinearFilter);
    this.rtComp = rt(nw, nh, THREE.NearestFilter);
    this.uPass = { value: 0 };
    this.lights = [];
    this.ambient = new THREE.Color(0.42, 0.45, 0.62);
    this.fullScene = new THREE.Scene(); this.fullCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fullScene.add(this.quad);
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: fullVS, fragmentShader: blurFS, uniforms: { src: { value: null }, dir: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2() } } });
    this.copyMat = new THREE.ShaderMaterial({ vertexShader: fullVS, fragmentShader: 'uniform sampler2D src; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(src, vUv).rgb, 1.0); }', uniforms: { src: { value: null } } });
    const lpos = []; const lcol = [];
    for (let i = 0; i < MAX_LIGHTS; i++) { lpos.push(new THREE.Vector4()); lcol.push(new THREE.Vector3()); }
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: fullVS, fragmentShader: compFS,
      uniforms: {
        tAlb: { value: this.rtAlb.texture }, tEmi: { value: this.rtEmi.texture }, tBloom: { value: this.rtB1.texture }, tBloom2: { value: this.rtC1.texture },
        nres: { value: new THREE.Vector2(nw, nh) }, scale: { value: 1 }, cam: { value: new THREE.Vector2() }, time: { value: 0 },
        ambient: { value: this.ambient }, nl: { value: 0 }, lpos: { value: lpos }, lcol: { value: lcol },
        steps: { value: 14 }, fogAmt: { value: 0.16 }, fogCol: { value: new THREE.Color(0.20, 0.25, 0.30) }, vign: { value: 0.45 }, shake: { value: 0 },
        flashAmt: { value: 0 }, flashCol: { value: new THREE.Color(1, 1, 1) },
      },
    });
    this.texCache = new Map();
  }

  texture(img) {
    if (!img) return null;
    if (this.texCache.has(img)) return this.texCache.get(img);
    const t = new THREE.DataTexture(img.d, img.w, img.h, THREE.RGBAFormat);
    t.flipY = true; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    // DataTexture flipY isn't honoured by WebGL for typed arrays in all paths; flip manually.
    const flipped = new Uint8ClampedArray(img.d.length); const row = img.w * 4;
    for (let y = 0; y < img.h; y++) flipped.set(img.d.subarray((img.h - 1 - y) * row, (img.h - y) * row), y * row);
    t.image.data = flipped; t.flipY = false; t.needsUpdate = true;
    this.texCache.set(img, t);
    return t;
  }

  // kind: 0 solid, 1 glow, 2 shadow/overlay
  sprite(img, { emi = null, kind = 0, x = 0, y = 0, ax = 0, ay = 0, sortY = null, flip = false, rot = 0, alpha = 1, layer = 0, rim = 0, rimCol = [0.75, 0.85, 1.0], ctr = 1, outl = 0, rimE = 0, lift = 0, selfE = 0 } = {}) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: spriteVS, fragmentShader: spriteFS,
      uniforms: { map: { value: this.texture(img) }, emap: { value: this.texture(emi) }, hasE: { value: emi ? 1 : 0 }, uPass: this.uPass, kind: { value: kind }, flash: { value: 0 }, alpha: { value: alpha }, tint: { value: new THREE.Color(1, 1, 1) }, texel: { value: new THREE.Vector2(1 / img.w, 1 / img.h) }, rim: { value: rim }, rimCol: { value: new THREE.Color(...rimCol) }, ctr: { value: ctr }, outl: { value: outl }, rimE: { value: rimE }, lift: { value: lift }, selfE: { value: selfE } },
      transparent: kind !== 0, depthWrite: kind === 0, depthTest: true,
      blending: kind === 1 ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const geo = new THREE.PlaneGeometry(img.w, img.h);
    geo.translate(img.w / 2 - ax, -img.h / 2 + ay, 0); // pivot at (ax, ay)
    const m = new THREE.Mesh(geo, mat);
    m.userData = { img, sortY, layer, kind };
    this.place(m, x, y, sortY, flip, rot);
    this.scene.add(m);
    return m;
  }

  setImage(m, img, emi = null) {
    const u = m.material.uniforms; u.map.value = this.texture(img);
    u.emap.value = this.texture(emi); u.hasE.value = emi ? 1 : 0; u.texel.value.set(1 / img.w, 1 / img.h);
  }

  // A screen-sized layer whose pixels are rewritten every frame (particles).
  dynamicLayer(w, h, kind) {
    const tex = new THREE.DataTexture(new Uint8ClampedArray(w * h * 4), w, h, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    const blank = { w, h, d: new Uint8ClampedArray(4) };
    this.texCache.set(blank, tex);
    const m = this.sprite(blank, { kind, x: 0, y: 0, ax: 0, ay: 0, sortY: 99999 });
    m.geometry.dispose(); const g = new THREE.PlaneGeometry(w, h); g.translate(w / 2, -h / 2, 0); m.geometry = g;
    m.renderOrder = 10; m.material.depthTest = false;
    const R = this, data = tex.image.data, row = w * 4;
    return { img: new Img2(w, h), mesh: m, upload(cx, cy) {
      const d = this.img.d;
      for (let y = 0; y < h; y++) data.set(d.subarray((h - 1 - y) * row, (h - y) * row), y * row);
      tex.needsUpdate = true; R.place(m, cx, cy, 99999); m.position.z = 900;
    } };
  }

  // re-pivot a sprite when its frame canvas size/pivot changes
  setPivot(m, f) {
    const key = f.img.w + 'x' + f.img.h + ':' + f.ax + ',' + f.ay;
    if (m.userData.pivotKey === key) return;
    m.userData.pivotKey = key;
    m.geometry.dispose();
    const g = new THREE.PlaneGeometry(f.img.w, f.img.h); g.translate(f.img.w / 2 - f.ax, -f.img.h / 2 + f.ay, 0);
    m.geometry = g;
  }

  place(m, x, y, sortY = null, flip = false, rot = 0) {
    m.position.set(Math.round(x), -Math.round(y), 0);
    const sy = sortY == null ? y : sortY;
    const base = m.userData.layer === -1 ? -500 : m.userData.kind === 2 ? -400 : 0;
    m.position.z = base + sy * 0.01 + (m.userData.kind === 1 ? 0.005 : 0);
    m.scale.x = flip ? -1 : 1;
    m.rotation.z = -rot;
  }

  render(camX, camY, time) {
    const gl = this.gl;
    camX = Math.round(camX); camY = Math.round(camY);
    this.camera.position.x = camX; this.camera.position.y = -camY; this.camera.updateMatrixWorld();
    gl.setClearColor(0x0b080d, 1);
    this.uPass.value = 0; gl.setRenderTarget(this.rtAlb); gl.clear(); gl.render(this.scene, this.camera);
    gl.setClearColor(0x000000, 1);
    this.uPass.value = 1; gl.setRenderTarget(this.rtEmi); gl.clear(); gl.render(this.scene, this.camera);
    // bloom chain
    const blur = (src, dst, dx, dy, w, h) => { this.quad.material = this.blurMat; const u = this.blurMat.uniforms; u.src.value = src.texture; u.dir.value.set(dx, dy); u.res.value.set(w, h); gl.setRenderTarget(dst); gl.render(this.fullScene, this.fullCam); };
    this.quad.material = this.copyMat; this.copyMat.uniforms.src.value = this.rtEmi.texture; gl.setRenderTarget(this.rtB1); gl.render(this.fullScene, this.fullCam);
    blur(this.rtB1, this.rtB2, 1, 0, this.nw / 2, this.nh / 2); blur(this.rtB2, this.rtB1, 0, 1, this.nw / 2, this.nh / 2);
    this.quad.material = this.copyMat; this.copyMat.uniforms.src.value = this.rtB1.texture; gl.setRenderTarget(this.rtC1); gl.render(this.fullScene, this.fullCam);
    blur(this.rtC1, this.rtC2, 1, 0, this.nw / 8, this.nh / 8); blur(this.rtC2, this.rtC1, 0, 1, this.nw / 8, this.nh / 8);
    blur(this.rtC1, this.rtC2, 2, 0, this.nw / 8, this.nh / 8); blur(this.rtC2, this.rtC1, 0, 2, this.nw / 8, this.nh / 8);
    // composite
    const u = this.compMat.uniforms;
    u.cam.value.set(camX, camY); u.time.value = time;
    // cull lights to those that can touch the view, strongest/nearest first
    const vx0 = camX, vy0 = camY, vx1 = camX + this.nw, vy1 = camY + this.nh;
    const vis = this.lights.filter((L) => L.x + L.r > vx0 && L.x - L.r < vx1 && L.y + L.r > vy0 && L.y - L.r < vy1 && L.i > 0.01);
    if (vis.length > MAX_LIGHTS) { const mx = camX + this.nw / 2, my = camY + this.nh / 2; vis.sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my)); }
    const n = Math.min(vis.length, MAX_LIGHTS); u.nl.value = n;
    for (let i = 0; i < n; i++) { const L = vis[i]; u.lpos.value[i].set(L.x, L.y, L.r, 0); u.lcol.value[i].set(L.c[0] * L.i, L.c[1] * L.i, L.c[2] * L.i); }
    this.quad.material = this.compMat; gl.setRenderTarget(this.rtComp); gl.render(this.fullScene, this.fullCam);
    // integer nearest upscale to the canvas
    this.quad.material = this.copyMat; this.copyMat.uniforms.src.value = this.rtComp.texture; gl.setRenderTarget(null); gl.render(this.fullScene, this.fullCam);
  }
}
