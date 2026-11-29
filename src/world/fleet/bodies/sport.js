// The three roadsters and the open custom (CyberRoadster).

import { C, bodyPaint } from '../surfaces.js';
import { place } from '../math.js';
import { flatSection } from '../car.js';

export const SPORT = {
  roadster08(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR;
    const xa = xF - 0.78, xb = xa - c.v.wheelbase;
    c.axle(xa, { w: 0.195, rimR: 0.205, style: 'spoke5', ra: R + 0.05, R: R - 0.012 });
    c.axle(xb, { w: 0.225, rimR: 0.215, style: 'spoke5', ra: R + 0.05 });
    const cowl = xF - 1.48, roofF = xF - 1.98, open = [xF - 2.82, xF - 2.0];
    c.hull({
      keys: [
        [xF, 0.3, 0.42, 0.44, hw * 0.62, hw * 0.5],
        [xF - 0.06, 0.2, 0.54, 0.56, hw * 0.84, hw * 0.68],
        [xF - 0.25, 0.16, 0.66, 0.66, hw * 0.95, hw * 0.78],
        [xF - 0.75, 0.15, 0.76, 0.72, hw * 0.99, hw * 0.74],
        [cowl, 0.14, 0.8, 0.8, hw * 0.97, hw * 0.74],
        [roofF, 0.14, 0.8, 1.1, hw * 0.96, hw * 0.62],
        [xF - 2.02, 0.14, 0.8, 0.8, hw * 0.96, hw * 0.8],
        [xF - 2.8, 0.145, 0.82, 0.82, hw * 0.98, hw * 0.82],
        [xF - 2.86, 0.15, 0.84, 0.86, hw, hw * 0.84],
        [xF - 3.4, 0.17, 0.87, 0.89, hw, hw * 0.82],
        [-xF + 0.05, 0.25, 0.85, 0.88, hw * 0.92, hw * 0.75],
        [-xF, 0.32, 0.74, 0.8, hw * 0.84, hw * 0.66],
      ],
      shape: { glassMid: 0.5, bulge: 0.0, rail: 0.03, low: 0.55, belt: 0.95 },
      zones: { cowl, roofF, roofR: roofF - 0.1, deck: xF - 2.05, side: false, roof: 'glass', open, rail: C.trim },
      inner: (x) => x > open[0] && x < open[1],
    });
    // the cockpit: dash, seats, wheel, a hoop behind each seat (a tarpaulin rests on the hoops)
    c.tarpTop = (x) => (x > open[0] - 0.25 && x < open[1] + 0.1 ? 1.12 : 0);
    c.m.box(c.p(C.tub), 0.3, 0.26, hw * 1.7, open[1] - 0.05, 0.66, 0);
    c.seats(xF - 2.45, [-0.34, 0.34], 0.2, C.seatTan, { back: 0.55, w: 0.46 });
    c.steering(open[1] - 0.15, 0.78, 0.34);
    c.m.box(c.p(C.tub), 0.12, 0.3, hw * 1.7, open[0] + 0.05, 0.72, 0);
    for (const z of [-0.34, 0.34]) {
      c.m.tube(c.p(C.trim), [open[0] + 0.08, 0.85, z - 0.2], [open[0] + 0.02, 1.08, z], 0.025, 6);
      c.m.tube(c.p(C.trim), [open[0] + 0.02, 1.08, z], [open[0] + 0.08, 0.85, z + 0.2], 0.025, 6);
    }
    // teardrop headlamps, side intakes, four round tail lamps
    c.side(C.lamp, xF - 0.38, xF - 0.04, (x) => c.crest(x) - 0.1, (x) => c.crest(x) - 0.012);
    c.side(C.head, xF - 0.34, xF - 0.08, (x) => c.crest(x) - 0.085, (x) => c.crest(x) - 0.03, { out: 0.008 });
    c.side(C.matte, xF - 3.05, xF - 2.88, 0.38, 0.64, { out: -0.02 });
    for (const z of [hw * 0.45, hw * 0.72]) for (const s of [1, -1]) c.m.cyl(c.p(C.tail), 0.055, 0.03, -xF + 0.01, 0.66, z * s, 'x', 12);
    c.end(C.grille, 1, -hw * 0.45, hw * 0.45, 0.3, 0.38, { both: false });
    c.end(C.matte, -1, -hw * 0.5, hw * 0.5, 0.33, 0.42, { both: false });
    c.seams([cowl - 0.05, xF - 2.85], 0.25, 0.8);
    c.mirrors(cowl - 0.05, 0.85, { len: 0.16, h: 0.08 });
  },

  roadster17(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR;
    const xa = xF - 0.72, xb = xa - c.v.wheelbase;
    c.axle(xa, { w: 0.245, rimR: 0.254, style: 'turbine', rim: C.rimDark, ra: R + 0.04, caliper: 'red' });
    c.axle(xb, { w: 0.3, rimR: 0.266, style: 'turbine', rim: C.rimDark, ra: R + 0.045, R: R + 0.01, caliper: 'red' });
    const cowl = xF - 1.62, roofF = xF - 2.42, roofR = xF - 2.75, deck = xF - 3.62;
    c.hull({
      keys: [
        [xF, 0.27, 0.38, 0.4, hw * 0.6, hw * 0.48],
        [xF - 0.07, 0.18, 0.5, 0.52, hw * 0.83, hw * 0.66],
        [xF - 0.3, 0.14, 0.6, 0.6, hw * 0.93, hw * 0.76],
        [xF - 0.75, 0.135, 0.7, 0.66, hw * 0.96, hw * 0.74],
        [cowl, 0.13, 0.76, 0.8, hw * 0.92, hw * 0.66],
        [xF - 2.0, 0.13, 0.77, 1.04, hw * 0.92, hw * 0.56],
        [roofF, 0.13, 0.79, 1.17, hw * 0.93, hw * 0.5],
        [xF - 2.6, 0.13, 0.8, 1.18, hw * 0.95, hw * 0.5],
        [roofR, 0.135, 0.82, 1.15, hw * 0.98, hw * 0.52],
        [xF - 3.2, 0.14, 0.85, 1.0, hw, hw * 0.6],
        [deck, 0.16, 0.86, 0.9, hw * 0.99, hw * 0.74],
        [xF - 4.0, 0.2, 0.86, 0.9, hw * 0.94, hw * 0.78],
        [-xF, 0.3, 0.74, 0.8, hw * 0.84, hw * 0.66],
      ],
      shape: { glassMid: 0.45, bulge: 0.02, rail: 0.03, low: 0.45, belt: 0.93 },
      zones: { cowl, roofF, roofR, deck, sideF: cowl - 0.08, sideR: xF - 3.2, roof: 'glass' },
    });
    c.side(C.lamp, xF - 0.3, xF - 0.04, (x) => c.crest(x) - 0.09, (x) => c.crest(x) - 0.012);
    c.side(C.head, xF - 0.28, xF - 0.08, (x) => c.crest(x) - 0.075, (x) => c.crest(x) - 0.026, { out: 0.007 });
    c.side(C.tail, -xF + 0.02, -xF + 0.38, (x) => c.crest(x) - 0.06, (x) => c.crest(x) - 0.008, { out: 0.006 });
    c.lampEnd(C.tail, -1, hw * 0.3, hw * 0.75, 0.79, 0.82);
    c.end(C.grille, 1, -hw * 0.5, hw * 0.5, 0.24, 0.32, { both: false });
    c.end(C.matte, -1, -hw * 0.7, hw * 0.7, 0.24, 0.4, { both: false });
    c.side(C.matte, xF - 3.25, xF - 2.95, 0.4, 0.62, { out: -0.015 });
    c.seams([cowl - 0.04, xF - 2.9], 0.22, 0.78);
    c.handles([xF - 2.65], 0.72, { len: 0.12 });
    c.mirrors(cowl - 0.08, 0.84, { len: 0.17, h: 0.08 });
  },

  roadster26(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR;
    const xa = xF - 0.74, xb = xa - c.v.wheelbase;
    c.axle(xa, { w: 0.265, rimR: 0.266, style: 'blade', rim: C.rimDark, ra: R + 0.04, caliper: 'red' });
    c.axle(xb, { w: 0.315, rimR: 0.279, style: 'blade', rim: C.rimDark, ra: R + 0.045, R: R + 0.01, caliper: 'red' });
    const cowl = xF - 1.58, roofF = xF - 2.4, roofR = xF - 2.82, deck = xF - 3.55;
    c.hull({
      keys: [
        [xF, 0.24, 0.32, 0.34, hw * 0.66, hw * 0.56],
        [xF - 0.05, 0.16, 0.44, 0.46, hw * 0.88, hw * 0.74],
        [xF - 0.35, 0.13, 0.58, 0.58, hw * 0.96, hw * 0.78],
        [xF - 0.85, 0.125, 0.69, 0.66, hw, hw * 0.76],
        [cowl, 0.12, 0.76, 0.78, hw * 0.95, hw * 0.68],
        [roofF, 0.12, 0.79, 1.14, hw * 0.94, hw * 0.52],
        [xF - 2.62, 0.12, 0.8, 1.16, hw * 0.96, hw * 0.52],
        [roofR, 0.125, 0.82, 1.1, hw * 0.98, hw * 0.55],
        [deck, 0.14, 0.85, 0.9, hw, hw * 0.8],
        [-xF + 0.04, 0.2, 0.85, 0.9, hw * 0.98, hw * 0.84],
        [-xF, 0.26, 0.8, 0.86, hw * 0.94, hw * 0.8],
      ],
      smooth: false, step: 0.12, smoothDeg: 22,
      shape: { glassMid: 0.45, bulge: 0.0, rail: 0.03, low: 0.42, belt: 0.95 },
      zones: { cowl, roofF, roofR, deck, sideF: cowl - 0.06, sideR: xF - 3.0, roof: 'glass' },
    });
    // triangular lamps in the corners of the low nose
    for (const s of [1, -1]) {
      const z0 = hw * 0.62, x0 = xF - 0.36;
      c.m.with(place(0, 0, 0, 0, 0, 0, 1, 1, s), () => {
        const A = [x0, 0.585, z0 + 0.12], B = [xF - 0.05, 0.47, z0 + 0.14], K = [x0 + 0.1, 0.6, z0 - 0.18];
        const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], AB = mid(A, B), BK = mid(B, K), KA = mid(K, A);
        for (const t of [[A, AB, KA], [AB, B, BK], [KA, BK, K], [AB, BK, KA]]) c.m.tri(t[0], t[1], t[2], c.p(C.head));
        c.m.tri([x0 - 0.02, 0.58, z0 + 0.14], [xF - 0.03, 0.455, z0 + 0.16], [x0 + 0.1, 0.594, z0 - 0.21], c.p(C.lamp));
      });
    }
    // a light bar across the tail, the diffuser with four nozzles, the spoiler up
    c.lampEnd(C.tail, -1, -hw * 0.92, hw * 0.92, 0.8, 0.82, { both: false, inset: 0.02 });
    c.end(C.matte, -1, -hw * 0.85, hw * 0.85, 0.18, 0.42, { both: false });
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.24;
      c.m.cyl(c.p(C.nozzle), 0.055, 0.12, -xF + 0.06, 0.3, z, 'x', 12, 0.045);
      c.m.cyl(c.p(C.under), 0.04, 0.02, -xF, 0.3, z, 'x', 10);
    }
    for (let i = 0; i < 5; i++) c.m.box(c.p(C.matte), 0.4, 0.14, 0.012, -xF + 0.22, 0.2, (i - 2) * 0.3);
    const sx = -xF + 0.28;
    for (const z of [-0.45, 0.45]) c.m.box(c.p(C.trim), 0.12, 0.2, 0.025, sx + 0.02, 0.96, z, 0, 0, 0.25);
    c.m.plate(c.p(C.trim), [[sx - 0.2, 1.04], [sx + 0.2, 1.08], [sx + 0.22, 1.1], [sx - 0.2, 1.08]], -hw * 0.9, hw * 0.9);
    c.end(C.grille, 1, -hw * 0.6, hw * 0.6, 0.19, 0.27, { both: false });
    c.side(C.matte, xF - 3.1, xF - 2.9, 0.36, 0.62, { out: -0.015 });
    c.seams([cowl - 0.03, xF - 2.88], 0.2, 0.78);
    c.handles([xF - 2.7], 0.7, { len: 0.12 });
    c.mirrors(cowl - 0.06, 0.82, { len: 0.16, h: 0.07 });
  },

  cyberroadster(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR;
    const xa = xF - 0.86, xb = xa - c.v.wheelbase;
    // the front wheels in trapezoid arches; the rear ones, drag radials an eighth taller and half as wide
    // again, stand out of the body on their own (the body narrows to a frame between them)
    const [wFront, wRear] = c.v.tyreW, Rr = c.v.rearWheelR;
    c.axle(xa, { w: wFront, rimR: 0.254, style: 'blade', rim: C.rimBlack, arch: 'trapezoid', ra: R + 0.07, caliper: 'red' });
    c.axle(xb, { w: wRear, rimR: 0.27, style: 'blade', rim: C.rimBlack, R: Rr, open: true, z: c.v.wheelSpan / 2 - wRear / 2, caliper: 'red', tread: true });
    // the side pods end just ahead of the rear tyres in a slanted blade; behind it the frame is narrower
    // than the inner faces of the tyres
    const cowl = 0.62, open = [-0.9, -0.02], waist = xb + Rr + 0.3, frameX = xb + Rr + 0.03;
    // dark brushed sheet steel, a glossy teal bonnet and a few teal facets; the back is a black frame
    const teal = bodyPaint('teal'), sheet = { color: 0x6c7074, metal: 0.78, rough: 0.34, brushed: true, body: true };
    c.paint = c.burnt ? c.paint : sheet;
    c.hull({
      keys: [
        [xF, 0.24, 0.29, 0.32, hw * 0.8, hw * 0.74],
        [xF - 0.12, 0.19, 0.42, 0.46, hw * 0.96, hw * 0.86],
        [1.5, 0.19, 0.64, 0.68, hw, hw * 0.86],
        [cowl, 0.19, 0.83, 0.86, hw, hw * 0.82],
        [0.02, 0.19, 0.85, 1.06, hw * 0.98, hw * 0.6],
        [-0.02, 0.19, 0.85, 0.86, hw * 0.98, hw * 0.82],
        [waist, 0.2, 0.86, 0.87, hw, hw * 0.84],
        [waist - 0.13, 0.22, 0.88, 0.9, hw * 0.9, hw * 0.8],
        [frameX, 0.27, 0.9, 0.93, hw * 0.7, hw * 0.62],
        [-1.3, 0.3, 0.92, 0.95, hw * 0.68, hw * 0.62],
        [-xF + 0.06, 0.3, 0.88, 0.92, hw * 0.66, hw * 0.6],
        [-xF, 0.34, 0.84, 0.88, hw * 0.64, hw * 0.58],
      ],
      section: flatSection, smooth: false, step: 0.14, smoothDeg: 16,
      shape: { chamfer: 0.05, belt: 0.99 },
      zones: {
        cowl, roofF: 0.02, roofR: -1, deck: 0.0, side: false, roof: 'trim', open, rail: C.trim,
        upper: (x) => (x > cowl - 0.02 ? teal : x < frameX + 0.02 ? C.frame : undefined),
        lower: (x, j) => (x < frameX + 0.02 ? C.frame : j === 2 && x < xa - 0.45 && x > xa - 1.25 ? teal : undefined),
      },
      capR: C.frame,
      inner: (x) => x > open[0] && x < open[1],
    });
    // the open back: tanks and the motor under the cage
    // each tank has a filler cap on its top and two straps round it
    for (const z of [-0.32, 0.32]) {
      c.m.cyl(c.p(C.tank), 0.11, 0.55, -1.75, 1.0, z, 'z', 12);
      if (c.burnt) continue;                 // a burnt out tank has lost its cap and its straps
      c.m.cyl(c.p(C.steel), 0.034, 0.03, -1.75, 1.114, z, 'y', 8);
      for (const dz of [-0.17, 0.17]) c.m.cyl(c.p(C.steel), 0.117, 0.03, -1.75, 1.0, z + dz, 'z', 12);
      c.part('tank cap'); c.part('tank strap', 2);
    }
    c.m.box(c.p(C.frame), 0.45, 0.22, 0.5, -2.05, 0.98, 0);
    // red seats, a black cage behind them, the wing on its struts (a tarpaulin rests on the cage)
    c.tarpTop = (x) => (x > -1.9 && x < 0.1 ? 1.18 : 0);
    c.m.box(c.p(C.tub), 0.25, 0.25, hw * 1.8, 0.0, 0.7, 0);
    c.seats(-0.6, [-0.38, 0.38], 0.22, C.seatRed, { back: 0.6, w: 0.48 });
    c.steering(-0.18, 0.78, 0.38);
    const cage = c.p(C.trim);
    for (const z of [-0.62, 0.62]) {
      c.m.tube(cage, [-1.15, 0.86, z], [-1.0, 1.16, z * 0.8], 0.028);
      c.m.tube(cage, [-1.0, 1.16, z * 0.8], [-1.8, 0.92, z * 0.7], 0.026);
      c.m.tube(cage, [-1.0, 1.16, z * 0.8], [0.0, 1.05, z * 0.75], 0.024);
    }
    c.m.tube(cage, [-1.0, 1.16, -0.5], [-1.0, 1.16, 0.5], 0.028);
    c.m.tube(cage, [-1.0, 1.16, -0.5], [-1.75, 0.92, 0.45], 0.024);
    const wx = -xF + 0.31;      // the end plates are 0.62 long: their rear edge stands on the tail plane, not behind it
    for (const z of [-0.35, 0.35]) c.m.box(cage, 0.08, 0.3, 0.02, wx + 0.04, 1.05, z, 0, 0, 0.35);
    c.m.plate(c.p(C.trim), [[wx - 0.28, 1.16], [wx + 0.26, 1.24], [wx + 0.28, 1.27], [wx - 0.28, 1.21]], -hw, hw);
    for (const z of [-hw, hw - 0.02]) c.m.box(c.p(C.trim), 0.62, 0.22, 0.02, wx, 1.17, z);
    // the diffuser: tall black fins under the tail, the lamps in thin strips
    for (let i = 0; i < 7; i++) c.m.plate(c.p(C.trim), [[-xF + 0.004, 0.06], [-xF + 0.5, 0.06], [-xF + 0.5, 0.3], [-xF + 0.004, 0.66]], (i - 3) * 0.24 - 0.007, (i - 3) * 0.24 + 0.007);
    c.lampEnd(C.tail, -1, -hw * 0.55, hw * 0.55, 0.8, 0.815, { both: false });
    c.end(C.head, 1, -hw * 0.66, hw * 0.66, 0.295, 0.31, { both: false });
    c.end(C.matte, 1, -hw * 0.76, hw * 0.76, 0.25, 0.285, { both: false });
    // the splitter under the nose
    c.m.plate(c.p(C.trim), [[xF - 0.55, 0.1], [xF - 0.004, 0.1], [xF - 0.004, 0.13], [xF - 0.55, 0.16]], -hw * 0.95, hw * 0.95);
    // rivets along the panel edges
    for (let x = waist + 0.04; x < xa - 0.4; x += 0.22) c.side(C.rivet, x, x + 0.02, 0.7, 0.72, { out: 0.006, nx: 1, ny: 1 });
    c.seams([xa - 0.45, -0.1], 0.22, 0.84, { w: 0.006 });
    c.mirrors(0.55, 0.92, { len: 0.16, paint: C.trim, h: 0.07 });
  },
};