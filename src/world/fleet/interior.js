// The cabin of a closed model: the floor, the dashboard with its screen, the steering wheel, the seats by the rows of
// the model (core/fleet.js CABIN), the cards of the doors, the roof lining and the wall behind the last row. One
// layer of triangles, each facing into the cabin: seen from outside through the glass, never a second skin behind a
// first. A wreck gets none (its windows are holes and its shell is lined with soot), and the open roadster08 and
// cyberroadster build their own cockpit in their body builders (CABIN is null for them). Wave 17, task 03.
// Wave 18: seats with a rounded edge and a seam, a dashboard with a hood over its instruments, vents, a rear-view mirror and three
// pedals, in at most 500 triangles more than before to any model (car.cabinTris reports what the cabin built).

import * as THREE from 'three';
import { CABIN } from '../../core/fleet.js';
import { C } from './surfaces.js';
import { clamp, cross, sub } from './math.js';

// The paints of the inside. Local to the cabin: the palette of surfaces.js belongs to the paint of the outside.
const I = {
  carpet: { color: 0x3a3b3d, metal: 0, rough: 0.95 },
  dash: { color: 0x2b2d31, metal: 0.1, rough: 0.5 },
  card: { color: 0x4a4d53, metal: 0.1, rough: 0.7 },
  lining: { color: 0x9a9da1, metal: 0, rough: 0.9 },
  wall: { color: 0x3a3c40, metal: 0, rough: 0.9 },
  screen: { color: 0x14181c, metal: 0.6, rough: 0.1 },          // a dark glass, like the windows of a door: not a surface to be lit
  rail: { color: 0xb4b8bc, metal: 0.9, rough: 0.3 },
  seatGrey: { color: 0x555960, metal: 0, rough: 0.7 },
  seatCream: { color: 0x9a9486, metal: 0, rough: 0.6 },
  seatTan: { color: 0x8a6a4a, metal: 0, rough: 0.65 },
  bench: { color: 0x2f4f6a, metal: 0, rough: 0.8 },
  gauge: { color: 0xb4b8bc, metal: 0.3, rough: 0.4 },
  pedal: { color: 0x5a5e64, metal: 0.8, rough: 0.4 },
  vent: { color: 0x303338, metal: 0.2, rough: 0.5 },
};

// The seats of each model are dark, light or tan; the others by CABIN. Numbers are metres from the foot of the windscreen
// (hip: the middle of the first cushion behind it, pitch: from one row to the next), height of the cushion over the floor.
const DEFAULT = { hip: 0.82, pitch: 0.88, floor: 0.11, seat: 0.3, back: 0.55, wheel: 0.5, dash: 0.42, seatPaint: I.seatGrey, wall: 0.45, shelf: false, cargo: false, w: 0.46, gap: 0.37 };
const LAYOUT = {
  semi: { hip: 1.15, pitch: 0.9, seat: 0.42, back: 0.8, wheel: 0.62, dash: 0.5, w: 0.52, gap: 0.45, wall: 0.8, floorY: 1.05, seatPaint: I.seatGrey },
  roadster17: { hip: 0.62, pitch: 0.72, seat: 0.2, back: 0.46, wheel: 0.46, dash: 0.34, shelf: true, seatPaint: C.seatRed, w: 0.44 },
  roadster26: { hip: 0.62, pitch: 0.72, seat: 0.2, back: 0.46, wheel: 0.46, dash: 0.34, shelf: true, seatPaint: I.seatCream, w: 0.44 },
  model3: { shelf: true, seatPaint: I.seatGrey },
  modelS: { cargo: true, seatPaint: I.seatCream },
  modelX: { cargo: true, pitch: 0.86, hip: 0.84, seatPaint: I.seatTan },
  modelY: { cargo: true, seatPaint: I.seatCream },
  badger: { cargo: true, hip: 0.8, pitch: 0.9, seat: 0.4, back: 0.62, floor: 0.2, seatPaint: I.seatGrey, w: 0.5 },
  cyber3: { shelf: true, seatPaint: I.seatGrey },
  cybertruck: { cargo: true, hip: 0.82, seat: 0.36, floor: 0.16, seatPaint: I.seatGrey },
};

/** The two halves of a flat panel facing n: the four corners in any order round it, the triangles turned to look along n. */
function panel(M, a, b, c, d, n, paint) {
  const t = cross(sub(b, a), sub(c, a));
  if (t[0] * n[0] + t[1] * n[1] + t[2] * n[2] >= 0) M.quad(a, b, c, d, paint); else M.quad(a, d, c, b, paint);
}

/**
 * The back and the head restraint of a seat at x fit under the roof behind it (a rear seat sits under the slope of the
 * rear window): the back is cut to the room there, and the restraint is left out where there is no room for it.
 */
function room(c, x, y, back) {
  const free = c.stAt(x - 0.3).yt - 0.1 - y;
  return { back: Math.min(back, Math.max(0.2, free - 0.18)), rest: free >= back + 0.18 };
}

/**
 * One seat of the cushion at (x, z), its top at y: a cushion and a back with rounded edges (soft: fewer rings, for the rows behind the first),
 * a head restraint and a seam along the cushion. wave 18; they were three boxes.
 */
function seat(c, x, y, z, w, back, paint, soft = false) {
  const r = room(c, x, y, back), seg = soft ? [6, 3] : [8, 4];
  back = r.back;
  c.m.pill(paint, 0.5, 0.14, w, x, y - 0.07, z, 0, 0, -0.05, { seg });
  c.m.pill(paint, 0.12, back, w * 0.94, x - 0.27, y + back / 2 - 0.02, z, 0, 0, 0.2, { seg });
  if (r.rest) c.m.box(paint, 0.09, 0.15, w * 0.46, x - 0.27 - Math.sin(0.2) * (back / 2 + 0.1), y + back + 0.05, z, 0, 0, 0.2);
  c.m.strip(C.seam, [x - 0.18, y + 0.003 + 0.009, z], [x + 0.2, y + 0.003 - 0.009, z], 0.008, [0, 1, 0]);
  c.part('seat seam');
}

/** A bench for n seats side by side across w: one cushion, one back, a head restraint for each, a seam along the cushion. */
function bench(c, x, y, z0, z1, n, back, paint, soft = false, rings = 6) {
  const w = z1 - z0, zc = (z0 + z1) / 2, r = room(c, x, y, back), seg = soft ? [rings, 3] : [8, 4];
  back = r.back;
  c.m.pill(paint, 0.5, 0.14, w, x, y - 0.07, zc, 0, 0, -0.05, { seg });
  c.m.box(paint, 0.12, back, w, x - 0.27, y + back / 2 - 0.02, zc, 0, 0, 0.2);
  if (r.rest) for (let k = 0; k < n; k++) c.m.box(paint, 0.09, 0.15, (w / n) * 0.44, x - 0.27 - Math.sin(0.2) * (back / 2 + 0.1), y + back + 0.05, z0 + (w / n) * (k + 0.5), 0, 0, 0.2);
  c.m.strip(C.seam, [x - 0.18, y + 0.003 + 0.009, zc], [x + 0.2, y + 0.003 - 0.009, zc], 0.008, [0, 1, 0]);
  c.part('seat seam');
}

/**
 * The dashboard of a cabin: its pad is the box the cabin had; wave 18 puts a hood over the instruments of the driver (on the left, where
 * the wheel is), two gauges and a pod under it on the face of the pad, and three vents across it. xr is the face of the pad towards the seats.
 */
function instruments(c, xr, dashTop, zd, zv) {
  const hood = c.m, gauge = (z) => hood.geo(new THREE.CircleGeometry(0.05, 8).rotateY(-Math.PI / 2).translate(xr - 0.0305, dashTop - 0.1, z), I.gauge);
  hood.box(I.screen, 0.03, 0.14, 0.5, xr - 0.015, dashTop - 0.1, zd);               // the pod the gauges sit in
  gauge(zd - 0.12); gauge(zd + 0.12);
  c.part('gauge', 2);
  hood.box(I.dash, 0.12, 0.03, 0.56, xr - 0.01, dashTop + 0.012, zd);                // the hood: it stands out over the pod towards the driver
  c.part('dash hood');
  for (const z of [zv - 0.12, zv, zv + 0.12]) { hood.box(I.vent, 0.012, 0.03, 0.09, xr - 0.006, dashTop - 0.06, z); c.part('vent'); }
}

/** The rear-view mirror hanging from the header of the windscreen on its stalk, and the three pedals under the dashboard at the wheel. */
function mirrorAndPedals(c, xm, ym, xp, yp, zp) {
  c.m.tube(I.pedal, [xm, ym + 0.1, 0], [xm, ym + 0.02, 0], 0.01, 4);
  c.m.box(I.dash, 0.03, 0.05, 0.2, xm, ym, 0);
  c.part('rear-view mirror');
  for (const dz of [-0.09, 0, 0.09]) { c.m.box(I.pedal, 0.025, 0.09, 0.06, xp, yp, zp + dz, 0, 0, 0.45); c.part('pedal'); }
}

/** The card of each door: a panel lining the side of the cabin from the floor to the belt, set inside the shell. */
function cards(c, x0, x1, floorY, inset = 0.08) {
  const n = Math.max(2, Math.ceil((x1 - x0) / 0.45));
  for (const s of [1, -1]) {
    const rows = [];
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, st = c.stAt(x), top = st.yc - 0.02, sp = c.sidePoint(x, (floorY + top) / 2);
      const z = (sp ? sp.z : st.hw * 0.97) - inset;
      rows.push([[x, floorY, s * z], [x, top, s * z]]);
    }
    for (let i = 0; i < n; i++) panel(c.m, rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1], [0, 0, -s], I.card);
  }
  c.part('door card', 2);
}

/** The roof lining: a ceiling under the roof from x0 to x1, following the roof, facing down. */
function lining(c, x0, x1, paint = I.lining) {
  const n = Math.max(2, Math.ceil((x1 - x0) / 0.45));
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const x = x1 - ((x1 - x0) * i) / n, st = c.stAt(x), y = st.yt - 0.07, w = Math.max(0.2, st.ht - 0.08);
    const row = [[x, y - 0.03, -w], [x, y, 0], [x, y - 0.03, w]];
    if (prev) for (let k = 0; k < 2; k++) panel(c.m, prev[k], row[k], row[k + 1], prev[k + 1], [0, -1, 0], paint);
    prev = row;
  }
  c.part('headliner');
}

/**
 * Add the cabin to the car being built (a Car of car.js, after its body builder, before the wheels are merged).
 * A model whose CABIN is null (the open ones), and a wreck, get nothing.
 */
export function addCabin(car) {
  const cab = CABIN[car.v.id];
  if (!cab || car.burnt) return;
  const before = car.m.triangles;
  if (car.v.id === 'cyberbus') busCabin(car); else carCabin(car, cab);
  car.cabinTris = car.m.triangles - before;
}

function carCabin(car, cab) {
  const c = car, z = c.def.zones, hw = c.W / 2, L = { ...DEFAULT, ...(LAYOUT[c.v.id] || {}) };
  const cowl = z.cowl, st = c.stAt(cowl), floorY = L.floorY ?? c.stAt(cowl - 0.9).yb + L.floor, dashTop = st.yt - 0.07;
  const lastRow = cowl - L.hip - L.pitch * (cab.rows - 1);
  // a hatch keeps its floor to the tailgate; a saloon closes the cabin behind the last row
  const rearX = L.cargo ? Math.max(-c.xF + 0.2, z.deck + 0.1) : lastRow - L.wall;

  // the floor, and the wall behind the last row (a shelf under the rear window of a saloon)
  const w = hw - 0.12;
  panel(c.m, [cowl - 0.45, floorY, -w], [cowl - 0.45, floorY, w], [rearX, floorY, w], [rearX, floorY, -w], [0, 1, 0], I.carpet);
  c.part('floor');
  const top = c.stAt(rearX).yt - 0.08;
  panel(c.m, [rearX, floorY, -w], [rearX, floorY, w], [rearX, top, w * 0.9], [rearX, top, -w * 0.9], [1, 0, 0], I.wall);
  c.part('rear wall');
  if (L.shelf) {
    const sy = c.stAt(z.deck + 0.1).yc + 0.02;
    panel(c.m, [rearX, sy, -w * 0.9], [rearX, sy, w * 0.9], [z.deck + 0.05, sy, w * 0.9], [z.deck + 0.05, sy, -w * 0.9], [0, 1, 0], I.wall);
    c.part('shelf');
  }
  cards(c, cowl - 0.35, rearX + 0.02, floorY);

  // the dashboard with its screen, the wheel on the left
  c.m.box(I.dash, L.dash, dashTop - floorY - 0.04, w * 2, cowl - L.dash / 2 - 0.02, (dashTop + floorY + 0.04) / 2, 0, 0, 0, 0);
  c.part('dash');
  c.m.box(I.screen, 0.03, 0.2, 0.4, cowl - 0.3, dashTop + 0.1, 0, 0, 0, -0.25);
  c.part('screen');
  c.steering(cowl - L.wheel, dashTop + 0.1, -L.gap, { seg: [4, 10] });
  const xr = cowl - L.dash - 0.02;
  instruments(c, xr, dashTop, -L.gap, 0.0);
  mirrorAndPedals(c, z.roofF + 0.15, c.stAt(z.roofF + 0.15).yt - 0.12, xr - 0.06, floorY + 0.1, -L.gap);

  // the seats: two seats of a row apart, three or more on a bench
  const seatY = floorY + L.seat;
  for (let r = 0; r < cab.rows; r++) {
    const x = cowl - L.hip - L.pitch * r, n = cab.seats[r], sp = L.seatPaint;
    if (n <= 2) { for (let k = 0; k < n; k++) { seat(c, x, seatY, (k ? 1 : -1) * L.gap, L.w, L.back, sp, r > 0); c.part('seat'); } }
    else { bench(c, x, seatY, -w * 0.96, w * 0.96, n, L.back, sp, true); c.part('seat', n); }
  }
  // a console between the front seats
  c.m.box(I.dash, 0.6, 0.18, 0.16, cowl - L.hip - 0.05, floorY + 0.12, 0);

  // the roof lining, from the header of the windscreen back to the end of the roof
  let x1 = z.roofF + 0.05, x0 = Math.max(z.roofR - 0.5, rearX);
  if (x1 - x0 < 0.9) { const mid = (x1 + x0) / 2; x1 = mid + 0.45; x0 = mid - 0.45; }
  lining(c, clamp(x0, rearX, cowl), clamp(x1, rearX, cowl), I.lining);
}

/** The bus: a driver's seat, benches in rows along an aisle, handrails under the ceiling and at the door. */
function busCabin(c) {
  const cab = CABIN.cyberbus, z = c.def.zones, hw = c.W / 2, xF = c.xF, w = hw - 0.12;
  const floorY = 0.82, rearX = -xF + 0.2, seatY = floorY + 0.45;
  panel(c.m, [xF - 0.9, floorY, -w], [xF - 0.9, floorY, w], [rearX, floorY, w], [rearX, floorY, -w], [0, 1, 0], I.carpet);
  c.part('floor');
  const top = c.stAt(rearX).yt - 0.1;
  panel(c.m, [rearX, floorY, -w], [rearX, floorY, w], [rearX, top, w], [rearX, top, -w], [1, 0, 0], I.wall);
  c.part('rear wall');
  cards(c, xF - 1.0, rearX + 0.02, floorY, 0.1);
  // the driver: a dash, a screen, the wheel and a seat on the left
  c.m.box(I.dash, 0.5, 0.5, w * 2, xF - 1.0, floorY + 0.25, 0);
  c.part('dash');
  c.m.box(I.screen, 0.03, 0.2, 0.42, xF - 0.82, floorY + 0.62, -0.5, 0, 0, -0.3);
  c.part('screen');
  c.steering(xF - 1.55, floorY + 0.75, -0.6, { seg: [4, 10] });
  seat(c, xF - 2.1, seatY, -0.6, 0.5, 0.7, I.seatGrey);
  c.part('driver seat');
  // the instruments sit on the face of the dash towards the driver (its box is 0.5 deep, centred at xF - 1.0), the mirror hangs at the header
  instruments(c, xF - 1.0 - 0.25 - 0.02, floorY + 0.5, -0.6, 0.0);
  mirrorAndPedals(c, z.roofF + 0.15, c.stAt(z.roofF + 0.15).yt - 0.12, xF - 1.0 - 0.25 - 0.08, floorY + 0.1, -0.6);
  // seven rows of benches for two, either side of the aisle
  for (let r = 0; r < cab.rows; r++) {
    const x = 2.2 - 1.1 * r;
    for (const s of [-1, 1]) {
      bench(c, x, seatY, s > 0 ? 0.32 : -w, s > 0 ? w : -0.32, 2, 0.62, I.bench, true, 5);
      c.part('bench'); c.part('seat', 2);
    }
  }
  // handrails: two along the ceiling above the benches, two poles at the door
  const ceil = c.stAt(0).yt - 0.1;
  for (const s of [-1, 1]) { c.m.tube(I.rail, [xF - 1.4, ceil - 0.35, s * 0.5], [rearX + 0.3, ceil - 0.35, s * 0.5], 0.02, 4); c.part('handrail'); }
  for (const x of [xF - 1.28, xF - 2.1]) { c.m.tube(I.rail, [x, floorY, w - 0.2], [x, ceil - 0.2, w - 0.2], 0.022, 4); c.part('handrail'); }
  lining(c, rearX, z.roofF + 0.05, I.lining);
}
