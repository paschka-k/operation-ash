// core/touch: the pure part of touch play (a phone or a tablet, played with fingers).
//
// Plain data in, plain data out: no DOM, no window, no three.js. The browser side (player/touch.js) feeds
// finger positions in and reads actions out, exactly as the gamepad layer does; it never decides anything.
//   - touchModeFor / qualityFor / qualityToKeep / scansFor: is it a touch device, the light defaults it starts with, and
//     what the settings file keeps of them.
//   - stickRead / stepSprint: the floating stick on the left, and the sprint from pushing it to the rim.
//   - lookStep: finger movement turned into a turn of the view.
//   - touchLayout / hitTest / slotStripLayout: where the buttons and the HUD parts are in a window, what a
//     finger that lands at a point is.
//   - createFingers & co: one role per finger (stick, look, or a button), told apart by pointerId.
// The numbers are TOUCH in core/rules.js.

import { TOUCH } from './rules.js';
import { radialDeadzone } from './gamepad.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ----------------------------------------------------------------- the mode
/** Is the flag in the page address (a query string like '?touch&shots')? A longer name ('notouch') is another flag. */
export function queryFlag(search, name) {
  return new RegExp('[?&]' + name + '(=|&|#|$)').test(String(search || ''));
}

/** 'notouch' (wins), 'touch', or null: what the page address says about touch play. */
export function touchQuery(search) {
  if (queryFlag(search, 'notouch')) return 'notouch';
  if (queryFlag(search, 'touch')) return 'touch';
  return null;
}

/**
 * Does the browser say it runs on a phone or a tablet? `nav` is what navigator has: {userAgentData, userAgent,
 * maxTouchPoints}. The client hints (userAgentData.mobile) or an Android, iPhone, iPod or iPad user agent say yes; so does
 * an iPad that poses as a Mac (a Macintosh agent with more than one touch point: a real Mac has none). A desktop Chrome
 * on Windows or a laptop with a touch screen says no, and so does a phone that asked for the desktop site.
 */
export function isMobile(nav) {
  const n = nav || {};
  if (n.userAgentData && n.userAgentData.mobile === true) return true;
  const ua = String(n.userAgent || '');
  if (/Android|iPhone|iPod|iPad/i.test(ua)) return true;
  return /Macintosh/.test(ua) && (n.maxTouchPoints || 0) > 1;
}

/**
 * Should the game play with fingers? The address decides first (?notouch, ?touch), then the setting
 * ('on', 'off'); on 'auto' a phone or a tablet (`mobile`, see isMobile) that has touch points is touched whatever
 * pointers it also reports (a mouse plugged into a phone, a desktop mode, makes `anyFine` true); any other device
 * is when its pointers are coarse or it has touch points, and it has no fine pointer (mouse, trackpad) beside them:
 * a laptop with a touch screen and a mouse stays in the usual mode. `touchPoints` is navigator.maxTouchPoints.
 */
export function touchModeFor({ coarse = false, anyFine = false, mobile = false, touchPoints = 0, maxTouchPoints = 0, query = null, setting = 'auto' } = {}) {
  if (query === 'notouch') return false;
  if (query === 'touch') return true;
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  const points = Math.max(touchPoints || 0, maxTouchPoints || 0);
  if (mobile && (points > 0 || coarse)) return true;
  return !anyFine && (!!coarse || points > 0);
}

/** The quality the game starts on: a touch device begins light until the player picked a quality himself. */
export function qualityFor({ touch, chosen, saved }) {
  return touch && !chosen ? TOUCH.quality : saved;
}

/**
 * The quality to write into the settings file. While the light quality in memory is only what a touch device started
 * on (`light`) and the player has not chosen one (`chosen`), the file keeps the quality it had (`saved`): also after
 * the touch mode was switched off at run time, when the light quality is still the one in memory. Otherwise what is
 * in memory (`quality`) is kept, an automatic drop of the quality on a desktop included.
 */
export function qualityToKeep({ light, chosen, quality, saved }) {
  return light && !chosen ? saved : quality;
}

/**
 * Are the photoscans (textures and models from assets/) loaded? ?noscans never, ?scans always; otherwise a
 * touch device leaves them out until the player switched them on himself, and the setting decides elsewhere.
 */
export function scansFor({ touch, search, setting, chosen }) {
  if (queryFlag(search, 'noscans')) return false;
  if (queryFlag(search, 'scans')) return true;
  if (touch && !chosen) return false;
  return setting !== false;
}

// ------------------------------------------------------------------ buttons
/**
 * How a button acts: held while the finger is down, a switch, one press on touch, or a tap that counts on release.
 * `inventory` is the chip of the slot strip (not a button of touchLayout): one press, like the I key.
 */
export const BUTTON_KIND = {
  fire: 'hold', jump: 'hold',
  aim: 'toggle', crouch: 'toggle',
  reload: 'press', grenade: 'press', prev: 'press', next: 'press', inventory: 'press',
  pause: 'tap', map: 'tap', weapons: 'tap',
};

/** The input action (config.js ACTIONS) a button holds or presses. The others are commands of the touch layer. */
export const TOUCH_ACTIONS = { fire: 'fire', aim: 'aim', jump: 'jump', crouch: 'crouch', reload: 'reload', grenade: 'grenade', map: 'map', inventory: 'inventory' };

// -------------------------------------------------------------------- stick
/**
 * The stick for a finger at (dx, dy) pixels from where it landed, with the stick `radius`. Returns
 * {x, y, mag, raw, forward, knobX, knobY}: x right, y forward (up on the screen), each -1..1 after the dead
 * zone and the response curve; mag their length; raw how far the finger is, 0..1 of the radius, before the
 * dead zone; forward the cosine of the direction to forward (for the sprint); the knob where to draw it
 * (on the ring when the finger is beyond it).
 */
export function stickRead(dx, dy, radius) {
  const r = Math.max(1, radius);
  const dist = Math.hypot(dx, dy);
  const d = radialDeadzone(dx / r, dy / r, TOUCH.stickDeadzone, TOUCH.stickOuter, TOUCH.stickCurve);
  const x = d.x, y = d.y === 0 ? 0 : -d.y;
  const s = dist > r ? r / dist : 1;
  return {
    x, y, mag: Math.hypot(x, y), raw: Math.min(1, dist / r),
    forward: dist > 0 ? -dy / dist : 0,
    knobX: dx * s, knobY: dy * s,
  };
}

/** The sprint: starts with the finger at the rim (sprintOn) pushing forward, ends when it falls below sprintOff or turns away. */
export function stepSprint(on, raw, forward) {
  if (on) return raw >= TOUCH.sprintOff && forward >= TOUCH.sprintKeep;
  return raw >= TOUCH.sprintOn && forward >= TOUCH.sprintForward;
}

// --------------------------------------------------------------------- look
/**
 * Pixels the look finger moved (pend, x right, y down) turned into a turn: {yaw, pitch} in radians (positive
 * yaw: to the right, positive pitch: down, the mouse way) and what is left to do next frame as pixels. One
 * frame turns at most lookMaxStep; the wait is capped at lookBacklog so a stalled frame cannot spin the view later.
 */
export function lookStep(pend, sens) {
  const k = Math.max(1e-6, TOUCH.lookRadPerPx * sens);
  const kx = k, ky = k * TOUCH.lookPitchMul;
  const ax = pend.x * kx, ay = pend.y * ky, m = TOUCH.lookMaxStep;
  const yaw = clamp(ax, -m, m), pitch = clamp(ay, -m, m);
  const cap = TOUCH.lookBacklog;
  return { yaw, pitch, rest: { x: clamp((ax - yaw) / kx, -cap, cap), y: clamp((ay - pitch) / ky, -cap, cap) } };
}

// ------------------------------------------------------------------ fingers
/**
 * The state of every finger on the screen: pointerId -> a role, the buttons held, who is the stick and the look.
 * `lookButtons`: ids of buttons whose finger also turns the view when it slides (the game passes TOUCH.lookButtons;
 * by default none, a button finger is only a button).
 */
export function createFingers({ lookButtons = [] } = {}) {
  return { by: new Map(), held: new Map(), stickId: null, lookId: null, lookButtons: new Set(lookButtons) };
}

/**
 * A finger lands. `hit` is what hitTest says about the spot. Returns the finger's record
 * ({role: 'button', id} | {role: 'stick', ox, oy, x, y} | {role: 'look', ...}) or null when it is left out:
 * a second finger where the stick or the look already has one does nothing. One role per finger, for good.
 * A finger on a button of `lookButtons` stays that button (it is held until the finger lifts) and also turns the view
 * once it slides past TOUCH.buttonLookSlop (its record gets `look: true` and the same px, py as a look finger).
 */
export function fingerDown(f, id, hit, x, y) {
  const known = f.by.get(id);
  if (known) return known;
  let rec = null;
  if (hit.kind === 'button') {
    rec = { role: 'button', id: hit.id, x, y, sx: x, sy: y };
    if (f.lookButtons.has(hit.id)) { rec.look = true; rec.moved = false; rec.px = 0; rec.py = 0; }
    f.held.set(hit.id, (f.held.get(hit.id) || 0) + 1);
  } else if (hit.kind === 'move') {
    if (f.stickId === null) { rec = { role: 'stick', ox: x, oy: y, x, y }; f.stickId = id; }
  } else if (f.lookId === null) {
    rec = { role: 'look', x, y, sx: x, sy: y, moved: false, px: 0, py: 0 };
    f.lookId = id;
  }
  if (rec) f.by.set(id, rec);
  return rec;
}

/** A finger moves. Returns its record, or null for a finger that has no role. */
export function fingerMove(f, id, x, y) {
  const rec = f.by.get(id);
  if (!rec) return null;
  if (rec.role === 'look' || rec.look) {
    if (!rec.moved) {
      if (rec.role === 'look') {
        // under the slop a resting finger only jitters; past it, everything since it landed counts
        if (Math.hypot(x - rec.sx, y - rec.sy) < TOUCH.lookSlop) { rec.x = x; rec.y = y; return rec; }
        rec.moved = true;
        rec.px += x - rec.sx; rec.py += y - rec.sy;
      } else {
        // a button finger shakes more: a wider slop, and only the path beyond the point where it left the slop circle
        // counts (so the view does not jump by the whole slop at once)
        const S = TOUCH.buttonLookSlop;
        if (Math.hypot(x - rec.sx, y - rec.sy) < S) { rec.x = x; rec.y = y; return rec; }
        rec.moved = true;
        const t = exitFraction(rec.x - rec.sx, rec.y - rec.sy, x - rec.x, y - rec.y, S);
        rec.px += (1 - t) * (x - rec.x); rec.py += (1 - t) * (y - rec.y);
      }
    } else {
      rec.px += x - rec.x; rec.py += y - rec.y;
    }
  }
  rec.x = x; rec.y = y;
  return rec;
}

/**
 * A step (vx, vy) from a point (px, py) inside the circle of radius r round the origin ends outside it: how far along the
 * step (0..1) does it cross the circle?
 */
function exitFraction(px, py, vx, vy, r) {
  const a = vx * vx + vy * vy;
  if (a === 0) return 1;
  const b = px * vx + py * vy, c = px * px + py * py - r * r;
  return clamp((-b + Math.sqrt(Math.max(0, b * b - a * c))) / a, 0, 1);
}

/** A finger leaves. Returns the record it had (its role is over), or null. */
export function fingerUp(f, id) {
  const rec = f.by.get(id);
  if (!rec) return null;
  f.by.delete(id);
  if (rec.role === 'stick') f.stickId = null;
  else if (rec.role === 'look') f.lookId = null;
  else {
    const n = (f.held.get(rec.id) || 1) - 1;
    if (n > 0) f.held.set(rec.id, n); else f.held.delete(rec.id);
  }
  return rec;
}

/** Let go of everything (a pause, a lost window, a pad taking over). */
export function fingersClear(f) {
  f.by.clear(); f.held.clear(); f.stickId = null; f.lookId = null;
}

/** Is a button down under any finger? */
export function buttonHeld(f, id) { return (f.held.get(id) || 0) > 0; }

/** The stick finger's record, or null. */
export function stickOf(f) { return f.stickId === null ? null : f.by.get(f.stickId) || null; }

/**
 * The turn the fingers have made since last asked (see lookStep), {yaw, pitch}; what a frame cannot take waits. The look
 * finger and every finger on a look button (the fire button) add up; the frame's cap, lookMaxStep, is for all of them
 * together, and the movement that waits stays with the fingers in the share each had.
 */
export function takeLook(f, sens) {
  let sx = 0, sy = 0;
  const turning = [];
  for (const rec of f.by.values()) {
    if ((rec.role === 'look' || rec.look) && (rec.px || rec.py)) { turning.push(rec); sx += rec.px; sy += rec.py; }
  }
  if (!turning.length) return { yaw: 0, pitch: 0 };
  const s = lookStep({ x: sx, y: sy }, sens);
  for (const rec of turning) {
    rec.px = sx ? s.rest.x * (rec.px / sx) : 0;
    rec.py = sy ? s.rest.y * (rec.py / sy) : 0;
  }
  return { yaw: s.yaw, pitch: s.pitch };
}

// ------------------------------------------------------------------- layout
/**
 * Where everything is in a window of width x height CSS pixels, `safe` the insets of the screen's notches
 * ({left, right, top, bottom}). Returns:
 *   k           the scale of the layout (1 at 844 x 390);
 *   buttons     {fire, aim, jump, crouch, reload, grenade, prev, next, pause}: {shape: 'circle', x, y, r};
 *               {map, weapons}: {shape: 'rect', x, y, w, h}, the radar and the ammunition block, which are buttons too;
 *   hud         the parts of the HUD, {x, y, w, h} each: radar, health, ammo, score, wave, feed;
 *   feed        {lines, lineH, gap}: how many one-line rows of the kill feed fit in hud.feed;
 *   compact     false when the health stands at the bottom left; true in a window too narrow for a row of health,
 *               weapon block and buttons: the health then stands under the radar, and the radar is a little smaller;
 *   stick       {radius, home}: the reach of the knob, and where the idle mark of the stick is drawn;
 *   zones       {move}: where a stick may start;
 *   banner      {left, right}: the free margins to the left and to the right of the wave banner and the boss bar (equal);
 *   cluster     {left}: the left edge of the buttons on the right.
 * Every button is at least TOUCH.minTarget wide, inside the safe area, and apart from the others and from the HUD parts;
 * the HUD parts are apart from each other, in every window of a phone (540 x 280 and up). What does not fit shrinks:
 * the kill feed (to fewer rows), the score, the wave box, the ammunition block, the radar.
 */
export function touchLayout(width, height, safe = {}) {
  const sl = safe.left || 0, sr = safe.right || 0, st = safe.top || 0, sb = safe.bottom || 0;
  const k = clamp(Math.min(width / 844, height / 390), TOUCH.scaleMin, TOUCH.scaleMax);
  const dia = (name) => Math.max(TOUCH.minTarget, Math.round(TOUCH.button[name] * k));
  const px = (v) => Math.round(v * k);
  const m = px(TOUCH.margin), gap = px(TOUCH.gap);
  const left = sl + m, right = width - sr - m, top = st + m, bottom = height - sb - m;
  const mid = width / 2;

  const circle = (name, x, y) => ({ shape: 'circle', x, y, r: dia(name) / 2 });
  const fire = circle('fire', right - dia('fire') / 2, bottom - dia('fire') / 2);
  const jump = circle('jump', fire.x, fire.y - fire.r - gap - dia('jump') / 2);
  const aimR = dia('aim') / 2;
  const aim = circle('aim', fire.x - fire.r - gap - aimR, bottom - aimR);
  const crouch = circle('crouch', aim.x, aim.y - aimR - gap - dia('crouch') / 2);
  const reloadR = dia('reload') / 2;
  const reload = circle('reload', aim.x - aimR - gap - reloadR, bottom - reloadR);
  const grenade = circle('grenade', reload.x, reload.y - reloadR - gap - dia('grenade') / 2);
  const pause = circle('pause', right - dia('pause') / 2, top + dia('pause') / 2);
  const clusterLeft = reload.x - reloadR;

  // ---- the bottom: the health, the weapon block (arrows round the ammunition) and the buttons
  const hw = px(176), hh = px(70), ah = px(96), aw0 = px(150);
  const prevD = dia('prev'), nextD = dia('next');
  const ammoRight = clusterLeft - gap - nextD - gap;         // the right edge of the ammunition block, when its arrow is against the buttons
  let aw = aw0;
  let cx = Math.min(mid, ammoRight - aw / 2);
  // a row of health, weapon block and buttons needs the width; without it the health goes up, under the radar
  const compact = cx - aw / 2 - gap - prevD < left + hw + gap;
  if (compact) {
    aw = clamp(ammoRight - gap - prevD - left, TOUCH.ammo.min, aw0);
    cx = Math.min(mid, ammoRight - aw / 2);
  }
  const ammo = { x: cx - aw / 2, y: bottom - ah, w: aw, h: ah };
  const prev = circle('prev', ammo.x - gap - prevD / 2, bottom - prevD / 2 - px(14));
  const next = circle('next', ammo.x + aw + gap + nextD / 2, bottom - nextD / 2 - px(14));

  // ---- the top: the radar, the wave box, the score and the pause
  const bannerHalf = TOUCH.banner.min / 2;                   // the room round the middle that the wave banner is given at least
  let rs = clamp(Math.round(TOUCH.radar.share * height), TOUCH.radar.min, TOUCH.radar.max);
  rs = Math.max(TOUCH.radar.min, Math.min(rs, Math.floor(mid - bannerHalf - gap - left)));
  const tight = Math.max(2, px(4));
  if (compact) rs = Math.max(TOUCH.radar.compactMin, Math.min(rs, ammo.y - tight - hh - tight - top));
  const radar = { x: left, y: top, w: rs, h: rs };
  const health = compact ? { x: left, y: radar.y + rs + tight, w: hw, h: hh } : { x: left, y: bottom - hh, w: hw, h: hh };
  const scoreRight = pause.x - pause.r - gap;
  const sw = clamp(scoreRight - (mid + bannerHalf + gap), TOUCH.score.min, px(100));
  const score = { x: scoreRight - sw, y: top, w: sw, h: px(76) };
  const ww = Math.min(px(210), 2 * Math.max(60, Math.min(mid - (radar.x + radar.w + gap), score.x - gap - mid)));
  const wave = { x: mid - ww / 2, y: top, w: ww, h: px(58) };

  // ---- the kill feed: under the score, as many one-line rows as fit above the highest button under it
  const F = TOUCH.feed, lineH = Math.ceil(F.line * k);
  const fx = Math.max(right - px(190), mid + bannerHalf + gap), fy = score.y + score.h + px(4);
  let limit = bottom;
  for (const b of [fire, jump, aim, crouch, reload, grenade]) {
    if (b.x + b.r > fx && b.x - b.r < right) limit = Math.min(limit, b.y - b.r - gap);
  }
  const lines = clamp(Math.floor((limit - fy + F.gap) / (lineH + F.gap)), 1, F.lines);
  const feed = { x: fx, y: fy, w: right - fx, h: lines * lineH + (lines - 1) * F.gap };

  const radius = px(TOUCH.stickRadius);
  // the banner and the boss bar are centred like the wave box; they stop short of the radar, the score and the feed
  const half = Math.max(60, Math.min(mid - (radar.x + radar.w + gap), Math.min(score.x, feed.x) - gap - mid));
  return {
    width, height, k, safe: { left: sl, right: sr, top: st, bottom: sb }, compact,
    buttons: {
      fire, aim, jump, crouch, reload, grenade, prev, next, pause,
      map: { shape: 'rect', ...radar },
      weapons: { shape: 'rect', ...ammo },
    },
    hud: { radar, health, ammo, score, wave, feed },
    feed: { lines, lineH, gap: F.gap },
    stick: { radius, home: { x: left + radius + gap, y: compact ? bottom - radius : health.y - gap - radius } },
    zones: { move: { x: 0, y: height * TOUCH.moveZone.top, w: width * TOUCH.moveZone.w, h: height * (1 - TOUCH.moveZone.top) } },
    banner: { left: mid - half, right: mid - half },
    cluster: { left: clusterLeft },
    margin: m, gap,
  };
}

/** Distance from (x, y) to the edge of a button: negative inside; a round button answers hitSlop beyond its edge. */
function edgeDistance(b, x, y) {
  if (b.shape === 'circle') return Math.hypot(x - b.x, y - b.y) - (b.r + TOUCH.hitSlop);
  return Math.max(b.x - x, x - (b.x + b.w), b.y - y, y - (b.y + b.h));
}

/**
 * What a finger that lands at (x, y) is: {kind: 'button', id}, {kind: 'move'} (the lower left, where a stick
 * starts) or {kind: 'look'} (everywhere else). The deepest button the point is in wins.
 */
export function hitTest(layout, x, y) {
  let best = null, bestD = 0;
  for (const id of Object.keys(layout.buttons)) {
    const d = edgeDistance(layout.buttons[id], x, y);
    if (d <= 0 && (best === null || d < bestD)) { best = id; bestD = d; }
  }
  if (best !== null) return { kind: 'button', id: best };
  const z = layout.zones.move;
  if (x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) return { kind: 'move' };
  return { kind: 'look' };
}

/**
 * The slot chips for `count` owned weapons (slot order, up to five to a row, rows going up from the ammunition block),
 * and after them the chip that opens the inventory: {cells: [{x, y, w, h}], menu: {x, y, w, h}, rows, cols, chip, x, y, w, h}
 * (`rows` and `cols` count the weapon chips; x, y, w, h box the whole strip). The strip stays inside the safe area, between
 * the buttons on the right and the radar on the left; when the health stands under the radar (compact) it keeps clear of
 * the health too, with fewer chips to a row and more rows. A strip too tall for the room above the ammunition block
 * reaches down over the block (the weapons button), never over the arrows beside it.
 */
export function slotStripLayout(layout, count) {
  const k = layout.k, gap = Math.round(6 * k);
  const chip = Math.max(TOUCH.minTarget, Math.round(TOUCH.chip * k));
  const hud = layout.hud, a = hud.ammo;
  let lo = Math.max(layout.safe.left + gap, hud.radar.x + hud.radar.w + gap);
  if (layout.compact) lo = Math.max(lo, hud.health.x + hud.health.w + gap);
  const hi = layout.cluster.left - gap;
  const items = count + 1;   // the weapons, then the inventory chip
  const room = clamp(Math.floor((hi - lo + gap) / (chip + gap)), 1, TOUCH.chipCols);
  const cols = Math.min(items, room), rows = Math.ceil(items / cols);
  const w = cols * chip + (cols - 1) * gap, h = rows * chip + (rows - 1) * gap;
  const x0 = clamp(a.x + a.w / 2 - w / 2, lo, Math.max(lo, hi - w));
  const y0 = Math.max(layout.safe.top + gap, a.y - gap - h);
  const at = (i) => ({ x: x0 + (i % cols) * (chip + gap), y: y0 + Math.floor(i / cols) * (chip + gap), w: chip, h: chip });
  const cells = [];
  for (let i = 0; i < count; i++) cells.push(at(i));
  return { cells, menu: at(count), rows: Math.ceil(count / cols), cols: Math.min(count, cols), chip, x: x0, y: y0, w, h };
}
