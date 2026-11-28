# Архитектура

Снято с кода ветки `wave-17-cars` (выпуск 1.7.0). Слова «волна», «карта», «квартал», «раскладка», «петля», «карта укрытий», «сенсорный режим», «парк», «место», «клетка», «габарит модели» — в `CONTEXT.md`; почему сделано так — в `docs/adr/` (номера ниже). Здесь только границы и поток данных.

## Два слоя

- `src/core/*` (27 файлов) — чистые правила и данные: без three, DOM и window; время `now` (мс) и случайность `rng` приходят параметрами. Всё, что можно проверить без браузера, лежит здесь; тесты — только сюда (`tests/core/*.test.mjs`, `npm test`).
- Всё остальное — слой игры над Three.js: `src/main.js` (класс `Game`), `src/world`, `src/render`, `src/enemies`, `src/player`, `src/weapons`, `src/game`, `src/ui`, `src/audio`. Слой игры читает ядро, ядро о нём не знает.
- Числа баланса — `src/core/rules.js`, числа каталога машин — `src/core/fleet.js`, строки интерфейса — таблицы `STR.ru` и `STR.en` в `src/config.js` (обе сразу). Слои числа не копируют.
- Слой игры проверяют руками в браузере через `window.__game` (см. `AGENTS.md`). Исключение — то, чему нужны three или файлы: `tests/tools/*.test.mjs` (`npm run test:tools`): лаунчер, glb-упаковщик и геометрия машин (бюджет, золотые числа, габарит, износ, «Квартал», собранный целиком в Node).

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
- Припаркованные машины карт («парк», раздел ниже) — не транспорт ездоков: другой модуль (`world/fleet/`), статика, а не пул, и свои правила.

## Ракета

Десятое оружие `rocket` (слот 10, клавиша `0`, цена 9000): строка в `WEAPON_SPECS`, числа полёта и взрыва — `ROCKET` в `rules.js`. Полёт и взрыв — чистый `core/rocket.js` (`aimPoint`, `launchRocket`, `stepRocket`, `rocketBlast`, `rocketSelfDamage`): ракета — маленький шар, который проверяется по всему пути за кадр (быстрая не пролетит тонкую стенку), и летит от дула к точке, куда смотрит прицел, а не по линии взгляда. В игре её рисует пул `game/rockets.js`; им владеет `Grenades` (`g.grenades.rockets`) и чистит вместе с гранатами. Стреляет только игрок; игрока взрыв ранит вблизи, как гранату.

## Карты

Десять карт (`core/maps.js`: `MAP_IDS`; порядок — порядок карточек в магазине, на волну он не указывает). Карта каждой волны выпадает случайно и никогда не та же, что у предыдущей: `randomMap(rng, previous)` из отдельного потока `createMapRng(seed)`, волна 1 — `openingMap(seed)`, следующая — когда открывается магазин (`g.shop.drawn`). Выбор игрока (`chooseMap`) открыт с волны 6 и в бесконечном режиме и перекрывает выпавшую (ADR 0012, 0013). Арена всегда 90 × 90 м (ADR 0003).

- `block` («Квартал») — рукописный: `World.build()` в `src/world/level.js`. Порядок его вызовов и расход `world.rng` (30057 вызовов) определяют облик, петли и снимок `tests/core/fixtures/street-colliders.json`; перестраивать нельзя (ADR 0002). Новое на нём — через своё зерно от координат и после всех вызовов `world.rng`; так делают и его машины («Парк машин»).
- Остальные девять — данные: `core/mapgen.js` `generateLayout(id)` (детерминированно, зерно на карту, общий кэшированный объект — не мутировать, ADR 0001) → `src/world/mapbuild.js` `buildGenerated` строит меши.
- Коллайдеры новой карты — ровно `layoutColliders(layout)` (ADR 0004). Здания и куски рисуются по `buildingOpenings`/`partitionOf`/`PIECE_SHAPES`, чтобы совпали с коллайдерами; `World.building()` для них не зовётся (тратит `world.rng`). Свой вид у типа куска — `PIECE_DRAW[type]` в `mapbuild.js`; нет строки — рисуется форма коллайдера.
- Петли карты — `routesFor(id)` в `core/routes.js`; зазор ≥ 0.8 м проверяет `routeClearance`.
- Свет, небо, туман, погода — пресет `ATMOSPHERES[id]` (`core/atmosphere.js`, ADR 0005); применяет `gr.applyAtmosphere(id)` в `render/pipeline.js`, погода — `world/weather.js`, фонари — `gr.setLampLights`.
- Материалы тем — `themeTextureSet` в `render/materials.js` (девять наборов `onDemand`), у видов материала в раскладке `lookMaterial(w, kind)` в `mapbuild.js`.
- Машины карт — раздел «Парк машин» ниже: раскладка сама выбирает модель куска (`p.model`), и коллайдер куска — габарит этой модели (ADR 0018). Без марок, логотипов и сканов (ADR 0011).

### Смена карты (ADR 0006)

`Game.leaveShop` → `director.leaveShop()` (пишет `core.map`) → `ensureMap(game, map)` в `src/game/maps.js` → `switchMap`: экран «Загрузка карты», очистка врагов, ездоков, гранат, эффектов, `props.clear()`, `scatter.dispose()`, `world.dispose()`, `buildLevel(scene, game, mapId)`, `createScatter`, `applyAtmosphere`, `setLampLights`, `prepareScene`, `renderer.compile`, `player.reset()`, `snapMap`, `gr.buildShelter(world)`; перед `world.dispose()` — `gr.clearShelter()`. Старая карта освобождается целиком; после 20 смен память не растёт. Тот же путь у `startGame` (карта нового seed: `Director.newSeed` → `openingMap`; пересборка, только если на экране другая) и `revive` (карта чекпоинта). Карта не та же, что у прошлой волны, поэтому смена идёт почти перед каждой волной.
Всё, что порождает мир или транспорт, чистится в `startGame`, `toMenu`, `revive`, магазине, паузе и победе — иначе остаются обломки, голоса двигателей и полоса босса. Материалы парка (`world.m.fleetBody`, `world.m.fleetGlass`) освобождает `World.dispose` вместе с остальными `world.m`; кэши геометрии и колёс машин (`GEOMETRIES`, `WHEELS`) живут весь сеанс и не освобождаются.

### Экранная карта (ADR 0007)

`gr.renderTopDown(half)` снимает сцену сверху один раз на карту → `game.mapView = {mapId, half, image}`. Читают `ui/bigmap.js` и радар `hud.drawRadar`; схемы на карточках магазина — `ui/mapthumb.js` по `mapSchema(id)` (раскладка целиком, ~80 мс на карту, считать один раз).

### Карта укрытий для погоды (ADR 0015)

Только карты с погодой (зимний посёлок, пустынная деревня, стройка). `gr.buildShelter(world)` один раз снимает статику (`World.chunkGroup`) сверху в цель 512 × 512 с высотой верхней поверхности; четыре прохода min/max убирают всё уже трёх клеток (кабели, балки). `weather.setShelter` отдаёт цель шейдеру частиц: он читает один тексель и прячет частицу ниже этой высоты. Цель освобождает `gr.clearShelter()`; на картах без погоды ничего не строится. Укрытие дают только статика и её геометрия (двускатные крыши, кроны, навесы, помосты), а не коллайдеры.
## Парк машин (ADR 0004, 0011, 0016–0020)

Парк — машины и автобусы на картах: декорация и препятствие, 13 моделей, целые и побитые (в коде `state: 'parked' | 'burnt'`). Все модели порождены кодом, без марок, надписей и номеров; опознаются по силуэту. Данные и правила — в чистом ядре `src/core/fleet.js`, геометрия — в `src/world/fleet/`, коллайдеры ставит место (карта или «Квартал»), а не геометрия.

### Кто от кого зависит

- `src/core/fleet.js` — без three. Его читают: `core/mapgen.js` (раскладка), `world/level.js`, `world/details.js`, `world/mapbuild.js`, `world/fleet/*` (каталог, краски, `CABIN`, `footprintOf`), `render/pipeline.js` (только `BLOOM_THRESHOLD`), `tools/fleet-stats.mjs` и тесты.
- `src/world/fleet.js` — фасад, четыре экспорта: `buildVehicle`, `vehicleGeometry`, `fleetMaterial`, `fleetMaterials`. Снаружи его зовут только `world/level.js`, `world/details.js`, `world/mapbuild.js` (и инструмент с тестами); деление на модули игровой слой не видит (ADR 0020).
- `src/world/fleet/*` берёт из остального проекта только `core/fleet.js` и three; рендер парк не импортирует, парк рендер тоже: общие числа (порог bloom) лежат в ядре.
- Транспорт ездоков (`enemies/vehicles.js`) с парком не связан.

### Ядро `src/core/fleet.js`

- `FLEET` — 13 моделей `{id, slot, length, width, height, wheelbase, wheelR, look}`; у четырёх седанов и кроссоверов ещё `clearance` и `belt` (вид сбоку), у `cyberroadster` `rearWheelR`, `tyreW`, `wheelSpan` (шины шире кузова). Классы мест `SLOTS`: `car`, `sport`, `van`, `bus`, `truck`; краски `PAINTS`. `look.body` называет построитель, `look.open` — открытая машина без салона.
- Места: `PLACES[slot]`, `placeOf(w, d)` (коллайдер плюс `PLACE_MARGIN` 0.3 м с каждой стороны), `fitsPlace(v, w, d)` (учитывает `wheelSpan`), `pickVehicle(slot, w, d, seed)` — модель по зерну среди влезающих в место (нет в классе — любая влезающая, нет вовсе — `null`), `pickPaint(id, seed)`. Зерно не тратит ничьих случайных чисел.
- Габарит и коллайдер: `footprintOf(id) -> {length, width}` (ширина — большее из кузова и `wheelSpan`, зеркал нет), `colliderOf(id, yaw) -> {sx, sz, h}`: ящик по осям мира, `h = COLLIDER_H` = 0.9 м у всех; неизвестный id — `null`.
- Поворот: `quarterOf(yaw) -> 0..3` (ближайшая четверть; `undefined` — 0; не число — `RangeError`) и `noseAlongX(yaw)`. Это единственное правило, куда лежит коробка: им пользуются `colliderOf`, `lbox` и `pieceRect` в `mapgen.js`, `mapbuild.js`, `World.car`, `coveredCar` и `_parking` в `level.js`. Своей проверки угла (вроде `|sin yaw| < 0.5`) не писать.
- `FLEET_BUDGET` — потолок: на модель (`parked`, `burnt`, `proxy` в треугольниках), на карту (`tris`, `calls`, `proxy`), `callsPerCell: 1`, `bytesPerVertex: 56`. Числа — база до волны 17; `tests/core/fleet.test.mjs` их закрепляет, поднять потолок можно только осознанно, в двух местах.
- `CABIN[id] = {rows, seats: [...]} | null` — ряды сидений: запись есть у всех 13 моделей, у 11 закрытых это ряды, у открытых `roadster08` и `cyberroadster` `null` (их сиденья строят сами построители кузова).
- `BLOOM_THRESHOLD = {day: 3.0, night: 1.2}` — порог прохода bloom. Ставит его `GameRenderer._applyGrade` (`render/pipeline.js`) по `atm.night`; лампы машин настроены между двумя числами (ниже).

### Раскладка выбирает модель и коллайдер (ADR 0018)

- Куски `car` и `bus` раскладки (`PIECE_SHAPES.car/.bus`, `VEHICLE_SLOTS` в `core/mapgen.js`) ставит `put`: место — прежняя коробка из `SIZES`, проверяется `blockedBy`. Затем `standVehicle` берёт `vehiclesFor(p, i)`: модель, которую выбирает `pickVehicle` по `pieceSeed(p, i)` (координаты и номер куска, не `rng` раскладки), и за ней меньшие модели того же класса, что влезают в место (большие первыми). Для каждой строится коробка по `footprintOf` и проверяется с `spacing: 0.2`, `apron: 0.2`, `loopGap: ROUTE_KEEP_CLEAR`; первая прошедшая записывается в кусок: `p.model`, `p.w`, `p.d`. Ни одна не прошла — кусок остаётся с коробкой места без модели, слой рисования рисует эту коробку.
- Коллайдер куска — `vehicleBox` в `PIECE_SHAPES`: `colliderOf(p.model, p.yaw)`; у машины высота `min(p.h, COLLIDER_H)`, у автобуса от 0.35 м до `p.h`. Ящики, бочки, места появления и подборы считаются по настоящим коробкам.
- Раскладка при этом не расходует ни одного случайного числа лишнего: `tests/core/fixtures/layout-plan.json` держит всё, что она кладёт, как до волны 17 (`tests/core/mapgen.test.mjs`).
- Рисует кусок `fleetPiece` в `mapbuild.js`: `buildVehicle(w, p.model, {x, y, z, yaw, state, paint, tarp, seed})`. Нос повёрнут по `quarterOf(p.yaw)`, у половины кусков — на полоборота (по `pieceSeed`); побитая — если на куске горит костёр раскладки или вид `metalChar`; брезент — на каждом третьем целом не-автобусе; краска куска (`PIECE_PAINT`), если модель в ней бывает, иначе `pickPaint`. Без `p.model` — `drawPieceShape`.
- «Квартал» — не раскладка: `World.car` и `coveredCar` (`world/level.js`) берут модель из `look.id` или `pickVehicle(['car', 'sport'], placeOf(4.3, 1.8), spotSeed)`, коллайдер — `colliderOf(id, yaw)`, рисует `_parked`; автобус — `world/details.js` (`colliderOf('cyberbus', -π/2)`, 0.4–2.7 м); шесть мест `PARKING` строит `_parking()` после последнего вызова `world.rng` и перед `_flush` (у `semi`, `badger`, `cybertruck` коллайдер из двух коробок `parkedBoxes`, остальные — `colliderOf`). Явные id мест не менялись.

### Геометрия: стадии и модули (`src/world/fleet/`)

`vehicleGeometry(id, {state, paint, tarp})` в `fleet/set.js` строит вариант один раз и кладёт в кэш `GEOMETRIES` (ключ `id|state|paint|tarp`, не освобождается) в системе модели: нос к +x, y вверх, середина длины в нуле. Стадии по порядку:
1. Построитель `look.body` из `bodies/` (`BODIES`): оси (`axle`), корпус по сечениям (`hull`), полосы на нём (`side`, `top`, `end`: фары, швы, ручки, решётки), зеркала, сиденья открытых. Семейства: `tesla.js` (`model3`, `modelS`, `modelX`, `modelY`), `sport.js` (`roadster08`, `roadster17`, `roadster26`, `cyberroadster`), `cyber.js` (`cyber3`, `cybertruck`, `cyberbus`, `badger`), `heavy.js` (`semi`).
2. `addCabin` (`fleet/interior.js`) — салон по `CABIN`: пол, панель с экраном, руль, сиденья, обивка дверей, потолок; побитые и открытые его не получают.
3. `addDetails` (`fleet/details.js`) — дворники, зазоры капота и дверей, решётка или воздухозаборники, у автобуса вторая дверь и пустое табло; побитые и открытые — нет.
4. `applyWear` (`fleet/wear.js`) — только у побитых и одинаково у всех экземпляров: выбитые и треснувшие стёкла (`breakGlass`), оплавленные фары (`meltLamps`).
5. Брезент `Car.tarp` — поверх всего, на заднюю половину.
6. `Car.finish()` — колёса (`wheels.js`, кэш `WHEELS`), слияние в порядке «кузов, зеркала, колёса» (хвост геометрии — колёса, `wheelTris`), `_fit` (кузов не выходит за `footprintOf` больше чем на 6 мм; зеркала и колёса не трогает), отделение стекла, низкая оболочка-прокси для теней и AO.

Остальное: `fleet/mesher.js` — `Mesher`, треугольники с цветом и поверхностью на вершину; `fleet/math.js` — скаляры, шум, кривые; `fleet/surfaces.js` — палитра `C`, `bodyPaint`, `burnt`, `LAMPS`; `fleet/materials.js` — материалы. Выдача: `{geometry, glass | null, proxy, triangles, wheelTris, mirrorTris, parts, arches, size, fit}`. У кузова и стекла один вершинный формат (position, normal, color, surf, uv; 56 байт, без индексов): от него зависит слияние партий. Цвет, металл, шероховатость и свечение — на вершине, поэтому весь непрозрачный парк — один материал.

### Как стекло и износ входят в сборку мира

`buildVehicle(w, id, {x, y, z, yaw, state, paint, tarp, seed})` в `fleet/set.js`:
1. Зерно `o.seed ?? x * 7.13 + z * 3.71` (то же, что у `pickPaint`), краска `o.paint ?? pickPaint(id, seed)`.
2. `vehicleGeometry` из кэша; кузов клонируется, и клон проходит `wearInstance(geometry, seed, {id, state, paint, wheelTris, arches})` (`fleet/wear.js`): лак, грязь у порогов и арок, потёртости у целой; ржавчина, копоть и вмятины до `DENT_MAX` = 4 см у побитой. Вершин износ не добавляет, колёса и кэш не трогает. Потому ключ кэша и не растёт: износ зависит от места, а не от варианта (ADR 0019).
3. Клон ставится матрицей места и уходит в `w._addGeo(world.m.fleetBody, …)`; стекло (если не `null`) — клоном в `w._addGeo(world.m.fleetGlass, …)`; оболочка-прокси — в `w.casterProxies` и копией в `w.aoProxies`.
4. `World._flush` сливает партии по материалу и клетке 30 м: на клетку, где есть машина, один вызов кузова и, если там есть целая машина со стеклом (у открытых оно только ветровое), один вызов стекла. Ни кузов (`userData.casterProxy`, `aoProxy`), ни стекло (`casterProxy`, `transparent`) своей тени не отбрасывают и в AO сами не идут: тень и затенение даёт оболочка-прокси.

Стекло — второй материал парка (ADR 0016). Что в кузове стекло, решает краска, а не имя: `Car.out(paint)` уводит в прозрачную партию `car.g` только краски-объекты `C.glass` и `C.clear`, всё остальное идёт в `car.m`. У побитых этих красок нет (окна — дыры, осколки — другая тёмная непрозрачная краска, `glass` у них `null`), поэтому вызова стекла у них нет. Материал `fleetGlass(gr)` — `MeshStandardMaterial`, `transparent`, `depthWrite: false`, только лицевые грани, альфа растёт к скользящему углу взгляда (`GLASS`), проходит `prepareMaterial`; материал кузова `fleetMaterial(gr)` — те же `prepareMaterial` и шейдерные вставки `surf` (металл, шероховатость, свечение) плюс грязевая текстура. Оба материала создаёт `fleetMaterials(w)` и держит в `world.m`.

Лампы. Свечение — яркость вершины в HDR: яркость цвета × `glow` блока `LAMPS` (`fleet/surfaces.js`: `head`, `tail`, `tailDim`, `amber`). Она должна лежать между порогами bloom: выше `BLOOM_THRESHOLD.night` с запасом, чтобы ночью лампа светилась, и ниже `BLOOM_THRESHOLD.day`, чтобы днём не горела (на деле у ламп от 1.5 до 3.0). Uniform `uLamp` материала кузова гасит свечение и цвет ламп до `LAMP_DAY` = 0.14 там, где bloom не работает: днём и на `low`; на ночной карте с bloom он 1 (`fleet/materials.js`, `lampFactor`).

### Бюджет и инструмент

- Бюджет — число, которое нельзя превысить (ADR 0017): треугольники каждой модели (целая, побитая, прокси), карты (треугольники, вызовы, прокси), память вершин `треугольники × 3 × 56` байт; стекло может стоить не больше одного вызова на клетку (`callsPerCell`). Салон, стекло и мелочи оплачены экономией на колёсах: у них не строятся невидимые грани (протектор под аркой, бочка и тормоз за сплошным диском), у тринадцати целых моделей колёса — 40 % треугольников вместо 59 %.
- `tools/fleet-stats.mjs` (`npm run fleet`) строит каждый вариант настоящим `buildVehicle` в подставном мире (`standIn()`) и считает так, как `World._flush`: по клеткам 30 м. Карты — по раскладкам `generateLayout` и копии правил `fleetPiece` (модель куска — `p.model`, иначе `pickVehicle` по `pieceSeed`), «Квартал» — по списку его машин `BLOCK` в самом инструменте плюс настоящий `PARKING` из `level.js`. Печатает таблицы и `within the budget`; при превышении код выхода 1. `-- --json` — те же числа для машины; `-- --golden wheels` и `-- --golden body` — перезапись золотых файлов (без слова после `--golden` — обоих). Экспортирует `standIn`, `paintOf`, `variantOf`, `measureModels`, `measureMap(s)`, `checkBudget`, `collectStats`, `goldenNumbers`; тесты берут их оттуда, не свои копии.
- Измерено `npm run fleet` на коммите d54cdcd (выпуск 1.7.0; любая правка построителей сдвигает эти числа, перед опорой на них запустить `npm run fleet` заново): 13 целых моделей — 72 592 треугольника (в базе 92 544); парк «Квартала» — 88 920 треугольников и 13 вызовов (в базе 113 148 и 7), «Ночного центра» (`night`) — 106 826 и 14 (в базе 132 808 и 8); память вершин 14.9 и 17.9 МБ.
- Что инструмент не видит: всё, что игра добавляет поверх парка, и время кадра. Кадр целиком мерят в браузере (`window.__game`, `renderer.info`); в скрытой панели надёжны вызовы и треугольники, время кадра нет.

### Тесты парка

- `tests/core/fleet.test.mjs` — каталог: размеры в 10 % от прототипов, `PLACES`, `pickVehicle`, `footprintOf`, `colliderOf`, `quarterOf`, форма `FLEET_BUDGET` и база его чисел, `CABIN`; `tests/core/mapgen.test.mjs` — `p.model`, коробка куска, неизменность плана раскладки (`layout-plan.json`); `routes`, `nav`, `maps` — раскладки и зазоры при габаритных коллайдерах.
- `tests/tools/fleet-budget.test.mjs` — бюджет и `npm run fleet` как процесс; `fleet-golden.test.mjs` — золотые числа 26 вариантов (13 моделей × целая и побитая: вершины колёс отдельно от остального кузова, bounding box с допуском 1e-4 м, прокси), состав выдачи `vehicleGeometry`, фасад из четырёх функций, стекло; `fleet-fit.test.mjs` — кузов внутри коллайдера в пределах 5 см на девяти картах и «Квартале» (пуля в бампер попадает, игрок упирается), 30057 вызовов `world.rng`, снимок коллайдеров «Квартала»; `fleet-body.test.mjs` — стекло, салон, мелочи, лампы, силуэты четырёх седанов и кроссоверов, габарит модели в пределах 1 см (побитой 2 см), потолок треугольников, отсутствие марок в строках; `fleet-wear.test.mjs` — износ по зерну, вмятины, окна и фары побитых, пара порогов bloom и яркость ламп.
- Золотые файлы `tests/tools/golden/*.json` и снимок `tests/core/fixtures/street-colliders.json` пишет код, который они проверяют: переписывать только после законной правки (`npm run fleet -- --golden wheels` и `... body`; `RECORD_STREET=1 npm run test:tools`), с таблицей «было/стало» в сообщении.

## Мир и рендер

- Статика уровня сливается по материалу и по чанку 30 м в `World._flush`; тот же сброс строит один теневой меш и одну форму для AO. Статика вне `box`/`_addGeo` и т. п. до `_flush` не получает тени и AO. Машины парка идут этим же путём (раздел выше).
- Динамика (ящики, бочки, подборы, транспорт ездоков) — пулы `world/pool.js` с простой формой для теней. Оружие в руках — по сетке на подвижную часть (`weapons/sculpt.js`, строители в `weapons/guns.js`, ряды `VIEW` в `weapons/viewmodel.js`).
- Любой материал сцены проходит `gr.prepareMaterial`, иначе без каскадных теней; новые материалы от появляющихся предметов подхватывает `gr.prepareScene()` раз в 90 кадров.
- Фотоскан допускается только после подгонки (`SCAN_FIT` в `materials.js`, `MODEL_SIZES` и `MODEL_BUDGET` в `models.js`); у каждого использования есть запасной вариант из коробок; игра играет и без `assets/`. Скачивает только пользователь (`tools/fetch-*.mjs`). Машины сканов не используют: порождаются кодом.
- Конвейер: PBR, IBL, каскадные тени, GTAO, bloom, SMAA — `render/pipeline.js`. Порог bloom — `BLOOM_THRESHOLD` из `core/fleet.js` (3.0 днём, 1.2 на ночной атмосфере), ставит его `_applyGrade`; на `low` bloom нет. Контекст просит `high-performance`, откат на умолчание там же.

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

- Код, комментарии, имена — по-английски; текст игры — по-русски и по-английски в `config.js`. В имена кода и в строки марки машин не попадают (id вроде `model3` внутренние; тест `fleet-body.test.mjs` проверяет строки, названия красок и деталей `src/world/fleet`).
- Новый вид карты, оружие, предмет — строка в таблице, а не ветка кода: `WEAPON_SPECS` + `WEAPON_ORDER` + `VIEW`; `MAP_IDS`; `PIECE_TYPES` + `PIECE_SHAPES` + `PIECE_DRAW`; `FLEET`. Новая модель машины — строка `FLEET`, построитель в `src/world/fleet/bodies/<family>.js` (новое семейство — ещё и в `bodies/index.js`), записи в `CABIN` и `FLEET_BUDGET.model`, список из 13 id в `IDS` теста `fleet.test.mjs`, затем оба `npm run fleet -- --golden`; строки `NOSE` (`fleet/details.js`) и `LAYOUT` (`fleet/interior.js`) необязательны: без первой нет полос решётки, вместо второй берётся `DEFAULT`.
- Общий `world.rng` в постройке «Квартала» не трогать; всё новое — своё зерно (у машин `pieceSeed`, `spotSeed`: от координат места).
- Один способ узнать, куда лежит коробка машины или куска, — `quarterOf`/`noseAlongX` из `core/fleet.js`.
- Износ и всё, что разное у двух одинаковых машин, — по зерну места на клоне после кэша; ключ кэша геометрии (`id|state|paint|tarp`) не растёт.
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
- Парк: коллайдер машины — габарит без зеркал; зеркала выходят за него до 0.25 м (на автобусе и полуприцепе до 0.40 м, оценка). Нижние коробки трёх стоянок «Квартала» с коллайдером из двух частей (`semi`, `badger`, `cybertruck`) стоят чуть внутри кузова, тесты допускают до 5 см.
- Парк: `tools/fleet-stats.mjs` повторяет правила `fleetPiece` и список машин «Квартала» (`BLOCK`) копией; правка `mapbuild.js` или `level.js` без правки инструмента даёт молчаливо неверные числа бюджета, их сверяют с браузером.
- Парк: состав из 13 моделей зашит в `IDS` теста `fleet.test.mjs` и в 26 вариантов золотых файлов; изменение топологии побитых (`applyWear` в `fleet/wear.js`) требует `npm run fleet -- --golden body`.
- Парк: время кадра парка в браузере надёжно не измерено (панель браузера часто скрыта); держатся только треугольники и вызовы (`npm run fleet`, `renderer.info`).
