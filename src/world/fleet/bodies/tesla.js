// The four saloons and crossovers (Model 3, S, X, Y), lofted from their catalogue numbers.

import { C } from '../surfaces.js';

export const TESLA = {
  // The four saloons and crossovers are lofted from their catalogue numbers (core/fleet.js): H the roof,
  // B the beltline (the foot of the side windows at the middle doors), G the ground clearance. Model 3 is a
  // saloon with a short boot lid; Model S a longer liftback whose rear window runs almost to the tail;
  // Model Y a crossover with a fastback hatch over a tall tail; Model X the tallest, its roof long and level
  // behind a windscreen that reaches over the front seats, its tailgate nearly upright.
  // The 3 and the S are kept well apart on purpose (wave 17, task F2: they had the same height and almost the same length, and
  // their side profiles were 0.09 m apart at the closest): the 3 is cab-forward, its windscreen foot 1.5 m behind the nose, its
  // roof short (it ends at two thirds of the length) over a steep rear window and a level boot lid; the S has its windscreen set
  // back 2.0 m behind a long hood and a roof that holds on to three quarters of the length before it falls, slowly, to the low lip.
  model3(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR, H = c.v.height, B = c.v.belt, G = c.v.clearance;
    const xa = xF - 0.86, xb = xa - c.v.wheelbase;
    c.axle(xa, { w: 0.235, rimR: 0.229, style: 'aero', ra: R + 0.045 });
    c.axle(xb, { w: 0.235, rimR: 0.229, style: 'aero', ra: R + 0.045 });
    // a cab-forward saloon: a short hood, the roof ending at xF - 3.12, the rear window falling to the lid at xF - 3.9
    const cowl = xF - 1.5, roofF = xF - 2.42, roofR = xF - 3.12, deck = xF - 3.9;
    c.hull({
      keys: [
        [xF, 0.32, 0.5, 0.52, hw * 0.7, hw * 0.55],
        [xF - 0.05, 0.24, 0.6, 0.62, hw * 0.87, hw * 0.7],
        [xF - 0.16, 0.2, 0.68, 0.69, hw * 0.955, hw * 0.79],
        [xF - 0.45, G + 0.04, 0.76, 0.765, hw * 0.99, hw * 0.83],
        [xF - 0.86, G + 0.03, 0.83, 0.82, hw, hw * 0.83],
        [xF - 1.25, G + 0.025, 0.89, 0.875, hw, hw * 0.8],
        [cowl, G + 0.02, B - 0.05, B - 0.04, hw, hw * 0.76],
        [xF - 2.0, G + 0.02, B - 0.025, 1.26, hw, hw * 0.69],
        [roofF, G + 0.02, B - 0.01, H - 0.025, hw, hw * 0.64],
        [xF - 2.78, G + 0.02, B, H, hw, hw * 0.63],
        [roofR, G + 0.025, B + 0.01, H - 0.04, hw, hw * 0.64],
        [xF - 3.55, G + 0.04, B + 0.02, 1.08, hw * 0.995, hw * 0.7],
        [deck, G + 0.07, B + 0.025, 1.04, hw * 0.98, hw * 0.76],
        [xF - 4.5, 0.26, B + 0.01, 1.02, hw * 0.95, hw * 0.77],
        [-xF + 0.07, 0.31, 0.93, 0.975, hw * 0.88, hw * 0.72],
        [-xF, 0.37, 0.8, 0.85, hw * 0.79, hw * 0.62],
      ],
      shape: { glassMid: 0.5, bulge: 0.025, rail: 0.035, low: 0.5 },
      // zones.deck is where the rear glass ends and where the cut of the boot lid and the shelf of the cabin start: 10 cm behind the
      // foot of the window curve, so that the lid is a panel of its own. With the S's step and window below it keeps the triangle
      // totals the release notes of 1.7.0 print (block 88920, the thirteen models 72592): the 3 has 32 triangles fewer, the S 32 more.
      zones: { cowl, roofF, roofR, deck: deck - 0.1, sideF: cowl - 0.12, sideR: xF - 3.75, pillars: [[xF - 2.8, 0.05]], roof: 'glass' },
    });
    // lamps: slim headlights over the corners, the tail lamps wrapping round
    c.side(C.lamp, xF - 0.42, xF - 0.04, (x) => c.crest(x) - 0.085, (x) => c.crest(x) - 0.012);
    c.side(C.head, xF - 0.36, xF - 0.08, (x) => c.crest(x) - 0.07, (x) => c.crest(x) - 0.026, { out: 0.007 });
    c.side(C.tail, -xF + 0.03, -xF + 0.4, (x) => c.crest(x) - 0.075, (x) => c.crest(x) - 0.01, { out: 0.006 });
    c.lampEnd(C.tail, -1, hw * 0.42, hw * 0.74, 0.83, 0.89);
    c.end(C.grille, 1, -hw * 0.42, hw * 0.42, 0.37, 0.43, { both: false });
    c.end(C.matte, -1, -hw * 0.62, hw * 0.62, 0.36, 0.46, { both: false });
    c.seams([cowl - 0.05, xF - 2.8, xF - 3.8], G + 0.12, B - 0.02);
    c.handles([xF - 2.2, xF - 3.3], B - 0.08, { len: 0.16 });
    c.mirrors(cowl - 0.12, B + 0.01, { len: 0.19 });
  },

  modelS(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR, H = c.v.height, B = c.v.belt, G = c.v.clearance;
    const xa = xF - 0.95, xb = xa - c.v.wheelbase;
    const wo = { w: 0.245, rimR: 0.241, style: 'spoke10', rim: C.rimGrey, ra: R + 0.045 };
    c.axle(xa, wo); c.axle(xb, wo);
    // the liftback: a long hood and a windscreen set back, a roof that holds on to xF - 3.65, the rear window from there nearly to
    // the tail, a small lip
    const cowl = xF - 2.0, roofF = xF - 3.1, roofR = xF - 3.65, deck = xF - 4.72;
    c.hull({
      keys: [
        [xF, 0.3, 0.42, 0.46, hw * 0.68, hw * 0.55],
        [xF - 0.05, 0.22, 0.52, 0.55, hw * 0.86, hw * 0.7],
        [xF - 0.18, 0.18, 0.6, 0.615, hw * 0.95, hw * 0.79],
        [xF - 0.55, G + 0.035, 0.68, 0.69, hw * 0.99, hw * 0.83],
        [xF - 1.0, G + 0.025, 0.75, 0.745, hw, hw * 0.83],
        [cowl, G + 0.02, B - 0.06, B - 0.05, hw, hw * 0.77],
        [xF - 2.55, G + 0.015, B - 0.03, 1.15, hw, hw * 0.69],
        [roofF, G + 0.015, B - 0.01, H - 0.03, hw, hw * 0.63],
        [xF - 3.37, G + 0.02, B, H, hw, hw * 0.62],
        [roofR, G + 0.025, B + 0.01, H - 0.045, hw, hw * 0.635],
        [xF - 4.12, G + 0.05, B + 0.025, 1.17, hw * 0.995, hw * 0.7],
        [deck, G + 0.12, B + 0.03, 0.93, hw * 0.96, hw * 0.77],
        [xF - 4.86, 0.29, B + 0.02, 0.92, hw * 0.92, hw * 0.76],
        [-xF + 0.05, 0.33, 0.83, 0.88, hw * 0.86, hw * 0.71],
        [-xF, 0.38, 0.72, 0.77, hw * 0.78, hw * 0.62],
      ],
      // the loft step 0.158 (0.16 elsewhere) and the quarter glass behind the rear door (sideR) belong to the triangle totals above
      shape: { glassMid: 0.5, bulge: 0.02, rail: 0.03, low: 0.5 }, step: 0.158,
      zones: { cowl, roofF, roofR, deck, sideF: cowl - 0.06, sideR: xF - 4.42, pillars: [[xF - 3.3, 0.05]], roof: 'glass' },
    });
    c.side(C.lamp, xF - 0.46, xF - 0.04, (x) => c.crest(x) - 0.08, (x) => c.crest(x) - 0.012);
    c.side(C.head, xF - 0.42, xF - 0.1, (x) => c.crest(x) - 0.066, (x) => c.crest(x) - 0.026, { out: 0.007 });
    c.side(C.tail, -xF + 0.03, -xF + 0.45, (x) => c.crest(x) - 0.075, (x) => c.crest(x) - 0.01, { out: 0.006 });
    c.lampEnd(C.tail, -1, hw * 0.48, hw * 0.76, 0.77, 0.83);
    c.end(C.grille, 1, -hw * 0.5, hw * 0.5, 0.33, 0.4, { both: false });
    c.end(C.matte, -1, -hw * 0.64, hw * 0.64, 0.4, 0.5, { both: false });
    c.top(C.trim, deck - 0.1, deck - 0.02, -hw * 0.72, hw * 0.72, { out: 0.012 });      // the lip of the liftback
    c.seams([cowl - 0.05, xF - 3.3, xF - 4.3], G + 0.12, B - 0.03);
    c.handles([xF - 2.65, xF - 3.85], B - 0.09, { len: 0.2, paint: C.chrome });
    c.mirrors(cowl - 0.1, B, { len: 0.2 });
  },

  modelX(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR, H = c.v.height, B = c.v.belt, G = c.v.clearance;
    const xa = xF - 0.98, xb = xa - c.v.wheelbase;
    const wo = { w: 0.265, rimR: 0.254, style: 'turbine', rim: C.rimSilver, ra: R + 0.05 };
    c.axle(xa, wo); c.axle(xb, wo);
    // a tall, rounded nose; the windscreen runs on over the front seats; the roof stays high to the
    // tailgate, which stands nearly upright
    const cowl = xF - 1.7, roofF = xF - 2.95, roofR = xF - 4.2, deck = xF - 4.9;
    c.hull({
      keys: [
        [xF, 0.4, 0.64, 0.68, hw * 0.72, hw * 0.58],
        [xF - 0.06, 0.31, 0.75, 0.78, hw * 0.87, hw * 0.71],
        [xF - 0.22, 0.26, 0.85, 0.865, hw * 0.955, hw * 0.8],
        [xF - 0.65, G + 0.04, 0.98, 0.985, hw * 0.99, hw * 0.83],
        [xF - 1.2, G + 0.025, 1.06, 1.06, hw, hw * 0.82],
        [cowl, G + 0.02, B - 0.04, B - 0.03, hw, hw * 0.78],
        [xF - 2.3, G + 0.02, B - 0.02, 1.42, hw, hw * 0.71],
        [roofF, G + 0.02, B - 0.005, H - 0.025, hw, hw * 0.67],
        [xF - 3.35, G + 0.02, B, H, hw, hw * 0.66],
        [xF - 3.9, G + 0.025, B + 0.02, H - 0.03, hw, hw * 0.67],
        [roofR, G + 0.04, B + 0.035, H - 0.095, hw * 0.995, hw * 0.69],
        [xF - 4.6, G + 0.08, B + 0.04, 1.52, hw * 0.98, hw * 0.74],
        [deck, 0.33, B + 0.02, 1.4, hw * 0.94, hw * 0.79],
        [-xF + 0.04, 0.38, B - 0.04, 1.36, hw * 0.89, hw * 0.78],
        [-xF, 0.44, 0.94, 1.06, hw * 0.8, hw * 0.68],
      ],
      shape: { glassMid: 0.5, bulge: 0.02, rail: 0.04, low: 0.5 },
      zones: { cowl, roofF, roofR, deck, sideF: cowl - 0.12, sideR: xF - 4.55, pillars: [[xF - 3.05, 0.05], [xF - 3.95, 0.045]], roof: 'body' },
    });
    c.side(C.lamp, xF - 0.45, xF - 0.05, (x) => 0.69 + (xF - x) * 0.13, (x) => 0.75 + (xF - x) * 0.12);
    c.side(C.head, xF - 0.4, xF - 0.1, (x) => 0.705 + (xF - x) * 0.13, (x) => 0.72 + (xF - x) * 0.12, { out: 0.007 });
    c.side(C.tail, -xF + 0.03, -xF + 0.42, 1.0, 1.07, { out: 0.006 });
    c.lampEnd(C.tail, -1, hw * 0.45, hw * 0.75, 1.0, 1.05);
    c.end(C.grille, 1, -hw * 0.5, hw * 0.5, 0.42, 0.5, { both: false });
    c.end(C.matte, -1, -hw * 0.66, hw * 0.66, 0.45, 0.58, { both: false });
    c.top(C.trim, deck - 0.1, deck - 0.02, -hw * 0.72, hw * 0.72, { out: 0.012 });   // the spoiler lip of the tailgate
    // the falcon wings: a seam along the roof each side, the front doors' cut
    c.top(C.seam, xF - 3.95, xF - 3.05, hw * 0.3, hw * 0.32, { out: 0.003, both: true });
    c.seams([cowl - 0.06, xF - 3.05, xF - 4.2], G + 0.12, B - 0.04);
    c.handles([xF - 2.6, xF - 3.6], B - 0.12, { len: 0.18 });
    c.mirrors(cowl - 0.12, B - 0.01, { len: 0.21 });
  },

  modelY(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR, H = c.v.height, B = c.v.belt, G = c.v.clearance;
    const xa = xF - 0.89, xb = xa - c.v.wheelbase;
    const wo = { w: 0.255, rimR: 0.241, style: 'aero', blade: C.rimSilver, ra: R + 0.05 };
    c.axle(xa, wo); c.axle(xb, wo);
    // a high, short nose; the roof falls as a fastback hatch to a lip over a tall tail
    const cowl = xF - 1.5, roofF = xF - 2.5, roofR = xF - 3.65, deck = xF - 4.6;
    c.hull({
      keys: [
        [xF, 0.38, 0.66, 0.7, hw * 0.74, hw * 0.6],
        [xF - 0.05, 0.3, 0.76, 0.79, hw * 0.88, hw * 0.72],
        [xF - 0.2, 0.25, 0.86, 0.875, hw * 0.96, hw * 0.8],
        [xF - 0.6, G + 0.04, 0.95, 0.955, hw * 0.995, hw * 0.83],
        [xF - 1.05, G + 0.025, 1.0, 0.995, hw, hw * 0.81],
        [cowl, G + 0.02, B - 0.05, B - 0.04, hw, hw * 0.77],
        [xF - 2.05, G + 0.02, B - 0.025, 1.34, hw, hw * 0.7],
        [roofF, G + 0.02, B - 0.01, H - 0.035, hw, hw * 0.66],
        [xF - 2.95, G + 0.02, B, H, hw, hw * 0.65],
        [xF - 3.35, G + 0.025, B + 0.015, H - 0.03, hw, hw * 0.66],
        [roofR, G + 0.035, B + 0.03, H - 0.085, hw * 0.995, hw * 0.68],
        [xF - 4.15, G + 0.07, B + 0.045, 1.3, hw * 0.98, hw * 0.74],
        [deck, 0.31, B + 0.035, 1.15, hw * 0.94, hw * 0.8],
        [-xF + 0.04, 0.37, B - 0.02, 1.1, hw * 0.88, hw * 0.77],
        [-xF, 0.43, 0.9, 0.99, hw * 0.8, hw * 0.66],
      ],
      shape: { glassMid: 0.5, bulge: 0.025, rail: 0.035, low: 0.5 },
      zones: { cowl, roofF, roofR, deck, sideF: cowl - 0.1, sideR: xF - 4.15, pillars: [[xF - 2.98, 0.05]], roof: 'glass', sill: C.matte },
    });
    // the 2026 face: a thin light bar right across the nose, the headlamps low in the corners
    c.end(C.head, 1, -hw * 0.66, hw * 0.66, 0.7, 0.715, { both: false });
    c.side(C.head, xF - 0.16, xF - 0.06, 0.72, 0.735, { out: 0.006 });
    c.side(C.lamp, xF - 0.3, xF - 0.03, 0.5, 0.59, { out: 0.006 });
    c.side(C.head, xF - 0.24, xF - 0.06, 0.53, 0.56, { out: 0.008 });
    c.end(C.grille, 1, -hw * 0.5, hw * 0.5, 0.42, 0.49, { both: false });
    // the tail: one light bar across, wrapping into the sides
    c.lampEnd(C.tail, -1, -hw * 0.82, hw * 0.82, 1.0, 1.025, { both: false });
    c.side(C.tail, -xF + 0.03, -xF + 0.34, 1.0, 1.05, { out: 0.006 });
    c.end(C.matte, -1, -hw * 0.66, hw * 0.66, 0.44, 0.56, { both: false });
    c.top(C.trim, deck - 0.1, deck - 0.02, -hw * 0.72, hw * 0.72, { out: 0.012 });
    c.seams([cowl - 0.05, xF - 2.98, xF - 4.12], G + 0.13, B - 0.05);
    c.handles([xF - 2.32, xF - 3.5], B - 0.12, { len: 0.16 });
    c.mirrors(cowl - 0.12, B - 0.01, { len: 0.2 });
  },
};