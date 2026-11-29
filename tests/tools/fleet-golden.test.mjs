// The golden test of the vehicle geometry (wave 17, task 01). world/fleet.js was one file of 1728 lines and is
// now the modules of src/world/fleet/; the numbers of the 26 variants (13 models x parked/burnt) must not move:
// the vertices of the wheels and of the rest of the body, their bounding boxes, and the shadow/occlusion proxy.
// Wave 18, task 05 adds the 13 variants of the wreck that has not burnt (wrecked): 39 in all.
// The numbers are in tests/tools/golden/: wheels.json and body.json, apart, so that the wheels and the body can
// be changed by different hands. They were taken from the one-file world/fleet.js before it was split. Whoever
// changes the wheels or the body on purpose records the new numbers: `npm run fleet -- --golden wheels|body`.
import fs from 'node:fs';
import * as THREE from 'three';
import { test, assert } from '../harness.mjs';
import { FLEET, FLEET_BUDGET, footprintOf } from '../../src/core/fleet.js';
import { vehicleGeometry, buildVehicle, fleetMaterials } from '../../src/world/fleet.js';
import { goldenNumbers, standIn, paintOf, variantOf } from '../../tools/fleet-stats.mjs';
import * as SURF from '../../src/world/fleet/surfaces.js';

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

const keys = [], oldKeys = [];
for (const v of FLEET) for (const state of ['parked', 'burnt', 'wrecked']) { keys.push(v.id + '|' + state); if (state !== 'wrecked') oldKeys.push(v.id + '|' + state); }

function sameBox(got, want, what, eps = EPS) {
  assert.equal(got.length, 6, what);
  for (let k = 0; k < 6; k++) assert.ok(Math.abs(got[k] - want[k]) <= eps, `${what}: bbox[${k}] is ${got[k]}, golden ${want[k]}`);
}

test('golden: the golden files hold the 39 variants (13 models x parked, burnt, wrecked), wheels and body apart', () => {
  assert.equal(keys.length, 39);
  assert.equal(oldKeys.length, 26, 'the 26 of before the wrecks, whose numbers have not moved');
  assert.deepEqual(Object.keys(WHEELS).sort(), [...keys].sort());
  assert.deepEqual(Object.keys(BODY).filter((k) => !k.endsWith('|far')).sort(), [...keys].sort());
  for (const k of keys) assert.ok(Number.isInteger(WHEELS[k].verts) && Number.isInteger(BODY[k].verts) && Number.isInteger(BODY[k].proxyVerts), k + ': vertex counts');
});

test('golden: what the files record is held by numbers no file records: the ground plan of the catalogue and the base budget', () => {
  // a golden file is written by the code it checks (npm run fleet -- --golden), so on its own it would bless whatever the
  // code did the day it was rewritten. footprintOf (the catalogue) and FLEET_BUDGET (the numbers of commit 1034fec) are
  // typed in by hand: the recorded boxes stay inside the plan, the recorded counts under the budget.
  for (const v of FLEET) {
    const f = footprintOf(v.id);
    for (const state of ['parked', 'burnt', 'wrecked']) {
      const k = v.id + '|' + state, slack = state === 'parked' ? 0.01 : 0.02, B = FLEET_BUDGET.model[v.id];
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

test('wheels: the wheels of every whole model have at least 35 % fewer triangles than before wave 17, a wreck at least 30 %, and a wreck that has not burnt no more than the whole car', () => {
  assert.deepEqual(Object.keys(WHEEL_BASE).sort(), [...oldKeys].sort());
  for (const v of FLEET) {
    // flat tyres of their own rubber, no steel ring and no drag blades: as many triangles as the whole car's wheels, or fewer
    assert.ok(NOW.wheels[v.id + '|wrecked'].verts <= NOW.wheels[v.id + '|parked'].verts, `${v.id}: the wheels of the wreck`);
    assert.ok(1 - NOW.wheels[v.id + '|wrecked'].verts / WHEEL_BASE[v.id + '|parked'] >= WHEEL_SAVING, `${v.id}: and they are 35 % fewer than the whole car's were before wave 17`);
  }
  for (const k of oldKeys) {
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

// ------------------------------------------------------------------------------------------------ the brakes (wave 18)
/** The paint of a vertex of a Mesher, as colour and surface: does the triangle at index t wear `paint`? */
const wearsPaint = (m, t, paint) => {
  const c = new THREE.Color(paint.color), i = t * 9;
  return Math.abs(m.col[i] - c.r) < 1e-5 && Math.abs(m.col[i + 1] - c.g) < 1e-5 && Math.abs(m.col[i + 2] - c.b) < 1e-5 && Math.abs(m.surf[i] - paint.metal) < 1e-5 && Math.abs(m.surf[i + 1] - paint.rough) < 1e-5;
};
/** The first face that looks at a ray going along -z from the outside of a wheel at (x, y), as the index of its triangle, or -1. */
function firstFace(m, x, y) {
  const P = m.pos;
  let best = -1, bestT = Infinity;
  for (let t = 0; t < P.length / 9; t++) {
    const i = t * 9, e1 = [P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]], e2 = [P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2]];
    const nz = e1[0] * e2[1] - e1[1] * e2[0];                                          // the z of the normal; the ray goes along -z, so a face looks at it when nz > 0
    if (nz <= 1e-12) continue;
    const a = (x - P[i]) * e2[1] - (y - P[i + 1]) * e2[0], b = (y - P[i + 1]) * e1[0] - (x - P[i]) * e1[1], u = a / nz, v = b / nz;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const z = P[i + 2] + u * e1[2] + v * e2[2];
    if (-z < bestT) { bestT = -z; best = t; }
  }
  return best;
}

test('brakes: every style of wheel has a disc and a calliper, and they can be seen from the side: the covered styles (aero, turbine, hex) have slots in the cover, the disc lies behind the rim', async () => {
  const { buildWheel } = await import('../../src/world/fleet/wheels.js');
  const { C } = await import('../../src/world/fleet/surfaces.js');
  const bad = [];
  for (const style of ['spoke5', 'spoke6', 'spoke10', 'blade', 'truck', 'aero', 'turbine', 'hex']) {
    const m = buildWheel(0.34, 0.235, { rimR: 0.229, style, caliper: 'red' }, false), n = m.pos.length / 9;
    let disc = 0, cal = 0;
    for (let t = 0; t < n; t++) { if (wearsPaint(m, t, C.disc)) disc++; if (wearsPaint(m, t, C.caliperRed)) cal++; }
    if (!(disc > 0 && cal > 0)) { bad.push(`${style}: ${disc} triangles of disc, ${cal} of calliper`); continue; }
    // rays along the axle at 3 radii between the hub and the rim, 24 angles: how many of them see the disc or the calliper first
    let seen = 0, tried = 0;
    for (const r of [0.07, 0.12, 0.17]) for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2, t = firstFace(m, r * Math.cos(a), r * Math.sin(a));
      tried++;
      if (t >= 0 && (wearsPaint(m, t, C.disc) || wearsPaint(m, t, C.caliperRed))) seen++;
    }
    if (seen / tried < 0.06) bad.push(`${style}: the disc and the calliper are seen by ${seen} of ${tried} rays`);
  }
  assert.deepEqual(bad, []);
});

test('brakes: every one of the 13 whole models has them on its wheels: a disc and a calliper in the tail of its geometry', () => {
  const { C } = SURF, lin = (c) => new THREE.Color(c.color);
  for (const v of FLEET) {
    const g = variantOf(v.id), K = g.geometry.attributes.color.array, S = g.geometry.attributes.surf.array, total = g.geometry.attributes.position.count;
    let disc = 0, cal = 0;
    const same = (i, p) => { const c = lin(p); return Math.abs(K[i * 3] - c.r) < 1e-5 && Math.abs(K[i * 3 + 1] - c.g) < 1e-5 && Math.abs(K[i * 3 + 2] - c.b) < 1e-5 && Math.abs(S[i * 3] - p.metal) < 1e-5; };
    for (let i = total - g.wheelTris * 3; i < total; i++) { if (same(i, C.disc)) disc++; if (same(i, C.caliperRed) || same(i, C.caliperGrey)) cal++; }
    assert.ok(disc > 0 && cal > 0, `${v.id}: ${disc} vertices of disc, ${cal} of calliper in its wheels`);
  }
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
    for (const state of ['parked', 'burnt', 'wrecked']) {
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
    for (const state of ['parked', 'burnt', 'wrecked']) {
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

// ------------------------------------------------------------------------------------------------ the far level (wave 18, task 06)
// vehicleGeometry(id, {lod: 'far'}): the model for a camera that is far from it. Stations about 0.6 m apart, no arches, no mirrors, no cabin,
// no small parts, the wheels as drums, the glass an opaque dark paint of the body itself (no pane, so no transparent batch in a far cell).
const FAR_SHARE = 0.3;
const FAR_KEYS = keys.map((k) => k + '|far');
const trisOfGeo = (g) => (g ? g.attributes.position.count / 3 : 0);
const nearTris = (out) => trisOfGeo(out.geometry) + trisOfGeo(out.glass);

test('far: the golden file holds the numbers of the 39 far variants, each a body and its wheels with a box apiece', () => {
  assert.deepEqual(Object.keys(BODY).filter((k) => k.endsWith('|far')).sort(), [...FAR_KEYS].sort());
  for (const k of FAR_KEYS) {
    const g = BODY[k];
    assert.ok(Number.isInteger(g.verts) && g.verts > 0 && Number.isInteger(g.wheelVerts) && g.wheelVerts > 0, k + ': vertex counts');
    assert.equal(g.bbox.length, 6, k + ': the box of the body');
    assert.equal(g.wheelBbox.length, 6, k + ': the box of the wheels');
  }
});

test('far: every model, whole, burnt and wrecked, has a far level of at most 30 % of the triangles of its near level, and fewer wheels', () => {
  const rows = [];
  for (const v of FLEET) {
    for (const state of ['parked', 'burnt', 'wrecked']) {
      const near = variantOf(v.id, state), far = variantOf(v.id, state, 'far'), n = nearTris(near), f = nearTris(far);
      rows.push(`${v.id}|${state} ${f}/${n} = ${(f / n * 100).toFixed(1)} %`);
      assert.ok(f <= n * FAR_SHARE, `${v.id} ${state}: ${f} triangles of the far level against ${n} of the near one (${(f / n * 100).toFixed(1)} %, at most ${FAR_SHARE * 100} %)`);
      assert.ok(far.wheelTris > 0 && far.wheelTris < near.wheelTris, `${v.id} ${state}: drums for wheels, ${far.wheelTris} against ${near.wheelTris}`);
    }
  }
  assert.equal(rows.length, 39);
});

test('far: the far level has no pane, no mirror and the vertex format of the fleet, and the shadows come from the proxy of the near level', () => {
  for (const v of FLEET) {
    for (const state of ['parked', 'burnt', 'wrecked']) {
      const near = variantOf(v.id, state), far = variantOf(v.id, state, 'far'), k = v.id + '|' + state;
      assert.equal(far.glass, null, k + ': no transparent glass: the panes are paint of the body');
      assert.equal(far.mirrorTris, 0, k + ': no mirrors');
      assert.equal(far.cabinTris, 0, k + ': no cabin');
      assert.equal(far.proxy, near.proxy, k + ': one proxy for the shadow maps and the occlusion pass, the one of the near level');
      assert.ok(far.geometry.isBufferGeometry && far.geometry.index === null, k + ': not indexed');
      for (const a of ['position', 'normal', 'color', 'surf']) assert.equal(far.geometry.attributes[a].itemSize, 3, k + ' ' + a);
      assert.equal(far.geometry.attributes.uv.itemSize, 2, k + ' uv');
      assert.equal(far.geometry.attributes.position.count % 3, 0, k);
      assert.deepEqual(far.size, near.size, k + ': the same model');
      assert.deepEqual(far.arches, near.arches, k + ': the dirt of a place sits round the same arches');
    }
  }
});

test('far: the two levels are cached apart: a request without lod is the near level, the same request gives the same geometry, a tarpaulin is another variant of the far level', () => {
  for (const id of ['model3', 'semi', 'cyberroadster']) {
    const o = { state: 'parked', paint: paintOf(id), tarp: 0 };
    const near = vehicleGeometry(id, o), far = vehicleGeometry(id, { ...o, lod: 'far' });
    assert.notEqual(near, far, id);
    assert.equal(vehicleGeometry(id, { ...o, lod: 'near' }), near, id + ': lod near is the default');
    assert.equal(vehicleGeometry(id, o), near, id);
    assert.equal(vehicleGeometry(id, { ...o, lod: 'far' }), far, id + ': cached');
    assert.notEqual(vehicleGeometry(id, { ...o, tarp: 1, lod: 'far' }), far, id + ': a tarpaulin is another variant, in the far level too');
    assert.ok(nearTris(far) < nearTris(near) * FAR_SHARE, id);
  }
  assert.throws(() => vehicleGeometry('model3', { lod: 'middle' }), /lod/);
});

test('far: the far level keeps the outline: its length and its top within 6 cm of the near one, its wheels where the near ones are, and it stands inside the ground plan', () => {
  const bad = [];
  for (const v of FLEET) {
    const f = footprintOf(v.id);
    for (const state of ['parked', 'burnt', 'wrecked']) {
      const k = v.id + '|' + state, n = BODY[k], g = BODY[k + '|far'], nw = WHEELS[k];
      // the near box includes the mirrors (sideways) and the strips; lengthwise and in height the hull is what is there
      if (Math.abs(g.bbox[0] - n.bbox[0]) > 0.06 || Math.abs(g.bbox[3] - n.bbox[3]) > 0.06) bad.push(`${k}: length ${g.bbox[0]}..${g.bbox[3]} against ${n.bbox[0]}..${n.bbox[3]}`);
      if (Math.abs(g.bbox[4] - n.bbox[4]) > 0.06) bad.push(`${k}: top ${g.bbox[4]} against ${n.bbox[4]}`);
      if (g.bbox[1] < n.bbox[1] - 0.06) bad.push(`${k}: bottom ${g.bbox[1]} against ${n.bbox[1]}`);
      // the wheels: the same length of the whole set of wheels, within 3 cm (a drum is the wheel less its arch and its tread)
      if (Math.abs(g.wheelBbox[0] - nw.bbox[0]) > 0.03 || Math.abs(g.wheelBbox[3] - nw.bbox[3]) > 0.03) bad.push(`${k}: wheels from ${g.wheelBbox[0]} to ${g.wheelBbox[3]} against ${nw.bbox[0]} .. ${nw.bbox[3]}`);
      // the ground plan of the catalogue holds for the far body, mirrors being none (two centimetres for the lean of a wreck)
      const slack = state === 'parked' ? 0.01 : 0.02;
      if (g.bbox[2] < -f.width / 2 - slack || g.bbox[5] > f.width / 2 + slack) bad.push(`${k}: far body z ${g.bbox[2]}..${g.bbox[5]} against ${f.width}`);
      if (g.bbox[0] < -f.length / 2 - slack || g.bbox[3] > f.length / 2 + slack) bad.push(`${k}: far body x ${g.bbox[0]}..${g.bbox[3]} against ${f.length}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('far: the numbers of the 39 far variants are the golden ones (the vertices of the body and of the wheels, their boxes)', () => {
  for (const k of FAR_KEYS) {
    assert.equal(NOW.body[k].verts, BODY[k].verts, k + ': vertices of the body');
    assert.equal(NOW.body[k].wheelVerts, BODY[k].wheelVerts, k + ': vertices of the wheels');
    sameBox(NOW.body[k].bbox, BODY[k].bbox, k + ' body');
    sameBox(NOW.body[k].wheelBbox, BODY[k].wheelBbox, k + ' wheels');
  }
});

test('far: the panes are opaque dark paint of the body (named in surfaces.js FAR_PANE): no vertex wears the tint of a pane, and every whole model has dark window cells', () => {
  const tint = (p) => { const c = new THREE.Color(p.color); return [c.r, c.g, c.b]; };
  const FAR = SURF.FAR_PANE;
  assert.ok(FAR && FAR.glass && FAR.clear, 'the paints of the far panes are named in surfaces.js');
  for (const p of [FAR.glass, FAR.clear]) assert.ok(!(p.glow > 0) && p.metal >= 0.4, 'a pane does not glow and is glossy');
  const same = (K, i, c) => Math.abs(K[i * 3] - c[0]) < 1e-5 && Math.abs(K[i * 3 + 1] - c[1]) < 1e-5 && Math.abs(K[i * 3 + 2] - c[2]) < 1e-5;
  for (const v of FLEET) {
    const far = variantOf(v.id, 'parked', 'far'), K = far.geometry.attributes.color.array;
    let panes = 0;
    for (let i = 0; i < K.length / 3; i++) for (const p of [FAR.glass, FAR.clear]) if (same(K, i, tint(p))) panes++;
    // the four faces of an open car's windscreen are all it has; every closed one has side windows, a windscreen and a rear window
    assert.ok(panes >= 12, `${v.id}: the windows are dark opaque triangles of the body (${panes / 3} of them)`);
    // and the tint of the near level's panes (the transparent ones) is nowhere in it
    for (const p of [SURF.C.glass, SURF.C.clear]) {
      const c = tint(p);
      let seen = 0;
      for (let i = 0; i < K.length / 3; i++) if (same(K, i, c)) seen++;
      assert.equal(seen, 0, `${v.id}: no vertex of the far level wears the paint of a transparent pane (${p.color.toString(16)})`);
    }
  }
});

test('far: buildVehicle puts the far level into the batch of fleetBodyFar next to the body, the glass only with the near level, and the cell of the three is the same', () => {
  for (const [id, state, paint] of [['model3', 'parked', 'white'], ['cyberbus', 'parked', 'matte'], ['roadster08', 'parked', 'green'], ['model3', 'burnt', 'white'], ['semi', 'wrecked', 'white']]) {
    const w = standIn();
    buildVehicle(w, id, { x: 29.9, z: 4, yaw: Math.PI / 2, paint, state });      // x 29.9: the middle of the car is on one side of the 30 m line and its end on the other
    const mats = fleetMaterials(w);
    assert.ok(mats.far && w.m.fleetBodyFar === mats.far, 'world.m holds the far material, so World.dispose frees it');
    assert.ok(mats.far !== mats.body && mats.far !== mats.glass);
    assert.ok(w.prepared.includes(mats.far), 'it goes through prepareMaterial');
    assert.equal(w.batches.get(mats.far).length, 1, id + ': one far body');
    const far = vehicleGeometry(id, { state, paint: paintOf(id, state, paint), tarp: 0, lod: 'far' });
    assert.equal(w.batches.get(mats.far)[0].attributes.position.count, far.geometry.attributes.position.count, id + ': the whole far geometry is batched');
    // the three geometries of a place are put in the same cell: the near body is what says which
    const like = w.batches.get(mats.body)[0];
    assert.equal(w.batches.get(mats.far)[0].userData.like, like, id + ': the far body is in the cell of the near body');
    if (w.batches.has(mats.glass)) assert.equal(w.batches.get(mats.glass)[0].userData.like, like, id + ': and so is the glass');
    assert.equal(w.casterProxies.length, 1, 'one proxy for the shadows');
    assert.equal(w.aoProxies.length, 1);
  }
});

test('far: the far material is a second material of the same program as the body: opaque, no shadow of its own, the uniforms and the texture of the body shared', () => {
  const w = standIn(), mats = fleetMaterials(w);
  assert.equal(mats.far.transparent, false);
  assert.equal(mats.far.userData.casterProxy, true, 'the proxy of the body casts the shadow');
  assert.equal(mats.far.userData.aoProxy, true, 'and stands in for it in the occlusion pass');
  assert.equal(mats.far.customProgramCacheKey(), mats.body.customProgramCacheKey(), 'the same program: no second compile');
  assert.equal(mats.far.userData.gloss, mats.body.userData.gloss, 'the gloss uniforms are the body\'s own: one place to tune');
  assert.equal(mats.far.map, mats.body.map, 'the grime texture is shared (freed once)');
  assert.equal(w.kindOf.get(mats.far), 'metal', 'a hit on it sounds like metal');
  assert.equal(mats.far.vertexColors, true);
  assert.equal(mats.far.metalness, mats.body.metalness);
  assert.equal(mats.far.roughness, mats.body.roughness);
});
