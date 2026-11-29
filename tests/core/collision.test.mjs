import { test, assert, near } from '../harness.mjs';
import {
  makeBox, boxFromMinMax, aabb, stepBody, moveBody, rayAABB, raycast, rayBox, lineOfSight, raySphere, rayVerticalCylinder,
  overlapsAny, standingHeight, COLLISION_DEFAULTS,
} from '../../src/core/collision.js';

const body = (o = {}) => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, radius: 0.35, height: 1.8, onGround: false, ...o });
const pbody = (o = {}) => ({ pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, radius: 0.35, height: 1.8, grounded: false, ...o });

test('a body falls and lands on the ground', () => {
  const b = body({ y: 3 });
  for (let i = 0; i < 240; i++) stepBody(b, 1 / 120, []);
  assert.equal(b.y, 0); assert.equal(b.onGround, true);
});
test('a wall stops horizontal motion', () => {
  const wall = makeBox(3, 2, 0, 1, 4, 10);
  const b = body({ vx: 5 });
  for (let i = 0; i < 240; i++) stepBody(b, 1 / 120, [wall]);
  assert.ok(b.x <= 2.5 - 0.35 + 1e-3 && b.x > 2.0, 'x=' + b.x);
});
test('a low ledge is stepped over, a tall one blocks', () => {
  const ledge = makeBox(2, 0.15, 0, 1, 0.3, 4);
  const b = body({ vx: 3 });
  for (let i = 0; i < 240; i++) stepBody(b, 1 / 120, [ledge]);
  assert.ok(b.x > 2.5, 'x=' + b.x);
  const wall = makeBox(2, 0.6, 0, 1, 1.2, 4);
  const c = body({ vx: 3 });
  for (let i = 0; i < 240; i++) stepBody(c, 1 / 120, [wall]);
  assert.ok(c.x < 1.5, 'x=' + c.x);
});
test('a jump of 1.1 m clears a 1.0 m crate and lands on top', () => {
  const crate = makeBox(2, 0.5, 0, 1, 1, 1);
  const b = body({ x: 0.6 });
  b.vy = Math.sqrt(2 * COLLISION_DEFAULTS.gravity * 1.1); b.vx = 2.2;
  for (let i = 0; i < 80; i++) stepBody(b, 1 / 120, [crate]);
  assert.ok(b.y >= 0.99 && b.y <= 1.01, 'y=' + b.y);
  assert.equal(b.onGround, true);
});
test('a head bump stops upward motion', () => {
  const ceil = makeBox(0, 2.5, 0, 6, 0.5, 6);
  const b = body({ vy: 9 });
  for (let i = 0; i < 30; i++) stepBody(b, 1 / 120, [ceil]);
  assert.ok(b.y + b.height <= 2.25 + 1e-3);
});
test('moveBody does not mutate its input and slides along a wall', () => {
  const wall = makeBox(2, 2, 0, 0.5, 4, 20);
  const input = pbody({ pos: { x: 0, y: 0, z: 0 }, vel: { x: 4, y: 0, z: 4 }, grounded: true });
  const copy = JSON.stringify(input);
  let cur = input;
  for (let i = 0; i < 120; i++) cur = { ...cur, ...moveBody(cur, 1 / 60, [wall]) };
  assert.equal(JSON.stringify(input), copy);
  assert.ok(cur.pos.x < 1.75 - 0.3, 'x=' + cur.pos.x);
  assert.ok(cur.pos.z > 3, 'slid along the wall, z=' + cur.pos.z);
});
test('moving diagonally into a corner does not get stuck or pass through', () => {
  const a = boxFromMinMax(-10, 0, 2, 10, 3, 3), b = boxFromMinMax(2, 0, -10, 3, 3, 10);
  const cols = [a, b];
  let cur = pbody({ pos: { x: 0, y: 0, z: 0 }, vel: { x: 3, y: 0, z: 3 }, grounded: true });
  for (let i = 0; i < 300; i++) { cur = { ...cur, ...moveBody(cur, 1 / 60, cols) }; cur.vel.x = 3; cur.vel.z = 3; }
  assert.ok(cur.pos.x < 2 && cur.pos.z < 2, `inside the corner pocket (${cur.pos.x}, ${cur.pos.z})`);
  assert.equal(overlapsAny({ ...cur.pos, radius: 0.35, height: 1.8 }, cols), false);
});
test('a body that starts inside a box is pushed out of it', () => {
  const box = makeBox(0, 1, 0, 2, 2, 2);
  const b = body({ x: 0.7, z: 0.2, y: 0 });
  stepBody(b, 1 / 60, [box]);
  assert.equal(overlapsAny(b, [box]), false);
});
test('rayAABB reports distance, point, normal and id', () => {
  const box = aabb({ x: -1, y: 0, z: 4 }, { x: 1, y: 2, z: 5 }, 'crate-1', ['cover']);
  const h = rayAABB({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, 50, [box]);
  near(h.t, 4); near(h.point.z, 4); assert.equal(h.normal.z, -1); assert.equal(h.id, 'crate-1');
  assert.deepEqual(h.collider.tags, ['cover']);
});
test('rayAABB misses, and only hits the ground when asked', () => {
  const box = makeBox(0, 0, 0, 2, 2, 2);
  assert.equal(rayAABB({ x: -5, y: 5, z: 0 }, { x: 1, y: 0, z: 0 }, 50, [box]), null);
  assert.equal(rayAABB({ x: 0, y: 2, z: 0 }, { x: 0, y: -1, z: 0 }, 50, []), null);
  const g = rayAABB({ x: 0, y: 2, z: 0 }, { x: 0, y: -1, z: 0 }, 50, [], { ground: true });
  near(g.t, 2); assert.equal(g.id, 'ground');
});
test('raycast picks the nearest box and rayBox gives the entry normal', () => {
  const a = makeBox(5, 1, 0, 1, 2, 2), b = makeBox(10, 1, 0, 1, 2, 2);
  assert.equal(raycast([b, a], 0, 1, 0, 1, 0, 0, 50).box, a);
  const h = rayBox(-5, 0, 0, 1, 0, 0, makeBox(0, 0, 0, 2, 2, 2));
  near(h.t, 4); assert.equal(h.nx, -1);
});
test('bullets pass through boxes that do not block bullets', () => {
  const fence = makeBox(5, 1, 0, 0.1, 2, 4, { blocksBullets: false });
  assert.equal(raycast([fence], 0, 1, 0, 1, 0, 0, 50, { bullets: true, noGround: true }), null);
  assert.ok(raycast([fence], 0, 1, 0, 1, 0, 0, 50, { noGround: true }));
});
test('lineOfSight is blocked by a wall and free beside it', () => {
  const wall = makeBox(5, 2, 0, 0.5, 4, 8);
  assert.equal(lineOfSight([wall], 0, 1.5, 0, 10, 1.5, 0), false);
  assert.equal(lineOfSight([wall], 0, 1.5, 10, 10, 1.5, 10), true);
});
test('ray against a sphere and a vertical cylinder', () => {
  near(raySphere(0, 0, -5, 0, 0, 1, 0, 0, 0, 1), 4);
  assert.equal(raySphere(0, 3, -5, 0, 0, 1, 0, 0, 0, 1), -1);
  near(rayVerticalCylinder(0, 1, -5, 0, 0, 1, 0, 0, 2, 0, 0.5), 4.5);
  assert.equal(rayVerticalCylinder(0, 3, -5, 0, 0, 1, 0, 0, 2, 0, 0.5), -1);
});

// ---- wave 18: a box only for bullets and the eye (bulletOnly): the upper box of a parked car (core/fleet cabinBoxOf)
// The lower box of a car (0.9 m, colliderOf) is what bodies, the grid and the cover points see; above it the cabin stands
// as a second box that only a bullet or a line of sight meets. The roof of a car is shot at, and not walked into.
const lowerCar = () => makeBox(5, 0.45, 0, 4, 0.9, 2);
const cabin = () => makeBox(5, 1.15, 0, 2, 0.5, 1.8, { bulletOnly: true });   // 0.9 .. 1.4 m, as a cabin on the car

test('a bulletOnly box is not in the way of a body: a walker on the car goes through it and a jumper lands on the box below, not on it', () => {
  // the walker stands on the car (a jump onto the roof of 0.9 m) and walks along it, through the cabin box
  const walk = body({ x: 3.4, y: 0.9, z: 0, onGround: true });
  for (let i = 0; i < 120; i++) { walk.vx = 3; stepBody(walk, 1 / 120, [lowerCar(), cabin()]); }
  assert.ok(walk.x > 6.2, 'the walker crossed the cabin: x=' + walk.x);
  assert.ok(Math.abs(walk.y - 0.9) < 1e-6, 'and is not lifted on to the cabin box: y=' + walk.y);
  // a jump at the car from the street: 1.1 m high clears 0.9 m, and the body keeps going over the roof, through the cabin box
  const jump = body({ x: 2.0, y: 0, z: 0 });
  jump.vy = Math.sqrt(2 * COLLISION_DEFAULTS.gravity * 1.1);
  for (let i = 0; i < 240; i++) { jump.vx = 2.2; stepBody(jump, 1 / 120, [lowerCar(), cabin()]); }
  assert.ok(jump.x > 5, 'the jumper crossed the cabin box: x=' + jump.x);
  assert.ok(jump.y >= 0, 'and did not stop on it');
  const up = body({ x: 2.0, y: 0, z: 0 });
  up.vy = Math.sqrt(2 * COLLISION_DEFAULTS.gravity * 1.1);
  let top = false;
  for (let i = 0; i < 100; i++) { up.vx = 2.2; stepBody(up, 1 / 120, [lowerCar(), cabin()]); if (up.onGround && up.x > 3.4 && up.x < 6) top = Math.abs(up.y - 0.9) < 1e-6; }
  assert.ok(top, 'it landed on the lower box, 0.9 m, in the shadow of the cabin box: y=' + up.y + ' x=' + up.x);
  // a solid box of the same shape stops the walker: the flag is what makes the difference
  const wall = body({ x: 3.4, y: 0.9, z: 0, onGround: true });
  for (let i = 0; i < 120; i++) { wall.vx = 3; stepBody(wall, 1 / 120, [lowerCar(), makeBox(5, 1.15, 0, 2, 0.5, 1.8)]); }
  assert.ok(wall.x < 3.7, 'without the flag the cabin is a wall: x=' + wall.x);
});

test('a bulletOnly box is not overlapped by a body, and no height is taken from it', () => {
  const inside = body({ x: 5, y: 0.9, z: 0 });                // on the car, in the middle of the cabin box
  assert.equal(overlapsAny(inside, [cabin()]), false);
  assert.equal(overlapsAny(inside, [makeBox(5, 1.15, 0, 2, 0.5, 1.8)]), true, 'the same box without the flag is overlapped');
  // a spawn stands on the highest low box under it (up to maxStep): the lower box of the car, never the box that is only for bullets
  assert.equal(standingHeight(5, 0, 0.35, [lowerCar(), cabin()], 1.0), 0.9, 'a spawn on the car stands at 0.9');
  const low = (props) => makeBox(5, 0.4, 0, 2, 0.8, 1.8, props);
  assert.equal(standingHeight(5, 0, 0.35, [low({})], 1.0), 0.8, 'a box of 0.8 m is ground to a spawn');
  assert.equal(standingHeight(5, 0, 0.35, [low({ bulletOnly: true })], 1.0), 0, 'and is none when it is only for bullets');
});

test('a bullet and a line of sight meet a bulletOnly box, any other ray goes through it', () => {
  const cols = [lowerCar(), cabin()];
  const shot = raycast(cols, 0, 1.2, 0, 1, 0, 0, 50, { bullets: true, noGround: true });
  assert.ok(shot && shot.box === cols[1], 'a shot at 1.2 m hits the cabin box');
  near(shot.t, 4, 1e-9);
  assert.equal(shot.nx, -1);
  assert.equal(raycast(cols, 0, 1.2, 0, 1, 0, 0, 50, { noGround: true }), null, 'a ray that is not a bullet (a wall probe, a mount of a sign) goes through');
  assert.ok(raycast(cols, 0, 0.5, 0, 1, 0, 0, 50, { noGround: true }).box === cols[0], 'the lower box is met by every ray');
  assert.equal(lineOfSight(cols, 0, 1.2, 0, 10, 1.2, 0), false, 'the eye does not see through the cabin');
  assert.equal(lineOfSight(cols, 0, 1.2, 3, 10, 1.2, 3), true, 'and sees beside it');
  assert.equal(lineOfSight(cols, 0, 1.6, 0, 10, 1.6, 0), true, 'and over it');
  assert.ok(rayAABB({ x: 0, y: 1.2, z: 0 }, { x: 1, y: 0, z: 0 }, 50, cols, { bullets: true }).collider === cols[1]);
  assert.equal(rayAABB({ x: 0, y: 1.2, z: 0 }, { x: 1, y: 0, z: 0 }, 50, cols), null);
});
