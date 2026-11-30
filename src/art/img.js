// Tiny RGBA pixel buffer used to author art procedurally before uploading as textures.
export class Img {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  set(x, y, c, a = 255) {
    x |= 0; y |= 0; if (!this.inb(x, y)) return;
    const i = (y * this.w + x) * 4; const d = this.d;
    if (a >= 255) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; return; }
    const t = a / 255, sa = d[i + 3] / 255, oa = t + sa * (1 - t);
    if (oa <= 0) return;
    for (let k = 0; k < 3; k++) d[i + k] = (c[k] * t + d[i + k] * sa * (1 - t)) / oa;
    d[i + 3] = oa * 255;
  }
  get(x, y) { if (!this.inb(x, y)) return null; const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]]; }
  alpha(x, y) { return this.inb(x, y) ? this.d[(y * this.w + x) * 4 + 3] : 0; }
  mul(x, y, f) {
    if (!this.inb(x, y)) return; const i = (y * this.w + x) * 4;
    this.d[i] *= f[0]; this.d[i + 1] *= f[1]; this.d[i + 2] *= f[2];
  }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  blit(src, dx, dy, flip = false) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const sx = flip ? src.w - 1 - x : x; const i = (y * src.w + sx) * 4;
      const a = src.d[i + 3]; if (!a) continue;
      this.set(dx + x, dy + y, [src.d[i], src.d[i + 1], src.d[i + 2]], a);
    }
  }
  // dark outline around opaque pixels (outside only)
  outline(c, diag = false) {
    const add = [];
    for (let y = -1; y <= this.h; y++) for (let x = -1; x <= this.w; x++) {
      if (this.alpha(x, y) > 0) continue;
      const n = this.alpha(x - 1, y) || this.alpha(x + 1, y) || this.alpha(x, y - 1) || this.alpha(x, y + 1) ||
        (diag && (this.alpha(x - 1, y - 1) || this.alpha(x + 1, y + 1) || this.alpha(x - 1, y + 1) || this.alpha(x + 1, y - 1)));
      if (n) add.push([x, y]);
    }
    for (const [x, y] of add) this.set(x, y, c);
  }
  pad(p) { const o = new Img(this.w + p * 2, this.h + p * 2); o.blit(this, p, p); return o; }
  toCanvas() {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
    c.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0); return c;
  }
}

// Parse a hand-authored grid ("." = transparent) with a palette map of key -> rgb.
export function fromGrid(rows, pal) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const im = new Img(w, h);
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const k = r[x]; if (k !== '.' && k !== ' ' && pal[k]) im.set(x, y, pal[k]); } });
  return im;
}
