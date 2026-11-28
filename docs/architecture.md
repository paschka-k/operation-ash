# Архитектура

Снято с кода ветки `wave-16-improvements` (выпуск 1.6.0). Слова «волна», «карта», «квартал», «раскладка», «петля», «карта укрытий», «сенсорный режим» — в `CONTEXT.md`; почему сделано так — в `docs/adr/` (номера ниже). Здесь только границы и поток данных.

## Два слоя

- `src/core/*` (27 файлов) — чистые правила и данные: без three, DOM и window; время `now` (мс) и случайность `rng` приходят параметрами. Всё, что можно проверить без браузера, лежит здесь; тесты — только сюда (`tests/core/*.test.mjs`, `npm test`).
- Всё остальное — слой игры над Three.js: `src/main.js` (класс `Game`), `src/world`, `src/render`, `src/enemies`, `src/player`, `src/weapons`, `src/game`, `src/ui`, `src/audio`. Слой игры читает ядро, ядро о нём не знает.
- Числа баланса — `src/core/rules.js`, строки интерфейса — таблицы `STR.ru` и `STR.en` в `src/config.js` (обе сразу). Слои числа не копируют.
- Проверки слоя игры — только руками в браузере через `window.__game` (см. `AGENTS.md`); тестов у него нет, кроме `tests/tools` для лаунчера и glb.

## Поток кадра

`Game.loop` → `frame(dt)` в `src/main.js`. Состояния `Game.state`: `loading | menu | playing | paused | dead | victory | shop`; параллельно у ядра своя фаза (`g.phase` в `core/waves.js`: menu, wave, intermission, shop, dead, victory, paused).
- Физика игрока шагает фиксированным `STEP` (`player.step`), не более 8 шагов за кадр; остальное — по `dt`.
- Порядок при `playing | dead | victory`: игрок → оружие (`weapons`, `game/shooting.js`) → враги (`enemies/squad.js`) → `Director` → пулы предметов (`world/props.js`) → гранаты и ракеты (`game/grenades.js`, ракетами владеет он) → эффекты и звук → HUD → `gr.render`.
- В `paused` и `shop` симуляция стоит, звук и эффекты тоже; рисуется кадр с `dt = 0`.
- Геймпад (`player/gamepad.js`, таблицы в `core/gamepad.js`) подаёт ввод до всего остального; он не даёт жеста пользователя, поэтому курсор не захватывается. Сенсорный слой (`player/touch.js`, ниже) встаёт в том же месте кадра, курсор ему не нужен.

## Правила волн и режиссёр

- `core/waves.js` — машина состояний: `createGame`, `tickGame(g, now, ...) -> события` (`waveStart`, `spawn`, `waveCleared`, `victory`, `dead`, `lastEnemy`), `enemyKilled`, `bossFell`, `leaveShop`, `reviveAtCheckpoint`, `continueEndless`. Бот в волне N: `3 + 2(N−1)` (`waveCount`); ездоки и босс входят в это число (`waveRoster`, `bossForWave`).
- `game/director.js` (`Director`) держит `core` и переводит события в сцену: появление врагов, баннеры, ездоки, босс, магазин. Одно событие `spawn` = одно ядро врага = ровно один `enemyKilled`.
- Магазин: правила `core/shop.js` (`shopOffers`, `buy*`), экран `ui/shop.js`. Каждый кликабельный элемент — `button.btn`, иначе до него не дойдёт геймпад.
- Возрождение после смерти — на волне смерти: чекпоинт (`saveCheckpoint`) хранит и карту (ADR 0012).
- Босс убит: `Director.onKill` зовёт `bossFell(core)` — очередь пуста, живые боты падают обычным путём смерти лесенкой до 0.6 с (`Enemy.fallWithBoss`, источник `boss`: базовые очки, без серии и хедшота); волна кончается как всегда.
- Последний враг: `core/lastenemy.js` считает 90 с игры, пока в волне один бот и очередь пуста; после этого `Director.lastEnemy()` отдаёт его радару (`hud.drawRadar`) и большой карте (`drawLastEnemyMark`), настройка `radarEnemies` не мешает.

## Враги, ездоки, транспорт

- Ядро врага — запись в `core/combat.js`/`core/ai.js` (цели, зоны попаданий, слух, укрытия `core/cover.js`, сетка `core/nav.js`). `enemies/squad.js` оживляет их: `Enemy` рисуется одной скинованной сеткой из `enemies/soldier.js`.
- Ездоки: езда `core/ride.js`, правила ввода `core/riderlogic.js`, петли `core/routes.js`; в игре `enemies/riders.js` и `enemies/vehicles.js` (по пулу экземпляров на вид транспорта). Босс — `core/boss.js`.
- Транспорт ездока — цель `kind: 'vehicle'` с повёрнутой коробкой; убийство ездока и убийство транспорта считаются раздельно (`payVehicle`).
- Петли читаются только из `game.world.routes`, не кэшируются в конструкторах. Без петель ездок выходит пешим.

## Ракета

Десятое оружие `rocket` (слот 10, клавиша `0`, цена 9000): строка в `WEAPON_SPECS`, числа полёта и взрыва — `ROCKET` в `rules.js`. Полёт и взрыв — чистый `core/rocket.js` (`aimPoint`, `launchRocket`, `stepRocket`, `rocketBlast`, `rocketSelfDamage`): ракета — маленький шар, который проверяется по всему пути за кадр (быстрая не пролетит тонкую стенку), и летит от дула к точке, куда смотрит прицел, а не по линии взгляда. В игре её рисует пул `game/rockets.js`; им владеет `Grenades` (`g.grenades.rockets`) и чистит вместе с гранатами. Стреляет только игрок; игрока взрыв ранит вблизи, как гранату.

## Карты

Десять карт (`core/maps.js`: `MAP_IDS`; порядок — порядок карточек в магазине, на волну он не указывает). Карта каждой волны выпадает случайно и никогда не та же, что у предыдущей: `randomMap(rng, previous)` из отдельного потока `createMapRng(seed)`, волна 1 — `openingMap(seed)`, следующая — когда открывается магазин (`g.shop.drawn`). Выбор игрока (`chooseMap`) открыт с волны 6 и в бесконечном режиме и перекрывает выпавшую (ADR 0012, 0013). Арена всегда 90 × 90 м (ADR 0003).

- `block` («Квартал») — рукописный: `World.build()` в `src/world/level.js`. Порядок его вызовов и расход `world.rng` определяют облик, петли и снимок `tests/core/fixtures/street-colliders.json`; перестраивать нельзя (ADR 0002). Новое на нём — через своё зерно от координат и после всех вызовов `world.rng`.
- Остальные девять — данные: `core/mapgen.js` `generateLayout(id)` (детерминированно, зерно на карту, общий кэшированный объект — не мутировать, ADR 0001) → `src/world/mapbuild.js` `buildGenerated` строит меши.
- Коллайдеры новой карты — ровно `layoutColliders(layout)` (ADR 0004). Здания и куски рисуются по `buildingOpenings`/`partitionOf`/`PIECE_SHAPES`, чтобы совпали с коллайдерами; `World.building()` для них не зовётся (тратит `world.rng`). Свой вид у типа куска — `PIECE_DRAW[type]` в `mapbuild.js`; нет строки — рисуется форма коллайдера.
- Петли карты — `routesFor(id)` в `core/routes.js`; зазор ≥ 0.8 м проверяет `routeClearance`.
- Свет, небо, туман, погода — пресет `ATMOSPHERES[id]` (`core/atmosphere.js`, ADR 0005); применяет `gr.applyAtmosphere(id)` в `render/pipeline.js`, погода — `world/weather.js`, фонари — `gr.setLampLights`.
- Материалы тем — `themeTextureSet` в `render/materials.js` (девять наборов `onDemand`), у видов материала в раскладке `lookMaterial(w, kind)` в `mapbuild.js`.
- Машины — `core/fleet.js` (данные, `pickVehicle` по месту) и `world/fleet.js` (`buildVehicle`, кладёт геометрию в батчи, коллайдеров не ставит; их ставит место). Без марок, логотипов и сканов (ADR 0011).

### Смена карты (ADR 0006)

`Game.leaveShop` → `director.leaveShop()` (пишет `core.map`) → `ensureMap(game, map)` в `src/game/maps.js` → `switchMap`: экран «Загрузка карты», очистка врагов, ездоков, гранат, эффектов, `props.clear()`, `scatter.dispose()`, `world.dispose()`, `buildLevel(scene, game, mapId)`, `createScatter`, `applyAtmosphere`, `setLampLights`, `prepareScene`, `renderer.compile`, `player.reset()`, `snapMap`, `gr.buildShelter(world)`; перед `world.dispose()` — `gr.clearShelter()`. Старая карта освобождается целиком; после 20 смен память не растёт. Тот же путь у `startGame` (карта нового seed: `Director.newSeed` → `openingMap`; пересборка, только если на экране другая) и `revive` (карта чекпоинта). Карта не та же, что у прошлой волны, поэтому смена идёт почти перед каждой волной.
Всё, что порождает мир или транспорт, чистится в `startGame`, `toMenu`, `revive`, магазине, паузе и победе — иначе остаются обломки, голоса двигателей и полоса босса.

### Экранная карта (ADR 0007)

`gr.renderTopDown(half)` снимает сцену сверху один раз на карту → `game.mapView = {mapId, half, image}`. Читают `ui/bigmap.js` и радар `hud.drawRadar`; схемы на карточках магазина — `ui/mapthumb.js` по `mapSchema(id)` (раскладка целиком, ~80 мс на карту, считать один раз).

### Карта укрытий для погоды (ADR 0015)

Только карты с погодой (зимний посёлок, пустынная деревня, стройка). `gr.buildShelter(world)` один раз снимает статику (`World.chunkGroup`) сверху в цель 512 × 512 с высотой верхней поверхности; четыре прохода min/max убирают всё уже трёх клеток (кабели, балки). `weather.setShelter` отдаёт цель шейдеру частиц: он читает один тексель и прячет частицу ниже этой высоты. Цель освобождает `gr.clearShelter()`; на картах без погоды ничего не строится. Укрытие дают только статика и её геометрия (двускатные крыши, кроны, навесы, помосты), а не коллайдеры.

## Мир и рендер

- Статика уровня сливается по материалу и по чанку 30 м в `World._flush`; тот же сброс строит один теневой меш и одну форму для AO. Статика вне `box`/`_addGeo` и т. п. до `_flush` не получает тени и AO.
- Динамика (ящики, бочки, подборы, транспорт ездоков) — пулы `world/pool.js` с простой формой для теней. Оружие в руках — по сетке на подвижную часть (`weapons/sculpt.js`, строители в `weapons/guns.js`, ряды `VIEW` в `weapons/viewmodel.js`).
- Любой материал сцены проходит `gr.prepareMaterial`, иначе без каскадных теней; новые материалы от появляющихся предметов подхватывает `gr.prepareScene()` раз в 90 кадров.
- Фотоскан допускается только после подгонки (`SCAN_FIT` в `materials.js`, `MODEL_SIZES` и `MODEL_BUDGET` в `models.js`); у каждого использования есть запасной вариант из коробок; игра играет и без `assets/`. Скачивает только пользователь (`tools/fetch-*.mjs`).
- Конвейер: PBR, IBL, каскадные тени, GTAO, bloom, SMAA — `render/pipeline.js`. Контекст просит `high-performance`, откат на умолчание там же.

## Игра на телефоне (ADR 0014)

- `core/touch.js` — чистое: режим (`touchModeFor`: `?notouch`, `?touch`, настройка `touchMode`, затем устройство), умолчания (`qualityFor`, `scansFor`), джойстик (`stickRead`, `stepSprint`), взгляд (`lookStep`), роли пальцев по `pointerId` (`createFingers`, `fingerDown`, ...), раскладка (`touchLayout`, `hitTest`, `slotStripLayout`). Числа — `TOUCH` в `rules.js`.
- `player/touch.js` (`createTouch`, `poll(dt)` в начале кадра) читает Pointer Events и пишет в тот же ввод, что клавиатура и геймпад (`setVirtual`, `setTouchMove`, `addLook`). Кнопки и джойстик — DOM `#t-layer`, который строит `ui/hud.js`. Захват курсора не нужен; в портрете оверлей и пауза.
- `main.js` (`detectTouch`) ставит `<body class="touch">`; `styles.css` прячет `.only-kbm`, показывает `.only-touch` и ставит HUD на числа `--t-*`, которые слой пишет в `<body>` из `touchLayout` (вырезы экрана читает зонд `env(safe-area-inset-*)`).
- На телефоне качество `low`, предел масштаба пикселя `TOUCH.pixelCap` (`gr.setPixelCap`), без сканов, пока игрок не выбрал сам (`qualityChosen`, `scansChosen`); умолчание само в сохранение не пишется.

## Видеокарта и лаунчер (ADR 0008, 0009)

- Страница видеокарту выбрать не может. Определение — `core/gpu.js` `gpuInfo`; интерфейс — `ui/gpu.js` (`select#s-gpu` только под лаунчером, иначе имя и подсказка).
- `npm run play` → `tools/play.mjs`: раздаёт игру через `tools/serve-lib.mjs` (как `server.mjs`), открывает Chrome или Edge окном со своим профилем, ручки `GET /launcher/info`, `POST /launcher/gpu`, `POST /launcher/seen` (только со своим `Origin`). Чистые помощники и их тесты — `tools/launch-lib.mjs`, `tests/tools/launch.test.mjs`. Система и реестр не трогаются.
- Игра пробует `/launcher/info` только на localhost; на сайте и в `file://` проба тихо проваливается.

## Версии (ADR 0010)

`src/core/releases.js` — единственный источник: `RELEASES[0].version` = `package.json` = `package-lock.json`. Из него `npm run notes` пишет `CHANGELOG.md` и `RELEASE_NOTES.md`, а `ui/whatsnew.js` — окно «Что нового». Тест `tests/core/releases.test.mjs` ловит расхождение; `npm run notes -- --check` только проверяет.

## Сборка и выкладка

- `tools/build.mjs` (esbuild): `dist/game.html` (в git; `npm run build` его перезаписывает), `--scans` — со сканами в одном файле, `--web` — `dist/web/` для Pages. Сервер `tools/serve-lib.mjs` отдаёт только `index.html`, `styles.css`, `favicon.svg`, `src`, `assets`, `dist`, `.autopilot` и `node_modules/three`.
- `.github/workflows/pages.yml`: каждый push в `main` гонит `npm ci`, `npm test`, `npm run test:tools`, `npm run build:web` и публикует сайт. Push в `main` меняет публичный сайт — нужно «да» пользователя в чате.

## Соглашения, которые уже устоялись

- Код, комментарии, имена — по-английски; текст игры — по-русски и по-английски в `config.js`. В имена кода марки машин не попадают.
- Новый вид карты, оружие, предмет — строка в таблице, а не ветка кода: `WEAPON_SPECS` + `WEAPON_ORDER` + `VIEW`; `MAP_IDS`; `PIECE_TYPES` + `PIECE_SHAPES` + `PIECE_DRAW`; `FLEET`.
- Общий `world.rng` в постройке «Квартала» не трогать; всё новое — своё зерно.
- Действия клавиш — `ACTIONS` и `DEFAULT_BINDINGS` в `config.js`, экран — `ui/keys.js`; игра спрашивает действия, не коды. Слотов оружия десять: `slot1`…`slot10`, десятый — клавиша `0` (`slotDigit`, `slotRange` в `core/bindings.js`).
- Настройки — `localStorage['ruined-block-fps.settings.v1']`, умолчания `DEFAULT_SETTINGS` в `config.js`.
- Параметры адреса: `?noscans`, `?scans` (сканы на телефоне), `?touch` и `?notouch` (сенсорный режим включить и выключить), `?autostart` (сразу в бой без захвата курсора), `?shots` (включает `shot()`).

## Где больно

- Карта «Квартал»: любая правка `World.build()` сдвигает `world.rng` и ломает снимок коллайдеров и петли.
- Первый вызов `generateLayout` — 70–120 мс; смена карты 0.5–2 с (первый «старый город» худший). Экран загрузки обязателен.
- Высоты 2.6–4.6 м на новых картах — только для игрока: сетка ботов `core/nav.js` плоская.
- `tests/core/mapgen.test.mjs` — набор правил карт; новая карта обязана пройти его целиком (детерминизм, ≥16 достижимых точек появления, петля ≥ 0.8 м, ≥6 зданий с дверями, нет островов свободных клеток).
- Сенсорный слой проверен только эмуляцией (синтетические Pointer Events): настоящий телефон, Safari и iPhone не пробовались, кадр на телефоне не измерен.
- Части HUD на сенсоре заданы в двух местах: размеры и места — `touchLayout` в `core/touch.js`, вид — `body.touch` и `--t-*` в `styles.css`; новую часть HUD правят в обоих и в тесте раскладки.
