// Releases: the one source of the version history. The game reads it for the "What's new" window,
// `npm run notes` renders it into CHANGELOG.md and RELEASE_NOTES.md (English), and tests/core/releases.test.mjs
// stops a deploy when package.json, this list and the two files disagree.
//
// Rule: every deploy (every push to main that GitHub Pages publishes) is a new version and a new record on top.
// The minor number is a wave, the patch number is a round of fixes. `commit` is the commit that was deployed;
// the record of the release being built has `null` until it is deployed (the files then say "this release").
// Facts come from `git log`, .autopilot/HISTORY.md and PROGRESS.md; nothing here is invented.
//
// Record: {version, date: 'YYYY-MM-DD', commit: 'abc1234' | null,
//          title: {ru, en}, notes: {ru: [], en: []},          // for the player, plain words
//          changes: {added, changed, fixed, removed: []},       // for the developer, English
//          known: [{ru, en}]}                                   // what is still rough
// `known` comes from the "Известные баги" (known bugs) of .autopilot/PROGRESS.md on the deploy commit, and
// for the deploys before 1.4.0, whose PROGRESS.md had none, from its "Не сделано" (not done) lists.
// 1.6.0: PROGRESS.md was not rewritten for wave 16 yet, so its list is the still-true items of the 1.5.0 one plus
// what the commits of wave 16 say was checked only by emulation or not by ear.
// 1.7.0: the still-true items of the PROGRESS.md of 1.6.0 (the car windows and the boxes that stuck out are gone from
// it: wave 17 fixed them) plus what the tasks of wave 17 reported (the extra draw call for the glass, the lamps, the
// cabins, the box height). The commit stays `null` until the next deploy puts one there: it is 54f472b now (the deploy of 1.7.0).
// 1.8.0: what the tasks of wave 18 built and reported (.autopilot, "Построено таском 01..06"), nothing else; its known list says first what
// was not checked on the hardware (the black frame of the Galaxy S21 FE, the safe mode on a card that breaks) and what was noticed and left (the
// zero specular light of the environment and of the sun outside the cars, and the coarse face of the upper box). The numbers of the fleet in its text are the ones `npm run fleet` prints and the
// browser measure of task 06 (tests/core/releases.test.mjs holds the text to them, tests/tools/fleet-budget.test.mjs the measure).

/** .autopilot/PROGRESS.md at 9b3cac5 and c4eed2f (the same file), "Не сделано". */
const NOT_DONE_AT_FIRST = [
  {
    ru: 'Фотосканов нет: их загрузка ждёт согласия владельца, скрипты готовы.',
    en: 'No photoscans yet: downloading them waits for the owner\'s consent; the scripts are ready.',
  },
  { ru: 'Звук на слух не проверен.', en: 'The sound was not checked by ear.' },
  {
    ru: 'Открытие `dist/game.html` двойным щелчком (`file://`) не проверено: панель браузера его не открывает.',
    en: 'Opening `dist/game.html` with a double click (`file://`) was not tried: the browser pane cannot open it.',
  },
];

export const RELEASES = [
  {
    version: '1.8.0',
    date: '2026-11-29',
    commit: null,
    title: { ru: 'Волна 18: телефон, запуск на Windows, надписи на стенах и машины, которые дальше проще', en: 'Wave 18: phone, launch on Windows, lettering on walls and cars that are simpler far away' },
    notes: {
      ru: [
        'Телефон: палец на кнопке огня теперь тоже двигает камеру, если сдвинуть его дальше небольшого порога. Стрелять и целиться можно одним пальцем, огонь остаётся зажатым. Игра узнаёт телефон по браузеру, а не только по указателю, поэтому сенсорное управление включается и на телефоне с подключённой мышью; `?touch` и `?notouch` в адресе по-прежнему главнее.',
        'Короткие окна телефона (около 690 × 270 и 818 × 320): радар, здоровье, боезапас и лента убийств не наезжают друг на друга, меню и магазин стоят в две колонки, кошелёк и «Дальше» видны без прокрутки. Инвентарь теперь открывается и на телефоне: значок «≡» в полосе слотов.',
        'Чёрный кадр: игра проверяет кадр на черноту и, если мир не нарисован, сама снижает графику (полная, облегчённая, безопасная). Потерю графического контекста и ошибку сборки карты она больше не прячет: ошибка сборки возвращает на «Квартал». Страница `?debug` показывает, что игра видит на устройстве; `?safe` включает безопасный режим, `?nosafe` выключает защиту, в настройках есть галочка «Безопасная графика». В безопасном режиме нет виньетки, зерна, красного при уроне и затемнения смерти, а управление и интерфейс работают.',
        'Запуск на Windows: `tools/play.mjs` находит игру по пути своего файла, а не по текущей папке, поэтому `node "<папка игры>\\tools\\play.mjs"` и `npm --prefix "<папка игры>" run play` работают из любой папки (простой `npm run play` без `package.json` в текущей папке по-прежнему отвечает ENOENT, это объяснено в README). `play-windows.cmd` называет папку игры и, если пакетов нет, спрашивает, ставить ли их. Без пакетов игру можно открыть из одного файла `dist/game.html`. В README блок «Первый запуск на Windows».',
        'Надписи на стенах вписаны в текстуру и в свободный кусок стены: из 220 листов на десяти картах 191 нарисован, остальные сжаты или пропущены. Раньше «ОПАСНО · МИНЫ» резалась краем и висела над проёмом.',
        'Машины, свет: лак на тёмных машинах блестит и отражает небо (самые тёмные краски подняты, чёрная машина больше не плоская чёрная плоскость). У всех колёс есть тормозной диск и суппорт, у закрытых колпаков они видны через прорези. Зеркала сложены к двери и торчат не больше чем на 8 см. Сиденья со швами и скруглённым краем, приборная панель с козырьком и приборами, воздуховоды, зеркало заднего вида, педали. Сквозные дыры у открытых машин и под кабиной разбитых закрыты, задние фонари стали линзой в рамке.',
        'Пули попадают в крышу и стёкла: у машины появился невидимый верхний ящик только для пуль и взгляда, от 0,9 м до крыши. Капот и багажник в ящик не входят: пуля над нижним ящиком по-прежнему летит мимо них. Движение, укрытия, сетка путей ботов и прыжок по-прежнему считаются по нижнему ящику.',
        'Разбитые, но не сгоревшие машины: своя краска, вмятины 4-6 см, часть окон выбита, плоские шины, лёгкий крен, фары не горят, ни копоти, ни огня. Такими стали обгоревший металл без огня и каждая четвёртая целая машина. На девяти картах кроме «Квартала» разбитых 11 («Порт», «Промзона», «Аэродром», «Ночной центр», «Стройка»), сгоревших 12, целых 10; на «Квартале» одна разбитая. Внутренняя оболочка сгоревших машин строится только за дырами окон: тело сгоревшей машины на 32-45 % дешевле.',
        'Деталь по расстоянию: дальние машины рисуются проще, ближние со всеми деталями. Дальняя машина стоит 10-22 % треугольников ближней: колёса барабаны, нет арок, зеркал, салона и мелочей, стёкла тёмная непрозрачная краска кузова. Пороги по расстоянию до клетки с машинами 22 и 28 м на среднем качестве, 16 и 20 м на низком (так на телефоне), 28 и 34 м на высоком; между порогами состояние не меняется, поэтому переключение не мигает. Дальняя клетка рисуется одним вызовом, ближняя клетка целых машин двумя (кузов и прозрачное стекло).',
        'Игра не тяжелее по вызовам отрисовки и треугольникам, но память вершин у машин стала больше. Со старта на каждой из десяти карт у машин вызовов отрисовки не больше, чем было в 1.7.0 (на «Квартале» 13 -> 9, на «Ночном центре» 7 -> 6), а треугольников в кадре меньше как минимум на 48 % (на «Квартале» 88 920 -> 45 964, на «Ночном центре» 38 708 -> 17 064). Если бы все клетки были ближними, у машин было бы 87 606 треугольников на «Квартале» и 100 386 на «Ночном центре». Дальний уровень хранится в памяти вместе с ближним и добавляет ещё 14 912 и 18 344 треугольника, поэтому память вершин выросла: на «Ночном центре» с 17,9 до 19,9 МБ (на 2,0 МБ больше), на «Квартале» с 14,9 до 17,2 МБ (на 2,3 МБ больше). Потолок памяти на ночной карте, 22,3 МБ, не пройден: бюджет парка для неё теперь 21,9 МБ, занято 19,9 МБ.',
      ],
      en: [
        'Phone: a finger on the fire button now moves the camera too when it is dragged past a small threshold. You can shoot and aim with one finger, and the fire stays held. The game tells a phone by its browser, not only by its pointer, so the touch controls come on even on a phone with a mouse plugged in; `?touch` and `?notouch` in the address still win.',
        'Short phone windows (about 690 x 270 and 818 x 320): the radar, the health, the ammunition and the kill feed no longer run into each other, the menus and the shop stand in two columns, and the wallet and "Next" are in view without scrolling. The inventory opens on a phone too: the "≡" icon in the strip of slots.',
        'Black frame: the game checks the frame for black and, when the world is not drawn, lowers the graphics by itself (full, light, safe). It no longer hides the loss of the graphics context or an error while a map is built: a build error returns you to "City Block". The `?debug` page shows what the game sees on the device; `?safe` starts the safe mode, `?nosafe` turns the protection off, and Settings has a "Safe graphics" box. The safe mode has no vignette, grain, red at damage or death fade, and the controls and the interface work.',
        'Launch on Windows: `tools/play.mjs` finds the game by the path of its own file, not by the current folder, so `node "<game folder>\\tools\\play.mjs"` and `npm --prefix "<game folder>" run play` work from any folder (a plain `npm run play` in a folder without `package.json` still answers ENOENT, and the README says so). `play-windows.cmd` names the folder of the game and, when the packages are missing, asks whether to install them. Without packages the game opens from one file, `dist/game.html`. The README has a "First run on Windows" block.',
        'The lettering on walls fits the texture and a free piece of the wall: of 220 sheets on the ten maps 191 are drawn, the others squeezed or left out. Before, "DANGER · MINES" was cut by the edge and hung over a doorway.',
        'Cars, light: the lacquer of a dark car shines and reflects the sky (the darkest paints are lifted, a black car is no longer a flat black plane). Every wheel has a brake disc and a calliper; behind the covers they show through the slots. The mirrors are folded to the door and stand out by 8 cm at most. Seats with seams and a rounded edge, a dashboard with a hood and gauges, air vents, a rear-view mirror and pedals. The see-through holes of the open cars and under the cabin of a wreck are closed, and the tail lamps are a lens in a frame.',
        'Bullets hit the roof and the windows: a car has an invisible upper box for bullets and the eye only, from 0.9 m up to the roof. The bonnet and the boot lid are not in it, and above the lower box a bullet still flies past them. Movement, cover, the grid of the bots\' paths and jumping still go by the lower box.',
        'Wrecked cars that have not burnt: their own paint, dents of 4 to 6 cm, part of the windows knocked out, flat tyres, a light list, lamps out, no soot and no fire. Scorched metal without a fire and every fourth whole car became such. On the nine maps other than "City Block" there are 11 wrecked ("Port", "Industrial Zone", "Airfield", "Downtown at Night", "Construction Site"), 12 burnt and 10 whole; "City Block" has one wreck. The inner shell of a burnt car is built only behind the holes of its windows: the body of a burnt car is 32 to 45 % cheaper.',
        'Level of detail: far cars are drawn simpler, near ones with all their parts. A far car costs 10 to 22 % of the triangles of a near one: drums for wheels, no arches, mirrors, cabin or small parts, the windows a dark opaque paint of the body. The thresholds are the distance to the cell of cars, 22 and 28 m on medium quality, 16 and 20 m on low (so on a phone), 28 and 34 m on high; the state does not change between them, so the switch does not flicker. A far cell is one draw call, a near cell of whole cars two (the body and the clear glass).',
        'The game is not heavier in draw calls and triangles, but the memory of the vertices of the cars is higher. From the start of each of the ten maps the cars cost no more draw calls than in 1.7.0 ("City Block" 13 -> 9, "Downtown at Night" 7 -> 6) and at least 48 % fewer triangles in the frame ("City Block" 88 920 -> 45 964, "Downtown at Night" 38 708 -> 17 064). With every cell near the cars would have 87 606 triangles on "City Block" and 100 386 on "Downtown at Night". The far level is kept in memory next to the near one and adds 14 912 and 18 344 more triangles, so the memory of the vertices grew: on "Downtown at Night" from 17.9 to 19.9 MB (2.0 MB more), on "City Block" from 14.9 to 17.2 MB (2.3 MB more). The ceiling of the memory on the night map, 22.3 MB, is not passed: the budget of the fleet for it is 21.9 MB now and 19.9 MB is used.',
      ],
    },
    changes: {
      added: [
        'The far level of a model: `vehicleGeometry(id, {state, paint, tarp, lod: \'far\'})` (cache key `id|state|paint|tarp|far`, the near key and the 56-byte vertex are unchanged). `Car` builds it with stations `FAR_STEP = 0.6` m and no arches, wells, mirrors, handles, seams, steering wheel, cabin or details; the strips are coarse; `Mesher.coarse` leaves out the small parts the body builders put in by hand (`_small`: under 25 cm every way, a rod, a thin sheet that is no panel; a lamp is never left out); the panes are the opaque `FAR_PANE` paints of the body; `buildWheelFar` makes a ten-sided drum of 40 triangles; the far level has no proxy of its own and takes the near one. Each far variant is 10 to 22 % of the triangles of the near one (the test holds 30 %, `FLEET_BUDGET.farShare`).',
        'Two meshes a cell: `fleetMaterials(w)` returns `{body, far, glass}`, `world.m.fleetBodyFar` is a second material of the same program and uniforms as `fleetBody`; `buildVehicle` puts the far clone (the same seed of wear) into it. `World._addGeo(mat, geo, like)` takes the cell from the box of `like` (the near body), so the three geometries of a place are in one 30 m chunk; `World._flush` registers the meshes in a `FleetLod` (`src/world/fleet/lod.js`) and starts every cell far.',
        '`World.updateFleetLod(camera, range)` (called by `Game.frame` after the camera has moved and by `shot()`), `lodStep(prevNear, dist, {near, far}) -> boolean` in `src/core/fleet.js` (between the thresholds the state stays) and `QUALITY[..].fleetLod` in `src/config.js` (low 16/20, medium 22/28, high 28/34 m). The distance is from the camera to the box of the near meshes of the cell.',
        '`farLevelOnly(root)` in `src/render/pipeline.js`: `renderTopDown` (the radar and the big map) and `buildShelter` (the roof map of the weather) show the far level of every cell and give the visibility back.',
        '`tools/fleet-stats.mjs` counts both levels and the visible one: `far`, `farCalls`, `nearBytes`, `farBytes` per map, `far` per model; `FLEET_BUDGET` has `far`, `farShare`, and the vertex memory is `(tris + far) * 3 * 56`. `golden/body.json` holds the 39 far variants (`id|state|far`: body and wheels).',
        'Phone (task 01): `createFingers({lookButtons})`, `TOUCH.lookButtons = [\'fire\']`, `TOUCH.buttonLookSlop`, `TOUCH_ACTIONS.inventory` and the "≡" chip of `slotStripLayout`, `isMobile({userAgentData, userAgent, maxTouchPoints})`, the layout of short windows in `styles.css` (HUD up to 360 px high, menu 340, shop 400).',
        'Graphics (task 04): `GRAPHICS_STEPS = [\'full\', \'lite\', \'safe\']`, `isBlackFrame`, `nextGraphicsStep`, `startStep`, `GameRenderer.probeFrame`, `Game.enterSafeMode`, `createDebugPanel` (`src/ui/debug.js`), `settings.safe`, `?safe`, `?nosafe`, `?debug`.',
        'Launch and lettering (task 02): `entryFor({hasThree, hasDist})` in `tools/launch-lib.mjs`, `tools/play.mjs --no-window`, `play-windows.cmd` (ASCII only), `src/core/signs.js` (`fitFontPx`, `freeSpan`, `fitSheet`) and `wallSpan` in `src/world/details.js`; `*.cmd text eol=crlf` in `.gitattributes`.',
        'Cars (tasks 03 and 05): the paint floor (`lifted`), the gloss uniforms `uEnv` and `uRim` of `fleetMaterial`, brake discs and callipers on all wheels, folded mirrors, seats and dashboard (`Mesher.pill`, `Mesher.strip`, `Mesher.shade`), `cabinBoxOf(id, yaw)` and `bulletOnly` boxes (`core/collision.js blocksBody`), the state `wrecked` (`vehicleLook`, `WRECK_QUARTER` in `src/core/mapgen.js`, `wear.paneBroken`, `DENT_MAX_WRECKED = 0.06`).',
      ],
      changed: [
        '`FLEET_BUDGET` is lowered from the base of 1.6.0 to what the cars cost at the end of wave 18 plus 10 % (the thirteen whole models 92544 -> 84220 at most, the actual 76522; "City Block" 113148 -> 96370, actual 87606; "Downtown at Night" 132808 -> 110430, actual 100386); the far level has its own ceilings; the memory of both levels on the night map is at most 21.9 MB.',
        'The glass of a car goes into the chunk of its body, not of its own box (it follows its body from the near level to the far one): on "City Block" 7 chunks of glass instead of 6 when every cell is near.',
        'Every cell of cars starts at the far level; the radar picture and the roof map of the weather are taken at the far level.',
        'Burnt cars: the inner shell is built only behind the holes of the windows (`Car._tub`, `Car.hull`), the underside of a whole car is not built; the body of a burnt car is 32 to 45 % cheaper.',
        'The brake and the wheel are the same at the near level; the near level of every model is unchanged from task 05 (the golden numbers of the 39 near variants did not move).',
      ],
      fixed: [
        'A finger on the fire button did not move the camera, so shooting and aiming at once was impossible on a phone.',
        'The touch mode did not switch on in a phone browser with any fine pointer (the HUD stayed the desktop one, on the heavy desktop path); a black world on a phone now has a protection and a diagnostic page, its cause is not settled (see Known).',
        '`tools/play.mjs` took the folder of the game from the current folder; it takes it from the path of its own file now, and the README explains the ENOENT of `npm run play` in a folder without `package.json`.',
        'The lettering "DANGER · MINES" and the other sheets were cut by the edge of the texture and hung over doorways.',
        'Cars: black planes without light, holes through the roof and the floor of open cars and wrecks, red blocks instead of seats, white mud shields blown out, a black pit instead of a cockpit; mirrors stood out of the box by up to 34 cm; a bullet at the roof or the windows above 0.9 m went through the car.',
      ],
      removed: [],
    },
    known: [
      {
        ru: 'Чёрный кадр на Galaxy S21 FE не проверен на железе: причина по коду не установлена (восемь гипотез), построены защита (проба кадра, ступени графики) и страница `?debug`; настоящего телефона в этой сборке не было.',
        en: 'The black frame on the Galaxy S21 FE was not checked on the hardware: the cause could not be settled from the code (eight hypotheses); the protection (the frame probe, the graphics steps) and the `?debug` page are built; there was no real phone in this build.',
      },
      {
        ru: 'Безопасный режим проверен только на исправной видеокарте: как он работает на карте, которая ломается, неизвестно. Телефон проверен эмуляцией (касания и вид в окне браузера), не настоящим телефоном, Safari и iPhone.',
        en: 'The safe mode was checked only on a working graphics card: how it works on a card that breaks is unknown. The phone was checked by emulation (touches and the view in a browser window), not on a real phone, in Safari or on an iPhone.',
      },
      {
        ru: 'Звук на слух не проверен: весь синтезированный звук, в том числе ракетомёт и самокат.',
        en: 'The sound was not checked by ear: all the synthesized sound, the rocket launcher and the scooter included.',
      },
      {
        ru: 'У разбитых машин нет открытых дверей и капота: кузов строится как одна лофтовая оболочка, панели не отделены. Через выбитые окна землю видно в нескольких клетках из 704 вида сверху.',
        en: 'A wreck has no open doors or bonnet: the body is built as one lofted shell and the panels are not separate. The ground shows through the knocked-out windows in a few of the 704 cells of the view from above.',
      },
      {
        ru: 'Тормоза у закрытых колёс (колпаки с прорезями) видны через прорези, диск стоит за колпаком, вид хуже настоящего открытого колеса.',
        en: 'The brakes of the covered wheels (covers with slots) show through the slots, the disc stands behind the cover, and it looks worse than a real open wheel.',
      },
      {
        ru: 'Блик слабее, чем должен: зеркальное освещение окружением и прямой блик солнца равны нулю у всех материалов игры, кроме оружия в руках, поэтому металл и лак блестят хуже положенного. Причина найдена: копия куска шейдера для каскадных теней (`_csmBegin` в `src/render/pipeline.js`) взята из старой версии и не ставит `material.dfg` и `multiScatteringCompensation`; у машин восстановлено только отражение окружения (лак отражает небо), а блик солнца на лаке остаётся нулевым. Замечено, не исправлено: починка меняет вид всей игры, её делают отдельным заходом.',
        en: 'The glint is weaker than it should be: the mirror-like light from the surroundings and the direct glint of the sun are zero for every material of the game except the weapon in the hand, so metal and lacquer shine less than they should. The cause is found: the copy of a piece of the shader that the cascaded shadows use (`_csmBegin` in `src/render/pipeline.js`) comes from an old version and does not set `material.dfg` or `multiScatteringCompensation`; for the cars only the reflection of the surroundings is brought back (the lacquer reflects the sky), and the glint of the sun on the lacquer is still zero. Noticed, not fixed: the repair changes the look of the whole game, so it is left for a separate round.',
      },
      {
        ru: 'Верхний ящик для пуль грубее кабины: его грани прямые, а лобовое и заднее стёкла наклонены. На высоте 1,2 м между гранью ящика и лобовым стеклом остаётся 0,26–0,65 м воздуха, за кабиной у родстеров до 1 м, и пуля, летящая через этот зазор, останавливается в воздухе, не долетев до стекла.',
        en: 'The upper box for bullets is coarser than the cabin: its faces are straight and the windscreen and the rear window are raked. At 1.2 m there is 0.26 to 0.65 m of air between the face of the box and the windscreen, and up to 1 m behind the cabin of an open sports car, and a bullet that flies through that gap stops in the air, short of the glass.',
      },
      {
        ru: 'Если камера рядом со всеми клетками с машинами сразу (бывает на небольших картах), вызовов отрисовки у машин на один-два больше, чем в 1.7.0: «Квартал» 14 вместо 13, «Ночной центр» 16 вместо 14, «Промзона» 6 вместо 5, «Стройка» 4 вместо 3. Разбитые машины сохраняют стёкла, поэтому у клетки с разбитой машиной снова есть прозрачная партия, и стекло считается в клетке своего кузова. Со старта ни одной карты это не касается. Дальний уровень экономит вызов только там, где у ближнего есть стекло: у клетки из одних сгоревших машин вызов один и так.',
        en: 'When the camera is near every cell of cars at once (it happens on small maps) the cars cost one or two draw calls more than in 1.7.0: "City Block" 14 instead of 13, "Downtown at Night" 16 instead of 14, "Industrial Zone" 6 instead of 5, "Construction Site" 4 instead of 3. Wrecks keep their windows, so a cell with a wreck has a transparent batch again, and the glass is counted in the cell of its body. None of the maps does that from its start. The far level saves a call only where the near level has glass: a cell of burnt cars only is one call anyway.',
      },
      {
        ru: 'У дальнего уровня нет салона, зеркал, арок и мелочей, а тормоза и спицы колёс заменены барабаном: на границе 22 м (16 м на телефоне) смена заметна как «выросли детали».',
        en: 'The far level has no cabin, mirrors, arches or small parts, and its wheels are drums without spokes or brakes: at the edge of 22 m (16 m on a phone) the switch shows as parts "growing".',
      },
      {
        ru: 'На телефоне фотосканы выключены по умолчанию (включаются в настройках после перезагрузки страницы или `?scans`), качество низкое, пока вы не выберете своё. Полный экран и ландшафт игра просит по первому касанию, браузер вправе отказать.',
        en: 'On a phone the photoscans are off by default (switched on in Settings after a page reload, or with `?scans`) and the quality is low until you pick your own. The game asks for full screen and landscape on the first tap and the browser may refuse.',
      },
      {
        ru: 'Окна телефона уже 620 пикселей с вырезом экрана в 94 пикселя не вмещают десять оружий и значок «≡» в одну полосу; на самых низких окнах полоса слотов заходит на блок боезапаса, лента убийств на окне 690 × 270 обрезана сверху.',
        en: 'Phone windows narrower than 620 pixels with a screen cutout of 94 pixels do not hold ten weapons and the "≡" icon in one strip; in the lowest windows the strip of slots reaches the ammunition block, and the kill feed on a 690 x 270 window is cut at the top.',
      },
      {
        ru: 'Лампы машин светятся только на карте «Ночной центр» при среднем и высоком качестве; днём и на низком качестве лампы только окрашены. Салон упрощён, у автобуса и фургона окна дверей непрозрачные.',
        en: 'The lamps of cars glow only on the "Downtown at Night" map on medium and high quality; by day and on low quality they are only coloured. The cabins are simple, and on the bus and the van the windows of the doors are opaque.',
      },
      {
        ru: 'Машины, как и всё остальное, порождены кодом, не отсканированы. Уровень Unreal Engine 5 (Nanite, Lumen) в WebGL недостижим; игра идёт настолько близко, насколько позволяет WebGL.',
        en: 'The cars, like the rest, are generated by code and not scanned. Unreal Engine 5 quality (Nanite, Lumen) is out of reach in WebGL; the game goes as far as WebGL allows.',
      },
      {
        ru: 'Погода прячется под всем статическим, что шире примерно полуметра; тоньше не даёт укрытия. Почти каждая волна идёт на новой карте, поэтому карта пересобирается за экраном загрузки перед почти каждой волной. На «Порту» над морем стоит невидимая стена у края набережной: граната отскакивает назад.',
        en: 'The weather hides under whatever static is wider than about half a metre; anything thinner gives no shelter. Almost every wave is on a new map, so a map is rebuilt behind the loading screen before almost every wave. On "Port" there is an invisible wall over the sea at the edge of the quay: a grenade bounces back.',
      },
      {
        ru: 'Окно «Что нового» выше экрана и листается мышью, клавиатурой и пальцем, геймпадом нет. Видеокарту можно выбрать только под лаунчером. Сервер разработки и лаунчер отдают файлы странице с чужим именем хоста (DNS-rebinding); проверка есть только у `/launcher/*`, и у неё нет теста.',
        en: 'The "What\'s new" window is taller than the screen: it scrolls with the mouse, the keyboard and a finger but not with a gamepad. The graphics card can be chosen only under the launcher. The development server and the launcher serve files to a page that sends a foreign Host header (DNS rebinding); only `/launcher/*` checks it, and that check has no test.',
      },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-11-28',
    commit: '54f472b',
    title: { ru: 'Волна 17: машины с прозрачными стёклами, салоном, светом и дешёвыми колёсами', en: 'Wave 17: cars with clear glass, interiors, lamps and cheaper wheels' },
    notes: {
      ru: [
        'Стёкла машин теперь прозрачные: тёмные, с отражением неба, под скользящим углом непрозрачнее. За ними виден салон: пол, приборная панель с экраном, руль, сиденья по рядам, обивка дверей и потолок. Салон есть у всех закрытых машин: в автобусе водительское место, семь рядов скамеек вдоль прохода и поручни, в кабине тягача два сиденья. У двух открытых спортивных машин кабина открыта сверху, как и была.',
        'Ночью на карте «Ночной центр» (среднее и высокое качество) светятся передние фары, задние фонари и поворотники. Днём и на низком качестве лампы только окрашены, без свечения. У пяти моделей передних фар раньше не было совсем, теперь они есть.',
        'Колёса, на которые уходило около 60 % треугольников машины, стали заметно дешевле: у целых машин на 39-59 % меньше. Не строится то, чего не видно: протектор и стенка шины под аркой, бочка и тормоз за сплошным диском.',
        'Мелочи кузова: дворники на лобовом стекле, зазоры капота, дверей и багажника, ручки дверей, решётка или воздухозаборники спереди по модели. Зеркала теперь у всех машин (у шести их не было). У автобуса вторая дверь и пустое табло над лобовым стеклом, у тягача настоящие боковые окна кабины.',
        'Краска стала живой: лак с бликами, у части красок металлик, грязь у порогов, бамперов и арок, потёртости до грунта на углах бамперов и на дверях. У двух одинаковых машин износ разный: он зависит от места.',
        'Побитые (сгоревшие) машины выглядят побитыми: вмятины до 4 см, копоть, ржавчина внизу и у арок, пятна пепла и голого металла, выбитые стёкла или тёмный закопчённый осколок, оплавленные фары, плоские обугленные шины.',
        'Невидимая коробка машины теперь по размеру её модели: кузов выходит за неё не больше чем на 1 см (у побитой машины на 2), зеркала не в счёт; у тягача, фургона и пикапа на стоянках «Квартала» до 5 см (их нижние коробки стоят чуть внутри кузова). Раньше у нескольких моделей кузов торчал на 20-25 см, и там пули и игрок проходили сквозь бампер; теперь выстрел в бампер попадает в машину, а игрок упирается в него. Из-за новых размеров на девяти картах чуть сдвинулись ящики, бочки, костры и часть мест появления и подборов.',
        'Четыре легковые машины, которые сбоку были почти одинаковы, теперь различаются длиной, высотой и линией крыши: у каждой пары профиль расходится не меньше чем на 3 % высоты.',
        'Игра не тяжелее: на каждой из десяти карт у машин не больше треугольников, чем было, тени и затенение (AO) не дороже (на карте «Квартал» около 88 900 треугольников вместо 113 100, на карте «Ночной центр» около 106 800 вместо 132 800). Цена одна: прозрачное стекло рисуется отдельно, поэтому вызовов отрисовки больше на семи картах: на 6 («Квартал», «Ночной центр»), на 2 («Промзона»), на 1 («Порт», «Старый город», «Аэродром», «Стройка»).',
      ],
      en: [
        'Car windows are clear now: dark, with a reflection of the sky, more opaque when looked along. The inside shows through them: the floor, a dashboard with its screen, a steering wheel, the seats by row, the door cards and the roof lining. Every closed car has one: the bus has a driver\'s seat, seven rows of benches along an aisle and handrails, the cab of the tractor has two seats. The two open sports cars have their cockpit open at the top, as it was.',
        'At night on the "Downtown at Night" map (medium and high quality) the front lamps, the tail lamps and the indicators glow. By day and on low quality the lamps are only coloured, without a glow. Five models had no front lamps at all; now they have them.',
        'The wheels, which cost about 60 % of the triangles of a car, are much cheaper: 39 to 59 % fewer on a whole car. What cannot be seen is not built: the tread and the inner wall of the tyre under the arch, the barrel and the brake behind a solid disc.',
        'Small parts of the body: wipers on the windscreen, gaps of the bonnet, the doors and the boot lid, door handles, a grille or air intakes at the front by model. Every car has door mirrors now (six had none). The bus has a second door and a blank board over the windscreen, the cab of the tractor has real side windows.',
        'The paint is alive: a glossy lacquer, metal flake in some colours, dirt at the sills, bumpers and arches, scuffs down to the primer at the corners of the bumpers and on the doors. Two cars of one kind wear differently: it depends on the place.',
        'Burnt cars look battered: dents up to 4 cm, soot, rust low down and at the arches, patches of ash and bare metal, windows knocked out or left as a dark sooty shard, melted lamps, flat charred tyres.',
        'The invisible box of a car now has the size of its model: the body stands out of it by 1 cm at most (2 cm on a burnt car), mirrors not counted; for the tractor, the van and the pickup on the parking places of "City Block" it is up to 5 cm (their lower boxes stand a little inside the body). Before, the body of several models stuck out by 20 to 25 cm, and bullets and the player passed through the bumper there; now a shot at the bumper hits the car and the player stops against it. Because of the new sizes, a few crates, barrels, bonfires and some spawn and pickup places moved a little on nine maps.',
        'The four cars that looked almost the same from the side now differ in length, height and the line of the roof: every pair has a side profile that parts by at least 3 % of the height.',
        'The game is not heavier: on each of the ten maps the cars have no more triangles than before, and the shadows and the occlusion (AO) cost no more (on "City Block" about 88 900 triangles instead of 113 100, on "Downtown at Night" about 106 800 instead of 132 800). The price is one: the clear glass is drawn on its own, so there are more draw calls on seven maps: 6 more on ("City Block", "Downtown at Night"), 2 more on ("Industrial Zone"), 1 more on ("Port", "Old Town", "Airfield", "Construction Site").',
      ],
    },
    changes: {
      added: [
        'Clear car glass: `fleetGlass` in `src/world/fleet/materials.js` (`GLASS {opacity 0.4, grazing 0.9, power 3}`, a Fresnel term on the alpha, `transparent`, `depthWrite: false`, front faces only, `userData.casterProxy` so that shade and AO come from the proxy of the body), a batch of its own per 30 m chunk through `_addGeo` and `_flush` (`world.m.fleetGlass`, freed by `World.dispose`), `vehicleGeometry(...).glass` (`null` for a burnt car), the tint paints `C.glass` and `C.clear`.',
        'Cabins: `src/world/fleet/interior.js` (floor, dashboard with its screen, steering wheel, seats by row, door cards, roof lining; a bus of seven rows of benches with handrails; a two-seat cab for the semi) and `CABIN[id]` in `src/core/fleet.js` (rows and seats; `null` for the open `roadster08` and `cyberroadster`). The numbers of seats are an estimate.',
        'Small parts: `src/world/fleet/details.js` (wipers, gaps of the bonnet, the doors and the boot lid, grille bars or air intakes by `NOSE`, the second door and the blank destination board of the bus), door handles and mirrors (`Car.handles`, `Car.mirrors`, `mirrorTris`) on every model, front lamps on `model3`, `modelS`, `roadster08`, `roadster17` and `roadster26`, side windows in the cab of the semi.',
        'Lamps in one block: `LAMPS` in `src/world/fleet/surfaces.js` (`head`, `tail`, `tailDim`, `amber`) and `lampLuma`, tuned against `BLOOM_THRESHOLD {day 3.0, night 1.2}` in `src/core/fleet.js`, which the grade of the renderer reads as well; the uniform `uLamp` of `fleetMaterial` (`LAMP_DAY = 0.14`): a lamp keeps all of its glow on a night map with bloom and 0.14 of it by day and on low quality.',
        'Wear: `src/world/fleet/wear.js`, `applyWear` in the cache for burnt cars (`breakGlass`, `meltLamps`) and `wearInstance(geometry, seed, o)` on the clone of an example before it is placed (lacquer, metal flake, dirt and scuffs; soot, rust, ash and dents up to `DENT_MAX = 0.04` m). The seed is `o.seed ?? x * 7.13 + z * 3.71`; the cache key `id|state|paint|tarp` is the same and no vertex is added.',
        'The budget of the fleet: `FLEET_BUDGET` (`model[id]`, `map[id]`, `callsPerCell`, `bytesPerVertex`), `footprintOf` and `colliderOf` (`COLLIDER_H = 0.9`) in `src/core/fleet.js`; `tools/fleet-stats.mjs` (`npm run fleet [-- --json | --golden]`) prints a table per model and per map and exits with 1 over the budget.',
        'Tests: in `tests/tools/` `fleet-budget`, `fleet-golden` (with `golden/wheels.json` and `golden/body.json`), `fleet-fit` (the body inside its box), `fleet-body` (silhouettes, glass, cabin) and `fleet-wear`; in `tests/core/` the catalogue (`fleet.test.mjs`: `footprintOf`, `colliderOf`, `CABIN`, `FLEET_BUDGET`) and the layouts (`mapgen.test.mjs`).',
      ],
      changed: [
        'Wheels cost 39 to 59 % fewer triangles on a whole model (no tread and inner wall under the arch, no barrel and brake behind a solid disc, a 5.5 mm polygon); the thirteen whole models 92544 -> 72592 triangles, the share of the wheels 59 -> 40 %.',
        '`src/world/fleet.js` (1728 lines) is split into modules in `src/world/fleet/` (`mesher`, `car`, `wheels`, `materials`, `surfaces`, `set`, `interior`, `details`, `wear`, `bodies/`) and keeps its four exports (`buildVehicle`, `vehicleGeometry`, `fleetMaterial`, `fleetMaterials`); a golden test pins the vertex counts and boxes of 26 variants. `vehicleGeometry` also returns `glass`, `mirrorTris`, `parts` and `arches`.',
        'The box of a car follows its model: a `car` or `bus` piece of a layout gets `p.model` (`pickVehicle` by the seed of the piece, no draw from the `rng` of the layout; `pieceSeed` is exported from `src/core/mapgen.js`) and its box comes from `colliderOf(p.model, p.yaw)`; `World.car`, `coveredCar`, `_parked`, `_parking` and the bus of "City Block" take it from the catalogue. There 8 cars grew from 4.3 x 1.8 m to the size of their model, the bus is 2.5 m wide instead of 2.6 and 9 boxes of `PARKING` were added (`street-colliders.json`); `world.rng` of the map still has 30057 calls.',
        'On the nine generated maps the closing pass reads the real boxes, so some crates, barrels, bonfires, spawn and pickup places moved a little (the numbers of crates, barrels, spawn places and pickup places are the same, but "Port" has 3 bonfires instead of 2) and other cars burn; on "Industrial Zone" one car changed its model (`cyberroadster` -> `roadster26`).',
        'The side profiles of `model3`, `modelS`, `modelX` and `modelY` differ: every pair by at least 0.10 m in height or length and by at least 3 % of the height in the profile; the bodies are fitted to `footprintOf` (`Car._fit`), within 1 cm (burnt cars 2 cm).',
        'The tail lamp stays red by day and on low quality instead of turning salmon (`uLamp`).',
      ],
      fixed: [
        'The bodies of `model3`, `modelY`, `cyber3` and `cyberroadster` stood out of their box by 0.2 to 0.25 m, and bullets and the player passed through the bumper there.',
        'Car windows were opaque and the inside showed only on open and burnt cars.',
        'Five models had no front lamps and six had no door mirrors.',
      ],
      removed: [
        'The fixed 4.3 x 1.8 m box of a car in "City Block" (the box now comes from the model).',
      ],
    },
    known: [
      {
        ru: 'Звук на слух не проверен: весь синтезированный звук, в том числе ракетомёт и самокат.',
        en: 'The sound was not checked by ear: all the synthesized sound, the rocket launcher and the scooter included.',
      },
      {
        ru: 'Игра на телефоне проверена только эмуляцией (касания и вид в окне браузера): настоящий телефон, Safari и iPhone не пробовались. Парк машин на телефоне и на слабой видеокарте проверен только по числам вызовов отрисовки и треугольников, время кадра там не измерено. Полный экран и ландшафт игра просит по первому касанию, браузер вправе отказать.',
        en: 'Play on a phone was checked only by emulation (touches and the view in a browser window): a real phone, Safari and an iPhone were not tried. The fleet on a phone and on a weak graphics card was checked only by the numbers of draw calls and triangles; the frame time there was not measured. The game asks for full screen and landscape on the first tap and the browser may refuse.',
      },
      {
        ru: 'На телефоне фотосканы выключены по умолчанию (включаются в настройках после перезагрузки страницы или `?scans`), качество низкое, пока вы не выберете своё.',
        en: 'On a phone the photoscans are off by default (switched on in Settings after a page reload, or with `?scans`) and the quality is low until you pick your own.',
      },
      {
        ru: 'Прозрачное стекло рисуется отдельным материалом после непрозрачного уровня, поэтому вызовов отрисовки больше: +1 на каждую клетку 30 м с машиной, у которой есть стёкла («Квартал» с 7 до 13, «Ночной центр» с 8 до 14, кадр «Квартала» 378 -> 384). Треугольников у машин меньше, чем было (колёса дешевле): «Квартал» 113 148 -> 88 920, «Ночной центр» 132 808 -> 106 826. Слить стекло и кузов в один вызов нельзя.',
        en: 'The clear glass is drawn with a material of its own after the opaque level, so there are more draw calls: +1 for every 30 m cell with a car that has windows ("City Block" 7 -> 13, "Downtown at Night" 8 -> 14, the whole frame of "City Block" 378 -> 384). The cars have fewer triangles than before (cheaper wheels): "City Block" 113148 -> 88920, "Downtown at Night" 132808 -> 106826. The glass and the body cannot be merged into one call.',
      },
      {
        ru: 'Лампы машин светятся только на карте «Ночной центр» при среднем и высоком качестве; днём и на низком качестве вокруг света ничего не светится, а сильный красный без этого уходит в лососёвый цвет, поэтому лампы там только окрашены.',
        en: 'The lamps of cars glow only on the "Downtown at Night" map on medium and high quality; by day and on low quality no glow forms around a light, and a strong red without it turns salmon, so the lamps there are only coloured.',
      },
      {
        ru: 'Салон упрощён: коробки и один слой за стеклом, сиденья, приборная панель и руль узнаются, мелких деталей нет; число рядов и сидений по моделям приблизительное. У автобуса и фургона окна дверей тёмные и непрозрачные, салона за ними нет; у побитых машин салона нет (окна выбиты или закопчены).',
        en: 'The cabins are simple: boxes and a single layer behind the glass, the seats, the dashboard and the wheel can be told but have no small parts; the rows and seats of each model are approximate. On the bus and the van the windows of the doors are dark and opaque with no cabin behind them; a burnt car has no cabin (its windows are knocked out or sooty).',
      },
      {
        ru: 'Коробка машины по-прежнему высотой 0,9 м: от неё зависят перепрыгивание, укрытия и сетка путей. Выше неё у машины для пуль ничего нет, крыша и стёкла пустые.',
        en: 'The box of a car is still 0.9 m high: jumping, the cover points and the grid of the bots\' paths depend on it. Above it there is nothing for a bullet, so the roof and the windows are empty.',
      },
      {
        ru: 'Машины, как и всё остальное, порождены кодом, не отсканированы. Уровень Unreal Engine 5 (Nanite, Lumen) в WebGL недостижим; игра идёт настолько близко, насколько позволяет WebGL.',
        en: 'The cars, like the rest, are generated by code and not scanned. Unreal Engine 5 quality (Nanite, Lumen) is out of reach in WebGL; the game goes as far as WebGL allows.',
      },
      {
        ru: 'Погода прячется под всем статическим, что шире примерно полуметра (крыши, навесы, помосты, кроны); тоньше — нет, а край укрытия мягкий на ширину около 0,2 м.',
        en: 'The weather hides under whatever static is wider than about half a metre (roofs, awnings, platforms, tree crowns); anything thinner gives no shelter, and the edge of a shelter is soft over about 0.2 m.',
      },
      {
        ru: 'Карта почти каждой волны другая, поэтому за экраном загрузки карта пересобирается почти перед каждой волной: первая смена на старый город или ночь занимала 1.2–2.5 с (замер до этой волны, после неё время сборки не измерялось). Ночная карта темновата.',
        en: 'Almost every wave is on a new map, so a map is rebuilt behind the loading screen before almost every wave: the first switch to the old town or the night map took 1.2 to 2.5 s (measured before this wave; the build time was not measured after it). The night map is rather dark.',
      },
      {
        ru: 'Если карта не соберётся из-за ошибки, игра зависнет на экране загрузки.',
        en: 'If a map fails to build because of an error, the game hangs on the loading screen.',
      },
      {
        ru: 'На «Порту» над морем стоит невидимая стена у края набережной: граната, брошенная в море, отскакивает назад.',
        en: 'On "Port" there is an invisible wall over the sea at the edge of the quay: a grenade thrown into the sea bounces back.',
      },
      {
        ru: 'Окно «Что нового» выше экрана: мышью, клавиатурой и пальцем оно листается, геймпадом нет. Смена видеокарты на паузе спрашивает окном браузера, геймпадом не ответить. Видеокарту можно выбрать только под лаунчером; лаунчер без Chrome и Edge, с занятым профилем и настоящий геймпад не проверялись.',
        en: 'The "What\'s new" window is taller than the screen: it scrolls with the mouse, the keyboard and a finger but not with a gamepad. Changing the graphics card on pause asks in a browser dialog that a gamepad cannot answer. The card can be chosen only under the launcher; the launcher without Chrome and Edge, with a busy profile, and a real gamepad were not tried.',
      },
      {
        ru: 'На телефоне инвентарь («I») не открыть: вместо него полоса слотов. Магазин на окнах телефона от 667 × 375 и ниже не помещается целиком: список прокручивается внутри, шапка и «В бой» закреплены. Раскладка касаний гарантирована для окон от 540 × 280; на самых низких окнах полоса слотов при шести и больше оружиях на 5 с перекрывает радар.',
        en: 'The inventory ("I") cannot be opened on a phone: a strip of slots stands in for it. The shop does not fit whole in phone windows of 667 x 375 and lower: the list scrolls inside while the header and "To battle" stay in place. The touch layout is guaranteed for windows from 540 x 280; in the lowest windows the strip of slots covers the radar for 5 s when there are six weapons or more.',
      },
      {
        ru: 'После примерно двенадцати ракет копоть у бочек вытесняется (пул следов на 24 места, ракета тратит до двух). Мотоцикл, стоящий вплотную (ближе 0,4 м) за игроком, тормозит: разогнаться ему негде; пешего бота на полосе объезда ездок ждёт, а не объезжает.',
        en: 'After about twelve rockets the soot on the barrels is pushed out (a pool of 24 marks, a rocket uses up to two). A motorbike that stands close (nearer than 0.4 m) behind the player brakes: it has no room to speed up; a rider waits for a bot on foot in the lane of the swerve instead of going round.',
      },
      {
        ru: 'Сервер разработки и лаунчер отдают файлы странице с чужим именем хоста (DNS-rebinding); проверка есть только у `/launcher/*`, и у неё нет теста.',
        en: 'The development server and the launcher serve files to a page that sends a foreign Host header (DNS rebinding); only `/launcher/*` checks it, and that check has no test.',
      },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-11-28',
    commit: '447faef',
    title: { ru: 'Волна 16: ракетомёт, случайные карты и игра на телефоне', en: 'Wave 16: rocket launcher, random maps and play on a phone' },
    notes: {
      ru: [
        'Карта каждой волны выпадает случайно из десяти, но никогда не та же, что в волне перед ней; так и в первой волне новой игры. Магазин показывает, куда пойдёте дальше, а с волны 6 карту по-прежнему можно выбрать самому. Если погибли, волна начнётся заново на той же карте.',
        'Новое оружие: Ракетомёт RL-9, десятое, клавиша 0, 9000 в магазине. В трубе одна ракета, запас шесть (не больше двенадцати), перезарядка три секунды. Ракета летит почти прямо и взрывается о первое, что заденет: бьёт по площади, прямое попадание добавляет урон, бочки взрываются цепочкой. Вблизи взрыв ранит и вас.',
        'Убили босса, и остальные враги волны падают вместе с ним, новые не выходят. За них начисляются только базовые очки и деньги, без серии и бонуса за голову.',
        'Если в волне остался один враг и вы не нашли его за полторы минуты игры, он отмечается на радаре и на большой карте пульсирующим кольцом, и появляется подсказка.',
        'Снег зимнего посёлка, пыль пустынной деревни и дождь на стройке больше не идут сквозь крыши: ни в домах, ни под навесами и помостами.',
        'Игра на телефоне: держите его горизонтально (в вертикальном положении игра просит повернуть и ставит паузу). Слева внизу плавающий джойстик, вытолкнутый до края он даёт бег; остальной экран это взгляд пальцем. Справа внизу кнопки огня, прыжка, прицела, приседа, перезарядки и гранаты; стрелки у боезапаса меняют оружие, касание боезапаса открывает слоты, касание радара открывает большую карту. Огонь и взгляд работают двумя пальцами сразу.',
        'На телефоне игра начинает с низкого качества и без фотосканов (они весят около 25 МБ). В настройках качество и сканы можно вернуть (сканы после перезагрузки страницы), а `?scans` в адресе включает их сразу. `?touch` и `?notouch` в адресе включают и выключают сенсорное управление, например на компьютере.',
        'Магазин помещается в окно от 1024 × 576 и больше; на маленьких окнах прокручивается только середина, а шапка и кнопка «В бой» остаются на месте. Список «С собой» убран: слот и боезапас показаны на плитке оружия, бесплатное пополнение теперь кнопка внизу. Все меню стоят по центру окна.',
        'Самокат ездока гудит заметно тише: вой мотора и колёса убавлены примерно на 13 и 8 дБ.',
      ],
      en: [
        'The map of every wave is drawn at random from the ten and is never the one of the wave before, in the first wave of a new game too. The shop shows where you go next, and from wave 6 you can still pick the map yourself. If you die, the wave starts again on the same map.',
        'New weapon: the RL-9 Rocket launcher, the tenth, key 0, 9000 in the shop. One rocket in the tube, six in stock (twelve at most), a three-second reload. The rocket flies almost straight and goes off at the first thing it touches: it hurts an area, a direct hit adds damage, barrels blow up in a chain. Close by, the blast hurts you too.',
        'Kill the boss and the rest of the wave falls with him, nobody new comes out. They pay only the base score and money, with no streak and no headshot bonus.',
        'When one enemy is left in a wave and you have not found him in a minute and a half of play, he is marked on the radar and on the big map with a pulsing ring, and a hint appears.',
        'The snow of the winter village, the dust of the desert village and the rain on the construction site no longer fall through roofs: not inside houses, not under awnings or platforms.',
        'Play on a phone: hold it sideways (upright, the game asks you to turn it and pauses). A floating stick at the lower left, pushed to the rim, gives a sprint; the rest of the screen is the look, with a finger. Buttons for fire, jump, aim, crouch, reload and grenade are at the lower right; the arrows by the ammunition change the weapon, a tap on the ammunition opens the slots, a tap on the radar opens the big map. Fire and look work with two fingers at once.',
        'On a phone the game starts on low quality and without the photoscans (they weigh about 25 MB). In Settings the quality and the scans can be brought back (the scans after a page reload), and `?scans` in the address turns them on at once. `?touch` and `?notouch` in the address turn touch controls on and off, on a computer for example.',
        'The shop fits a window of 1024 x 576 and larger; in smaller windows only the middle scrolls, while the header and the "To battle" button stay in place. The "Carried" list is gone: the slot and the ammunition are on the weapon tile, and the free refill is a button at the bottom. All menus sit in the middle of the window.',
        'The scooter of a rider hums much quieter: the motor whine and the wheels are down by about 13 and 8 dB.',
      ],
    },
    changes: {
      added: [
        'Rocket launcher (`rocket`: slot 10, key `0`, price 9000): flight and blast in the pure `src/core/rocket.js` (`aimPoint`, `launchRocket`, `stepRocket`, `rocketBlast`, `rocketSelfDamage`), `ROCKET` in `rules.js`, the rocket pool and the blast in `src/game/rockets.js` (owned by `Grenades`), the weapon fields `rocket`, `reserveCap`, `magFixed` and `autoReloadMs`, the builder in `weapons/guns.js`, its row in `VIEW`, launch, hiss, blast and reload sounds, a rocket kill line in the kill feed.',
        'Key binding `slot10` (`Digit0`) and the controls screen row "1-0" (`slotDigit`, `slotRange` in `src/core/bindings.js`).',
        'Random map of every wave: `randomMap`, `openingMap` and `createMapRng` in `src/core/maps.js`, the stream `g.mapRng`, `g.shop = {wave, refilled, map, drawn}`, `Director.newSeed` (a fresh seed per new game; `startGame({seed})` replays one). ADR 0013.',
        'The boss takes the wave with him: `bossFell` and `bossFallDelays` in `src/core/waves.js`, `BOSS_FALL` in `rules.js`, `Director.bossFell` and its sweep, `Enemy.fallWithBoss`; kills with source `boss` pay the base score only.',
        'The last enemy of a wave: `src/core/lastenemy.js`, `LAST_ENEMY_REVEAL_SECS` (90), the `lastEnemy` event, a pulsing mark on the radar and the big map (`drawLastEnemyMark`) and a hint line.',
        'Roof map for the weather: `gr.buildShelter` and `gr.clearShelter` (`src/render/pipeline.js`), `weather.setShelter` and the particle shader that reads it (`src/world/weather.js`), built once per map with weather in `switchMap`. ADR 0015.',
        'Touch play: the pure `src/core/touch.js` (mode, quality and scans defaults, stick, look, layout, hit test, fingers), the Pointer Events layer `src/player/touch.js`, the touch buttons and stick in the HUD (`#t-layer`), the portrait overlay, `TOUCH` in `rules.js`, `body.touch` and `--t-*` in `styles.css`, the touch scheme on the Controls screen, the settings `touchMode`, `touchSens`, `qualityChosen` and `scansChosen`, the addresses `?touch`, `?notouch` and `?scans`. ADR 0014.',
        'Tests for the rocket, touch, last-enemy, boss-fall and screens rules; ADRs 0013 to 0015.',
      ],
      changed: [
        'Wave 1 and every later wave draw their map at random instead of the fixed order, `defaultMapFor` is gone, the shop offers the drawn map and a pick from wave 6 still wins. ADR 0012 is partly replaced by ADR 0013.',
        'Shop and screens: the shop fits the window (a compact mode with a scrolling middle part on small windows), one grid of weapon and gear tiles with the slot and the ammunition on the tile, the free refill in the footer, map cards name the map only, all screens centred, safe-area insets in the HUD (`src/ui/shop.js`, `styles.css`).',
        'Scooter voice: whine 0.16 -> 0.07 (700 Hz instead of 950), wheels 0.12 -> 0.09, voice `level: 0.5` (`ENGINE_SOUND` in `src/audio/sfx.js`).',
        'A touch device starts on the low quality, with the pixel ratio capped at 1.5 and without photoscans until the player chooses otherwise (`qualityFor`, `scansFor`, `gr.setPixelCap`); that default is not written into the saved settings.',
        '`upgradedSpec` leaves the magazine and the stock of a row with `magFixed` alone and `reserveMax` takes `reserveCap`.',
        '`index.html`: the viewport blocks zoom and covers the notch (`viewport-fit=cover`), web-app meta tags and a theme colour.',
      ],
      fixed: [
        'Rain, snow and dust no longer fall inside buildings, under awnings and on platforms (winter, desert and construction maps).',
        'The shop was taller than a 720 px window and scrolled as a whole; it now fits.',
        'Menus and screens are centred in the window.',
      ],
      removed: [
        'The "Carried" list in the shop (the slot and the ammunition moved onto the weapon tile) and `defaultMapFor` (a wave no longer has a map of its own).',
      ],
    },
    known: [
      {
        ru: 'Игра на телефоне проверена только эмуляцией (синтетические касания в окне браузера): настоящий телефон, Safari и iPhone не пробовались, кадр на телефоне не измерен. Полный экран и ландшафт игра просит по первому касанию, браузер вправе отказать.',
        en: 'Play on a phone was checked only by emulation (synthetic touches in a browser window): a real phone, Safari and an iPhone were not tried, and the frame time on a phone was not measured. The game asks for full screen and landscape on the first tap and the browser may refuse.',
      },
      {
        ru: 'На телефоне фотосканы выключены по умолчанию (включаются в настройках после перезагрузки страницы или `?scans`), качество низкое, пока вы не выберете своё.',
        en: 'On a phone the photoscans are off by default (switched on in Settings after a page reload, or with `?scans`) and the quality is low until you pick your own.',
      },
      {
        ru: 'Инвентарь («I») на телефоне не открыть: список оружия заменяет полоса слотов по касанию боезапаса.',
        en: 'The inventory ("I") cannot be opened on a phone: the slot strip behind a tap on the ammunition stands in for the weapon list.',
      },
      {
        ru: 'Звук на слух не проверен: ни ракетомёт (выстрел, шипение, взрыв, перезарядка), ни уменьшенный самокат.',
        en: 'The sound was not checked by ear: neither the rocket launcher (launch, hiss, blast, reload) nor the quieter scooter.',
      },
      {
        ru: 'Погода прячется под всем статическим, что шире примерно полуметра (крыши, навесы, помосты, кроны); тоньше — нет, а край укрытия мягкий на ширину около 0,2 м.',
        en: 'The weather hides under whatever static is wider than about half a metre (roofs, awnings, platforms, tree crowns); anything thinner gives no shelter, and the edge of a shelter is soft over about 0.2 m.',
      },
      {
        ru: 'Карта почти каждой волны другая, поэтому за экраном загрузки карта пересобирается почти перед каждой волной: первая смена на старый город или ночь занимает 1.2–2.5 с, остальные быстрее.',
        en: 'Almost every wave is on a new map, so a map is rebuilt behind the loading screen before almost every wave: the first switch to the old town or the night map takes 1.2 to 2.5 s, later ones less.',
      },
      {
        ru: 'Если карта не соберётся из-за ошибки, игра зависнет на экране загрузки.',
        en: 'If a map fails to build because of an error, the game hangs on the loading screen.',
      },
      {
        ru: 'Ночная карта темновата; окна машин непрозрачные, салон виден только у открытых и сгоревших; у некоторых моделей кузов выступает за коллайдер на 0.2–0.25 м, и там пули и игрок проходят насквозь.',
        en: 'The night map is rather dark; car windows are opaque and the inside shows only on open and burnt cars; some models stick out of their collision box by 0.2 to 0.25 m, and bullets and the player pass through there.',
      },
      {
        ru: 'На «Порту» над морем стоит невидимая стена у края набережной: граната, брошенная в море, отскакивает назад.',
        en: 'On "Port" there is an invisible wall over the sea at the edge of the quay: a grenade thrown into the sea bounces back.',
      },
      {
        ru: 'Окно «Что нового» выше экрана: мышью, клавиатурой и пальцем оно листается, геймпадом нет. Смена видеокарты на паузе спрашивает окном браузера, геймпадом не ответить.',
        en: 'The "What\'s new" window is taller than the screen: it scrolls with the mouse, the keyboard and a finger but not with a gamepad. Changing the graphics card on pause asks in a browser dialog that a gamepad cannot answer.',
      },
      {
        ru: 'Лаунчер без Chrome и Edge, с занятым профилем и настоящий геймпад не проверялись.',
        en: 'The launcher without Chrome and Edge, with a busy profile, and a real gamepad were not tried.',
      },
      {
        ru: 'Сервер разработки и лаунчер отдают файлы странице с чужим именем хоста (DNS-rebinding); проверка есть только у `/launcher/*`, и у неё нет теста.',
        en: 'The development server and the launcher serve files to a page that sends a foreign Host header (DNS rebinding); only `/launcher/*` checks it, and that check has no test.',
      },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-11-20',
    commit: 'ad82339',
    title: { ru: 'Волна 15: десять карт и новые машины', en: 'Wave 15: ten maps and new vehicles' },
    notes: {
      ru: [
        'Десять карт: у каждой волны своя. «Квартал», порт, промзона, старый город, сортировочная станция, аэродром, зимний посёлок, ночной центр, пустынная деревня и стройка. Названия видны в баннере волны.',
        'Начиная с волны 6 следующую карту выбираете вы: в магазине между волнами появились карточки с видом сверху. В бесконечном режиме выбор открыт всегда.',
        'У карт свой свет и погода: снег в зимнем посёлке, пыль в пустыне, дождь на стройке; фонари на ночной карте светят по-настоящему.',
        'Большая карта и радар рисуют вид сверху именно той карты, где вы сейчас.',
        'Машины на улицах и автобус стали заметно подробнее: на дорогах стоят и горят современные электромобили, грузовики и автобусы разных цветов.',
        'Мотоциклы, самокаты и скейты врагов проработаны подробнее.',
        'Тени и вид «Квартала»: у игрока есть своя тень, мешки с песком выглядят как мешки, у фасадов появились откосы окон, пояса и парапеты, дымка против солнца стала слабее.',
        'Если запустить игру через лаунчер (`npm run play` или `play-windows.cmd`), видеокарту можно выбрать прямо в настройках. В обычной вкладке браузер выбирает её сам, игра только показывает, на какой она идёт.',
        'Окно «Что нового» в главном меню и номер версии.',
      ],
      en: [
        'Ten maps, one per wave: City Block, Port, Industrial Zone, Old Town, Railyard, Airfield, Winter Village, Downtown at Night, Desert Village and Construction Site. The name shows in the wave banner.',
        'From wave 6 you pick the next map yourself: the shop between waves shows cards with a view from above. In endless mode the choice is always open.',
        'Each map has its own light and weather: snow in the winter village, dust in the desert, rain on the construction site; the street lamps of the night map really light the ground.',
        'The big map and the radar draw the view from above of the map you are on.',
        'Cars and buses on the streets are much more detailed: modern electric cars, trucks and buses in several colours stand and burn on the roads.',
        'The scooters, skateboards and motorbikes of the riders are more detailed too.',
        'Block look: the player has a shadow, sandbags look like sandbags, facades gained window reveals, floor bands and parapets, and the haze against the sun is thinner.',
        'When the game is started with the launcher (`npm run play` or `play-windows.cmd`), the graphics card can be chosen in Settings. In an ordinary tab the browser chooses it; the game only shows which card it draws on.',
        'A "What\'s new" window in the main menu, and the version number.',
      ],
    },
    changes: {
      added: [
        'Ten maps in wave order (`src/core/maps.js`): the block built by `World.build()` and nine generated ones (`src/core/mapgen.js`, one seed per map, 37 piece types with collision shapes, buildings with doors and openings, riders\' loops, spawns, pickups, crates, barrels).',
        'Map choice in the shop from wave 6 (`MAP_CHOICE_FROM_WAVE`), always in endless mode; the choice and the map of the checkpoint survive death and revival.',
        'Map switching behind a loading screen (`src/game/maps.js`: `switchMap`, `ensureMap`, `snapMap`); `World.dispose()` and a rebuild of clutter, weather and lamp lights per map.',
        'Atmosphere presets per map (`src/core/atmosphere.js`: sun, sky, fog, exposure, grade, weather, lamp lights), rain, snow and dust particles (`src/world/weather.js`), `gr.applyAtmosphere`, `gr.setLampLights`.',
        'Top-down map picture (`gr.renderTopDown`) for the big map and the radar; map name on the big map and in the wave banner; map cards with schemes in the shop (`src/ui/mapthumb.js`).',
        'Vehicle fleet (`src/core/fleet.js`, `src/world/fleet.js`): thirteen models (cars, sports cars, vans, buses, trucks) with paint, parked and burnt states, placed by size into parking places and map pieces.',
        'Player shadow for the shadow maps only (`src/player/shadow.js`).',
        'Launcher: `npm run play` / `play-windows.cmd` (`tools/play.mjs`, `tools/launch-lib.mjs`, `tools/serve-lib.mjs`), a graphics card list in Settings (`src/ui/gpu.js`), tests in `tests/tools/launch.test.mjs`.',
        '`docs/state-of-the-art.md`: a list of modern techniques and what the game already has.',
        'Versions: `src/core/releases.js`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `npm run notes`, the version and a "What\'s new" window in the main menu.',
      ],
      changed: [
        'Rider vehicles (`src/enemies/vehicles.js`) have almost twice the triangles with the same signatures and sizes.',
        'Block facades: reveals, sills, floor bands and parapets without collision (`World.building`/`wall` through `box`/`_addGeo`); sandbags are cushions with seams, drawn without `world.rng`.',
        '`World.car` and the spare covered car use the new fleet; six new parking places on the block (colliders 1093 -> 1102).',
        'Atmosphere of the block moved to `ATMOSPHERES.block` (same numbers, sun glare haze reduced by `sky.clamp`).',
        '`buildLevel(scene, game, mapId)`, `Riders` read loops from `world.routes`, `routesFor(mapId)`.',
        'Nine new on-demand texture sets (snow, sand, adobe, corrugated, cobble, tiles, timber, grass, gravel); the start pack is unchanged.',
      ],
      fixed: [],
      removed: [
        'The scan of the covered car is no longer placed or loaded (`MODEL_IDS`): the tarpaulins are built by code. The file stays in `assets/`.',
      ],
    },
    known: [
      {
        ru: 'Первая смена на старый город или ночь занимает 1.2–2.5 с за экраном загрузки; повторные смены быстрее.',
        en: 'The first switch to the old town or the night map takes 1.2 to 2.5 s behind the loading screen; later switches are faster.',
      },
      {
        ru: 'Ночная карта темновата; на ней и на старом городе кадр тяжелее остальных (примерно на 5% больше вызовов отрисовки).',
        en: 'The night map is rather dark; it and the old town are the heaviest maps (about 5% more draw calls).',
      },
      {
        ru: 'Окна машин непрозрачные, салон виден только у открытых и сгоревших; некоторые модели длиннее своего коллайдера и выступают до четверти метра.',
        en: 'Car windows are opaque and the inside shows only on open and burnt cars; some models are longer than their collision box and stick out up to a quarter of a metre.',
      },
      {
        ru: 'Магазин с десятью картами выше окна высотой 720 px: он прокручивается, схемы карт дорисовываются около секунды.',
        en: 'The shop with ten map cards is taller than a 720 px window, so it scrolls, and the map schemes finish drawing within about a second.',
      },
      {
        ru: 'Перезапуск лаунчера на другой видеокарте спрашивает подтверждение окном браузера. Лаунчер без Chrome и Edge и повторный запуск при занятом профиле не проверялись, звук на слух и настоящий геймпад тоже.',
        en: 'Restarting the launcher on another graphics card asks for confirmation in a browser dialog. The launcher without Chrome and Edge, a busy profile, sound by ear and a real gamepad were not tried.',
      },
      {
        ru: 'Дождь, снег и пыль идут и внутри зданий: погода не учитывает крыши.',
        en: 'Rain, snow and dust also fall inside buildings: the weather ignores roofs.',
      },
      {
        ru: 'На «Порту» над морем стоит невидимая стена у края набережной: граната, брошенная в море, отскакивает назад.',
        en: 'On "Port" there is an invisible wall over the sea at the edge of the quay: a grenade thrown into the sea bounces back.',
      },
      {
        ru: 'Окно «Что нового» выше экрана: мышью и клавиатурой оно листается, геймпадом нет.',
        en: 'The "What\'s new" window is taller than the screen: it scrolls with the mouse and keyboard but not with a gamepad.',
      },
    ],
  },
  {
    version: '1.4.1',
    date: '2026-11-20',
    commit: 'e3e6751',
    title: { ru: 'Исправления после волны 14', en: 'Fixes after wave 14' },
    notes: {
      ru: [
        'Ездоки поворачивают корпус к вам и стреляют, когда ствол смотрит на вас, а не вбок.',
        'Ездоки объезжают обломки и брошенный транспорт, а не слезают цепочкой.',
        'Мотоциклы держат больше в поворотах. Раньше мотоцикл, трогающийся рядом с вами, останавливался позади, теперь толкает вас долей урона.',
        'Баннер волны стоит между радаром и лентой убийств и не закрывает большую карту.',
        'Геймпад в магазине ходит по столбцу оружия; LT и RT снимают зафиксированный бег.',
        'Названия стволов: «Боевая винтовка HR-12» и «Автомат AR-7» больше не путаются.',
      ],
      en: [
        'Riders turn their body towards you and fire when the barrel points at you, not sideways.',
        'Riders steer round wrecks and abandoned vehicles instead of dismounting one after another.',
        'Motorbikes hold the road better in turns. A bike moving off close to you used to stop behind you; now it pushes you and deals a share of the ramming damage.',
        'The wave banner sits between the radar and the kill feed and no longer covers the big map.',
        'On a gamepad the shop is walked down the weapon column; LT and RT release a locked sprint.',
        'Weapon names: the HR-12 Battle Rifle and the AR-7 Assault Rifle are no longer confused.',
      ],
    },
    changes: {
      added: [],
      changed: [
        'Rider body turns to the player (`aimTwist` in `rideAim`, `RIDE.twistRate`); a shot waits until the barrel is on the line (`RIDE.twistSlack`).',
        'The muzzle of every bot is read from the weapon bone (`muzzleOf`), also when crouched.',
        'Wave banner layout, gamepad focus order in the shop, README: nine weapons, slots 1 to 9, riders.',
      ],
      fixed: [
        'Riders stopped and dismounted behind wrecks; they now swerve round them where there is room (`RIDE.swerve*`, rays in `riders.js`).',
        'Motorbikes took turns faster than their grip allowed (`VEHICLES.moto.grip`, `heavyMoto`, own `maxLean`); a bike from a standstill hits with `RIDE.bumpSpeed`.',
        'The banner overlapped the radar on windows narrower than about 1250 px and sat over the open big map.',
        'LT and RT did not release a locked sprint; right mouse button and LT now stop a sprint with any weapon.',
        'Two weapons were both called "Rifle" in English; wrong curvature sign in a comment in `core/routes.js`.',
      ],
      removed: [],
    },
    // .autopilot/PROGRESS.md at e3e6751, "Известные баги"
    known: [
      {
        ru: 'Мотоцикл, стоящий вплотную за вами (ближе ~0.4 м), по-прежнему тормозит: разогнаться для толчка ему негде.',
        en: 'A motorbike standing right behind you (closer than about 0.4 m) still brakes: it has no room to pick up speed for a push.',
      },
      {
        ru: 'Объезжая, ездок смотрит лучами только на стены и предметы: пешего бота на полосе он ждёт, а не объезжает. Где места нет с обеих сторон, ездок, как раньше, спешивается через 3 с.',
        en: 'When swerving, a rider casts its rays only at walls and objects: it waits behind a bot on foot in its lane instead of going round. Where there is no room on either side it dismounts after 3 s, as before.',
      },
      {
        ru: 'Хрупко, но работает: метки ездоков на большой карте рисует HUD копией её разметки; граната командира не ранит ботов через подмену таймеров `props`; тесты подшагов и перезарядки ездока проверяют меньше, чем названо.',
        en: 'Fragile but working: the HUD draws the riders\' marks on the big map with a copy of its layout; the commander\'s grenade spares the bots by swapping the timers of `props`; the tests of the rider\'s sub-steps and reload check less than their names say.',
      },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-11-15',
    commit: 'dc62181',
    title: { ru: 'Волна 14: ездоки и боссы', en: 'Wave 14: riders and bosses' },
    notes: {
      ru: [
        'Враги ездят по улицам на самокатах, скейтах и мотоциклах (с волны 3): едут по петлям улиц и слезают, когда их сбивают.',
        'Боссы на волнах 5 и 10 со своей полоской здоровья; ездоки и боссы входят в число ботов волны.',
        'Новые звуки и вид транспорта, обломки сбитых машин.',
        'Мотоцикл может сбить вас, если разгонится: следите за дорогой.',
        'Клавиша гранаты видна на экране.',
        'Игра всегда просит быструю видеокарту и показывает в настройках, на какой работает; на встроенной графике подсказывает, как это исправить.',
      ],
      en: [
        'Enemies ride the streets on scooters, skateboards and motorbikes (from wave 3), follow loops of the streets and dismount when shot off.',
        'Bosses on waves 5 and 10 with their own health bar; riders and bosses count towards the number of bots of the wave.',
        'New sounds and looks for the vehicles, and wrecks of shot vehicles.',
        'A motorbike can run you down when it has speed, so watch the road.',
        'The grenade key is shown on screen.',
        'The game always asks for the fast graphics card and shows in Settings which one it draws on; on integrated graphics it says how to fix that.',
      ],
    },
    changes: {
      added: [
        'Rules, loops and riding in the core (`src/core/ride.js`, `routes.js`, `RIDE`, `RIDER_RULES`, `BOSS` in `rules.js`), riders and bosses in a fight (`src/enemies/riders.js`), vehicle models and sounds (`vehicles.js`).',
        'Graphics card info (`src/core/gpu.js`) and a hint for integrated graphics; `powerPreference: high-performance` is requested.',
        'The grenade key on the HUD.',
      ],
      changed: [
        'Rider and boss share the wave count of bots (`3 + 2(N-1)`): riders instead of rank and file, a boss instead of a heavy.',
        'The boss and his guard open the wave: they come first in its queue.',
        'Skateboards from wave 4; bike ram on contact; riders lean into turns; numbers moved to `rules.js`.',
      ],
      fixed: [
        'README did not list the grenade, inventory and big map keys (G, I, M) that came with 1.3.0.',
      ],
      removed: [],
    },
    // .autopilot/PROGRESS.md at dc62181, "Известные баги"
    known: [
      {
        ru: 'Ездок иногда стреляет вбок из ружья, смотрящего вдоль улицы: корпус не поворачивается к игроку.',
        en: 'A rider sometimes fires sideways with a gun pointing along the street: its body does not turn to the player.',
      },
      {
        ru: 'Брошенный целый транспорт стоит в полосе 20 с: ездоки той же петли упираются в него и тоже спешиваются.',
        en: 'An abandoned vehicle stands in the lane for 20 s: riders of the same loop run into it and dismount too.',
      },
      {
        ru: 'Мотоцикл, идущий на игрока, проходит крутой поворот на скорости наезда быстрее предела сцепления; мотоцикл, тронувшийся почти с места ближе ~2.5 м за игроком, всё ещё останавливается.',
        en: 'A motorbike charging the player takes a sharp turn at ramming speed faster than its grip allows; a bike moving off from almost a standstill within about 2.5 m behind the player still stops.',
      },
      {
        ru: 'Баннер волны 2.5 с висит поверх открытой большой карты; на окнах уже ~1250 px длинный баннер касается радара.',
        en: 'The wave banner stays over the open big map for 2.5 s; in windows narrower than about 1250 px a long banner touches the radar.',
      },
      {
        ru: 'Геймпад в магазине ходит вниз зигзагом; с зафиксированным бегом LT не прерывает бег (кроме минигана).',
        en: 'On a gamepad the shop is walked down in a zigzag; with a locked sprint LT does not stop the sprint (except with the minigun).',
      },
      {
        ru: 'Два ствола называются «Автомат» (AR-7, HR-12), по-английски оба «Rifle»; строка README «1 2 3 — pistol, rifle, shotgun» устарела (стволов девять).',
        en: 'Two weapons are called "Автомат" in Russian (AR-7, HR-12) and both "Rifle" in English; the README line "1 2 3 — pistol, rifle, shotgun" is out of date (there are nine weapons).',
      },
      {
        ru: 'Дуло бота задано формулой: у присевшего бота трассер выходит до 0.28 м выше ствола.',
        en: 'The muzzle of a bot is a formula: the tracer of a crouching bot starts up to 0.28 m above the barrel.',
      },
      {
        ru: 'Хрупко, но работает: метки ездоков на большой карте рисует HUD копией её разметки; граната командира не ранит ботов через подмену таймеров `props`; тесты подшагов и перезарядки ездока проверяют меньше, чем названо; комментарий о знаке кривизны в `src/core/routes.js` наоборот.',
        en: 'Fragile but working: the HUD draws the riders\' marks on the big map with a copy of its layout; the commander\'s grenade spares the bots by swapping the timers of `props`; the tests of the rider\'s sub-steps and reload check less than their names say; the comment on the sign of the curvature in `src/core/routes.js` is the wrong way round.',
      },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-11-15',
    commit: 'a41ba9c',
    title: { ru: 'Волны 11–13: управление, экономика, оружие', en: 'Waves 11 to 13: controls, economy, weapons' },
    notes: {
      ru: [
        'Запас бега: бежать можно 3 секунды, потом бег восстанавливается; полоска над здоровьем.',
        'Радар крупнее, большая карта на клавишу M, настройка «враги на карте».',
        'Все клавиши можно переназначить; игра работает с геймпадом, включая меню и магазин.',
        'Деньги за убийства и за волны, магазин между волнами без таймера: оружие, улучшения, броня, гранаты и пополнение патронов.',
        'Возрождение на волне смерти.',
        'Шесть новых стволов: пистолет-пулемёт, боевая винтовка, снайперская винтовка, пулемёт, миниган и огнемёт.',
        'Ручные гранаты.',
      ],
      en: [
        'Sprint stamina: you can run for 3 seconds, then it recovers; a bar above the health.',
        'A larger radar, a big map on the M key and an "enemies on the map" setting.',
        'Every key can be rebound; the game works with a gamepad, menus and the shop included.',
        'Money for kills and waves, and a shop between waves without a timer: weapons, upgrades, armour, grenades and ammo refills.',
        'Revival on the wave you died on.',
        'Six new weapons: an SMG, a battle rifle, a sniper rifle, a machine gun, a minigun and a flamethrower.',
        'Hand grenades.',
      ],
    },
    changes: {
      added: [
        'Wave 11: sprint stamina, radar of 300 px, enemies-on-map setting, big map, key rebinding screen (`src/core/bindings.js`), gamepad input (`src/core/gamepad.js`, `src/player/gamepad.js`).',
        'Wave 12: money, the shop between waves, upgrades, armour, inventory, enemy health growth, revival on the wave of death (`src/core/shop.js`, `src/ui/shop.js`).',
        'Wave 13: SMG U-4, battle rifle HR-12, sniper rifle LR-4 with a scope, machine gun LM-6, minigun RG-6 with spin-up, flamethrower FL-2 with burning; grenades with bounces.',
        'Actions instead of keys, owned weapons and `specOf`, grenade count, HUD weapon slots (the shared ground of the three waves).',
      ],
      changed: [
        'Review fixes of waves 11 to 13: key waits, refused pointer locks, slot order, odd pads, menu focus, double purchases, death count, fire rate, kills after death.',
        'Revival and the shop clear grenades and burning; a checkpoint does not keep barrel spin.',
      ],
      fixed: [],
      removed: [],
    },
    // .autopilot/PROGRESS.md at a41ba9c: "Не сделано" and the waves 11 to 13 "Не сделано или шероховато"
    known: [
      {
        ru: 'Не проверены: настоящий геймпад, настоящий захват мыши, звук на слух, открытие `dist/game.html` двойным щелчком (`file://`).',
        en: 'Not tried: a real gamepad, a real mouse capture, sound by ear, opening `dist/game.html` with a double click (`file://`).',
      },
      {
        ru: 'Баннер волны 2.5 с рисуется поверх открытой большой карты; при ширине окна меньше ~1250 px длинный баннер касается радара.',
        en: 'The wave banner is drawn over the open big map for 2.5 s; in windows narrower than about 1250 px a long banner touches the radar.',
      },
      {
        ru: 'Геймпад в магазине ходит вниз зигзагом между двумя колонками.',
        en: 'On a gamepad the shop is walked down in a zigzag between its two columns.',
      },
      {
        ru: 'С зафиксированным бегом на геймпаде LT не прерывает бег для обычного оружия (для минигана прерывает).',
        en: 'With a locked sprint on a gamepad LT does not stop the sprint with ordinary weapons (it does with the minigun).',
      },
      {
        ru: 'Два ствола называются «Автомат» (AR-7 и HR-12), по-английски оба «Rifle».',
        en: 'Two weapons are called "Автомат" in Russian (AR-7 and HR-12), and both "Rifle" in English.',
      },
      {
        ru: 'Снайперская винтовка убивает с одного попадания в тело только на первых волнах: здоровье врагов растёт.',
        en: 'The sniper rifle kills with one body hit only in the first waves: the health of the enemies grows.',
      },
      {
        ru: 'Игра может рисовать на встроенной видеокарте, хотя в системе есть дискретная (Intel Iris Xe при RTX 4070, замер 14 ноября): переключает её настройка Windows «Графика» для браузера, это делает игрок.',
        en: 'The game may draw on the integrated graphics although the system has a discrete card (Intel Iris Xe next to an RTX 4070, measured on 14 November): the Windows "Graphics" setting for the browser switches it, and the player has to make it.',
      },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-11-14',
    commit: 'b07b1ea',
    title: { ru: 'Волны 9–10: оружие в руках и фотосканы', en: 'Waves 9 and 10: weapons in hand and photoscans' },
    notes: {
      ru: [
        'Фотосканы Poly Haven (CC0): восемь поверхностей и пять предметов, подогнанных к уровню; стены, дорога и ящики ближе к фотографии. Выключаются в настройках или `?noscans`.',
        'Оружие в руках вылеплено заново: пистолет с подвижным затвором, автомат с прицелом, дробовик; перчатки с пальцами и рукава.',
        'Свет на оружии следует за миром, а не за камерой.',
        'Ящики, бочки и подборы быстрее: меньше нагрузка на видеокарту при тех же предметах.',
        'Воронки на дороге стали пятнами копоти, разметка и бумага притушены.',
      ],
      en: [
        'Poly Haven photoscans (CC0): eight surfaces and five props fitted to the level; walls, road and crates are closer to a photograph. They switch off in Settings or with `?noscans`.',
        'The weapons in hand are sculpted again: a pistol with a moving slide, a rifle with a sight, a shotgun; gloves with fingers and sleeves.',
        'The light on the weapon follows the world, not the camera.',
        'Crates, barrels and pickups are cheaper to draw with the same objects on screen.',
        'Craters on the road are soot stains, road markings and paper are toned down.',
      ],
    },
    changes: {
      added: [
        'Poly Haven textures and models (13.9 MB and 10.7 MB, CC0) in `assets/`, fetched by `tools/fetch-*.mjs`, fitted by `SCAN_FIT`, `MODEL_SIZES`, `MODEL_BUDGET`; a retry loader that skips finished sets; the scans switch and `?noscans`.',
        'Builds `build:scans` and `build:web` (the page plus `assets/`, what GitHub Pages publishes).',
        'Weapons from side outlines and turned profiles (`src/weapons/sculpt.js`, `guns.js`), jointed hands (`hands.js`), colour, metalness and glow painted per vertex.',
        'Pools of instances for crates, barrels and pickups (`src/world/pool.js`) with simple shadow shapes.',
      ],
      changed: [
        'Crates, barrels and pickups: 627 -> 380 draw calls from the start view with scans, 0.85 -> 0.59 million triangles.',
        'Weapon light follows the world; craters, markings, light shafts and the sandbag scan decision (rejected, removed).',
        'Barriers and three of eight covered cars come from scans, colliders unchanged.',
      ],
      fixed: [
        'Scans as they came made the picture worse (asphalt ten times too bright, rusty red corrugated iron, a flat crate scan); each is fitted before it is used.',
        'Shell casings without brass, an unlit room lit like the street, a pistol drawn wrongly at a few angles (blind acceptance review).',
      ],
      removed: [],
    },
    // .autopilot/PROGRESS.md at b07b1ea: "Не сделано" of waves 9 and 10 and of the project
    known: [
      {
        ru: 'Полное время кадра со сканами не измерено (панель браузера скрыта); памяти видеокарты сканам нужно примерно втрое больше: около 40 текстур 1024 × 1024 вместо порождённых.',
        en: 'The full frame time with scans was not measured (the browser pane was hidden); the scans need about three times more video memory: some 40 textures of 1024 × 1024 instead of generated ones.',
      },
      {
        ru: 'Здания, оружие и солдаты по-прежнему собраны из простых форм: картинка ближе к фотографии на стенах, дороге и предметах, но это не уровень Unreal Engine 5.',
        en: 'Buildings, weapons and soldiers are still made of simple shapes: walls, road and props are closer to a photograph, but this is not Unreal Engine 5.',
      },
      {
        ru: 'Из отчёта слепой приёмки не тронуто: город из коробок с сеткой окон, плоские одноцветные блоки (контейнеры, вывески), мешки с песком как кирпичи, молочная дымка против солнца, чёрные проёмы окон без рам и стёкол, обломки без контактных теней, тёмный плоский свет внутри зданий, нет тени игрока и оружия.',
        en: 'Left from the blind acceptance report: a city of boxes with a grid of windows, flat one-colour blocks (containers, signs), sandbags that look like bricks, a milky haze against the sun, black window openings without frames or glass, rubble without contact shadows, dark flat light inside the buildings, no shadow of the player or the weapon.',
      },
      {
        ru: 'Оружие по-прежнему порождается кодом, не вылеплено и не отсканировано; правая рука и спусковой крючок в обычном положении скрыты корпусом оружия.',
        en: 'The weapons are still generated by code, not sculpted or scanned; in the usual position the right hand and the trigger are hidden by the body of the weapon.',
      },
      {
        ru: 'Не проверены: двойной щелчок по собранным файлам (`file://`, в том числе `dist/game-scans.html`), настоящий захват мыши и звук на слух.',
        en: 'Not tried: opening the built files with a double click (`file://`, `dist/game-scans.html` included), a real mouse capture and sound by ear.',
      },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-11-13',
    commit: '72c182e',
    title: { ru: 'Меньше вызовов отрисовки, новый солдат, проломы', en: 'Fewer draw calls, a new soldier, breaches' },
    notes: {
      ru: [
        'Игра заметно быстрее: вызовов отрисовки стало вдвое меньше (на пустой сцене 2025 -> 725).',
        'Новый солдат: одна фигура со скелетом, шлем, очки, разгрузка, рюкзак и камуфляж.',
        'Боты проходят в проломы стен: на проломе лежит низкая россыпь вместо кучи обломков.',
        'Картинка лучше без скачиваний: неповторяющиеся поверхности, потёки на стенах, небо и свечение подобраны заново, лучи солнца, горизонт из башен.',
      ],
      en: [
        'The game is noticeably faster: draw calls are down by more than half (an empty scene 2025 -> 725).',
        'A new soldier: one figure with a skeleton, a helmet, glasses, a vest, a pack and camouflage.',
        'Bots walk through wall breaches: a low scatter lies in the gap instead of a heap of rubble.',
        'A better picture without downloads: surfaces that do not repeat, streaks on walls, a recalibrated sky and glow, sun shafts and a skyline of towers.',
      ],
    },
    changes: {
      added: [
        'Skinned soldier of 12 bones in one mesh (`src/enemies/soldier.js`), prewarmed at load.',
        'Sun shafts on medium and high presets; skyline towers with setbacks and antennas.',
      ],
      changed: [
        'Static shadows: one merged mesh per side instead of every piece of every material; one merged shape for the ambient occlusion pass.',
        'Breaches are walkable for bots (all 37 openings pass in both directions); surface tint varies in world coordinates; sky and glow calibrated by measurement.',
        'Light pillar of pickups is thin and fades near.',
      ],
      fixed: [
        'A body touching two nested low steps was thrown sideways, sometimes to the far end of a long box.',
        'Crate and barrel geometry freed on restart.',
      ],
      removed: [],
    },
    // .autopilot/PROGRESS.md at 72c182e: "Не сделано" of waves 7 and 8 and of the project
    known: [
      {
        ru: 'Фотосканов нет: их загрузка ждёт согласия владельца, скрипты готовы.',
        en: 'No photoscans yet: downloading them waits for the owner\'s consent; the scripts are ready.',
      },
      {
        ru: 'Полное время кадра после правок не измерено: панель браузера была скрыта, замеры шумные.',
        en: 'The full frame time after the changes was not measured: the browser pane was hidden and the numbers were noisy.',
      },
      {
        ru: 'Ящики, бочки и подборы по-прежнему отдельные сетки (55 штук, по вызову отрисовки на проход и каскад).',
        en: 'Crates, barrels and pickups are still separate meshes (55 of them, one draw call each per pass and cascade).',
      },
      {
        ru: 'Оружие в руках игрока состоит из 68 сеток.',
        en: 'The weapon in the player\'s hands is made of 68 meshes.',
      },
      {
        ru: 'Дуло в расчёте выстрела бота задано формулой, а не костью: у присевшего бота трассер начинается до 0.28 м выше видимого ствола.',
        en: 'The muzzle in a bot\'s shot is a formula, not a bone: the tracer of a crouching bot starts up to 0.28 m above the visible barrel.',
      },
      {
        ru: 'Звук на слух и открытие `dist/game.html` двойным щелчком (`file://`) не проверены.',
        en: 'Sound by ear and opening `dist/game.html` with a double click (`file://`) were not tried.',
      },
    ],
  },
  {
    version: '1.0.1',
    date: '2026-11-13',
    commit: 'c4eed2f',
    title: { ru: 'Ссылка на игру в README', en: 'The play link in the README' },
    notes: {
      ru: [
        'В README появилась ссылка, по которой игру можно открыть в браузере.',
        'Сама игра не менялась.',
      ],
      en: [
        'The README now carries the link that opens the game in a browser.',
        'The game itself did not change.',
      ],
    },
    changes: {
      added: ['The live play link in the README.'],
      changed: [],
      fixed: [],
      removed: [],
    },
    known: NOT_DONE_AT_FIRST,
  },
  {
    version: '1.0.0',
    date: '2026-11-13',
    commit: '9b3cac5',
    title: { ru: 'Первая выкладка: «Операция «Пепел»»', en: 'First release: OPERATION ASH' },
    notes: {
      ru: [
        'Шутер от первого лица в разрушенном городском квартале 90 × 90 м: десять домов с мебелью внутри, улицы, баррикады, контейнеры и снайперская точка на крыше контейнера.',
        'Три оружия: пистолет, автомат и дробовик. Десять волн ботов, затем бесконечный режим.',
        'Боты прячутся за укрытиями, выглядывают и предупреждают о очереди лазером и звуком; три уровня сложности.',
        'Здоровье восстанавливается через пять тихих секунд; ящики ломаются, бочки взрываются, аптечки и патроны появляются снова.',
        'Три пресета качества с автоснижением, настройки, русский и английский языки, звук.',
        'Игра открывается одним файлом `dist/game.html` без установки.',
      ],
      en: [
        'A first-person shooter in a ruined 90 by 90 m city block: ten buildings furnished inside, streets, barricades, containers and a sniper perch on a container roof.',
        'Three weapons: a pistol, a rifle and a shotgun. Ten waves of bots, then an endless mode.',
        'Bots take cover, peek out, and warn of a burst with a laser and a sound; three difficulty tiers.',
        'Health regenerates after five quiet seconds; crates break, barrels explode, medkits and ammo boxes come back.',
        'Three quality presets with automatic downgrade, settings, Russian and English, sound.',
        'The game opens as one file, `dist/game.html`, with nothing to install.',
      ],
    },
    changes: {
      added: [
        'The pure core under `src/core` with its tests (`npm test`) under plain Node.',
        'The renderer: PBR, sky with image based lighting, three shadow cascades, GTAO, bloom, SMAA, grade, three quality presets with automatic downgrade.',
        'The block with ten furnished buildings, cover and about 5300 small objects; weapons from one table; bots with cover and a telegraph; ten waves and the endless mode.',
        'HUD, menu, pause (Esc), FPS counter (F3), sound switch, red crosshair and an enemy health bar.',
        'The build `dist/game.html` (0.93 MB, no external references).',
      ],
      changed: [],
      fixed: [],
      removed: [],
    },
    known: NOT_DONE_AT_FIRST,
  },
];

/** Compare 'major.minor.patch' strings: <0, 0, >0. */
export function compareVersions(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d;
  }
  return 0;
}

const SECTION_TITLES = [['added', 'Added'], ['changed', 'Changed'], ['fixed', 'Fixed'], ['removed', 'Removed']];
const stamp = (r) => (r.commit ? 'commit ' + r.commit : 'this release');

/** CHANGELOG.md: one entry per release, newest first, sections Added / Changed / Fixed / Removed. */
export function renderChangelog(releases) {
  const out = [
    '# Changelog',
    '',
    'Every deploy of OPERATION ASH is a version with an entry here, newest first. The minor number is a wave, the patch number is a round of fixes.',
    'This file is generated by `npm run notes` from `src/core/releases.js`; edit the data, not the file.',
    '',
  ];
  for (const r of releases) {
    out.push(`## ${r.version} - ${r.date} (${stamp(r)})`, '');
    for (const [key, name] of SECTION_TITLES) {
      if (!r.changes[key] || !r.changes[key].length) continue;
      out.push(`### ${name}`, '', ...r.changes[key].map((s) => '- ' + s), '');
    }
  }
  return out.join('\n').replace(/\n+$/, '') + '\n';
}

/** RELEASE_NOTES.md: for each release what is new for a player in plain words, and the known issues. */
export function renderReleaseNotes(releases) {
  const out = [
    '# Release notes',
    '',
    'What changed in OPERATION ASH with every release, in plain words, newest first. The developer\'s list is in [CHANGELOG.md](CHANGELOG.md).',
    'This file is generated by `npm run notes` from `src/core/releases.js`; edit the data, not the file.',
    '',
  ];
  for (const r of releases) {
    out.push(`## ${r.version}: ${r.title.en}`, '', `${r.date}, ${stamp(r)}`, '', ...r.notes.en.map((s) => '- ' + s), '');
    if (r.known && r.known.length) out.push('Known issues:', '', ...r.known.map((k) => '- ' + k.en), '');
  }
  return out.join('\n').replace(/\n+$/, '') + '\n';
}
