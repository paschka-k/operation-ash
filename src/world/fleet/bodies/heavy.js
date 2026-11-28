// The tractor.

import { C } from '../surfaces.js';

export const HEAVY = {
  semi(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR;
    const xa = xF - 1.35, xm = xa - c.v.wheelbase;
    const wf = { w: 0.31, rimR: 0.29, style: 'truck', rim: C.rimSilver, ra: R + 0.06, inset: 0.05 };
    c.axle(xa, wf);
    const back = 0.55;
    // the cab: a bullet nose, the wrap-round screen, the roof rising to the fairing
    c.hull({
      keys: [
        [xF, 0.6, 1.0, 1.15, hw * 0.78, hw * 0.66],
        [xF - 0.08, 0.5, 1.12, 1.35, hw * 0.9, hw * 0.78],
        [xF - 0.3, 0.46, 1.28, 1.62, hw * 0.98, hw * 0.86],
        [xF - 0.6, 0.45, 1.42, 1.98, hw, hw * 0.88],
        [xF - 1.05, 0.45, 1.58, 2.6, hw, hw * 0.83],
        [xF - 1.5, 0.45, 1.72, 3.02, hw, hw * 0.8],
        [xF - 2.1, 0.45, 1.84, 3.5, hw, hw * 0.76],
        [back + 0.12, 0.45, 1.9, 3.95, hw, hw * 0.74],
        [back, 0.52, 1.88, 3.9, hw * 0.98, hw * 0.72],
      ],
      step: 0.2,
      shape: { glassMid: 0.5, bulge: 0.0, rail: 0.06, low: 0.5, sill: 0.1 },
      zones: { cowl: xF - 0.62, roofF: xF - 1.5, roofR: -9, deck: xF - 1.52, side: false, roof: 'body' },
    });
    // side windows of the doors
    c.side(C.trim, xF - 2.05, xF - 1.0, 1.86, (x) => Math.min(2.72, 2.16 + (xF - 1.0 - x) * 0.9));
    c.side(C.glass, xF - 2.0, xF - 1.06, 1.9, (x) => Math.min(2.68, 2.16 + (xF - 1.06 - x) * 0.9), { out: 0.008 });
    // a strip of light across the nose and the lamps under it
    c.end(C.head, 1, -hw * 0.75, hw * 0.75, 1.13, 1.15, { both: false, inset: -0.02 });
    c.side(C.head, xF - 0.32, xF - 0.06, 0.98, 1.02, { out: 0.007 });
    c.end(C.grille, 1, -hw * 0.6, hw * 0.6, 0.62, 0.78, { both: false });
    c.end(C.matte, 1, -hw * 0.78, hw * 0.78, 0.55, 0.62, { both: false });
    c.seams([xF - 2.1, xF - 0.95], 0.5, 1.84);
    c.handles([xF - 1.9], 1.45, { len: 0.22 });
    c.mirrors(xF - 0.8, 2.05, { len: 0.32, h: 0.18, d: 0.08, up: 0.05 });
    // behind the cab: frame rails, battery skirts, the fifth wheel, mud flaps, lamps
    const P = (p) => c.p(p);
    const end = -xF + 0.1;
    for (const z of [-0.45, 0.45]) c.m.box(P(C.frame), back - end, 0.28, 0.1, (back + end) / 2, 0.92, z);
    c.m.box(P(C.frame), 0.1, 0.18, 0.9, end + 0.05, 0.9, 0);
    c.m.box(P(C.under), back - xm - 0.9, 0.55, hw * 1.6, (back + xm + 0.9) / 2, 0.75, 0);
    for (const s of [1, -1]) c.m.box(P(c.paint), back - xm - 1.0, 0.85, 0.04, (back + xm + 1.0) / 2 - 0.02, 0.83, s * (hw - 0.04));
    c.m.cyl(P(C.frame), 0.45, 0.08, xm, 1.2, 0, 'y', 16);
    c.m.box(P(C.frame), 0.5, 0.12, 0.35, xm + 0.55, 1.18, 0, 0, 0, 0.3);
    for (const z of [hw - 0.15, -hw + 0.15]) c.m.box(P(C.matte), 0.02, 0.5, 0.55, end - 0.05, 0.55, z);
    for (const z of [hw - 0.3, -hw + 0.3]) c.m.box(P(C.tail), 0.03, 0.06, 0.25, end - 0.08, 0.9, z);
    c.m.plate(P(C.matte), [[xm - 1.25, R * 2 + 0.08], [xm + 1.25, R * 2 + 0.08], [xm + 1.25, R * 2 + 0.03], [xm - 1.25, R * 2 + 0.03]], -hw + 0.02, hw - 0.02);
    c.proxyBoxes.push([back - end, 0.6, hw * 1.6, (back + end) / 2, 0.8, 0]);
    // the driven pair on dual wheels (no arches: they stand behind the cab)
    c.axle(xm + 0.65, { ...wf, dual: true, z: hw - 0.3, ra: 0 });
    c.axle(xm - 0.65, { ...wf, dual: true, z: hw - 0.3, ra: 0 });
  },
};