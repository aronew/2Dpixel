// Spawn tables: every camp on a floor comes from a spawn area on a chunk. An area has a size class
// and a chance; when the roll succeeds it takes one group, picked uniformly from the class's
// collection, and every enemy in the group spawns inside the area. Group sizes follow the kit:
// Small 3, Medium 4, Big 5. `minFloor` holds a group back until the Spire gets deeper.
export const SPAWN_COLLECTIONS = {
  Small: [
    { name: 'Vermin', enemies: ['biter', 'biter', 'biter'] },
    { name: 'Skitterers', enemies: ['biter', 'biter', 'spitter'] },
    { name: 'Lookouts', enemies: ['acolyte', 'imp', 'imp'] },
    { name: 'Spit-nest', enemies: ['spitter', 'spitter', 'biter'] },
    { name: 'Novices', enemies: ['acolyte', 'acolyte', 'imp'] },
    { name: 'Lone Penitent', enemies: ['penitent', 'imp', 'imp'], minFloor: 2 },
  ],
  Medium: [
    { name: 'Choir Patrol', enemies: ['acolyte', 'acolyte', 'imp', 'imp'] },
    { name: 'Flagellants', enemies: ['penitent', 'imp', 'imp', 'acolyte'] },
    { name: 'Brood', enemies: ['spitter', 'spitter', 'biter', 'biter'] },
    { name: 'Swarm', enemies: ['biter', 'biter', 'biter', 'biter'] },
    { name: 'Vat-wardens', enemies: ['penitent', 'acolyte', 'acolyte', 'spitter'] },
    { name: 'Twin Penitents', enemies: ['penitent', 'penitent', 'imp', 'imp'], minFloor: 2 },
  ],
  Big: [
    { name: 'Choir Cell', enemies: ['penitent', 'acolyte', 'acolyte', 'imp', 'imp'] },
    { name: 'Hatchery', enemies: ['spitter', 'spitter', 'biter', 'biter', 'biter'] },
    { name: 'Procession', enemies: ['penitent', 'penitent', 'acolyte', 'acolyte', 'spitter'] },
    { name: 'Kennel', enemies: ['imp', 'imp', 'imp', 'biter', 'biter'] },
    { name: 'Firing Line', enemies: ['acolyte', 'acolyte', 'acolyte', 'spitter', 'penitent'] },
    { name: 'Shell-guard', enemies: ['carapax', 'acolyte', 'acolyte', 'imp', 'imp'], minFloor: 2 },
  ],
};

export function pickGroup(type, floor = 1, rnd = Math.random) {
  const pool = (SPAWN_COLLECTIONS[type] || []).filter((g) => (g.minFloor || 1) <= floor);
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
