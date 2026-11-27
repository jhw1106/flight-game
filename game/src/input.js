// Sky Courier — keyboard and mouse input. Arrows / WASD pitch and roll,
// W/S or Shift/Ctrl throttle, Space flaps (brake), P pause, R restart.
// Mouse: click-drag on the sky steers the plane; clicks hit the on-screen
// buttons (title, pause and game-over screens draw their own buttons).
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed since last poll (edge-triggered)
    this.drag = null; // {x0, y0, x, y} while the pointer drags on the canvas
    this.click = null; // {x, y} of the last click, consumed by the game
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.drag = null;
    });

    canvas.addEventListener('pointerdown', (e) => {
      const p = this.toGame(e);
      this.drag = { x0: p.x, y0: p.y, x: p.x, y: p.y };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.drag) {
        const p = this.toGame(e);
        this.drag.x = p.x;
        this.drag.y = p.y;
      }
    });
    const endDrag = (e) => {
      if (this.drag) {
        const p = this.toGame(e);
        const moved = Math.hypot(p.x - this.drag.x0, p.y - this.drag.y0);
        if (moved < 8) this.click = { x: p.x, y: p.y };
        this.drag = null;
      }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', () => { this.drag = null; });
  }

  // Convert a pointer event to logical canvas coordinates.
  toGame(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * this.canvas.width,
      y: ((e.clientY - r.top) / r.height) * this.canvas.height,
    };
  }

  down(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  // True once for the frame after the key went down.
  hit(...codes) {
    return codes.some((c) => this.pressed.has(c));
  }

  // Pitch command: -1 (nose down) .. +1 (nose up). Arrows only — W/S is throttle.
  pitchAxis() {
    let v = 0;
    if (this.down('ArrowUp')) v += 1;
    if (this.down('ArrowDown')) v -= 1;
    if (this.drag) v += Math.max(-1, Math.min(1, (this.drag.y0 - this.drag.y) / 120));
    return Math.max(-1, Math.min(1, v));
  }

  // Throttle command: +1 faster (W / Shift), -1 slower (S / Ctrl).
  throttleAxis() {
    let v = 0;
    if (this.down('KeyW', 'ShiftLeft', 'ShiftRight')) v += 1;
    if (this.down('KeyS', 'ControlLeft', 'ControlRight')) v -= 1;
    return v;
  }

  // Roll command: -1 (bank left) .. +1 (bank right).
  rollAxis() {
    let v = 0;
    if (this.down('ArrowLeft', 'KeyA')) v -= 1;
    if (this.down('ArrowRight', 'KeyD')) v += 1;
    if (this.drag) v += Math.max(-1, Math.min(1, (this.drag.x - this.drag.x0) / 120));
    return Math.max(-1, Math.min(1, v));
  }

  throttleUp() {
    return this.throttleAxis() > 0;
  }

  throttleDown() {
    return this.throttleAxis() < 0;
  }

  flaps() {
    return this.down('Space');
  }

  consumeClick() {
    const c = this.click;
    this.click = null;
    return c;
  }

  endFrame() {
    this.pressed.clear();
  }
}
