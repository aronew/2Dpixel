// Tiny pixel rasteriser for procedural sprites: hard-edged shapes on an RGBA buffer, then outline,
// rim light and shading passes, so code-drawn placeholders still read as pixel art.
import { hex } from '../core/util.js';

const C = (c) => (typeof c === 'string' ? [...hex(c), 255] : c.length === 3 ? [...c, 255] : c);

export class Raster {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); this.tag = new Uint8Array(w * h); }
  px(x, y, c, tag = 1) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const k = C(c); const i = (y * this.w + x) * 4; this.d[i] = k[0]; this.d[i + 1] = k[1]; this.d[i + 2] = k[2]; this.d[i + 3] = k[3]; this.tag[y * this.w + x] = tag;
  }
  get(x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null; const i = (y * this.w + x) * 4; return this.d[i + 3] ? [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]] : null; }
  a(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[(y * this.w + x) * 4 + 3] > 0; }
  rect(x, y, w, h, c, tag) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c, tag); }
  ellipse(cx, cy, rx, ry, c, tag) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) this.px(x, y, c, tag);
    }
  }
  poly(pts, c, tag) {
    let y0 = Infinity, y1 = -Infinity; for (const [, y] of pts) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const xs = []; const yy = y + 0.5;
      for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) xs.push(ax + (yy - ay) / (by - ay) * (bx - ax)); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.px(x, y, c, tag);
    }
  }
  line(x0, y0, x1, y1, c, w = 1, tag) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (w <= 1) this.px(Math.round(x), Math.round(y), c, tag); else this.ellipse(x, y, w / 2, w / 2, c, tag); }
  }
  // thick tapered stroke along a polyline (cloth, tails, scarves)
  stroke(pts, w0, w1, c, tag) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
      for (let k = 0; k <= n; k++) { const t = (i + k / n) / (pts.length - 1); const r = (w0 + (w1 - w0) * t) / 2; this.ellipse(ax + (bx - ax) * k / n, ay + (by - ay) * k / n, Math.max(0.5, r), Math.max(0.5, r), c, tag); }
    }
  }
  // 1px outline around everything drawn so far
  outline(c, diag = false) {
    const k = C(c); const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.a(x, y)) continue;
      if (this.a(x - 1, y) || this.a(x + 1, y) || this.a(x, y - 1) || this.a(x, y + 1) || (diag && (this.a(x - 1, y - 1) || this.a(x + 1, y + 1) || this.a(x + 1, y - 1) || this.a(x - 1, y + 1)))) add.push(x, y);
    }
    for (let i = 0; i < add.length; i += 2) this.px(add[i], add[i + 1], k, 0);
  }
  // light from the upper left: lighten pixels whose upper/left neighbour is empty, darken lower/right edges
  shade(lightK = 1.25, darkK = 0.72, tagFilter = null) {
    const src = new Uint8ClampedArray(this.d);
    const A = (x, y) => x >= 0 && y >= 0 && x < this.w && y < this.h && src[(y * this.w + x) * 4 + 3] > 0;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = (y * this.w + x) * 4; if (!src[i + 3]) continue; const t = this.tag[y * this.w + x]; if (tagFilter && !tagFilter(t)) continue; if (t === 0) continue;
      let k = 1;
      if (!A(x, y - 1) || !A(x - 1, y)) k = lightK; else if (!A(x, y + 1) || !A(x + 1, y)) k = darkK;
      if (k !== 1) { this.d[i] = src[i] * k; this.d[i + 1] = src[i + 1] * k; this.d[i + 2] = src[i + 2] * k; }
    }
  }
  blit(src, ox, oy, flip = false) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const i = (y * src.w + x) * 4; if (!src.d[i + 3]) continue; this.px(ox + (flip ? src.w - 1 - x : x), oy + y, [src.d[i], src.d[i + 1], src.d[i + 2], src.d[i + 3]], src.tag[y * src.w + x]); }
  }
  canvas() { const c = document.createElement('canvas'); c.width = this.w; c.height = this.h; c.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0); return c; }
}

// pack frames (Rasters of equal size) into a sheet canvas
export function sheetOf(frames, cols = 8) {
  const fw = frames[0].w, fh = frames[0].h; const rows = Math.ceil(frames.length / cols);
  const c = document.createElement('canvas'); c.width = fw * Math.min(cols, frames.length); c.height = fh * rows;
  const g = c.getContext('2d');
  frames.forEach((f, i) => g.putImageData(new ImageData(f.d, fw, fh), (i % cols) * fw, Math.floor(i / cols) * fh));
  return { canvas: c, fw, fh, cols: Math.min(cols, frames.length), n: frames.length };
}

// Scaled drawing: art functions draw in their own small coordinates; SRaster renders every primitive at
// k times the size into a native-density raster (`inner`), so bigger sprites keep 1px outlines and fine edges.
export class SRaster {
  constructor(w, h, k) { this.k = k; this.w = w; this.h = h; this.inner = new Raster(Math.round(w * k), Math.round(h * k)); }
  px(x, y, c, tag) { const k = this.k; this.inner.rect(Math.round(x * k), Math.round(y * k), Math.max(1, Math.round(k)), Math.max(1, Math.round(k)), c, tag); }
  rect(x, y, w, h, c, tag) { const k = this.k; this.inner.rect(Math.round(x * k), Math.round(y * k), Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), c, tag); }
  ellipse(cx, cy, rx, ry, c, tag) { const k = this.k; this.inner.ellipse(cx * k, cy * k, rx * k, ry * k, c, tag); }
  poly(pts, c, tag) { const k = this.k; this.inner.poly(pts.map(([x, y]) => [x * k, y * k]), c, tag); }
  line(x0, y0, x1, y1, c, w = 1, tag) { const k = this.k; this.inner.line(x0 * k, y0 * k, x1 * k, y1 * k, c, w * k > 1.6 ? w * k : 1, tag); }
  stroke(pts, w0, w1, c, tag) { const k = this.k; this.inner.stroke(pts.map(([x, y]) => [x * k, y * k]), w0 * k, w1 * k, c, tag); }
  a(x, y) { return this.inner.a(Math.round(x * this.k), Math.round(y * this.k)); }
  get(x, y) { return this.inner.get(Math.round(x * this.k), Math.round(y * this.k)); }
  blit(src, ox, oy, flip) { this.inner.blit(src.inner || src, Math.round(ox * this.k), Math.round(oy * this.k), flip); }
}
