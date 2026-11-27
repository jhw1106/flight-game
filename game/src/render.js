// Sky Courier — everything the player sees. A pseudo-3D chase view: the
// ground is drawn as depth slices projected from the plane's camera, the
// plane is a hand-drawn sprite banking with the roll, and the bottom strip
// is a lit instrument panel with altimeter, airspeed, compass, throttle and
// fuel. HUD numbers (altitude, speed, heading) stay on screen at all times.
import { CONFIG, PALETTE } from './config.js';
import { terrainColour, terrainHeight, terrainKind, ridgeHeight, headingDegrees, compassPoint } from './world.js';

const W = CONFIG.viewWidth;
const H = CONFIG.viewHeight;

// Project a world point into screen space. Returns null when behind the camera.
function project(wx, wy, wz, cam) {
  const dx = wx - cam.x;
  const dz = wz - cam.z;
  const sin = Math.sin(cam.heading);
  const cos = Math.cos(cam.heading);
  const fwd = dx * sin + dz * cos;
  if (fwd < 6) return null;
  const lat = dx * cos - dz * sin;
  return {
    x: W / 2 + (lat / fwd) * CONFIG.focal,
    y: cam.horizon + ((cam.h - wy) / fwd) * CONFIG.verticalScale,
    depth: fwd,
  };
}

function horizonY(pitch) {
  return H * 0.40 + pitch * 260;
}

function drawSky(ctx, cam, seed, time) {
  const g = ctx.createLinearGradient(0, 0, 0, cam.horizon + 60);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, cam.horizon + 60);

  // Sun, fixed to the north-west so it stays put as the plane turns.
  const sunAngle = -0.9; // radians from the camera heading
  const sx = W / 2 + Math.tan(sunAngle) * CONFIG.focal * 0.9;
  const sy = cam.horizon - 150;
  const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 130);
  glow.addColorStop(0, PALETTE.sunGlow);
  glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 140, sy - 140, 280, 280);
  ctx.fillStyle = PALETTE.sunCore;
  ctx.beginPath();
  ctx.arc(sx, sy, 26, 0, Math.PI * 2);
  ctx.fill();

  // Mountain ridge silhouette along the horizon.
  ctx.fillStyle = PALETTE.mountainFar;
  ctx.beginPath();
  ctx.moveTo(0, cam.horizon);
  for (let sx2 = 0; sx2 <= W; sx2 += 16) {
    const angle = cam.heading + Math.atan((sx2 - W / 2) / CONFIG.focal);
    ctx.lineTo(sx2, cam.horizon - ridgeHeight(angle, seed) * 0.55);
  }
  ctx.lineTo(W, cam.horizon);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.mountainNear;
  ctx.beginPath();
  ctx.moveTo(0, cam.horizon);
  for (let sx2 = 0; sx2 <= W; sx2 += 16) {
    const angle = cam.heading + Math.atan((sx2 - W / 2) / CONFIG.focal);
    ctx.lineTo(sx2, cam.horizon - ridgeHeight(angle + 1.7, seed) * 0.32);
  }
  ctx.lineTo(W, cam.horizon);
  ctx.closePath();
  ctx.fill();
  void time;
}

function drawClouds(ctx, cam, clouds) {
  const sorted = [...clouds].sort((a, b) => {
    const pa = project(a.x, a.y, a.z, cam);
    const pb = project(b.x, b.y, b.z, cam);
    return (pb?.depth ?? 0) - (pa?.depth ?? 0);
  });
  ctx.fillStyle = PALETTE.cloud;
  for (const c of sorted) {
    const p = project(c.x, c.y, c.z, cam);
    if (!p || p.x < -200 || p.x > W + 200) continue;
    const r = (c.s / p.depth) * CONFIG.focal * 0.5;
    if (r < 4) continue;
    ctx.globalAlpha = Math.min(0.95, 260 / p.depth + 0.35);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.38, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x - r * 0.55, p.y + r * 0.08, r * 0.6, r * 0.26, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x + r * 0.55, p.y + r * 0.08, r * 0.6, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGround(ctx, cam, seed) {
  // Depth slices, far to near, so nearer ground overdraws farther ground.
  const slices = [];
  let d = 14;
  while (d < CONFIG.farDepth) {
    const next = d * 1.10 + 2.5;
    slices.push([d, Math.min(next, CONFIG.farDepth)]);
    d = next;
  }
  const sin = Math.sin(cam.heading);
  const cos = Math.cos(cam.heading);
  for (let i = slices.length - 1; i >= 0; i--) {
    const [d0, d1] = slices[i];
    const dm = (d0 + d1) / 2;
    // Screen y of the slice's far and near edges (flat valley floor).
    const yFar = cam.horizon + (cam.h / d1) * CONFIG.verticalScale;
    const yNear = cam.horizon + (cam.h / d0) * CONFIG.verticalScale;
    if (yFar >= H) continue;
    const yTop = Math.max(0, yFar);
    const yBottom = Math.min(H, yNear);
    if (yBottom <= yTop) continue;
    for (let sx = 0; sx < W; sx += 8) {
      const lat = ((sx + 4 - W / 2) / CONFIG.focal) * dm;
      const wx = cam.x + dm * sin + lat * cos;
      const wz = cam.z + dm * cos - lat * sin;
      const h = terrainHeight(wx, wz, seed);
      // Where the valley wall rises, the ground band lifts toward the horizon.
      const lift = (h / dm) * CONFIG.verticalScale;
      ctx.fillStyle = terrainColour(terrainKind(wx, wz, seed));
      ctx.fillRect(sx, Math.max(0, yTop - lift), 8, Math.max(1, yBottom - yTop));
    }
  }
}

function drawRings(ctx, cam, rings, nextIndex) {
  const sorted = [...rings].sort((a, b) => {
    const pa = project(a.x, a.y, a.z, cam);
    const pb = project(b.x, b.y, b.z, cam);
    return (pb?.depth ?? 0) - (pa?.depth ?? 0);
  });
  for (const ring of sorted) {
    const p = project(ring.x, ring.y, ring.z, cam);
    if (!p) continue;
    const rx = (ring.radius / p.depth) * CONFIG.focal;
    if (rx < 3 || rx > 900) continue;
    const ry = rx * 0.92;
    // Guide pole down to the ground so the pilot can read the ring's height.
    const gp = project(ring.x, 0, ring.z, cam);
    if (gp) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gp.x, gp.y);
      ctx.lineTo(p.x, p.y + ry);
      ctx.stroke();
    }
    const isNext = ring.index === nextIndex;
    const colour = ring.passed ? PALETTE.ringDone : PALETTE.ring;
    ctx.save();
    ctx.shadowColor = ring.passed ? 'rgba(55, 214, 122, 0.8)' : PALETTE.ringGlow;
    ctx.shadowBlur = isNext ? 26 : 12;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(3, rx * 0.14);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // Inner chevron marks the next hoop to fly.
    if (isNext) {
      ctx.fillStyle = colour;
      ctx.font = `bold ${Math.max(13, Math.min(22, rx * 0.28))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`RING ${ring.index + 1} · ${Math.round(p.depth)} m`, p.x, p.y - ry - 12);
    }
  }
}

// The bush plane, seen from behind and above, banking with the roll.
function drawPlane(ctx, plane, time) {
  const cx = W / 2;
  const cy = H * 0.72 + Math.sin(time * 2.1) * 2.5;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.85);
  ctx.scale(1, 0.92);
  const body = PALETTE.planeCream;
  const red = PALETTE.planeRed;
  const dark = PALETTE.planeDark;

  // Main wings.
  ctx.fillStyle = body;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-96, -6);
  ctx.quadraticCurveTo(-96, -22, -70, -20);
  ctx.lineTo(70, -20);
  ctx.quadraticCurveTo(96, -22, 96, -6);
  ctx.lineTo(88, 4);
  ctx.lineTo(-88, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Red wingtips.
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-96, -6);
  ctx.quadraticCurveTo(-96, -22, -70, -20);
  ctx.lineTo(-70, 4);
  ctx.lineTo(-88, 4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(96, -6);
  ctx.quadraticCurveTo(96, -22, 70, -20);
  ctx.lineTo(70, 4);
  ctx.lineTo(88, 4);
  ctx.closePath();
  ctx.fill();

  // Fuselage, tapering toward the nose (up-screen, away from the camera).
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-16, 52);
  ctx.quadraticCurveTo(-20, -10, -11, -66);
  ctx.quadraticCurveTo(0, -76, 11, -66);
  ctx.quadraticCurveTo(20, -10, 16, 52);
  ctx.quadraticCurveTo(0, 60, -16, 52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Red cheatline down the fuselage.
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-13, 30);
  ctx.lineTo(-10, -40);
  ctx.lineTo(-4, -40);
  ctx.lineTo(-7, 30);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(13, 30);
  ctx.lineTo(10, -40);
  ctx.lineTo(4, -40);
  ctx.lineTo(7, 30);
  ctx.closePath();
  ctx.fill();
  // Cockpit windows.
  ctx.fillStyle = '#274b63';
  ctx.beginPath();
  ctx.ellipse(0, -34, 8.5, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tailplane.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-42, 44);
  ctx.lineTo(42, 44);
  ctx.lineTo(34, 56);
  ctx.lineTo(-34, 56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Vertical stabiliser.
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-6, 44);
  ctx.lineTo(0, 66);
  ctx.lineTo(6, 44);
  ctx.closePath();
  ctx.fill();
  // Navigation lights, glowing.
  ctx.save();
  ctx.shadowBlur = 12;
  ctx.shadowColor = '#ff3b30';
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(-94, -8, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = '#30ff88';
  ctx.fillStyle = '#30ff88';
  ctx.beginPath();
  ctx.arc(94, -8, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 62, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawDial(ctx, x, y, r, label, valueText, frac, colour) {
  ctx.save();
  ctx.fillStyle = PALETTE.dialFace;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Tick marks.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4));
    ctx.lineTo(x + Math.cos(a) * (r - 10), y + Math.sin(a) * (r - 10));
    ctx.stroke();
  }
  // Needle, lit.
  const a = -Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.save();
  ctx.shadowColor = colour;
  ctx.shadowBlur = 8;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12));
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r + 13);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(valueText, x, y + r + 29);
  ctx.restore();
}

function drawBar(ctx, x, y, w, h, label, frac, colour, valueText) {
  ctx.save();
  ctx.fillStyle = PALETTE.dialFace;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  const fh = Math.max(0, Math.min(1, frac)) * (h - 4);
  ctx.fillStyle = colour;
  ctx.fillRect(x + 2, y + h - 2 - fh, w - 4, fh);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h + 13);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(valueText, x + w / 2, y + h + 28);
  ctx.restore();
}

function drawInstruments(ctx, g) {
  const p = g.plane;
  const panelY = H - 104;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, panelY, W, 104);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, panelY);
  ctx.lineTo(W, panelY);
  ctx.stroke();

  const cy = panelY + 40;
  drawDial(ctx, 92, cy, 32, 'ALTITUDE', `${Math.round(p.alt)} m`, p.alt / 300, PALETTE.dialLit);
  drawDial(ctx, 218, cy, 32, 'AIRSPEED', `${Math.round(p.speed * 3.6)} km/h`, p.speed / 80, PALETTE.dialCyan);
  drawDial(ctx, 344, cy, 32, 'HEADING', `${Math.round(headingDegrees(p.heading))}° ${compassPoint(p.heading)}`, headingDegrees(p.heading) / 360, '#7dff9e');

  // Compass tape across the middle of the panel.
  const tapeX = 470;
  const tapeW = 380;
  ctx.save();
  ctx.beginPath();
  ctx.rect(tapeX, panelY + 12, tapeW, 30);
  ctx.clip();
  ctx.fillStyle = PALETTE.dialFace;
  ctx.fillRect(tapeX, panelY + 12, tapeW, 30);
  const deg = headingDegrees(p.heading);
  for (let d = Math.floor((deg - 60) / 15) * 15; d <= deg + 60; d += 15) {
    const dd = ((d % 360) + 360) % 360;
    const off = (dd - deg) * (tapeW / 120);
    const x = tapeX + tapeW / 2 + off;
    if (x < tapeX || x > tapeX + tapeW) continue;
    ctx.strokeStyle = dd % 90 === 0 ? '#fff' : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(x, panelY + 14);
    ctx.lineTo(x, panelY + (dd % 90 === 0 ? 34 : 26));
    ctx.stroke();
    if (dd % 90 === 0) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(['N', 'E', 'S', 'W'][Math.round(dd / 90) % 4], x, panelY + 40);
    }
  }
  ctx.restore();
  // Centre lubber line.
  ctx.strokeStyle = PALETTE.dialLit;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tapeX + tapeW / 2, panelY + 10);
  ctx.lineTo(tapeX + tapeW / 2, panelY + 44);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('COMPASS', tapeX + tapeW / 2, panelY + 58);

  // Throttle and fuel bars on the right.
  const barY = panelY + 14;
  drawBar(ctx, 920, barY, 26, 56, 'THROTTLE', p.throttle, PALETTE.dialLit, `${Math.round(p.throttle * 100)}%`);
  drawBar(ctx, 985, barY, 26, 56, 'FUEL', g.fuel / 100, g.fuel < 25 ? '#ff5a4e' : '#7dff9e', `${Math.round(g.fuel)}%`);

  // Status lights: flaps, stall, gear-down hint.
  const lx = 1080;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  const lights = [
    ['FLAPS', p.flaps, PALETTE.dialCyan],
    ['STALL', p.stalled, '#ff5a4e'],
    ['AIRBORNE', p.airborne, '#7dff9e'],
  ];
  lights.forEach(([label, on, colour], i) => {
    const y = panelY + 26 + i * 26;
    ctx.save();
    if (on && !(label === 'STALL' && Math.floor(g.time * 4) % 2 === 0)) {
      ctx.shadowColor = colour;
      ctx.shadowBlur = 10;
    }
    ctx.fillStyle = on ? colour : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(lx, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = on ? '#fff' : PALETTE.hudDim;
    ctx.fillText(label, lx + 12, y + 4);
  });
}

function drawHud(ctx, g) {
  const p = g.plane;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  // Top-left: the three numbers the bounty asks for, always visible.
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('ALT', 20, 30);
  ctx.fillText('SPD', 150, 30);
  ctx.fillText('HDG', 280, 30);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = PALETTE.hudText;
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 6;
  ctx.fillText(`${Math.round(p.alt)} m`, 20, 62);
  ctx.fillText(`${Math.round(p.speed * 3.6)}`, 150, 62);
  ctx.fillText(`${String(Math.round(headingDegrees(p.heading))).padStart(3, '0')}°`, 280, 62);
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('km/h', 222, 62);

  // Top-centre: score and rings.
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('SCORE', W / 2, 30);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText(String(g.score), W / 2, 62);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = g.ringsPassed >= 6 ? '#7dff9e' : PALETTE.hudDim;
  const next = g.rings[g.nextRing];
  const dist = next ? Math.round(Math.hypot(next.x - p.x, next.y - p.alt, next.z - p.z)) : 0;
  ctx.fillText(
    g.ringsPassed >= 6 ? 'ALL RINGS CLEARED — LAND ON THE RUNWAY' : `RINGS ${g.ringsPassed}/6 · NEXT ${dist} m`,
    W / 2, 86,
  );

  // Top-right: timer and fuel.
  ctx.textAlign = 'right';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = g.timeLeft < 60 ? '#ffb02e' : PALETTE.hudDim;
  ctx.fillText('TIME', W - 20, 30);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = g.timeLeft < 60 ? '#ff5a4e' : PALETTE.hudText;
  const t = Math.max(0, Math.ceil(g.timeLeft));
  ctx.fillText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, W - 20, 62);
  ctx.restore();

  // Next-ring steering arrow under the top bar.
  if (next && g.screen === 'play') {
    const targetHeading = Math.atan2(next.x - p.x, next.z - p.z);
    let err = targetHeading - p.heading;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    const ax = W / 2 + Math.max(-260, Math.min(260, err * 320));
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = PALETTE.ring;
    ctx.beginPath();
    ctx.moveTo(ax, 108);
    ctx.lineTo(ax - 12, 124);
    ctx.lineTo(ax - 5, 124);
    ctx.lineTo(ax - 5, 136);
    ctx.lineTo(ax + 5, 136);
    ctx.lineTo(ax + 5, 124);
    ctx.lineTo(ax + 12, 124);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawMessage(ctx, g) {
  if (!g.message || g.messageTime <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, g.messageTime * 2);
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 10;
  ctx.fillText(g.message, W / 2, 200);
  if (g.subMessage) {
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(g.subMessage, W / 2, 232);
  }
  ctx.restore();
}

function drawButton(ctx, g, id, x, y, w, h, label) {
  g.ui.buttons.push({ id, x, y, w, h });
  ctx.save();
  ctx.fillStyle = '#ffb02e';
  ctx.strokeStyle = '#7a4d00';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#231a05';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

function drawTitle(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 16, 28, 0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 14;
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('SKY COURIER', W / 2, 168);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('A bush-plane courier run down the valley', W / 2, 212);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  const lines = [
    'Thread all six glowing rings, then land on the far runway.',
    '↑ ↓ pitch · ← → bank and turn · W / S throttle · Space flaps (brake)',
    'Mouse: drag the sky to steer. Watch fuel and the clock — stalling ends the run.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 268 + i * 32));
  if (g.best > 0) {
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#7dff9e';
    ctx.fillText(`Best score: ${g.best}`, W / 2, 386);
  }
  drawButton(ctx, g, 'start', W / 2 - 130, 420, 260, 64, 'START FLYING');
  ctx.font = '16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText('or press Enter', W / 2, 512);
  ctx.restore();
}

function drawPause(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 16, 28, 0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('PAUSED', W / 2, 300);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Press P to keep flying', W / 2, 348);
  drawButton(ctx, g, 'resume', W / 2 - 110, 390, 220, 56, 'RESUME');
  ctx.restore();
}

function drawEnd(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 16, 28, 0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  const win = g.result === 'landed';
  ctx.fillStyle = win ? '#7dff9e' : '#ff8a7a';
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText(win ? 'DELIVERED!' : g.endTitle, W / 2, 220);
  ctx.fillStyle = '#fff';
  ctx.font = '22px sans-serif';
  ctx.fillText(g.endLine, W / 2, 268);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(`Score ${g.score} · Rings ${g.ringsPassed}/6`, W / 2, 330);
  if (g.best > 0) {
    ctx.font = '20px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(`Best score: ${g.best}`, W / 2, 366);
  }
  drawButton(ctx, g, 'restart', W / 2 - 110, 410, 220, 60, 'FLY AGAIN');
  ctx.font = '16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText('or press R', W / 2, 500);
  ctx.restore();
}

// Draw one frame of the game. g.ui.buttons is rebuilt every frame.
export function drawGame(ctx, g) {
  g.ui.buttons.length = 0;
  const p = g.plane;
  const cam = {
    x: p.x,
    z: p.z,
    h: p.alt + CONFIG.eyeHeight,
    heading: p.heading,
    horizon: horizonY(p.pitch),
  };
  drawSky(ctx, cam, g.seed, g.time);
  drawClouds(ctx, cam, g.clouds);
  drawGround(ctx, cam, g.seed);
  drawRings(ctx, cam, g.rings, g.nextRing);
  drawPlane(ctx, p, g.time);
  drawHud(ctx, g);
  drawInstruments(ctx, g);
  drawMessage(ctx, g);
  if (g.screen === 'title') drawTitle(ctx, g);
  else if (g.screen === 'pause') drawPause(ctx, g);
  else if (g.screen === 'end') drawEnd(ctx, g);
}
