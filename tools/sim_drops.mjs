// Monte-Carlo run of the drop pipeline (src/game/drops.js) so rates can be compared with the
// target economy.
//   node tools/sim_drops.mjs [kills=100000] [loot=Normal|Boosted|SignificantBoosted]
import { DROPPERS, PROP_DROPPERS, rollDrops } from '../src/game/drops.js';
import { RARITY } from '../src/game/loot.js';

const N = Number(process.argv[2] || 100000), loot = process.argv[3] || 'Normal';
const makeItem = (quality, slots) => ({ rarity: quality, slot: slots ? slots[0] : 'any' });
function sim(name, def) {
  const c = { any: 0, gold: 0, coins: 0, shard: 0, orb: 0, potion: 0, item: 0 }, q = RARITY.map(() => 0);
  for (let i = 0; i < N; i++) {
    const drops = rollDrops(def, { loot, makeItem });
    if (drops.length) c.any++;
    for (const d of drops) { if (d.kind === 'gold') { c.gold++; c.coins += d.amount; } else if (d.kind === 'item') { c.item++; q[d.quality]++; } else c[d.kind] += d.amount; }
  }
  const pct = (v) => (100 * v / N).toFixed(1).padStart(5) + '%';
  console.log(`${name.padEnd(10)} drops ${pct(c.any)} | gear ${pct(c.item)} | shards/kill ${(c.shard / N).toFixed(3)} | orbs ${pct(c.orb)} | potions ${pct(c.potion)} | bonus gold/kill ${(c.coins / N).toFixed(2)} | quality ${q.map((v, i) => RARITY[i].name[0] + ' ' + (c.item ? (100 * v / c.item).toFixed(1) : '0.0')).join('  ')}`);
}
console.log(`${N} rolls each, loot setting ${loot} (every kill also pays its coins, not counted here)`);
for (const [k, def] of Object.entries(DROPPERS)) sim(k, def);
console.log('--- breakables');
for (const k of ['crate', 'barrel', 'jars', 'table', 'coffin', 'chest']) sim(k, PROP_DROPPERS[k]);
