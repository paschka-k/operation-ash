# 05 — Машины II: пуля бьёт в крышу и стекло, разбитые машины без пожара

**Требования:** G02, G06
**Зависит от:** 03
**Зона:** `src/core/fleet.js` · `src/core/collision.js` · `src/core/nav.js` · `src/core/cover.js` · `src/core/mapgen.js` · `src/world/level.js` · `src/world/mapbuild.js` · `src/world/fleet/` · `tests/core/fleet.test.mjs` · `tests/core/collision.test.mjs` · `tests/core/mapgen.test.mjs` · `tests/core/routes.test.mjs` · `tests/core/nav-cover.test.mjs` · `tests/core/fixtures/` · `tests/tools/fleet-fit.test.mjs` · `tests/tools/fleet-body.test.mjs` · `tests/tools/fleet-wear.test.mjs` · `tests/tools/fleet-golden.test.mjs` · `tests/tools/fleet-budget.test.mjs` · `tests/tools/golden/` · `tools/fleet-stats.mjs`
**Волна:** 2
**Ревью:** нет
**Модель:** сильная

## Что должно заработать

Выстрел в крышу, стекло и капот машины выше 0.9 м попадает в машину, а не проходит насквозь; ходить, прыгать, прятаться и искать путь по-прежнему можно как раньше. На картах появляются разбитые, но не сгоревшие машины: своя краска, вмятины, выбитые стёкла, спущенные шины, лёгкий крен, без копоти и огня; сгоревшие остаются сгоревшими.

## Из брифа, дословно

> «1. а-g» → b) отдельный вид «разбитая, но не сгоревшая»; f) зеркала за коллайдером и нет коллайдера выше 0,9 м
> «optimize the cars 3d view» / «add … detailes to the cars» (прошлые и нынешняя просьбы о машинах)

## Разделы спецификации

Истории 33–35 (и 32, зеркала сделаны таском 03). Решения: «Верхний ящик для пуль с флагом `bulletOnly`», «`wrecked` решается при отрисовке по `pieceSeed`». Код и числа: `notes-cars.md` §3 (коллайдер, «Раздельный» вариант), §4 (вид «разбитая»). Границы: `interfaces.md`, «Парк машин».

## Критерии приёмки

- [ ] `cabinBoxOf(id, yaw) -> {sx, sz, ox, y0, y1}` в `src/core/fleet.js` даёт верхний ящик от 0.9 м до крыши по габариту кабины (данные `cabin {x0, x1, half, top}` на все 13 моделей рядом с `FLEET`, сверены с геометрией); `colliderOf` не меняется (тест `fleet.test.mjs`)
- [ ] Коробка с `bulletOnly: true` пропускается в `stepBody`, `overlapsAny`, `standingHeight`, `nav.js` и `cover.js` и учитывается в `raycast(..., {bullets: true})` и в `lineOfSight`: на каждой машине выстрел на высоте 1.2 м в центр кабины попадает, игрок и бот движением и прыжком проходят и забираются как раньше, сетка путей и укрытия не меняются (тесты `collision.test.mjs`, `nav-cover.test.mjs`, `fleet-fit.test.mjs`; сетка путей «Квартала» и девяти карт побитово та же)
- [ ] `world.rng` «Квартала» остаётся 30057 вызовов (`fleet-fit.test.mjs`), `layout-plan.json` не изменён; `street-colliders.json` пересчитан `RECORD_STREET=1 npm run test:tools` и получил только новые верхние ящики (14 штук по оценке), движения коробок прежние
- [ ] Состояние `wrecked` в `vehicleGeometry(id, {state: 'wrecked', paint, tarp})`: ключ кэша `id|wrecked|paint|tarp`; настоящая краска (не `char`), салон и мелочи есть, часть ячеек стёкол выбита (от 30 до 70 % окон), плоские шины без обугленных колец (`buildWheel` с параметром `flat`), лёгкий крен в `finish`, копоти, ржавчины и расплавленных ламп нет, лампы погашены; вмятины на экземпляре 4–6 см и потёртости (`DENT_MAX` поднят осознанно, число названо в ответе); тесты `fleet-body`, `fleet-wear`
- [ ] Выбор состояния при отрисовке по `pieceSeed(p, i)` и правилу: огонь → `burnt`; обгоревший металл (`metalChar`) без огня и каждая четвёртая целая машина без брезента (`pieceSeed % 4 === 1`) → `wrecked`; `fleetPiece` в `mapbuild.js` и литералы `state: 'wrecked'` в вызовах `World.car` «Квартала» не расходуют `rng` раскладки; на девяти картах `wrecked` есть не меньше чем на пяти (тест или скрипт, числа в ответе)
- [ ] Золотых вариантов стало 39 (13 моделей × `parked`, `burnt`, `wrecked`) в `golden/body.json` и `wheels.json`, пересчитаны `npm run fleet -- --golden body|wheels`; в `FLEET_BUDGET.model[id]` есть `wrecked` (`core/fleet.js` и тест `fleet.test.mjs`); `tools/fleet-stats.mjs` считает и `wrecked` и копия правила раскладки в нём совпадает с `mapbuild.js` (тест `fleet-budget.test.mjs`)
- [ ] В браузере: разбитая и сгоревшая машина рядом на одном снимке различаются (`shots/`), падения и ошибок в консоли нет на `night`, `port` и «Квартале»
- [ ] `tests/tools/fleet-budget.test.mjs`: тест «the triangles of the fleet are the ones the release notes and the README print» красный на старых числах 1.7.0 (их поменял таск 03, дальше меняете вы: `wrecked` заменяет часть целых и сгоревших); перепривяжите абсолютные числа к фактическому `npm run fleet` в конце вашего таска и поправьте комментарий; тексты `releases.js` и README не трогайте (таск 06)
- [ ] `npm test`, `npm run test:tools` и `npm run fleet` зелёные
