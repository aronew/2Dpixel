// Keyboard + gamepad. Actions: left right up down jump attack dash spell bow grapple map pause interact.
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyZ: 'jump', KeyJ: 'attack', KeyX: 'attack', KeyK: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash', KeyC: 'dash',
  KeyL: 'spell', KeyF: 'spell', KeyI: 'bow', KeyV: 'bow', KeyE: 'grapple', KeyU: 'grapple', KeyM: 'map', Tab: 'map', Escape: 'pause', KeyP: 'pause', KeyR: 'focus', KeyQ: 'focus', Enter: 'confirm',
};
export class Input {
  constructor() {
    this.down = new Set(); this.pressed = new Set(); this.released = new Set(); this.pad = null; this.prevPad = new Set(); this.anyKey = false;
    addEventListener('keydown', (e) => { const a = KEYMAP[e.code]; this.anyKey = true; if (a) { if (!this.down.has(a)) this.pressed.add(a); this.down.add(a); e.preventDefault(); } });
    addEventListener('keyup', (e) => { const a = KEYMAP[e.code]; if (a) { this.down.delete(a); this.released.add(a); } });
    addEventListener('blur', () => this.down.clear());
  }
  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; const p = pads && [...pads].find((x) => x);
    const now = new Set();
    if (p) {
      const b = (i) => p.buttons[i] && p.buttons[i].pressed; const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      if (ax < -0.4 || b(14)) now.add('left'); if (ax > 0.4 || b(15)) now.add('right'); if (ay < -0.5 || b(12)) now.add('up'); if (ay > 0.5 || b(13)) now.add('down');
      if (b(0)) now.add('jump'); if (b(2)) now.add('attack'); if (b(1)) now.add('dash'); if (b(3)) now.add('spell'); if (b(4)) now.add('bow'); if (b(5)) now.add('grapple'); if (b(7)) now.add('focus'); if (b(8)) now.add('map'); if (b(9)) now.add('pause');
      for (const a of now) if (!this.prevPad.has(a)) { this.pressed.add(a); this.anyKey = true; }
      for (const a of this.prevPad) if (!now.has(a)) this.released.add(a);
    }
    this.padDown = now; this.prevPad = now;
  }
  held(a) { return this.down.has(a) || (this.padDown && this.padDown.has(a)); }
  hit(a) { return this.pressed.has(a); }
  up(a) { return this.released.has(a); }
  endFrame() { this.pressed.clear(); this.released.clear(); }
  consume(a) { this.pressed.delete(a); }
}
