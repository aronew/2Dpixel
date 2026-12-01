// Keyboard + mouse + gamepad twin-stick input.
export class Input {
  constructor(el, toNative) {
    this.keys = new Set(); this.mouse = { x: 320, y: 180, down: false, rdown: false }; this.pressed = new Set();
    this.toNative = toNative; this.usingPad = false;
    addEventListener('keydown', (e) => { if (!this.keys.has(e.code)) this.pressed.add(e.code); this.keys.add(e.code); this.usingPad = false; if (['Space', 'Tab'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    el.addEventListener('mousemove', (e) => { const p = this.toNative(e.clientX, e.clientY); this.mouse.x = p.x; this.mouse.y = p.y; this.usingPad = false; });
    el.addEventListener('mousedown', (e) => { if (e.button === 0) this.mouse.down = true; if (e.button === 2) { this.mouse.rdown = true; this.pressed.add('Mouse2'); } });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; if (e.button === 2) this.mouse.rdown = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // losing focus means we will never see the key-up: let go of everything
    const release = () => { this.keys.clear(); this.pressed.clear(); this.mouse.down = false; this.mouse.rdown = false; };
    addEventListener('blur', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  }
  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    this.pad = null;
    for (const p of pads) if (p && p.connected) { this.pad = p; break; }
    if (this.pad) {
      const a = this.pad.axes; const dz = (v) => (Math.abs(v) < 0.2 ? 0 : v);
      if (Math.abs(a[0]) + Math.abs(a[1]) + Math.abs(a[2] || 0) + Math.abs(a[3] || 0) > 0.5) this.usingPad = true;
      this.padMove = { x: dz(a[0]), y: dz(a[1]) }; this.padAim = { x: dz(a[2] || 0), y: dz(a[3] || 0) };
      const b = this.pad.buttons; const was = this.padPrev || [];
      this.padFire = (b[7] && b[7].pressed) || Math.hypot(this.padAim.x, this.padAim.y) > 0.5;
      this.padDash = (b[5] && b[5].pressed && !was[5]) || (b[0] && b[0].pressed && !was[0]);
      this.padMelee = (b[2] && b[2].pressed && !was[2]) || (b[6] && b[6].pressed && !was[6]);
      this.padPrev = b.map((x) => x.pressed);
    }
  }
  move() {
    if (this.usingPad && this.pad) return this.padMove;
    let x = 0, y = 0; const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1; if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y -= 1; if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
    const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l };
  }
  dash() { const d = this.pressed.has('Space') || this.pressed.has('ShiftLeft') || (this.usingPad && this.padDash); return d; }
  melee() { return this.pressed.has('Mouse2') || this.pressed.has('KeyV') || (this.usingPad && this.padMelee); }
  fire() { return this.usingPad ? this.padFire : this.mouse.down; }
  endFrame() { this.pressed.clear(); }
}
