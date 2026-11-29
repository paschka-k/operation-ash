// The angular customs: the van (BADGER), the bus, the rebodied saloon and the pickup.

import { C } from '../surfaces.js';
import { flatSection } from '../car.js';

/** The window of a door cut into the solid lower body: dark and glossy, but not a pane (there is nothing behind it to see). */
const DOOR_GLASS = { color: 0x0d1013, metal: 0.6, rough: 0.08 };

export const CYBER = {
  badger(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR;
    const xa = xF - 0.8, xb = xa - c.v.wheelbase;
    const wo = { w: 0.235, rimR: 0.229, style: 'spoke6', rim: C.rimBlack, arch: 'trapezoid', ra: R + 0.1 };
    c.axle(xa, wo); c.axle(xb, wo);
    const cowl = xF - 0.62, roofF = xF - 2.05;
    c.hull({
      keys: [
        [xF, 0.33, 0.74, 0.78, hw * 0.92, hw * 0.88],
        [xF - 0.06, 0.27, 0.84, 0.87, hw * 0.98, hw * 0.93],
        [cowl, 0.25, 0.98, 1.04, hw, hw * 0.93],
        [roofF, 0.25, 1.04, 2.06, hw, hw * 0.88],
        [-xF + 0.06, 0.27, 1.06, 2.1, hw, hw * 0.88],
        [-xF, 0.33, 1.02, 2.06, hw * 0.97, hw * 0.86],
      ],
      section: flatSection, smooth: false, step: 0.2, smoothDeg: 20,
      shape: { chamfer: 0.05, belt: 0.985 },
      zones: { cowl, roofF, roofR: -xF - 1, deck: -xF - 1, sideF: cowl - 0.12, sideR: -xF + 0.2, pillars: [[xF - 1.95, 0.06], [xF - 3.15, 0.06]], roof: 'trim', pillar: C.trim, glass: C.clear },
    });
    // the angled crease from the front arch up to the screen
    c.side(C.seam, xF - 0.95, xF - 0.62, (x) => 0.62 + (x - xF + 0.95), (x) => 0.63 + (x - xF + 0.95), { out: 0.003 });
    // square lamps low in the corners, amber under them, sensors
    for (const z of [hw * 0.55, hw * 0.78]) {
      c.end(C.lamp, 1, z - 0.1, z + 0.1, 0.5, 0.66);
      c.end(C.head, 1, z - 0.08, z + 0.08, 0.52, 0.64, { out: 0.01 });
    }
    c.end(C.amber, 1, hw * 0.78, hw * 0.92, 0.36, 0.44, { out: 0.008 });
    for (const z of [hw * 0.18, hw * 0.4]) c.end(C.grille, 1, z - 0.03, z + 0.03, 0.6, 0.66, { out: 0.008 });
    c.end(C.matte, 1, -hw * 0.95, hw * 0.95, 0.3, 0.36, { both: false });
    c.lampEnd(C.tail, -1, hw * 0.75, hw * 0.92, 0.55, 0.85);
    c.end(C.clear, -1, -hw * 0.75, hw * 0.75, 1.15, 1.95, { both: false });
    c.end(C.matte, -1, -hw * 0.95, hw * 0.95, 0.3, 0.38, { both: false });
    c.seams([cowl - 0.08, xF - 1.95, xF - 3.15], 0.3, 1.04);
    c.handles([xF - 1.7, xF - 2.9], 0.93, { len: 0.18 });
    c.mirrors(cowl - 0.1, 1.12, { len: 0.24, h: 0.12, paint: C.trim, d: 0.05 });
  },

  cyberbus(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR;
    const xa = xF - 1.9, xb = xa - c.v.wheelbase;
    c.axle(xa, { w: 0.3, rimR: 0.25, style: 'hex', arch: 'trapezoid', ra: R + 0.12, inset: 0.06 });
    c.axle(xb, { w: 0.3, rimR: 0.25, style: 'hex', arch: 'trapezoid', ra: R + 0.12, dual: true, inset: 0.06, wellDepth: 0.75 });
    const cowl = xF - 0.75, roofF = xF - 2.25;
    const pillars = [];
    for (let x = roofF - 0.05; x > -xF + 0.6; x -= 1.32) pillars.push([x, 0.07]);
    c.hull({
      keys: [
        [xF, 0.4, 0.92, 0.97, hw * 0.94, hw * 0.9],
        [xF - 0.08, 0.34, 1.05, 1.1, hw * 0.99, hw * 0.95],
        [cowl, 0.32, 1.22, 1.28, hw, hw * 0.95],
        [roofF, 0.32, 1.28, 2.95, hw, hw * 0.9],
        [-xF + 0.08, 0.34, 1.32, 3.0, hw, hw * 0.9],
        [-xF, 0.42, 1.28, 2.95, hw * 0.97, hw * 0.88],
      ],
      section: flatSection, smooth: false, step: 0.4, smoothDeg: 20,
      shape: { chamfer: 0.06, belt: 0.985 },
      zones: { cowl, roofF, roofR: -xF - 1, deck: -xF - 1, sideF: cowl - 0.15, sideR: -xF + 0.4, pillars, roof: 'trim', glass: C.clear },
    });
    // the door on the kerb side
    c.side(C.trim, xF - 2.2, xF - 1.15, 0.35, 1.3, { both: false, out: 0.006 });
    c.side(DOOR_GLASS, xF - 2.15, xF - 1.2, 0.5, 1.28, { both: false, out: 0.009 });
    c.side(C.seam, xF - 1.69, xF - 1.66, 0.35, 1.3, { both: false, out: 0.011, nx: 1 });
    c.handles([xF - 1.35], 0.85, { len: 0.12 });
    c.end(C.head, 1, -hw * 0.8, hw * 0.8, 0.94, 0.96, { both: false, inset: -0.02 });
    for (const z of [hw * 0.6, hw * 0.8]) {
      c.end(C.lamp, 1, z - 0.09, z + 0.09, 0.6, 0.76);
      c.end(C.head, 1, z - 0.07, z + 0.07, 0.62, 0.74, { out: 0.01 });
    }
    c.end(C.amber, 1, hw * 0.8, hw * 0.93, 0.44, 0.52, { out: 0.008 });
    c.end(C.matte, 1, -hw * 0.95, hw * 0.95, 0.4, 0.46, { both: false });
    c.lampEnd(C.tail, -1, -hw * 0.85, hw * 0.85, 1.25, 1.28, { both: false });
    c.end(C.glass, -1, -hw * 0.8, hw * 0.8, 1.45, 2.75, { both: false });
    c.end(C.matte, -1, -hw * 0.95, hw * 0.95, 0.42, 0.52, { both: false });
    c.mirrors(cowl - 0.15, 1.45, { len: 0.36, h: 0.2, paint: C.trim, d: 0.06, up: 0.1 });
  },

  cyber3(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR;
    const xa = xF - 0.86, xb = xa - c.v.wheelbase;
    const wo = { w: 0.245, rimR: 0.241, style: 'hex', arch: 'trapezoid', ra: R + 0.08 };
    c.axle(xa, wo); c.axle(xb, wo);
    const apex = -0.35, cowl = 1.05, deck = -1.45;
    const line = (x) => (x > apex ? 0.8 + ((xF - 0.08 - x) / (xF - 0.08 - apex)) * 0.6 : 1.4 - ((apex - x) / (apex + xF - 0.06)) * 0.42);
    c.hull({
      keys: [
        [xF, 0.3, 0.7, 0.74, hw * 0.92, hw * 0.88],
        [xF - 0.08, 0.22, 0.76, 0.8, hw * 0.99, hw * 0.93],
        [cowl, 0.2, 0.9, line(cowl), hw, hw * 0.84],
        [apex, 0.2, 0.93, 1.4, hw, hw * 0.62],
        [deck, 0.21, 0.95, line(deck), hw, hw * 0.74],
        [-xF + 0.06, 0.24, 0.96, line(-xF + 0.06), hw * 0.99, hw * 0.88],
        [-xF, 0.3, 0.92, 0.95, hw * 0.94, hw * 0.86],
      ],
      section: flatSection, smooth: false, step: 0.16, smoothDeg: 16,
      shape: { chamfer: 0.04, belt: 0.99 },
      zones: { cowl, roofF: apex + 0.02, roofR: apex - 0.02, deck, sideF: cowl - 0.15, sideR: deck + 0.15, pillars: [[-0.25, 0.04]], roof: 'glass', rearGlass: true },
    });
    // light bars across the nose and the tail
    c.end(C.head, 1, -hw * 0.9, hw * 0.9, 0.715, 0.73, { both: false, inset: -0.02 });
    c.lampEnd(C.tail, -1, -hw * 0.9, hw * 0.9, 0.925, 0.94, { both: false, inset: 0.015 });
    c.end(C.matte, 1, -hw * 0.9, hw * 0.9, 0.3, 0.42, { both: false });
    c.end(C.matte, -1, -hw * 0.9, hw * 0.9, 0.3, 0.42, { both: false });
    // black cladding along the sill
    c.side(C.matte, xb + R + 0.1, xa - R - 0.1, 0.2, 0.3, { out: 0.006 });
    c.seams([cowl - 0.08, -0.25, deck + 0.12], 0.25, 0.92);
    c.handles([0.6, -0.8], 0.86, { len: 0.16 });
    c.mirrors(cowl - 0.15, 0.98, { len: 0.18, paint: C.trim });
  },

  cybertruck(c) {
    const { L, W } = c, hw = W / 2, xF = L / 2, R = c.v.wheelR;
    const xa = xF - 0.98, xb = xa - c.v.wheelbase;
    const wo = { w: 0.29, rimR: 0.254, style: 'hex', arch: 'trapezoid', ra: R + 0.1 };
    c.axle(xa, wo); c.axle(xb, wo);
    const apex = -0.25, cowl = 1.32, tail = -xF + 0.06;
    const front = (x) => 1.12 + ((xF - 0.04 - x) / (xF - 0.04 - apex)) * 0.67;
    const back = (x) => 1.79 - ((apex - x) / (apex - tail)) * 0.53;
    c.hull({
      keys: [
        [xF, 0.46, 1.0, 1.1, hw * 0.95, hw * 0.91],
        [xF - 0.04, 0.4, 1.06, 1.12, hw * 0.995, hw * 0.95],
        [cowl, 0.37, 1.14, front(cowl), hw, hw * 0.86],
        [apex, 0.37, 1.17, 1.79, hw, hw * 0.6],
        [-0.9, 0.37, 1.18, back(-0.9), hw, hw * 0.8],
        [-1.0, 0.37, 1.18, back(-1.0), hw, hw * 0.94],
        [tail, 0.42, 1.2, back(tail), hw, hw * 0.96],
        [-xF, 0.5, 1.16, 1.24, hw * 0.97, hw * 0.94],
      ],
      section: flatSection, smooth: false, step: 0.18, smoothDeg: 16,
      shape: { chamfer: 0.04, belt: 0.99 },
      zones: { cowl, roofF: apex + 0.02, roofR: apex - 0.02, deck: -0.95, sideF: cowl - 0.12, sideR: -0.9, pillars: [[0.08, 0.05]], roof: 'glass', rearGlass: true, lower: (x, j) => (j === 1 ? C.matte : undefined) },
    });
    // the light bars right across the nose and the tail, the black cladding of the arches
    c.end(C.head, 1, -hw * 0.94, hw * 0.94, 1.085, 1.1, { both: false, inset: -0.03 });
    c.lampEnd(C.tail, -1, -hw * 0.94, hw * 0.94, 1.18, 1.2, { both: false, inset: 0.04 });
    c.end(C.matte, 1, -hw * 0.95, hw * 0.95, 0.44, 0.62, { both: false });
    c.end(C.matte, -1, -hw * 0.95, hw * 0.95, 0.48, 0.66, { both: false });
    for (const a of [xa, xb]) c.side(C.matte, a - R - 0.17, a + R + 0.17, (x) => Math.max(0.38, c.archY(x)), (x) => Math.max(0.47, c.archY(x) + 0.09), { out: 0.008, nx: 12 });
    c.side(C.seam, -1.0, -0.97, 1.2, 1.5, { out: 0.003 });
    c.seams([cowl - 0.1, 0.08, -0.95], 0.4, 1.15);
    c.handles([0.22, -0.12], 1.02, { len: 0.16 });
    c.mirrors(cowl - 0.1, 1.24, { len: 0.22, paint: C.trim, d: 0.06 });
  },
};