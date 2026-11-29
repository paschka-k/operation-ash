import { test, assert } from '../harness.mjs';
import { FLEET, PLACES, pickVehicle, vehicleOf } from '../../src/core/fleet.js';
import * as core from '../../src/core/fleet.js';
import { MAP_IDS } from '../../src/core/maps.js';

// The thirteen models of the set (interfaces.md, "Машины").
const IDS = ['semi', 'roadster08', 'roadster17', 'roadster26', 'model3', 'modelS', 'modelX', 'modelY', 'badger', 'cyberbus', 'cyber3', 'cyberroadster', 'cybertruck'];
const SLOTS = ['car', 'sport', 'van', 'bus', 'truck'];

// Open data of the prototypes, metres: [length, width without mirrors, height, wheelbase].
// Sources (read 2026-11-20): Tesla owner's manuals and spec catalogues (auto-data.net, evspecifications.com,
// iseecars.com, dimensions.com, motormatchup.com, cararac.com), the Roadster (2008) article on Wikipedia.
// Where no maker data exists (the second-generation Roadster, the custom builds), the estimate named here.
const PROTO = {
  semi: [6.71, 2.59, 4.0, 3.96],             // motormatchup 264 in / 102 in / wheelbase 156 in; dimensions.com height 3.96-4.11 m
  roadster08: [3.946, 1.873, 1.127, 2.352],  // Wikipedia: 3946 / 1873 / 1127 / 2352 mm
  roadster17: [4.2, 2.0, 1.2, 2.8],          // cararac (second generation, unofficial): 4200 / 2000 / 1200 / 2800 mm
  roadster26: [4.2, 2.0, 1.2, 2.8],          // no published figures for the 2026 reveal: same platform as the 2017 prototype
  model3: [4.72, 1.85, 1.441, 2.875],        // Model 3 (2024+): 4720 / 1850 / 1441 / 2875 mm
  modelS: [5.021, 1.963, 1.431, 2.96],       // Model S (2025): 5021 / 1963 / 1431 / 2960 mm
  modelX: [5.057, 1.999, 1.68, 2.965],       // Model X (2025): 5057 / 1999 / 1680 / 2965 mm
  modelY: [4.79, 1.92, 1.624, 2.89],         // Model Y (2025+): 4790 / 1920 / 1624 / 2890 mm
  badger: [4.9, 1.95, 2.1, 2.875],           // no published figures: estimate from the SEMA photo, donor Model 3 wheelbase
  cyberbus: [10.4, 2.5, 3.0, 5.6],           // no such product: the BADGER style stretched to the block's bus place (10.4 m)
  cyber3: [4.72, 1.85, 1.441, 2.875],        // a Model 3 rebodied (TSK club): donor dimensions
  cyberroadster: [4.72, 2.08, 1.16, 2.875],  // Model 3 based; body 9 in wider, roofline 11 in lower (press reports)
  cybertruck: [5.683, 2.032, 1.793, 3.635],  // Tesla: 223.7 in / 80 in / 70.6 in / 143.1 in
};

const within = (v, ref, k = 0.1) => Math.abs(v - ref) <= ref * k + 1e-9;
// the widest point of a model: its body, or the tyres where they stand out of it
const fits = (v, w, d) => v.length <= Math.max(w, d) + 1e-9 && Math.max(v.width, v.wheelSpan ?? 0) <= Math.min(w, d) + 1e-9;

// Ground clearance, metres (read 2026-11-20): Model 3 5.5 in (getjerry.com, Tesla), Model S about 4.6-5.3 in
// (getjerry.com), Model Y 6.6 in (tesla.com Model Y spec page), Model X 6.6 in at medium ride height and more
// when raised (getjerry.com, basenor.com). The beltline (the foot of the side windows) is not published: a
// crossover's sits higher, a saloon's lower, and the side glass of all four is 0.35-0.65 m tall.
const CLEARANCE = { model3: 0.14, modelS: 0.13, modelY: 0.167, modelX: 0.17 };

test('fleet: the thirteen models, each with a slot and plain sizes', () => {
  assert.deepEqual(FLEET.map((v) => v.id).sort(), [...IDS].sort());
  for (const v of FLEET) {
    assert.ok(SLOTS.includes(v.slot), v.id + ': slot ' + v.slot);
    for (const k of ['length', 'width', 'height', 'wheelbase', 'wheelR']) assert.ok(Number.isFinite(v[k]) && v[k] > 0, v.id + ': ' + k);
    assert.ok(v.wheelbase < v.length, v.id + ': wheelbase inside the body');
    assert.ok(v.wheelR * 2 < v.height, v.id + ': wheels lower than the roof');
    assert.equal(typeof v.look, 'object', v.id + ': look');
    assert.equal(vehicleOf(v.id), v);
  }
  assert.equal(vehicleOf('nope'), null);
});

test('fleet: every model is within 10 % of its prototype in length, width, height and wheelbase', () => {
  for (const id of IDS) {
    const v = vehicleOf(id), [L, W, H, B] = PROTO[id];
    assert.ok(v, id + ' is in the set');
    assert.ok(within(v.length, L), `${v.id}: length ${v.length} vs ${L}`);
    assert.ok(within(v.width, W), `${v.id}: width ${v.width} vs ${W}`);
    assert.ok(within(v.height, H), `${v.id}: height ${v.height} vs ${H}`);
    assert.ok(within(v.wheelbase, B), `${v.id}: wheelbase ${v.wheelbase} vs ${B}`);
  }
});

test('fleet: Model X and Y are tall crossovers, Model 3 and S low saloons, the four told apart from the side', () => {
  const [m3, mS, mX, mY] = ['model3', 'modelS', 'modelX', 'modelY'].map(vehicleOf);
  for (const v of [m3, mS, mX, mY]) {
    assert.ok(Number.isFinite(v.clearance) && Number.isFinite(v.belt), v.id + ': ground clearance and beltline in the catalogue');
    assert.ok(within(v.clearance, CLEARANCE[v.id], 0.25), `${v.id}: clearance ${v.clearance} vs ${CLEARANCE[v.id]}`);
    assert.ok(v.belt > v.wheelR * 2 && v.belt < v.height, v.id + ': the beltline between the wheel tops and the roof');
    const glass = v.height - v.belt;
    assert.ok(glass >= 0.35 && glass <= 0.65, `${v.id}: side glass ${glass.toFixed(2)} m tall`);
  }
  // the open data: Model 3 and S about 1.44 m, Model Y about 1.62 m, Model X about 1.68 m
  for (const low of [m3, mS]) {
    for (const tall of [mX, mY]) {
      assert.ok(tall.height >= low.height + 0.15, `${tall.id} (${tall.height}) at least 0.15 m taller than ${low.id} (${low.height})`);
      assert.ok(tall.belt >= low.belt + 0.08, `${tall.id}: the beltline ${tall.belt} well above ${low.id}'s ${low.belt}`);
      assert.ok(tall.clearance > low.clearance, `${tall.id}: more ground clearance than ${low.id}`);
    }
  }
  assert.ok(mX.height > mY.height, 'Model X is the tallest of the four');
  assert.ok(mS.length >= m3.length + 0.2, 'Model S is a longer car than Model 3');
  // no two of the four share a side view: length or height differ by 5 cm at least
  const four = [m3, mS, mX, mY];
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const a = four[i], b = four[j];
      assert.ok(Math.abs(a.length - b.length) >= 0.05 || Math.abs(a.height - b.height) >= 0.05, a.id + ' and ' + b.id + ' look the same from the side');
    }
  }
});

test('fleet: the CyberRoadster stands on huge rear tyres that stick out of its body', () => {
  const v = vehicleOf('cyberroadster');
  assert.ok(Number.isFinite(v.rearWheelR), 'a rear wheel of its own');
  assert.ok(v.rearWheelR >= v.wheelR * 1.08, `rear tyre ${v.rearWheelR} m against the front ${v.wheelR} m: not much bigger`);
  assert.ok(Array.isArray(v.tyreW) && v.tyreW.length === 2, 'tyre widths [front, rear]');
  assert.ok(v.tyreW[1] >= v.tyreW[0] * 1.25, `rear tyre ${v.tyreW[1]} m wide against the front ${v.tyreW[0]} m`);
  assert.ok(v.wheelSpan > v.width + 0.1, `the rear tyres (${v.wheelSpan} m outside) stand out of the body (${v.width} m)`);
  assert.ok(v.rearWheelR * 2 < v.height, 'the rear tyres stay under the roll bar');
  // the place keeps its collider: the model still fits the street place of a sports car
  assert.ok(PLACES.sport.some((p) => fits(v, p.w, p.d)), 'the CyberRoadster with its tyres fits a street place');
});

test('fleet: every model fits at least one place of its class', () => {
  for (const s of SLOTS) assert.ok(Array.isArray(PLACES[s]) && PLACES[s].length > 0, 'places of ' + s);
  for (const v of FLEET) {
    assert.ok(PLACES[v.slot].some((p) => fits(v, p.w, p.d)), v.id + ' fits no ' + v.slot + ' place');
  }
  // the places the maps really have: a car of the block or of a layout (collider 4.3 x 1.8), the bus of the block
  assert.ok(PLACES.car.some((p) => p.w >= 4.3 && p.d >= 1.8 && p.w <= 5 && p.d <= 2.5), 'the street place of a car');
  assert.ok(PLACES.bus.some((p) => p.w >= 10.4 && p.d >= 2.6), 'the bus place of the block');
});

test('fleet: pickVehicle is deterministic and never picks a model larger than the place', () => {
  const sizes = [[4.9, 2.4], [2.4, 4.9], [5.4, 2.4], [6.2, 2.6], [11, 3.2], [7.4, 3.2], [4.3, 2.1], [3.9, 2.0], [12, 4]];
  let found = 0;
  for (const slot of SLOTS) {
    for (const [w, d] of sizes) {
      for (let seed = 0; seed < 40; seed++) {
        const id = pickVehicle(slot, w, d, seed);
        assert.equal(pickVehicle(slot, w, d, seed), id, 'same answer twice');
        if (id === null) { assert.ok(!FLEET.some((v) => fits(v, w, d)), `${slot} ${w}x${d}: null although something fits`); continue; }
        assert.ok(fits(vehicleOf(id), w, d), `${slot} ${w}x${d} seed ${seed}: ${id} is larger than the place`);
        found++;
      }
    }
  }
  // the car place of a street (4.9 x 2.4) and the bus place always get a model
  assert.ok(found > SLOTS.length * 40 * 5, 'models were found for the places: ' + found);
});

test('fleet: pickVehicle keeps to the asked class when one of it fits, turns the place, and gives up on a box', () => {
  for (let seed = 0; seed < 30; seed++) {
    assert.equal(vehicleOf(pickVehicle('bus', 11, 3.2, seed)).slot, 'bus');
    assert.equal(vehicleOf(pickVehicle('truck', 7.4, 3.2, seed)).slot, 'truck');
    assert.equal(vehicleOf(pickVehicle('car', 4.9, 2.4, seed)).slot, 'car');
    assert.equal(pickVehicle('car', 4.9, 2.4, seed), pickVehicle('car', 2.4, 4.9, seed), 'a place turned by a quarter is the same place');
  }
  const seen = new Set();
  for (let seed = 0; seed < 60; seed++) seen.add(pickVehicle('car', 4.9, 2.4, seed));
  assert.ok(seen.size >= 3, 'different seeds give different cars: ' + [...seen]);
  assert.equal(pickVehicle('car', 1, 1, 7), null);
  assert.equal(pickVehicle('bus', 4.9, 2.4, 3) === null, false, 'no bus fits a car place: another class that fits');
});

// ---- wave 17: the footprint, the collider, the budget and the cabin of the models

test('fleet: footprintOf is the length and the widest the model stands, tyres that stand out of the body included', () => {
  assert.deepEqual(core.footprintOf('model3'), { length: 4.72, width: 1.85 });
  assert.deepEqual(core.footprintOf('semi'), { length: 6.6, width: 2.5 });
  // the CyberRoadster: 2.08 m of body, 2.32 m over its rear tyres (core/fleet.js wheelSpan)
  assert.deepEqual(core.footprintOf('cyberroadster'), { length: 4.75, width: 2.32 });
  for (const v of FLEET) {
    const f = core.footprintOf(v.id);
    assert.equal(f.length, v.length, v.id + ': length');
    assert.ok(f.width >= v.width, v.id + ': never narrower than the body');
    if (v.wheelSpan === undefined) assert.equal(f.width, v.width, v.id + ': no tyres out of the body, the body is the width');
    // the footprint fits a place exactly where the catalogue says the model does
    for (const [w, d] of [[4.9, 2.4], [2.4, 4.9], [4.72, 1.85], [4.75, 2.3], [4.75, 2.33], [11, 3.2], [6.3, 2.7], [7.4, 3.2]]) {
      assert.equal(f.length <= Math.max(w, d) + 1e-9 && f.width <= Math.min(w, d) + 1e-9, fits(v, w, d), `${v.id} in ${w}x${d}`);
    }
  }
  assert.equal(core.footprintOf('nope'), null);
});

test('fleet: colliderOf is the box of the footprint along the world axes, the quarter turns swap its sides, 0.9 m high', () => {
  assert.deepEqual(core.colliderOf('model3', 0), { sx: 4.72, sz: 1.85, h: 0.9 });
  assert.deepEqual(core.colliderOf('model3', Math.PI / 2), { sx: 1.85, sz: 4.72, h: 0.9 });
  assert.deepEqual(core.colliderOf('model3', Math.PI), core.colliderOf('model3', 0), 'turned the other way round: the same box');
  assert.deepEqual(core.colliderOf('model3', -Math.PI / 2), core.colliderOf('model3', Math.PI / 2));
  assert.deepEqual(core.colliderOf('model3', 3 * Math.PI / 2), core.colliderOf('model3', Math.PI / 2));
  assert.deepEqual(core.colliderOf('model3', 2 * Math.PI), core.colliderOf('model3', 0));
  assert.deepEqual(core.colliderOf('model3', Math.PI / 2 + 1e-9), core.colliderOf('model3', Math.PI / 2), 'rounding of a turn that is a quarter up to the last bit');
  // the tyres of the CyberRoadster stand out of its body: the box is as wide as they are
  assert.deepEqual(core.colliderOf('cyberroadster', 0), { sx: 4.75, sz: 2.32, h: 0.9 });
  assert.deepEqual(core.colliderOf('cyberroadster', Math.PI / 2), { sx: 2.32, sz: 4.75, h: 0.9 });
  for (const v of FLEET) {
    for (let q = 0; q < 4; q++) {
      const c = core.colliderOf(v.id, q * Math.PI / 2), f = core.footprintOf(v.id);
      assert.equal(c.h, 0.9, v.id + ': the height of every collider of the parked vehicles');
      assert.equal(c.sx * c.sz, f.length * f.width, v.id + ': the same area whichever way it stands');
      assert.equal(Math.max(c.sx, c.sz), f.length, v.id + ': the long side is the length');
    }
  }
  assert.equal(core.colliderOf('nope', 0), null);
  assert.equal(core.COLLIDER_H, 0.9);
});

test('fleet: along x or across is one rule, the nearest quarter of the yaw: colliderOf turns an odd yaw to it and refuses a yaw that is no number', () => {
  const along = core.colliderOf('model3', 0), across = core.colliderOf('model3', Math.PI / 2);
  // 0.6 rad is 34 degrees: the nearest quarter is 0, so the nose is along x (|sin 0.6| = 0.565 used to say across)
  assert.deepEqual(core.colliderOf('model3', 0.6), along);
  assert.deepEqual(core.colliderOf('model3', -0.6), along);
  assert.deepEqual(core.colliderOf('model3', Math.PI - 0.6), along, 'half a turn less 34 degrees');
  assert.deepEqual(core.colliderOf('model3', 0.8), across, '0.8 rad is 46 degrees: the nearest quarter is the first');
  assert.deepEqual(core.colliderOf('model3', Math.PI / 2 - 0.6), across, '56 degrees');
  assert.throws(() => core.colliderOf('model3', NaN), /yaw/);
  assert.throws(() => core.colliderOf('model3', Infinity), /yaw/);
  assert.throws(() => core.colliderOf('model3', 'x'), /yaw/);
  // the predicate itself, which World.car and the layouts' boxes use as well
  const cases = [[0, true], [Math.PI / 2, false], [Math.PI, true], [-Math.PI / 2, false], [3 * Math.PI / 2, false], [0.6, true], [-0.6, true], [0.8, false], [-0.8, false], [2.3, false], [2.4, true]];
  for (const [yaw, want] of cases) assert.equal(core.noseAlongX(yaw), want, 'noseAlongX(' + yaw + ')');
  assert.equal(core.noseAlongX(), true, 'a piece without a yaw stands as yaw 0');
  assert.deepEqual([0, Math.PI / 2, Math.PI, -Math.PI / 2, 5 * Math.PI / 2, 0.6, 0.8].map((y) => core.quarterOf(y)), [0, 1, 2, 3, 1, 0, 1]);
  assert.throws(() => core.noseAlongX(NaN), /yaw/);
});

test('fleet: FLEET_BUDGET holds the triangles the fleet cost before wave 17, per model and per map', () => {
  const B = core.FLEET_BUDGET;
  // the whole, the burnt out and the proxy shape of each model, as measured on commit 1034fec (notes.md, section 6)
  const WANT = {
    semi: [12824, 14132, 328], roadster08: [6360, 7996, 284], roadster17: [6680, 8524, 300], roadster26: [6864, 8908, 300],
    model3: [6444, 8420, 316], modelS: [6180, 8096, 332], modelX: [7184, 9244, 332], modelY: [6556, 8368, 316],
    badger: [5688, 7260, 316], cyberbus: [7416, 9068, 524], cyber3: [6092, 7948, 316], cyberroadster: [8076, 8400, 316], cybertruck: [6180, 8188, 348],
  };
  assert.deepEqual(Object.keys(B.model).sort(), [...IDS].sort(), 'a budget for each of the thirteen models');
  for (const id of IDS) assert.deepEqual([B.model[id].parked, B.model[id].burnt, B.model[id].proxy], WANT[id], id);
  assert.equal(IDS.reduce((s, id) => s + B.model[id].parked, 0), 92544, 'the thirteen whole models together');
  // wave 18: the wreck that has not burnt (state 'wrecked') is a whole car with some of its panes gone and flat tyres: it may cost what a whole car
  // may, not a triangle more, and the three rows of a model are all there
  for (const id of IDS) {
    assert.deepEqual(Object.keys(B.model[id]).sort(), ['burnt', 'parked', 'proxy', 'wrecked'], id + ': parked, burnt, wrecked and the proxy');
    assert.equal(B.model[id].wrecked, B.model[id].parked, id + ': a wreck costs what a whole car may');
  }
  // per map: the triangles of the fleet in the main pass, its draw calls (one per chunk of 30 m with a vehicle), its proxy shapes
  const MAPS = {
    block: [113148, 7, 4960], port: [32240, 3, 1216], factory: [23592, 3, 900], oldtown: [8076, 1, 316], railyard: [7948, 1, 316],
    airfield: [23420, 3, 932], winter: [8400, 1, 316], night: [132808, 8, 5452], desert: [8908, 1, 300], construction: [14780, 2, 600],
  };
  assert.deepEqual(Object.keys(B.map).sort(), [...MAP_IDS].sort(), 'a budget for each of the ten maps');
  for (const id of MAP_IDS) assert.deepEqual([B.map[id].tris, B.map[id].calls, B.map[id].proxy], MAPS[id], id);
  // the transparent glass is the one thing that may cost a draw call more: one per chunk with a vehicle
  assert.equal(B.callsPerCell, 1);
  // the vertices of the fleet on the night map: 22.3 MB at 56 bytes (position, normal, colour, surf, uv)
  assert.equal(B.bytesPerVertex, 56);
  assert.ok(Math.abs(B.map.night.tris * 3 * B.bytesPerVertex / 1e6 - 22.3) < 0.05, 'the night map: 22.3 MB of vertices');
  assert.ok(Math.abs(B.map.block.tris * 3 * B.bytesPerVertex / 1e6 - 19.0) < 0.05, 'the block: 19.0 MB of vertices');
});

test('fleet: CABIN gives the closed models their rows of seats, and the two open ones none', () => {
  assert.deepEqual(Object.keys(core.CABIN).sort(), [...IDS].sort(), 'an entry for each of the thirteen models');
  const closed = FLEET.filter((v) => !v.look.open), open = FLEET.filter((v) => v.look.open);
  assert.equal(closed.length, 11);
  assert.deepEqual(open.map((v) => v.id).sort(), ['cyberroadster', 'roadster08']);
  for (const v of open) assert.equal(core.CABIN[v.id], null, v.id + ': an open car has its tub, not a cabin');
  for (const v of closed) {
    const c = core.CABIN[v.id];
    assert.ok(c && Number.isInteger(c.rows) && c.rows >= 1, v.id + ': rows');
    assert.ok(Array.isArray(c.seats) && c.seats.length === c.rows, v.id + ': one seat count for every row');
    for (const n of c.seats) assert.ok(Number.isInteger(n) && n >= 1 && n <= 5, v.id + ': seats in a row');
  }
  // a saloon: two seats in front and a bench of three behind; the bus has far more rows than any car; the tractor's cab is one row
  assert.deepEqual(core.CABIN.model3.seats, [2, 3]);
  assert.deepEqual(core.CABIN.semi.seats, [2]);
  assert.ok(core.CABIN.cyberbus.rows >= 5 && core.CABIN.cyberbus.rows > Math.max(...closed.filter((v) => v.id !== 'cyberbus').map((v) => core.CABIN[v.id].rows)));
});

// ---- wave 18: the cabin box of a parked car, only for bullets and the eye

test('fleet: CABIN_BOX has the cabin of each of the thirteen models inside its footprint, from 0.9 m up to the roof', () => {
  assert.deepEqual(Object.keys(core.CABIN_BOX).sort(), [...IDS].sort(), 'an entry for each of the thirteen models');
  for (const v of FLEET) {
    const c = core.CABIN_BOX[v.id], f = core.footprintOf(v.id);
    assert.deepEqual(Object.keys(c).sort(), ['half', 'top', 'x0', 'x1'], v.id);
    assert.ok(c.x0 < c.x1, v.id + ': the cabin has a length');
    assert.ok(c.x0 >= -f.length / 2 && c.x1 <= f.length / 2, `${v.id}: inside the length of the model, ${c.x0}..${c.x1} of +-${f.length / 2}`);
    assert.ok(c.half > 0.5 && c.half <= f.width / 2 + 1e-9, `${v.id}: inside its width, half ${c.half} of ${f.width / 2}`);
    assert.ok(c.top > core.COLLIDER_H + 0.1, v.id + ': there is a cabin above the lower box: ' + c.top);
    // the roof of a closed model is its height, to the centimetre; an open one has a roll bar, a cage and a wing about as high
    assert.ok(Math.abs(c.top - v.height) <= (v.look.open ? 0.15 : 0.011), `${v.id}: the top ${c.top} against the height ${v.height}`);
  }
  assert.deepEqual(core.CABIN_BOX.model3, { x0: -1.65, x1: 0.86, half: 0.925, top: 1.44 }, 'a Model 3: from the foot of the rear window to the foot of the windscreen');
});

test('fleet: cabinBoxOf is the box above colliderOf for the same turn: its sizes along the world axes, its offset from the middle of the car, 0.9 m up to the roof', () => {
  const c = core.CABIN_BOX.model3, cx = (c.x0 + c.x1) / 2, len = c.x1 - c.x0, wid = 2 * c.half;
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  const k0 = core.cabinBoxOf('model3', 0);
  assert.deepEqual(Object.keys(k0).sort(), ['ox', 'oz', 'sx', 'sz', 'y0', 'y1']);
  near(k0.sx, len); near(k0.sz, wid); near(k0.ox, cx); near(k0.oz, 0); near(k0.y0, 0.9); near(k0.y1, 1.44);
  // nose to +x (yaw 0): the cabin is behind the middle of the car (a negative x); nose to -x (PI): the other way round, on the +x side
  const kPi = core.cabinBoxOf('model3', Math.PI);
  near(kPi.sx, len); near(kPi.ox, -cx); near(kPi.oz, 0);
  // nose to -z (PI/2, as World.box ry and the pieces of a layout): the cabin is toward +z, the sides swap; nose to +z (-PI/2): toward -z
  const k1 = core.cabinBoxOf('model3', Math.PI / 2), k3 = core.cabinBoxOf('model3', -Math.PI / 2);
  near(k1.sx, wid); near(k1.sz, len); near(k1.ox, 0); near(k1.oz, -cx);
  near(k3.sx, wid); near(k3.sz, len); near(k3.ox, 0); near(k3.oz, cx);
  assert.deepEqual(core.cabinBoxOf('model3', 3 * Math.PI / 2), k3);
  assert.deepEqual(core.cabinBoxOf('model3', 0.6), k0, '34 degrees: the nearest quarter, as colliderOf says');
  assert.deepEqual(core.cabinBoxOf('model3', Math.PI / 2 - 0.6), k1);
  assert.deepEqual(core.cabinBoxOf('model3'), k0, 'no yaw is yaw 0');
  assert.equal(core.cabinBoxOf('nope', 0), null);
  assert.throws(() => core.cabinBoxOf('model3', NaN), /yaw/);
  assert.throws(() => core.cabinBoxOf('model3', 'x'), /yaw/);
  // standing on the lower box of every model at every quarter: inside it along the ground, and its floor is the top of the lower box
  for (const v of FLEET) {
    for (let q = 0; q < 4; q++) {
      const k = core.cabinBoxOf(v.id, q * Math.PI / 2), low = core.colliderOf(v.id, q * Math.PI / 2);
      assert.ok(Math.abs(k.ox) + k.sx / 2 <= low.sx / 2 + 1e-9 && Math.abs(k.oz) + k.sz / 2 <= low.sz / 2 + 1e-9, `${v.id} q${q}: the cabin stands inside the lower box`);
      assert.equal(k.y0, low.h, v.id + ': the floor of the cabin is the top of the lower box');
      assert.ok(k.y1 > k.y0 + 0.1, v.id + ': above it');
      assert.ok(k.ox === 0 || k.oz === 0, v.id + ': the offset is along the nose, which is along an axis');
    }
  }
  // colliderOf is what it was: the lower box, 0.9 m, no flag, no cabin
  assert.deepEqual(core.colliderOf('model3', 0), { sx: 4.72, sz: 1.85, h: 0.9 });
});
