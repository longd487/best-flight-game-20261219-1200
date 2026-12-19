// Ridge Runner II — Twelve Valleys: boot, screens and the game loop.
// Title, campaign, hangar, briefing, flight, results — one state machine
// over a living valley backdrop. ?shot=<name> stages one deterministic
// frame for screenshots; normal play runs a fixed-step simulation.

import { SAVE_KEY, STEP, VIEW } from './config.js';
import { MEDAL_BONUS, SORTIES, medalFor, stagesOf } from './campaign.js';
import { aircraftStats, buyRefit, stockLevels } from './refits.js';
import { EVENT, World, autopilotInput } from './world.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import {
  drawBriefing, drawCampaign, drawHangar, drawLegResult, drawPause,
  drawSortieResults, drawTitle, drawToast,
} from './screens.js';
import { attachInput, clearPressed, readStick, wasPressed } from './input.js';
import {
  buyChime, clickBlip, crashThud, createAudio, deniedBuzz, dropWhistle,
  fanfare, ringChime, setMuted, shutterClick, unlockAudio, updateAudio,
} from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

function freshSave() {
  return { credits: 150, unlocked: 0, medals: {}, levels: stockLevels() };
}

function loadSave() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return freshSave();
    const parsed = JSON.parse(raw);
    return { ...freshSave(), ...parsed, levels: { ...stockLevels(), ...(parsed.levels ?? {}) } };
  } catch {
    return freshSave();
  }
}

const save = loadSave();
function persist() {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Private mode: the campaign still plays, it just does not persist.
  }
}

const input = attachInput(canvas);
const audio = createAudio();
let screen = 'title'; // title campaign hangar briefing play pause legResult results help
let hangarReturn = 'title';
let campaignCursor = Math.min(save.unlocked, SORTIES.length - 1);
let hangarCursor = 0;
let hangarNote = '';
let toast = '';
let toastTime = 0;
let time = 0;
let accumulator = 0;
let last = performance.now();

// The menu backdrop: an autopilot courier forever flying the dawn valley.
let backdrop = new World(stagesOf(0)[0], aircraftStats(save.levels));
let world = backdrop;
let sortieIndex = 0;
let legIndex = 0;
let sortieScore = 0;
let sortieElapsed = 0;
let lastResult = null;

function startLeg() {
  const stage = stagesOf(sortieIndex)[legIndex];
  world = new World(stage, aircraftStats(save.levels));
  screen = 'play';
  accumulator = 0;
}

function startSortie(index) {
  sortieIndex = index;
  legIndex = 0;
  sortieScore = 0;
  sortieElapsed = 0;
  startLeg();
}

function finishSortie() {
  const sortie = SORTIES[sortieIndex];
  const par = sortie.legs.reduce((n, l) => n + l.par, 0);
  const hull = world.plane.hull;
  const medal = medalFor(sortieElapsed, par, hull);
  const stats = aircraftStats(save.levels);
  const credits = Math.round((sortie.purse * MEDAL_BONUS[medal] + sortieScore / 12) * stats.payMultiplier);
  save.credits += credits;
  const rank = { bronze: 1, silver: 2, gold: 3 };
  if (!save.medals[sortieIndex] || rank[medal] > rank[save.medals[sortieIndex]]) {
    save.medals[sortieIndex] = medal;
  }
  save.unlocked = Math.max(save.unlocked, Math.min(SORTIES.length - 1, sortieIndex + 1));
  persist();
  lastResult = {
    sortieIndex, name: sortie.name, medal, elapsed: sortieElapsed, par,
    score: sortieScore, hull, credits, purse: save.credits,
  };
  screen = 'results';
  fanfare(audio);
}

function onEvents(mask) {
  if (mask & EVENT.ring) ringChime(audio);
  if (mask & EVENT.drop) dropWhistle(audio);
  if (mask & EVENT.dropHit) ringChime(audio);
  if (mask & EVENT.photo) shutterClick(audio);
  if (mask & EVENT.found) fanfare(audio);
  if (mask & EVENT.landed) clickBlip(audio);
  if (mask & EVENT.checkpoint) ringChime(audio);
  if (mask & EVENT.scrape) crashThud(audio);
  if (mask & EVENT.crash) crashThud(audio);
}

function openHangar(from) {
  hangarReturn = from;
  hangarNote = '';
  screen = 'hangar';
  clickBlip(audio);
}

function handleMenus() {
  if (wasPressed(input, 'mute')) setMuted(audio, !audio.muted);
  if (screen === 'title') {
    if (wasPressed(input, 'confirm')) { unlockAudio(audio); clickBlip(audio); screen = 'campaign'; }
    else if (wasPressed(input, 'hangar')) { unlockAudio(audio); openHangar('title'); }
    else if (wasPressed(input, 'help')) { unlockAudio(audio); screen = 'help'; }
  } else if (screen === 'help') {
    if (wasPressed(input, 'back') || wasPressed(input, 'confirm') || wasPressed(input, 'pause')) screen = 'title';
  } else if (screen === 'campaign') {
    if (wasPressed(input, 'menuUp')) campaignCursor = (campaignCursor + SORTIES.length - 1) % SORTIES.length;
    if (wasPressed(input, 'menuDown')) campaignCursor = (campaignCursor + 1) % SORTIES.length;
    if (wasPressed(input, 'menuLeft')) campaignCursor = Math.max(0, campaignCursor - 6);
    if (wasPressed(input, 'menuRight')) campaignCursor = Math.min(SORTIES.length - 1, campaignCursor + 6);
    if (wasPressed(input, 'confirm')) {
      if (campaignCursor <= save.unlocked) { clickBlip(audio); sortieIndex = campaignCursor; screen = 'briefing'; }
      else deniedBuzz(audio);
    }
    if (wasPressed(input, 'hangar')) openHangar('campaign');
    if (wasPressed(input, 'back')) screen = 'title';
  } else if (screen === 'hangar') {
    if (wasPressed(input, 'menuUp')) hangarCursor = (hangarCursor + 5) % 6;
    if (wasPressed(input, 'menuDown')) hangarCursor = (hangarCursor + 1) % 6;
    if (wasPressed(input, 'confirm')) {
      const systems = ['engine', 'wings', 'hull', 'avionics', 'fuel', 'cargo'];
      const result = buyRefit(save, systems[hangarCursor]);
      if (result.ok) {
        hangarNote = `Fitted: ${result.bought.name}. ${result.bought.desc}.`;
        buyChime(audio);
        persist();
      } else {
        hangarNote = result.reason;
        deniedBuzz(audio);
      }
    }
    if (wasPressed(input, 'back')) screen = hangarReturn;
  } else if (screen === 'briefing') {
    if (wasPressed(input, 'confirm')) { unlockAudio(audio); clickBlip(audio); startSortie(sortieIndex); }
    if (wasPressed(input, 'hangar')) openHangar('briefing');
    if (wasPressed(input, 'back')) screen = 'campaign';
  } else if (screen === 'pause') {
    if (wasPressed(input, 'pause') || wasPressed(input, 'confirm')) screen = 'play';
    if (wasPressed(input, 'back')) { screen = 'campaign'; world = backdrop; }
    if (wasPressed(input, 'restart')) startLeg();
  } else if (screen === 'legResult') {
    if (world.status === 'complete' && wasPressed(input, 'confirm')) {
      sortieScore += world.score;
      sortieElapsed += world.elapsed;
      if (legIndex < 2) { legIndex++; startLeg(); }
      else finishSortie();
    } else if (world.status === 'failed' && (wasPressed(input, 'confirm') || wasPressed(input, 'restart'))) {
      startLeg();
    } else if (wasPressed(input, 'back')) {
      screen = 'campaign';
      world = backdrop;
    }
  } else if (screen === 'results') {
    if (wasPressed(input, 'confirm')) {
      if (sortieIndex + 1 < SORTIES.length) {
        sortieIndex++;
        campaignCursor = sortieIndex;
        screen = 'briefing';
      } else screen = 'campaign';
    }
    if (wasPressed(input, 'hangar')) openHangar('results');
    if (wasPressed(input, 'back')) screen = 'campaign';
  }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;
  if (toastTime > 0) toastTime -= dt;
  handleMenus();

  if (screen === 'play') {
    if (wasPressed(input, 'pause')) screen = 'pause';
    else if (wasPressed(input, 'restart')) startLeg();
    else {
      accumulator += dt;
      let guard = 0;
      while (accumulator >= STEP && guard++ < 8) {
        accumulator -= STEP;
        const mask = world.step(STEP, readStick(input));
        if (mask) onEvents(mask);
        if (world.status !== 'flying') { screen = 'legResult'; break; }
      }
    }
  } else if (screen !== 'pause' && screen !== 'legResult') {
    // Menus float over the autopilot backdrop valley.
    accumulator += dt;
    let guard = 0;
    while (accumulator >= STEP && guard++ < 8) {
      accumulator -= STEP;
      backdrop.step(STEP, autopilotInput(backdrop));
      if (backdrop.status !== 'flying' || backdrop.plane.z > 5200) {
        backdrop = new World(stagesOf(Math.floor(time / 47) % 12)[0], aircraftStats(save.levels));
      }
    }
    world = backdrop;
  }

  updateAudio(audio, world, screen === 'play');
  const cam = drawScene(ctx, world, time);
  if (screen === 'play' || screen === 'pause' || screen === 'legResult') drawHud(ctx, world, cam, time);
  if (screen === 'title') drawTitle(ctx, save, time);
  else if (screen === 'campaign') drawCampaign(ctx, save, campaignCursor);
  else if (screen === 'hangar') drawHangar(ctx, save, hangarCursor, hangarNote);
  else if (screen === 'briefing') drawBriefing(ctx, sortieIndex, save);
  else if (screen === 'pause' || screen === 'help') drawPause(ctx);
  else if (screen === 'legResult') drawLegResult(ctx, world, legIndex === 2);
  else if (screen === 'results' && lastResult) drawSortieResults(ctx, lastResult);
  if (toastTime > 0) drawToast(ctx, toast);
  clearPressed(input);
  requestAnimationFrame(frame);
}

if (shotName) {
  const staged = stageShot(shotName);
  if (staged) {
    world = staged;
    const cam = drawScene(ctx, world, 4.25);
    drawHud(ctx, world, cam, 4.25);
  }
  window.__shotReady = true;
} else {
  document.title = 'Ridge Runner II — Twelve Valleys';
  requestAnimationFrame(frame);
}
