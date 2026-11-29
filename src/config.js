// Global constants, quality presets, persisted settings and UI strings.

export const MAP_HALF = 45;          // playable area is [-45, 45] on x and z
export const PHYSICS_HZ = 120;
export { PLAYER } from './core/rules.js';

// Three presets. The sun and three shadow cascades exist on all of them, only the
// shadow map size, ambient occlusion, render scale, particles and lens effects change.
// fleetLod (wave 18): how far from the camera a cell of parked vehicles keeps its near level, in metres: it goes to the far level
// past `far` and comes back inside `near` (core/fleet.js lodStep; the gap is the hysteresis). A cell is 30 m across.
export const QUALITY = {
  low:    { label: 'low',    renderScale: 0.75, shadow: 1024, ao: false, aoScale: 0,   bloom: false, smaa: true, msaa: 0, particles: 0.25, aniso: 4,  ca: 0,     shadowType: 'pcf', rays: 0,  raysStrength: 0,    fleetLod: { near: 16, far: 20 } },
  medium: { label: 'medium', renderScale: 1.0,  shadow: 2048, ao: true,  aoScale: 0.5, bloom: true,  smaa: true, msaa: 0, particles: 0.6,  aniso: 8,  ca: 0,     shadowType: 'pcf', rays: 8,  raysStrength: 0.36, fleetLod: { near: 22, far: 28 } },
  high:   { label: 'high',   renderScale: 1.0,  shadow: 4096, ao: true,  aoScale: 1,   bloom: true,  smaa: true, msaa: 4, particles: 1.0,  aniso: 16, ca: 0.012, shadowType: 'pcf', rays: 20, raysStrength: 0.42, fleetLod: { near: 28, far: 34 } },
};
export const QUALITY_ORDER = ['low', 'medium', 'high'];

// Wave 18: the graphics ladder (core/gpu.js GRAPHICS_STEPS). On the full step the quality is the one the player chose, the
// very same preset object. A step below takes the low quality whatever was chosen: lite without SMAA, safe also with the
// shadow maps at 512 (and, in the pipeline, without the composer: no ambient occlusion, bloom or light shafts at all).
export function qualityAt(step, name) {
  if (step === 'lite') return { ...QUALITY.low, smaa: false };
  if (step === 'safe') return { ...QUALITY.low, smaa: false, shadow: 512 };
  return QUALITY[name] || QUALITY.medium;
}

// Key bindings: what the game does (an action) and the physical keys that do it. The game asks
// for actions, never for keys, so a binding can change without touching the code that reads it.
// Codes are KeyboardEvent.code values plus Mouse0 (left button), Mouse1 (middle), Mouse2 (right).
// The mouse wheel is not an action: it always cycles weapons.
export const ACTIONS = [
  'forward', 'back', 'left', 'right', 'jump', 'sprint', 'crouch',
  'fire', 'aim', 'reload', 'lastWeapon', 'grenade',
  'slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6', 'slot7', 'slot8', 'slot9', 'slot10',
  'inventory', 'map',
];
export const DEFAULT_BINDINGS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC', 'ControlLeft'],
  fire: ['Mouse0'], aim: ['Mouse2'], reload: ['KeyR'], lastWeapon: ['KeyQ'], grenade: ['KeyG'],
  slot1: ['Digit1'], slot2: ['Digit2'], slot3: ['Digit3'], slot4: ['Digit4'], slot5: ['Digit5'],
  slot6: ['Digit6'], slot7: ['Digit7'], slot8: ['Digit8'], slot9: ['Digit9'], slot10: ['Digit0'],
  inventory: ['KeyI'], map: ['KeyM'],
};

/**
 * Bindings with every action present: saved ones win, missing ones come from the defaults. A default key that a saved
 * action already uses is not given to the missing one (an old save that put another action on the 0 key leaves the
 * tenth slot without a key rather than making one key do two things).
 */
export function mergeBindings(saved) {
  const taken = new Set();
  for (const a of ACTIONS) {
    const s = saved && saved[a];
    if (Array.isArray(s)) for (const c of s) if (typeof c === 'string') taken.add(c);
  }
  const out = {};
  for (const a of ACTIONS) {
    const s = saved && saved[a];
    out[a] = Array.isArray(s) ? s.filter((c) => typeof c === 'string') : DEFAULT_BINDINGS[a].filter((c) => !taken.has(c));
  }
  return out;
}

export const DEFAULT_SETTINGS = {
  sens: 1.0,
  fov: 78,
  volume: 0.7,
  quality: 'medium',
  sound: true,
  autoQuality: true,
  lang: 'ru',
  invertY: false,
  showFps: false,
  scans: true,
  bindings: null,      // filled by loadSettings from DEFAULT_BINDINGS and what was saved
  // ---- wave 11 settings (controls and screen)
  radarEnemies: 'fired', // enemies on the radar and the big map: 'fired' (just shot) or 'all' (every living one)
  padSens: 1.0,          // gamepad look speed, a multiplier of GAMEPAD.lookYaw / lookPitch
  padInvertY: false,
  padLayout: 'auto',     // gamepad button prompts: 'auto' (from the pad's name), 'xbox', 'playstation', 'nintendo'
  // ---- wave 12 settings (economy)
  // ---- wave 13 settings (weapons)
  // ---- wave 16 settings (touch play, core/touch.js)
  touchMode: 'auto',     // 'auto' (a phone or a tablet), 'on', 'off'; the page address (?touch, ?notouch) beats it
  touchSens: 1.0,        // look speed of the finger, a multiplier of TOUCH.lookRadPerPx
  qualityChosen: false,  // the player picked the quality himself: a touch device then stops starting on the light one
  scansChosen: false,    // the same for the photoscans (a touch device leaves them out until the player switches them on)
  // ---- wave 18 settings (graphics ladder, core/gpu.js)
  safe: false,           // "Safe graphics": start on the step with no post processing (the address ?safe and ?nosafe beat it)
};

const KEY = 'ruined-block-fps.settings.v1';

export function loadSettings() {
  const s = { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) Object.assign(s, JSON.parse(raw));
  } catch (e) { /* storage may be blocked */ }
  if (!QUALITY[s.quality]) s.quality = 'medium';
  s.bindings = mergeBindings(s.bindings);
  return s;
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------- strings
const STR = {
  ru: {
    title: 'ОПЕРАЦИЯ «ПЕПЕЛ»',
    subtitle: 'Выживание в разрушенном квартале. Десять волн.',
    play: 'В бой',
    resume: 'Продолжить',
    restart: 'Начать заново',
    settings: 'Настройки',
    controls: 'Управление',
    toMenu: 'В главное меню',
    back: 'Назад',
    sens: 'Чувствительность мыши',
    fov: 'Угол обзора',
    volume: 'Громкость',
    quality: 'Качество графики',
    autoQuality: 'Автоматически снижать качество при низком FPS',
    language: 'Язык',
    invertY: 'Инвертировать мышь по вертикали',
    showFps: 'Показывать FPS (клавиша F3)',
    scans: 'Фотосканы текстур и моделей (применится после перезагрузки страницы)',
    loadModels: 'Загрузка моделей',
    soundOn: 'Звук включён',
    continueEndless: 'Продолжить в бесконечном режиме',
    endless: 'БЕСКОНЕЧНЫЙ РЕЖИМ',
    q_low: 'Низкое', q_medium: 'Среднее', q_high: 'Высокое',
    loading: 'Загрузка',
    loadTextures: 'Подготовка PBR-материалов',
    loadWorld: 'Сборка квартала',
    loadAudio: 'Подготовка звука',
    loadReady: 'Готово',
    clickToPlay: 'Нажми, чтобы вернуться в игру',
    paused: 'ПАУЗА',
    dead: 'ВЫ ПОГИБЛИ',
    victory: 'МИССИЯ ВЫПОЛНЕНА',
    victorySub: 'Квартал зачищен. Все десять волн отбиты.',
    deadSub: 'Враги взяли квартал под контроль.',
    stats: 'Итоги',
    score: 'Очки',
    kills: 'Убийства',
    headshots: 'В голову',
    accuracy: 'Точность',
    time: 'Время',
    wave: 'ВОЛНА',
    waveClear: 'ВОЛНА ОТБИТА',
    nextWave: 'Следующая волна через',
    enemiesLeft: 'Врагов',
    health: 'ЗДОРОВЬЕ',
    reload: 'Перезарядка',
    noAmmo: 'ПАТРОНЫ КОНЧИЛИСЬ',
    lowAmmo: 'Мало патронов',
    pickupHealth: 'Аптечка',
    pickupAmmo: 'Патроны',
    killfeedYou: 'Вы',
    headshot: 'В голову',
    streak: 'Серия',
    w_pistol: 'Пистолет P-9',
    w_rifle: 'Автомат AR-7',
    w_shotgun: 'Дробовик S-12',
    e_grunt: 'Рядовой',
    e_rusher: 'Штурмовик',
    e_heavy: 'Тяжёлый',
    e_scooterRider: 'Самокатчик',
    e_skater: 'Скейтер',
    e_biker: 'Мотоциклист',
    e_bossBiker: 'Главарь',
    e_bossCommander: 'Командир',
    barrel: 'Бочка',
    ctl_move: 'Движение', ctl_look: 'Обзор', ctl_jump: 'Прыжок', ctl_sprint: 'Бег',
    ctl_crouch: 'Присесть', ctl_fire: 'Огонь', ctl_aim: 'Прицелиться', ctl_reload: 'Перезарядка',
    ctl_switch: 'Сменить оружие', ctl_pause: 'Пауза', ctl_fps: 'Счётчик FPS',
    k_look: 'Мышь',
    hintStart: 'Нажми, чтобы играть. Esc ставит паузу, кнопка «Продолжить» возвращает в бой. F3 показывает FPS.',
    webglFail: 'Нужен современный браузер с поддержкой WebGL 2. Включите аппаратное ускорение.',
    fpsLabel: 'FPS',
    qualityDropped: 'Качество снижено до',

    // ---- wave 11: controls and screen
    radarEnemies: 'Враги на карте',
    re_fired: 'Только стрелявшие', re_all: 'Все живые',
    padSens: 'Чувствительность геймпада',
    padInvertY: 'Инвертировать геймпад по вертикали',
    padLayout: 'Подписи кнопок геймпада',
    pl_auto: 'Автоматически',
    keysBtn: 'Клавиши',
    keysTitle: 'Клавиши',
    keysHint: 'Нажмите на ячейку, затем клавишу или кнопку мыши. Esc отменяет, Backspace очищает ячейку. Клавиша, занятая другим действием, переходит сюда.',
    keysPress: 'Нажмите…',
    keysReset: 'Сбросить по умолчанию',
    keysNone: '—',
    act_forward: 'Вперёд', act_back: 'Назад', act_left: 'Влево', act_right: 'Вправо',
    act_jump: 'Прыжок', act_sprint: 'Бег', act_crouch: 'Присесть', act_fire: 'Огонь', act_aim: 'Прицелиться',
    act_reload: 'Перезарядка', act_lastWeapon: 'Прошлое оружие', act_grenade: 'Граната',
    act_slot: 'Слот {n}', act_inventory: 'Инвентарь', act_map: 'Карта',
    kn_space: 'Пробел', kn_mouse0: 'ЛКМ', kn_mouse1: 'СКМ', kn_mouse2: 'ПКМ', kn_mouse: 'Мышь {n}',
    kn_rshift: 'Пр. Shift', kn_rctrl: 'Пр. Ctrl', kn_ralt: 'Пр. Alt',
    k_wheel: 'колесо',
    ctl_map: 'Карта',
    pad_lstick: 'левый стик', pad_rstick: 'правый стик',
    padUnsupported: 'Геймпад не поддерживается в этом браузере',
    mapClose: 'закрыть', mapNorth: 'С', mapYou: 'Вы',

    // ---- wave 12: economy
    moneyFmt: '{n} $',
    money: 'Деньги',
    deaths: 'Смерти',
    shop: 'МАГАЗИН',
    shopSub: 'Волна {n} отбита. Игра на паузе, пока вы в магазине.',
    shopEarned: 'Заработано за волну',
    earnKills: 'Убийства',
    earnReward: 'Награда за волну',
    earnHeads: 'Бонус за попадания в голову',
    earnFlawless: 'Без единой царапины',
    earnTotal: 'Итого',
    shopWeapons: 'Оружие',
    shopGear: 'Снаряжение',
    buyFor: 'Купить · {p}',
    upgradeFor: 'Улучшить · {p}',
    maxed: 'Максимум',
    levelShort: 'ур. {n}/{m}',
    statDamage: 'урон',
    statMag: 'магазин',
    statReload: 'перезарядка',
    secs: '{n} с',
    grenades: 'Гранаты',
    grenadeBuy: 'Граната · {p}',
    armor: 'Бронежилет',
    armorHud: 'БРОНЯ',
    armorInfo: 'Принимает {p}% урона на себя, пока цел. Восстанавливается в каждом магазине.',
    armorBuy: 'Бронежилет {n} ед. · {p}',
    armorNone: 'нет',
    refill: 'Пополнить патроны · бесплатно',
    refillUsed: 'Патроны уже пополнены',
    refillFull: 'Патронов хватает',
    toBattle: 'В бой · волна {n}',
    notEnough: 'Не хватает денег',
    bought: 'Куплено: {x}',
    upgraded: '{x}: уровень {n}',
    refilled: 'Патроны пополнены',
    inventory: 'ИНВЕНТАРЬ',
    invClose: '{k} · закрыть',
    invCloseTouch: '× закрыть',
    reviveAt: 'Возродиться на волне {n}',
    revived: 'Попытка {n}',

    // ---- wave 13: weapons and grenades
    w_smg: 'Пистолет-пулемёт U-4',
    w_carbine: 'Боевая винтовка HR-12',
    w_sniper: 'Снайперская винтовка LR-4',
    w_lmg: 'Пулемёт LM-6',
    w_minigun: 'Миниган RG-6',
    w_flamer: 'Огнемёт FL-2',
    w_rocket: 'Ракетомёт RL-9',
    statRadius: 'радиус',
    grenade: 'Граната',
    statFuel: 'топливо',
    killFire: 'Пламя',
    ctl_grenade: 'Граната', ctl_inventory: 'Инвентарь',

    // ---- wave 14: the graphics card (the settings line, the F3 line, the hint in the main menu)
    gpuLabel: 'Видеокарта',
    gpuUnknown: 'неизвестно',
    gpuHintTitle: 'Игра идёт на встроенной видеокарте',
    gpuSoftTitle: 'Браузер рисует без видеокарты',
    gpuNow: 'Сейчас:',
    gpuSoftText: 'Включите аппаратное ускорение в настройках браузера (Chrome и Edge: «Настройки → Система → Использовать графическое ускорение»).',
    gpuHintClose: 'Понятно',
    // ---- wave 15: gpu
    gpuPick: 'Играть на видеокарте',
    gpuFast: 'быстрая',
    gpuWindows: 'по выбору Windows',
    gpuPauseOnly: 'Видеокарту можно менять в главном меню или на паузе.',
    gpuConfirm: 'Окно игры перезапустится на другой видеокарте, текущий бой будет потерян. Продолжить?',
    gpuRestarting: 'Окно перезапускается…',
    gpuFailed: 'Не удалось сменить видеокарту.',
    gpuOnlyOne: 'Игра запущена лаунчером, но в системе одна видеокарта: выбирать не из чего.',
    gpuTabNote: 'Браузер сам выбирает видеокарту, и страница на это повлиять не может. Выбрать её в игре можно, запустив игру лаунчером из папки игры: npm run play или play-windows.cmd. Второй путь: «Параметры → Система → Дисплей → Графика» в Windows.',
    // ---- wave 15: F2 (the main menu's hint: the launcher first, the game's own setting under it)
    gpuHintLauncher: 'Выбрать видеокарту можно в самой игре: запустите игру лаунчером из папки игры — npm run play или двойной щелчок по play-windows.cmd. Тогда в «Настройки → Видеокарта» появится список видеокарт, и окно перезапустится на выбранной.',
    gpuHintOther: 'Второй путь, без лаунчера: в Windows «Параметры → Система → Дисплей → Графика» задайте браузеру «Высокая производительность» (или «Высокопроизводительный процессор NVIDIA» в панели управления NVIDIA), затем перезапустите браузер.',
    gpuHintPick: 'Игра запущена лаунчером: выберите быструю видеокарту в «Настройки → Видеокарта», и окно игры перезапустится на ней.',
    gpuHintOpen: 'Выбрать видеокарту',

    // ---- wave 15: maps-switch
    mapLoading: 'Загрузка карты: {name}',
    map_block: 'Квартал',
    map_port: 'Порт',
    map_factory: 'Промзона',
    map_oldtown: 'Старый город',
    map_railyard: 'Сортировочная станция',
    map_airfield: 'Аэродром',
    map_winter: 'Зимний посёлок',
    map_night: 'Ночной центр',
    map_desert: 'Пустынная деревня',
    map_construction: 'Стройка',

    // ---- wave 14: main keys on the settings screen, the grenade tip of wave 1
    mainKeys: 'Главные клавиши',
    grenadeTip: '{key} — граната (×{n})',

    // ---- wave 14: riders and bosses in play (the banner line, the boss bar, the kill feed, the enemy bar)
    newEnemy: 'Новый противник',
    newEnemies: 'Новые противники',
    rk_scooterRider: 'самокатчики',
    rk_skater: 'скейтеры',
    rk_biker: 'мотоциклисты',
    rk_bikerGuard: 'мотоциклисты (охрана главаря)',
    boss: 'БОСС',
    bossDown: 'повержен',
    bossHint_bossBiker: 'на тяжёлом мотоцикле, с охраной',
    bossHint_bossCommander: 'тяжёлая броня, гранаты',
    feedDismount: 'сбит с транспорта',
    feedRam: 'наезд',
    v_scooter: 'Самокат',
    v_skate: 'Скейт',
    v_moto: 'Мотоцикл',
    v_heavyMoto: 'Тяжёлый мотоцикл',

    // ---- wave 15: map-ui
    mapHead: 'Карта: {name}',
    mapScale: '10 м',
    mapLegendRider: 'Ездок',
    mapLegendBoss: 'Босс',
    mapNext: 'Следующая карта: {name}',
    mapChooseH: 'Карта следующей волны',
    mapChooseHint: 'Выберите, где пройдёт волна {n}',
    mapDefault: 'выпала случайно',
    mapSelected: 'выбрана',
    toBattleMap: 'В бой: волна {n} — {name}',
    mapTheme_block: 'Городской квартал: две улицы, дома, баррикады',
    mapTheme_port: 'Причалы, контейнеры, краны и склады у воды',
    mapTheme_factory: 'Цеха, цистерны и трубопроводы промзоны',
    mapTheme_oldtown: 'Тесные улочки, лавки и площадь с фонтаном',
    mapTheme_railyard: 'Вагоны, пути и платформы сортировочной',
    mapTheme_airfield: 'Ангары, самолёты и диспетчерская вышка',
    mapTheme_winter: 'Заснеженный посёлок, ели и сугробы',
    mapTheme_night: 'Ночной центр: неон, фонари и дождь',
    mapTheme_desert: 'Глинобитные дома, пальмы и пыль',
    mapTheme_construction: 'Леса, арматура и недостроенные этажи',

    // ---- wave 16: waves (the map of every wave is random, the boss takes the wave down, the last enemy is marked)
    bossFellAll: 'Босс убит — остальные пали',
    lastEnemyHint: 'Последний враг отмечен на карте',

    // ---- wave 16: screens (a length in the shop card, the kill feed's line for a rocket)
    metres: '{n} м',
    killRocket: 'Ракета',

    // ---- wave 15: releases
    newsButton: 'Что нового',
    newsTitle: 'Что нового',
    newsKnown: 'Известные недочёты',
    newsEarlier: 'Прошлые версии',

    // ---- wave 16: touch play (phones and tablets): the setting, the screen to turn, the scheme of the touches
    touchMode: 'Сенсорное управление',
    tm_auto: 'Авто', tm_on: 'Вкл', tm_off: 'Выкл',
    touchSens: 'Чувствительность на сенсоре',
    invertYTouch: 'Инвертировать взгляд по вертикали',
    showFpsTouch: 'Показывать FPS',
    rotateTitle: 'Поверни телефон',
    rotateSub: 'Игра идёт в ландшафтной ориентации: держи телефон горизонтально',
    hintStartTouch: 'Нажми «В бой». Левым пальцем идёшь, правым смотришь, кнопки справа. Пауза — значок вверху.',
    tc_move: 'Слева внизу — джойстик (ходьба). Вытолкни до края — бег.',
    tc_look: 'Остальной экран — взгляд: веди пальцем. Второй палец тоже крутит камеру.',
    tc_fire: 'Большая кнопка справа — огонь, пока держишь. Не отпуская её, веди палец в сторону: камера поворачивается, стрельба идёт. Огонь и взгляд — одним пальцем.',
    tc_aim: 'Прицел и присед — переключатели: коснулся — вкл, ещё раз — выкл.',
    tc_jump: 'Прыжок, перезарядка, граната — свои кнопки.',
    tc_weapons: 'Стрелки у боезапаса — другое оружие; коснись боезапаса — слоты 1–0 и значок ≡ (инвентарь).',
    tc_map: 'Радар — большая карта (коснись). Значок вверху справа — пауза.',
    tb_fire: 'Огонь', tb_aim: 'Прицел', tb_jump: 'Прыжок', tb_crouch: 'Присед', tb_reload: 'Перезарядка', tb_grenade: 'Граната',
    tb_prev: 'Прошлое оружие', tb_next: 'Следующее оружие', tb_pause: 'Пауза',
    // ---- wave 18: a black frame and the graphics ladder, a lost context, a map that did not build, the ?debug panel
    safeGfx: 'Безопасная графика (без обработки кадра; для случая, когда мир чёрный)',
    gfxDowngraded: 'Графика упрощена: {reason}',
    gfx_black: 'чёрный кадр',
    gfx_contextlost: 'видеокарта сбросила графику',
    gfx_nofloat: 'видеокарта не рисует в буферы с плавающей точкой',
    ctxLostTitle: 'Видеокарта сбросила графику',
    ctxLostSub: 'Игра на паузе. Подождите: картинка вернётся сама. Если нет, перезагрузите страницу.',
    mapFailTitle: 'Карта не собралась',
    mapFailSub: 'Карта «{name}»: {reason}. Играем на карте «{block}».',
    startFailTitle: 'Игра не началась',
    startFailSub: 'Причина: {reason}. Перезагрузите страницу.',
    dbgTitle: 'Диагностика',
    dbgCopy: 'Скопировать отчёт',
    dbgCopied: 'Скопировано',
    dbgCopyFail: 'Не вышло: выделите текст и скопируйте вручную',
    dbgClose: 'Закрыть',
  },
  en: {
    title: 'OPERATION ASH',
    subtitle: 'Survive in a ruined city block. Ten waves.',
    play: 'Deploy',
    resume: 'Resume',
    restart: 'Restart',
    settings: 'Settings',
    controls: 'Controls',
    toMenu: 'Main menu',
    back: 'Back',
    sens: 'Mouse sensitivity',
    fov: 'Field of view',
    volume: 'Volume',
    quality: 'Graphics quality',
    autoQuality: 'Lower quality automatically when FPS is low',
    language: 'Language',
    invertY: 'Invert mouse Y',
    showFps: 'Show FPS (F3)',
    scans: 'Photoscanned textures and models (applies after the page reloads)',
    loadModels: 'Loading models',
    soundOn: 'Sound on',
    continueEndless: 'Continue in endless mode',
    endless: 'ENDLESS MODE',
    q_low: 'Low', q_medium: 'Medium', q_high: 'High',
    loading: 'Loading',
    loadTextures: 'Preparing PBR materials',
    loadWorld: 'Assembling the block',
    loadAudio: 'Preparing audio',
    loadReady: 'Ready',
    clickToPlay: 'Click to return to the game',
    paused: 'PAUSED',
    dead: 'YOU DIED',
    victory: 'MISSION COMPLETE',
    victorySub: 'The block is clear. All ten waves repelled.',
    deadSub: 'The enemy has taken the block.',
    stats: 'Summary',
    score: 'Score',
    kills: 'Kills',
    headshots: 'Headshots',
    accuracy: 'Accuracy',
    time: 'Time',
    wave: 'WAVE',
    waveClear: 'WAVE CLEARED',
    nextWave: 'Next wave in',
    enemiesLeft: 'Enemies',
    health: 'HEALTH',
    reload: 'Reloading',
    noAmmo: 'OUT OF AMMO',
    lowAmmo: 'Low ammo',
    pickupHealth: 'Medkit',
    pickupAmmo: 'Ammo',
    killfeedYou: 'You',
    headshot: 'Headshot',
    streak: 'Streak',
    w_pistol: 'P-9 Pistol',
    w_rifle: 'AR-7 Assault Rifle',
    w_shotgun: 'S-12 Shotgun',
    e_grunt: 'Grunt',
    e_rusher: 'Rusher',
    e_heavy: 'Heavy',
    e_scooterRider: 'Scooter rider',
    e_skater: 'Skater',
    e_biker: 'Biker',
    e_bossBiker: 'Gang leader',
    e_bossCommander: 'Commander',
    barrel: 'Barrel',
    ctl_move: 'Move', ctl_look: 'Look', ctl_jump: 'Jump', ctl_sprint: 'Sprint',
    ctl_crouch: 'Crouch', ctl_fire: 'Fire', ctl_aim: 'Aim down sights', ctl_reload: 'Reload',
    ctl_switch: 'Switch weapon', ctl_pause: 'Pause', ctl_fps: 'FPS counter',
    k_look: 'Mouse',
    hintStart: 'Click to play. Esc pauses, the Resume button returns to the fight. F3 shows FPS.',
    webglFail: 'A modern browser with WebGL 2 is required. Enable hardware acceleration.',
    fpsLabel: 'FPS',
    qualityDropped: 'Quality lowered to',

    // ---- wave 11: controls and screen
    radarEnemies: 'Enemies on the map',
    re_fired: 'Only those that fired', re_all: 'All living',
    padSens: 'Gamepad sensitivity',
    padInvertY: 'Invert gamepad Y',
    padLayout: 'Gamepad button prompts',
    pl_auto: 'Automatic',
    keysBtn: 'Key bindings',
    keysTitle: 'Key bindings',
    keysHint: 'Click a slot, then press a key or a mouse button. Esc cancels, Backspace clears the slot. A key used by another action moves here.',
    keysPress: 'Press…',
    keysReset: 'Reset to defaults',
    keysNone: '—',
    act_forward: 'Forward', act_back: 'Back', act_left: 'Left', act_right: 'Right',
    act_jump: 'Jump', act_sprint: 'Sprint', act_crouch: 'Crouch', act_fire: 'Fire', act_aim: 'Aim down sights',
    act_reload: 'Reload', act_lastWeapon: 'Last weapon', act_grenade: 'Grenade',
    act_slot: 'Slot {n}', act_inventory: 'Inventory', act_map: 'Map',
    kn_space: 'Space', kn_mouse0: 'LMB', kn_mouse1: 'MMB', kn_mouse2: 'RMB', kn_mouse: 'Mouse {n}',
    kn_rshift: 'R-Shift', kn_rctrl: 'R-Ctrl', kn_ralt: 'R-Alt',
    k_wheel: 'wheel',
    ctl_map: 'Map',
    pad_lstick: 'left stick', pad_rstick: 'right stick',
    padUnsupported: 'This controller is not supported in this browser',
    mapClose: 'close', mapNorth: 'N', mapYou: 'You',

    // ---- wave 12: economy
    moneyFmt: '${n}',
    money: 'Money',
    deaths: 'Deaths',
    shop: 'SHOP',
    shopSub: 'Wave {n} cleared. The game is paused while you shop.',
    shopEarned: 'Earned this wave',
    earnKills: 'Kills',
    earnReward: 'Stage reward',
    earnHeads: 'Headshot bonus',
    earnFlawless: 'Not a scratch',
    earnTotal: 'Total',
    shopWeapons: 'Weapons',
    shopGear: 'Equipment',
    buyFor: 'Buy · {p}',
    upgradeFor: 'Upgrade · {p}',
    maxed: 'Maxed out',
    levelShort: 'lv {n}/{m}',
    statDamage: 'damage',
    statMag: 'magazine',
    statReload: 'reload',
    secs: '{n} s',
    grenades: 'Grenades',
    grenadeBuy: 'Grenade · {p}',
    armor: 'Body armour',
    armorHud: 'ARMOUR',
    armorInfo: 'Takes {p}% of the damage while it lasts. Refilled at every shop.',
    armorBuy: 'Armour {n} pts · {p}',
    armorNone: 'none',
    refill: 'Refill ammo · free',
    refillUsed: 'Ammo already refilled',
    refillFull: 'Ammo is full',
    toBattle: 'To battle · wave {n}',
    notEnough: 'Not enough money',
    bought: 'Bought: {x}',
    upgraded: '{x}: level {n}',
    refilled: 'Ammo refilled',
    inventory: 'INVENTORY',
    invClose: '{k} · close',
    invCloseTouch: '× close',
    reviveAt: 'Revive at wave {n}',
    revived: 'Attempt {n}',

    // ---- wave 13: weapons and grenades
    w_smg: 'U-4 SMG',
    w_carbine: 'HR-12 Battle Rifle',
    w_sniper: 'LR-4 Sniper Rifle',
    w_lmg: 'LM-6 Machine Gun',
    w_minigun: 'RG-6 Minigun',
    w_flamer: 'FL-2 Flamethrower',
    w_rocket: 'RL-9 Rocket launcher',
    statRadius: 'radius',
    grenade: 'Grenade',
    statFuel: 'fuel',
    killFire: 'Flames',
    ctl_grenade: 'Grenade', ctl_inventory: 'Inventory',

    // ---- wave 14: the graphics card (the settings line, the F3 line, the hint in the main menu)
    gpuLabel: 'Graphics card',
    gpuUnknown: 'unknown',
    gpuHintTitle: 'The game runs on the integrated graphics',
    gpuSoftTitle: 'The browser draws without a graphics card',
    gpuNow: 'Now:',
    gpuSoftText: 'Turn on hardware acceleration in the browser settings (Chrome and Edge: "Settings → System → Use graphics acceleration").',
    gpuHintClose: 'Got it',
    // ---- wave 15: gpu
    gpuPick: 'Play on graphics card',
    gpuFast: 'fast',
    gpuWindows: 'Windows default',
    gpuPauseOnly: 'The graphics card can be changed in the main menu or on pause.',
    gpuConfirm: 'The game window will restart on another graphics card and the current fight will be lost. Continue?',
    gpuRestarting: 'The window is restarting…',
    gpuFailed: 'Could not change the graphics card.',
    gpuOnlyOne: 'The game runs through the launcher, but the system has one graphics card: nothing to choose from.',
    gpuTabNote: 'The browser picks the graphics card itself and a page cannot change that. To choose it in the game, start the game with the launcher from the game folder: npm run play or play-windows.cmd. The other way: "Settings → System → Display → Graphics" in Windows.',
    // ---- wave 15: F2 (the main menu's hint: the launcher first, the game's own setting under it)
    gpuHintLauncher: 'You can choose the graphics card in the game itself: start the game with the launcher from the game folder — npm run play, or double-click play-windows.cmd. "Settings → Graphics card" then lists the cards and the window restarts on the one you pick.',
    gpuHintOther: 'The other way, without the launcher: in Windows "Settings → System → Display → Graphics" set the browser to "High performance" (or "High-performance NVIDIA processor" in the NVIDIA Control Panel), then restart the browser.',
    gpuHintPick: 'The game runs through the launcher: pick the fast card in "Settings → Graphics card" and the game window restarts on it.',
    gpuHintOpen: 'Choose the card',

    // ---- wave 15: maps-switch
    mapLoading: 'Loading map: {name}',
    map_block: 'City Block',
    map_port: 'Port',
    map_factory: 'Industrial Zone',
    map_oldtown: 'Old Town',
    map_railyard: 'Railyard',
    map_airfield: 'Airfield',
    map_winter: 'Winter Village',
    map_night: 'Downtown at Night',
    map_desert: 'Desert Village',
    map_construction: 'Construction Site',

    // ---- wave 14: main keys on the settings screen, the grenade tip of wave 1
    mainKeys: 'Main keys',
    grenadeTip: '{key} — grenade (×{n})',

    // ---- wave 14: riders and bosses in play (the banner line, the boss bar, the kill feed, the enemy bar)
    newEnemy: 'New enemy',
    newEnemies: 'New enemies',
    rk_scooterRider: 'scooter riders',
    rk_skater: 'skaters',
    rk_biker: 'bikers',
    rk_bikerGuard: "bikers (the gang leader's guard)",
    boss: 'BOSS',
    bossDown: 'down',
    bossHint_bossBiker: 'on a heavy motorbike, with his guard',
    bossHint_bossCommander: 'heavy armour, grenades',
    feedDismount: 'knocked off',
    feedRam: 'ran you down',
    v_scooter: 'Scooter',
    v_skate: 'Skateboard',
    v_moto: 'Motorbike',
    v_heavyMoto: 'Heavy motorbike',

    // ---- wave 15: map-ui
    mapHead: 'Map: {name}',
    mapScale: '10 m',
    mapLegendRider: 'Rider',
    mapLegendBoss: 'Boss',
    mapNext: 'Next map: {name}',
    mapChooseH: 'Map of the next wave',
    mapChooseHint: 'Pick where wave {n} is fought',
    mapDefault: 'drawn at random',
    mapSelected: 'selected',
    toBattleMap: 'To battle: wave {n} — {name}',
    mapTheme_block: 'City block: two streets, houses, barricades',
    mapTheme_port: 'Quays, containers, cranes and warehouses by the water',
    mapTheme_factory: 'Workshops, tanks and pipelines of an industrial zone',
    mapTheme_oldtown: 'Narrow lanes, stalls and a square with a fountain',
    mapTheme_railyard: 'Wagons, tracks and platforms of a railyard',
    mapTheme_airfield: 'Hangars, planes and a control tower',
    mapTheme_winter: 'A snowed-in village, spruces and snowbanks',
    mapTheme_night: 'Downtown at night: neon, street lamps and rain',
    mapTheme_desert: 'Adobe houses, palms and dust',
    mapTheme_construction: 'Scaffolds, rebar and unfinished storeys',

    // ---- wave 16: waves (the map of every wave is random, the boss takes the wave down, the last enemy is marked)
    bossFellAll: 'Boss down — the rest have fallen',
    lastEnemyHint: 'The last enemy is marked on the map',

    // ---- wave 16: screens (a length in the shop card, the kill feed's line for a rocket)
    metres: '{n} m',
    killRocket: 'Rocket',

    // ---- wave 15: releases
    newsButton: "What's new",
    newsTitle: "What's new",
    newsKnown: 'Known issues',
    newsEarlier: 'Earlier versions',

    // ---- wave 16: touch play (phones and tablets): the setting, the screen to turn, the scheme of the touches
    touchMode: 'Touch controls',
    tm_auto: 'Auto', tm_on: 'On', tm_off: 'Off',
    touchSens: 'Touch look sensitivity',
    invertYTouch: 'Invert look vertically',
    showFpsTouch: 'Show FPS',
    rotateTitle: 'Turn your phone',
    rotateSub: 'The game is played in landscape: hold the phone sideways',
    hintStartTouch: 'Tap Deploy. Walk with your left thumb, look with the right, buttons on the right. The pause icon is at the top.',
    tc_move: 'Lower left: a stick (walk). Push it to the rim to sprint.',
    tc_look: 'The rest of the screen is the look: drag a finger. A second finger turns the view too.',
    tc_fire: 'The big button on the right fires while held. Keep holding it and slide the thumb sideways: the view turns and the shooting goes on. Fire and look with one finger.',
    tc_aim: 'Aim and crouch are switches: tap to turn on, tap again to turn off.',
    tc_jump: 'Jump, reload and grenade have buttons of their own.',
    tc_weapons: 'The arrows by the ammunition change the weapon; tap the ammunition for slots 1-0 and the ≡ chip (inventory).',
    tc_map: 'Tap the radar for the big map. The icon at the top right pauses.',
    tb_fire: 'Fire', tb_aim: 'Aim', tb_jump: 'Jump', tb_crouch: 'Crouch', tb_reload: 'Reload', tb_grenade: 'Grenade',
    tb_prev: 'Previous weapon', tb_next: 'Next weapon', tb_pause: 'Pause',
    // ---- wave 18: a black frame and the graphics ladder, a lost context, a map that did not build, the ?debug panel
    safeGfx: 'Safe graphics (no frame processing; for when the world is black)',
    gfxDowngraded: 'Graphics simplified: {reason}',
    gfx_black: 'black frame',
    gfx_contextlost: 'the graphics card reset the graphics',
    gfx_nofloat: 'the graphics card cannot draw to float buffers',
    ctxLostTitle: 'The graphics card reset the graphics',
    ctxLostSub: 'The game is paused. Wait: the picture comes back by itself. If it does not, reload the page.',
    mapFailTitle: 'The map did not build',
    mapFailSub: 'Map "{name}": {reason}. Playing on "{block}".',
    startFailTitle: 'The game did not start',
    startFailSub: 'Reason: {reason}. Reload the page.',
    dbgTitle: 'Diagnostics',
    dbgCopy: 'Copy the report',
    dbgCopied: 'Copied',
    dbgCopyFail: 'Failed: select the text and copy it by hand',
    dbgClose: 'Close',
  },
};
/** The two string tables ({ru, en}), for the test that walks them whole (tests/core/screens.test.mjs). */
export const STRINGS = STR;

let lang = 'ru';
export function setLang(l) { lang = STR[l] ? l : 'ru'; }
export function getLang() { return lang; }
export function t(key, vars) {
  let s = (STR[lang] && STR[lang][key]) ?? STR.ru[key] ?? key;
  if (vars) for (const k of Object.keys(vars)) s = s.replace('{' + k + '}', vars[k]);
  return s;
}
