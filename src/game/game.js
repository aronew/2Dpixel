// Core twin-stick game: player, aim, Anima bolts, wing-dash, enemies with attacks,
// and the "juice" layer: hit-stop, trauma shake, particles, damage numbers, light pulses.
import { hitBreakables, updateBreakables } from './breakables.js';
import { T, WALL, cellAt } from '../art/terrain.js';
import { Img } from '../art/img.js';
import * as SP from '../art/sprites.js';
import { RGB } from '../art/palette.js';
import { framesFor } from '../art/sheets.js';
import { Particles } from '../render/particles.js';
import { text, textOutlined, drawStinger, drawReading } from '../render/hud.js';
import { stairSprite, doorSprite, spikeFrames, arrowSprites } from '../scenes/dungeonScene.js';
import { rollItem, deriveStats, itemScore, RARITY } from './loot.js';
import { DROPPERS, rollDrops } from './drops.js';
import { pickGroup, difficultyOf, DIFFICULTY_ORDER } from './spawns.js';
import { drawInventory, drawPause, drawPerks as drawPerkCards, drawBuildingPanel, prompt as drawPrompt, PAUSE_ITEMS } from '../render/menus.js';
import { T as UT, PAL } from '../render/ui.js';
import { rollPerks, applyPerks, xpForLevel, PERKS } from './perks.js';
import { BUILDINGS, COSTS, MAX_LEVEL } from '../world/town.js';
import { ALCHEMIST, bossUpdate, makeFlask, updateFlasks, clearBossEffects } from './boss.js';
import { audio } from '../audio/audio.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const LANCE = [[6, 40, 52], [10, 78, 92], [16, 128, 138], [28, 176, 172], [70, 226, 208], [225, 255, 248]];
// Memory fragments recovered from Anima Shards (drawn from docs/LORE.md, told in the second person)
const MEMORIES = [
  ['Cold glass against your palms. Teal light. A tube in your chest.', 'A voice beyond the vat: "This one still fights. Drain it slowly."', 'You did not stop fighting. You are not stopping now.'],
  ['Ash dunes at dusk. A caravan of grey wings folding against the wind.', 'Someone ties a horned war-helm to a saddle and says it will be yours.', 'You remember the weight of it. You remember being wanted.'],
  ['Shepherds in pale masks walk the caravan line, counting heads.', 'They speak kindly. They speak of the mercy of the Prism.', 'By morning half the wagons are empty and no one says a name.'],
  ['Three moons in a line. The elders will not look up.', "They say the Oru'Vex came down through fire on a night like this,", 'and that the Spire has been drinking the world ever since.'],
  ['A thorned shape with one eye watches from far above the stone.', '"Climb, little Drifter," Morvath says. "Remember."', 'The word settles in you like a coal that will not go out.'],
  ['A Rootling presses a warm bowl into your hands and sings while you eat.', 'Vaelora smelled of bread once, and wet earth, and lamp oil.', 'It can again.'],
];
// The floor's one story, a goal at a time: what the tracker says, the short reason under it, and the card
// shown when it becomes the goal (a thought of the hero's, or the words of the Rootling just freed).
const GOALS = [
  { text: 'Get out of the vat hall', why: 'You woke in a harvesting vat.', head: 'You Wake', say: 'Broken glass, cold fluid, half your Anima gone. Get out of this hall.' },
  { text: 'Free the captives  {n}', why: 'Voices in the Holding Pens.', head: 'Free the Captives', say: 'Voices, past the vat hall. You were not the only one they kept.' },
  { text: 'Take the gate key', why: 'The Choir keeps it in {keyIn}.', head: 'Take the Gate Key', say: 'Rootling: "The Warden holds the stair! The Choir keeps its key in {keyIn}. I know their ward-sign. Go!"' },
  { text: "Open the Warden's Gate", why: 'The key fits its bars.', head: "Open the Warden's Gate", say: 'The wards part for the key. It will turn in the bars before the stair.' },
  { text: 'Defeat {keeper}', why: 'It holds the stair down.', head: 'Defeat the Warden', say: 'The bars fall. {keeperSub}' },
  { text: 'Take the stair down', why: 'Deeper into the Spire.', head: 'The Stair Opens', say: 'Nothing stands between you and the way down.' },
];
// How tough the Spire's creatures are: base hit points (ENEMIES[kind].hp) times this. Raise ENEMY_TOUGHNESS to
// make every fight longer; the second term is the climb per floor.
// Health tiers follow the reference's ratios (light 1 : ranged 2.4 : caster 3.5 : front-liner 5 : elite 17)
// and XP is near-flat (5 to 7 a kill, 45 for an elite). Toughness came down from 2.6 to keep the average
// time to kill where the last balance pass left it.
export const ENEMY_TOUGHNESS = 2.1;
// Enemy roles on the back burner: the Cantor's ward, the Penitent's front plate and the Warden as the
// stair's keeper. The code stays; this switch keeps them out of play on chunk-built floors.
export const ENEMY_ROLES = false;
// knockback levels, in the reference's order (its curves run 2, 3, 4, 6, 7 against a walk of 3)
const KNOCKBACK = { none: 50, veryLow: 100, low: 140, medium: 180, high: 250, veryHigh: 300 };
// Lasting effects on the hero, with the reference's durations; damage per second is scaled to the hero's
// health. Stun roots the hero in place.
const AFFLICT = { poison: { dps: 2, col: '#9fe07f', word: 'Poisoned' }, burn: { dps: 3, col: '#f0a040', word: 'Burning' }, bleed: { dps: 2, col: '#ff5a4a', word: 'Bleeding' }, stun: { dps: 0, col: '#f3d7a4', word: 'Stunned' } };
export const enemyHpScale = (floor = 1) => ENEMY_TOUGHNESS * (1 + 0.28 * Math.max(0, floor - 2));   // the Quarter and the level below it are one outing: no climb between them
const SECTION_SUB = { waking: 'Where they drained you', pens: 'Cages for those awaiting the vats', labs: "The Alchemist's benches. Its key is kept here.", chapel: 'The Choir sings the Shepherds\' lie', pump: 'Flooded works. Mind the floor.', gate: 'Beyond it, the stair' };
const NOTES = [
  ['Batch nine. The Rootlings yield little Anima, but they do not sour.', 'The Lirien yield more, and scream less each day. Curious.', 'The rot in us slows. It does not stop. Build more vats.'],
  ['The Prism bleeds. What leaks from the cracks twists root and beast alike.', 'I have named it the Blight-Tide. I have also bottled it.', 'A weapon that grows itself is worth a hundred guards.'],
  ['The Dusk-Drifter in the end vat will not go quiet.', 'Half its Anima gone and still the glass shakes.', 'If it wakes, seal the stair and send the Choir.'],
  ['The Choir asks no questions. Hoods, censers, hymns: simple needs.', 'Tell a Lirien the Prism loves them and they carry the chains themselves.'],
  ['The tether aches again. When my Orun half bleeds, I bleed.', 'Two bodies, one life. The Schism was no gift.'],
];
// pages found in secret rooms
const HIDDEN_PAGES = [
  ['They count us at the evening bell. I was not there to be counted.', 'The wall behind the third pipe is thin. I have made it thinner.', 'If you read this, you found the way I never dared to take.'],
  ['The Shepherds do not heal. They are kept. I have seen the vats that keep them.', 'Every bowl of light they drink was somebody.', 'Tell Vaelora. Tell anyone.'],
  ['The Rootlings sing to the ones in the glass so they will not be afraid.', 'I have hidden what Anima I could steal back in this room.', 'Take it. Climb. Do not let the Choir sing you to sleep.'],
];
const BUBBLE = [[30, 120, 116], [70, 190, 176], [150, 240, 226], [226, 255, 250]], DUST = [[50, 52, 62], [96, 98, 112], [150, 152, 166], [196, 198, 208]];
// The hero's guns. Each plays differently; the weapon's base decides which one you are holding.
export const GUNS = {
  repeater: { name: 'Repeater', cd: 0.13, shots: 1, fan: 0.16, jit: 0.035, speed: 360, life: 0.85, dmg: 1, pierce: 0, arc: 0, pitch: 1, vol: 1, tip: 'Fast, steady bolts' },
  scatter: { name: 'Scatter Prism', cd: 0.5, shots: 6, fan: 0.11, jit: 0.05, speed: 330, life: 0.3, dmg: 1.0, pierce: 0, arc: 0, pitch: 0.82, vol: 1.3, tip: 'Six short-range shards: stand close' },
  lancer: { name: 'Bone Lancer', cd: 0.55, shots: 1, fan: 0.16, jit: 0.01, speed: 520, life: 1.0, dmg: 3.6, pierce: 2, arc: 0, pitch: 0.68, vol: 1.4, tip: 'Slow, heavy bolts that pierce a line' },
  arc: { name: 'Arc Caster', cd: 0.2, shots: 1, fan: 0.16, jit: 0.03, speed: 380, life: 0.8, dmg: 0.95, pierce: 0, arc: 2, pitch: 1.25, vol: 0.9, tip: 'Bolts jump to two more enemies' },
};
const SPLATS = new Map();
const splatImg = (pal, w, h) => { const v = (Math.random() * 6) | 0, k = pal.join() + ':' + v + ':' + w + ':' + h; let s = SPLATS.get(k); if (!s) SPLATS.set(k, s = SP.splat(pal, v * 131 + 7, w, h)); return s; };

// No mob outruns the hero: the reference's hero walks at 5 to every mob's 3, so speeds cap at 0.6 of 96.
export const ENEMIES = {
  cantor: { hp: 52, r: 5, speed: 46, range: 150, fps: 7, glow: [0.7, 0.4, 1.0], rim: [0.85, 0.6, 1.0], gib: [RGB.metal[2], RGB.violet[2], RGB.violet[3], RGB.cloth[1]], splat: [[30, 22, 40], [60, 40, 80]], xp: 6, tintRGB: [0.78, 0.62, 1.15] },
  acolyte: { hp: 52, r: 5, speed: 40, range: 95, fps: 7, glow: [1.0, 0.5, 0.2], rim: [1.0, 0.72, 0.45], gib: [RGB.metal[2], RGB.metal[3], RGB.ember[3], RGB.cloth[1]], splat: [[30, 22, 30], [52, 40, 46]], xp: 6 },
  penitent: { hp: 76, r: 7, speed: 48, range: 14, fps: 6, glow: [0.5, 1.0, 0.3], rim: [1.0, 0.6, 0.45], gib: [RGB.rust[2], RGB.rust[3], RGB.metal[3], RGB.skin[2]], splat: [[60, 16, 22], [96, 28, 30]], xp: 7 },
  carapax: { hp: 270, r: 11, speed: 24, range: 18, fps: 5, glow: [1.0, 0.5, 0.15], rim: [1.0, 0.7, 0.4], gib: [RGB.metal[2], RGB.metal[3], RGB.rust[3], RGB.ember[3]], splat: [[34, 26, 24], [70, 44, 30]], xp: 45, big: true },
  warden: { hp: 240, r: 9, speed: 50, range: 20, fps: 9, glow: [0.3, 1.0, 0.85], rim: [0.6, 1.0, 0.9], gib: [RGB.bone[4], RGB.bone[3], RGB.teal[2], RGB.metal[2], RGB.cloth[1]], splat: [[20, 54, 50], [36, 110, 96]], xp: 45, big: true },
  // The Brood-Mother keeps the door on. A giant spider with a skull-marked abdomen: no machine, and the
  // vermin are her brood. Life is in the reference's boss tier (about as much as an elite).
  brood: { hp: 300, r: 14, speed: 66, range: 26, fps: 8, glow: [1.0, 0.55, 0.2], rim: [1.0, 0.75, 0.5], gib: [RGB.violet[1], RGB.violet[2], RGB.rust[3], RGB.bone[4]], splat: [[44, 20, 60], [90, 50, 110]], xp: 45, big: true },
  alchemist: ALCHEMIST,
  biter: { hp: 14, r: 4, speed: 58, range: 8, fps: 10, glow: [1.0, 0.75, 0.3], rim: [1.0, 0.8, 0.6], gib: [RGB.rust[3], RGB.rust[4], RGB.bone[4], RGB.violet[2]], splat: [[60, 20, 40], [110, 40, 50]], xp: 5, hop: 1 },
  spitter: { hp: 36, r: 5, speed: 40, range: 120, fps: 8, glow: [0.5, 1.0, 0.3], rim: [0.8, 1.0, 0.6], gib: [RGB.moss[4], RGB.moss[5], RGB.violet[2], [160, 255, 90]], splat: [[40, 80, 30], [90, 170, 50]], xp: 6, hop: 1 },
  imp: { hp: 16, r: 4, speed: 58, range: 8, fps: 12, glow: [1.0, 0.7, 0.2], rim: [1.0, 0.85, 0.5], gib: [RGB.violet[1], RGB.violet[2], RGB.fungus[4], RGB.fungus[3]], splat: [[40, 22, 56], [120, 70, 20]], xp: 5 },
};

export class Game {
  constructor(R, scene, chars, input, NW, NH, opts = {}) {
    this.mode = opts.mode || 'arena';
    this.R = R; this.S = scene; this.map = scene.map; this.input = input; this.NW = NW; this.NH = NH;
    this.chars = chars; this.t = 0; this.hitstop = 0; this.trauma = 0; this.flashRed = 0;
    this.shadow = SP.shadowBlob(12, 5); this.shadowL = SP.shadowBlob(16, 6);
    this.boltImg = SP.bolt(); this.orbImg = SP.orb(RGB.ember);
    this.P = new Particles(R, NW, NH);
    const st0 = scene.map.start, sa = scene.map.spawnAt, st = sa ? { cx: sa[0], cy: sa[1] } : st0;   // beside the vat the hero woke in
    const p = this.player = { x: opts.spawn ? opts.spawn[0] : st ? (st.cx + 0.5) * T : 18 * T, y: opts.spawn ? opts.spawn[1] : st ? (st.cy + 0.5) * T : 14 * T, vx: 0, vy: 0, aim: 0, face: Math.PI / 2, dashT: 0, dashCd: 0, fireCd: 0, moving: false, animT: 0, r: 4, hp: 130, maxHp: 130, iframes: 0, ghostT: 0, dead: 0 };
    p.shadow = R.sprite(SP.shadowBlob(14, 6), { kind: 2, x: p.x, y: p.y, ax: 7, ay: 3 });
    // a soft halo instead of a drawn foot ring: it fades to nothing, so no circle shows on the floor
    p.ring = R.sprite(SP.softGlow(46, 42), { kind: 1, x: p.x, y: p.y, ax: 23, ay: 33, alpha: 0.28 });
    const f0 = chars.hero.rot.south;
    p.mesh = R.sprite(f0.img, { emi: f0.emi, x: p.x, y: p.y, ax: f0.ax ?? chars.hero.ax, ay: f0.ay ?? chars.hero.ay, rim: 0.7, outl: 0.34, rimE: 0.13, lift: 0.14, selfE: 0.05, rimCol: [0.8, 0.74, 1.0] });
    p.light = { x: p.x, y: p.y, r: 104, c: [0.86, 0.78, 1.0], i: 0.3, base: 0.3 };   // wide and gentle, so its banded falloff never reads as a ring
    scene.lights.push(p.light);
    this.bolts = []; this.enemies = []; this.eshots = []; this.ghosts = []; this.nums = []; this.pulses = []; this.decals = [];
    this.kills = 0; this.wave = 0;
    if (this.mode === 'arena') for (const [ex, ey, k] of [[24.5, 15.2, 'acolyte'], [27, 12.5, 'penitent'], [22, 19.5, 'imp'], [10, 9.5, 'acolyte'], [32, 13, 'imp'], [29, 20, 'imp'], [14, 18, 'penitent']]) this.spawnEnemy(ex * T, ey * T, k, true);
    this.contract = opts.contract || null;
    this.floor = opts.floor || 1; this.onExit = opts.onExit; this.onDeath = opts.onDeath; this.onDescend = opts.onDescend; this.onSave = opts.onSave; this.forceBoss = opts.forceBoss; this.portal = null;
    this.profile = opts.profile || { gold: 0, shards: 0, inv: [], equip: {}, potions: 3, hp: null };
    this.settings = opts.settings || {};
    if (this.mode === 'dungeon') { this.populateFloor(); this.initObjectives(); }
    // persistent run profile (survives floor changes)
    this.profile = opts.profile || { gold: 0, shards: 0, inv: [], equip: {}, potions: 3, hp: null };
    this.profile.level ??= 1; this.profile.xp ??= 0; this.profile.perks ??= [];
    this.breakables = scene.breakables || []; this.cds = { nova: 0, lance: 0, orb: 0 }; this.settings = opts.settings || {}; this.anima = 100; this.maxAnima = 100; this.pause = null; this.flasks = []; this.pools = []; this.orbTeal = SP.orb(RGB.teal, 3.5); this.boss = null; this.beams = []; this.orbs = []; this.perkChoice = null;
    this.icons = opts.icons || []; this.iconCanvases = opts.iconCanvases || [];
    this.loot = []; this.toasts = []; this.paused = false;
    this.coinImg = SP.coin(); this.orbHp = SP.orb(RGB.rust, 2.5); this.shardImg = SP.orb(RGB.violet, 2.5);
    this.buf = { dash: 0, melee: 0, nova: 0, lance: 0, orb: 0 };
    this.applyStats(true); if (this.profile.hp > 0) p.hp = Math.min(p.maxHp, this.profile.hp);
    this.cam = { x: p.x - NW / 2, y: p.y - NH / 2 }; this.shake = { x: 0, y: 0 };
  }

  // the reference's outgoing damage grows 1.5% per point of the attack stat; here that stat is the hero's level
  get levelDmg() { return Math.pow(1.015, Math.max(0, (this.profile.level || 1) - 1)); }
  // the hero cannot be hurt once the stair has taken hold (the floor change is already committed)
  get onStair() { return this.mode === 'dungeon' && this.leaving > 0; }
  // how hard the Spire hits: a careless hero should die on floor 1, and each floor bites harder
  get dangerK() { return (this.mode === 'dungeon' ? 1.3 * (1 + 0.22 * Math.max(0, (this.floor || 1) - 2)) : 1) * difficultyOf(this.settings).damage / 100; }
  get gold() { return this.profile.gold; } set gold(v) { this.profile.gold = v; }
  get shards() { return this.profile.shards; } set shards(v) { this.profile.shards = v; }
  get inv() { return this.profile.inv; } get equip() { return this.profile.equip; }
  applyStats(heal = false) {
    const s = this.stats = applyPerks(deriveStats(this.profile.equip), this.profile.perks || []), p = this.player;
    s.potionCap = 2; s.potionPower = 1; s.xpGain = 1;
    for (const b of BUILDINGS) { const L = (this.profile.town || {})[b.id] || 0; if (L) b.apply(s, L); }
    const was = p.maxHp; p.maxHp = Math.round(130 + s.maxHp); p.hp = Math.min(p.maxHp, p.hp + (heal ? Math.max(0, p.maxHp - was) : 0));
  }
  gainXp(n) {
    const pr = this.profile; pr.xp += Math.round(n * (this.stats?.xpGain || 1));
    while (pr.xp >= xpForLevel(pr.level)) {
      pr.xp -= xpForLevel(pr.level); pr.level++;
      this.levelUps = (this.levelUps || 0) + 1; audio.play('levelup');
      const p = this.player; this.P.ring(p.x, p.y, 2, 40, 0.6, RGB.violet, 0); this.P.ring(p.x, p.y, 2, 26, 0.5, RGB.ember, 0);
      this.pulse(p.x, p.y - 10, 200, [0.8, 0.5, 1.0], 1.8, 2.5);
      this.banner = { text: 'Level ' + pr.level, sub: 'A memory returns', t: 0, col: '#b97fe0' };
    }
    if (this.levelUps && !this.perkChoice) { this.levelUps--; this.perkChoice = { options: rollPerks(pr.perks), t: 0 }; }
  }
  afflict(kind, dur) {
    const p = this.player, A = AFFLICT[kind]; if (!A || p.dead) return;
    const fx = p.fx || (p.fx = {}); if (!(fx[kind] > 0)) this.num(p.x, p.y - 42, A.word, false, A.col);
    fx[kind] = Math.max(fx[kind] || 0, dur);
  }
  updateAfflictions(dt) {
    const p = this.player, fx = p.fx; if (!fx) return;
    if (p.dead) { p.fx = null; return; }
    p.fxTick = (p.fxTick || 0) - dt; const tick = p.fxTick <= 0; if (tick) p.fxTick = 1;
    for (const k in fx) { if (!(fx[k] > 0)) continue; fx[k] -= dt; const A = AFFLICT[k]; if (tick && A.dps) this.hurtPlayerDot(A.dps, A.col); if (Math.random() < dt * 10) this.P.add({ t: 'spark', x: p.x + rnd(-5, 5), y: p.y - 4, z: rnd(6, 22), vx: 0, vy: 0, vz: rnd(10, 30), g: 0, life: 0.4, ramp: k === 'poison' ? RGB.moss : k === 'stun' ? RGB.bone : RGB.ember, drag: 1 }); }
  }
  bossFlask(e, x, y) { makeFlask(this, e, x, y); }
  spawnAfterimage(e) {
    const f = e.curF; if (!f) return;
    const m = this.R.sprite(f.img, { kind: 1, x: e.x, y: e.y, ax: f.ax, ay: f.ay, flip: e.curFlip, alpha: 0.4, sortY: e.y - 1 });
    m.material.uniforms.tint.value.setRGB(0.2, 0.9, 0.75); this.ghosts.push({ m, t: 0.22 });
  }
  hurtPlayerDot(dmg, col = '#9fe07f') {
    const p = this.player; if (p.dead || p.dashT > 0 || this.onStair) return;
    dmg = Math.round(dmg * this.dangerK * (1 - Math.min(0.6, this.stats.armor))); p.hp -= dmg; if (this.settings.flash !== false) this.flashRed = Math.max(this.flashRed, 0.15);
    this.num(p.x, p.y - 30, dmg, false, col); this.tookDmg = (this.tookDmg || 0) + dmg;
    if (p.hp <= 0) { p.hp = 0; p.dead = 2.2; audio.play('player_death'); this.P.ring(p.x, p.y, 3, 40, 0.6, RGB.violet); this.addTrauma(0.8); }
  }
  // ---- skills
  castNova() {
    const p = this.player, P = this.P, R0 = 64, base = 22 * (1 + this.stats.dmg);
    this.cds.nova = 6 * (1 - Math.min(0.6, this.stats.novaCd || 0)); audio.play('nova');
    P.shock(p.x, p.y, 4, R0 + 8, 0.4, RGB.ember, 0, 5); P.shock(p.x, p.y, 2, R0 * 0.7, 0.3, RGB.fungus, 0, 3); P.ring(p.x, p.y, 4, R0, 0.35, RGB.ember, 0); P.flash(p.x, p.y, 10, 0.12, RGB.ember, 6);
    P.sparks(p.x, p.y, 0, 40, RGB.ember, 220, Math.PI); P.embers(p.x, p.y, 20);
    this.pulse(p.x, p.y - 8, 220, [1, 0.55, 0.2], 2.2, 5); this.stop(0.05); this.addTrauma(0.35);
    for (const e of this.enemies) { const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy * 1.3); if (!e.dead && d < R0) { const crit = Math.random() < this.stats.crit; this.hurtEnemy(e, Math.round(base * (crit ? 1 + this.stats.critDmg : 1)), dx / (d || 1), dy / (d || 1), crit); e.vx += dx / (d || 1) * 160; e.vy += dy / (d || 1) * 160; if (Math.random() < 0.5) e.burn = 2; } }
    hitBreakables(this, (b) => Math.hypot(b.x - p.x, (b.y - p.y) * 1.3) < R0 + b.r, 0, -1, 3);
  }
  // ---- E: Tide Lance. A fat channelled beam that sweeps with the aim, ticking damage along its length.
  castLance() {
    const p = this.player; this.cds.lance = 5; audio.play('lance');
    const mk = () => { const L = { x: p.x, y: p.y, r: 110, c: [0.3, 1, 0.9], i: 1.5, base: 1.5 }; this.S.lights.push(L); return L; };
    this.beams.push({ a: p.aim, t: 0, dur: 0.62, tick: 0, n: 0, len: 0, lights: [mk(), mk(), mk()], hit: new Map() });
    const x0 = p.x + Math.cos(p.aim) * 10, y0 = p.y + Math.sin(p.aim) * 7;
    this.P.flash(x0, y0, 9, 0.12, LANCE, 12); this.P.shock(x0, y0, 2, 26, 0.22, LANCE, 12, 3); this.P.sparks(x0, y0, p.aim, 18, RGB.teal, 240, 0.9);
    this.stop(0.05); this.addTrauma(0.35);
  }
  updateBeams(dt, rawDt) {
    const p = this.player, P = this.P;
    for (const b of this.beams) {
      b.t += dt; const u = b.t / b.dur;
      // the beam leans after the aim (limited turn rate) so it can be swept across a pack
      let da = p.aim - b.a; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      b.a += clamp(da, -2.6 * dt, 2.6 * dt);
      const ca = Math.cos(b.a), sa = Math.sin(b.a), x0 = p.x + ca * 10, y0 = p.y + sa * 7;
      let L = 0; for (; L < 250; L += 4) if (this.wallAt(x0 + ca * L, y0 + sa * L)) break;
      b.len = L;
      const w = u < 0.1 ? 1.5 + u * 55 : u > 0.78 ? Math.max(0, 7 * (1 - (u - 0.78) / 0.22)) : 6.2 + Math.sin(b.t * 50) * 0.8;
      P.add({ t: 'beam', once: true, x: x0, y: y0, z: 12, ang: b.a, len: L, w, ramp: LANCE, ph: b.t, life: 1 });
      // muzzle bloom, impact burst at the far end, crackle along the length
      P.add({ t: 'flash', once: true, x: x0, y: y0, z: 12, r: 4 + w * 0.7, ramp: LANCE, life: 1 });
      const ex = x0 + ca * L, ey = y0 + sa * L;
      if (w > 1) { P.add({ t: 'flash', once: true, x: ex, y: ey, z: 12, r: 3 + w * 0.9, ramp: LANCE, life: 1 }); if (Math.random() < dt * 60) P.sparks(ex, ey, b.a + Math.PI, 3, RGB.teal, 170, 1.4); if (Math.random() < dt * 16) P.scorch(ex, ey + 1, 3); }
      for (let k = 0; k < 3; k++) if (Math.random() < dt * 50) { const q = Math.random() * L; P.add({ t: 'spark', x: x0 + ca * q, y: y0 + sa * q, z: 12, vx: -sa * rnd(-90, 90), vy: ca * rnd(-90, 90), vz: rnd(-10, 40), g: 80, life: rnd(0.15, 0.35), ramp: RGB.teal, drag: 3 }); }
      b.lights.forEach((Lt, i) => { const q = L * (0.12 + i * 0.4); Lt.x = x0 + ca * q; Lt.y = y0 + sa * q - 12; Lt.i = 1.5 * Math.min(1, w / 5); });
      // hold the stance while channelling: slowed, no bolts, steady kick
      p.vx *= Math.exp(-dt * 9); p.vy *= Math.exp(-dt * 9); p.vx -= ca * 160 * dt; p.vy -= sa * 160 * dt; p.fireCd = Math.max(p.fireCd, 0.08);
      this.trauma = Math.max(this.trauma, 0.22 * Math.min(1, w / 5));
      // damage ticks
      b.tick -= dt;
      if (b.tick <= 0 && u < 0.85) {
        b.tick = 0.09; b.n++;
        const base = 8 * (1 + this.stats.dmg) * (1 + (this.stats.lanceDmg || 0)); let hits = 0;
        for (const e of this.enemies) {
          const ex2 = e.x - x0, ey2 = e.y - y0, along = ex2 * ca + ey2 * sa, perp = Math.abs(-ex2 * sa + ey2 * ca);
          if (e.dead || along < -4 || along > L + e.r || perp > e.r + 9) continue;
          const crit = Math.random() < this.stats.crit; this.hurtEnemy(e, Math.round(base * (crit ? 1 + this.stats.critDmg : 1) * rnd(0.9, 1.1)), ca * 0.6, sa * 0.6, crit);
          P.star(e.x, e.y - 10, b.a, 8, RGB.teal); P.sparks(e.x, e.y - 8, b.a, 5, RGB.teal, 190, 1.1); hits++;
        }
        hits += hitBreakables(this, (q) => { const ex2 = q.x - x0, ey2 = q.y - y0, al = ex2 * ca + ey2 * sa; return al > 0 && al < L + q.r && Math.abs(-ex2 * sa + ey2 * ca) < q.r + 8; }, ca, sa, 1);
        if (hits && b.n === 1) this.stop(0.05);
      }
    }
    for (const b of this.beams) if (b.t >= b.dur) for (const Lt of b.lights) this.dropLight(Lt);
    this.beams = this.beams.filter((b) => b.t < b.dur);
  }
  // ---- R: Prism Orb. Fired fast, it anchors in the pack, drags enemies in while arcing lightning
  // into them, then detonates.
  castOrb() {
    const p = this.player; this.cds.orb = 8; audio.play('orb_launch');
    const img = this.orbBigImg || (this.orbBigImg = SP.orb(RGB.violet, 8));
    const x = p.x + Math.cos(p.aim) * 12, y = p.y + Math.sin(p.aim) * 8;
    const m = this.R.sprite(img, { kind: 1, x, y: y - 14, ax: img.w >> 1, ay: img.h >> 1 });
    const L = { x, y: y - 14, r: 150, c: [0.75, 0.45, 1.0], i: 1.6, base: 1.6 }; this.S.lights.push(L);
    this.orbs.push({ x, y, vx: Math.cos(p.aim) * 420, vy: Math.sin(p.aim) * 420, t: 0, zap: 0, m, L, anchored: 0, fly: 0 });
    this.P.muzzle(x, y, p.aim, 16, RGB.violet); this.P.ring(x, y, 3, 22, 0.25, RGB.violet, 8); this.P.sparks(x, y, p.aim, 14, RGB.violet, 220, 0.6);
    this.addTrauma(0.2); p.vx -= Math.cos(p.aim) * 90; p.vy -= Math.sin(p.aim) * 90;
  }
  updateOrbs(dt) {
    const P = this.P, HOLD = 2.4, PULL = 118;
    for (const o of this.orbs) {
      o.t += dt;
      if (!o.anchored) {
        // flight: quick, with drag; it plants itself on the first enemy or wall it meets, or when it runs out of push
        o.fly += dt; const k = Math.exp(-dt * 3.2); o.vx *= k; o.vy *= k;
        const nx = o.x + o.vx * dt, ny = o.y + o.vy * dt, sp = Math.hypot(o.vx, o.vy);
        const touch = this.enemies.some((e) => !e.dead && Math.hypot(e.x - nx, (e.y - ny) * 1.2) < e.r + 12);
        if (this.wallAt(nx, ny) || touch || sp < 90 || o.fly > 0.7) {
          if (!this.wallAt(nx, ny)) { o.x = nx; o.y = ny; }
          o.anchored = 0.0001; o.vx = o.vy = 0; audio.play('hit_stone', { x: o.x, y: o.y, rate: 0.6, vol: 1.5 });
          P.shock(o.x, o.y, 60, 8, 0.28, RGB.violet, 10, 3); P.ring(o.x, o.y, 4, 34, 0.3, RGB.violet, 8); P.flash(o.x, o.y, 8, 0.1, RGB.violet, 14);
          this.pulse(o.x, o.y - 14, 180, [0.8, 0.5, 1.0], 1.6, 6); this.addTrauma(0.25); this.stop(0.03);
        } else { o.x = nx; o.y = ny; P.add({ t: 'spark', x: o.x + rnd(-3, 3), y: o.y + rnd(-2, 2), z: 14 + rnd(-3, 3), vx: -o.vx * 0.1, vy: -o.vy * 0.1, life: 0.3, ramp: RGB.violet, drag: 2 }); }
      } else {
        o.anchored += dt; o.zap -= dt;
        // gravity well: drag the pack toward the orb
        for (const e of this.enemies) {
          if (e.dead || e.D.boss) continue; const dx = o.x - e.x, dy = o.y - e.y, d = Math.hypot(dx, dy);
          if (d < PULL && d > 6) { const f = (e.D.big ? 60 : e.kind === 'penitent' ? 190 : 420) * (1 - d / PULL * 0.5); e.vx += dx / d * f * dt; e.vy += dy / d * f * dt; if (e.dormant) this.wakePack(e); }
        }
        // streaks falling into the well
        for (let k = 0; k < 2; k++) if (Math.random() < dt * 60) { const a = rnd(0, 6.28), r = rnd(40, PULL); P.add({ t: 'spark', x: o.x + Math.cos(a) * r, y: o.y + Math.sin(a) * r * 0.7, z: 14, vx: -Math.cos(a) * r * 3, vy: -Math.sin(a) * r * 2.1, life: 0.3, ramp: RGB.violet, drag: 0 }); }
        if (Math.random() < dt * 5) P.shock(o.x, o.y, PULL * 0.8, 10, 0.32, RGB.violet, 2, 1);
        if (o.zap <= 0) {
          o.zap = 0.2; let n = 0;
          const near = this.enemies.filter((e) => !e.dead && Math.hypot(e.x - o.x, e.y - o.y) < PULL + 14).sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y)).slice(0, 5);
          for (const e of near) {
            P.add({ t: 'arc', x: o.x, y: o.y - 14, x1: e.x, y1: e.y - 12, ramp: RGB.violet, life: 0.12 });
            this.hurtEnemy(e, Math.round(7 * (1 + this.stats.dmg) * rnd(0.9, 1.1)), 0, 0, false); P.star(e.x, e.y - 10, rnd(0, 6.28), 6, RGB.violet); n++;
          }
          n += hitBreakables(this, (b) => Math.hypot(b.x - o.x, (b.y - o.y) * 1.3) < 30 + b.r, 0, -1, 1);
          if (n) { this.pulse(o.x, o.y - 14, 120, [0.8, 0.5, 1.0], 1.0, 12); audio.play('orb_zap', o); this.addTrauma(0.06); }
        }
        // it swells and shudders before it goes
        const k = o.anchored / HOLD; o.L.i = 1.6 + k * 1.2 + Math.sin(o.t * 40) * 0.2 * k;
        if (o.anchored >= HOLD) {
           audio.play('orb_boom', o);o.dead = true; const R0 = 84, base = 42 * (1 + this.stats.dmg) * (1 + (this.stats.orbDmg || 0));
          for (const e of this.enemies) { const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy * 1.3); if (!e.dead && d < R0 + e.r) { const crit = Math.random() < this.stats.crit; this.hurtEnemy(e, Math.round(base * (crit ? 1 + this.stats.critDmg : 1)), dx / (d || 1), dy / (d || 1), crit); e.vx += dx / (d || 1) * 240; e.vy += dy / (d || 1) * 240; } }
          hitBreakables(this, (b) => Math.hypot(b.x - o.x, (b.y - o.y) * 1.3) < R0 + b.r, 0, -1, 3);
          P.shock(o.x, o.y, 6, R0 + 10, 0.42, RGB.violet, 6, 6); P.shock(o.x, o.y, 3, R0 * 0.6, 0.3, [RGB.violet[2], RGB.violet[3], RGB.violet[4], RGB.violet[5], [255, 255, 255], [255, 255, 255]], 10, 4);
          P.ring(o.x, o.y, 6, R0 + 24, 0.5, RGB.violet, 0); P.flash(o.x, o.y, 16, 0.14, RGB.violet, 14); P.sparks(o.x, o.y, 0, 60, RGB.violet, 300, Math.PI); P.embers(o.x, o.y, 26, RGB.violet); P.smoke(o.x, o.y, 12, [50, 36, 70], 70); P.scorch(o.x, o.y, 9);
          this.pulse(o.x, o.y - 10, 300, [0.85, 0.55, 1.0], 3, 4); this.stop(0.1); this.addTrauma(0.7);
        }
      }
      if (Math.random() < dt * 40) P.add({ t: 'spark', x: o.x + rnd(-8, 8), y: o.y + rnd(-4, 4), z: 14 + rnd(-8, 8), vx: 0, vy: 0, vz: rnd(-10, 10), life: 0.3, ramp: RGB.violet, drag: 1 });
      o.L.x = o.x; o.L.y = o.y - 14;
      const bob = o.anchored ? Math.sin(o.t * 9) * 1.5 + (o.anchored > HOLD - 0.5 ? rnd(-1.5, 1.5) : 0) : 0;
      this.R.place(o.m, o.x, o.y - 14 + bob, o.y + 2);
      // a spinning halo and a ground ring sell it as a hovering sphere
      P.add({ t: 'halo', once: true, x: o.x, y: o.y, z: 14 - bob, r: 12 + Math.sin(o.t * 12) * 1.5 + (o.anchored / HOLD) * 4, ph: o.t * 7, ramp: RGB.violet, life: 1 });
      if (o.anchored) P.add({ t: 'ring', once: true, x: o.x, y: o.y, z: 0, r0: 10, r1: 10, ramp: [RGB.violet[2], RGB.violet[2]], life: 1 });
    }
    for (const o of this.orbs) if (o.dead) { this.remove(o.m); this.dropLight(o.L); }
    this.orbs = this.orbs.filter((o) => !o.dead);
  }
  updateSkills(dt, rawDt) {
    const p = this.player;
    for (const k in this.cds) this.cds[k] = Math.max(0, this.cds[k] - dt);
    this.anima = Math.min(this.maxAnima, this.anima + dt * 9);
    if (!p.dead && this.mode !== 'town') {
      const spend = (c) => { if (this.anima < c) { this.toast('Not enough Anima', '#bd8af0'); audio.play('ui_back'); return false; } this.anima -= c; return true; }; const cost = (c) => Math.round(c * (1 - (this.stats.skillCost || 0)));
      const B = this.buf;
      if (B.nova > 0 && this.cds.nova <= 0) { B.nova = 0; if (spend(cost(30))) this.castNova(); }
      if (B.lance > 0 && this.cds.lance <= 0) { B.lance = 0; if (spend(cost(25))) this.castLance(); }
      if (B.orb > 0 && this.cds.orb <= 0) { B.orb = 0; if (spend(cost(35))) this.castOrb(); }
    }
    this.updateBeams(dt, rawDt); this.updateOrbs(dt);
  }
  toast(text, col) { this.toasts.push({ text, col, t: 0 }); if (this.toasts.length > 4) this.toasts.shift(); }
  dropLoot(x, y, kind, item) {
    const img = kind === 'gold' ? this.coinImg : kind === 'orb' ? this.orbHp : kind === 'shard' ? this.shardImg : this.icons[item.icon] || this.coinImg;
    const glowy = kind !== 'gold' && kind !== 'item';
    const m = this.R.sprite(img, { kind: glowy ? 1 : 0, emi: kind === 'gold' ? img : null, x, y, ax: img.w >> 1, ay: img.h - 2 });
    const a = Math.random() * Math.PI * 2, sp = kind === 'item' ? 40 : 70;
    const L = kind === 'item' && item.rarity >= 1 ? { x, y: y - 6, r: 46 + item.rarity * 10, c: RARITY[item.rarity].rgb, i: 0.5 + item.rarity * 0.15, base: 0.5 } : null;
    if (L) this.S.lights.push(L);
    this.loot.push({ kind, item, x, y, z: 6, vx: Math.cos(a) * sp * Math.random(), vy: Math.sin(a) * sp * 0.6 * Math.random(), vz: 70 + Math.random() * 40, m, L, t: 0 });
    if (kind === 'item' && item.rarity >= 2) { audio.play(item.rarity >= 4 ? 'item_legend' : 'item_rare', { x, y }); this.P.ring(x, y, 2, 18, 0.5, item.rarity >= 4 ? RGB.ember : item.rarity === 3 ? RGB.violet : RGB.fungus, 0); this.banner = item.rarity >= 3 ? { text: RARITY[item.rarity].name + ' Drop', sub: item.name, t: 0, col: RARITY[item.rarity].col } : this.banner; }
  }
  updateLoot(dt) {
    const p = this.player;
    for (const l of this.loot) {
      l.t += dt; l.vz -= 260 * dt; l.z += l.vz * dt; if (l.z < 0) { l.z = 0; l.vz = -l.vz * 0.4; l.vx *= 0.5; l.vy *= 0.5; }
      l.vx *= Math.exp(-dt * 3); l.vy *= Math.exp(-dt * 3);
      const dx = p.x - l.x, dy = p.y - l.y, d = Math.hypot(dx, dy);
      const magnet = l.kind !== 'item' && l.t > 0.4 && d < 56 && !p.dead;
      if (magnet) { l.x += dx / d * Math.min(d, 220 * dt); l.y += dy / d * Math.min(d, 220 * dt); }
      else { const nx = l.x + l.vx * dt, ny = l.y + l.vy * dt; if (this.solidAt(nx, l.y)) l.vx *= -0.5; else l.x = nx; if (this.solidAt(l.x, ny)) l.vy *= -0.5; else l.y = ny; }
      const bob = l.z < 0.5 ? Math.sin(l.t * 4) * 1.5 + 1.5 : 0;
      this.R.place(l.m, l.x, l.y - l.z - bob, l.y);
      if (l.L) { l.L.x = l.x; l.L.y = l.y - 6; }
      if (l.kind === 'item' && l.item.rarity >= 1 && Math.random() < dt * (8 + l.item.rarity * 6)) {
        const ramp = l.item.rarity >= 4 ? RGB.ember : l.item.rarity === 3 ? RGB.violet : l.item.rarity === 2 ? RGB.fungus : RGB.teal;
        this.P.add({ t: 'spark', x: l.x + rnd(-3, 3), y: l.y, z: rnd(0, 4), vx: 0, vy: 0, vz: rnd(30, 60 + l.item.rarity * 15), g: 0, life: rnd(0.4, 0.9), ramp, drag: 0.5 });
      }
      if (!p.dead && l.t > 0.35 && d < (l.kind === 'item' ? 10 : 7)) this.pickup(l);
    }
    for (const l of this.loot) if (l.taken) { this.remove(l.m); if (l.L) this.dropLight(l.L); }
    this.loot = this.loot.filter((l) => !l.taken);
  }
  pickup(l) {
    const p = this.player; l.taken = true;
    if (l.kind === 'gold') { this.gold += l.amount || 1; audio.play('coin'); this.P.sparks(l.x, l.y, -Math.PI / 2, 3, RGB.ember, 50, 1); }
    else if (l.kind === 'orb') { audio.play('soul', { rate: 0.8, vol: 1.6 }); const h = Math.round(p.maxHp * 0.08); p.hp = Math.min(p.maxHp, p.hp + h); this.num(p.x, p.y - 30, '+' + h, false, '#7fe07f'); }
    else if (l.kind === 'shard') { this.shards += 1; audio.play('item_rare', { vol: 0.6, rate: 1.3 }); this.P.sparks(l.x, l.y, -Math.PI / 2, 4, RGB.violet, 60, 1); }
    else if (l.kind === 'item') {
      const it = l.item, cur = this.equip[it.slot]; audio.play('item');
      const otherGun = cur && it.slot === 'weapon' && (it.base.gun || 'repeater') !== (cur.base.gun || 'repeater');   // a different gun is a choice, never an automatic swap
      if (otherGun && this.inv.length < 32) { this.inv.push(it); this.toast('New gun: ' + GUNS[it.base.gun || 'repeater'].name + ' (open the pack to try it)', '#f3d7a4'); }
      else if (!cur || (itemScore(it) > itemScore(cur) && this.inv.length < 32)) { if (cur) this.inv.push(cur); this.equip[it.slot] = it; this.applyStats(); this.toast('Equipped ' + it.name, RARITY[it.rarity].col); }
      else if (this.inv.length < 32) { this.inv.push(it); this.toast('+ ' + it.name, RARITY[it.rarity].col); }
      else { this.gold += 5 + it.rarity * 10; this.toast('Pack full - salvaged', '#8f8b98'); }
      this.P.ring(l.x, l.y, 2, 14, 0.3, RGB.violet, 0);
    }
  }
  // Every kill pays out coins; the rest comes from the enemy's drop pools (drops.js).
  dropsFor(e) {
    const D = e.D, n = Math.round(D.xp * 0.5 + Math.random() * D.xp * 0.4);
    for (let i = 0; i < Math.min(8, Math.ceil(n / 3)); i++) { this.dropLoot(e.x, e.y, 'gold'); this.loot[this.loot.length - 1].amount = 3; }
    const def = e.elite || e.kind === 'brood' ? DROPPERS.elite : DROPPERS[e.kind];
    if (def) for (const d of rollDrops(def, { level: this.floor, loot: difficultyOf(this.settings).loot, needy: this.profile.potions < (this.stats.potionCap || 3) || this.player.hp < this.player.maxHp })) this.giveDrop(e.x, e.y, d);
  }
  giveDrop(x, y, d) {
    if (d.kind === 'item') this.dropLoot(x, y, 'item', d.item);
    else if (d.kind === 'potion') { if (this.profile.potions < (this.stats.potionCap || 3)) { this.profile.potions++; this.toast('+ Healing Draught', '#c2664a'); } else this.dropLoot(x, y, 'orb'); }
    else if (d.kind === 'gold') { const coins = Math.min(10, Math.ceil(d.amount / 3)); for (let i = 0; i < coins; i++) { this.dropLoot(x, y, 'gold'); this.loot[this.loot.length - 1].amount = Math.max(1, Math.round(d.amount / coins)); } }
    else for (let i = 0; i < d.amount; i++) this.dropLoot(x, y, d.kind);
  }

  // ------------------------------------------------------------------ helpers
  spawnEnemy(x, y, kind = 'acolyte', quiet = false) {
    const D = ENEMIES[kind]; const ch = this.chars[kind];
    const HK = (this.mode === 'dungeon' && !D.boss ? enemyHpScale(this.floor) : 1) * difficultyOf(this.settings).life / 100, hp0 = Math.max(1, Math.round(D.hp * HK));
    const e = { kind, D, ch, x, y, hp: hp0, maxHp: hp0, r: D.r, flash: 0, animT: Math.random() * 3, face: Math.PI / 2, vx: 0, vy: 0, think: Math.random(), strafe: 0, state: 'move', st: 0, cd: rnd(1, 2.5), spawnT: quiet ? 0 : 0.45 };
    const shImg = kind === 'alchemist' ? (this.shadowB || (this.shadowB = SP.shadowBlob(38, 11))) : D.big ? (kind === 'warden' ? (this.shadowW || (this.shadowW = SP.shadowBlob(22, 7))) : (this.shadowXL || (this.shadowXL = SP.shadowBlob(30, 9)))) : kind === 'penitent' ? this.shadowL : this.shadow;
    e.shadow = this.R.sprite(shImg, { kind: 2, x, y, ax: shImg.w >> 1, ay: Math.round(shImg.h * 0.6) });
    const f = ch.rot.south;
    e.mesh = this.R.sprite(f.img, { emi: f.emi, x, y, ax: f.ax ?? ch.ax, ay: f.ay ?? ch.ay, rim: kind === 'imp' ? 0.65 : 0.55, outl: 0.22, rimE: 0.1, lift: 0.18, selfE: 0.04, rimCol: D.rim });
    e.light = { x, y: y - 10, r: kind === 'alchemist' ? 130 : D.big ? 80 : 34, c: D.glow, i: D.big ? 0.9 : 0.35, base: D.big ? 0.9 : 0.35 };
    this.S.lights.push(e.light);
    this.enemies.push(e);
    if (!quiet) { this.P.ring(x, y, 2, 14, 0.4, RGB.violet, 1); this.P.smoke(x, y, 6, [30, 22, 40]); }
  }
  pulse(x, y, r, c, i, decay) { const L = { x, y, r, c, i, base: i }; this.S.lights.push(L); this.pulses.push({ L, decay }); }
  addTrauma(a) { if (this.settings.shake === false) return; this.trauma = Math.min(1, this.trauma + a); }
  stop(s) { if (this.settings.hitstop === false) return; this.hitstop = Math.max(this.hitstop, s); }
  solidAt(px, py) {
    const tx = Math.floor(px / T), ty = Math.floor(py / T);
    if (this.gateCells && this.gateCells.has(ty * 10000 + tx)) return true;
    if (this.lockCells && this.lockCells.has(ty * 10000 + tx)) return true;
    if (this.wardCells && this.wardCells.has(ty * 10000 + tx)) return true;
    const c = cellAt(this.map, tx, ty); return c === WALL || c === 2;
  }
  wallAt(px, py) { const k = Math.floor(py / T) * 10000 + Math.floor(px / T); return cellAt(this.map, Math.floor(px / T), Math.floor(py / T)) === WALL || (this.gateCells && this.gateCells.has(k)) || !!(this.lockCells && this.lockCells.has(k)) || !!(this.wardCells && this.wardCells.has(k)); }
  raiseGates(room) {
    this.gateCells = new Set(); this.gates = []; audio.play('gate_up');
    const g = this.gateImg || (this.gateImg = SP.gate());
    if (!this.gateFrames) {
      // pre-cut rising frames: only the top n rows show, sitting on the floor line
      this.gateFrames = [];
      for (let k = 1; k <= 10; k++) {
        const n = Math.max(1, Math.round(g.img.h * k / 10));
        const crop = (src) => { const o = new src.constructor(src.w, n); for (let y = 0; y < n; y++) for (let x = 0; x < src.w; x++) { const i = (y * src.w + x) * 4; o.d.set(src.d.subarray(i, i + 4), (y * o.w + x) * 4); } return o; };
        this.gateFrames.push({ img: crop(g.img), emi: crop(g.emi), ax: 8, ay: n - 1 });
      }
    }
    for (const [x, y] of room.doors || []) {
      this.gateCells.add(y * 10000 + x);
      const gx = x * T + 8, gy = (y + 1) * T - 1;
      const f0 = this.gateFrames[0];
      const m = this.R.sprite(f0.img, { emi: f0.emi, x: gx, y: gy, ax: f0.ax, ay: f0.ay, sortY: gy });
      const L = { x: gx, y: gy - 12, r: 46, c: [0.7, 0.4, 1.0], i: 0.6, base: 0.6 }; this.S.lights.push(L);
      this.gates.push({ m, x: gx, y: gy, rise: 0, L, cell: y * 10000 + x });
      this.P.smoke(gx, gy, 4, [40, 34, 44], 30); this.P.sparks(gx, gy, -Math.PI / 2, 4, RGB.violet, 80, 1.2);
    }
    this.addTrauma(0.2);
  }
  lowerGates() { audio.play('gate_down'); for (const q of this.gates || []) { q.sinking = true; this.P.smoke(q.x, q.y, 4, [40, 34, 44], 30); this.P.sparks(q.x, q.y - 10, -Math.PI / 2, 5, RGB.violet, 90, 1.2); } this.gateCells = null; }
  updateGates(dt) {
    for (const q of this.gates || []) {
      if (q.hold > 0) { q.hold -= dt; if (q.hold <= 0 && this.gateCells && this.activeRoom) { this.gateCells.add(q.cell); this.P.smoke(q.x, q.y, 3, [40, 34, 44], 30); } }
      q.rise = q.sinking || q.hold > 0 ? Math.max(0, q.rise - dt * 3) : Math.min(1, q.rise + dt * 5);
      const ease = 1 - Math.pow(1 - q.rise, 3), fi = Math.max(0, Math.min(9, Math.round(ease * 10) - 1));
      const f = this.gateFrames[fi]; this.R.setImage(q.m, f.img, f.emi); this.R.setPivot(q.m, f);
      this.R.place(q.m, q.x, q.y, q.y);
      q.m.visible = q.rise > 0.05;
      if (!q.sinking && q.rise < 1 && Math.random() < dt * 30) this.P.add({ t: 'gib', x: q.x + rnd(-7, 7), y: q.y, z: 1, vx: rnd(-20, 20), vy: rnd(-5, 5), vz: rnd(20, 50), g: 200, life: 0.5, col: RGB.stone[3], size: 1, drag: 2 });
      if (q.sinking && q.rise <= 0) { this.remove(q.m); this.dropLight(q.L); q.dead = true; }
    }
    if (this.gates) this.gates = this.gates.filter((q) => !q.dead);
  }
  collide(o, nx, ny) {
    const r = o.r;
    const hit = (x, y) => this.solidAt(x - r, y - r * 0.6) || this.solidAt(x + r, y - r * 0.6) || this.solidAt(x - r, y + 1) || this.solidAt(x + r, y + 1);
    if (hit(o.x, o.y)) {
      // embedded (spawned badly, or a gate rose on it): step to the nearest open spot
      search: for (let rr = 1; rr <= 20; rr++) for (let a = 0; a < 16; a++) { const x = o.x + Math.cos(a * 0.3927) * rr, y = o.y + Math.sin(a * 0.3927) * rr; if (!hit(x, y)) { o.x = x; o.y = y; break search; } }
    }
    if (!hit(nx, o.y)) o.x = nx; else o.vx = 0;
    if (!hit(o.x, ny)) o.y = ny; else o.vy = 0;
    for (const [px, py, pr] of this.S.solid || []) {
      const dx = o.x - px, dy = (o.y - py) * 1.4, d = Math.hypot(dx, dy), m = pr + r;
      if (d < m && d > 0.01) {
        const qx = px + dx / d * m, qy = py + dy / d * m / 1.4;
        if (!hit(qx, qy)) { o.x = qx; o.y = qy; } else if (!hit(qx, o.y)) o.x = qx; else if (!hit(o.x, qy)) o.y = qy;
      }
    }
  }
  remove(mesh) { this.R.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }
  dropLight(L) { const i = this.S.lights.indexOf(L); if (i >= 0) this.S.lights.splice(i, 1); }
  num(x, y, v, crit, col, who) {
    if (this.settings.numbers === false) return;
    // merge rapid hits on the same target into one ticking number
    const prev = who && this.nums.find((n) => n.who === who && n.t < 0.35);
    if (prev) { prev.v += v; prev.crit = prev.crit || crit; prev.t = Math.min(prev.t, 0.04); prev.y = y; return; }
    this.nums.push({ x: x + rnd(-3, 3), y, v, crit, col, t: 0, vx: rnd(-18, 18), who });
  }
  randomFloor(minD) {
    for (let k = 0; k < 200; k++) {
      const x = rnd(3, this.map.w - 3) * T, y = rnd(4, this.map.h - 2) * T;
      if (this.solidAt(x, y) || this.solidAt(x + 8, y) || this.solidAt(x - 8, y) || this.solidAt(x, y - 8)) continue;
      if (Math.hypot(x - this.player.x, y - this.player.y) < minD) continue;
      return [x, y];
    }
    return [this.player.x + 100, this.player.y];
  }

  // ------------------------------------------------------------------ combat events
  // lightning that jumps from a struck enemy to the nearest others
  chain(from, dmg, n) {
    let src = from; const done = new Set([from]);
    for (let k = 0; k < n; k++) {
      let best = null, bd = 80; for (const o of this.enemies) { if (o.dead || done.has(o)) continue; const d = Math.hypot(o.x - src.x, o.y - src.y); if (d < bd) { bd = d; best = o; } }
      if (!best) break; done.add(best);
      this.P.add({ t: 'arc', x: src.x, y: src.y - 12, x1: best.x, y1: best.y - 12, ramp: RGB.teal, life: 0.14 }); this.P.star(best.x, best.y - 10, 0, 5, RGB.teal);
      this.hurtEnemy(best, dmg, 0, 0, false); src = best;
    }
  }
  grantCard() { this.levelUps = (this.levelUps || 0) + 1; this.gainXp(0); }
  // Anima Siphon: tearing through a staggered enemy rips its stolen Anima free. This is the hero's main heal.
  siphon(e) {
    const p = this.player, P = this.P, dx = p.dashDir ? p.dashDir[0] : 1, dy = p.dashDir ? p.dashDir[1] : 0;
    e.stagT = 0; e.stagCd = e.D.boss ? 6 : 3; this.siphons = (this.siphons || 0) + 1;
    const heal = Math.round(p.maxHp * (e.D.boss || e.D.big ? 0.25 : 0.18) * (1 + (this.stats.siphon || 0)));
    if (this.stats.siphonNova) { for (const o of this.enemies) { const d = Math.hypot(o.x - e.x, o.y - e.y); if (o !== e && !o.dead && d < 60) this.hurtEnemy(o, Math.round(20 * (1 + this.stats.dmg)), (o.x - e.x) / (d || 1), (o.y - e.y) / (d || 1), false); } P.shock(e.x, e.y, 4, 60, 0.3, RGB.ember, 4, 3); } p.hp = Math.min(p.maxHp, p.hp + heal); this.anima = Math.min(this.maxAnima, this.anima + 14);
    this.num(p.x, p.y - 34, '+' + heal, false, '#7fe07f');
    P.slash(e.x, e.y + 2, Math.atan2(dy, dx), 1, 6, 30, 3.0, [RGB.teal[1], RGB.teal[2], RGB.teal[3], RGB.teal[4], RGB.teal[5], [255, 255, 255]], 0.22);
    P.shock(e.x, e.y, 3, 34, 0.3, RGB.teal, 6, 3); P.flash(e.x, e.y - 8, 8, 0.1, RGB.teal); P.sparks(e.x, e.y - 8, Math.atan2(dy, dx), 18, RGB.teal, 220, 1.2);
    for (let i = 0; i < 5; i++) P.soul(e.x, e.y, p, RGB.teal, () => {});
    this.pulse(e.x, e.y - 8, 150, [0.3, 1, 0.85], 1.8, 6); this.stop(0.09); this.addTrauma(0.4); audio.play('soul', e); audio.play('cleave', e);
    p.dashCd = Math.min(p.dashCd, 0.15); p.iframes = Math.max(p.iframes, 0.35);
    this.hurtEnemy(e, Math.round(e.maxHp * (e.D.boss ? 0.06 : e.D.big ? 0.3 : 0.6)), dx, dy, true);
  }
  hurtEnemy(e, dmg, dirX, dirY, crit) {
    const heavy = e.kind === 'alchemist' ? 30 : e.D.big ? 8 : e.kind === 'penitent' ? 2.5 : 1;
    if (e.dormant) this.wakePack(e);
    dmg = Math.round(dmg * this.levelDmg);
    if (e.stagT > 0 && this.stats.stagDmg) dmg = Math.round(dmg * (1 + this.stats.stagDmg));
    // a Cantor's ward soaks most of a blow; a Penitent's plate turns blows that land on its front
    if (e.ward > 0) { dmg = Math.max(1, Math.round(dmg * 0.5)); if (Math.random() < 0.5) this.P.star(e.x, e.y - 12, Math.atan2(dirY, dirX) + Math.PI, 5, RGB.violet); }
    else if (ENEMY_ROLES && e.kind === 'penitent' && !(e.stagT > 0) && e.state === 'move' && (dirX || dirY) && dirX * Math.cos(e.face) + dirY * Math.sin(e.face) < -0.35) {
      dmg = Math.max(1, Math.round(dmg * 0.5)); this.P.sparks(e.x, e.y - 12, Math.atan2(dirY, dirX) + Math.PI, 6, RGB.metal, 150, 0.9); audio.play('hit_stone', e);
      if (!this.profile.tutPlate) { this.profile.tutPlate = 1; this.toast('Its plate turns blows from the front: get behind it', '#c4c0bf'); }
    }
    e.hp -= dmg; e.flash = 0.06; e.squash = 0.08; e.vx += dirX * (crit ? 110 : 60) / heavy; e.vy += dirY * (crit ? 110 : 60) / heavy;
    this.num(e.x, e.y - 30, dmg, crit, null, e);
    if (crit) { this.stop(0.035); this.addTrauma(0.12); audio.play('crit', e); } if (e.hp > 0) audio.vox(e, 'hurt');
    // stagger: sustained punishment makes an enemy reel, open to an Anima Siphon (dash into it)
    if (e.hp > 0 && !(e.stagT > 0) && !(e.stagCd > 0)) {
      e.stag = (e.stag || 0) + dmg * (crit ? 1.5 : 1) * (1 + (this.stats.stagger || 0));
      if (e.stag >= e.maxHp * (e.D.boss ? 0.16 : e.D.big ? 0.28 : 0.36)) {
        e.stag = 0; e.stagT = e.D.boss ? 1.0 : 1.6; e.vx *= 0.3; e.vy *= 0.3;
        this.P.ring(e.x, e.y, 3, 22, 0.3, RGB.teal, 6); this.P.star(e.x, e.y - 14, -Math.PI / 2, 9, RGB.teal); this.P.sparks(e.x, e.y - 10, -Math.PI / 2, 10, RGB.teal, 120, 1.6);
        this.stop(0.05); this.addTrauma(0.15); audio.play('crit', e);
        if (!this.profile.tutSiphon) { this.profile.tutSiphon = 1; this.banner = { text: 'Staggered', sub: 'Dash into a reeling enemy to siphon its Anima and heal', t: -1.2, col: '#3fe0c8' }; }
      }
    }
    if (e.hp <= 0) this.killEnemy(e, dirX, dirY);
  }
  killEnemy(e, dx, dy) {
    e.dead = true; this.kills++; if (this.boss === e && e.kind !== 'alchemist') this.boss = null; this.dropsFor(e); this.gainXp((e.elite ? 45 : e.D.xp) * difficultyOf(this.settings).xp / 100);
    if (this.stats.animaKill) this.anima = Math.min(this.maxAnima, this.anima + this.stats.animaKill);
    if (this.stats.burnSpread && e.burn > 0) for (const o of this.enemies) if (!o.dead && o !== e && Math.hypot(o.x - e.x, o.y - e.y) < 60) o.burn = 3;
    if (this.stats.lifeOnKill) { const p = this.player; p.hp = Math.min(p.maxHp, p.hp + this.stats.lifeOnKill); }
    const big = e.kind === 'penitent' || e.D.big || e.kind === 'alchemist';
    audio.play(e.kind === 'alchemist' ? 'boss_death' : big ? 'death_big' : 'death_small', e); audio.vox(e, 'die');
    if (e.kind === 'alchemist') {
      this.stop(0.45); this.addTrauma(1); this.slowmo = 1.4;
      for (let i = 0; i < 4; i++) this.P.ring(e.x, e.y - 20, 4, 40 + i * 30, 0.5 + i * 0.2, i % 2 ? RGB.teal : RGB.violet, 0);
      this.P.gibs(e.x, e.y, 60, e.D.gib, 180); this.P.sparks(e.x, e.y - 20, 0, 80, RGB.teal, 260, Math.PI); this.P.smoke(e.x, e.y, 30, [30, 50, 46], 80);
      this.pulse(e.x, e.y - 30, 400, [0.4, 1, 0.9], 3, 1.2);
      for (let i = 0; i < 2; i++) this.dropLoot(e.x, e.y, 'item', rollItem(this.floor + 1, i === 0 ? 4 : 3, 1));
      for (let i = 0; i < 20; i++) { this.dropLoot(e.x, e.y, 'gold'); this.loot[this.loot.length - 1].amount = 8; }
      for (let i = 0; i < 6; i++) this.dropLoot(e.x, e.y, 'shard');
      this.banner = { text: 'The Alchemist Falls', sub: 'An Anima Shard sings with a stolen memory', t: 0, col: '#3fe0c8' };
      clearBossEffects(this, e); this.P.clearTelegraphs();
      this.boss = null; for (const q of this.enemies) if (q !== e && !q.dead && q.room === e.room) { q.hp = 0; this.killEnemy(q, 0, -1); }
    }
    if (e.D.big && !e.D.boss) { this.stop(0.14); this.addTrauma(0.7); this.P.gibs(e.x, e.y, 30, e.D.gib, 140); this.P.ring(e.x, e.y, 4, 48, 0.5, e.kind === 'warden' ? RGB.teal : RGB.ember); }
    this.stop(big ? 0.09 : 0.05); this.addTrauma(big ? 0.45 : 0.25);
    const cx = e.x, cy = e.y;
    this.P.gibs(cx, cy, big ? 28 : 16, e.D.gib, big ? 110 : 90);
    this.P.sparks(cx, cy, Math.atan2(dy, dx), big ? 22 : 14, RGB.ember, 170, 1.3);
    this.P.ring(cx, cy, 3, big ? 30 : 20, 0.35, RGB.ember); this.P.shock(cx, cy, 2, big ? 34 : 22, 0.28, RGB.ember, 4, big ? 4 : 2);
    this.P.flash(cx, cy, big ? 9 : 6, 0.12, RGB.ember);
    this.P.smoke(cx, cy, big ? 14 : 8);
    this.P.embers(cx, cy, 10);
    // the body itself bursts: its current frame shatters into chunks flung along the killing blow
    const f = e.curF;
    if (f && f.img) {
      const kd = Math.hypot(dx, dy) || 1;
      this.P.shatter(f.img, f.ax ?? e.ch?.ax ?? (f.img.w >> 1), f.ay ?? e.ch?.ay ?? f.img.h, cx, cy, { dirX: dx / kd * 1.4, dirY: dy / kd * 1.4, power: big ? 1.25 : 1.05, min: 3, max: big ? 6 : 5, flip: !!e.curFlip, life: 2.4, white: 0.09, up: 1.2, bright: 0.8 });
    }
    // directional ichor spray along the blow, plus a trail of splats
    const ka = Math.atan2(dy || 0.001, dx || 0.001);
    for (let i = 0; i < (big ? 34 : 20); i++) { const a = ka + (Math.random() - 0.5) * 0.9, s = 60 + Math.random() * (big ? 200 : 150); this.P.add({ t: 'gib', x: cx, y: cy, z: 8 + Math.random() * 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vz: 20 + Math.random() * 60, g: 360, life: 1.4 + Math.random(), col: e.D.gib[(Math.random() * e.D.gib.length) | 0], size: Math.random() < 0.4 ? 2 : 1, drag: 1.6 }); }
    for (let i = 1; i <= (big ? 3 : 2); i++) { const sx = cx + Math.cos(ka) * i * 11 + (Math.random() - 0.5) * 6, sy = cy + Math.sin(ka) * i * 8; const sd = this.R.sprite(splatImg(e.D.splat, 10 - i * 2, 5 - i), { kind: 2, x: sx, y: sy, ax: 5 - i, ay: 3 }); this.decals.push(sd); }
    // anima souls rise from the kill and streak into the hero, refilling Anima
    const souls = e.kind === 'alchemist' ? 14 : big ? 4 : 2;
    for (let i = 0; i < souls; i++) this.P.soul(cx, cy, this.player, RGB.violet, () => { this.anima = Math.min(this.maxAnima, this.anima + 2); audio.play('soul'); this.P.flash(this.player.x, this.player.y - 10, 3, 0.08, RGB.violet); this.P.sparks(this.player.x, this.player.y - 10, -Math.PI / 2, 3, RGB.violet, 60, 1.2); });
    this.P.shock(cx, cy, 1, big ? 46 : 30, 0.22, [[40, 10, 10], [120, 30, 20], [255, 255, 255], [255, 255, 255], [255, 255, 255], [255, 255, 255]], 6, big ? 3 : 2);
    this.pulse(cx, cy - 8, big ? 150 : 110, [1.0, 0.55, 0.25], 1.6, 5);
    const d = this.R.sprite(splatImg(e.D.splat, big ? 24 : 18, big ? 11 : 9), { kind: 2, x: cx, y: cy + 2, ax: big ? 12 : 9, ay: big ? 6 : 5 });
    this.decals.push(d); while (this.decals.length > 48) this.remove(this.decals.shift());
  }
  // Enemy hits roll around their base (the reference's "sum plus or minus a range"), and knock the
  // hero back by the attack's level: most attacks barely move you, a few throw you.
  hurtPlayer(dmg, dx, dy, kb = 'none', fx = null) {
    const p = this.player; if (p.iframes > 0 || p.dashT > 0 || p.dead || this.onStair) return;
    dmg = Math.round(dmg * (0.88 + Math.random() * 0.24) * this.dangerK * (1 - Math.min(0.6, this.stats.armor)));
    if (fx) this.afflict(...fx); p.hp -= dmg; p.iframes = 0.5; audio.play('hurt'); audio.play('hero_hurt'); this.flashRed = this.settings.flash === false ? 0 : 0.35; this.stop(0.06); this.addTrauma(0.5);
    const K = KNOCKBACK[kb] ?? KNOCKBACK.none; p.vx += dx * K; p.vy += dy * K;
    this.num(p.x, p.y - 30, dmg, false, '#ff5a4a'); this.tookDmg = (this.tookDmg || 0) + dmg;
    this.P.sparks(p.x, p.y, Math.atan2(dy, dx), 10, RGB.rust, 120, 1.2);
    this.P.gibs(p.x, p.y, 6, [RGB.rust[2], RGB.rust[3]], 70);
    if (p.hp <= 0 && this.stats.secondWind && !this.usedWind) { this.usedWind = true; p.hp = 1; p.iframes = 2; this.banner = { text: 'Second Wind', sub: 'Not yet.', t: 0, col: '#f3d7a4' }; this.P.shock(p.x, p.y, 4, 70, 0.4, RGB.ember, 4, 4); for (const e of this.enemies) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < 90) { e.vx += (e.x - p.x) / (d || 1) * 300; e.vy += (e.y - p.y) / (d || 1) * 300; } } }
    if (p.hp <= 0) { p.hp = 0; p.dead = 2.2; audio.play('player_death'); this.P.ring(p.x, p.y, 3, 40, 0.6, RGB.violet); this.P.sparks(p.x, p.y, 0, 30, RGB.violet, 160, 3.2); this.addTrauma(0.8); }
  }
  enemyShoot(e, ang, spd, img, dmg, lc = [1.0, 0.5, 0.2]) {
    const x = e.x + Math.cos(ang) * 6, y = e.y - (e.kind === 'alchemist' ? 26 : 12);
    const m = this.R.sprite(img, { kind: 1, x, y, ax: img.w >> 1, ay: img.h >> 1 });
    const L = { x, y, r: 40, c: lc, i: 0.6, base: 0.6 }; if (this.eshots.length < 40) this.S.lights.push(L); else L.skip = true;
    this.eshots.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 4, m, L, dmg });
  }

  // ------------------------------------------------------------------ update
  update(rawDt) {
    const inp0 = this.input;
    if (inp0.pressed.has('Escape')) {
      if (this.pause) { if (this.pause.sub) this.pause.sub = null; else this.pause = null; }
      else if (this.paused) this.paused = false;
      else if (this.panel) this.panel = null;
      else if (this.reading) this.reading = null;
      else if (!this.perkChoice) { this.pause = { sub: null, sel: 0 }; audio.play('pause'); }
      inp0.pressed.delete('Escape');
    }
    if (this.pause) { inp0.poll(); this.handlePauseInput(); inp0.endFrame(); return; }
    if (inp0.pressed.has('KeyI') || inp0.pressed.has('Tab')) { this.paused = !this.paused; this.invHover = null; this.wasDown = true; audio.play(this.paused ? 'pause' : 'ui_back'); }
    if (this.paused) { inp0.poll(); this.handleInventoryClicks(); inp0.endFrame(); return; }
    if (this.perkChoice) {
      inp0.poll(); const pc = this.perkChoice; pc.t += rawDt;
      let pick = -1; ['Digit1', 'Digit2', 'Digit3'].forEach((k, i) => { if (inp0.pressed.has(k)) pick = i; });
      if (inp0.mouse.down && !this.wasDown && pc.hover >= 0 && pc.t > 0.3) pick = pc.hover;
      if (this.autoPick && pc.t > 0.8) pick = 0;
      this.wasDown = inp0.mouse.down;
      if (pick >= 0 && pc.options[pick]) {
        this.profile.perks.push(pc.options[pick].id); audio.play('perk'); this.applyStats(true); this.toast('Echo: ' + pc.options[pick].name, '#e6c6ff');
        this.perkChoice = this.levelUps > 0 ? (this.levelUps--, { options: rollPerks(this.profile.perks), t: 0 }) : null;
      }
      inp0.endFrame(); return;
    }
    if (this.reading) {
      // a memory or a journal page holds the world still until it is put down
      inp0.poll(); const rd = this.reading; rd.t += rawDt;
      if (rd.t > 0.5 && (inp0.pressed.has('KeyE') || inp0.pressed.has('Space') || inp0.pressed.has('Enter') || (inp0.mouse.down && !this.wasDown))) this.reading = null;
      this.wasDown = inp0.mouse.down; inp0.endFrame(); return;
    }
    let dt = rawDt;
    if (this.hitstop > 0) { this.hitstop -= rawDt; dt = rawDt * 0.04; }
    else if (this.slowmo > 0) { this.slowmo -= rawDt; dt = rawDt * 0.35; }
    this.t += dt; const p = this.player, inp = this.input, P = this.P;
    inp.poll();
    { const B = this.buf, frozen = this.hitstop > 0;
      for (const k in B) if (B[k] > 0 && !frozen) B[k] -= rawDt;
      if (inp.dash()) B.dash = 0.16; if (inp.melee()) B.melee = 0.18;
      if (inp.pressed.has('KeyQ')) B.nova = 0.2; if (inp.pressed.has('KeyR')) B.orb = 0.2;
      if (inp.pressed.has('KeyE') || (inp.usingPad && inp.pad?.buttons[4]?.pressed)) B.lance = 0.2;
      if (p.dead || this.mode === 'town') B.nova = B.lance = B.orb = 0; }
    // ---- aim
    if (inp.usingPad && inp.padAim && Math.hypot(inp.padAim.x, inp.padAim.y) > 0.3) p.aim = Math.atan2(inp.padAim.y, inp.padAim.x);
    else if (!inp.usingPad) p.aim = Math.atan2(inp.mouse.y + this.cam.y - (p.y - 12), inp.mouse.x + this.cam.x - p.x);
    // ---- death / respawn
    if (p.dead) { p.dead -= dt; if (p.dead <= 0 && this.mode === 'dungeon' && this.onDeath) { this.onDeath(); return; } if (p.dead <= 0) { p.dead = 0; p.hp = p.maxHp; p.iframes = 1.5; P.ring(p.x, p.y, 2, 24, 0.5, RGB.violet); } }
    // ---- move / dash
    const mv = p.dead ? { x: 0, y: 0 } : inp.move();
    p.dashCd -= dt; p.fireCd -= dt; p.iframes -= dt;
    if (!p.dead && this.buf.dash > 0 && p.dashCd <= 0) {
      this.buf.dash = 0;
      const dl = Math.hypot(mv.x, mv.y);
      const dx = dl > 0.1 ? mv.x / dl : Math.cos(p.aim), dy = dl > 0.1 ? mv.y / dl : Math.sin(p.aim);
      p.dashT = 0.17; audio.play('dash'); audio.play('hero_dash'); p.dashCd = 0.6 * (1 - Math.min(0.6, this.stats.dashCd)); p.dashDir = [dx, dy];
      P.feathers(p.x, p.y - 10, 14, Math.atan2(dy, dx)); P.ring(p.x, p.y, 2, 12, 0.25, RGB.violet, 2); P.smoke(p.x, p.y, 4, [44, 38, 56], 20);
      this.addTrauma(0.08);
    }
    this.updateAfflictions(dt);
    const SPEED = p.fx && p.fx.stun > 0 ? 0 : 96 * (1 + this.stats.moveSpeed);
    if (p.dashT > 0) {
      p.dashT -= dt; p.vx = p.dashDir[0] * 340; p.vy = p.dashDir[1] * 340;
      p.ghostT -= dt; if (p.ghostT <= 0) { p.ghostT = 0.03; this.spawnGhost(); }
      for (const e of this.enemies) if (!e.dead && e.stagT > 0 && Math.hypot(e.x - p.x, (e.y - p.y) * 1.2) < e.r + 14) this.siphon(e);
      if (this.stats.dashDmg) for (const e of this.enemies) if (!e.dead && e.dashHit !== p.dashCd && Math.hypot(e.x - p.x, (e.y - p.y) * 1.2) < e.r + 10) { e.dashHit = p.dashCd; this.hurtEnemy(e, Math.round(this.stats.dashDmg * (1 + this.stats.dmg)), p.dashDir[0], p.dashDir[1], false); P.star(e.x, e.y - 10, 0, 6, RGB.violet); }
    } else { const acc = 1 - Math.exp(-dt * 18); p.vx += (mv.x * SPEED - p.vx) * acc; p.vy += (mv.y * SPEED - p.vy) * acc; }
    this.collide(p, p.x + p.vx * dt, p.y + p.vy * dt);
    p.moving = Math.hypot(p.vx, p.vy) > 12; p.face = p.aim;
    // ---- fire
    if (!p.dead && this.mode !== 'town' && inp.fire() && p.fireCd <= 0 && p.dashT <= 0) {
      const ST = this.stats;
      const GN = GUNS[(this.equip.weapon && this.equip.weapon.base.gun) || 'repeater'];
      p.fireCd = GN.cd / (1 + ST.fireRate); audio.play('bolt', { rate: GN.pitch, vol: GN.vol });
      const shots = GN.shots + Math.round(ST.multishot);
      for (let si = 0; si < shots; si++) {
      const a = p.aim + rnd(-GN.jit, GN.jit) + (si - (shots - 1) / 2) * GN.fan, sp = GN.speed * (GN.shots > 1 ? rnd(0.85, 1.1) : 1);
      const mx = p.x + Math.cos(a) * 10, my = p.y - 12 + Math.sin(a) * 7;
      const m = this.R.sprite(this.boltImg, { kind: 1, x: mx, y: my, ax: 9, ay: 3, rot: a });
      const L = { x: mx, y: my, r: 54, c: [0.7, 0.35, 1.0], i: 0.55, base: 0.55 }; this.S.lights.push(L);
      this.bolts.push({ x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: GN.life, m, L, a, pierce: GN.pierce + Math.round(ST.pierce), mul: GN.dmg, arc: GN.arc, hitSet: new Set() });
      }
      const a = p.aim, mx = p.x + Math.cos(a) * 10, my = p.y - 12 + Math.sin(a) * 7;
      P.muzzle(mx, my + 12, a, 21, RGB.violet, 12, true); P.sparks(mx, my + 12, a, 9, RGB.violet, 230, 0.55); P.add({ t: 'gib', x: p.x, y: p.y, z: 12, vx: -Math.sin(a) * 40 + rnd(-10, 10), vy: Math.cos(a) * 20, vz: 60, g: 300, life: 0.6, col: RGB.violet[2], size: 1, drag: 2 });
      this.pulse(mx, my, 110, [0.85, 0.6, 1.0], 1.1, 16);
      p.vx -= Math.cos(a) * 8; p.vy -= Math.sin(a) * 8; this.addTrauma(0.035);
    }
    // ---- melee: wide crescent slash, 3-hit combo (third swing is a heavy cleave)
    p.meleeCd = (p.meleeCd || 0) - dt;
    if (!p.dead && this.buf.melee > 0 && p.meleeCd <= 0) {
      this.buf.melee = 0;
      p.combo = (p.comboT > 0 ? (p.combo || 0) + 1 : 0) % 3; p.comboT = 0.7; p.meleeCd = p.combo === 2 ? 0.42 : 0.26;
      const heavy = p.combo === 2, a = p.aim, dir = p.combo === 1 ? -1 : 1, reach = heavy ? 46 : 38, arc = heavy ? 3.4 : 2.6;
      audio.play(heavy ? 'cleave' : 'swing'); audio.play(heavy ? 'hero_heavy' : 'hero_swing');
      const cx0 = p.x, cy0 = p.y - 10;
      P.slash(cx0, cy0 + 12, a, dir, reach - (heavy ? 22 : 16), reach, arc, heavy ? RGB.ember : RGB.violet, heavy ? 0.26 : 0.2);
      P.slash(cx0, cy0 + 12, a, dir, reach - 6, reach + 4, arc * 0.9, [RGB.violet[0], RGB.violet[1], RGB.violet[2], RGB.violet[3], RGB.violet[4], [255, 255, 255]], 0.12);
      p.vx += Math.cos(a) * (heavy ? 150 : 90); p.vy += Math.sin(a) * (heavy ? 150 : 90);
      this.addTrauma(heavy ? 0.18 : 0.07);
      let hits = 0;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = e.x - p.x, dy = (e.y - 8) - cy0, dd = Math.hypot(dx, dy * 1.2);
        let da = Math.atan2(dy, dx) - a; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        if (dd < reach + e.r && Math.abs(da) < arc / 2 + 0.2) {
          const crit = Math.random() < this.stats.crit + (heavy ? 0.15 : 0), base = (heavy ? 26 : 15) * (1 + this.stats.dmg) * (1 + (this.stats.meleeDmg || 0));
          const dmg = Math.round(base * (crit ? 1 + this.stats.critDmg : 1) * rnd(0.9, 1.1)), l = dd || 1;
          this.hurtEnemy(e, dmg, dx / l, dy / l, crit);
          const kb = (heavy ? 260 : 150) / (e.D.big || e.D.boss ? 6 : e.kind === 'penitent' ? 2.5 : 1); e.vx += dx / l * kb; e.vy += dy / l * kb;
          P.star(e.x, e.y - 10, Math.atan2(dy, dx), heavy ? 10 : 7, heavy ? RGB.ember : RGB.violet);
          P.sparks(e.x, e.y - 6, Math.atan2(dy, dx), heavy ? 14 : 8, heavy ? RGB.ember : RGB.violet, 200, 0.7);
          hits++;
        }
      }
      hits += hitBreakables(this, (b) => { const dx = b.x - p.x, dy = (b.y - 8) - cy0, dd = Math.hypot(dx, dy * 1.2); let da = Math.atan2(dy, dx) - a; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2; return dd < reach + b.r + 4 && Math.abs(da) < arc / 2 + 0.3; }, Math.cos(a), Math.sin(a), heavy ? 2 : 1);
      if (hits) { this.stop(heavy ? 0.085 : 0.045); audio.play('melee_hit'); this.addTrauma(heavy ? 0.3 : 0.12); this.pulse(p.x + Math.cos(a) * 24, p.y - 10, heavy ? 170 : 110, heavy ? [1, 0.6, 0.3] : [0.8, 0.5, 1], heavy ? 1.8 : 1.1, 10); }
      if (heavy) P.shock(p.x + Math.cos(a) * 20, p.y + Math.sin(a) * 14, 4, 40, 0.3, RGB.ember, 2, 3);
    }
    p.comboT = (p.comboT || 0) - dt;
    // ---- bolts (sub-stepped so fast bolts never tunnel through thin enemies)
    for (const b of this.bolts) {
      let hit = false;
      for (let s = 0; s < 3 && !hit; s++) {
        b.x += b.vx * dt / 3; b.y += b.vy * dt / 3;
        if (this.wallAt(b.x, b.y + 12)) { hit = true; hitBreakables(this, (q) => q.secret && Math.abs(b.x - q.x) < 17 && Math.abs(b.y + 12 - q.y) < 26, Math.cos(b.a), Math.sin(b.a), 1); audio.play('hit_stone', b); P.sparks(b.x, b.y + 12, b.a + Math.PI, 6, RGB.violet, 110, 1.0); P.star(b.x, b.y + 12, b.a + Math.PI, 5, RGB.violet); this.pulse(b.x, b.y, 50, [0.75, 0.45, 1.0], 0.6, 16); P.smoke(b.x, b.y + 12, 2, [50, 44, 60], 12); }
        for (const e of this.enemies) if (!e.dead && !b.hitSet.has(e) && Math.abs(b.x - e.x) < e.r + 3 && b.y + 12 > e.y - (e.kind === 'alchemist' ? 70 : e.D.big ? 46 : e.kind === 'penitent' ? 30 : 22) && b.y + 12 < e.y + 3) {
          const ST = this.stats, crit = Math.random() < ST.crit; const dmg = Math.round(rnd(7, 10.5) * (b.mul || 1) * (1 + ST.dmg) * (crit ? 1 + ST.critDmg : 1));
          if (Math.random() < ST.burn) { e.burn = 3; }
          const l = Math.hypot(b.vx, b.vy); this.hurtEnemy(e, dmg, b.vx / l, b.vy / l, crit); audio.play('hit_flesh', e);
          if (b.arc || (crit && ST.critArc)) this.chain(e, Math.round(dmg * 0.6), (b.arc || 0) + (crit ? ST.critArc || 0 : 0));
          P.sparks(b.x, b.y + 12, b.a, crit ? 12 : 7, crit ? RGB.ember : RGB.violet, 160, 0.7); P.star(b.x, b.y + 12, b.a, crit ? 9 : 6, crit ? RGB.ember : RGB.violet); P.scorch(b.x, b.y + 13, 2); this.pulse(b.x, b.y, crit ? 90 : 60, crit ? [1, 0.6, 0.3] : [0.75, 0.45, 1.0], crit ? 1.2 : 0.7, 16);
          b.hitSet.add(e); if (b.pierce > 0) { b.pierce--; } else { hit = true; } break;
        }
      }
      if (b.life > 0 && hitBreakables(this, (q) => Math.abs(b.x - q.x) < q.r + 3 && b.y + 12 > q.y - q.h * 0.75 && b.y + 12 < q.y + 3, Math.cos(b.a), Math.sin(b.a), 1)) { b.life = 0; P.star(b.x, b.y + 12, b.a + Math.PI, 6, RGB.violet); }
      P.add({ t: 'spark', x: b.x - b.vx * 0.012, y: b.y + 12 - b.vy * 0.012, z: 12, vx: b.vx * 0.05 + rnd(-8, 8), vy: b.vy * 0.05 + rnd(-8, 8), life: rnd(0.1, 0.2), ramp: RGB.violet, drag: 6 });
      b.life -= dt; if (hit) b.life = 0;
      b.L.x = b.x; b.L.y = b.y; this.R.place(b.m, b.x, b.y, b.y + 12, false, b.a);
    }
    for (const b of this.bolts) if (b.life <= 0) { this.remove(b.m); this.dropLight(b.L); }
    this.bolts = this.bolts.filter((b) => b.life > 0);
    // ---- enemy shots
    for (const s of this.eshots) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (Math.random() < dt * 20) P.add({ t: 'spark', x: s.x, y: s.y + 12, z: 12, vx: rnd(-10, 10), vy: rnd(-10, 10), vz: 0, life: 0.25, ramp: s.L.c[1] > 0.8 ? RGB.teal : RGB.ember, drag: 2 });
      if (this.wallAt(s.x, s.y + 12)) { s.life = 0; P.flash(s.x, s.y + 12, 3, 0.08, RGB.ember, 12); P.sparks(s.x, s.y + 12, 0, 5, RGB.ember, 70, 3); }
      if (!p.dead && Math.hypot(s.x - p.x, (s.y + 12) - (p.y - 2)) < 6) { s.life = 0; this.hurtPlayer(s.dmg, s.vx / 120, s.vy / 120, 'veryLow', s.fx || null); P.flash(s.x, s.y + 12, 4, 0.1, RGB.ember, 12); }
      s.L.x = s.x; s.L.y = s.y; this.R.place(s.m, s.x, s.y, s.y + 12);
    }
    for (const s of this.eshots) if (s.life <= 0) { this.remove(s.m); if (!s.L.skip) this.dropLight(s.L); }
    this.eshots = this.eshots.filter((s) => s.life > 0);
    // ---- potions
    if (inp.pressed.has('KeyF') && this.profile.potions > 0 && !p.dead && p.hp < p.maxHp && !this.stats.noPotion) {
      this.profile.potions--; audio.play('potion'); const h = Math.round(p.maxHp * 0.25 * (this.stats.potionPower || 1)); p.hp = Math.min(p.maxHp, p.hp + h);
      this.num(p.x, p.y - 30, '+' + h, false, '#7fe07f'); P.ring(p.x, p.y, 2, 20, 0.4, RGB.rust, 0); this.pulse(p.x, p.y - 10, 90, [1, 0.3, 0.3], 1.0, 4);
    }
    if (this.mode === 'dungeon') this.updateObjectives(dt, rawDt);
    updateFlasks(this, dt); this.updateGates(dt); this.updateSkills(dt); this.updateLoot(dt); this.profile.hp = p.hp;
    for (const t of this.toasts) t.t += rawDt; this.toasts = this.toasts.filter((t) => t.t < 2.4);
    // ---- enemies
    for (const e of this.enemies) if (!e.dead) this.updateEnemy(e, dt);
    for (const e of this.enemies) if (e.dead) { this.remove(e.mesh); this.remove(e.shadow); this.dropLight(e.light); }
    this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.mode === 'arena') {
      if (this.enemies.length === 0 && !this.waveT) this.waveT = 1.2;
      if (this.waveT) { this.waveT -= dt; if (this.waveT <= 0) { this.waveT = 0; this.nextWave(); } }
    } else if (this.mode === 'town') this.updateTown(dt); else this.updateEncounters(dt);
    // ---- dash ghosts
    for (const g of this.ghosts) { g.t -= dt; g.m.material.uniforms.alpha.value = Math.max(0, g.t / 0.22) * 0.32; }
    for (const g of this.ghosts) if (g.t <= 0) this.remove(g.m);
    this.ghosts = this.ghosts.filter((g) => g.t > 0);
    // ---- light pulses
    for (const q of this.pulses) q.L.i *= Math.exp(-q.decay * dt);
    for (const q of this.pulses) if (q.L.i < 0.03) this.dropLight(q.L);
    this.pulses = this.pulses.filter((q) => q.L.i >= 0.03);
    // ---- player anim
    p.animT += dt;
    const { frames, flip } = framesFor(this.chars.hero, p.moving ? 'run' : 'idle', p.face);
    const f = frames[Math.floor(p.animT * (p.moving ? 12 : 6)) % frames.length];
    this.R.setImage(p.mesh, f.img, f.emi); this.R.setPivot(p.mesh, f); p.cur = { f, flip };
    const blink = p.iframes > 0 && Math.floor(this.t * 20) % 2 === 0;
    p.mesh.visible = !p.dead && !blink; p.mesh.material.uniforms.flash.value = p.iframes > 0.6 ? 0.45 : 0;
    this.R.place(p.mesh, p.x, p.y, p.y, flip); this.R.place(p.shadow, p.x, p.y - 1, p.y); this.R.place(p.ring, p.x, p.y - 1, p.y - 30); p.ring.visible = !p.dead;
    p.light.x = p.x; p.light.y = p.y - 12;
    // ---- particles, numbers
    P.motes(this.cam.x, this.cam.y);
    if (this.S.water && this.S.water.length && Math.random() < dt * 25) { const [wx, wy] = this.S.water[(Math.random() * this.S.water.length) | 0]; P.add({ t: 'spark', x: wx * T + rnd(2, 14), y: wy * T + rnd(6, 14), z: 0, vx: rnd(-4, 4), vy: 0, life: rnd(0.4, 0.9), ramp: [[20, 40, 80], [40, 80, 140], [80, 140, 210], [140, 200, 245], [200, 235, 255], [255, 255, 255]], drag: 1 }); }
    updateBreakables(this, dt);
    P.update(dt);
    for (const n of this.nums) n.t += rawDt;
    this.nums = this.nums.filter((n) => n.t < 0.8);
    // ---- camera: lead toward aim + trauma shake
    const lead = 30;
    let tx = p.x + Math.cos(p.aim) * lead - this.NW / 2, ty = p.y - 12 + Math.sin(p.aim) * lead * 0.7 - this.NH / 2;
    // room framing: bias toward the current room's centre and keep its bounds on screen (less dead black)
    const room = this.roomAt ? this.roomAt(p.x, p.y) : null;
    if (this.camFocus && this.camFocus.t > 0) { this.camFocus.t -= rawDt; tx = this.camFocus.x - this.NW / 2; ty = this.camFocus.y - this.NH / 2; }
    else {
      // Room framing eases in: stepping into a new area starts a slow pan toward its framing instead
      // of jumping to it, and leaving a room eases back to a plain follow.
      if (room !== this.camRoom) { this.camRoom = room; this.camW = 0; this.camFrom = this.camOff || [0, 0]; }
      this.camW = Math.min(1, (this.camW || 0) + rawDt / 1.1);
      const w = this.camW * this.camW * (3 - 2 * this.camW);
      let fx = tx, fy = ty;
      if (room) {
        const rcx = (room.cx + 0.5) * T - this.NW / 2, rcy = (room.cy + 0.5) * T - 10 - this.NH / 2;
        fx += (rcx - fx) * 0.35; fy += (rcy - fy) * 0.35;
        const minX = (room.x - 2) * T, maxX = (room.x + room.w + 2) * T - this.NW, minY = (room.y - (this.mode === 'dungeon' ? 4 : 3)) * T, maxY = (room.y + room.h + 2) * T - this.NH;
        if (maxX > minX) fx = clamp(fx, minX, maxX); else fx = (minX + maxX) / 2;
        if (maxY > minY) fy = clamp(fy, minY, maxY); else fy = (minY + maxY) / 2;
      }
      const from = this.camFrom || [0, 0];
      this.camOff = [from[0] + (fx - tx - from[0]) * w, from[1] + (fy - ty - from[1]) * w];
      tx += this.camOff[0]; ty += this.camOff[1];
    }
    const k = 1 - Math.exp(-rawDt * 6);
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
    this.cam.x = clamp(this.cam.x, 0, this.map.w * T - this.NW); this.cam.y = clamp(this.cam.y, this.mode === 'town' ? 0 : -24, this.map.h * T - this.NH);
    this.trauma = Math.max(0, this.trauma - rawDt * 1.6);
    const sh = this.trauma * this.trauma * 7, tt = performance.now() / 1000;
    this.shake.x = (Math.sin(tt * 91.3) + Math.sin(tt * 57.1)) * 0.5 * sh; this.shake.y = (Math.sin(tt * 77.7 + 1) + Math.sin(tt * 43.9)) * 0.5 * sh;
    this.flashRed = Math.max(0, this.flashRed - rawDt * 1.8);
    this.R.compMat.uniforms.flashAmt.value = this.flashRed * 0.35; this.R.compMat.uniforms.flashCol.value.setRGB(0.7, 0.05, 0.08);
    inp.endFrame();
  }

  // ------------------------------------------------------------------ town
  updateTown(dt) {
    const p = this.player, inp = this.input, S = this.S;
    let best = null, bd = 1e9;
    for (const it of S.interact) { const d = Math.hypot(p.x - it.x, (p.y - it.y) * 1.3); if (d < it.r && d < bd) { bd = d; best = it; } }
    this.prompt = best;
    if (this.panel) {
      if (inp.pressed.has('Escape') || (this.panel.it !== best && !this.panel.sticky)) this.panel = null;
      else if ((inp.pressed.has('KeyE') || (inp.mouse.down && !this.wasDownP && this.panel.btnHover)) && this.panel.t > 0.15) this.panelAction();
      this.wasDownP = inp.mouse.down;
      if (this.panel) this.panel.t += dt;
    } else if (best && !this.leaving && (inp.pressed.has('KeyE') || (inp.usingPad && inp.pad?.buttons[0]?.pressed))) {
      if (best.kind === 'portal') { audio.play('gate_down', { rate: 0.8 }); this.leaving = 0.8; this.fadeDur = 0.8; this.leaveTo = 'spire'; }
      else if (best.kind === 'door') { audio.play('ui_select'); this.leaving = 0.25; this.leaveTo = 'in:' + best.id; this.P.smoke(p.x, p.y, 4, [60, 50, 50], 20); }
      else if (best.kind === 'exit') { this.leaving = 0.2; this.leaveTo = 'out'; }
      else { this.panel = { it: best, t: 0 }; audio.play('ui_select'); }
    }
    if (this.leaving) { this.leaving -= dt; if (this.leaving <= 0) { this.leaving = 0; const to = this.leaveTo; if (to && to.startsWith('in:')) this.onEnter && this.onEnter(to.slice(3)); else if (to === 'out') this.onLeaveInterior && this.onLeaveInterior(); else this.onDescend && this.onDescend(); } }
    // wandering Rootlings
    for (const n of S.npcs || []) {
      n.t -= dt;
      if (n.wander) {
        if (n.t <= 0) { n.t = 1 + Math.random() * 3; const a = Math.random() * Math.PI * 2; const bb = n.bounds || [25 * T, 39 * T, 19 * T, 27 * T]; n.tx = Math.max(bb[0], Math.min(bb[1], n.x + Math.cos(a) * 50)); n.ty = Math.max(bb[2], Math.min(bb[3], n.y + Math.sin(a) * 30)); n.walk = Math.random() < 0.7; }
        const dx = n.tx - n.x, dy = n.ty - n.y, d = Math.hypot(dx, dy);
        if (n.walk && d > 2) { n.x += dx / d * 18 * dt; n.y += dy / d * 18 * dt; n.face = Math.atan2(dy, dx); } else n.walk = false;
      }
      n.animT = (n.animT || 0) + dt;
      const { frames, flip } = framesFor(n.ch, n.walk ? 'walk' : 'idle', n.face ?? Math.PI / 2);
      const f = frames[Math.floor(n.animT * (n.walk ? 7 : 5)) % frames.length];
      this.R.setImage(n.mesh, f.img, f.emi); this.R.setPivot(n.mesh, f);
      this.R.place(n.mesh, n.x, n.y, n.y, flip); this.R.place(n.shadow, n.x, n.y - 1, n.y);
    }
  }
  panelAction() {
    const it = this.panel.it; if (it.kind !== 'building') return;
    const b = BUILDINGS.find((q) => q.id === it.id), pr = this.profile, L = pr.town[b.id] || 0;
    if (L >= MAX_LEVEL) return;
    const c = COSTS[L];
    if (pr.gold < c.gold || pr.shards < c.shards) { this.panel.err = 0.8; return; }
    pr.gold -= c.gold; pr.shards -= c.shards; pr.town[b.id] = L + 1; audio.play('restore');
    const B = this.S.buildings[b.id] || { x: this.player.x, y: this.player.y - 20, L: {} }, A = this.S.assets;
    if (L === 0 && B.mesh) { const s2 = A.built[b.sprite]; this.R.setImage(B.mesh, s2.img, s2.emi); this.R.setPivot(B.mesh, s2); B.L.i = B.L.base = 0.9; it.label = 'Enter ' + b.name; it.kind = 'door'; }
    this.P.ring(B.x, B.y, 4, 80, 0.8, RGB.ember, 0); this.P.ring(B.x, B.y, 2, 50, 0.6, RGB.violet, 0); this.P.smoke(B.x, B.y, 24, [90, 80, 70], 70); this.P.embers(B.x, B.y - 20, 30);
    this.P.gibs(B.x, B.y, 20, [RGB.wood[3], RGB.wood[4], RGB.stone[3]], 120);
    this.pulse(B.x, B.y - 40, 260, [1, 0.8, 0.5], 2.2, 1.5); this.stop(0.08); this.addTrauma(0.5);
    this.banner = { text: L === 0 ? b.name + ' Restored' : b.name + ' ' + ['', 'II', 'III'][L], sub: b.bonus(L + 1), t: 0, col: '#e0b56c' };
    this.applyStats(true); this.onSave && this.onSave(); this.townChanged = true; this.panel = null;
  }
  drawTown(ctx) {
    const cx = Math.round(this.cam.x + this.shake.x), cy = Math.round(this.cam.y + this.shake.y);
    if (this.prompt && !this.panel && !this.pause) { const it = this.prompt; drawPrompt(ctx, Math.round(it.x - cx), Math.round(it.y - cy) - (it.kind === 'portal' ? 104 : this.S.interior ? 46 : 100), it.label); }
    if (!this.panel || this.panel.it.kind !== 'building' || this.pause) return;
    const it = this.panel.it, b = BUILDINGS.find((q) => q.id === it.id), L = this.profile.town[b.id] || 0;
    if (this.panel.err > 0) this.panel.err -= this.udt || 0;
    this.panel.btnHover = drawBuildingPanel(ctx, this.NW, this.NH, this, b, L, MAX_LEVEL, COSTS);
  }

  roomAt(x, y) {
    const tx = x / T, ty = y / T;
    return (this.map.rooms || []).find((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h);
  }
  // ------------------------------------------------------------------ the floor's inhabitants
  // Everyone who lives on this floor is placed at load and can be seen before the fight starts:
  // roaming packs idle around their camps and wake when the hero comes close (or hits one);
  // the defenders of lockdown rooms stand at their posts and wake when the hero steps inside.
  // Chunk-built floors carry their own camps: every spawn area the generator rolled (world/chunkgen.js)
  // is one enemy group scattered inside the area, 20 tries a head for a free spot. Guarded rooms post
  // groups from the same tables at knots around the room. Older floors use the per-room packs below.
  populateFloor() {
    if (!this.map.rooms) return;
    if (!this.map.spawns) return this.populateRooms();
    const map = this.map, reach = map.reach, p = this.player;
    const stand = (x, y) => !this.solidAt(x, y) && !this.solidAt(x - 5, y) && !this.solidAt(x + 5, y) && (!reach || reach[Math.floor(y / T) * map.w + Math.floor(x / T)]);
    const post = (kind, x, y, room, pack) => { this.spawnEnemy(x, y, kind, true); const e = this.enemies[this.enemies.length - 1]; e.dormant = true; e.home = [x, y]; e.pack = pack; e.room = room; e.spawnT = 0; e.wt = Math.random() * 3; return e; };
    const scatter = (kinds, cx, cy, r, room, pack) => { for (const k0 of kinds) { const kind = k0 === 'elite' ? 'acolyte' : k0; if (!this.chars[kind]) continue; for (let k = 0; k < 20; k++) { const a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * r, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.7; if (stand(x, y)) { const e = post(kind, x, y, room, pack); if (room) e.guard = true; if (k0 === 'elite') this.makeElite(e); break; } } } };
    let pack = 0;
    for (const c of map.spawns) { if (Math.hypot(c.x - p.x, c.y - p.y) < 190) continue; scatter(c.enemies, c.x, c.y, c.r, null, ++pack); }
    for (const r of map.rooms) {
      if (r.role !== 'arena' && r.role !== 'exit') continue;
      const tag = 'room' + r.id, bossRoom = r.isExit && this.chars.alchemist && (this.forceBoss || this.floor % 3 === 0);
      const spot = (minDoor = 3) => { for (let k = 0; k < 60; k++) { const x = (r.x + 1.5 + Math.random() * (r.w - 3)) * T, y = (r.y + 2 + Math.random() * (r.h - 3.5)) * T; if (stand(x, y) && !(r.doors || []).some(([dx, dy]) => Math.hypot((dx + 0.5) * T - x, (dy + 0.5) * T - y) < minDoor * T)) return [x, y]; } return null; };
      if (bossRoom) {
        const at = stand((r.cx + 0.5) * T, (r.y + 3.5) * T) ? [(r.cx + 0.5) * T, (r.y + 3.5) * T] : spot();
        if (at) { const b = post('alchemist', at[0], at[1], r, tag); b.guard = true; b.maxHp = b.hp = Math.round(ALCHEMIST.hp * (1 + (this.floor - 1) * 0.35) * difficultyOf(this.settings).life / 100); r.boss = b; }
        continue;
      }
      // a guarded room holds two groups, three if it is big, all of one faction. The way on is kept by a
      // Choirmaster and its choir: no machines, nothing that does not belong to the Choir.
      const brood = r.isExit && !!this.chars.brood;   // the Brood-Mother and her vermin hold the door; without her sprite, a Choirmaster does
      const side = brood ? 'vermin' : r.isExit ? 'choir' : Math.random() < 0.5 ? 'choir' : 'vermin';
      const sizes = r.isExit ? ['Big', 'Medium'] : r.big ? ['Big', 'Medium', 'Small'] : ['Medium', 'Small'];
      sizes.forEach((size) => { const g = pickGroup(size, this.floor, Math.random, side), at = spot(4); if (g && at) scatter(g.enemies.filter((k) => k !== 'elite'), at[0], at[1], 28, r, tag); });
      if (r.isExit) { const at = stand((r.cx + 0.5) * T, (r.y + 4) * T) ? [(r.cx + 0.5) * T, (r.y + 4) * T] : spot(); if (at) { const e = post(brood ? 'brood' : 'acolyte', at[0], at[1], r, tag); e.guard = true; if (brood) r.keeper = e; else this.makeElite(e); } }
    }
  }
  populateRooms() {
    const map = this.map, reach = map.reach, p = this.player;
    const stand = (x, y) => !this.solidAt(x, y) && !this.solidAt(x - 5, y) && !this.solidAt(x + 5, y) && (!reach || reach[Math.floor(y / T) * map.w + Math.floor(x / T)]);
    const post = (kind, x, y, room, pack) => { this.spawnEnemy(x, y, kind, true); const e = this.enemies[this.enemies.length - 1]; e.dormant = true; e.home = [x, y]; e.pack = pack; e.room = room; e.spawnT = 0; e.wt = Math.random() * 3; return e; };
    let pack = 0;
    // two of the Choir tend the vat hall, standing at their fire in plain view when the hero wakes
    if ((map.keepers || []).length) { pack++; for (const [kx, ky] of map.keepers) { const x = (kx + 0.5) * T, y = (ky + 0.5) * T; if (stand(x, y)) post('acolyte', x, y, null, pack); } }
    for (const r of map.rooms) {
      if (r.role === 'roam') {
        const packs = r.cavern ? 4 + ((Math.random() * 2) | 0) : r.big ? 2 + ((Math.random() * 2) | 0) : 1 + (Math.random() < 0.5 ? 1 : 0);
        for (let k = 0; k < packs; k++) {
          let x, y, tries = 0;
          do { x = (r.x + 2 + Math.random() * (r.w - 4)) * T; y = (r.y + 2.5 + Math.random() * (r.h - 4)) * T; tries++; } while (tries < 30 && (!stand(x, y) || Math.hypot(x - p.x, y - p.y) < 200));
          if (tries >= 30) continue;
          pack++;
          const roll = Math.random(), size = Math.min(6, 2 + ((Math.random() * 2) | 0) + Math.floor(((this.floor || 1) - 1) / 2));
          const kinds = roll < 0.25 ? Array(size + 2).fill('biter') : roll < 0.45 ? ['spitter', 'spitter', 'biter', 'biter', 'imp'] : roll < 0.7 ? ['acolyte', 'cantor', 'imp', 'acolyte', 'imp'] : ['penitent', 'acolyte', 'cantor', 'acolyte', 'spitter'];
          for (let i = 0; i < Math.min(kinds.length, roll < 0.25 ? size + 2 : size); i++) {
            const a = Math.random() * 6.28, rr = 10 + Math.random() * 22, ex = x + Math.cos(a) * rr, ey = y + Math.sin(a) * rr * 0.7;
            if (stand(ex, ey)) post(kinds[i], ex, ey, null, pack);
          }
        }
      } else if (r.role === 'arena' || r.role === 'exit') {
        const tag = 'room' + r.id, bossRoom = r.isExit && this.chars.alchemist && (this.forceBoss || this.floor % 3 === 0);
        const spot = (minDoor = 3) => { for (let k = 0; k < 60; k++) { const x = (r.x + 1.5 + Math.random() * (r.w - 3)) * T, y = (r.y + 2 + Math.random() * (r.h - 3.5)) * T; if (stand(x, y) && !(r.doors || []).some(([dx, dy]) => Math.hypot((dx + 0.5) * T - x, (dy + 0.5) * T - y) < minDoor * T)) return [x, y]; } return null; };
        if (bossRoom) {
          // the Alchemist waits at the head of the hall; its brood comes later
          const at = stand((r.cx + 0.5) * T, (r.y + 3.5) * T) ? [(r.cx + 0.5) * T, (r.y + 3.5) * T] : spot();
          if (at) { const b = post('alchemist', at[0], at[1], r, tag); b.guard = true; b.maxHp = b.hp = Math.round(ALCHEMIST.hp * (1 + (this.floor - 1) * 0.35)); r.boss = b; }
          continue;
        }
        // defenders stand in two or three knots around the room, where they can be seen from the door
        const n = Math.min(13, Math.round((r.big ? 6 : 4) + r.depth * 9 + (this.floor - 1) * 2));
        const knots = []; for (let k = 0; k < (r.big ? 3 : 2); k++) { const q = spot(4); if (q) knots.push(q); }
        for (let i = 0; i < n && knots.length; i++) {
          const [kx, ky] = knots[i % knots.length], roll = Math.random();
          const kind = roll < 0.2 ? 'biter' : roll < 0.36 ? 'spitter' : roll < 0.55 ? 'imp' : roll < 0.82 ? 'acolyte' : 'penitent';
          for (let q = 0; q < (kind === 'biter' ? 2 : 1); q++) { const a = Math.random() * 6.28, rr = 8 + Math.random() * 26, x = kx + Math.cos(a) * rr, y = ky + Math.sin(a) * rr * 0.7; if (stand(x, y)) post(kind, x, y, r, tag).guard = true; }
        }
        if (this.chars.warden && (r.big || r.depth > 0.3 || r.isExit)) {
          const at = stand((r.cx + 0.5) * T, (r.y + 3) * T) ? [(r.cx + 0.5) * T, (r.y + 3) * T] : spot();
          if (at) post('warden', at[0], at[1], r, tag).guard = true;
        }
      }
    }
  }
  // An elite is a tougher version of an ordinary enemy, as in the reference (its elite caster has about
  // five times the life of the plain one): more life, a wider volley, a violet cast, and an elite's drops.
  makeElite(e) {
    e.elite = true; e.maxHp = e.hp = Math.round(e.hp * 4.9); e.tintE = [1.25, 0.8, 1.45];
    e.light.r = 80; e.light.i = e.light.base = 0.9; e.light.c = [0.8, 0.5, 1.0];
  }
  wakePack(e) {
    if (!e.dormant) return; e.dormant = false; e.alerted = true; e.alertT = 0.55; audio.play('alert', e); audio.vox(e, 'alert');
    for (const o of this.enemies) if (o.dormant && o.pack === e.pack) { o.dormant = false; o.alerted = true; o.alertT = 0.55 + Math.random() * 0.2; }
  }
  // a second group walks in through the door farthest from the hero once the defenders are thinning
  sendReinforcements(room) {
    const p = this.player, doors = room.doors || []; if (!doors.length) return;
    const far = doors.reduce((a, b) => (Math.hypot((b[0] + 0.5) * T - p.x, (b[1] + 0.5) * T - p.y) > Math.hypot((a[0] + 0.5) * T - p.x, (a[1] + 0.5) * T - p.y) ? b : a));
    const [dx, dy] = far, ox = dx < room.x ? -1 : dx >= room.x + room.w ? 1 : 0, oy = ox ? 0 : dy < room.y ? -1 : 1;
    // walk outward from the doorway to find where they are waiting
    let steps = 0; for (let k = 1; k <= 6; k++) { if (this.wallAt((dx + ox * k + 0.5) * T, (dy + oy * k + 0.5) * T)) break; steps = k; }
    if (steps < 2) return;
    const inside = [(dx - ox * 3 + 0.5) * T, (dy - oy * 3 + 0.5) * T], mouth = [(dx + 0.5) * T, (dy + 0.5) * T];
    const kinds = Math.random() < 0.5 ? ['acolyte', 'imp', 'imp', 'acolyte'] : ['penitent', 'biter', 'biter', 'spitter'];
    for (let i = 0; i < 3 + (this.floor > 1 ? 1 : 0); i++) {
      const k = Math.min(steps, 2 + (i >> 1)), x = (dx + ox * k + 0.5) * T + (oy ? (i % 2 ? 9 : -9) : 0), y = (dy + oy * k + 0.5) * T + (ox ? (i % 2 ? 7 : -7) : 0);
      if (this.solidAt(x, y)) continue;
      this.spawnEnemy(x, y, kinds[i % kinds.length], true); const e = this.enemies[this.enemies.length - 1];
      e.room = null; e.spawnT = 0; e.alerted = true; e.alertT = 0.6; e.way = [mouth.slice(), inside.slice()];
    }
    // their door opens for them, then seals again
    for (const q of this.gates || []) { const gx = q.cell % 10000, gy = (q.cell / 10000) | 0; if (Math.abs(gx - dx) + Math.abs(gy - dy) <= 3) { q.hold = 3.2; this.gateCells && this.gateCells.delete(q.cell); this.P.smoke(q.x, q.y, 4, [40, 34, 44], 30); } }
    this.toast('More of the Choir pour in', '#c2664a'); this.addTrauma(0.2);
  }
  updateEncounters(dt) {
    const p = this.player, room = this.roomAt(p.x, p.y);
    // engage when the hero is well inside a guarded room: the gates slam and its defenders turn
    if (room && !room.cleared && !room.active && p.x / T > room.x + 1 && p.x / T < room.x + room.w - 1 && p.y / T > room.y + 1 && p.y / T < room.y + room.h - 1) {
      const guards = this.enemies.filter((e) => e.room === room && !e.dead);
      if (!guards.length) { room.cleared = true; if (room.isExit) this.tryOpenStair(true); }
      else {
        room.active = true; this.activeRoom = room; this.raiseGates(room); room.guards0 = guards.length; room.reinforced = !!room.boss;
        this.banner = room.isExit ? { text: this.map.gen === 'chunks' ? (room.keeper ? 'The Brood-Mother' : 'The Choirmaster') : 'Guardians of the Stair', sub: this.map.gen === 'chunks' ? 'The door on is barred while it sings' : 'The way down is sealed', t: 0, col: '#c2664a' } : { text: 'Ambush', sub: 'The gates slam shut', t: 0, col: '#c2664a' };
        for (const e of guards) { e.guard = false; this.wakePack(e); e.dormant = false; e.alerted = true; e.alertT = 0.55 + Math.random() * 0.25; }
        if (room.keeper && !room.keeper.dead) { this.boss = room.keeper; audio.play('boss_intro'); this.camFocus = { x: room.keeper.x, y: room.keeper.y - 20, t: 1.4 }; this.banner = { text: 'The Brood-Mother', sub: 'She keeps the door, and her brood keeps her', t: -0.3, col: '#f2b154' }; }
        const b = room.boss;
        if (b && !b.dead) {
          this.boss = b; b.spawnT = 1.8; audio.play('boss_intro'); this.camFocus = { x: b.x, y: b.y - 30, t: 1.8 };
          this.banner = { text: 'The Alchemist', sub: 'Vexari Shepherd of the Vats', t: -0.4, col: '#3fe0c8' };
          this.P.ring(b.x, b.y, 4, 60, 0.8, RGB.teal, 0); this.pulse(b.x, b.y - 30, 300, [0.3, 1, 0.85], 2.5, 1.2);
        }
        this.addTrauma(0.15);
      }
    }
    const ar = this.activeRoom;
    if (ar && !ar.reinforced && this.enemies.filter((e) => e.room === ar && !e.dead).length <= ar.guards0 * 0.5) { ar.reinforced = true; this.sendReinforcements(ar); }
    if (ar && !this.enemies.some((e) => e.room === ar)) {
      ar.cleared = true; ar.active = false; this.activeRoom = null; this.lowerGates();
      this.banner = { text: 'Room Cleared', sub: 'The Anima settles', t: 0 };
      this.pulse((ar.cx + 0.5) * T, (ar.cy + 0.5) * T, 260, [0.75, 0.5, 1.0], 1.2, 1.5);
      if (ar.isExit) this.tryOpenStair(true);
    }
    if (this.portal) {
      const q = this.portal; q.t += dt;
      // a way out is a stair you walk down (or up): no glow, no ring. Stepping onto it fades the scene.
      if (!this.leaving && !p.dead && Math.hypot(p.x - q.x, (p.y - q.y) * 1.4) < 12) { this.leaving = 0.8; this.fadeDur = 0.8; audio.play('gate_down', { rate: 0.8 }); this.P.smoke(p.x, p.y, 5, [50, 46, 56], 20); }
    }
    if (this.leaving) { this.leaving -= dt; if (this.leaving <= 0 && this.onExit) { this.leaving = 0; this.onExit(); } }
  }
  // The stair opens when its keeper is dead (the Warden's Gate, and the key before it, stand in the way first).
  tryOpenStair() {
    const ex = this.map.exit; if (this.portal || !ex || !ex.cleared) return;
    this.openPortal(ex);
  }
  openPortal(r) {
    // the stair stands where the generator put it: the reachable open tile nearest the room's centre
    const st = this.S.stair, x = st ? st.x : (r.cx + 0.5) * T, y = st ? st.y : (r.cy + 0.5) * T;
    if (st) { const im = st.door ? doorSprite(true) : stairSprite(true); this.R.setImage(st.mesh, im.img, im.emi); }
    const L = { x, y: y - 10, r: 160, c: [1.0, 0.8, 0.55], i: 0.9, base: 0.9 }; this.S.lights.push(L);
    this.portal = { x, y, t: 0, L }; audio.play('gate_down', { x, y });
    this.P.smoke(x, y, 14, [70, 66, 80], 50); this.P.gibs(x, y, 14, [RGB.stone[2], RGB.stone[3]], 90); this.addTrauma(0.35);
  }

  // ------------------------------------------------------------------ objectives and story beats
  initObjectives() {
    const S = this.S, caps = S.captives || [];
    this.obj = { total: caps.filter((c) => c.req !== false).length, freed: 0, t: 0, beat: 0, memory: !(S.interact || []).some((i) => i.kind === 'memory') };
    this.rescues = []; this.reading = null; this.dprompt = null;
    for (const c of caps) c.bk.onBreak = (g, b, dx, dy) => g.freeCaptive(c, dx, dy);
    // the Warden's Gate: gold-barred doorways until the key is carried to them
    const map = this.map; this.locks = []; this.hasKey = false; this.keyObj = null; this.shots = []; this.section = null;
    if (map.locks && map.locks.length && map.key) {
      this.lockCells = new Set(); const g = this.gateImg || (this.gateImg = SP.gate());
      for (const [x, y] of map.locks) { this.lockCells.add(y * 10000 + x); const gx = x * T + 8, gy = (y + 1) * T - 1; const m = this.R.sprite(g.img, { emi: g.emi, x: gx, y: gy, ax: 8, ay: g.img.h - 1, sortY: gy }); m.material.uniforms.tint.value.setRGB(1.5, 1.15, 0.5); this.locks.push({ m, x: gx, y: gy }); }
      const K = arrowSprites().key, kx = map.key.tx * T + 8, ky = map.key.ty * T + 8;
      const km = this.R.sprite(K.img, { emi: K.emi, x: kx, y: ky - 8, ax: 3, ay: 12 }); const L = { x: kx, y: ky - 8, r: 90, c: [1.0, 0.8, 0.4], i: 1.2, base: 1.2, flicker: 0.1 }; S.lights.push(L);
      this.keyObj = { x: kx, y: ky, m: km, L, t: 0 };
    }
    // the story runs in order. Stage: 0 leave the vat hall, 1 free the captives in the Holding Pens, 2 take the
    // gate key, 3 open the Warden's Gate, 4 defeat the stair's keeper, 5 take the stair. Everything past the
    // Pens is sealed by Choir wards: a freed Rootling knows the sign for the Laboratories' ward (stage 2), and
    // the rest answer to the gate key (stage 3).
    this.stage = 0; this.wards = []; this.wardCells = new Set(); this.goalBanner = null;
    this.keySec = map.key ? Math.max(2, map.key.room.sec) : 5;
    { const g = this.gateImg || (this.gateImg = SP.gate());
      // only the doorways that matter are warded: for each sealing, walk the floor from the start with the
      // sealed sections' doorways shut, and ward just the shut doorways that walk can touch. Doorways between
      // two sealed sections stay bare, so a ward always stands between open ground and sealed ground.
      const W = map.w, H = map.h, sealed = (map.rooms || []).filter((r) => r.sec >= 2 && r !== map.exit), need = new Map();
      for (const s of [1, this.keySec]) { if (!map.start || s >= 5) continue;
        const shut = new Map(); for (const r of sealed) if (r.sec > s) for (const [x, y] of r.doors || []) if (!shut.has(y * W + x)) shut.set(y * W + x, r.sec);
        const seen = new Uint8Array(W * H), q = [map.start.cy * W + map.start.cx]; seen[q[0]] = 1;
        for (let h = 0; h < q.length; h++) { const c = q[h], cx = c % W, cy = (c / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = cx + dx, Y = cy + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (seen[j] || map.cells[j] === WALL || (this.lockCells && this.lockCells.has(Y * 10000 + X))) continue; seen[j] = 1;
            if (shut.has(j)) { if (!need.has(j)) need.set(j, shut.get(j)); continue; } q.push(j); } }
        // a doorway is a row of cells: the cells beside a touched one are warded with it
        let grew = true; while (grew) { grew = false; for (const [j, sec] of shut) if (!need.has(j) && [1, -1, W, -W].some((d) => need.has(j + d) && shut.get(j + d) === sec)) { need.set(j, sec); grew = true; } }
      }
      for (const [j, sec] of need) { const x = j % W, y = (j / W) | 0, k = y * 10000 + x; if (this.lockCells && this.lockCells.has(k)) continue; this.wardCells.add(k);
        const gx = x * T + 8, gy = (y + 1) * T - 1, m = this.R.sprite(g.img, { emi: g.emi, x: gx, y: gy, ax: 8, ay: g.img.h - 1, sortY: gy }); m.material.uniforms.tint.value.setRGB(0.55, 1.5, 1.4); this.wards.push({ m, x: gx, y: gy, sec, cell: k }); } }
    // secret rooms open when their cracked wall is broken
    for (const q of S.secrets || []) if (q.bk) q.bk.onBreak = (g2, b, dx, dy) => g2.openSecret(q, dx, dy);
    this.setupOuting();
  }
  // ---- the shape of this outing. The Fallen Quarter is free ground with cellar doors to choose between;
  // what waits below depends on the door: a rescue, a vault, or a shrine and a run for your life.
  setupOuting() {
    const map = this.map, o = this.obj;
    // chunk-built floors are a plain descent: fight or slip through to the stair's keeper, then go down
    this.outing = map.gen === 'chunks' ? 'spire' : map.biome === 'ward' ? 'district' : (this.contract || (this.floor >= 2 ? 'cache' : null));
    if (!this.outing) return;
    if (this.outing === 'spire') {
      for (const q of this.locks) this.remove(q.m); this.locks = []; this.lockCells = null; this.dropWards(99); this.stage = 9; o.beat = 1;
      this.banner = { text: this.floor === 1 ? 'The Vat Depths' : 'Spire Floor ' + this.floor, sub: 'Find the door on. Its keeper will not let you pass.', t: -0.6, col: '#3fe0c8', hold: 3.2, goal: true };
      if (this.floor >= 2) this.cardDue = 1.6;   // a card on every stair down
      return;
    }
    const openLocks = () => { for (const q of this.locks) this.remove(q.m); this.locks = []; this.lockCells = null; if (this.keyObj && this.keyObj.mesh) { this.keyObj.mesh.visible = false; } };
    this.dropWards(99);
    if (this.outing !== 'cache') openLocks();
    if (this.outing === 'cache') o.total = 0;                     // the vault run is about the key and its keeper
    if (this.outing === 'district' || this.outing === 'shrine') this.stage = 9;
    o.beat = 1;
    const say = { district: ['The Fallen Quarter', 'The Choir holds it now. Cellar doors lead below: choose what you go down for.'], vat: ['The Holding Vats', 'They are kept on this level. Break them out and bring them back to the lift.'], cache: ["The Alchemist's Vault", 'A locked vault, a key somewhere on this level, and a keeper who will not hand it over.'], shrine: ['The Orun Shrine', 'A shard of your own Anima lies here. The Blight will not like you taking it.'] }[this.outing];
    this.banner = { text: say[0], sub: say[1], t: -0.6, col: '#3fe0c8', hold: 3.6, goal: true };
    if (this.outing === 'shrine') this.setupStones();
    if (this.outing !== 'district') this.cardDue = 1.6;   // a card on the way down: every outing begins with a choice
  }
  // ---- the Orun seal: three resonance stones stand round the shard, marked one, two and three. Strike them
  // in that order (with anything: bolt, blade, lance) and the seal breaks. Strike out of order and they fall
  // silent, and the noise brings company.
  setupStones() {
    const mem = (this.S.interact || []).find((i) => i.kind === 'memory'); if (!mem) return;
    const spots = [[-58, -6], [58, -6], [0, 46], [-44, 40], [44, 40], [-70, 26], [70, 26], [0, -52], [-30, 60], [30, 60]].map(([dx, dy]) => [mem.x + dx, mem.y + dy]).filter(([x, y]) => !this.solidAt(x, y) && !this.solidAt(x - 7, y) && !this.solidAt(x + 7, y) && !this.solidAt(x, y - 8)).slice(0, 3);
    if (spots.length < 3) return;
    const mk = (n, lit) => { const img = new Img(14, 26), emi = new Img(14, 26), S0 = lit ? [[40, 60, 66], [70, 104, 108], [104, 150, 150], [150, 204, 196]] : [[34, 36, 46], [56, 60, 74], [82, 88, 104], [116, 122, 138]];
      for (let y = 2; y < 26; y++) { const half = y < 5 ? 3 + (y - 2) : y > 22 ? 6 : 5; for (let x = 7 - half; x < 7 + half; x++) { const edge = x === 7 - half || x === 7 + half - 1 || y === 2 || y === 25; img.set(x, y, edge ? S0[0] : x < 6 ? S0[2] : x > 8 ? S0[1] : (y % 7 === 0 ? S0[1] : S0[3 - (y > 18 ? 1 : 0)])); } }
      for (let k = 0; k < n; k++) { const y = 8 + k * 5; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const c = lit ? [200, 255, 240] : [60, 150, 150]; img.set(6 + dx, y + dy, c); emi.set(6 + dx, y + dy, lit ? [150, 255, 230] : [30, 90, 90]); } }
      return { img, emi }; };
    const order = [1, 2, 3].sort(() => Math.random() - 0.5);
    this.puz = { next: 1, solved: false, stones: [] }; mem.sealed = true; mem.label0 = mem.label; mem.label = 'The shard is sealed';
    spots.forEach(([x, y], i) => {
      const n = order[i], dim = mk(n, false), lit = mk(n, true);
      const mesh = this.R.sprite(dim.img, { emi: dim.emi, x, y, ax: 7, ay: 25 }), col = [x, y - 2, 6]; (this.S.solid || (this.S.solid = [])).push(col);
      const L = { x, y: y - 14, r: 60, c: [0.3, 1, 0.85], i: 0.25, base: 0.25 }; this.S.lights.push(L);
      const st = { name: 'stone', x, y, r: 7, h: 26, img: dim.img, ax: 7, ay: 25, mesh, col, hp: 1e9, mat: 'stone', wob: 0, n, lit: false, dim, litImg: lit, L };
      st.onHit = (g, b) => g.strikeStone(b); this.puz.stones.push(st); (this.breakables || this.S.breakables || (this.S.breakables = [])).push(st);
    });
  }
  strikeStone(st) {
    const z = this.puz; if (!z || z.solved || st.lit) return; const P = this.P;
    if (st.n === z.next) {
      st.lit = true; this.R.setImage(st.mesh, st.litImg.img, st.litImg.emi); st.L.i = st.L.base = 1.3; z.next++;
      audio.play('memory', { x: st.x, y: st.y, rate: 0.8 + st.n * 0.2 }); P.ring(st.x, st.y, 3, 26, 0.4, RGB.teal, 6); P.sparks(st.x, st.y - 14, -Math.PI / 2, 12, RGB.teal, 140, 1.4); this.pulse(st.x, st.y - 14, 150, [0.3, 1, 0.85], 1.6, 5);
      if (z.next > 3) {
        z.solved = true; const mem = (this.S.interact || []).find((i) => i.kind === 'memory'); if (mem) { mem.sealed = false; mem.label = mem.label0; P.shock(mem.x, mem.y, 4, 70, 0.5, RGB.violet, 4, 4); this.pulse(mem.x, mem.y - 10, 260, [0.8, 0.5, 1], 2.2, 3); }
        this.stop(0.1); this.addTrauma(0.5); audio.play('item_rare'); this.banner = { text: 'The Seal Breaks', sub: 'The stones sing together. The shard is yours to take.', t: 0, col: '#d7b2f6', hold: 2.6 };
      }
    } else {
      for (const q of z.stones) { q.lit = false; this.R.setImage(q.mesh, q.dim.img, q.dim.emi); q.L.i = q.L.base = 0.25; } z.next = 1;
      audio.play('ui_back'); audio.play('hit_stone', { x: st.x, y: st.y }); this.addTrauma(0.3); P.smoke(st.x, st.y, 8, [60, 66, 80], 40);
      let best = null, bd = 1e9; for (const e of this.enemies) if (e.dormant) { const d = Math.hypot(e.x - st.x, e.y - st.y); if (d < bd) { bd = d; best = e; } } if (best) this.wakePack(best);
      this.banner = { text: 'The Stones Fall Silent', sub: 'Wrong order. Count their marks: one, two, three. Something heard that.', t: 0, col: '#c2664a', hold: 2.6 };
    }
  }
  openLift() {
    if (this.portal) return; const sa = this.map.spawnAt || [this.map.start.cx, this.map.start.cy], x = (sa[0] + 0.5) * T, y = (sa[1] + 0.5) * T;
    const L = { x, y: y - 10, r: 150, c: [0.4, 1.0, 0.85], i: 1.4, base: 1.4 }; this.S.lights.push(L);
    const im = stairSprite(true); this.liftMesh = this.R.sprite(im.img, { emi: im.emi, x, y: y + 6, ax: im.img.w >> 1, ay: im.img.h - 4, sortY: y - 14 });
    this.portal = { x, y, t: 0, L, lift: true }; audio.play('gate_down', { x, y });
  }
  updateOuting() {
    const o = this.obj, p = this.player, m = this.outing;
    if (this.cardDue > 0) { this.cardDue -= 1 / 60; if (this.cardDue <= 0) this.grantCard(); }
    if (m === 'district' || m === 'spire') { if (this.map.exit && this.map.exit.cleared) this.tryOpenStair(); return true; }
    if (m === 'cache' && this.map.exit && this.map.exit.cleared && !o.paid) {
      o.paid = true; const ex = this.map.exit, x = (ex.cx + 0.5) * T, y = (ex.cy + 2.5) * T, have = (this.equip.weapon && this.equip.weapon.base.gun) || 'repeater';
      const want = ['scatter', 'lancer', 'arc', 'repeater'].filter((g) => g !== have && !this.inv.some((i) => i.slot === 'weapon' && i.base.gun === g))[0] || 'arc';
      let it = null; for (let k = 0; k < 60 && !(it && it.slot === 'weapon' && it.base.gun === want); k++) it = rollItem(this.floor + 1, 2, 1);
      if (it) this.dropLoot(x, y, 'item', it); this.grantCard(); this.banner = { text: 'The Vault Opens', sub: 'A gun the Alchemist kept for itself, and a memory of how to use it', t: 0, col: '#f3d7a4', hold: 3 };
    }
    if (m === 'shrine' && o.memory && !o.paid) { o.paid = true; this.grantCard(); }
    if (m === 'vat') {
      if (this.stage >= 1 && o.freed >= o.total && !this.portal) { this.stage = 9; this.openLift(); o.goalT = 0; this.banner = { text: 'Get Them Out', sub: 'Rootling: "The lift! The one you came down in. Hurry, before the Choir counts its vats!"', t: 0, col: '#f2b154', hold: 3.4, goal: true }; audio.play('ui_select'); }
      return this.stage >= 9;
    }
    if (m === 'shrine') {
      if (o.memory && !this.escape && !this.reading) {
        this.openLift(); this.escape = { t: Math.round(Math.min(150, Math.max(75, 30 + Math.hypot(this.portal.x - p.x, this.portal.y - p.y) / 12))) }; o.goalT = 0;
        for (const e of this.enemies) if (e.dormant) this.wakePack(e);
        this.banner = { text: 'The Blight Rises', sub: 'The shrine is dying around you. Run for the lift.', t: 0, col: '#c2664a', hold: 3.2, goal: true }; this.addTrauma(0.6); audio.play('boss_phase');
      }
      if (this.escape && !p.dead && !this.leaving) {
        const e = this.escape; e.t -= 1 / 60; e.tick = (e.tick || 0) - 1 / 60;
        if (e.t < 20) this.trauma = Math.max(this.trauma, 0.12);
        if (e.t <= 0 && e.tick <= 0) { e.tick = 0.5; this.hurtPlayerDot(14); }
      }
      return true;
    }
    return false;
  }
  // ---- one goal at a time. Each follows from the last, and says why (see GOALS at the top of the file).
  stageInfo(s = this.stage) {
    if (this.outing === 'spire') { const ex = this.map.exit, boss = !!(ex && ex.boss), done = ex && ex.cleared; return { text: done ? 'Go through the door' : boss ? 'Defeat the Alchemist' : ex && ex.keeper ? 'Defeat the Brood-Mother' : 'Defeat the Choirmaster', why: done ? 'The way on is open.' : 'The door on is barred while its keeper lives.', head: 'Spire Floor ' + this.floor, say: '' }; }
    if (this.outing === 'district') return { text: 'Find a way down', why: 'Cellar doors lead under the Quarter. Each is marked.', head: 'The Fallen Quarter', say: '' };
    if (this.outing === 'vat' && s >= 9) return { text: 'Bring them to the lift', why: 'The way you came down.', head: 'Get Them Out', say: '' };
    if (this.outing === 'shrine') return this.escape ? { text: 'Run for the lift  ' + Math.max(0, Math.ceil(this.escape.t)) + 's', why: this.escape.t > 0 ? 'The Blight is rising.' : 'The Blight has you. Move!', head: 'The Blight Rises', say: '' } : { text: 'Find the Anima Shard', why: 'A memory of yours is held in this shrine.', head: 'The Orun Shrine', say: '' };
    const o = this.obj, map = this.map, ex = map.exit, boss = !!(ex && ex.boss), G = GOALS[s] || GOALS[5];
    const keyIn = map.key ? map.key.room.sectionName.replace(/^The /, 'the ') : 'the Laboratories';
    const fill = (t) => t.replace('{n}', `${o.freed}/${o.total}`).replace('{keyIn}', keyIn).replace('{keeper}', boss ? 'the Alchemist' : 'the Warden').replace('{Keeper}', boss ? 'the Alchemist' : 'the Warden').replace('{keeperSub}', boss ? 'The Shepherd of the Vats is waiting.' : 'The keeper of the stair is waiting.');
    const first = this.floor === 1 && (this.profile.runs || 0) === 0;
    const head = s === 0 ? (first ? 'You Wake' : this.floor === 1 ? 'The Vat Hall' : 'Spire Floor ' + this.floor) : s === 4 ? (boss ? 'Defeat the Alchemist' : 'Defeat the Warden') : G.head;
    return { text: fill(G.text), why: fill(s === 0 && !first ? 'More vats. More of them held here.' : G.why), head, say: fill(s === 0 && !first ? 'The same cold glass, the same hum. Find who is held on this floor.' : G.say) };
  }
  stageDone(s) {
    const p = this.player, o = this.obj, map = this.map, st = map.start;
    if (s === 0) return !st || p.x / T < st.x - 1 || p.x / T > st.x + st.w + 1 || p.y / T < st.y - 3 || p.y / T > st.y + st.h + 1 || o.freed > 0 || (this.S.captives || []).some((c) => c.seen && c.room !== st);
    if (s === 1) return o.freed >= o.total;
    if (s === 2) return this.hasKey || !this.keyObj;
    if (s === 3) return !this.lockCells;
    if (s === 4) return !!(map.exit && map.exit.cleared);
    return false;
  }
  // where the current goal is (in tiles): what the minimap points at
  goalTarget() {
    const p = this.player, S = this.S, s = this.stage, near = (list) => list.reduce((a, b) => (!a || Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a), null);
    let q = null;
    if (this.outing === 'district') q = near((S.interact || []).filter((i) => i.kind === 'descent'));
    else if (this.portal && this.portal.lift) q = this.portal;
    else if (this.outing === 'shrine') q = (S.interact || []).find((i) => i.kind === 'memory' && !i.used) || null;
    else if (s <= 1) q = near((S.captives || []).filter((c) => !c.freed && c.req !== false));
    else if (s === 2) q = this.keyObj;
    else if (s === 3) q = near(this.locks || []);
    if (s === 5 || (!q && this.portal)) q = this.portal;
    if (!q && this.map.exit) { const st = S.stair; q = st ? { x: st.x, y: st.y } : { x: (this.map.exit.cx + 0.5) * T, y: (this.map.exit.cy + 0.5) * T }; }
    return q ? { x: q.x / T, y: q.y / T } : null;
  }
  dropWards(upTo) {
    const p = this.player, mine = this.wards.filter((w) => w.sec <= upTo); if (!mine.length) return;
    for (const w of mine) { this.wardCells.delete(w.cell); this.remove(w.m); if (Math.abs(w.x - p.x) < 420 && Math.abs(w.y - p.y) < 260) { this.P.smoke(w.x, w.y, 4, [30, 70, 70], 30); this.P.sparks(w.x, w.y - 12, -Math.PI / 2, 8, RGB.teal, 120, 1.4); } }
    this.wards = this.wards.filter((w) => w.sec > upTo); audio.play('gate_down');
  }
  updateStages() {
    const p = this.player, o = this.obj;
    if (this.outing && this.updateOuting()) { o.goalT = (o.goalT || 0) + 1 / 60; if (this.goalBanner && (!this.banner || this.banner.goal)) { this.banner = this.goalBanner; this.goalBanner = null; } return; }
    if (this.stage < 5 && o.beat && !this.reading && this.stageDone(this.stage)) {
      const s = ++this.stage;
      if (s === 2) this.dropWards(this.keySec);
      if (s >= 3) this.dropWards(99);
      if (s === 5) this.tryOpenStair();
      const i = this.stageInfo(s); o.goalT = 0;
      this.goalBanner = { text: i.head, sub: i.say, t: 0, col: s === 2 ? '#f2b154' : s === 3 || s === 4 ? '#f3d7a4' : '#3fe0c8', hold: 3.4, goal: true };
    }
    o.goalT = (o.goalT || 0) + 1 / 60;
    // the newest goal waits for whatever card is showing, then takes the stage
    if (this.goalBanner && (!this.banner || this.banner.goal)) { this.banner = this.goalBanner; this.goalBanner = null; audio.play('ui_select'); }
    // walking up to a ward that still holds says what it answers to
    if (this.wards.length && !this.banner) for (const w of this.wards) if (Math.abs(w.x - p.x) < 30 && Math.abs(w.y - 8 - p.y) < 30) { if ((o.wardTold || 0) < this.t) { o.wardTold = this.t + 6; const sec = (this.map.sections || [])[w.sec];
      this.banner = { text: 'Warded: ' + (sec ? sec.name : 'The Way On'), sub: this.stage < 2 && w.sec <= this.keySec ? 'A Choir ward. Someone who has lived under them may know its sign.' : 'This ward answers to the gate key.', t: 0, col: '#3fe0c8', hold: 2.6 }; } break; }
  }
  openSecret(q, dx = 0, dy = -1) {
    if (q.open) return; const made = this.S.openSecret(q, this.breakables), P = this.P, x = (q.dx + 1) * T, y = q.dy * T, o = this.obj;
    o.secrets = (o.secrets || 0) + 1; audio.play('item_rare'); audio.play('hit_stone', { x, y }); this.stop(0.1); this.addTrauma(0.5);
    P.smoke(x, y - 12, 18, [96, 100, 112], 60); P.gibs(x, y - 18, 34, [[60, 66, 84], [96, 108, 128], [134, 150, 164], [40, 44, 58]], 130); P.shock(x, y - 8, 4, 40, 0.4, RGB.violet, 4, 3);
    this.pulse(x, y - 24, 240, [0.8, 0.55, 1.0], 2.2, 2);
    for (let i = 0; i < 2; i++) this.dropLoot((q.cx + 0.5) * T, (q.cy + 1.5) * T, 'shard');
    this.banner = { text: 'A Hidden Room', sub: q.loot === 'chest' ? 'Something the Alchemist kept for itself' : 'Someone hid here, and wrote', t: 0, col: '#d7b2f6' };
    this.gainXp(15 + this.floor * 5); this.grantCard();
    return made;
  }
  // things that move in the lab: fluid bubbling in the vats, drips off the pipes, steam, the hero's vat
  // still running out across the floor, and the draught of dust that gives a hollow wall away
  updateAmbient(dt) {
    const P = this.P, p = this.player, cx = this.cam.x + this.NW / 2, cy = this.cam.y + this.NH / 2;
    for (const e of this.S.emit || []) {
      if (Math.abs(e.x - cx) > 350 || Math.abs(e.y - cy) > 240 || (e.bk && e.bk.broken)) continue;
      if (e.k === 'bubble') { if (Math.random() < dt * (e.h > 50 ? 10 : 5)) P.add({ t: 'spark', x: e.x + rnd(-e.w * 0.2, e.w * 0.2), y: e.y - 1, z: rnd(e.h * 0.2, e.h * 0.5), vx: 0, vy: 0, vz: rnd(7, 16), g: 0, life: rnd(0.5, 1.1), ramp: BUBBLE, drag: 1 }); }
      else if (e.k === 'drip') { e.t = (e.t ?? Math.random() * 2) - dt; if (e.t <= 0) { e.t = rnd(0.7, 2.4); e.land = 0.5; P.add({ t: 'spark', x: e.x, y: e.y, z: e.h, vx: 0, vy: 0, vz: 0, g: 220, life: 0.52, ramp: BUBBLE, drag: 1 }); } if (e.land > 0) { e.land -= dt; if (e.land <= 0) P.ring(e.x, e.y + 1, 1, 5, 0.35, RGB.teal, 0); } }
      else if (e.k === 'steam') { if (Math.random() < dt * 3.2) P.add({ t: 'smoke', x: e.x + rnd(-4, 4), y: e.y - 2, z: e.h * 0.85, vx: rnd(-5, 5), vy: 0, vz: rnd(12, 24), g: -6, life: rnd(0.8, 1.6), r: rnd(1.5, 3), col: [150, 162, 172], drag: 1 }); }
      else if (e.k === 'leak') { if (Math.random() < dt * 9) P.add({ t: 'spark', x: e.x + rnd(-8, 8), y: e.y + rnd(0, e.len), z: 0, vx: 0, vy: 0, vz: rnd(6, 18), g: 0, life: rnd(0.3, 0.6), ramp: BUBBLE, drag: 1 }); if (Math.random() < dt * 5) P.add({ t: 'spark', x: e.x + rnd(-9, 9), y: e.y, z: rnd(12, 30), vx: 0, vy: 0, vz: 0, g: 240, life: 0.5, ramp: BUBBLE, drag: 1 }); }
      else if (e.k === 'draught') { if (Math.hypot(e.x - p.x, e.y - p.y) < 170 && Math.random() < dt * 8) P.add({ t: 'spark', x: e.x + rnd(-11, 11), y: e.y, z: rnd(3, 30), vx: rnd(-3, 3), vy: rnd(8, 20), vz: rnd(-2, 4), g: 0, life: rnd(0.8, 1.6), ramp: DUST, drag: 0.4 }); }
    }
  }
  freeCaptive(c, dx = 0, dy = 1) {
    if (c.freed) return; c.freed = true; const o = this.obj, P = this.P, pr = this.profile; if (c.req !== false) o.freed++; pr.rescued = (pr.rescued || 0) + 1; audio.play('rescue', c);
    P.shock(c.x, c.y, 4, 54, 0.45, RGB.teal, 4, 4); P.ring(c.x, c.y, 3, 36, 0.5, RGB.fungus, 2); P.sparks(c.x, c.y - 14, -Math.PI / 2, 30, RGB.fungus, 200, 1.6); P.embers(c.x, c.y - 10, 16, RGB.teal);
    this.pulse(c.x, c.y - 16, 220, [1.0, 0.85, 0.5], 2.0, 3); this.stop(0.08); this.addTrauma(0.3);
    // the Rootling tumbles out, cheers, and makes a run for it
    const ch = this.chars.rootling;
    if (ch) { const f = ch.rot.south, x = c.x, y = c.y + 8; const n = { x, y, t: 0, face: Math.PI / 2, r: 4, vx: 0, vy: 0, ch };
      n.shadow = this.R.sprite(this.shadow, { kind: 2, x, y, ax: this.shadow.w >> 1, ay: 3 }); n.mesh = this.R.sprite(f.img, { emi: f.emi, x, y, ax: f.ax ?? ch.ax, ay: f.ay ?? ch.ay, rim: 0.4, rimCol: [1, 0.9, 0.6] }); this.rescues.push(n); }
    this.dropLoot(c.x, c.y + 6, 'shard'); this.dropLoot(c.x, c.y + 6, 'orb'); this.anima = Math.min(this.maxAnima, this.anima + 20);
    if (o.freed < o.total) this.toast(`Rootling freed  ${o.freed} / ${o.total}`, '#f2b154');
    this.onSave && this.onSave();
  }
  updateObjectives(dt, rawDt) {
    const o = this.obj, p = this.player, S = this.S, inp = this.input; if (!o) return; o.t += rawDt;
    // the floor's opening words, once the area card has gone: the first goal and why
    if (!o.beat && o.t > 2.6 && !this.banner) { o.beat = 1; const i = this.stageInfo(0); this.banner = { text: i.head, sub: i.say, t: 0, col: '#3fe0c8', hold: 3.2, goal: true }; }
    // entering a new section of the floor announces it
    const rm = this.roomAt(p.x, p.y);
    if (rm && rm.section && rm.section !== this.section && o.beat) { const first = !(o.visited || (o.visited = {}))[rm.section]; this.section = rm.section; this.sectionName = rm.sectionName; if (first) { o.visited[rm.section] = 1; if (rm !== this.map.start) { if (this.banner && this.banner.goal || this.goalBanner) this.toast(rm.sectionName, '#3fe0c8'); else this.banner = { text: rm.sectionName, sub: SECTION_SUB[rm.section] || '', t: 0, col: '#3fe0c8' }; } } }
    else if (rm && !this.section) { this.section = rm.section; this.sectionName = rm.sectionName; (o.visited || (o.visited = {}))[rm.section] = 1; }
    this.updateHazards(dt); this.updateAmbient(dt); this.updateStages();
    // the gate key: pick it up, carry it to the bars
    const ko = this.keyObj;
    if (ko) { ko.t += dt; this.R.place(ko.m, ko.x, ko.y - 8 + Math.round(Math.sin(ko.t * 3) * 2), ko.y); if (Math.random() < dt * 8) this.P.add({ t: 'spark', x: ko.x + rnd(-5, 5), y: ko.y, z: rnd(4, 16), vx: 0, vy: 0, vz: rnd(10, 30), g: 0, life: 0.5, ramp: RGB.ember, drag: 1 });
      if (!ko.seen && Math.hypot(ko.x - p.x, ko.y - p.y) < 200) ko.seen = true;
      if (!p.dead && Math.hypot(ko.x - p.x, (ko.y - p.y) * 1.3) < 13) { this.hasKey = true; this.remove(ko.m); this.dropLight(ko.L); this.keyObj = null; this.P.ring(ko.x, ko.y, 3, 30, 0.4, RGB.ember, 4); this.P.sparks(ko.x, ko.y - 8, -Math.PI / 2, 24, RGB.ember, 180, 1.6); this.pulse(ko.x, ko.y - 10, 200, [1, 0.8, 0.4], 2, 3); this.stop(0.06); audio.play('item_rare'); } }
    if (this.lockCells && this.locks.length) { let near = false; for (const q of this.locks) if (Math.hypot(q.x - p.x, q.y - 8 - p.y) < 34) near = true;
      if (near && this.hasKey && this.stage < 3) { if ((o.lockTold2 || 0) < this.t && !this.banner) { o.lockTold2 = this.t + 6; this.banner = { text: 'Not Yet', sub: 'You will not leave the others in their cages.', t: 0, col: '#f3d7a4', hold: 2.4 }; } }
      else if (near && this.hasKey) { for (const q of this.locks) { this.remove(q.m); this.P.smoke(q.x, q.y, 5, [60, 50, 30], 30); this.P.sparks(q.x, q.y - 12, -Math.PI / 2, 8, RGB.ember, 120, 1.4); } this.locks = []; this.lockCells = null; this.hasKey = false; o.gateOpen = true; this.addTrauma(0.3); audio.play('gate_down'); }
      else if (near && (o.lockTold || 0) < this.t && !this.banner) { o.lockTold = this.t + 8; this.banner = { text: "The Warden's Gate", sub: 'Barred. It wants a key.', t: 0, col: '#f3d7a4', hold: 2.2 }; } }
    for (const c of S.captives || []) if (!c.seen && Math.hypot(c.x - p.x, c.y - p.y) < 240) c.seen = true;
    for (const it of S.interact || []) if (!it.seen && Math.hypot(it.x - p.x, it.y - p.y) < 200) it.seen = true;
    // freed Rootlings: a cheer, then a dash for the way out
    for (const n of this.rescues) {
      n.t += dt; let hop = 0, moving = false;
      if (n.t < 1.1) { hop = Math.abs(Math.sin(n.t * 11)) * 5; if (Math.random() < dt * 20) this.P.add({ t: 'spark', x: n.x + rnd(-6, 6), y: n.y, z: rnd(8, 26), vx: 0, vy: 0, vz: rnd(20, 50), g: 0, life: 0.4, ramp: RGB.fungus, drag: 1 }); }
      else {
        if (!n.dir) { const st = this.map.start, ax = (st.cx + 0.5) * T - n.x, ay = (st.cy + 0.5) * T - n.y, l = Math.hypot(ax, ay) || 1; n.dir = [ax / l, ay / l]; }
        n.vx = n.dir[0] * 86; n.vy = n.dir[1] * 86; this.collide(n, n.x + n.vx * dt, n.y + n.vy * dt); n.face = Math.atan2(n.dir[1], n.dir[0]); moving = true;
        if (n.t > 2.7) { n.gone = true; this.P.ring(n.x, n.y, 2, 18, 0.35, RGB.violet, 4); this.P.smoke(n.x, n.y, 8, [70, 50, 96], 30); this.P.sparks(n.x, n.y - 8, -Math.PI / 2, 10, RGB.violet, 120, 1.4); }
      }
      const { frames, flip } = framesFor(n.ch, moving ? 'walk' : 'idle', n.face), f = frames[Math.floor(n.t * 10) % frames.length];
      this.R.setImage(n.mesh, f.img, f.emi); this.R.setPivot(n.mesh, f); this.R.place(n.mesh, n.x, n.y - Math.round(hop), n.y, flip); this.R.place(n.shadow, n.x, n.y - 1, n.y);
    }
    for (const n of this.rescues) if (n.gone) { this.remove(n.mesh); this.remove(n.shadow); }
    this.rescues = this.rescues.filter((n) => !n.gone);
    // things to read or touch; E belongs to them while the hero stands close
    let best = null, bd = 1e9;
    for (const it of S.interact || []) { if (it.used) continue; const d = Math.hypot(p.x - it.x, (p.y - it.y) * 1.3); if (d < it.r && d < bd) { bd = d; best = it; } }
    this.dprompt = p.dead ? null : best;
    if (this.dprompt && inp.pressed.has('KeyE')) {
      this.buf.lance = 0; const it = best;
      if (it.kind === 'descent') { this.profile.contract = it.type; this.leaving = 0.8; this.fadeDur = 0.8; this.dprompt = null; audio.play('gate_down'); this.P.smoke(p.x, p.y, 8, [40, 34, 44], 30); this.banner = { text: it.head, sub: 'You go down.', t: 0, col: it.col, hold: 1.2 }; }
      else if (it.kind === 'memory' && it.sealed) { audio.play('ui_back'); this.banner = { text: 'Sealed', sub: 'Three Orun stones stand round it. Strike them in the order of their marks.', t: 0, col: '#3fe0c8', hold: 2.8 }; }
      else if (it.kind === 'memory') {
        it.used = true; o.memory = true; audio.play('memory'); if (it.mesh) it.mesh.visible = false; if (it.L) { it.L.i = it.L.base = 0.35; }
        const pr = this.profile; pr.memories = pr.memories || [];
        let id = MEMORIES.findIndex((_, i) => !pr.memories.includes(i)); const fresh = id >= 0; if (!fresh) id = (this.floor + (pr.runs || 0)) % MEMORIES.length; else pr.memories.push(id);
        this.reading = { title: 'A Memory Returns', lines: MEMORIES[id], t: 0, col: '#d7b2f6' };
        const n = fresh ? 3 : 1; for (let i = 0; i < n; i++) this.dropLoot(it.x, it.y - 6, 'shard');
        for (let i = 0; i < 8; i++) this.P.soul(it.x, it.y - 20, p, RGB.violet, () => { this.anima = Math.min(this.maxAnima, this.anima + 6); });
        this.P.shock(it.x, it.y - 10, 3, 50, 0.5, RGB.violet, 6, 3); this.pulse(it.x, it.y - 20, 240, [0.8, 0.5, 1.0], 2.2, 2); this.gainXp(20 + this.floor * 10);
        this.onSave && this.onSave();
      } else if (it.kind === 'lore') {
        it.used = true; audio.play('memory'); this.reading = { title: 'A Hidden Page', lines: HIDDEN_PAGES[(this.floor + it.id + (this.profile.runs || 0)) % HIDDEN_PAGES.length], t: 0, col: '#d7b2f6' };
        for (let i = 0; i < 3; i++) this.dropLoot(it.x, it.y + 8, 'shard'); this.anima = Math.min(this.maxAnima, this.anima + 30); this.gainXp(15 + this.floor * 8);
      } else if (it.kind === 'note') { this.reading = { title: "The Alchemist's Journal", lines: NOTES[(this.floor * 3 + it.id + (this.profile.runs || 0)) % NOTES.length], t: 0, col: '#8fe07f' }; }
    }
  }
  // floor spikes and wall arrows. Both run on a rhythm you can read: spikes show their tips and rattle
  // before they rise; a slot glints before it looses. Dashing passes through either unharmed.
  updateHazards(dt) {
    const S = this.S, p = this.player, P = this.P, SF = spikeFrames(), PER = 2.9;
    for (const sp of S.spikes || []) {
      if (Math.abs(sp.x - p.x) > 380 || Math.abs(sp.y - p.y) > 240) continue;
      const u = (this.t + sp.ph) % PER, st = u < 1.55 ? 0 : u < 2.05 ? 1 : 2;
      if (st !== sp.st) {
        sp.st = st; const f = SF[st]; this.R.setImage(sp.mesh, f.img, null); this.R.setPivot(sp.mesh, f); this.R.place(sp.mesh, sp.x, sp.y, st === 2 ? sp.y + 6 : 2);
        if (st === 1) P.add({ t: 'spark', x: sp.x + rnd(-4, 4), y: sp.y, z: 3, vx: 0, vy: 0, vz: 20, g: 0, life: 0.25, ramp: RGB.bone, drag: 1 });
        if (st === 2) { P.sparks(sp.x, sp.y, -Math.PI / 2, 3, RGB.metal, 70, 0.8); for (const e of this.enemies) if (!e.dead && !e.D.boss && Math.abs(e.x - sp.x) < 9 && Math.abs(e.y - sp.y) < 9) this.hurtEnemy(e, 16, 0, -0.3, false); }
      }
      if (st === 2 && !p.dead && Math.abs(p.x - sp.x) < 8 && Math.abs(p.y - 2 - sp.y) < 8) this.hurtPlayer(13, 0, 0);
    }
    const AS = arrowSprites();
    // pressure plates: stepping on one (not dashing over it) clicks it down and looses every launcher wired to it
    for (const pl of S.plates || []) {
      const c0 = pl.cells[0]; if (Math.abs(c0.x - p.x) > 400 || Math.abs(c0.y - p.y) > 300) continue;
      let on = false; if (!p.dead && p.dashT <= 0) for (const c of pl.cells) if (Math.abs(p.x - c.x) < 9 && Math.abs(p.y - 2 - c.y) < 9) { on = true; break; }
      if (on && pl.down <= 0) {
        for (const c of pl.cells) this.R.setImage(c.mesh, AS.plate[1], null);
        audio.play('hit_stone', { x: p.x, y: p.y, rate: 0.7, vol: 0.9 }); audio.play('gate_up', { x: p.x, y: p.y, rate: 1.8, vol: 0.5 }); this.addTrauma(0.12); P.smoke(p.x, p.y, 4, [70, 60, 50], 24);
        let k = 0; for (const a of S.arrows || []) if (a.plate === pl.id) { a.fireIn = 0.3 + (k++ % 2) * 0.12; P.flash(a.x, a.y, 2, 0.3, RGB.bone, 0); }
      }
      if (on) pl.down = 0.9; else if (pl.down > 0) { pl.down -= dt; if (pl.down <= 0) for (const c of pl.cells) this.R.setImage(c.mesh, AS.plate[0], null); }
    }
    const loose = (a) => {
      const h = a.vx !== 0, im = h ? AS.arrowH : AS.arrow; audio.play('swing', { x: a.sx, y: a.sy, rate: 1.5, vol: 0.9 });
      const m = this.R.sprite(im.img, { emi: im.emi, x: a.sx, y: a.sy, ax: h ? 5 : 1, ay: h ? 1 : 9, flip: a.vx < 0 }); this.shots.push({ x: a.sx, y: a.sy, vx: a.vx, vy: a.vy, left: a.dist, m });
      P.sparks(a.x, a.y + (h ? 0 : 4), h ? (a.vx > 0 ? 0 : Math.PI) : Math.PI / 2, 3, RGB.bone, 90, 0.4);
    };
    for (const a of S.arrows || []) {
      if (Math.abs(a.x - p.x) > 400 || Math.abs(a.sy - p.y) > 300) continue;
      if (a.plate >= 0) { if (a.fireIn > 0) { a.fireIn -= dt; if (a.fireIn <= 0) loose(a); } continue; }
      a.t += dt;
      if (a.t > 2.2 && !a.glint) { a.glint = true; P.flash(a.x, a.y, 2, 0.3, RGB.bone, 0); }
      if (a.t >= 2.6) { a.t = 0; a.glint = false; loose(a); }
    }
    for (const s of this.shots) {
      const h = s.vx !== 0, step = 210 * dt; s.x += s.vx * step; s.y += s.vy * step; s.left -= step;
      let hit = s.left <= 0 || this.wallAt(s.x, s.y);
      const onHero = h ? Math.abs(p.x - s.x) < 7 && Math.abs(p.y - 3 - s.y) < 8 : Math.abs(p.x - s.x) < 6 && s.y > p.y - 16 && s.y < p.y + 3;
      if (!hit && !p.dead && p.dashT <= 0 && onHero) { if (p.iframes <= 0) this.hurtPlayer(11, s.vx * 0.6, s.vy * 0.6); hit = true; }
      if (!hit) for (const e of this.enemies) if (!e.dead && Math.abs(e.x - s.x) < e.r + 2 && s.y > e.y - 18 && s.y < e.y + 3) { this.hurtEnemy(e, 12, s.vx * 0.5, s.vy * 0.5, false); hit = true; break; }
      if (!hit) for (const [px, py, pr] of S.solid) if (Math.abs(px - s.x) < pr && Math.abs(py - s.y) < pr * 0.7) { hit = true; break; }
      if (hit) { s.dead = true; this.remove(s.m); P.sparks(s.x, s.y, h ? (s.vx > 0 ? Math.PI : 0) : -Math.PI / 2, 4, RGB.bone, 80, 1.2); } else this.R.place(s.m, s.x, s.y - (h ? 8 : 10), s.y, s.vx < 0);
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }
  drawObjectives(ctx, cx, cy) {
    const it = this.dprompt;
    if (it && !this.reading && !this.pause && !this.paused) drawPrompt(ctx, Math.round(it.x - cx), Math.round(it.y - cy) - (it.kind === 'memory' ? 62 : 52), it.label);
    if (this.reading) drawReading(ctx, this.NW, this.NH, this.reading);
  }
  // what the HUD tracker and the minimap show: the one current goal, why, and where it is
  objectiveHud() {
    const o = this.obj; if (!o || this.mode !== 'dungeon') return null;
    const i = this.stageInfo(), marks = [];
    // optional finds are only mentioned once the hero has laid eyes on them
    let optional = null;
    for (const it of this.S.interact || []) if (it.kind === 'descent') marks.push({ x: it.x / T, y: it.y / T, c: it.col });
    for (const it of this.S.interact || []) if (it.kind === 'memory' && it.seen && !it.used) { marks.push({ x: it.x / T, y: it.y / T, c: '#d7b2f6' }); optional = 'Optional: touch the Anima Shard'; }
    for (const c of this.S.captives || []) if (c.req === false && c.seen && !c.freed) { marks.push({ x: c.x / T, y: c.y / T, c: '#f2b154' }); optional = optional || 'Optional: free the captive'; }
    return { goal: i.text, why: i.why, optional, fresh: Math.max(0, 1 - (o.goalT || 0) / 1.2), target: this.goalTarget(), section: this.sectionName, marks, wards: this.wards, wardNext: this.stage < 2 ? this.keySec : 99 };
  }

  spawnGhost() {
    const p = this.player; if (!p.cur) return;
    const f = p.cur.f;
    const m = this.R.sprite(f.img, { kind: 1, x: p.x, y: p.y, ax: f.ax ?? this.chars.hero.ax, ay: f.ay ?? this.chars.hero.ay, flip: p.cur.flip, alpha: 0.55, sortY: p.y - 1 });
    m.material.uniforms.tint.value.setRGB(0.45, 0.22, 0.9);
    this.ghosts.push({ m, t: 0.22 });
  }

  nextWave() {
    this.wave++;
    const n = 5 + this.wave * 2;
    for (let i = 0; i < n; i++) {
      const [x, y] = this.randomFloor(110);
      const r = Math.random();
      this.spawnEnemy(x, y, r < 0.45 ? 'imp' : r < 0.75 ? 'acolyte' : 'penitent');
    }
  }

  updateEnemy(e, dt) {
    const p = this.player, P = this.P;
    e.flash = Math.max(0, e.flash - dt); e.animT += dt; e.cd -= dt * (this.mode === 'dungeon' ? 1.5 : 1); e.st -= dt;
    if (e.stagCd > 0) e.stagCd -= dt;
    if (e.ward > 0) { e.ward -= dt; if (Math.random() < dt * 16) P.add({ t: 'spark', x: e.x + Math.cos(this.t * 9 + e.x) * (e.r + 5), y: e.y + Math.sin(this.t * 9 + e.x) * 3, z: rnd(4, 20), vx: 0, vy: 0, vz: 14, g: 0, life: 0.3, ramp: RGB.violet, drag: 1 }); }
    if (e.hasteT > 0) { e.hasteT -= dt; e.cd -= dt * 0.6; }
    if (e.stagT > 0) { e.stagT -= dt; e.state = 'move'; e.cd = Math.max(e.cd, 0.5); e.dashing = 0; if (Math.random() < dt * 14) P.add({ t: 'spark', x: e.x + rnd(-6, 6), y: e.y, z: rnd(14, 26), vx: rnd(-12, 12), vy: 0, vz: rnd(10, 30), g: 0, life: 0.35, ramp: RGB.teal, drag: 1 }); }
    if (e.flank === undefined) e.flank = Math.random() < 0.5 ? -1 : 1;   // which side of the hero this one comes round
    e.stillT = Math.hypot(this.player.vx, this.player.vy) < 20 ? (e.stillT || 0) + dt : 0;   // how long the hero has stood still
    if (e.burn > 0) {
      e.burn -= dt; e.burnTick = (e.burnTick || 0) - dt;
      if (Math.random() < dt * 20) P.add({ t: 'spark', x: e.x + rnd(-4, 4), y: e.y, z: rnd(4, 20), vx: 0, vy: 0, vz: rnd(20, 50), g: 0, life: 0.4, ramp: RGB.ember, drag: 1 });
      if (e.burnTick <= 0) { e.burnTick = 0.5; e.hp -= 3; this.num(e.x, e.y - 30, 3, false, '#f0a040', e); if (e.hp <= 0 && !e.dead) this.killEnemy(e, 0, -1); }
    }
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    let tx = 0, ty = 0, speed = e.D.speed, tint = 0;
    if (e.dormant) {
      if (d > 520) return; // far camps sleep entirely
      if (!e.guard && (d < 120 || (d < 190 && Math.abs(dx) < 260 && this.player.fireCd > 0.05))) this.wakePack(e);
    }
    if (!e.alerted && !e.dormant && e.spawnT <= 0 && d < 170) { e.alerted = true; e.alertT = 0.55; audio.play('alert', e); audio.vox(e, 'alert'); }
    if (e.alertT > 0) e.alertT -= dt;
    if (e.spawnT > 0) e.spawnT -= dt;
    // separation from other enemies
    let sx = 0, sy = 0;
    for (const o of this.enemies) if (o !== e && !o.dead) { const ox = e.x - o.x, oy = e.y - o.y, od = Math.hypot(ox, oy); if (od < 14 && od > 0.01) { sx += ox / od * (14 - od); sy += oy / od * (14 - od); } }
    if (e.dormant) {
      // idle around camp: amble to a nearby spot, pause, repeat
      e.wt -= dt;
      if (e.wt <= 0) { e.wt = 1.5 + Math.random() * 3; const a = Math.random() * 6.28; e.wp = [e.home[0] + Math.cos(a) * 26, e.home[1] + Math.sin(a) * 18]; }
      const wx = (e.wp ? e.wp[0] : e.x) - e.x, wy = (e.wp ? e.wp[1] : e.y) - e.y, wd = Math.hypot(wx, wy);
      if (wd > 4 && e.wt > 1) { tx = wx; ty = wy; speed = e.D.speed * 0.28; } else { speed = 0; }
    } else if (e.way && e.way.length) {
      // reinforcements file in through their door before they pick a fight
      const [wx, wy] = e.way[0]; tx = wx - e.x; ty = wy - e.y; e.wayT = (e.wayT || 0) + dt;
      if (Math.hypot(tx, ty) < 8 || e.wayT > 7) { e.way.shift(); if (e.wayT > 7) e.way = null; }
    } else if (e.kind === 'brood') {
      // Brood-Mother: circles at mid range and picks one of three attacks, each with its own tell. A bite up
      // close; a web spat from range that roots whoever it hits; and a crouch and pounce that lands hard,
      // throws the hero back and shakes two of her brood loose. The reference's boss has the same set
      // (melee, a trapping shot, a slam) on short cooldowns.
      if (e.state === 'move') {
        e.think -= dt; if (e.think <= 0) { e.think = rnd(0.6, 1.2); e.strafe = rnd(-1, 1); }
        const want = d > 90 ? 1 : d < 40 ? -0.4 : 0.15;
        tx = ux * want - uy * e.strafe * 0.7; ty = uy * want + ux * e.strafe * 0.7; e.tintC = null;
        if (e.cd <= 0 && !p.dead && d < 230) {
          const roll = Math.random();
          if (d < 44) { e.state = 'biteW'; e.st = 0.35; }
          else if (roll < 0.5) { e.state = 'webW'; e.st = 0.5; }
          else { e.state = 'crouch'; e.st = 0.7; }
          audio.vox(e, 'windup');
        }
      } else if (e.state === 'biteW') {
        speed = 0; e.sq = 1 + (0.35 - e.st) * 0.5; tint = Math.floor(e.st * 16) % 2;
        if (e.st <= 0) { if (d < 30) this.hurtPlayer(16, ux, uy, 'medium'); P.slash(e.x + ux * 14, e.y - 8 + uy * 10, Math.atan2(uy, ux), 1, 8, 20, 2.6, RGB.bone, 0.16); audio.play('chomp', e); e.state = 'move'; e.cd = rnd(0.8, 1.1); e.sq = 0.8; }
      } else if (e.state === 'webW') {
        speed = 0; tint = Math.floor(e.st * 12) % 2; e.light.i = 0.9 + (0.5 - e.st) * 2;
        if (e.st <= 0) {
          const a = Math.atan2(p.y - 12 - (e.y - 12), p.x - e.x);
          for (const o of [-0.16, 0, 0.16]) { this.enemyShoot(e, a + o, 170, this.orbTeal, 14, [0.8, 0.9, 1.0]); this.eshots[this.eshots.length - 1].fx = ['stun', 1.2]; }
          audio.play('spit', e); P.muzzle(e.x, e.y - 10, a, 9, RGB.bone); e.state = 'move'; e.cd = rnd(1.0, 1.4); e.light.i = 0.9;
        }
      } else if (e.state === 'crouch') {
        speed = 0; e.sq = 1 - (0.7 - e.st) * 0.35; e.tintC = [1.4, 1.0, 0.7]; e.dashDir = [ux, uy]; e.dashLen = Math.min(0.42, Math.max(0.18, d / 330));
        if (e.st <= 0) { e.state = 'pounce'; e.st = e.dashLen; e.hitP = false; audio.vox(e, 'attack'); this.addTrauma(0.1); }
      } else if (e.state === 'pounce') {
        e.vx = e.dashDir[0] * 330; e.vy = e.dashDir[1] * 330; speed = -1; e.sq = 1.15;
        if (Math.random() < dt * 60) this.spawnAfterimage(e);
        if (e.st <= 0) {
          e.vx *= 0.1; e.vy *= 0.1; e.tintC = null; e.sq = 0.75;
          P.shock(e.x, e.y, 4, 46, 0.4, RGB.ember, 4, 3); P.smoke(e.x, e.y, 14, [70, 60, 80], 50); this.addTrauma(0.45); this.stop(0.05); audio.play('cleave', e); audio.play('hit_stone', e);
          if (Math.hypot(p.x - e.x, (p.y - e.y) * 1.3) < 42) this.hurtPlayer(30, ux, uy, 'veryHigh', ['stun', 1]);
          e.slams = (e.slams || 0) + 1;
          if (e.slams % 2 === 0 && this.chars.biter && this.enemies.filter((q) => q.room === e.room && !q.dead).length < 9) for (const sx of [-1, 1]) { const x = e.x + sx * 22, y = e.y + 10; if (!this.solidAt(x, y)) { this.spawnEnemy(x, y, 'biter'); const q = this.enemies[this.enemies.length - 1]; q.room = e.room; q.alerted = true; } }
          e.state = 'recover'; e.st = 0.7; e.cd = rnd(1.6, 2.2);
        }
      } else if (e.state === 'recover') { speed = 0; if (e.st <= 0) e.state = 'move'; }
    } else if (e.kind === 'warden') {
      // Vexari Warden: stalks at blade range, rears up with its scythes alight, then crosses the room in
      // two fast slashing dashes and has to catch its breath
      if (e.state === 'move') {
        e.think -= dt; if (e.think <= 0) { e.think = rnd(0.5, 1.1); e.strafe = rnd(-1, 1); }
        const want = d > 80 ? 1 : d < 46 ? -0.6 : 0;
        tx = ux * want - uy * e.strafe * 0.8; ty = uy * want + ux * e.strafe * 0.8;
        e.anim = null; e.tintC = null;
        if (e.cd <= 0 && d < 150 && !p.dead) { e.state = 'wind'; e.st = 0.6; e.combo = 0; audio.vox(e, 'windup'); }
      } else if (e.state === 'wind') {
        speed = 0; e.anim = 'slash'; e.animI = Math.min(2, Math.floor((1 - e.st / 0.6) * 3)); e.dashDir = [ux, uy];
        const k = 1 - e.st / (e.combo ? 0.3 : 0.6); e.tintC = [0.7 + 0.3 * k, 1.2 + 0.6 * k, 1.15 + 0.5 * k]; e.light.i = 0.9 + k * 2.2;
        if (Math.random() < dt * 70) { const a = rnd(0, 6.28); P.add({ t: 'spark', x: e.x + Math.cos(a) * 22, y: e.y + Math.sin(a) * 12, z: rnd(14, 34), vx: -Math.cos(a) * 80, vy: -Math.sin(a) * 44, life: 0.25, ramp: RGB.teal, drag: 0 }); }
        if (e.st <= 0) { e.state = 'dash'; e.st = 0.26; e.hitP = false; audio.play('scythe', e); audio.vox(e, 'attack'); this.addTrauma(0.12); P.ring(e.x, e.y, 3, 22, 0.25, RGB.teal, 4); }
      } else if (e.state === 'dash') {
        e.vx = e.dashDir[0] * 340; e.vy = e.dashDir[1] * 340; speed = -1; e.anim = 'slash'; e.animI = 3 + Math.min(4, Math.floor((1 - e.st / 0.26) * 5)); e.tintC = [0.8, 1.5, 1.4];
        if (Math.random() < dt * 70) this.spawnAfterimage(e);
        if (!e.hitP && d < 17) { e.hitP = true; this.hurtPlayer(23, ux, uy); }
        if (e.st <= 0) {
          P.slash(e.x, e.y + 2, Math.atan2(e.dashDir[1], e.dashDir[0]), 1, 12, 30, 2.8, [RGB.teal[1], RGB.teal[2], RGB.teal[3], RGB.teal[4], RGB.teal[5], [255, 255, 255]], 0.2);
          if (!e.hitP && d < 30) { e.hitP = true; this.hurtPlayer(23, ux, uy); }
          e.vx *= 0.2; e.vy *= 0.2; e.light.i = 0.9;
          if (e.combo < 1) { e.combo++; e.state = 'wind'; e.st = 0.3; } else { e.state = 'recover'; e.st = 0.6; e.cd = rnd(1.0, 1.6); }
        }
      } else if (e.state === 'recover') { speed = 0; e.anim = null; e.tintC = [0.75, 0.8, 0.9]; if (e.st <= 0) { e.state = 'move'; e.tintC = null; } }
    } else if (e.kind === 'alchemist') {
      if (e.spawnT > 0) { speed = 0; }
      else { const o = bossUpdate(this, e, dt); tx = o.tx; ty = o.ty; speed = o.speed; tint = o.tint; }
    } else if (e.kind === 'cantor') {
      // keeps well back and chants: every few seconds it wards and hastens the pack around it
      e.think -= dt; if (e.think <= 0) { e.think = rnd(0.6, 1.2); e.strafe = rnd(-1, 1); }
      const want = d > 170 ? 1 : d < 120 ? -1 : 0;
      tx = ux * want - uy * e.strafe * 0.7; ty = uy * want + ux * e.strafe * 0.7;
      if (e.state === 'move' && e.cd <= 0 && d < 300 && !p.dead) { e.state = 'wind'; e.st = 0.8; audio.vox(e, 'attack'); }
      if (e.state === 'wind') {
        speed = 0; tint = Math.floor(e.st * 12) % 2; e.light.i = 0.4 + (0.8 - e.st) * 2;
        if (Math.random() < dt * 40) P.add({ t: 'spark', x: e.x + rnd(-8, 8), y: e.y, z: rnd(2, 26), vx: 0, vy: 0, vz: rnd(20, 50), g: 0, life: 0.4, ramp: RGB.violet, drag: 1 });
        if (e.st <= 0) {
          e.state = 'move'; e.cd = rnd(7, 9); e.light.i = 0.35; let n = 0;
          for (const o of this.enemies) if (o !== e && !o.dead && !o.dormant && o.kind !== 'cantor' && !o.D.boss && Math.hypot(o.x - e.x, o.y - e.y) < 150) { o.ward = 2.4; o.hasteT = 2.4; n++; P.add({ t: 'arc', x: e.x, y: e.y - 16, x1: o.x, y1: o.y - 12, ramp: RGB.violet, life: 0.2 }); }
          P.shock(e.x, e.y, 6, 150, 0.45, RGB.violet, 4, 2); P.ring(e.x, e.y, 4, 40, 0.4, RGB.violet, 0); this.pulse(e.x, e.y - 12, 200, [0.75, 0.45, 1], 1.4, 5);
          if (n && !this.profile.tutCantor) { this.profile.tutCantor = 1; this.toast('A Cantor wards the pack: kill it first', '#d7b2f6'); }
        }
      }
    } else if (e.kind === 'acolyte') {
      if (e.state === 'move') {
        e.think -= dt; if (e.think <= 0) { e.think = rnd(0.6, 1.4); e.strafe = rnd(-1, 1); }
        const want = d > e.D.range + 10 ? 1 : d < e.D.range - 15 ? -1 : 0;
        tx = ux * want - uy * e.strafe * 0.6; ty = uy * want + ux * e.strafe * 0.6;
        // having loosed a volley it does not stand to be shot: a quick sidestep to a new angle
        if (e.repos > 0) { e.repos -= dt; tx = ux * want * 0.5 - uy * e.flank; ty = uy * want * 0.5 + ux * e.flank; speed = e.D.speed * 2.1; }
        if (e.cd <= 0 && d < 230 && !p.dead) { e.state = 'wind'; e.st = 0.5; }
      } else if (e.state === 'wind') {
        speed = 0; tint = 1; e.light.i = 0.35 + (0.55 - e.st) * 2.2;
        if (Math.random() < dt * 40) P.add({ t: 'spark', x: e.x + rnd(-4, 4), y: e.y - 6, z: rnd(2, 10), vx: 0, vy: 0, vz: rnd(15, 40), g: 0, life: 0.3, ramp: RGB.ember, drag: 1 });
        if (e.st <= 0) {
          const lead = Math.min(0.7, d / 130) * 0.8, a = Math.atan2(p.y + p.vy * lead - 8 - (e.y - 12), p.x + p.vx * lead - e.x);   // they lead their shots
          for (const o of e.elite ? [-0.4, -0.2, 0, 0.2, 0.4] : [-0.2, 0, 0.2]) this.enemyShoot(e, a + o, 140, this.orbImg, 30); audio.play('acolyte_cast', e); audio.vox(e, 'attack');
          P.flash(e.x, e.y - 6, 5, 0.1, RGB.ember, 8); this.pulse(e.x, e.y - 12, 90, [1, 0.5, 0.2], 1.0, 8);
          e.state = 'move'; e.cd = rnd(4.5, 5.5); e.light.i = 0.35; e.repos = rnd(0.5, 0.8); e.flank = -e.flank;
        }
      }
    } else if (e.kind === 'penitent') {
      if (e.state === 'move') {
        tx = ux; ty = uy;
        const still = e.stillT > 0.5; if (e.cd <= 0 && d < (still ? 150 : 100) && !p.dead) { e.state = 'wind'; e.st = 0.55; e.chargeDir = [ux, uy]; e.long = still; }
      } else if (e.state === 'wind') {
        speed = 0; tint = Math.floor(e.st * 16) % 2; if (e.st > 0.2) { e.chargeDir = [ux, uy];  }
        if (Math.random() < dt * 30) P.add({ t: 'spark', x: e.x + ux * rnd(10, 60), y: e.y + uy * rnd(10, 60), z: 0, vx: 0, vy: 0, vz: 10, g: 0, life: 0.2, ramp: RGB.rust, drag: 1 });
        if (e.st <= 0) { e.state = 'charge'; e.st = e.long ? 0.55 : 0.42; audio.play('charge', e); audio.vox(e, 'attack'); this.addTrauma(0.1); }
      } else if (e.state === 'charge') {
        e.vx = e.chargeDir[0] * 290; e.vy = e.chargeDir[1] * 290; speed = -1;
        if (Math.random() < dt * 40) P.smoke(e.x, e.y, 1, [50, 40, 40], 10);
        if (d < 13) this.hurtPlayer(29, ux, uy, 'medium');
        if (e.st <= 0) { e.state = 'move'; e.cd = rnd(1.8, 2.2); }
      }
    } else if (e.D.big) {
      if (e.state === 'move') {
        tx = ux; ty = uy;
        if (e.cd <= 0 && d < 70 && !p.dead) { e.state = 'wind'; e.st = 0.85; }
      } else if (e.state === 'wind') {
        speed = 0; tint = Math.floor(e.st * 10) % 2;
        if (Math.random() < dt * 30) P.add({ t: 'spark', x: e.x + rnd(-14, 14), y: e.y + rnd(-6, 6), z: rnd(20, 34), vx: 0, vy: 0, vz: rnd(-30, -10), g: 0, life: 0.3, ramp: RGB.ember, drag: 1 });
        if (e.st <= 0) {
          e.state = 'recover'; e.st = 0.6; e.cd = rnd(2.4, 3.2);
          this.stop(0.08); this.addTrauma(0.6);
          P.ring(e.x, e.y, 4, 40, 0.4, RGB.ember, 0); P.ring(e.x, e.y, 2, 28, 0.3, RGB.rust, 0);
          P.smoke(e.x, e.y, 14, [46, 38, 36], 60); P.gibs(e.x, e.y, 14, [RGB.stone[2], RGB.stone[3], RGB.dirt[2]], 120);
          this.pulse(e.x, e.y - 10, 160, [1, 0.5, 0.2], 1.8, 6);
          if (Math.hypot(dx, dy * 1.4) < 36) this.hurtPlayer(26, ux, uy, 'high', ['stun', 1]);
        }
      } else if (e.state === 'recover') { speed = 0; if (e.st <= 0) e.state = 'move'; }
    } else if (e.kind === 'biter') {
      if (e.state === 'move') {
        e.think -= dt; if (e.think <= 0) { e.think = rnd(0.2, 0.5); e.strafe = d > 44 ? e.flank * rnd(0.5, 1.0) : rnd(-0.4, 0.4); }
        tx = ux - uy * e.strafe; ty = uy + ux * e.strafe;
        if (e.cd <= 0 && d < 34 && !p.dead) { e.state = 'wind'; e.st = 0.24; }
      } else if (e.state === 'wind') { speed = 0; tint = 1; e.sq = 1; if (e.st <= 0) { e.state = 'lunge'; e.st = 0.16; audio.play('chomp', e); audio.vox(e, 'attack'); e.lungeDir = [ux, uy]; } }
      else if (e.state === 'lunge') {
        e.vx = e.lungeDir[0] * 240; e.vy = e.lungeDir[1] * 240; speed = -1;
        if (d < 10 && !e.bit) { e.bit = true; this.hurtPlayer(19, ux, uy, 'none', Math.random() < 0.35 ? ['bleed', 5] : null); P.slash(p.x, p.y - 8, Math.atan2(-uy, -ux), 1, 4, 9, 2.4, RGB.rust, 0.14); }
        if (e.st <= 0) { e.state = 'move'; e.cd = rnd(1.8, 2.2); e.bit = false; }
      }
    } else if (e.kind === 'spitter') {
      if (e.state === 'move') {
        e.think -= dt; if (e.think <= 0) { e.think = rnd(0.6, 1.2); e.strafe = rnd(-1, 1); }
        const want = d > 140 ? 1 : d < 90 ? -1 : 0;
        tx = ux * want - uy * e.strafe * 0.7; ty = uy * want + ux * e.strafe * 0.7;
        if (e.cd <= 0 && d < 200 && !p.dead) { e.state = 'wind'; e.st = 0.6; }
      } else if (e.state === 'wind') {
        speed = 0; e.sq = 1 + (0.6 - e.st) * 0.6; tint = Math.floor(e.st * 14) % 2; e.light.i = 0.4 + (0.6 - e.st) * 2;
        if (e.st <= 0) { makeFlask(this, e, p.x + p.vx * 0.5, p.y + p.vy * 0.5, { small: true }); audio.play('spit', e); audio.vox(e, 'attack'); P.muzzle(e.x, e.y - 6, Math.atan2(uy, ux), 7, RGB.moss); e.state = 'move'; e.cd = rnd(4.5, 5.5); e.sq = 0.7; e.light.i = 0.35; }
      }
    } else if (e.kind === 'imp') {
      if (e.state === 'move') {
        e.think -= dt; if (e.think <= 0) { e.think = rnd(0.3, 0.7); e.strafe = d > 50 ? e.flank * rnd(0.7, 1.3) : rnd(-0.6, 0.6); }
        tx = ux - uy * e.strafe * 0.7; ty = uy + ux * e.strafe * 0.7;
        if (e.cd <= 0 && d < 40 && !p.dead) { e.state = 'wind'; e.st = 0.3; }
      } else if (e.state === 'wind') { speed = 0; tint = 1; if (e.st <= 0) { e.state = 'lunge'; e.st = 0.2; audio.play('chomp', { x: e.x, y: e.y, rate: 1.3 }); audio.vox(e, 'attack'); e.lungeDir = [ux, uy]; } }
      else if (e.state === 'lunge') {
        e.vx = e.lungeDir[0] * 230; e.vy = e.lungeDir[1] * 230; speed = -1;
        if (d < 9) this.hurtPlayer(20, ux, uy);
        if (e.st <= 0) { e.state = 'move'; e.cd = rnd(1.8, 2.2); }
      }
    }
    if (e.spawnT > 0 || e.stagT > 0) speed = 0;
    if (speed >= 0) {
      const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; if (speed === 0) { tx = 0; ty = 0; }
      const acc = 1 - Math.exp(-dt * 8);
      e.vx += (tx * speed + sx * 4 - e.vx) * acc; e.vy += (ty * speed + sy * 4 - e.vy) * acc;
    }
    this.collide(e, e.x + e.vx * dt, e.y + e.vy * dt);
    e.face = e.dormant ? (Math.hypot(e.vx, e.vy) > 3 ? Math.atan2(e.vy, e.vx) : e.face) : Math.atan2(dy, dx);
    const moving = Math.hypot(e.vx, e.vy) > 8;
    const { frames, flip } = framesFor(e.ch, e.anim || (moving ? 'walk' : 'idle'), e.face);
    const f = e.anim ? frames[Math.min(frames.length - 1, e.animI || 0)] : frames[Math.floor(e.animT * (moving ? e.D.fps : 5)) % frames.length];
    this.R.setImage(e.mesh, f.img, f.emi); this.R.setPivot(e.mesh, f); e.curF = f; e.curFlip = flip;
    const u = e.mesh.material.uniforms;
    u.flash.value = e.flash > 0 ? (e.D.boss ? 0.28 : e.D.big ? 0.5 : 0.7) : 0;
    u.tint.value.setRGB(1, tint ? 0.55 : 1, tint ? 0.5 : 1);
    if (e.D.tintRGB && !tint) u.tint.value.setRGB(e.D.tintRGB[0], e.D.tintRGB[1], e.D.tintRGB[2]);
    if (e.tintE && !tint) u.tint.value.setRGB(e.tintE[0], e.tintE[1], e.tintE[2]);
    if (e.ward > 0 && Math.floor(this.t * 10) % 3 === 0) u.tint.value.setRGB(0.85, 0.7, 1.25);
    if (e.tintC) u.tint.value.setRGB(e.tintC[0], e.tintC[1], e.tintC[2]);
    if (e.spawnT > 0 && e.kind !== 'alchemist') u.tint.value.setRGB(0.35, 0.2, 0.6);
    if (e.D.hop) {
      const mv = Math.hypot(e.vx, e.vy) > 6, ph = e.animT * (mv ? 11 : 3);
      const hop = mv ? Math.abs(Math.sin(ph)) * 3 : 0, base = e.sq || 1; if (e.sq) e.sq += (1 - e.sq) * Math.min(1, dt * 8);
      this.R.place(e.mesh, e.x, e.y - Math.round(hop), e.y, e.x > p.x);
      const sq = mv ? 1 + Math.cos(ph * 2) * 0.08 : 1 + Math.sin(ph) * 0.04;
      e.mesh.scale.y = sq * (base > 1 ? base : 1); e.mesh.scale.x *= (1 / sq) * (base > 1 ? 1 + (base - 1) * 0.6 : 1);
      this.R.place(e.shadow, e.x, e.y - 1, e.y);
    } else { this.R.place(e.mesh, e.x, e.y, e.y, flip); this.R.place(e.shadow, e.x, e.y - 1, e.y); }
    e.squash = Math.max(0, (e.squash || 0) - dt);
    if (e.squash > 0) { e.mesh.scale.x *= 1.18; e.mesh.scale.y = 0.84; } else if (!e.D.hop) e.mesh.scale.y = 1;
    e.light.x = e.x; e.light.y = e.y - (e.kind === 'alchemist' ? 40 : e.D.big ? 30 : 12);
  }

  // ------------------------------------------------------------------ overlay (HUD layer)
  drawOverlay(ctx) {
    const now = performance.now(), udt = this.udt = Math.min(0.05, (now - (this._ovT || now)) / 1000); this._ovT = now;
    if (this.mode === 'town') this.drawTown(ctx);
    // walking through a door or down a stair: the scene fades out, and the next one fades in
    this.arrive = Math.max(0, (this.arrive ?? 0.45) - udt);
    { const k = this.leaving > 0 && this.fadeDur ? Math.min(1, 1 - this.leaving / this.fadeDur + 0.15) : this.arrive / 0.45; if (k > 0.02) { ctx.fillStyle = `rgba(6,4,9,${Math.min(1, k).toFixed(2)})`; ctx.fillRect(0, 0, this.NW, this.NH); } }
    const cx = Math.round(this.cam.x + this.shake.x), cy = Math.round(this.cam.y + this.shake.y);
    for (const e of this.enemies) {
      if (e.stagT > 0) { const X = Math.round(e.x - cx), Y = Math.round(e.y - cy) - (e.D.boss ? 84 : e.D.big ? 58 : e.kind === 'penitent' ? 44 : e.D.hop ? 28 : 38), a = this.t * 9; for (let k = 0; k < 3; k++) { const sx = X + Math.round(Math.cos(a + k * 2.094) * 7), sy = Y + Math.round(Math.sin(a + k * 2.094) * 2.5); ctx.fillStyle = '#0b080d'; ctx.fillRect(sx - 1, sy - 1, 3, 3); ctx.fillStyle = k === 0 ? '#ffffff' : '#3fe0c8'; ctx.fillRect(sx, sy, 1, 1); } }
      if (e.hp >= e.maxHp || e.kind === 'alchemist') continue;
      const w = e.D.big ? 34 : e.kind === 'penitent' ? 22 : 16;
      const x = Math.round(e.x - cx) - (w >> 1), y = Math.round(e.y - cy) + 4;
      ctx.fillStyle = '#0b080d'; ctx.fillRect(x - 1, y - 1, w + 2, 4);
      ctx.fillStyle = '#45191f'; ctx.fillRect(x, y, w, 2);
      const fw = Math.max(1, Math.round(w * e.hp / e.maxHp));
      ctx.fillStyle = '#c2664a'; ctx.fillRect(x, y, fw, 2); ctx.fillStyle = '#f0a040'; ctx.fillRect(x, y, fw, 1);
    }
    for (const e of this.enemies) if (e.alertT > 0) {
      const k = 1 - e.alertT / 0.55, pop = k < 0.15 ? -2 : 0, h = e.D.big ? 54 : e.D.boss ? 80 : e.kind === 'penitent' ? 40 : e.D.hop ? 26 : 34;
      if (e.alertT < 0.12 && Math.floor(e.alertT * 40) % 2) continue;
      const X = Math.round(e.x - cx), Y = Math.round(e.y - cy) - h - 6 + pop;
      const R2 = (c, a, b, w, hh) => { ctx.fillStyle = c; ctx.fillRect(a, b, w, hh); };
R2('#0b080d', X - 1, Y - 1, 3, 6); R2('#0b080d', X - 1, Y + 5, 3, 3);
      R2('#ff3b30', X, Y, 1, 4); R2('#ff3b30', X, Y + 6, 1, 1);
    }
    for (const n of this.nums) {
      const k = n.t / 0.8, rise = 16 * Math.sqrt(k) + (n.crit ? 6 : 0) - 10 * k * k;
      const x = Math.round(n.x + n.vx * n.t - cx), y = Math.round(n.y - cy - rise);
      const col = n.col || (n.crit ? '#ffd27a' : '#f2ece4');
      if (k > 0.8 && Math.floor(n.t * 30) % 2) continue;
      UT(ctx, n.v, x, y - 4, { a: 'c', f: n.crit ? (n.t < 0.12 ? 'T' : 'b') : 'b', c: col });
    }
    this.toasts.forEach((t, i) => { if (t.t > 2.0 && Math.floor(t.t * 20) % 2) return; UT(ctx, t.text, 12, 230 + i * 11, { c: t.col }); });
    if (this.pause) { this.pause.hover = drawPause(ctx, this.NW, this.NH, this); this.drawCursor(ctx); return; }
    if (this.paused) { this.invHover = drawInventory(ctx, this.NW, this.NH, this, this.iconCanvases); this.drawCursor(ctx); return; }
    if (this.perkChoice) { drawPerkCards(ctx, this.NW, this.NH, this); this.drawCursor(ctx); return; }
    if (this.mode === 'dungeon') this.drawObjectives(ctx, cx, cy);
    if (this.reading) { this.drawCursor(ctx); return; }
    if (this.banner) { this.banner.t += udt; if (this.banner.t > (this.banner.hold || 1.5) + 0.25) this.banner = null; else drawStinger(ctx, this.NW, this.banner); }
    this.drawCursor(ctx);
  }

  handlePauseInput() {
    const P = this.pause, inp = this.input, click = inp.mouse.down && !this.wasDown; this.wasDown = inp.mouse.down;
    const n = P.rows || 1;
    if (inp.pressed.has('KeyS') || inp.pressed.has('ArrowDown')) P.sel = (P.sel + 1) % n; if (inp.pressed.has('KeyS') || inp.pressed.has('ArrowDown') || inp.pressed.has('KeyW') || inp.pressed.has('ArrowUp')) audio.play('ui_move');
    if (inp.pressed.has('KeyW') || inp.pressed.has('ArrowUp')) P.sel = (P.sel + n - 1) % n;
    const go = inp.pressed.has('Enter') || inp.pressed.has('Space') || (click && P.hover >= 0);
    if (!go) return;
    const i = click ? P.hover : P.sel;
    if (P.sub === 'settings') {
      const keys = ['shake', 'numbers', 'hitstop', 'flash', 'music', 'sound', 'difficulty'];
      if (i === 6) { this.settings.difficulty = DIFFICULTY_ORDER[(DIFFICULTY_ORDER.indexOf(this.settings.difficulty || 'normal') + 1) % DIFFICULTY_ORDER.length]; this.onSettings && this.onSettings(this.settings); return; }
      if (i >= 4 && i < keys.length) { const k = keys[i], cur = Number.isFinite(this.settings[k]) ? this.settings[k] : k === 'music' ? 60 : 80; this.settings[k] = cur >= 100 ? 0 : cur + 25 - (cur % 25); this.onSettings && this.onSettings(this.settings); }
      else if (i < keys.length) { this.settings[keys[i]] = this.settings[keys[i]] === false; this.onSettings && this.onSettings(this.settings); }
      else { P.sub = null; P.sel = 2; }
      return;
    }
    if (P.sub === 'controls') { P.sub = null; P.sel = 3; return; }
    const item = PAUSE_ITEMS(this.mode)[i];
    if (item === 'Resume') this.pause = null;
    else if (item === 'Inventory') { this.pause = null; this.paused = true; this.invHover = null; this.wasDown = true; }
    else if (item === 'Settings') { P.sub = 'settings'; P.sel = 0; }
    else if (item === 'Controls') { P.sub = 'controls'; P.sel = 0; }
    else if (item === 'Retreat to Vaelora') { this.pause = null; this.onDeath && this.onDeath(true); }
  }

  handleInventoryClicks() {
    const inp = this.input, act = this.invHover;
    const click = inp.mouse.down && !this.wasDown, rclick = inp.pressed.has('Mouse2');
    this.wasDown = inp.mouse.down;
    if (!act) return;
    if (act.type === 'equip' && !this.inv[act.k]) return;
    if (click && act.type === 'equip') { const it = this.inv[act.k], cur = this.equip[it.slot]; this.inv.splice(act.k, 1); if (cur) this.inv.push(cur); this.equip[it.slot] = it; this.applyStats(); }
    else if (click && act.type === 'unequip' && this.inv.length < 32) { this.inv.push(this.equip[act.slot]); delete this.equip[act.slot]; this.applyStats(); }
    else if (rclick && act.type === 'equip') { const it = this.inv.splice(act.k, 1)[0]; this.gold += 5 + it.rarity * 12 + it.level * 2; }
  }

  drawCursor(ctx) {
    const inp = this.input; if (inp.usingPad) return;
    const x = Math.round(inp.mouse.x), y = Math.round(inp.mouse.y);
    const sp = this.player.fireCd > 0.07 ? 6 : 4;
    // four corner brackets + centre pip, dark-outlined so it reads on any floor
    const br = (sx, sy) => [[x + sx * sp, y + sy * sp], [x + sx * sp - sx, y + sy * sp], [x + sx * sp, y + sy * sp - sy], [x + sx * sp - 2 * sx, y + sy * sp], [x + sx * sp, y + sy * sp - 2 * sy]];
    const pts = [...br(-1, -1), ...br(1, -1), ...br(-1, 1), ...br(1, 1)];
    ctx.fillStyle = '#0b080d'; for (const [px, py] of pts) ctx.fillRect(px - 1, py - 1, 3, 3); ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = '#b97fe0'; for (const [px, py] of pts) ctx.fillRect(px, py, 1, 1);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1);
  }
}
