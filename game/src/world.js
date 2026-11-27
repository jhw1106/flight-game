// Sky Courier — the valley the game flies in. Everything is a pure function
// of world coordinates and the seed, so the terrain is identical every run.
//
// Layout (metres, +z is north, the direction the sortie flies):
//   runway A (departure)  z = -260 .. 60, centred on x = 0, pointing north.
//   the ring course       z = 700 .. 4900, weaving across the valley
//   runway B (arrival)    z = 5400 .. 5800, centred on x = 0
//   a river winds down the west side, a dirt road runs down the east side,
//   patchwork fields fill the valley floor, forest and mountains ring it.
import { CONFIG, PALETTE } from './config.js';
import { hash2, noise1, smooth } from './random.js';

export const RUNWAY_A = { x: 0, z0: -260, z1: 60, width: 30 };
export const RUNWAY_B = { x: 0, z0: 5400, z1: 5800, width: 34 };
export const RING_Z = [700, 1500, 2300, 3100, 3900, 4700];
export const RING_X = [-140, 120, -190, 150, -80, 60];
export const RING_ALT = [70, 95, 80, 115, 90, 70];

// The river's centreline wanders west of the course.
export function riverCentreX(z) {
  return -420 + 130 * noise1(z / 900, 7) - 60 * noise1(z / 340, 21);
}

// The dirt road runs down the east side of the valley.
export function roadCentreX(z) {
  return 380 + 90 * noise1(z / 1100, 13);
}

// Ground height in metres. The valley floor is flat; mountains rise beyond
// the valley walls and at the far north end, so the course stays flyable.
export function terrainHeight(x, z, seed) {
  const wall = Math.max(0, (Math.abs(x) - 640) / 260);
  const north = Math.max(0, (z - 5900) / 300);
  const south = Math.max(0, (-z - 420) / 300);
  const rough = 0.55 + 0.45 * hash2(Math.floor(x / 90), Math.floor(z / 90), seed);
  const h = Math.max(wall * wall, north * north, south * south) * 260 * rough;
  return h;
}

// What the ground looks like at a point. Returns a palette key.
export function terrainKind(x, z, seed) {
  // Arrival and departure runways, with centreline dashes.
  for (const r of [RUNWAY_A, RUNWAY_B]) {
    if (z >= r.z0 && z <= r.z1 && Math.abs(x - r.x) <= r.width / 2) {
      const along = z - r.z0;
      if (Math.abs(x - r.x) < 1.6 && Math.floor(along / 26) % 2 === 0) return 'runwayMark';
      if (Math.abs(Math.abs(x - r.x) - r.width / 2) < 1.2) return 'runwayMark';
      return 'runway';
    }
  }
  // River band.
  if (Math.abs(x - riverCentreX(z)) < 26) return 'river';
  // Dirt road band.
  if (Math.abs(x - roadCentreX(z)) < 7) return 'road';
  // Forest belts hug the valley walls.
  if (Math.abs(x) > 560 && Math.abs(x) < 660) return 'forest';
  // Patchwork fields, one colour per 130 m cell.
  const cell = hash2(Math.floor(x / 130), Math.floor(z / 130), seed);
  if (cell < 0.34) return 'fieldGreen';
  if (cell < 0.55) return 'fieldLight';
  if (cell < 0.72) return 'fieldGold';
  if (cell < 0.86) return 'fieldDark';
  return 'fieldGreen';
}

export function terrainColour(kind) {
  return PALETTE[kind] ?? PALETTE.fieldGreen;
}

// The six rings of the course, built from the seed.
export function buildRings(seed) {
  return RING_Z.map((z, i) => ({
    index: i,
    x: RING_X[i],
    z,
    y: RING_ALT[i],
    radius: CONFIG.ringRadius,
    passed: false,
    // A gentle wobble so no two seeded valleys fly quite the same.
    sway: (hash2(i, 3, seed) - 0.5) * 12,
  }));
}

// Mountain ridge silhouette height (pixels above the horizon) for a given
// absolute compass angle, so the horizon never looks empty.
export function ridgeHeight(angle, seed) {
  const n = noise1(angle * 2.4, 31) * 0.65 + noise1(angle * 7.1, 47) * 0.35;
  return 18 + n * 95;
}

// Drifting clouds: fixed world positions, drawn as billboards.
export function buildClouds(seed) {
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    const x = (hash2(i, 11, seed) - 0.5) * 2600;
    const z = -400 + hash2(i, 23, seed) * 6600;
    const y = 240 + hash2(i, 37, seed) * 160;
    const s = 60 + hash2(i, 41, seed) * 110;
    clouds.push({ x, z, y, s, drift: 1.5 + hash2(i, 53, seed) * 2.5 });
  }
  return clouds;
}

// A point is "on a runway" when it lies on either strip.
export function runwayAt(x, z) {
  for (const r of [RUNWAY_A, RUNWAY_B]) {
    if (z >= r.z0 && z <= r.z1 && Math.abs(x - r.x) <= r.width / 2) return r;
  }
  return null;
}

// Compass helpers: heading 0 is north (+z), clockwise positive.
export function headingDegrees(heading) {
  return ((heading * 180) / Math.PI % 360 + 360) % 360;
}

export function compassPoint(heading) {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[Math.round(headingDegrees(heading) / 45) % 8];
}

// Shortest signed turn from one heading to another, in radians.
export function headingError(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
