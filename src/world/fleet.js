// The parked vehicles of the maps (wave 15, G05-G14), built from code: the set of core/fleet.js (a tractor,
// three roadsters, four saloons and crossovers, a van and its long bus, three angular customs and a pickup).
// This file is the facade; the code lies in src/world/fleet/ (wave 17):
//
//   mesher.js     the Mesher: triangles with per-vertex colour and surface, under a transform
//   math.js       scalars, value noise, curves, placements
//   surfaces.js   the paints: the palette, the paint of a body, the burnt versions
//   car.js        Car: the hull lofted from cross sections, the strips on it, the small parts, finish
//   wheels.js     tyre, rim, brake disc and calliper; the cache of built wheels
//   bodies/       the builder of each model by family (tesla, sport, cyber, heavy)
//   interior.js   addCabin   the cabin of a closed model
//   details.js    addDetails wipers, gaps, handles, grilles
//   wear.js       applyWear  lacquer, dirt, dents and soot
//   materials.js  the body material, its far clone and the glass material of a world
//   lod.js        FleetLod: the near set (body, glass) and the far set (far body) of each 30 m cell, and which one is shown
//   set.js        vehicleGeometry (the pipeline, cached; near and far level) and buildVehicle
//
// A body is lofted: cross sections along the length (bottom, sill, side, shoulder, glass, rail, roof) from a
// handful of key stations, wheel arches cut out of it, the nose and the tail capped. Lamps, seams, handles
// and grilles are strips laid on that surface; wheels are turned (tyre with its sidewall, rim, spokes of the
// model's style, brake disc and calliper). Everything is painted per vertex: colour, metalness, roughness and
// glow (the lamps), so the whole opaque set is ONE material and a map pays one draw call per 30 m chunk for all
// its vehicles; the transparent glass is a second material (a second batch per chunk that has any glass). A cell far
// from the camera draws the far level instead of those two (wave 18): the same bodies, plain and without glass, in a clone of
// the body material (fleetBodyFar) with the same shader, one draw call a chunk (lod.js). The
// geometry goes into the world's batches (World._addGeo) before World._flush; the shadow maps and the ambient
// occlusion pass get a low hull of each vehicle instead of its thousands of triangles (casterProxies,
// aoProxies of World._flush). No colliders here: the place sets them (World.car, a layout piece, a parking
// place of the block).
//
// No badges, emblems, lettering or plates: the models are known by their shape.
//
//   buildVehicle(world, id, {x, y, z, yaw, state: 'parked' | 'burnt' | 'wrecked', paint, tarp, seed})
//   fleetMaterials(world)        -> {body, far, glass}: the materials of the set (far: the clone of body for the far level), kept in world.m (World.dispose frees them)
//   fleetMaterial(gr)            -> the one opaque material of the set
//   vehicleGeometry(id, {state: 'parked' | 'burnt' | 'wrecked', paint, tarp, lod: 'near' | 'far'})
//                                -> {geometry, glass, proxy, size}: the model in its own frame (cached; the far level has no glass and takes the proxy of the near one)
//
// Frame of a model: x along it (the nose at +x), y up from the ground, z across; the middle of its length at 0.

export { vehicleGeometry, buildVehicle } from './fleet/set.js';
export { fleetMaterial, fleetMaterials } from './fleet/materials.js';
