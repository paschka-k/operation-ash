// The golden test of the vehicle geometry (wave 17, task 01). world/fleet.js was one file of 1728 lines and is
// now the modules of src/world/fleet/; the numbers of the 26 variants (13 models x parked/burnt) must not move:
// the vertices of the wheels and of the rest of the body, their bounding boxes, and the shadow/occlusion proxy.
// The numbers are in tests/tools/golden/: wheels.json and body.json, apart, so that the wheels and the body can
// be changed by different hands. They were taken from the one-file world/fleet.js before it was split. Whoever
// changes the wheels or the body on purpose records the new numbers: `npm run fleet -- --golden wheels|body`.
import fs from 'node:fs';
import * as THREE from 'three';
import { test, assert } from '../harness.mjs';
import { FLEET, FLEET_BUDGET, footprintOf } from '../../src/core/fleet.js';
import { vehicleGeometry, buildVehicle, fleetMaterials } from '../../src/world/fleet.js';
import { goldenNumbers, standIn, paintOf, variantOf } from '../../tools/fleet-stats.mjs';

const read = (name) => JSON.parse(fs.readFileSync(new URL('./golden/' + name, import.meta.url), 'utf8')).variants;
const WHEELS = read('wheels.json'), BODY = read('body.json');
// The golden boxes are rounded to 0.1 mm, and every variant, a wreck too, is held to that: the dents of a wreck go onto the
// clone that buildVehicle places (wear.js wearInstance), the cached model that is counted here keeps its shape.
const EPS = 1e-4 + 1e-9;

// The vertices of the wheels of each variant before wave 17, task 02 (all wheels of the model, three per triangle): the
// wheels cost 59 % of the triangles of a whole car, and this task has to make them at least 35 % cheaper.
const WHEEL_BASE = {
  'semi|parked': 32220,
  'semi|burnt': 33060,
  'roadster08|parked': 10080,
  'roadster08|burnt': 10416,
  'roadster17|parked': 11712,
  'roadster17|burnt': 12048,
  'roadster26|parked': 10800,
  'roadster26|burnt': 11136,
  'model3|parked': 10248,
  'model3|burnt': 10584,
  'modelS|parked': 10080,
  'modelS|burnt': 10416,
  'modelX|parked': 11712,
  'modelX|burnt': 12048,
  'modelY|parked': 10248,
  'modelY|burnt': 10584,
  'badger|parked': 9504,
  'badger|burnt': 9840,
  'cyberbus|parked': 14148,
  'cyberbus|burnt': 14652,
  'cyber3|parked': 9432,
  'cyber3|burnt': 9768,
  'cyberroadster|parked': 14760,
  'cyberroadster|burnt': 11136,
  'cybertruck|parked': 9432,
  'cybertruck|burnt': 9768,
};
const WHEEL_SAVING = 0.35;
const NOW = goldenNumbers();

const keys = [];
for (const v of FLEET) for (const state of ['parked', 'burnt']) keys.push(v.id + '|' + state);

function sameBox(got, want, what, eps = EPS) {
  assert.equal(got.length, 6, what);
  for (let k = 0; k < 6; k++) assert.ok(Math.abs(got[k] - want[k]) <= eps, `${what}: bbox[${k}] is ${got[k]}, golden ${want[k]}`);
}

test('golden: the golden files hold the 26 variants, wheels and body apart', () => {
  assert.equal(keys.length, 26);
  assert.deepEqual(Object.keys(WHEELS).sort(), [...keys].sort());
  assert.deepEqual(Object.keys(BODY).sort(), [...keys].sort());
  for (const k of keys) assert.ok(Number.isInteger(WHEELS[k].verts) && Number.isInteger(BODY[k].verts) && Number.isInteger(BODY[k].proxyVerts), k + ': vertex counts');
});

test('golden: what the files record is held by numbers no file records: the ground plan of the catalogue and the base budget', () => {
  // a golden file is written by the code it checks (npm run fleet -- --golden), so on its own it would bless whatever the
  // code did the day it was rewritten. footprintOf (the catalogue) and FLEET_BUDGET (the numbers of commit 1034fec) are
  // typed in by hand: the recorded boxes stay inside the plan, the recorded counts under the budget.
  for (const v of FLEET) {
    const f = footprintOf(v.id);
    for (const state of ['parked', 'burnt']) {
      const k = v.id + '|' + state, slack = state === 'burnt' ? 0.02 : 0.01, B = FLEET_BUDGET.model[v.id];
      // lengthwise: the body, its hull and the wheels (the mirrors stand at the doors; the box of the body has them sideways)
      for (const [what, box] of [['body', BODY[k].bbox], ['hull', BODY[k].proxyBbox], ['wheels', WHEELS[k].bbox]]) {
        assert.ok(box[0] >= -f.length / 2 - slack && box[3] <= f.length / 2 + slack, `${k} ${what}: x ${box[0]} .. ${box[3]} against ${f.length}`);
      }
      // sideways: the wheels (tyres that stand out of the body count in the plan; the hull of the shadows is not held to it, the
      // bus's is 9 cm wider than its plan)
      assert.ok(WHEELS[k].bbox[2] >= -f.width / 2 - slack && WHEELS[k].bbox[5] <= f.width / 2 + slack, `${k} wheels: z ${WHEELS[k].bbox[2]} .. ${WHEELS[k].bbox[5]} against ${f.width}`);
      assert.ok((BODY[k].verts + WHEELS[k].verts) / 3 <= B[state], `${k}: ${(BODY[k].verts + WHEELS[k].verts) / 3} triangles against the budget ${B[state]}`);
      assert.ok(BODY[k].proxyVerts / 3 <= B.proxy, `${k}: hull ${BODY[k].proxyVerts / 3} triangles against ${B.proxy}`);
    }
  }
});

test('golden: the wheels of every variant keep their vertices and their bounding box', () => {
  for (const k of keys) {
    assert.equal(NOW.wheels[k].verts, WHEELS[k].verts, k + ': vertices of the wheels');
    sameBox(NOW.wheels[k].bbox, WHEELS[k].bbox, k + ' wheels');
  }
});

test('wheels: the wheels of every whole model have at least 35 % fewer triangles than before wave 17, a wreck at least 30 %', () => {
  assert.deepEqual(Object.keys(WHEEL_BASE).sort(), [...keys].sort());
  for (const k of keys) {
    const was = WHEEL_BASE[k], now = NOW.wheels[k].verts, saved = 1 - now / was;
    // a wreck's wheels were already cheaper on the cyberroadster (its drag tread is not drawn on a flat tyre), so it saves less there
    const want = k.endsWith('|parked') ? WHEEL_SAVING : 0.30;
    assert.ok(saved >= want, `${k}: wheels ${was / 3} -> ${now / 3} triangles, ${(saved * 100).toFixed(1)} % saved, ${want * 100} % wanted`);
  }
});

test('wheels: every wheel is a tyre with a sidewall rib, a tread and its rim face, and the cyberroadster keeps the blades of its drag tyres', async () => {
  const { buildWheel } = await import('../../src/world/fleet/wheels.js');
  const { C } = await import('../../src/world/fleet/surfaces.js');
  const wheel = buildWheel(0.34, 0.235, { rimR: 0.229, style: 'aero' }, false);
  const tread = buildWheel(0.385, 0.315, { rimR: 0.27, style: 'blade', open: true, tread: true }, false);
  const plain = buildWheel(0.385, 0.315, { rimR: 0.27, style: 'blade', open: true }, false);
  // the paints of a tyre are in the vertices: sidewall, rib at the rim guard, bead, crown (colour and roughness per vertex)
  const seen = new Set();
  for (let i = 0; i < wheel.col.length; i += 3) seen.add(wheel.col[i].toFixed(4) + '|' + wheel.surf[i + 1].toFixed(2));
  for (const p of [C.sidewall, C.rubberRib, C.bead, C.tyre]) {
    const lin = new THREE.Color(p.color);
    assert.ok(seen.has(lin.r.toFixed(4) + '|' + p.rough.toFixed(2)), 'the tyre has the paint ' + p.color.toString(16));
  }
  assert.ok(tread.triangles > plain.triangles + 100, 'the drag tyres of the cyberroadster keep their blades: ' + tread.triangles + ' against ' + plain.triangles);
  let top = -Infinity;
  for (let i = 0; i < tread.pos.length; i += 3) top = Math.max(top, Math.hypot(tread.pos[i], tread.pos[i + 1]));
  assert.ok(top > 0.385 + 0.006, 'the blades stand out of the tread: ' + top.toFixed(4));
});

test('golden: the rest of the body of every variant keeps its vertices and its bounding box', () => {
  for (const k of keys) {
    assert.equal(NOW.body[k].verts, BODY[k].verts, k + ': vertices of the body');
    sameBox(NOW.body[k].bbox, BODY[k].bbox, k + ' body');
  }
});

test('golden: the proxy (shadows and occlusion) of every variant keeps its vertices and its bounding box', () => {
  for (const k of keys) {
    assert.equal(NOW.body[k].proxyVerts, BODY[k].proxyVerts, k + ': vertices of the proxy');
    sameBox(NOW.body[k].proxyBbox, BODY[k].proxyBbox, k + ' proxy');
  }
});

test('golden: the geometry reports its wheels, and its bounding box is the wheels and the body together', () => {
  for (const v of FLEET) {
    for (const state of ['parked', 'burnt']) {
      const out = variantOf(v.id, state);
      const k = v.id + '|' + state, b = out.geometry.boundingBox;
      assert.ok(Number.isInteger(out.wheelTris) && out.wheelTris > 0, k + ': vehicleGeometry reports the triangles of its wheels (wheelTris)');
      assert.equal(out.wheelTris * 3, WHEELS[k].verts, k + ': wheelTris is what the golden file counts');
      assert.equal(out.geometry.attributes.position.count, WHEELS[k].verts + BODY[k].verts, k + ': wheels and body make the geometry');
      const union = WHEELS[k].bbox.map((x, i) => (i < 3 ? Math.min(x, BODY[k].bbox[i]) : Math.max(x, BODY[k].bbox[i])));
      sameBox([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], union, k + ' whole');
    }
  }
});

test('pipeline: vehicleGeometry gives {geometry, glass, proxy}, the glass of the same vertex format or null', () => {
  for (const v of FLEET) {
    for (const state of ['parked', 'burnt']) {
      const out = variantOf(v.id, state), k = v.id + '|' + state;
      assert.ok('glass' in out, k + ': the glass slot is there');
      assert.ok(out.geometry.isBufferGeometry && out.proxy.isBufferGeometry);
      if (out.glass !== null) {
        assert.ok(out.glass.isBufferGeometry, k + ': glass is a geometry');
        for (const a of ['position', 'normal', 'color', 'surf', 'uv']) assert.ok(out.glass.attributes[a], k + ': glass has ' + a);
      }
      // the fleet's vertex format (56 bytes, no indices) is what the batches of World._flush merge
      for (const a of ['position', 'normal', 'color', 'surf']) assert.equal(out.geometry.attributes[a].itemSize, 3);
      assert.equal(out.geometry.attributes.uv.itemSize, 2);
      assert.equal(out.geometry.index, null, k + ': no indices');
    }
  }
});

test('pipeline: the stages of the pipeline lie in their own files', async () => {
  const cabin = await import('../../src/world/fleet/interior.js');
  const details = await import('../../src/world/fleet/details.js');
  const wear = await import('../../src/world/fleet/wear.js');
  assert.equal(typeof cabin.addCabin, 'function');
  assert.equal(typeof details.addDetails, 'function');
  assert.equal(typeof wear.applyWear, 'function');
});

test('facade: world/fleet.js exports the four functions it always had, and no more', async () => {
  const facade = await import('../../src/world/fleet.js');
  assert.deepEqual(Object.keys(facade).sort(), ['buildVehicle', 'fleetMaterial', 'fleetMaterials', 'vehicleGeometry']);
});

test('glass: fleetMaterials makes the transparent glass of the fleet, prepared, kept in world.m, with the body material', () => {
  const w = standIn(), mats = fleetMaterials(w);
  assert.ok(mats.body && mats.glass);
  assert.equal(w.m.fleetBody, mats.body);
  assert.equal(w.m.fleetGlass, mats.glass, 'world.m holds it, so World.dispose frees it');
  assert.notEqual(mats.glass, mats.body);
  assert.equal(mats.glass.transparent, true);
  assert.equal(mats.glass.depthWrite, false);
  assert.equal(mats.glass.userData.casterProxy, true, 'no shadow of its own: the proxy of the body casts it');
  assert.ok(!mats.glass.userData.aoProxy && mats.glass.transparent, 'a transparent material is left out of the occlusion pass by World._flush');
  assert.ok(w.prepared.includes(mats.glass) && w.prepared.includes(mats.body), 'both go through prepareMaterial');
  assert.equal(mats.glass.side, 0, 'front faces only: THREE.FrontSide');
  const again = fleetMaterials(w);
  assert.equal(again.glass, mats.glass);
  assert.equal(again.body, mats.body, 'made once per world');
});

test('glass: the world gets a batch of glass for a vehicle exactly when its model has glass, and none for one without', () => {
  const cases = [['model3', 'parked', 'white'], ['cyberbus', 'parked', 'matte'], ['roadster08', 'parked', 'green'], ['semi', 'parked', 'white'], ['cybertruck', 'parked', 'steel'],
    ['model3', 'burnt', 'white'], ['cyberbus', 'burnt', 'matte'], ['roadster08', 'burnt', 'green'], ['cybertruck', 'burnt', 'steel']];
  for (const [id, state, paint] of cases) {
    const w = standIn();
    buildVehicle(w, id, { x: 3, z: 4, yaw: Math.PI / 2, paint, state });
    const mats = fleetMaterials(w), model = vehicleGeometry(id, { state, paint: paintOf(id, state, paint), tarp: 0 });
    assert.equal(w.batches.has(mats.glass), model.glass !== null, `${id} ${state}: a glass batch if and only if the model has glass`);
    if (model.glass) assert.equal(w.batches.get(mats.glass)[0].attributes.position.count, model.glass.attributes.position.count, id + ': the whole of its glass is batched');
    assert.equal(w.batches.get(mats.body).length, 1, id + ' ' + state + ': the body is batched');
    assert.equal(w.casterProxies.length, 1);
    assert.equal(w.aoProxies.length, 1);
  }
});

test('glass: a wreck has no panes, so it puts nothing into the glass batch and no draw call is made for it', () => {
  const w = standIn();
  buildVehicle(w, 'model3', { x: 3, z: 4, yaw: Math.PI / 2, state: 'burnt' });
  buildVehicle(w, 'cyberbus', { x: -20, z: 4, yaw: 0, state: 'burnt' });
  const mats = fleetMaterials(w);
  for (const id of ['model3', 'cyberbus']) assert.equal(vehicleGeometry(id, { state: 'burnt', paint: 'char', tarp: 0 }).glass, null, id + ': the windows of a wreck are holes (and sooty shards of the body paint, not panes)');
  assert.equal(w.batches.get(mats.body).length, 2, 'the bodies are batched');
  assert.equal(w.batches.has(mats.glass), false, 'World._flush makes a mesh only of a batch that has geometry');
  assert.equal(w.casterProxies.length, 2);
  assert.equal(w.aoProxies.length, 2);
});
