// Vaelora: hand-authored town layout (tile grid), building definitions and upgrade data.
import { FLOOR, WALL } from '../art/terrain.js';
import { MAT } from '../art/townGround.js';

export const TOWN_W = 64, TOWN_H = 46;

// The four Kindred buildings you rebuild. Each level grants a bonus that carries into the Spire.
export const BUILDINGS = [
  { id: 'forge', name: 'Ironbark Forge', keeper: 'Bram of the Ironbark', cx: 13, by: 19, sprite: 0, npc: 'smith',
    lines: ['Bring me Anima shards and I will temper that blade.', 'The Vexari fear good iron. Remember that.'],
    bonus: (L) => `+${L * 12}% Anima damage`, apply: (s, L) => { s.dmg += L * 0.12; } },
  { id: 'apothecary', name: 'Deep-Glow Apothecary', keeper: 'Ysolde of the Deep-Glow', cx: 51, by: 19, sprite: 1, npc: 'alchemist',
    lines: ['Mushroom light, steady hands. Drink, Wanderer.', 'The Blight-Tide is only Anima, poisoned. It can be cleansed.'],
    bonus: (L) => `+${L} healing draught${L > 1 ? 's' : ''}, +${L * 10}% potion strength`, apply: (s, L) => { s.potionCap = 3 + L; s.potionPower = 1 + L * 0.1; } },
  { id: 'tavern', name: 'The Rootling Hearth', keeper: 'Pip the Cook', cx: 13, by: 34, sprite: 2, npc: 'rootling',
    lines: ['Stew\'s on! Eat before you go back down there!', 'Every Rootling you save brings a new recipe home.'],
    bonus: (L) => `+${L * 35} maximum life`, apply: (s, L) => { s.maxHp += L * 35; } },
  { id: 'shrine', name: 'Hall of Memories', keeper: 'The Hall', cx: 51, by: 34, sprite: 3, npc: null,
    lines: ['The crystal hums with the memories you have recovered.', 'Morvath\'s voice, faint: "Climb, little Drifter. Remember."'],
    bonus: (L) => `+${L * 5}% crit chance, +${L * 15}% experience`, apply: (s, L) => { s.crit += L * 0.05; s.xpGain = 1 + L * 0.15; } },
];
export const COSTS = [{ gold: 120, shards: 4 }, { gold: 320, shards: 12 }, { gold: 700, shards: 28 }];
export const MAX_LEVEL = 3;

export function buildTownMap() {
  const w = TOWN_W, h = TOWN_H;
  const cells = new Uint8Array(w * h).fill(FLOOR), mat = new Uint8Array(w * h).fill(MAT.GRASS);
  const rect = (arr, x, y, rw, rh, v) => { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) arr[Y * w + X] = v; } };
  // world rim: a raised forest plateau with a stepped, irregular edge (solid)
  const n1 = (i, s) => { const a = Math.sin(i * 0.37 + s) + Math.sin(i * 0.13 + s * 2.1) * 1.3 + Math.sin(i * 0.71 + s * 0.7) * 0.5; return a; };
  for (let x = 0; x < w; x++) {
    const nearGate = x > 22 && x < 42;
    const top = nearGate ? 3 : Math.round(4.5 + n1(Math.floor(x / 2), 1.7) * 1.4);
    const bot = Math.round(2.5 + n1(Math.floor(x / 2), 4.1) * 1.0);
    rect(cells, x, 0, 1, top, WALL); rect(mat, x, 0, 1, top, MAT.FOREST);
    rect(cells, x, h - bot, 1, bot, WALL); rect(mat, x, h - bot, 1, bot, MAT.FOREST);
  }
  for (let y = 0; y < h; y++) {
    const l = Math.round(3 + n1(Math.floor(y / 2), 2.9) * 1.1), r = Math.round(3 + n1(Math.floor(y / 2), 6.3) * 1.1);
    rect(cells, 0, y, l, 1, WALL); rect(mat, 0, y, l, 1, MAT.FOREST);
    rect(cells, w - r, y, r, 1, WALL); rect(mat, w - r, y, r, 1, MAT.FOREST);
  }
  // dirt clearing around the Spire gate, plank approach, brick roads, plaza
  rect(mat, 27, 7, 10, 6, MAT.DIRT);
  rect(mat, 30, 11, 4, 5, MAT.PLANK);
  rect(mat, 30, 16, 4, 3, MAT.BRICK);
  rect(mat, 24, 18, 16, 10, MAT.PLAZA);
  rect(mat, 5, 22, 54, 2, MAT.BRICK);   // main east-west road
  rect(mat, 5, 36, 54, 2, MAT.BRICK);   // south road
  rect(mat, 31, 28, 2, 16, MAT.BRICK);  // road out of town (south)
  // door spurs: dirt aprons in front of each building + short brick links to the roads
  for (const b of BUILDINGS) {
    rect(mat, b.cx - 3, b.by, 6, 2, MAT.DIRT);
    if (b.by < 22) rect(mat, b.cx - 1, b.by, 2, 22 - b.by, MAT.BRICK);
    else rect(mat, b.cx - 1, b.by, 2, 36 - b.by, MAT.BRICK);
    rect(cells, b.cx - 4, b.by - 4, 8, 4, WALL); // building footprint
  }
  // farm fields and pond
  rect(mat, 20, 39, 8, 4, MAT.SOIL); rect(mat, 36, 39, 8, 4, MAT.SOIL);
  rect(mat, 4, 39, 8, 5, MAT.WATER); rect(cells, 4, 39, 8, 5, WALL);
  rect(mat, 52, 39, 7, 4, MAT.DIRT);
  // Spire gate footprint (the arch) with an open portal mouth handled as an interactable
  rect(cells, 28, 5, 8, 3, WALL);
  // well in the plaza
  rect(cells, 31, 21, 2, 1, WALL);
  return { w, h, cells, mat, seed: 11, town: true, rooms: null, start: { cx: 32, cy: 26 } };
}
