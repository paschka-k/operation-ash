// The set: the model of an id in its own frame (vehicleGeometry, cached) and the vehicle put into a world's
// batches (buildVehicle).
//
// The pipeline of a model, in this order:
//   1. the body builder of its look.body (bodies/): axles, hull, strips, mirrors, the open car's seats
//   2. addCabin   (interior.js)  the cabin of a closed model
//   3. addDetails (details.js)   wipers, gaps, handles, grilles
//   4. applyWear  (wear.js)      what every example of a burnt model shares: the broken windows, the melted lamps
//      (a wreck that has not burnt, state 'wrecked', has its own broken windows and unlit lamps, built into the hull by Car)
//      the tarpaulin, over everything
//   5. Car.finish: the wheels, the body and the wheels merged, the glass split off the body, the low proxy hull
// The far level (vehicleGeometry lod 'far', wave 18): the same pipeline without stages 2 and 3, with a coarse body and drums for wheels (Car far), for a
// cell of the world that the camera is far from (World.updateFleetLod). It has no glass and no proxy of its own.
// The cache holds the model; the wear of a place (lacquer, dirt, scuffs, soot, rust, dents) is put on the clone that
// buildVehicle places, by the seed of the place (wear.js wearInstance), so that no variant of the cache is needed.

import * as THREE from 'three';
import { vehicleOf, pickPaint } from '../../core/fleet.js';
import { Car } from './car.js';
import { BODIES } from './bodies/index.js';
import { addCabin } from './interior.js';
import { addDetails } from './details.js';
import { applyWear, wearInstance } from './wear.js';
import { fleetMaterials } from './materials.js';

const GEOMETRIES = new Map();

/** The two levels of detail of a model: 'near' (all of it) and 'far' (plain, opaque, for a camera that is far from it). */
export const LODS = ['near', 'far'];

/** The states of a model: whole, burnt out (char, no glass, no cabin), or wrecked without having burnt (its own paint, flat tyres, some windows out). */
const stateOf = (s) => (s === 'burnt' || s === 'wrecked' ? s : 'parked');

/** Tarpaulins: the fabrics of the block's market stalls. */
const TARPS = [{ color: 0x4a6a8a, rough: 0.96 }, { color: 0x8a5a3a, rough: 0.96 }, { color: 0x5a7a4a, rough: 0.96 }, { color: 0x9a8a6a, rough: 0.96 }];

/**
 * The model in its own frame: {geometry, glass, proxy, triangles, wheelTris, size}. Cached per id, state ('parked', 'burnt' or
 * 'wrecked'), paint, tarpaulin (o.tarp: false, or 1..4 for its fabric; a tarpaulin covers the car from the middle back) and level of
 * detail (o.lod: 'near', the default, or 'far', cached under the same key plus '|far': at most 30 % of the triangles, no glass, the proxy of the
 * near level); the paint of a burnt one is char whatever o.paint says.
 * geometry is the body and the wheels (the wheels last: wheelTris of its triangles), glass the transparent
 * panes in the same vertex format or null, proxy the low hull for the shadow maps and the occlusion pass.
 */
export function vehicleGeometry(id, o = {}) {
  const v = vehicleOf(id);
  if (!v) throw new Error('no such vehicle: ' + id);
  const state = stateOf(o.state);
  const paint = state === 'burnt' ? 'char' : (o.paint ?? v.look.paints[0]);
  const tarp = o.tarp ? (Math.abs(Math.round(Number(o.tarp) || 1) - 1) % TARPS.length) + 1 : 0;
  const lod = o.lod ?? 'near';
  if (!LODS.includes(lod)) throw new RangeError('vehicleGeometry: lod must be near or far, got ' + String(o.lod));
  const far = lod === 'far';
  const key = id + '|' + state + '|' + paint + '|' + tarp + (far ? '|far' : '');
  let out = GEOMETRIES.get(key);
  if (!out) {
    const c = new Car(v, { state, paint, lod });
    const make = BODIES[v.look.body] || BODIES.model3;
    make(c);
    if (!far) { addCabin(c); addDetails(c); }
    applyWear(c);
    if (tarp) c.tarp(v.length * 0.05, TARPS[tarp - 1]);
    // the arches of the wheels, for the dirt of a place (wearInstance)
    const done = c.finish();
    out = { ...done, size: v, arches: c.axles.filter((a) => !a.open && a.ra > 0).map((a) => ({ x: a.x, y: a.y - done.sag, ra: a.ra })) };
    // the shadow maps and the occlusion pass have one hull for both levels: the near one's (a cell that switches level keeps its shade)
    if (far) out.proxy = vehicleGeometry(id, { state, paint, tarp, lod: 'near' }).proxy;
    GEOMETRIES.set(key, out);
  }
  return out;
}

/**
 * Put a model into the world's batches at (x, y, z), its nose turned to yaw (0: nose to +x, PI/2: to -z; the
 * turn of World.box ry). state 'parked', 'burnt' or 'wrecked'; paint a name of core/fleet PAINTS (default: from seed);
 * tarp 1..4 throws a tarpaulin over its back half. No colliders. Returns {id, length, width, height}.
 * Three things go into the batches of the world: the near body (fleetBody) and its glass (fleetGlass), and the far body (fleetBodyFar). The glass and the
 * far body are put in the cell of the near body (World._addGeo, its third argument), so that the three of a place are always in the same cell and
 * World.updateFleetLod can show the near pair or the far one. The shadow proxy is one for both levels.
 */
export function buildVehicle(w, id, o = {}) {
  const v = vehicleOf(id);
  if (!v) throw new Error('no such vehicle: ' + id);
  const state = stateOf(o.state);
  const seed = o.seed ?? (o.x || 0) * 7.13 + (o.z || 0) * 3.71;
  const paint = o.paint ?? pickPaint(id, seed);
  const model = vehicleGeometry(id, { state, paint, tarp: o.tarp });
  const farModel = vehicleGeometry(id, { state, paint, tarp: o.tarp, lod: 'far' });
  const mats = fleetMaterials(w);
  const m = new THREE.Matrix4().makeRotationY(o.yaw || 0).setPosition(o.x || 0, o.y || 0, o.z || 0);
  // the wear of this place, on a copy of the cached geometry (the wheels, the last wheelTris triangles, are left alone); the panes that
  // are left in a wreck are dented with the body they stand in (the same hollows, by place), so that no pane floats off its frame
  const glass = model.glass ? model.glass.clone() : null;
  const body = wearInstance(model.geometry.clone(), seed, { id, state, paint, wheelTris: model.wheelTris, arches: model.arches, also: glass ? [glass] : [] });
  w._addGeo(mats.body, body.applyMatrix4(m));
  if (glass) w._addGeo(mats.glass, glass.applyMatrix4(m), body);
  // the far level: the same place, the same seed (the same lacquer and dirt), another geometry
  const far = wearInstance(farModel.geometry.clone(), seed, { id, state, paint, wheelTris: farModel.wheelTris, arches: farModel.arches });
  w._addGeo(mats.far, far.applyMatrix4(m), body);
  const shadow = model.proxy.clone().applyMatrix4(m);
  w.casterProxies.push(shadow);
  if (w.aoProxies) w.aoProxies.push(shadow.clone());
  return { id, length: v.length, width: v.width, height: v.height };
}
