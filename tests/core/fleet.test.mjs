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

test('fleet: FLEET_BUDGET holds the triangles the fleet costs at the end of wave 18 plus 10 %, near and far level, per model and per map', () => {
  const B = core.FLEET_BUDGET;
  // The base of 1.6.0 (commit 1034fec: 92544 triangles for the thirteen whole models, 113148 on the block, 132808 on the night map) stood as the ceiling through
  // 1.7.0, 21 % over what the cars cost. Wave 18, task 06 lowers it to what `npm run fleet` measures at the end of the wave (the thirteen whole models 76522, the
  // block 87606, the night map 100386; the far level 12288, 14912, 18344) plus 10 %, rounded up to ten. The numbers below are typed from that table.
  // whole, burnt out and proxy of each model, and the far level's whole, burnt out and wrecked
  const WANT = {
    semi: [9740, 9270, 328, 1000, 980, 980], roadster08: [5700, 5710, 284, 1260, 1120, 1120], roadster17: [6070, 5280, 300, 980, 980, 980],
    roadster26: [6770, 5990, 300, 920, 920, 920], model3: [5860, 5140, 316, 1130, 1130, 1130], modelS: [6020, 5230, 332, 1100, 1100, 1100],
    modelX: [6810, 5820, 332, 1140, 1140, 1140], modelY: [6000, 5190, 316, 1120, 1120, 1120], badger: [5520, 4760, 316, 770, 770, 770],
    cyberbus: [7460, 6040, 524, 1150, 1150, 1150], cyber3: [5340, 4640, 316, 780, 780, 780], cyberroadster: [7300, 6320, 316, 1330, 1330, 1330],
    cybertruck: [5630, 4950, 348, 910, 910, 910],
  };
  assert.deepEqual(Object.keys(B.model).sort(), [...IDS].sort(), 'a budget for each of the thirteen models');
  for (const id of IDS) {
    const m = B.model[id];
    assert.deepEqual([m.parked, m.burnt, m.proxy, m.far.parked, m.far.burnt, m.far.wrecked], WANT[id], id);
  }
  assert.equal(IDS.reduce((s, id) => s + B.model[id].parked, 0), 84220, 'the thirteen whole models together (76522 and 10 %, each rounded up to ten)');
  assert.ok(IDS.reduce((s, id) => s + B.model[id].parked, 0) < 92544 * 0.93, 'lower than the base of 1.6.0, by more than 7 %');
  // wave 18: the wreck that has not burnt (state 'wrecked') is a whole car with some of its panes gone and flat tyres: it may cost what a whole car
  // may, not a triangle more, and the rows of a model are all there
  for (const id of IDS) {
    assert.deepEqual(Object.keys(B.model[id]).sort(), ['burnt', 'far', 'parked', 'proxy', 'wrecked'], id + ': parked, burnt, wrecked, the proxy and the far level');
    assert.deepEqual(Object.keys(B.model[id].far).sort(), ['burnt', 'parked', 'wrecked'], id + ': the far level in three states');
    assert.equal(B.model[id].wrecked, B.model[id].parked, id + ': a wreck costs what a whole car may');
  }
  // a far model is at most 30 % of its near level
  assert.equal(B.farShare, 0.3);
  for (const id of IDS) for (const s of ['parked', 'burnt', 'wrecked']) assert.ok(B.model[id].far[s] <= B.model[id][s] * 0.3, id + ' ' + s + ': a far ceiling over 30 % of the near ceiling');
  // per map: the triangles of the fleet in the main pass at the near level (all cells near), at the far level, its draw calls (one per chunk of 30 m
  // with a vehicle), its proxy shapes
  const MAPS = {
    block: [96370, 16410, 7, 4960], port: [23180, 4470, 3, 1216], factory: [19040, 2950, 3, 884], oldtown: [7300, 1330, 1, 316], railyard: [4640, 780, 1, 316],
    airfield: [16310, 2820, 3, 932], winter: [6320, 1330, 1, 316], night: [110430, 20180, 8, 5452], desert: [5990, 920, 1, 300], construction: [11390, 2240, 2, 600],
  };
  assert.deepEqual(Object.keys(B.map).sort(), [...MAP_IDS].sort(), 'a budget for each of the ten maps');
  for (const id of MAP_IDS) assert.deepEqual([B.map[id].tris, B.map[id].far, B.map[id].calls, B.map[id].proxy], MAPS[id], id);
  // the transparent glass is the one thing that may cost a draw call more: one per chunk with a vehicle (a far chunk has none)
  assert.equal(B.callsPerCell, 1);
  // the vertices of the fleet: 56 bytes (position, normal, colour, surf, uv), and both levels are kept: 21.9 MB at the ceiling on the night map, under the 22.3 MB it was
  assert.equal(B.bytesPerVertex, 56);
  assert.ok(Math.abs((B.map.night.tris + B.map.night.far) * 3 * B.bytesPerVertex / 1e6 - 21.9) < 0.05, 'the night map: 21.9 MB of vertices at the ceiling');
  assert.ok((B.map.night.tris + B.map.night.far) * 3 * B.bytesPerVertex <= 22.3e6, 'and not over 22.3 MB');
  assert.ok(Math.abs((B.map.block.tris + B.map.block.far) * 3 * B.bytesPerVertex / 1e6 - 18.9) < 0.05, 'the block: 18.9 MB at the ceiling');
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

// ---- wave 18: the level of detail of a cell of parked cars (core/fleet.js lodStep, the thresholds are config.js QUALITY[..].fleetLod)
test('lodStep: nearer than `near` is the near level, farther than `far` the far one, and in between the state stays as it was', () => {
  const R = { near: 22, far: 28 };
  for (const prev of [true, false]) {
    assert.equal(core.lodStep(prev, 0, R), true, 'in the cell itself: near, whatever it was');
    assert.equal(core.lodStep(prev, 10, R), true, '10 m');
    assert.equal(core.lodStep(prev, 22, R), true, 'at the near threshold: near');
    assert.equal(core.lodStep(prev, 28, R), false, 'at the far threshold: far');
    assert.equal(core.lodStep(prev, 60, R), false, '60 m');
    assert.equal(core.lodStep(prev, Infinity, R), false, 'no end to the distance');
  }
  // between the two: the state of the last frame stays (the gap is the hysteresis)
  for (const d of [22.01, 25, 27.99]) {
    assert.equal(core.lodStep(true, d, R), true, 'near stays near at ' + d);
    assert.equal(core.lodStep(false, d, R), false, 'far stays far at ' + d);
  }
});

test('lodStep: going back and forth round 25 m (between the thresholds) never switches, and one walk through both of them switches once each way', () => {
  const R = { near: 22, far: 28 };
  // a camera that shakes round 25 m, from either side: no switch at all
  for (const start of [true, false]) {
    let s = start, switches = 0;
    for (let i = 0; i < 200; i++) {
      const d = 25 + 2.9 * Math.sin(i * 0.9), next = core.lodStep(s, d, R);
      if (next !== s) switches++;
      s = next;
    }
    assert.equal(switches, 0, 'a camera shaking round 25 m switches nothing (start ' + start + ')');
  }
  // a walk away from 10 m to 40 m in steps of a metre, and back: one switch out (at 28), one switch in (at 22)
  let s = true; const at = [];
  for (let d = 10; d <= 40; d++) { const next = core.lodStep(s, d, R); if (next !== s) at.push(['far', d]); s = next; }
  for (let d = 40; d >= 10; d--) { const next = core.lodStep(s, d, R); if (next !== s) at.push(['near', d]); s = next; }
  assert.deepEqual(at, [['far', 28], ['near', 22]]);
  // a single frame that crosses the whole gap in one step still goes the right way
  assert.equal(core.lodStep(true, 40, R), false);
  assert.equal(core.lodStep(false, 3, R), true);
});

test('lodStep: a distance that is not a number leaves the state, and thresholds that do not make a gap throw', () => {
  const R = { near: 16, far: 20 };
  assert.equal(core.lodStep(true, NaN, R), true);
  assert.equal(core.lodStep(false, NaN, R), false);
  assert.throws(() => core.lodStep(true, 10, { near: 20, far: 16 }), /near/);
  assert.throws(() => core.lodStep(true, 10, { near: 20, far: 20 }), /near/);
  assert.throws(() => core.lodStep(true, 10, {}), /near/);
});

test('fleetLod: every quality has a pair of thresholds, near below far, farther out on a better quality (config.js)', async () => {
  const { QUALITY, QUALITY_ORDER } = await import('../../src/config.js');
  let last = 0;
  for (const name of QUALITY_ORDER) {
    const L = QUALITY[name].fleetLod;
    assert.ok(L && L.near > 0 && L.far > L.near, name + ': a gap between the thresholds');
    assert.ok(L.near > last, name + ': the better the quality, the farther the near level reaches');
    last = L.near;
  }
  assert.deepEqual(QUALITY.medium.fleetLod, { near: 22, far: 28 });
  assert.deepEqual(QUALITY.low.fleetLod, { near: 16, far: 20 });
  // a cell is 30 m: the gap is wide enough for a camera to stand in it without switching, and the far threshold stays under two cells
  for (const name of QUALITY_ORDER) assert.ok(QUALITY[name].fleetLod.far <= 40, name + ': far threshold');
});
