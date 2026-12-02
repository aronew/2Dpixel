// Drops: who drops what, and how often.
//
// Every dropping thing (an enemy, a crate, a chest) has a list of pools, and every pool is rolled
// when the thing dies. A pool holds droppers. With one dropper it simply tries it; with several it
// tries them in random order and stops at the first that succeeds. A dropper always gives its
// mandatory items, then succeeds with probability `p` and rolls its loot table `rolls` times; gear
// rolls a quality from the dropper's quality range and weight set.
//
// Enemy tuning follows the kit: pool 1 is the enemy's own table at 0.3 (0.2 for small mobs), pool 2
// is common 0.075-0.1, weapon 0.05, armor 0.05-0.1 and the area table 0.075.
import { rollItem } from './loot.js';

// Quality weights over Vaelora's rarities: Common, Magic, Rare, Epic, Legendary.
export const QUALITY_WEIGHTS = {
  Default: [7000, 2500, 750, 100, 1],
  SlightlyImproved: [35, 40, 10, 1, 0],
  Improved: [10, 40, 30, 2, 0],
  Elite: [0, 0, 60, 12, 1], // elites and chests of note: Rare at least, a sliver of Legendary
};
// The difficulty's loot setting moves a dropper's weight set up the ladder.
const LADDER = ['Default', 'SlightlyImproved', 'Improved'];
const STEP = { Normal: 0, Boosted: 1, SignificantBoosted: 2 };
export function weightSet(name = 'Default', loot = 'Normal') {
  const i = LADDER.indexOf(name);
  return QUALITY_WEIGHTS[i < 0 ? name : LADDER[Math.min(LADDER.length - 1, i + (STEP[loot] || 0))]];
}

// entries: kind, chance (a weight inside the table), amount range, and for gear the allowed slots
export const LOOT_TABLES = {
  // enemy materials
  Vermin: [{ kind: 'shard', chance: 40 }, { kind: 'orb', chance: 35 }, { kind: 'gold', chance: 25, amount: [4, 8] }],
  Choir: [{ kind: 'shard', chance: 50, amount: [1, 2] }, { kind: 'orb', chance: 30 }, { kind: 'gold', chance: 20, amount: [6, 12] }],
  Carapax: [{ kind: 'shard', chance: 60, amount: [2, 4] }, { kind: 'gold', chance: 40, amount: [15, 30] }],
  // shared tables
  Common: [{ kind: 'gold', chance: 45, amount: [8, 16] }, { kind: 'orb', chance: 30 }, { kind: 'potion', chance: 25 }],
  Weapon: [{ kind: 'gear', chance: 100, slots: ['weapon'] }],
  Armor: [{ kind: 'gear', chance: 100, slots: ['helm', 'chest', 'boots'] }],
  VatDepths: [{ kind: 'gear', chance: 45, slots: ['ring', 'amulet'] }, { kind: 'shard', chance: 40, amount: [1, 3] }, { kind: 'potion', chance: 15 }],
  Gear: [{ kind: 'gear', chance: 100 }],
  // breakables
  Crate: [{ kind: 'gold', chance: 70, amount: [2, 5] }, { kind: 'orb', chance: 14 }, { kind: 'shard', chance: 10 }, { kind: 'potion', chance: 4 }, { kind: 'gear', chance: 2 }],
  Jar: [{ kind: 'gold', chance: 55, amount: [1, 3] }, { kind: 'shard', chance: 25 }, { kind: 'orb', chance: 20 }],
  Furniture: [{ kind: 'gold', chance: 80, amount: [1, 4] }, { kind: 'orb', chance: 20 }],
  Coffin: [{ kind: 'gold', chance: 50, amount: [4, 9] }, { kind: 'shard', chance: 30 }, { kind: 'gear', chance: 20, slots: ['ring', 'amulet'] }],
  Hoard: [{ kind: 'shard', chance: 60, amount: [2, 4] }, { kind: 'potion', chance: 40 }],
};

const mob = (table, p, [common, weapon, armor, area], weights = 'Default') => ({ pools: [
  [{ table, p }],
  [{ table: 'Common', p: common }, { table: 'Weapon', p: weapon, quality: [0, 3], weights }, { table: 'Armor', p: armor, quality: [0, 3], weights }, { table: 'VatDepths', p: area, quality: [0, 3], weights }],
] });
export const DROPPERS = {
  biter: mob('Vermin', 0.2, [0.075, 0.05, 0.05, 0.075]),
  imp: mob('Vermin', 0.2, [0.075, 0.05, 0.05, 0.075]),
  spitter: mob('Vermin', 0.3, [0.075, 0.05, 0.05, 0.075]),
  acolyte: mob('Choir', 0.3, [0.1, 0.05, 0.1, 0.075]),
  penitent: mob('Choir', 0.3, [0.1, 0.05, 0.1, 0.075], 'SlightlyImproved'),
  carapax: { pools: [[{ table: 'Carapax', p: 1, rolls: [2, 3] }], [{ table: 'Gear', p: 1, quality: [2, 4], weights: 'Elite' }]] },
};

const crate = { pools: [[{ table: 'Crate', p: 0.5, quality: [0, 2] }]] };
const jar = { pools: [[{ table: 'Jar', p: 0.3 }]] };
const furniture = { pools: [[{ table: 'Furniture', p: 0.15 }]] };
export const PROP_DROPPERS = {
  crate, crateStack: crate, crates: crate, barrel: crate, barrels: crate,
  jars: jar, brokenVat: jar, vat: jar, crystals: jar,
  table: furniture, chair: furniture, bookshelf: furniture, alchemyTable: furniture, cage: furniture, books: furniture, weapons: furniture, statue: furniture, brazier: furniture, violetBrazier: furniture,
  coffin: { pools: [[{ table: 'Coffin', p: 0.5, quality: [0, 3], weights: 'SlightlyImproved' }]] },
  // a treasure chest always pays: coins and an orb, a piece of gear that is Magic or better, and usually shards
  chest: { pools: [
    [{ table: 'Gear', p: 1, quality: [1, 4], weights: 'Elite', mandatory: [{ kind: 'gold', amount: [18, 30] }, { kind: 'orb', amount: [1, 1] }] }],
    [{ table: 'Hoard', p: 0.8 }],
  ] },
};

const randInt = (rnd, [lo, hi]) => lo + Math.floor(rnd() * (hi - lo + 1));
export function rollQuality(range, weights, rnd = Math.random) {
  const [lo, hi] = range;
  if (!(lo >= 0 && lo <= hi && hi < weights.length)) return -1; // invalid quality range
  const w = weights.slice(lo, hi + 1), tot = w.reduce((a, b) => a + b, 0);
  if (tot <= 0) return lo;
  let r = rnd() * tot;
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return lo + i; }
  return hi;
}
function tryDrop(d, ctx, out) {
  const rnd = ctx.rnd;
  for (const m of d.mandatory || []) out.push({ kind: m.kind, amount: randInt(rnd, m.amount) });
  if (rnd() > d.p) return false;
  const table = LOOT_TABLES[d.table], tot = table.reduce((s, e) => s + e.chance, 0);
  for (let n = randInt(rnd, d.rolls || [1, 1]); n > 0; n--) {
    let r = rnd() * tot, entry = table[table.length - 1];
    for (const e of table) { r -= e.chance; if (r < 0) { entry = e; break; } }
    const amount = Math.max(1, randInt(rnd, entry.amount || [0, 0])); // a 0-0 range still gives 1
    if (entry.kind !== 'gear') { out.push({ kind: entry.kind, amount }); continue; }
    const quality = Math.max(0, rollQuality(d.quality || [0, 3], weightSet(d.weights, ctx.loot), rnd));
    out.push({ kind: 'item', quality, slots: entry.slots, item: ctx.makeItem ? ctx.makeItem(quality, entry.slots) : rollItem(ctx.level || 1, 0, 0, { rarity: quality, slots: entry.slots }) });
  }
  return true;
}
// Roll every pool of a dropper definition. ctx: { level, loot, rnd, makeItem }.
export function rollDrops(def, ctx = {}) {
  const c = { rnd: Math.random, ...ctx }, out = [];
  for (const pool of def.pools) {
    if (pool.length === 1) { tryDrop(pool[0], c, out); continue; }
    const order = pool.slice();
    while (order.length) { const d = order.splice(Math.floor(c.rnd() * order.length), 1)[0]; if (tryDrop(d, c, out)) break; }
  }
  return out;
}
