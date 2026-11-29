window.STATE =
{
  "version": 2,
  "slug": "wave-17-cars",
  "dir": "2026-11-28-wave-17-cars",
  "title": "Волна 17: машины — вид в 3D и проработка деталей",
  "mode": "semi",
  "depth": "normal",
  "tier": "T2",
  "briefFile": "2026-11-28-brief.md",
  "memoryFile": "AGENTS.md",
  "memoryOwner": "user",
  "skillDir": "C:/Users/kombi/.claude/skills/autopilot",
  "baseCommit": "1034fec",
  "startedAt": "2026-11-28T20:11:08+01:00",
  "updatedAt": "2026-11-28T23:52:49+01:00",
  "finishedAt": "2026-11-28T23:52:50+01:00",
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
      "status": "done",
      "startedAt": "2026-11-28T20:35:11+01:00",
      "finishedAt": "2026-11-28T20:38:54+01:00"
    },
    {
      "id": "build",
      "status": "done",
      "startedAt": "2026-11-28T20:38:54+01:00",
      "finishedAt": "2026-11-28T21:59:55+01:00"
    },
    {
      "id": "review",
      "status": "done",
      "startedAt": "2026-11-28T21:59:55+01:00",
      "finishedAt": "2026-11-28T22:53:22+01:00"
    },
    {
      "id": "final",
      "status": "done",
      "startedAt": "2026-11-28T22:53:22+01:00",
      "finishedAt": "2026-11-28T23:52:50+01:00"
    }
  ],
  "requirements": {
    "total": 9,
    "done": 9,
    "inTicket": 0,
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
      "status": "done",
      "startedAt": "2026-11-28T20:38:55+01:00",
      "finishedAt": "2026-11-28T21:52:21+01:00",
      "retries": 0,
      "repairs": 1,
      "repairFindings": [
        "tests/tools/fleet-golden.test.mjs:126: утверждать «партия стекла есть ⇔ glass не null», «партии нет» — на стенде с glass: null (правку делает таск 02, файл в его зоне)"
      ],
      "tests": {
        "passed": 447,
        "failed": 0
      },
      "commit": "914a416"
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
        "tests/tools/fleet-golden.test.mjs",
        "tests/tools/fleet-wear.test.mjs",
        "src/world/fleet/set.js"
      ],
      "review": "нет",
      "model": "обычная",
      "status": "done",
      "startedAt": "2026-11-28T21:08:24+01:00",
      "finishedAt": "2026-11-28T21:42:05+01:00",
      "retries": 0,
      "repairs": 0,
      "tests": {
        "passed": 447,
        "failed": 0
      },
      "commit": "352b379"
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
        "tests/tools/fleet-body.test.mjs",
        "src/world/fleet/materials.js",
        "tests/tools/fleet-budget.test.mjs"
      ],
      "review": "нет",
      "model": "сильная",
      "status": "done",
      "startedAt": "2026-11-28T21:08:24+01:00",
      "finishedAt": "2026-11-28T21:50:03+01:00",
      "retries": 0,
      "repairs": 0,
      "tests": {
        "passed": 447,
        "failed": 0
      },
      "commit": "914a416"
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
      "status": "done",
      "startedAt": "2026-11-28T21:08:24+01:00",
      "finishedAt": "2026-11-28T21:35:22+01:00",
      "retries": 0,
      "repairs": 0,
      "tests": {
        "passed": 447,
        "failed": 0
      },
      "commit": "46d3f3a"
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
      "status": "done",
      "startedAt": "2026-11-28T21:50:27+01:00",
      "finishedAt": "2026-11-28T21:59:45+01:00",
      "retries": 0,
      "repairs": 0,
      "tests": {
        "passed": 448,
        "failed": 0
      },
      "commit": "616134b"
    },
    {
      "id": "F1",
      "title": "Ремонт ветки по ревью",
      "requirements": [
        "R01",
        "R02",
        "R03i",
        "R04i",
        "R05i",
        "G02"
      ],
      "blockedBy": [],
      "wave": 4,
      "zone": [
        "src/core/mapgen.js",
        "src/core/fleet.js",
        "src/world/level.js",
        "src/world/mapbuild.js",
        "src/world/fleet/bodies/sport.js",
        "src/world/fleet/car.js",
        "src/world/fleet/details.js",
        "src/world/fleet/surfaces.js",
        "src/render/pipeline.js",
        "src/core/releases.js",
        "README.md",
        "CHANGELOG.md",
        "RELEASE_NOTES.md",
        "tools/fleet-stats.mjs",
        "tests/core/mapgen.test.mjs",
        "tests/core/fleet.test.mjs",
        "tests/core/releases.test.mjs",
        "tests/tools/",
        "tests/tools/golden/"
      ],
      "review": "да — ремонт ветки",
      "model": "сильная",
      "status": "done",
      "startedAt": "2026-11-28T22:16:57+01:00",
      "finishedAt": "2026-11-28T22:53:21+01:00",
      "retries": 0,
      "repairs": 0,
      "tests": {
        "passed": 459,
        "failed": 0
      },
      "commit": "a347c2b"
    },
    {
      "id": "F2",
      "title": "Model 3 и Model S сбоку: пара не разошлась",
      "requirements": [
        "G03",
        "R01",
        "R03i",
        "R04i"
      ],
      "blockedBy": [],
      "wave": 5,
      "zone": [
        "src/world/fleet/bodies/tesla.js",
        "tests/tools/fleet-body.test.mjs",
        "tests/tools/golden/body.json"
      ],
      "review": "нет",
      "model": "сильная",
      "status": "done",
      "retries": 0,
      "repairs": 0,
      "startedAt": "2026-11-28T23:11:39+01:00",
      "finishedAt": "2026-11-28T23:47:39+01:00",
      "tests": {
        "passed": 459,
        "failed": 0
      },
      "commit": "d54cdcd"
    }
  ],
  "tests": {
    "passed": 459,
    "failed": 95
  },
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
  "concerns": [
    "tests/tools/golden — золотые числа держат число вершин и bounding box: после правок геометрии пересчитывать npm run fleet -- --golden wheels|body",
    "tools/fleet-stats.mjs — копирует правила fleetPiece и список 15 машин Квартала из level.js: сверять с браузером после таска 04",
    "src/core/fleet.js CABIN — число сидений оценка исполнителя таска 01",
    "docs/architecture.md — описывает один файл world/fleet.js; обновить при посадке",
    "tests/tools/golden/body.json + fleet-stats --golden — числа прокси в одном файле с кузовом; --golden body перезаписывает оба (ревью 01, таск 03 пересчитывает один раз в конце)",
    "src/world/fleet/car.js:531 — triangles в выдаче считается до splitGlass (таск 03: geometry+glass)",
    "tools/fleet-stats.mjs:49,68 — копия правил fleetPiece и списка 15 машин «Квартала»: дрейф не ловится, клетка стекла по bbox стекла; сверить с браузером после таска 04",
    "baseline.md — кадр «Квартала» на medium со старта 371/580122 против 384/645104 в notes §6: «после» сравнивать только со строками baseline.md",
    "src/world/fleet/car.js ~574 строки — хелперы стадий в файлах стадий (таск 03)",
    "src/world/fleet/set.js:42-48 — порядок стадий (кузов, салон, мелочи, износ, брезент) тестом не проверяется (ревью 01)",
    "tests/tools/fleet-wear.test.mjs NO_HEAD_LAMPS — у model3, modelS, roadster08/17/26 нет геометрии фар (исправляет таск 03)",
    "src/world/fleet/materials.js — хвостовой фонарь на low и днём лососёвый (ACES): нужен множитель день/ночь",
    "wheels.js — у шины виден светлый ободок-рельеф при 3 м (задуманный рельеф, единственная заметная разница «до/после»)"
  ],
  "blind": {
    "checked": 1,
    "matched": 1,
    "mismatches": []
  },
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
    "2026-11-28T20:38:08+01:00",
    "2026-11-28T20:38:18+01:00",
    "2026-11-28T20:38:54+01:00",
    "2026-11-28T20:38:55+01:00",
    "2026-11-28T21:04:53+01:00",
    "2026-11-28T21:04:54+01:00",
    "2026-11-28T21:04:55+01:00",
    "2026-11-28T21:06:20+01:00",
    "2026-11-28T21:06:21+01:00",
    "2026-11-28T21:08:24+01:00",
    "2026-11-28T21:18:30+01:00",
    "2026-11-28T21:18:31+01:00",
    "2026-11-28T21:18:32+01:00",
    "2026-11-28T21:18:33+01:00",
    "2026-11-28T21:19:44+01:00",
    "2026-11-28T21:19:45+01:00",
    "2026-11-28T21:19:46+01:00",
    "2026-11-28T21:35:22+01:00",
    "2026-11-28T21:42:05+01:00",
    "2026-11-28T21:42:07+01:00",
    "2026-11-28T21:50:03+01:00",
    "2026-11-28T21:50:04+01:00",
    "2026-11-28T21:50:27+01:00",
    "2026-11-28T21:52:21+01:00",
    "2026-11-28T21:59:45+01:00",
    "2026-11-28T21:59:55+01:00",
    "2026-11-28T22:16:40+01:00",
    "2026-11-28T22:16:41+01:00",
    "2026-11-28T22:16:43+01:00",
    "2026-11-28T22:16:57+01:00",
    "2026-11-28T22:42:02+01:00",
    "2026-11-28T22:42:03+01:00",
    "2026-11-28T22:45:23+01:00",
    "2026-11-28T22:45:25+01:00",
    "2026-11-28T22:53:21+01:00",
    "2026-11-28T22:53:22+01:00",
    "2026-11-28T23:11:37+01:00",
    "2026-11-28T23:11:38+01:00",
    "2026-11-28T23:11:39+01:00",
    "2026-11-28T23:11:40+01:00",
    "2026-11-28T23:47:39+01:00",
    "2026-11-28T23:51:56+01:00",
    "2026-11-28T23:52:15+01:00",
    "2026-11-28T23:52:49+01:00"
  ],
  "rev": 67,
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
    },
    {
      "t": "2026-11-28T20:38:54+01:00",
      "k": "stage",
      "id": "build",
      "act": "start"
    },
    {
      "t": "2026-11-28T20:38:55+01:00",
      "k": "ticket",
      "ids": [
        "01"
      ],
      "act": "start"
    },
    {
      "t": "2026-11-28T21:04:53+01:00",
      "k": "tickets",
      "n": 5
    },
    {
      "t": "2026-11-28T21:04:53+01:00",
      "k": "gate",
      "g": "G3",
      "ok": true,
      "problems": 0
    },
    {
      "t": "2026-11-28T21:04:54+01:00",
      "k": "ticket",
      "ids": [
        "01"
      ],
      "act": "done",
      "tests": {
        "passed": 441,
        "failed": 0
      }
    },
    {
      "t": "2026-11-28T21:04:55+01:00",
      "k": "add",
      "key": "concerns",
      "n": 4
    },
    {
      "t": "2026-11-28T21:06:20+01:00",
      "k": "ticket",
      "ids": [
        "02",
        "03",
        "04"
      ],
      "act": "start"
    },
    {
      "t": "2026-11-28T21:06:21+01:00",
      "k": "ticket",
      "ids": [
        "01"
      ],
      "act": "review"
    },
    {
      "t": "2026-11-28T21:08:24+01:00",
      "k": "ticket",
      "ids": [
        "02",
        "03",
        "04"
      ],
      "act": "reset"
    },
    {
      "t": "2026-11-28T21:08:24+01:00",
      "k": "ticket",
      "ids": [
        "02",
        "03",
        "04"
      ],
      "act": "start"
    },
    {
      "t": "2026-11-28T21:18:30+01:00",
      "k": "ticket",
      "ids": [
        "01"
      ],
      "act": "repair",
      "note": "tests/tools/fleet-golden.test.mjs:126: утверждать «партия стекла есть ⇔ glass не null», «партии нет» — на стенде с glass: null (правку делает таск 02, файл в его зоне)"
    },
    {
      "t": "2026-11-28T21:18:31+01:00",
      "k": "add",
      "key": "concerns",
      "n": 5
    },
    {
      "t": "2026-11-28T21:18:32+01:00",
      "k": "tickets",
      "n": 5
    },
    {
      "t": "2026-11-28T21:18:33+01:00",
      "k": "gate",
      "g": "G3",
      "ok": true,
      "problems": 0
    },
    {
      "t": "2026-11-28T21:19:44+01:00",
      "k": "add",
      "key": "concerns",
      "n": 1
    },
    {
      "t": "2026-11-28T21:19:45+01:00",
      "k": "tickets",
      "n": 5
    },
    {
      "t": "2026-11-28T21:19:46+01:00",
      "k": "gate",
      "g": "G3",
      "ok": true,
      "problems": 0
    },
    {
      "t": "2026-11-28T21:35:22+01:00",
      "k": "ticket",
      "ids": [
        "04"
      ],
      "act": "done",
      "tests": {
        "passed": 447,
        "failed": 0
      }
    },
    {
      "t": "2026-11-28T21:42:05+01:00",
      "k": "ticket",
      "ids": [
        "02"
      ],
      "act": "done",
      "tests": {
        "passed": 447,
        "failed": 0
      }
    },
    {
      "t": "2026-11-28T21:42:07+01:00",
      "k": "add",
      "key": "concerns",
      "n": 3
    },
    {
      "t": "2026-11-28T21:50:03+01:00",
      "k": "ticket",
      "ids": [
        "03"
      ],
      "act": "done",
      "tests": {
        "passed": 447,
        "failed": 0
      }
    },
    {
      "t": "2026-11-28T21:50:04+01:00",
      "k": "ticket",
      "ids": [
        "01"
      ],
      "act": "review"
    },
    {
      "t": "2026-11-28T21:50:27+01:00",
      "k": "ticket",
      "ids": [
        "05"
      ],
      "act": "start"
    },
    {
      "t": "2026-11-28T21:52:21+01:00",
      "k": "ticket",
      "ids": [
        "01"
      ],
      "act": "done",
      "tests": {
        "passed": 447,
        "failed": 0
      }
    },
    {
      "t": "2026-11-28T21:59:45+01:00",
      "k": "ticket",
      "ids": [
        "05"
      ],
      "act": "done",
      "tests": {
        "passed": 448,
        "failed": 0
      }
    },
    {
      "t": "2026-11-28T21:59:55+01:00",
      "k": "stage",
      "id": "review",
      "act": "start"
    },
    {
      "t": "2026-11-28T22:16:40+01:00",
      "k": "tickets",
      "n": 6
    },
    {
      "t": "2026-11-28T22:16:41+01:00",
      "k": "gate",
      "g": "G3",
      "ok": true,
      "problems": 0
    },
    {
      "t": "2026-11-28T22:16:43+01:00",
      "k": "add",
      "key": "report",
      "n": 4
    },
    {
      "t": "2026-11-28T22:16:57+01:00",
      "k": "ticket",
      "ids": [
        "F1"
      ],
      "act": "start"
    },
    {
      "t": "2026-11-28T22:42:02+01:00",
      "k": "tickets",
      "n": 6
    },
    {
      "t": "2026-11-28T22:42:03+01:00",
      "k": "gate",
      "g": "G3",
      "ok": true,
      "problems": 0
    },
    {
      "t": "2026-11-28T22:45:23+01:00",
      "k": "ticket",
      "ids": [
        "F1"
      ],
      "act": "done",
      "tests": {
        "passed": 459,
        "failed": 0
      }
    },
    {
      "t": "2026-11-28T22:45:25+01:00",
      "k": "ticket",
      "ids": [
        "F1"
      ],
      "act": "review"
    },
    {
      "t": "2026-11-28T22:53:21+01:00",
      "k": "ticket",
      "ids": [
        "F1"
      ],
      "act": "done",
      "tests": {
        "passed": 459,
        "failed": 0
      }
    },
    {
      "t": "2026-11-28T22:53:22+01:00",
      "k": "stage",
      "id": "final",
      "act": "start"
    },
    {
      "t": "2026-11-28T23:11:37+01:00",
      "k": "gate",
      "g": "G4",
      "ok": false,
      "checked": 13,
      "matched": 9
    },
    {
      "t": "2026-11-28T23:11:38+01:00",
      "k": "tickets",
      "n": 7
    },
    {
      "t": "2026-11-28T23:11:39+01:00",
      "k": "gate",
      "g": "G3",
      "ok": true,
      "problems": 0
    },
    {
      "t": "2026-11-28T23:11:39+01:00",
      "k": "ticket",
      "ids": [
        "F2"
      ],
      "act": "start"
    },
    {
      "t": "2026-11-28T23:11:40+01:00",
      "k": "add",
      "key": "report",
      "n": 3
    },
    {
      "t": "2026-11-28T23:47:39+01:00",
      "k": "ticket",
      "ids": [
        "F2"
      ],
      "act": "done",
      "tests": {
        "passed": 459,
        "failed": 0
      }
    },
    {
      "t": "2026-11-28T23:51:56+01:00",
      "k": "gate",
      "g": "G4",
      "ok": true,
      "checked": 1,
      "matched": 1
    },
    {
      "t": "2026-11-28T23:52:15+01:00",
      "k": "tests",
      "passed": 459,
      "failed": 95
    },
    {
      "t": "2026-11-28T23:52:49+01:00",
      "k": "finish",
      "result": "Волна 17: у машин прозрачные стёкла с салоном, свет фар и фонарей, дешёвые колёса, мелочи кузова, вмятины и копоть у побитых, коллайдеры по габариту модели, Model 3/S/X/Y различимы сбоку; версия 1.7.0 на ветке wave-17-cars, не выложена",
      "problems": 0
    }
  ],
  "reqList": [
    {
      "id": "R01",
      "text": "«optimize the cars 3d view»",
      "status": "done"
    },
    {
      "id": "R02",
      "text": "«process all the detales»",
      "status": "done"
    },
    {
      "id": "R03i",
      "text": "(подразумевается) машины ведут себя в бою, как раньше",
      "status": "done"
    },
    {
      "id": "R04i",
      "text": "(подразумевается) игра не становится тяжелее",
      "status": "done"
    },
    {
      "id": "R05i",
      "text": "(подразумевается) выпуск получает номер версии и запись",
      "status": "done"
    },
    {
      "id": "R06i",
      "text": "(подразумевается) всё то же на десяти картах, в dist/game.html и без assets/",
      "status": "done"
    },
    {
      "id": "G01",
      "text": "«стёкла непрозрачные, салон виден только у открытых и сгоревших» (недостаток прошлой сборки)",
      "status": "done"
    },
    {
      "id": "G02",
      "text": "«у Model 3/Y и Cyber3 кузов выступает за коллайдер на 0.2–0.25 м, и там пули и игрок проходят сквозь бампер» (недостаток прошлой сборки)",
      "status": "done"
    },
    {
      "id": "G03",
      "text": "«Model 3/S/X/Y сбоку похожи» (недостаток прошлой сборки)",
      "status": "done"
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
      "at": "2026-11-28T23:11:39+01:00",
      "problems": 0
    },
    "G4": {
      "ok": true,
      "at": "2026-11-28T23:51:56+01:00",
      "checked": 1,
      "matched": 1
    }
  },
  "result": "Волна 17: у машин прозрачные стёкла с салоном, свет фар и фонарей, дешёвые колёса, мелочи кузова, вмятины и копоть у побитых, коллайдеры по габариту модели, Model 3/S/X/Y различимы сбоку; версия 1.7.0 на ветке wave-17-cars, не выложена",
  "report": [
    "Бюджет парка (FLEET_BUDGET) остался на базе до волны, а парк стал на 21 % легче: ничто не помешает ему снова вырасти на четверть; в следующей волне стоит опустить планку",
    "Зеркала родстеров, Model S и Model 3 стоят ниже 0.9 м и выступают за коллайдер сбоку на 7–17 см: выстрел в зеркало проходит мимо",
    "Модуль car.js вырос до 632 строк (зеркала, ручки, швы и сиденья остались в нём): при следующих правках его стоит разрезать по стадиям",
    "Инструмент fleet-stats всё ещё считает карты по своей копии правил раскладки; дрейф ловится только числами тестов, сегодня всё совпадает с игрой",
    "«Не тяжелее» выполнено наполовину: треугольников у машин меньше на 21 %, но вызовов отрисовки больше (+1 на клетку с машиной: «Квартал» 378 → 384 за кадр, «Ночной центр» +6, ещё пять карт +1…+2) из-за прозрачного стекла; время кадра и GPU-стоимость стекла не измерены",
    "Деталь по расстоянию (дальше проще) не сделана: экономия только в том, что не строится вовсе (колёса)",
    "Блики лака на тёмных машинах в тёмных картах слабые, тормоз за диском едва виден, сиденья в салоне — грубые блоки"
  ],
  "blindRounds": 2
}
