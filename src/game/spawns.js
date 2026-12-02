// Spawn tables: every camp on a floor comes from a spawn area on a chunk. An area has a size class
// and a chance; when the roll succeeds it takes one group, picked uniformly from the class's
// collection, and every enemy in the group spawns inside the area. Group sizes follow the kit:
// Small 3, Medium 4, Big 5.
//
// Groups never mix factions, as in the reference. The Choir fields a front-liner (penitent) with
// casters (acolytes) behind it; the vermin are swarms (biters), runners (imps) and spitters. An
// elite leads only two of the Choir's seven Big groups. `minFloor` holds a group back until deeper.
const P = 'penitent', A = 'acolyte', B = 'biter', I = 'imp', S = 'spitter', C = 'elite'; // an elite is a Choirmaster: an Acolyte with five times the life (the reference's elite caster)
export const SPAWN_COLLECTIONS = {
  Small: [
    { name: 'Novices', enemies: [P, A, A] }, { name: 'Lookouts', enemies: [A, A, A] }, { name: 'Flagellants', enemies: [P, P, A] },
    { name: 'Vermin', enemies: [B, B, B] }, { name: 'Skitterers', enemies: [B, B, S] }, { name: 'Runners', enemies: [I, I, S] },
    { name: 'Spit-nest', enemies: [S, S, B] }, { name: 'Pack', enemies: [I, B, B] },
  ],
  Medium: [
    { name: 'Choir Patrol', enemies: [P, P, A, A] }, { name: 'Vat-wardens', enemies: [P, A, A, A] }, { name: 'Choristers', enemies: [A, A, A, A] },
    { name: 'Brood', enemies: [S, S, B, B] }, { name: 'Swarm', enemies: [B, B, B, B] }, { name: 'Harriers', enemies: [I, I, B, B] },
    { name: 'Nest-guard', enemies: [I, S, S, B] }, { name: 'Coursers', enemies: [I, I, I, S] },
  ],
  // a custom collection, named by the spawn areas that use it: what hides in a storage nook
  Lurkers: [{ name: 'Nest', enemies: [B, B, B] }, { name: 'Ambushers', enemies: [I, I, B] }, { name: 'Spit-hole', enemies: [S, B, B] }],
  Big: [
    { name: 'Choir Cell', enemies: [P, P, A, A, A] }, { name: 'Firing Line', enemies: [P, A, A, A, A] }, { name: 'Procession', enemies: [P, P, P, A, A] },
    { name: 'Vigil', enemies: [P, P, A, A, A] }, { name: 'Cloister', enemies: [P, A, A, A, A] },
    { name: 'High Choir', enemies: [C, P, A, A, A], minFloor: 2 }, { name: 'Choirmaster', enemies: [C, A, A, A, A], minFloor: 2 },
    { name: 'Hatchery', enemies: [S, S, B, B, B] }, { name: 'Kennel', enemies: [I, I, I, B, B] }, { name: 'Warren', enemies: [I, I, S, S, B] },
    { name: 'Spit-pit', enemies: [S, S, S, B, B] }, { name: 'Tide', enemies: [B, B, B, B, B] }, { name: 'Hunt', enemies: [I, B, B, B, S] },
  ],
};

export const factionOf = (g) => (g.enemies.some((k) => k === 'penitent' || k === 'acolyte' || k === 'elite') ? 'choir' : 'vermin');
// a uniform pick from the size class; pass a faction to keep a whole room to one side
export function pickGroup(type, floor = 1, rnd = Math.random, faction = null) {
  const pool = (SPAWN_COLLECTIONS[type] || []).filter((g) => (g.minFloor || 1) <= floor && (!faction || factionOf(g) === faction));
  return pool.length ? pool[Math.floor(rnd() * pool.length)] : null;
}

// Difficulty presets (the kit's table): enemy life and damage percentages, how much gold a death
// costs, the XP percentage, and the loot setting that picks the quality weights (drops.js).
export const DIFFICULTY = {
  easy: { label: 'Easy', life: 60, damage: 60, deathPenalty: 0, xp: 75, loot: 'Normal' },
  normal: { label: 'Normal', life: 100, damage: 100, deathPenalty: 0, xp: 100, loot: 'Normal' },
  hard: { label: 'Hard', life: 150, damage: 130, deathPenalty: 10, xp: 120, loot: 'Boosted' },
  veryhard: { label: 'Very Hard', life: 300, damage: 200, deathPenalty: 25, xp: 200, loot: 'SignificantBoosted' },
};
export const DIFFICULTY_ORDER = ['easy', 'normal', 'hard', 'veryhard'];
export const difficultyOf = (settings) => DIFFICULTY[(settings && settings.difficulty) || 'normal'] || DIFFICULTY.normal;
