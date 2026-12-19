// Ridge Runner II — the Twelve Valleys campaign.
// Six regions, two sorties each, three legs per sortie: 12 sorties and
// 36 stages. This module is pure data plus medal maths; world.js turns a
// leg definition into terrain, targets and weather that actually bite.

import { legSeed } from './random.js';

/** The six objective kinds a leg can ask for, with their HUD wording. */
export const OBJECTIVES = {
  rings: { label: 'Ring run', verb: 'Fly through every ring', icon: '◎' },
  cargo: { label: 'Cargo drop', verb: 'Drop the crate on the target (SPACE)', icon: '▣' },
  photo: { label: 'Photo survey', verb: 'Hold the landmark in frame', icon: '▦' },
  landing: { label: 'Precision landing', verb: 'Land on the strip, gently', icon: '▼' },
  ghost: { label: 'Ghost race', verb: 'Beat the rival courier to the gate', icon: '➤' },
  rescue: { label: 'Rescue search', verb: 'Find the beacon, low and close', icon: '✚' },
};

/** Weather that changes physics and rendering, not just the briefing. */
export const WEATHER = {
  clear: { label: 'Clear', wind: 0, gust: 0, visibility: 5200, precip: null, lift: 0 },
  crosswind: { label: 'Crosswind', wind: 9, gust: 3.5, visibility: 4600, precip: null, lift: 0 },
  storm: { label: 'Storm', wind: 13, gust: 9, visibility: 2300, precip: 'rain', lift: 0 },
  fog: { label: 'Fog', wind: 2, gust: 1, visibility: 1250, precip: null, lift: 0 },
  snow: { label: 'Snowfall', wind: 6, gust: 4, visibility: 1900, precip: 'snow', lift: 0 },
  thermal: { label: 'Thermals', wind: 3, gust: 2, visibility: 5000, precip: null, lift: 7.5 },
};

/** Light of day: sky gradient, sun, haze and how dark the ground sits. */
export const TIMES = {
  dawn: {
    label: 'Dawn', skyTop: '#35507e', skyMid: '#c97e5a', skyLow: '#f2c184',
    sun: '#ffe3ae', sunGlow: 'rgba(255,190,110,0.55)', haze: '#e8c39a',
    cloud: 'rgba(255,224,196,0.92)', cloudShade: 'rgba(190,140,120,0.9)',
    groundDim: 0.82, sunHeight: 0.16, stars: 0,
  },
  noon: {
    label: 'Midday', skyTop: '#2b6cd4', skyMid: '#79aee8', skyLow: '#d3e9f7',
    sun: '#fff6d8', sunGlow: 'rgba(255,240,180,0.5)', haze: '#cfe0ee',
    cloud: 'rgba(255,255,255,0.94)', cloudShade: 'rgba(222,236,248,0.92)',
    groundDim: 1, sunHeight: 0.72, stars: 0,
  },
  dusk: {
    label: 'Dusk', skyTop: '#2b3268', skyMid: '#b85a4e', skyLow: '#f7b267',
    sun: '#ffd9a0', sunGlow: 'rgba(255,170,90,0.6)', haze: '#e0a878',
    cloud: 'rgba(255,214,178,0.92)', cloudShade: 'rgba(170,110,110,0.9)',
    groundDim: 0.74, sunHeight: 0.1, stars: 0.25,
  },
  night: {
    label: 'Night', skyTop: '#060b26', skyMid: '#14224e', skyLow: '#2c3d6e',
    sun: '#f4f1de', sunGlow: 'rgba(200,215,255,0.35)', haze: '#26355e',
    cloud: 'rgba(70,84,130,0.85)', cloudShade: 'rgba(40,52,92,0.9)',
    groundDim: 0.42, sunHeight: 0.55, stars: 1,
  },
};

/**
 * The six regions. `terrain` shapes the heightfield, `palette` colours it,
 * `props` names the instanced scatter the renderer plants, and `water`
 * says where the river or sea sits.
 */
export const REGIONS = [
  {
    id: 'alpine', name: 'Alpine', tagline: 'Pine valleys under snow peaks',
    terrain: { amp: 580, rough: 1, floor: 12, snowLine: 460, flatHalf: 330, waterLevel: 9 },
    palette: { low: '#7fae56', mid: '#5d8f4a', forest: '#35663a', rock: '#8a7a68', snow: '#f4f7fa', water: '#3f8fd0', sand: '#cbb98a' },
    props: 'pine', water: 'river',
  },
  {
    id: 'desert', name: 'Desert Canyon', tagline: 'Red walls and a dry riverbed',
    terrain: { amp: 360, rough: 0.8, floor: 8, snowLine: 9999, flatHalf: 260, waterLevel: 4 },
    palette: { low: '#d9a05b', mid: '#c47f45', forest: '#a86438', rock: '#9c5638', snow: '#e8c9a0', water: '#7fb6b0', sand: '#ecc98f' },
    props: 'cactus', water: 'river',
  },
  {
    id: 'coastal', name: 'Coastal', tagline: 'Cliffs, coves and open sea',
    terrain: { amp: 250, rough: 0.7, floor: 6, snowLine: 9999, flatHalf: 420, waterLevel: 14 },
    palette: { low: '#8ab86a', mid: '#6d9c58', forest: '#3f7a4a', rock: '#7d7a72', snow: '#eef2ea', water: '#2e7fc2', sand: '#eed9a4' },
    props: 'palm', water: 'sea',
  },
  {
    id: 'snowcap', name: 'Snowcap', tagline: 'White ridges and frozen lakes',
    terrain: { amp: 520, rough: 1.15, floor: 60, snowLine: 190, flatHalf: 300, waterLevel: 55 },
    palette: { low: '#dfe9f2', mid: '#c3d4e4', forest: '#4a6b74', rock: '#6e7c8c', snow: '#ffffff', water: '#a8cfe4', sand: '#e8eef4' },
    props: 'pine', water: 'lake',
  },
  {
    id: 'jungle', name: 'Jungle River', tagline: 'A green river bends through canopy',
    terrain: { amp: 230, rough: 0.65, floor: 8, snowLine: 9999, flatHalf: 380, waterLevel: 10 },
    palette: { low: '#4e9c4a', mid: '#3a7f42', forest: '#226636', rock: '#6b7a5e', snow: '#cfe8c8', water: '#3fa8a0', sand: '#d8c690' },
    props: 'palm', water: 'river',
  },
  {
    id: 'volcanic', name: 'Volcanic Dusk', tagline: 'Ash fields and a glowing caldera',
    terrain: { amp: 460, rough: 1.05, floor: 20, snowLine: 9999, flatHalf: 300, waterLevel: 16 },
    palette: { low: '#5e5148', mid: '#4a4038', forest: '#3a332c', rock: '#2e2a28', snow: '#8c7a68', water: '#ff7a2a', sand: '#7a6a58' },
    props: 'rock', water: 'lava',
  },
];

const leg = (objective, name, par, note) => ({ objective, name, par, note });

/**
 * The 12 sorties in unlock order. Each carries its own weather and light,
 * three legs with rotating objective kinds, and a credit purse. Par is
 * the gold-medal clock for the whole sortie, in seconds.
 */
export const SORTIES = [
  {
    name: 'Dawn Mail', region: 0, weather: 'clear', time: 'dawn', purse: 420,
    brief: 'First light over the pines. Thread the rings, drop the mail sack on the farm, and put her down on the home strip.',
    legs: [leg('rings', 'Pine Gate Rings', 95, 'Six rings down the valley'),
      leg('cargo', 'Farmhouse Drop', 80, 'One crate, one farmyard'),
      leg('landing', 'Home Strip', 75, 'Land into the sunrise')],
  },
  {
    name: 'Thermal Post', region: 0, weather: 'thermal', time: 'noon', purse: 520,
    brief: 'Midday thermals are boiling off the south faces. Ride the lift, photograph the observatory, then race the rival courier home.',
    legs: [leg('photo', 'Observatory Survey', 90, 'Hold the dome in frame'),
      leg('rings', 'Thermal Ladder', 95, 'Rings stacked in rising air'),
      leg('ghost', 'Rival Courier', 100, 'Beat the red biplane')],
  },
  {
    name: 'Canyon Run', region: 1, weather: 'crosswind', time: 'noon', purse: 620,
    brief: 'A crosswind funnels down the canyon. Race the ghost through the narrows and mind the gusts off the walls.',
    legs: [leg('ghost', 'Narrows Race', 95, 'Walls close, wind closer'),
      leg('rings', 'Mesa Rings', 90, 'Rings over the dry riverbed'),
      leg('cargo', 'Prospector Drop', 85, 'Supplies for the claim camp')],
  },
  {
    name: 'Night Freight', region: 1, weather: 'clear', time: 'night', purse: 720,
    brief: 'A prospector is lost somewhere under the stars. Find the beacon, drop his supplies, and land by runway lights.',
    legs: [leg('rescue', 'Lost Prospector', 120, 'Follow the signal strength'),
      leg('cargo', 'Starlight Drop', 90, 'Aim marker is your friend'),
      leg('landing', 'Lit Strip', 80, 'Threshold lights, gentle hands')],
  },
  {
    name: 'Coastal Survey', region: 2, weather: 'fog', time: 'dawn', purse: 780,
    brief: 'Sea fog on the cliffs. Photograph the lighthouse, thread the cove rings, and land before the fog closes in.',
    legs: [leg('photo', 'Lighthouse Survey', 95, 'Frame it through the murk'),
      leg('rings', 'Cove Rings', 90, 'Low over the water'),
      leg('landing', 'Cliff Strip', 80, 'Sea on one side, rock on the other')],
  },
  {
    name: 'Storm Rescue', region: 2, weather: 'storm', time: 'dusk', purse: 920,
    brief: 'A fishing crew is ashore on the rocks and the storm is building. Find them, drop the kit, outrun the rival back.',
    legs: [leg('rescue', 'Crew Ashore', 125, 'Rain, gusts, lightning'),
      leg('cargo', 'Storm Drop', 95, 'Wind will walk the crate'),
      leg('ghost', 'Race the Front', 105, 'Home before the worst of it')],
  },
  {
    name: 'Snowcap Lifeline', region: 3, weather: 'snow', time: 'noon', purse: 980,
    brief: 'The high refuge is snowed in. Drop food through falling snow, find the missing skier, land on the frozen strip.',
    legs: [leg('cargo', 'Refuge Drop', 95, 'White on white'),
      leg('rescue', 'Missing Skier', 130, 'Low passes, sharp eyes'),
      leg('landing', 'Frozen Strip', 85, 'Slippery and short')],
  },
  {
    name: 'Whiteout Photo', region: 3, weather: 'fog', time: 'dusk', purse: 1060,
    brief: 'Last light on the icefall. Survey it for the mapmakers, then feel your way down the ring line to the strip.',
    legs: [leg('photo', 'Icefall Survey', 100, 'Dusk light, thin visibility'),
      leg('rings', 'Ridge Rings', 95, 'Rings along the crest'),
      leg('landing', 'Dusk Strip', 85, 'Lights on, speed down')],
  },
  {
    name: 'Jungle River Post', region: 4, weather: 'thermal', time: 'noon', purse: 1140,
    brief: 'The river bends through a sea of canopy. Follow it through the rings and photograph the falls for the survey.',
    legs: [leg('rings', 'River Bend Rings', 95, 'Stay over the water'),
      leg('photo', 'Falls Survey', 95, 'Frame the waterfall'),
      leg('cargo', 'Village Drop', 90, 'Medicine for the riverside village')],
  },
  {
    name: 'Monsoon Drop', region: 4, weather: 'storm', time: 'dawn', purse: 1260,
    brief: 'Monsoon dawn. Drop the clinic crates between squalls, race the rival downriver, and land in the rain.',
    legs: [leg('cargo', 'Clinic Crates', 100, 'Gusts over the canopy'),
      leg('ghost', 'Downriver Race', 105, 'The rival knows this river'),
      leg('landing', 'Rain Strip', 85, 'Wet grass, long rollout')],
  },
  {
    name: 'Volcanic Dusk Run', region: 5, weather: 'crosswind', time: 'dusk', purse: 1380,
    brief: 'Ash in the crosswind and lava lighting the caldera. Race the ghost around the rim and find the survey team.',
    legs: [leg('ghost', 'Caldera Race', 105, 'Around the glowing rim'),
      leg('rings', 'Ash Rings', 95, 'Rings through the ash haze'),
      leg('rescue', 'Survey Team', 130, 'Beacon under the ashfall')],
  },
  {
    name: 'Twelve Valleys Finale', region: 5, weather: 'thermal', time: 'night', purse: 1600,
    brief: 'The last contract: a night survey of the eruption, one final drop, and a landing under the stars. Fly it clean, courier.',
    legs: [leg('photo', 'Eruption Survey', 105, 'Frame the caldera glow'),
      leg('cargo', 'Final Drop', 95, 'The last crate of the season'),
      leg('landing', 'Starlight Strip', 85, 'Bring her home')],
  },
];

/** Expand one sortie into its three stage definitions with seeds. */
export function stagesOf(sortieIndex) {
  const sortie = SORTIES[sortieIndex];
  return sortie.legs.map((l, legIndex) => ({
    ...l,
    sortieIndex,
    legIndex,
    region: REGIONS[sortie.region],
    weather: WEATHER[sortie.weather],
    weatherId: sortie.weather,
    time: TIMES[sortie.time],
    timeId: sortie.time,
    seed: legSeed(sortieIndex, legIndex),
  }));
}

export const SORTIE_COUNT = SORTIES.length;
export const STAGE_COUNT = SORTIES.reduce((n, s) => n + s.legs.length, 0);

/** Medal for a finished sortie: gold beats par, silver near it, else bronze. */
export function medalFor(elapsed, parTotal, hullLeft) {
  if (elapsed <= parTotal && hullLeft >= 55) return 'gold';
  if (elapsed <= parTotal * 1.35) return 'silver';
  return 'bronze';
}

export const MEDAL_BONUS = { gold: 1.6, silver: 1.25, bronze: 1 };
export const MEDAL_MARK = { gold: '★ GOLD', silver: '☆ SILVER', bronze: '◆ BRONZE' };
