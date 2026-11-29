# OPERATION ASH (ОПЕРАЦИЯ «ПЕПЕЛ»)

A first-person shooter in the style of Call of Duty, fought over ten maps: a ruined city block, a port, an industrial zone, an old town, a railyard, an airfield, a winter village, a downtown at night, a desert village and a construction site. The map of every wave is drawn at random (never the same one twice in a row), and from wave 6 you can choose the next one yourself. It runs in the browser on Three.js (WebGL2), on a computer or on a phone held sideways. No engine install, no account, no network.

**Play online: https://paschka-k.github.io/operation-ash/**

![a street in the block](.autopilot/screenshot-alley.jpg)

![the interface in a fight](.autopilot/final-screenshot.jpg)

![the three enemy types](.autopilot/screenshot-soldiers.jpg)

![with the optional photoscans: crates, road barriers, asphalt](.autopilot/screenshot-scans.jpg)

## Play

- Open the link above, or
- Double-click `dist/game.html` (one file, about 1 MB, everything inside, generated textures), or
- `npm install` then `npm start` in the game folder and open http://localhost:5174. On Windows begin with "First run on Windows" below.

Rebuild the single file with `npm run build`.

### First run on Windows / Первый запуск на Windows

**English.** You need [Node.js](https://nodejs.org) (the LTS version) and Chrome or Edge. The game runs from its own folder, the one with `package.json` and `play-windows.cmd` (the game folder below).

1. Open PowerShell in the game folder: open the folder in Explorer, click the address bar, type `powershell` and press Enter. Or, from any PowerShell window, `cd "D:\games\operation-ash"` with your own path.
2. Once, and then never again: `npm install`. (`npm install --omit=dev` is enough to play; it leaves out the build tool.)
3. Every time: `npm run play`. A game window opens, and closing it ends the launcher.

If PowerShell was opened in `C:\Users\<name>` (where it starts), `npm run play` ends with `ENOENT ... Could not read package.json`. npm looks for `package.json` in the folder you are in and in the folders above it, and the game is not there. Nothing is wrong with the game: `cd` to the game folder first, or tell npm where it is and run the game from anywhere:

```
npm --prefix "<game folder>" run play
node "<game folder>\tools\play.mjs"
```

Or skip the console: double click `play-windows.cmd` in the game folder. It says which folder it runs in. If the packages are missing it asks "Поставить пакеты сейчас? (Y/N)" (install them now?), runs `npm install --omit=dev` on Y and installs nothing on N. Without Node.js, or without installing anything, double click `dist/game.html` (one file; no launcher, no choice of graphics card). `node "<game folder>\tools\play.mjs"` without the packages serves that same file at the address it opens.

**По-русски.** Нужны Node.js (версия LTS, https://nodejs.org) и Chrome или Edge. Игра запускается из своей папки, где лежат `package.json` и `play-windows.cmd` (дальше «папка игры»).

1. Откройте PowerShell в папке игры: откройте папку в Проводнике, щёлкните адресную строку, введите `powershell` и нажмите Enter. Или из любого окна PowerShell: `cd "D:\games\operation-ash"`, с вашим путём.
2. Один раз: `npm install` (для игры хватит `npm install --omit=dev`, без инструмента сборки).
3. Каждый раз: `npm run play`. Откроется окно игры; закроете его, и лаунчер завершится.

Если PowerShell открыт в `C:\Users\<имя>` (он стартует там), `npm run play` кончится ошибкой `ENOENT ... Could not read package.json`: npm ищет `package.json` в текущей папке и выше, а игры там нет. С игрой всё в порядке: перейдите в папку игры (`cd "<папка игры>"`) или скажите npm, где она, и запускайте откуда угодно (те же две команды, `npm --prefix "<папка игры>" run play` и `node "<папка игры>\tools\play.mjs"`).

Можно обойтись без консоли: двойной щелчок по `play-windows.cmd` в папке игры. Он пишет, в какой папке запущен; если пакетов нет, спрашивает «Поставить пакеты сейчас? (Y/N)», по Y ставит их (`npm install --omit=dev`), по N ничего не ставит. Без Node.js или без установки: двойной щелчок по `dist/game.html` (один файл, без лаунчера и выбора видеокарты). `node "<папка игры>\tools\play.mjs"` без пакетов отдаёт этот же файл по тому же адресу.

### Play on a phone

Open the link above in the browser of your phone and hold it sideways. Upright, the game asks you to turn the phone and pauses until you do. The first tap asks the browser for full screen and the landscape lock; the browser may refuse, and the game then plays in the window.

- Lower left: a floating stick, made where a finger lands in that corner; push it to the rim to sprint.
- The rest of the screen is the look: drag a finger. A finger on the fire button that is dragged past a small threshold turns the camera too and the fire stays held, so fire and look work with one finger and with two fingers at once.
- Lower right: fire (held), jump, aim and crouch (switches: tap on, tap off), reload and grenade. The arrows by the ammunition change the weapon, a tap on the ammunition opens the slots 1 to 0, a tap on the radar opens the big map, the icon at the top right pauses. The Controls screen shows the same scheme.

On a phone the game starts on low quality, with the pixel ratio capped at 1.5 and without the photoscans (see below); Settings brings quality and scans back (the scans after a page reload). Touch controls come on by themselves on a device with coarse pointers or touch points and no mouse (a laptop with a touch screen and a mouse stays in the usual mode); Settings has "Touch controls": Auto, On, Off. In the address, `?touch` forces them (on a computer too, handy for trying them with a mouse), `?notouch` turns them off and `?scans` loads the photoscans on a phone.

The windows of a phone on its side, as low as about 690 x 270 and 818 x 320, hold the radar, the health, the ammunition and the strip of slots without overlap, and the menus and the shop stand in two columns. The inventory (I) opens on a phone with the "≡" icon in the strip of slots.

A Galaxy S21 FE showed a black world after "To battle", and the cause could not be settled without the phone (all the screenshots show is that the touch mode was not on and the heavy desktop path was taken). The game now tells a phone by its browser, checks the frame for black and steps down to lighter graphics by itself (full, light, safe), reports the loss of the graphics context and an error while a map is built (the build error returns you to "City Block"), and has a page, `?debug`, that says what it sees on the device (`?safe` starts the safe mode, `?nosafe` turns the protection off; Settings has a "Safe graphics" box). Whether it helps on that phone was not tried, and the safe mode was checked only on a working graphics card.

All of this was checked only with emulated touches in a desktop browser, at the sizes of a phone on its side; not on a real phone, not in Safari or on an iPhone.

### Launcher and graphics card

A web page cannot choose the graphics card: the browser does, and on a laptop with built-in and discrete graphics it often takes the built-in one. The launcher gets around this without touching Windows or your browser settings:

- `npm run play` in the game folder, or a double click on `play-windows.cmd` (Node.js and one `npm install` needed; see "First run on Windows" above). It serves the game on 127.0.0.1 (first free port from 5180) and opens it in Chrome, otherwise Edge, as a window without browser panels. Closing the window ends the launcher. Without Chrome and Edge it says so in one line and opens your default browser.
- The window uses its own profile in `%LOCALAPPDATA%\OperationAsh\browser`; your everyday browser, its profile and flags, the registry and Windows settings are not touched. Nothing is downloaded.
- In Settings, "Play on graphics card" lists the cards of your system (names from Windows). Pick another one: the window restarts on it and opens in the main menu. Change it in the main menu or on pause; on pause the current fight is lost. The choice is kept in `%LOCALAPPDATA%\OperationAsh\launcher.json`.
- In an ordinary tab (the site, `dist/game.html`, `npm start`) the line "Graphics card" shows what the game draws on and says that the browser chooses; the choice appears only under the launcher.

Technically the fast card is the browser key `--force_high_performance_gpu`; the default is no key.

Лаунчер (по-русски): `npm run play` в папке игры или двойной щелчок по `play-windows.cmd` (см. «Первый запуск на Windows» выше) открывает игру отдельным окном; в «Настройках» пункт «Играть на видеокарте» перезапускает окно на выбранной видеокарте. Настройки Windows и браузера не нужны.

## Controls

| Key | Action |
|-----|--------|
| W A S D | move |
| Shift | sprint |
| C | crouch |
| Space | jump |
| Mouse, left button | fire |
| Mouse, right button | aim down sights (stops a sprint) |
| R | reload |
| 1 … 9, 0, mouse wheel, Q | weapon slots (the weapons you own; 0 is the tenth); next; last used |
| G (gamepad RB) | grenade |
| I | inventory |
| M | big map |
| Esc | pause and resume |
| F3 | FPS counter |

## What is in the game

- Ten maps of 90 by 90 m: City Block, Port, Industrial Zone, Old Town, Railyard, Airfield, Winter Village, Downtown at Night, Desert Village and Construction Site. Each has its own streets, buildings with doors, cover, a height to climb, loops for the riders, light, sky and weather (snow, rain, dust, a night lit by street lamps). The nine new maps are generated by code from one seed each, so a map is the same in every game.
- The map of every wave is random and never the one just fought, wave 1 of a new game included; the shop after each wave shows the map that was drawn for the next wave. From the shop after wave 5 on (and always in endless mode) it shows ten map cards with a scheme from above, the drawn map is suggested, you may pick another, and "To battle" names the wave and the map. A short loading screen builds the new map. If you die, the wave starts again on its own map.
- The big map (M) and the radar show a picture from above of the map you are on, with its name, north and a 10 m scale.
- Cars, vans, a bus and a truck on the streets of all ten maps (13 models, parked, burnt or under a tarpaulin) are detailed models built by code, with clear glass and a cabin behind it, without logos, lettering or plates (see "Cars, glass and the budget"); the riders' scooters, skateboards and motorbikes are detailed too.
- Ten weapons from one data table: P-9 pistol and AR-7 assault rifle to start with; S-12 pump shotgun, U-4 SMG, HR-12 battle rifle, LR-4 sniper rifle, LM-6 machine gun, RG-6 minigun, FL-2 flamethrower and RL-9 rocket launcher (slot 10, key 0) from the shop between waves, with upgrades, armour and grenades. The launcher holds one rocket and carries up to twelve; its blast hurts an area, sets barrels off in a chain and, close by, you.
- Enemies on scooters, skateboards and motorbikes ride the loops of the streets from wave 3, swerve round wrecks and fight on foot once shot off; bosses on waves 5 and 10, and when a boss falls the rest of the wave falls with him.
- The first map, City Block: ten ruined buildings with furnished interiors, streets, barricades, containers, a sniper perch on a container roof, and more than five thousand small instanced objects.
- Ten waves of bots, each on its map, wave N has 3+2(N-1) soldiers, at most 12 alive at once, three difficulty tiers. Bots take cover, peek, and show a laser and a sound before a burst. When one bot is left and you have not found him in 90 seconds of play, the radar and the big map mark him. After wave 10 you can continue in endless mode.
- Health regenerates after five quiet seconds. Crates break, barrels explode, medkits and ammo boxes respawn.
- Crosshair turns red over an enemy and an enemy health bar appears.
- Three quality presets with automatic downgrade when the frame rate drops. Settings, language (Russian, English) and sound toggle are saved.

## Graphics, honestly

Unreal Engine 5 quality (Nanite, Lumen, scanned assets everywhere) is not reachable in a browser. This game gets as far as WebGL allows: PBR materials with albedo, normal and AO/roughness/metal maps, sky with image based lighting, three-cascade sun shadows, GTAO ambient occlusion, bloom, SMAA, filmic tone mapping, fog, film grain. Light shafts from the low sun, world-space colour variation that hides texture tiling, rain streaks and patches of exposed brick add to it. Rain, snow and dust stay out from under roofs, awnings and platforms: the static level is drawn once from above per map with weather, and the particles read that height map. All textures and models are generated in code, so the result looks like a good stylized PBR game, not a photograph.

Enemy soldiers are one skinned mesh each (about five thousand triangles, twelve bones): helmet, glasses, plate carrier with pouches, pack, camouflage from a generated texture, a rifle or pistol held by solved arm poses. They are still built from simple shapes, not sculpted or scanned.

The weapons in hand are cut from side-view outlines and turned profiles instead of boxes: a pistol with a moving slide, a carbine with a slotted handguard, a rail, a curved magazine and a holographic sight you look through, a pump shotgun with spare shells on the receiver. Gloved hands have jointed fingers and camouflage sleeves. A weapon is four or five draw calls. Its light follows the world: the sun and the reflected sky turn as you turn, and the sun leaves the weapon when you step into shade. They are still modelled by code, not sculpted or scanned.

Photoscans (see below) replace eight surfaces and four props when their files are present. That moves walls, roads and crates much closer to a photograph, but the buildings and the soldiers are still modelled from simple shapes.

## Cars, glass and the budget

The vehicles are built by code (`src/world/fleet/`, entry point `src/world/fleet.js`), not scanned and not copied from anything: no logos, lettering, emblems or plates. Each variant (model, state, paint, tarpaulin) is built once and cached, and the examples are merged per material and per 30 m cell with the rest of the static level.

- Glass: the windows are clear. They are a material of their own (`fleetGlass`), tinted per model, with a reflection of the sky, more opaque when looked along; it is drawn after the opaque level, writes no depth and has no shade or occlusion of its own (those come from the low hull of the body). Behind it a closed car has a cabin: floor, dashboard with its screen, steering wheel, seats by row, door cards and roof lining; the bus has a driver's seat, seven rows of benches and handrails. The two open sports cars have their cockpit open at the top, and a burnt car has no glass and no cabin (its windows are holes or sooty shards).
- Lamps: front lamps, tail lamps and indicators are lit vertices in one block of numbers (`LAMPS` in `src/world/fleet/surfaces.js`). They glow only on the night map on medium and high quality, where the bloom pass lets them; by day and on low quality they are only coloured.
- Details: wipers, gaps of the bonnet, the doors and the boot lid, door handles, mirrors, a grille or air intakes, the second door and the blank board of the bus. Wheels have a tyre, a disc by the style of the model and a brake that shows through open spokes; what no one sees (the tread under the arch, a brake behind a solid disc) is not built.
- Paint and wear: a glossy lacquer, metal flake in some colours, dirt at the sills and arches and scuffs, different on every car by the seed of its place; burnt cars have dents (up to 4 cm), soot, rust, knocked out windows, melted lamps and flat tyres; a wreck that has not burnt (the state `wrecked`: 11 of the vehicles of the nine generated maps and one on "City Block") keeps its own paint and has dents of 4 to 6 cm, part of its windows out, flat tyres, a light list, lamps that are out, and no soot and no fire. In the paint and the light: no paint is darker than 0.02 (a black car is lifted a little), the body reflects the sky (`uEnv` and `uRim` of the body material). The brake disc and the calliper show on every wheel (behind the slots of a cover), the mirrors are folded to the door, the seats have seams and a rounded edge, and the dashboard has a hood and gauges. Wear moves vertices and writes colour, it adds no triangles.
- The four saloons and crossovers (`model3`, `modelS`, `modelX`, `modelY`) differ from the side in length, height and the line of the roof.
- Boxes: the invisible box of a car is 0.9 m high and has the size of its model (`footprintOf`, `colliderOf` in `src/core/fleet.js`), so the body stands out of it by 1 cm at most (a burnt one by 2 cm; mirrors are not counted) and a bullet or the player meets the bumper. Above 0.9 m a car has a second, invisible box for bullets and the eye only (`cabinBoxOf`, `bulletOnly` in `src/core/collision.js`): a shot at the roof or the windows hits the car, while movement, cover, the paths of the bots and jumping read the lower box. The upper box is coarser than the cabin: its faces are straight and the glass is raked, so there are 0.26 to 0.65 m of air before the windscreen at 1.2 m and up to 1 m behind the cabin of a roadster, and a bullet that flies through that gap stops in the air; the bonnet and the boot lid are not in it, and above the lower box a bullet flies past them. The exception is the three parked vehicles of "City Block" that are boxed in two parts (the tractor, the van and the pickup): their lower boxes stand a little inside the body, and the tests allow up to 5 cm there.
- Level of detail: a cell of 30 m with vehicles in it has two sets of meshes, the near one (the body with its cabin, mirrors, arches and the clear glass, `fleetBody` and `fleetGlass`) and the far one (`fleetBodyFar`: stations 0.6 m apart, no arches, mirrors, cabin or small parts, drums for wheels, the windows a dark opaque paint of the body, 10 to 22 % of the triangles of the near one). `World.updateFleetLod` shows one of them by the distance from the camera to the cell: 22 m on medium quality and back at 28 m, 16 and 20 m on low (so on a phone), 28 and 34 m on high; between the two numbers the state stays, so the switch does not flicker. A far cell is one draw call, a near cell of whole cars two. The radar and the roof map of the weather are drawn at the far level.

The cost is written down and checked. `FLEET_BUDGET` in `src/core/fleet.js` holds, for each model and each map, the triangles at the near and at the far level (a ceiling is what the cars cost at the end of wave 18 plus 10 %), the shape that casts shade and occlusion, the memory of the vertices (56 bytes a vertex, both levels kept) and one draw call per 30 m cell with a car for the glass. `npm run fleet` prints the table (`-- --json` for a machine, `-- --golden wheels|body` rewrites the pinned numbers after a legitimate change) and exits with 1 above the budget; `npm run test:tools` checks the same. Measured: the wheels cost 41 % of the triangles of a whole car instead of 59 %; the thirteen whole models are 76 522 triangles at the near level and 12 288 at the far one. With every cell near, "City Block" has 87 606 triangles of cars instead of 113 148 and "Downtown at Night" 100 386 instead of 132 808, the far level adds 14 912 and 18 344 triangles in memory (both levels are kept), so the vertices of the cars grew against 1.7.0: "Downtown at Night" from 17.9 to about 19.9 MB (2.0 MB more) and "City Block" from 14.9 to about 17.2 MB (2.3 MB more); the ceiling of 22.3 MB on the night map is not passed (the budget for it is 21.9 MB now). From the start of each of the ten maps the cars cost no more draw calls than in 1.7.0 and at least 48 % fewer triangles in the frame: "City Block" 13 -> 9 draw calls and 88 920 -> 45 964 triangles, "Downtown at Night" 7 -> 6 and 38 708 -> 17 064 (browser, medium quality, `?noscans`). The clear glass is drawn apart from the body, so with every cell near there are more draw calls than the base on seven maps: 7 more on ("City Block"), 8 more on ("Downtown at Night"), 3 more on ("Industrial Zone"), 2 more on ("Construction Site"), 1 more on ("Port", "Old Town", "Airfield").

## Photoscans (CC0, Poly Haven)

Eight surfaces use scanned PBR textures and four props use scanned models (the fifth model, the car under a tarpaulin, is still fetched but no longer used: since 1.5.0 the cars and their tarpaulins are built by code). The files are in `assets/` (about 25 MB, CC0 from [Poly Haven](https://polyhaven.com)), and the online version loads them on the first visit, with a progress bar. The game also runs without them: delete `assets/`, or turn them off in the settings, and everything is generated in code.

The scripts below fetch the same files again from Poly Haven. Nothing is downloaded unless you run them yourself. Both have a dry mode that only reads the catalog.

```bash
npm run textures -- --dry   # 8 PBR sets, about 13.9 MB at 1k, jpg
npm run models -- --dry     # 5 models, about 10.7 MB, packed to .glb
npm run textures            # download into assets/textures
npm run models              # download into assets/models
npm start                   # the dev server picks them up from assets/
npm run build:scans         # dist/game-scans.html, one offline file with the scans inside (about 34 MB)
npm run build:web           # dist/web/: index.html (1 MB) and the scans next to it, for a web server
```

A second run only fetches what is missing, and each file is tried three times.

| Game surface | Poly Haven texture | | Prop | Poly Haven model |
|---|---|---|---|---|
| concrete | concrete_wall_008 | | barrel | Barrel_01 |
| plaster | worn_plaster_wall | | crate (a stack of four) | wooden_crate_01 |
| brick | red_brick_03 | | cardboard box | cardboard_box_01 |
| asphalt | asphalt_floor | | road barrier | concrete_road_barrier |
| ground | gravel_ground_01 | | car under a tarpaulin (not used since 1.5.0) | covered_car |
| wood | weathered_brown_planks | | | |
| metal | rusty_metal_02 | | | |
| containers | rusty_corrugated_iron | | | |

Scans are not dropped in as they come. Each texture is fitted to the level (real tile size, brightness of the surface it replaces, the corrugated iron loses its rust colour so containers keep their paint), and each model is thinned on load from tens of thousands of triangles to a budget. Sandbags keep their generated texture: a cloth scan shows the weave but not the bags.

The switch "Photoscanned textures and models" in the settings, or `?noscans` in the address, turns them off. On a phone they are off by default; the switch (after a page reload) or `?scans` brings them back.

## Versions and release notes

Every deploy is a version. [CHANGELOG.md](CHANGELOG.md) lists what changed for developers (Added / Changed / Fixed / Removed), [RELEASE_NOTES.md](RELEASE_NOTES.md) says in plain words what is new for players and what is still rough. The main menu shows the version and has a "What's new" window with the same notes.

Rule: every deploy is a new version and a new record on top of `src/core/releases.js` (minor number for a wave, patch number for fixes), the version in `package.json` is raised to match, and `npm run notes` rewrites both files. `npm test` fails when the version, the records and the two files disagree.

## Project

```
src/core      pure rules, the only test seam (no three, DOM, window)
src/render    renderer, sky, shadows, post processing, materials, model loader
src/world     level, interiors, scatter, props (pools of instances), effects
src/player    controller, input, gamepad, touch
src/weapons   weapon shapes (sculpt, hands, guns) and their animation (viewmodel)
src/game      shooting, wave director
src/enemies   bot bodies around core AI
src/ui        HUD and menus
src/audio     synthesized sound
tests/core    core tests, run with npm test
tests/tools   glb packer, launcher and car geometry tests (budget, golden numbers, fit, wear), run with npm run test:tools
.autopilot    manifest, spec, interfaces, dashboard, progress
```

`npm run dashboard` checks the process gates and regenerates `.autopilot/overview.html`.
