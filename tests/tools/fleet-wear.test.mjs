// The wear, the light and the paint of the vehicles (wave 17, task 02): the lacquer, dirt and scuffs of a whole car, the
// dents, soot, rust, broken windows and melted lamps of a wreck, and the light of the lamps. Needs three.js, so it lives
// here and not in tests/core. wearInstance works on the clone of a cached model by the seed of a place (set.js
// buildVehicle); the tests call it that way in Node, without a world.
import * as THREE from 'three';
import { test, assert } from '../harness.mjs';
import fs from 'node:fs';
import { FLEET, vehicleOf, BLOOM_THRESHOLD } from '../../src/core/fleet.js';
import { ATMOSPHERES } from '../../src/core/atmosphere.js';
import { GameRenderer } from '../../src/render/pipeline.js';
import { vehicleGeometry, buildVehicle } from '../../src/world/fleet.js';
import { wearInstance, breakGlass, DENT_MAX, DENT_MAX_WRECKED } from '../../src/world/fleet/wear.js';
import { Car } from '../../src/world/fleet/car.js';
import { BODIES } from '../../src/world/fleet/bodies/index.js';
import { LAMPS, lampLuma, C, burnt, bodyPaint } from '../../src/world/fleet/surfaces.js';
import { standIn, paintOf } from '../../tools/fleet-stats.mjs';

const BURNT = { state: 'burnt', paint: 'char' };
const modelOf = (id, state = 'parked', paint, tarp = 0) => vehicleGeometry(id, { state, paint: paintOf(id, state, paint), tarp });
/** A worn clone of a model: {m: the cached model, g: the clone after wearInstance, n: the vertices that are not wheels}. */
function worn(id, state, seed, paint, tarp = 0) {
  const m = modelOf(id, state, paint, tarp), g = m.geometry.clone();
  wearInstance(g, seed, { id, state, paint, wheelTris: m.wheelTris, arches: m.arches });
  return { m, g, n: g.attributes.position.count - m.wheelTris * 3 };
}
const arr = (g, name) => g.attributes[name].array;
const snapshot = (g) => ['position', 'normal', 'color', 'surf', 'uv'].map((a) => Float32Array.from(g.attributes[a].array));
const sameArrays = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
/** The share of the first n vertices where array `name` differs between two geometries at any of its `size` numbers by more than eps. */
function differing(ga, gb, name, n, size = 3, eps = 1e-5) {
  const A = arr(ga, name), B = arr(gb, name);
  let d = 0;
  for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) if (Math.abs(A[i * size + k] - B[i * size + k]) > eps) { d++; break; }
  return d / n;
}
/** The vertices of the body paint of the unworn model: its metalness and roughness are those of the paint and it has no glow. */
function bodyVertices(m, n, paint) {
  const p = bodyPaint(paint), S = arr(m.geometry, 'surf'), out = [];
  for (let i = 0; i < n; i++) if (Math.abs(S[i * 3] - p.metal) < 1e-4 && Math.abs(S[i * 3 + 1] - p.rough) < 1e-4 && S[i * 3 + 2] === 0) out.push(i);
  return out;
}
const lumaOf = (r, g, b) => 0.2126729 * r + 0.7151522 * g + 0.072175 * b;

// ------------------------------------------------------------------------------------------------ the place's seed
test('wear: the seed of a place decides it: the same seed wears the same, another seed wears another', () => {
  const a = worn('model3', 'parked', 3.5, 'white'), b = worn('model3', 'parked', 3.5, 'white'), c = worn('model3', 'parked', 91.2, 'white');
  for (const name of ['color', 'surf', 'position', 'normal']) assert.ok(sameArrays(arr(a.g, name), arr(b.g, name)), 'the same seed, the same ' + name);
  assert.ok(differing(a.g, c.g, 'surf', a.n, 3) > 0.05, 'another seed: the roughness and metalness are other ones on more than 5 % of the vertices: ' + differing(a.g, c.g, 'surf', a.n, 3));
  assert.ok(differing(a.g, c.g, 'color', a.n, 3) > 0.03, 'another seed: the colours are other ones on more than 3 % of the vertices: ' + differing(a.g, c.g, 'color', a.n, 3));
  const x = worn('modelY', 'burnt', 12.5), y = worn('modelY', 'burnt', 12.5), z = worn('modelY', 'burnt', 40.5);
  for (const name of ['color', 'surf', 'position', 'normal']) assert.ok(sameArrays(arr(x.g, name), arr(y.g, name)), 'a wreck, the same seed, the same ' + name);
  assert.ok(differing(x.g, z.g, 'position', x.n) > 0.03, 'another seed dents other places');
  assert.ok(differing(x.g, z.g, 'color', x.n) > 0.03, 'another seed rusts other places');
});

test('wear: it adds no vertex, leaves the cached model and the wheels as they were, and keeps the vertex format', () => {
  for (const v of FLEET) {
    for (const state of ['parked', 'burnt', 'wrecked']) {
      const m = modelOf(v.id, state), before = snapshot(m.geometry), count = m.geometry.attributes.position.count;
      const g = m.geometry.clone();
      wearInstance(g, 7.77, { id: v.id, state, paint: paintOf(v.id, state), wheelTris: m.wheelTris, arches: m.arches });
      const k = v.id + ' ' + state;
      assert.equal(g.attributes.position.count, count, k + ': the same number of vertices');
      assert.equal(g.index, null, k + ': still no indices');
      const after = snapshot(m.geometry);
      before.forEach((a, i) => assert.ok(sameArrays(a, after[i]), k + ': the cached geometry is not touched (attribute ' + i + ')'));
      const first = (count - m.wheelTris * 3);
      ['position', 'normal', 'color', 'surf', 'uv'].forEach((name, i) => {
        const size = name === 'uv' ? 2 : 3, a = before[i], b = arr(g, name);
        for (let j = first * size; j < a.length; j++) if (a[j] !== b[j]) assert.fail(k + ': a wheel vertex changed in ' + name);
      });
      assert.ok(sameArrays(before[4], arr(g, 'uv')), k + ': the uv are not touched');
    }
  }
});

// ------------------------------------------------------------------------------------------------ a whole car
test('lacquer: the roughness of the body paint varies over a car, and the lacquer is glossier up on the bonnet than low down', () => {
  const { m, g, n } = worn('model3', 'parked', 5.1, 'white');
  const body = bodyVertices(m, n, 'white'), S0 = arr(m.geometry, 'surf'), S = arr(g, 'surf'), N = arr(g, 'normal'), P = arr(g, 'position');
  assert.ok(body.length > 1000, 'the body paint is found by its surface: ' + body.length);
  const rough = body.map((i) => S[i * 3 + 1]);
  const mean = rough.reduce((s, x) => s + x, 0) / rough.length, sd = Math.sqrt(rough.reduce((s, x) => s + (x - mean) ** 2, 0) / rough.length);
  assert.ok(sd > 0.02, 'the lacquer is not one roughness: sd ' + sd.toFixed(4));
  assert.ok(Math.min(...rough) >= 0.04 && Math.max(...rough) <= 1, 'the roughness stays a roughness');
  const up = body.filter((i) => N[i * 3 + 1] > 0.8 && P[i * 3 + 1] > 0.7), low = body.filter((i) => P[i * 3 + 1] < 0.4);
  assert.ok(up.length > 20 && low.length > 20, 'a bonnet and a sill are there: ' + up.length + ' and ' + low.length);
  const avg = (list, A) => list.reduce((s, i) => s + A[i * 3 + 1], 0) / list.length;
  assert.ok(avg(up, S) < avg(low, S) - 0.03, 'the bonnet and roof are glossier: ' + avg(up, S).toFixed(3) + ' against ' + avg(low, S).toFixed(3));
  assert.ok(Math.abs(avg(up, S) - avg(up, S0)) < 0.15, 'but it is still the paint of the car');
});

test('lacquer: some of the solid paints have metal flake, and metallic paints keep their metal', () => {
  const metals = [];
  for (let s = 1; s <= 24; s++) {
    const { m, g, n } = worn('model3', 'parked', s * 13.37, 'black');
    const body = bodyVertices(m, n, 'black'), S = arr(g, 'surf');
    metals.push(body.reduce((t, i) => t + S[i * 3], 0) / body.length);
  }
  const flaked = metals.filter((x) => x > 0.12).length, plain = metals.filter((x) => x < 0.09).length;
  assert.ok(flaked >= 4 && plain >= 4, `flake in some places and not in others: ${flaked} flaked, ${plain} plain, of 24 (${metals.map((x) => x.toFixed(2)).join(' ')})`);
  const { m, g, n } = worn('model3', 'parked', 8.8, 'silver');
  const body = bodyVertices(m, n, 'silver');
  assert.ok(body.reduce((t, i) => t + arr(g, 'surf')[i * 3], 0) / body.length > 0.15, 'silver stays metallic');
});

test('dirt: a whole car is darker and duller low down (sills, bumpers, round the arches) than up on the roof', () => {
  for (const id of ['model3', 'modelX', 'cybertruck', 'badger']) {
    const paint = id === 'cybertruck' ? 'steel' : 'white', { m, g, n } = worn(id, 'parked', 21.3, paint);
    const body = bodyVertices(m, n, paint), P = arr(g, 'position'), K = arr(g, 'color'), K0 = arr(m.geometry, 'color'), S = arr(g, 'surf');
    const luma = (A, i) => lumaOf(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]);
    const N = arr(g, 'normal');
    const floor = Math.min(...body.map((i) => P[i * 3 + 1]));
    const low = body.filter((i) => P[i * 3 + 1] < floor + 0.25), high = body.filter((i) => N[i * 3 + 1] > 0.8 && P[i * 3 + 1] > 0.7);
    assert.ok(low.length > 20 && high.length > 20, id + ': a sill and a bonnet or roof: ' + low.length + ' and ' + high.length);
    const dark = (list) => list.reduce((s, i) => s + luma(K, i) / luma(K0, i), 0) / list.length;
    assert.ok(dark(low) < 0.9, `${id}: the low body is darker than it was: ${dark(low).toFixed(3)}`);
    assert.ok(dark(high) > 0.97, `${id}: the top is not: ${dark(high).toFixed(3)}`);
    const dull = (list) => list.reduce((s, i) => s + S[i * 3 + 1], 0) / list.length;
    assert.ok(dull(low) > dull(high) + 0.1, `${id}: and duller: ${dull(low).toFixed(2)} against ${dull(high).toFixed(2)}`);
  }
});

test('dirt: how dirty a car is, is up to its place', () => {
  const dirt = [];
  for (const s of [1.1, 2.2, 3.3, 4.4, 5.5, 6.6, 7.7, 8.8]) {
    const { m, g, n } = worn('model3', 'parked', s, 'white'), body = bodyVertices(m, n, 'white'), K = arr(g, 'color'), K0 = arr(m.geometry, 'color');
    dirt.push(body.reduce((t, i) => t + (K0[i * 3] - K[i * 3]), 0) / body.length);
  }
  assert.ok(Math.max(...dirt) > 1.5 * Math.min(...dirt), 'the cleanest and the dirtiest of eight places differ: ' + dirt.map((x) => x.toFixed(3)).join(' '));
});

test('wear: only the paint of the body is worn: the glass, the trim, the lamps and the tarpaulin keep their colours', () => {
  const { m, g, n } = worn('model3', 'parked', 4.4, 'white', 1);
  const K0 = arr(m.geometry, 'color'), K = arr(g, 'color'), S0 = arr(m.geometry, 'surf'), S = arr(g, 'surf');
  const body = new Set(bodyVertices(m, n, 'white'));
  let tarp = 0, lamp = 0, trim = 0;
  for (let i = 0; i < n; i++) {
    if (body.has(i)) continue;
    for (let k = 0; k < 3; k++) assert.equal(K[i * 3 + k], K0[i * 3 + k], 'a vertex that is not the body paint is left alone');
    for (let k = 0; k < 3; k++) assert.equal(S[i * 3 + k], S0[i * 3 + k]);
    if (Math.abs(S0[i * 3 + 1] - 0.96) < 1e-6) tarp++;
    if (S0[i * 3 + 2] > 0) lamp++;
    if (Math.abs(S0[i * 3 + 1] - C.trim.rough) < 1e-6 && Math.abs(S0[i * 3] - C.trim.metal) < 1e-6) trim++;
  }
  assert.ok(tarp > 100, 'the tarpaulin is there: ' + tarp);
  assert.ok(lamp > 10, 'the lamps are there: ' + lamp);
  assert.ok(trim > 10, 'the trim is there: ' + trim);
});

// ------------------------------------------------------------------------------------------------ a wreck
/** The positions of the first n vertices, and the box of them. */
function boxOf(g, n) {
  const P = arr(g, 'position'), b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[i * 3 + k]); b[k + 3] = Math.max(b[k + 3], P[i * 3 + k]); }
  return b;
}

test('dents: a wreck is pressed in by up to 4 cm on at least 5 % of its body, the wheels stay, the normals stay unit vectors', () => {
  for (const v of FLEET) {
    const { m, g, n } = worn(v.id, 'burnt', 17.25), P0 = arr(m.geometry, 'position'), P = arr(g, 'position'), N = arr(g, 'normal');
    let moved = 0, most = 0;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(P[i * 3] - P0[i * 3], P[i * 3 + 1] - P0[i * 3 + 1], P[i * 3 + 2] - P0[i * 3 + 2]);
      if (d > 5e-4) moved++;
      if (d > most) most = d;
      const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
      if (!(Math.abs(l - 1) < 1e-4)) assert.fail(`${v.id}: the normal of vertex ${i} has the length ${l}`);
    }
    assert.ok(DENT_MAX === 0.04, 'the deepest dent is 4 cm');
    assert.ok(most <= DENT_MAX + 1e-6, `${v.id}: the deepest dent is ${(most * 100).toFixed(2)} cm`);
    assert.ok(most > 0.02, `${v.id}: and there is a deep one: ${(most * 100).toFixed(2)} cm`);
    assert.ok(moved / n >= 0.05, `${v.id}: ${(100 * moved / n).toFixed(1)} % of the body vertices are dented`);
  }
});

test('dents: they are a function of the place, so vertices that share a place move together and nothing tears', () => {
  const { m, g, n } = worn('modelS', 'burnt', 3.3), P0 = arr(m.geometry, 'position'), P = arr(g, 'position');
  const at = new Map();
  let shared = 0;
  for (let i = 0; i < n; i++) {
    const key = [0, 1, 2].map((k) => P0[i * 3 + k]).join(',');
    const now = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], was = at.get(key);
    if (!was) { at.set(key, now); continue; }
    shared++;
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(was[k] - now[k]) < 1e-6, 'two vertices at ' + key + ' were moved apart');
  }
  assert.ok(shared > 1000, 'the corners of the triangles do share places: ' + shared);
});

test('dents: the box of a wreck can only shrink, and its length and width stay within 2 cm of the whole car', () => {
  for (const v of FLEET) {
    const { m, g, n } = worn(v.id, 'burnt', 9.9), b0 = boxOf(m.geometry, n), b1 = boxOf(g, n);
    for (let k = 0; k < 6; k++) assert.ok(k < 3 ? b1[k] >= b0[k] - 1e-6 : b1[k] <= b0[k] + 1e-6, `${v.id}: the dented box grew on side ${k}`);
    const whole = modelOf(v.id), bw = boxOf(whole.geometry, whole.geometry.attributes.position.count - whole.wheelTris * 3);
    for (const k of [0, 2]) assert.ok((b1[k + 3] - b1[k]) - (bw[k + 3] - bw[k]) <= 0.02, `${v.id}: the wreck is wider than the whole car by more than 2 cm on axis ${k}`);
  }
});

test('soot and rust: the shell of a wreck is rusty low down and blacker on top, and every wreck differs by its place', () => {
  const { m, g, n } = worn('model3', 'burnt', 6.6), K0 = arr(m.geometry, 'color'), K = arr(g, 'color'), S = arr(g, 'surf'), P0 = arr(m.geometry, 'position'), N0 = arr(m.geometry, 'normal');
  let rusty = 0, shell = 0, darker = 0, tops = 0;
  for (let i = 0; i < n; i++) {
    if (Math.abs(S[i * 3] - 0.18) > 0.12 && Math.abs(S[i * 3 + 1] - 0.9) > 0.1) continue;
    shell++;
    if (K[i * 3] > K[i * 3 + 2] * 1.5 && K[i * 3] > K0[i * 3] * 1.1 && P0[i * 3 + 1] < 0.6) rusty++;
    if (N0[i * 3 + 1] > 0.7) { tops++; if (lumaOf(K[i * 3], K[i * 3 + 1], K[i * 3 + 2]) < 0.9 * lumaOf(K0[i * 3], K0[i * 3 + 1], K0[i * 3 + 2])) darker++; }
  }
  assert.ok(shell > 500 && rusty > 20, `rust low down: ${rusty} of ${shell} shell vertices`);
  assert.ok(tops > 50 && darker / tops > 0.25, `soot on top: ${darker} of ${tops} upward faces are darker than the cached shell`);
});

/** A burnt car built up to the stage of the cache: the body builder only (no cabin, no wear yet), in a Car. */
function carOf(id) {
  const v = vehicleOf(id), c = new Car(v, { state: 'burnt', paint: 'char' });
  BODIES[v.look.body](c);
  return c;
}

test('windows: the windows of a wreck are knocked out or left as dark, opaque, cracked shards, and no triangle is added or taken away', () => {
  for (const id of ['model3', 'modelS', 'modelX', 'modelY', 'cyber3', 'badger', 'cybertruck']) {
    const c = carOf(id), before = c.m.pos.length, P0 = c.m.pos.slice();
    const out = breakGlass(c);
    assert.equal(c.m.pos.length, before, id + ': the same number of vertices');
    assert.ok(out.cells > 10, `${id}: glass cells found: ${out.cells}`);
    assert.ok(out.kept >= 3 && out.kept < out.cells, `${id}: some panes are left, some are gone: ${out.kept} of ${out.cells}`);
    // the shards: the triangles whose two last vertices were swapped, turned to face out. Each must face the way its normal does,
    // away from the middle of the car
    let shards = 0, inward = 0;
    const lumas = [];
    const P = c.m.pos, N = c.m.nor, K = c.m.col, S = c.m.surf;
    for (let t = 0; t < P.length / 9; t++) {
      const o = t * 9;
      const same = (a, b) => P[o + a] === P0[o + b] && P[o + a + 1] === P0[o + b + 1] && P[o + a + 2] === P0[o + b + 2];
      if (!(same(0, 0) && same(3, 6) && same(6, 3)) || same(3, 3)) continue;
      shards++;
      const e1 = [P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]], e2 = [P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1;
      assert.ok((n[0] * N[o] + n[1] * N[o + 1] + n[2] * N[o + 2]) / l > 0.5, id + ': a shard faces the way its normal does');
      const cy = (P[o + 1] + P[o + 4] + P[o + 7]) / 3, cz = (P[o + 2] + P[o + 5] + P[o + 8]) / 3;
      if (Math.abs(n[2] / l) > 0.5 && (n[2] / l) * cz < 0) inward++;          // a side pane: its face points away from the centre line
      assert.equal(S[o + 2], 0, id + ': a shard gives no light');
      const luma = lumaOf(K[o], K[o + 1], K[o + 2]);
      assert.ok(luma < 0.12, id + ': a shard is dark and sooty: ' + luma.toFixed(3));
      lumas.push(luma);
      for (const p of [C.glass, C.clear]) assert.ok(!(S[o] === p.metal && S[o + 1] === p.rough), id + ': a shard is not painted with the paint of a pane');
    }
    assert.ok(shards >= out.kept * 1.8 && shards <= out.kept * 2.5, `${id}: about two triangles a kept cell: ${shards} for ${out.kept}`);
    assert.equal(inward, 0, id + ': no shard faces into the cabin');
    // calm: the brightness of the shards stays within a quarter either side of their mean (it was 0.7 to 2.4 times the base, a cracked one twice that)
    const mean = lumas.reduce((t, x) => t + x, 0) / lumas.length;
    assert.ok(Math.max(...lumas) <= mean * 1.25 && Math.min(...lumas) >= mean * 0.75, `${id}: the shards run from ${Math.min(...lumas).toFixed(4)} to ${Math.max(...lumas).toFixed(4)}, the mean ${mean.toFixed(4)}: over +-25 %`);
  }
});

test('windows: a wreck has no panes of glass (the transparent geometry is null) and no vertex is painted with the glass of a whole car', () => {
  for (const v of FLEET) {
    const m = modelOf(v.id, 'burnt'), K = arr(m.geometry, 'color'), S = arr(m.geometry, 'surf'), glass = new THREE.Color(C.glass.color), clear = new THREE.Color(C.clear.color);
    assert.equal(m.glass, null, v.id + ': the windows of a wreck are holes and shards of the body, not panes');
    for (let i = 0; i < K.length / 3; i++) {
      for (const [p, c] of [[C.glass, glass], [C.clear, clear]]) {
        if (S[i * 3] === p.metal && S[i * 3 + 1] === p.rough && Math.abs(K[i * 3] - c.r) < 1e-5 && Math.abs(K[i * 3 + 1] - c.g) < 1e-5) assert.fail(v.id + ': vertex ' + i + ' has the paint of a pane');
      }
    }
  }
});

test('lamps (wreck): melted, glossy and dark, and giving no light at all', () => {
  for (const id of ['model3', 'cyber3', 'roadster17', 'cybertruck', 'semi']) {
    const m = modelOf(id, 'burnt'), K = arr(m.geometry, 'color'), S = arr(m.geometry, 'surf');
    let glossy = 0;
    for (let i = 0; i < K.length / 3; i++) {
      assert.equal(S[i * 3 + 2], 0, id + ': a wreck gives no light (vertex ' + i + ')');
      if (Math.abs(S[i * 3] - 0.12) < 1e-6 && S[i * 3 + 1] < 0.27) { glossy++; assert.ok(lumaOf(K[i * 3], K[i * 3 + 1], K[i * 3 + 2]) < 0.03, id + ': a melted lamp is dark'); }
    }
    assert.ok(glossy > 20, `${id}: its lamps are melted: ${glossy} vertices`);
  }
});

// ------------------------------------------------------------------------------------------------ light
test('bloom: the threshold is one pair of numbers (core/fleet BLOOM_THRESHOLD) that the grade of the renderer sets, and the render layer has no copy of it', () => {
  assert.deepEqual(BLOOM_THRESHOLD, { day: 3.0, night: 1.2 }, 'the numbers the lamps were tuned against: 3.0 under the sun, 1.2 on a night atmosphere');
  // GameRenderer._applyGrade on a stand-in of the renderer: what it puts into the bloom pass for each atmosphere
  const thresholdOf = (atm) => {
    const self = { atm, grade: { uniforms: { saturation: { value: 0 }, contrast: { value: 0 }, vignette: { value: 0 }, tint: { value: new THREE.Vector3() } } }, bloom: { threshold: -1 }, rays: null };
    GameRenderer.prototype._applyGrade.call(self);
    return self.bloom.threshold;
  };
  assert.equal(thresholdOf(ATMOSPHERES.night), BLOOM_THRESHOLD.night, 'a night atmosphere');
  for (const id of Object.keys(ATMOSPHERES)) if (id !== 'night') assert.equal(thresholdOf(ATMOSPHERES[id]), BLOOM_THRESHOLD.day, id + ' is a day atmosphere');
  assert.equal(LAMPS.bloom, undefined, 'the lamp block does not keep a copy');
  // the render layer does not reach into world/fleet for it, and does not spell the numbers itself
  const pipeline = fs.readFileSync(new URL('../../src/render/pipeline.js', import.meta.url), 'utf8');
  // an import is what is looked for: a comment may name the fleet's files (the renderer's safe step says which hook of fleetGlass it swaps)
  assert.ok(!/(from|import\()\s*['"][^'"]*world\/fleet/.test(pipeline), 'render does not import the fleet');
  assert.ok(!/\? 1\.2 : 3\.0|UnrealBloomPass\([^;]*, 3\.0\)/.test(pipeline), 'no threshold of its own in pipeline.js');
});

test('lamps: the head lamps, tail lamps and indicators pass the bloom of a night atmosphere and not the one of the day', () => {
  const NIGHT = BLOOM_THRESHOLD.night, DAY = BLOOM_THRESHOLD.day;
  for (const k of ['head', 'tail', 'amber']) {
    const luma = lampLuma(LAMPS[k]);
    assert.ok(luma > NIGHT * 1.25, `${k}: ${luma.toFixed(2)} clears the night threshold ${NIGHT} with a margin`);
    assert.ok(luma < DAY * 0.8, `${k}: ${luma.toFixed(2)} stays under the day threshold ${DAY}`);
    assert.equal(C[k].glow, LAMPS[k].glow, k + ': the palette takes its number from the block');
    assert.equal(C[k].color, LAMPS[k].color);
    assert.equal(burnt(C[k]).glow, 0, k + ': a burnt lamp is out');
  }
  assert.ok(lampLuma(LAMPS.tailDim) < NIGHT / 10, 'a lamp that is off is far under it');
  assert.ok(lampLuma(LAMPS.tail) > 8 * 0.19, 'the tail lamps were at 0.19, under the night threshold, before this task');
});

test('lamps: every whole model glows at the back and in front, and every glowing vertex is between the two thresholds (no bloom needed on low)', () => {
  for (const v of FLEET) {
    const m = modelOf(v.id), K = arr(m.geometry, 'color'), S = arr(m.geometry, 'surf'), P = arr(m.geometry, 'position');
    let front = 0, back = 0, lo = Infinity, hi = 0;
    for (let i = 0; i < K.length / 3; i++) {
      if (!(S[i * 3 + 2] > 0)) continue;
      const luma = lumaOf(K[i * 3], K[i * 3 + 1], K[i * 3 + 2]) * S[i * 3 + 2];
      lo = Math.min(lo, luma); hi = Math.max(hi, luma);
      if (P[i * 3] > 0) front++; else back++;
    }
    assert.ok(back > 10, `${v.id}: tail lamps: ${back}`);
    assert.ok(front > 10, `${v.id}: head lamps: ${front}`);
    assert.ok(lo > BLOOM_THRESHOLD.night * 1.25, `${v.id}: the dimmest lamp vertex ${lo.toFixed(2)} clears the night threshold`);
    assert.ok(hi < BLOOM_THRESHOLD.day, `${v.id}: the brightest ${hi.toFixed(2)} is under the day threshold`);
  }
});

// ------------------------------------------------------------------------------------------------ in the world
const placed = (id, o) => { const w = standIn(); buildVehicle(w, id, o); return w.batches.get(w.m.fleetBody)[0]; };

test('buildVehicle: a vehicle is worn by the seed of its place (o.seed, else x * 7.13 + z * 3.71), the cached model is not', () => {
  const o = { paint: 'white', yaw: 0 }, was = snapshot(modelOf('model3', 'parked', 'white').geometry);
  const a = placed('model3', { ...o, x: 5, z: 7 }), b = placed('model3', { ...o, x: 5, z: 7 }), c = placed('model3', { ...o, x: -31, z: 12 });
  const n = a.attributes.position.count - modelOf('model3', 'parked', 'white').wheelTris * 3;
  assert.ok(sameArrays(arr(a, 'color'), arr(b, 'color')), 'a place is worn the same way every time');
  assert.ok(differing(a, c, 'surf', n, 3) > 0.05, 'two places are not: ' + differing(a, c, 'surf', n, 3));
  const d = placed('model3', { ...o, x: 99, z: 1, seed: 5 * 7.13 + 7 * 3.71 }), e = placed('model3', { ...o, x: 5, z: 7 });
  assert.ok(sameArrays(arr(d, 'color'), arr(e, 'color')), 'o.seed is the seed of the place: the coordinates only give it when it is not there');
  const after = snapshot(modelOf('model3', 'parked', 'white').geometry);
  was.forEach((x, i) => assert.ok(sameArrays(x, after[i]), 'the cache keeps the model unworn (attribute ' + i + ')'));
  const f = placed('modelY', { x: 3, z: 3, state: 'burnt' }), g = placed('modelY', { x: 30, z: -8, state: 'burnt' });
  assert.ok(differing(f, g, 'position', f.attributes.position.count - modelOf('modelY', 'burnt').wheelTris * 3) > 0.03, 'two wrecks are dented in different places');
});

test('buildVehicle: the wheels of a placed vehicle are the wheels of the model, the wear does not reach them', () => {
  for (const state of ['parked', 'burnt', 'wrecked']) {
    const m = modelOf('cybertruck', state), a = placed('cybertruck', { x: 0, z: 0, yaw: 0, state, paint: 'steel' });
    const first = (m.geometry.attributes.position.count - m.wheelTris * 3);
    for (const name of ['color', 'surf']) for (let j = first * 3; j < arr(a, name).length; j++) if (arr(a, name)[j] !== arr(m.geometry, name)[j]) assert.fail(state + ': a wheel vertex was worn');
    for (let j = first * 3; j < arr(a, 'position').length; j++) if (Math.abs(arr(a, 'position')[j] - arr(m.geometry, 'position')[j]) > 1e-6) assert.fail(state + ': a wheel moved');
  }
});

// ------------------------------------------------------------------------------------------------ the roof of a wreck
/** The nearest face that looks at a ray going down from above, as {t, i}: the distance and the index of the triangle (i * 9 in the position array), or null. */
function downHit(g, x, z) {
  const P = g.attributes.position.array, o = [x, 6, z], d = [0, -1, 0];
  let best = null;
  for (let i = 0; i + 8 < P.length; i += 9) {
    const e1 = [P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]], e2 = [P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2]];
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (det < 1e-12) continue;                                   // a face that looks away from the ray
    const s = [o[0] - P[i], o[1] - P[i + 1], o[2] - P[i + 2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
    if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    if (t > 0 && (!best || t < best.t)) best = { t, i: i / 3, y: o[1] - t };
  }
  return best;
}

test('roof: the glass roof of a wreck is sooty metal, not a hole: a ray from above meets a dark, rough surface of the burnt paint at the height of the glass', () => {
  let tried = 0;
  for (const id of ['roadster17', 'roadster26', 'model3', 'modelS', 'modelY']) {
    // the roof is where the body builder puts it (zones: from roofR to roofF, glass), the glass of the whole model says how high it was
    const z = carOf(id).def.zones, whole_ = modelOf(id), wreck = modelOf(id, 'burnt'), hw = vehicleOf(id).width / 2;
    assert.ok(z.roof === undefined || z.roof === 'glass', id + ' has a glass roof');
    const x0 = z.roofR + 0.04, x1 = z.roofF - 0.04;
    assert.ok(x1 - x0 > 0.2, `${id}: a roof of ${(x1 - x0).toFixed(2)} m`);
    const K = wreck.geometry.attributes.color.array, S = wreck.geometry.attributes.surf.array;
    for (let k = 0; k < 4; k++) for (const zz of [0, hw * 0.25, -hw * 0.25]) {
      const x = x0 + ((x1 - x0) * k) / 3, g = downHit(whole_.glass, x, zz), h = downHit(wreck.geometry, x, zz);
      assert.ok(g, `${id}: the glass of the whole model is under a ray at (${x.toFixed(2)}, ${zz.toFixed(2)})`);
      assert.ok(h, `${id}: a ray at (${x.toFixed(2)}, ${zz.toFixed(2)}) falls through the roof of the wreck`);
      assert.ok(Math.abs(h.y - g.y) < 0.08, `${id}: the ray at (${x.toFixed(2)}, ${zz.toFixed(2)}) meets a surface at ${h.y.toFixed(2)}, the glass was at ${g.y.toFixed(2)}`);
      const l = lumaOf(K[h.i * 3], K[h.i * 3 + 1], K[h.i * 3 + 2]);
      assert.ok(l > 0.015 && l < 0.12 && S[h.i * 3 + 1] >= 0.5 && S[h.i * 3 + 2] === 0, `${id}: the roof is sooty metal: luma ${l.toFixed(3)}, roughness ${S[h.i * 3 + 1]}`);
      tried++;
    }
  }
  assert.equal(tried, 60);
});

// ------------------------------------------------------------------------------------------------ a wreck that has not burnt (wave 18, task 05)
/** A worn clone of a wreck that has not burnt, with the panes of glass that are left of it in `also`, as set.js buildVehicle puts them. */
function wornWreck(id, seed) {
  const paint = paintOf(id, 'wrecked'), m = modelOf(id, 'wrecked', paint), g = m.geometry.clone(), glass = m.glass ? m.glass.clone() : null;
  wearInstance(g, seed, { id, state: 'wrecked', paint, wheelTris: m.wheelTris, arches: m.arches, also: glass ? [glass] : [] });
  return { m, g, glass, n: g.attributes.position.count - m.wheelTris * 3 };
}

test('dents (wrecked): the deepest of a wreck that has not burnt is 4 to 6 cm, on at least 5 % of its body, the wheels stay, the normals stay unit vectors', () => {
  assert.equal(DENT_MAX, 0.04, 'the burnt shell: 4 cm, as it was');
  assert.equal(DENT_MAX_WRECKED, 0.06, 'a wreck that was hit: up to 6 cm');
  for (const v of FLEET) {
    for (const seed of [17.25, 3.3, 9.9]) {
      const { m, g, n } = wornWreck(v.id, seed), P0 = arr(m.geometry, 'position'), P = arr(g, 'position'), N = arr(g, 'normal');
      let moved = 0, most = 0;
      for (let i = 0; i < n; i++) {
        const d = Math.hypot(P[i * 3] - P0[i * 3], P[i * 3 + 1] - P0[i * 3 + 1], P[i * 3 + 2] - P0[i * 3 + 2]);
        if (d > 5e-4) moved++;
        if (d > most) most = d;
        const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
        if (!(Math.abs(l - 1) < 1e-4)) assert.fail(`${v.id}: the normal of vertex ${i} has the length ${l}`);
      }
      assert.ok(most <= DENT_MAX_WRECKED + 1e-6, `${v.id} at ${seed}: the deepest dent is ${(most * 100).toFixed(2)} cm`);
      assert.ok(most >= 0.04, `${v.id} at ${seed}: and there is a deep one: ${(most * 100).toFixed(2)} cm`);
      assert.ok(moved / n >= 0.05, `${v.id} at ${seed}: ${(100 * moved / n).toFixed(1)} % of the body vertices are dented`);
      for (let i = n * 3; i < P.length; i++) if (P[i] !== P0[i]) assert.fail(v.id + ': a wheel vertex moved');
    }
  }
});

test('dents (wrecked): the panes that are left are pressed in with the frame they stand in: the same hollows, by place, so no pane floats off its frame', () => {
  for (const id of ['model3', 'modelY', 'cybertruck']) {
    const { m, g, glass, n } = wornWreck(id, 12.5);
    const body0 = arr(m.geometry, 'position'), glass0 = arr(m.glass, 'position'), body1 = arr(g, 'position'), glass1 = arr(glass, 'position');
    const at = new Map();
    for (let i = 0; i < n; i++) at.set([0, 1, 2].map((k) => body0[i * 3 + k]).join(','), [body1[i * 3], body1[i * 3 + 1], body1[i * 3 + 2]]);
    let shared = 0, movedGlass = 0, most = 0;
    for (let i = 0; i < glass0.length / 3; i++) {
      const moved = Math.hypot(glass1[i * 3] - glass0[i * 3], glass1[i * 3 + 1] - glass0[i * 3 + 1], glass1[i * 3 + 2] - glass0[i * 3 + 2]);
      if (moved > 5e-4) movedGlass++;
      most = Math.max(most, moved);
      const frame = at.get([0, 1, 2].map((k) => glass0[i * 3 + k]).join(','));
      if (!frame) continue;
      shared++;
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(frame[k] - glass1[i * 3 + k]) < 1e-6, `${id}: a pane and its frame at the same place were moved apart`);
    }
    assert.ok(shared > 20, `${id}: the panes and the body share places: ${shared}`);
    assert.ok(movedGlass > 0 && most <= DENT_MAX_WRECKED + 1e-6, `${id}: some panes are dented (${movedGlass} vertices), by 6 cm at the most (${(most * 100).toFixed(2)})`);
    const l = arr(glass, 'normal');
    for (let i = 0; i < l.length; i += 3) assert.ok(Math.abs(Math.hypot(l[i], l[i + 1], l[i + 2]) - 1) < 1e-4, id + ': the normals of the panes stay unit vectors');
  }
});

test('scuffs (wrecked): a wreck that has not burnt is worn as a whole car is, dirt and scuffs, and not sooty on top, not rusty', () => {
  for (const id of ['model3', 'modelX', 'badger']) {
    const paint = paintOf(id, 'wrecked'), a = worn(id, 'wrecked', 21.3, paint), b = worn(id, 'parked', 21.3, paint);
    const K0 = arr(a.m.geometry, 'color'), Ka = arr(a.g, 'color'), Kb = arr(b.g, 'color');
    let ca = 0, cb = 0;
    for (let i = 0; i < a.n; i++) {
      if (Math.abs(Ka[i * 3] - K0[i * 3]) + Math.abs(Ka[i * 3 + 1] - K0[i * 3 + 1]) + Math.abs(Ka[i * 3 + 2] - K0[i * 3 + 2]) > 0.02) ca++;
      if (Math.abs(Kb[i * 3] - K0[i * 3]) + Math.abs(Kb[i * 3 + 1] - K0[i * 3 + 1]) + Math.abs(Kb[i * 3 + 2] - K0[i * 3 + 2]) > 0.02) cb++;
    }
    assert.ok(ca > cb * 0.75, `${id}: ${ca} vertices of the wreck are worn in colour (dirt and scuffs), ${cb} of the whole car (it sits lower, so its arches and sills are not the same cells)`);
    assert.ok(ca > 500, id + ': and it is a good many: ' + ca);
    // the top is not sooty: what faces up is as bright as the paint of the model, as on a whole car
    const body = bodyVertices(a.m, a.n, paint), N = arr(a.g, 'normal'), P = arr(a.g, 'position');
    const high = body.filter((i) => N[i * 3 + 1] > 0.8 && P[i * 3 + 1] > 0.85);       // the bonnet and the roof, not the top of a wing over its wheel
    const luma = (A, i) => lumaOf(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]);
    assert.ok(high.length > 20, id + ': a bonnet or roof: ' + high.length);
    assert.ok(high.reduce((s, i) => s + luma(Ka, i) / luma(K0, i), 0) / high.length > 0.97, id + ': the top of the wreck keeps its paint');
  }
});

test('buildVehicle: a wreck that has not burnt is worn by the seed of its place like the others: the same seed the same dents, the panes with it, the cache untouched', () => {
  const o = { paint: 'white', yaw: 0, state: 'wrecked' }, was = snapshot(modelOf('model3', 'wrecked', 'white').geometry), g0 = snapshot(modelOf('model3', 'wrecked', 'white').glass);
  const w1 = standIn(), w2 = standIn(), w3 = standIn();
  buildVehicle(w1, 'model3', { ...o, x: 5, z: 7 }); buildVehicle(w2, 'model3', { ...o, x: 5, z: 7 }); buildVehicle(w3, 'model3', { ...o, x: -31, z: 12 });
  const body = (w) => w.batches.get(w.m.fleetBody)[0], glass = (w) => w.batches.get(w.m.fleetGlass)[0];
  assert.ok(sameArrays(arr(body(w1), 'position'), arr(body(w2), 'position')), 'a place is dented the same way every time');
  assert.ok(sameArrays(arr(glass(w1), 'position'), arr(glass(w2), 'position')), 'and so are its panes');
  assert.ok(!sameArrays(arr(body(w1), 'color'), arr(body(w3), 'color')), 'two places are not');
  const after = snapshot(modelOf('model3', 'wrecked', 'white').geometry), g1 = snapshot(modelOf('model3', 'wrecked', 'white').glass);
  was.forEach((x, i) => assert.ok(sameArrays(x, after[i]), 'the cache keeps the wreck as it was (attribute ' + i + ')'));
  g0.forEach((x, i) => assert.ok(sameArrays(x, g1[i]), 'and its glass (attribute ' + i + ')'));
});
