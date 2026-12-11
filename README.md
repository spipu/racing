# Spipu-Racing

A PWA racing game after Virtua Racing Deluxe (Sega 32X), distributed free of charge. The five courses of the original, each in four variants (normal, mirrored, reversed, reversed and mirrored), the three cars, the physics and the sounds, taken from the original game and drawn in high definition at the screen's frame rate, with the mechanics at work in the pits. Race against the clock, or against up to seven other players whose devices are paired by QR code, in automatic or manual transmission, from the cockpit or three outside views, with the keyboard, a gamepad or touch controls. Installable as a PWA, playable offline; the best laps are kept on the device.

**Play it: [racing.spipu.net](https://racing.spipu.net/)**

![The main menu](doc/screenshot-menu.jpg)

Built on the Spipu3D engine and the PWA core of [3d-engine](https://github.com/spipu/3d-engine), copied as they are.

## Description

- **Time trial**: alone on the track, on the five courses of the original (Big Forest, Bay Bridge, Acropolis, Highland, Sand Park), each normal, mirrored, reversed or reversed and mirrored, with the three cars (Formula, Stock, Prototype) in automatic or manual transmission; from 5 to 50 laps.
- **True to the original**: models, colours, skies, physics, collisions, cameras and sound effects taken from the ROM, in high definition and at the screen's frame rate.
- **How a race goes**: start lights on every course; lap times, gaps to the record at the checkpoints, lap messages, wrong way; at the finish, the results (time of each lap, best lap, total time, new records).

![A pit stop at Big Forest, the mechanics at work around the car](doc/screenshot-pit-stop.jpg)

- **Damage and pits**: a head-on crash at full speed damages the car; at Big Forest, Acropolis and Highland, a pit stop repairs it, with the mechanics animated.
- **Multiplayer**: up to 8 players, their devices paired by QR code over WebRTC, with no game server; the host chooses the course, the car and the transmission, the others join in the lobby before the start. Each car in the colour of its player, the nicknames above the other cars, the cars colliding as in the original's 2 players mode; any pause freezes the race for everyone. Once the first player finishes, the others have 30 seconds; then the standings, and the host chooses what comes next, the session going on from one race to the next.

![The lobby of the host, four players each with the colour of their car and their ping](doc/screenshot-lobby.jpg)

![Four players at Highland, each Formula in the colour of its player, the nicknames above the other cars](doc/screenshot-multiplayer.jpg)

- **Modern HUD**: rev counter, speed in km/h or mph, gear, laps, fastest lap and the times of the last laps, and a map of the course with the cars (the original's outline, start upwards), hidden from the options if wanted; with several players, the position in the race.

![The Prototype at full speed towards the arch bridge of Big Forest, with the HUD](doc/screenshot-race.jpg)

- **Four views**: cockpit with the steering wheel and the driver's arms, close view, far view, high view; the starting view is chosen in the options.

![The cockpit of the Formula at Acropolis, the driver's arms on the steering wheel](doc/screenshot-cockpit.jpg)

- **Sound**: the original's sound effects and jingles, the engine computed as the console's FM chip does, its pitch following the revs; with several players, the other cars heard by where they are.
- **Controls**: keyboard, gamepad or touch controls, chosen automatically or forced, remappable in the options.
- **Records**: fastest lap and best race kept on the device, by course, version and car, shown and erased course by course in "Best laps", all at once in the options.
- **Unlocks**: a course's mirrored variant opens once a race is finished on it in normal, its reversed variants once one is finished in mirrored, with any car, solo or with others; the locked courses say how to open them, the results announce what a race opened, and the options can lock everything again.
- **Gallery**: a car once every course is finished in normal with it, a course once it is finished in its four variants, turning in 3D (the course as a scale model), turned by hand with the keyboard, a gamepad, a finger or the mouse.
- **Menus and help**: pause menu, options in tabs (display, race, sound, multiplayer, controls), a help explaining how a race goes; in English, French, Italian and Spanish.
- **Installable application**, usable offline.

## How to install

Worth doing on mobile, where the browser bars otherwise eat the screen. There is no in-app install button: the browser's own menu does it.

- **iOS / iPadOS** — use **Safari** (the option is unreliable in the other iOS browsers): tap the *Share* button, scroll down the sheet, *Add to Home Screen*, then *Add*. Launch it from the new icon. iOS ignores the landscape request, so turn the device to landscape yourself.
- **Android** — use **Chrome** (Edge and Samsung Internet work too): accept the install banner if it appears, otherwise *⋮* → *Install app* (older versions say *Add to Home screen*), then *Install*. It comes up in landscape on its own.
- **Desktop** — Chrome and Edge: the install icon in the address bar, or *⋮* → *Install*. Firefox has no PWA install; just play in the tab.

## Controls

Keyboard defaults below are **physical key positions** and every one of them can be remapped in the Controls options, one key per action — except `ESC`, the fixed pause key. The gamepad defaults below fit a PlayStation 5 pad; its buttons (pause included) and its steering axis can be remapped the same way.

| Keyboard | Gamepad | Action |
|---|---|---|
| Left / Right arrows | Left stick | Steer (all or nothing on the keys, in proportion on the stick) |
| Up arrow | R2 (button 7) | Accelerate |
| Down arrow | L2 (button 6) | Brake |
| E / Q | R1 / L1 (buttons 5 / 4) | Gear up / down (manual transmission) |
| C | Triangle (button 3) | Change view |
| ESC | Options (button 9) | Pause menu (`ESC` not remappable) |

On a touch screen: a steering stick in the bottom-left quarter, accelerate and brake buttons at the bottom right (the gear buttons above them in manual transmission), the pause and view buttons at the top.

The gamepad is only visible to the page after a button has been pressed on it (browser privacy rule). The device is chosen automatically — the gamepad once detected, the touch controls on a touch-only device, otherwise the keyboard — and the **Device** line of the Controls options can force one of the devices available.

## Run it locally

A modern browser (Chrome, Firefox, Edge) and any static HTTP server (Apache, Nginx, `python3 -m http.server`) — no build step, nothing server side:

```bash
python3 -m http.server 8082 --directory website
```

Then open `http://localhost:8082`.

## Checks

Run from the repository root, in Node, without a browser. Recording traces also needs, outside the repository, in `.source/`: the ROM `Virtua Racing Deluxe (USA).32x` (MD5 `72b1ad0f949f68da7d0a6339ecd51a3f`) and the compiled PicoDrive libretro core (`.source/picodrive/picodrive_libretro.so`, `make -f Makefile.libretro`).

```bash
node bench/recordTraces.js                              # records every scenario in the original game
node bench/recordTraces.js wall                         # one scenario
node bench/comparePhysics.js                            # every scenario, tick by tick
node bench/comparePhysics.js wall --ticks 50            # one scenario, its first 50 ticks
node bench/comparePhysics.js --continuous --rate 3      # variable step physics, 3 steps a tick
node bench/compareRace.js                               # the races recorded from their loading
node bench/compareRace.js race_big_forest --show 1-30   # the detail of chosen ticks
node bench/compareCars.js                               # the 2 players VS scenarios, tick by tick
node bench/compareCars.js --rate 3                      # also the variable step physics, 3 steps a tick
node bench/compareCars.js --ranked                      # the contacts in the order of the race of the game, by rank
```

- `recordTraces.js` — replays the Time Attack menu navigation (car, transmission, course), or the 2 players VS one (`setup two_players`, the second player's buttons prefixed `2.`), then the scenario's inputs; the trace keeps, frame by frame from the start, the state of the player's car and the game's global variables. A `poke <address> <word>` line writes to the game's RAM (the car placed before the pits or the finish line, damage); the comparison then starts again from the traced state. A `from load` line records from the loading of the race (before the opening), `block <address> <bytes>` traces one more RAM block, `autopilot <frames>` has the original game drive the car along its racing line.
- `comparePhysics.js` — chains `RacingCarPhysics` tick by tick from the first state of the trace: each field that differs from the original game is reported, then set back to the trace; every scenario must come out `identical`. The `--continuous` mode lets `RacingCarContinuousPhysics` run freely and measures the gap in path (metres) and speed (%); it fails beyond 1.5 m or 2 %. The `views` and `views_3button` scenarios serve the camera transitions: they are compared only when named; the races recorded from their loading belong to `compareRace.js`.
- `compareRace.js` — replays a whole race (start, laps, checkpoints, pit stop, finish) and compares tick by tick what the player sees and hears: start signs, lights, mechanics, messages, checkpoint gaps, pit stop, blinds, race sounds, lap times and the arrival of the results. The recorded races cover the five courses and a race with a pit stop; all must come out `identical`.
- `compareCars.js` — replays both cars of the 2 players VS mode and their contacts (pushed apart, speeds exchanged with a shock, a hit far faster than the other car): every tick must come out `identical` to the original game. With `--rate`, the variable step physics runs each tick of both cars, then the contact test, and the gap to the exact physics is measured.

## Courses driven the other way

```bash
node bench/reverseCourses.js         # every course normal and reversed: start places, laps driven by the autopilot
```

A reversed course is built at load from the normal one's data. The bench checks, for each course in both directions, that every start place has its wheels on the road and faces it, and that the car driven by the autopilot from its solo place runs its laps, each through the two checkpoints in order, never the wrong way, a reversed lap within 5 % of the normal one. On the courses with pits, the car driven from the pit lane stops exactly on its box, facing its heading, both ways.

## Pit crew models

```bash
node bench/pitMechanic.js            # speed jumps of the mechanic's clips against their goldens
node bench/pitMechanic.js --update   # writes the goldens again, for a wanted change of the model only
node bench/comparePitCrew.js         # the game's crew against the original's timing, its wheels on the cars' hubs
python3 -m http.server 8085          # from the repository root, then http://localhost:8085/tools/pitCrewViewer/
```

The mechanics and their wheel gun are glTF files of `website/assets/virtual_racing/models/`, converted once from the original's animation frames. The first bench samples each clip every 0.1 ms and fails when a joint or a socket changes speed more sharply than its golden. The second plays the game's crew at the original's tick and at the game's frame rates: each event must fall on the tick the original shows it, and around each car, mirrored or not, each wheel taken off or put back must lie on the car's hub. The viewer plays the game's crew around each car on the Big Forest box, at any time, image by image or at any speed, each mechanic looked at closer.

## Data of the original game

```bash
node tools/export/exportVirtualRacing.js     # USA ROM in .source/, see website/assets/virtual_racing/README.md
node tools/export/recordJingles.js           # FM jingles recorded from the emulated game (PicoDrive core and ffmpeg needed)
node tools/export/recordJingles.js 98        # only the jingles named, the others kept
```

## Icons

```bash
node tools/icon/buildIcons.js                # regenerates the PNGs and favicon.ico from website/icon/icon.svg
```

## Tree

```
bench/                        Reference traces of the original game, recording and comparison of the physics and of the race
├── goldens/                  Measures a check must not exceed (the pit mechanic's speed jumps)
├── recorder/                 Trace recorder (libretro front end in C for PicoDrive)
├── scenarios/                Input scenarios replayed in the original game
└── traces/                   Recorded traces (one JSON line per frame, gzip)
doc/                          Screenshots shown in this README
tools/
├── export/                   Exporter of the ROM data to website/assets/virtual_racing/
├── icon/                     Icon set generation from website/icon/icon.svg
└── pitCrewViewer/            Viewer of the pit crew models around the cars
website/                      The application, served as it is
├── assets/
│   └── virtual_racing/       Data exported from the ROM of the original game (© SEGA — own LICENSE.md + README.md)
├── css/                      Shell, menu theme and HUD; webapp/: the structure of the generic menus
├── icon/                     The standard icon set, drawn from icon.svg
├── js/
│   ├── engine/               Spipu3D 3D engine (copy of 3d-engine)
│   ├── racing/               The game: catalog, palettes, car colours, engine sound, sessions, settings, best times, texts (en + fr + it + es)
│   │   ├── game/             The race: car physics, collisions, cameras, HUD and map, pit crew and pit work, race control, roles, simulation, presentation
│   │   ├── menu/             Menu screens and modals: main menu, course, car, best laps, multiplayer, options, pause, results, standings
│   │   └── net/              Multiplayer of the game: protocol, turn cycle, state and command codecs, events, replica applier
│   └── webapp/               PWA core: bootstrap, storage, settings, translations, inputs, menus, network (copy of 3d-engine)
└── lib/
    ├── oswald/               Vendored Oswald font of the menus (SIL OFL 1.1 — own LICENSE.md + README.md)
    └── zxing-wasm/           Vendored zxing-wasm QR code reader and writer (MIT, Apache-2.0, BSD-3 — own LICENSE.md + README.md)
```

## License

This program is distributed under the MIT License — see the [./LICENSE.md](./LICENSE.md) file, except:

* the `website/assets/virtual_racing/` directory (data extracted from the ROM of Virtua Racing Deluxe), © SEGA 1994, all rights reserved by SEGA, with its own LICENSE.md and README.
* the `website/lib/oswald/` directory (the Oswald font of the menus), distributed under the SIL Open Font License 1.1, with its own LICENSE.md and attribution README.
* the `website/lib/zxing-wasm/` directory (the vendored QR code library), distributed under the MIT, Apache-2.0 and BSD-3-Clause licences of its three components, all permissive, with its own LICENSE.md.
