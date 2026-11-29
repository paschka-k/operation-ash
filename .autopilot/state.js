window.STATE =
{
  "version": 2,
  "slug": "wave-18-phone-cars",
  "dir": "2026-11-29-wave-18-phone-cars--wip",
  "title": "Волна 18: телефон, запуск на Galaxy S21 FE, команда play, детали машин",
  "mode": "semi",
  "depth": "normal",
  "tier": "T2",
  "briefFile": "2026-11-29-brief.md",
  "memoryFile": "AGENTS.md",
  "memoryOwner": "user",
  "skillDir": "C:/Users/kombi/.claude/skills/autopilot",
  "baseCommit": null,
  "startedAt": "2026-11-29T10:48:20+01:00",
  "updatedAt": "2026-11-29T12:06:45+01:00",
  "finishedAt": null,
  "stages": [
    {
      "id": "preflight",
      "status": "done",
      "startedAt": "2026-11-29T10:48:20+01:00",
      "finishedAt": "2026-11-29T10:48:39+01:00"
    },
    {
      "id": "manifest",
      "status": "done",
      "startedAt": "2026-11-29T10:48:39+01:00",
      "finishedAt": "2026-11-29T10:50:13+01:00"
    },
    {
      "id": "briefing",
      "status": "done",
      "startedAt": "2026-11-29T10:50:13+01:00",
      "finishedAt": "2026-11-29T11:32:50+01:00"
    },
    {
      "id": "spec",
      "status": "done",
      "startedAt": "2026-11-29T11:32:50+01:00",
      "finishedAt": "2026-11-29T12:05:44+01:00"
    },
    {
      "id": "plan",
      "status": "active",
      "startedAt": "2026-11-29T12:05:44+01:00"
    },
    {
      "id": "build",
      "status": "pending"
    },
    {
      "id": "review",
      "status": "pending"
    },
    {
      "id": "final",
      "status": "pending"
    }
  ],
  "requirements": {
    "total": 20,
    "done": 0,
    "inTicket": 20,
    "inSpec": 0,
    "placeholder": 0,
    "deferred": 0,
    "dropped": 0
  },
  "tickets": [
    {
      "id": "01",
      "title": "Телефон: огонь и камера одним пальцем, раскладка коротких окон, магазин и инвентарь",
      "requirements": [
        "R01",
        "R02",
        "R03",
        "R09i",
        "G04",
        "G05",
        "G07"
      ],
      "blockedBy": [],
      "wave": 1,
      "zone": [
        "src/core/touch.js",
        "src/player/touch.js",
        "src/core/rules.js",
        "TOUCH",
        "src/config.js",
        "src/ui/shop.js",
        "src/ui/hud.js",
        "styles.css",
        "tests/core/touch.test.mjs"
      ],
      "review": "нет",
      "model": "обычная",
      "status": "pending",
      "retries": 0,
      "repairs": 0
    },
    {
      "id": "02",
      "title": "Запуск на Windows и надписи на стенах",
      "requirements": [
        "R04",
        "R10i",
        "G08"
      ],
      "blockedBy": [],
      "wave": 1,
      "zone": [
        "README.md",
        "play-windows.cmd",
        "tools/play.mjs",
        "tools/launch-lib.mjs",
        "tests/tools/launch.test.mjs",
        "src/world/details.js",
        "src/core/signs.js",
        "tests/core/signs.test.mjs",
        "tests/tools/signs-fit.test.mjs"
      ],
      "review": "нет",
      "model": "обычная",
      "status": "pending",
      "retries": 0,
      "repairs": 0
    },
    {
      "id": "03",
      "title": "Машины I: свет и форма вместо чёрных плоскостей, дыры, салон, тормоза, зеркала",
      "requirements": [
        "R05",
        "R06",
        "R07",
        "G03",
        "G06"
      ],
      "blockedBy": [],
      "wave": 1,
      "zone": [
        "src/world/fleet/",
        "tests/tools/fleet-body.test.mjs",
        "tests/tools/fleet-wear.test.mjs",
        "tests/tools/fleet-golden.test.mjs",
        "tests/tools/fleet-paint.test.mjs",
        "tests/tools/golden/",
        "tools/fleet-stats.mjs"
      ],
      "review": "нет",
      "model": "сильная",
      "status": "pending",
      "retries": 0,
      "repairs": 0
    },
    {
      "id": "04",
      "title": "Графика: чёрный кадр, безопасный режим, диагностика, сбои карты и контекста",
      "requirements": [
        "R03",
        "R08i"
      ],
      "blockedBy": [
        "01"
      ],
      "wave": 2,
      "zone": [
        "src/render/pipeline.js",
        "src/core/gpu.js",
        "src/main.js",
        "src/game/maps.js",
        "src/ui/debug.js",
        "src/ui/hud.js",
        "src/config.js",
        "tests/core/gpu.test.mjs"
      ],
      "review": "нет",
      "model": "сильная",
      "status": "pending",
      "retries": 0,
      "repairs": 0
    },
    {
      "id": "05",
      "title": "Машины II: пуля бьёт в крышу и стекло, разбитые машины без пожара",
      "requirements": [
        "G02",
        "G06"
      ],
      "blockedBy": [
        "03"
      ],
      "wave": 2,
      "zone": [
        "src/core/fleet.js",
        "src/core/collision.js",
        "src/core/nav.js",
        "src/core/cover.js",
        "src/core/mapgen.js",
        "src/world/level.js",
        "src/world/mapbuild.js",
        "src/world/fleet/",
        "tests/core/fleet.test.mjs",
        "tests/core/collision.test.mjs",
        "tests/core/mapgen.test.mjs",
        "tests/core/routes.test.mjs",
        "tests/core/nav-cover.test.mjs",
        "tests/core/fixtures/",
        "tests/tools/fleet-fit.test.mjs",
        "tests/tools/fleet-body.test.mjs",
        "tests/tools/fleet-wear.test.mjs",
        "tests/tools/fleet-golden.test.mjs",
        "tests/tools/fleet-budget.test.mjs",
        "tests/tools/golden/",
        "tools/fleet-stats.mjs"
      ],
      "review": "нет",
      "model": "сильная",
      "status": "pending",
      "retries": 0,
      "repairs": 0
    },
    {
      "id": "06",
      "title": "Машины III: деталь по расстоянию, меньше вызовов, бюджет и выпуск 1.8.0",
      "requirements": [
        "R05",
        "R11i",
        "R12i",
        "G01"
      ],
      "blockedBy": [
        "02",
        "04",
        "05"
      ],
      "wave": 3,
      "zone": [
        "src/world/fleet/",
        "src/world/level.js",
        "src/main.js",
        "src/render/pipeline.js",
        "src/config.js",
        "src/core/fleet.js",
        "tools/fleet-stats.mjs",
        "tests/core/fleet.test.mjs",
        "tests/tools/fleet-body.test.mjs",
        "tests/tools/fleet-golden.test.mjs",
        "tests/tools/fleet-budget.test.mjs",
        "tests/tools/golden/",
        "src/core/releases.js",
        "CHANGELOG.md",
        "RELEASE_NOTES.md",
        "README.md",
        "package.json",
        "package-lock.json",
        "tests/core/releases.test.mjs"
      ],
      "review": "нет",
      "model": "сильная",
      "status": "pending",
      "retries": 0,
      "repairs": 0
    }
  ],
  "tests": null,
  "debt": {
    "placeholders": [],
    "assumptions": [],
    "emptyEnv": []
  },
  "additions": [],
  "coverage": {
    "found": 8,
    "fixed": 7,
    "deferred": 1,
    "items": [
      "R03 — на настоящем S21 FE приёмку не провести (нет устройства); названо в отчёте открытым пунктом, остаются проба, безопасный режим и ?debug"
    ]
  },
  "concerns": [],
  "blind": null,
  "beats": [
    "2026-11-29T10:48:20+01:00",
    "2026-11-29T10:48:39+01:00",
    "2026-11-29T10:49:46+01:00",
    "2026-11-29T10:50:13+01:00",
    "2026-11-29T10:51:25+01:00",
    "2026-11-29T11:32:43+01:00",
    "2026-11-29T11:32:44+01:00",
    "2026-11-29T11:32:50+01:00",
    "2026-11-29T12:02:05+01:00",
    "2026-11-29T12:02:16+01:00",
    "2026-11-29T12:02:27+01:00",
    "2026-11-29T12:05:21+01:00",
    "2026-11-29T12:05:44+01:00",
    "2026-11-29T12:06:44+01:00",
    "2026-11-29T12:06:45+01:00"
  ],
  "rev": 16,
  "waiting": null,
  "waits": [
    {
      "kind": "briefing",
      "from": "2026-11-29T10:51:25+01:00",
      "to": "2026-11-29T11:32:43+01:00"
    },
    {
      "kind": "spec",
      "from": "2026-11-29T12:02:16+01:00",
      "to": "2026-11-29T12:02:27+01:00"
    }
  ],
  "log": [
    {
      "t": "2026-11-29T10:48:20+01:00",
      "k": "init"
    },
    {
      "t": "2026-11-29T10:48:39+01:00",
      "k": "stage",
      "id": "manifest",
      "act": "start"
    },
    {
      "t": "2026-11-29T10:50:13+01:00",
      "k": "stage",
      "id": "briefing",
      "act": "start"
    },
    {
      "t": "2026-11-29T10:51:25+01:00",
      "k": "ask",
      "kind": "briefing",
      "note": "два вопроса: что взять с прошлой сборки, где держать игру на диске"
    },
    {
      "t": "2026-11-29T11:32:43+01:00",
      "k": "answered",
      "kind": "briefing"
    },
    {
      "t": "2026-11-29T11:32:44+01:00",
      "k": "tier",
      "v": "T2"
    },
    {
      "t": "2026-11-29T11:32:50+01:00",
      "k": "gate",
      "g": "G1",
      "ok": false,
      "open": 20,
      "total": 20
    },
    {
      "t": "2026-11-29T11:32:50+01:00",
      "k": "stage",
      "id": "spec",
      "act": "start"
    },
    {
      "t": "2026-11-29T12:02:05+01:00",
      "k": "stage",
      "id": "spec",
      "act": "start"
    },
    {
      "t": "2026-11-29T12:02:16+01:00",
      "k": "ask",
      "kind": "spec",
      "note": "независимая проверка покрытия: читатель получает только бриф и спецификацию"
    },
    {
      "t": "2026-11-29T12:02:16+01:00",
      "k": "gate",
      "g": "G1",
      "ok": true,
      "open": 0,
      "total": 20
    },
    {
      "t": "2026-11-29T12:02:27+01:00",
      "k": "answered",
      "kind": "spec"
    },
    {
      "t": "2026-11-29T12:05:21+01:00",
      "k": "gate",
      "g": "G2",
      "ok": true,
      "found": 8,
      "fixed": 7,
      "deferred": 1
    },
    {
      "t": "2026-11-29T12:05:44+01:00",
      "k": "stage",
      "id": "plan",
      "act": "start"
    },
    {
      "t": "2026-11-29T12:06:44+01:00",
      "k": "tickets",
      "n": 6
    },
    {
      "t": "2026-11-29T12:06:45+01:00",
      "k": "gate",
      "g": "G3",
      "ok": true,
      "problems": 0
    }
  ],
  "reqList": [
    {
      "id": "R01",
      "text": "«на телефоне Должно стрелять тогда если нажемаеш кнопку»",
      "status": "in-ticket"
    },
    {
      "id": "R02",
      "text": "«можно двигать камеру»",
      "status": "in-ticket"
    },
    {
      "id": "R03",
      "text": "«on Samsung Galaxy S21 FE 5G game dont start. see screenshots»",
      "status": "in-ticket"
    },
    {
      "id": "R04",
      "text": "«the problem with C:\\Users\\kombi>npm run play … npm error code ENOENT … Could not read package.json»",
      "status": "in-ticket"
    },
    {
      "id": "R05",
      "text": "«add more optimisation … to the cars»",
      "status": "in-ticket"
    },
    {
      "id": "R06",
      "text": "«add … detailes to the cars»",
      "status": "in-ticket"
    },
    {
      "id": "R07",
      "text": "«pleasee see screenshots of the game»",
      "status": "in-ticket"
    },
    {
      "id": "R08i",
      "text": "(подразумевается) на видеокарте, которая не тянет игру, вместо чёрного экрана работает запасной вариант",
      "status": "in-ticket"
    },
    {
      "id": "R09i",
      "text": "(подразумевается) раскладка на этом телефоне: радар не закрывает здоровье, меню читаются",
      "status": "in-ticket"
    },
    {
      "id": "R10i",
      "text": "(подразумевается) пользователь знает, где лежит игра на его компьютере и чем её запустить",
      "status": "in-ticket"
    },
    {
      "id": "R11i",
      "text": "(подразумевается) машины не становятся тяжелее",
      "status": "in-ticket"
    },
    {
      "id": "R12i",
      "text": "(подразумевается) выпуск получает номер версии и запись",
      "status": "in-ticket"
    },
    {
      "id": "G01",
      "text": "«1. а-g» → a) деталь машин по расстоянию (дальше проще) и меньше вызовов отрисовки",
      "status": "in-ticket"
    },
    {
      "id": "G02",
      "text": "«1. а-g» → b) отдельный вид «разбитая, но не сгоревшая»",
      "status": "in-ticket"
    },
    {
      "id": "G03",
      "text": "«1. а-g» → c) сиденья и приборка вместо грубых блоков, блики лака на тёмных машинах, тормоз за диском",
      "status": "in-ticket"
    },
    {
      "id": "G04",
      "text": "«1. а-g» → d) магазин на низких окнах телефона",
      "status": "in-ticket"
    },
    {
      "id": "G05",
      "text": "«1. а-g» → e) радар и подсказки на коротких экранах",
      "status": "in-ticket"
    },
    {
      "id": "G06",
      "text": "«1. а-g» → f) зеркала за коллайдером; выше 0,9 м коллайдера нет",
      "status": "in-ticket"
    },
    {
      "id": "G07",
      "text": "«1. а-g» → g) инвентарь «I» на телефоне",
      "status": "in-ticket"
    },
    {
      "id": "G08",
      "text": "«так-же надписи на стенах выходят в пустоту. поправь»",
      "status": "in-ticket"
    }
  ],
  "gates": {
    "G1": {
      "ok": true,
      "at": "2026-11-29T12:02:16+01:00",
      "open": 0,
      "total": 20
    },
    "G2": {
      "ok": true,
      "at": "2026-11-29T12:05:21+01:00",
      "found": 8,
      "fixed": 7,
      "deferred": 1
    },
    "G3": {
      "ok": true,
      "at": "2026-11-29T12:06:45+01:00",
      "problems": 0
    }
  },
  "result": null
}
