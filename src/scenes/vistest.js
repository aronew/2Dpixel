// Visual-target test scene: one hand-composed screen of a crypt courtyard, used to compare
// the art direction against reference screenshots before building the full game.
import { bakeGround, bakeWalls, T, WALL_H, FLOOR, WALL, PIT } from '../art/terrain.js';
import * as SP from '../art/sprites.js';
import { drawHud } from '../render/hud.js';

export function buildTestMap() {
  const w = 40, h = 24;
  const cells = new Uint8Array(w * h).fill(FLOOR);
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < w && y < h) cells[y * w + x] = v; };
  const rect = (x, y, rw, rh, v) => { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) set(x + i, y + j, v); };
  rect(0, 0, 40, 3, WALL);           // north wall
  rect(17, 0, 5, 3, FLOOR);          // doorway north
  rect(0, 0, 2, 24, WALL);           // west wall
  rect(38, 0, 2, 24, WALL);          // east wall
  rect(27, 7, 6, 3, WALL);           // ruined block
  rect(29, 10, 2, 1, WALL);
  rect(4, 14, 7, 5, WALL);           // raised section (unwalkable)
  rect(6, 19, 4, 2, WALL);
  rect(30, 16, 5, 3, WALL);          // raised section
  rect(8, 6, 3, 2, WALL);            // low wall stub
  return { w, h, cells, seed: 7 };
}

export function setupTestScene(R, opts = {}) {
  const map = buildTestMap();
  const ground = bakeGround(map);
  R.sprite(ground, { x: 0, y: 0, ax: 0, ay: 0, layer: -1, sortY: 0, ctr: 0.8 });
  for (const row of bakeWalls(map)) R.sprite(row.img, { x: 0, y: row.y0, ax: 0, ay: 0, sortY: row.sortY });

  const flames = SP.flameFrames(6, 7, 11);
  const bigFlames = SP.flameFrames(6, 11, 15, true);
  const anim = [];
  const lights = [];
  const light = (x, y, r, c, i, flicker = 0) => { const L = { x, y, r, c, i, base: i, flicker }; lights.push(L); return L; };

  const shadow = SP.shadowBlob(12, 5), shadowL = SP.shadowBlob(18, 6);
  const prop = (s, x, y, opts = {}) => {
    if (!opts.noShadow) R.sprite(opts.big ? shadowL : shadow, { kind: 2, x, y: y - 1, ax: (opts.big ? 9 : 6), ay: 3 });
    return R.sprite(s.img, { emi: s.emi, x, y, ax: s.ax, ay: s.ay, flip: !!opts.flip });
  };

  // ---- wall torches on the north wall face
  const torch = SP.wallTorch();
  for (const tx of [5, 12, 25, 33]) {
    const x = tx * T + 8, y = 3 * T - 10;
    R.sprite(torch.img, { x, y, ax: torch.ax, ay: torch.ay, sortY: 3 * T + 1 });
    const fm = R.sprite(flames[0], { kind: 1, x, y: y - 6, ax: 3, ay: 10, sortY: 3 * T + 2 });
    anim.push({ m: fm, frames: flames, rate: 9, off: tx });
    light(x, y - 8, 125, [1.0, 0.48, 0.18], 0.95, 0.12);
  }
  // banners
  const ban = SP.banner();
  for (const tx of [8, 29]) R.sprite(ban.img, { x: tx * T + 8, y: 3 * T - WALL_H + 3, ax: ban.ax, ay: 0, sortY: 3 * T + 1 });

  // ---- doorway glow (teal portal haze beyond)
  light(19.5 * T, 1 * T, 90, [0.25, 0.85, 0.8], 0.6, 0.05);

  // ---- braziers
  const br = SP.brazier();
  for (const [bx, by] of [[15, 9], [24, 9]]) {
    const x = bx * T, y = by * T;
    prop(br, x, y, { big: true });
    const fm = R.sprite(bigFlames[0], { kind: 1, x, y: y - 12, ax: 5, ay: 14, sortY: y + 1 });
    anim.push({ m: fm, frames: bigFlames, rate: 10, off: bx });
    light(x, y - 14, 175, [1.0, 0.48, 0.16], 1.45, 0.1);
  }

  // ---- props
  prop(SP.barrel(1), 3 * T + 4, 5 * T);
  prop(SP.barrel(2), 4 * T + 6, 5 * T + 6);
  prop(SP.crate(1), 2 * T + 12, 6 * T + 4);
  prop(SP.barrel(3), 35 * T + 2, 21 * T);
  prop(SP.crate(2), 36 * T + 4, 22 * T + 2);
  prop(SP.crate(3), 34 * T + 8, 22 * T + 8);
  prop(SP.rocks(1), 13 * T, 20 * T, { big: true });
  prop(SP.rocks(2), 26 * T, 13 * T, { big: true });
  prop(SP.bones(1), 21 * T, 18 * T, { noShadow: true });
  prop(SP.bones(2), 12 * T, 12 * T, { noShadow: true, flip: true });
  prop(SP.pillar(1), 14 * T, 5 * T, { big: true });
  prop(SP.pillar(2), 25 * T, 5 * T, { big: true });
  const ch = SP.chest();
  prop(ch, 31 * T, 12 * T + 4, { big: true });
  light(31 * T, 12 * T, 40, [1.0, 0.75, 0.3], 0.35, 0.05);

  // glowing fungus clusters
  for (const [fx, fy, s] of [[3, 12, 1], [12, 17, 2], [22, 22, 3], [35, 10, 4], [27, 19, 5]]) {
    prop(SP.fungus(s), fx * T, fy * T, { noShadow: true });
    light(fx * T, fy * T - 6, 56, [1.0, 0.5, 0.18], 0.45, 0.03);
  }

  if (opts.dynamic) return { map, anim, lights, camX: 0, camY: 4, hud: drawHud };
  // ---- player (center), weapon, bolt
  const pf = SP.playerFrames();
  const px = 18 * T, py = 14 * T;
  R.sprite(shadow, { kind: 2, x: px, y: py - 1, ax: 6, ay: 3 });
  const pl = R.sprite(pf.side[1].img, { emi: pf.side[1].emi, x: px, y: py, ax: pf.idleSide.ax, ay: pf.idleSide.ay });
  const gun = SP.gunSprite();
  R.sprite(gun.img, { emi: gun.emi, x: px + 2, y: py - 8, ax: gun.ax, ay: gun.ay, sortY: py + 1, rot: 0.08 });
  light(px, py - 10, 70, [0.45, 0.8, 0.85], 0.45, 0.0);    // character's lantern-ish rim light

  // bolt in flight + muzzle flash
  const bolt = SP.bolt();
  const bx = px + 70, by = py - 4;
  R.sprite(bolt, { kind: 1, x: bx, y: by, ax: 6, ay: 2, sortY: py + 2, rot: 0.08 });
  R.sprite(bolt, { kind: 1, x: bx - 30, y: by - 2.4, ax: 6, ay: 2, sortY: py + 2, rot: 0.08, alpha: 0.5 });
  light(bx, by, 80, [0.2, 1.0, 0.85], 0.8, 0.0);

  // ---- enemies
  const hf = SP.hollowFrames();
  for (const [ex, ey, fl] of [[24.5, 15.2, true], [27, 12.5, true], [22, 19.5, false], [10, 9.5, false]]) {
    const x = ex * T, y = ey * T;
    R.sprite(shadow, { kind: 2, x, y: y - 1, ax: 6, ay: 3 });
    const m = R.sprite(hf[0].img, { emi: hf[0].emi, x, y, ax: hf[0].ax, ay: hf[0].ay, flip: fl });
    anim.push({ m, frames: hf.map((f) => f.img), emis: hf.map((f) => f.emi), rate: 2.5, off: ex, R });
  }

  return { map, anim, lights, camX: 0, camY: 4, hud: drawHud };
}
