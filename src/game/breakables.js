// Breakable props: every barrel, crate, chair, table, jar, cart and fence can be smashed. The prop's
// own sprite shatters into tumbling pixel chunks, with material-specific debris, dust and a punchy
// hit-stop. Non-lethal hits make the prop wobble and flash.
import { RGB } from '../art/palette.js';
import { PROP_DROPPERS, rollDrops } from './drops.js';
import { difficultyOf } from './spawns.js';
import { audio } from '../audio/audio.js';

// hp = hits to break; mat picks the debris look
export const BRK = {
  // dungeon (PixelLab prop pack + procedural)
  brokenVat: { hp: 1, mat: 'vat' }, vat: { hp: 3, mat: 'vat' }, alchemyTable: { hp: 2, mat: 'wood' }, cage: { hp: 2, mat: 'metal' },
  crateStack: { hp: 2, mat: 'wood' }, barrels: { hp: 1, mat: 'wood' }, candles: { hp: 1, mat: 'wax' }, bookshelf: { hp: 2, mat: 'paper' },
  coffin: { hp: 2, mat: 'wood' }, chest: { hp: 2, mat: 'wood', loot: true }, crystals: { hp: 1, mat: 'glass' }, statue: { hp: 3, mat: 'stone' },
  violetBrazier: { hp: 1, mat: 'metal' }, barrel: { hp: 1, mat: 'wood' }, crate: { hp: 1, mat: 'wood' }, brazier: { hp: 2, mat: 'metal' },
  // the Vat Depths lab pack
  tank: { hp: 4, mat: 'metal' }, machine: { hp: 3, mat: 'metal' }, jarShelf: { hp: 2, mat: 'glass' }, banner: { hp: 1, mat: 'paper' }, glassware: { hp: 1, mat: 'glass' },
  lamp: { hp: 1, mat: 'metal' }, cauldron: { hp: 2, mat: 'metal' }, sacks: { hp: 1, mat: 'hay' }, urn: { hp: 1, mat: 'stone' }, rubble: { hp: 1, mat: 'stone' }, bucket: { hp: 1, mat: 'water' },
  captiveVat: { hp: 3, mat: 'vat' }, captiveCage: { hp: 3, mat: 'metal' }, crackedWall: { hp: 3, mat: 'stone' },
  // town
  fence: { hp: 1, mat: 'wood' }, hay: { hp: 1, mat: 'hay' }, cart: { hp: 3, mat: 'wood' }, firewood: { hp: 1, mat: 'wood' }, bench: { hp: 2, mat: 'wood' },
  stall: { hp: 3, mat: 'wood' }, notice: { hp: 1, mat: 'paper' }, signpost: { hp: 1, mat: 'wood' }, waterbarrel: { hp: 1, mat: 'water' }, bush: { hp: 1, mat: 'plant' },
  fence2: { hp: 1, mat: 'wood' }, barrels: { hp: 2, mat: 'wood' }, cratestack: { hp: 2, mat: 'wood' }, sacks: { hp: 1, mat: 'hay' }, toadstools: { hp: 1, mat: 'plant' }, workbench: { hp: 3, mat: 'wood' },
  laundry: { hp: 1, mat: 'paper' }, handcart: { hp: 3, mat: 'wood' }, rack: { hp: 2, mat: 'metal' }, pots: { hp: 1, mat: 'stone' }, fishrack: { hp: 1, mat: 'wood' }, scarecrow: { hp: 1, mat: 'hay' },
  fern: { hp: 1, mat: 'plant' }, reeds: { hp: 1, mat: 'plant' }, wildflowers: { hp: 1, mat: 'plant' }, berrybush: { hp: 1, mat: 'plant' }, pumpkins: { hp: 1, mat: 'plant' }, cabbages: { hp: 1, mat: 'plant' },
  beehive: { hp: 1, mat: 'wood' }, signpost2: { hp: 1, mat: 'wood' }, tableset: { hp: 2, mat: 'wood' }, coop: { hp: 3, mat: 'wood' }, trough: { hp: 2, mat: 'water' }, planter: { hp: 2, mat: 'stone' },
  tallgrass: { hp: 1, mat: 'plant' }, flowers: { hp: 1, mat: 'plant' }, bucket: { hp: 1, mat: 'water' }, apples: { hp: 1, mat: 'hay' }, stool: { hp: 1, mat: 'wood' }, kindling: { hp: 1, mat: 'wood' }, jug: { hp: 1, mat: 'stone' },
  crateS: { hp: 1, mat: 'wood' }, sackS: { hp: 1, mat: 'hay' }, barrelS: { hp: 1, mat: 'wood' }, coalsack: { hp: 1, mat: 'stone' }, fishbasket: { hp: 1, mat: 'hay' }, hiderack: { hp: 1, mat: 'wood' }, ladder: { hp: 1, mat: 'wood' },
  haystack: { hp: 1, mat: 'hay' }, potioncrate: { hp: 1, mat: 'glass' }, target: { hp: 1, mat: 'hay' }, washtub: { hp: 1, mat: 'water' }, barrow: { hp: 2, mat: 'wood' }, herbs: { hp: 1, mat: 'plant' }, shroomB: { hp: 1, mat: 'plant' }, shroomR: { hp: 1, mat: 'plant' },
  // interiors
  table: { hp: 2, mat: 'wood' }, chair: { hp: 1, mat: 'wood' }, crates: { hp: 2, mat: 'wood' }, jars: { hp: 1, mat: 'glass' }, plant: { hp: 1, mat: 'plant' },
  books: { hp: 2, mat: 'paper' }, weapons: { hp: 2, mat: 'metal' },
};

export function makeBreakable(name, s, x, y, mesh, shadow, col, flip) {
  const d = BRK[name]; if (!d || !s || !s.img) return null;
  const h = s.h || s.img.h;
  return { name, x, y, r: col ? col[2] : 6, h, img: s.img, ax: s.ax, ay: s.ay, flip: !!flip, mesh, shadow, col, hp: d.hp, mat: d.mat, loot: !!d.loot, wob: 0, L: null };
}

const MAT = {
  wood: { deb: [[58, 34, 22], [92, 56, 34], [130, 84, 50], [160, 110, 66]], dust: [70, 56, 46], ramp: RGB.ember },
  metal: { deb: [[60, 60, 70], [96, 96, 108], [140, 140, 150]], dust: [50, 48, 56], ramp: RGB.ember },
  stone: { deb: [[60, 58, 66], [90, 88, 98], [120, 118, 128]], dust: [86, 82, 90], ramp: RGB.ember },
  glass: { deb: [[120, 230, 210], [200, 255, 245], [70, 160, 150]], dust: [60, 90, 92], ramp: RGB.teal },
  vat: { deb: [[120, 230, 210], [200, 255, 245], [70, 160, 150], [60, 66, 84]], dust: [60, 110, 108], ramp: RGB.teal, splash: true },
  paper: { deb: [[220, 210, 186], [190, 176, 150], [120, 70, 40]], dust: [80, 70, 60], ramp: RGB.ember, flutter: true },
  hay: { deb: [[220, 180, 80], [190, 150, 60], [150, 110, 40]], dust: [120, 100, 60], ramp: RGB.ember, flutter: true },
  plant: { deb: [[60, 130, 60], [90, 170, 70], [40, 90, 40], [100, 70, 40]], dust: [60, 70, 50], ramp: RGB.fungus, flutter: true },
  water: { deb: [[90, 60, 40], [130, 84, 50], [120, 170, 230]], dust: [70, 90, 120], ramp: RGB.teal, splash: true },
  wax: { deb: [[230, 220, 190], [200, 180, 150]], dust: [60, 50, 50], ramp: RGB.ember },
};

const rnd = (a, b) => a + Math.random() * (b - a);
const SND = { wood: 'brk_wood', glass: 'brk_glass', metal: 'brk_metal', stone: 'brk_stone', paper: 'brk_paper', hay: 'brk_plant', plant: 'brk_plant', water: 'brk_water', wax: 'brk_paper' };

// Strike every breakable that `test` accepts. Returns how many were hit.
export function hitBreakables(g, test, dirX, dirY, dmg = 1) {
  let n = 0;
  for (const b of g.breakables) {
    if (b.broken || !test(b)) continue;
    n++;
    if (b.onHit) { b.wob = 0.2; b.onHit(g, b, dirX, dirY); continue; }   // things that answer a blow without breaking (resonance stones)
    b.hp -= dmg;
    const M = MAT[b.mat] || MAT.wood, cy = b.y - Math.min(14, b.h * 0.5);
    if (b.hp <= 0) shatterProp(g, b, dirX, dirY);
    else {
      b.wob = 0.24; g.stop(0.03); g.addTrauma(0.06); audio.play(SND[b.mat] || 'brk_wood', { x: b.x, y: b.y, vol: 0.5, rate: 1.25 });
      g.P.gibs(b.x, b.y, 6, M.deb, 70); g.P.star(b.x, cy, Math.atan2(dirY, dirX), 6, M.ramp); g.P.smoke(b.x, b.y, 3, M.dust, 26);
    }
  }
  if (n) g.breakables = g.breakables.filter((b) => !b.broken);
  return n;
}

export function shatterProp(g, b, dirX, dirY) {
  const P = g.P, M = MAT[b.mat] || MAT.wood, big = b.h > 26 || b.r > 9;
  b.broken = true;
  audio.play(b.loot ? 'chest' : SND[b.mat] || 'brk_wood', b);
  g.remove(b.mesh); if (b.shadow) g.remove(b.shadow);
  if (b.col) { const i = g.S.solid.indexOf(b.col); if (i >= 0) g.S.solid.splice(i, 1); }
  for (const c of b.cols || []) { const i = g.S.solid.indexOf(c); if (i >= 0) g.S.solid.splice(i, 1); }
  if (b.L) g.dropLight(b.L);
  if (b.extra) for (const m of b.extra) m.visible = false;
  // the sprite itself bursts apart
  P.shatter(b.img, b.ax, b.ay, b.x, b.y, { dirX, dirY, power: big ? 1.1 : 0.95, min: big ? 5 : 4, max: big ? 8 : 6, flip: b.flip, life: 4.5, white: 0.05 });
  // material debris
  P.gibs(b.x, b.y, big ? 26 : 16, M.deb, big ? 120 : 95);
  if (M.flutter) for (let i = 0; i < (big ? 18 : 10); i++) { const a = rnd(0, 6.28), s = rnd(20, 60); P.add({ t: 'gib', x: b.x, y: b.y, z: rnd(6, b.h), vx: Math.cos(a) * s + dirX * 30, vy: Math.sin(a) * s * 0.6, vz: rnd(30, 70), g: 50, life: rnd(1.2, 2.2), col: M.deb[(Math.random() * M.deb.length) | 0], size: 1, drag: 2.5, flutter: true }); }
  if (b.mat === 'glass' || b.mat === 'metal' || b.mat === 'vat') P.sparks(b.x, b.y - b.h * 0.4, Math.atan2(dirY, dirX), big ? 16 : 10, M.ramp, 180, 1.4);
  if (M.splash) for (let i = 0; i < 14; i++) { const a = rnd(0, 6.28), s = rnd(30, 90); P.add({ t: 'spark', x: b.x, y: b.y, z: rnd(4, 12), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: rnd(40, 90), g: 300, life: rnd(0.4, 0.7), ramp: RGB.teal, drag: 1 }); }
  P.smoke(b.x, b.y, big ? 12 : 7, M.dust, big ? 50 : 38);
  P.shock(b.x, b.y, 2, big ? 26 : 18, 0.25, M.ramp, 2, 2);
  P.flash(b.x, b.y - b.h * 0.4, big ? 7 : 5, 0.08, M.ramp);
  g.pulse(b.x, b.y - 8, big ? 120 : 80, b.mat === 'glass' ? [0.4, 1, 0.9] : [1, 0.7, 0.4], big ? 1.2 : 0.8, 8);
  g.stop(big ? 0.07 : 0.05); g.addTrauma(big ? 0.28 : 0.18);
  // a little reward in the Spire: coins, sometimes a flask; chests spill properly
  if (b.onBreak) b.onBreak(g, b, dirX, dirY);
  if (g.mode !== 'town' && !b.captive) {
    // every prop type is a dropper (drops.js); chests always pay out
    const def = PROP_DROPPERS[b.name];
    if (def) for (const d of rollDrops(def, { level: g.floor, loot: difficultyOf(g.settings).loot })) g.giveDrop(b.x, b.y - 4, d);
  }
}

export function updateBreakables(g, dt) {
  for (const b of g.breakables) {
    if (b.wob <= 0) continue;
    b.wob = Math.max(0, b.wob - dt);
    const off = Math.round(Math.sin(b.wob * 70) * b.wob * 9);
    g.R.place(b.mesh, b.x + off, b.y, b.sortY ?? b.y, b.flip);
    const u = b.mesh.material.uniforms; if (u.flash) u.flash.value = b.wob > 0.17 ? 0.9 : 0;
    if (b.wob > 0.1) { b.mesh.scale.y = 0.9; } else b.mesh.scale.y = 1;
  }
}
