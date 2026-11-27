// Sky Courier — shared tuning constants.
// A bush-plane courier run: thread six glowing rings down the valley, then
// put the plane down on the far runway before fuel or daylight runs out.
export const CONFIG = {
  // Canvas the game draws in (logical pixels; the page scales it to fit).
  viewWidth: 1280,
  viewHeight: 720,

  // Flight model.
  maxSpeed: 72, // m/s at full throttle, level flight
  cruiseSpeed: 46,
  stallSpeed: 19, // below this the wing stops flying
  maxPitch: 0.55, // radians, nose up/down
  maxRoll: 1.0, // radians of bank
  pitchRate: 0.9, // rad/s toward the commanded pitch
  rollRate: 2.2, // rad/s toward the commanded bank
  accel: 14, // m/s^2 toward the throttle's target speed
  gravity: 9.8,
  climbEfficiency: 0.92, // how much of sin(pitch) becomes climb

  // Run limits.
  startFuel: 100,
  fuelBurn: 0.55, // per second at full throttle (cruise ~0.35)
  timeLimit: 300, // seconds for the whole sortie

  // Rings.
  ringRadius: 34, // metres; a generous hoop for a bush plane
  ringScore: 100,

  // Landing.
  landingSpeedMax: 26, // m/s over the runway
  landingPitchMax: 0.30, // radians nose-down at touchdown (a firm landing)
  landingRollMax: 0.25,
  landingScore: 500,

  // Camera.
  eyeHeight: 9, // metres above the plane
  focal: 640, // projection focal length, pixels
  verticalScale: 300, // projection vertical scale, pixels
  farDepth: 760, // metres of ground drawn ahead
};

// Colours for the valley, one flat style across sky, ground and plane.
export const PALETTE = {
  skyTop: '#2f6fb4',
  skyMid: '#7fb2dd',
  skyLow: '#cfe6f2',
  sunCore: '#fff3c4',
  sunGlow: 'rgba(255, 236, 170, 0.55)',
  cloud: 'rgba(255,255,255,0.92)',
  mountainFar: '#7d94b5',
  mountainNear: '#5d7a9e',
  fieldGreen: '#6fae5e',
  fieldLight: '#8cbf6a',
  fieldGold: '#c9b06a',
  fieldDark: '#4f9150',
  forest: '#3e7d46',
  river: '#4d9fd8',
  road: '#8a7d68',
  runway: '#5a5f66',
  runwayMark: '#f2f2e8',
  ring: '#ffb02e',
  ringGlow: 'rgba(255, 176, 46, 0.45)',
  ringDone: '#37d67a',
  hudText: '#ffffff',
  hudDim: 'rgba(255,255,255,0.72)',
  panel: 'rgba(10, 18, 30, 0.82)',
  panelEdge: '#2e4a66',
  dialFace: '#0d1b2a',
  dialLit: '#ffd166',
  dialCyan: '#5fd4ff',
  planeCream: '#f4ead2',
  planeRed: '#c8442c',
  planeDark: '#2b2f36',
};
