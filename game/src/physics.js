// Sky Courier — the arcade flight model. One step() per frame moves the
// plane: throttle sets a target speed, pitch trades speed for altitude,
// bank turns the heading, and the wing stalls below stall speed.
import { CONFIG } from './config.js';
import { terrainHeight, runwayAt } from './world.js';

// A fresh plane sitting on runway A, ready to roll.
export function freshPlane() {
  return {
    x: 0,
    z: -160, // mid-runway A
    alt: 0, // metres above the ground (terrain is 0 there)
    heading: 0, // north, down the valley
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: CONFIG.startFuel,
    flaps: false,
    airborne: false,
    stalled: false,
    stallTime: 0,
    ground: true,
  };
}

// Step the flight model by dt seconds. Returns events the game reacts to:
// { tookOff, landed, crashed, stalled }.
export function stepFlight(p, input, dt, seed) {
  const events = { tookOff: false, landed: false, crashed: false, stalled: false };
  const groundH = terrainHeight(p.x, p.z, seed);

  // Throttle: W/Shift up, S/Ctrl down, eased toward the command.
  const thr = input.throttleAxis();
  p.throttle = Math.max(0, Math.min(1, p.throttle + thr * dt * 0.7));
  p.flaps = input.flaps();

  // Pitch and roll ease toward the commanded attitude.
  const pitchTarget = input.pitchAxis() * CONFIG.maxPitch;
  const rollTarget = input.rollAxis() * CONFIG.maxRoll;
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, CONFIG.pitchRate * dt * 2.2);
  p.roll += (rollTarget - p.roll) * Math.min(1, CONFIG.rollRate * dt * 2.2);

  // Bank turns the heading; the turn tightens with speed.
  const turnRate = (CONFIG.gravity * Math.tan(p.roll)) / Math.max(18, p.speed);
  p.heading += turnRate * dt;

  // Speed chases the throttle's target; drag grows with flaps and climb.
  let target = p.throttle * CONFIG.maxSpeed;
  if (p.flaps) target *= 0.62;
  target -= Math.max(0, Math.sin(p.pitch)) * 26; // climbing costs speed
  target += Math.max(0, -Math.sin(p.pitch)) * 12; // diving gains speed
  p.speed += (target - p.speed) * Math.min(1, (CONFIG.accel / 40) * dt * 2.4);
  p.speed = Math.max(0, p.speed);

  // Fuel burns with throttle; empty tanks mean gliding only.
  if (p.throttle > 0 && p.fuel > 0) {
    p.fuel = Math.max(0, p.fuel - CONFIG.fuelBurn * (0.35 + p.throttle) * dt);
    if (p.fuel <= 0) p.throttle = 0;
  }

  // Lift: above stall speed the wing flies and pitch becomes climb.
  const wasAirborne = p.airborne;
  p.stalled = p.speed < CONFIG.stallSpeed && p.alt > 4;
  if (p.stalled) {
    p.stallTime += dt;
    if (p.stallTime > 0.4) events.stalled = true;
  } else {
    p.stallTime = 0;
  }

  if (!p.airborne) {
    // Rolling on the ground: only rotate once fast enough.
    if (p.speed > 24 && p.pitch > 0.08) {
      p.airborne = true;
      events.tookOff = true;
    }
  }
  if (p.airborne) {
    let climb = p.speed * Math.sin(p.pitch) * CONFIG.climbEfficiency;
    if (p.stalled) climb = -14; // a stalled wing sinks fast
    p.alt += climb * dt;
  }

  // Move across the ground.
  p.x += Math.sin(p.heading) * p.speed * dt;
  p.z += Math.cos(p.heading) * p.speed * dt;

  // Ground contact.
  const clearance = p.alt - groundH;
  if (clearance <= 0) {
    p.alt = groundH;
    const strip = runwayAt(p.x, p.z);
    const gentle =
      strip &&
      p.speed <= CONFIG.landingSpeedMax &&
      Math.abs(p.pitch) <= CONFIG.landingPitchMax &&
      Math.abs(p.roll) <= CONFIG.landingRollMax;
    if (p.airborne && gentle) {
      events.landed = true;
      p.airborne = false;
      p.ground = true;
    } else if (p.airborne) {
      events.crashed = true;
    } else {
      // Still rolling on the runway: bleed speed with flaps, stop at rest.
      p.ground = true;
      if (p.flaps) p.speed = Math.max(0, p.speed - 22 * dt);
      else p.speed = Math.max(0, p.speed - 3 * dt);
      if (p.speed < 0.5) p.speed = 0;
    }
    if (events.crashed) p.airborne = false;
  } else {
    p.ground = false;
  }
  void wasAirborne;
  return events;
}

// Distance from the plane to a ring centre (metres, 3D).
export function distanceToRing(p, ring) {
  const dx = p.x - ring.x;
  const dy = p.alt - ring.y;
  const dz = p.z - ring.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// True when the plane threads the hoop: close to the ring plane and inside
// its radius, while moving roughly along the course.
export function crossedRing(p, prev, ring) {
  const before = prev.z - ring.z;
  const after = p.z - ring.z;
  if (before === 0 || Math.sign(before) === Math.sign(after)) return false;
  const dx = p.x - ring.x;
  const dy = p.alt - ring.y;
  return Math.hypot(dx, dy) <= ring.radius;
}
