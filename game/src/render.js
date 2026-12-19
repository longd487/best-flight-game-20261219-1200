// Ridge Runner II — the chase-view renderer.
// A software 3D pipeline on canvas 2D: sky and sun, a projected terrain
// mesh coloured by biome, instanced props, objective furniture (rings,
// targets, strips, beacons), weather effects and the aircraft itself.

import { VIEW, clamp, lerp, mixColour, wrapAngle } from './config.js';
import { hash2 } from './random.js';
import { propAtCell } from './world.js';
import { drawAircraft, drawRival } from './aircraft.js';

/** Camera basis behind and above the aircraft, looking along its nose. */
export function makeCamera(world) {
  const p = world.plane;
  const sinH = Math.sin(p.heading);
  const cosH = Math.cos(p.heading);
  const cam = {
    x: p.x - sinH * 44,
    y: p.y + 8.5,
    z: p.z - cosH * 44,
    heading: p.heading,
    pitch: p.pitch * 0.72,
    roll: p.roll * 0.55,
  };
  const cp = Math.cos(cam.pitch);
  cam.fwd = { x: sinH * cp, y: Math.sin(cam.pitch), z: cosH * cp };
  cam.right = { x: cosH, y: 0, z: -sinH };
  cam.up = {
    x: cam.fwd.y * cam.right.z - cam.fwd.z * cam.right.y,
    y: cam.fwd.z * cam.right.x - cam.fwd.x * cam.right.z,
    z: cam.fwd.x * cam.right.y - cam.fwd.y * cam.right.x,
  };
  return cam;
}

/** Project a world point; null when behind the camera. */
export function project(cam, x, y, z) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (cz < 9) return null;
  let cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  let cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  const cosR = Math.cos(-cam.roll);
  const sinR = Math.sin(-cam.roll);
  const rx = cx * cosR - cy * sinR;
  const ry = cx * sinR + cy * cosR;
  cx = rx;
  cy = ry;
  return {
    x: VIEW.width / 2 + (VIEW.focal * cx) / cz,
    y: VIEW.height / 2 - (VIEW.focal * cy) / cz,
    depth: cz,
    scale: VIEW.focal / cz,
  };
}

function drawSky(ctx, world, time) {
  const t = world.stage.time;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height * 0.72);
  grad.addColorStop(0, t.skyTop);
  grad.addColorStop(0.55, t.skyMid);
  grad.addColorStop(1, t.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Stars fade in at night and dusk, fixed to the sky sphere.
  if (t.stars > 0) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 170; i++) {
      const a = hash2(i, 7, 5) * Math.PI * 2;
      const rel = wrapAngle(a - world.plane.heading);
      if (Math.abs(rel) > 1.1) continue;
      const sx = VIEW.width / 2 + rel * 620;
      const sy = hash2(i, 11, 5) * 330 + 12 - world.plane.pitch * 180;
      ctx.globalAlpha = t.stars * (0.35 + hash2(i, 13, 5) * 0.65);
      ctx.fillRect(sx, sy, 1.8, 1.8);
    }
    ctx.globalAlpha = 1;
  }

  // Sun (or moon) disc with glow, placed by its bearing off the nose.
  const sunBearing = world.seed % 2 === 0 ? 0.55 : -0.7;
  const rel = wrapAngle(sunBearing - world.plane.heading + Math.PI / 2);
  if (Math.abs(rel) < 1.25) {
    const sx = VIEW.width / 2 + rel * 640;
    const sy = VIEW.height * (0.52 - t.sunHeight * 0.62) - world.plane.pitch * 260;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 150);
    glow.addColorStop(0, t.sunGlow);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 160, sy - 160, 320, 320);
    ctx.fillStyle = t.sun;
    ctx.beginPath();
    ctx.arc(sx, sy, world.stage.timeId === 'night' ? 21 : 30, 0, Math.PI * 2);
    ctx.fill();
    if (world.stage.timeId === 'night') {
      ctx.fillStyle = t.skyMid;
      ctx.beginPath();
      ctx.arc(sx + 11, sy - 6, 18, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawClouds(ctx, world, cam, time) {
  const t = world.stage.time;
  const cell = 620;
  const p = world.plane;
  const baseIx = Math.floor(p.x / cell);
  const baseIz = Math.floor(p.z / cell);
  const puffs = [];
  for (let ix = baseIx - 4; ix <= baseIx + 4; ix++) {
    for (let iz = baseIz - 1; iz <= baseIz + 7; iz++) {
      const h = hash2(ix, iz, world.seed + 71);
      if (h > 0.42) continue;
      const x = ix * cell + hash2(ix, iz, 73) * cell;
      const z = iz * cell + hash2(ix, iz, 79) * cell;
      const y = 720 + hash2(ix, iz, 83) * 340;
      const s = project(cam, x + time * (2 + world.wind.x), y, z);
      if (s && s.depth > 260) puffs.push({ s, seed: h });
    }
  }
  puffs.sort((a, b) => b.s.depth - a.s.depth);
  for (const { s, seed } of puffs) {
    const w = clamp(120 * s.scale, 22, 260);
    const hgt = w * 0.3;
    ctx.fillStyle = t.cloudShade;
    for (let i = 0; i < 5; i++) {
      const ox = (hash2(i, Math.floor(seed * 997), 3) - 0.5) * w * 1.15;
      const oy = (hash2(i, Math.floor(seed * 991), 4) - 0.5) * hgt * 0.7;
      ctx.beginPath();
      ctx.ellipse(s.x + ox, s.y + oy + hgt * 0.22, w * (0.32 + hash2(i, 5, 6) * 0.2), hgt * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = t.cloud;
    for (let i = 0; i < 5; i++) {
      const ox = (hash2(i, Math.floor(seed * 997), 3) - 0.5) * w * 1.15;
      const oy = (hash2(i, Math.floor(seed * 991), 4) - 0.5) * hgt * 0.7;
      ctx.beginPath();
      ctx.ellipse(s.x + ox, s.y + oy, w * (0.3 + hash2(i, 5, 6) * 0.2), hgt * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Biome colour for a terrain quad, before haze and light-of-day dimming. */
function terrainColour(world, x, z, y, slope) {
  const pal = world.region.palette;
  const t = world.region.terrain;
  let colour;
  if (y > t.snowLine) colour = mixColour(pal.rock, pal.snow, clamp((y - t.snowLine) / 130, 0, 1));
  else if (slope > 0.55) colour = pal.rock;
  else if (y > t.floor + t.amp * 0.42) colour = mixColour(pal.mid, pal.rock, 0.55);
  else if (y > t.floor + 95) colour = pal.mid;
  else {
    // Patchwork fields and forest blocks on the valley floor, kept
    // close in value so the valley reads as land, not a chessboard.
    const cellHash = hash2(Math.floor(x / 150), Math.floor(z / 150), world.seed + 17);
    colour = cellHash > 0.78 ? mixColour(pal.low, pal.forest, 0.55)
      : cellHash > 0.42 ? pal.low
        : mixColour(pal.low, pal.sand, 0.28);
  }
  if (world.region.id === 'volcanic' && y < t.waterLevel + 26) {
    colour = mixColour(colour, '#ff7a2a', clamp(1 - (y - t.waterLevel) / 26, 0, 1) * 0.75);
  }
  return colour;
}

function drawTerrain(ctx, world, cam, time) {
  const p = world.plane;
  const vis = world.weather.visibility;
  const rows = [];
  let depth = 42;
  while (depth < vis) {
    rows.push(depth);
    depth *= 1.13;
    depth += 11;
  }
  rows.push(vis * 1.12);
  const cols = 46;
  const sinH = Math.sin(p.heading);
  const cosH = Math.cos(p.heading);
  const grid = rows.map((d) => {
    const half = d * 1.25 + 160;
    const row = [];
    for (let i = 0; i <= cols; i++) {
      const lat = -half + (2 * half * i) / cols;
      const x = p.x + sinH * d + cosH * lat;
      const z = p.z + cosH * d - sinH * lat;
      const y = world.heightAt(x, z);
      row.push({ x, y, z, s: project(cam, x, y, z) });
    }
    return row;
  });
  const t = world.stage.time;
  const waterY = world.waterLevel();
  for (let r = grid.length - 2; r >= 0; r--) {
    const near = grid[r];
    const far = grid[r + 1];
    const d = rows[r];
    const hazeT = clamp(Math.pow(d / vis, 1.35), 0, 0.94);
    for (let i = 0; i < cols; i++) {
      const a = near[i];
      const b = near[i + 1];
      const c = far[i + 1];
      const e = far[i];
      if (!a.s || !b.s || !c.s || !e.s) continue;
      const avgY = (a.y + b.y + c.y + e.y) / 4;
      const slope = Math.abs(c.y - a.y) / Math.max(30, rows[r + 1] - rows[r]);
      let colour;
      if (avgY < waterY + 1.5) {
        // Water surface drawn flat at the water level, with a shimmer.
        const shimmer = 0.5 + 0.5 * Math.sin(time * 2.2 + (a.x + a.z) * 0.02);
        colour = mixColour(world.region.palette.water, '#ffffff', shimmer * 0.13);
        const wa = project(cam, a.x, waterY, a.z);
        const wb = project(cam, b.x, waterY, b.z);
        const wc = project(cam, c.x, waterY, c.z);
        const we = project(cam, e.x, waterY, e.z);
        if (!wa || !wb || !wc || !we) continue;
        ctx.beginPath();
        ctx.moveTo(wa.x, wa.y); ctx.lineTo(wb.x, wb.y); ctx.lineTo(wc.x, wc.y); ctx.lineTo(we.x, we.y);
        ctx.closePath();
        ctx.fillStyle = mixColour(colour, t.haze, hazeT);
        ctx.fill();
        continue;
      }
      colour = terrainColour(world, (a.x + c.x) / 2, (a.z + c.z) / 2, avgY, slope);
      // Slope shading: faces tilted toward the light lift, away darken.
      const facing = clamp(((b.y + c.y) - (a.y + e.y)) / 160, -0.32, 0.32);
      colour = facing > 0
        ? mixColour(colour, '#ffffff', facing * 0.55)
        : mixColour(colour, '#141c26', -facing * 0.8);
      if (t.groundDim < 1) colour = mixColour('#10182e', colour, t.groundDim);
      ctx.beginPath();
      ctx.moveTo(a.s.x, a.s.y);
      ctx.lineTo(b.s.x, b.s.y);
      ctx.lineTo(c.s.x, c.s.y);
      ctx.lineTo(e.s.x, e.s.y);
      ctx.closePath();
      ctx.fillStyle = mixColour(colour, t.haze, hazeT);
      ctx.fill();
    }
  }
}

function drawProp(ctx, prop, s, world, time) {
  const h = clamp(17 * prop.scale * s.scale, 2, 150);
  const w = h * 0.42;
  const dim = world.stage.time.groundDim;
  const shade = (hex) => (dim < 1 ? mixColour('#10182e', hex, dim) : hex);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(prop.lean);
  if (prop.kind === 'pine') {
    ctx.fillStyle = shade('#5a4230');
    ctx.fillRect(-w * 0.06, -h * 0.22, w * 0.12, h * 0.22);
    const greens = ['#2e5d33', '#35663a', '#3f7a42'];
    for (let i = 0; i < 3; i++) {
      const ty = -h * (0.18 + i * 0.27);
      const tw = w * (1 - i * 0.24);
      ctx.fillStyle = shade(greens[i]);
      ctx.beginPath();
      ctx.moveTo(-tw / 2, ty);
      ctx.lineTo(tw / 2, ty);
      ctx.lineTo(0, ty - h * 0.42);
      ctx.closePath();
      ctx.fill();
    }
    if (world.region.id === 'snowcap') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(-w * 0.16, -h * 0.86);
      ctx.lineTo(w * 0.16, -h * 0.86);
      ctx.lineTo(0, -h * 1.04);
      ctx.closePath();
      ctx.fill();
    }
  } else if (prop.kind === 'cactus') {
    ctx.fillStyle = shade('#4a7d4f');
    const bw = w * 0.3;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -h * 0.72, bw, h * 0.72, bw / 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-w * 0.52, -h * 0.55, bw * 0.7, h * 0.3, bw * 0.35);
    ctx.roundRect(w * 0.32, -h * 0.62, bw * 0.7, h * 0.34, bw * 0.35);
    ctx.fill();
  } else if (prop.kind === 'palm') {
    ctx.strokeStyle = shade('#7a5c3e');
    ctx.lineWidth = Math.max(1.4, w * 0.09);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(w * 0.22, -h * 0.55, w * 0.42, -h * 0.86);
    ctx.stroke();
    ctx.strokeStyle = shade('#2f7d46');
    ctx.lineWidth = Math.max(1.2, w * 0.07);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI - 0.25;
      ctx.beginPath();
      ctx.moveTo(w * 0.42, -h * 0.86);
      ctx.quadraticCurveTo(
        w * 0.42 + Math.cos(a) * w * 0.55, -h * 0.86 - Math.sin(a) * h * 0.2 - h * 0.08,
        w * 0.42 + Math.cos(a) * w * 0.85, -h * 0.86 - Math.sin(a) * h * 0.12 + h * 0.1,
      );
      ctx.stroke();
    }
  } else {
    // Volcanic rock spire with a hot seam.
    ctx.fillStyle = shade(prop.shade > 0.5 ? '#3d3630' : '#2e2a28');
    ctx.beginPath();
    ctx.moveTo(-w * 0.55, 0);
    ctx.lineTo(-w * 0.18, -h * 0.8);
    ctx.lineTo(w * 0.14, -h);
    ctx.lineTo(w * 0.5, -h * 0.35);
    ctx.lineTo(w * 0.6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(255,${110 + Math.floor(40 * Math.sin(time * 2 + prop.x))},40,0.8)`;
    ctx.lineWidth = Math.max(1, w * 0.05);
    ctx.beginPath();
    ctx.moveTo(w * 0.05, -h * 0.72);
    ctx.lineTo(-w * 0.08, -h * 0.3);
    ctx.lineTo(w * 0.12, -h * 0.08);
    ctx.stroke();
  }
  ctx.restore();
}

function drawProps(ctx, world, cam, time) {
  const p = world.plane;
  const cell = 95;
  const range = Math.min(world.weather.visibility, 2400);
  const cx = p.x + Math.sin(p.heading) * range * 0.45;
  const cz = p.z + Math.cos(p.heading) * range * 0.45;
  const span = Math.ceil(range / cell);
  const baseIx = Math.floor(cx / cell);
  const baseIz = Math.floor(cz / cell);
  const found = [];
  for (let ix = baseIx - span; ix <= baseIx + span; ix++) {
    for (let iz = baseIz - span; iz <= baseIz + span; iz++) {
      const prop = propAtCell(world, ix, iz);
      if (!prop) continue;
      const s = project(cam, prop.x, prop.y, prop.z);
      if (!s || s.depth > range || s.x < -90 || s.x > VIEW.width + 90) continue;
      found.push({ prop, s });
    }
  }
  found.sort((a, b) => b.s.depth - a.s.depth);
  for (const { prop, s } of found.slice(-420)) drawProp(ctx, prop, s, world, time);
}

function drawStrip(ctx, world, cam, strip, time) {
  if (!strip) return;
  const corners = [
    [strip.x - strip.halfWidth, strip.zStart], [strip.x + strip.halfWidth, strip.zStart],
    [strip.x + strip.halfWidth, strip.zEnd], [strip.x - strip.halfWidth, strip.zEnd],
  ].map(([x, z]) => project(cam, x, strip.y, z));
  if (corners.some((c) => !c)) return;
  const night = world.stage.time.groundDim < 0.8;
  ctx.beginPath();
  corners.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
  ctx.closePath();
  ctx.fillStyle = night ? '#3c4148' : '#565b60';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Centreline dashes and threshold bars.
  ctx.fillStyle = '#f4f6f8';
  for (let z = strip.zStart + 46; z < strip.zEnd - 30; z += 92) {
    const a = project(cam, strip.x - 1.1, strip.y + 0.4, z);
    const b = project(cam, strip.x + 1.1, strip.y + 0.4, z + 44);
    if (a && b) ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(2, Math.abs(b.x - a.x)), Math.max(2, Math.abs(b.y - a.y)));
  }
  // Edge lights: amber jewels at dusk and night, plain posts by day.
  for (let z = strip.zStart; z <= strip.zEnd; z += 90) {
    for (const side of [-1, 1]) {
      const s = project(cam, strip.x + side * (strip.halfWidth + 3), strip.y + 1.2, z);
      if (!s) continue;
      const r = clamp(1.5 * s.scale, 1.2, 5);
      if (night) {
        const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 4);
        glow.addColorStop(0, 'rgba(255,196,92,0.9)');
        glow.addColorStop(1, 'rgba(255,196,92,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(s.x - r * 4, s.y - r * 4, r * 8, r * 8);
      }
      ctx.fillStyle = '#ffc45c';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRing(ctx, ring, s, active, time) {
  const r = clamp(ring.radius * s.scale, 5, 420);
  const pulse = active ? 1 + Math.sin(time * 4) * 0.045 : 1;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.scale(pulse, pulse);
  ctx.lineWidth = clamp(r * 0.11, 2.5, 17);
  ctx.strokeStyle = active ? '#ffd23e' : 'rgba(94,205,255,0.75)';
  ctx.shadowColor = active ? 'rgba(255,190,40,0.95)' : 'rgba(80,180,255,0.7)';
  ctx.shadowBlur = active ? 24 : 10;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = clamp(r * 0.035, 1, 5);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
  ctx.stroke();
  // Chevrons on the active ring point the way through.
  if (active) {
    ctx.fillStyle = '#ffd23e';
    for (const a of [-Math.PI / 2, Math.PI / 2]) {
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      ctx.beginPath();
      ctx.moveTo(x - 9, y - Math.sign(y || 1) * 13);
      ctx.lineTo(x + 9, y - Math.sign(y || 1) * 13);
      ctx.lineTo(x, y + Math.sign(y || 1) * 4);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function groundEllipse(ctx, cam, x, y, z, radius, stroke, fill) {
  const s = project(cam, x, y, z);
  if (!s) return null;
  const rx = clamp(radius * s.scale, 3, 520);
  ctx.beginPath();
  ctx.ellipse(s.x, s.y, rx, rx * 0.34, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = clamp(rx * 0.05, 1.6, 7); ctx.stroke(); }
  return s;
}

function drawObjectives(ctx, world, cam, time) {
  const p = world.plane;
  drawStrip(ctx, world, cam, world.homeStrip, time);
  drawStrip(ctx, world, cam, world.runway, time);

  // Thermal columns: translucent rising cylinders with circling birds.
  for (const th of world.thermals) {
    const base = project(cam, th.x, world.heightAt(th.x, th.z), th.z);
    const top = project(cam, th.x, world.heightAt(th.x, th.z) + 430, th.z);
    if (!base || !top || base.depth > 3200) continue;
    const w = clamp(th.radius * base.scale * 0.72, 8, 210);
    const grad = ctx.createLinearGradient(base.x - w / 2, 0, base.x + w / 2, 0);
    grad.addColorStop(0, 'rgba(255,244,200,0)');
    grad.addColorStop(0.5, 'rgba(255,244,200,0.13)');
    grad.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
    ctx.strokeStyle = 'rgba(40,44,52,0.8)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const a = time * 0.9 + i * 2.1 + th.x;
      const bx = base.x + Math.cos(a) * w * 0.3;
      const by = lerp(base.y, top.y, 0.45 + i * 0.16) + Math.sin(a * 2) * 5;
      const flap = Math.sin(time * 9 + i * 2) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by + flap);
      ctx.quadraticCurveTo(bx, by - 3, bx + 8, by + flap);
      ctx.stroke();
    }
  }

  if (world.kind === 'rings') {
    const active = world.rings.find((r) => !r.taken);
    const sorted = [...world.rings].filter((r) => !r.taken).sort((a, b) => b.z - a.z);
    for (const ring of sorted) {
      const s = project(cam, ring.x, ring.y, ring.z);
      if (s) drawRing(ctx, ring, s, ring === active, time);
    }
  }

  if (world.kind === 'cargo' && world.target) {
    const t = world.target;
    groundEllipse(ctx, cam, t.x, t.y + 1, t.z, t.radius, '#ffd23e', 'rgba(255,210,62,0.16)');
    groundEllipse(ctx, cam, t.x, t.y + 1, t.z, t.radius * 0.55, '#ffffff', null);
    groundEllipse(ctx, cam, t.x, t.y + 1, t.z, t.radius * 0.2, null, '#e0483a');
    const beamBase = project(cam, t.x, t.y, t.z);
    const beamTop = project(cam, t.x, t.y + 330, t.z);
    if (beamBase && beamTop) {
      const grad = ctx.createLinearGradient(0, beamTop.y, 0, beamBase.y);
      grad.addColorStop(0, 'rgba(255,210,62,0)');
      grad.addColorStop(1, 'rgba(255,210,62,0.4)');
      ctx.fillStyle = grad;
      const w = clamp(7 * beamBase.scale, 2, 26);
      ctx.fillRect(beamBase.x - w / 2, beamTop.y, w, beamBase.y - beamTop.y);
    }
    // Aim marker: where the crate would land if released now.
    if (world.cratesLeft > 0 && !p.onGround) {
      const aim = world.aimPoint();
      const ay = world.heightAt(aim.x, aim.z) + 1.5;
      const s = groundEllipse(ctx, cam, aim.x, ay, aim.z, 26, '#7dff8a', null);
      if (s) {
        ctx.strokeStyle = '#7dff8a';
        ctx.lineWidth = 2.4;
        const r = clamp(15 * s.scale, 5, 40);
        ctx.beginPath();
        ctx.moveTo(s.x - r, s.y); ctx.lineTo(s.x + r, s.y);
        ctx.moveTo(s.x, s.y - r * 0.5); ctx.lineTo(s.x, s.y + r * 0.5);
        ctx.stroke();
      }
    }
  }

  for (const crate of world.crates) {
    const s = project(cam, crate.x, crate.y, crate.z);
    if (!s) continue;
    const size = clamp(4.4 * s.scale, 3, 44);
    if (!crate.landed) {
      ctx.fillStyle = '#e0483a';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y - size * 1.15, size * 1.25, size * 0.55, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(s.x - size * 1.2, s.y - size * 1.1); ctx.lineTo(s.x, s.y);
      ctx.moveTo(s.x + size * 1.2, s.y - size * 1.1); ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
    ctx.fillStyle = crate.hit ? '#5da85a' : '#a9743f';
    ctx.fillRect(s.x - size / 2, s.y - size / 2, size, size);
    ctx.strokeStyle = '#5e3d1e';
    ctx.strokeRect(s.x - size / 2, s.y - size / 2, size, size);
  }

  if (world.kind === 'photo' && world.target) {
    const t = world.target;
    const baseY = world.heightAt(t.x, t.z);
    const s = project(cam, t.x, baseY, t.z);
    if (s) {
      const h = clamp(74 * s.scale, 8, 330);
      const w = h * 0.3;
      // Landmark tower with a lit lantern room.
      ctx.fillStyle = '#e8e2d4';
      ctx.beginPath();
      ctx.moveTo(s.x - w / 2, s.y);
      ctx.lineTo(s.x - w * 0.3, s.y - h);
      ctx.lineTo(s.x + w * 0.3, s.y - h);
      ctx.lineTo(s.x + w / 2, s.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c94a3c';
      ctx.fillRect(s.x - w * 0.42, s.y - h * 0.62, w * 0.84, h * 0.16);
      ctx.fillRect(s.x - w * 0.36, s.y - h * 0.3, w * 0.72, h * 0.16);
      ctx.fillStyle = '#ffd23e';
      ctx.shadowColor = 'rgba(255,210,62,0.95)';
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(s.x, s.y - h - h * 0.05, Math.max(3, w * 0.22), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#3a3f47';
      ctx.beginPath();
      ctx.moveTo(s.x - w * 0.42, s.y - h - h * 0.1);
      ctx.lineTo(s.x + w * 0.42, s.y - h - h * 0.1);
      ctx.lineTo(s.x, s.y - h - h * 0.3);
      ctx.closePath();
      ctx.fill();
    }
    groundEllipse(ctx, cam, t.x, baseY + 1, t.z, 95, 'rgba(125,255,138,0.8)', null);
  }

  if (world.kind === 'rescue' && world.target && !world.target.hidden) {
    const t = world.target;
    groundEllipse(ctx, cam, t.x, t.y + 1, t.z, 60, '#7dff8a', 'rgba(125,255,138,0.18)');
  }
  if (world.kind === 'rescue' && world.target && world.signalStrength() > 0.72) {
    // Close in: a smoke column gives the camp away before the marker does.
    const t = world.target;
    for (let i = 0; i < 6; i++) {
      const s = project(cam, t.x + Math.sin(time + i) * 6, t.y + 18 + i * 26, t.z);
      if (!s) continue;
      ctx.fillStyle = `rgba(240,240,240,${0.5 - i * 0.06})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, clamp((9 + i * 5) * s.scale, 3, 60), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (world.kind === 'ghost' && world.rival) {
    const gate = world.target;
    const gs = project(cam, gate.x, gate.y, gate.z);
    if (gs) drawRing(ctx, { radius: 46 }, gs, true, time);
    const r = world.rival;
    const s = project(cam, r.pos.x, r.pos.y, r.pos.z);
    if (s) drawRival(ctx, s.x, s.y, clamp(15.5 * s.scale * 3.1, 16, 175), r.roll ?? 0, time);
  }
}

function drawWeatherFx(ctx, world, time) {
  const w = world.weather;
  const p = world.plane;
  if (w.precip === 'rain') {
    ctx.strokeStyle = 'rgba(190,215,240,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 150; i++) {
      const x = (hash2(i, 3, 9) * VIEW.width + time * (240 + world.wind.x * 22)) % VIEW.width;
      const y = (hash2(i, 5, 9) * VIEW.height + time * 880) % VIEW.height;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7 - world.wind.x * 0.7, y + 26);
    }
    ctx.stroke();
  } else if (w.precip === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 190; i++) {
      const x = (hash2(i, 3, 9) * VIEW.width + Math.sin(time * 1.4 + i) * 26 + time * world.wind.x * 9) % VIEW.width;
      const y = (hash2(i, 5, 9) * VIEW.height + time * 130) % VIEW.height;
      const r = 1.2 + hash2(i, 7, 9) * 2.6;
      ctx.beginPath();
      ctx.arc((x + VIEW.width) % VIEW.width, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (world.stage.weatherId === 'fog') {
    const grad = ctx.createLinearGradient(0, VIEW.height * 0.3, 0, VIEW.height);
    grad.addColorStop(0, 'rgba(226,234,240,0.25)');
    grad.addColorStop(1, 'rgba(226,234,240,0.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  if (world.lightning > 0) {
    ctx.fillStyle = `rgba(235,242,255,${clamp(world.lightning * 2.6, 0, 0.5)})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  // Speed streaks at the frame edges when fast and low.
  const agl = p.y - world.heightAt(p.x, p.z);
  if (p.speed > 84 && agl < 260) {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 22; i++) {
      const side = i % 2 === 0 ? 0 : VIEW.width;
      const y = hash2(i, Math.floor(time * 7), 21) * VIEW.height;
      const len = 60 + hash2(i, 4, 21) * 130;
      ctx.moveTo(side, y);
      ctx.lineTo(side + (side === 0 ? len : -len), y + (y - VIEW.height / 2) * 0.12);
    }
    ctx.stroke();
  }
}

/** Draw one full frame of flight: sky, terrain, props, objectives, plane. */
export function drawScene(ctx, world, time) {
  const cam = makeCamera(world);
  ctx.save();
  if (world.shake > 0.02) {
    const s = world.shake * 5;
    ctx.translate(Math.sin(time * 47) * s, Math.cos(time * 53) * s);
  }
  drawSky(ctx, world, time);
  drawClouds(ctx, world, cam, time);
  drawTerrain(ctx, world, cam, time);
  drawObjectives(ctx, world, cam, time);
  drawProps(ctx, world, cam, time);

  // Ground shadow: grounds the aircraft in the valley visually.
  const p = world.plane;
  const groundY = world.heightAt(p.x, p.z);
  const shadow = project(cam, p.x + 14, groundY + 1, p.z + 22);
  if (shadow && p.y - groundY < 520) {
    const r = clamp(15 * shadow.scale, 6, 90);
    ctx.fillStyle = 'rgba(20,28,20,0.32)';
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, r, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // The aircraft, large in frame, low-centre like a chase camera.
  const planeScreen = project(cam, p.x, p.y, p.z);
  if (planeScreen) {
    drawAircraft(ctx, planeScreen.x, planeScreen.y, 330, p.roll * 0.92, p.pitch, time);
  }
  drawWeatherFx(ctx, world, time);
  ctx.restore();
  return cam;
}
