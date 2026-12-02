// Runs the floor generator over many seeds and reports failures and averages.
//   node tools/gen_check.mjs [seeds=300] [floor=1]      stats
//   node tools/gen_check.mjs --show 5 [floor]           print one floor as a tile map
import { generateFloor } from '../src/world/dungeon.js';

const args = process.argv.slice(2);
if (args[0] === '--show') {
  const m = generateFloor(Number(args[1] || 5), { floor: Number(args[2] || 1) });
  const mark = { start: 'S', exit: 'X', arena: 'A', treasure: 'T', quiet: 'Q', roam: 'r', nook: 'n' };
  console.log(`seed ${m.seed}  gen ${m.gen || 'rooms'}  attempts ${m.attempts}  camps ${(m.spawns || []).length}`);
  console.log(m.rooms.map((r) => `${r.role}:${r.chunk}`).join('  '));
  for (let y = 0; y < m.h; y++) {
    let row = '';
    for (let x = 0; x < m.w; x++) { const r = m.rooms.find((q) => q.cx === x && q.cy === y); const c = (m.spawns || []).find((q) => (q.x >> 4) === x && (q.y >> 4) === y); row += r ? mark[r.role] : c ? c.type[0].toLowerCase() : '.#~'[m.cells[y * m.w + x]]; }
    console.log(row);
  }
  process.exit(0);
}
const N = Number(args[0] || 300), floor = Number(args[1] || 1);
const warn = console.warn; let fallbacks = 0; console.warn = () => { fallbacks++; };
const sum = { attempts: 0, rooms: 0, camps: 0, enemies: 0, floorTiles: 0, paths: 0, nooks: 0, sumps: 0, ms: 0 }, roles = {}, chunks = {};
let worst = 0;
for (let seed = 1; seed <= N; seed++) {
  const t = performance.now(), m = generateFloor(seed * 7919 + floor * 977, { floor });
  sum.ms += performance.now() - t;
  if (m.gen !== 'chunks') continue;
  sum.attempts += m.attempts; worst = Math.max(worst, m.attempts); sum.rooms += m.rooms.length; sum.camps += m.spawns.length;
  sum.enemies += m.spawns.reduce((s, c) => s + c.enemies.length, 0);
  sum.floorTiles += m.cells.reduce((s, c) => s + (c === 0), 0);
  for (const r of m.rooms) roles[r.role] = (roles[r.role] || 0) + 1;
  for (const c of m.chunks) { chunks[c.name.replace(/_[01]{4}$/, '')] = (chunks[c.name.replace(/_[01]{4}$/, '')] || 0) + 1; if (c.role === 'path') sum.paths++; if (c.name.startsWith('Nook')) sum.nooks++; if (c.name === 'Sump') sum.sumps++; }
}
console.warn = warn;
const ok = N - fallbacks, avg = (v) => (v / ok).toFixed(2);
console.log(`floor ${floor}: ${N} seeds, ${fallbacks} fell back to the room generator, ${(sum.ms / N).toFixed(1)} ms per floor`);
console.log(`attempts avg ${avg(sum.attempts)} worst ${worst} | rooms ${avg(sum.rooms)} | corridor cells ${avg(sum.paths)} | walkable tiles ${avg(sum.floorTiles)}`);
console.log(`camps ${avg(sum.camps)} | roaming enemies ${avg(sum.enemies)} | nooks ${avg(sum.nooks)} | sumps ${avg(sum.sumps)}`);
console.log('rooms per floor by role:', Object.entries(roles).map(([k, v]) => `${k} ${(v / ok).toFixed(2)}`).join(', '));
console.log('chunks per floor:', Object.entries(chunks).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / ok).toFixed(2)}`).join(', '));
