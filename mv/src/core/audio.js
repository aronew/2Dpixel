// Synthesised sound: everything is built from noise bursts, filtered sweeps and short tones in WebAudio,
// so the game ships without audio files. Weighty, not zappy: low thumps under every hit, filtered noise
// for slashes and debris, short resonant tones for pickups.
let AC = null, master = null, comp = null, noiseBuf = null, musicGain = null;
let muted = false;

function ctx() {
  if (AC) return AC;
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
  master = AC.createGain(); master.gain.value = 0.55; master.connect(comp); comp.connect(AC.destination);
  musicGain = AC.createGain(); musicGain.gain.value = 0.0; musicGain.connect(master);
  noiseBuf = AC.createBuffer(1, AC.sampleRate * 1.5, AC.sampleRate);
  const d = noiseBuf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.55 + b * 2.2; }
  return AC;
}
export function unlockAudio() { const a = ctx(); if (!a) return; if (a.state === 'suspended') a.resume().then(() => { if (wantMusic) { const w = wantMusic; wantMusic = null; setMusic(...w); } }); else if (wantMusic) { const w = wantMusic; wantMusic = null; setMusic(...w); } }
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.55; }

function env(g, t, a, peak, d, end = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); }
function noise(t, dur, { f0 = 2000, f1 = 400, q = 1, type = 'bandpass', vol = 0.5, a = 0.004, pan = 0 } = {}) {
  const s = AC.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = AC.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = AC.createGain(); env(g, t, a, vol, dur);
  const p = AC.createStereoPanner ? AC.createStereoPanner() : null; if (p) p.pan.value = pan;
  s.connect(f); f.connect(g); (p ? (g.connect(p), p) : g).connect(master);
  s.start(t, Math.random() * 0.5, dur + 0.05);
}
function tone(t, dur, { f0 = 200, f1 = 60, type = 'sine', vol = 0.5, a = 0.003, pan = 0 } = {}) {
  const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = AC.createGain(); env(g, t, a, vol, dur);
  const p = AC.createStereoPanner ? AC.createStereoPanner() : null; if (p) p.pan.value = pan;
  o.connect(g); (p ? (g.connect(p), p) : g).connect(master); o.start(t); o.stop(t + a + dur + 0.05);
}
const rnd = (a, b) => a + Math.random() * (b - a);

const SFX = {
  slash: (p) => { const t = AC.currentTime; noise(t, 0.11, { f0: rnd(5200, 6400), f1: 900, q: 0.9, vol: 0.32, pan: p }); noise(t + 0.01, 0.07, { f0: 1500, f1: 300, q: 0.6, vol: 0.18, type: 'lowpass', pan: p }); },
  hit: (p, big) => { const t = AC.currentTime; tone(t, big ? 0.22 : 0.14, { f0: big ? 150 : 190, f1: 42, vol: big ? 0.9 : 0.7, pan: p }); noise(t, 0.09, { f0: 3000, f1: 500, q: 0.7, vol: 0.45, pan: p }); noise(t, 0.05, { f0: 8000, f1: 3000, q: 1.2, vol: 0.2, type: 'highpass', pan: p }); },
  clang: (p) => { const t = AC.currentTime; for (const f of [1180, 1730, 2650]) tone(t, 0.25, { f0: f, f1: f * 0.97, type: 'triangle', vol: 0.09, pan: p }); noise(t, 0.06, { f0: 6000, f1: 2500, vol: 0.25, pan: p }); },
  kill: (p) => { const t = AC.currentTime; tone(t, 0.35, { f0: 120, f1: 30, vol: 0.9, pan: p }); noise(t, 0.3, { f0: 2400, f1: 200, q: 0.5, vol: 0.5, type: 'lowpass', pan: p }); noise(t + 0.03, 0.18, { f0: 900, f1: 120, q: 2, vol: 0.35, pan: p }); },
  jump: () => { const t = AC.currentTime; noise(t, 0.08, { f0: 900, f1: 2200, q: 0.8, vol: 0.12, type: 'bandpass' }); },
  dj: () => { const t = AC.currentTime; noise(t, 0.16, { f0: 600, f1: 2600, q: 1.5, vol: 0.2 }); tone(t, 0.12, { f0: 300, f1: 520, type: 'triangle', vol: 0.06 }); },
  land: (v) => { const t = AC.currentTime; noise(t, 0.08 + v * 0.06, { f0: 700, f1: 120, q: 0.6, vol: 0.08 + v * 0.25, type: 'lowpass' }); if (v > 0.6) tone(t, 0.15, { f0: 90, f1: 40, vol: 0.4 * v }); },
  step: () => { const t = AC.currentTime; noise(t, 0.035, { f0: rnd(1100, 1600), f1: 400, q: 1.2, vol: 0.05, type: 'bandpass' }); },
  dash: () => { const t = AC.currentTime; noise(t, 0.2, { f0: 300, f1: 3800, q: 0.7, vol: 0.32 }); tone(t, 0.12, { f0: 90, f1: 55, vol: 0.25 }); },
  wall: () => { const t = AC.currentTime; noise(t, 0.05, { f0: 1600, f1: 700, q: 2, vol: 0.12 }); },
  hurt: () => { const t = AC.currentTime; tone(t, 0.4, { f0: 210, f1: 40, type: 'sawtooth', vol: 0.18 }); tone(t, 0.3, { f0: 80, f1: 30, vol: 0.9 }); noise(t, 0.4, { f0: 3000, f1: 150, q: 0.4, vol: 0.55, type: 'lowpass' }); },
  hazard: () => { const t = AC.currentTime; noise(t, 0.25, { f0: 5000, f1: 600, q: 0.8, vol: 0.4 }); tone(t, 0.3, { f0: 140, f1: 35, vol: 0.7 }); },
  pickup: () => { const t = AC.currentTime; tone(t, 0.12, { f0: 1320, f1: 1320, type: 'triangle', vol: 0.06 }); tone(t + 0.05, 0.16, { f0: 1980, f1: 1980, type: 'triangle', vol: 0.05 }); },
  rosary: () => { const t = AC.currentTime; tone(t, 0.06, { f0: rnd(2300, 2700), f1: 2000, type: 'square', vol: 0.025 }); noise(t, 0.03, { f0: 7000, f1: 5000, vol: 0.05 }); },
  silk: () => { const t = AC.currentTime; tone(t, 0.1, { f0: 700, f1: 1100, type: 'sine', vol: 0.04 }); },
  heal: () => { const t = AC.currentTime; [523, 659, 784, 1046].forEach((f, i) => tone(t + i * 0.05, 0.4, { f0: f, f1: f, type: 'sine', vol: 0.07 })); noise(t, 0.4, { f0: 400, f1: 3000, vol: 0.1 }); },
  focus: () => { const t = AC.currentTime; tone(t, 0.3, { f0: 180, f1: 360, type: 'sine', vol: 0.05 }); },
  bench: () => { const t = AC.currentTime; [392, 494, 587, 784].forEach((f, i) => tone(t + i * 0.09, 0.9, { f0: f, f1: f, type: 'triangle', vol: 0.05 })); },
  grant: () => { const t = AC.currentTime; [262, 330, 392, 523, 659, 784].forEach((f, i) => tone(t + i * 0.12, 1.4, { f0: f, f1: f, type: 'triangle', vol: 0.07 })); tone(t, 2, { f0: 65, f1: 60, vol: 0.4 }); noise(t, 1.6, { f0: 200, f1: 4000, vol: 0.15 }); },
  door: () => { const t = AC.currentTime; tone(t, 0.6, { f0: 70, f1: 40, vol: 0.7 }); noise(t, 0.7, { f0: 600, f1: 80, q: 0.5, vol: 0.5, type: 'lowpass' }); },
  break: (p) => { const t = AC.currentTime; noise(t, 0.35, { f0: 1800, f1: 140, q: 0.5, vol: 0.7, type: 'lowpass', pan: p }); tone(t, 0.25, { f0: 110, f1: 35, vol: 0.8, pan: p }); for (let i = 0; i < 5; i++) noise(t + 0.05 + i * 0.04, 0.05, { f0: rnd(2000, 5000), f1: 900, q: 3, vol: 0.12, pan: p }); },
  chip: (p) => { const t = AC.currentTime; noise(t, 0.08, { f0: 2200, f1: 500, q: 1, vol: 0.4, pan: p }); tone(t, 0.08, { f0: 160, f1: 70, vol: 0.4, pan: p }); },
  spell: () => { const t = AC.currentTime; tone(t, 0.5, { f0: 120, f1: 50, type: 'sawtooth', vol: 0.12 }); noise(t, 0.5, { f0: 300, f1: 6000, q: 0.6, vol: 0.35 }); tone(t, 0.4, { f0: 70, f1: 35, vol: 0.8 }); },
  bow: () => { const t = AC.currentTime; tone(t, 0.12, { f0: 230, f1: 120, type: 'triangle', vol: 0.15 }); noise(t, 0.12, { f0: 4000, f1: 1500, q: 1, vol: 0.2 }); },
  arrowHit: (p) => { const t = AC.currentTime; noise(t, 0.05, { f0: 3000, f1: 800, vol: 0.3, pan: p }); tone(t, 0.06, { f0: 260, f1: 120, vol: 0.2, pan: p }); },
  grapple: () => { const t = AC.currentTime; noise(t, 0.12, { f0: 6000, f1: 2500, q: 2, vol: 0.18 }); tone(t + 0.06, 0.05, { f0: 1600, f1: 1400, type: 'square', vol: 0.04 }); },
  grappleGo: () => { const t = AC.currentTime; noise(t, 0.25, { f0: 400, f1: 3000, q: 0.8, vol: 0.25 }); },
  enemyShot: (p) => { const t = AC.currentTime; noise(t, 0.12, { f0: 800, f1: 300, q: 2, vol: 0.25, pan: p }); tone(t, 0.1, { f0: 220, f1: 110, type: 'triangle', vol: 0.1, pan: p }); },
  growl: (p, pitch = 1) => { const t = AC.currentTime; const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(90 * pitch, t); o.frequency.linearRampToValueAtTime(65 * pitch, t + 0.35);
    const lfo = AC.createOscillator(); lfo.frequency.value = 28; const lg = AC.createGain(); lg.gain.value = 18 * pitch; lfo.connect(lg); lg.connect(o.frequency);
    const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500 * pitch; f.Q.value = 2.5; const g = AC.createGain(); env(g, t, 0.03, 0.22, 0.38);
    const pn = AC.createStereoPanner ? AC.createStereoPanner() : null; if (pn) pn.pan.value = p;
    o.connect(f); f.connect(g); (pn ? (g.connect(pn), pn) : g).connect(master); o.start(t); lfo.start(t); o.stop(t + 0.5); lfo.stop(t + 0.5); },
  screech: (p, pitch = 1) => { const t = AC.currentTime; tone(t, 0.25, { f0: 900 * pitch, f1: 500 * pitch, type: 'sawtooth', vol: 0.06, pan: p }); noise(t, 0.25, { f0: 2500 * pitch, f1: 1200, q: 4, vol: 0.18, pan: p }); },
  roar: () => { const t = AC.currentTime; for (let i = 0; i < 3; i++) { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70 + i * 23, t); o.frequency.linearRampToValueAtTime(45 + i * 15, t + 1.4); const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; const g = AC.createGain(); env(g, t, 0.08, 0.25, 1.4); o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + 1.6); } noise(t, 1.5, { f0: 900, f1: 200, q: 0.6, vol: 0.4, type: 'lowpass' }); },
  stomp: () => { const t = AC.currentTime; tone(t, 0.45, { f0: 70, f1: 25, vol: 1.0 }); noise(t, 0.4, { f0: 600, f1: 60, q: 0.5, vol: 0.6, type: 'lowpass' }); },
  bossDie: () => { const t = AC.currentTime; tone(t, 2.5, { f0: 110, f1: 25, vol: 1.0 }); noise(t, 2.5, { f0: 3000, f1: 80, q: 0.4, vol: 0.7, type: 'lowpass' }); [196, 247, 294, 392].forEach((f, i) => tone(t + 0.8 + i * 0.15, 2, { f0: f, f1: f, type: 'triangle', vol: 0.06 })); },
  seal: () => { const t = AC.currentTime; tone(t, 0.8, { f0: 55, f1: 48, vol: 0.6 }); noise(t, 0.6, { f0: 3000, f1: 400, q: 1, vol: 0.3 }); },
  ui: () => { const t = AC.currentTime; tone(t, 0.05, { f0: 880, f1: 880, type: 'triangle', vol: 0.05 }); },
  uiOk: () => { const t = AC.currentTime; tone(t, 0.12, { f0: 660, f1: 660, type: 'triangle', vol: 0.06 }); tone(t + 0.06, 0.18, { f0: 990, f1: 990, type: 'triangle', vol: 0.05 }); },
  lever: () => { const t = AC.currentTime; tone(t, 0.1, { f0: 300, f1: 200, type: 'square', vol: 0.06 }); noise(t, 0.12, { f0: 2000, f1: 600, q: 2, vol: 0.3 }); tone(t + 0.25, 0.8, { f0: 60, f1: 45, vol: 0.6 }); },
  parry: () => { const t = AC.currentTime; for (const f of [1800, 2400, 3300]) tone(t, 0.4, { f0: f, f1: f, type: 'triangle', vol: 0.08 }); noise(t, 0.08, { f0: 9000, f1: 4000, vol: 0.3 }); },
};
export function sfx(name, pan = 0, arg) { if (muted) return; const a = ctx(); if (!a || a.state !== 'running') return; try { SFX[name] && SFX[name](Math.max(-1, Math.min(1, pan)), arg); } catch { /* audio graph errors are non-fatal */ } }

// ---- ambient music: a slow drone + sparse plucked motif per biome, all synthesised ----
const SCALES = { 'mossbound-ruins': [0, 3, 7, 10, 12, 15], 'fungal-grotto': [0, 2, 3, 7, 8, 12], 'drowned-cistern': [0, 2, 5, 7, 9, 12], 'frozen-archive': [0, 4, 7, 11, 12, 14], 'violet-catacombs': [0, 1, 5, 7, 8, 12], 'amber-foundry': [0, 3, 5, 7, 10, 12] };
const ROOTS = { 'mossbound-ruins': 55, 'fungal-grotto': 58.27, 'drowned-cistern': 49, 'frozen-archive': 61.74, 'violet-catacombs': 46.25, 'amber-foundry': 51.91 };
let music = null;
let wantMusic = null;
export function setMusic(biome, intensity = 0) {
  if (!AC || AC.state !== 'running') { wantMusic = [biome, intensity]; return; }
  const a = AC;
  if (music && music.biome === biome) { music.intensity = intensity; return; }
  if (music) { const m = music; m.g.gain.setTargetAtTime(0.0001, a.currentTime, 0.8); setTimeout(() => { m.nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } }); clearInterval(m.iv); }, 3000); }
  const g = a.createGain(); g.gain.value = 0.0001; g.connect(master); g.gain.setTargetAtTime(0.32, a.currentTime + 0.5, 1.5);
  const root = ROOTS[biome] || 55, sc = SCALES[biome] || SCALES['mossbound-ruins']; const nodes = [];
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(g);
  for (const [mul, det, vol] of [[1, 0, 0.08], [1.5, 4, 0.04], [2, -6, 0.03]]) { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = root * mul; o.detune.value = det; const og = a.createGain(); og.gain.value = vol; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; const l = a.createOscillator(); l.frequency.value = 0.05 + Math.random() * 0.05; const lg = a.createGain(); lg.gain.value = 140; l.connect(lg); lg.connect(f.frequency); o.connect(f); f.connect(og); og.connect(lp); o.start(); l.start(); nodes.push(o, l); }
  // delay for the plucks
  const dl = a.createDelay(1.5); dl.delayTime.value = 0.55; const fb = a.createGain(); fb.gain.value = 0.42; dl.connect(fb); fb.connect(dl); const wet = a.createGain(); wet.gain.value = 0.5; dl.connect(wet); wet.connect(g);
  const M = { biome, g, nodes, intensity, iv: 0 };
  M.iv = setInterval(() => {
    if (muted || a.state !== 'running') return; if (Math.random() < 0.45 - M.intensity * 0.1) return;
    const t = a.currentTime; const n = sc[Math.floor(Math.random() * sc.length)]; const f = root * 4 * Math.pow(2, n / 12) * (Math.random() < 0.2 ? 2 : 1);
    const o = a.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const og = a.createGain(); env(og, t, 0.005, 0.05, 1.6); o.connect(og); og.connect(g); og.connect(dl); o.start(t); o.stop(t + 1.8);
  }, 700);
  music = M;
}
