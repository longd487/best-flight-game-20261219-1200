// Ridge Runner II — the hangar: 24 refits across six systems.
// Four purchasable tiers per system, bought with credits earned flying the
// campaign. Every tier changes a number the flight model actually reads:
// speed, stall, hull, instruments, fuel or cargo. No cosmetic upgrades.

import { FLIGHT } from './config.js';

const tier = (name, cost, desc, effect) => ({ name, cost, desc, effect });

export const REFIT_SYSTEMS = [
  {
    id: 'engine', name: 'Engine', icon: '⚙', blurb: 'Top speed and climb',
    tiers: [
      tier('Tuned Carburettor', 300, '+8 kt top speed', { maxSpeed: 4 }),
      tier('Supercharger', 650, '+10 kt, faster spool-up', { maxSpeed: 5, accel: 1.2 }),
      tier('Turbocharged Flat-Six', 1200, '+12 kt, strong climb', { maxSpeed: 6, accel: 1.4 }),
      tier('Racing Merlin Conversion', 2100, '+16 kt, throttle answers now', { maxSpeed: 8, accel: 2 }),
    ],
  },
  {
    id: 'wings', name: 'Wings', icon: '✈', blurb: 'Turn rate and stall margin',
    tiers: [
      tier('Vortex Generators', 280, 'Stall 4 kt slower', { stall: -2 }),
      tier('Longer Ailerons', 600, 'Brisker roll and turn', { turn: 0.05, roll: 0.5 }),
      tier('STOL Wing Kit', 1100, 'Stall 8 kt slower, tight turns', { stall: -2.5, turn: 0.05 }),
      tier('Courier Wing, Mk IV', 1950, 'Feather landings, fighter turns', { stall: -3, turn: 0.07, roll: 0.6 }),
    ],
  },
  {
    id: 'hull', name: 'Hull', icon: '⬢', blurb: 'Damage tolerance in weather and terrain',
    tiers: [
      tier('Reinforced Gear', 260, '+25 hull, harder landings forgiven', { hull: 25 }),
      tier('Armoured Belly', 560, '+30 hull', { hull: 30 }),
      tier('Storm Frame', 1050, '+40 hull, gusts shake you less', { hull: 40, windResist: 0.25 }),
      tier('Expedition Airframe', 1850, '+55 hull, shrugs off the storm', { hull: 55, windResist: 0.35 }),
    ],
  },
  {
    id: 'avionics', name: 'Avionics', icon: '◎', blurb: 'Objective marker and instrument aids',
    tiers: [
      tier('Radio Compass', 240, 'Objective marker at longer range', { markerRange: 1400 }),
      tier('GPS Plotter', 540, 'Marker plus distance readout', { markerRange: 1600, hudAid: 1 }),
      tier('Terrain Warning', 1000, 'PULL UP warning and drop predictor', { markerRange: 1800, hudAid: 1 }),
      tier('Full Glass Suite', 1750, 'Predictor, warnings, wind readout', { markerRange: 2200, hudAid: 1 }),
    ],
  },
  {
    id: 'fuel', name: 'Fuel', icon: '⛽', blurb: 'Tank capacity for long legs',
    tiers: [
      tier('Auxiliary Tank', 220, '+35% fuel', { fuel: 35 }),
      tier('Wing Bladders', 500, '+40% fuel', { fuel: 40 }),
      tier('Ferry Tanks', 950, '+50% fuel', { fuel: 50 }),
      tier('Long-Range Courier Tanks', 1700, '+70% fuel', { fuel: 70 }),
    ],
  },
  {
    id: 'cargo', name: 'Cargo', icon: '▣', blurb: 'Crates carried and pay multiplier',
    tiers: [
      tier('Cargo Pod', 320, 'Carry 3 crates, +10% pay', { crates: 1, pay: 0.1 }),
      tier('Insulated Hold', 680, 'Carry 4 crates, +15% pay', { crates: 1, pay: 0.15 }),
      tier('Heavy-Lift Rack', 1250, 'Carry 5 crates, +20% pay', { crates: 1, pay: 0.2 }),
      tier('Guild Master Hold', 2200, 'Carry 6 crates, +30% pay', { crates: 1, pay: 0.3 }),
    ],
  },
];

export const REFIT_COUNT = REFIT_SYSTEMS.reduce((n, s) => n + s.tiers.length, 0);

/** Fresh hangar state: every system at stock (level 0). */
export function stockLevels() {
  return Object.fromEntries(REFIT_SYSTEMS.map((s) => [s.id, 0]));
}

/**
 * Fold owned refit levels into the performance numbers the flight model,
 * HUD and economy read. Stock aircraft = the FLIGHT constants.
 */
export function aircraftStats(levels) {
  const stats = {
    maxSpeed: FLIGHT.maxSpeed,
    accel: FLIGHT.accel,
    stallSpeed: FLIGHT.stallSpeed,
    turnRate: FLIGHT.turnRate,
    rollRate: FLIGHT.rollRate,
    hullMax: 100,
    windResist: 0,
    markerRange: 2600,
    hudAid: 0,
    fuelMax: 100,
    crates: 2,
    payMultiplier: 1,
  };
  for (const system of REFIT_SYSTEMS) {
    const level = Math.min(levels?.[system.id] ?? 0, system.tiers.length);
    for (let i = 0; i < level; i++) {
      const e = system.tiers[i].effect;
      if (e.maxSpeed) stats.maxSpeed += e.maxSpeed;
      if (e.accel) stats.accel += e.accel;
      if (e.stall) stats.stallSpeed += e.stall;
      if (e.turn) stats.turnRate += e.turn;
      if (e.roll) stats.rollRate += e.roll;
      if (e.hull) stats.hullMax += e.hull;
      if (e.windResist) stats.windResist += e.windResist;
      if (e.markerRange) stats.markerRange += e.markerRange;
      if (e.hudAid) stats.hudAid += e.hudAid;
      if (e.fuel) stats.fuelMax += e.fuel;
      if (e.crates) stats.crates += e.crates;
      if (e.pay) stats.payMultiplier += e.pay;
    }
  }
  return stats;
}

/** The next purchasable tier of a system, or null when maxed. */
export function nextTier(levels, systemId) {
  const system = REFIT_SYSTEMS.find((s) => s.id === systemId);
  const level = levels?.[systemId] ?? 0;
  return level < system.tiers.length ? system.tiers[level] : null;
}

/**
 * Buy the next tier of a system if the purse allows. Mutates the save's
 * credits and levels; returns a result the hangar screen can narrate.
 */
export function buyRefit(save, systemId) {
  const next = nextTier(save.levels, systemId);
  if (!next) return { ok: false, reason: 'Already at the top tier' };
  if (save.credits < next.cost) return { ok: false, reason: `Need ${next.cost - save.credits} more credits` };
  save.credits -= next.cost;
  save.levels[systemId] = (save.levels[systemId] ?? 0) + 1;
  return { ok: true, bought: next };
}
