import { PixelRenderer } from './render/renderer.js';
import { setupTestScene } from './scenes/vistest.js';
import { setupDungeonScene } from './scenes/dungeonScene.js';
import { generateFloor } from './world/dungeon.js';
import { loadProps } from './art/props.js';
import { buildTownMap, BUILDINGS } from './world/town.js';
import { setupTownScene, loadTownAssets } from './scenes/townScene.js';
import { setupInteriorScene, loadFurniture, THEMES } from './scenes/interiorScene.js';
import { BASES } from './game/loot.js';
import { loadUI } from './render/ui.js';
import { drawTitle, titleItems, loadTitleArt } from './render/title.js';
import { loadCharacter } from './art/sheets.js';
import { Input } from './game/input.js';
import { Game } from './game/game.js';
import { difficultyOf } from './game/spawns.js';
import { audio } from './audio/audio.js';
import { RAMPS } from './art/palette.js';
import { shadowBlob } from './art/sprites.js';
const SP_shadow = shadowBlob(10, 4);

const NW = 640, NH = 360;
const params = new URLSearchParams(location.search);
const fitScale = () => Number(params.get('scale')) || Math.max(1, Math.floor(Math.min(innerWidth / NW, innerHeight / NH)));
let scale = fitScale();
const glc = document.getElementById('gl'), hudc = document.getElementById('hud'), stage = document.getElementById('stage');
hudc.width = NW; hudc.height = NH; hudc.style.cursor = 'none';
const R = new PixelRenderer(glc, NW, NH, scale);
const layout = () => {
  scale = fitScale();
  stage.style.width = NW * scale + 'px'; stage.style.height = NH * scale + 'px';
  for (const c of [glc, hudc]) { c.style.width = NW * scale + 'px'; c.style.height = NH * scale + 'px'; }
  if (R.scale !== scale) { R.scale = scale; R.gl.setSize(NW * scale, NH * scale, false); }
  // a window smaller than the native 640x360 shrinks the whole stage rather than cropping it
  const k = Math.min(1, innerWidth / (NW * scale), innerHeight / (NH * scale));
  stage.style.transform = k < 1 ? `scale(${k})` : ''; stage.style.flex = 'none';
};
layout(); addEventListener('resize', layout);
const hctx = hudc.getContext('2d');
const HUD_STATE = { hp: 0.68, en: 0.8, area: 'Vat Depths', sub: 'Spire Floor 1' };

const glowViolet = ([r, g, b]) => b > 200 && r > 150 && g < 100;          // hero's violet eyes / trim
const glowEmber = ([r, g, b]) => r > 200 && g > 90 && g < 200 && b < 90;   // ember eyes / censer

async function start() {
  const sceneName = params.get('scene') || 'town';
  if (sceneName === 'static' || sceneName === 'arena') {
    const S0 = setupTestScene(R, { dynamic: sceneName !== 'static' }); R.lights = S0.lights;
    if (sceneName === 'static') return runStatic(S0);
  }
  const glowGreen = ([r, g, b]) => g > 170 && r < 170 && b < 120;
  const glowAmber = ([r, g, b]) => r > 210 && g > 140 && b < 110;
  const [hero, acolyte, penitent, imp, carapax, alchemist, rootling, smith, apoth] = await Promise.all([
    loadCharacter({ name: 'wanderer', anims: { idle: { folder: 'idlev3', n: 8 }, run: { folder: 'runv3', n: 8 } }, emissive: glowViolet }),
    loadCharacter({ name: 'acolyte', anims: { idle: { folder: 'idle', n: 8 }, walk: { folder: 'walk', n: 8 } }, emissive: glowEmber }),
    loadCharacter({ name: 'penitent', anims: { walk: { folder: 'walk', n: 8 } }, emissive: glowGreen }),
    loadCharacter({ name: 'imp', anims: { walk: { folder: 'walk', n: 8 } }, emissive: glowAmber }),
    loadCharacter({ name: 'carapax', anims: { walk: { folder: 'walk', n: 8 } }, emissive: glowAmber }).catch(() => null),
    loadCharacter({ name: 'alchemist', anims: { walk: { folder: 'walk', n: 8 }, idle: { folder: 'idle', n: 8 } }, emissive: ([r, g, b]) => g > 180 && b > 150 && r < 160 }).catch(() => null),
    loadCharacter({ name: 'rootling', anims: { walk: { folder: 'walk', n: 8 } } }).catch(() => null),
    loadCharacter({ name: 'smith', anims: { idle: { folder: 'idle', n: 8 } } }).catch(() => null),
    loadCharacter({ name: 'apothecary', anims: { idle: { folder: 'idle', n: 8 } }, emissive: ([r, g, b]) => g > 170 && b > 150 && r < 150 }).catch(() => null),
  ]);
  const townA = await loadTownAssets();
  const FURN = await loadFurniture();
  const critter = async (name, glow) => { const { loadImg: li, opaqueBounds: ob, emissiveFrom: ef } = await import('./art/sheets.js'); const img = await li(`/sprites/critters/${name}.png`); const b = ob(img); const f = { img, emi: glow ? ef(img, glow) : null, ax: Math.round((b.x0 + b.x1 + 1) / 2), ay: b.y1 }; return { rot: { south: f }, anims: {}, ax: f.ax, ay: f.ay }; };
  const biter = await critter('biter', ([r, g, b]) => r > 200 && g > 150 && b < 100);
  const spitter = await critter('spitter', ([r, g, b]) => g > 200 && r > 120 && b < 120);
  await loadUI(); await loadTitleArt();
  const input = new Input(hudc, (cx, cy) => { const r = hudc.getBoundingClientRect(); return { x: (cx - r.left) / r.width * NW, y: (cy - r.top) / r.height * NH }; });
  const warden = await loadCharacter({ name: 'warden', anims: { walk: { folder: 'walk', n: 8 }, slash: { folder: 'slash', n: 8 } }, emissive: ([r, g, b]) => g > 170 && b > 150 && r < 150 }).catch(() => null);
  const brood = await loadCharacter({ name: 'brood', anims: { walk: { folder: 'walk', n: 9 } }, emissive: ([r, g, b]) => r > 225 && g > 215 && b > 170 }).catch(() => null);
  const chars = { hero, acolyte, cantor: acolyte, penitent, imp, carapax, alchemist, biter, spitter, warden, rootling, brood };
  const PR = await loadProps();
  // item icons (PixelLab pack) as Img for world drops and canvases for the HUD
  const { loadImg } = await import('./art/sheets.js');
  const icons = await Promise.all(Array.from({ length: 64 }, (_, i) => loadImg(`/icons/i${i}.png`)));
  const iconCanvases = icons.map((im) => { if (!im) return null; const c = document.createElement('canvas'); c.width = im.w; c.height = im.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(im.d), im.w, im.h), 0, 0); return c; });
  // ---- persistent save (localStorage): currency, town levels, rescues, level/perks and gear
  const SAVE = 'vaelora-save-v1';
  const ser = (it) => it && { b: it.base.name, name: it.name, rarity: it.rarity, stats: it.stats, affixes: it.affixes, level: it.level, icon: it.icon, slot: it.slot };
  const de = (o) => { if (!o) return null; const base = BASES.find((b) => b.name === o.b); return base ? { ...o, base, id: Math.random() } : null; };
  let saved = null; try { saved = JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch (e) { saved = null; }
  if (params.has('fresh')) saved = null;
  const fresh = () => ({ gold: 0, shards: 0, inv: [], equip: {}, potions: 2, hp: null, town: {}, rescued: 0, level: 1, xp: 0, perks: [], runs: 0, memories: [], beats: 0 });
  const profile = fresh();
  // a save is only trusted field by field: anything missing or malformed falls back to the default
  const num = (v, d, lo = 0, hi = 1e9) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
  const okItem = (o) => { const it = o && typeof o === 'object' && o.stats && typeof o.stats === 'object' && Array.isArray(o.affixes) ? de(o) : null; if (!it) return null; it.rarity = num(it.rarity, 0, 0, 4) | 0; it.level = num(it.level, 1, 1, 999); it.slot = it.base.slot; it.icon = it.base.icon; return it; };
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    try {
      const d = fresh();
      for (const k of ['gold', 'shards', 'rescued', 'xp', 'runs', 'beats']) profile[k] = Math.floor(num(saved[k], d[k]));
      profile.potions = Math.floor(num(saved.potions, 3, 0, 9)); profile.level = Math.floor(num(saved.level, 1, 1, 999));
      profile.memories = Array.isArray(saved.memories) ? saved.memories.filter((q) => Number.isInteger(q) && q >= 0 && q < 64).slice(0, 64) : [];
      profile.perks = Array.isArray(saved.perks) ? saved.perks.filter((q) => typeof q === 'string').slice(0, 999) : [];
      if (saved.town && typeof saved.town === 'object') for (const b of BUILDINGS) profile.town[b.id] = Math.floor(num(saved.town[b.id], 0, 0, 3));
      profile.inv = (Array.isArray(saved.inv) ? saved.inv : []).map(okItem).filter(Boolean).slice(0, 32);
      if (saved.equip && typeof saved.equip === 'object') for (const [k, v] of Object.entries(saved.equip)) { const it = okItem(v); if (it && it.slot === k) profile.equip[k] = it; }
    } catch (e) { Object.assign(profile, fresh()); }
  } else saved = null;
  const cheats = params.has('rich') || params.has('loot') || params.has('town') || params.has('sim'); // debug flags never reach the real save
  const save = () => { if (cheats) return; try { localStorage.setItem(SAVE, JSON.stringify({ ...profile, hp: null, inv: profile.inv.map(ser), equip: Object.fromEntries(Object.entries(profile.equip).map(([k, v]) => [k, ser(v)])) })); } catch (e) { /* storage unavailable */ } };
  // progress is written as you play, not only at doors and stairs
  setInterval(save, 4000); addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  let settings = {}; try { settings = JSON.parse(localStorage.getItem('vaelora-settings') || '{}'); } catch (e) { settings = {}; }
  audio.init(settings);
  const saveSettings = (st) => { try { localStorage.setItem('vaelora-settings', JSON.stringify(st)); } catch (e) { /* ignore */ } };
  if (params.has('rich')) { profile.gold = 2000; profile.shards = 80; }
  if (params.has('town')) params.get('town').split(',').forEach((kv) => { const [k, v] = kv.split(':'); profile.town[k] = Number(v); });
  if (params.has('loot')) { const { rollItem } = await import('./game/loot.js'); for (let i = 0; i < 14; i++) profile.inv.push(rollItem(3, i % 5)); profile.gold = 412; profile.shards = 23; }
  let expStart = null, lostShards = 0;
  // one short scene each time the hero comes home: the town moves on whether the outing went well or not
  const CAMP = [
    ['Pip the Cook', 'You came back. Sit. Eat. You look like the Spire chewed on you.', 'I kept the fire going. Somebody has to, until the others come home.'],
    ['Pip the Cook', 'They are saying in the square that you walked out of the Spire on your own feet.', 'Nobody walks out. So either you are lying, or everything we were told is.'],
    ['A Rootling at the well', 'I counted the lamps tonight. One more than yesterday.', 'It is not much. But it is the first time the number went up.'],
    ['Pip the Cook', 'There is a seat by the hearth with your name on it. I scratched it in myself.', 'Bring back whoever you can. I will find bowls for all of them.'],
    ['A voice, far off and old', 'Climb, little Drifter. You are remembering in the wrong order, but you are remembering.', 'I am watching the moons. They are closer than they should be.'],
    ['A Rootling at the well', 'The vines by the east wall pulled back in the night. I saw them do it.', 'Whatever you are doing down there, the Blight feels it.'],
  ];
  let S, game, pending = null, floorN = Math.max(1, Number(params.get('floor')) || 1), interiorId = null, mode = sceneName === 'arena' ? 'arena' : sceneName === 'dungeon' ? 'dungeon' : 'town';
  const seed0 = Number(params.get('seed')) || ((Math.random() * 1e6) | 0);
  const atmosphere = () => {
    const u = R.compMat.uniforms;
    if (interiorId) { const am = (S && S.ambient) || [0.62, 0.55, 0.6]; R.ambient.setRGB(am[0], am[1], am[2]); u.fogAmt.value = 0.05; u.vign.value = 0.55; return; }
    if (mode === 'town') {
      // the more of Vaelora is restored, the brighter and clearer the town
      const k = BUILDINGS.filter((b) => (profile.town[b.id] || 0) > 0).length / BUILDINGS.length;
      R.ambient.setRGB(0.33 + 0.05 * k, 0.4 + 0.05 * k, 0.6 + 0.03 * k); // cool dusk, well under the lamps: every lantern and fire throws a warm pool with darker blue ground between
      u.fogAmt.value = 0.4 - 0.16 * k; u.fogCol.value.setRGB(0.34, 0.5, 0.46); u.vign.value = 0.5 - 0.15 * k;
    } else { const am = (S && S.ambient) || [0.6, 0.66, 0.82]; R.ambient.setRGB(am[0], am[1], am[2]); u.fogAmt.value = 0.22; u.fogCol.value.setRGB(0.24, 0.27, 0.36); u.vign.value = 0.45; }
  };
  const build = (spawn) => {
    if (mode === 'arena') { S = setupTestScene(R, { dynamic: true }); }
    else if (mode === 'town' && interiorId) { S = setupInteriorScene(R, interiorId, FURN, profile); }
    else if (mode === 'town') { S = setupTownScene(R, buildTownMap(), townA, profile); }
    else { const map = generateFloor(seed0 + profile.runs * 7919 + floorN * 977, { floor: floorN, legacy: params.get('gen') === 'rooms', open: params.has('open') }); S = setupDungeonScene(R, map, PR, townA); } // chunk-built Spire floors; ?gen=rooms (with ?open for the district) brings back the older generator
    R.lights = S.lights; atmosphere();
    const later = (fn) => (...a) => { pending = pending || (() => fn(...a)); };
    game = new Game(R, S, chars, input, NW, NH, { mode, floor: floorN, contract: mode === 'dungeon' && floorN >= 2 && params.get('gen') === 'rooms' ? (profile.contract || 'cache') : null, onExit: later(nextFloor), onDeath: later(onDeath), onDescend: later(onDescend), onSave: save, profile, icons, iconCanvases, spawn, forceBoss: params.has('boss'), settings });
    game.onSettings = (st) => { saveSettings(st); audio.applySettings(st); }; game.chars = chars; game.onEnter = later(enterBuilding); game.onLeaveInterior = later(leaveBuilding);
    if (mode === 'town' && !interiorId) spawnTownNpcs();
    if (interiorId) spawnKeeper();
    window.__game = game;
    if (params.get('sim') === '2' && !params.has('manual')) game.autoPick = true;
    if (params.has('boss') && params.get('boss') !== 'run' && game.map.exit) {   // ?boss=run forces the boss but leaves the hero at the start, to play the floor through
 const ex = game.map.exit; game.player.x = (ex.cx + 0.5) * 16; game.player.y = (ex.y + ex.h - 2.5) * 16; game.cam.x = game.player.x - NW / 2; game.cam.y = game.player.y - NH / 2; for (const r of game.map.rooms) if (r !== ex) r.cleared = true; }
    if (params.has('perk')) setTimeout(() => { game.gainXp(45); game.input.mouse.x = 320; game.input.mouse.y = 150; }, 1500);
    if (params.has('pause')) setTimeout(() => { game.pause = { sub: params.get('pause') || null, sel: 0 }; game.input.mouse.x = 320; game.input.mouse.y = 150; }, 1500);
    if (params.has('inv')) setTimeout(() => { game.paused = true; game.input.mouse.x = 300; game.input.mouse.y = 158; }, Number(params.get('inv')) || 1500);
    HUD_STATE.area = interiorId ? THEMES[interiorId].name : mode === 'town' ? 'Vaelora' : (S && S.map && S.map.biome === 'ward') ? 'The Fallen Quarter' : 'Vat Depths';
  };
  const teardown = () => { for (const m of [...R.scene.children]) { R.scene.remove(m); m.geometry?.dispose(); m.material?.dispose(); } for (const t of R.texCache.values()) t.dispose(); R.texCache.clear(); };
  const toTown = (msg, how) => {
    teardown(); mode = 'town'; interiorId = null; floorN = 1; profile.hp = null; save();
    build([52 * 16, 12 * 16]); game.banner = msg; game.player.iframes = 1;
    if (expStart) {   // home from an outing: a camp beat, and the cost of falling
      const b = CAMP[(profile.beats || 0) % CAMP.length]; profile.beats = (profile.beats || 0) + 1; expStart = null;
      const lines = b.slice(1); if (lostShards > 0) lines.push(`You lost the ${lostShards} Anima shard${lostShards > 1 ? 's' : ''} you were carrying when you fell.`); lostShards = 0;
      game.reading = { title: b[0], lines, t: 0, col: '#e0b56c' }; save();
    }
  };
  function nextFloor() {
    if (game.player.dead) return onDeath();
    if (game.forceBoss) { profile.rescued++; profile.runs++; toTown({ text: 'Home to Vaelora', sub: 'A Rootling, freed from the vats, follows you home', t: 0, col: '#e0b56c' }); return; }
    // chunk-built floors: three floors down to the Alchemist, then home with whoever you freed
    if (game.map.gen === 'chunks') {
      if (game.floor % 3 === 0) { profile.rescued++; profile.runs++; toTown({ text: 'Home to Vaelora', sub: 'A Rootling, freed from the vats, follows you home', t: 0, col: '#e0b56c' }, 'won'); return; }
      teardown(); floorN++; save(); build(); return;
    }
    // an outing is the Fallen Quarter, then whatever lies behind the cellar door you chose; then home
    if (floorN >= 2) {
      const c = game.outing, freed = game.obj ? game.obj.freed : 0; profile.runs++;
      if (c === 'cache') { profile.shards += 6; profile.gold += 120; } else if (c === 'shrine') profile.shards += 10; else profile.shards += 2 * freed;
      toTown({ text: 'Home to Vaelora', sub: c === 'vat' ? `${freed} freed from the vats walk out behind you` : c === 'shrine' ? 'You carry a piece of yourself back up' : "The Alchemist's vault is lighter tonight", t: 0, col: '#e0b56c' }, 'won'); return;
    }
    teardown(); floorN++; save(); build();
  }
  function onDeath(retreat) { if (!retreat) { const cut = Math.floor(profile.gold * difficultyOf(settings).deathPenalty / 100); profile.gold -= cut; } if (!retreat) window.__deaths = [...(window.__deaths || []), { floor: game.floor, outing: game.outing, t: Math.round(game.t), kills: game.kills }]; profile.runs++; if (!retreat && expStart) { const lost = Math.max(0, profile.shards - expStart.shards); profile.shards -= lost; lostShards = lost; } toTown(retreat ? { text: 'Home to Vaelora', sub: 'You slip out of the Spire with your spoils', t: 0, col: '#e0b56c' } : { text: 'The Spire Releases You', sub: 'You wake by the well. Vaelora remembers.', t: 0, col: '#c2664a' }); }
  function onDescend() { expStart = { shards: profile.shards }; profile.contract = null; teardown(); mode = 'dungeon'; floorN = 1; profile.potions = Math.max(profile.potions, game.stats.potionCap || 3); save(); build(); game.banner = { text: 'The Vat Depths', sub: 'Spire Floor 1', t: 0, col: '#3fe0c8' }; }
  function enterBuilding(id) { teardown(); interiorId = id; save(); build(); game.player.face = -Math.PI / 2; }
  function leaveBuilding() { const b = BUILDINGS.find((q) => q.id === interiorId); interiorId = null; teardown(); build([b.cx * 16, (b.by + 2) * 16]); }
  function spawnKeeper() {
    S.npcs = []; const [kx, ky] = S.keeperAt;
    const ch = { forge: smith, apothecary: apoth, tavern: rootling, shrine: null }[interiorId];
    if (ch) { const f = ch.rot.south; const n = { ch, x: kx, y: ky, wander: false, t: 0, face: Math.PI / 2 }; n.shadow = R.sprite(SP_shadow, { kind: 2, x: kx, y: ky, ax: 6, ay: 3 }); n.mesh = R.sprite(f.img, { emi: f.emi, x: kx, y: ky, ax: f.ax, ay: f.ay, rim: 0.3, rimCol: [1, 0.9, 0.7] }); S.npcs.push(n); }
    if (interiorId === 'tavern') for (let i = 0; i < Math.min(5, 1 + profile.rescued); i++) { const f = rootling.rot.south, x = S.wander[0] + Math.random() * (S.wander[1] - S.wander[0]), y = S.wander[2] + Math.random() * (S.wander[3] - S.wander[2]); const n = { ch: rootling, x, y, wander: true, t: Math.random() * 2, face: Math.PI / 2, bounds: S.wander }; n.shadow = R.sprite(SP_shadow, { kind: 2, x, y, ax: 6, ay: 3 }); n.mesh = R.sprite(f.img, { x, y, ax: f.ax, ay: f.ay }); S.npcs.push(n); }
  }
  function spawnTownNpcs() {
    S.npcs = [];
    const add = (ch, x, y, wander, bounds) => { if (!ch) return; const f = ch.rot.south; const n = { ch, x, y, wander, bounds, t: Math.random() * 2, face: Math.PI / 2 };
      n.shadow = R.sprite(SP_shadow, { kind: 2, x, y, ax: 6, ay: 3 }); n.mesh = R.sprite(f.img, { emi: f.emi, x, y, ax: f.ax, ay: f.ay, rim: 0.3, rimCol: [1, 0.9, 0.7] }); S.npcs.push(n); };
    // the town scene says where everyone stands (S.spots) and which critters roam (S.critters)
    const sp = S.spots || { rootlings: [] };
    if ((profile.town.forge || 0) > 0 && sp.smith) add(smith, sp.smith[0], sp.smith[1], false);
    if ((profile.town.apothecary || 0) > 0 && sp.apoth) add(apoth, sp.apoth[0], sp.apoth[1], false);
    const nR = Math.min(sp.rootlings.length, 4 + profile.rescued + ((profile.town.tavern || 0) > 0 ? 2 : 0));
    for (let i = 0; i < nR; i++) { const q = sp.rootlings[i]; add(rootling, q.x, q.y, !!q.b, q.b); }
    for (const c of S.critters || []) add(c.ch, c.x, c.y, true, c.b);
    // keepers can be talked to through their building's panel; Rootlings just mill about
  }
  let title = (params.has('sim') || params.has('at') || params.has('scene') || params.has('notitle')) ? null : { sel: 0, hasSave: !!saved, t: 0, info: saved ? `Level ${profile.level}   ${profile.gold} gold   ${profile.rescued} rescued` : '' };
  if (params.has('in')) interiorId = params.get('in');
  build(params.has('at') ? params.get('at').split(',').map((v) => Number(v) * 16) : undefined);
  // scripted input for automated screenshots: ?sim=1
  if (params.has('sim')) { input.mouse.x = 470; input.mouse.y = 215; input.mouse.down = true; }
  // auto-pilot for screenshots/critic captures: path to the nearest uncleared room (BFS on tiles),
  // aim at the nearest enemy, strafe while fighting, dash now and then.
  let path = [], pathT = 0, apCap = null, apUse = null, apStone = null, apKills = 0, fightT = 0, giveUp = 0, stuckT = 0, stuckAt = [0, 0];
  const bfs = (sx, sy, goal) => {
    const map = game.map, W = map.w, prev = new Int32Array(W * map.h).fill(-1), q = [sy * W + sx]; prev[q[0]] = q[0];
    while (q.length) { const c = q.shift(); const x = c % W, y = (c / W) | 0; if (goal(x, y)) { const out = []; let k = c; while (k !== prev[k]) { out.push([k % W, (k / W) | 0]); k = prev[k]; } return out.reverse(); }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, n = ny * W + nx; if (nx < 0 || ny < 0 || nx >= W || ny >= map.h || prev[n] >= 0 || map.cells[n] || game.solidAt(nx * 16 + 8, ny * 16 + 8)) continue; /* wards, bars, gates and water count as walls */ prev[n] = c; q.push(n); } }
    return [];
  };
  const autopilot = (dt) => {
    const p = game.player; let best = null, bd = 1e9;
    for (const e of game.enemies) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; best = e; } }
    input.keys.clear();
    let mx = 0, my = 0;
    // a fight that goes nowhere (something behind a ward or a wall) is dropped for a while
    if (game.kills !== apKills || !best) { apKills = game.kills; fightT = 0; }
    if (best && bd < (game.escape ? 70 : 260) && (!best.dormant || bd < 150) && giveUp <= 0) { fightT += dt; if (fightT > 14) { giveUp = 6; fightT = 0; } } else giveUp -= dt;
    if (game.reading) { if (game.reading.t > 0.6) input.pressed.add('KeyE'); input.mouse.down = false; return; }
    const reel = game.enemies.filter((e) => !e.dead && e.stagT > 0.25).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (reel && Math.hypot(reel.x - p.x, reel.y - p.y) < 150 && p.hp < p.maxHp * 0.95) {
      // a reeling enemy is a heal: run at it and dash through
      const dx = reel.x - p.x, dy = reel.y - p.y, d = Math.hypot(dx, dy) || 1; mx = dx / d; my = dy / d;
      input.mouse.x = reel.x - game.cam.x; input.mouse.y = reel.y - 12 - game.cam.y; input.mouse.down = true;
      if (d < 85 && p.dashCd <= 0) input.pressed.add('Space');
    } else if (best && bd < (game.escape ? 70 : 260) && (!best.dormant || bd < 150) && giveUp <= 0) {
      input.mouse.x = best.x - game.cam.x; input.mouse.y = best.y - 12 - game.cam.y; input.mouse.down = true;
      const a = game.t * 0.9; mx = Math.cos(a) * 0.7 - (best.x - p.x) / bd * (bd < 60 ? 1 : 0); my = Math.sin(a) * 0.7 - (best.y - p.y) / bd * (bd < 60 ? 1 : 0);
      if (Math.floor(game.t * 0.7) !== Math.floor((game.t - dt) * 0.7)) input.pressed.add('Space');
      if (bd < 45 && Math.floor(game.t * 4) !== Math.floor((game.t - dt) * 4)) input.pressed.add('Mouse2');
      if (bd < 60 && game.cds.nova <= 0) input.pressed.add('KeyQ'); if (game.cds.lance <= 0) input.pressed.add('KeyE'); if (game.cds.orb <= 0) input.pressed.add('KeyR');
    } else if (game.map.rooms) {
      input.mouse.down = false;
      pathT -= dt;
      if (pathT <= 0 || !path.length) {
        pathT = 0.6; const tx = Math.floor(p.x / 16), ty = Math.floor(p.y / 16);
        // follow the floor's story: the beat the wards are waiting on, then the key, the gate, the guard, the stair
        const near = (px, py, rad = 1) => { const gx = Math.floor(px / 16), gy = Math.floor(py / 16); return bfs(tx, ty, (x, y) => Math.abs(x - gx) <= rad && Math.abs(y - gy) <= rad); };
        const inRoom = (r) => bfs(tx, ty, (x, y) => x > r.x + 2 && x < r.x + r.w - 3 && y > r.y + 2 && y < r.y + r.h - 3);
        const rooms = game.map.rooms, caps = (S.captives || []).filter((c) => !c.freed), st = game.obj ? game.stage : -1;
        apCap = null; apUse = null; apStone = null; path = [];
        const things = S.interact || [];
        if (game.portal) path = near(game.portal.x, game.portal.y, 0);
        else if (game.outing === 'district') { const want = params.get('door') || ['vat', 'cache', 'shrine'][seed0 % 3]; const d = things.find((i) => i.kind === 'descent' && i.type === want) || things.find((i) => i.kind === 'descent'); if (d) { apUse = d; path = near(d.x, d.y + 8, 1); } }
        else if (game.outing === 'shrine' && game.puz && !game.puz.solved) { apStone = game.puz.stones.find((q) => q.n === game.puz.next); if (apStone) path = near(apStone.x, apStone.y + 16, 1); }
        else if (game.outing === 'shrine' && !game.escape) { const m = things.find((i) => i.kind === 'memory' && !i.used); if (m) { apUse = m; path = near(m.x, m.y + 8, 1); } }
        else if (!game.obj) { const target = rooms.find((r) => !r.cleared); if (target) path = inRoom(target); }
        else if (st === 0 || st === 1) { const mine = caps.filter((c) => c.req !== false).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)); for (const c of mine) { path = near(c.x, c.y + 20, 1); if (path.length || Math.hypot(c.x - p.x, c.y + 20 - p.y) < 30) { apCap = c; break; } } }
        else if (st === 2 && game.keyObj) path = near(game.keyObj.x, game.keyObj.y, 0);
        else if (game.lockCells && !game.hasKey && game.keyObj) path = near(game.keyObj.x, game.keyObj.y, 0);
        else if (game.lockCells && game.locks.length) { for (const L of game.locks) { path = near(L.x, L.y - 8, 1); if (path.length) break; } }
        else if (game.map.exit && !game.map.exit.cleared) path = inRoom(game.map.exit);
        if (!path.length && !apCap && !game.portal) { const target = rooms.find((r) => !r.cleared && bfs(tx, ty, (x, y) => x === r.cx && y === r.cy).length); if (target) path = inRoom(target); }
      }
      // at a cage: swing at it until the captive is out
      if (apCap && !apCap.freed && Math.hypot(apCap.x - p.x, apCap.y + 20 - p.y) < 34) { input.mouse.x = apCap.x - game.cam.x; input.mouse.y = apCap.y - 16 - game.cam.y; if (Math.floor(game.t * 4) !== Math.floor((game.t - dt) * 4)) input.pressed.add('KeyV'); }
      // at a door or the shard: use it. At a resonance stone: strike it
      if (apUse && Math.hypot(apUse.x - p.x, apUse.y - p.y) < (apUse.r || 24) - 4 && Math.floor(game.t * 3) !== Math.floor((game.t - dt) * 3)) input.pressed.add('KeyE');
      if (apStone && Math.hypot(apStone.x - p.x, apStone.y + 16 - p.y) < 30) { input.mouse.x = apStone.x - game.cam.x; input.mouse.y = apStone.y - 14 - game.cam.y; if (Math.floor(game.t * 3) !== Math.floor((game.t - dt) * 3)) input.pressed.add('KeyV'); }
      // wedged on a prop: break it, sidestep, dash
      stuckT += dt; if (stuckT > 1.2) { const moved = Math.hypot(p.x - stuckAt[0], p.y - stuckAt[1]); stuckAt = [p.x, p.y]; stuckT = 0; if (moved < 6 && path.length) { input.pressed.add('KeyV'); input.pressed.add('Space'); pathT = 0; } }
      const nxt = path.find(([x, y]) => Math.hypot((x + 0.5) * 16 - p.x, (y + 0.5) * 16 - p.y) > 10);
      if (nxt) { const dx = (nxt[0] + 0.5) * 16 - p.x, dy = (nxt[1] + 0.5) * 16 - p.y, l = Math.hypot(dx, dy); mx = dx / l; my = dy / l; input.mouse.x = p.x + dx / l * 60 - game.cam.x; input.mouse.y = p.y - 12 + dy / l * 60 - game.cam.y; }
    }
    if (mx > 0.35) input.keys.add('KeyD'); if (mx < -0.35) input.keys.add('KeyA'); if (my > 0.35) input.keys.add('KeyS'); if (my < -0.35) input.keys.add('KeyW');
  };
  window.__autopilot = autopilot;   // test aid: tools/qa/t_boss.mjs steps it by hand
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    try { tick(now); errs = 0; } catch (e) { if (errs++ < 3) console.error(e); }
  }
  let errs = 0;
  function tick(now) {
    const real = Math.max(0, (now - last) / 1000); last = now;
    if (pending) { const fn = pending; pending = null; fn(); }
    let dt = Math.min(0.033, real);
    if (game.townChanged && !interiorId) { game.townChanged = false; for (const n of S.npcs || []) { R.scene.remove(n.mesh); R.scene.remove(n.shadow); } spawnTownNpcs(); atmosphere(); }
    if (params.get('sim') === '2' && game.mode !== 'town') {
      // headless capture: keep simulation in real time even when rendering is slow
      const steps = Math.min(6, Math.max(1, Math.round(real / 0.033)));
      for (let k = 0; k < steps; k++) { autopilot(0.033); game.update(0.033); }
      dt = 0.033;
    } else if (title && game.pause) {
      // settings opened from the title: closing them comes back to the title, not into the game
      if (!game.pause.sub) game.pause = null; else game.update(dt);
      if (game.pause && !game.pause.sub) game.pause = null;
      title.wasDown = true;
    } else if (title) {
      // title screen: the world idles while the camera drifts slowly across Vaelora
      title.t += dt; input.poll(); game.t += dt; game.P.motes(game.cam.x, game.cam.y); game.P.update(dt);
      game.cam.x = 32 * 16 + Math.sin(title.t * 0.05) * 160; game.cam.y = 21 * 16 + Math.sin(title.t * 0.035) * 60;
      const items = titleItems(title.hasSave, title.confirm > 0); if (title.confirm > 0) title.confirm -= Math.min(0.1, real);
      if (input.pressed.has('KeyS') || input.pressed.has('ArrowDown')) title.sel = (title.sel + 1) % items.length;
      if (input.pressed.has('KeyW') || input.pressed.has('ArrowUp')) title.sel = (title.sel + items.length - 1) % items.length;
      if (input.pressed.has('KeyS') || input.pressed.has('ArrowDown') || input.pressed.has('KeyW') || input.pressed.has('ArrowUp') || (title.hover >= 0 && title.hover !== title.lastHover)) audio.play('ui_move'); title.lastHover = title.hover;
      const click = input.mouse.down && !title.wasDown; title.wasDown = input.mouse.down;
      if (input.pressed.has('Enter') || input.pressed.has('Space') || (click && title.hover >= 0)) {
        const it = items[click ? title.hover : title.sel]; audio.play('ui_select');
        if (it === 'Continue') { title = null; game.banner = { text: 'Vaelora', sub: 'The town remembers you', t: 0, col: '#e0b56c' }; }
        else if (it === 'New Game' && title.hasSave) title.confirm = 4;
        else if (it === 'New Game' || it === 'Erase save?') { Object.assign(profile, fresh()); save(); teardown(); title = null; build([52 * 16, 35 * 16]); game.banner = { text: 'You Wake', sub: 'Half your Anima drained. The Spire hums above Vaelora.', t: 0, col: '#bd8af0' }; }
        else if (it === 'Settings') { game.pause = { sub: 'settings', sel: 0 }; game.wasDown = true; }
        else if (it === 'Controls') title.sub = title.sub === 'controls' ? null : 'controls';
      }
      input.endFrame();
    } else game.update(dt);
    for (const a of S.anim) { const i = Math.floor(game.t * a.rate + a.off) % a.frames.length; R.setImage(a.m, a.frames[i], a.emis ? a.emis[i] : null); }
    for (const L of S.lights) if (L.flicker) L.i = L.base * (1 + (Math.sin(game.t * 13 + L.x) * 0.5 + Math.sin(game.t * 7.3 + L.y) * 0.5) * L.flicker);
    const cx = game.cam.x + game.shake.x, cy = game.cam.y + game.shake.y;
    game.P.draw(cx, cy);
    R.render(cx, cy, game.t);
    audio.listen(game.cam.x + NW / 2, game.cam.y + NH / 2 + 12); audio.muffle(!!(game.pause || game.paused || game.perkChoice || game.reading));
    audio.music(title ? 'title' : interiorId ? 'interior' : game.mode === 'town' ? 'town' : game.boss ? 'boss' : game.enemies.some((e) => !e.dead && !e.dormant && !(e.spawnT > 0) && Math.hypot(e.x - game.player.x, e.y - game.player.y) < 300) ? 'combat' : 'dungeon');
    HUD_STATE.hp = game.player.hp / game.player.maxHp; glc.style.filter = (game.pause || game.paused || game.perkChoice) ? 'blur(2px) brightness(0.7) saturate(0.8)' : ''; HUD_STATE.ghost = Math.max(HUD_STATE.hp, (HUD_STATE.ghost ?? 1) - dt * 0.4); HUD_STATE.hpText = `${Math.ceil(game.player.hp)}/${game.player.maxHp}`;
    HUD_STATE.portrait = chars.hero.rot.south.img; HUD_STATE.map = game.map.rooms ? game.map : null; HUD_STATE.px = game.player.x; HUD_STATE.py = game.player.y; HUD_STATE.enemies = game.enemies; HUD_STATE.boss = game.boss && game.boss.spawnT <= 0 ? { name: game.boss.kind === 'brood' ? 'The Brood-Mother' : 'The Alchemist', hp: Math.max(0, game.boss.hp / game.boss.maxHp), ghost: (HUD_STATE.bossGhost = Math.max(game.boss.hp / game.boss.maxHp, (HUD_STATE.bossGhost ?? 1) - dt * 0.25)) } : null; HUD_STATE.potions = profile.potions; HUD_STATE.gold = profile.gold; HUD_STATE.shards = profile.shards; HUD_STATE.iconCanvases = iconCanvases;
    HUD_STATE.en = game.anima / game.maxAnima; HUD_STATE.enText = `${Math.floor(game.anima)} / ${game.maxAnima}`; HUD_STATE.cds = [Math.max(0, game.player.dashCd) / 0.6, game.cds.nova / 6, game.cds.lance / 5, game.cds.orb / 8]; HUD_STATE.level = profile.level; HUD_STATE.xp = profile.xp / (40 * Math.pow(1.35, profile.level - 1));
    HUD_STATE.objective = game.objectiveHud ? game.objectiveHud() : null;
    HUD_STATE.sub = game.mode === 'town' ? `Rootlings saved ${profile.rescued}` : game.mode === 'arena' ? `Wave ${game.wave + 1}  Kills ${game.kills}` : `Spire Floor ${game.floor}  Kills ${game.kills}`;
    if (title && !game.pause) { glc.style.filter = 'brightness(0.85) saturate(0.9)'; title.hover = drawTitle(hctx, NW, NH, title, input.mouse, title.t); }
    else if (title) { drawTitle(hctx, NW, NH, title, { x: -1, y: -1 }, title.t); game.drawOverlay(hctx); }
    else { S.hud(hctx, NW, NH, HUD_STATE); game.drawOverlay(hctx); }
    window.__frames = (window.__frames || 0) + 1;
  }
  requestAnimationFrame(frame);
}

function runStatic(S) {
  S.hud(hctx, NW, NH, { hp: 0.68, en: 0.8, boss: { name: 'The Rot Matron', hp: 0.62 }, area: 'Sunken Crypt', sub: 'Depth 3', buffs: [{ name: 'Overcharge', ramp: RAMPS.teal }] });
  const fixedT = params.has('t') ? Number(params.get('t')) : null; const t0 = performance.now();
  function frame(now) {
    const t = fixedT ?? (now - t0) / 1000;
    for (const a of S.anim) { const i = Math.floor(t * a.rate + a.off) % a.frames.length; R.setImage(a.m, a.frames[i], a.emis ? a.emis[i] : null); }
    for (const L of S.lights) L.i = L.base * (1 + (L.flicker ? (Math.sin(t * 13 + L.x) * 0.5 + Math.sin(t * 7.3 + L.y) * 0.5) * L.flicker : 0));
    R.render(S.camX, S.camY, t);
    if (fixedT == null) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start().catch((e) => { console.error(e); const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#e0b56c;font:14px monospace;text-align:center;padding:24px'; d.textContent = 'Vaelora could not start: ' + (e && e.message ? e.message : e) + '. Reload the page; add ?fresh to the address to start without your save.'; document.body.appendChild(d); });
