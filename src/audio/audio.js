// Vaelora audio: a small Web Audio engine. Sounds are fetched up front, decoded once the player
// has touched the page (browsers keep audio locked until then), and played through three buses
// (master, sfx, music). Everything fails silently: no audio support simply means a quiet game.
const S = (files, vol = 1, gap = 0.03, max = 4, o = {}) => ({ files: [].concat(files), vol, gap, max, pv: 0.06, ...o });
const N = (name, n) => Array.from({ length: n }, (_, i) => name + (i + 1));
// Enemy voices share one group so a pack cannot shout over itself: at most GROUPS.evox.max at once, a
// minimum gap between any two, a tighter distance falloff (`far`), and `p` = chance that a call sounds.
const GROUPS = { evox: { max: 3, gap: 0.07 } };
const V = (name, n, vol, o = {}) => S(N(name, n), vol, 0.14, 2, { grp: 'evox', far: 460, pv: 0.07, ...o });
export const SOUNDS = {
  bolt: S(['bolt1', 'bolt2', 'bolt3'], 0.42, 0.075, 3, { pv: 0.045 }), hit_flesh: S(['hit_flesh1', 'hit_flesh2'], 0.5, 0.04, 4), hit_stone: S(['hit_stone1', 'hit_stone2'], 0.36, 0.05, 3),
  swing: S(['swing1', 'swing2', 'swing3'], 0.6, 0.05, 3), cleave: S('cleave', 0.8, 0.1, 2), melee_hit: S(['melee_hit1', 'melee_hit2'], 0.7, 0.04, 4), crit: S(['crit1', 'crit2'], 0.6, 0.08, 2),
  dash: S(['dash1', 'dash2'], 0.6, 0.1, 2), death_small: S(['death_small1', 'death_small2'], 0.7, 0.04, 4, { pv: 0.12 }), death_big: S(['death_big1', 'death_big2'], 0.9, 0.08, 3, { duck: 0.5 }),
  hurt: S('hurt', 0.85, 0.1, 2), player_death: S('player_death', 0.9, 1, 1, { duck: 0.25 }),
  coin: S('coin', 0.32, 0.04, 4, { ladder: 12, pv: 0 }), item: S('item', 0.6, 0.06, 2), item_rare: S('item_rare', 0.7, 0.2, 2), item_legend: S('item_legend', 0.9, 0.5, 1, { duck: 0.5 }),
  potion: S('potion', 0.7, 0.2, 1), soul: S('soul', 0.26, 0.05, 4, { ladder: 7, pv: 0 }), levelup: S('levelup', 0.9, 0.5, 1, { duck: 0.5 }), perk: S('perk', 0.8, 0.2, 1),
  nova: S('nova', 0.9, 0.2, 2, { duck: 0.5 }), lance: S('lance', 0.75, 0.2, 2), orb_launch: S('orb_launch', 0.8, 0.2, 2), orb_zap: S('orb_zap', 0.32, 0.09, 3, { pv: 0.15 }), orb_boom: S('orb_boom', 1, 0.2, 2, { duck: 0.35 }),
  alert: S('alert', 0.4, 0.25, 2), acolyte_cast: S('acolyte_cast', 0.5, 0.08, 3), charge: S('charge', 0.6, 0.15, 2), chomp: S('chomp', 0.5, 0.06, 3, { pv: 0.12 }), spit: S('spit', 0.5, 0.08, 3), acid: S('acid', 0.42, 0.08, 3),
  scythe: S('scythe', 0.75, 0.15, 2), gate_up: S('gate_up', 0.8, 0.4, 1), gate_down: S('gate_down', 0.7, 0.4, 1), portal: S('portal', 0.8, 0.3, 1),
  brk_wood: S('brk_wood', 0.7, 0.05, 3, { pv: 0.1 }), brk_glass: S('brk_glass', 0.7, 0.05, 3, { pv: 0.1 }), brk_metal: S('brk_metal', 0.65, 0.05, 3, { pv: 0.1 }), brk_stone: S('brk_stone', 0.75, 0.05, 3, { pv: 0.1 }),
  brk_paper: S('brk_paper', 0.7, 0.05, 3, { pv: 0.1 }), brk_plant: S('brk_plant', 0.7, 0.05, 3, { pv: 0.1 }), brk_water: S('brk_water', 0.7, 0.05, 3), chest: S('chest', 0.85, 0.2, 1),
  restore: S('restore', 0.9, 1, 1, { duck: 0.3 }), rescue: S('rescue', 0.8, 0.2, 2), memory: S('memory', 0.85, 0.5, 1, { duck: 0.4 }),
  boss_intro: S('boss_intro', 1, 1, 1, { duck: 0.3 }), boss_phase: S('boss_phase', 1, 1, 1, { duck: 0.3 }), boss_death: S('boss_death', 1, 1, 1, { duck: 0.2 }),
  // voices: the hero's effort grunts (always at the listener), then the enemy families
  hero_swing: S(N('hero_swing', 5), 0.5, 0.12, 2, { pv: 0.04 }), hero_heavy: S(N('hero_heavy', 2), 0.62, 0.2, 1, { pv: 0.04 }), hero_hurt: S(N('hero_hurt', 2), 0.6, 0.3, 1, { pv: 0.04 }), hero_dash: S(N('hero_dash', 2), 0.5, 0.3, 1, { pv: 0.05 }),
  cult_cast: V('cult_cast', 2, 0.5), cult_roar: V('cult_roar', 2, 0.62, { gap: 0.3 }), cult_hurt: V('cult_hurt', 2, 0.45, { gap: 0.2, p: 0.4 }), cult_die: V('cult_die', 2, 0.55, { p: 0.85 }), cult_alert: V('cult_alert', 2, 0.5, { gap: 0.4, max: 1 }),
  crit_snarl: V('crit_snarl', 2, 0.45, { pv: 0.1 }), crit_spit: V('crit_spit', 2, 0.45), crit_hurt: V('crit_hurt', 2, 0.4, { gap: 0.2, p: 0.35, pv: 0.1 }), crit_die: V('crit_die', 2, 0.5, { p: 0.85, pv: 0.1 }), crit_alert: V('crit_alert', 2, 0.42, { gap: 0.4, max: 1 }),
  warden_screech: V('warden_screech', 2, 0.7, { far: 560, gap: 0.2 }), warden_rattle: V('warden_rattle', 2, 0.55, { far: 560, gap: 0.3 }),
  ui_move: S('ui_move', 0.4, 0.03, 2), ui_select: S('ui_select', 0.5, 0.05, 2), ui_back: S('ui_back', 0.5, 0.05, 2), pause: S('pause', 0.5, 0.1, 1),
};
// who says what: kind -> moment -> [sound, pitch, volume, chance]. The Choir (acolyte, penitent) share the
// cultist voice at different pitches; the small blight creatures share theirs; the Warden has its own.
const C = (r) => ({ alert: ['crit_alert', r], attack: ['crit_snarl', r], hurt: ['crit_hurt', r], die: ['crit_die', r] });
export const VOX = {
  cantor: { alert: ['cult_alert', 1.3], attack: ['cult_cast', 0.8], hurt: ['cult_hurt', 1.35], die: ['cult_die', 1.3] },
  acolyte: { alert: ['cult_alert', 1.1], attack: ['cult_cast', 1], hurt: ['cult_hurt', 1.2], die: ['cult_die', 1.1] },
  penitent: { alert: ['cult_alert', 0.82], attack: ['cult_roar', 1], hurt: ['cult_hurt', 0.85, 1.2], die: ['cult_die', 0.82] },
  imp: C(1.15), biter: C(1), spitter: { ...C(0.9), attack: ['crit_spit', 0.95] },
  warden: { alert: ['warden_rattle', 0.9], windup: ['warden_rattle', 1], attack: ['warden_screech', 1], hurt: ['warden_rattle', 1.35, 0.7, 0.3], die: ['warden_screech', 0.72, 1.2] },
};
// music state -> [track, level]
const MUSIC = { title: ['title', 0.9], town: ['town', 0.8], interior: ['town', 0.55], dungeon: ['dungeon', 0.85], combat: ['combat', 0.8], boss: ['combat', 1] };
const XF = 2.5; // seconds a track overlaps itself (and its successor) at the loop point

class AudioEngine {
  constructor() { this.ctx = null; this.raw = {}; this.buf = {}; this.lead = {}; this.plays = {}; this.errors = 0; this.vol = { music: 0.6, sound: 0.8 }; this.lx = 0; this.ly = 0; this.cur = null; this.want = null; this.calm = 0; this.muffled = false; }
  init(settings) {
    if (this.inited) return; this.inited = true; this.applySettings(settings || {});
    if (typeof window === 'undefined' || !(window.AudioContext || window.webkitAudioContext)) return;
    for (const d of Object.values(SOUNDS)) for (const f of d.files) this.fetch('sfx/' + f);
    const unlock = () => this.unlock(); for (const ev of ['keydown', 'mousedown', 'pointerdown', 'touchstart']) addEventListener(ev, unlock, { capture: true, passive: true });
    setInterval(() => this.tick(), 200);
    const self = this; window.__audio = { get state() { return self.ctx ? self.ctx.state : 'none'; }, get loaded() { return Object.keys(self.buf).length; }, get total() { return Object.keys(self.raw).length; }, plays: this.plays, get music() { return self.cur ? self.cur.state : null; }, get track() { return self.cur ? self.cur.track : null; }, get errors() { return self.errors; }, get muffled() { return self.muffled; }, vol: this.vol };
  }
  fetch(key) { if (this.raw[key]) return this.raw[key]; return (this.raw[key] = fetch('/audio/' + key + '.mp3').then((r) => (r.ok ? r.arrayBuffer() : null)).then((ab) => { if (ab && this.ctx) this.decode(key, ab); return ab; }).catch(() => { this.errors++; return null; })); }
  decode(key, ab) {
    if (this.buf[key] || this.decoding?.[key]) return; (this.decoding ||= {})[key] = 1;
    const done = (b) => { this.buf[key] = b; const d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 0.012) i++; this.lead[key] = Math.max(0, i / b.sampleRate - 0.002); if (this.want && !this.cur) this.music(this.want); };
    try { const p = this.ctx.decodeAudioData(ab.slice(0), done, () => { this.errors++; }); if (p && p.catch) p.catch(() => { this.errors++; }); } catch (e) { this.errors++; }
  }
  unlock() {
    try {
      if (!this.ctx) {
        const C = window.AudioContext || window.webkitAudioContext, c = this.ctx = new C();
        this.master = c.createGain(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.15;
        this.master.connect(comp); comp.connect(c.destination);
        this.sfx = c.createGain(); this.sfx.connect(this.master);
        this.mus = c.createGain(); this.duckG = c.createGain(); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000;
        this.mus.connect(this.lp); this.lp.connect(this.duckG); this.duckG.connect(this.master);
        this.applySettings(); for (const k in this.raw) this.raw[k].then((ab) => ab && this.decode(k, ab));
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { this.errors++; }
  }
  applySettings(st) {
    if (st) { if (Number.isFinite(st.music)) this.vol.music = st.music / 100; if (Number.isFinite(st.sound)) this.vol.sound = st.sound / 100; }
    if (this.ctx) { this.sfx.gain.value = this.vol.sound; this.mus.gain.value = this.vol.music * 0.6; }
  }
  listen(x, y) { this.lx = x; this.ly = y; }
  // play(name, { x, y, vol, rate }): x/y are world pixels; omitted means "at the listener" (UI, the hero)
  play(name, o) {
    try {
      const d = SOUNDS[name], c = this.ctx; if (!d || !c || c.state !== 'running') return;
      const t = c.currentTime; if (t - (d.last || -9) < d.gap) return;
      d.live = (d.live || []).filter((e) => e > t); if (d.live.length >= d.max) return;
      const G = d.grp && GROUPS[d.grp]; if (G) { G.live = (G.live || []).filter((e) => e > t); if (G.live.length >= G.max || t - (G.last || -9) < G.gap) return; }
      if (d.p != null && Math.random() > d.p * (o?.chance ?? 1)) return;
      d.i = ((d.i || 0) + 1 + ((Math.random() * (d.files.length - 1)) | 0)) % d.files.length; const key = 'sfx/' + d.files[d.i], b = this.buf[key]; if (!b) return;
      let g = d.vol * (o?.vol ?? 1) * (0.92 + Math.random() * 0.16), pan = 0;
      if (o && o.x != null) { const dx = o.x - this.lx, dy = (o.y - this.ly) * 1.3, dist = Math.hypot(dx, dy); if (dist > (d.far || 640)) return; g /= 1 + (dist / (d.far ? d.far * 0.45 : 280)) ** 2; pan = Math.max(-0.8, Math.min(0.8, dx / 360)); }
      let rate = (o?.rate ?? 1) * (1 + (Math.random() * 2 - 1) * d.pv);
      if (d.ladder) { d.step = t - (d.last || -9) < 0.7 ? Math.min(d.ladder, (d.step || 0) + 1) : 0; rate *= 2 ** (d.step / 12); }
      d.last = t; const src = c.createBufferSource(); src.buffer = b; src.playbackRate.value = rate;
      const gn = c.createGain(); gn.gain.value = g; src.connect(gn);
      if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; gn.connect(p); p.connect(this.sfx); } else gn.connect(this.sfx);
      const lead = this.lead[key] || 0; src.start(t, lead); d.live.push(t + (b.duration - lead) / rate); if (G) { G.live.push(t + (b.duration - lead) / rate); G.last = t; }
      this.plays[name] = (this.plays[name] || 0) + 1;
      if (d.duck) { const G = this.duckG.gain; G.cancelScheduledValues(t); G.setTargetAtTime(d.duck, t, 0.03); G.setTargetAtTime(1, t + 0.45, 0.4); }
    } catch (e) { this.errors++; }
  }
  // vox(enemy, 'alert' | 'windup' | 'attack' | 'hurt' | 'die'): the enemy's voice for that moment, if its kind has one
  vox(e, what) { const v = e && VOX[e.kind] && VOX[e.kind][what]; if (v) this.play(v[0], { x: e.x, y: e.y, rate: v[1], vol: v[2], chance: v[3] }); }
  // music(state): 'title' | 'town' | 'interior' | 'dungeon' | 'combat' | 'boss'. Combat lingers a few
  // seconds after the last enemy so the score does not flap between fights.
  music(state) {
    if (!MUSIC[state]) return; const now = performance.now() / 1000;
    if (state === 'combat' || state === 'boss') this.calm = now + 5; else if (state === 'dungeon' && now < this.calm && this.cur && (this.cur.state === 'combat' || this.cur.state === 'boss')) state = this.cur.state;
    this.want = state; const [track, level] = MUSIC[state]; this.fetch('music/' + track);
    const c = this.ctx; if (!c || c.state !== 'running') return;
    try {
      if (this.cur && this.cur.track === track) { if (this.cur.state !== state) { this.cur.state = state; this.cur.g.gain.setTargetAtTime(level, c.currentTime, 0.6); } return; }
      const b = this.buf['music/' + track]; if (!b) return;
      if (this.cur) { const old = this.cur; old.g.gain.setTargetAtTime(0, c.currentTime, 0.5); old.dead = true; setTimeout(() => { try { old.g.disconnect(); for (const s of old.srcs) s.stop(); } catch (e) { /* already stopped */ } }, 2600); }
      const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(level, c.currentTime, 0.7); g.connect(this.mus);
      this.cur = { state, track, g, b, srcs: [], next: c.currentTime }; this.tick();
    } catch (e) { this.errors++; }
  }
  // keeps the current track looping: each pass fades in over the tail of the one before it
  tick() {
    const c = this.ctx, m = this.cur; if (!c || !m || m.dead || c.state !== 'running') { if (c && this.want && !m) this.music(this.want); return; }
    try {
      while (m.next < c.currentTime + 1) {
        const t = Math.max(c.currentTime, m.next), s = c.createBufferSource(), sg = c.createGain(), first = !m.srcs.length; s.buffer = m.b;
        sg.gain.setValueAtTime(first ? 1 : 0, t); if (!first) sg.gain.linearRampToValueAtTime(1, t + XF);
        const end = t + m.b.duration; sg.gain.setValueAtTime(1, end - XF); sg.gain.linearRampToValueAtTime(0, end);
        s.connect(sg); sg.connect(m.g); s.start(t); m.srcs.push(s); if (m.srcs.length > 3) m.srcs.shift(); m.next = end - XF;
      }
    } catch (e) { this.errors++; }
  }
  // menus and the Echo card screen push the score underwater
  muffle(on) { if (!this.ctx || on === this.muffled) { this.muffled = on; return; } this.muffled = on; try { this.lp.frequency.setTargetAtTime(on ? 700 : 20000, this.ctx.currentTime, on ? 0.08 : 0.2); } catch (e) { this.errors++; } }
}
export const audio = new AudioEngine();
