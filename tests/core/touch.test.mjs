// Touch play (wave 16): the mode decision, the floating stick, the look finger, the layout of the buttons,
// the hit test and the one-role-per-finger machine. Everything is plain data: no DOM, no three.js.
import { test, assert, near } from '../harness.mjs';
import {
  BUTTON_KIND, TOUCH_ACTIONS, queryFlag, touchQuery, touchModeFor, qualityFor, qualityToKeep, scansFor,
  stickRead, stepSprint, lookStep,
  createFingers, fingerDown, fingerMove, fingerUp, fingersClear, buttonHeld, stickOf, takeLook,
  touchLayout, hitTest, slotStripLayout,
} from '../../src/core/touch.js';
import { TOUCH } from '../../src/core/rules.js';
import { ACTIONS } from '../../src/config.js';

// the windows of the task: a phone on its side
const SIZES = [[844, 390], [667, 375], [740, 360], [812, 375]];
const NOTCH = { left: 47, right: 47, top: 0, bottom: 21 };   // an iPhone on its side (only the wide ones have a notch)

// every size without a notch, and the wide ones (an iPhone) with one
const WINDOWS = [...SIZES.map(([w, h]) => [w, h, {}]), ...SIZES.filter(([w]) => w >= 812).map(([w, h]) => [w, h, NOTCH])];

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** The bounding box of a button of the layout, round or square. */
const box = (b) => (b.shape === 'circle' ? { x: b.x - b.r, y: b.y - b.r, w: 2 * b.r, h: 2 * b.r } : { x: b.x, y: b.y, w: b.w, h: b.h });
/** Do two shapes of the layout (round or square) touch? Circles are tested as circles. */
function touches(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r;
  if (a.shape === 'circle') return circleRect(a, b);
  if (b.shape === 'circle') return circleRect(b, a);
  return overlap(a, b);
}
function circleRect(c, r) {
  const nx = Math.max(r.x, Math.min(c.x, r.x + r.w)), ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
  return Math.hypot(c.x - nx, c.y - ny) < c.r;
}
const rect = (r) => ({ shape: 'rect', ...r });

// ------------------------------------------------------------------ the mode
test('query flags are read from the address, notouch wins over touch', () => {
  assert.equal(queryFlag('?touch', 'touch'), true);
  assert.equal(queryFlag('?a=1&touch', 'touch'), true);
  assert.equal(queryFlag('?touch=1', 'touch'), true);
  assert.equal(queryFlag('?notouch', 'touch'), false, 'a longer name is another flag');
  assert.equal(queryFlag('?noscans', 'scans'), false);
  assert.equal(queryFlag('', 'touch'), false);
  assert.equal(touchQuery('?touch'), 'touch');
  assert.equal(touchQuery('?notouch'), 'notouch');
  assert.equal(touchQuery('?touch&notouch'), 'notouch');
  assert.equal(touchQuery('?shots'), null);
});

test('the touch mode: a phone yes, a laptop with a touch screen and a mouse no, the address and the setting decide', () => {
  const phone = { coarse: true, anyFine: false, maxTouchPoints: 5 };
  const laptop = { coarse: false, anyFine: true, maxTouchPoints: 10 };
  const desktop = { coarse: false, anyFine: true, maxTouchPoints: 0 };
  const tablet = { coarse: true, anyFine: false, maxTouchPoints: 5 };
  const noMedia = { coarse: false, anyFine: false, maxTouchPoints: 5 };   // a browser that cannot answer the media queries
  assert.equal(touchModeFor(phone), true);
  assert.equal(touchModeFor(tablet), true);
  assert.equal(touchModeFor(laptop), false);
  assert.equal(touchModeFor(desktop), false);
  assert.equal(touchModeFor(noMedia), true, 'touch points and no mouse');
  assert.equal(touchModeFor({ ...desktop, query: 'touch' }), true, '?touch forces it');
  assert.equal(touchModeFor({ ...phone, query: 'notouch' }), false, '?notouch switches it off');
  assert.equal(touchModeFor({ ...phone, setting: 'off' }), false);
  assert.equal(touchModeFor({ ...laptop, setting: 'on' }), true);
  assert.equal(touchModeFor({ ...laptop, setting: 'on', query: 'notouch' }), false, 'the address beats the setting');
  assert.equal(touchModeFor({ ...phone, setting: 'auto' }), true);
  assert.equal(touchModeFor(), false, 'no information is no touch');
});

test('a touch device starts light until the player chooses: low quality, no photoscans; ?scans brings them back', () => {
  assert.equal(qualityFor({ touch: true, chosen: false, saved: 'high' }), TOUCH.quality);
  assert.equal(qualityFor({ touch: true, chosen: true, saved: 'high' }), 'high', 'the player picked it');
  assert.equal(qualityFor({ touch: false, chosen: false, saved: 'medium' }), 'medium', 'the desktop keeps what it had');
  assert.equal(scansFor({ touch: true, search: '', setting: true, chosen: false }), false);
  assert.equal(scansFor({ touch: true, search: '?scans', setting: true, chosen: false }), true);
  assert.equal(scansFor({ touch: true, search: '', setting: true, chosen: true }), true, 'switched on by hand');
  assert.equal(scansFor({ touch: true, search: '', setting: false, chosen: true }), false);
  assert.equal(scansFor({ touch: false, search: '', setting: true, chosen: false }), true, 'the desktop default is unchanged');
  assert.equal(scansFor({ touch: false, search: '?noscans', setting: true, chosen: false }), false);
  assert.equal(scansFor({ touch: true, search: '?scans&noscans', setting: true, chosen: true }), false, 'noscans wins');
  assert.equal(TOUCH.pixelCap, 1.5);
});

test('the quality the settings file keeps: what it had, for as long as the light quality is only the touch default', () => {
  // started on a phone: 'low' in memory, 'high' in the file, nothing chosen
  const started = { light: true, chosen: false, quality: TOUCH.quality, saved: 'high' };
  assert.equal(qualityToKeep(started), 'high', 'the file keeps what the mouse and keyboard had');
  // the touch mode is switched off at run time: the quality in memory is still the light default, and still no choice
  assert.equal(qualityToKeep({ ...started, quality: 'low' }), 'high', 'turning the touch controls off does not lose it');
  // the player picked a quality himself: that is what is kept
  assert.equal(qualityToKeep({ ...started, chosen: true, quality: 'medium' }), 'medium');
  // a desktop never had a light default: every change is kept, the automatic drop of the quality too
  assert.equal(qualityToKeep({ light: false, chosen: false, quality: 'low', saved: 'high' }), 'low');
  assert.equal(qualityToKeep({ light: false, chosen: true, quality: 'high', saved: 'medium' }), 'high');
});

// --------------------------------------------------------------------- the stick
test('the stick: a dead zone, forward is up on the screen, the length never exceeds 1', () => {
  const R = 60;
  const rest = stickRead(3, -3, R);
  assert.equal(rest.x, 0); assert.equal(rest.y, 0); assert.equal(rest.mag, 0, 'inside the dead zone');
  const up = stickRead(0, -R, R);
  assert.equal(up.x, 0);
  near(up.y, 1, 1e-9, 'up is forward');
  const right = stickRead(R, 0, R);
  near(right.x, 1, 1e-9);
  assert.equal(right.y, 0);
  const down = stickRead(0, R, R);
  near(down.y, -1, 1e-9, 'down is back');
  const far = stickRead(500, -500, R);
  near(Math.hypot(far.x, far.y), 1, 1e-9, 'a finger dragged far away is still the rim');
  near(far.x, far.y, 1e-9, 'the direction is kept (right and up: both positive)');
  const full = stickRead(0, -R * TOUCH.stickOuter, R);
  near(full.y, 1, 1e-6, 'full speed a little before the rim (stickOuter)');
  const half = stickRead(0, -R * (TOUCH.stickDeadzone + TOUCH.stickOuter) / 2, R);
  assert.ok(half.y > 0.3 && half.y < 0.6, 'half way between the dead zone and the outer edge is about half speed, got ' + half.y);
  assert.ok(stickRead(0, -R * 0.5, R).mag < stickRead(0, -R * 0.8, R).mag, 'monotonic');
});

test('the stick: the knob stays on the ring and raw is how far the finger is', () => {
  const R = 50;
  const k = stickRead(300, 400, R);   // 500 away, the 3-4-5 direction
  near(Math.hypot(k.knobX, k.knobY), R, 1e-9);
  near(k.knobX, 30, 1e-9);
  near(k.knobY, 40, 1e-9);
  near(k.raw, 1, 1e-9, 'raw is capped at the rim');
  near(stickRead(0, -25, R).raw, 0.5, 1e-9);
});

test('the sprint comes from the rim, with hysteresis, and only when pushing forward', () => {
  assert.equal(stepSprint(false, 0.5, 1), false, 'half way is a walk');
  assert.equal(stepSprint(false, TOUCH.sprintOn, 1), true, 'pushed to the rim');
  assert.equal(stepSprint(true, (TOUCH.sprintOn + TOUCH.sprintOff) / 2, 1), true, 'stays on between the two thresholds');
  assert.equal(stepSprint(false, (TOUCH.sprintOn + TOUCH.sprintOff) / 2, 1), false, 'and stays off there');
  assert.equal(stepSprint(true, TOUCH.sprintOff - 0.01, 1), false, 'ends below sprintOff');
  assert.equal(stepSprint(false, 1, 0), false, 'the rim sideways is no sprint');
  assert.equal(stepSprint(false, 1, -1), false, 'nor backwards');
  assert.equal(stepSprint(true, 1, 0.1), false, 'a sprint that turns away ends');
  assert.equal(stepSprint(true, 1, 0.8), true);
});

// ---------------------------------------------------------------------- the look
test('the look: pixels become radians by the sensitivity, down is down, right is right', () => {
  const a = lookStep({ x: 20, y: 0 }, 1);
  near(a.yaw, 20 * TOUCH.lookRadPerPx, 1e-9);
  assert.equal(a.pitch, 0);
  const b = lookStep({ x: 20, y: 0 }, 2);
  near(b.yaw, 2 * a.yaw, 1e-9, 'twice the sensitivity, twice the turn');
  const c = lookStep({ x: 0, y: -40 }, 1);
  assert.ok(c.pitch < 0, 'a finger moving up looks up (the mouse way)');
  near(c.pitch, -40 * TOUCH.lookRadPerPx * TOUCH.lookPitchMul, 1e-9);
  assert.equal(lookStep({ x: 0, y: 0 }, 1).yaw, 0);
});

test('the look: one frame turns the view only so far, the rest waits, and the wait is capped', () => {
  const big = lookStep({ x: 5000, y: 0 }, 1);
  near(big.yaw, TOUCH.lookMaxStep, 1e-9, 'a jump of the finger is no spin');
  assert.ok(big.rest.x > 0, 'what was left waits for the next frame');
  assert.ok(big.rest.x <= TOUCH.lookBacklog + 1e-9, 'but only so much of it');
  const neg = lookStep({ x: -5000, y: 3000 }, 1);
  near(neg.yaw, -TOUCH.lookMaxStep, 1e-9);
  near(neg.pitch, TOUCH.lookMaxStep, 1e-9);
  // what was used plus what is left is what came, while it is under the cap
  const small = lookStep({ x: 700, y: 0 }, 1);
  const used = small.yaw / TOUCH.lookRadPerPx;
  near(used + small.rest.x, 700, 1e-6);
});

// --------------------------------------------------------------- one role per finger
const hit = { fire: { kind: 'button', id: 'fire' }, jump: { kind: 'button', id: 'jump' }, move: { kind: 'move' }, look: { kind: 'look' } };

test('fingers: the stick and the look are one finger each, an extra finger in their place is ignored', () => {
  const f = createFingers();
  const s = fingerDown(f, 1, hit.move, 100, 300);
  assert.equal(s.role, 'stick');
  assert.equal(fingerDown(f, 2, hit.move, 120, 310), null, 'a second finger in the stick zone');
  const l = fingerDown(f, 3, hit.look, 600, 200);
  assert.equal(l.role, 'look');
  assert.equal(fingerDown(f, 4, hit.look, 650, 180), null, 'a second look finger');
  assert.equal(stickOf(f).ox, 100);
  fingerUp(f, 4);
  assert.equal(stickOf(f).ox, 100, 'an ignored finger leaving changes nothing');
  assert.equal(fingerUp(f, 1).role, 'stick');
  assert.equal(stickOf(f), null);
  assert.equal(fingerDown(f, 5, hit.move, 90, 280).role, 'stick', 'the stick is free again');
});

test('fingers: a button finger stays a button when it slides, and a stick finger is never a button', () => {
  const f = createFingers();
  fingerDown(f, 1, hit.fire, 700, 330);
  const r = fingerMove(f, 1, 300, 100);   // dragged across the screen
  assert.equal(r.role, 'button');
  assert.equal(r.id, 'fire');
  assert.equal(buttonHeld(f, 'fire'), true);
  assert.equal(takeLook(f, 1).yaw, 0, 'a button finger turns nothing');
  const s = fingerDown(f, 2, hit.move, 100, 300);
  fingerMove(f, 2, 700, 330);                       // moved over the fire button
  assert.equal(stickOf(f).role, 'stick');
  assert.equal(buttonHeld(f, 'jump'), false);
  assert.equal(s.role, 'stick');
});

test('fingers: fire and look at the same time, each on its own finger', () => {
  const f = createFingers();
  fingerDown(f, 10, hit.fire, 720, 330);
  fingerDown(f, 11, hit.look, 500, 200);
  fingerMove(f, 11, 560, 200);
  fingerMove(f, 11, 620, 190);
  assert.equal(buttonHeld(f, 'fire'), true, 'still firing');
  const t = takeLook(f, 1);
  assert.ok(t.yaw > 0, 'and turning right');
  assert.ok(t.pitch < 0, 'and a little up');
  assert.equal(buttonHeld(f, 'fire'), true);
  fingerUp(f, 10);
  assert.equal(buttonHeld(f, 'fire'), false);
  assert.equal(fingerUp(f, 11).role, 'look');
});

test('fingers: a button held by two fingers is held until both let go; unknown fingers do nothing', () => {
  const f = createFingers();
  fingerDown(f, 1, hit.jump, 1, 1);
  fingerDown(f, 2, hit.jump, 2, 2);
  fingerUp(f, 1);
  assert.equal(buttonHeld(f, 'jump'), true);
  fingerUp(f, 2);
  assert.equal(buttonHeld(f, 'jump'), false);
  assert.equal(fingerUp(f, 99), null);
  assert.equal(fingerMove(f, 99, 5, 5), null);
  // a repeated down of the same pointer is the same finger
  const a = fingerDown(f, 7, hit.fire, 1, 1), b = fingerDown(f, 7, hit.fire, 1, 1);
  assert.equal(a, b);
  fingerUp(f, 7);
  assert.equal(buttonHeld(f, 'fire'), false, 'counted once');
});

test('fingers: the look does not start under the slop, then it counts what was moved from the start', () => {
  const f = createFingers();
  fingerDown(f, 1, hit.look, 300, 200);
  fingerMove(f, 1, 301, 201);
  fingerMove(f, 1, 300, 199);
  assert.equal(takeLook(f, 1).yaw, 0, 'a resting finger jitters, the view does not');
  fingerMove(f, 1, 300 + TOUCH.lookSlop + 5, 200);
  near(takeLook(f, 1).yaw, (TOUCH.lookSlop + 5) * TOUCH.lookRadPerPx, 1e-9, 'all of the way from where it landed');
  fingerMove(f, 1, 300 + TOUCH.lookSlop + 5 + 10, 200);
  near(takeLook(f, 1).yaw, 10 * TOUCH.lookRadPerPx, 1e-9, 'afterwards every pixel counts');
  assert.equal(takeLook(f, 1).yaw, 0, 'taken once');
});

test('fingers: a long jump is spread over the next frames, never lost up to the backlog', () => {
  const f = createFingers();
  fingerDown(f, 1, hit.look, 0, 0);
  fingerMove(f, 1, 600, 0);
  let turned = 0, frames = 0;
  for (; frames < 10; frames++) {
    const s = takeLook(f, 1);
    if (!s.yaw) break;
    assert.ok(Math.abs(s.yaw) <= TOUCH.lookMaxStep + 1e-9);
    turned += s.yaw;
  }
  near(turned, 600 * TOUCH.lookRadPerPx, 1e-9);
  assert.ok(frames >= 2, 'it took more than one frame');
});

test('fingers: clear lets go of everything', () => {
  const f = createFingers();
  fingerDown(f, 1, hit.fire, 1, 1);
  fingerDown(f, 2, hit.move, 1, 1);
  fingerDown(f, 3, hit.look, 1, 1);
  fingersClear(f);
  assert.equal(buttonHeld(f, 'fire'), false);
  assert.equal(stickOf(f), null);
  assert.equal(fingerDown(f, 4, hit.look, 1, 1).role, 'look');
  assert.equal(fingerDown(f, 5, hit.move, 1, 1).role, 'stick');
});

// ------------------------------------------------------------------------ the layout
const HUD_PARTS = ['radar', 'health', 'ammo', 'score', 'wave', 'feed'];

/** What is wrong with the layout of one window: a list of sentences, empty when the contract holds. */
function layoutProblems(w, h, safe) {
  const bad = [];
  const where = ` at ${w}x${h}${safe.left ? ' with a notch' : ''}`;
  const L = touchLayout(w, h, safe);
  const names = Object.keys(L.buttons);
  for (const n of ['fire', 'aim', 'jump', 'crouch', 'reload', 'grenade', 'prev', 'next', 'pause', 'map', 'weapons']) {
    if (!L.buttons[n]) bad.push('the layout has no ' + n + where);
  }
  for (const n of names) {
    const bb = box(L.buttons[n]);
    if (bb.w < TOUCH.minTarget - 1e-9 || bb.h < TOUCH.minTarget - 1e-9) bad.push(`${n} is under ${TOUCH.minTarget} px${where}: ${bb.w}x${bb.h}`);
    if (bb.x < (safe.left || 0) - 1e-9 || bb.y < (safe.top || 0) - 1e-9) bad.push(`${n} is outside the safe area (left, top)${where}`);
    if (bb.x + bb.w > w - (safe.right || 0) + 1e-9 || bb.y + bb.h > h - (safe.bottom || 0) + 1e-9) bad.push(`${n} is outside the safe area (right, bottom)${where}`);
  }
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      if (touches(L.buttons[names[i]], L.buttons[names[j]])) bad.push(`${names[i]} and ${names[j]} overlap${where}`);
    }
  }
  // what the HUD keeps: the buttons stay off every part of it that is not itself a button
  for (const part of HUD_PARTS) {
    const z = L.hud[part];
    if (!(z && z.w > 0 && z.h > 0)) { bad.push('the HUD part ' + part + ' has no place' + where); continue; }
    for (const n of names) {
      if (n === 'map' || n === 'weapons') continue;   // the radar and the ammunition block are themselves those buttons
      if (touches(L.buttons[n], rect(z))) bad.push(`${n} covers the ${part}${where}`);
    }
    if (z.x < -1e-9 || z.y < -1e-9 || z.x + z.w > w + 1e-9 || z.y + z.h > h + 1e-9) bad.push(`the ${part} is not in the window${where}`);
  }
  // the HUD parts keep out of each other, every pair of them
  for (let i = 0; i < HUD_PARTS.length; i++) {
    for (let j = i + 1; j < HUD_PARTS.length; j++) {
      if (overlap(L.hud[HUD_PARTS[i]], L.hud[HUD_PARTS[j]])) bad.push(`the ${HUD_PARTS[i]} and the ${HUD_PARTS[j]} overlap${where}`);
    }
  }
  // the banner and the boss bar (centred, with equal margins) stay clear of the radar, the score and the feed
  if (L.banner.left !== L.banner.right) bad.push('the banner is not centred' + where);
  if (L.banner.left < L.hud.radar.x + L.hud.radar.w) bad.push('the banner is over the radar' + where);
  if (w - L.banner.right > L.hud.score.x || w - L.banner.right > L.hud.feed.x) bad.push('the banner is over the score or the feed' + where);
  if (w - L.banner.left - L.banner.right < 160) bad.push('the banner is too narrow for a title' + where + ': ' + (w - L.banner.left - L.banner.right));
  // the radar is the map button, the ammunition block is the weapons button
  const mb = box(L.buttons.map);
  if (mb.x !== L.hud.radar.x || mb.y !== L.hud.radar.y || mb.w !== L.hud.radar.w || mb.h !== L.hud.radar.h) bad.push('the map button is not the radar' + where);
  const radarMin = L.compact ? TOUCH.radar.compactMin : TOUCH.radar.min;   // a little smaller when the health stands under it
  if (L.hud.radar.w < radarMin - 1e-9 || L.hud.radar.w > TOUCH.radar.max + 1e-9) bad.push('the radar is ' + L.hud.radar.w + ' px' + where);
  // the kill feed holds at least one line of its own, in the room above the buttons
  if (!(L.feed.lines >= 1 && L.feed.lines <= 5)) bad.push('the feed shows ' + L.feed.lines + ' lines' + where);
  if (L.hud.feed.h < L.feed.lines * L.feed.lineH + (L.feed.lines - 1) * L.feed.gap - 1e-9) bad.push('the feed is too low for its lines' + where);
  return bad;
}

test('the layout of every phone window: big enough, inside the window, apart from each other and from the HUD', () => {
  const bad = [];
  for (const [w, h, safe] of WINDOWS) bad.push(...layoutProblems(w, h, safe));
  assert.deepEqual(bad, []);
});

test('the layout holds in every window from 540x280 to 950x420, with a notch and without, not just in four of them', () => {
  const bad = [];
  let n = 0;
  for (const safe of [{}, NOTCH]) {
    for (let w = 540; w <= 950; w += 10) {
      for (let h = 280; h <= 420; h += 10) { bad.push(...layoutProblems(w, h, safe)); n++; }
    }
  }
  assert.equal(n, 2 * 42 * 15);
  assert.equal(bad.length, 0, bad.length + ' problems, the first ten:\n' + bad.slice(0, 10).join('\n'));
});

test('the layout: a short window still has room for the kill feed, and the feed never reaches a button', () => {
  const tall = touchLayout(844, 390, {}), small = touchLayout(540, 280, NOTCH);
  assert.equal(tall.feed.lines, 5, 'five lines fit on a phone of the usual size');
  assert.ok(small.feed.lines >= 1 && small.feed.lines < 5, 'a notched small window shows fewer lines: ' + small.feed.lines);
  for (const L of [tall, small]) {
    for (const n of ['jump', 'crouch', 'grenade', 'fire', 'aim', 'reload']) assert.ok(!touches(L.buttons[n], rect(L.hud.feed)), n);
  }
});

test('the layout: fire is the biggest button and sits at the bottom right', () => {
  for (const [w, h] of SIZES) {
    const L = touchLayout(w, h, {});
    const fire = L.buttons.fire;
    for (const n of Object.keys(L.buttons)) {
      if (n === 'fire' || L.buttons[n].shape !== 'circle') continue;
      assert.ok(fire.r > L.buttons[n].r, 'fire is bigger than ' + n);
    }
    assert.ok(fire.x > w * 0.75 && fire.y > h * 0.5, 'fire is bottom right at ' + w + 'x' + h);
    assert.ok(L.stick.radius >= 40, 'a stick a thumb can use');
    assert.ok(L.stick.home.x < w * TOUCH.moveZone.w, 'the idle mark is in the stick zone');
  }
});

test('the layout: a bigger window gets bigger buttons, but within bounds', () => {
  const small = touchLayout(844, 390, {}), big = touchLayout(2000, 1200, {});
  assert.ok(big.buttons.fire.r > small.buttons.fire.r);
  assert.ok(big.buttons.fire.r <= TOUCH.button.fire * TOUCH.scaleMax / 2 + 1e-9, 'capped');
  const tiny = touchLayout(320, 200, {});
  assert.ok(tiny.buttons.reload.r * 2 >= TOUCH.minTarget, 'never under the minimum');
});

test('the hit test: a button wins, the lower left is the stick, the rest is the look', () => {
  const L = touchLayout(844, 390, {});
  const fire = L.buttons.fire;
  assert.deepEqual(hitTest(L, fire.x, fire.y), { kind: 'button', id: 'fire' });
  assert.deepEqual(hitTest(L, fire.x + fire.r + TOUCH.hitSlop - 1, fire.y), { kind: 'button', id: 'fire' }, 'a little slack round a button');
  const radar = L.hud.radar;
  assert.deepEqual(hitTest(L, radar.x + radar.w / 2, radar.y + radar.h / 2), { kind: 'button', id: 'map' }, 'the radar opens the big map');
  const pause = L.buttons.pause;
  assert.deepEqual(hitTest(L, pause.x, pause.y), { kind: 'button', id: 'pause' });
  const ammo = L.hud.ammo;
  assert.deepEqual(hitTest(L, ammo.x + ammo.w / 2, ammo.y + ammo.h / 2), { kind: 'button', id: 'weapons' });
  assert.deepEqual(hitTest(L, 60, 300), { kind: 'move' }, 'lower left');
  assert.deepEqual(hitTest(L, 160, 20), { kind: 'look' }, 'above the stick zone, beside the radar');
  assert.deepEqual(hitTest(L, 430, 190), { kind: 'look' }, 'the middle of the screen');
  assert.deepEqual(hitTest(L, 600, 100), { kind: 'look' }, 'the upper right');
  assert.deepEqual(hitTest(L, 844 * TOUCH.moveZone.w + 5, 150), { kind: 'look' }, 'right of the stick zone');
  // every button answers at its own centre, never as another one
  for (const n of Object.keys(L.buttons)) {
    const b = L.buttons[n], cx = b.shape === 'circle' ? b.x : b.x + b.w / 2, cy = b.shape === 'circle' ? b.y : b.y + b.h / 2;
    assert.deepEqual(hitTest(L, cx, cy), { kind: 'button', id: n });
  }
});

test('the slot strip: up to ten chips of 44 px or more, in rows, clear of the buttons', () => {
  for (const [w, h, safe] of WINDOWS) {
    {
      const L = touchLayout(w, h, safe);
      for (const count of [1, 2, 5, 6, 10]) {
        const S = slotStripLayout(L, count);
        const where = ` with ${count} at ${w}x${h}`;
        assert.equal(S.cells.length, count);
        for (const c of S.cells) {
          assert.ok(c.w >= TOUCH.minTarget && c.h >= TOUCH.minTarget, 'a chip is big enough' + where);
          assert.ok(c.x >= (safe.left || 0) && c.y >= (safe.top || 0) && c.x + c.w <= w - (safe.right || 0) && c.y + c.h <= h - (safe.bottom || 0), 'the chip is inside the window' + where);
          for (const n of Object.keys(L.buttons)) {
            if (n === 'weapons') continue;
            assert.ok(!touches(L.buttons[n], rect(c)), `a chip does not cover ${n}${where}`);
          }
        }
        for (let i = 0; i < S.cells.length; i++) for (let j = i + 1; j < S.cells.length; j++) assert.ok(!overlap(S.cells[i], S.cells[j]), 'chips are apart' + where);
        assert.ok(S.rows === Math.ceil(count / TOUCH.chipCols), 'rows' + where);
      }
      // the chips are in slot order, left to right, row after row
      const S = slotStripLayout(L, 7);
      assert.ok(S.cells[1].x > S.cells[0].x && S.cells[5].y > S.cells[0].y && S.cells[5].x === S.cells[0].x);
    }
  }
});

test('the buttons map onto actions the game has, and say how they act', () => {
  for (const [btn, action] of Object.entries(TOUCH_ACTIONS)) {
    assert.ok(ACTIONS.includes(action), `${btn} -> ${action} is an input action`);
    assert.ok(BUTTON_KIND[btn], `${btn} has a kind`);
  }
  assert.equal(BUTTON_KIND.fire, 'hold');
  assert.equal(BUTTON_KIND.aim, 'toggle');
  assert.equal(BUTTON_KIND.crouch, 'toggle');
  assert.equal(BUTTON_KIND.pause, 'tap');
  for (const n of ['fire', 'aim', 'jump', 'crouch', 'reload', 'grenade', 'prev', 'next', 'pause', 'map', 'weapons']) assert.ok(BUTTON_KIND[n], 'kind of ' + n);
  assert.equal(TOUCH_ACTIONS.fire, 'fire');
  assert.equal(TOUCH_ACTIONS.grenade, 'grenade');
  assert.equal(TOUCH_ACTIONS.map, 'map');
});

test('TOUCH numbers: every button is made at least as big as a finger needs', () => {
  assert.ok(TOUCH.minTarget >= 44);
  for (const [n, d] of Object.entries(TOUCH.button)) assert.ok(d >= TOUCH.minTarget, n + ' is ' + d);
  assert.ok(TOUCH.chip >= TOUCH.minTarget);
  assert.ok(TOUCH.sprintOn > TOUCH.sprintOff, 'the sprint has hysteresis');
  assert.ok(TOUCH.stickDeadzone < TOUCH.stickOuter);
});

