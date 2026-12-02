// Loot: rarity tiers, item bases, rolled affixes and derived player stats.
export const RARITY = [
  { name: 'Common', col: '#c4c0bf', rgb: [0.8, 0.78, 0.78], w: 55, affixes: 0 },
  { name: 'Magic', col: '#6fa8ff', rgb: [0.4, 0.6, 1.0], w: 28, affixes: 1 },
  { name: 'Rare', col: '#f2d24a', rgb: [1.0, 0.85, 0.3], w: 12, affixes: 2 },
  { name: 'Epic', col: '#c48af0', rgb: [0.75, 0.45, 1.0], w: 4, affixes: 3 },
  { name: 'Legendary', col: '#ff8c3a', rgb: [1.0, 0.55, 0.2], w: 1, affixes: 4 },
];

// icon = index into the PixelLab icon sheet (public/icons/iN.png)
export const BASES = [
  { name: 'Crystal Focus', slot: 'weapon', icon: 0, base: { dmg: 0.1 }, gun: 'repeater' },
  { name: 'Scatter Prism', slot: 'weapon', icon: 0, base: { dmg: 0.08 }, gun: 'scatter' },
  { name: 'Bone Lancer', slot: 'weapon', icon: 1, base: { dmg: 0.18 }, gun: 'lancer' },
  { name: 'Iron Repeater', slot: 'weapon', icon: 2, base: { fireRate: 0.15 }, gun: 'repeater' },
  { name: 'Arc Caster', slot: 'weapon', icon: 3, base: { crit: 0.05, dmg: 0.06 }, gun: 'arc' },
  { name: 'Horned Helm', slot: 'helm', icon: 4, base: { maxHp: 20 } },
  { name: 'Leather Cowl', slot: 'helm', icon: 5, base: { moveSpeed: 0.04, maxHp: 8 } },
  { name: 'Bone Crown', slot: 'helm', icon: 6, base: { crit: 0.04 } },
  { name: 'Iron Cap', slot: 'helm', icon: 7, base: { maxHp: 14 } },
  { name: 'Violet Plate', slot: 'chest', icon: 8, base: { maxHp: 40 } },
  { name: 'Studded Jerkin', slot: 'chest', icon: 9, base: { maxHp: 22, moveSpeed: 0.03 } },
  { name: 'Feather Cloak', slot: 'chest', icon: 10, base: { dashCd: 0.1, maxHp: 12 } },
  { name: 'Bronze Scale', slot: 'chest', icon: 11, base: { maxHp: 32, armor: 0.05 } },
  { name: 'Iron Greaves', slot: 'boots', icon: 12, base: { maxHp: 10, moveSpeed: 0.03 } },
  { name: 'Soft Boots', slot: 'boots', icon: 13, base: { moveSpeed: 0.07 } },
  { name: 'Winged Boots', slot: 'boots', icon: 14, base: { moveSpeed: 0.05, dashCd: 0.08 } },
  { name: 'Spiked Sabatons', slot: 'boots', icon: 15, base: { armor: 0.04, maxHp: 8 } },
  { name: 'Amethyst Band', slot: 'ring', icon: 16, base: { dmg: 0.06 } },
  { name: 'Ember Ring', slot: 'ring', icon: 17, base: { burn: 0.08 } },
  { name: 'Bone Ring', slot: 'ring', icon: 18, base: { lifeOnKill: 3 } },
  { name: 'Tide Ring', slot: 'ring', icon: 19, base: { fireRate: 0.06 } },
  { name: 'Watcher Amulet', slot: 'amulet', icon: 20, base: { crit: 0.05 } },
  { name: 'Amber Pendant', slot: 'amulet', icon: 21, base: { maxHp: 18 } },
  { name: 'Skull Talisman', slot: 'amulet', icon: 22, base: { critDmg: 0.25 } },
  { name: 'Moon Amulet', slot: 'amulet', icon: 23, base: { dashCd: 0.06, dmg: 0.04 } },
];

export const AFFIXES = [
  { key: 'dmg', label: (v) => `+${Math.round(v * 100)}% Anima damage`, roll: (L) => 0.05 + Math.random() * 0.05 * L },
  { key: 'fireRate', label: (v) => `+${Math.round(v * 100)}% fire rate`, roll: (L) => 0.04 + Math.random() * 0.03 * L },
  { key: 'crit', label: (v) => `+${Math.round(v * 100)}% crit chance`, roll: (L) => 0.03 + Math.random() * 0.02 * L },
  { key: 'critDmg', label: (v) => `+${Math.round(v * 100)}% crit damage`, roll: (L) => 0.15 + Math.random() * 0.1 * L },
  { key: 'maxHp', label: (v) => `+${Math.round(v)} maximum life`, roll: (L) => Math.round(10 + Math.random() * 8 * L) },
  { key: 'moveSpeed', label: (v) => `+${Math.round(v * 100)}% move speed`, roll: (L) => 0.03 + Math.random() * 0.02 * L },
  { key: 'dashCd', label: (v) => `-${Math.round(v * 100)}% dash cooldown`, roll: (L) => 0.05 + Math.random() * 0.03 * L },
  { key: 'lifeOnKill', label: (v) => `+${Math.round(v)} life on kill`, roll: (L) => Math.round(2 + Math.random() * 2 * L) },
  { key: 'burn', label: (v) => `${Math.round(v * 100)}% chance to ignite`, roll: (L) => 0.05 + Math.random() * 0.04 * L },
  { key: 'armor', label: (v) => `-${Math.round(v * 100)}% damage taken`, roll: (L) => 0.03 + Math.random() * 0.02 * L },
  { key: 'pierce', label: (v) => `Bolts pierce ${Math.round(v)} foe${v > 1 ? 's' : ''}`, roll: () => 1, rare: true },
  { key: 'multishot', label: (v) => `Fire ${Math.round(v)} extra bolt${v > 1 ? 's' : ''}`, roll: () => 1, rare: true },
];

export function rollRarity(bonus = 0) {
  const tot = RARITY.reduce((a, r, i) => a + r.w * (1 + bonus * i), 0);
  let x = Math.random() * tot;
  for (let i = 0; i < RARITY.length; i++) { x -= RARITY[i].w * (1 + bonus * i); if (x <= 0) return i; }
  return 0;
}

let uid = 1;
// opts.rarity fixes the rarity (the drop tables roll it themselves); opts.slots limits the item base
export function rollItem(level = 1, minRarity = 0, bonus = 0, opts = {}) {
  const bases = opts.slots ? BASES.filter((b) => opts.slots.includes(b.slot)) : BASES;
  const base = bases[Math.floor(Math.random() * bases.length)];
  const rarity = opts.rarity != null ? opts.rarity : Math.max(minRarity, rollRarity(bonus));
  const R = RARITY[rarity];
  const stats = {};
  const mult = 1 + (level - 1) * 0.15 + rarity * 0.1;
  for (const [k, v] of Object.entries(base.base)) stats[k] = typeof v === 'number' ? v * mult : v;
  const pool = AFFIXES.filter((a) => !a.rare || rarity >= 3);
  const affixes = [];
  for (let i = 0; i < R.affixes && pool.length; i++) {
    const a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    const v = a.roll(level + rarity * 0.5);
    affixes.push({ key: a.key, v });
    stats[a.key] = (stats[a.key] || 0) + v;
  }
  const prefix = rarity >= 4 ? 'Ascendant ' : rarity === 3 ? 'Oru\'Vex ' : rarity === 2 ? 'Gloamforged ' : rarity === 1 ? 'Runed ' : '';
  return { id: uid++, base, name: prefix + base.name, slot: base.slot, icon: base.icon, rarity, stats, affixes, level };
}

export function itemLines(it) {
  const out = [];
  const label = (k, v) => (AFFIXES.find((a) => a.key === k) || { label: () => `${k} ${v}` }).label(v);
  for (const [k, v] of Object.entries(it.base.base)) out.push({ text: label(k, it.stats[k] - (it.affixes.find((a) => a.key === k)?.v || 0) || v), col: '#c4c0bf' });
  for (const a of it.affixes) out.push({ text: label(a.key, a.v), col: '#9fd0ff' });
  return out;
}

export function itemScore(it) {
  const s = it.stats; return (s.dmg || 0) * 100 + (s.fireRate || 0) * 90 + (s.crit || 0) * 120 + (s.critDmg || 0) * 30 + (s.maxHp || 0) * 1.2 + (s.moveSpeed || 0) * 80 + (s.dashCd || 0) * 60 + (s.lifeOnKill || 0) * 4 + (s.burn || 0) * 80 + (s.armor || 0) * 150 + (s.pierce || 0) * 25 + (s.multishot || 0) * 40;
}

export const SLOTS = ['weapon', 'helm', 'chest', 'boots', 'ring', 'amulet'];

export function deriveStats(equip) {
  const s = { dmg: 0, fireRate: 0, crit: 0.1, critDmg: 1.2, maxHp: 0, moveSpeed: 0, dashCd: 0, lifeOnKill: 0, burn: 0, armor: 0, pierce: 0, multishot: 0 };
  for (const slot of SLOTS) { const it = equip[slot]; if (!it) continue; for (const [k, v] of Object.entries(it.stats)) s[k] = (s[k] || 0) + v; }
  return s;
}
