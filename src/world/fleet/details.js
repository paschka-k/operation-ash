// The small parts of a body: the wipers on the windscreen, the gaps of the bonnet, the doors and the boot lid, the
// grille or the air intakes of the nose, and for the bus its second door and its blank destination board. The
// handles and the mirrors are laid by the body builders (Car.handles, Car.mirrors). All of it is thin: strips a
// few millimetres proud of the skin and boxes a few centimetres thick, so that the ground plan of the model holds
// (Car._fit). No lettering, emblems or plates. Wave 17, task 03.

import { C } from './surfaces.js';
import { clamp } from './math.js';

// Local paints: dark rubber for the blades, a glossy blank for the destination board.
const D = {
  rubber: { color: 0x2c2c2e, metal: 0, rough: 0.85 },
  board: { color: 0x0a0c0e, metal: 0.5, rough: 0.1 },
  door: { color: 0x0d1013, metal: 0.6, rough: 0.08 },        // the window of a door: dark and glossy, but not a pane (the body behind it is solid)
};

/**
 * The nose of each model: where its air intake or grille is (the patch the body builder paints with C.grille or C.matte)
 * and how many bars to lay across it. z is a fraction of the half width, y0 and y1 are heights. part: 'grille' for a
 * radiator grille, 'intake' for the low air intakes of the electric cars.
 */
const NOSE = {
  semi: { z: 0.6, y0: 0.62, y1: 0.78, bars: 5, part: 'grille' },
  roadster17: { z: 0.5, y0: 0.24, y1: 0.32, bars: 3, part: 'intake' },
  roadster26: { z: 0.6, y0: 0.19, y1: 0.27, bars: 3, part: 'intake' },
  model3: { z: 0.42, y0: 0.37, y1: 0.43, bars: 3, part: 'intake' },
  modelS: { z: 0.5, y0: 0.33, y1: 0.4, bars: 3, part: 'intake' },
  modelX: { z: 0.5, y0: 0.42, y1: 0.5, bars: 3, part: 'intake' },
  modelY: { z: 0.5, y0: 0.42, y1: 0.49, bars: 3, part: 'intake' },
  badger: { z: 0.7, y0: 0.3, y1: 0.36, bars: 4, part: 'grille' },
  cyberbus: { z: 0.9, y0: 0.4, y1: 0.46, bars: 4, part: 'intake' },
  cyber3: { z: 0.85, y0: 0.3, y1: 0.42, bars: 3, part: 'intake' },
  cybertruck: { z: 0.9, y0: 0.44, y1: 0.62, bars: 4, part: 'intake' },
};

/** Two wipers parked along the foot of the windscreen: a blade and an arm each, lying on the glass. */
function wipers(c) {
  const z = c.def.zones, xw = z.cowl - 0.1, ht = c.stAt(xw).ht, len = clamp(ht * 0.62, 0.3, 0.85);
  for (const [zc, turn] of [[-ht * 0.5, 0.05], [ht * 0.42, -0.05]]) {
    const a = c.topPoint(xw, Math.abs(zc)), b0 = c.topPoint(xw - 0.1, Math.abs(zc)), b1 = c.topPoint(xw + 0.1, Math.abs(zc));
    if (!a || !b0 || !b1) continue;
    const tilt = Math.atan2(b1.y - b0.y, 0.2), y = a.y + 0.012;     // the glass falls towards the nose: a negative angle
    c.m.box(D.rubber, 0.022, 0.012, len, xw, y, zc, 0, turn, tilt); c.part('wiper blade');
    c.m.box(C.trim, 0.016, 0.01, len * 0.9, xw - 0.045, y + 0.02, zc + len * 0.05 * Math.sign(zc), 0, -turn * 2, tilt); c.part('wiper arm');
  }
}

/** The gaps of the bonnet (its two sides, its rear edge at the foot of the windscreen, its front edge) and of the boot lid. */
function gaps(c) {
  const z = c.def.zones, hw = c.W / 2, xF = c.xF, gap = { out: 0.0022 };
  const hood = (x0, x1, zz) => { c.top(C.seam, x0, x1, zz, zz + 0.006, { ...gap, nx: Math.ceil((x1 - x0) / 0.3), nz: 1, both: true }); };
  const edge = (x, zz) => c.top(C.seam, x, x + 0.006, -zz, zz, { ...gap, nx: 1, nz: Math.ceil((zz * 2) / 0.35) });
  if (c.v.look.body === 'semi' || c.v.look.body === 'cyberbus') {
    // a cab-over has no bonnet: the front panel of the nose is cut out of it
    const bus = c.v.look.body === 'cyberbus', y0 = bus ? 0.5 : 0.82, y1 = bus ? 0.9 : 1.1;
    for (const f of [-0.6, 0.6]) c.end(C.seam, 1, f * hw, f * hw + 0.006, y0, y1, { out: 0.003, nz: 1, both: false });
    c.end(C.seam, 1, -0.6 * hw, 0.6 * hw, y0, y0 + 0.006, { out: 0.003, nz: 2, both: false });
    c.part('hood gap');
    return;
  }
  const xFront = c.stations[c.stations.length - 1] - 0.3, xBack = z.cowl + 0.1;
  hood(xBack, xFront, hw * 0.6);
  edge(xBack, hw * 0.6);
  edge(xFront, hw * 0.55);
  c.part('hood gap');
  // the boot lid or tailgate: across at the foot of the rear window, down both sides, and the lower edge on the tail.
  // A body with no rear window (the badger van: its deck zone lies a metre behind the tail) has no lid to cut: the two
  // seams that need the foot of a window are left out, and the lower edge on the tail stays.
  const xTail = c.stations[0] + 0.12, xLid = z.deck - 0.02;
  if (xLid > c.stations[0]) {
    edge(xLid, hw * 0.66);
    c.top(C.seam, xTail, xLid, hw * 0.66, hw * 0.66 + 0.006, { ...gap, nx: Math.max(1, Math.ceil((xLid - xTail) / 0.3)), nz: 1, both: true });
  }
  const y0 = c.stAt(xTail).yb + 0.18;
  c.end(C.seam, -1, -hw * 0.66, hw * 0.66, y0, y0 + 0.006, { out: 0.003, nz: 3, both: false });
  c.part('trunk gap');
  // the foot of the doors: one cut along the sill under the door cuts, a little above the sill
  const yS = c.stAt(z.cowl - 0.9).yb + 0.13, xs = [z.sideR + 0.1, z.cowl - 0.12];
  c.side(C.seam, xs[0], xs[1], yS, yS + 0.006, { out: 0.0025, nx: Math.ceil((xs[1] - xs[0]) / 0.5), ny: 1 });
  c.part('door gap');
}

/** Bars across the air intake or the grille of the nose, standing a little proud of the patch the builder painted. */
function nose(c) {
  const n = NOSE[c.v.id];
  if (!n) return;
  const hw = c.W / 2;
  for (let k = 0; k < n.bars; k++) {
    const y = n.y0 + ((k + 0.5) / n.bars) * (n.y1 - n.y0);
    c.end(C.trim, 1, -n.z * hw, n.z * hw, y - 0.005, y + 0.005, { out: 0.012, nz: 2, both: false });
  }
  c.part(n.part);
}

/** The bus: a second door behind the first, each a pair of leaves with a gap between them, and a blank destination board over the windscreen. */
function bus(c) {
  const xF = c.xF, y0 = 0.35, y1 = 1.3;
  // the first door of the builder stands at xF - 2.2 .. xF - 1.15: its two leaves, the cut between them
  c.part('door leaf', 2);
  // the second door, the same size, in the middle of the body
  const x0 = -0.99, x1 = 0.19;
  c.side(C.trim, x0, x1, y0, y1, { both: false, out: 0.006, nx: 4 });
  c.side(D.door, x0 + 0.05, x1 - 0.05, y0 + 0.15, y1 - 0.02, { both: false, out: 0.009, nx: 4 });
  c.side(C.seam, (x0 + x1) / 2 - 0.015, (x0 + x1) / 2 + 0.015, y0, y1, { both: false, out: 0.011, nx: 1 });
  for (const x of [x0, x1]) c.side(C.seam, x - 0.004, x + 0.004, y0, y1, { both: false, out: 0.0075, nx: 1 });
  c.part('door leaf', 2);
  c.part('door gap', 3);
  // the destination board: a dark glossy panel, blank, at the head of the windscreen
  const xb = c.def.zones.roofF;
  c.top(D.board, xb + 0.02, xb + 0.3, -c.W * 0.32, c.W * 0.32, { out: 0.01, nx: 2, nz: 4 });
  c.part('board');
}

/**
 * Add the small parts to the car being built (a Car of car.js, after addCabin). The open cars have none of them (no
 * windscreen to wipe, no bonnet cut out of their body), and a wreck gets no new parts: its shell is soot.
 */
export function addDetails(car) {
  if (car.burnt || car.v.look.open) return;
  wipers(car);
  gaps(car);
  nose(car);
  if (car.v.id === 'cyberbus') bus(car);
}
