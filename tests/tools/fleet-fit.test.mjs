// The collider of a parked vehicle is its model's footprint (wave 17, task 04): the body is not allowed to stand out of it
// by more than 5 cm, and the collider is not allowed to stand off the body by more than that. Before, a car piece was a
// 4.3 x 1.8 box whatever model it was drawn as, and Model 3, Model Y, Cyber3 and the cyberroadster stood out of it by
// 0.21 to 0.26 m: bullets and the player went through the bumper. The body here is the catalogue's footprint (footprintOf).
// Needs three.js (the block is built), so it lives here and not in tests/core.
//
// The block is built whole in Node, with stand-ins for what a browser brings (the canvas of the wall decals, the
// texture sets, the renderer's swap of the occlusion pass, the props that stand crates and barrels): its colliders are
// then the game's own, and so is the count of world.rng calls, which must stay what it was (30057).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { test, assert } from '../harness.mjs';
import { footprintOf } from '../../src/core/fleet.js';
import { MAP_IDS } from '../../src/core/maps.js';
import { generateLayout, layoutColliders } from '../../src/core/mapgen.js';
import { makeBox, raycast, stepBody, overlapsAny } from '../../src/core/collision.js';
import { PLAYER } from '../../src/core/rules.js';
import { World, PARKING } from '../../src/world/level.js';
import { Props } from '../../src/world/props.js';

const TOL = 0.05;
const QUARTER = Math.PI / 2;
/** World.rng calls of World.build() and World._places(): the looks of the block depend on every one of them. */
const BLOCK_RNG_CALLS = 30057;
const FIXTURE = fileURLToPath(new URL('../core/fixtures/street-colliders.json', import.meta.url));

/** The ground plan of a model standing at (x, z) with its nose turned by yaw (a multiple of PI/2). */
function bodyAt(id, x, z, yaw) {
  // an independent oracle for the quarters the cars stand at: |sin yaw| < 0.5 and the nearest quarter (noseAlongX) agree there
  const f = footprintOf(id), alongX = Math.abs(Math.sin(yaw)) < 0.5;
  const hx = (alongX ? f.length : f.width) / 2, hz = (alongX ? f.width : f.length) / 2;
  return { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz };
}
/** The plan of a list of boxes together. */
function planOf(boxes) {
  return {
    x0: Math.min(...boxes.map((c) => c.minX)), x1: Math.max(...boxes.map((c) => c.maxX)),
    z0: Math.min(...boxes.map((c) => c.minZ)), z1: Math.max(...boxes.map((c) => c.maxZ)),
  };
}
/** What the body and the collider disagree by on each side, metres: positive = the body stands out of the collider. */
function outBy(body, col) { return [col.x0 - body.x0, body.x1 - col.x1, col.z0 - body.z0, body.z1 - col.z1]; }
/** Fails when the body stands out of the collider, or the collider off the body, by more than TOL on any side. */
function assertFits(what, body, col) {
  const d = outBy(body, col), worst = Math.max(...d), slack = -Math.min(...d);
  assert.ok(worst <= TOL + 1e-9, `${what}: the body stands out of the collider by ${worst.toFixed(3)} m`);
  assert.ok(slack <= TOL + 1e-9, `${what}: the collider stands off the body by ${slack.toFixed(3)} m`);
}

// ---- a bumper is hit by a shot and walked against

/** The four ways to come at a body: [axis, side of the body the shooter or walker stands on]. */
const APPROACHES = [['x', -1], ['x', 1], ['z', -1], ['z', 1]];
/** The coordinate of the body's end on an axis, on the side `sign` (-1: the low end). */
const endOf = (body, axis, sign) => (axis === 'x' ? (sign < 0 ? body.x0 : body.x1) : (sign < 0 ? body.z0 : body.z1));
/** Origin and direction on the way to the body's end, `out` metres from it, `across` off its centre line. */
function approach(body, axis, sign, out, across = 0) {
  const cx = (body.x0 + body.x1) / 2, cz = (body.z0 + body.z1) / 2, e = endOf(body, axis, sign);
  return axis === 'x'
    ? { x: e + sign * out, z: cz + across, dx: -sign, dz: 0 }
    : { x: cx + across, z: e + sign * out, dx: 0, dz: -sign };
}
const along = (axis, p) => (axis === 'x' ? p.x : p.z);

/**
 * Shoots from 10 cm off every end of a body at 0.5 m height towards its middle, and walks a player into every end.
 * Both must meet one of `own` (the boxes of this vehicle) within TOL of the body's end. An end that something else
 * stands in front of (another piece, a wall) is left out. Returns how many of the four ends the walk was tried at.
 */
function bumpInto(what, cols, own, body) {
  const r = PLAYER.radius, runUp = 0.6;
  let tried = 0;
  for (const [axis, sign] of APPROACHES) {
    const end = endOf(body, axis, sign);
    const o = approach(body, axis, sign, 0.1);
    if (cols.some((c) => c.solid && c.maxY > 0.5 && c.minY < 0.5 && o.x > c.minX && o.x < c.maxX && o.z > c.minZ && o.z < c.maxZ)) continue;
    const hit = raycast(cols, o.x, 0.5, o.z, o.dx, 0, o.dz, 1, { noGround: true, bullets: true });
    if (hit && !own.includes(hit.box) && hit.t < 0.1) continue;
    assert.ok(hit && own.includes(hit.box), `${what}: a shot at the ${axis}${sign < 0 ? '-' : '+'} end does not hit the vehicle`);
    const at = along(axis, hit);
    assert.ok(Math.abs(at - end) <= TOL + 1e-9, `${what}: the shot hits ${(at - end).toFixed(3)} m from the end of the body`);

    // the player comes along the middle of that end; nothing but this vehicle may stand in his way (he steps over 0.46 m)
    const s = approach(body, axis, sign, r + runUp);
    const lo = Math.min(along(axis, s) - r, end), hi = Math.max(along(axis, s) + r, end);
    const lane = axis === 'x' ? { x0: lo, x1: hi, z0: s.z - r, z1: s.z + r } : { x0: s.x - r, x1: s.x + r, z0: lo, z1: hi };
    const blocked = cols.some((c) => c.solid && !own.includes(c) && c.maxY > 0.46 && c.minY < PLAYER.height
      && c.maxX > lane.x0 && c.minX < lane.x1 && c.maxZ > lane.z0 && c.minZ < lane.z1);
    if (blocked) continue;
    const p = { x: s.x, y: 0, z: s.z, vx: 0, vy: 0, vz: 0, radius: r, height: PLAYER.height, onGround: true };
    for (let i = 0; i < 120; i++) {
      p.vx = s.dx * PLAYER.walk; p.vz = s.dz * PLAYER.walk;
      stepBody(p, 1 / 60, cols, { gravity: PLAYER.gravity, stepHeight: 0.46 });
    }
    // the face of the player that meets the vehicle, against the end of the body
    const face = along(axis, p) - sign * r, gap = sign * (face - end);
    assert.ok(Math.abs(gap) <= TOL + 1e-9, `${what}: the player stops ${gap.toFixed(3)} m from the end of the body (+: short of it, -: inside it)`);
    assert.ok(p.y < 0.01, `${what}: the player stayed on the ground`);
    tried++;
  }
  return tried;
}

// ---- the nine generated maps

test('fit: every car and bus piece of the nine maps has a collider as big as its model', () => {
  let n = 0;
  for (const id of MAP_IDS.filter((m) => m !== 'block')) {
    const L = generateLayout(id), cols = layoutColliders(L);
    L.pieces.forEach((p, i) => {
      if (p.type !== 'car' && p.type !== 'bus') return;
      assert.ok(p.model, `${id}: ${p.type} ${i} has no model`);
      const mine = cols.filter((c) => c.part === 'piece' && c.ref === i);
      assert.equal(mine.length, 1, `${id}: ${p.type} ${i} is one box`);
      assertFits(`${id} ${p.type} ${i} (${p.model})`, bodyAt(p.model, p.x, p.z, p.yaw), planOf(mine));
      n++;
    });
  }
  assert.equal(n, 33, 'the vehicles of the nine maps');
});

test('fit: on the nine maps a shot at a bumper hits the vehicle and a player walking at it stops at its body', () => {
  let ends = 0, vehicles = 0;
  for (const id of MAP_IDS.filter((m) => m !== 'block')) {
    const L = generateLayout(id), cols = layoutColliders(L);
    L.pieces.forEach((p, i) => {
      if (p.type !== 'car' && p.type !== 'bus') return;
      const own = cols.filter((c) => c.part === 'piece' && c.ref === i);
      const tried = bumpInto(`${id} ${p.type} ${i} (${p.model})`, cols, own, bodyAt(p.model, p.x, p.z, p.yaw));
      ends += tried; vehicles++;
    });
  }
  assert.equal(vehicles, 33);
  assert.ok(ends >= 60, 'the ends the walk could be tried at: ' + ends + ' of ' + vehicles * 4);
});

// ---- the block, built whole

/** The bus of the block: a box from 0.4 to 2.7 m round (2.5, -38.5). */
const BUS = (c) => Math.abs(c.minY - 0.4) < 1e-9 && Math.abs(c.maxY - 2.7) < 1e-9 && Math.abs((c.minX + c.maxX) / 2 - 2.5) < 1e-9 && Math.abs((c.minZ + c.maxZ) / 2 + 38.5) < 1e-9;

/** The standing-in game of a block built in Node: no canvas, no textures, no renderer, props that only stand boxes. */
function buildBlock() {
  const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
  const empty = new Proxy({}, { get: () => null });
  const game = {
    gr: { scene: new THREE.Scene(), swapForAO() {} }, textures: new Proxy({}, { get: () => empty }), fx: { fire() {} },
    props: {
      crates: [], barrels: [],
      canPlace(x, z, r) { return Props.prototype.canPlace.call(this, x, z, r); },    // the game's own rule
      get world() { return game.world; },
      addCrate(x, z, size) { const b = makeBox(x, size / 2, z, size, size, size, { kind: 'wood', owner: this }); game.world.addCollider(b); this.crates.push(b); },
      addBarrel(x, z) { const b = makeBox(x, 0.45, z, 0.6, 0.9, 0.6, { kind: 'metal', owner: this }); game.world.addCollider(b); this.barrels.push(b); },
      spawnPickup() {},
    },
  };
  const spots = [], parkingBoxes = [];
  const keep = { car: World.prototype.car, coveredCar: World.prototype.coveredCar, _parking: World.prototype._parking };
  for (const name of ['car', 'coveredCar']) {
    World.prototype[name] = function (cx, cz, yaw, mat, look) {
      const n = this.colliders.length, c = keep[name].call(this, cx, cz, yaw, mat, look);
      spots.push({ id: look.id, x: cx, z: cz, yaw, boxes: this.colliders.slice(n) });
      return c;
    };
  }
  World.prototype._parking = function () { const n = this.colliders.length; keep._parking.call(this); parkingBoxes.push(...this.colliders.slice(n)); };
  const doc = globalThis.document, warn = console.warn;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => noop }) };
  console.warn = () => {};
  try {
    const world = new World(game);
    game.world = world;
    let calls = 0;
    const rng = world.rng;
    world.rng = () => { calls++; return rng(); };
    world.build();
    return { world, game, calls, spots, parkingBoxes };
  } finally {
    Object.assign(World.prototype, keep);
    if (doc === undefined) delete globalThis.document; else globalThis.document = doc;
    console.warn = warn;
  }
}
let built = null;
const block = () => built || (built = buildBlock());

test('fit: the block spends the same 30057 calls of world.rng as before the colliders took their models\' size', () => {
  const { calls } = block();
  assert.equal(calls, BLOCK_RNG_CALLS);
});

test('fit: the eight street cars of the block have the collider of their model, 0.9 m high', () => {
  const { spots } = block();
  assert.equal(spots.length, 8);
  for (const s of spots) {
    assert.equal(s.boxes.length, 1, `${s.id} at ${s.x}, ${s.z}`);
    assertFits(`${s.id} at ${s.x}, ${s.z}`, bodyAt(s.id, s.x, s.z, s.yaw), planOf(s.boxes));
    assert.equal(s.boxes[0].minY, 0);
    assert.equal(s.boxes[0].maxY, 0.9, 'a car is still 0.9 m high');
  }
});

test('fit: the block\'s bus has the collider of the long van it is drawn as, 0.4 to 2.7 m high', () => {
  const { world } = block();
  const boxes = world.colliders.filter((c) => BUS(c));
  assert.equal(boxes.length, 1);
  assertFits('bus', bodyAt('cyberbus', 2.5, -38.5, -QUARTER), planOf(boxes));
});

test('fit: the six parking places of the block have the collider of their model', () => {
  const { parkingBoxes } = block();
  assert.equal(PARKING.length, 6);
  assert.equal(parkingBoxes.length, 9, 'all six places stand (the tractor, the badger and the pickup have two boxes)');
  for (const p of PARKING) {
    const body = bodyAt(p.id, p.x, p.z, p.yaw);
    const mine = parkingBoxes.filter((c) => c.minX >= body.x0 - 0.5 && c.maxX <= body.x1 + 0.5 && c.minZ >= body.z0 - 0.5 && c.maxZ <= body.z1 + 0.5);
    assert.ok(mine.length >= 1, p.id + ' has a collider');
    assertFits(p.id + ' at ' + p.x + ', ' + p.z, body, planOf(mine));
  }
});

test('fit: on the block a shot at a bumper hits the vehicle and a player walking at it stops at its body', () => {
  const { world, spots, parkingBoxes } = block();
  const cols = world.colliders;
  const bus = cols.filter(BUS);
  const list = [
    ...spots.map((s) => ({ what: s.id + ' at ' + s.x + ', ' + s.z, own: s.boxes, body: bodyAt(s.id, s.x, s.z, s.yaw) })),
    { what: 'bus', own: bus, body: bodyAt('cyberbus', 2.5, -38.5, -QUARTER) },
    ...PARKING.map((p) => {
      const body = bodyAt(p.id, p.x, p.z, p.yaw);
      return { what: p.id, own: parkingBoxes.filter((c) => c.minX >= body.x0 - 0.5 && c.maxX <= body.x1 + 0.5 && c.minZ >= body.z0 - 0.5 && c.maxZ <= body.z1 + 0.5), body };
    }),
  ];
  assert.equal(list.length, 15, 'the 15 vehicles of the block');
  let ends = 0;
  for (const v of list) ends += bumpInto(v.what, cols, v.own, v.body);
  assert.ok(ends >= 40, 'the ends the walk could be tried at: ' + ends + ' of ' + list.length * 4);
});

/** The static solid colliders of the block taller than 0.42 m (what the riders' loops must keep clear of), to the millimetre. */
function streetSnapshot(world) {
  const mm = (n) => Math.round(n * 1000) / 1000;
  return world.colliders.filter((c) => c.solid !== false && !c.owner && c.maxY > 0.42 + 1e-9)
    .map((c) => [c.minX, c.minY, c.minZ, c.maxX, c.maxY, c.maxZ].map(mm));
}

test('fit: tests/core/fixtures/street-colliders.json is the block\'s own colliders (RECORD_STREET=1 writes it again)', () => {
  const now = streetSnapshot(block().world);
  if (process.env.RECORD_STREET) {
    const note = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).note;
    fs.writeFileSync(FIXTURE, '{\n  "note": ' + JSON.stringify(note) + ',\n  "colliders": [\n' + now.map((c) => '    ' + JSON.stringify(c)).join(',\n') + '\n  ]\n}\n');
    return;
  }
  const key = (c) => c.join(',');
  const file = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).colliders;
  const had = new Set(file.map(key)), has = new Set(now.map(key));
  const missing = now.filter((c) => !had.has(key(c))), stale = file.filter((c) => !has.has(key(c)));
  assert.deepEqual({ missing: missing.slice(0, 3), stale: stale.slice(0, 3), n: [file.length, now.length] }, { missing: [], stale: [], n: [now.length, now.length] },
    'the snapshot of the block\'s colliders is out of date: RECORD_STREET=1 npm run test:tools writes it again');
});

test('fit: World.car and coveredCar at a yaw between two quarters draw the model and box it the way the nearest quarter says', () => {
  // The cars of the block stand at quarters only, but the layouts' pieces are turned to the nearest quarter and colliderOf
  // is too: one rule for the box and the drawn model (|sin yaw| < 0.5 used to draw model3 across at 0.6 rad, 34 degrees)
  const { world } = block();
  const fires = world.fireSpots.length, items = world.items && world.items.length, added = [];
  const addGeo = world._addGeo;
  try {
    for (const [yaw, along] of [[0.6, true], [-0.6, true], [Math.PI - 0.6, true], [0.9, false], [-0.9, false]]) {
      for (const make of ['car', 'coveredCar']) {
        const drawn = [];
        world._addGeo = function (mat, geo) { drawn.push(geo); return addGeo.call(this, mat, geo); };
        const box = world[make](60, 60, yaw, world.m.metalGray, { id: 'model3', state: 'parked', paint: 'white' });
        added.push(box);
        assert.equal(box.maxX - box.minX > box.maxZ - box.minZ, along, `${make} ${yaw}: the box lies ${along ? 'along x' : 'along z'}`);
        const bb = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
        for (const g of drawn) { g.computeBoundingBox(); bb.x0 = Math.min(bb.x0, g.boundingBox.min.x); bb.x1 = Math.max(bb.x1, g.boundingBox.max.x); bb.z0 = Math.min(bb.z0, g.boundingBox.min.z); bb.z1 = Math.max(bb.z1, g.boundingBox.max.z); }
        assert.ok(drawn.length > 0, 'the model is drawn');
        assert.equal(bb.x1 - bb.x0 > bb.z1 - bb.z0, along, `${make} ${yaw}: the model lies the way its box does`);
      }
    }
  } finally {
    delete world._addGeo;
    for (const box of added) world.removeCollider(box);
    world.fireSpots.length = fires; if (world.items) world.items.length = items;
  }
  assert.throws(() => world.car(60, 60, NaN, world.m.metalGray, { id: 'model3' }), /yaw/);
});
