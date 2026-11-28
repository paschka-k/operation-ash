// The golden test of the vehicle geometry (wave 17, task 01). world/fleet.js was one file of 1728 lines and is
// now the modules of src/world/fleet/; the numbers of the 26 variants (13 models x parked/burnt) must not move:
// the vertices of the wheels and of the rest of the body, their bounding boxes, and the shadow/occlusion proxy.
// The numbers are in tests/tools/golden/: wheels.json and body.json, apart, so that the wheels and the body can
// be changed by different hands. They were taken from the one-file world/fleet.js before it was split. Whoever
// changes the wheels or the body on purpose records the new numbers: `npm run fleet -- --golden wheels|body`.
import fs from 'node:fs';
import { test, assert } from '../harness.mjs';
import { FLEET } from '../../src/core/fleet.js';
import { vehicleGeometry, buildVehicle, fleetMaterials } from '../../src/world/fleet.js';
import { goldenNumbers } from '../../tools/fleet-stats.mjs';

const read = (name) => JSON.parse(fs.readFileSync(new URL('./golden/' + name, import.meta.url), 'utf8')).variants;
const WHEELS = read('wheels.json'), BODY = read('body.json');
const EPS = 1e-4 + 1e-9;   // the golden boxes are rounded to 0.1 mm
const NOW = goldenNumbers();

const keys = [];
for (const v of FLEET) for (const state of ['parked', 'burnt']) keys.push(v.id + '|' + state);

function sameBox(got, want, what) {
  assert.equal(got.length, 6, what);
  for (let k = 0; k < 6; k++) assert.ok(Math.abs(got[k] - want[k]) <= EPS, `${what}: bbox[${k}] is ${got[k]}, golden ${want[k]}`);
}

test('golden: the golden files hold the 26 variants, wheels and body apart', () => {
  assert.equal(keys.length, 26);
  assert.deepEqual(Object.keys(WHEELS).sort(), [...keys].sort());
  assert.deepEqual(Object.keys(BODY).sort(), [...keys].sort());
  for (const k of keys) assert.ok(Number.isInteger(WHEELS[k].verts) && Number.isInteger(BODY[k].verts) && Number.isInteger(BODY[k].proxyVerts), k + ': vertex counts');
});

test('golden: the wheels of every variant keep their vertices and their bounding box', () => {
  for (const k of keys) {
    assert.equal(NOW.wheels[k].verts, WHEELS[k].verts, k + ': vertices of the wheels');
    sameBox(NOW.wheels[k].bbox, WHEELS[k].bbox, k + ' wheels');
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
    for (const state of ['parked', 'burnt']) {
      const out = vehicleGeometry(v.id, { state, paint: state === 'burnt' ? 'char' : v.look.paints[0], tarp: 0 });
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
      const out = vehicleGeometry(v.id, { state, paint: state === 'burnt' ? 'char' : v.look.paints[0], tarp: 0 }), k = v.id + '|' + state;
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

/** What buildVehicle touches of a World: the batches, the shadow proxies, the materials; gr records the materials it prepares. */
function standIn() {
  const prepared = [], batches = new Map();
  return {
    prepared, batches, gr: { prepareMaterial: (m) => prepared.push(m) }, m: {}, kindOf: new Map(), casterProxies: [], aoProxies: [],
    _addGeo(mat, geo) { if (!batches.has(mat)) batches.set(mat, []); batches.get(mat).push(geo); },
  };
}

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

test('glass: a vehicle with no glass puts nothing into the glass batch, so no draw call is made for it', () => {
  const w = standIn();
  buildVehicle(w, 'model3', { x: 3, z: 4, yaw: Math.PI / 2, paint: 'white' });
  buildVehicle(w, 'cyberbus', { x: -20, z: 4, yaw: 0 });
  const mats = fleetMaterials(w);
  assert.equal(w.batches.get(mats.body).length, 2, 'the bodies are batched');
  assert.equal(w.batches.has(mats.glass), false, 'World._flush makes a mesh only of a batch that has geometry');
  assert.equal(w.casterProxies.length, 2);
  assert.equal(w.aoProxies.length, 2);
});
