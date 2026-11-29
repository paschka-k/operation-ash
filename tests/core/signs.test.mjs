// core/signs: the arithmetic of the sheets on the walls (wave 18, task 02). Which size of letters fits a line into a
// field, which stretch of a wall is free round a point, how wide a sheet may be on that stretch. Pure: the text is
// measured by the canvas and the wall is probed by the world, both outside; here they are numbers and a stand-in probe.
import { test, assert, near } from '../harness.mjs';
import { fitFontPx, freeSpan, fitSheet } from '../../src/core/signs.js';

// ---- fitFontPx(widthAt1px, maxWidth, maxPx, minPx)

test('fitFontPx: a line that fits at the largest size keeps it', () => {
  // 190 px wide at 38 px is 5 px a pixel of size; the field is 240 px
  assert.equal(fitFontPx(5, 240, 38, 8), 38);
});

test('fitFontPx: a line that is too wide gets the largest whole size that fits', () => {
  // "ОПАСНО · МИНЫ": 325 px at 38 px, 8.55 px a pixel of size; a field of 240 px takes 28 px (28 x 8.55 = 239.4, 29 x 8.55 = 248)
  const per = 325 / 38;
  const px = fitFontPx(per, 240, 38, 8);
  assert.equal(px, 28);
  assert.ok(px * per <= 240 && (px + 1) * per > 240);
});

test('fitFontPx: a line that fits exactly takes the size it fits at, not one less', () => {
  assert.equal(fitFontPx(10, 100, 50, 8), 10);
  // 0.3 / 0.1 is 2.9999999999999996 in floating point
  assert.equal(fitFontPx(0.1, 0.3, 50, 1), 3);
});

test('fitFontPx: never below the smallest size, even when that overflows; never above the largest', () => {
  assert.equal(fitFontPx(20, 100, 38, 8), 8, '5 px would fit, 8 px is the floor');
  assert.equal(fitFontPx(20, 0, 38, 8), 8, 'no room at all');
  assert.equal(fitFontPx(1, 1000, 38, 8), 38);
  assert.equal(fitFontPx(5, 240, 6, 8), 8, 'a smallest size above the largest wins');
});

test('fitFontPx: nothing to measure (an empty line, a canvas that cannot measure) leaves the largest size', () => {
  assert.equal(fitFontPx(0, 240, 38, 8), 38);
  assert.equal(fitFontPx(NaN, 240, 38, 8), 38);
  assert.equal(fitFontPx(-3, 240, 38, 8), 38);
  assert.equal(fitFontPx(5, NaN, 38, 8), 38);
});

// ---- freeSpan(probe, half, step): probe(t) is "there is wall at t metres along from the centre"

/** A wall that is there where `there(t)`, and the offsets the span asked about. */
function wall(there) {
  const asked = [];
  return { asked, probe: (t) => { asked.push(t); return there(t); } };
}

test('freeSpan: a solid wall is free the whole way, half a sheet each side', () => {
  const { probe } = wall(() => true);
  assert.deepEqual(freeSpan(probe, 1, 0.25), { from: -1, to: 1 });
});

test('freeSpan: an opening on the left ends the span at the last wall before it', () => {
  // wall only where t > -0.6: -0.25 and -0.5 are wall, -0.75 is not
  const { probe } = wall((t) => t > -0.6);
  assert.deepEqual(freeSpan(probe, 1, 0.25), { from: -0.5, to: 1 });
});

test('freeSpan: an opening on the right ends the span at the last wall before it', () => {
  const { probe } = wall((t) => t < 0.3);
  assert.deepEqual(freeSpan(probe, 1, 0.25), { from: -1, to: 0.25 });
});

test('freeSpan: the centre in an opening is no span at all, even with wall all round it', () => {
  assert.equal(freeSpan(wall((t) => t !== 0).probe, 1, 0.25), null);
  assert.equal(freeSpan(wall(() => false).probe, 1, 0.25), null);
  assert.equal(freeSpan(wall((t) => Math.abs(t) > 0.1).probe, 1, 0.25), null, 'wall only at the sides');
});

test('freeSpan: only the stretch joined to the centre counts: wall beyond an opening is not reached', () => {
  const { probe } = wall((t) => Math.abs(t) < 0.6 || Math.abs(t) > 1.3);   // a window from 0.6 to 1.3 each side
  assert.deepEqual(freeSpan(probe, 2, 0.25), { from: -0.5, to: 0.5 });
});

test('freeSpan: a half that is not a whole number of steps is asked about at its end', () => {
  const full = wall(() => true);
  assert.deepEqual(freeSpan(full.probe, 0.9, 0.25), { from: -0.9, to: 0.9 });
  assert.ok(full.asked.includes(0.9) && full.asked.includes(-0.9), 'both ends of the reach were looked at');
  assert.deepEqual(freeSpan(wall((t) => Math.abs(t) < 0.8).probe, 0.9, 0.25), { from: -0.75, to: 0.75 });
});

test('freeSpan: the probe is never asked beyond half, and the centre is asked first', () => {
  const { probe, asked } = wall(() => true);
  freeSpan(probe, 0.95, 0.1);
  assert.equal(asked[0], 0);
  assert.ok(asked.every((t) => Math.abs(t) <= 0.95 + 1e-9), 'asked: ' + asked.join(', '));
});

test('freeSpan: half of nothing is the centre alone; a step that cannot walk is refused', () => {
  const span = freeSpan(wall(() => true).probe, 0, 0.1);
  assert.deepEqual(span, { from: 0, to: 0 });
  assert.ok(Object.is(span.from, 0) && Object.is(span.to, 0), 'plain zeros, not -0');
  assert.throws(() => freeSpan(() => true, 1, 0), /step/);
  assert.throws(() => freeSpan(() => true, 1, -0.1), /step/);
});

// ---- fitSheet(span, maxWidth, minWidth, margin): how wide the sheet is and where its middle is

test('fitSheet: a free stretch longer than the sheet keeps the sheet at full width, 5 cm to spare each side', () => {
  const s = fitSheet({ from: -1, to: 1 }, 1.9, 0.9);
  near(s.width, 1.9);
  near(s.shift, 0);
});

test('fitSheet: a shorter stretch shrinks the sheet to it less 10 cm, and the middle of the sheet is the middle of the stretch', () => {
  const s = fitSheet({ from: -0.4, to: 1 }, 1.9, 0.9);
  near(s.width, 1.3);
  near(s.shift, 0.3);
  const t = fitSheet({ from: -1, to: 0.2 }, 1.9, 0.9);
  near(t.width, 1.1);
  near(t.shift, -0.4);
  // the sheet lies inside the stretch with the margin: shift - width / 2 >= from + 0.05
  assert.ok(t.shift - t.width / 2 >= -1 + 0.05 - 1e-9 && t.shift + t.width / 2 <= 0.2 - 0.05 + 1e-9);
});

test('fitSheet: a sheet narrower than the least that reads is not drawn (stencil 0.9 m, poster 0.4 m)', () => {
  assert.equal(fitSheet({ from: -0.45, to: 0.35 }, 1.9, 0.9), null, '0.8 m of wall gives 0.7 m of sheet');
  assert.notEqual(fitSheet({ from: -0.5, to: 0.5 }, 1.9, 0.9), null, '1.0 m of wall gives exactly 0.9 m');
  assert.equal(fitSheet({ from: -0.25, to: 0.15 }, 0.6, 0.4), null, '0.4 m of wall gives 0.3 m of poster');
  assert.notEqual(fitSheet({ from: -0.25, to: 0.25 }, 0.6, 0.4), null);
});

test('fitSheet: no span is no sheet', () => {
  assert.equal(fitSheet(null, 1.9, 0.9), null);
});
