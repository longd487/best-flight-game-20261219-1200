// Ridge Runner II — menu screens over the live valley.
// Title, campaign map, hangar refits, sortie briefing, pause/help and the
// results board. The flight scene keeps rendering behind every screen, so
// the game never looks like a form: it looks like a place you are parked.

import { VIEW, formatClock } from './config.js';
import { MEDAL_MARK, OBJECTIVES, REGIONS, SORTIES, TIMES, WEATHER } from './campaign.js';
import { REFIT_SYSTEMS, aircraftStats, nextTier } from './refits.js';

const INK = '#eaf4ff';
const AMBER = '#ffc45c';
const GREEN = '#7dff8a';
const DIM = 'rgba(234,244,255,0.72)';

function text(ctx, str, x, y, size = 17, colour = INK, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(8,14,26,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,190,235,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function shade(ctx, alpha = 0.38) {
  ctx.fillStyle = `rgba(6,10,20,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function wrap(ctx, str, x, y, maxWidth, size, colour, lineHeight = size * 1.45) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, colour);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, colour);
  return cy;
}

export function drawTitle(ctx, save, time) {
  shade(ctx, 0.3);
  const cx = VIEW.width / 2;
  text(ctx, 'RIDGE RUNNER II', cx, 168, 84, '#ffffff', 'center', 900);
  text(ctx, '—  T W E L V E   V A L L E Y S  —', cx, 228, 30, AMBER, 'center', 800);
  text(ctx, 'An air-courier campaign: 6 regions · 12 sorties · 36 stages · 24 refits', cx, 272, 20, INK, 'center', 600);
  const done = Object.keys(save.medals).length;
  panel(ctx, cx - 330, 322, 660, 196, 0.72);
  const rows = [
    ['ENTER', done > 0 ? 'Continue the campaign' : 'Start the campaign'],
    ['B', 'Hangar — spend credits on 24 refits'],
    ['H', 'How to fly'],
    ['M', 'Mute'],
  ];
  rows.forEach(([key, label], i) => {
    const y = 362 + i * 42;
    ctx.fillStyle = 'rgba(255,196,92,0.18)';
    ctx.beginPath();
    ctx.roundRect(cx - 290, y - 16, 92, 32, 7);
    ctx.fill();
    text(ctx, key, cx - 244, y, 16, AMBER, 'center', 800);
    text(ctx, label, cx - 176, y, 19, INK, 'left', 600);
  });
  if (done > 0) {
    text(ctx, `${done} of 12 sorties flown · ${save.credits} credits in the purse`, cx, 552, 18, GREEN, 'center', 700);
  }
  const blink = Math.sin(time * 3.2) > -0.25;
  if (blink) text(ctx, 'Press ENTER to fly', cx, 640, 24, '#ffffff', 'center', 800);
  text(ctx, 'Arrows / WASD fly · Shift/Ctrl throttle · SPACE action · P pause', cx, 724, 16, DIM, 'center', 600);
}

export function drawCampaign(ctx, save, cursor) {
  shade(ctx, 0.52);
  panel(ctx, 120, 56, VIEW.width - 240, VIEW.height - 112, 0.86);
  text(ctx, 'THE TWELVE VALLEYS', VIEW.width / 2, 102, 34, '#ffffff', 'center', 900);
  text(ctx, `Purse: ${save.credits} credits · ENTER briefing · B hangar · ESC title`, VIEW.width / 2, 140, 16, DIM, 'center', 600);
  SORTIES.forEach((sortie, i) => {
    const col = i < 6 ? 0 : 1;
    const row = i % 6;
    const x = 168 + col * 512;
    const y = 196 + row * 84;
    const unlocked = i <= save.unlocked;
    const medal = save.medals[i];
    if (i === cursor) {
      ctx.fillStyle = 'rgba(255,196,92,0.2)';
      ctx.beginPath();
      ctx.roundRect(x - 14, y - 34, 492, 74, 10);
      ctx.fill();
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const region = REGIONS[sortie.region];
    text(ctx, `${String(i + 1).padStart(2, '0')}`, x, y - 12, 22, unlocked ? AMBER : DIM, 'left', 900);
    text(ctx, unlocked ? sortie.name : '— locked —', x + 52, y - 13, 21, unlocked ? INK : DIM, 'left', 800);
    const legs = sortie.legs.map((l) => OBJECTIVES[l.objective].icon).join(' ');
    text(ctx, unlocked
      ? `${region.name} · ${WEATHER[sortie.weather].label} · ${TIMES[sortie.time].label} · ${legs}`
      : 'Finish the sortie before this one', x + 52, y + 15, 14.5, DIM, 'left', 600);
    if (medal) {
      const colour = medal === 'gold' ? AMBER : medal === 'silver' ? '#dfe9f2' : '#d99a5b';
      text(ctx, MEDAL_MARK[medal], x + 452, y - 12, 16, colour, 'right', 800);
    } else if (unlocked) {
      text(ctx, `${sortie.purse} cr`, x + 452, y - 12, 15, GREEN, 'right', 700);
    }
  });
}

export function drawHangar(ctx, save, cursor, note) {
  shade(ctx, 0.55);
  panel(ctx, 96, 48, VIEW.width - 192, VIEW.height - 96, 0.88);
  const stats = aircraftStats(save.levels);
  text(ctx, 'HANGAR — REFITS', VIEW.width / 2, 92, 34, '#ffffff', 'center', 900);
  text(ctx, `Purse: ${save.credits} credits · ↑↓ choose system · ENTER buy next tier · ESC back`, VIEW.width / 2, 128, 16, DIM, 'center', 600);
  REFIT_SYSTEMS.forEach((system, i) => {
    const y = 186 + i * 82;
    const level = save.levels[system.id] ?? 0;
    const next = nextTier(save.levels, system.id);
    if (i === cursor) {
      ctx.fillStyle = 'rgba(255,196,92,0.18)';
      ctx.beginPath();
      ctx.roundRect(140, y - 36, VIEW.width - 280, 76, 10);
      ctx.fill();
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    text(ctx, `${system.icon} ${system.name}`, 168, y - 14, 21, INK, 'left', 800);
    text(ctx, system.blurb, 168, y + 14, 14, DIM, 'left', 600);
    // Tier pips: filled = owned, hollow = still on the shelf.
    for (let t = 0; t < 4; t++) {
      const px = 468 + t * 34;
      ctx.beginPath();
      ctx.arc(px, y - 12, 11, 0, Math.PI * 2);
      if (t < level) {
        ctx.fillStyle = GREEN;
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(234,244,255,0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    if (next) {
      const afford = save.credits >= next.cost;
      text(ctx, `Next: ${next.name}`, 640, y - 14, 17, afford ? INK : DIM, 'left', 700);
      text(ctx, next.desc, 640, y + 14, 14, DIM, 'left', 600);
      text(ctx, `${next.cost} cr`, VIEW.width - 168, y - 12, 19, afford ? GREEN : '#ff8a7a', 'right', 800);
    } else {
      text(ctx, 'Top tier fitted — nothing left to buy', 640, y - 4, 17, GREEN, 'left', 700);
    }
  });
  const summary = `Top speed ${Math.round(stats.maxSpeed * 1.944)} kt · stall ${Math.round(stats.stallSpeed * 1.944)} kt · ` +
    `hull ${stats.hullMax} · fuel ${stats.fuelMax} · crates ${stats.crates} · pay ×${stats.payMultiplier.toFixed(2)}`;
  text(ctx, summary, VIEW.width / 2, VIEW.height - 92, 16, AMBER, 'center', 700);
  if (note) text(ctx, note, VIEW.width / 2, VIEW.height - 62, 16, GREEN, 'center', 700);
}

export function drawBriefing(ctx, sortieIndex, save) {
  const sortie = SORTIES[sortieIndex];
  const region = REGIONS[sortie.region];
  shade(ctx, 0.5);
  panel(ctx, 250, 92, VIEW.width - 500, VIEW.height - 184, 0.88);
  const cx = VIEW.width / 2;
  text(ctx, `SORTIE ${sortieIndex + 1} OF 12 · ${region.name.toUpperCase()}`, cx, 150, 17, AMBER, 'center', 800);
  text(ctx, sortie.name, cx, 198, 44, '#ffffff', 'center', 900);
  text(ctx, region.tagline, cx, 240, 18, DIM, 'center', 600);
  wrap(ctx, sortie.brief, 330, 292, VIEW.width - 660, 18, INK, 27);
  const facts = [
    ['Weather', WEATHER[sortie.weather].label],
    ['Light', TIMES[sortie.time].label],
    ['Purse', `${sortie.purse} credits`],
    ['Gold par', formatClock(sortie.legs.reduce((n, l) => n + l.par, 0))],
  ];
  facts.forEach(([label, value], i) => {
    const x = 360 + i * 180;
    text(ctx, label.toUpperCase(), x, 398, 13, DIM, 'center', 800);
    text(ctx, value, x, 426, 20, AMBER, 'center', 800);
  });
  sortie.legs.forEach((legDef, i) => {
    const y = 486 + i * 56;
    const objective = OBJECTIVES[legDef.objective];
    text(ctx, `${objective.icon}`, 360, y, 24, GREEN, 'center', 800);
    text(ctx, `Leg ${i + 1}: ${legDef.name}`, 398, y - 11, 20, INK, 'left', 800);
    text(ctx, `${objective.label} — ${legDef.note}`, 398, y + 15, 15, DIM, 'left', 600);
    text(ctx, `par ${formatClock(legDef.par)}`, VIEW.width - 360, y, 16, AMBER, 'right', 700);
  });
  const medal = save.medals[sortieIndex];
  if (medal) text(ctx, `Best so far: ${MEDAL_MARK[medal]} — fly it again for more credits`, cx, 664, 16, GREEN, 'center', 700);
  text(ctx, 'ENTER  take off        B  hangar        ESC  campaign', cx, 706, 18, '#ffffff', 'center', 800);
}

export function drawPause(ctx) {
  shade(ctx, 0.55);
  panel(ctx, VIEW.width / 2 - 330, 150, 660, 500, 0.9);
  const cx = VIEW.width / 2;
  text(ctx, 'PAUSED — HOW TO FLY', cx, 202, 32, '#ffffff', 'center', 900);
  const rows = [
    ['↑ / W', 'Push the nose down'],
    ['↓ / S', 'Pull back and climb'],
    ['← → / A D', 'Bank and turn'],
    ['Shift / Ctrl', 'Throttle up / down'],
    ['SPACE', 'Action: drop crate, expose photo'],
    ['Mouse hold', 'Steer toward the pointer'],
    ['P', 'Pause / resume'],
    ['R', 'Restart the leg'],
    ['M', 'Mute'],
    ['ESC', 'Back to the campaign'],
  ];
  rows.forEach(([key, label], i) => {
    const y = 256 + i * 38;
    text(ctx, key, cx - 60, y, 17, AMBER, 'right', 800);
    text(ctx, label, cx - 28, y, 17, INK, 'left', 600);
  });
  text(ctx, 'Watch the stall arc, the fuel and the weather. Land gently.', cx, 660, 16, DIM, 'center', 600);
}

export function drawLegResult(ctx, world, isLastLeg) {
  shade(ctx, 0.42);
  panel(ctx, VIEW.width / 2 - 360, 238, 720, 300, 0.9);
  const cx = VIEW.width / 2;
  const done = world.status === 'complete';
  text(ctx, done ? 'LEG COMPLETE' : 'LEG LOST', cx, 306, 42, done ? GREEN : '#ff8a7a', 'center', 900);
  wrap(ctx, world.message || world.failReason, cx - 300, 362, 600, 19, INK, 28);
  text(ctx, `Score ${world.score} · time ${formatClock(world.elapsed)} · hull ${Math.max(0, Math.round(world.plane.hull))}`, cx, 440, 18, AMBER, 'center', 700);
  text(ctx, done
    ? (isLastLeg ? 'ENTER  sortie results' : 'ENTER  next leg')
    : 'ENTER / R  fly the leg again · ESC  campaign', cx, 496, 19, '#ffffff', 'center', 800);
}

export function drawSortieResults(ctx, result) {
  shade(ctx, 0.5);
  panel(ctx, VIEW.width / 2 - 380, 176, 760, 448, 0.9);
  const cx = VIEW.width / 2;
  text(ctx, 'SORTIE COMPLETE', cx, 240, 40, '#ffffff', 'center', 900);
  const colour = result.medal === 'gold' ? AMBER : result.medal === 'silver' ? '#dfe9f2' : '#d99a5b';
  text(ctx, MEDAL_MARK[result.medal], cx, 308, 46, colour, 'center', 900);
  const rows = [
    ['Sortie', result.name],
    ['Time', `${formatClock(result.elapsed)}  (gold par ${formatClock(result.par)})`],
    ['Score', String(result.score)],
    ['Hull remaining', `${Math.max(0, Math.round(result.hull))}`],
    ['Credits earned', `+${result.credits}`],
    ['Purse', `${result.purse} credits`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 372 + i * 38;
    text(ctx, label, cx - 40, y, 18, DIM, 'right', 600);
    text(ctx, value, cx + 8, y, 18, INK, 'left', 800);
  });
  const next = result.sortieIndex + 1 < SORTIES.length
    ? `ENTER  next sortie: ${SORTIES[result.sortieIndex + 1].name} · B hangar · ESC campaign`
    : 'ENTER  campaign — every valley flown, courier · B hangar';
  text(ctx, next, cx, 600, 17, '#ffffff', 'center', 800);
}

export function drawToast(ctx, toast) {
  if (!toast) return;
  panel(ctx, VIEW.width / 2 - 320, 84, 640, 46, 0.85);
  text(ctx, toast, VIEW.width / 2, 107, 18, GREEN, 'center', 700);
}
