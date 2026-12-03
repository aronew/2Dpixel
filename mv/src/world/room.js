// Builds one room scene from the room kit's terrain: collision grid, dual-grid tile mesh from the biome
// kit's corner tiles, parallax kit layers, decoration along rock edges, lights, seals, levers,
// breakables, hazards with respawn markers, camera-lock boxes and content.
import { rng, hashStr, hex, mixc } from '../core/util.js';
import { BIOME_STYLE } from '../gfx/decorArt.js';

export const T = 32;            // px per tile
export const AIR = 0, ROCK = 1, SPIKE = 2, SEAL = 3, BRK = 4, LGATE = 5;

export class Room {
  constructor(game, rd) {
    this.g = game; this.rd = rd; this.id = rd.id; this.W = rd.w; this.H = rd.h;
    this.zone = game.world.zones.get(rd.zone); this.biome = this.zone.kit; this.meta = game.kit[this.biome];
    this.style = BIOME_STYLE[this.biome];
    this.R = rng(hashStr(rd.id));
    this.meshes = []; this.disposers = []; this.lights = []; this.sprites = [];
    this.parseGrid(); this.parseObjects();
  }
  idx(x, y) { return y * this.W + x; }
  cell(x, y) {
    if (x < 0) x = 0; else if (x >= this.W) x = this.W - 1;
    if (y < 0) y = 0; else if (y >= this.H) y = this.H - 1;
    return this.grid[y * this.W + x];
  }
  solid(x, y) { const c = this.cell(x, y); return c === ROCK || c === SEAL || c === BRK || c === LGATE; }
  rockArt(x, y) { if (x < 0) x = 0; else if (x >= this.W) x = this.W - 1; if (y < 0) y = 0; else if (y >= this.H) y = this.H - 1; const c = this.grid[y * this.W + x]; return (c === ROCK || c === SPIKE) && !this.island[y * this.W + x]; }

  parseGrid() {
    const { W, H } = this; const rows = this.rd.rows;
    this.grid = new Uint8Array(W * H); this.island = new Uint8Array(W * H);
    this.anchors = []; this.doors = []; this.leverCells = [];
    for (let y = 0; y < H; y++) {
      const row = rows[H - 1 - y];
      for (let x = 0; x < W; x++) {
        const ch = row[x]; let v = AIR;
        if (ch === '#') v = ROCK; else if (ch === 'x') v = SPIKE; else if (ch === 'S') v = SEAL; else if (ch === 'b') v = BRK; else if (ch === '|') v = LGATE;
        else if (ch === 'o') this.anchors.push({ x: x + 0.5, y: y + 0.5 }); else if (ch === 'D') this.doors.push({ x, y }); else if (ch === 'L') this.leverCells.push({ x, y });
        this.grid[y * W + x] = v;
      }
    }
    // no-slide wall faces: key "x,y,side" (side +1: face looks right, -1: looks left)
    this.noSlide = new Set();
    for (const [x, y0, y1, s] of this.rd.surf.ns || []) for (let y = y0; y <= y1; y++) this.noSlide.add(x + ',' + y + ',' + s);
    // groups of special cells
    this.groups = { [SEAL]: [], [BRK]: [], [LGATE]: [] };
    const seen = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = this.grid[y * W + x]; if (!(v === SEAL || v === BRK || v === LGATE) || seen[y * W + x]) continue;
      const cells = []; const st = [[x, y]]; seen[y * W + x] = 1;
      while (st.length) { const [a, b] = st.pop(); cells.push([a, b]); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = a + dx, ny = b + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && !seen[ny * W + nx] && this.grid[ny * W + nx] === v) { seen[ny * W + nx] = 1; st.push([nx, ny]); } } }
      const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
      this.groups[v].push({ type: v, cells, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
    }
    // floating islands: small rock pieces that do not touch the border get the kit's platform art
    const vis = new Uint8Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (vis[y * W + x] || this.grid[y * W + x] !== ROCK) continue;
      const cells = []; const st = [[x, y]]; vis[y * W + x] = 1; let border = false;
      while (st.length && cells.length < 200) { const [a, b] = st.pop(); cells.push([a, b]); if (a <= 0 || b <= 0 || a >= W - 1 || b >= H - 1) border = true; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = a + dx, ny = b + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && !vis[ny * W + nx] && this.grid[ny * W + nx] === ROCK) { vis[ny * W + nx] = 1; st.push([nx, ny]); } } }
      if (border || st.length) continue;
      const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]); const w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
      if (cells.length <= 90) (this.floaters ||= []).push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), cells });   // every free-floating rock piece
      if (w >= 3 && w <= 12 && h <= 4 && cells.length >= w * h * 0.7) {
        for (const [a, b] of cells) this.island[b * W + a] = 1;
        (this.islands ||= []).push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
      }
    }
  }

  parseObjects() {
    const rd = this.rd; const O = rd.obj;
    this.gates = rd.gates.map((g) => ({ ...g }));
    this.cams = O.filter((o) => o.k === 'cam').map((o) => ({ b: o.b, cam: o.cam, nd: !!o.nd }));
    this.rmarks = O.filter((o) => o.k === 'rmark');
    this.rtrigs = O.filter((o) => o.k === 'rtrig');
    this.hazardBoxes = O.filter((o) => o.k === 'hazard');
    this.noclamber = O.filter((o) => o.k === 'noclamber').map((o) => o.b);
    this.hooks = O.filter((o) => o.k === 'hook').map((o) => ({ x: o.x + 0.5, y: o.y + 0.5 }));
    for (const a of this.anchors) if (!this.hooks.some((h) => Math.abs(h.x - a.x) < 1 && Math.abs(h.y - a.y) < 1)) this.hooks.push(a);
    this.enemySpawns = O.filter((o) => o.k === 'enemy');
    this.bench = O.find((o) => o.k === 'bench') || null;
    this.npcs = O.filter((o) => o.k === 'npc');
    this.items = O.filter((o) => o.k === 'item');
    this.tokens = O.filter((o) => o.k === 'token');
    this.grants = O.filter((o) => o.k === 'grant');
    this.levers = O.filter((o) => o.k === 'lever');
    this.brks = O.filter((o) => o.k === 'brk');
    this.arena = O.find((o) => o.k === 'arena') || null;
    this.bossSpawn = O.find((o) => o.k === 'boss') || null;
    // link keys for seals / lever gates / breakables that sit on a gate's mouth
    const nearGate = (gr) => {
      let best = null, bd = 1e9;
      for (const g of this.gates) { if (g.x == null) continue; const d = Math.max(0, gr.x0 - g.x, g.x - gr.x1) + Math.max(0, gr.y0 - g.y, g.y - gr.y1); if (d < bd) { bd = d; best = g; } }
      return bd <= 16 ? best : null;
    };
    const lk = (a, b) => [a, b].sort().join('|');
    for (const gr of this.groups[SEAL]) {
      let g = null, bd = 1e9;
      for (const L of rd.locks || []) if (L.kind === 'seal' && L.at) { const d = Math.abs(L.at[0] - (gr.x0 + gr.x1) / 2) + Math.abs(L.at[1] - (gr.y0 + gr.y1) / 2); if (d < bd) { bd = d; g = this.gates.find((q) => q.id === L.gate); } }
      if (!g) g = nearGate(gr);
      gr.gate = g; gr.need = g && g.lock ? g.lock.slice() : [];
    }
    for (const gr of this.groups[LGATE]) { const g = this.gates.find((q) => q.object && q.object.kind === 'lever' && Math.abs(q.x - (gr.x0 + gr.x1) / 2) + Math.abs(q.y - gr.y0) < 20) || nearGate(gr); gr.gate = g; gr.key = g ? 'lever:' + lk(this.id, g.to) : 'lever:' + this.id + ':' + gr.x0 + ',' + gr.y0; }
    for (const gr of this.groups[BRK]) {
      const g = this.gates.find((q) => q.object && q.object.kind === 'breakable' && Math.abs(q.x - (gr.x0 + gr.x1) / 2) + Math.abs(q.y - (gr.y0 + gr.y1) / 2) < 10);
      gr.key = g ? 'brk:' + lk(this.id, g.to) : 'brk:' + this.id + ':' + gr.x0 + ',' + gr.y0;
      let hits = g ? g.object.hits : 1, bd = 1e9; for (const b of this.brks) { const d = Math.abs(b.x - gr.x0) + Math.abs(b.y - gr.y0); if (d < bd && d < 8) { bd = d; hits = b.hits; } }
      gr.hits = hits; gr.hp = hits;
    }
    for (const L of this.levers) { const g = this.gates.find((q) => q.id === L.opens); L.key = g ? 'lever:' + lk(this.id, g.to) : 'lever:' + this.id; }
  }
  // apply save flags: open seals whose abilities/tokens are owned, remove pulled lever gates and broken walls
  applyFlags(save) {
    const have = (a) => (a.startsWith('token:') ? save.tokens[a] : save.abilities[a]);
    for (const gr of this.groups[SEAL]) gr.open = gr.need.length > 0 && gr.need.every(have);
    for (const gr of this.groups[LGATE]) gr.open = !!save.flags[gr.key];
    for (const gr of this.groups[BRK]) gr.open = !!save.flags[gr.key];
    for (const t of [SEAL, LGATE, BRK]) for (const gr of this.groups[t]) for (const [x, y] of gr.cells) this.grid[y * this.W + x] = gr.open ? AIR : t;
  }
  openGroup(gr) { gr.open = true; for (const [x, y] of gr.cells) { this.grid[y * this.W + x] = AIR; if (this.terrCells) this.terrCells[y * this.W + x] = 0; } if (this.terrRefresh) this.terrRefresh(); }

  // ---------- art ----------
  build(R) {
    const { W, H } = this; const meta = this.meta; const kitTiles = this.g.assets.kit[this.biome];
    // procedural terrain from the collision grid (rock, spikes and floating islands)
    const cells = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) { const c = this.grid[i]; cells[i] = c === ROCK || c === SPIKE || c === BRK ? 255 : 0; }
    const st = this.style; const rk = meta.rockPx ? meta.rockPx.slice(0, 3) : hex(meta.rock);
    const tm = R.terrainMesh(cells, W, H, { T, z: 0, seed: (hashStr(this.id) % 997) * 0.013, rock: rk, rim: mixc(hex(meta.rim), hex(st.leafL), 0.25), moss: hex(st.leaf), mossL: hex(st.leafL), deep: mixc(rk, [0, 0, 0], 0.45), drip: st.drip ?? 0.42, blades: st.blades ?? 0.3, glow: hex(st.glow), gemAmt: st.gems ?? 0.05, kerb: { 'violet-catacombs': 1, 'fungal-grotto': 2, 'drowned-cistern': 3, 'frozen-archive': 4, 'amber-foundry': 5 }[this.biome] ?? 0 });
    R.sceneA.add(tm.a); R.sceneE.add(tm.e); this.meshes.push(tm.a, tm.e); this.disposers.push(tm.dispose); this.terrCells = cells; this.terrTex = tm.tex; this.terrRefresh = tm.refresh;
    this.buildLayers(R); this.buildDecor(R); this.buildLights();
  }
  buildLayers(R) {
    const kit = this.g.assets.kit[this.biome]; const meta = this.meta; const sky = meta.sky.map(hex).map((c) => c.map((v) => v / 255));
    const Hp = this.H * T, Wp = this.W * T; const R0 = this.R;
    this.layers = [];
    const mk = (tex, f, order, hazeAmt, scale = 1) => {
      const cool = (this.style.cool ? hex(this.style.cool) : [120, 140, 170]).map((v) => v / 255);
      const L = R.layer(tex, { order, haze: sky[1], hazeAmt: order === 1 ? 0.68 : order === 2 ? 0.36 : hazeAmt, scale, occlude: order >= 3, litK: [0, 0.08, 0.16, 0.3][order], rimAmt: [0, 0.16, 0.22, 0.28][order], cool, coolAmt: [0, 0.8, 0.42, 0][order], warm: [0, 0, 0, 1][order], dim: [1, 1.0, 0.74, 0.46][order], texAmt: [0, 0.04, 0.1, 0.16][order], shade: [0, 0, 0.75, 1][order] });
      L.f = f; L.ox = Math.floor(R0() * 941); this.layers.push(L); this.disposers.push(L.dispose);
    };
    mk(kit.base, 0.02, 0, 0, 0.25 * 4 / 4 * 4);    // base gradient (stored at 1/4 size, drawn x4)
    this.layers[0].u.scale.value = 4;
    mk(kit.far, meta.layers.far ?? 0.15, 1, 0.25, 2);
    mk(kit.mid, meta.layers.mid ?? 0.35, 2, 0.12, 2);
    if (kit.detail) {   // procedural silhouettes between the kit's mid and near layers
      const cool = (this.style.cool ? hex(this.style.cool) : [120, 140, 170]).map((v) => v / 255);
      const front = this.style.feature === 'crystal';   // the ossuary nave stands in front of the cave's near blobs, so the backdrop reads as architecture
      const L = R.layer(kit.detail, { order: front ? 3.5 : 2.5, haze: sky[1], hazeAmt: 0.1, scale: 1, occlude: false, litK: 0.22, rimAmt: 0.35, cool, coolAmt: 0.12, dim: 0.9, texAmt: 0.1, warm: 0.45, masonry: ['ruin', 'crystal', 'pipe', 'icicle'].includes(this.style.feature) ? 1 : 0 });
      L.f = front ? 0.72 : 0.5; L.ox = Math.floor(R0() * 1500); this.layers.push(L); this.disposers.push(L.dispose);
    }
    mk(kit.near, meta.layers.near ?? 0.65, 3, 0.0, 2);   // the kit's backdrops were painted for a figure half the hero's size: drawn doubled
    this.Hp = Hp; this.Wp = Wp;
    this.buildLandmarks(R);
  }
  // one set piece per ~45 tiles of room: a ruined stained-glass window in the tallest open air, behind the near
  // silhouettes, drifting with a little parallax, its shaft of coloured light the warm accent of the screen
  buildLandmarks(R) {
    this.landmarks = []; const win = this.g.assets.kit[this.biome].window; if (!win) return;
    const { W, H } = this; const R0 = this.R; const tall = Math.ceil(310 / T);
    const air = (x, y) => !this.solid(x, y);
    let idh = 0; for (const ch of String(this.id)) idh = (idh * 31 + ch.charCodeAt(0)) >>> 0; idh &= 1;
    for (let seg = 0; seg * 45 < W; seg++) {
      let best = null, bs = 0.66;
      for (let x = seg * 45 + 6; x < Math.min(W - 6, seg * 45 + 45); x += 2) for (let y = 2; y + tall < H; y++) {
        let a = 0, n = 0; for (let yy = y; yy < y + tall; yy++) for (let xx = x - 2; xx <= x + 2; xx++) { n++; if (air(xx, yy)) a++; }
        const sc = a / n - Math.abs(y + tall / 2 - H * 0.55) * 0.004; if (sc > bs) { bs = sc; best = [x, y]; }
      }
      if (!best || R0() < 0.15) continue;
      const x0 = best[0] * T + 16, y0 = (best[1] + tall) * T + 8;   // world px of the landmark's top centre (y up)
      const stat = this.g.assets.kit[this.biome].statue; const useStatue = stat && (seg + idh) % 2 === 1;   // windows and weeping statues alternate along a room
      if (useStatue) {
        const a = R.sprite(stat.sheet, { bg: true, z: 1, lit: 0.26 }); const g = R.sprite(stat.glow, { bg: true, glow: true, z: 1, glowMul: 0.8 });
        const ord = this.style.feature === 'crystal' ? 3.55 : 3.05; for (const q of [a, g]) { q.m.renderOrder = ord; if (q.occ) q.occ.renderOrder = ord; } g.m.material.transparent = false;
        this.sprites.push(a, g); this.landmarks.push({ a, g, x0, y0: y0 + 30, kind: 'statue' });
        this.lights.push({ x: x0 + 6, y: y0 - 110, r: 190, c: stat.tear, i: 0.4, air: 0.18, flick: 0 });
        this.lights.push({ x: x0 + 6, y: best[1] * T + 10, r: 150, c: stat.tear, i: 0.45, flick: 0 });   // the tears pool light on the floor at its feet
        continue;
      }
      const a = R.sprite(win.sheet, { bg: true, z: 1, lit: 0.22 }); const g = R.sprite(win.glow, { bg: true, glow: true, z: 1, glowMul: 0.7 });
      const ord = this.style.feature === 'crystal' ? 3.55 : 3.05; for (const q of [a, g]) { q.m.renderOrder = ord; if (q.occ) q.occ.renderOrder = ord; } g.m.material.transparent = false;   // a midground set piece: in front of the backdrop silhouettes, behind the terrain
      this.sprites.push(a, g); this.landmarks.push({ a, g, x0, y0, kind: 'window' });
      this.lights.push({ x: x0 + 40, y: y0 - win.glassBot - 120, r: 300, c: win.glass, i: 0.7, air: 0.32, flick: 0 });
      this.lights.push({ x: x0 + 90, y: best[1] * T + 10, r: 170, c: [0.5, 0.6, 1.0], i: 0.55, flick: 0 }, { x: x0 + 20, y: best[1] * T + 10, r: 160, c: [1.0, 0.55, 0.4], i: 0.5, flick: 0 });   // cobalt and crimson pools on the floor below the glass
    }
  }
  updateLayers(cx, cy) {   // cx, cy: camera bottom-left in world px
    for (const L of this.layers) {
      const img = L.u.lsize.value; const sc = L.u.scale.value; const Lh = img.y * sc;
      const range = Math.max(1, this.Hp - 540); const fy = Math.min(L.f, Math.max(0, (Lh - 540) / range));
      L.u.off.value.set(cx * L.f + L.ox, Math.max(0, cy) * fy);
    }
    const ccx = cx + 480, ccy = cy + 270;
    for (const L of this.landmarks || []) { const x = Math.round(L.x0 + (ccx - L.x0) * 0.3), y = Math.round(L.y0 + (ccy - L.y0) * 0.15); L.a.place(x, y, false); L.g.place(x, y, false); }
  }
  buildDecor(R) {
    const D = this.g.assets.decor[this.biome]; const { W, H } = this; const R0 = this.R;
    const byKind = {}; for (const it of D.items) (byKind[it.kind] ||= []).push(it);
    const back = [], front = [], glow = [], fg = [];
    const q = (arr, it, x, y, flip = false) => { let u0 = it.x / D.W, u1 = (it.x + it.r.w) / D.W; const v0 = 1 - (it.y + it.r.h) / D.H, v1 = 1 - it.y / D.H; if (flip) [u0, u1] = [u1, u0]; arr.push(Math.round(x), Math.round(y), it.r.w, it.r.h, u0, v0, u1, v1); };
    const pick = (k) => byKind[k][Math.floor(R0() * byKind[k].length)];
    const isAir = (x, y) => !this.solid(x, y) && this.cell(x, y) !== SPIKE;
    const gateNear = (x, y) => this.gates.some((g) => g.x != null && Math.abs(g.x - x) < 3 && Math.abs(g.y - y) < 4);
    const dens = Math.min(1.6, (this.rd.look?.decorPer100Tiles || 25) / 25);
    for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) {
      if (!isAir(x, y)) continue;
      const floor = this.cell(x, y - 1) === ROCK && !this.island[(y - 1) * W + x];
      const ceil = this.cell(x, y + 1) === ROCK && !this.island[(y + 1) * W + x];
      if (floor) {
        if (R0() < 0.75 * dens) { const it = pick('tuft'); q(R0() < 0.3 ? front : back, it, x * T + R0() * (T - it.r.w), y * T - 3, R0() < 0.5); }
        if (R0() < 0.3 * dens) { const it = pick('tuft'); q(back, it, x * T + R0() * (T - it.r.w), y * T - 3, R0() < 0.5); }
        if (R0() < 0.08 * dens) { const it = pick('stone'); q(back, it, x * T + R0() * 20, y * T - 2); }
        let room = 0; for (let k = 0; k < 4; k++) if (isAir(x, y + k)) room++;
        if (room >= 3 && !gateNear(x, y) && R0() < 0.1 * dens) { const it = pick('feature'); q(back, it, x * T + 16 - it.r.w / 2, y * T - 2, R0() < 0.5); if (it.e) q(glow, it, x * T + 16 - it.r.w / 2, y * T - 2); if (it.e && R0() < 2) this.lights.push({ x: x * T + 16, y: y * T + Math.min(14, it.r.h * 0.5), r: 110 + it.r.h * 2, c: hex(this.style.glow).map((v, i) => v / 255 * 0.2 + (this.style.flame ? this.style.flame.light : [1, 0.62, 0.26])[i] * 0.8), i: 1.3, air: 0.32, flick: R0() * 6 }); }   // candles and lit features pool warm light on the floor and wall
        if (R0() < 0.025) { const sm = byKind.fgUp.filter((q2) => q2.r.h < 100); const it = sm[Math.floor(R0() * sm.length)]; fg.push({ it, x: x * T + 16 - it.r.w / 2, y: y * T - it.r.h * 0.35 }); }
        if ([2, 3, 4, 5].every((k) => this.solid(x, y - k) && this.solid(x - 2, y - k) && this.solid(x + 2, y - k)) && R0() < 0.3 && !fg.some((f) => f.edge && Math.abs(f.cx - x) < 6)) { const tall = byKind.fgUp.filter((q2) => q2.r.h >= 64 && q2.r.h < 130); if (tall.length) { const it = tall[Math.floor(R0() * tall.length)]; fg.push({ it, edge: true, cx: x, x: x * T + 16 - it.r.w / 2, y: y * T - 2.7 * T }); } }   // grass and fern silhouettes rising over the bottom edge of the frame
        if (false && byKind.fgMound && [2, 3, 4, 5].every((k) => this.solid(x, y - k) && this.solid(x - 3, y - k) && this.solid(x + 3, y - k)) && R0() < 0.06 && !fg.some((f) => f.mound && Math.abs(f.cx - x) < 15)) { const it = byKind.fgMound[Math.floor(R0() * byKind.fgMound.length)]; fg.push({ it, mound: true, cx: x, x: x * T + 16 - it.r.w / 2, y: y * T - 4.6 * T }); }
      }
      if (ceil) {
        if (R0() < 0.35 * dens) { const it = pick('hang'); q(R0() < 0.25 ? front : back, it, x * T + R0() * (T - it.r.w), (y + 1) * T + 3 - it.r.h); if (it.e) q(glow, it, x * T, (y + 1) * T + 3 - it.r.h); }
        if (R0() < 0.045) { const sm = byKind.fgDown.filter((q2) => q2.r.h < 120); const it = sm[Math.floor(R0() * sm.length)]; fg.push({ it, x: x * T + 16 - it.r.w / 2, y: (y + 1) * T - it.r.h * 0.65 }); }
      }
    }
    // hanging kit props (chandeliers, lanterns) in tall open spaces, each a light source
    const kitProps = this.meta.props.filter((p) => p.kind === 'hang');
    const standProps = this.meta.props.filter((p) => p.kind === 'stand' && p.h < 90 && p.w < 120);
    this.props = [];
    for (let y = 6; y < H - 1; y++) for (let x = 2; x < W - 2; x++) {
      if (!(this.cell(x, y + 1) === ROCK && isAir(x, y))) continue;
      let drop = 0; while (drop < 12 && isAir(x, y - drop)) drop++;
      if (drop >= 8 && kitProps.length && R0() < 0.035) {
        const p = kitProps[Math.floor(R0() * kitProps.length)]; const img = this.g.assets.kit[this.biome].props[p.i];
        this.props.push({ img, x: x * T + 16, y: (y + 1) * T + 4, hang: true, p });
        this.lights.push({ x: x * T + 16, y: (y + 1) * T + 4 - p.h * 0.75, r: 220 + p.w, c: this.style.light.map((v, i) => v * 0.12 + [1, 0.6, 0.2][i] * 0.88), i: 1.35, air: 0.62, flick: R0() * 6 });   // candle-lit: a warm pool against the biome's cool haze
      }
    }
    for (let y = 1; y < H - 3; y++) for (let x = 2; x < W - 2; x++) {
      if (!(this.cell(x, y - 1) === ROCK && this.cell(x + 1, y - 1) === ROCK && this.cell(x - 1, y - 1) === ROCK && isAir(x, y) && isAir(x, y + 1) && isAir(x, y + 2))) continue;
      if (standProps.length && !gateNear(x, y) && R0() < 0.012) { const p = standProps[Math.floor(R0() * standProps.length)]; const img = this.g.assets.kit[this.biome].props[p.i]; this.props.push({ img, x: x * T + 16, y: y * T, hang: false, p }); }
    }
    const addMesh = (arr, z, scene, tex, mode) => {
      if (!arr.length) return null;
      const tm = R.tileMesh(tex, new Float32Array(arr), z);
      if (mode === 'glow') { tm.e.material.uniforms.mode.value = 0; tm.e.material.blending = 2; tm.e.material.transparent = true; tm.e.material.depthWrite = false; R.sceneE.add(tm.e); this.meshes.push(tm.e); }
      else { R.sceneA.add(tm.a); R.sceneE.add(tm.e); this.meshes.push(tm.a, tm.e); }
      this.disposers.push(() => { tm.geo.dispose(); tm.a.material.dispose(); tm.e.material.dispose(); });
      return tm;
    };
    const art = (x, y) => this.rockArt(x, y) && !this.island[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
    // railings at ledge edges
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      if (!(isAir(x, y) && art(x, y - 1) && isAir(x, y + 1))) continue;
      for (const d of [1, -1]) {
        if (!(isAir(x + d, y) && isAir(x + d, y - 1))) continue; if (gateNear(x, y) || R0() > 0.4) continue;
        const it = pick('railing'); const cells = Math.ceil(it.r.w / T); let ok = true; for (let k = 0; k <= cells; k++) if (!(art(x - d * k, y - 1) && art(x - d * k, y - 2) && art(x - d * k, y - 3) && art(x - d * k, y - 4))) ok = false;   // only on ledges of thick ground, never on thin floating chunks
        for (let k = 0; k < cells; k++) if (!(isAir(x - d * k, y) && isAir(x - d * k, y + 1))) ok = false;
        if (!ok) continue; const px = d > 0 ? (x + 1) * T - it.r.w - 9 : x * T + 9; q(back, it, px, y * T - 1);
      }
    }
    // framing silhouettes and candle clusters, spaced apart (a few deliberate groups, not scatter)
    const pickedF = [], pickedC = []; const far = (L, x, y, dmin) => L.every(([a, b]) => Math.hypot(a - x, b - y) > dmin);
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      if (!isAir(x, y)) continue;
      const floor = this.cell(x, y - 1) === ROCK && this.cell(x - 1, y - 1) === ROCK && this.cell(x + 1, y - 1) === ROCK;
      const ceil = this.cell(x, y + 1) === ROCK && this.cell(x - 1, y + 1) === ROCK && this.cell(x + 1, y + 1) === ROCK;
      const h = (x * 73 + y * 151) % 97 / 97;
      if (false && floor && h < 0.07 && far(pickedF, x, y, 22)) { const it = byKind.fgUp.filter((q2) => q2.r.h > 150)[Math.floor(R0() * 3)]; if (it) { fg.push({ it, x: x * T + 16 - it.r.w / 2, y: y * T - 90 }); pickedF.push([x, y]); } }
      else if (ceil && h > 0.86 && far(pickedF, x, y, 15)) { const big = byKind.fgDown.filter((q2) => q2.r.h > 140); const it = big[Math.floor(R0() * big.length)]; if (it) { const px = x * T + 16 - it.r.w / 2, py = (y + 1) * T - it.r.h + 16;
        if (it.e) { q(back, it, px, py); q(glow, it, px, py); this.lights.push({ x: x * T + 16, y: py + 15, r: 230, c: this.style.flame ? this.style.flame.light : [1.0, 0.66, 0.34], i: 1.3, flick: (x * 7.3) % 6, core: 1.2, air: 0.22 }); }   // a lit cage: a lantern swinging in the dark, a second light in the frame
        else q(front, it, px, py); pickedF.push([x, y]); } }
      if (floor && byKind.candles && !gateNear(x, y) && isAir(x, y + 1) && isAir(x, y + 2) && h > 0.35 && h < 0.43 && far(pickedC, x, y, 13)) {
        const it = byKind.candles[Math.floor(R0() * byKind.candles.length)]; const px = x * T + 16 - it.r.w / 2; q(back, it, px, y * T - 1); q(glow, it, px, y * T - 1); pickedC.push([x, y]);
        this.lights.push({ x: x * T + 16, y: y * T + 28, r: 190, c: [1.0, 0.64, 0.32], i: 1.25, flick: R0() * 6, core: 1.7 });
      }
    }
    // lantern posts flanking side gates: walk down from the gate mouth to its floor, step inward
    for (const gt of this.gates) {
      if (gt.x == null || (gt.dir !== 'left' && gt.dir !== 'right')) continue;
      const inward = gt.dir === 'left' ? 1 : -1; const lx = Math.round(gt.x + inward * 4); let ly = Math.round(gt.y);
      for (let k = 0; k < 8 && ly > 1 && isAir(lx, ly - 1); k++) ly--;
      if (!(isAir(lx, ly) && isAir(lx, ly + 1) && this.solid(lx, ly - 1))) continue;
      const it = byKind.lamp[(hashStr(this.id + gt.id) >>> 0) % byKind.lamp.length]; const px = inward > 0 ? lx * T + 16 - 12 : lx * T + 16 - (it.r.w - 12);
      q(back, it, px, ly * T - 1, inward < 0); q(glow, it, px, ly * T - 1, inward < 0);
      this.lights.push({ x: lx * T + 16 + inward * 22, y: ly * T + it.r.h - 40, r: 290, c: this.style.flame ? this.style.flame.light : [1.0, 0.58, 0.26], i: 2.0, flick: R0() * 6, core: 1.8, air: 0.2 });
      this.lights.push({ x: lx * T + 16 + inward * 22, y: ly * T + 6, r: 150, c: this.style.flame ? this.style.flame.light : [1.0, 0.62, 0.3], i: 0.9, flick: R0() * 6 });   // a pool on the floor at its foot
    }
    // chandeliers on chains in tall open spaces, each a light
    for (let y = 8; y < H - 1; y++) for (let x = 3; x < W - 3; x++) {
      if (!(art(x, y + 1) && isAir(x, y) && isAir(x - 1, y) && isAir(x + 1, y))) continue;
      let drop = 0; while (drop < 14 && isAir(x, y - drop) && isAir(x - 1, y - drop) && isAir(x + 1, y - drop)) drop++;
      if (drop < 8 || R0() > 0.05) continue;
      const L = 1 + Math.floor(R0() * Math.min(5, drop - 6)); const cx = x * T + 16; const chain = pick('chain');
      for (let k = 0; k < L * 4; k++) q(back, chain, cx - 1, (y + 1) * T - (k + 1) * 8);
      const it = pick('chand'); const top = (y + 1) * T - L * 32; q(back, it, cx - Math.floor(it.r.w / 2), top - it.r.h); if (it.e) q(glow, it, cx - Math.floor(it.r.w / 2), top - it.r.h);
      this.lights.push({ x: cx, y: top - it.r.h * 0.5, r: 240 + it.r.w * 2, c: [1.0, 0.7, 0.38], i: 1.6, flick: R0() * 6, core: 1.5, air: 0.26 });
    }
    // floating islands hang from the ceiling on pairs of heavy chains, so nothing floats without a reason
    const floatCell = new Set(); for (const is of this.floaters || []) for (const [a, b] of is.cells) floatCell.add(a + ',' + b);
    for (const is of this.floaters || []) {
      const chain = pick('chain'); const xs = is.x1 - is.x0 >= 3 ? [is.x0 + 0.6, is.x1 + 0.4] : [(is.x0 + is.x1) / 2 + 0.5];
      for (const fx of xs) {
        const cx = Math.floor(fx); let top = -1; for (const [a, b] of is.cells) if (a === cx && b > top) top = b; if (top < 0) continue;
        let h = 0; while (top + 1 + h < this.H && isAir(cx, top + 1 + h)) h++; const toTop = top + 1 + h >= this.H;   // open to the sky: the chain runs up out of the room
        if (h < 2 || (!toTop && (!this.solid(cx, top + 1 + h) || floatCell.has(cx + ',' + (top + 1 + h))))) continue;   // up to the ceiling or out of the room, never chaining rock to rock
        const px = Math.round(fx * T); const y0p = (top + 1) * T - 6, y1p = (top + 1 + h) * T + 4;
        for (let yy = y0p; yy + 8 <= y1p; yy += 8) { q(back, chain, px - 2, yy); q(back, chain, px, yy + 4); }
      }
    }
    for (const pr of this.props) {
      const sh = this.g.assets.propSheet(this.biome, pr.p.i);
      const s = R.sprite(sh, { z: -40 }); s.place(pr.x, pr.y, false); this.sprites.push(s);
    }
    addMesh(back, -20, null, D.tex, 'a');
    addMesh(front, 300, null, D.tex, 'a');
    addMesh(glow, 0, null, D.gtex, 'glow');
    // foreground silhouettes with parallax 1.15 (positions pre-scaled; the mesh offset follows the camera)
    this.fgF = 1.2; const fq = [];
    for (const f of fg) q(fq, f.it, f.x * this.fgF, f.y * this.fgF);
    this.fgMesh = addMesh(fq, 500, null, D.tex, 'a');
  }
  updateFg(ccx, ccy) { if (!this.fgMesh) return; const k = 1 - this.fgF; this.fgMesh.a.position.set(ccx * k, ccy * k, 0); this.fgMesh.e.position.copy(this.fgMesh.a.position); }
  buildPlatforms(R) {
    if (!this.islands) return;
    const plats = this.meta.plats;
    for (const is of this.islands) {
      const wpx = (is.x1 - is.x0 + 1) * T; let best = 0, bd = 1e9;
      plats.forEach((p, i) => { const vw = p.right - p.left; const d = Math.abs(vw - wpx) + (i === 2 ? 40 : 0); if (d < bd) { bd = d; best = i; } });
      const p = plats[best]; const sh = this.g.assets.platSheet(this.biome, best);
      const s = R.sprite(sh, { z: 2 });
      const cx = ((is.x0 + is.x1 + 1) / 2) * T; const topY = (is.y1 + 1) * T;
      s.place(cx, topY, false); this.sprites.push(s);
    }
  }
  buildLights() {
    const st = this.style;
    if (this.bench) this.lights.push({ x: this.bench.x * T + 16, y: this.bench.y * T + 40, r: 220, c: [1.0, 0.82, 0.55], i: 0.9, flick: 1 });
    for (const g of this.grants) this.lights.push({ x: g.x * T + 16, y: g.y * T + 48, r: 260, c: hex(st.glow).map((v) => v / 255), i: 1.1, flick: 2 });
    for (const g of this.tokens) this.lights.push({ x: g.x * T + 16, y: g.y * T + 40, r: 200, c: [0.95, 0.85, 0.6], i: 0.9, flick: 3 });
  }
  dispose(R) {
    for (const m of this.meshes) m.parent && m.parent.remove(m);
    for (const d of this.disposers) d();
    for (const s of this.sprites) s.dispose();
  }
}
