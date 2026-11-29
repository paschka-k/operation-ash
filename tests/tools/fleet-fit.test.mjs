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
import { test, assert, near } from '../harness.mjs';
import { FLEET, CABIN_BOX, COLLIDER_H, cabinBoxOf, footprintOf } from '../../src/core/fleet.js';
import { MAP_IDS } from '../../src/core/maps.js';
import { generateLayout, layoutColliders, noseYawOf } from '../../src/core/mapgen.js';
import { makeBox, raycast, lineOfSight, stepBody, overlapsAny } from '../../src/core/collision.js';
import { NavGrid } from '../../src/core/nav.js';
import { generateCoverPoints } from '../../src/core/cover.js';
import { levelRoutes, routeClearance } from '../../src/core/routes.js';
import { variantOf, BLOCK } from '../../tools/fleet-stats.mjs';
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
    const blocked = cols.some((c) => c.solid && !c.bulletOnly && !own.includes(c) && c.maxY > 0.46 && c.minY < PLAYER.height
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
      const mine = cols.filter((c) => c.part === 'piece' && c.ref === i && !c.bulletOnly);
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
  const fires = [];       // every fire World._places lights: what the game's fx.fire is asked for
  const game = {
    gr: { scene: new THREE.Scene(), swapForAO() {} }, textures: new Proxy({}, { get: () => empty }), fx: { fire(x, y, z, size) { fires.push({ x, y, z, size }); } },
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
      spots.push({
        id: look.id, x: cx, z: cz, yaw, flip: !!look.flip, boxes: this.colliders.slice(n), covered: name === 'coveredCar',
        state: look.state || (name === 'coveredCar' ? 'parked' : mat === this.m.metalChar ? 'burnt' : 'parked'), paint: look.paint,
      });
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
    return { world, game, calls, spots, parkingBoxes, fires };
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

/** How far, metres, the point (x, z) is from the plan of a body: 0 inside it. */
const outsideBy = (body, x, z) => Math.hypot(Math.max(body.x0 - x, 0, x - body.x1), Math.max(body.z0 - z, 0, z - body.z1));

test('fit: no fire burns on a wreck that has not burnt (wave 18, story 34), and the two burnt-out street cars keep theirs: by the fires World._places lights, not by a stub', () => {
  const { spots, fires } = block();
  assert.ok(fires.length >= 3, 'the fires of the block were recorded: ' + fires.length);
  const wrecks = spots.filter((s) => s.state === 'wrecked'), burnt = spots.filter((s) => s.state === 'burnt');
  assert.equal(wrecks.length, 1, 'the block has one wreck that has not burnt');
  assert.equal(burnt.length, 2, 'and two burnt-out street cars');
  for (const w of wrecks) {
    const body = bodyAt(w.id, w.x, w.z, w.yaw);
    for (const f of fires) assert.ok(outsideBy(body, f.x, f.z) > 0.3, `a fire at ${f.x}, ${f.z} burns on the wreck ${w.id} at ${w.x}, ${w.z} (${outsideBy(body, f.x, f.z).toFixed(2)} m from its body)`);
  }
  for (const b of burnt) {
    const body = bodyAt(b.id, b.x, b.z, b.yaw);
    assert.ok(fires.some((f) => outsideBy(body, f.x, f.z) <= 0.3), `the burnt-out ${b.id} at ${b.x}, ${b.z} has its fire`);
  }
});

test('fit: the eight street cars of the block have the collider of their model, 0.9 m high', () => {
  const { spots } = block();
  assert.equal(spots.length, 8);
  for (const s of spots) {
    assert.equal(s.boxes.length, 2, `${s.id} at ${s.x}, ${s.z}: the lower box and the cabin above it (wave 18)`);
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
  assert.equal(parkingBoxes.length, 15, 'all six places stand (the tractor, the badger and the pickup have two boxes, and every one has its cabin above)');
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
  const fires = world.fireSpots.length, items = world.items && world.items.length, added = [], had = world.colliders.length;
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
    for (const box of world.colliders.slice(had)) world.removeCollider(box);     // the lower boxes and their cabins
    world.fireSpots.length = fires; if (world.items) world.items.length = items;
  }
  assert.throws(() => world.car(60, 60, NaN, world.m.metalGray, { id: 'model3' }), /yaw/);
});

// ---- wave 18: the cabin of a car, a box only for bullets and the eye (core/fleet cabinBoxOf)

/** Every vertex of a geometry's position array from `from` to `to` that stands at 0.9 m or higher, as [x, y, z]. */
function aboveBox(pos, from, to) {
  const out = [];
  for (let i = from; i < to; i++) if (pos[i * 3 + 1] >= COLLIDER_H - 1e-6) out.push([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
  return out;
}
const TOL_CABIN = 0.012;

test('cabin: CABIN_BOX is read off the built models: every pane above 0.9 m and everything the body has up there within its length is inside it, and it reaches the glass, the roof and the sides to a centimetre', () => {
  const OPEN = ['roadster08', 'cyberroadster'];
  for (const v of FLEET) {
    const c = CABIN_BOX[v.id], out = variantOf(v.id), what = v.id;
    const P = out.geometry.attributes.position.array, nBody = out.geometry.attributes.position.count - out.wheelTris * 3 - out.mirrorTris * 3;
    const body = aboveBox(P, 0, nBody), glass = out.glass ? aboveBox(out.glass.attributes.position.array, 0, out.glass.attributes.position.count) : [];
    const inside = ([x, y, z]) => x >= c.x0 - TOL_CABIN && x <= c.x1 + TOL_CABIN && Math.abs(z) <= c.half + TOL_CABIN && y <= c.top + TOL_CABIN;
    // the glass, all of it above 0.9 m, is in the cabin
    for (const p of glass) assert.ok(inside(p), `${what}: a pane at ${p.map((n) => n.toFixed(3))} is out of the cabin ${JSON.stringify(c)}`);
    // the body above 0.9 m within the length of the cabin is, whatever its width and height there
    const within = body.filter((p) => p[0] >= c.x0 - 1e-6 && p[0] <= c.x1 + 1e-6);
    for (const p of within) assert.ok(inside(p), `${what}: the body at ${p.map((n) => n.toFixed(3))} is out of the cabin ${JSON.stringify(c)}`);
    // and the box is no bigger than that: its roof and its sides are the geometry's
    const top = Math.max(...within.map((p) => p[1]), ...glass.map((p) => p[1])), half = Math.max(...within.map((p) => Math.abs(p[2])), ...glass.map((p) => Math.abs(p[2])));
    assert.ok(Math.abs(top - c.top) <= 0.02, `${what}: the roof of the model is ${top.toFixed(3)}, the cabin says ${c.top}`);
    assert.ok(half - c.half <= TOL_CABIN && c.half - half <= 0.045, `${what}: the sides of the model are ${half.toFixed(3)}, the cabin says ${c.half}`);
    // the length: the glass is the cabin of a closed car; an open car has no more than a windscreen, so its cabin is all there is above 0.9 m; the
    // tractor's is its cab, which stands forward of the fifth wheel
    const xs = (list) => [Math.min(...list.map((p) => p[0])), Math.max(...list.map((p) => p[0]))];
    const [bx0, bx1] = xs(body);
    assert.ok(c.x0 >= bx0 - TOL_CABIN && c.x1 <= bx1 + TOL_CABIN, `${what}: the cabin ${c.x0}..${c.x1} is not longer than the body above 0.9 m, ${bx0.toFixed(3)}..${bx1.toFixed(3)}`);
    if (OPEN.includes(v.id)) {
      assert.ok(Math.abs(c.x0 - bx0) <= 0.02 && Math.abs(c.x1 - bx1) <= 0.02, `${what}: an open car: its cockpit is all of its body above 0.9 m, ${bx0.toFixed(3)}..${bx1.toFixed(3)}`);
    } else if (v.id === 'semi') {
      const [cx0] = xs(body.filter((p) => p[1] >= 2.0));
      assert.ok(Math.abs(c.x0 - cx0) <= 0.1, `${what}: the cab above 2 m begins at ${cx0.toFixed(3)}`);
      assert.ok(Math.abs(c.x1 - bx1) <= 0.02, `${what}: and its nose ends at ${bx1.toFixed(3)}`);
    } else {
      const [gx0, gx1] = xs(glass);
      assert.ok(Math.abs(c.x0 - gx0) <= 0.02 && Math.abs(c.x1 - gx1) <= 0.02, `${what}: the windows are ${gx0.toFixed(3)}..${gx1.toFixed(3)}, the cabin ${c.x0}..${c.x1}`);
    }
  }
});

/** The height a shot at the middle of a cabin is aimed at: 1.2 m, or the middle of the cabin when it is lower than that (the roadsters). */
const aimOf = (k) => Math.min(1.2, (k.y0 + k.y1) / 2);

/**
 * Shoots at the middle of a cabin from 3 m off each of its four sides, at the height aimOf says, as a bullet and as a look: every shot that
 * nothing else stands in front of must meet the cabin box, 3 m on, and the look must be stopped; the same shot at the colliders without any
 * cabin goes through the car (what it did before). Returns how many of the four shots were tried.
 */
function shootCabin(what, cols, cabin) {
  const lower = cols.filter((c) => !c.bulletOnly);
  const cx = (cabin.minX + cabin.maxX) / 2, cz = (cabin.minZ + cabin.maxZ) / 2, y = aimOf({ y0: cabin.minY, y1: cabin.maxY });
  let tried = 0;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const ox = (dx ? (dx > 0 ? cabin.minX : cabin.maxX) : cx) - dx * 3, oz = (dz ? (dz > 0 ? cabin.minZ : cabin.maxZ) : cz) - dz * 3;
    const first = raycast(cols, ox, y, oz, dx, 0, dz, 3.5, { noGround: true, bullets: true });
    if (first && first.box !== cabin) continue;       // another car, a wall: not this car's to answer for
    assert.ok(first, `${what}: a shot at ${y.toFixed(2)} m into the middle of the cabin from ${dx ? 'x' : 'z'}${dx + dz > 0 ? '-' : '+'} misses it`);
    near(first.t, 3, 1e-6, what + ': the face of the cabin is 3 m on');
    assert.equal(lineOfSight(cols, ox, y, oz, cx, y, cz), false, `${what}: the eye sees through the cabin`);
    // without the cabin the same shot goes through the car, but where the model has a cab of its own among the lower boxes (the tractor's, the van's, the pickup's)
    const was = raycast(lower, ox, y, oz, dx, 0, dz, 3.2, { noGround: true, bullets: true });
    assert.ok(was === null || was.box.maxY > 0.9, `${what}: without the cabin the same shot goes through, or meets a cab that stands above 0.9 m`);
    if (was === null) through.n++;
    tried++;
  }
  return tried;
}
const through = { n: 0 };

test('cabin: on the nine maps a shot at the middle of the cabin of every car hits it, a look is stopped, and a walker on the roof of its lower box is not touched by it', () => {
  let shots = 0, cars = 0;
  for (const id of MAP_IDS.filter((m) => m !== 'block')) {
    const L = generateLayout(id), cols = layoutColliders(L);
    L.pieces.forEach((p, i) => {
      if (p.type !== 'car') return;
      const cabin = cols.find((c) => c.part === 'piece' && c.ref === i && c.bulletOnly), low = cols.find((c) => c.part === 'piece' && c.ref === i && !c.bulletOnly);
      assert.ok(cabin && low, `${id} car ${i} (${p.model}) has a lower box and a cabin`);
      assert.equal(cabin.bulletOnly, true);
      const k = cabinBoxOf(p.model, noseYawOf(p, i));
      near(cabin.maxY - cabin.minY, k.y1 - k.y0, 1e-9, id);
      shots += shootCabin(`${id} car ${i} (${p.model})`, cols, cabin);
      // a player on the car: at 0.9 m, in the cabin box, nothing pushes him and he stays on the lower box
      const others = cols.filter((c) => c !== cabin && c !== low);
      const at = { x: (cabin.minX + cabin.maxX) / 2, y: low.maxY, z: (cabin.minZ + cabin.maxZ) / 2, vx: 0, vy: 0, vz: 0, radius: PLAYER.radius, height: PLAYER.height, onGround: true };
      if (!overlapsAny(at, others)) {
        assert.equal(overlapsAny(at, cols), false, `${id} car ${i}: the cabin is not in the way of a player standing on the car`);
        for (let n = 0; n < 60; n++) stepBody(at, 1 / 60, cols, { gravity: PLAYER.gravity, stepHeight: 0.46 });
        near(at.y, low.maxY, 1e-6, `${id} car ${i}: he stands on the lower box`);
      }
      cars++;
    });
  }
  assert.ok(cars >= 25, 'cars on the nine maps: ' + cars);
  assert.ok(shots >= cars * 2.5, `shots tried: ${shots} of ${cars * 4}`);
  assert.ok(through.n >= shots * 0.9, `and without the cabins they go through: ${through.n} of ${shots}`);
});

test('cabin: the block has the cabin of each of its 8 street cars and 6 parking places, and its grid, cover points and riders\' loops are those without them', () => {
  const { world, spots } = block();
  const top = world.colliders.filter((c) => c.bulletOnly), lower = world.colliders.filter((c) => !c.bulletOnly);
  assert.equal(top.length, 14, 'one cabin for each of the 14 cars');
  assert.ok(top.every((c) => c.minY === 0.9 || (c.minY > 0.89 && c.minY < 0.91)), 'on the lower box of a car, 0.9 m');
  // each car: its cabin is the one cabinBoxOf says for the way it is drawn (the nose to +x along x, to -z across, the other way when flipped)
  for (const s of spots) {
    assert.equal(s.boxes.length, 2, `${s.id} at ${s.x}, ${s.z}: the lower box and the cabin`);
    // an independent oracle for the way the cars of the block stand: nose to +x along x, to -z across, the other way round when flipped
    const nose = (Math.abs(Math.sin(s.yaw)) < 0.5 ? 0 : QUARTER) + (s.flip ? Math.PI : 0), [low, cabin] = s.boxes, k = cabinBoxOf(s.id, nose);
    assert.equal(cabin.bulletOnly, true);
    near((cabin.minX + cabin.maxX) / 2, s.x + k.ox, 1e-9, `${s.id} x`); near((cabin.minZ + cabin.maxZ) / 2, s.z + k.oz, 1e-9, `${s.id} z`);
    near(cabin.maxX - cabin.minX, k.sx, 1e-9, `${s.id} sx`); near(cabin.maxZ - cabin.minZ, k.sz, 1e-9, `${s.id} sz`);
    near(cabin.minY, low.maxY, 1e-9, 'on the lower box'); near(cabin.maxY, k.y1, 1e-9, 'up to the roof');
  }
  for (const p of PARKING) {
    const mine = top.filter((c) => Math.abs((c.minX + c.maxX) / 2 - p.x) < 3.5 && Math.abs((c.minZ + c.maxZ) / 2 - p.z) < 3.5);
    assert.equal(mine.length, 1, p.id + ' has one cabin');
    const k = cabinBoxOf(p.id, p.yaw);
    near((mine[0].minX + mine[0].maxX) / 2, p.x + k.ox, 1e-9, p.id + ' x'); near((mine[0].minZ + mine[0].maxZ) / 2, p.z + k.oz, 1e-9, p.id + ' z');
    near(mine[0].maxX - mine[0].minX, k.sx, 1e-9, p.id + ' sx'); near(mine[0].maxZ - mine[0].minZ, k.sz, 1e-9, p.id + ' sz');
  }
  // the grid of the bots and the cover points: those of the colliders without the cabins, cell for cell
  const nav = world.nav, bare = new NavGrid(nav.half, nav.cell, nav.margin);
  for (const c of lower) bare.addBox(c);
  assert.deepEqual(Array.from(nav.count), Array.from(bare.count), 'the grid of the block is the grid without the cabins');
  assert.deepEqual(generateCoverPoints(world.colliders, nav), generateCoverPoints(lower, bare), 'and so are the cover points');
  // the riders' loops keep the same room: the nearest a box of 0.42 m or taller comes to each loop
  for (const route of levelRoutes()) assert.equal(routeClearance(route, world.colliders), routeClearance(route, lower), route.id + ': the clearance of the loop');
  // the same shots as on the nine maps: every cabin is hit from the side that is free
  let shots = 0;
  for (const c of top) shots += shootCabin('a car of the block at ' + ((c.minX + c.maxX) / 2).toFixed(1) + ', ' + ((c.minZ + c.maxZ) / 2).toFixed(1), world.colliders, c);
  assert.ok(shots >= 30, 'shots tried: ' + shots + ' of 56');
});

test('cabin: the block has the colliders it had, 1043 of 0.42 m or taller, and the cabins make 14 more', () => {
  // the file of before the cabins held 1043 boxes and this test held the block to it box for box: those 1043 are what is here besides the 14 cabins
  const world = block().world, now = streetSnapshot(world), cabins = world.colliders.filter((c) => c.bulletOnly);
  assert.equal(cabins.length, 14);
  assert.equal(now.length - cabins.length, 1043, 'the colliders taller than 0.42 m that are no cabins');
  assert.equal(now.filter((c) => Math.abs(c[1] - 0.9) < 1e-9).length >= 14, true, 'the cabins start at 0.9 m');
});

test('cabin: the list of the cars of the block in tools/fleet-stats.mjs (which counts what they cost) is the cars World.build stands: model, place, state, paint, tarpaulin, nose', () => {
  const { spots } = block();
  assert.equal(spots.length, 8);
  const streetCars = BLOCK.slice(0, 9).filter((o) => o.id !== 'cyberbus');
  assert.equal(streetCars.length, 8, 'the eight street cars of the list');
  for (const s of spots) {
    const o = streetCars.find((c) => c.id === s.id && c.x === s.x && c.z === s.z);
    assert.ok(o, `${s.id} at ${s.x}, ${s.z} is in the list`);
    assert.equal(o.state ?? 'parked', s.state, `${s.id} at ${s.x}, ${s.z}: its state`);
    assert.equal(!!o.tarp, s.covered, `${s.id}: a tarpaulin when it is covered`);
    assert.equal(o.paint, s.paint, `${s.id}: its paint`);
    const nose = (Math.abs(Math.sin(s.yaw)) < 0.5 ? 0 : QUARTER) + (s.flip ? Math.PI : 0);
    near(Math.cos(o.yaw), Math.cos(nose), 1e-9, `${s.id}: the nose`); near(Math.sin(o.yaw), Math.sin(nose), 1e-9, `${s.id}: the nose`);
  }
  assert.deepEqual(spots.map((s) => s.state).sort(), ['burnt', 'burnt', 'parked', 'parked', 'parked', 'parked', 'parked', 'wrecked'], 'two burnt out, one wreck that has not burnt, five whole');
  assert.deepEqual(BLOCK.slice(9), PARKING, 'the six parking places are PARKING itself');
});

// ---- wave 18: what the notes of 1.8.0 say of the cabin box (tests/core/releases.test.mjs holds the text to these numbers)

/** The body of a model without its wheels and mirrors, and its glass, as meshes a ray can meet from both sides. */
function bodyMeshes(id) {
  const out = variantOf(id), n = out.geometry.attributes.position.count - (out.wheelTris + out.mirrorTris) * 3, g = out.geometry.clone();
  g.setDrawRange(0, n);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  return [new THREE.Mesh(g, mat), ...(out.glass ? [new THREE.Mesh(out.glass, mat)] : [])];
}
/** x where a ray at height y along the middle of a model, going `dir` (-1: from the front to the rear), first meets its body or its glass; null when it meets nothing. */
function firstHitX(meshes, y, dir) {
  const rc = new THREE.Raycaster(new THREE.Vector3(-dir * 8, y, 0), new THREE.Vector3(dir, 0, 0), 0, 20), hit = rc.intersectObjects(meshes, false);
  return hit.length ? hit[0].point.x : null;
}

test('cabin: the faces of the box are straight and the windscreen is raked, so a bullet can stop in the air: 0.26 to 0.65 m before the windscreen at 1.2 m, up to 1 m behind a roadster, and the hood and the boot lid are outside the box', () => {
  // the five saloons and crossovers (the van has boxes of its own up there); the air between the front face of the box (x1, the foot of the windscreen) and the glass
  const front = ['model3', 'modelS', 'modelX', 'modelY', 'cyber3'].map((id) => CABIN_BOX[id].x1 - firstHitX(bodyMeshes(id), 1.2, -1));
  assert.ok(Math.abs(Math.min(...front) - 0.26) <= 0.01 && Math.abs(Math.max(...front) - 0.65) <= 0.01, 'before the windscreen at 1.2 m: ' + front.map((n) => n.toFixed(3)));
  // the three roadsters: the air between the rear face of the box (x0) and the first thing behind it, the most over the heights of the cockpit
  const rear = ['roadster08', 'roadster17', 'roadster26'].map((id) => {
    const c = CABIN_BOX[id], meshes = bodyMeshes(id);
    let most = 0;
    for (let y = COLLIDER_H + 0.02; y < c.top; y += 0.02) { const x = firstHitX(meshes, y, 1); if (x !== null) most = Math.max(most, x - c.x0); }
    return most;
  });
  assert.ok(Math.max(...rear) <= 1.0 && Math.max(...rear) >= 0.9, 'behind the roadsters: ' + rear.map((n) => n.toFixed(3)));
  // the hood and the boot lid of the saloons that have no box of their own up there rise above 0.9 m outside the cabin box: a bullet over them is not stopped
  for (const id of ['modelX', 'modelY', 'cyber3']) {
    const c = CABIN_BOX[id], out = variantOf(id), P = out.geometry.attributes.position.array, n = out.geometry.attributes.position.count - (out.wheelTris + out.mirrorTris) * 3;
    let top = 0;
    for (let i = 0; i < n; i++) if (P[i * 3] > c.x1 + 0.02 || P[i * 3] < c.x0 - 0.02) top = Math.max(top, P[i * 3 + 1]);
    assert.ok(top > 1.0, `${id}: the body outside the box reaches ${top.toFixed(3)} m`);
  }
});
