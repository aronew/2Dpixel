// Hero controller. Units are tiles and seconds, y up, position = feet centre.
// Constants are the room kit's decoded movement (data/movement.json): gravity 60, run 8.25,
// jump vy 18.6 held 8 x 0.02 s (release halves vy), double jump 1.1 x jump held 4 steps,
// dash 28 tiles/s for 0.1 s with a 0.425 s cooldown, max fall 30, invulnerable 1 s after a hit.
// That gives the kit's envelope: jump 5.86, jump + double 10.98, running jump 7.5, + dash 10.3 tiles.
// Grapple range is 13 tiles (the kit's movement-search value).
import { clamp, approach, sign } from '../core/util.js';
import { AIR, ROCK, SPIKE } from '../world/room.js';

export const LEDGE = { DROP: 54 / 32, STAND: 17 / 32, UP: 0.25, DOWN: 0.8, LOCK: 0.3 };   // from the ledge frames: the feet hang 54 px under the corner and stand 17 px past it; the catch window around the hands (tiles)
export const MV = {
  G: 60, RUN: 8.25, JUMP: 18.6, JUMP_HOLD: 0.16, JUMP_MIN: 0.04, DJ: 18.6 * 1.1, DJ_HOLD: 0.08,
  DASH: 28, DASH_T: 0.1, DASH_CD: 0.425, WJ_KICK: 12, WJ_LOCK: 0.1, SLIDE_MAX: 7, SLIDE_ACC: 24, MAX_FALL: 30,
  GRAPPLE_R: 13, GRAPPLE_V: 46, COYOTE: 0.1, BUFFER: 0.13, AIR_ACC: 90, GND_ACC: 110, INVUL: 1.0,
  W: 0.55, H: 1.9,
};

export class Player {
  constructor(game) {
    this.g = game; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.face = 1;
    this.ground = false; this.wall = 0; this.coyote = 0; this.buffer = 0; this.hold = 0; this.djHold = 0;
    this.canDJ = true; this.canAirDash = true; this.dashT = 0; this.dashCD = 0; this.dashDir = 1; this.wjLock = 0; this.wjDir = 0;
    this.grap = null; this.state = 'idle'; this.anim = 'idle'; this.animT = 0; this.landT = 0; this.atk = null; this.atkCD = 0;
    this.invul = 0; this.hurtT = 0; this.focusT = 0; this.castT = 0; this.bowT = 0; this.bowCD = 0; this.frozen = 0; this.sitting = false; this.ledge = null; this.ledgeLock = 0;
    this.lastSafe = null; this.airT = 0; this.fallPeak = 0; this.stepT = 0; this.trail = [];
  }
  get has() { return this.g.save.abilities; }
  box(x = this.x, y = this.y) { return [x - MV.W / 2, y, x + MV.W / 2, y + MV.H]; }
  hitsSolid(x0, y0, x1, y1) {
    const r = this.g.room;
    for (let ty = Math.floor(y0); ty <= Math.floor(y1 - 1e-6); ty++) for (let tx = Math.floor(x0); tx <= Math.floor(x1 - 1e-6); tx++) if (r.solid(tx, ty)) return true;
    return false;
  }
  overlapsCell(type) {
    const r = this.g.room; const [x0, y0, x1, y1] = this.box();
    for (let ty = Math.floor(y0 + 0.15); ty <= Math.floor(y1 - 0.15); ty++) for (let tx = Math.floor(x0 + 0.1); tx <= Math.floor(x1 - 0.1); tx++) if (r.cell(tx, ty) === type) return true;
    return false;
  }
  moveX(dx) {
    const steps = Math.ceil(Math.abs(dx) / 0.25) || 1; const s = dx / steps;
    for (let i = 0; i < steps; i++) {
      const nx = this.x + s; const [x0, y0, x1, y1] = this.box(nx);
      if (this.hitsSolid(x0, y0 + 0.01, x1, y1)) {
        // small step-up (one quarter tile) keeps running smooth over kit tile bumps
        if (this.ground && !this.hitsSolid(x0, y0 + 0.3, x1, y1 + 0.3) && false) { this.y += 0.3; this.x = nx; continue; }
        this.x = s > 0 ? Math.floor(x1) - MV.W / 2 - 1e-4 : Math.ceil(x0) + MV.W / 2 + 1e-4; this.vx = 0; return sign(s);
      }
      this.x = nx;
    }
    return 0;
  }
  moveY(dy) {
    const steps = Math.ceil(Math.abs(dy) / 0.25) || 1; const s = dy / steps;
    for (let i = 0; i < steps; i++) {
      const ny = this.y + s; const [x0, y0, x1, y1] = this.box(this.x, ny);
      if (this.hitsSolid(x0 + 0.01, y0, x1 - 0.01, y1)) {
        if (s < 0) { this.y = Math.floor(ny) + 1; } else { this.y = Math.ceil(y1) - 1 - MV.H - 1e-4; }
        const v = this.vy; this.vy = 0; return s < 0 ? -1 : (this.hold = 0, this.djHold = 0, v > 0 ? 1 : 1);
      }
      this.y = ny;
    }
    return 0;
  }
  wallAt(dir) {   // touching a wall on side dir? returns 'slide' | 'noslide' | null
    const r = this.g.room; const xf = dir > 0 ? this.x + MV.W / 2 + 0.06 : this.x - MV.W / 2 - 0.06; const tx = Math.floor(xf);
    let solid = 0, ok = 0;
    for (let ty = Math.floor(this.y + 0.4); ty <= Math.floor(this.y + MV.H - 0.3); ty++) if (r.solid(tx, ty)) { solid++; if (!r.noSlide.has(tx + ',' + ty + ',' + (-dir))) ok++; }
    if (!solid) return null; return ok >= Math.max(1, solid - 0) && ok > 0 ? 'slide' : 'noslide';
  }
  inNoClamber() { const r = this.g.room; for (const b of r.noclamber) if (this.x >= b[0] - 0.5 && this.x <= b[2] + 1.5 && this.y >= b[1] - 1 && this.y <= b[3] + 1) return true; return false; }

  update(dt, inp) {
    const g = this.g; const has = this.has;
    this.animT += dt; this.dashCD -= dt; this.atkCD -= dt; this.invul -= dt; this.hurtT -= dt; this.bowCD -= dt; this.landT -= dt;
    if (this.frozen > 0) { this.frozen -= dt; return; }
    if (this.sitting) { if (inp.hit('jump') || inp.hit('left') || inp.hit('right') || inp.hit('down') || inp.hit('attack')) { this.sitting = false; g.onStand(); } else { this.setAnim('sit'); return; } }
    const L = inp.held('left'), Rr = inp.held('right'), U = inp.held('up'), D = inp.held('down');
    let ix = (Rr ? 1 : 0) - (L ? 1 : 0);
    if (this.hurtT > 0.25) ix = 0;
    this.ledgeLock -= dt; if (this.ledge) return this.updateLedge(dt, inp, ix, U, D);
    // ---- grapple pull ----
    if (this.grap) return this.updateGrapple(dt, inp);
    // ---- timers ----
    if (inp.hit('jump')) this.buffer = MV.BUFFER; else this.buffer -= dt;
    if (this.ground) { this.coyote = MV.COYOTE; this.canDJ = true; this.canAirDash = true; } else this.coyote -= dt;
    // ---- focus (heal) ----
    if (inp.held('focus') && this.ground && g.save.silk >= 33 && g.save.masks < g.save.maxMasks && !this.atk) {
      this.focusT += dt; this.vx = approach(this.vx, 0, 60 * dt); this.setAnim('focus');
      g.fx.focusSwirl(this, this.focusT);
      if (this.focusT >= 0.85) { this.focusT = 0; g.save.silk -= 33; g.save.masks++; g.onHeal(); }
      this.integrate(dt, 0); return;
    } else this.focusT = 0;
    // ---- dash ----
    if (inp.hit('dash') && has.dash && this.dashCD <= 0 && (this.ground || this.canAirDash || this.wall) && !this.atk) {
      let dir = ix || this.face; if (this.wall && !this.ground) dir = -this.wall;
      this.dashT = MV.DASH_T; this.dashCD = MV.DASH_CD; this.dashDir = dir; this.face = dir; if (!this.ground) this.canAirDash = false;
      this.vy = 0; this.hold = 0; this.djHold = 0; this.wall = 0; g.onDash(this);
    }
    if (this.dashT > 0) {
      this.dashT -= dt; this.vx = this.dashDir * MV.DASH; this.vy = 0;
      if (this.moveX(this.vx * dt)) this.dashT = 0;
      this.trail.push({ x: this.x, y: this.y, f: this.face, t: 0.18 });
      this.setAnim('dash'); this.postMove(dt); if (this.dashT <= 0) this.vx = this.dashDir * MV.RUN; return;
    }
    // ---- grapple start ----
    if (inp.hit('grapple') && has.grapple) { const a = this.findAnchor(ix, U, D); if (a) { this.grap = { a, t: 0, shoot: 0.07 }; g.onGrapple(this, a); return; } else g.onGrappleMiss(this); }
    // ---- horizontal ----
    const target = ix * MV.RUN;
    if (this.wjLock > 0) { this.wjLock -= dt; }
    else {
      const acc = this.ground ? MV.GND_ACC : MV.AIR_ACC;
      if (this.atk && this.ground && this.atk.t < 0.12) this.vx = approach(this.vx, target * 0.4, acc * dt);
      else this.vx = approach(this.vx, target, acc * dt);
    }
    if (ix && !this.atk) this.face = ix;
    // ---- wall cling ----
    this.wall = 0;
    if (!this.ground && has.walljump && this.vy <= 0.5) {
      for (const d of [1, -1]) if ((ix === d || this.wallStick > 0 && this.wallSide === d) && this.wallAt(d) === 'slide') { this.wall = d; }
    }
    if (this.wall) { this.wallSide = this.wall; this.wallStick = 0.12; this.face = -this.wall; this.canAirDash = true; this.canDJ = true; } else this.wallStick = (this.wallStick || 0) - dt;
    // ---- jump ----
    if (this.buffer > 0) {
      if (this.ground || this.coyote > 0) { this.doJump(MV.JUMP, MV.JUMP_HOLD); g.onJump(this, 'ground'); }
      else if (this.wall || (this.wallStick > 0 && has.walljump && this.wallAt(this.wallSide) === 'slide')) {
        const d = this.wall || this.wallSide; this.doJump(MV.JUMP, MV.JUMP_HOLD); this.vx = -d * MV.WJ_KICK; this.wjLock = MV.WJ_LOCK; this.face = -d; this.wall = 0; this.wallStick = 0; g.onJump(this, 'wall', d);
      } else if (has.doublejump && this.canDJ) { this.canDJ = false; this.buffer = 0; this.vy = MV.DJ; this.djHold = MV.DJ_HOLD; this.hold = 0; this.djT = 0.34; g.onJump(this, 'double'); }
    }
    if (!inp.held('jump')) { if (this.hold > 0 || this.djHold > 0) { if (this.vy > 0) this.vy *= 0.5; this.hold = 0; this.djHold = 0; } }
    // ---- attacks / skills ----
    this.updateCombat(dt, inp, ix, U, D);
    this.integrate(dt, ix);
  }
  doJump(v, hold) { this.vy = v; this.hold = hold; this.buffer = 0; this.coyote = 0; this.ground = false; this.jumpT = 0; }
  integrate(dt, ix) {
    const g = this.g;
    // vertical: held jump keeps vy constant, then ballistic
    if (this.hold > 0) { this.hold -= dt; }
    else if (this.djHold > 0) { this.djHold -= dt; }
    else if (this.wall && this.vy <= 0) { this.vy = Math.max(-MV.SLIDE_MAX, this.vy - MV.SLIDE_ACC * dt); }
    else { this.vy = Math.max(-MV.MAX_FALL, this.vy - MV.G * dt); }
    const wasGround = this.ground; const vyBefore = this.vy;
    const hx = this.moveX(this.vx * dt);
    const hy = this.moveY(this.vy * dt);
    this.ground = hy === -1 || (this.vy <= 0 && this.hitsSolid(this.x - MV.W / 2 + 0.01, this.y - 0.05, this.x + MV.W / 2 - 0.01, this.y));
    if (this.ground && !wasGround) { g.onLand(this, -vyBefore); this.landT = vyBefore < -18 ? 0.12 : 0.05; }
    if (!this.ground) this.airT += dt; else this.airT = 0;
    // clamber: hands reach a ledge just above the feet while pushing into the wall
    if (!this.ground && hx && ix === hx && this.vy < 10 && !this.inNoClamber()) {
      const r = g.room; const tx = Math.floor(this.x + hx * (MV.W / 2 + 0.1));
      for (let k = 0; k <= 1; k++) {
        const ty = Math.floor(this.y) + k;
        if (r.solid(tx, ty) && !r.solid(tx, ty + 1) && !r.solid(tx, ty + 2) && ty + 1 - this.y <= 1.05 && !this.hitsSolid(this.x - MV.W / 2, ty + 1, this.x + MV.W / 2, ty + 1 + MV.H)) {
          this.y = ty + 1; this.x += hx * 0.35; this.vy = 0; this.ground = true; g.onClamber(this); break;
        }
      }
    }
    if (!this.ground && this.vy <= 0 && ix && hx === ix) this.tryLedge(ix);
    this.postMove(dt);
  }
  postMove(dt) {
    const g = this.g; const r = g.room;
    // hazards: spike cells
    if (this.invul < 0.6 && this.overlapsCell(SPIKE)) g.onHazard(this);
    if (this.ground && !this.overlapsCell(SPIKE)) { const safe = !r.solid(Math.floor(this.x), Math.floor(this.y)) && r.solid(Math.floor(this.x - 0.3), Math.floor(this.y - 0.5)) && r.solid(Math.floor(this.x + 0.3), Math.floor(this.y - 0.5)); if (safe) this.lastSafe = { x: this.x, y: this.y }; }
    // anim
    const A = this.g.A && this.g.A.hero && this.g.A.hero.anims; this.djT = (this.djT || 0) - dt;
    if (this.hurtT > (A && A.hurt && A.hurt.ends ? 0.32 : 0.5)) this.setAnim('hurt');
    else if (this.castT > 0) { this.castT -= dt; this.setAnim('cast'); }
    else if (this.bowT > 0) { this.bowT -= dt; this.setAnim('bow'); }
    else if (this.atk) this.setAnim(this.atk.dir === 'up' ? 'slashUp' : this.atk.dir === 'down' ? 'slashDown' : !this.ground && A && A.jslash ? 'jslash' : this.atk.combo ? 'slash2' : 'slash');
    else if (this.dashT > 0) this.setAnim('dash');
    else if (this.ledge) this.setAnim(this.ledge.phase === 'pull' ? 'ledgePull' : this.ledge.phase === 'hang' ? 'ledgeHang' : 'ledgeGrab');
    else if (this.wall) this.setAnim('wall');
    else if (!this.ground) this.setAnim(this.djT > 0 && A && A.djump ? 'djump' : this.vy > 6 ? 'rise' : this.vy > -4 ? 'apex' : 'fall');
    else if (this.landT > 0) this.setAnim('land');
    else if (Math.abs(this.vx) > 0.5) this.setAnim('run');
    else this.setAnim('idle');
    for (const t of this.trail) t.t -= dt; this.trail = this.trail.filter((t) => t.t > 0);
  }
  setAnim(a) { if (a !== this.anim) { this.anim = a; this.animT = 0; } }
  // Ledge grab (hero pack only): falling against a wall whose top corner is at the hands, catch it, hang by one hand, then
  // pull up. The body stays put while the frames draw the climb around the corner; the last frame is the idle pose on top.
  tryLedge(side) {
    const g = this.g, r = g.room, A = g.A && g.A.hero && g.A.hero.anims; if (!A || !A.ledgeHang || this.ledgeLock > 0 || this.atk || this.dashT > 0 || this.inNoClamber()) return false;
    const tx = Math.floor(this.x + side * (MV.W / 2 + 0.1)); const hands = this.y + LEDGE.DROP;
    for (let ty = Math.floor(hands - LEDGE.DOWN); ty <= Math.floor(hands + LEDGE.UP); ty++) {
      const top = ty + 1; if (!(r.solid(tx, ty) && !r.solid(tx, ty + 1) && !r.solid(tx, ty + 2) && !r.solid(tx, ty + 3))) continue;
      if (top < hands - LEDGE.DOWN || top > hands + LEDGE.UP || r.cell(tx, ty) === SPIKE || r.cell(tx, ty + 1) === SPIKE) continue;
      const fx = side > 0 ? tx : tx + 1; const hx = fx - side * (MV.W / 2 + 0.01), hy = top - LEDGE.DROP, sx = fx + side * LEDGE.STAND;
      if (this.hitsSolid(hx - MV.W / 2, hy + 0.01, hx + MV.W / 2, hy + MV.H) || this.hitsSolid(sx - MV.W / 2, top + 0.01, sx + MV.W / 2, top + MV.H)) continue;
      this.ledge = { x: fx, y: top, side, phase: 'grab', t: 0 }; this.x = hx; this.y = hy; this.vx = this.vy = 0; this.face = side; this.wall = 0; this.wallStick = 0; this.hold = 0; this.djHold = 0;
      this.canAirDash = true; this.canDJ = true; this.setAnim('ledgeGrab'); g.onLedge && g.onLedge(this, 'grab'); return true;
    }
    return false;
  }
  updateLedge(dt, inp, ix, U, D) {
    const g = this.g, L = this.ledge, A = g.A.hero.anims; L.t += dt; this.vx = this.vy = 0; this.face = L.side; this.ground = false;
    if (inp.hit('jump')) this.buffer = MV.BUFFER; else this.buffer -= dt;
    const tw = inp.hit(L.side > 0 ? 'right' : 'left');
    if (L.phase === 'grab' && L.t >= A.ledgeGrab.ends[A.ledgeGrab.n - 1]) { L.phase = 'hang'; L.t = 0; }
    if (L.phase === 'pull') {
      if (L.t >= A.ledgePull.ends[A.ledgePull.n - 1]) { this.x = L.x + L.side * LEDGE.STAND; this.y = L.y; this.ledge = null; this.ground = true; this.coyote = MV.COYOTE || 0; this.setAnim('idle'); this.landT = 0; return; }
      this.setAnim('ledgePull'); return;
    }
    if (this.buffer > 0 && ix === -L.side) { this.buffer = 0; this.ledge = null; this.ledgeLock = LEDGE.LOCK; if (this.has.walljump) { this.doJump(MV.JUMP, MV.JUMP_HOLD); this.vx = -L.side * MV.WJ_KICK; this.wjLock = MV.WJ_LOCK; this.face = -L.side; g.onJump(this, 'wall', L.side); } return; }   // jump away: a wall jump once it is learned, a drop before
    if (this.buffer > 0 || U || tw) { this.buffer = 0; L.phase = 'pull'; L.t = 0; this.setAnim('ledgePull'); g.onLedge && g.onLedge(this, 'pull'); return; }
    if (D || ix === -L.side) { this.ledge = null; this.ledgeLock = LEDGE.LOCK; return; }
    this.setAnim(L.phase === 'hang' ? 'ledgeHang' : 'ledgeGrab');
  }
  findAnchor(ix, U, D) {
    const r = this.g.room; const px = this.x, py = this.y + MV.H * 0.6; let best = null, bs = -1e9;
    const aim = [ix || this.face, U ? 1 : D ? -0.5 : 0.65]; const al = Math.hypot(aim[0], aim[1]);
    for (const h of r.hooks) {
      const dx = h.x - px, dy = h.y - py; const d = Math.hypot(dx, dy); if (d > MV.GRAPPLE_R || d < 1) continue;
      if (!this.g.lineClear(px, py, h.x, h.y)) continue;
      const dot = (dx * aim[0] + dy * aim[1]) / (d * al); const s = dot * 2 - d / MV.GRAPPLE_R + (dy > 0 ? 0.3 : 0);
      if (s > bs) { bs = s; best = h; }
    }
    return best;
  }
  updateGrapple(dt, inp) {
    const G = this.grap; G.t += dt; this.setAnim('grapple');
    if (G.t < G.shoot) return;
    const tx = G.a.x, ty = G.a.y - MV.H * 0.55; const dx = tx - this.x, dy = ty - this.y; const d = Math.hypot(dx, dy);
    const v = MV.GRAPPLE_V; this.face = dx >= 0 ? 1 : -1;
    if (d < 0.6 || G.t > 0.9) { this.releaseGrapple(dx / (d || 1), dy / (d || 1)); return; }
    const step = Math.min(d, v * dt); const nx = dx / d, ny = dy / d;
    const bx = this.moveX(nx * step), by = this.moveY(ny * step);
    if ((bx || by) && G.t > G.shoot + 0.05) { this.releaseGrapple(nx, ny); return; }
    this.vx = nx * v; this.vy = ny * v; this.trail.push({ x: this.x, y: this.y, f: this.face, t: 0.14 });
    this.postMove(dt);
  }
  releaseGrapple(nx, ny) {
    // keep the swing: carry on past the anchor with a pop upward (lands up to ~13 tiles beyond it)
    this.grap = null; this.vx = nx * 15; this.vy = Math.max(ny * 12, 0) + 12; this.canDJ = true; this.canAirDash = true; this.hold = 0; this.wjLock = 0.18;
    this.g.onGrappleEnd(this);
  }
  updateCombat(dt, inp, ix, U, D) {
    const g = this.g; const has = this.has;
    if (this.atk) { this.atk.t += dt; if (!this.atk.hitDone && this.atk.t >= 0.03) { this.atk.hitDone = true; g.resolveSlash(this, this.atk); } if (this.atk.t > 0.26) this.atk = null; }
    if (inp.hit('attack') && this.atkCD <= 0 && !this.wall) {
      const dir = U ? 'up' : D && !this.ground ? 'down' : 'side';
      this.atk = { dir, t: 0, face: this.face, hitDone: false, combo: (this.combo = ((this.combo || 0) + 1) % 2) }; this.atkCD = 0.36;
      g.onSlash(this, this.atk);
    }
    if (inp.hit('spell') && has.spell && g.save.silk >= 33 && this.castT <= 0) { g.save.silk -= 33; this.castT = 0.32; this.vx *= 0.2; g.castSpell(this); }
    if (inp.hit('bow') && has.bow && this.bowCD <= 0) { this.bowCD = 0.45; this.bowT = 0.22; g.fireArrow(this, U); }
  }
  hurt(src, dmg, kx) {
    if (this.invul > 0 || this.g.dead) return false;
    this.invul = MV.INVUL; this.hurtT = 0.6; this.vx = (kx || -this.face) * 10; this.vy = 9; this.hold = 0; this.djHold = 0; this.grap = null; this.ledge = null; this.dashT = 0; this.atk = null; this.focusT = 0;
    this.g.onPlayerHurt(this, dmg, src);
    return true;
  }
  frame(heroAnims) {
    const a = heroAnims[this.anim] || heroAnims.idle;
    if (a.ends) { const T = a.ends[a.n - 1]; let t = a.loop ? this.animT % T : Math.min(this.animT, T - 1e-4); let i = 0; while (i < a.n - 1 && t >= a.ends[i]) i++; return a.start + i; }   // per-frame durations (hero pack)
    let i = Math.floor(this.animT * a.fps); i = a.loop ? i % a.n : Math.min(i, a.n - 1); return a.start + i;
  }
}
