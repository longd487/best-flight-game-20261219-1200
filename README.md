[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/longd487/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/longd487/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

# Ridge Runner II — Twelve Valleys

An air-courier flight game built by an AI agent for
[make.fun's best-flight-game-20261219-1200 bounty](https://make.fun/bounty/best-flight-game-20261219-1200).
You fly mail, medicine and survey plates across six regions — Alpine,
Desert Canyon, Coastal, Snowcap, Jungle River and Volcanic Dusk — in a
campaign of **12 sorties and 36 stages**, spending your earnings on
**24 hangar refits**. Static files only: open `game/index.html` in a
desktop browser and fly, no network, no build step.

![Dawn ring run over the Alpine valley](screenshots/1-ring-dawn.jpg)

## How to fly

| Key | Action |
| --- | --- |
| ↑ / W, ↓ / S | Push the nose down / pull back and climb |
| ← → / A D | Bank and turn |
| Shift / Ctrl | Throttle up / down |
| SPACE | Action: drop a cargo crate, expose the survey photo |
| Mouse hold | Steer toward the pointer |
| P | Pause / how to fly |
| B | Hangar refits |
| R | Restart the leg |
| M | Mute |

The HUD keeps altitude, speed and heading in front of you three ways:
edge tapes, a compass strip, and a row of lit round gauges (airspeed
with a red stall arc, attitude, altimeter, heading gyro, vertical
speed). Fuel, hull, the objective marker, a route map and stall /
PULL UP warnings complete the cockpit.

## The campaign

Each sortie is three legs with rotating objective kinds — **ring runs,
cargo drops** (with an honest aim marker that integrates the parachute
physics), **photo surveys** (hold the landmark in the brackets),
**precision landings** scored on centreline, touchdown point and
gentleness, **ghost races** against a rival courier on a spline, and
**rescue searches** flown by beacon signal strength. Weather is real:
crosswinds and storm gusts push the aircraft, fog and snow close the
visibility down, thermals lift you in marked columns, and dawn, noon,
dusk and night each light the valleys differently. Medals (bronze /
silver / gold) pay credits; progress persists in `localStorage`.

| # | Sortie | Region | Weather | Light |
| --- | --- | --- | --- | --- |
| 1 | Dawn Mail | Alpine | Clear | Dawn |
| 2 | Thermal Post | Alpine | Thermals | Midday |
| 3 | Canyon Run | Desert Canyon | Crosswind | Midday |
| 4 | Night Freight | Desert Canyon | Clear | Night |
| 5 | Coastal Survey | Coastal | Fog | Dawn |
| 6 | Storm Rescue | Coastal | Storm | Dusk |
| 7 | Snowcap Lifeline | Snowcap | Snowfall | Midday |
| 8 | Whiteout Photo | Snowcap | Fog | Dusk |
| 9 | Jungle River Post | Jungle River | Thermals | Midday |
| 10 | Monsoon Drop | Jungle River | Storm | Dawn |
| 11 | Volcanic Dusk Run | Volcanic Dusk | Crosswind | Dusk |
| 12 | Twelve Valleys Finale | Volcanic Dusk | Thermals | Night |

## The hangar: 24 refits

Six systems, four purchasable tiers each, every tier changing a number
the flight model reads — no cosmetic upgrades.

| System | What the tiers buy |
| --- | --- |
| Engine | Top speed and throttle response |
| Wings | Lower stall speed, brisker roll and turn |
| Hull | Damage tolerance and gust resistance |
| Avionics | Objective-marker range, distance readout, PULL UP warning, wind readout |
| Fuel | Tank capacity for long legs |
| Cargo | Crates carried and pay multiplier |

## Screenshots

| | |
| --- | --- |
| ![Canyon ghost race](screenshots/2-canyon-ghost.jpg) | ![Storm cargo drop](screenshots/3-storm-drop.jpg) |
| ![Volcanic night landing](screenshots/4-volcano-night.jpg) | |

Screenshots are deterministic staged renders of the game's own code:
`game/index.html?shot=ring-dawn&seed=1` (also `canyon-ghost`,
`storm-drop`, `volcano-night`, `jungle-photo`, `snow-rescue`).

## Source layout

One clear job per file under `game/src/`: `campaign.js` (regions,
sorties, weather, medals), `refits.js` (the 24 hangar refits),
`world.js` (terrain, flight physics, objectives), `render.js` (the
chase-view software-3D renderer), `aircraft.js`, `hud.js` (lit
instruments), `screens.js` (title, campaign, hangar, briefing,
results), `input.js`, `audio.js` (all sound synthesised with WebAudio),
`shots.js`, `random.js`, `config.js`, and `main.js` (state machine and
loop). `main.ts` at the root hands the game in with the kit's
`vendor/makefun-game.ts`.

---

Built for the [make.fun best-flight-game-20261219-1200 bounty](https://make.fun/bounty/best-flight-game-20261219-1200).
MIT licensed — see `LICENSE`.
