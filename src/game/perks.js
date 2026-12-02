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
  // ---- tagged cards: they play off the siphon, stagger, dash and skills
  { id: 'deepdraw', name: 'Deep Draw', desc: 'Siphons heal 50% more', icon: 54, tag: 'Siphon', apply: (s) => { s.siphon = (s.siphon || 0) + 0.5; } },
  { id: 'rupture', name: 'Rupture', desc: 'A siphon bursts, hurting everything near it', icon: 63, tag: 'Siphon', apply: (s) => { s.siphonNova = 1; }, max: 1 },
  { id: 'breaker', name: 'Breaker', desc: 'Enemies stagger 35% sooner', icon: 30, tag: 'Stagger', apply: (s) => { s.stagger = (s.stagger || 0) + 0.35; } },
  { id: 'cull', name: 'Cull the Reeling', desc: 'Staggered enemies take 50% more damage', icon: 22, tag: 'Stagger', apply: (s) => { s.stagDmg = (s.stagDmg || 0) + 0.5; } },
  { id: 'forked', name: 'Forked Light', desc: 'Critical bolts jump to another enemy', icon: 31, tag: 'Arc', apply: (s) => { s.critArc = (s.critArc || 0) + 1; }, max: 2 },
  { id: 'wildfire2', name: 'Catching Fire', desc: 'Burning enemies ignite those near them when they die', icon: 32, tag: 'Burn', apply: (s) => { s.burnSpread = 1; }, max: 1 },
  { id: 'razor', name: 'Razor Step', desc: 'Your dash cuts whatever you pass through', icon: 45, tag: 'Dash', apply: (s) => { s.dashDmg = (s.dashDmg || 0) + 18; } },
  { id: 'harvest', name: 'Harvest', desc: '+3 Anima on every kill', icon: 53, tag: 'Anima', apply: (s) => { s.animaKill = (s.animaKill || 0) + 3; } },
  { id: 'thrift', name: 'Thrift', desc: 'Skills cost 20% less Anima', icon: 57, tag: 'Anima', apply: (s) => { s.skillCost = Math.min(0.6, (s.skillCost || 0) + 0.2); }, max: 3 },
  { id: 'bladework', name: 'Bladework', desc: '+40% melee damage', icon: 30, tag: 'Melee', apply: (s) => { s.meleeDmg = (s.meleeDmg || 0) + 0.4; } },
  { id: 'heavyorb', name: 'Collapsing Prism', desc: 'Prism Orb detonation +50% damage', icon: 63, tag: 'Skill', apply: (s) => { s.orbDmg = (s.orbDmg || 0) + 0.5; } },
  { id: 'wind', name: 'Second Wind', desc: 'Once per level, a killing blow leaves you on 1 life', icon: 54, tag: 'Survival', apply: (s) => { s.secondWind = 1; }, max: 1 },
  { id: 'glass', name: 'Glass Prism', desc: 'CURSED: +45% damage, -35 maximum life', icon: 0, tag: 'Cursed', cursed: true, apply: (s) => { s.dmg += 0.45; s.maxHp -= 35; }, max: 1 },
  { id: 'price', name: 'Blood Price', desc: 'CURSED: +30% fire rate, draughts no longer heal', icon: 1, tag: 'Cursed', cursed: true, apply: (s) => { s.fireRate += 0.3; s.noPotion = 1; }, max: 1 },
];
export function rollPerks(taken, n = 3) {
  const pool = PERKS.filter((p) => !p.max || (taken.filter((t) => t === p.id).length < p.max));
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}
export function applyPerks(stats, taken) { for (const id of taken) { const p = PERKS.find((q) => q.id === id); if (p) p.apply(stats); } return stats; }
export const xpForLevel = (L) => Math.round(40 * Math.pow(1.35, L - 1));
