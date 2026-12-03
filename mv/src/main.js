// Boot: renderer, assets, world, save, title screen and the frame loop.
// Debug URL params: notitle, fresh, room=<id>, gate=<id>, at=x,y, abil=dash,walljump,..., tokens=all,
// needle=N, rosaries=N, scale=N, seed (unused), t=<seconds of fixed time for screenshots>.
import { Renderer } from './gfx/renderer.js';
import { Input } from './core/input.js';
import { loadAssets } from './gfx/assets.js';
import { World, freshSave, loadSave, writeSave } from './world/world.js';
import { Game } from './game/game.js';
import { unlockAudio, setMusic, sfx } from './core/audio.js';
import { text } from './gfx/font.js';

const Q = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const R = new Renderer(canvas);
const input = new Input();
const boot = document.getElementById('boot');

(async () => {
  const A = await loadAssets(R, (k) => { boot.textContent = 'LOADING ' + Math.round(k * 100) + '%'; });
  const world = new World(A.world, A.index);
  let save = (!Q.has('fresh') && loadSave()) || freshSave(A.world.start);
  const debugSave = (sv) => {
    if (Q.has('abil')) for (const a of Q.get('abil').split(',')) sv.abilities[a] = true;
    if (Q.get('tokens') === 'all') for (const z of ['mossbound', 'cinderwick', 'fungal', 'cistern', 'catacombs']) sv.tokens['token:' + z] = true;
    if (Q.has('needle')) sv.needle = Number(Q.get('needle'));
    if (Q.has('rosaries')) sv.rosaries = Number(Q.get('rosaries'));
    if (Q.has('shards')) sv.shards = Number(Q.get('shards'));
    if (Q.has('silk')) sv.silk = Number(Q.get('silk'));
  };
  debugSave(save);
  const game = new Game(R, A, input, world, save);
  window.__game = game;
  // test hook: run n logic steps with the given actions held (and `hit` pressed on the first step)
  window.__sim = (n, held = [], hit = [], dt = 1 / 60) => { for (let i = 0; i < n; i++) { input.down = new Set(held); if (i === 0) for (const h of hit) input.pressed.add(h); game.update(dt); input.endFrame(); } const p = game.player; return { room: game.room.id, x: +p.x.toFixed(2), y: +p.y.toFixed(2), vx: +p.vx.toFixed(2), vy: +p.vy.toFixed(2), ground: p.ground, anim: p.anim, masks: game.save.masks, en: game.enemies.length }; };
  boot.remove();

  const start = (fresh) => {
    if (fresh) { save = freshSave(A.world.start); debugSave(save); game.save = save; writeSave(save); }
    game.titleMode = false; game.lastZone = null;
    const room = Q.get('room') || (fresh ? A.world.start : save.bench.room || save.room);
    const at = Q.get('at'); const entry = at ? { x: Number(at.split(',')[0]), y: Number(at.split(',')[1]) } : Q.has('gate') ? { gate: Q.get('gate') } : fresh ? {} : { bench: true };
    game.loadRoom(room, entry); game.fade = 1;
    game.card = { title: game.room.zone.name, sub: fresh ? 'Vesper Reach' : '', t: 0, dur: 3.6 }; game.lastZone = game.room.zone.id;
  };
  // ---- title screen: the start room as a living backdrop ----
  const hasSave = !!loadSave();
  const menu = { sel: 0, items: hasSave ? ['CONTINUE', 'NEW GAME'] : ['BEGIN'], t: 0 };
  game.titleDraw = (c, dt) => {
    menu.t += dt; const a = Math.min(1, menu.t * 0.8);
    c.fillStyle = 'rgba(3,3,6,' + (0.35 * a) + ')'; c.fillRect(0, 0, 960, 540);
    c.globalAlpha = a;
    text(c, 'VESPER', 480, 118, { align: 'center', sc: 8, col: '#f4ecdc', outline: '#07060a', sp: 2 });
    text(c, 'REACH', 480, 190, { align: 'center', sc: 8, col: '#f4ecdc', outline: '#07060a', sp: 2 });
    game.hud.ornament(c, 480, 262, 170, '#e8e2d2');
    text(c, 'A LANTERN IN THE DEEP', 480, 274, { align: 'center', col: '#c8c0b0', outline: '#07060a' });
    menu.items.forEach((it, i) => { const sel = i === menu.sel; text(c, (sel ? '>  ' : '') + it + (sel ? '  <' : ''), 480, 352 + i * 22, { align: 'center', sc: 2, col: sel ? '#ffffff' : '#9a9282', outline: '#07060a' }); });
    text(c, 'ARROWS / WASD  -  SPACE JUMP  -  J ATTACK  -  K DASH  -  UP INTERACT  -  ESC PAUSE', 480, 506, { align: 'center', col: '#8a8476', outline: '#07060a' });
    c.globalAlpha = 1;
  };
  game.onQuit = () => { game.titleMode = true; menu.t = 0; menu.items = ['CONTINUE', 'NEW GAME']; titleRoom(); };
  const titleRoom = () => { game.loadRoom(A.world.start, {}); game.player.x = 30; game.fade = 1; game.titleCam = 0; };
  if (Q.has('notitle')) { game.titleMode = false; start(Q.has('fresh')); }
  else { game.titleMode = true; titleRoom(); }

  // ---- loop ----
  let last = performance.now(); const fixedT = Q.has('t') ? Number(Q.get('t')) : null;
  const frame = (now) => {
    let dt = Math.max(0, Math.min(1 / 30, (now - last) / 1000)); last = Math.max(last, now);   // a frame stamped before the last one must never run time backwards
    if (fixedT != null && game.time < fixedT) dt = 1 / 60;
    input.poll();
    if (input.anyKey) unlockAudio();
    if (game.titleMode) {
      game.time += dt; R.time = game.time; game.titleCam += dt; game.fade = Math.max(0, game.fade - dt * 0.8);
      game.cam.x = 15 + (Math.sin(game.titleCam * 0.05) * 0.5 + 0.5) * (game.room.W - 30); game.cam.y = 10;
      game.fx.update(dt); const st = game.room.style; game.fx.ambientUpdate(dt, st.particle, st.glow ? [0.85, 1, 0.6] : [1, 1, 1], R.camX, R.camY, game.room);
      game.player.x = -50;
      if (input.hit('down')) { menu.sel = (menu.sel + 1) % menu.items.length; sfx('ui'); }
      if (input.hit('up')) { menu.sel = (menu.sel + menu.items.length - 1) % menu.items.length; sfx('ui'); }
      if (input.hit('confirm') || input.hit('jump') || input.hit('attack')) { unlockAudio(); sfx('uiOk'); const it = menu.items[menu.sel]; start(it !== 'CONTINUE'); }
    } else if (!window.__freeze) game.update(dt);
    game.render(dt);
    input.endFrame();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
})().catch((e) => { boot.textContent = 'ERROR: ' + e.message; console.error(e); });
