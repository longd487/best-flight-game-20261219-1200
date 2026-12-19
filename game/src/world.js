// Ridge Runner II — one leg of flight: terrain, weather, aircraft physics
// and the six objective kinds. Pure simulation, no canvas: the renderer
// reads this state, the smoke test drives it headlessly with an autopilot.

import { FLIGHT, PLANE, RULES, clamp, lerp, wrapAngle } from './config.js';
import { fbm, hash2, makeRng } from './random.js';

export const EVENT = {
  ring: 1, drop: 2, dropHit: 4, photo: 8, found: 16,
  landed: 32, crash: 64, complete: 128, checkpoint: 256, scrape: 512,
};

const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * A single stage: a seeded valley in one region, one objective, one
 * weather system, one light of day. `stats` comes from the hangar refits.
 */
export class World {
  constructor(stage, stats) {
    this.stage = stage;
    this.stats = stats;
    this.region = stage.region;
    this.weather = stage.weather;
    this.seed = stage.seed;
    const rng = makeRng(this.seed);
    this.valleyPhase = rng() * 20;
    this.valleyAmp = 260 + rng() * 240;
    this.windDir = (rng() - 0.5) * 1.6; // radians off the valley axis
    this.time = 0;
    this.status = 'flying'; // flying | complete | failed
    this.failReason = '';
    this.score = 0;
    this.elapsed = 0;
    this.timeLeft = stage.par * 2.1;
    this.lightning = 0;
    this.shake = 0;
    this.message = '';
    this.messageTime = 0;
    this.buildObjective(rng);
    this.buildThermals(rng);
    this.resetPlane();
  }

  /** Valley centreline x at distance z: the route every leg follows. */
  centerX(z) {
    return Math.sin(z * 0.00042 + this.valleyPhase) * this.valleyAmp
      + Math.sin(z * 0.0013 + this.valleyPhase * 2.1) * 90;
  }

  /** Terrain height in metres at world (x, z). */
  heightAt(x, z) {
    const t = this.region.terrain;
    const d = Math.abs(x - this.centerX(z));
    const rise = smoothstep(t.flatHalf, t.flatHalf + 980, d);
    const peaks = 0.3 + 0.85 * fbm(x * 0.00045, z * 0.00045, this.seed, 4);
    const ridge = Math.pow(rise, 1.6) * t.amp * peaks;
    const floorRoll = fbm(x * 0.0016, z * 0.0016, this.seed + 7, 3) * 26;
    const channel = -14 * Math.exp(-(d * d) / (2 * 90 * 90)); // riverbed dip
    let h = t.floor + floorRoll + channel + ridge;
    if (this.region.id === 'coastal') {
      // The sea takes the western half: ground falls away to the water.
      h += clamp((x - this.centerX(z) + 500) / 900, -1, 1) * 55 * (1 - rise);
    }
    if (this.region.id === 'volcanic') {
      // A caldera bowl east of the route, its floor near the lava level.
      const cx = this.centerX(2600) + 950;
      const cd = Math.hypot(x - cx, z - 2600);
      h += 260 * Math.exp(-Math.pow((cd - 620) / 260, 2)) - 120 * Math.exp(-Math.pow(cd / 480, 2));
    }
    // Airstrips sit on graded plateaus: blend the terrain flat around
    // each strip so the runway neither floats nor buries its threshold.
    for (const strip of [this.homeStrip, this.runway]) {
      if (!strip) continue;
      const dx = Math.abs(x - strip.x);
      const dz = z < strip.zStart ? strip.zStart - z : z > strip.zEnd ? z - strip.zEnd : 0;
      const d = Math.hypot(Math.max(0, dx - strip.halfWidth), dz);
      if (d < 190) h = lerp(strip.y - 2, h, smoothstep(24, 190, d));
    }
    return h;
  }

  /** Height of the water surface, or -Infinity where the region is dry. */
  waterLevel() {
    return this.region.terrain.waterLevel;
  }

  /** Route point at distance z, offset sideways from the centreline. */
  routePoint(z, offset = 0, altitude = 240) {
    const x = this.centerX(z) + offset;
    return { x, y: Math.max(this.heightAt(x, z) + 90, this.region.terrain.floor + altitude), z };
  }

  buildThermals(rng) {
    this.thermals = [];
    if (this.weather.lift <= 0) return;
    for (let i = 0; i < 7; i++) {
      const z = 700 + i * 520 + rng() * 240;
      this.thermals.push({ x: this.centerX(z) + (rng() - 0.5) * 700, z, radius: 190 + rng() * 90 });
    }
  }

  buildObjective(rng) {
    const kind = this.stage.objective;
    this.kind = kind;
    this.rings = [];
    this.crates = [];
    this.cratesLeft = this.stats.crates;
    this.photoHold = 0;
    this.rival = null;
    this.target = null;
    this.runway = null;
    this.progress = 0;
    this.progressTotal = 1;
    if (kind === 'rings') {
      const count = 6;
      for (let i = 0; i < count; i++) {
        const z = 950 + i * 760;
        const offset = Math.sin(i * 1.7 + this.valleyPhase) * 260;
        const p = this.routePoint(z, offset, 210 + (i % 3) * 70);
        this.rings.push({ ...p, radius: RULES.ringRadius, taken: false });
      }
      this.progressTotal = count;
    } else if (kind === 'cargo') {
      const z = 2750;
      const x = this.centerX(z) + (rng() - 0.5) * 260;
      this.target = { x, y: this.heightAt(x, z), z, radius: RULES.dropRadius };
    } else if (kind === 'photo') {
      const z = 2550;
      const x = this.centerX(z) + (rng() - 0.5) * 420;
      this.target = { x, y: this.heightAt(x, z) + 60, z, radius: 120 };
    } else if (kind === 'landing') {
      const z0 = 2450;
      const x = this.centerX(z0 + 350);
      this.runway = { x, zStart: z0, zEnd: z0 + 720, halfWidth: 16, y: this.heightAt(x, z0 + 350) + 2 };
      this.target = { x, y: this.runway.y, z: z0 + 180, radius: 90 };
    } else if (kind === 'ghost') {
      const points = [];
      for (let i = 0; i <= 10; i++) {
        const z = 500 + i * 340;
        points.push(this.routePoint(z, Math.sin(i * 1.35 + this.valleyPhase) * 300, 225 + (i % 3) * 55));
      }
      this.rival = { points, distance: 0, speed: 47 + rng() * 5, finished: false, pos: { ...points[0] } };
      this.target = { ...points[points.length - 1], radius: 130 };
      this.progressTotal = points.length - 1;
    } else if (kind === 'rescue') {
      const z = 2350 + rng() * 500;
      const x = this.centerX(z) + (rng() < 0.5 ? -1 : 1) * (260 + rng() * 380);
      this.target = { x, y: this.heightAt(x, z), z, radius: RULES.rescueRadius, hidden: true };
    }
    // A home strip behind the start, for scenery and the title backdrop.
    const hx = this.centerX(120);
    this.homeStrip = { x: hx, zStart: -260, zEnd: 460, halfWidth: 15, y: this.heightAt(hx, 120) + 2 };
  }

  resetPlane() {
    const z = 0;
    const x = this.centerX(z);
    this.plane = {
      x, y: this.heightAt(x, z) + PLANE.startAltitude, z,
      heading: Math.atan2(this.centerX(600) - x, 600),
      pitch: 0.02, roll: 0, speed: 56, throttle: 0.62,
      fuel: this.stats.fuelMax, hull: this.stats.hullMax,
      vsi: 0, onGround: false, stalled: false, inThermal: false,
    };
    this.wind = { x: 0, z: 0, gust: 0 };
  }

  /** The point the HUD marker should show, or null when it must stay hidden. */
  markerPoint() {
    if (this.kind === 'rings') return this.rings.find((r) => !r.taken) ?? null;
    if (this.kind === 'rescue') return null; // signal strength only
    return this.target;
  }

  /** Distance to the marker point, for the avionics readout. */
  markerDistance() {
    const m = this.markerPoint();
    if (!m) return null;
    return Math.hypot(m.x - this.plane.x, m.y - this.plane.y, m.z - this.plane.z);
  }

  /** Rescue-beacon signal strength in [0, 1]; stronger when close. */
  signalStrength() {
    if (this.kind !== 'rescue') return 0;
    const d = Math.hypot(this.target.x - this.plane.x, this.target.z - this.plane.z);
    return clamp(1 - d / 2600, 0, 1);
  }

  /**
   * Where a crate released now would land. The predictor integrates the
   * same parachute equations stepCrates flies, so the green aim marker
   * is honest: lead the target, release when the marker sits on it.
   */
  aimPoint() {
    const p = this.plane;
    let x = p.x;
    let y = p.y - 3;
    let z = p.z;
    let vx = Math.sin(p.heading) * p.speed * 0.55;
    let vy = -2;
    let vz = Math.cos(p.heading) * p.speed * 0.55;
    const dt = 0.12;
    for (let i = 0; i < 400; i++) {
      vy = Math.max(vy - 9.8 * dt, -13);
      vx += (this.wind.x - vx) * dt * 0.5;
      vz += (this.wind.z - vz) * dt * 0.5;
      x += vx * dt;
      y += vy * dt;
      z += vz * dt;
      if (y <= this.heightAt(x, z) + 1) break;
    }
    return { x, z };
  }

  say(text) {
    this.message = text;
    this.messageTime = 3.2;
  }

  completeLeg(bonus, text) {
    this.status = 'complete';
    this.score += bonus + Math.max(0, Math.round(this.timeLeft)) * 4;
    this.say(text);
    return EVENT.complete;
  }

  failLeg(reason) {
    this.status = 'failed';
    this.failReason = reason;
    this.say(reason);
    return EVENT.crash;
  }

  /**
   * Advance the simulation one fixed step. Input: pitch/roll in [-1, 1]
   * (positive pitch = climb), throttleDelta, and action = SPACE pressed.
   * Returns an EVENT bitmask for sound and screen effects.
   */
  step(dt, input) {
    if (this.status !== 'flying') return 0;
    let events = 0;
    const p = this.plane;
    const stats = this.stats;
    this.time += dt;
    this.elapsed += dt;
    this.timeLeft -= dt;
    if (this.messageTime > 0) this.messageTime -= dt;
    if (this.timeLeft <= 0) return this.failLeg('Out of time — the contract window closed.');

    // --- weather: steady wind, gusts, storm turbulence, lightning ---
    const w = this.weather;
    const gustWave = Math.sin(this.time * 0.9 + this.seed) * 0.6 + Math.sin(this.time * 2.7) * 0.4;
    const gust = w.gust * gustWave * (1 - stats.windResist);
    const windSpeed = Math.max(0, w.wind + gust);
    this.wind.x = Math.sin(this.windDir) * windSpeed;
    this.wind.z = Math.cos(this.windDir) * windSpeed * 0.35;
    this.wind.gust = gust;
    if (w.precip === 'rain' && hash2(Math.floor(this.time * 2), this.seed, 99) > 0.985) this.lightning = 0.14;
    if (this.lightning > 0) this.lightning -= dt;
    const turbulence = w.precip === 'rain' ? 0.16 : w.gust > 3 ? 0.05 : 0;
    const jitter = turbulence * Math.sin(this.time * 11.3 + p.z * 0.01) * (1 - stats.windResist);
    this.shake = Math.max(0, this.shake - dt * 2.2) + Math.abs(jitter) * 0.35;

    // --- controls: throttle, pitch, roll, coordinated turn ---
    p.throttle = clamp(p.throttle + (input.throttleDelta ?? 0) * dt, 0, 1);
    const pitchCmd = clamp(input.pitch ?? 0, -1, 1) * FLIGHT.maxPitch;
    const rollCmd = clamp(input.roll ?? 0, -1, 1) * FLIGHT.maxRoll;
    p.pitch += clamp(pitchCmd - p.pitch, -FLIGHT.pitchRate * dt, FLIGHT.pitchRate * dt);
    p.roll += clamp(rollCmd + jitter - p.roll, -stats.rollRate * dt, stats.rollRate * dt);
    const speedFactor = clamp(p.speed / 58, 0.45, 1.25);
    if (!p.onGround) p.heading += Math.sin(p.roll) * stats.turnRate * speedFactor * dt;

    // --- energy: throttle target, climb bleeds speed, dive gains it ---
    const targetSpeed = lerp(FLIGHT.idleSpeed, stats.maxSpeed, p.throttle);
    p.speed += clamp(targetSpeed - p.speed, -stats.accel * dt, stats.accel * dt);
    p.speed -= Math.sin(p.pitch) * 13.5 * dt;
    p.speed = clamp(p.speed, 12, stats.maxSpeed + 34);
    p.fuel = Math.max(0, p.fuel - dt * (0.32 + p.throttle * 0.85));
    if (p.fuel <= 0) p.throttle = 0;

    // --- stall: nose drops, sink builds, controls go mushy ---
    p.stalled = !p.onGround && p.speed < stats.stallSpeed;
    let sink = 0;
    if (p.stalled) {
      sink = FLIGHT.gravitySink * (1 - p.speed / stats.stallSpeed);
      p.pitch -= 0.55 * dt;
    }
    const ceilingFade = clamp((FLIGHT.ceiling - p.y) / 220, 0, 1);

    // --- thermals: rising columns the renderer draws as cloud streets ---
    p.inThermal = false;
    let lift = 0;
    for (const th of this.thermals) {
      const d = Math.hypot(p.x - th.x, p.z - th.z);
      if (d < th.radius) {
        lift = Math.max(lift, this.weather.lift * (1 - d / th.radius));
        p.inThermal = true;
      }
    }

    // --- integrate position ---
    const groundY = this.heightAt(p.x, p.z);
    const climb = Math.sin(p.pitch) * p.speed * ceilingFade - sink + lift;
    p.vsi = climb;
    p.x += (Math.sin(p.heading) * p.speed * Math.cos(p.pitch) + this.wind.x * 0.55) * dt;
    p.z += (Math.cos(p.heading) * p.speed * Math.cos(p.pitch) + this.wind.z * 0.55) * dt;
    p.y += climb * dt;
    if (p.y > FLIGHT.ceiling + 160) p.y = FLIGHT.ceiling + 160;

    // --- ground contact: landing, scrape or crash ---
    const agl = p.y - groundY;
    if (agl <= 2.2) {
      const onStrip = this.onRunway(p.x, p.z);
      const sinkRate = -climb;
      if (sinkRate > RULES.crashSink || (Math.abs(p.roll) > 0.75 && sinkRate > 6)) {
        p.y = groundY + 2;
        p.hull = 0;
        return this.failLeg('You flew her into the ground.');
      }
      if (sinkRate > RULES.landingSinkMax) {
        p.hull -= (sinkRate - RULES.landingSinkMax) * 7;
        this.shake = 1;
        events |= EVENT.scrape;
        this.say('Hard arrival — the gear took that one.');
        if (p.hull <= 0) return this.failLeg('The airframe gave up on landing.');
      }
      p.y = groundY + 2.2;
      p.pitch = Math.max(p.pitch, 0);
      if (this.kind === 'landing' && onStrip && p.speed < 62) {
        const centre = 1 - Math.min(1, Math.abs(p.x - this.runway.x) / this.runway.halfWidth);
        const touch = 1 - Math.min(1, Math.abs(p.z - this.target.z) / 420);
        const gentle = 1 - Math.min(1, Math.max(0, sinkRate) / RULES.landingSinkMax);
        const quality = Math.round((centre * 0.35 + touch * 0.4 + gentle * 0.25) * 100);
        this.landingQuality = quality;
        events |= EVENT.landed;
        return events | this.completeLeg(500 + quality * 6, `Touchdown! Landing quality ${quality}%.`);
      }
      if (!onStrip && p.speed > 46) {
        p.hull -= 26 * dt * 10;
        events |= EVENT.scrape;
        if (p.hull <= 0) return this.failLeg('Rough ground tore the gear off.');
      }
      p.onGround = true; // rolling: no banked turns until she lifts again
      if (p.throttle < 0.55) p.speed = Math.max(0, p.speed - 9 * dt);
      if (p.speed < 14 && this.kind !== 'landing') {
        return this.failLeg('Down in the valley with no strip. Leg lost.');
      }
    } else {
      p.onGround = false;
    }

    events |= this.stepObjective(dt, input);
    events |= this.stepCrates(dt);
    events |= this.stepRival(dt);
    return events;
  }

  onRunway(x, z) {
    const strips = [this.homeStrip, this.runway].filter(Boolean);
    return strips.some((s) => Math.abs(x - s.x) < s.halfWidth + 6 && z > s.zStart - 30 && z < s.zEnd + 30);
  }

  stepObjective(dt, input) {
    const p = this.plane;
    let events = 0;
    if (this.kind === 'rings') {
      const ring = this.rings.find((r) => !r.taken);
      if (ring) {
        const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
        if (d < ring.radius) {
          ring.taken = true;
          this.progress++;
          this.score += 220;
          this.timeLeft += RULES.legTimeBonus;
          events |= EVENT.ring;
          this.say(`Ring ${this.progress} of ${this.progressTotal} — +${RULES.legTimeBonus}s`);
          if (this.progress >= this.progressTotal) {
            return events | this.completeLeg(650, 'Every ring threaded. Clean flying.');
          }
        } else if (p.z > ring.z + 420) {
          // Missed it: the ring re-forms ahead so the leg stays winnable.
          ring.z = p.z + 900;
          ring.x = this.centerX(ring.z) + Math.sin(ring.z * 0.01) * 220;
          ring.y = Math.max(this.heightAt(ring.x, ring.z) + 110, this.region.terrain.floor + 230);
          this.say('Missed — the ring re-forms ahead.');
        }
      }
    } else if (this.kind === 'cargo') {
      if (input.action && this.cratesLeft > 0 && !p.onGround) {
        this.cratesLeft--;
        this.crates.push({
          x: p.x, y: p.y - 3, z: p.z,
          vx: Math.sin(p.heading) * p.speed * 0.55, vy: -2,
          vz: Math.cos(p.heading) * p.speed * 0.55, landed: false, hit: false,
        });
        events |= EVENT.drop;
        this.say(`Crate away! ${this.cratesLeft} left in the hold.`);
      }
      if (this.cratesLeft <= 0 && this.crates.every((c) => c.landed) && this.status === 'flying') {
        return this.failLeg('Every crate missed the target.');
      }
    } else if (this.kind === 'photo') {
      const t = this.target;
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const dz = t.z - p.z;
      const dist = Math.hypot(dx, dy, dz);
      const bearing = Math.atan2(dx, dz);
      const offNose = Math.abs(wrapAngle(bearing - p.heading));
      const framed = dist < 1150 && dist > 130 && offNose < RULES.photoAngle && Math.abs(dy) < 320;
      this.photoFramed = framed;
      if (framed) {
        this.photoHold += dt;
        this.progress = Math.min(1, this.photoHold / RULES.photoHold);
        if (this.photoHold >= RULES.photoHold) {
          events |= EVENT.photo;
          return events | this.completeLeg(700, 'Survey plates exposed. The mapmakers will love these.');
        }
      } else {
        this.photoHold = Math.max(0, this.photoHold - dt * 0.45);
        this.progress = Math.min(1, this.photoHold / RULES.photoHold);
      }
      if (p.z > t.z + 1500) return this.failLeg('You overflew the survey site.');
    } else if (this.kind === 'rescue') {
      const t = this.target;
      const d = Math.hypot(p.x - t.x, p.z - t.z);
      const agl = p.y - this.heightAt(p.x, p.z);
      this.progress = this.signalStrength();
      if (d < RULES.rescueRadius && agl < RULES.rescueCeiling) {
        t.hidden = false;
        events |= EVENT.found;
        return events | this.completeLeg(750, 'Beacon found — rescue marked and called in.');
      }
      if (p.z > t.z + 2400) return this.failLeg('The beacon faded behind you.');
    } else if (this.kind === 'ghost') {
      const t = this.target;
      const d = Math.hypot(p.x - t.x, p.z - t.z);
      this.progress = clamp(p.z / t.z, 0, 1);
      if (d < t.radius + 60 || p.z > t.z + 120) {
        const won = !this.rival.finished;
        events |= EVENT.checkpoint;
        return events | this.completeLeg(won ? 850 : 420,
          won ? 'You beat the rival courier to the gate!' : 'The rival got there first — second place still pays.');
      }
    } else if (this.kind === 'landing') {
      this.progress = clamp(p.z / this.runway.zStart, 0, 1);
      if (p.z > this.runway.zEnd + 900) return this.failLeg('You overflew the strip and the light went.');
    }
    return events;
  }

  stepCrates(dt) {
    let events = 0;
    for (const c of this.crates) {
      if (c.landed) continue;
      c.vy = Math.max(c.vy - 9.8 * dt, -13); // parachute terminal velocity
      c.vx += (this.wind.x - c.vx) * dt * 0.5;
      c.vz += (this.wind.z - c.vz) * dt * 0.5;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      const ground = this.heightAt(c.x, c.z);
      if (c.y <= ground + 1) {
        c.y = ground + 1;
        c.landed = true;
        const d = Math.hypot(c.x - this.target.x, c.z - this.target.z);
        c.hit = d <= this.target.radius;
        if (c.hit && this.status === 'flying') {
          const accuracy = Math.round((1 - d / this.target.radius) * 100);
          events |= EVENT.dropHit;
          return events | this.completeLeg(550 + accuracy * 5, `Crate on target — ${accuracy}% accuracy.`);
        }
        this.say(`Crate down ${Math.round(d)} m from the target.`);
      }
    }
    return events;
  }

  stepRival(dt) {
    if (!this.rival || this.rival.finished) return 0;
    const r = this.rival;
    r.distance += r.speed * dt;
    // Walk the spline by arc length, easing speed on the bends.
    let remaining = r.distance;
    for (let i = 0; i < r.points.length - 1; i++) {
      const a = r.points[i];
      const b = r.points[i + 1];
      const seg = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      if (remaining <= seg) {
        const t = seg === 0 ? 0 : remaining / seg;
        r.pos = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) + Math.sin(this.time * 2 + i) * 3, z: lerp(a.z, b.z, t) };
        r.heading = Math.atan2(b.x - a.x, b.z - a.z);
        r.roll = clamp(wrapAngle(r.heading - (r.lastHeading ?? r.heading)) * 2.2, -0.8, 0.8);
        r.lastHeading = r.heading;
        return 0;
      }
      remaining -= seg;
    }
    r.finished = true;
    r.pos = { ...r.points[r.points.length - 1] };
    if (this.kind === 'ghost') this.say('The rival crossed the gate — chase the consolation purse.');
    return EVENT.checkpoint;
  }
}

/**
 * One scatter prop for a grid cell, or null. Deterministic from the cell
 * coords, so the renderer can ask for any patch of valley in any order:
 * pines, cacti, palms or rocks by region, never in water or on a strip.
 */
export function propAtCell(world, ix, iz) {
  const cell = 95;
  const h = hash2(ix, iz, world.seed + 31);
  if (h > 0.62) return null;
  const x = ix * cell + hash2(ix, iz, world.seed + 37) * cell;
  const z = iz * cell + hash2(ix, iz, world.seed + 41) * cell;
  const y = world.heightAt(x, z);
  if (y < world.waterLevel() + 2.5) return null;
  if (world.onRunway(x, z)) return null;
  const d = Math.abs(x - world.centerX(z));
  const density = d < world.region.terrain.flatHalf ? 0.85 : 0.45;
  if (h > density) return null;
  return {
    x, y, z,
    kind: world.region.props,
    scale: 0.75 + hash2(ix, iz, world.seed + 43) * 0.9,
    lean: (hash2(ix, iz, world.seed + 47) - 0.5) * 0.14,
    shade: hash2(ix, iz, world.seed + 53),
  };
}

/**
 * A simple autopilot that flies the leg objective: used by the headless
 * smoke test to prove a stage is completable, and never in the real game.
 */
export function autopilotInput(world) {
  const p = world.plane;
  let target = world.markerPoint() ?? world.target;
  const input = { pitch: 0, roll: 0, throttleDelta: 0, action: false };
  if (!target) return input;
  if (world.kind === 'landing') {
    // Align on the centreline extended, not the touchdown point itself,
    // so the final approach does not swing as the threshold passes.
    target = { x: world.runway.x, y: world.runway.y, z: world.runway.zEnd + 700 };
  }
  let bearing = Math.atan2(target.x - p.x, target.z - p.z);
  if (world.kind === 'landing') {
    // Intercept the centreline: head at a point on it ahead of the nose.
    const ahead = Math.max(240, world.runway.zStart + 200 - p.z);
    bearing = Math.atan2(world.runway.x - p.x, ahead);
  }
  const turn = wrapAngle(bearing - p.heading);
  input.roll = clamp(turn * 1.9, -1, 1);
  const dist = Math.hypot(target.x - p.x, target.z - p.z);
  let wantY = target.y;
  if (world.kind === 'cargo') wantY = world.heightAt(p.x, p.z) + 215;
  if (world.kind === 'rescue') wantY = world.heightAt(p.x, p.z) + 130;
  if (world.kind === 'landing') {
    // A proper glidepath to the threshold, flaring in the last metres.
    const toThreshold = world.runway.zStart + 160 - p.z;
    wantY = toThreshold > 0
      ? world.runway.y + clamp(toThreshold * 0.13, 3, 260)
      : world.heightAt(p.x, p.z) - 4; // over the strip: settle onto it
  }
  if (world.kind === 'photo' && dist < 700) wantY = target.y + 40;
  // Altitude hold: ask for a vertical speed, convert it to the pitch
  // angle that produces it at this airspeed, and command that.
  const wantVsi = clamp((wantY - p.y) * 0.22, -7.5, 9);
  const wantPitch = Math.asin(clamp(wantVsi / Math.max(20, p.speed), -0.42, 0.42));
  input.pitch = clamp(wantPitch / 0.44, -0.9, 0.9);
  const approachDist = world.kind === 'landing' ? Math.max(0, world.runway.zStart - p.z) : dist;
  const wantSpeed = world.kind === 'landing' ? clamp(40 + approachDist / 110, 42, 60) : 66;
  input.throttleDelta = clamp((wantSpeed - p.speed) / 14, -1, 1);
  if (world.kind === 'cargo') {
    const aim = world.aimPoint();
    const aimDist = Math.hypot(aim.x - target.x, aim.z - target.z);
    input.action = aimDist < 42 && world.cratesLeft > 0;
  }
  if (world.kind === 'photo' && dist < 260) {
    // Orbit back for another framing pass instead of overflying.
    input.roll = 1;
  }
  return input;
}
