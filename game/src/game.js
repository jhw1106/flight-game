// Sky Courier — the game itself: screens, scoring, missions, messages and
// the deterministic screenshot presets (?shot=start|play|ring|end&seed=1).
import { CONFIG } from './config.js';
import { buildClouds, buildRings } from './world.js';
import { freshPlane, stepFlight, crossedRing } from './physics.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { drawGame } from './render.js';

export class SkyCourier {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new Input(canvas);
    this.sound = new Sound();
    this.ui = { buttons: [] };
    this.seed = 1;
    this.best = 0;
    try {
      this.best = Number(window.localStorage.getItem('sky-courier-best') ?? 0) || 0;
    } catch { /* private mode — best score just stays in memory */ }
    this.resetRun();
    this.screen = 'title';
    this.time = 0; // wall-clock seconds since boot, drives clouds and bob
    this.message = '';
    this.subMessage = '';
    this.messageTime = 0;
    this.beepTimer = 0;
  }

  resetRun() {
    this.plane = freshPlane();
    this.rings = buildRings(this.seed);
    this.clouds = buildClouds(this.seed);
    this.nextRing = 0;
    this.ringsPassed = 0;
    this.score = 0;
    this.fuel = CONFIG.startFuel;
    this.timeLeft = CONFIG.timeLimit;
    this.result = null;
    this.endTitle = '';
    this.endLine = '';
    this.message = '';
    this.subMessage = '';
    this.messageTime = 0;
    this.prevPos = { x: this.plane.x, z: this.plane.z };
    this.landedAt = null;
  }

  // Deterministic scenes for screenshots: ?shot=start|play|ring|end&seed=1
  applyShot(shot) {
    if (shot === 'start') {
      this.screen = 'title';
      this.demoFly();
    } else if (shot === 'play') {
      this.screen = 'play';
      this.plane.x = -60;
      this.plane.z = 1180;
      this.plane.alt = 88;
      this.plane.heading = 0.12;
      this.plane.speed = 48;
      this.plane.throttle = 0.7;
      this.plane.airborne = true;
      this.ringsPassed = 1;
      this.rings[0].passed = true;
      this.nextRing = 1;
      this.score = 120;
      this.showMessage('RING 1 CLEARED', 'Next ring 320 m ahead');
    } else if (shot === 'ring') {
      this.screen = 'play';
      this.plane.x = 108;
      this.plane.z = 1330;
      this.plane.alt = 92;
      this.plane.heading = 0.05;
      this.plane.speed = 52;
      this.plane.throttle = 0.75;
      this.plane.airborne = true;
      this.ringsPassed = 1;
      this.rings[0].passed = true;
      this.nextRing = 1;
      this.score = 120;
      this.showMessage('RING 2 AHEAD', 'Thread the hoop!');
    } else if (shot === 'end') {
      this.screen = 'end';
      this.result = 'landed';
      this.endTitle = 'DELIVERED!';
      this.endLine = 'Smooth touchdown on runway B — the mail is through.';
      this.plane.x = 0;
      this.plane.z = 5620;
      this.plane.alt = 0;
      this.plane.heading = 0;
      this.plane.speed = 0;
      this.plane.airborne = false;
      this.plane.ground = true;
      this.ringsPassed = 6;
      this.rings.forEach((r) => { r.passed = true; });
      this.nextRing = 6;
      this.score = 1420;
      this.timeLeft = 96;
      this.fuel = 41;
    }
  }

  // The title screen flies a slow demo pass over the valley as its backdrop.
  demoFly() {
    this.plane.x = -40;
    this.plane.z = 900;
    this.plane.alt = 95;
    this.plane.heading = 0.1;
    this.plane.speed = 42;
    this.plane.throttle = 0.6;
    this.plane.airborne = true;
    this.plane.roll = 0.08;
  }

  showMessage(text, sub = '') {
    this.message = text;
    this.subMessage = sub;
    this.messageTime = 2.6;
  }

  startRun() {
    this.resetRun();
    this.screen = 'play';
    this.showMessage('TAKE OFF!', 'Full throttle, then pull up past 24 m/s');
    this.sound.unlock();
  }

  endRun(result, title, line) {
    this.screen = 'end';
    this.result = result;
    this.endTitle = title;
    this.endLine = line;
    if (this.score > this.best) {
      this.best = this.score;
      try {
        window.localStorage.setItem('sky-courier-best', String(this.best));
      } catch { /* ignore */ }
    }
  }

  // One frame. dt is seconds (clamped).
  update(dt) {
    this.time += dt;
    if (this.messageTime > 0) this.messageTime -= dt;

    // Title screen: keep the demo plane drifting down the valley.
    if (this.screen === 'title') {
      this.demoFly();
      const p = this.plane;
      p.z += p.speed * dt;
      if (p.z > 5200) p.z = 800;
      this.clouds.forEach((c) => { c.x += c.drift * dt; });
      this.handleButtons();
      if (this.input.hit('Enter', 'Space')) this.startRun();
      this.input.endFrame();
      return;
    }

    if (this.screen === 'pause') {
      this.handleButtons();
      if (this.input.hit('KeyP', 'Escape', 'Enter')) this.screen = 'play';
      this.input.endFrame();
      return;
    }

    if (this.screen === 'end') {
      this.handleButtons();
      if (this.input.hit('KeyR', 'Enter', 'Space')) this.startRun();
      this.input.endFrame();
      return;
    }

    // Playing.
    if (this.input.hit('KeyP', 'Escape')) {
      this.screen = 'pause';
      this.input.endFrame();
      return;
    }
    if (this.input.hit('KeyM')) {
      const muted = this.sound.toggleMute();
      this.showMessage(muted ? 'SOUND OFF' : 'SOUND ON');
    }
    this.sound.unlock();

    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.sound.crash();
      this.endRun('time', 'OUT OF TIME', 'The sun set on the valley before the mail arrived.');
      this.input.endFrame();
      return;
    }

    const p = this.plane;
    this.prevPos = { x: p.x, z: p.z };
    const events = stepFlight(p, this.input, dt, this.seed);
    this.fuel = p.fuel;
    this.clouds.forEach((c) => { c.x += c.drift * dt; });
    this.sound.engine(p.throttle, p.speed, p.airborne);

    if (events.tookOff) this.showMessage('AIRBORNE!', 'Climb and find ring 1');
    if (events.stalled) {
      this.showMessage('STALL!', 'Nose down, full throttle!');
      this.beepTimer -= dt;
      if (this.beepTimer <= 0) {
        this.sound.beep();
        this.beepTimer = 0.35;
      }
    }

    // Ring crossings.
    const ring = this.rings[this.nextRing];
    if (ring && crossedRing(p, this.prevPos, ring)) {
      ring.passed = true;
      this.ringsPassed++;
      this.nextRing++;
      const bonus = Math.round(20 + p.speed * 0.5);
      this.score += CONFIG.ringScore + bonus;
      this.sound.ring();
      if (this.nextRing >= this.rings.length) {
        this.showMessage('ALL RINGS CLEARED!', 'Now land on the far runway');
      } else {
        this.showMessage(`RING ${this.ringsPassed} CLEARED!`, `+${CONFIG.ringScore + bonus} points`);
      }
    }

    if (events.landed) {
      this.sound.thud();
      this.landedAt = p.z > 5000 ? 'B' : 'A';
      if (this.landedAt === 'B') {
        const fuelBonus = Math.round(this.fuel * 2);
        const timeBonus = Math.round(this.timeLeft);
        const ringBonus = this.ringsPassed * 50;
        this.score += CONFIG.landingScore + fuelBonus + timeBonus + ringBonus;
        this.endRun('landed', 'DELIVERED!', `Smooth touchdown on runway B — the mail is through. +${CONFIG.landingScore} landing, +${fuelBonus} fuel, +${timeBonus} time.`);
      } else {
        this.endRun('landed-short', 'LANDED SHORT', 'You put her down on the departure strip — the mail never left the valley.');
      }
      this.input.endFrame();
      return;
    }

    if (events.crashed) {
      this.sound.crash();
      const reason = p.stalled ? 'You stalled into the valley floor.' : 'You hit the terrain.';
      this.endRun('crashed', 'CRASHED', `${reason} Rings cleared: ${this.ringsPassed}/6.`);
      this.input.endFrame();
      return;
    }

    // Fuel exhaustion while airborne ends in a glide to whatever is below.
    if (this.fuel <= 0 && p.airborne && p.speed < 12 && p.alt > 30) {
      this.showMessage('OUT OF FUEL', 'Glide her down — anywhere flat!');
    }

    this.input.endFrame();
  }

  handleButtons() {
    const click = this.input.consumeClick();
    if (!click) return;
    for (const b of this.ui.buttons) {
      if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
        if (b.id === 'start' || b.id === 'restart') this.startRun();
        else if (b.id === 'resume') this.screen = 'play';
      }
    }
  }

  render() {
    drawGame(this.ctx, this);
  }

  // The play-test and screenshot hooks: a plain snapshot of the live state.
  snapshot() {
    const p = this.plane;
    const next = this.rings[this.nextRing];
    return {
      screen: this.screen,
      x: Math.round(p.x),
      z: Math.round(p.z),
      alt: Math.round(p.alt),
      speed: Math.round(p.speed * 10) / 10,
      heading: Math.round(p.heading * 100) / 100,
      throttle: Math.round(p.throttle * 100) / 100,
      fuel: Math.round(this.fuel),
      airborne: p.airborne,
      stalled: p.stalled,
      score: this.score,
      ringsPassed: this.ringsPassed,
      nextRing: this.nextRing,
      nextRingDist: next ? Math.round(Math.hypot(next.x - p.x, next.y - p.alt, next.z - p.z)) : null,
      timeLeft: Math.round(this.timeLeft),
      result: this.result,
    };
  }
}
