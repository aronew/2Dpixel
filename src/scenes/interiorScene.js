// Building interiors: small on the outside, big on the inside. Each building is a painted hall
// (floor and dressed back wall from the PixelLab room pack, furniture-free) joined to two side
// rooms through doorways, all wrapped in Vaelora's wall language: black wall tops framed by orange
// timber beams with square post caps. Every piece of furniture is its own breakable sprite.
import { Img } from '../art/img.js';
import { T, WALL, FLOOR } from '../art/terrain.js';
import * as SP from '../art/sprites.js';
import { loadImg } from '../art/sheets.js';
import { makeBreakable, BRK } from '../game/breakables.js';
import { drawHud } from '../render/hud.js';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = (a) => a.map(hex);
const mod = (a, n) => ((a % n) + n) % n;

// shell geometry (PixelLab room picture, 256x256): floor rect and the back wall face above it
const FX = 16, FY = 48, FW = 224, FHT = 192, FACE = 48;
const HALL_W = 14, HALL_H = 12, MX0 = 2, HYF = 5, DOOR_ROW = 6; // tiles

// ---------------------------------------------------------------------------- prop catalogue
const WARM = [1.0, 0.62, 0.3], TEAL = [0.35, 1.0, 0.85], GREEN = [0.5, 1.0, 0.4], VIOLET = [0.75, 0.5, 1.0];
const glowWarm = ([r, g, b]) => (r > 200 && g > 105 && b < 120 && r - b > 100) || (r > 235 && g > 200 && b < 200 && r - b > 50);
const glowTeal = ([r, g, b]) => (g > 150 && b > 130 && r < 140) || (g > 185 && r < 150 && b < 150);
const glowViolet = ([r, g, b]) => b > 150 && r > 95 && g < 135 && b > g + 55;
const GLOW = { warm: glowWarm, teal: glowTeal, green: glowTeal, violet: glowViolet };
const COL = { warm: WARM, teal: TEAL, green: GREEN, violet: VIOLET };
// light per prop: [kind, radius, intensity, flicker, height above the base]
const LIT = {
  f_hearth: ['warm', 190, 1.5, 0.12, 14], hearth_big: ['warm', 200, 1.6, 0.12, 16], f_furnace: ['warm', 170, 1.4, 0.1, 20], furnace_big: ['warm', 190, 1.5, 0.1, 26],
  f_cauldron: ['warm', 110, 1.0, 0.12, 6], brazier: ['warm', 110, 1.0, 0.14, 20], s_brazier: ['warm', 100, 0.95, 0.14, 14], coal_bin: ['warm', 46, 0.5, 0.1, 18], s_coal_scuttle: ['warm', 44, 0.5, 0.1, 10],
  hot_blade: ['warm', 60, 0.8, 0.06, 14], workbench: ['warm', 46, 0.5, 0.06, 22], candelabra: ['warm', 84, 0.8, 0.14, 30], s_candle_stand: ['warm', 70, 0.7, 0.14, 24], s_side_table: ['warm', 60, 0.6, 0.14, 20],
  candles: ['violet', 70, 0.7, 0.14, 14], s_candles: ['warm', 64, 0.65, 0.14, 12], books_candle: ['warm', 56, 0.55, 0.14, 26], s_skull_candle: ['warm', 56, 0.55, 0.14, 20], f_dining: ['warm', 80, 0.6, 0.12, 22],
  f_altar: ['warm', 90, 0.75, 0.12, 30], 'p:candelabra stand': ['warm', 84, 0.8, 0.14, 40],
  jar_shelf: ['teal', 70, 0.6, 0.03, 24], alch_table: ['teal', 70, 0.7, 0.05, 24], mush_planter: ['teal', 70, 0.7, 0.04, 16], vat: ['green', 90, 0.9, 0.05, 22], mush_pot: ['teal', 56, 0.6, 0.04, 20],
  cauldron_green: ['green', 80, 0.8, 0.08, 16], s_potions: ['teal', 44, 0.5, 0.03, 8], s_mush_blue: ['teal', 50, 0.55, 0.04, 14], s_jar_green: ['green', 46, 0.5, 0.04, 10], s_cauldron: ['green', 60, 0.65, 0.08, 12],
  s_crystal_lamp: ['teal', 70, 0.75, 0.04, 14], f_vat: ['teal', 110, 1.0, 0.05, 28], f_mushbed: ['teal', 90, 0.8, 0.04, 20], f_still: ['teal', 60, 0.5, 0.05, 24], still_big: ['teal', 100, 0.9, 0.05, 36],
  candelabra_v: ['violet', 90, 0.85, 0.12, 30], statue: ['violet', 60, 0.6, 0.04, 20], offering_bowl: ['violet', 80, 0.8, 0.1, 22], lectern: ['violet', 56, 0.5, 0.04, 26], crystals: ['violet', 80, 0.8, 0.05, 16],
  urn: ['violet', 46, 0.45, 0.04, 14], tablet: ['violet', 56, 0.55, 0.04, 16], altar: ['violet', 70, 0.7, 0.12, 26], s_crystal_v: ['violet', 56, 0.6, 0.05, 10], s_urn: ['violet', 40, 0.4, 0.04, 10],
  s_flame_bowl: ['violet', 70, 0.75, 0.12, 18], s_tablet: ['violet', 44, 0.45, 0.04, 12], s_candle_v: ['violet', 64, 0.65, 0.14, 26], s_lantern_v: ['violet', 70, 0.7, 0.06, 18], f_crystal: ['violet', 130, 1.1, 0.05, 30],
  crystal_big: ['violet', 190, 1.5, 0.05, 44], f_statue: ['violet', 60, 0.5, 0.04, 30],
};
// procedural flames licking over painted fires: [dx, dy, w, h]
const FLAME = { f_hearth: [0, -8, 9, 12], hearth_big: [0, -12, 11, 15], f_furnace: [-4, -18, 7, 9], furnace_big: [0, -24, 9, 11], f_cauldron: [0, -3, 9, 8], brazier: [0, -24, 7, 10], s_brazier: [0, -17, 7, 9] };
const MATS = {
  metal: 'candelabra candelabra_v s_candle_stand s_candle_v anvil_stump s_anvil ingots s_ingots brazier s_brazier armor_stand s_helmet s_chain scrap s_horseshoes hot_blade censer s_censer s_lantern_v s_coal_scuttle tool_board spear_rack s_sword_rack f_weapons f_cauldron cauldron_green s_cauldron f_still still_big s_tool_chest',
  stone: 'trough grindstone pew statue offering_bowl lectern urn column tablet altar s_urn s_flame_bowl s_column s_tablet s_bench s_water_bowl f_altar f_statue f_hearth hearth_big f_furnace furnace_big s_whetstone',
  glass: 'jar_shelf vat potion_shelf crystals s_potions s_jar_green s_vials s_crystal_lamp s_crystal_v f_vat f_crystal crystal_big alch_table s_wine_rack',
  paper: 'bookshelf books_candle scroll_rack s_books s_spellbook s_scroll_pot s_lectern f_bookcase banner_v',
  hay: 'sacks s_sack s_coal_sack s_bread', plant: 'herb_rack mush_planter mush_pot herb_table s_fern s_mush_blue s_herb_pot s_herb_basket s_herbs_hang s_wreath s_pumpkins f_mushbed',
  water: 'water_barrel bucket s_bucket s_steam_bucket', wax: 'candles s_candles s_skull_candle s_cheese',
};
const MAT = {}; for (const [m, list] of Object.entries(MATS)) for (const n of list.split(' ')) MAT[n] = m;
const PIECE_MAT = [['anvil', 'metal'], ['hammer', 'metal'], ['blade', 'metal'], ['cauldron', 'metal'], ['candelabra', 'metal'], ['weapon', 'metal'], ['grindstone', 'stone'], ['sack', 'hay'], ['slate', 'stone'], ['jar', 'glass'], ['bottle', 'glass'], ['potion', 'glass'], ['flask', 'glass'], ['vial', 'glass'], ['mushroom', 'plant'], ['herb', 'plant'], ['plant', 'plant'], ['book', 'paper'], ['scroll', 'paper'], ['candle', 'wax'], ['pew', 'stone'], ['stone', 'stone'], ['altar', 'stone'], ['statue', 'stone'], ['crystal', 'glass'], ['urn', 'stone'], ['banner', 'paper'], ['carpet', 'paper'], ['rug', 'paper']];
// sprites that hang on the back wall instead of standing on the floor: lift in px above the floor line
const WALLP = { wall_shelf: 14, antlers: 16, shield_swords: 14, tool_board: 12, herb_rack: 16, potion_shelf: 12, banner_v: 8, s_ham: 16, s_herbs_hang: 18, s_shield: 16, s_wreath: 18, tapestry: 6 };

// ---------------------------------------------------------------------------- layouts
// Coordinates are floor-local pixels of the room they sit in (H hall 224x192, L/R wings), the foot
// of the sprite. 'p:<name>' is a piece cut from that building's painted hall.
// wings: w,h in tiles, dy = rows below the hall's top, sx = which shell columns the wing shows.
export const THEMES = {
  tavern: {
    name: 'The Rootling Hearth', ambient: [0.34, 0.29, 0.33], light: WARM, plain: 112, windows: [80, 144],
    wings: { L: { w: 9, h: 11, dy: 1, sx: 4 }, R: { w: 9, h: 11, dy: 1, sx: 1 } },
    keeper: [150, 30], talk: [150, 74], wander: [64, 200, 92, 108],
    rugs: [['H', 8, 16, 60, 34, 0], ['H', 22, 134, 92, 46, 0], ['R', 20, 62, 70, 44, 0]],
    props: [
      // hearth corner
      ['f_hearth', 'H', 38, 7], ['s_firewood', 'H', 82, 12], ['s_chair_f', 'H', 20, 46], ['s_chair_f', 'H', 58, 46], ['s_side_table', 'H', 39, 50],
      // the bar: back shelf, kegs, counter, stools, the keeper behind it
      ['f_backbar', 'H', 150, 5], ['s_keg', 'H', 196, 12], ['s_barrel', 'H', 212, 20], ['antlers', 'H', 112, 0], ['p:bar counter', 'H', 150, 60],
      ['p:stool (left)', 'H', 118, 80], ['p:stool (middle)', 'H', 150, 80], ['p:stool (right)', 'H', 182, 80],
      // tables
      ['f_dining', 'H', 68, 162], ['s_bench', 'H', 68, 178], ['s_stool', 'H', 34, 150], ['s_stool', 'H', 100, 150],
      ['p:round table (right)', 'H', 176, 150], ['s_stool', 'H', 148, 146], ['s_stool', 'H', 204, 150], ['s_chair_b', 'H', 176, 172],
      ['p:round table (left)', 'H', 30, 104], ['s_chair_f', 'H', 12, 86],
      ['p:candelabra stand', 'H', 212, 110], ['s_fern', 'H', 10, 184], ['s_barrel', 'H', 212, 186], ['s_crate', 'H', 196, 188],
      // kitchen and pantry
      ['f_cauldron', 'L', 72, 34], ['cupboard', 'L', 22, 7], ['wall_shelf', 'L', 112, 0], ['s_ham', 'L', 54, 0], ['s_ham', 'L', 90, 0],
      ['feast_table', 'L', 104, 78], ['s_stool', 'L', 132, 70], ['s_bread', 'L', 76, 82], ['p:large crate', 'L', 22, 142], ['p:crate with bread (bottom left)', 'L', 14, 168],
      ['p:grain sack', 'L', 44, 170], ['p:small crate (center)', 'L', 46, 146], ['s_apples', 'L', 70, 170], ['s_pumpkins', 'L', 128, 168], ['s_cheese', 'L', 104, 170],
      ['s_bucket', 'L', 12, 64], ['s_barrel', 'L', 132, 22], ['s_keg', 'L', 12, 36],
      // the snug: beds for rescued Rootlings, a card table, a book corner
      ['bed', 'R', 24, 14], ['bed', 'R', 72, 14], ['s_side_table', 'R', 48, 10], ['bookshelf', 'R', 122, 7], ['shield_swords', 'R', 98, 0],
      ['round_table', 'R', 54, 92], ['s_stool', 'R', 26, 88], ['s_stool', 'R', 82, 88], ['s_chair_b', 'R', 54, 144], ['s_wine_rack', 'R', 130, 60],
      ['s_fern', 'R', 132, 168], ['s_sack', 'R', 14, 170], ['s_jug', 'R', 110, 168], ['s_candle_stand', 'R', 12, 60],
      ['candelabra', 'R', 128, 104], ['s_barrel', 'R', 60, 168], ['s_crate', 'R', 80, 170], ['candelabra', 'L', 12, 104], ['s_candle_stand', 'L', 134, 112], ['s_stool', 'L', 84, 124], ['s_keg', 'L', 132, 150],
    ],
  },
  forge: {
    name: 'Ironbark Forge', ambient: [0.37, 0.33, 0.37], wingLight: 0.62, light: [1.0, 0.55, 0.25], plain: 22, windows: [80, 144],
    wings: { L: { w: 8, h: 11, dy: 0, sx: 0 }, R: { w: 9, h: 12, dy: 0, sx: 5 } },
    keeper: [112, 58], talk: [112, 84], wander: [24, 200, 100, 150],
    rugs: [['R', 34, 70, 76, 40, 3]],
    props: [
      // the furnace wall
      ['f_furnace', 'H', 112, 7], ['bellows', 'H', 62, 22], ['coal_bin', 'H', 160, 16], ['s_coal_sack', 'H', 184, 18], ['s_coal_sack', 'H', 200, 24], ['tool_board', 'H', 30, 0],
      // working floor: anvil, quench trough, grindstone, workbench
      ['anvil_stump', 'H', 112, 82], ['trough', 'H', 164, 76], ['s_steam_bucket', 'H', 76, 78], ['hot_blade', 'H', 56, 92], ['grindstone', 'H', 30, 150],
      ['workbench', 'H', 190, 140], ['s_hammer_stump', 'H', 150, 150], ['ingots', 'H', 196, 180], ['s_ingots', 'H', 168, 184], ['scrap', 'H', 28, 184],
      ['brazier', 'H', 14, 60], ['brazier', 'H', 210, 60], ['s_horseshoes', 'H', 60, 186], ['s_chain', 'H', 84, 150], ['sword_barrel', 'H', 14, 110],
      // store room: ore, coal, crates
      ['f_storage', 'L', 34, 14], ['p:cluster of four barrels', 'L', 96, 22], ['p:pile of sacks', 'L', 22, 60], ['s_crate', 'L', 110, 62], ['s_crate', 'L', 96, 70],
      ['s_coal_scuttle', 'L', 16, 136], ['s_ingots', 'L', 40, 168], ['s_barrel', 'L', 112, 164], ['s_barrel_side', 'L', 84, 170], ['s_bucket', 'L', 14, 168], ['s_whetstone', 'L', 64, 136], ['s_candle_stand', 'L', 66, 40], ['s_brazier', 'L', 104, 134],
      // armoury and showroom
      ['f_weapons', 'R', 38, 7], ['shield_rack', 'R', 98, 8], ['s_shield', 'R', 132, 0], ['armor_stand', 'R', 18, 70], ['armor_stand', 'R', 126, 70], ['spear_rack', 'R', 126, 156],
      ['round_table', 'R', 72, 100], ['s_helmet', 'R', 44, 106], ['s_sword_rack', 'R', 100, 110], ['s_tool_chest', 'R', 18, 182], ['p:weapon rack with swords and axe', 'R', 62, 182], ['s_candle_stand', 'R', 100, 184],
    ],
  },
  apothecary: {
    name: 'Deep-Glow Apothecary', ambient: [0.27, 0.3, 0.36], light: [0.45, 1.0, 0.8], plain: 18, windows: [],
    wings: { L: { w: 9, h: 11, dy: 1, sx: 0 }, R: { w: 8, h: 11, dy: 1, sx: 6 } },
    keeper: [112, 40], talk: [112, 80], wander: [24, 200, 100, 150],
    rugs: [['H', 60, 96, 104, 50, 2], ['R', 22, 60, 84, 44, 2]],
    props: [
      // shop front: shelves along the back wall, counter, the keeper behind it
      ['f_shelving', 'H', 40, 6], ['jar_shelf', 'H', 96, 6], ['drawers', 'H', 144, 6], ['potion_shelf', 'H', 190, 0], ['counter', 'H', 90, 66], ['counter', 'H', 134, 66],
      ['s_potions', 'H', 166, 62], ['s_mortar', 'H', 60, 64], ['vat', 'H', 204, 60], ['mush_pot', 'H', 12, 56], ['s_crystal_lamp', 'H', 112, 30],
      // customers' side
      ['herb_table', 'H', 40, 150], ['s_herb_basket', 'H', 74, 156], ['potion_crate', 'H', 190, 150], ['s_vials', 'H', 160, 158], ['s_stool3', 'H', 112, 128], ['s_books', 'H', 138, 132],
      ['s_mush_blue', 'H', 212, 186], ['s_herb_pot', 'H', 10, 186], ['s_scroll_pot', 'H', 196, 186], ['water_barrel', 'H', 16, 110], ['s_jar_green', 'H', 214, 110],
      // mushroom garden
      ['f_mushbed', 'L', 40, 16], ['mush_planter', 'L', 110, 12], ['herb_rack', 'L', 76, 0], ['mush_planter', 'L', 30, 80], ['mush_planter', 'L', 30, 156], ['f_mushbed', 'L', 108, 164],
      ['s_bucket', 'L', 72, 60], ['s_mush_blue', 'L', 76, 132], ['mush_pot', 'L', 130, 70], ['s_herb_pot', 'L', 12, 40], ['s_herb_pot', 'L', 132, 132], ['s_sack', 'L', 70, 170],
      // laboratory
      ['f_still', 'R', 44, 8], ['f_vat', 'R', 102, 12], ['s_herbs_hang', 'R', 74, 0], ['alch_table', 'R', 30, 72], ['cauldron_green', 'R', 96, 96], ['bookshelf', 'R', 24, 166],
      ['books_candle', 'R', 62, 166], ['s_spellbook', 'R', 112, 60], ['s_skull_candle', 'R', 14, 132], ['s_jar_green', 'R', 114, 168], ['s_potions', 'R', 92, 170],
    ],
  },
  shrine: {
    name: 'Hall of Memories', ambient: [0.27, 0.25, 0.36], light: [0.75, 0.5, 1.0], plain: 20, windows: [],
    wings: { L: { w: 7, h: 10, dy: 2, sx: 0 }, R: { w: 7, h: 10, dy: 2, sx: 7 } },
    keeper: [112, 70], talk: [112, 104], wander: [24, 200, 100, 150],
    rugs: [['H', 92, 96, 40, 96, 1], ['L', 20, 50, 72, 40, 1], ['R', 20, 50, 72, 40, 1]],
    props: [
      // the memory crystal on its dais, flanked by statues and candelabra
      ['crystal_big', 'H', 112, 78], ['f_statue', 'H', 34, 10], ['f_statue', 'H', 190, 10], ['banner_v', 'H', 70, 0], ['banner_v', 'H', 154, 0],
      ['candelabra_v', 'H', 60, 60], ['candelabra_v', 'H', 164, 60], ['s_flame_bowl', 'H', 78, 92], ['s_flame_bowl', 'H', 146, 92],
      // pews facing the crystal
      ['pew', 'H', 44, 130], ['pew', 'H', 180, 130], ['pew', 'H', 44, 166], ['pew', 'H', 180, 166], ['s_cushion', 'H', 112, 122],
      ['candles', 'H', 14, 96], ['candles', 'H', 210, 96], ['s_candles', 'H', 14, 186], ['s_candles', 'H', 210, 186], ['s_urn', 'H', 12, 44], ['s_urn', 'H', 212, 44], ['s_wreath', 'H', 112, 0],
      // archive of recovered memories
      ['scroll_rack', 'L', 26, 7], ['bookshelf', 'L', 76, 7], ['lectern', 'L', 54, 68], ['s_scroll_pot', 'L', 12, 142], ['s_books', 'L', 34, 146], ['s_candle_v', 'L', 98, 60], ['tablet', 'L', 92, 144],
      // reliquary chapel
      ['altar', 'R', 56, 10], ['s_lantern_v', 'R', 18, 16], ['s_lantern_v', 'R', 94, 16], ['reliquary', 'R', 56, 76], ['crystals', 'R', 96, 142], ['urn', 'R', 16, 140], ['s_cushion', 'R', 56, 136], ['column', 'R', 16, 60],
    ],
  },
};

// ---------------------------------------------------------------------------- assets
const crop = (src, x, y, w, h) => { const o = new Img(w, h); for (let j = 0; j < h; j++) o.d.set(src.d.subarray(((y + j) * src.w + x) * 4, ((y + j) * src.w + x + w) * 4), j * w * 4); return o; };
const emissive = (im, test) => { const e = new Img(im.w, im.h); let n = 0; for (let i = 0; i < im.d.length; i += 4) if (im.d[i + 3] && test([im.d[i], im.d[i + 1], im.d[i + 2]])) { e.d[i] = im.d[i]; e.d[i + 1] = im.d[i + 1]; e.d[i + 2] = im.d[i + 2]; e.d[i + 3] = 220; n++; } return n ? e : null; };
const sprite = (img, name) => { const L = LIT[name]; return { img, emi: L ? emissive(img, GLOW[L[0]]) : null, ax: img.w >> 1, ay: img.h - 1, w: img.w, h: img.h }; };

export async function loadFurniture() {
  const F = { props: {}, rooms: {} };
  let meta = null; try { meta = await (await fetch('/interior/interior.json')).json(); } catch (e) { meta = null; }
  const atlas = meta && await loadImg('/interior/atlas.png');
  if (atlas) {
    for (const [n, [x, y, w, h]] of Object.entries(meta.props)) F.props[n] = sprite(crop(atlas, x, y, w, h), n);
    for (const [id, rm] of Object.entries(meta.rooms)) {
      const shell = await loadImg(`/interior/shell_${id}.png`); if (!shell) continue;
      const pieces = {}; for (const p of rm.pieces) pieces['p:' + p.name] = sprite(crop(atlas, p.r[0], p.r[1], p.r[2], p.r[3]), 'p:' + p.name);
      F.rooms[id] = { shell, pieces };
    }
  }
  // two pieces of the first furniture pack are still in use (bed, wall tapestry)
  for (const [n, i] of [['bed', 6], ['tapestry', 13]]) { const im = await loadImg(`/interior/f${i}.png`); if (!im) continue; let y0 = im.h, y1 = 0, x0 = im.w, x1 = 0; for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.d[(y * im.w + x) * 4 + 3]) { if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x; } F.props[n] = sprite(crop(im, x0, y0, x1 - x0 + 1, y1 - y0 + 1), n); }
  return F;
}

// ---------------------------------------------------------------------------- map
// Tile layout: left wing | 2-tile partition | hall (14x12) | 2-tile partition | right wing, with the
// entry corridor running south out of the hall. Returns the map plus each room's floor rect (tiles).
export function buildInteriorMap(id) {
  const th = THEMES[id], WL = th.wings.L, WR = th.wings.R;
  const pad = Math.max(0, 40 - (2 * MX0 + WL.w + WR.w + HALL_W + 4)), mx = MX0 + (pad >> 1);   // narrower buildings sit centred on the 640px screen
  const hx = mx + WL.w + 2, w = Math.max(40, hx + HALL_W + 2 + WR.w + MX0), h = 23, cells = new Uint8Array(w * h).fill(WALL);
  const rooms = { H: { x: hx, y: HYF, w: HALL_W, h: HALL_H, sx: 0 }, L: { x: mx, y: HYF + WL.dy, w: WL.w, h: WL.h, sx: WL.sx }, R: { x: hx + HALL_W + 2, y: HYF + WR.dy, w: WR.w, h: WR.h, sx: WR.sx } };
  const open = (x0, y0, ww, hh) => { for (let y = y0; y < y0 + hh; y++) for (let x = x0; x < x0 + ww; x++) cells[y * w + x] = FLOOR; };
  for (const r of Object.values(rooms)) open(r.x, r.y, r.w, r.h);
  open(hx - 2, HYF + DOOR_ROW, 2, 2); open(hx + HALL_W, HYF + DOOR_ROW, 2, 2); // doorways through the partitions
  open(hx + 6, HYF + HALL_H, 2, 3); // entry corridor
  return { w, h, cells, seed: 31 + id.length * 7, interior: id, rooms: null, irooms: rooms, start: { cx: hx + 6.5, cy: HYF + HALL_H + 0.25 } };
}

function bake(map, th, shell) {
  const W = map.w * T, H = map.h * T, img = new Img(W, H), emi = new Img(W, H);
  const BEAM = ramp(['#1c0c08', '#5a2a14', '#9a4a20', '#c8682c', '#e8904a']), V = [7, 5, 9];
  const RUGS = [ramp(['#3a0f16', '#5c1820', '#7f2429', '#9e3834', '#c5a160']), ramp(['#1c1030', '#33204f', '#4b2f72', '#6a4496', '#c5a160']), ramp(['#0e2226', '#17383c', '#215052', '#2f6e6a', '#9fc7a0']), ramp(['#2a1c12', '#48301c', '#684528', '#8a6038', '#c9a868'])];
  const cell = (tx, ty) => (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h ? WALL : map.cells[ty * map.w + tx]);
  const cls = new Uint8Array(map.w * map.h), frow = new Int8Array(map.w * map.h);
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    const i = ty * map.w + tx;
    if (cell(tx, ty) !== WALL) { cls[i] = 2; continue; }
    let dd = 0; for (let k = 1; k <= 3; k++) { if (cell(tx, ty + k) !== WALL) { dd = k; break; } }
    if (dd) { cls[i] = 1; frow[i] = 3 - dd; } else cls[i] = 0;
  }
  const C = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx < 0 || ty < 0 || tx >= map.w || ty >= map.h ? 0 : cls[ty * map.w + tx]; };
  const rooms = Object.values(map.irooms), Hr = map.irooms.H;
  const S = (sx, sy) => { const i = (sy * shell.w + sx) * 4; return [shell.d[i], shell.d[i + 1], shell.d[i + 2]]; };
  const glow = th.light[2] > th.light[0] ? glowViolet : th.light[1] > th.light[0] ? glowTeal : glowWarm;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = C(x, y), tx = Math.floor(x / T), ty = Math.floor(y / T);
    let col = V;
    if (c === 2) {
      const r = rooms.find((q) => tx >= q.x && tx < q.x + q.w && ty >= q.y && ty < q.y + q.h);
      if (r) col = S(FX + r.sx * T + (x - r.x * T), FY + (y - r.y * T));
      else col = S(FX + mod(x - Hr.x * T, FW), FY + mod(y - Hr.y * T, FHT)); // doorways and the corridor continue the hall's floor
      // lift the boards a step so furniture legs and dark armour separate from them
      col = [Math.min(255, col[0] * 1.2 + 9), Math.min(255, col[1] * 1.2 + 7), Math.min(255, col[2] * 1.2 + 8)];
      if (!r && ty < HYF + HALL_H) {
        // a doorway threshold: short boards laid across the opening between two worn sill beams
        const lx = mod(x - Hr.x * T, 2 * T), dw = C(x - 1, y) !== 2 || C(x + 1, y) !== 2, edge = lx < 2 || lx >= 2 * T - 2, pl = Math.floor(y / 5), sh = 0.9 + 0.1 * ((pl * 7 + tx * 3) % 3) / 2;
        col = edge ? (lx === 0 || lx === 2 * T - 1 ? BEAM[1] : BEAM[3]) : y % 5 === 0 ? [44, 26, 18] : (lx * 3 + pl * 5) % 23 === 0 ? [70, 42, 26] : [116 * sh, 72 * sh, 42 * sh];
        if (dw) col = BEAM[0];
      }
      // contact shade where the floor meets our own walls
      let ao = 1;
      for (let k = 1; k <= 5; k++) if (C(x - k, y) === 0 || C(x + k, y) === 0) { ao = Math.min(ao, 0.62 + k * 0.075); break; }
      for (let k = 1; k <= 4; k++) if (C(x, y + k) === 0) { ao = Math.min(ao, 0.7 + k * 0.07); break; }
      if (!r) for (let k = 1; k <= 6; k++) if (C(x, y - k) === 1) { ao = Math.min(ao, 0.6 + k * 0.07); break; }
      if (ao < 1) col = [col[0] * ao, col[1] * ao, col[2] * ao];
    } else if (c === 1) {
      const fy = frow[ty * map.w + tx] * T + (y % T);
      const r = rooms.find((q) => tx >= q.x && tx < q.x + q.w && ty >= q.y - 3 && ty < q.y);
      if (r) col = S(FX + r.sx * T + (x - r.x * T), fy);
      else {
        // over a doorway: a panelled timber lintel (dark boards, a rail, and a heavy header beam on the opening)
        const lx = mod(x - Hr.x * T, 2 * T), bd = lx % 8, sh = 0.85 + 0.15 * ((Math.floor(x / 8) * 5) % 3) / 2;
        col = fy >= FACE - 7 ? BEAM[fy === FACE - 7 ? 4 : fy >= FACE - 2 ? 1 : fy === FACE - 4 ? 2 : 3]
          : lx < 3 || lx >= 2 * T - 3 ? BEAM[lx === 0 || lx === 2 * T - 1 ? 0 : 2]
          : fy === 22 || fy === 23 ? BEAM[fy === 22 ? 2 : 0]
          : bd === 0 ? [30, 16, 12] : bd === 1 ? [88 * sh, 50 * sh, 30 * sh] : [66 * sh, 36 * sh, 22 * sh];
        if (fy >= FACE - 7 && (lx === 5 || lx === 2 * T - 6) && fy > FACE - 6 && fy < FACE - 2) col = [226, 170, 104]; // peg heads
      }
      if (r && glow(col)) emi.set(x, y, col, 220);
      if (fy < 3) col = BEAM[fy === 0 ? 1 : fy === 1 ? 4 : 3];           // the timber beam that caps every wall face
      else if (fy === 3) col = [col[0] * 0.55, col[1] * 0.55, col[2] * 0.55];
      else if (fy >= FACE - 1) col = [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6];
    } else {
      let d = 9;
      for (let k = 1; k <= 7 && d === 9; k++) if (C(x, y + k) || C(x, y - k) || C(x + k, y) || C(x - k, y)) d = k;
      if (d <= 7) col = [BEAM[0], BEAM[2], BEAM[4], BEAM[3], BEAM[3], BEAM[2], BEAM[0]][d - 1];
    }
    img.set(x, y, col);
  }
  // rugs sized to the furniture groups they sit under
  for (const [rk, rx, ry, rw, rh, st] of th.rugs || []) {
    const r = map.irooms[rk], X0 = r.x * T + rx, Y0 = r.y * T + ry, P = RUGS[st];
    for (let j = -2; j < rh + 2; j++) for (let i = 0; i < rw; i++) {
      const x = X0 + i, y = Y0 + j; if (C(x, y) !== 2) continue;
      if (j < 0 || j >= rh) { if (i % 2 === 0) img.set(x, y, P[4]); continue; } // fringe
      const e = Math.min(i, rw - 1 - i, j, rh - 1 - j), u = Math.abs(((i + j) % 12) - 6), v = Math.abs(((i - j + 1200) % 12) - 6);
      let k = e < 1 ? 0 : e < 2 ? 4 : e < 3 ? 1 : e < 5 ? 3 : e < 6 ? 4 : (u === 0 || v === 0) ? 1 : (u + v) % 6 === 0 ? 4 : 2;
      const c0 = P[k], sh = 0.86 + 0.14 * ((x * 7 + y * 13) % 5) / 4; img.set(x, y, [c0[0] * sh, c0[1] * sh, c0[2] * sh]);
    }
  }
  // square post caps wherever the beams turn a corner
  for (let gy = 1; gy < map.h; gy++) for (let gx = 1; gx < map.w; gx++) {
    const a = cls[(gy - 1) * map.w + gx - 1] === 0, b = cls[(gy - 1) * map.w + gx] === 0, c2 = cls[gy * map.w + gx - 1] === 0, d2 = cls[gy * map.w + gx] === 0;
    const n = a + b + c2 + d2; if (n === 0 || n === 4 || (n === 2 && a === b) || (n === 2 && a === c2)) continue;
    const cx = gx * T, cy = gy * T;
    const ox = (a || c2) && !(b || d2) ? -4 : (b || d2) && !(a || c2) ? 4 : 0, oy = (a || b) && !(c2 || d2) ? -4 : (c2 || d2) && !(a || b) ? 4 : 0;
    for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
      const e = Math.max(Math.abs(i), Math.abs(j));
      img.set(cx + ox + i, cy + oy + j, e === 6 ? BEAM[0] : e === 5 ? BEAM[4] : e >= 3 ? BEAM[3] : e === 2 ? BEAM[1] : BEAM[2]);
    }
  }
  return { img, emi };
}

// ---------------------------------------------------------------------------- scene
export function setupInteriorScene(R, id, F, profile) {
  const map = buildInteriorMap(id), th = THEMES[id], pack = F.rooms[id] || { shell: new Img(256, 256), pieces: {} };
  const meshes = [], lights = [], solid = [], interact = [], anim = [], breakables = [];
  const base = bake(map, th, pack.shell);
  meshes.push(R.sprite(base.img, { emi: base.emi, x: 0, y: 0, ax: 0, ay: 0, layer: -1, sortY: 0 }));
  const light = (x, y, r, c, i, flicker = 0) => { const L = { x, y, r, c, i, base: i, flicker }; lights.push(L); return L; };
  const sh = {}, flames = {};
  const rm = map.irooms, ox = (k) => rm[k].x * T, oy = (k) => rm[k].y * T;
  for (const [name, rk, lx, ly] of th.props) {
    const s0 = name.startsWith('p:') ? pack.pieces[name] : F.props[name]; if (!s0 || !rm[rk]) continue;
    const lift = WALLP[name], wall = lift != null, x = ox(rk) + lx, y = wall ? oy(rk) + 1 : oy(rk) + ly;
    const s = wall ? { ...s0, ay: s0.ay + lift + 1, h: s0.h + lift } : s0;
    let shm = null;
    if (!wall) { const sw = Math.max(8, Math.round(s.w * 0.92)), si = sh[sw] || (sh[sw] = SP.shadowBlob(sw, Math.max(4, Math.round(sw / 3.6)))); shm = R.sprite(si, { kind: 2, x: x + Math.round(sw * 0.05), y, ax: sw >> 1, ay: si.h - 2 }); meshes.push(shm); }
    const m = R.sprite(s.img, { emi: s.emi, x, y, ax: s.ax, ay: s.ay, sortY: y }); meshes.push(m);
    // colliders: one circle for compact pieces, a row of circles along wide ones
    let col = null; const extra = [];
    if (!wall) {
      if (s.w <= 40) { col = [x, y - 2, Math.max(4, Math.min(12, s.w * 0.36))]; solid.push(col); }
      else { const n = Math.ceil(s.w / 20), step = (s.w - 16) / (n - 1); for (let k = 0; k < n; k++) { const c = [x - s.w / 2 + 8 + k * step, y - 3, 9]; if (k === 0) col = c; else extra.push(c); solid.push(c); } }
    }
    if (!BRK[name]) { const pm = name.startsWith('p:') ? (PIECE_MAT.find(([k]) => name.includes(k)) || [0, 'wood'])[1] : MAT[name] || 'wood'; BRK[name] = { hp: wall || s.h <= 32 ? 1 : s.w > 56 ? 3 : 2, mat: pm }; }
    const bk = makeBreakable(name, s, x, y, m, shm, col, false);
    if (bk) {
      bk.r = wall ? 9 : Math.max(5, Math.min(26, s.w * 0.42)); breakables.push(bk);
      // the extra circles of a wide piece vanish with it (their radius reads the breakable's state)
      for (const c of extra) { const r0 = c[2]; Object.defineProperty(c, 2, { get: () => (bk.broken ? -99 : r0) }); }
    }
    const L = LIT[name];
    if (L) { const l = light(x, y - L[4] - (wall ? lift : 0), L[1], COL[L[0]], L[2], L[3]); if (bk) bk.L = l; }
    const fl = FLAME[name];
    if (fl) { const key = fl[2] + 'x' + fl[3], fr = flames[key] || (flames[key] = SP.flameFrames(6, fl[2], fl[3], true)); const fm = R.sprite(fr[0], { kind: 1, x: x + fl[0], y: y + fl[1], ax: fl[2] >> 1, ay: fl[3] - 1, sortY: y + 0.5 }); meshes.push(fm); anim.push({ m: fm, frames: fr, rate: 10, off: (x * 7 + y) % 6 }); if (bk) bk.extra = [fm]; }
  }
  // light: a soft pool in each room, glowing windows on the hall's back wall, a warm spill at the door
  const Hr = rm.H;
  light((Hr.x + Hr.w / 2) * T, (Hr.y + Hr.h * 0.55) * T, 200, th.light, 0.34, 0.03);
  for (const k of ['L', 'R']) light((rm[k].x + rm[k].w / 2) * T, (rm[k].y + rm[k].h * 0.5) * T, 170, th.light, (th.wingLight || 0.36) + 0.16, 0.03);
  for (const r of Object.values(rm)) for (const wx of th.windows || []) { const lx = wx - r.sx * T; if (lx > 4 && lx < r.w * T - 4) light(r.x * T + lx, r.y * T - 22, 64, th.light, 0.7, 0.04); }
  const ex = (Hr.x + 7) * T, ey = (HYF + HALL_H + 2.4) * T;
  light(ex, ey - 8, 90, [1.0, 0.74, 0.5], 0.85, 0.03);
  const kx = ox('H') + th.keeper[0], ky = oy('H') + th.keeper[1];
  interact.push({ kind: 'building', id, x: ox('H') + th.talk[0], y: oy('H') + th.talk[1], r: 28, label: id === 'shrine' ? 'Commune' : 'Talk', keeper: true });
  interact.push({ kind: 'exit', x: ex, y: ey + 2, r: 20, label: 'Leave' });
  const wd = th.wander;
  return { map, anim, lights, meshes, solid, interact, breakables, camX: 0, camY: 0, hud: drawHud, town: true, interior: id, ambient: th.ambient,
    keeperAt: [kx, ky], wander: [ox('H') + wd[0], ox('H') + wd[1], oy('H') + wd[2], oy('H') + wd[3]], buildings: {} };
}
