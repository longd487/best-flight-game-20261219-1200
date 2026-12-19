// Ridge Runner II — the lit instrument panel and flight HUD.
// Altitude, speed and heading are always on screen three ways: tapes at
// the frame edges, a compass strip, and a row of glowing round gauges
// along the bottom, because that is what a flown cockpit looks like.

import { VIEW, clamp, formatClock, headingDeg, toFeet, toKnots, wrapAngle } from './config.js';
import { OBJECTIVES } from './campaign.js';
import { project } from './render.js';

const INK = '#eaf4ff';
const AMBER = '#ffc45c';
const GREEN = '#7dff8a';
const RED = '#ff5a4a';

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(10,16,28,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,190,235,0.4)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function text(ctx, str, x, y, size = 16, colour = INK, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

function drawCompass(ctx, world) {
  const cx = VIEW.width / 2;
  const y = 34;
  panel(ctx, cx - 210, 12, 510, 44, 0.68);
  const heading = headingDeg(world.plane.heading);
  const pxPerDeg = 3.4;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - 200, 14, 400, 40);
  ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(heading / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (deg - heading + (deg - heading > 180 ? -360 : deg - heading < -180 ? 360 : 0)) * pxPerDeg;
    if (x < cx - 205 || x > cx + 205) continue;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? INK : 'rgba(234,244,255,0.55)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y + 8);
    ctx.lineTo(x, y + (major ? 18 : 13));
    ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] ?? String(deg / 10).padStart(2, '0');
      text(ctx, label, x, y - 8, 15, deg === 0 ? AMBER : INK, 'center', 700);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx - 8, 58);
  ctx.lineTo(cx + 8, 58);
  ctx.lineTo(cx, 48);
  ctx.closePath();
  ctx.fill();
  text(ctx, `${String(Math.round(heading)).padStart(3, '0')}°`, cx + 246, y, 20, AMBER, 'left', 800);
}

function drawTape(ctx, x, y, h, value, step, format, label, colour) {
  panel(ctx, x, y - 26, 86, h + 26, 0.68);
  const cy = y + h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 2, y + 2, 82, h - 4);
  ctx.clip();
  const pxPerUnit = h / (step * 6);
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    const ty = cy - (v - value) * pxPerUnit;
    ctx.strokeStyle = 'rgba(234,244,255,0.6)';
    ctx.beginPath();
    ctx.moveTo(x + 58, ty);
    ctx.lineTo(x + 78, ty);
    ctx.stroke();
    text(ctx, format(v), x + 54, ty, 14, INK, 'right', 600);
  }
  ctx.restore();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x + 6, cy - 17, 74, 34, 6);
  ctx.fill();
  text(ctx, format(value), x + 43, cy, 19, '#10182e', 'center', 800);
  text(ctx, label, x + 43, y - 14, 13, INK, 'center', 700);
}

function gauge(ctx, cx, cy, r, label, drawFace) {
  const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
  grad.addColorStop(0, '#2c3a52');
  grad.addColorStop(1, '#111a2a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,92,0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
  ctx.clip();
  drawFace(cx, cy, r - 4);
  ctx.restore();
  text(ctx, label, cx, cy + r + 13, 11, 'rgba(234,244,255,0.85)', 'center', 700);
}

function needle(ctx, cx, cy, r, angle, colour = AMBER) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(angle) * r * 0.18, cy - Math.sin(angle) * r * 0.18);
  ctx.lineTo(cx + Math.cos(angle) * r * 0.82, cy + Math.sin(angle) * r * 0.82);
  ctx.stroke();
  ctx.fillStyle = '#eaf4ff';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
}

function dialTicks(ctx, cx, cy, r, from, to, count, labels) {
  for (let i = 0; i <= count; i++) {
    const a = from + ((to - from) * i) / count;
    const inner = i % 2 === 0 ? 0.78 : 0.86;
    ctx.strokeStyle = 'rgba(234,244,255,0.85)';
    ctx.lineWidth = i % 2 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * inner, cy + Math.sin(a) * r * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95);
    ctx.stroke();
    if (labels && labels[i] !== undefined) {
      text(ctx, labels[i], cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6, 11, INK, 'center', 700);
    }
  }
}

function drawGauges(ctx, world) {
  const p = world.plane;
  const cy = VIEW.height - 74;
  const r = 46;
  panel(ctx, VIEW.width / 2 - 330, VIEW.height - 138, 660, 128, 0.66);
  const xs = [-252, -126, 0, 126, 252].map((d) => VIEW.width / 2 + d);
  const knots = toKnots(p.speed);
  gauge(ctx, xs[0], cy, r, 'AIRSPEED KT', (cx, gy, gr) => {
    const from = Math.PI * 0.75;
    const to = Math.PI * 2.25;
    dialTicks(ctx, cx, gy, gr, from, to, 10, ['0', '', '40', '', '80', '', '120', '', '160', '', '200']);
    // Stall arc in red at the slow end.
    ctx.strokeStyle = RED;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, gy, gr * 0.9, from, from + ((to - from) * toKnots(world.stats.stallSpeed)) / 200);
    ctx.stroke();
    needle(ctx, cx, gy, gr, from + ((to - from) * clamp(knots, 0, 200)) / 200);
  });
  gauge(ctx, xs[1], cy, r, 'ATTITUDE', (cx, gy, gr) => {
    ctx.save();
    ctx.translate(cx, gy);
    ctx.rotate(-p.roll);
    const pitchPx = clamp(p.pitch, -0.5, 0.5) * gr * 1.5;
    ctx.fillStyle = '#3d7dc4';
    ctx.fillRect(-gr, -gr + pitchPx, gr * 2, gr - pitchPx);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(-gr, pitchPx, gr * 2, gr - pitchPx);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-gr, pitchPx);
    ctx.lineTo(gr, pitchPx);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(cx - gr * 0.55, gy);
    ctx.lineTo(cx - gr * 0.16, gy);
    ctx.lineTo(cx, gy + 5);
    ctx.lineTo(cx + gr * 0.16, gy);
    ctx.lineTo(cx + gr * 0.55, gy);
    ctx.stroke();
  });
  gauge(ctx, xs[2], cy, r, 'ALTITUDE FT', (cx, gy, gr) => {
    const feet = toFeet(p.y);
    dialTicks(ctx, cx, gy, gr, -Math.PI / 2, Math.PI * 1.5, 10, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '']);
    needle(ctx, cx, gy, gr, -Math.PI / 2 + ((feet % 1000) / 1000) * Math.PI * 2);
    needle(ctx, cx, gy, gr * 0.62, -Math.PI / 2 + ((feet % 10000) / 10000) * Math.PI * 2, INK);
  });
  gauge(ctx, xs[3], cy, r, 'HEADING', (cx, gy, gr) => {
    const heading = headingDeg(p.heading);
    for (let d = 0; d < 360; d += 30) {
      const a = ((d - heading - 90) * Math.PI) / 180;
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] ?? String(d / 10);
      text(ctx, label, cx + Math.cos(a) * gr * 0.72, gy + Math.sin(a) * gr * 0.72, 12,
        d === 0 ? AMBER : INK, 'center', 800);
    }
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(cx - 6, gy - gr * 0.98);
    ctx.lineTo(cx + 6, gy - gr * 0.98);
    ctx.lineTo(cx, gy - gr * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, gy + gr * 0.4);
    ctx.lineTo(cx, gy - gr * 0.55);
    ctx.stroke();
  });
  gauge(ctx, xs[4], cy, r, 'VERT SPEED', (cx, gy, gr) => {
    dialTicks(ctx, cx, gy, gr, Math.PI * 0.75, Math.PI * 2.25, 8, ['-2', '', '-1', '', '0', '', '1', '', '2']);
    const fpm = clamp(p.vsi * 196.85, -2000, 2000);
    needle(ctx, cx, gy, gr, Math.PI * 1.5 + (fpm / 2000) * Math.PI * 0.75);
  });
}

function bar(ctx, x, y, w, frac, colour, label, valueText) {
  text(ctx, label, x, y - 11, 12, INK, 'left', 700);
  text(ctx, valueText, x + w, y - 11, 12, colour, 'right', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 11, 5);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(6, w * clamp(frac, 0, 1)), 11, 5);
  ctx.fill();
}

function drawObjectivePanel(ctx, world) {
  const stage = world.stage;
  const objective = OBJECTIVES[world.kind];
  panel(ctx, 18, 14, 372, 104, 0.8);
  text(ctx, `${objective.icon} ${stage.name.toUpperCase()}`, 34, 36, 19, AMBER, 'left', 800);
  text(ctx, objective.verb, 34, 60, 15, INK, 'left', 600);
  const detail = world.kind === 'rings'
    ? `Ring ${Math.min(world.progress + 1, world.progressTotal)} of ${world.progressTotal}`
    : world.kind === 'cargo'
      ? `Crates in hold: ${world.cratesLeft}  ·  SPACE to drop`
      : world.kind === 'photo'
        ? world.photoFramed ? 'FRAMED — hold her steady…' : 'Centre the landmark in the brackets'
        : world.kind === 'rescue'
          ? 'Signal grows as you close in — stay low'
          : world.kind === 'ghost'
            ? world.rival.finished ? 'Rival home — finish for second place' : 'The red courier is on the same route'
            : 'Gear down, speed down, aim for the threshold';
  text(ctx, detail, 34, 84, 14, 'rgba(234,244,255,0.85)', 'left', 600);
  // Progress bar: rings, photo hold, signal, race or approach.
  const frac = world.kind === 'rings' ? world.progress / world.progressTotal : clamp(world.progress, 0, 1);
  bar(ctx, 34, 98, 340, frac, GREEN, '', '');
}

function drawStatusPanel(ctx, world) {
  const p = world.plane;
  panel(ctx, VIEW.width - 268, 14, 250, 132, 0.8);
  const x = VIEW.width - 250;
  text(ctx, `⏱ ${formatClock(world.timeLeft)}`, x, 38, 24, world.timeLeft < 25 ? RED : INK, 'left', 800);
  text(ctx, `SCORE ${world.score}`, VIEW.width - 34, 38, 17, AMBER, 'right', 800);
  bar(ctx, x, 72, 214, p.fuel / world.stats.fuelMax, p.fuel < 18 ? RED : AMBER, 'FUEL', `${Math.round(p.fuel)}`);
  bar(ctx, x, 104, 214, p.hull / world.stats.hullMax, p.hull < 35 ? RED : GREEN, 'HULL', `${Math.max(0, Math.round(p.hull))}`);
  text(ctx, `${world.weather.label} · ${world.stage.time.label}`, x, 132, 13, 'rgba(234,244,255,0.85)', 'left', 600);
  if (world.stats.hudAid >= 3) {
    text(ctx, `wind ${Math.round(Math.hypot(world.wind.x, world.wind.z))} m/s`, VIEW.width - 34, 132, 13, INK, 'right', 600);
  }
}

function drawRouteMap(ctx, world) {
  const x = VIEW.width - 178;
  const y = 158;
  const w = 160;
  const h = 178;
  panel(ctx, x, y, w, h, 0.72);
  text(ctx, 'ROUTE', x + w / 2, y + 16, 12, INK, 'center', 800);
  const zMax = 4300;
  const toMap = (wx, wz) => [
    x + w / 2 + clamp((wx - world.centerX(wz)) / 14, -w / 2 + 12, w / 2 - 12),
    y + h - 14 - clamp(wz / zMax, 0, 1) * (h - 44),
  ];
  ctx.strokeStyle = 'rgba(125,255,138,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let z = 0; z <= zMax; z += 220) {
    const [mx, my] = toMap(world.centerX(z), z);
    if (z === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.stroke();
  const marker = world.markerPoint();
  if (marker) {
    const [mx, my] = toMap(marker.x, marker.z);
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (world.rival) {
    const [mx, my] = toMap(world.rival.pos.x, world.rival.pos.z);
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const [px, py] = toMap(world.plane.x, world.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(world.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMarker(ctx, world, cam, time) {
  const marker = world.markerPoint();
  if (!marker) return;
  const dist = world.markerDistance();
  if (dist > world.stats.markerRange && world.kind !== 'rings') {
    // Avionics range: beyond it, only an edge arrow hints the way.
  }
  const s = project(cam, marker.x, marker.y, marker.z);
  const bearing = Math.atan2(marker.x - world.plane.x, marker.z - world.plane.z);
  const offNose = wrapAngle(bearing - world.plane.heading);
  let mx;
  let my;
  if (s && s.x > 40 && s.x < VIEW.width - 40 && s.y > 70 && s.y < VIEW.height - 170) {
    mx = s.x;
    my = s.y;
  } else {
    mx = clamp(VIEW.width / 2 + Math.tan(clamp(offNose, -1.2, 1.2)) * 520, 56, VIEW.width - 56);
    my = clamp(VIEW.height / 2 - 60, 90, VIEW.height - 220);
  }
  const pulse = 1 + Math.sin(time * 5) * 0.12;
  ctx.save();
  ctx.translate(mx, my);
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3;
  ctx.shadowColor = 'rgba(255,196,92,0.9)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(17, 0);
  ctx.lineTo(0, 17);
  ctx.lineTo(-17, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  if (world.stats.hudAid >= 1 || dist < 1800) {
    text(ctx, dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`, mx, my + 34, 15, AMBER, 'center', 800);
  }
}

function drawWarnings(ctx, world, time) {
  const p = world.plane;
  const agl = p.y - world.heightAt(p.x, p.z);
  const warnings = [];
  if (p.stalled) warnings.push(['STALL', RED]);
  if (world.stats.hudAid >= 2 && agl < 85 && p.vsi < -6 && !p.onGround) warnings.push(['PULL UP', RED]);
  else if (agl < 55 && p.vsi < -9 && !p.onGround) warnings.push(['SINK RATE', AMBER]);
  if (p.fuel < 16) warnings.push(['LOW FUEL', AMBER]);
  if (p.inThermal) warnings.push(['THERMAL LIFT', GREEN]);
  if (world.timeLeft < 25) warnings.push(['TIME', RED]);
  warnings.forEach(([label, colour], i) => {
    if (colour === RED && Math.floor(time * 3) % 2 === 0 && label !== 'STALL') return;
    const y = 150 + i * 40;
    panel(ctx, VIEW.width / 2 - 105, y - 17, 210, 34, 0.72);
    text(ctx, `⚠ ${label}`, VIEW.width / 2, y, 19, colour, 'center', 800);
  });
  if (world.messageTime > 0 && world.message) {
    panel(ctx, VIEW.width / 2 - 330, VIEW.height - 196, 660, 40, 0.66);
    text(ctx, world.message, VIEW.width / 2, VIEW.height - 176, 18, INK, 'center', 700);
  }
}

function drawPhotoFrame(ctx, world) {
  if (world.kind !== 'photo') return;
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2 + 18;
  const w = 320;
  const h = 200;
  ctx.strokeStyle = world.photoFramed ? GREEN : 'rgba(234,244,255,0.75)';
  ctx.lineWidth = 3.4;
  const corner = 44;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * w / 2, cy + sy * h / 2 - sy * corner);
    ctx.lineTo(cx + sx * w / 2, cy + sy * h / 2);
    ctx.lineTo(cx + sx * w / 2 - sx * corner, cy + sy * h / 2);
    ctx.stroke();
  }
  bar(ctx, cx - 130, cy + h / 2 - 24, 260, world.progress, GREEN, 'SURVEY', `${Math.round(world.progress * 100)}%`);
}

function drawSignalMeter(ctx, world, time) {
  if (world.kind !== 'rescue') return;
  const strength = world.signalStrength();
  const x = VIEW.width / 2 - 170;
  const y = 196;
  panel(ctx, x - 14, y - 34, 368, 62, 0.66);
  text(ctx, 'BEACON SIGNAL', x, y - 16, 13, INK, 'left', 800);
  const beep = Math.floor(time * (1.5 + strength * 6)) % 2 === 0;
  text(ctx, beep ? '●' : '○', x + 330, y - 16, 17, strength > 0.7 ? GREEN : AMBER, 'center', 800);
  bar(ctx, x, y + 8, 340, strength, strength > 0.7 ? GREEN : AMBER, '', `${Math.round(strength * 100)}%`);
}

/** The whole flight HUD over one rendered frame. */
export function drawHud(ctx, world, cam, time) {
  const p = world.plane;
  drawCompass(ctx, world);
  drawObjectivePanel(ctx, world);
  drawStatusPanel(ctx, world);
  drawRouteMap(ctx, world);
  drawTape(ctx, 18, 252, 300, toKnots(p.speed), 20, (v) => String(Math.round(v)), 'KNOTS', AMBER);
  drawTape(ctx, VIEW.width - 104, 392, 300, toFeet(p.y), 500, (v) => String(Math.round(v)), 'FEET', GREEN);
  // Throttle quadrant beside the speed tape.
  panel(ctx, 116, 252, 34, 300, 0.55);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(128, 268, 10, 268);
  ctx.fillStyle = AMBER;
  const ty = 268 + (1 - p.throttle) * 268;
  ctx.fillRect(120, ty - 7, 26, 14);
  text(ctx, 'THR', 133, 238, 12, INK, 'center', 800);
  drawMarker(ctx, world, cam, time);
  drawPhotoFrame(ctx, world);
  drawSignalMeter(ctx, world, time);
  drawWarnings(ctx, world, time);
  drawGauges(ctx, world);
}
