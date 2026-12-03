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
  selout(c) {   // a coloured outline: each edge pixel takes a deep, cool-shifted shade of the colour it borders instead of flat black
    const k = C(c); const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.a(x, y)) continue; let best = -1, bl = -1;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const X = x + dx, Y = y + dy; if (!this.a(X, Y)) continue; const i = (Y * this.w + X) * 4; const l = this.d[i] + this.d[i + 1] + this.d[i + 2]; if (l > bl) { bl = l; best = i; } }
      if (best >= 0) add.push(x, y, best);
    }
    for (let i = 0; i < add.length; i += 3) { const j = add[i + 2]; const r = this.d[j], g = this.d[j + 1], b = this.d[j + 2];
      this.px(add[i], add[i + 1], [Math.max(k[0], Math.round(r * 0.24)), Math.max(k[1], Math.round(g * 0.2)), Math.max(k[2], Math.round(b * 0.3 + 8)), 255], 0); }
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
  // volumetric form shading. Every pixel gets a height from two distance fields (to the silhouette and
  // to the edge of its own colour region), a normal from that height, and Lambert light from the upper
  // left; the result snaps to a few bands with hue shift (shadows cool, lights warm). Run before outline.
  form({ L = [-0.55, -0.7, 0.75], reachS = 9, reachR = 5, mixR = 0.45, bands = [0.56, 0.72, 0.88, 1.0, 1.16, 1.34], cool = [38, 46, 92], warm = [255, 236, 196], skip = [0, 6], amb = 0.16 } = {}) {
    const { w, h, d } = this; const N = w * h; const INF = 1e6;
    const op = (i) => d[i * 4 + 3] > 0; const same = (i, j) => d[i * 4] === d[j * 4] && d[i * 4 + 1] === d[j * 4 + 1] && d[i * 4 + 2] === d[j * 4 + 2];
    const dist = (region) => {   // two-pass chamfer distance (1, 1.4) from boundary pixels
      const D = new Float32Array(N);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!op(i)) { D[i] = 0; continue; }
        let edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
        if (!edge) for (const j of [i - 1, i + 1, i - w, i + w]) if (!op(j) || (region && !same(i, j))) { edge = true; break; }
        D[i] = edge ? 1 : INF; }
      const rel = (i, j, c) => { if (!op(j) || (region && !same(i, j))) return; if (D[j] + c < D[i]) D[i] = D[j] + c; };
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (D[i] <= 1) continue; rel(i, i - 1, 1); rel(i, i - w, 1); rel(i, i - w - 1, 1.4); rel(i, i - w + 1, 1.4); }
      for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) { const i = y * w + x; if (D[i] <= 1) continue; rel(i, i + 1, 1); rel(i, i + w, 1); rel(i, i + w + 1, 1.4); rel(i, i + w - 1, 1.4); }
      return D;
    };
    const DS = dist(false), DR = dist(true);
    const prof = (v, R) => { const t = Math.min(v, R) / R; return Math.sqrt(1 - (1 - t) * (1 - t)) * R; };
    const H = new Float32Array(N); for (let i = 0; i < N; i++) H[i] = op(i) ? (1 - mixR) * prof(DS[i], reachS) + mixR * prof(DR[i], reachR) : 0;
    const ln = Math.hypot(...L); const lx = L[0] / ln, ly = L[1] / ln, lz = L[2] / ln;
    const src = new Uint8ClampedArray(d); let ymin = h, ymax = 0; for (let i = 0; i < N; i++) if (op(i)) { const y = (i / w) | 0; ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!op(i) || skip.includes(this.tag[i])) continue;
      const hx = (x > 0 && op(i - 1) ? H[i - 1] : 0) - (x < w - 1 && op(i + 1) ? H[i + 1] : 0), hy = (y > 0 && op(i - w) ? H[i - w] : 0) - (y < h - 1 && op(i + w) ? H[i + w] : 0);
      let nx = hx * 0.5, ny = hy * 0.5, nz = 1; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const lam = nx * -lx + ny * -ly + nz * lz;   // gradient points uphill (inward), so the outward normal is its negative
      let m = 0.5 + 0.62 * lam; m *= 1 + amb * (0.5 - (y - ymin) / Math.max(1, ymax - ymin));
      let b = bands[0]; for (const v of bands) if (Math.abs(v - m) < Math.abs(b - m)) b = v;
      const k = i * 4; let r = src[k], g = src[k + 1], bl = src[k + 2];
      if (b < 1) { const t = (1 - b) * 0.55; r = r * b * (1 - t) + cool[0] * b * t; g = g * b * (1 - t) + cool[1] * b * t; bl = bl * b * (1 - t) + cool[2] * b * t; }
      else if (b > 1) { const t = (b - 1) * 0.9; r = r * b + (warm[0] - r * b) * t * 0.35; g = g * b + (warm[1] - g * b) * t * 0.35; bl = bl * b + (warm[2] - bl * b) * t * 0.35; }
      d[k] = r; d[k + 1] = g; d[k + 2] = bl;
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
  shade(...a) { this.inner.shade(...a); } outline(...a) { this.inner.outline(...a); }
  blit(src, ox, oy, flip) { this.inner.blit(src.inner || src, Math.round(ox * this.k), Math.round(oy * this.k), flip); }
}
