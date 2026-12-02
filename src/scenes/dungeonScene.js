// Builds a playable Spire floor: bakes terrain for a generated map and dresses each room
// with lights and props using deterministic per-room rules.
import { makeBreakable } from '../game/breakables.js';
import { bakeGround, bakeWalls, T, WALL_H, FLOOR, WALL, cellAt } from '../art/terrain.js';
import * as SP from '../art/sprites.js';
import { mulberry32 } from '../art/rng.js';
import { drawHud } from '../render/hud.js';
import { faceCells } from '../world/dungeon.js';

export function setupDungeonScene(R, map, PR = null) {
  const rand = mulberry32(map.seed * 7 + 3);
  const ground = bakeGround(map);
  const meshes = [];
  meshes.push(R.sprite(ground, { x: 0, y: 0, ax: 0, ay: 0, layer: -1, sortY: 0, ctr: 0.72 }));
  for (const row of bakeWalls(map)) meshes.push(R.sprite(row.img, { x: 0, y: row.y0, ax: 0, ay: 0, sortY: row.sortY }));

  const anim = [], lights = [];
  const light = (x, y, r, c, i, flicker = 0) => { const L = { x, y, r, c, i, base: i, flicker }; lights.push(L); return L; };
  const flames = SP.flameFrames(6, 7, 11), bigFlames = SP.flameFrames(6, 11, 15, true);
  const shadow = SP.shadowBlob(12, 5), shadowL = SP.shadowBlob(18, 6);
  const solid = []; // prop colliders [x, y, r]
  const breakables = [];
  const shadowCache = {};
  const prop = (s, x, y, o = {}) => {
    let shm = null;
    if (!o.noShadow) {
      // contact shadow sized to the prop's footprint so tall props stay grounded
      const sw = Math.max(10, Math.min(40, Math.round((s.w || (o.big ? 18 : 12)) * 0.95))), key = sw;
      const img = shadowCache[key] || (shadowCache[key] = SP.shadowBlob(sw, Math.max(5, Math.round(sw / 3.2))));
      shm = R.sprite(img, { kind: 2, x: x + Math.round(sw * 0.06), y, ax: sw >> 1, ay: img.h - 2 }); meshes.push(shm);
    }
    const m = R.sprite(s.img, { emi: s.emi, x, y, ax: s.ax, ay: s.ay, flip: !!o.flip }); meshes.push(m);
    let col = null; if (o.collide) { col = [x, y - 2, o.collide]; solid.push(col); }
    const bk = makeBreakable(o.brk || s.name, s, x, y, m, shm, col, o.flip); if (bk) breakables.push(bk);
    return bk || m;
  };
  const isFloor = (tx, ty) => cellAt(map, tx, ty) === FLOOR;
  const clearAround = (tx, ty, r = 1) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!isFloor(tx + i, ty + j)) return false; return true; };

  // ---- wall torches and banners on exposed faces
  const torch = SP.wallTorch(), ban = SP.banner();
  let lastT = -99;
  for (const [tx, ty] of faceCells(map)) {
    const key = ty * 1000 + tx;
    if (tx - lastT < 5 && key - lastT < 5) continue;
    if (rand() < 0.16 && isFloor(tx, ty + 2)) {
      lastT = key;
      const x = tx * T + 8, y = (ty + 1) * T - 10;
      meshes.push(R.sprite(torch.img, { x, y, ax: torch.ax, ay: torch.ay, sortY: (ty + 1) * T + 1 }));
      const fm = R.sprite(flames[0], { kind: 1, x, y: y - 6, ax: 3, ay: 10, sortY: (ty + 1) * T + 2 }); meshes.push(fm);
      anim.push({ m: fm, frames: flames, rate: 9, off: tx });
      light(x, y - 8, 150, [1.0, 0.48, 0.18], 1.3, 0.12);
    } else if (rand() < 0.05) meshes.push(R.sprite(ban.img, { x: tx * T + 8, y: (ty + 1) * T - WALL_H + 3, ax: ban.ax, ay: 0, sortY: (ty + 1) * T + 1 }));
  }

  // ---- per-room dressing
  const br = SP.brazier();
  for (const r of map.rooms) {
    // treasure rooms: a lone chest on a candlelit dais, a quiet reward for exploring
    if (r.role === 'treasure' && PR && PR.chest) {
      const x = (r.cx + 0.5) * T, y = (r.cy + 0.5) * T + 6;
      prop(PR.chest, x, y, { big: true, collide: 9 });
      if (PR.candles) for (const [ox, oy] of [[-22, -6], [22, -6], [-14, 12], [14, 12]]) prop(PR.candles, x + ox, y + oy, { noShadow: true });
      light(x, y - 14, 150, [1.0, 0.72, 0.35], 1.3, 0.06);
    }
    // set pieces authored on the room's chunk (the vat the hero climbs out of, a shrine's statue...)
    const setAt = [];
    if (PR) for (const q of r.setPieces || []) {
      const d = PR[q.prop]; if (!d) continue;
      setAt.push([q.x, q.y]);
      const pb = prop(d, q.x, q.y, { big: d.r > 9, collide: d.r || 0, noShadow: d.name === 'candles' });
      if (d.light) pb.L = light(q.x, q.y - 12, d.light[3], d.light.slice(0, 3), d.light[4], d.flicker || 0.02);
    }
    const corners = [[r.x + 2, r.y + 2], [r.x + r.w - 3, r.y + 2], [r.x + 2, r.y + r.h - 2], [r.x + r.w - 3, r.y + r.h - 2]];
    // braziers flanking the room centre in bigger rooms
    if (r.big || rand() < 0.4) for (const dx of [-3, 3]) {
      const tx = r.cx + dx, ty = r.y + 2; if (!clearAround(tx, ty) || (r.doors || []).some(([ex, ey]) => Math.abs(ex - tx) <= 2 && Math.abs(ey - ty) <= 2)) continue;
      const x = tx * T + 8, y = ty * T + 12;
      const bz = prop(br, x, y, { big: true, collide: 5, brk: 'brazier' });
      const fm = R.sprite(bigFlames[0], { kind: 1, x, y: y - 12, ax: 5, ay: 14, sortY: y + 1 }); meshes.push(fm);
      anim.push({ m: fm, frames: bigFlames, rate: 10, off: tx });
      const bl = light(x, y - 14, 190, [1.0, 0.48, 0.16], 1.7, 0.1); if (bz.mesh) { bz.L = bl; bz.extra = [fm]; }
    }
    // themed clutter from the PixelLab prop pack: clusters hugging the north wall and corners
    if (PR) {
      const theme = r.theme || (r.isExit ? 'crypt' : r.role === 'nook' ? 'store' : ['lab', 'lab', 'crypt', 'store'][Math.floor(rand() * 4)]);
      const pool = Object.values(PR).filter((d) => d.themes.includes(theme)).sort(() => rand() - 0.5);
      const used = new Set();
      const wallPool = pool.filter((d) => d.wall), freePool = pool.filter((d) => !d.wall);
      const placed = setAt.slice();
      const tryPlace = (d, x, y) => {
        const tx = Math.floor(x / T), ty = Math.floor((y - 4) / T);
        if ((r.doors || []).some(([dx, dy]) => Math.abs(dx - tx) <= 2 && Math.abs(dy - ty) <= 2)) return false;
        if (!isFloor(tx, ty) || !isFloor(Math.floor((x - 8) / T), ty) || !isFloor(Math.floor((x + 8) / T), ty)) return false;
        if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 22)) return false;
        if (Math.abs(x / T - r.cx) < 2.5 && Math.abs(y / T - r.cy) < 2.5) return false; // keep centre lane clear
        placed.push([x, y]);
        const big = d.r > 9;
        const pb = prop(d, x, y, { big, collide: d.r || 0, noShadow: d.name === 'candles' });
        if (d.light) pb.L = light(x, y - 12, d.light[3], d.light.slice(0, 3), d.light[4], d.flicker || 0.02);
        return true;
      };
      // along the north wall: a run of 2-4 props
      const runs = 2 + Math.floor(rand() * 2);
      for (let k = 0; k < runs; k++) {
        let x = (r.x + 1.5 + rand() * (r.w - 4)) * T; let y = r.y * T + 20;
        if (r.open) { // an open room's north side may be open: find the wall there, or skip the run
          const tx = Math.floor(x / T); let ty = r.y - 1; while (ty < r.y + 4 && !isFloor(tx, ty)) ty++;
          if (ty === r.y - 1 || ty >= r.y + 4) continue;
          y = ty * T + 20 - T;
        }
        const n = 2 + Math.floor(rand() * 3);
        for (let i = 0; i < n; i++) {
          const pick = (rand() < 0.65 && wallPool.length ? wallPool : pool).filter((q) => !used.has(q.name));
          if (!pick.length) break;
          const d = pick[Math.floor(rand() * pick.length)];
          if (tryPlace(d, x, y)) { x += d.w + 2; if (d.name !== 'candles' && d.name !== 'rubble') used.add(d.name); } else x += 10;
        }
      }
      // corner clusters of 3
      for (const [cx, cy] of corners.sort(() => rand() - 0.5).slice(0, 3)) {
        const bx = cx * T + 8, by = cy * T + 14;
        for (let i = 0; i < 3; i++) { const d = freePool[Math.floor(rand() * freePool.length)] || pool[0]; tryPlace(d, bx + (i - 1) * 16 * (cx > r.cx ? -1 : 1), by + (i === 1 ? -8 : 0)); }
      }
    } else for (const [cx, cy] of corners.sort(() => rand() - 0.5).slice(0, 2)) {
      if (!isFloor(cx, cy)) continue;
      const x = cx * T + 8, y = cy * T + 12, k = rand();
      if (k < 0.5) { prop(SP.barrel((rand() * 99) | 0), x - 4, y, { collide: 5, brk: 'barrel' }); prop(SP.barrel((rand() * 99) | 0), x + 7, y + 5, { collide: 5, brk: 'barrel' }); prop(SP.crate((rand() * 99) | 0), x + 2, y + 12, { collide: 6, brk: 'crate' }); }
      else if (k < 0.8) prop(SP.rocks((rand() * 99) | 0), x, y, { big: true, collide: 7 });
      else prop(SP.bones((rand() * 99) | 0), x, y, { noShadow: true });
    }
    // the southern half: puddles, a drain grate and loose clusters so the arena floor reads as planned
    {
      const np = 1 + Math.floor(rand() * 2);
      for (let i = 0; i < np; i++) {
        const tx = r.x + 2 + Math.floor(rand() * (r.w - 4)), ty = r.y + Math.floor(r.h * 0.55) + Math.floor(rand() * (r.h * 0.4));
        if (!clearAround(tx, ty)) continue;
        meshes.push(R.sprite(SP.puddle((rand() * 999) | 0, 16 + Math.floor(rand() * 14), 7 + Math.floor(rand() * 4)), { kind: 2, x: tx * T + 8, y: ty * T + 8, ax: 11, ay: 4 }));
      }
      if (rand() < 0.5) { const tx = r.x + 3 + Math.floor(rand() * (r.w - 6)), ty = r.y + r.h - 3; if (clearAround(tx, ty)) meshes.push(R.sprite(SP.grate(), { kind: 2, x: tx * T + 8, y: ty * T + 8, ax: 7, ay: 4 })); }
      if (PR) {
        const free = Object.values(PR).filter((d) => ['rubble', 'crystals', 'candles', 'brokenVat', 'coffin', 'barrels'].includes(d.name));
        const nc = 1 + Math.floor(rand() * 2);
        for (let i = 0; i < nc; i++) {
          const tx = r.x + 2 + Math.floor(rand() * (r.w - 4)), ty = r.y + r.h - 2 - Math.floor(rand() * 2);
          if (!clearAround(tx, ty, 1) || (Math.abs(tx - r.cx) < 3) || (r.doors || []).some(([dx, dy]) => Math.abs(dx - tx) <= 2 && Math.abs(dy - ty) <= 2)) continue;
          const d = free[Math.floor(rand() * free.length)];
          const pb = prop(d, tx * T + 8, ty * T + 14, { big: d.r > 9, collide: d.r || 0, noShadow: d.name === 'candles' });
          if (d.light) pb.L = light(tx * T + 8, ty * T + 2, d.light[3], d.light.slice(0, 3), d.light[4], d.flicker || 0.02);
        }
      }
    }
    // open rooms are large and have few walls to hang light on: scatter standing lights and loose
    // clutter through the middle, roughly one cluster per 150 tiles
    if (PR && r.open) {
      const glow = ['crystals', 'violetBrazier', 'candles', 'brokenVat'], loose = ['rubble', 'barrels', 'crateStack', 'coffin', 'cage'];
      const n = Math.max(2, Math.round(r.w * r.h / 150)), put = [];
      for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
        const tx = r.x + 2 + Math.floor(rand() * (r.w - 4)), ty = r.y + 2 + Math.floor(rand() * (r.h - 4));
        if (!clearAround(tx, ty, 2) || put.some(([px, py]) => Math.hypot(px - tx, py - ty) < 7) || Math.hypot(tx - r.cx, ty - r.cy) < 3) continue;
        put.push([tx, ty]); i++;
        const x = tx * T + 8, y = ty * T + 12, g = PR[glow[Math.floor(rand() * glow.length)]];
        if (g) { const pb = prop(g, x, y, { big: g.r > 9, collide: g.r || 0, noShadow: g.name === 'candles' }); if (g.light) pb.L = light(x, y - 12, g.light[3] * 1.25, g.light.slice(0, 3), g.light[4], g.flicker || 0.02); }
        const d = PR[loose[Math.floor(rand() * loose.length)]];
        if (d && rand() < 0.7) prop(d, x + (rand() < 0.5 ? -18 : 18), y + 6, { big: d.r > 9, collide: d.r || 0 });
      }
    }
    // glowing fungus near the room edges
    const nf = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < nf; i++) {
      const tx = r.x + Math.floor(rand() * r.w), ty = rand() < 0.5 ? r.y + r.h - 1 : r.y + Math.floor(rand() * r.h);
      if (!isFloor(tx, ty)) continue;
      prop(SP.fungus((rand() * 99) | 0), tx * T + 8, ty * T + 14, { noShadow: true });
      light(tx * T + 8, ty * T + 8, 70, [1.0, 0.5, 0.18], 0.7, 0.03);
    }
    // scattered bones
    if (rand() < 0.6) { const tx = r.x + 2 + Math.floor(rand() * (r.w - 4)), ty = r.y + 2 + Math.floor(rand() * (r.h - 4)); if (isFloor(tx, ty)) prop(SP.bones((rand() * 99) | 0), tx * T, ty * T, { noShadow: true, flip: rand() < 0.5 }); }
  }

  // ---- corridors: alcoves hold candles and stores, plazas a violet brazier, so the way between
  // rooms is never a dark, empty walk
  if (PR) for (const c of map.corridors || []) {
    const put = (name, tx, ty, o = {}) => {
      const d = PR[name]; if (!d || !clearAround(Math.floor(tx), Math.floor(ty), 0)) return;
      const x = tx * T, y = ty * T + 6, pb = prop(d, x, y, { big: d.r > 9, collide: o.solid === false ? 0 : d.r || 0, noShadow: name === 'candles' });
      if (d.light) pb.L = light(x, y - 12, d.light[3], d.light.slice(0, 3), d.light[4], d.flicker || 0.02);
    };
    if (c.cut === 'Crossing') put('violetBrazier', c.x + 2.5, c.y + 2.6);
    else if (c.cut === 'Niche') {
      const pockets = [[1, 5, 1.8], [2, 8.2, 5], [4, 5, 8.2], [8, 1.8, 5]].filter(([bit]) => !(c.mask & bit));
      pockets.forEach(([, ox, oy], i) => put(i === 0 ? 'candles' : ['barrels', 'crateStack', 'crystals'][Math.floor(rand() * 3)], c.x + ox, c.y + oy));
    } else if (c.cut === 'Gallery' && rand() < 0.6) put('candles', c.x + 2.6, c.y + 2.6);
  }

  const water = []; for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (map.cells[y * map.w + x] === 2) water.push([x, y]);
  for (let k = 0; k < water.length; k += 6) { const [x, y] = water[k]; light(x * T + 8, y * T + 8, 40, [0.3, 0.55, 1.0], 0.25, 0.08); }
  return { water, map, anim, lights, meshes, solid, breakables, camX: 0, camY: 0, hud: drawHud };
}
