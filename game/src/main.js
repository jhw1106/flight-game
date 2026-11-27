// Sky Courier — boot. Scales the 1280x720 canvas to the window, reads the
// deterministic screenshot preset from the URL (?shot=start|play|ring|end),
// and runs the frame loop. The live game is exposed as window.__sky for
// play-testing: { game, snapshot(), start(), state }.
import { CONFIG } from './config.js';
import { SkyCourier } from './game.js';

const canvas = document.getElementById('game');
canvas.width = CONFIG.viewWidth;
canvas.height = CONFIG.viewHeight;

const game = new SkyCourier(canvas);

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 1);
if (Number.isFinite(seed) && seed > 0) game.seed = Math.floor(seed);
const shot = params.get('shot');
if (shot) {
  game.resetRun();
  game.applyShot(shot);
  // Screenshot scenes render one frame immediately so a headless capture
  // never catches a blank first paint.
  game.render();
}

window.__sky = {
  game,
  snapshot: () => game.snapshot(),
  start: () => game.startRun(),
};

function fitCanvas() {
  const scale = Math.min(
    window.innerWidth / CONFIG.viewWidth,
    window.innerHeight / CONFIG.viewHeight,
  );
  canvas.style.width = `${Math.floor(CONFIG.viewWidth * scale)}px`;
  canvas.style.height = `${Math.floor(CONFIG.viewHeight * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  game.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
