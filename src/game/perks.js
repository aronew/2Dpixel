// Level-up perks ("Echoes" of the Wanderer's stolen memories). Pick 1 of 3 on each level.
export const PERKS = [
  { id: 'edge', name: 'Honed Anima', desc: '+15% damage', icon: 30, apply: (s) => { s.dmg += 0.15; } },
  { id: 'haste', name: 'Quickened Pulse', desc: '+15% fire rate', icon: 57, apply: (s) => { s.fireRate += 0.15; } },
  { id: 'vigor', name: 'Lirien Vigor', desc: '+40 maximum life', icon: 54, apply: (s) => { s.maxHp += 40; } },
  { id: 'keen', name: 'Keen Eye', desc: '+8% crit chance', icon: 20, apply: (s) => { s.crit += 0.08; } },
  { id: 'cruel', name: 'Cruelty', desc: '+50% crit damage', icon: 22, apply: (s) => { s.critDmg += 0.5; } },
  { id: 'split', name: 'Split Prism', desc: 'Fire 1 extra bolt', icon: 1, apply: (s) => { s.multishot += 1; }, max: 2 },
  { id: 'pierce', name: 'Drilling Light', desc: 'Bolts pierce 1 more foe', icon: 0, apply: (s) => { s.pierce += 1; }, max: 3 },
  { id: 'wings', name: 'Dusk Wings', desc: '-20% dash cooldown, +5% speed', icon: 45, apply: (s) => { s.dashCd += 0.2; s.moveSpeed += 0.05; } },
  { id: 'ember', name: 'Ember Blood', desc: '+15% chance to ignite', icon: 32, apply: (s) => { s.burn += 0.15; } },
  { id: 'leech', name: 'Anima Leech', desc: '+4 life on kill', icon: 53, apply: (s) => { s.lifeOnKill += 4; } },
  { id: 'nova', name: 'Wildfire', desc: 'Ember Nova cooldown -30%', icon: 63, apply: (s) => { s.novaCd = (s.novaCd || 0) + 0.3; } },
  { id: 'lance', name: 'Riptide', desc: 'Tide Lance +60% damage', icon: 31, apply: (s) => { s.lanceDmg = (s.lanceDmg || 0) + 0.6; } },
];
export function rollPerks(taken, n = 3) {
  const pool = PERKS.filter((p) => !p.max || (taken.filter((t) => t === p.id).length < p.max));
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}
export function applyPerks(stats, taken) { for (const id of taken) { const p = PERKS.find((q) => q.id === id); if (p) p.apply(stats); } return stats; }
export const xpForLevel = (L) => Math.round(40 * Math.pow(1.35, L - 1));
