#!/usr/bin/env python3
"""Turn the six biome kits (mv/assets-src/biome-kits/*.zip) into game-ready art in mv/public/kit/<biome>/.

The kits are painted at a large scale. The game renders at a native 960x540 (30x17 tiles of 32px, the
room kit's one-screen size), so:
  - terrain.png (4x4 corner tiles of 256px) is box-filtered by 8 to a 128x128 atlas of 32px tiles;
  - the parallax layers are already about one screen wide (941px), so they keep their size but are
    colour-reduced so they read as pixel art and stay small;
  - the four platform paintings are box-filtered by 4 for floating-island art;
  - free-floating props (chandeliers, lanterns, chains, little ruins) are cut out of foreground.png as
    connected components that do not touch the frame, at native scale.
Alpha is hardened to binary everywhere: pixel art stays pixel art.
Usage: python3 -I mv/tools/prep_assets.py
"""
import io, json, os, sys, zipfile
from collections import deque
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets-src', 'biome-kits')
OUT = os.path.join(ROOT, 'public', 'kit')
BIOMES = ['mossbound-ruins', 'fungal-grotto', 'drowned-cistern', 'frozen-archive', 'violet-catacombs', 'amber-foundry']


def harden(im, thr=128):
    a = np.array(im.convert('RGBA'))
    m = a[..., 3] >= thr
    a[..., 3] = np.where(m, 255, 0)
    a[~m, :3] = 0
    return Image.fromarray(a, 'RGBA')


def box_down(im, f):
    """Area-average downscale by an integer factor, with premultiplied alpha so edges do not darken."""
    a = np.array(im.convert('RGBA')).astype(np.float64)
    h, w = a.shape[:2]
    h2, w2 = h // f, w // f
    a = a[:h2 * f, :w2 * f]
    al = a[..., 3:4] / 255.0
    pm = a[..., :3] * al
    pm = pm.reshape(h2, f, w2, f, 3).mean(axis=(1, 3))
    al = al.reshape(h2, f, w2, f, 1).mean(axis=(1, 3))
    rgb = np.where(al > 1e-6, pm / np.maximum(al, 1e-6), 0)
    out = np.concatenate([rgb, al * 255], axis=-1).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def reduce_colors(im, n):
    """Palette-reduce an RGBA image (binary alpha) to n colours without dithering."""
    im = harden(im)
    a = np.array(im)
    rgb = Image.fromarray(a[..., :3], 'RGB').quantize(colors=n, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    out = np.array(rgb)
    out = np.concatenate([out, a[..., 3:4]], axis=-1)
    return Image.fromarray(out, 'RGBA')


def components(alpha):
    """4-connected components of a boolean mask; returns list of (y0,x0,y1,x1,count,touches_border)."""
    h, w = alpha.shape
    lab = np.zeros((h, w), np.int32)
    comps = []
    cur = 0
    ys, xs = np.nonzero(alpha)
    for sy, sx in zip(ys, xs):
        if lab[sy, sx]:
            continue
        cur += 1
        q = deque([(sy, sx)])
        lab[sy, sx] = cur
        y0 = y1 = sy; x0 = x1 = sx; n = 0; edge = False
        while q:
            y, x = q.popleft(); n += 1
            if y < y0: y0 = y
            if y > y1: y1 = y
            if x < x0: x0 = x
            if x > x1: x1 = x
            if y == 0 or x == 0 or y == h - 1 or x == w - 1: edge = True
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and alpha[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = cur; q.append((ny, nx))
        comps.append((cur, y0, x0, y1, x1, n, edge))
    return lab, comps


def main():
    os.makedirs(OUT, exist_ok=True)
    index = {}
    for b in BIOMES:
        z = zipfile.ZipFile(os.path.join(SRC, b + '-kit.zip'))
        rd = lambda p: Image.open(io.BytesIO(z.read(b + '/' + p)))
        od = os.path.join(OUT, b); os.makedirs(od, exist_ok=True)
        meta = {'name': json.loads(z.read(b + '/tileset.json'))['name']}
        # --- terrain atlas: 1024 -> 128 (32px tiles) ---
        ts = json.loads(z.read(b + '/tileset.json'))
        atlas = harden(box_down(rd('terrain.png'), 8), 110)
        atlas.save(os.path.join(od, 'tiles.png'), optimize=True)
        meta['tiles'] = [{'id': t['id'], 'x': t['x'] // 8, 'y': t['y'] // 8, 'c': [t['corners'][k] for k in ('topLeft', 'topRight', 'bottomLeft', 'bottomRight')]} for t in ts['tiles']]
        # rock colour: median of the full-solid tile; rim colour: brightest band near the surface edge
        full = np.array(atlas)[32:64, 64:96, :3].reshape(-1, 3)
        meta['rock'] = '#%02x%02x%02x' % tuple(int(v) for v in np.median(full, axis=0))
        top = np.array(atlas)[0:32, 96:128]  # tile 3 = 0011: floor surface
        lit = top[top[..., 3] > 0][:, :3]
        lum = lit.mean(axis=1)
        meta['rim'] = '#%02x%02x%02x' % tuple(int(v) for v in lit[lum >= np.percentile(lum, 92)].mean(axis=0))
        # --- parallax layers ---
        base = rd('layers/background-base.png').convert('RGB')
        bnp = np.array(base)
        meta['sky'] = ['#%02x%02x%02x' % tuple(int(v) for v in bnp[y].mean(axis=0)) for y in (0, base.height // 2, base.height - 1)]
        base.resize((base.width // 4, base.height // 4), Image.BOX).save(os.path.join(od, 'base.png'), optimize=True)
        for name, n in (('far', 24), ('mid', 32), ('near', 40)):
            reduce_colors(rd('layers/background-%s.png' % name), n).save(os.path.join(od, name + '.png'), optimize=True)
        layers = json.loads(z.read(b + '/layers/layers.json'))
        meta['layers'] = {l['file'].split('-')[-1].split('.')[0]: l['suggestedParallaxFactor'] for l in layers['layers']}
        # --- floating platforms, box /4 ---
        plats = json.loads(z.read(b + '/platforms/platforms.json'))
        meta['plats'] = []
        for i, p in enumerate(plats):
            im = harden(box_down(rd(p['file']), 4), 120)
            im = reduce_colors(im, 40)
            im.save(os.path.join(od, 'plat%d.png' % i), optimize=True)
            g = p['topSurfaceGuide']
            meta['plats'].append({'w': im.width, 'h': im.height, 'left': g['left'] // 4, 'right': g['right'] // 4, 'top': g['y'] // 4})
        # --- props cut from the foreground: free-floating components of a useful size ---
        fg = harden(rd('layers/foreground.png'))
        fa = np.array(fg)
        lab, comps = components(fa[..., 3] > 0)
        props = []
        for (cid, y0, x0, y1, x1, n, edge) in comps:
            w, h = x1 - x0 + 1, y1 - y0 + 1
            if edge or n < 60 or w > 260 or h > 340 or w < 6:
                continue
            crop = fa[y0:y1 + 1, x0:x1 + 1].copy()
            crop[lab[y0:y1 + 1, x0:x1 + 1] != cid] = 0
            props.append((y0, x0, Image.fromarray(crop, 'RGBA')))
        props.sort(key=lambda t: (t[0], t[1]))
        meta['props'] = []
        for i, (y0, x0, im) in enumerate(props[:24]):
            im.save(os.path.join(od, 'prop%d.png' % i), optimize=True)
            # hanging props start high in the frame and are taller than wide (chains + chandeliers)
            a = np.array(im)[..., 3] > 0
            topw = a[0].sum()
            kind = 'hang' if (y0 < 420 and im.height > im.width * 0.9 and topw <= 4) else 'stand'
            meta['props'].append({'i': i, 'w': im.width, 'h': im.height, 'kind': kind})
        json.dump(meta, open(os.path.join(od, 'meta.json'), 'w'))
        index[b] = meta
        print(b, 'props', len(meta['props']), [p['kind'] for p in meta['props']], 'rock', meta['rock'], 'rim', meta['rim'])
    json.dump(index, open(os.path.join(OUT, 'index.json'), 'w'))


if __name__ == '__main__':
    main()
