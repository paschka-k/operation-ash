// core/signs: the arithmetic of the stencils and posters on the walls (wave 18). Pure: no canvas, no three, no world.
// The canvas measures the text and the world probes the wall; they hand over numbers and a function, and this decides.
//
//   fitFontPx    the size of letters at which a line of measured width fits its field
//   freeSpan     the stretch of wall round a point that is wall all the way (probe(t): "wall at t metres along")
//   fitSheet     how wide a sheet is on that stretch, and how far its middle is from the point; or none

/**
 * Font size in px at which a line fits a field. `widthAt1px` is the width of the line per pixel of size (measure it at
 * a large size and divide, so hinting does not skew it), `maxWidth` the field. The result is the largest whole size
 * that fits, at most `maxPx` and at least `minPx`; where even `minPx` is too big the line overflows and `minPx` is
 * still what comes back (the caller chose a floor that reads). A line that cannot be measured (width 0, NaN, no
 * field given) keeps `maxPx`.
 */
export function fitFontPx(widthAt1px, maxWidth, maxPx, minPx) {
  let px = maxPx;
  if (widthAt1px > 0 && Number.isFinite(widthAt1px) && Number.isFinite(maxWidth)) {
    const fit = maxWidth / widthAt1px;
    if (fit < maxPx) px = Math.floor(fit + 1e-9);   // 1e-9: 0.3 / 0.1 is 2.9999999999999996
  }
  return Math.max(minPx, Math.min(maxPx, px));
}

/**
 * The free stretch of a wall round the centre of a sheet. `probe(t)` says whether there is wall at t metres along the
 * wall from the centre (negative t is the other way); it is asked at 0, then every `step` out to `half` on both sides,
 * and at `half` itself when that is not a whole number of steps. The stretch is the run of wall joined to the centre:
 * it ends at the last asked point before the first one that is not wall, so wall beyond an opening does not count and
 * an opening narrower than `step` can slip between two points. Returns {from, to} (from <= 0 <= to), or null when
 * there is no wall at the centre.
 */
export function freeSpan(probe, half, step) {
  if (!(step > 0)) throw new RangeError('freeSpan: step must be positive, got ' + step);
  if (!probe(0)) return null;
  const reach = (sign) => {
    const whole = Math.floor(half / step + 1e-9);
    let at = 0;
    for (let k = 1; k <= whole; k++) {
      if (!probe(sign * k * step)) return at;
      at = k * step;
    }
    if (half > whole * step + 1e-9) {
      if (!probe(sign * half)) return at;
      at = half;
    }
    return at;
  };
  const left = reach(-1), right = reach(1);
  return { from: left === 0 ? 0 : -left, to: right };
}

/**
 * The sheet on a free stretch: {width, shift} where width is `maxWidth` or, when the stretch is shorter, the stretch
 * less `margin` (5 cm to spare at each end), and shift is how far the sheet's middle lies from the point the stretch
 * was taken round (the middle of the stretch). A sheet narrower than `minWidth` is not worth drawing: null, as is no stretch.
 */
export function fitSheet(span, maxWidth, minWidth, margin = 0.1) {
  if (!span) return null;
  const width = Math.min(maxWidth, span.to - span.from - margin);
  if (width < minWidth - 1e-9) return null;
  return { width, shift: (span.from + span.to) / 2 };
}
