// Vaelora: hand-authored hub layout (tile grid), building definitions and upgrade data.
// The town climbs three walkable terraces from south to north (low farmland and riverside camp,
// the market terrace, the Spire terrace), split by stone retaining walls and joined by stairs.
// A stream springs from the northern cliff, falls over both walls and leaves through the south woods.
import { FLOOR, WALL, PIT } from '../art/terrain.js';
import { MAT } from '../art/townGround.js';
import { hash2 } from '../art/rng.js';

export const TOWN_W = 104, TOWN_H = 72;

// The four Kindred buildings you rebuild. Each level grants a bonus that carries into the Spire.
// cx = door column, by = the row just below the footprint (where the hero stands at the door).
export const BUILDINGS = [
  { id: 'forge', name: 'Ironbark Forge', keeper: 'Bram of the Ironbark', cx: 20, by: 33, sprite: 0, npc: 'smith',
    lines: ['Bring me Anima shards and I will temper that blade.', 'The Vexari fear good iron. Remember that.'],
    bonus: (L) => `+${L * 12}% Anima damage`, apply: (s, L) => { s.dmg += L * 0.12; } },
  { id: 'apothecary', name: 'Deep-Glow Apothecary', keeper: 'Ysolde of the Deep-Glow', cx: 86, by: 34, sprite: 1, npc: 'alchemist',
    lines: ['Mushroom light, steady hands. Drink, Wanderer.', 'The Blight-Tide is only Anima, poisoned. It can be cleansed.'],
    bonus: (L) => `+${L} healing draught${L > 1 ? 's' : ''}, +${L * 10}% potion strength`, apply: (s, L) => { s.potionCap = 3 + L; s.potionPower = 1 + L * 0.1; } },
  { id: 'tavern', name: 'The Rootling Hearth', keeper: 'Pip the Cook', cx: 22, by: 57, sprite: 2, npc: 'rootling',
    lines: ['Stew\'s on! Eat before you go back down there!', 'Every Rootling you save brings a new recipe home.'],
    bonus: (L) => `+${L * 35} maximum life`, apply: (s, L) => { s.maxHp += L * 35; } },
  { id: 'shrine', name: 'Hall of Memories', keeper: 'The Hall', cx: 86, by: 15, sprite: 3, npc: null,
    lines: ['The crystal hums with the memories you have recovered.', 'Morvath\'s voice, faint: "Climb, little Drifter. Remember."'],
    bonus: (L) => `+${L * 5}% crit chance, +${L * 15}% experience`, apply: (s, L) => { s.crit += L * 0.05; s.xpGain = 1 + L * 0.15; } },
];
// abandoned cottages that only dress the town (cx = centre column, by = row below the footprint)
export const COTTAGES = [{ cx: 36, by: 30, sprite: 0 }, { cx: 60, by: 52, sprite: 1 }, { cx: 10, by: 56, sprite: 2 }, { cx: 97, by: 41, sprite: 3 }, { cx: 33, by: 12, sprite: 1, flip: true }];
export const COSTS = [{ gold: 120, shards: 4 }, { gold: 320, shards: 12 }, { gold: 700, shards: 28 }];
export const MAX_LEVEL = 3;

// ---- fixed points other modules need (tile coordinates)
export const TOWN = {
  gate: [52, 8],          // the Spire portal stands here (high terrace)
  arrive: [52, 12],       // where the hero appears when coming home from the Spire
  wake: [52, 35],         // where a new game begins (market plaza, by the well)
  well: [52, 31],
  // stairs: x0, width, and which wall they climb ('A' = Spire terrace wall, 'B' = market terrace wall)
  stairs: [{ x0: 50, w: 4, wall: 'A' }, { x0: 26, w: 2, wall: 'A' }, { x0: 90, w: 2, wall: 'A' },
    { x0: 29, w: 3, wall: 'B' }, { x0: 51, w: 3, wall: 'B' }, { x0: 92, w: 2, wall: 'B' }],
  bridges: [13, 32, 56],  // top row of each two-row bridge over the stream
};

// first face row of each retaining wall, per column (the terrace above ends on the row before it)
const seg = (x, segs) => { for (const [x1, v] of segs) if (x < x1) return v; return segs[segs.length - 1][1]; };
const baseA = (x) => seg(x, [[18, 19], [42, 21], [62, 24], [76, 21], [104, 23]]);
const baseB = (x) => seg(x, [[36, 46], [62, 42], [80, 44], [104, 45]]);
// streambed centre column for a row
export const streamX = (y) => 68 + Math.round(Math.sin(y * 0.21) * 2 + Math.sin(y * 0.07 + 1) * 1.5) + (y > 46 ? Math.floor((y - 46) * 0.3) : 0);

export function buildTownMap() {
  const w = TOWN_W, h = TOWN_H;
  const cells = new Uint8Array(w * h).fill(FLOOR), mat = new Uint8Array(w * h).fill(MAT.GRASS), lvl = new Uint8Array(w * h);
  const rect = (arr, x, y, rw, rh, v) => { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) arr[Y * w + X] = v; } };
  const at = (arr, x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : arr[y * w + x]);

  // ---- terrace edges: the base lines step by a tile here and there so the walls are not ruler-straight
  const flat = (x) => TOWN.stairs.some((s) => x >= s.x0 - 2 && x <= s.x0 + s.w + 1) || (x > 61 && x < 82) || [18, 42, 62, 76, 36, 80].some((j) => Math.abs(x - j) < 3);
  const edgeA = new Int16Array(w), edgeB = new Int16Array(w);
  for (let x = 0; x < w; x++) {
    edgeA[x] = baseA(x) + (!flat(x) && hash2(Math.floor(x / 4), 3, 71) < 0.4 ? 1 : 0);
    edgeB[x] = baseB(x) + (!flat(x) && hash2(Math.floor(x / 5), 7, 72) < 0.4 ? 1 : 0);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) lvl[y * w + x] = y < edgeA[x] ? 2 : y < edgeB[x] ? 1 : 0;
  // wall faces: the two rows under a terrace edge
  for (let x = 0; x < w; x++) for (const e of [edgeA[x], edgeB[x]]) { rect(cells, x, e, 1, 2, WALL); rect(mat, x, e, 1, 2, MAT.FACE); }
  // side rims: a terrace tile whose east or west neighbour is lower is a solid stone kerb
  for (let y = 0; y < h; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (mat[i] === MAT.FACE) continue;
    if (lvl[i - 1] < lvl[i] || lvl[i + 1] < lvl[i]) { cells[i] = WALL; mat[i] = MAT.RIM; }
  }

  // ---- ground materials: cobbled plazas and worn dirt tracks (the baker rags their edges)
  const blob = (cx, cy, rx, ry, m) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2; if (d <= 1 && at(mat, x, y) === MAT.GRASS) mat[y * w + x] = m; } };
  const path = (pts, r, m) => { for (let k = 0; k < pts.length - 1; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2); for (let t = 0; t <= n; t++) { const px = x0 + (x1 - x0) * t / n, py = y0 + (y1 - y0) * t / n, rr = r * (0.8 + 0.4 * hash2(Math.round(px), Math.round(py), 73)); blob(px, py, rr, rr * 0.85, m); } } };
  // Spire terrace
  blob(52, 15.5, 8.5, 7.5, MAT.COBBLE);
  path([[60, 15], [66, 14.5], [74, 14.5], [80, 16.5], [86, 16.5]], 1.3, MAT.DIRT);       // to the Hall of Memories
  path([[44, 15], [36, 14], [26, 16], [22, 14]], 1.2, MAT.DIRT);                            // to the tarn
  path([[27, 16], [27, 20]], 1.1, MAT.DIRT); path([[86, 17], [91, 20], [91, 22]], 1.1, MAT.DIRT);
  // market terrace
  // the plaza is a ragged patch, not an ellipse: lobes of different sizes, a bite out of the south-west, a spur east
  blob(50.5, 31.6, 7.2, 4.6, MAT.COBBLE); blob(57.5, 34.2, 5.6, 3.6, MAT.COBBLE); blob(45, 30, 4.2, 2.6, MAT.COBBLE); blob(52, 27.5, 3, 2.2, MAT.COBBLE);
  blob(59.5, 30.2, 3.2, 1.8, MAT.COBBLE); blob(47.6, 35.6, 3.4, 1.8, MAT.COBBLE); blob(53.5, 36.6, 2.6, 1.6, MAT.COBBLE); blob(62.4, 35.2, 1.6, 1.2, MAT.COBBLE);
  path([[20, 34.5], [28, 35], [36, 34], [43, 33]], 1.4, MAT.DIRT);                          // forge road
  path([[27, 23], [26, 28], [22, 33]], 1.1, MAT.DIRT);
  path([[61, 33], [66, 33], [74, 33], [80, 35], [86, 35.5]], 1.4, MAT.DIRT);                // apothecary road
  path([[91, 25], [90, 30], [87, 35]], 1.1, MAT.DIRT);
  path([[30, 36], [30.5, 41], [30.5, 45]], 1.2, MAT.DIRT); path([[52.5, 37], [52.5, 41]], 1.5, MAT.COBBLE);
  path([[88, 36.5], [92, 40], [93, 44]], 1.1, MAT.DIRT);
  blob(20, 35, 4.5, 2.2, MAT.DIRT); blob(86, 36, 4.5, 2.2, MAT.DIRT);
  // low ground
  path([[30.5, 48], [28, 53], [23, 58.5]], 1.3, MAT.DIRT); blob(22, 59, 4.5, 2.2, MAT.DIRT);
  path([[52.5, 44], [52, 49], [52, 53]], 1.4, MAT.DIRT);
  path([[26, 59], [36, 60], [44, 58], [52, 54], [60, 56], [66, 57], [78, 57], [86, 55], [92, 53]], 1.3, MAT.DIRT);  // the low road
  path([[93, 47], [93, 52]], 1.1, MAT.DIRT);
  blob(92, 54, 6, 3.6, MAT.COBBLE);                                                          // the camp
  path([[52, 55], [52, 62], [52, 71]], 1.5, MAT.DIRT);                                       // the road out of town
  // farm plots
  rect(mat, 38, 62, 9, 4, MAT.SOIL); rect(mat, 57, 61, 8, 4, MAT.SOIL); rect(mat, 40, 50, 7, 3, MAT.SOIL);
  blob(86, 16.5, 4.5, 2, MAT.DIRT);

  // ---- stairs: cut through the wall face and one row back into the terrace above
  for (const s of TOWN.stairs) {
    const e = s.wall === 'A' ? edgeA[s.x0] : edgeB[s.x0]; s.y0 = e - 1;
    rect(cells, s.x0, e - 1, s.w, 3, FLOOR); rect(mat, s.x0, e - 1, s.w, 3, MAT.STAIR);
  }

  // ---- water: the tarn on the Spire terrace, the duck pond, and the stream with its falls
  const pool = (cx, cy, rx, ry) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1 && at(mat, x, y) !== MAT.FACE && at(mat, x, y) !== MAT.RIM && at(mat, x, y) !== MAT.FALL && at(mat, x, y) !== MAT.STAIR) { cells[y * w + x] = PIT; mat[y * w + x] = MAT.WATER; } };
  pool(15, 12.5, 6.2, 3.3); pool(10.5, 63, 5.2, 2.7);
  for (let y = 5; y < h; y++) {
    const sx = streamX(y);
    for (let x = sx - 1; x <= sx + 1; x++) {
      const i = y * w + x;
      if (mat[i] === MAT.FACE) { mat[i] = MAT.FALL; cells[i] = WALL; } else { mat[i] = MAT.WATER; cells[i] = PIT; }
    }
  }
  // plunge pools under each fall
  for (const e of [edgeA[67], edgeB[68]]) pool(streamX(e + 2) + 0.5, e + 3, 3.2, 1.6);
  // a stepping-stone ford on the low stream (the scene lays the stones)
  TOWN.fordStones = [];
  { const sx = streamX(62); for (let y = 62; y < 64; y++) for (let x = sx - 1; x <= sx + 1; x++) { cells[y * w + x] = FLOOR; if (y === 62) TOWN.fordStones.push([x + 0.5, 63.1]); } }
  // bridges
  TOWN.bridgeRects = [];
  for (const by of TOWN.bridges) {
    let x0 = w, x1 = 0;
    for (let y = by; y < by + 2; y++) for (let x = 55; x < 90; x++) if (mat[y * w + x] === MAT.WATER) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    x0 -= 1; x1 += 1;
    rect(cells, x0, by, x1 - x0 + 1, 2, FLOOR); rect(mat, x0, by, x1 - x0 + 1, 2, MAT.BRIDGE);
    TOWN.bridgeRects.push([x0, by, x1 - x0 + 1, 2]);
  }

  // ---- world rim: a raised, tree-covered plateau (solid) with a rock face along its south side
  const n1 = (i, s) => Math.sin(i * 0.37 + s) + Math.sin(i * 0.13 + s * 2.1) * 1.3 + Math.sin(i * 0.71 + s * 0.7) * 0.5;
  for (let x = 0; x < w; x++) {
    const nearGate = x > 43 && x < 61;
    const top = nearGate ? 4 : Math.round(4.6 + n1(Math.floor(x / 2), 1.7) * 1.2);
    const bot = Math.round(2.6 + n1(Math.floor(x / 2), 4.1) * 0.9);
    rect(cells, x, 0, 1, top, WALL); rect(mat, x, 0, 1, top, MAT.FOREST);
    const sx = streamX(top);
    if (Math.abs(x - sx) > 1) { rect(cells, x, top, 1, 1, WALL); rect(mat, x, top, 1, 1, MAT.CLIFF); } else { rect(cells, x, top, 1, 1, WALL); rect(mat, x, top, 1, 1, MAT.FALL); }
    if (Math.abs(x - streamX(h - 2)) > 2 && Math.abs(x - 51.5) > 2.6) { rect(cells, x, h - bot, 1, bot, WALL); rect(mat, x, h - bot, 1, bot, MAT.FOREST); }
  }
  for (let y = 0; y < h; y++) {
    const l = Math.round(3 + n1(Math.floor(y / 2), 2.9) * 1.0), r = Math.round(3 + n1(Math.floor(y / 2), 6.3) * 1.0);
    rect(cells, 0, y, l, 1, WALL); rect(mat, 0, y, l, 1, MAT.FOREST);
    rect(cells, w - r, y, r, 1, WALL); rect(mat, w - r, y, r, 1, MAT.FOREST);
  }

  // ---- footprints
  for (const b of BUILDINGS) rect(cells, b.cx - 4, b.by - 4, 8, 4, WALL);
  for (const c of COTTAGES) rect(cells, c.cx - 3, c.by - 3, 6, 3, WALL);
  rect(cells, TOWN.gate[0] - 4, 5, 8, 3, WALL);                 // the Spire arch
  rect(cells, TOWN.well[0] - 1, TOWN.well[1] - 1, 2, 1, WALL);  // the well
  return { w, h, cells, mat, lvl, edgeA, edgeB, stairs: TOWN.stairs, bridgeRects: TOWN.bridgeRects, fordStones: TOWN.fordStones, buildings: BUILDINGS, arrive: TOWN.arrive, wake: TOWN.wake, seed: 11, town: true, rooms: null, start: { cx: TOWN.wake[0], cy: TOWN.wake[1] } };
}
