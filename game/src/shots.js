// Ridge Runner II — staged screenshot scenes.
// ?shot=<name>&seed=1 builds one deterministic moment of real gameplay —
// same world, renderer and HUD as play — and draws a single frame, so the
// screenshots are honest renders that reproduce byte for byte in spirit.

import { stagesOf } from './campaign.js';
import { aircraftStats } from './refits.js';
import { World } from './world.js';

/** A mid-campaign aircraft: some refits owned, instruments fully lit. */
function shotStats() {
  return aircraftStats({ engine: 2, wings: 2, hull: 1, avionics: 3, fuel: 2, cargo: 2 });
}

function aimPlane(world, target, distance, altitude, roll = 0.18) {
  const p = world.plane;
  const heading = Math.atan2(target.x - world.centerX(target.z - distance), distance);
  p.x = target.x - Math.sin(heading) * distance;
  p.z = target.z - Math.cos(heading) * distance;
  p.y = altitude;
  p.heading = heading;
  p.pitch = 0.03;
  p.roll = roll;
  p.speed = 64;
  p.throttle = 0.72;
  p.fuel = world.stats.fuelMax * 0.78;
  p.hull = world.stats.hullMax * 0.92;
  p.vsi = 2.4;
}

export const SHOTS = {
  'ring-dawn': () => {
    const world = new World(stagesOf(0)[0], shotStats());
    world.rings[0].taken = true;
    world.progress = 1;
    world.score = 1240;
    world.timeLeft = 96;
    const ring = world.rings[1];
    aimPlane(world, ring, 470, ring.y + 16, 0.34);
    world.say('Ring 2 of 6 — thread the gold hoop');
    return world;
  },
  'canyon-ghost': () => {
    const world = new World(stagesOf(2)[0], shotStats());
    world.score = 2180;
    world.timeLeft = 74;
    // Rival courier ahead and slightly above, gate ring beyond it.
    const rivalPoint = world.rival.points[4];
    world.rival.pos = { ...rivalPoint, y: rivalPoint.y + 8 };
    world.rival.roll = -0.42;
    world.rival.heading = 0.12;
    aimPlane(world, rivalPoint, 300, rivalPoint.y - 6, -0.3);
    world.plane.speed = 78;
    world.plane.throttle = 0.94;
    world.say('The rival courier is just ahead — take the inside line');
    return world;
  },
  'storm-drop': () => {
    const world = new World(stagesOf(5)[1], shotStats());
    world.score = 3420;
    world.timeLeft = 88;
    const t = world.target;
    aimPlane(world, t, 980, t.y + 168, 0.22);
    world.plane.x -= 210; // target reads beside the aircraft, not behind it
    world.plane.speed = 58;
    world.wind.x = 11;
    world.wind.z = 3;
    world.lightning = 0.05;
    world.say('Storm drop — lead the crate, mind the gusts');
    return world;
  },
  'volcano-night': () => {
    const world = new World(stagesOf(11)[2], shotStats());
    world.score = 5210;
    world.timeLeft = 64;
    const strip = world.runway;
    const threshold = { x: strip.x, y: strip.y, z: strip.zStart + 170 };
    aimPlane(world, threshold, 720, strip.y + 104, 0.1);
    // Offset left of the centreline so the lit strip reads beside the
    // aircraft instead of hiding behind it.
    world.plane.x -= 210;
    world.plane.heading = 0.04;
    world.plane.speed = 47;
    world.plane.throttle = 0.34;
    world.plane.pitch = -0.06;
    world.plane.vsi = -3.1;
    world.say('Final approach — threshold lights ahead, lava to starboard');
    return world;
  },
  'jungle-photo': () => {
    const world = new World(stagesOf(8)[1], shotStats());
    world.score = 2860;
    world.timeLeft = 81;
    world.photoHold = 1.7;
    world.progress = 0.65;
    world.photoFramed = true;
    const t = world.target;
    aimPlane(world, t, 920, t.y + 26, -0.16);
    world.say('Framed — hold her steady for the survey plates');
    return world;
  },
  'snow-rescue': () => {
    const world = new World(stagesOf(6)[1], shotStats());
    world.score = 3980;
    world.timeLeft = 112;
    const t = world.target;
    aimPlane(world, t, 520, t.y + 150, 0.28);
    world.say('Beacon signal strong — smoke ahead, stay low');
    return world;
  },
};

/** Build the staged world for a shot name, or null when unknown. */
export function stageShot(name) {
  const make = SHOTS[name];
  return make ? make() : null;
}
