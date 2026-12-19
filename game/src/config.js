// Ridge Runner II — Twelve Valleys.
// Shared constants: view geometry, the base flight model and unit helpers.
// Distances are metres, speeds metres per second, angles radians; the HUD
// converts to knots and feet for display only.

export const VIEW = {
  width: 1280,
  height: 800,
  focal: 780, // chase-camera focal length in pixels; larger = narrower view
  horizonDip: 0.045, // how far the horizon drops as the nose pitches up
};

export const STEP = 1 / 60;

// Base airframe before refits. The hangar (refits.js) scales these numbers;
// nothing else in the game hard-codes a performance figure.
export const FLIGHT = {
  stallSpeed: 29, // below this, airborne, the wing stalls and the nose drops
  idleSpeed: 33, // speed the throttle settles at when closed
  maxSpeed: 94, // level-flight speed at full throttle, stock engine
  accel: 6.5, // how fast speed chases its throttle target (m/s per s)
  rotateSpeed: 40, // take-off rotation speed on a runway
  maxPitch: 0.44, // steepest climb or dive the stick commands
  maxRoll: 1.08, // steepest bank the stick commands
  pitchRate: 1.7, // rad/s toward the commanded pitch
  rollRate: 2.6, // rad/s toward the commanded roll
  turnRate: 0.36, // heading rad/s at full bank and cruise speed
  ceiling: 1150, // metres; lift fades above this
  gravitySink: 9.5, // extra sink (m/s) in a full stall
};

export const PLANE = {
  startAltitude: 265, // metres above the valley floor at a leg start
  cameraBack: 34, // chase camera distance behind the aircraft
  cameraUp: 11, // chase camera height above the aircraft
  wingSpan: 15.5, // metres, for drawing the aircraft to scale
};

export const RULES = {
  legTimeBonus: 8, // seconds added to the clock per objective completed
  ringRadius: 34, // metres; fly through the hoop, not just near it
  dropRadius: 85, // cargo must land inside this of the target to count
  photoAngle: 0.24, // radians off the nose a photo target may sit
  photoHold: 2.6, // seconds a photo target must stay framed
  rescueRadius: 150, // metres from the beacon that counts as found
  rescueCeiling: 190, // metres above ground; higher and you cannot spot it
  landingSinkMax: 7.5, // m/s descent a landing gear survives undamaged
  crashSink: 16, // m/s descent that writes the aircraft off outright
};

export const SAVE_KEY = 'ridge-runner-ii-save-v1';

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

/** Wrap an angle to [-PI, PI]. */
export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

/** Compass heading in degrees, 0 = north, clockwise. */
export function headingDeg(heading) {
  return ((heading * 180) / Math.PI % 360 + 360) % 360;
}

export const toKnots = (ms) => ms * 1.94384;
export const toFeet = (m) => m * 3.28084;

/** Format a duration as m:ss for clocks and par times. */
export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function parseColour(colour) {
  if (colour.startsWith('#')) {
    const n = parseInt(colour.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const parts = colour.match(/\d+(?:\.\d+)?/g).map(Number);
  return [parts[0], parts[1], parts[2]];
}

/** Mix two colours ('#rrggbb' or 'rgb(r,g,b)'); t=0 gives a, t=1 gives b. */
export function mixColour(a, b, t) {
  const pa = parseColour(a);
  const pb = parseColour(b);
  const r = Math.round(lerp(pa[0], pb[0], t));
  const g = Math.round(lerp(pa[1], pb[1], t));
  const bl = Math.round(lerp(pa[2], pb[2], t));
  return `rgb(${r},${g},${bl})`;
}
