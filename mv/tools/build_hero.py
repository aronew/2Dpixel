# Imports a hero animation pack (Primitive Pixels "Seeker" layout: Animations.json + Frames/) into the
# game's hero sheets. The pack's art is licensed to the purchaser and must not be redistributed as assets,
# so the output folder (mv/public/hero/) is gitignored: run this locally with your own copy of the pack.
#
#   python3 -I mv/tools/build_hero.py <pack dir containing Animations.json> [scale_num scale_den]
#
# Output (mv/public/hero/):
#   body.png  every used frame's body layer in one grid (uniform cell, feet pivot at ax, ay), alpha hardened
#   fx.png    the slash / grapple effect layers of the frames that have one, soft alpha (drawn additively)
#   vfx.png   the pack's standalone effects (VFX/): dust, double-jump ring, arrow and spell shots, charge, aura, burst
#   hero.json cell sizes, anchors, the game's animation table (frames + per-frame durations), the fx frame map, the vfx table
#
# The pack's painted frames are 8x its source pixel art; the default scale 3/8 puts the hero at 3x source,
# about 2.3 tiles tall at 32 px per tile, the room kit's 2.08-tile hero plus the hood.
import json, os, sys
from PIL import Image

LEDGE = None   # --ledge <dir>: the ledge extension's sheets (Seeker_Bone_Ledge{Grab,Hang,PullUp}_Right_480x480_*f.png)
if '--ledge' in sys.argv: i = sys.argv.index('--ledge'); LEDGE = sys.argv[i + 1]; del sys.argv[i:i + 2]
PACK = sys.argv[1]
NUM, DEN = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (3, 8)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'hero')
os.makedirs(OUT, exist_ok=True)

meta = json.load(open(os.path.join(PACK, 'Animations.json')))
A = {a['name']: a for a in meta['animations']}

# game animation -> (pack animation, frame indices, durations in ms or None to keep the pack's, loop)
MAP = {
  'idle':      ('Idle', range(0, 24), None, True),
  'run':       ('Run', range(0, 10), None, True),
  'rise':      ('JumpFall', range(1, 13), None, False),
  'apex':      ('JumpFall', [13, 14], [70, 70], True),
  'fall':      ('JumpFall', range(15, 26), None, True),
  'land':      ('JumpFall', [26, 27], [50, 60], False),
  'djump':     ('DoubleJump', range(6, 14), None, False),
  'dash':      ('Dash', range(0, 5), [36, 36, 36, 36, 36], True),
  'wall':      ('WallSlide', range(0, 5), None, True),
  'slash':     ('Attack1', range(2, 8), [30, 50, 40, 50, 40, 60], False),
  'slash2':    ('Attack2', range(0, 5), [30, 50, 50, 50, 80], False),
  'jslash':    ('JumpAttack', range(2, 8), [30, 50, 40, 50, 40, 60], False),
  'slashUp':   ('UpAttack', range(2, 8), [30, 50, 40, 50, 40, 60], False),
  'slashDown': ('DownAttack', range(2, 7), [30, 50, 50, 60, 70], False),
  'bow':       ('Bow', [7, 8, 9, 10, 11], [40, 40, 40, 50, 60], False),
  'cast':      ('Cast', range(5, 11), [40, 50, 40, 40, 60, 80], False),
  'grapple':   ('Grapple', range(1, 8), None, False),
  'hurt':      ('Hurt', range(1, 6), None, False),
  'focus':     ('Crouch', [2, 3], [260, 260], True),
  'sit':       ('Crouch', [3], [1000], False),
  'dead':      ('Death', range(0, 20), None, False),
}

_sheets = {}
def layer_frame(a, kind, i):   # one frame of a split layer (Body / FX), cut from its strip sheet
  L = a['layers']
  if kind not in L or not isinstance(L[kind], dict): return None
  path = os.path.join(PACK, L[kind]['painted'])
  if path not in _sheets: _sheets[path] = Image.open(path).convert('RGBA')
  sh = _sheets[path]; fw, fh = a['frame_size']; cols = max(1, sh.width // fw)
  return sh.crop(((i % cols) * fw, (i // cols) * fh, (i % cols) * fw + fw, (i // cols) * fh + fh))

FXK = 0.55   # the slash arcs are drawn smaller than the body so their reach matches the needle's hitbox (~3 tiles)
def scaled(src, k=1.0):
  im = src if isinstance(src, Image.Image) else Image.open(src).convert('RGBA'); w, h = im.size
  return im.resize((round(w * NUM / DEN * k), round(h * NUM / DEN * k)), Image.BOX)   # area average (premultiplied) of the painted 8x art

frames = []   # (body img, body pivot, fx img or None, fx pivot)
anims = {}
for name, (src, idx, durs, loop) in MAP.items():
  a = A[src]; idx = list(idx); start = len(frames)
  pv = (a['pivot'][0] * NUM / DEN, a['pivot'][1] * NUM / DEN)
  split = isinstance(a['layers'], dict) and 'body' in a['layers'] and 'fx' in a['layers']
  for i in idx:
    if split:
      body = scaled(layer_frame(a, 'body', i)); k = FXK if 'Attack' in src else 1.0; fx = scaled(layer_frame(a, 'fx', i), k)
      if fx is not None and not fx.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox(): fx = None
    else:
      body = scaled(os.path.join(PACK, a['frames'][i]['file'])); fx = None
    al = body.getchannel('A').point(lambda v: 255 if v >= 110 else 0)   # hard pixel edge
    body.putalpha(al)
    frames.append((body, pv, fx, (pv[0] * k, pv[1] * k) if split else pv))
  d = durs or [a['durations_ms'][i] for i in idx]
  if isinstance(d, str): d = json.loads(d)
  anims[name] = {'start': start, 'n': len(idx), 'durs': [x / 1000 for x in d], 'loop': loop}

# ---- ledge extension: catch, one-hand hang, pull-up. 480-square frames whose fixed point is the ledge corner (330, 240);
# the climb is drawn in the frames. Each frame is re-anchored on its own feet so it fits the body cell, and the offset
# from the ledge corner to that anchor is recorded (px, x toward the wall, y up) for the game to place it.
if LEDGE:
  import glob
  CX, CY = 330, 240
  for name, key, durs, loop in (('ledgeGrab', 'LedgeGrab', [70, 70, 90, 90], False), ('ledgeHang', 'LedgeHang', [140] * 4, True), ('ledgePull', 'LedgePullUp', [70, 80, 90, 90, 90, 90, 100, 100, 100, 140], False)):
    sh = Image.open(glob.glob(os.path.join(LEDGE, 'Seeker_Bone_%s_Right_480x480_*f.png' % key))[0]).convert('RGBA'); n = sh.width // 480; start = len(frames); off = []
    for i in range(n):
      body = scaled(sh.crop((i * 480, 0, i * 480 + 480, 480))); body.putalpha(body.getchannel('A').point(lambda v: 255 if v >= 110 else 0))
      bb = body.getbbox(); pv = ((bb[0] + bb[2]) / 2, bb[3])
      frames.append((body, pv, None, pv)); off.append([round(pv[0] - CX * NUM / DEN), round(CY * NUM / DEN - pv[1])])
    anims[name] = {'start': start, 'n': n, 'durs': [d / 1000 for d in durs[:n]], 'loop': loop, 'off': off}

def cell(items):
  L = U = 10 ** 9; R = D = -10 ** 9
  for im, (px, py) in items:
    bb = im.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
    if not bb: continue
    L = min(L, bb[0] - px); R = max(R, bb[2] - px); U = min(U, bb[1] - py); D = max(D, bb[3] - py)
  import math
  L, U = math.floor(L) - 1, math.floor(U) - 1; R, D = math.ceil(R) + 1, math.ceil(D) + 1
  return L, U, R - L, D - U

def pack(items, cols):
  L, U, W, H = cell([(im, pv) for im, pv in items if im is not None])
  n = len(items); rows = (n + cols - 1) // cols
  sheet = Image.new('RGBA', (W * min(cols, n), H * rows), (0, 0, 0, 0))
  for k, (im, (px, py)) in enumerate(items):
    if im is None: continue
    ox = (k % cols) * W + round(-L - px); oy = (k // cols) * H + round(-U - py)
    sheet.alpha_composite(im, (ox, oy)) if ox >= 0 and oy >= 0 else sheet.paste(im, (ox, oy), im)
  return sheet, {'fw': W, 'fh': H, 'cols': min(cols, n), 'n': n, 'ax': -L, 'ay': -U}

body_sheet, bmeta = pack([(f[0], f[1]) for f in frames], 16)
fx_items = [(k, f[2], f[3]) for k, f in enumerate(frames) if f[2] is not None]
fx_sheet, fmeta = pack([(im, pv) for _, im, pv in fx_items], 8)
fmeta['map'] = {str(k): j for j, (k, _, _) in enumerate(fx_items)}
body_sheet.save(os.path.join(OUT, 'body.png'), optimize=True)
fx_sheet.save(os.path.join(OUT, 'fx.png'), optimize=True)

# ---- standalone effects (VFX/Metadata/*.json): dust, double-jump ring, arrow and spell shots, charge, aura, burst ----
# One atlas, vfx.png: each effect is a row of frames at the same scale as the body, soft alpha kept (drawn as a
# crisp unlit core plus an additive glow). hero.json lists each effect's cell, anchor, frame time and loop flag.
vfx = {}
vdir = os.path.join(PACK, 'VFX', 'Metadata')
if os.path.isdir(vdir):
  effs = []
  for fn in sorted(os.listdir(vdir)):
    m = json.load(open(os.path.join(vdir, fn))); sh = Image.open(os.path.join(PACK, m['sheet'])).convert('RGBA')
    fr = [scaled(sh.crop((f['rect']['x'], f['rect']['y'], f['rect']['x'] + f['rect']['w'], f['rect']['y'] + f['rect']['h']))) for f in m['frames']]
    effs.append((m, fr))
  effs.sort(key=lambda e: -e[1][0].height)
  AW = 2048; x = y = rowh = 0; place = []
  for m, fr in effs:
    w, h = fr[0].size
    if x + w * len(fr) > AW: x = 0; y += rowh; rowh = 0
    place.append((m, fr, x, y)); x += w * len(fr); rowh = max(rowh, h)
  atlas = Image.new('RGBA', (AW, y + rowh), (0, 0, 0, 0))
  for m, fr, x, y in place:
    w, h = fr[0].size
    for i, im in enumerate(fr): atlas.paste(im, (x + i * w, y))
    vfx[m['id']] = {'x': x, 'y': y, 'fw': w, 'fh': h, 'n': len(fr), 'ax': round(m['anchor'][0] * NUM / DEN), 'ay': round(m['anchor'][1] * NUM / DEN), 'dt': m['durations_ms'][0] / 1000, 'loop': bool(m['loops'])}
  atlas.save(os.path.join(OUT, 'vfx.png'), optimize=True)
  print('vfx', len(vfx), 'effects, atlas', atlas.size)
json.dump({'scale': [NUM, DEN], 'body': bmeta, 'fx': fmeta, 'anims': anims, 'vfx': vfx}, open(os.path.join(OUT, 'hero.json'), 'w'))
print('frames', len(frames), 'body cell', bmeta['fw'], 'x', bmeta['fh'], 'sheet', body_sheet.size, '| fx frames', len(fx_items), 'cell', fmeta['fw'], 'x', fmeta['fh'], 'sheet', fx_sheet.size)
