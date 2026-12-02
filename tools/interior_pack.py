#!/usr/bin/env python3
"""Packs the interior art into public/interior/.

Inputs (scratch, not in git): shots/tmp_room/<id>_layers.json  (PixelLab room layers: furniture-free
shell + cut-out pieces) and shots/tmp_room/sets/<set>_<i>.png (PixelLab object sets).
Outputs: public/interior/shell_<id>.png, public/interior/atlas.png, public/interior/interior.json
Run:  python3 tools/interior_pack.py
"""
import base64, io, json, os, sys
from PIL import Image

SRC = 'shots/tmp_room'; OUT = 'public/interior'
ROOMS = ['tavern', 'forge', 'apothecary', 'shrine']
SETS = {
  'tav': ['bar_counter', 'stool_big', 'keg_rack', 'barrel_big', 'round_table', 'bench', 'cupboard', 'wall_shelf', 'candelabra', 'feast_table', 'sacks', 'firewood', 'antlers', 'stool_red', 'veg_crate', 'shield_swords'],
  'frg': ['trough', 'bellows', 'grindstone', 'armor_stand', 'spear_rack', 'tool_board', 'workbench', 'ingots', 'coal_bin', 'sword_barrel', 'shield_rack', 'anvil_stump', 'hot_blade', 'brazier', 'bucket', 'scrap'],
  'apo': ['jar_shelf', 'alch_table', 'mush_planter', 'herb_rack', 'counter', 'vat', 'potion_crate', 'drawers', 'bookshelf', 'stool3', 'mush_pot', 'cauldron_green', 'books_candle', 'potion_shelf', 'herb_table', 'water_barrel'],
  'shr': ['pew', 'candelabra_v', 'statue', 'offering_bowl', 'banner_v', 'lectern', 'candles', 'crystals', 'urn', 'column', 'cushion', 'censer', 'reliquary', 'tablet', 'scroll_rack', 'altar'],
  'sm': ['s_stool', 's_chair_f', 's_chair_b', 's_barrel', 's_barrel_side', 's_keg', 's_bucket', 's_crate', 's_apples', 's_sack', 's_jug', 's_bread', 's_pumpkins', 's_firewood', 's_candle_stand', 's_side_table', 's_ham', 's_cheese', 's_wine_rack', 's_fern',
         's_anvil', 's_ingots', 's_coal_scuttle', 's_steam_bucket', 's_hammer_stump', 's_horseshoes', 's_sword_rack', 's_shield', 's_helmet', 's_chain', 's_coal_sack', 's_brazier', 's_tool_chest', 's_whetstone',
         's_potions', 's_mortar', 's_mush_blue', 's_herb_pot', 's_books', 's_spellbook', 's_jar_green', 's_herb_basket', 's_cauldron', 's_skull_candle', 's_vials', 's_herbs_hang', 's_stool3', 's_scroll_pot', 's_crystal_lamp',
         's_candles', 's_crystal_v', 's_urn', 's_cushion', 's_censer', 's_flame_bowl', 's_column', 's_tablet', 's_candle_v', 's_bench', 's_wreath', 's_lectern', 's_reliquary', 's_lantern_v', 's_water_bowl'],
  'fo': ['f_hearth', 'f_furnace', 'f_crystal', 'f_still', 'f_bookcase', 'f_backbar', 'f_dining', 'f_weapons', 'f_cauldron', 'f_altar', 'f_vat', 'f_shelving', 'f_statue', 'f_storage', 'f_kegs', 'f_mushbed'],
}

def data_img(u): return Image.open(io.BytesIO(base64.b64decode(u.split(',', 1)[1]))).convert('RGBA')
def harden(im):
  px = im.load()
  for y in range(im.height):
    for x in range(im.width):
      r, g, b, a = px[x, y]; px[x, y] = (r, g, b, 255) if a > 127 else (0, 0, 0, 0)
  return im

entries = []  # (key, image)
meta = {'props': {}, 'rooms': {}}
for st, names in SETS.items():
  for i, n in enumerate(names):
    p = f'{SRC}/sets/{st}_{i}.png'
    if not os.path.exists(p): continue
    im = harden(Image.open(p).convert('RGBA')); bb = im.getbbox()
    if not bb: continue
    entries.append((('props', n), im.crop(bb)))

# single large pieces picked from 96 px candidate sheets
for src, n in [('crystal_1', 'crystal_big'), ('furnace_0', 'furnace_big'), ('hearth_1', 'hearth_big'), ('still_0', 'still_big')]:
  p = f'{SRC}/sets/{src}.png'
  if os.path.exists(p):
    im = harden(Image.open(p).convert('RGBA')); entries.append((('props', n), im.crop(im.getbbox())))

# the 64 px set came out colourless where it should glow: tint bright neutral pixels
def tint(im, thr, f):
  px = im.load()
  for y in range(im.height):
    for x in range(im.width):
      r, g, b, a = px[x, y]
      if a and max(r, g, b) - min(r, g, b) < 30 and (r + g + b) / 3 > thr:
        l = (r + g + b) / 3; px[x, y] = (int(min(255, l * f[0])), int(min(255, l * f[1])), int(min(255, l * f[2])), 255)
for key, im in entries:
  if key[1] == 'f_vat': tint(im, 120, (0.35, 1.0, 0.86))
  if key[1] == 'f_mushbed': tint(im, 105, (0.4, 0.95, 1.05))
  if key[1] == 'f_crystal': tint(im, 150, (0.78, 0.55, 1.1))

# the room pack's cut-out furniture is duller than the object sets: lift it to sit with them
import colorsys
def grade(im, lift=1.2, sat=1.3):
  px = im.load()
  for y in range(im.height):
    for x in range(im.width):
      r, g, b, a = px[x, y]
      if not a: continue
      h, l, s2 = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
      l = min(1, l * lift + 0.015); s2 = min(1, s2 * sat)
      r, g, b = colorsys.hls_to_rgb(h, l, s2); px[x, y] = (int(r * 255), int(g * 255 * 0.985), int(b * 255 * 0.95), 255)
  return im

for rid in ROOMS:
  p = f'{SRC}/{rid}_layers.json'
  if not os.path.exists(p): continue
  L = json.load(open(p))
  shell = data_img(L['unlit']); shell.save(f'{OUT}/shell_{rid}.png', optimize=True)
  pcs = []
  for k, s in enumerate(L['sprites']):
    im = grade(harden(data_img(s['img']))); bb = im.getbbox()
    if not bb: continue
    c = im.crop(bb); key = ('rooms', rid, len(pcs))
    pcs.append({'name': s['name'], 'ox': s['x'] + bb[0], 'oy': s['y'] + bb[1], 'w': c.width, 'h': c.height})
    entries.append((key, c))
  meta['rooms'][rid] = {'pieces': pcs}

# shelf-pack, tallest first
entries.sort(key=lambda e: -e[1].height)
W = 512; x = y = rowh = 0; place = []
for key, im in entries:
  if x + im.width + 1 > W: x = 0; y += rowh + 1; rowh = 0
  place.append((key, im, x, y)); x += im.width + 1; rowh = max(rowh, im.height)
H = y + rowh + 1
atlas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
for key, im, x, y in place:
  atlas.paste(im, (x, y)); r = [x, y, im.width, im.height]
  if key[0] == 'props': meta['props'][key[1]] = r
  else: meta['rooms'][key[1]]['pieces'][key[2]]['r'] = r
atlas.save(f'{OUT}/atlas.png', optimize=True)
json.dump(meta, open(f'{OUT}/interior.json', 'w'), separators=(',', ':'))
print('atlas', atlas.size, 'props', len(meta['props']), 'rooms', {k: len(v['pieces']) for k, v in meta['rooms'].items()})
