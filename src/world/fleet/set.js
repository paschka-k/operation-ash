// The set: the model of an id in its own frame (vehicleGeometry, cached) and the vehicle put into a world's
// batches (buildVehicle).
//
// The pipeline of a model, in this order:
//   1. the body builder of its look.body (bodies/): axles, hull, strips, mirrors, the open car's seats
//   2. addCabin   (interior.js)  the cabin of a closed model
//   3. addDetails (details.js)   wipers, gaps, handles, grilles
//   4. applyWear  (wear.js)      lacquer, dirt, dents and soot, by the seed of the place
//      the tarpaulin, over everything
//   5. Car.finish: the wheels, the body and the wheels merged, the glass split off the body, the low proxy hull
// Stages 2 to 4 are stubs for now.

import * as THREE from 'three';
import { vehicleOf, pickPaint } from '../../core/fleet.js';
import { Car } from './car.js';
import { BODIES } from './bodies/index.js';
import { addCabin } from './interior.js';
import { addDetails } from './details.js';
import { applyWear } from './wear.js';
import { fleetMaterials } from './materials.js';

const GEOMETRIES = new Map();

/** Tarpaulins: the fabrics of the block's market stalls. */
const TARPS = [{ color: 0x4a6a8a, rough: 0.96 }, { color: 0x8a5a3a, rough: 0.96 }, { color: 0x5a7a4a, rough: 0.96 }, { color: 0x9a8a6a, rough: 0.96 }];

/**
 * The model in its own frame: {geometry, glass, proxy, triangles, wheelTris, size}. Cached per id, state, paint
 * and tarpaulin (o.tarp: false, or 1..4 for its fabric; a tarpaulin covers the car from the middle back).
 * geometry is the body and the wheels (the wheels last: wheelTris of its triangles), glass the transparent
 * panes in the same vertex format or null, proxy the low hull for the shadow maps and the occlusion pass.
 */
export function vehicleGeometry(id, o = {}) {
  const v = vehicleOf(id);
  if (!v) throw new Error('no such vehicle: ' + id);
  const state = o.state === 'burnt' ? 'burnt' : 'parked';
  const paint = state === 'burnt' ? 'char' : (o.paint ?? v.look.paints[0]);
  const tarp = o.tarp ? (Math.abs(Math.round(Number(o.tarp) || 1) - 1) % TARPS.length) + 1 : 0;
  const key = id + '|' + state + '|' + paint + '|' + tarp;
  let out = GEOMETRIES.get(key);
  if (!out) {
    const c = new Car(v, { state, paint });
    const make = BODIES[v.look.body] || BODIES.model3;
    make(c);
    addCabin(c);
    addDetails(c);
    applyWear(c);
    if (tarp) c.tarp(v.length * 0.05, TARPS[tarp - 1]);
    out = { ...c.finish(), size: v };
    GEOMETRIES.set(key, out);
  }
  return out;
}

/**
 * Put a model into the world's batches at (x, y, z), its nose turned to yaw (0: nose to +x, PI/2: to -z; the
 * turn of World.box ry). state 'parked' or 'burnt'; paint a name of core/fleet PAINTS (default: from seed);
 * tarp 1..4 throws a tarpaulin over its back half. No colliders. Returns {id, length, width, height}.
 */
export function buildVehicle(w, id, o = {}) {
  const v = vehicleOf(id);
  if (!v) throw new Error('no such vehicle: ' + id);
  const state = o.state === 'burnt' ? 'burnt' : 'parked';
  const paint = o.paint ?? pickPaint(id, o.seed ?? (o.x || 0) * 7.13 + (o.z || 0) * 3.71);
  const model = vehicleGeometry(id, { state, paint, tarp: o.tarp });
  const mats = fleetMaterials(w);
  const m = new THREE.Matrix4().makeRotationY(o.yaw || 0).setPosition(o.x || 0, o.y || 0, o.z || 0);
  w._addGeo(mats.body, model.geometry.clone().applyMatrix4(m));
  if (model.glass) w._addGeo(mats.glass, model.glass.clone().applyMatrix4(m));
  const shadow = model.proxy.clone().applyMatrix4(m);
  w.casterProxies.push(shadow);
  if (w.aoProxies) w.aoProxies.push(shadow.clone());
  return { id, length: v.length, width: v.width, height: v.height };
}
