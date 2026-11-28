// core/touch: the pure part of touch play (a phone or a tablet, played with fingers).
//
// Plain data in, plain data out: no DOM, no window, no three.js. The browser side (player/touch.js) feeds
// finger positions in and reads actions out, exactly as the gamepad layer does; it never decides anything.
//   - touchModeFor / qualityFor / scansFor: is it a touch device, and the light defaults it starts with.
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
 * Should the game play with fingers? The address decides first (?notouch, ?touch), then the setting
 * ('on', 'off'); on 'auto' it is a device whose pointers are coarse or that has touch points, and that has no
 * fine pointer (mouse, trackpad) beside them: a laptop with a touch screen and a mouse stays in the usual mode.
 */
export function touchModeFor({ coarse = false, anyFine = false, maxTouchPoints = 0, query = null, setting = 'auto' } = {}) {
  if (query === 'notouch') return false;
  if (query === 'touch') return true;
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  return !anyFine && (!!coarse || maxTouchPoints > 0);
}

/** The quality the game starts on: a touch device begins light until the player picked a quality himself. */
export function qualityFor({ touch, chosen, saved }) {
  return touch && !chosen ? TOUCH.quality : saved;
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
/** How a button acts: held while the finger is down, a switch, one press on touch, or a tap that counts on release. */
export const BUTTON_KIND = {
  fire: 'hold', jump: 'hold',
  aim: 'toggle', crouch: 'toggle',
  reload: 'press', grenade: 'press', prev: 'press', next: 'press',
  pause: 'tap', map: 'tap', weapons: 'tap',
};

/** The input action (config.js ACTIONS) a button holds or presses. The others are commands of the touch layer. */
export const TOUCH_ACTIONS = { fire: 'fire', aim: 'aim', jump: 'jump', crouch: 'crouch', reload: 'reload', grenade: 'grenade', map: 'map' };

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
/** The state of every finger on the screen: pointerId -> a role, the buttons held, who is the stick and the look. */
export function createFingers() {
  return { by: new Map(), held: new Map(), stickId: null, lookId: null };
}

/**
 * A finger lands. `hit` is what hitTest says about the spot. Returns the finger's record
 * ({role: 'button', id} | {role: 'stick', ox, oy, x, y} | {role: 'look', ...}) or null when it is left out:
 * a second finger where the stick or the look already has one does nothing. One role per finger, for good.
 */
export function fingerDown(f, id, hit, x, y) {
  const known = f.by.get(id);
  if (known) return known;
  let rec = null;
  if (hit.kind === 'button') {
    rec = { role: 'button', id: hit.id, x, y, sx: x, sy: y };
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
  if (rec.role === 'look') {
    if (!rec.moved) {
      // under the slop a resting finger only jitters; past it, everything since it landed counts
      if (Math.hypot(x - rec.sx, y - rec.sy) < TOUCH.lookSlop) { rec.x = x; rec.y = y; return rec; }
      rec.moved = true;
      rec.px += x - rec.sx; rec.py += y - rec.sy;
    } else {
      rec.px += x - rec.x; rec.py += y - rec.y;
    }
  }
  rec.x = x; rec.y = y;
  return rec;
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

/** The turn the look finger has made since last asked (see lookStep), {yaw, pitch}; what a frame cannot take waits. */
export function takeLook(f, sens) {
  const rec = f.lookId === null ? null : f.by.get(f.lookId);
  if (!rec || (!rec.px && !rec.py)) return { yaw: 0, pitch: 0 };
  const s = lookStep({ x: rec.px, y: rec.py }, sens);
  rec.px = s.rest.x; rec.py = s.rest.y;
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
 *   stick       {radius, home}: the reach of the knob, and where the idle mark of the stick is drawn;
 *   zones       {move}: where a stick may start;
 *   banner      {left, right}: the free margins to the left and to the right of the wave banner and the boss bar (equal);
 *   cluster     {left}: the left edge of the buttons on the right.
 * Every button is at least TOUCH.minTarget wide, inside the safe area, and apart from the others and from the HUD parts.
 */
export function touchLayout(width, height, safe = {}) {
  const sl = safe.left || 0, sr = safe.right || 0, st = safe.top || 0, sb = safe.bottom || 0;
  const k = clamp(Math.min(width / 844, height / 390), TOUCH.scaleMin, TOUCH.scaleMax);
  const dia = (name) => Math.max(TOUCH.minTarget, Math.round(TOUCH.button[name] * k));
  const px = (v) => Math.round(v * k);
  const m = px(TOUCH.margin), gap = px(TOUCH.gap);
  const left = sl + m, right = width - sr - m, top = st + m, bottom = height - sb - m;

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

  // the HUD parts the buttons keep away from
  const rs = clamp(Math.round(TOUCH.radar.share * height), TOUCH.radar.min, TOUCH.radar.max);
  const radar = { x: left, y: top, w: rs, h: rs };
  const hw = px(176), hh = px(70);
  const health = { x: left, y: bottom - hh, w: hw, h: hh };
  const aw = px(150), ah = px(96);
  const nextD = dia('next');
  const cx = Math.min(width / 2, clusterLeft - gap - nextD - gap - aw / 2);
  const ammo = { x: cx - aw / 2, y: bottom - ah, w: aw, h: ah };
  const prev = circle('prev', ammo.x - gap - dia('prev') / 2, bottom - dia('prev') / 2 - px(14));
  const next = circle('next', ammo.x + aw + gap + nextD / 2, bottom - nextD / 2 - px(14));
  const sw = px(100);
  const score = { x: pause.x - pause.r - gap - sw, y: top, w: sw, h: px(76) };
  const ww = px(210);
  const wave = { x: width / 2 - ww / 2, y: top, w: ww, h: px(58) };
  const fw = px(190);
  const feed = { x: right - fw, y: score.y + score.h + px(4), w: fw, h: px(100) };

  const radius = px(TOUCH.stickRadius);
  // the banner and the boss bar are centred like the wave box; they stop short of the radar, the score and the feed
  const mid = width / 2;
  const half = Math.max(60, Math.min(mid - (radar.x + radar.w + gap), Math.min(score.x, feed.x) - gap - mid));
  return {
    width, height, k, safe: { left: sl, right: sr, top: st, bottom: sb },
    buttons: {
      fire, aim, jump, crouch, reload, grenade, prev, next, pause,
      map: { shape: 'rect', ...radar },
      weapons: { shape: 'rect', ...ammo },
    },
    hud: { radar, health, ammo, score, wave, feed },
    stick: { radius, home: { x: left + radius + gap, y: health.y - gap - radius } },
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
 * The slot chips for `count` owned weapons (slot order, five to a row, the rows going up from the ammunition
 * block): {cells: [{x, y, w, h}], rows, cols, chip}. The strip stays between the screen's left edge and the buttons
 * on the right, and inside the safe area.
 */
export function slotStripLayout(layout, count) {
  const k = layout.k, gap = Math.round(6 * k);
  const chip = Math.max(TOUCH.minTarget, Math.round(TOUCH.chip * k));
  const cols = Math.max(1, Math.min(count, TOUCH.chipCols)), rows = Math.max(1, Math.ceil(count / TOUCH.chipCols));
  const w = cols * chip + (cols - 1) * gap, h = rows * chip + (rows - 1) * gap;
  const a = layout.hud.ammo;
  const lo = layout.safe.left + layout.gap, hi = layout.cluster.left - layout.gap;
  const x0 = clamp(a.x + a.w / 2 - w / 2, lo, Math.max(lo, hi - w));
  const y0 = Math.max(layout.safe.top + layout.gap, a.y - gap - h);
  const cells = [];
  for (let i = 0; i < count; i++) {
    cells.push({ x: x0 + (i % TOUCH.chipCols) * (chip + gap), y: y0 + Math.floor(i / TOUCH.chipCols) * (chip + gap), w: chip, h: chip });
  }
  return { cells, rows, cols, chip, x: x0, y: y0, w, h };
}
