// The parked vehicles of the maps (wave 15, G05-G14): a catalogue of sizes and looks, no geometry.
// world/fleet/ (the facade world/fleet.js) builds each model from these numbers; the maps ask pickVehicle for a
// model that fits the place they have. Pure data and functions: no three.js, no DOM.
//
//   FLEET                          [{id, slot, length, width, height, wheelbase, wheelR, look}]
//   vehicleOf(id)                  the entry of a model, or null
//   PLACES[slot]                   the places of each class the maps really have: [{name, w, d}]
//   placeOf(w, d)                  the place around a collider footprint: PLACE_MARGIN free on every side
//   pickVehicle(slot, w, d, seed)  a model that fits a place w x d (either way round), or null
//   pickPaint(id, seed)            a paint name of PAINTS that the model comes in
//   footprintOf(id)                {length, width}: the ground plan of a model, the widest it stands (wave 17)
//   colliderOf(id, yaw)            {sx, sz, h}: its box along the world axes for a turn of a quarter, 0.9 m high
//   cabinBoxOf(id, yaw)            {sx, sz, ox, oz, y0, y1}: the cabin above it, from 0.9 m to the roof, for bullets and the eye only (wave 18)
//   CABIN_BOX[id]                  {x0, x1, half, top}: the cabin of a model in its own frame (nose to +x), what cabinBoxOf turns
//   quarterOf(yaw), noseAlongX(yaw)  the one rule for which way a thing lies: the nearest quarter of a yaw, and whether its nose is along x
//   FLEET_BUDGET                   what the fleet may cost: the triangles of each model and of each map, the draw calls
//   CABIN[id]                      the rows of seats of a closed model (null: an open car)
//   BLOOM_THRESHOLD                {day, night}: the threshold of the renderer's bloom pass, which the lamps are tuned against
//
// Sizes are metres: length along the vehicle, width of the body without mirrors, height to the roof (to
// the top of the roll bar on an open car), wheelbase from the front axle to the rear one (to the middle
// of the rear pair on the three-axle tractor), wheelR the outer radius of a tyre.
// The four saloons and crossovers also carry their side view: clearance (ground to the sill) and belt (the
// foot of the side windows at the middle doors); world/fleet.js lofts their bodies from these numbers.
// A model on wheels of two sizes carries rearWheelR, tyreW [front, rear] and wheelSpan (outside of the
// rear tyres when they stand out of the body); a place must take the wider of width and wheelSpan.
//
// The prototypes, as published (read 2026-11-20). Every model stays within 10 % of these numbers
// (tests/core/fleet.test.mjs holds the same table and checks it):
//   Semi (tractor)      6710 x 2590 x 4000, wheelbase 3960 mm - motormatchup.com (264 in, 102 in, wheelbase
//                       156 in), dimensions.com height 3.96 m; there is no maker sheet, sources range 6.3-7.0 m.
//   Roadster (2008-12)  3946 x 1873 x 1127, wheelbase 2352 mm - Wikipedia, Tesla Roadster (2008).
//   Roadster (2017)     4200 x 2000 x 1200, wheelbase 2800 mm - cararac.com (second generation, unofficial).
//   Roadster (2026)     no figures were published with the reveal: the 2017 numbers; the shape follows the
//                       reveal coverage (carwow): angular, low nose, triangular lamps, a light bar across the
//                       tail, a big spoiler, four thruster nozzles in the diffuser.
//   Model 3 (2024+)     4720 x 1850 x 1441, wheelbase 2875 mm - auto-data.net, vehiclesizes.com.
//   Model S (2025)      5021 x 1963 x 1431, wheelbase 2960 mm - evspecifications.com, cars-data.com.
//   Model X (2025)      5057 x 1999 x 1680, wheelbase 2965 mm - Tesla owner's manual, evspecifications.com.
//   Model Y (2025+)     4790 x 1920 x 1624, wheelbase 2890 mm - auto-data.net, motor1.com.
//   Cybertruck          5683 x 2032 x 1793, wheelbase 3635 mm - Tesla (223.7 in, 80 in, 70.6 in, 143.1 in).
//   BADGER (Hoffman EV) no published figures: about 4900 x 1950 x 2100 from the user's SEMA photo (the wheels are
//                       Model 3 wheels), on the wheelbase of the donor Model 3 (2875 mm).
//   CyberBus            not a product: the BADGER style stretched to the block's bus place, 10400 x 2500 x 3000,
//                       wheelbase 5600 mm (assumed).
//   Cyber3 (TSK club)   a rebodied Model 3: the donor's 4720 x 1850 x 1441, wheelbase 2875 mm.
//   CyberRoadster       a Model 3 cut down (David Andreyev, "Cyber Hooligan"): wheelbase 2875 mm, the body 9 in
//                       wider (2080 mm) and the roofline 11 in lower (1160 mm) than the donor (press reports).
//                       The user's pictures: drag-radial rear tyres about an eighth taller and half as wide
//                       again as the front ones, standing out of the body behind the cockpit (estimated).
// Ground clearance (read 2026-11-20): Model 3 5.5 in (140 mm), Model S 4.6-5.3 in, Model Y 6.6 in (tesla.com),
// Model X 6.6 in at medium ride height, more raised (getjerry.com, basenor.com). The beltlines are measured
// off side photos against the published heights: the crossovers' sit about 0.1 m above the saloons'.

/** The classes of places: a car of a street, a small sports car, a van or pickup, a bus, a tractor. */
export const SLOTS = ['car', 'sport', 'van', 'bus', 'truck'];

/** Paints, sRGB. A model lists the ones it comes in (look.paints); 'char' is the burnt shell of any. */
export const PAINTS = {
  white: 0xe9e9e6, black: 0x111214, silver: 0x8e9296, grey: 0x4f5357, blue: 0x1d3a6e, red: 0x8f0f12,
  green: 0x24493a, orange: 0xc4561c, steel: 0xb8bcbe, matte: 0xa9a79f, teal: 0x2f6f80, char: 0x231e1a,
};

/**
 * The set. look: body (the builder of world/fleet.js), rim (wheel style), paints, open (no roof), and the
 * parts a model has: lightBar (one strip of light across the nose and the tail), spoiler, nozzles, cage.
 */
export const FLEET = [
  { id: 'semi', slot: 'truck', length: 6.6, width: 2.5, height: 3.95, wheelbase: 3.95, wheelR: 0.52,
    look: { body: 'semi', rim: 'truck', paints: ['white', 'black', 'silver', 'red'], axles: 3 } },
  { id: 'roadster08', slot: 'sport', length: 3.95, width: 1.87, height: 1.13, wheelbase: 2.35, wheelR: 0.31,
    look: { body: 'roadster08', rim: 'spoke5', paints: ['red', 'green', 'orange', 'black', 'white'], open: true } },
  { id: 'roadster17', slot: 'sport', length: 4.2, width: 1.98, height: 1.18, wheelbase: 2.8, wheelR: 0.345,
    look: { body: 'roadster17', rim: 'turbine', paints: ['red', 'black', 'white', 'silver'] } },
  { id: 'roadster26', slot: 'sport', length: 4.25, width: 2.0, height: 1.16, wheelbase: 2.8, wheelR: 0.35,
    look: { body: 'roadster26', rim: 'blade', paints: ['white', 'red', 'black'], lightBar: true, spoiler: true, nozzles: 4 } },
  { id: 'model3', slot: 'car', length: 4.72, width: 1.85, height: 1.44, wheelbase: 2.875, wheelR: 0.335, clearance: 0.14, belt: 0.97,
    look: { body: 'model3', rim: 'aero', paints: ['white', 'black', 'grey', 'blue', 'red', 'silver'] } },
  { id: 'modelS', slot: 'car', length: 5.02, width: 1.96, height: 1.43, wheelbase: 2.96, wheelR: 0.35, clearance: 0.13, belt: 0.95,
    look: { body: 'modelS', rim: 'spoke10', paints: ['black', 'white', 'blue', 'silver', 'red'] } },
  { id: 'modelX', slot: 'car', length: 5.06, width: 2.0, height: 1.68, wheelbase: 2.965, wheelR: 0.372, clearance: 0.19, belt: 1.11,
    look: { body: 'modelX', rim: 'turbine', paints: ['silver', 'white', 'black', 'blue'] } },
  { id: 'modelY', slot: 'car', length: 4.79, width: 1.92, height: 1.62, wheelbase: 2.89, wheelR: 0.36, clearance: 0.167, belt: 1.07,
    look: { body: 'modelY', rim: 'aero', paints: ['white', 'grey', 'black', 'blue', 'red', 'silver'], lightBar: true } },
  { id: 'badger', slot: 'van', length: 4.9, width: 1.95, height: 2.1, wheelbase: 2.875, wheelR: 0.335,
    look: { body: 'badger', rim: 'spoke6', paints: ['matte', 'white', 'grey'] } },
  { id: 'cyberbus', slot: 'bus', length: 10.4, width: 2.5, height: 3.0, wheelbase: 5.6, wheelR: 0.48,
    look: { body: 'cyberbus', rim: 'hex', paints: ['matte', 'steel', 'white'], lightBar: true } },
  { id: 'cyber3', slot: 'car', length: 4.75, width: 1.92, height: 1.4, wheelbase: 2.875, wheelR: 0.34,
    look: { body: 'cyber3', rim: 'hex', paints: ['steel', 'black', 'matte'], lightBar: true } },
  { id: 'cyberroadster', slot: 'sport', length: 4.75, width: 2.08, height: 1.16, wheelbase: 2.875, wheelR: 0.34,
    rearWheelR: 0.385, tyreW: [0.245, 0.36], wheelSpan: 2.32,
    look: { body: 'cyberroadster', rim: 'blade', paints: ['teal'], open: true, cage: true, spoiler: true, lightBar: true } },
  { id: 'cybertruck', slot: 'van', length: 5.68, width: 2.03, height: 1.79, wheelbase: 3.635, wheelR: 0.44,
    look: { body: 'cybertruck', rim: 'hex', paints: ['steel', 'black', 'matte'], lightBar: true } },
];

const BY_ID = new Map(FLEET.map((v) => [v.id, v]));

/** The entry of a model, or null. */
export function vehicleOf(id) { return BY_ID.get(id) || null; }

/** Free space a parked vehicle may take beyond its collider on every side (layouts keep 0.6 m between pieces). */
export const PLACE_MARGIN = 0.3;

/** The place around a collider footprint w x d. */
export function placeOf(w, d) { return { w: w + 2 * PLACE_MARGIN, d: d + 2 * PLACE_MARGIN }; }

/**
 * The places of each class that the maps have, as w x d (long side first). The street place is the one that a
 * car of the block's streets and a car piece of a layout reserve: the old 4.3 x 1.8 box with PLACE_MARGIN on every
 * side (a model that fits it stands there with its own box, colliderOf, up to 0.3 m longer and wider than the old
 * one on each side); the block's new parking places, its bus and the yard of the tractor are sized here (world/level.js).
 */
export const PLACES = {
  car: [{ name: 'street', ...placeOf(4.3, 1.8) }, { name: 'parking', w: 5.5, d: 2.5 }],
  sport: [{ name: 'street', ...placeOf(4.3, 1.8) }],
  van: [{ name: 'lot', w: 6.3, d: 2.7 }],
  bus: [{ name: 'block bus', ...placeOf(10.4, 2.6) }, { name: 'layout bus', ...placeOf(11, 2.5) }],
  truck: [{ name: 'yard', w: 7.4, d: 3.2 }],
};

/** True when the model stands in a place w x d, either way round (tyres that stand out of the body count). */
export function fitsPlace(v, w, d) {
  return v.length <= Math.max(w, d) + 1e-9 && Math.max(v.width, v.wheelSpan ?? 0) <= Math.min(w, d) + 1e-9;
}

/** A well mixed unsigned integer from any number. */
function mix(seed) {
  let h = Math.imul(Math.round((Number(seed) || 0) * 997) ^ 0x2545f491, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * A model for a place w x d (metres, either way round), the same one for the same seed. slot: a class or a
 * list of classes. When no model of the class fits, any model that fits; null when none does.
 */
export function pickVehicle(slot, w, d, seed = 0) {
  const slots = Array.isArray(slot) ? slot : [slot];
  let list = FLEET.filter((v) => slots.includes(v.slot) && fitsPlace(v, w, d));
  if (!list.length) list = FLEET.filter((v) => fitsPlace(v, w, d));
  if (!list.length) return null;
  return list[mix(seed) % list.length].id;
}

/** A paint name the model comes in, the same one for the same seed. */
export function pickPaint(id, seed = 0) {
  const v = vehicleOf(id);
  const list = (v && v.look.paints) || ['silver'];
  return list[mix(seed + 0.371) % list.length];
}

// ---- wave 17: the box a model stands in, what the fleet may cost, and what it carries

/** Height of the collider of a parked vehicle, metres: waist-high cover. Jumping, the cover points and the bots' grid depend on it. */
export const COLLIDER_H = 0.9;

/**
 * The ground plan of a model: its length and the widest it stands, the body or the tyres that stand out of it
 * (wheelSpan, as fitsPlace counts it). Null for an id that is not in the set.
 */
export function footprintOf(id) {
  const v = vehicleOf(id);
  return v ? { length: v.length, width: Math.max(v.width, v.wheelSpan ?? 0) } : null;
}

const QUARTER = Math.PI / 2;

/**
 * The turn of a yaw (radians) in quarters, 0..3: the nearest multiple of PI/2, a missing yaw is 0. This is the one
 * rule for which way a box of the maps lies: the pieces of a layout (mapgen lbox, pieceRect, and their drawing in
 * world/mapbuild.js), the colliders of the models (colliderOf) and the cars of the block (World.car, the parking places)
 * all ask it, so none of them can lay a box otherwise than the
 * rest at a yaw that is not a quarter. A yaw that is no finite number is a mistake of the caller and throws: NaN used
 * to lay a model across.
 */
export function quarterOf(yaw = 0) {
  if (yaw == null) return 0;
  if (typeof yaw !== 'number' || !Number.isFinite(yaw)) throw new RangeError('yaw must be a finite number, got ' + String(yaw));
  return (((Math.round(yaw / QUARTER)) % 4) + 4) % 4;
}

/** True when a thing whose nose is turned to yaw lies along x (its nose to +x or -x), false when along z (quarterOf is even). */
export const noseAlongX = (yaw = 0) => quarterOf(yaw) % 2 === 0;

/**
 * The collider of a model whose nose is turned to yaw (radians; a multiple of PI/2, as every place of the maps
 * is): the full sizes of the box along the world axes, sx along x and sz along z, and its height. A quarter turn
 * swaps the sides; a turn of half a circle changes nothing. A yaw between two quarters is turned to the nearest
 * one (noseAlongX), as the pieces of a layout are; one that is no finite number throws. Null for an id that is not in the set.
 */
export function colliderOf(id, yaw = 0) {
  const f = footprintOf(id);
  if (!f) return null;
  return noseAlongX(yaw) ? { sx: f.length, sz: f.width, h: COLLIDER_H } : { sx: f.width, sz: f.length, h: COLLIDER_H };
}

/**
 * The cabin of each model in its own frame (x along it, the nose to +x, the middle of the model at 0): from x0 to x1 along it,
 * half the width across it, and the height of its roof (top), metres. It is the part of the model above the lower box (COLLIDER_H):
 * the glasshouse, from the foot of its rear window to the foot of its windscreen, with the roof and the pillars; of the open cars
 * the whole cockpit with its roll bar or cage; of the tractor its cab. Every pane of the model above 0.9 m is inside it, and
 * so is whatever of the body stands above 0.9 m within its length; its top and its half width are the geometry's to the centimetre
 * (tests/tools/fleet-fit.test.mjs reads them off the built models). The hood and the deck lie outside it where they are low.
 * It is no ground plan and no obstacle: a box of it is bulletOnly, which bodies, the grid and the cover points do not see.
 */
export const CABIN_BOX = {
  semi: { x0: 0.55, x1: 3.3, half: 1.25, top: 3.95 },
  roadster08: { x0: -0.86, x1: 0.27, half: 0.75, top: 1.1 },
  roadster17: { x0: -1.52, x1: 0.3, half: 0.82, top: 1.18 },
  roadster26: { x0: -1.43, x1: 0.16, half: 0.85, top: 1.16 },
  model3: { x0: -1.65, x1: 0.86, half: 0.925, top: 1.44 },
  modelS: { x0: -2.22, x1: 0.51, half: 0.98, top: 1.43 },
  modelX: { x0: -2.38, x1: 0.83, half: 1.0, top: 1.68 },
  modelY: { x0: -2.21, x1: 0.9, half: 0.96, top: 1.62 },
  badger: { x0: -2.45, x1: 1.83, half: 0.975, top: 2.1 },
  cyberbus: { x0: -5.2, x1: 4.45, half: 1.25, top: 3.0 },
  cyber3: { x0: -1.45, x1: 1.05, half: 0.96, top: 1.4 },
  cyberroadster: { x0: -2.375, x1: 0.43, half: 1.05, top: 1.28 },
  cybertruck: { x0: -0.9, x1: 1.32, half: 1.015, top: 1.79 },
};

/** Where the nose points for each quarter of a yaw, as a unit step along x and z (quarterOf: 0 to +x, 1 to -z, 2 to -x, 3 to +z). */
const NOSE = [[1, 0], [0, -1], [-1, 0], [0, 1]];

/**
 * The cabin of a model whose nose is turned to yaw, as a box above the collider (colliderOf), for a shot and a line of sight and
 * for nothing else: sx and sz along the world axes, (ox, oz) from the middle of the car to the middle of the box (one of them is 0:
 * the cabin lies along the nose), y0 the top of the lower box and y1 the roof. Unlike colliderOf the half turn matters: the
 * cabin is not in the middle of the car, so yaw 0 (nose to +x) and PI (nose to -x) put it on either side of the middle; the yaw
 * is turned to the nearest quarter (quarterOf: 0 nose to +x, PI/2 nose to -z, PI to -x, -PI/2 to +z, as World.box ry and the pieces of
 * a layout turn a model), and one that is no finite number throws. Null for an id that is not in the set.
 */
export function cabinBoxOf(id, yaw = 0) {
  const c = CABIN_BOX[id];
  if (!c) return null;
  const q = quarterOf(yaw), mid = (c.x0 + c.x1) / 2, len = c.x1 - c.x0, wid = 2 * c.half, along = q % 2 === 0;
  const [kx, kz] = NOSE[q];
  return { sx: along ? len : wid, sz: along ? wid : len, ox: kx * mid + 0, oz: kz * mid + 0, y0: COLLIDER_H, y1: c.top };
}

/**
 * The level of detail of a cell of parked vehicles (wave 18): `prevNear` is what the last frame drew (true: the near level, with the
 * interiors, the mirrors, the arches and the clear glass; false: the far one, plain and opaque), `dist` how far the camera is from
 * the cell (metres), `range` the two thresholds of the quality in use (config.js QUALITY[..].fleetLod). Nearer than `near`: the near
 * level; farther than `far`: the far one; in between the cell keeps what it had, so a camera that shakes about the edge switches
 * nothing. A distance that is not a number changes nothing. Throws when `near` is not below `far` (there would be no gap).
 */
export function lodStep(prevNear, dist, range) {
  const { near, far } = range || {};
  if (!(near > 0) || !(far > near)) throw new RangeError('lodStep: near must be a positive number below far, got ' + JSON.stringify(range));
  if (dist <= near) return true;
  if (dist >= far) return false;
  return !!prevNear;
}

/**
 * The threshold of the bloom pass of the renderer (render/pipeline.js _applyGrade), by day and on a night atmosphere:
 * a pixel brighter than it glows. The lamps of the fleet are tuned between the two (world/fleet/surfaces.js LAMPS, their
 * brightness in HDR: above night with a margin, under day), so the renderer and the lamp tests read the pair from here
 * and neither layer imports the other.
 */
export const BLOOM_THRESHOLD = { day: 3.0, night: 1.2 };

/**
 * What the parked vehicles may cost, at most. Wave 18, task 06: the ceilings are the numbers of the code as it stands at the end of wave 18 (what
 * `npm run fleet` measures: the interiors, the wheels, the glass and the wrecks all counted) plus 10 %, not the numbers of commit 1034fec
 * (before wave 17) any more: the budget follows the cars down. tools/fleet-stats.mjs measures them and tests/tools/fleet-budget.test.mjs fails when
 * one is passed. The fleet has two levels of detail (vehicleGeometry lod 'near' and 'far'; the game shows one of them in every 30 m cell by the
 * distance of the camera, lodStep), so each number comes in two.
 *   model[id]   triangles of the whole model at the near level (parked: its body and wheels, with the glass when it has any), of the
 *               burnt-out one (burnt), of the wreck that has not burnt (wrecked: a whole car with some panes gone and flat tyres,
 *               so it may cost what a whole one may), and of its low proxy hull for the shadow maps and the occlusion pass (proxy);
 *               far: the three of the far level
 *   farShare    the share of its near level a far model may cost at most (a test of the models, whatever the ceiling above says)
 *   map[id]     triangles of all the vehicles of the map at the near level, every cell near, the most a frame can draw of them (tris), the
 *               same at the far level (far), the draw calls of the near body, one per chunk of 30 m that has a vehicle in it (calls; the far
 *               level draws as many and has no glass), and the proxy shapes (proxy)
 *   callsPerCell   the draw calls a chunk with a vehicle may cost more than it did: the transparent glass is a batch of
 *                  its own and cannot be merged with the opaque body (the far level has none)
 *   bytesPerVertex  position, normal, colour, surf and uv: the fleet's vertices are not indexed, so the memory is
 *                   (tris + far) * 3 * 56 bytes, both levels being kept (21.9 MB at the ceiling on the night map, which is the most)
 */
export const FLEET_BUDGET = {
  callsPerCell: 1,
  bytesPerVertex: 56,
  farShare: 0.3,
  model: {
    semi: { parked: 9740, burnt: 9270, wrecked: 9740, proxy: 328, far: { parked: 1000, burnt: 980, wrecked: 980 } },
    roadster08: { parked: 5700, burnt: 5710, wrecked: 5700, proxy: 284, far: { parked: 1260, burnt: 1120, wrecked: 1120 } },
    roadster17: { parked: 6070, burnt: 5280, wrecked: 6070, proxy: 300, far: { parked: 980, burnt: 980, wrecked: 980 } },
    roadster26: { parked: 6770, burnt: 5990, wrecked: 6770, proxy: 300, far: { parked: 920, burnt: 920, wrecked: 920 } },
    model3: { parked: 5860, burnt: 5140, wrecked: 5860, proxy: 316, far: { parked: 1130, burnt: 1130, wrecked: 1130 } },
    modelS: { parked: 6020, burnt: 5230, wrecked: 6020, proxy: 332, far: { parked: 1100, burnt: 1100, wrecked: 1100 } },
    modelX: { parked: 6810, burnt: 5820, wrecked: 6810, proxy: 332, far: { parked: 1140, burnt: 1140, wrecked: 1140 } },
    modelY: { parked: 6000, burnt: 5190, wrecked: 6000, proxy: 316, far: { parked: 1120, burnt: 1120, wrecked: 1120 } },
    badger: { parked: 5520, burnt: 4760, wrecked: 5520, proxy: 316, far: { parked: 770, burnt: 770, wrecked: 770 } },
    cyberbus: { parked: 7460, burnt: 6040, wrecked: 7460, proxy: 524, far: { parked: 1150, burnt: 1150, wrecked: 1150 } },
    cyber3: { parked: 5340, burnt: 4640, wrecked: 5340, proxy: 316, far: { parked: 780, burnt: 780, wrecked: 780 } },
    cyberroadster: { parked: 7300, burnt: 6320, wrecked: 7300, proxy: 316, far: { parked: 1330, burnt: 1330, wrecked: 1330 } },
    cybertruck: { parked: 5630, burnt: 4950, wrecked: 5630, proxy: 348, far: { parked: 910, burnt: 910, wrecked: 910 } },
  },
  map: {
    block: { tris: 96370, far: 16410, calls: 7, proxy: 4960 },
    port: { tris: 23180, far: 4470, calls: 3, proxy: 1216 },
    factory: { tris: 19040, far: 2950, calls: 3, proxy: 884 },
    oldtown: { tris: 7300, far: 1330, calls: 1, proxy: 316 },
    railyard: { tris: 4640, far: 780, calls: 1, proxy: 316 },
    airfield: { tris: 16310, far: 2820, calls: 3, proxy: 932 },
    winter: { tris: 6320, far: 1330, calls: 1, proxy: 316 },
    night: { tris: 110430, far: 20180, calls: 8, proxy: 5452 },
    desert: { tris: 5990, far: 920, calls: 1, proxy: 300 },
    construction: { tris: 11390, far: 2240, calls: 2, proxy: 600 },
  },
};

/**
 * The cabin of each closed model: rows of seats from the front, and how many seats in each row (the shapes are
 * world/fleet/interior.js's). Estimates by the look of the models: a saloon has two seats in front and a bench of
 * three behind, the bus rows of four (a bench each side of the aisle), the tractor's cab one row. null: an open
 * car (look.open) has its tub and its seats built into the body, not a cabin.
 */
export const CABIN = {
  semi: { rows: 1, seats: [2] },
  roadster08: null,
  roadster17: { rows: 2, seats: [2, 2] },
  roadster26: { rows: 2, seats: [2, 2] },
  model3: { rows: 2, seats: [2, 3] },
  modelS: { rows: 2, seats: [2, 3] },
  modelX: { rows: 3, seats: [2, 2, 2] },
  modelY: { rows: 2, seats: [2, 3] },
  badger: { rows: 2, seats: [2, 3] },
  cyberbus: { rows: 7, seats: [4, 4, 4, 4, 4, 4, 4] },
  cyber3: { rows: 2, seats: [2, 3] },
  cyberroadster: null,
  cybertruck: { rows: 2, seats: [2, 3] },
};
