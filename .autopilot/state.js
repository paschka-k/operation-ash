window.STATE =
{
  "version": 2,
  "slug": "wave-17-cars",
  "dir": "2026-11-28-wave-17-cars--wip",
  "title": "Волна 17: машины — вид в 3D и проработка деталей",
  "mode": "semi",
  "depth": "normal",
  "tier": "T2",
  "briefFile": "2026-11-28-brief.md",
  "memoryFile": "AGENTS.md",
  "memoryOwner": "user",
  "skillDir": "C:/Users/kombi/.claude/skills/autopilot",
  "baseCommit": null,
  "startedAt": "2026-11-28T20:11:08+01:00",
  "updatedAt": "2026-11-28T20:38:08+01:00",
  "finishedAt": null,
  "stages": [
    {
      "id": "preflight",
      "status": "done",
      "startedAt": "2026-11-28T20:11:08+01:00",
      "finishedAt": "2026-11-28T20:11:27+01:00"
    },
    {
      "id": "manifest",
      "status": "done",
      "startedAt": "2026-11-28T20:11:27+01:00",
      "finishedAt": "2026-11-28T20:12:35+01:00"
    },
    {
      "id": "briefing",
      "status": "done",
      "startedAt": "2026-11-28T20:12:35+01:00",
      "finishedAt": "2026-11-28T20:14:21+01:00"
    },
    {
      "id": "spec",
      "status": "done",
      "startedAt": "2026-11-28T20:14:21+01:00",
      "finishedAt": "2026-11-28T20:35:11+01:00"
    },
    {
      "id": "plan",
      "status": "active",
      "startedAt": "2026-11-28T20:35:11+01:00"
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
    "total": 9,
    "done": 0,
    "inTicket": 9,
    "inSpec": 0,
    "placeholder": 0,
    "deferred": 0,
    "dropped": 0
  },
  "tickets": [
    {
      "id": "01",
      "title": "Фундамент: модули геометрии машин, бюджет, данные ядра",
      "requirements": [
        "R01",
        "R03i",
        "R04i"
      ],
      "blockedBy": [],
      "wave": 1,
      "zone": [
        "src/world/fleet.js",
        "src/world/fleet/",
        "src/core/fleet.js",
        "tests/core/fleet.test.mjs",
        "tests/tools/",
        "tools/fleet-stats.mjs",
        "package.json",
        ".autopilot/2026-11-28-wave-17-cars--wip/baseline.md"
      ],
      "review": "да — фундамент",
      "model": "сильная",
      "status": "pending",
      "retries": 0,
      "repairs": 0
    },
    {
      "id": "02",
      "title": "Колёса, краска, свет и побитые машины",
      "requirements": [
        "R01",
        "R02",
        "R03i",
        "R04i"
      ],
      "blockedBy": [
        "01"
      ],
      "wave": 2,
      "zone": [
        "src/world/fleet/wheels.js",
        "src/world/fleet/wear.js",
        "src/world/fleet/surfaces.js",
        "tests/tools/golden/wheels.json",
        "tests/tools/fleet-wear.test.mjs"
      ],
      "review": "нет",
      "model": "обычная",
      "status": "pending",
      "retries": 0,
      "repairs": 0
    },
    {
      "id": "03",
      "title": "Кузов: прозрачные стёкла, салон, мелочи и силуэты",
      "requirements": [
        "R01",
        "R02",
        "R03i",
        "R04i",
        "G01",
        "G03"
      ],
      "blockedBy": [
        "01"
      ],
      "wave": 2,
      "zone": [
        "src/world/fleet/bodies/",
        "src/world/fleet/car.js",
        "src/world/fleet/mesher.js",
        "src/world/fleet/interior.js",
        "src/world/fleet/details.js",
        "src/core/fleet.js",
        "tests/core/fleet.test.mjs",
        "tests/tools/golden/body.json",
        "tests/tools/fleet-body.test.mjs"
      ],
      "review": "нет",
      "model": "сильная",
      "status": "pending",
      "retries": 0,
      "repairs": 0
    },
    {
      "id": "04",
      "title": "Коллайдер по габариту модели",
      "requirements": [
        "G02",
        "R03i",
        "R06i"
      ],
      "blockedBy": [
        "01"
      ],
      "wave": 2,
      "zone": [
        "src/core/mapgen.js",
        "src/world/level.js",
        "src/world/details.js",
        "src/world/mapbuild.js",
        "tests/core/mapgen.test.mjs",
        "tests/core/routes.test.mjs",
        "tests/core/fixtures/",
        "tests/tools/fleet-fit.test.mjs"
      ],
      "review": "нет",
      "model": "сильная",
      "status": "pending",
      "retries": 0,
      "repairs": 0
    },
    {
      "id": "05",
      "title": "Выпуск 1.7.0",
      "requirements": [
        "R05i",
        "R06i"
      ],
      "blockedBy": [
        "02",
        "03",
        "04"
      ],
      "wave": 3,
      "zone": [
        "src/core/releases.js",
        "CHANGELOG.md",
        "RELEASE_NOTES.md",
        "README.md",
        "package.json",
        "package-lock.json",
        "tests/core/releases.test.mjs"
      ],
      "review": "нет",
      "model": "обычная",
      "status": "pending",
      "retries": 0,
      "repairs": 0
    }
  ],
  "tests": null,
  "debt": {
    "placeholders": [],
    "assumptions": [
      "R01/R04i: по вызовам допуск +1 на клетку с машиной (прозрачное стекло — отдельный материал; «Квартал» +7, «Ночь» +8 из ~390, не больше +2 %), треугольники не выше нынешних",
      "R02.6: «разбитые» и «сгоревшие» — одно состояние машины (burnt), как в прошлой волне",
      "G02: высота коллайдера машины 0.9 м не меняется; пули и игрок проходят сквозь крыши и стёкла выше неё — вне рамок",
      "G03: порог различимости Model 3/S/X/Y — 0.10 м по длине или высоте и 3 % среднего расхождения боковых профилей"
    ],
    "emptyEnv": []
  },
  "additions": [],
  "coverage": {
    "found": 5,
    "fixed": 5,
    "deferred": 0,
    "items": []
  },
  "concerns": [],
  "blind": null,
  "beats": [
    "2026-11-28T20:11:08+01:00",
    "2026-11-28T20:11:27+01:00",
    "2026-11-28T20:12:17+01:00",
    "2026-11-28T20:12:35+01:00",
    "2026-11-28T20:14:20+01:00",
    "2026-11-28T20:14:21+01:00",
    "2026-11-28T20:35:08+01:00",
    "2026-11-28T20:35:09+01:00",
    "2026-11-28T20:35:11+01:00",
    "2026-11-28T20:38:06+01:00",
    "2026-11-28T20:38:07+01:00",
    "2026-11-28T20:38:08+01:00"
  ],
  "rev": 18,
  "waiting": null,
  "waits": [
    {
      "kind": "briefing",
      "from": "2026-11-28T20:12:35+01:00",
      "to": "2026-11-28T20:14:20+01:00"
    }
  ],
  "log": [
    {
      "t": "2026-11-28T20:11:08+01:00",
      "k": "init"
    },
    {
      "t": "2026-11-28T20:11:27+01:00",
      "k": "stage",
      "id": "manifest",
      "act": "start"
    },
    {
      "t": "2026-11-28T20:12:35+01:00",
      "k": "stage",
      "id": "briefing",
      "act": "start"
    },
    {
      "t": "2026-11-28T20:12:35+01:00",
      "k": "ask",
      "kind": "briefing",
      "note": "четыре вопроса — что оптимизировать, какой транспорт, какие детали, взять ли старые недочёты машин"
    },
    {
      "t": "2026-11-28T20:14:20+01:00",
      "k": "answered",
      "kind": "briefing"
    },
    {
      "t": "2026-11-28T20:14:21+01:00",
      "k": "gate",
      "g": "G1",
      "ok": false,
      "open": 9,
      "total": 9
    },
    {
      "t": "2026-11-28T20:14:21+01:00",
      "k": "stage",
      "id": "spec",
      "act": "start"
    },
    {
      "t": "2026-11-28T20:14:21+01:00",
      "k": "gate",
      "g": "G1",
      "ok": true,
      "open": 0,
      "total": 9
    },
    {
      "t": "2026-11-28T20:35:08+01:00",
      "k": "add",
      "key": "debt.assumptions",
      "n": 4
    },
    {
      "t": "2026-11-28T20:35:09+01:00",
      "k": "gate",
      "g": "G2",
      "ok": true,
      "found": 5,
      "fixed": 5,
      "deferred": 0
    },
    {
      "t": "2026-11-28T20:35:11+01:00",
      "k": "stage",
      "id": "plan",
      "act": "start"
    },
    {
      "t": "2026-11-28T20:38:06+01:00",
      "k": "tier",
      "v": "T2"
    },
    {
      "t": "2026-11-28T20:38:07+01:00",
      "k": "tickets",
      "n": 5
    },
    {
      "t": "2026-11-28T20:38:08+01:00",
      "k": "gate",
      "g": "G3",
      "ok": true,
      "problems": 0
    }
  ],
  "reqList": [
    {
      "id": "R01",
      "text": "«optimize the cars 3d view»",
      "status": "in-ticket"
    },
    {
      "id": "R02",
      "text": "«process all the detales»",
      "status": "in-ticket"
    },
    {
      "id": "R03i",
      "text": "(подразумевается) машины ведут себя в бою, как раньше",
      "status": "in-ticket"
    },
    {
      "id": "R04i",
      "text": "(подразумевается) игра не становится тяжелее",
      "status": "in-ticket"
    },
    {
      "id": "R05i",
      "text": "(подразумевается) выпуск получает номер версии и запись",
      "status": "in-ticket"
    },
    {
      "id": "R06i",
      "text": "(подразумевается) всё то же на десяти картах, в dist/game.html и без assets/",
      "status": "in-ticket"
    },
    {
      "id": "G01",
      "text": "«стёкла непрозрачные, салон виден только у открытых и сгоревших» (недостаток прошлой сборки)",
      "status": "in-ticket"
    },
    {
      "id": "G02",
      "text": "«у Model 3/Y и Cyber3 кузов выступает за коллайдер на 0.2–0.25 м, и там пули и игрок проходят сквозь бампер» (недостаток прошлой сборки)",
      "status": "in-ticket"
    },
    {
      "id": "G03",
      "text": "«Model 3/S/X/Y сбоку похожи» (недостаток прошлой сборки)",
      "status": "in-ticket"
    }
  ],
  "gates": {
    "G1": {
      "ok": true,
      "at": "2026-11-28T20:14:21+01:00",
      "open": 0,
      "total": 9
    },
    "G2": {
      "ok": true,
      "at": "2026-11-28T20:35:09+01:00",
      "found": 5,
      "fixed": 5,
      "deferred": 0
    },
    "G3": {
      "ok": true,
      "at": "2026-11-28T20:38:08+01:00",
      "problems": 0
    }
  },
  "result": null
}
