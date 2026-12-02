// Drops: who drops what, and how often.
//
// Every dropping thing (an enemy, a crate, a chest) has a list of pools, and every pool is rolled
// when the thing dies. A pool holds droppers. With one dropper it simply tries it; with several it
// tries them in random order and stops at the first that succeeds. A dropper always gives its
// mandatory items, then succeeds with probability `p` and rolls its loot table `rolls` times; gear
// rolls a quality from the dropper's quality range and weight set.
//
// Enemy tuning follows the kit: pool 1 is the enemy's own table at 0.3 (0.2 for small mobs), pool 2
// is common 0.075-0.1, weapon 0.05, armor 0.05-0.1 and an area slot at 0.075.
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

// entries: kind, chance (a weight inside the table), amount range, and for gear the allowed slots.
// Contents lean the way the reference's do: an enemy's own table is what it is made of (vermin) or
// carries (the Choir: mostly a restorative, sometimes its weapon); the common table is mostly
// restoratives; crates and pots are mostly coin.
export const LOOT_TABLES = {
  Vermin: [{ kind: 'shard', chance: 45 }, { kind: 'orb', chance: 30 }, { kind: 'gold', chance: 25, amount: [3, 6] }],
  Choir: [{ kind: 'orb', chance: 60 }, { kind: 'gear', chance: 40, slots: ['weapon'] }],
  Carapax: [{ kind: 'shard', chance: 60, amount: [2, 4] }, { kind: 'gold', chance: 40, amount: [15, 30] }],
  Common: [{ kind: 'orb', chance: 53 }, { kind: 'potion', chance: 26 }, { kind: 'gold', chance: 21, amount: [6, 12] }],
  Weapon: [{ kind: 'gear', chance: 100, slots: ['weapon'] }],
  Armor: [{ kind: 'gear', chance: 100, slots: ['helm', 'chest', 'boots'] }],
  Gear: [{ kind: 'gear', chance: 100 }],
  // breakables
  Crate: [{ kind: 'gold', chance: 68, amount: [1, 20] }, { kind: 'orb', chance: 27 }, { kind: 'potion', chance: 5 }],
  Barrel: [{ kind: 'orb', chance: 50 }, { kind: 'gold', chance: 36, amount: [1, 6] }, { kind: 'potion', chance: 14 }],
  Jar: [{ kind: 'gold', chance: 71, amount: [1, 3] }, { kind: 'shard', chance: 29 }],
  Furniture: [{ kind: 'gold', chance: 100, amount: [1, 2] }],
  Coffin: [{ kind: 'gold', chance: 50, amount: [4, 9] }, { kind: 'shard', chance: 30 }, { kind: 'gear', chance: 20, slots: ['ring', 'amulet'] }],
  Hoard: [{ kind: 'shard', chance: 60, amount: [2, 4] }, { kind: 'potion', chance: 40 }],
};

// The second pool keeps the reference's four slots. Half of them are empty there: an empty dropper
// that wins the roll still ends the pool with nothing, which is what keeps gear scarce. Vermin have
// no area drop; the Choir carries no spare weapon and no area drop.
const none = (p) => ({ table: null, p });
// the common dropper only pays while the hero is short of a full flask belt (ctx.needy), as a
// conditional drop: a full belt blocks it instead of wasting the roll on a draught nobody can carry
const common = (p) => ({ table: 'Common', p, cond: (ctx) => ctx.needy !== false });
const gear = (table, p, weights) => ({ table, p, quality: [0, 3], weights });
export const DROPPERS = {
  biter: { pools: [[{ table: 'Vermin', p: 0.2 }], [common(0.075), gear('Weapon', 0.05), gear('Armor', 0.05), none(0.075)]] },
  imp: { pools: [[{ table: 'Vermin', p: 0.2 }], [common(0.075), gear('Weapon', 0.05), gear('Armor', 0.05), none(0.075)]] },
  spitter: { pools: [[{ table: 'Vermin', p: 0.3 }], [common(0.075), gear('Weapon', 0.05), gear('Armor', 0.05), none(0.075)]] },
  acolyte: { pools: [[{ table: 'Choir', p: 0.3, quality: [0, 3], weights: 'SlightlyImproved' }], [common(0.1), none(0.05), gear('Armor', 0.1, 'SlightlyImproved'), none(0.075)]] },
  penitent: { pools: [[{ table: 'Choir', p: 0.3, quality: [0, 3], weights: 'SlightlyImproved' }], [common(0.1), none(0.05), gear('Armor', 0.1, 'SlightlyImproved'), none(0.075)]] },
  cantor: { pools: [[{ table: 'Choir', p: 0.3, quality: [0, 3], weights: 'SlightlyImproved' }], [common(0.1), none(0.05), gear('Armor', 0.1, 'SlightlyImproved'), none(0.075)]] },
  // elites are the exception to scarcity: a piece of gear that is Rare or better, every time
  elite: { pools: [[{ table: 'Carapax', p: 1, rolls: [2, 3] }], [{ table: 'Gear', p: 1, quality: [2, 4], weights: 'Elite' }]] },
  carapax: { pools: [[{ table: 'Carapax', p: 1, rolls: [2, 3] }], [{ table: 'Gear', p: 1, quality: [2, 4], weights: 'Elite' }]] },
  warden: { pools: [[{ table: 'Carapax', p: 1, rolls: [2, 3] }], [{ table: 'Gear', p: 1, quality: [2, 4], weights: 'Elite' }]] },
};

// breakables use the placement rates of the reference: crates and barrels 0.5, pots 0.3, furniture 0.15
const crate = { pools: [[{ table: 'Crate', p: 0.5 }]] }, barrel = { pools: [[{ table: 'Barrel', p: 0.5 }]] };
const jar = { pools: [[{ table: 'Jar', p: 0.3 }]] };
const furniture = { pools: [[{ table: 'Furniture', p: 0.15 }]] };
export const PROP_DROPPERS = {
  crate, crateStack: crate, crates: crate, sacks: crate, barrel, barrels: barrel, bucket: barrel,
  jars: jar, brokenVat: jar, vat: jar, crystals: jar, jarShelf: jar, glassware: jar, urn: jar,
  table: furniture, chair: furniture, bookshelf: furniture, alchemyTable: furniture, cage: furniture, books: furniture, weapons: furniture, statue: furniture, brazier: furniture, violetBrazier: furniture, tank: furniture, machine: furniture, cauldron: furniture, lamp: furniture,
  coffin: { pools: [[{ table: 'Coffin', p: 0.5, quality: [0, 3], weights: 'SlightlyImproved' }]] },
  // A treasure chest always pays: coins and an orb, a piece of gear that is Rare or better, and usually
  // shards. This is deliberately richer than the reference's chests, which hold mostly food.
  chest: { pools: [
    [{ table: 'Gear', p: 1, quality: [2, 4], weights: 'Elite', mandatory: [{ kind: 'gold', amount: [18, 30] }, { kind: 'orb', amount: [1, 1] }] }],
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
  if (d.cond && !d.cond(ctx)) return false; // a conditional dropper can be blocked outright
  for (const m of d.mandatory || []) out.push({ kind: m.kind, amount: randInt(rnd, m.amount) });
  if (rnd() > d.p) return false;
  if (!d.table) return true; // an empty dropper still wins its pool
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
