# Предложение в AGENTS.md после волны 16

`AGENTS.md` принадлежит пользователю и не тронут. Предложение прошлой волны (`.autopilot/2026-11-20-wave-15-maps/memory-proposal.md`, 28 пунктов) остаётся в силе; волна 16 добавляет к нему только это. Всё проверено на дереве `wave-16-improvements` (`npm test` → 437 passed, `npm run test:tools` → 17 passed; клон с нуля: те же числа).

1. Адрес игры: `?touch` — принудительно сенсорное управление (проверка телефона на компьютере), `?notouch` — выключить, `?scans` — включить фотоскан-текстуры там, где они по умолчанию выключены (на телефоне). Рядом с уже описанными `?noscans`, `?autostart`, `?shots`.
2. Слоты оружия теперь десять: ракетомёт на клавише `0` (`WEAPON_ORDER` в `src/core/rules.js`, оружие `rocket`; чистый модуль `src/core/rocket.js`, игровой слой `src/game/rockets.js`). Вместо «слоты 1…9» писать «слоты 1…0».
3. Карта каждой волны случайная: `randomMap`, `openingMap`, `createMapRng` в `src/core/maps.js`, `defaultMapFor` удалён; решения — `docs/adr/0013-random-map-every-wave.md`.
4. Сенсорный слой: чистое ядро `src/core/touch.js` (числа — `TOUCH` в `src/core/rules.js`), устройство — `src/player/touch.js`; решения — `docs/adr/0014-touch-play.md`. Раскладку кнопок проверяет тест перебором окон 540–950 × 280–420 — при правке HUD или кнопок гонять `npm test`.
5. Погода под крышей: карта укрытий (`gr.buildShelter` в `src/render/pipeline.js`), решение — `docs/adr/0015-weather-shelter-map.md`.
6. Тесты в `tests/core` не должны тянуть слои игры; нарушения помнить: `releases`, `gpu`, `screens` читают `src/config.js`, `src/ui/gpu.js`, `actionName` из `src/ui/keys.js`.
7. Для проверки в браузерной панели: `__game.switchMap(id)` оставляет `game.state` в `'loading'`, в скрытой панели вызывать без `await` и смотреть `game.lastSwitch`; панель с шириной ≥ 768 не считается телефоном — для телефона `?touch`.
