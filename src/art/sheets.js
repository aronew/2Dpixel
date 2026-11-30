// Loads PixelLab character folders (served from /sprites/<name>/...) into Img frames.
// Layout: <state>/rotations/<dir>.png and <state>/animations/<anim>/<dir>/frame_NNN.png
import { Img } from './img.js';

const cache = new Map();
export async function loadImg(url) {
  if (cache.has(url)) return cache.get(url);
  const p = (async () => {
    const res = await fetch(url); if (!res.ok || !(res.headers.get('content-type') || '').startsWith('image')) return null;
    const bmp = await createImageBitmap(await res.blob());
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d'); ctx.drawImage(bmp, 0, 0);
    const im = new Img(bmp.width, bmp.height); im.d.set(ctx.getImageData(0, 0, bmp.width, bmp.height).data);
    // harden alpha: pixel art must be binary
    for (let i = 3; i < im.d.length; i += 4) im.d[i] = im.d[i] > 127 ? 255 : 0;
    return im;
  })();
  cache.set(url, p); return p;
}

// Bounding box of opaque pixels; used to find the foot pivot.
export function opaqueBounds(im) {
  let x0 = im.w, y0 = im.h, x1 = -1, y1 = -1;
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.d[(y * im.w + x) * 4 + 3]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}

// Emissive mask from pixels that are much brighter/saturated than their neighbours in a hue range.
export function emissiveFrom(im, test) {
  const e = new Img(im.w, im.h);
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
    const i = (y * im.w + x) * 4; if (!im.d[i + 3]) continue;
    const c = [im.d[i], im.d[i + 1], im.d[i + 2]];
    if (test(c)) e.set(x, y, c, 220);
  }
  return e;
}

const DIRS = ['south', 'east', 'north', 'west', 'south-east', 'north-east'];
/**
 * Load a character: returns { anims: {name: {dir: [frames]}}, ax, ay }
 * spec: { name, state:'Idle', anims: {idle:{folder, n}, walk:{folder, n}}, emissive?: fn }
 */
export async function loadCharacter(spec) {
  const base = `/sprites/${spec.name}/${spec.state || 'Idle'}`;
  const out = { anims: {}, rot: {} };
  const emi = (im) => (spec.emissive ? emissiveFrom(im, spec.emissive) : null);
  for (const d of ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west']) {
    const im = await loadImg(`${base}/rotations/${d}.png`); if (im) out.rot[d] = { img: im, emi: emi(im) };
  }
  for (const [name, a] of Object.entries(spec.anims || {})) {
    out.anims[name] = {};
    for (const d of DIRS) {
      const frames = [];
      for (let i = 0; i < a.n; i++) {
        const im = await loadImg(`${base}/animations/${a.folder}/${d}/frame_${String(i).padStart(3, '0')}.png`);
        if (!im) break; frames.push({ img: im, emi: emi(im) });
      }
      if (frames.length) out.anims[name][d] = frames;
    }
  }
  // pivot: bottom-centre of the south rotation's opaque bounds. Animation frames may sit on a
  // larger, centred canvas (v3 animations), so each frame gets its own offset pivot.
  const s = out.rot.south.img; const b = opaqueBounds(s);
  out.ax = Math.round((b.x0 + b.x1 + 1) / 2); out.ay = b.y1;
  const fix = (f) => { f.ax = out.ax + Math.round((f.img.w - s.w) / 2); f.ay = out.ay + Math.round((f.img.h - s.h) / 2); };
  for (const r of Object.values(out.rot)) fix(r);
  for (const set of Object.values(out.anims)) for (const frames of Object.values(set)) frames.forEach(fix);
  return out;
}

// pick frames for a facing angle (radians, 0 = east, y-down).
// Pure east/west use the 3/4 south-east view, which reads far better than a side profile.
const SECT = ['south-east', 'south-east', 'south', 'south-west', 'south-west', 'north-west', 'north', 'north-east'];
const MIRROR = { 'south-west': 'south-east', 'north-west': 'north-east', west: 'east' };
export function framesFor(ch, anim, angle) {
  const a = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const dir = SECT[Math.round(a / (Math.PI / 4)) % 8];
  const set = ch.anims[anim] || {};
  const tryDir = (d) => {
    if (set[d]) return { frames: set[d], flip: false };
    if (MIRROR[d] && set[MIRROR[d]]) return { frames: set[MIRROR[d]], flip: true };
    return null;
  };
  const fallback = { 'south-east': 'east', 'north-east': 'east', 'south-west': 'west', 'north-west': 'west' };
  return tryDir(dir) || (fallback[dir] && tryDir(fallback[dir])) || tryDir('south') || { frames: [ch.rot[dir] || ch.rot.south], flip: false };
}
