# Re-trace the kit's parallax layer silhouettes at native 1px density. The kit layers were upscaled, so
# their edges step in 2-4px blocks next to 1px foreground art. Box-blur the alpha mask, re-threshold it,
# and fill newly opaque edge pixels from the nearest opaque neighbour. Run once: python3 mv/tools/smooth_layers.py
import sys, glob, os
import numpy as np
from PIL import Image

def box(a, r):
    k = 2 * r + 1
    p = np.pad(a, r, mode='edge')
    c = np.cumsum(np.cumsum(p, 0), 1)
    c = np.pad(c, ((1, 0), (1, 0)))
    return (c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]) / (k * k)

root = os.path.join(os.path.dirname(__file__), '..', 'public', 'kit')
for f in sorted(glob.glob(os.path.join(root, '*', '*.png'))):
    if os.path.basename(f) not in ('far.png', 'mid.png', 'near.png'): continue
    im = np.array(Image.open(f).convert('RGBA')).astype(np.int32)
    a = (im[..., 3] > 127).astype(np.float64)
    na = box(a, 2) > 0.5
    rgb = im[..., :3].copy()
    # fill colour for new pixels: average of opaque neighbours in a 5x5 window
    w = box(a, 2)
    for ch in range(3):
        s = box(rgb[..., ch] * a, 2)
        fill = np.where(w > 0, s / np.maximum(w, 1e-6), 0)
        rgb[..., ch] = np.where((a == 0) & na, fill, rgb[..., ch])
    out = np.dstack([rgb, np.where(na, 255, 0)]).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(f, optimize=True)
    print(os.path.relpath(f, root), int(a.sum()), '->', int(na.sum()))
