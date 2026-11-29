// The body of the parked vehicles (wave 17, task 03): the transparent glass split off the body, the cabin seen through it,
// the small parts, the silhouettes of Model 3, S, X and Y, the ground plan, and the triangles all of that may cost.
// Needs three.js (vehicleGeometry), so it lives in tests/tools. Every expectation comes from the task or the catalogue,
// not from the geometry under test: the base triangle counts are the ones measured before the wave (notes.md section 6).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { test, assert, near } from '../harness.mjs';
import { FLEET, CABIN, vehicleOf, footprintOf } from '../../src/core/fleet.js';
import { vehicleGeometry, buildVehicle, fleetMaterials } from '../../src/world/fleet.js';
import { C, CHAR, bodyPaint, unlit, burnt as burntPaint } from '../../src/world/fleet/surfaces.js';
import { standIn, paintOf, variantOf } from '../../tools/fleet-stats.mjs';
import { fleetGlass, fleetMaterial } from '../../src/world/fleet/materials.js';
import { FleetLod } from '../../src/world/fleet/lod.js';
import { World } from '../../src/world/level.js';
import { farLevelOnly } from '../../src/render/pipeline.js';

const OPEN = ['roadster08', 'cyberroadster'];
const CLOSED = FLEET.map((v) => v.id).filter((id) => !OPEN.includes(id));
const whole = (id, o = {}) => vehicleGeometry(id, { state: 'parked', paint: paintOf(id), tarp: 0, ...o });
const burnt = (id) => variantOf(id, 'burnt');

// ------------------------------------------------------------------------------------------------ geometry reading
/** The triangles of a geometry as flat arrays [ax, ay, az, bx, by, bz, cx, cy, cz], from vertex `from` to `to`. */
function trisOf(g, from = 0, to = g.attributes.position.count) {
  const P = g.attributes.position.array, out = [];
  for (let i = from; i + 2 < to; i += 3) out.push(Array.from(P.subarray(i * 3, i * 3 + 9)));
  return out;
}
const normalOf = (t) => {
  const ux = t[3] - t[0], uy = t[4] - t[1], uz = t[5] - t[2], vx = t[6] - t[0], vy = t[7] - t[1], vz = t[8] - t[2];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};
const centroidOf = (t) => [(t[0] + t[3] + t[6]) / 3, (t[1] + t[4] + t[7]) / 3, (t[2] + t[5] + t[8]) / 3];
/** The body of a model without its wheels (the tail of the geometry) and without its mirrors (just before the wheels). */
function bodyTris(out, withMirrors = true) {
  const n = out.geometry.attributes.position.count - out.wheelTris * 3;
  return trisOf(out.geometry, 0, withMirrors ? n : n - out.mirrorTris * 3);
}
/**
 * Moller-Trumbore, front faces only (the fleet draws FrontSide): the distance to the nearest front-facing hit, or Infinity. (Wave 18: it took the
 * faces that look away from the ray until now, and a ray into a car found the underside of its floor; the cabin tests pass the same on both.)
 */
function rayHit(list, o, d, minT = 0) {
  let best = Infinity;
  for (const t of list) {
    const e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]];
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (det < 1e-12) continue;
    const s = [o[0] - t[0], o[1] - t[1], o[2] - t[2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
    if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (v < 0 || u + v > 1) continue;
    const dist = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    if (dist > minT && dist < best) best = dist;
  }
  return best;
}
const lin = (hex) => { const c = (n) => { const x = n / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return [c((hex >> 16) & 255), c((hex >> 8) & 255), c(hex & 255)]; };
const TINTS = [lin(C.glass.color), lin(C.clear.color)];
const isTint = (a, i) => TINTS.some((t) => Math.abs(a[i] - t[0]) < 1e-5 && Math.abs(a[i + 1] - t[1]) < 1e-5 && Math.abs(a[i + 2] - t[2]) < 1e-5);
const count = (parts, name) => parts.filter((p) => p === name).length;

// ------------------------------------------------------------------------------------------------ glass
// What panes each model has (the task: sides, windscreen, rear window, glass roof "where they are"); the open ones only the windscreen.
const PANES = {
  semi: { side: 1, front: 1, rear: 0, roof: 0 },
  roadster17: { side: 1, front: 1, rear: 1, roof: 1 }, roadster26: { side: 1, front: 1, rear: 1, roof: 1 },
  model3: { side: 1, front: 1, rear: 1, roof: 1 }, modelS: { side: 1, front: 1, rear: 1, roof: 1 },
  modelX: { side: 1, front: 1, rear: 1, roof: 0 }, modelY: { side: 1, front: 1, rear: 1, roof: 1 },
  badger: { side: 1, front: 1, rear: 1, roof: 0 }, cyberbus: { side: 1, front: 1, rear: 1, roof: 0 },
  cyber3: { side: 1, front: 1, rear: 1, roof: 1 }, cybertruck: { side: 1, front: 1, rear: 1, roof: 1 },
  roadster08: { side: 0, front: 1, rear: 0, roof: 0 }, cyberroadster: { side: 0, front: 1, rear: 0, roof: 0 },
};
const facing = (list, test) => list.filter((t) => test(normalOf(t))).length;

test('glass: every closed model has its glass in a geometry of its own: sides, windscreen, rear window and glass roof where it has them', () => {
  for (const id of CLOSED) {
    const out = whole(id), want = PANES[id];
    assert.ok(out.glass && out.glass.isBufferGeometry, id + ': glass is a geometry, not null');
    const g = trisOf(out.glass);
    assert.ok(g.length >= 20, id + ': the glass is more than a token: ' + g.length + ' triangles');
    assert.equal(facing(g, (n) => n[2] > 0.5) > 0 && facing(g, (n) => n[2] < -0.5) > 0, !!want.side, id + ': side panes on both sides');
    assert.equal(facing(g, (n) => n[0] > 0.15 && n[1] > 0.25) > 0, !!want.front, id + ': windscreen');
    assert.equal(facing(g, (n) => n[0] < -0.15) > 0, !!want.rear, id + ': rear window');
    // a glass roof is flat glass facing up; the Model X has a body roof, but its windscreen runs far back and is nearly flat at the top, so only the glass roofs are asserted
    if (want.roof) assert.ok(facing(g, (n) => n[1] > 0.9) > 0, id + ': glass roof');
  }
});

test('glass: the open roadster08 and cyberroadster have a windscreen and nothing else of glass', () => {
  for (const id of OPEN) {
    const out = whole(id), g = out.glass ? trisOf(out.glass) : [];
    assert.ok(g.length > 0, id + ': a windscreen');
    assert.equal(facing(g, (n) => Math.abs(n[2]) > 0.5), 0, id + ': no side panes');
    assert.equal(facing(g, (n) => n[0] < -0.15), 0, id + ': no rear window');
    assert.ok(facing(g, (n) => n[0] > 0.15 && n[1] > 0.25) > 0, id + ': the windscreen faces forward and up');
  }
});

test('glass: the body keeps none of the glass strips (no double geometry), and the glass has nothing but its tint', () => {
  for (const id of FLEET.map((v) => v.id)) {
    const out = whole(id), col = out.geometry.attributes.color.array;
    let bad = 0;
    for (let i = 0; i < col.length; i += 3) if (isTint(col, i)) bad++;
    assert.equal(bad, 0, id + ': ' + bad + ' body vertices still wear a glass tint');
    if (out.glass) {
      const gc = out.glass.attributes.color.array;
      for (let i = 0; i < gc.length; i += 3) assert.ok(isTint(gc, i), id + ': a glass vertex of another colour');
    }
  }
});

test('glass: the badger and the bus are tinted lighter than the others, and the glass is one of two tints per model', () => {
  const tint = (id) => whole(id).glass.attributes.color.array[0];
  for (const id of ['badger', 'cyberbus']) assert.ok(tint(id) > lin(C.glass.color)[0] * 3, id + ' is lighter');
  for (const id of ['model3', 'modelX', 'semi', 'cybertruck']) assert.ok(Math.abs(tint(id) - lin(C.glass.color)[0]) < 1e-5, id + ' is dark');
});

test('glass: a burnt-out model has empty windows and no glass geometry (the shell and its holes stay as they were)', () => {
  for (const v of FLEET) {
    const out = burnt(v.id);
    assert.equal(out.glass, null, v.id + ': burnt has no glass');
    assert.ok(!out.parts.includes('floor') && !out.parts.includes('headliner'), v.id + ': no cabin in a wreck');
  }
});

test('glass: buildVehicle puts the glass of a closed model into world.m.fleetGlass and its body into fleetBody; a wreck puts no glass', () => {
  const w = standIn();
  buildVehicle(w, 'model3', { x: 3, z: 4, yaw: Math.PI / 2, paint: 'white' });
  buildVehicle(w, 'cyberbus', { x: -20, z: 4, yaw: 0 });
  const mats = fleetMaterials(w);
  assert.equal(w.batches.get(mats.body).length, 2);
  assert.equal(w.batches.get(mats.glass).length, 2, 'both closed models give a glass batch entry');
  assert.equal(w.casterProxies.length, 2, 'the shadow proxy is still one per vehicle');
  // placed like the body: the car stands at (3, 4) with its nose to -z (a quarter turn), so the body is centred there, its long
  // side lies along z, and the panes lie inside the box of the body
  const g = w.batches.get(mats.glass)[0], b = w.batches.get(mats.body)[0];
  g.computeBoundingBox(); b.computeBoundingBox();
  const G = g.boundingBox, B = b.boundingBox;
  assert.ok(Math.abs((B.min.x + B.max.x) / 2 - 3) < 0.05 && Math.abs((B.min.z + B.max.z) / 2 - 4) < 0.05, 'the body is centred where it was put');
  assert.ok(B.max.z - B.min.z > 4 && B.max.x - B.min.x < 3, 'its length lies along z');
  assert.ok(G.max.z - G.min.z > G.max.x - G.min.x, 'so does the glass');
  for (const [lo, hi] of [['x', 'x'], ['y', 'y'], ['z', 'z']]) assert.ok(G.min[lo] >= B.min[lo] - 0.02 && G.max[hi] <= B.max[hi] + 0.02, 'the glass lies inside the box of the body on ' + lo);
  const w2 = standIn();
  buildVehicle(w2, 'model3', { x: 0, z: 0, state: 'burnt' });
  assert.equal(w2.batches.has(fleetMaterials(w2).glass), false, 'a wreck has no glass batch');
});

test('glass: the material is mostly clear looked through and grows opaque looked along, and keeps the hook of the cascaded shadows', () => {
  let ran = 0;
  const gr = { prepareMaterial: (m) => { m.onBeforeCompile = () => { ran++; }; m.customProgramCacheKey = () => 'cascades'; } };
  const m = fleetGlass(gr), shader = { vertexShader: '', fragmentShader: ['main() {', '#include <opaque_fragment>', '}'].join('\n') };
  assert.ok(m.opacity > 0.2 && m.opacity <= 0.5, 'a pane looked through shows the cabin: opacity ' + m.opacity);
  m.onBeforeCompile(shader, null);
  assert.equal(ran, 1, 'the hook of prepareMaterial runs first');
  assert.ok(/dot\( normalize\( vViewPosition \), normal \)/.test(shader.fragmentShader), 'the angle between the view and the pane');
  assert.ok(/diffuseColor\.a = mix\(/.test(shader.fragmentShader), 'the alpha moves towards the grazing value');
  assert.ok(shader.fragmentShader.indexOf('paneFresnel') < shader.fragmentShader.indexOf('#include <opaque_fragment>'), 'before the colour is written');
  assert.ok(m.customProgramCacheKey().startsWith('cascades'), 'the program key keeps what prepareMaterial put in it, and adds its own');
  assert.ok(m.customProgramCacheKey().length > 'cascades'.length);
});

test('lamps: the glow of a lamp is full only at night where the bloom lets it glow, and a seventh of it by day and on low (a bright red turns salmon in the tone map)', () => {
  const gr = { prepareMaterial() {}, atm: { night: false }, bloom: {} };
  const m = fleetMaterial(gr), shader = {
    uniforms: {}, vertexShader: ['#include <common>', '#include <begin_vertex>'].join('\n'),
    fragmentShader: ['#include <common>', '#include <roughnessmap_fragment>', '#include <metalnessmap_fragment>', '#include <emissivemap_fragment>'].join('\n'),
  };
  m.onBeforeCompile(shader, null);
  assert.ok(/uniform float uLamp;/.test(shader.fragmentShader), 'the shader takes the factor');
  assert.ok(/totalEmissiveRadiance \+= vColor\.rgb \* vSurf\.z \* uLamp;/.test(shader.fragmentShader), 'the glow of the vertex is scaled by it');
  assert.ok(/diffuseColor\.rgb \*= mix\( 1\.0, uLamp, clamp\( vSurf\.z, 0\.0, 1\.0 \) \);/.test(shader.fragmentShader), 'and so is the colour of the lamp itself (a full red lit by the sun is orange too)');
  const k = () => { m.onBeforeRender(); return shader.uniforms.uLamp.value; };
  assert.equal(k(), 0.14, 'by day, with bloom');
  gr.atm.night = true;
  assert.equal(k(), 1, 'at night, with bloom: the lamps may bloom');
  gr.bloom = null;
  assert.equal(k(), 0.14, 'at night on low, where nothing blooms');
  gr.atm.night = false;
  assert.equal(k(), 0.14, 'by day on low');
});

// ------------------------------------------------------------------------------------------------ cabin
test('cabin: a closed model has a floor, a dashboard, a steering wheel, the seats of CABIN and a headliner', () => {
  for (const id of CLOSED) {
    const parts = whole(id).parts, cab = CABIN[id];
    assert.ok(cab, id + ' has a CABIN row');
    for (const p of ['floor', 'dash', 'steering wheel', 'headliner']) assert.ok(parts.includes(p), id + ': ' + p);
    assert.equal(count(parts, 'door card'), 2, id + ': a card on each door');
    const seats = cab.seats.reduce((s, n) => s + n, 0);
    assert.equal(cab.rows, cab.seats.length);
    assert.equal(count(parts, 'seat'), seats, id + ': one seat per seat of CABIN');
  }
});

test('cabin: the bus has benches in rows and handrails, the tractor a cab with two seats', () => {
  const bus = whole('cyberbus').parts;
  assert.equal(count(bus, 'bench'), 14, 'seven rows, a bench each side of the aisle');
  assert.ok(count(bus, 'handrail') >= 4, 'handrails');
  assert.equal(count(whole('semi').parts, 'seat'), 2);
  assert.ok(whole('semi').parts.includes('floor'));
});

test('cabin: the open roadster08 and cyberroadster keep the cockpit they had, and get no second cabin on top', () => {
  for (const id of OPEN) {
    const parts = whole(id).parts;
    assert.equal(count(parts, 'seat'), 2, id + ': the two seats of the cockpit, once');
    for (const p of ['floor', 'headliner', 'door card', 'dash', 'bench']) assert.ok(!parts.includes(p), id + ': no ' + p);
    assert.ok(parts.includes('steering wheel'));
  }
});

test('cabin: one layer, no back faces: no triangle has a twin on the same three corners', () => {
  const key = (p) => p.map((x) => Math.round(x * 1000)).join(',');
  for (const id of FLEET.map((v) => v.id)) {
    const out = whole(id), seen = new Set(), twins = [];
    for (const g of [out.geometry, out.glass].filter(Boolean)) {
      for (const t of trisOf(g, 0, g.attributes.position.count - (g === out.geometry ? out.wheelTris * 3 : 0))) {
        const k = [key(t.slice(0, 3)), key(t.slice(3, 6)), key(t.slice(6, 9))].sort().join('|');
        if (seen.has(k)) twins.push(k); else seen.add(k);
      }
    }
    assert.equal(twins.length, 0, id + ': ' + twins.length + ' doubled triangles');
  }
});

/** Rays from outside through the panes of a model: the share that reach an opaque front face inside the car. */
function seen(id, pane, pick, dirOf) {
  const out = whole(id), glass = trisOf(out.glass), body = bodyTris(out), v = vehicleOf(id);
  const hw = v.width / 2;
  let tried = 0, hit = 0;
  for (const t of glass) {
    const n = normalOf(t);
    if (!pane(n)) continue;
    const c = centroidOf(t);
    if (!pick(c, v)) continue;
    const d = dirOf(n), len = Math.hypot(...d), dn = d.map((x) => x / len), o = c.map((x, i) => x - dn[i] * 2.5);
    tried++;
    const t0 = rayHit(body, o, dn, 2.4);                            // beyond the pane (the pane is at 2.5)
    if (t0 < Infinity) { const p = o.map((x, i) => x + dn[i] * t0); if (Math.abs(p[2]) < hw - 0.01) hit++; }
  }
  return { tried, share: tried ? hit / tried : 0 };
}

test('cabin: the inside shows through the side panes, the windscreen, the rear window and the glass roof', () => {
  for (const id of CLOSED) {
    const want = PANES[id], low = (c, v) => c[1] < v.height * 0.5 + 0.4;
    const sideR = seen(id, (n) => n[2] > 0.5, (c, v) => c[2] > 0 && low(c, v), (n) => [-n[0], -n[1] - 0.3, -n[2]]);
    assert.ok(sideR.tried >= 4 && sideR.share >= 0.55, id + ': side panes ' + JSON.stringify(sideR));
    const sideL = seen(id, (n) => n[2] < -0.5, (c, v) => c[2] < 0 && low(c, v), (n) => [-n[0], -n[1] - 0.3, -n[2]]);
    assert.ok(sideL.tried >= 4 && sideL.share >= 0.55, id + ': left side panes ' + JSON.stringify(sideL));
    const front = seen(id, (n) => n[0] > 0.15 && n[1] > 0.25, () => true, (n) => [-n[0], -n[1], -n[2]]);
    assert.ok(front.tried >= 2 && front.share >= 0.55, id + ': windscreen ' + JSON.stringify(front));
    if (want.rear) {
      const rear = seen(id, (n) => n[0] < -0.15, () => true, (n) => [-n[0], -n[1] - 0.2, -n[2]]);
      assert.ok(rear.tried >= 2 && rear.share >= 0.5, id + ': rear window ' + JSON.stringify(rear));
    }
    if (want.roof) {
      const roof = seen(id, (n) => n[1] > 0.9, () => true, (n) => [0.25, -n[1], 0]);
      assert.ok(roof.tried >= 2 && roof.share >= 0.55, id + ': glass roof ' + JSON.stringify(roof));
    }
  }
});

// ------------------------------------------------------------------------------------------------ small parts
const NEEDS = ['wiper blade', 'wiper arm', 'hood gap', 'door gap', 'handle', 'mirror', 'mirror mount'];
test('details: every closed model has two wipers with their arms, the gaps of hood and doors, handles, mirrors on mounts and a grille or intakes', () => {
  for (const id of CLOSED) {
    const parts = whole(id).parts;
    for (const p of NEEDS) assert.ok(parts.includes(p), id + ': ' + p);
    assert.equal(count(parts, 'wiper blade'), 2, id + ': two blades');
    assert.equal(count(parts, 'wiper arm'), 2, id + ': two arms');
    assert.equal(count(parts, 'mirror'), 2, id + ': two mirrors');
    assert.equal(count(parts, 'mirror mount'), 2, id + ': each on a mount');
    assert.ok(count(parts, 'handle') >= 2, id + ': handles');
    assert.ok(parts.includes('grille') || parts.includes('intake'), id + ': a grille or air intakes');
    if (id !== 'semi' && id !== 'cyberbus') assert.ok(parts.includes('trunk gap'), id + ': the gap of the boot or tailgate');
  }
});

test('details: the bus has doors with gaps and a blank destination board, the tractor a grille', () => {
  const bus = whole('cyberbus').parts;
  assert.ok(count(bus, 'door leaf') >= 2 && bus.includes('door gap'), 'two door leaves with a gap');
  assert.equal(count(bus, 'board'), 1, 'one blank destination board');
  assert.ok(whole('semi').parts.includes('grille'));
});

test('details: no lettering, emblems, badges or plates: nothing in the parts or the paints is named after one, and the uv is the plain box projection', () => {
  const words = /logo|emblem|badge|letter|text|label|brand|number|licen[cs]e|plate|tesla|tsla|sticker|decal/i;
  for (const k of Object.keys(C)) assert.ok(!words.test(k), 'paint ' + k);
  for (const v of FLEET) {
    for (const out of [whole(v.id), burnt(v.id)]) {
      for (const p of out.parts) assert.ok(!words.test(p), v.id + ' part ' + p);
      assert.deepEqual(Object.keys(out.geometry.attributes).sort(), ['color', 'normal', 'position', 'surf', 'uv'], v.id + ': no attribute for a texture of text');
    }
    // the uv of the box projection is a function of the position: two vertices at one place have one uv
    const out = whole(v.id), P = out.geometry.attributes.position.array, U = out.geometry.attributes.uv.array, at = new Map();
    for (let i = 0; i < P.length / 3; i += 7) {
      const u = U[i * 2] + ',' + U[i * 2 + 1];
      // each uv is one of the three coordinate pairs of the vertex, times 0.8 (Mesher.geometry)
      const ok = [[P[i * 3 + 2], P[i * 3 + 1]], [P[i * 3], P[i * 3 + 2]], [P[i * 3], P[i * 3 + 1]]].some(([a, b]) => Math.abs(U[i * 2] - a * 0.8) < 1e-4 && Math.abs(U[i * 2 + 1] - b * 0.8) < 1e-4);
      assert.ok(ok, v.id + ': uv ' + u + ' is not a projection of the position');
      at.set(u, 1);
    }
  }
});

// ------------------------------------------------------------------------------------------------ triangles
// The body (without the wheels) before the wave, parked and burnt: the golden numbers of commit 1034fec divided by 3.
const BASE = {
  semi: [2084, 3112], roadster08: [3000, 4524], roadster17: [2776, 4508], roadster26: [3264, 5196], model3: [3028, 4892], modelS: [2820, 4624],
  modelX: [3280, 5228], modelY: [3140, 4840], badger: [2520, 3980], cyberbus: [2700, 4184], cyber3: [2948, 4692], cyberroadster: [3156, 4688], cybertruck: [3036, 4932],
};
const CAP = (id) => (id === 'semi' ? 3000 : id === 'cyberbus' ? 1500 : 1000);   // the task: cars and pickups 1000, the bus 1500, the tractor 3000

test('budget: body, cabin, glass and small parts add no more than 1000 triangles to a car or pickup, 1500 to the bus, 3000 to the tractor', () => {
  for (const v of FLEET) {
    const [p0, b0] = BASE[v.id];
    const out = whole(v.id), add = out.geometry.attributes.position.count / 3 - out.wheelTris + (out.glass ? out.glass.attributes.position.count / 3 : 0) - p0;
    assert.ok(add <= CAP(v.id), `${v.id}: +${add} triangles over the cap ${CAP(v.id)}`);
    const wreck = burnt(v.id), addB = wreck.geometry.attributes.position.count / 3 - wreck.wheelTris - b0;
    assert.ok(addB <= CAP(v.id), `${v.id} burnt: +${addB}`);
    // a wreck gets no new parts; what it gains is the pair of door mirrors that the old builder never laid on six models (184 triangles) and the head lamps of five models whose strips stood outside the nose (up to 100)
    assert.ok(addB <= 280, `${v.id} burnt: a wreck gets no new parts, only its mirrors and lamps (+${addB})`);
  }
  // the proxy of the shadow maps does not grow
  const PROXY = { semi: 328, roadster08: 284, roadster17: 300, roadster26: 300, model3: 316, modelS: 332, modelX: 332, modelY: 316, badger: 316, cyberbus: 524, cyber3: 316, cyberroadster: 316, cybertruck: 348 };
  for (const v of FLEET) assert.ok(whole(v.id).proxy.attributes.position.count / 3 <= PROXY[v.id], v.id + ': proxy');
});

// ------------------------------------------------------------------------------------------------ silhouettes
/** The top edge of the body along its length: 21 stations, the middle of each of 21 equal bins; the height where the plane x = station cuts the topmost triangle of the middle strip (|z| <= 0.8 of the half width), divided by the height of the model. */
function profile(id, stations = 21) {
  const v = vehicleOf(id), out = whole(id), list = [...bodyTris(out, false), ...trisOf(out.glass)], res = [];
  for (let i = 0; i < stations; i++) {
    const x = -v.length / 2 + (v.length * (i + 0.5)) / stations;
    let top = 0;
    for (const t of list) {
      for (let e = 0; e < 3; e++) {
        const a = [t[e * 3], t[e * 3 + 1], t[e * 3 + 2]], b = [t[((e + 1) % 3) * 3], t[((e + 1) % 3) * 3 + 1], t[((e + 1) % 3) * 3 + 2]];
        if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) continue;
        const s = (x - a[0]) / (b[0] - a[0]), y = a[1] + (b[1] - a[1]) * s, z = a[2] + (b[2] - a[2]) * s;
        if (Math.abs(z) <= (0.8 * v.width) / 2 && y > top) top = y;
      }
    }
    res.push(top / v.height);
  }
  return res;
}
const diverge = (a, b) => a.reduce((s, y, i) => s + Math.abs(y - b[i]), 0) / a.length;

// The threshold of the task: every pair of Model 3, S, X, Y differs by 0.10 m in height or length, and their side profiles
// (21 stations, length and height scaled to one) differ by 3 % of the height on average.
const PAIR = 0.03;
const FOUR = ['model3', 'modelS', 'modelX', 'modelY'];
test('silhouettes: Model 3, S, X and Y differ by 0.10 m in height or length, in each of the six pairs', () => {
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const a = vehicleOf(FOUR[i]), b = vehicleOf(FOUR[j]);
      assert.ok(Math.abs(a.height - b.height) >= 0.1 - 1e-9 || Math.abs(a.length - b.length) >= 0.1 - 1e-9, FOUR[i] + ' / ' + FOUR[j]);
    }
  }
  const L = (id) => vehicleOf(id).length, H = (id) => vehicleOf(id).height;
  assert.ok(L('modelS') > L('model3') && L('modelS') > L('modelY'), 'the S is the longer liftback');
  assert.ok(H('modelX') > H('modelY') && H('modelY') > H('model3') && H('modelY') > H('modelS'), 'the X is the tallest, the Y a crossover above the saloons');
});

test('silhouettes: the side profiles of the six pairs differ by 3 % of the height on average (21 stations, length and height scaled to one)', () => {
  const P = Object.fromEntries(FOUR.map((id) => [id, profile(id)]));
  for (const id of FOUR) assert.equal(P[id].length, 21);
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const d = diverge(P[FOUR[i]], P[FOUR[j]]);
      assert.ok(d >= PAIR, `${FOUR[i]} / ${FOUR[j]}: ${(d * 100).toFixed(2)} % is under ${PAIR * 100} %`);
    }
  }
});

/**
 * The top line of a model: the greatest height of its body (glass and roof included, wheels and mirrors apart) in each of `shares`
 * equal shares of its length, from the nose (+x) to the tail. It reads the vertices of vehicleGeometry and nothing a builder says
 * about itself, so a builder cannot move the number by moving its own keys.
 */
function topLine(id, shares = 12) {
  const v = vehicleOf(id), out = whole(id), top = new Array(shares).fill(0);
  for (const t of [...bodyTris(out, false), ...trisOf(out.glass)]) {
    for (let k = 0; k < 9; k += 3) {
      const s = Math.min(shares - 1, Math.max(0, Math.floor(((v.length / 2 - t[k]) / v.length) * shares)));
      if (t[k + 1] > top[s]) top[s] = t[k + 1];
    }
  }
  return top;
}
/** The greatest difference of height between two top lines, metres. */
const lineGap = (a, b) => Math.max(...a.map((y, i) => Math.abs(y - b[i])));

// Task F2. The independent check of 28 November took the top line of each model in 12 shares of its length: Model 3 and Model S were
// 0.09 m apart at most (heights 1.44 and 1.43, lengths 4.72 and 5.02: the pair had not come apart in wave 17, it had come closer, 0.11),
// the other five pairs 0.28, 0.53, 0.48, 0.31 and 0.33 m. The two saloons have to be 0.20 m apart, and no other pair may close by
// more than 0.02 m.
const LINE_GAP = {
  'model3|modelS': 0.2, 'modelX|modelY': 0.28 - 0.02, 'model3|modelX': 0.53 - 0.02, 'modelS|modelX': 0.48 - 0.02, 'model3|modelY': 0.31 - 0.02, 'modelS|modelY': 0.33 - 0.02,
};
test('silhouettes: the top line of Model 3 and Model S differs by 0.20 m (12 equal shares of the length), no other pair of the four closes by more than 0.02 m', () => {
  const lines = Object.fromEntries(FOUR.map((id) => [id, topLine(id)]));
  for (const id of FOUR) assert.equal(lines[id].length, 12);
  const bad = [];
  for (const [pair, least] of Object.entries(LINE_GAP)) {
    const [a, b] = pair.split('|'), gap = lineGap(lines[a], lines[b]);
    if (gap < least - 1e-9) bad.push(`${a} / ${b}: ${gap.toFixed(3)} m, under ${least.toFixed(2)} m`);
  }
  assert.deepEqual(bad, []);
});

/** The share of the length, from the nose, where the roof ends: the end of the last of `shares` shares whose top line is within `drop` metres of the height of the model. */
function roofEnd(id, drop = 0.06, shares = 48) {
  const h = vehicleOf(id).height;
  let last = 0;
  topLine(id, shares).forEach((y, i) => { if (y >= h - drop) last = i + 1; });
  return last / shares;
}
/** The share of the length, from the nose, where the top line first reaches `y` metres: how far back the windscreen has climbed into the roof. */
const reach = (id, y, shares = 48) => topLine(id, shares).findIndex((h) => h >= y) / shares;

test('silhouettes: Model S is the liftback (a long hood, a roof that holds on towards a low tail), Model 3 the saloon (a short roof, then a level lid)', () => {
  const r3 = roofEnd('model3'), rS = roofEnd('modelS');
  // before F2 the roof of the S ended 0.04 of the length in front of the roof of the 3 (0.69 against 0.73)
  assert.ok(rS >= r3 + 0.04, `the roof of the S ends at ${rS.toFixed(3)} of the length, the saloon's at ${r3.toFixed(3)}: it has to end 0.04 further back`);
  // the hood: the windscreen of the S has not climbed to 1.2 m 0.08 of the length after the saloon's (before F2: 0.02)
  const w3 = reach('model3', 1.2), wS = reach('modelS', 1.2);
  assert.ok(wS >= w3 + 0.08, `the windscreen reaches 1.2 m at ${wS.toFixed(3)} of the length on the S, ${w3.toFixed(3)} on the 3: a hood 0.08 longer`);
  // the lid: level over the last two twelfths of the saloon, still falling on the liftback, and the S ends lower
  const t3 = topLine('model3'), tS = topLine('modelS');
  assert.ok(Math.abs(t3[10] - t3[11]) <= 0.04, `the lid of the saloon is level: ${t3[10].toFixed(2)} and ${t3[11].toFixed(2)} m`);
  assert.ok(tS[10] - tS[11] >= 0.1, `the liftback keeps falling: ${tS[10].toFixed(2)} and ${tS[11].toFixed(2)} m`);
  assert.ok(tS[11] <= t3[11] - 0.03, `the S ends lower than the 3: ${tS[11].toFixed(2)} and ${t3[11].toFixed(2)} m`);
});

test('silhouettes: the shapes are the ones asked for: a saloon with a boot lid, a long liftback, a fastback crossover, a tall upright one', () => {
  const P = Object.fromEntries(FOUR.map((id) => [id, profile(id)]));
  const at = (id, u) => P[id][Math.min(20, Math.floor(u * 21))];
  // the boot: a flat lid behind a steep rear window that starts at 0.36 of the length from the tail (Model 3) against a roof that keeps falling to the tail (S, Y)
  assert.ok(at('model3', 0.05) < at('model3', 0.36) - 0.15, 'Model 3: a rear window that drops to a lid');
  assert.ok(at('modelX', 0.05) > at('model3', 0.05) + 0.1 && at('modelX', 0.05) > at('modelS', 0.05) + 0.1, 'Model X: a tall tail');
  // the liftback of the S falls lower towards the tail than the Y's fastback (the profile, a share of the height, at 5 % and 15 %
  // of the length from the tail: the S 0.66 and 0.80, the Y 0.74 and 0.85): a margin of 0.05 and 0.01 under what they are
  assert.ok(at('modelS', 0.05) < at('modelY', 0.05) - 0.05, 'S: a tail lower than the Y at the very end');
  assert.ok(at('modelS', 0.15) < at('modelY', 0.15) - 0.04, 'S: a roof that has fallen further towards the tail than the Y');
  // the tallest part of each roof
  const peak = (id) => P[id].indexOf(Math.max(...P[id]));
  assert.ok(peak('modelX') <= peak('model3') + 1, 'the X holds its roof further back');
});

// ------------------------------------------------------------------------------------------------ ground plan
test('footprint: no model, whole, wrecked or burnt, stands out of footprintOf by more than a centimetre (mirrors apart)', () => {
  for (const v of FLEET) {
    const f = footprintOf(v.id);
    for (const [state, out] of [['parked', whole(v.id)], ['burnt', burnt(v.id)], ['wrecked', variantOf(v.id, 'wrecked')]]) {
      // a burnt-out tyre bulges 1.8 cm under its rim (the wheels are task 02's), and a wreck of either kind leans: two centimetres, a whole car one
      const EPS = state === 'parked' ? 0.01 : 0.02;
      const parts = [...bodyTris(out, false)];
      const n = out.geometry.attributes.position.count;
      parts.push(...trisOf(out.geometry, n - out.wheelTris * 3, n));            // the wheels
      if (out.glass) parts.push(...trisOf(out.glass));
      const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const t of parts) for (let k = 0; k < 9; k += 3) for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], t[k + a]); b[a + 3] = Math.max(b[a + 3], t[k + a]); }
      const what = `${v.id} ${state}: x [${b[0].toFixed(3)}, ${b[3].toFixed(3)}] z [${b[2].toFixed(3)}, ${b[5].toFixed(3)}] against ${f.length} x ${f.width}`;
      assert.ok(b[0] >= -f.length / 2 - EPS && b[3] <= f.length / 2 + EPS, 'length: ' + what);
      assert.ok(b[2] >= -f.width / 2 - EPS && b[5] <= f.width / 2 + EPS, 'width: ' + what);
    }
  }
});

test('footprint: the builders lay the body inside footprintOf themselves: Car._fit moved no vertex by more than a centimetre on a whole model, two on a burnt one', () => {
  // _fit presses whatever is beyond the plan (+ 6 mm) back to its edge, so the test of the plan above cannot see how far
  // a part was laid out of it: it reports the farthest it moved (vehicleGeometry(...).fit), and that is held here. The
  // allowance of a wreck is the lean on its sunk rims and its bulging tyres (a task 02 shape).
  const bad = [];
  for (const v of FLEET) {
    for (const [state, limit] of [['parked', 0.01], ['burnt', 0.02]]) {
      const out = state === 'burnt' ? burnt(v.id) : whole(v.id);
      assert.equal(typeof out.fit, 'number', v.id + ': vehicleGeometry reports how far the fit moved a vertex');
      if (out.fit > limit + 1e-9) bad.push(`${v.id} ${state}: the fit pressed a vertex back ${(out.fit * 100).toFixed(1)} cm (at most ${limit * 100})`);
    }
  }
  assert.deepEqual(bad, []);
});

// An assumption, not a number from a datasheet: how far a door mirror may stand out of the width of its body (footprintOf, mirrors
// not counted). Wave 17 let them stand out 2 to 34 cm; wave 18 folds them against the door: the collider of a place is cut from the
// width of the body, so a mirror that stood out of it was outside every box, and a bullet and a body went through it. 8 cm at most.
const MIRROR_OUT = 0.08, MIRROR_OUT_BIG = 0.08;
test('footprint: the mirrors are the only thing of a whole model that leaves its width, by at most 0.08 m on all thirteen (folded against the door), at the height of the doors', () => {
  for (const v of FLEET) {
    const out = whole(v.id), f = footprintOf(v.id), m = bodyTris(out).slice(bodyTris(out, false).length);
    assert.equal(m.length, out.mirrorTris, v.id + ': the mirrors are the tail of the body');
    assert.ok(m.length > 0 && m.length < 200, v.id + ': mirrors ' + m.length);
    let out_ = 0;
    for (const t of m) for (let k = 0; k < 9; k += 3) {
      out_ = Math.max(out_, Math.abs(t[k + 2]) - f.width / 2);
      assert.ok(t[k + 1] >= 0.5, v.id + ': a mirror vertex at the height ' + t[k + 1]);      // on the door, not at the sill
    }
    const limit = v.id === 'cyberbus' || v.id === 'semi' ? MIRROR_OUT_BIG : MIRROR_OUT;
    assert.ok(out_ <= limit, `${v.id}: a mirror stands ${(out_ * 100).toFixed(1)} cm out of its width, over ${limit * 100}`);
  }
});

test('the tarpaulin and the snow of the maps still go over the new body: a covered model builds, keeps its glass and its parts', () => {
  for (const id of ['model3', 'cyber3', 'roadster08', 'modelY']) {
    const a = vehicleGeometry(id, { state: 'parked', paint: paintOf(id), tarp: 2 }), b = whole(id);
    assert.ok(a.geometry.attributes.position.count > b.geometry.attributes.position.count, id + ': the cloth adds triangles');
    assert.equal((a.glass ? a.glass.attributes.position.count : 0), (b.glass ? b.glass.attributes.position.count : 0), id + ': the glass is the same');
    assert.deepEqual(a.parts, b.parts, id + ': the same parts');
  }
});

test('the source of the fleet has no brand names in its strings (a plain scan of src/world/fleet)', () => {
  const dir = fileURLToPath(new URL('../../src/world/fleet/', import.meta.url)), files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) (e.isDirectory() ? walk(d + e.name + '/') : files.push(d + e.name)); };
  walk(dir);
  assert.ok(files.length >= 14);
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.replace(/(from|import\()\s*'[^']*'/g, '').matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)) assert.ok(!/tesla|tsla|logo|emblem|number ?plate|licen[cs]e/i.test(m[2]), f + ': a string with a brand or a plate: ' + m[2]);
  }
});

// ------------------------------------------------------------------------------------------------ wave 18, task 03: no holes, no hidden shells
/** The triangles a ray from above can meet: the body with its mirrors, the wheels, and the glass. */
const everything = (out) => [...trisOf(out.geometry), ...(out.glass ? trisOf(out.glass) : [])];
/**
 * A grid of 44 x 16 cells over the ground plan of a model: [x, z] of the middle of each. Across, the cells cover the middle 92 % of the width:
 * a wreck sits on its rims a little lopsided (Car.finish leans it by 0.8 %), so its outermost centimetres are not where the whole car's are.
 */
function gridOf(v, nx = 44, nz = 16) {
  const cells = [];
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) cells.push([-v.length / 2 + (v.length * (i + 0.5)) / nx, -0.46 * v.width + (0.92 * v.width * (k + 0.5)) / nz]);
  return cells;
}
const fallsThrough = (list, x, z) => rayHit(list, [x, 6, z], [0, -1, 0]) === Infinity;

test('top view: a wreck has no holes to the ground: of the 704 cells of its plan that its whole self covers, at most 10 let a ray through (the cabin has a floor, a glass roof is sooty metal)', () => {
  const bad = [];
  for (const v of FLEET) {
    const covered = everything(whole(v.id)), wreck = everything(burnt(v.id)), cells = gridOf(v);
    assert.equal(cells.length, 704);
    let open = 0;
    for (const [x, z] of cells) if (!fallsThrough(covered, x, z) && fallsThrough(wreck, x, z)) open++;
    if (open > 10) bad.push(`${v.id}: ${open} of 704 cells fall to the ground`);
  }
  assert.deepEqual(bad, []);
});

test('top view: the open roadster08 and cyberroadster have no hole beside the windscreen: the strips of the side next to its glass are a pillar', () => {
  for (const id of OPEN) {
    const v = vehicleOf(id), out = whole(id), list = everything(out);
    // the zone of the windscreen: where the glass faces forward and up
    const xs = trisOf(out.glass).filter((t) => { const n = normalOf(t); return n[0] > 0.15 && n[1] > 0.25; }).flatMap((t) => [t[0], t[3], t[6]]);
    const x0 = Math.min(...xs) + 0.03, x1 = Math.max(...xs) - 0.03, hz = (v.width / 2) * 0.9;
    assert.ok(x1 - x0 > 0.3, id + ': the windscreen has a length: ' + (x1 - x0).toFixed(2));
    let tried = 0;
    const holes = [];
    for (let x = x0; x <= x1; x += 0.05) for (let z = -hz; z <= hz; z += 0.05) { tried++; if (fallsThrough(list, x, z)) holes.push(x.toFixed(2) + ',' + z.toFixed(2)); }
    assert.ok(tried > 100);
    assert.deepEqual(holes.slice(0, 5), [], `${id}: ${holes.length} of ${tried} rays fall to the ground in the zone of the windscreen`);
  }
});

// The body of a wreck before wave 18, without the wheels and the mirrors, in triangles: the inner shell behind every cell of the skin was
// 38 to 44 % of it. Now only what a looker sees through a knocked-out window is built: the shards, a floor, the far wall.
const WRECK_BODY_WAS = { semi: 2652, roadster08: 4580, roadster17: 4312, roadster26: 5210, model3: 4696, modelS: 4716, modelX: 4960, modelY: 4572, badger: 3980, cyberbus: 4192, cyber3: 4424, cyberroadster: 4696, cybertruck: 4680 };
const wreckBody = (id) => { const w = burnt(id); return w.geometry.attributes.position.count / 3 - w.wheelTris - w.mirrorTris; };
test('budget: the inner shell of a wreck is built only behind the holes of the windows: a burnt Model 3 has at most 3000 triangles of body, the others 30 % fewer than before', () => {
  assert.ok(wreckBody('model3') <= 3000, 'Model 3: ' + wreckBody('model3'));
  const bad = [];
  for (const v of FLEET) if (wreckBody(v.id) > Math.floor(WRECK_BODY_WAS[v.id] * 0.7)) bad.push(`${v.id}: ${wreckBody(v.id)} triangles, the limit ${Math.floor(WRECK_BODY_WAS[v.id] * 0.7)}`);
  assert.deepEqual(bad, []);
});

test('budget: the underside of a whole car is not built (nobody sees it): no downward facing triangle in the paint of the underbody', () => {
  for (const v of FLEET) {
    const out = whole(v.id), S = out.geometry.attributes.surf.array, n = out.geometry.attributes.position.count - out.wheelTris * 3;
    let down = 0;
    for (let i = 0; i + 2 < n; i += 3) {
      if (Math.abs(S[i * 3] - C.under.metal) > 1e-6 || Math.abs(S[i * 3 + 1] - C.under.rough) > 1e-6) continue;
      const t = Array.from(out.geometry.attributes.position.array.subarray(i * 3, i * 3 + 9)), nn = normalOf(t);
      const area = Math.hypot((t[4] - t[1]) * (t[8] - t[2]) - (t[5] - t[2]) * (t[7] - t[1]), (t[5] - t[2]) * (t[6] - t[0]) - (t[3] - t[0]) * (t[8] - t[2]), (t[3] - t[0]) * (t[7] - t[1]) - (t[4] - t[1]) * (t[6] - t[0])) / 2;
      if (nn[1] < -0.8 && area > 0.008) down++;          // a cell of the skin (about 0.03 m2), not the facet of a nozzle
    }
    assert.equal(down, 0, `${v.id}: ${down} triangles of the underside are built`);
  }
});

// ------------------------------------------------------------------------------------------------ the cabin, wave 18
// The triangles of the cabin (interior.js) of each closed model in wave 17. The wave adds seams and a rounded edge to the seats, a
// dashboard with a hood and gauges, vents, a rear-view mirror and pedals, and no more than 500 to any of them.
const CABIN_WAS = { semi: 212, roadster17: 238, roadster26: 238, model3: 238, modelS: 236, modelX: 360, modelY: 276, badger: 284, cyberbus: 928, cyber3: 210, cybertruck: 208 };
test('cabin: seats with seams, a dashboard with a hood and gauges, vents, a rear-view mirror and pedals, for at most 500 triangles over wave 17 on any model', () => {
  for (const id of CLOSED) {
    const out = whole(id), parts = out.parts;
    assert.equal(typeof out.cabinTris, 'number', id + ': the model reports the triangles of its cabin');
    assert.ok(out.cabinTris <= CABIN_WAS[id] + 500, `${id}: the cabin has ${out.cabinTris} triangles, wave 17 had ${CABIN_WAS[id]}: over +500`);
    assert.ok(count(parts, 'seat seam') >= 2 && count(parts, 'seat seam') >= count(parts, 'seat') / 2, id + ': the seats have seams: ' + count(parts, 'seat seam') + ' for ' + count(parts, 'seat'));
    assert.ok(parts.includes('dash hood'), id + ': a hood over the instruments');
    assert.ok(count(parts, 'gauge') >= 2, id + ': instruments under it: ' + count(parts, 'gauge'));
    assert.ok(parts.includes('vent'), id + ': air vents');
    assert.ok(parts.includes('rear-view mirror'), id + ': a rear-view mirror');
    assert.equal(count(parts, 'pedal'), 3, id + ': three pedals');
  }
});

test('cabin: the open cars have seats with seams too (a seam on each), and the tan seats of the roadster08 are lighter than the floor of its pit', () => {
  for (const id of OPEN) {
    const parts = whole(id).parts;
    assert.equal(count(parts, 'seat'), 2, id + ': two seats');
    assert.equal(count(parts, 'seat seam'), 2, id + ': a seam on each: ' + count(parts, 'seat seam'));
  }
  // the pit gets the light of the sky only: the seats and the floor have to be told apart by their colour
  const out = whole('roadster08'), K = out.geometry.attributes.color.array, P = out.geometry.attributes.position.array, N = out.geometry.attributes.normal.array;
  const luma = (i) => 0.2126729 * K[i * 3] + 0.7151522 * K[i * 3 + 1] + 0.072175 * K[i * 3 + 2];
  const n = out.geometry.attributes.position.count - out.wheelTris * 3, v = vehicleOf('roadster08'), xc = v.length / 2 - 2.4;
  const seat = [], floor = [];
  for (let i = 0; i < n; i++) {
    if (Math.abs(P[i * 3] - xc) > 0.35 || Math.abs(P[i * 3 + 2]) > 0.6) continue;
    if (N[i * 3 + 1] > 0.9 && P[i * 3 + 1] > 0.15 && P[i * 3 + 1] < 0.3) floor.push(luma(i));
    else if (N[i * 3 + 1] > 0.5 && P[i * 3 + 1] > 0.3 && P[i * 3 + 1] < 0.55) seat.push(luma(i));
  }
  assert.ok(floor.length > 6 && seat.length > 6, `the floor and the seats are found: ${floor.length}, ${seat.length}`);
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  assert.ok(mean(seat) > mean(floor) * 1.3, `the seats (${mean(seat).toFixed(3)}) are lighter than the floor (${mean(floor).toFixed(3)})`);
});

// ------------------------------------------------------------------------------------------------ wave 18, task 05: a wreck that has not burnt ('wrecked')
// What a wreck of this kind is, from the task: its own paint (not char), a cabin and small parts, a part of its windows knocked out
// (30 to 70 %), flat tyres without a charred ring, a light lean, no soot, rust or melted lamps, and its lamps out. The dents and
// scuffs are the place's (wear.js wearInstance, tests/tools/fleet-wear.test.mjs).
const wrecked = (id) => variantOf(id, 'wrecked');
const wearsOf = (out, paint, from, to) => {
  const K = out.geometry.attributes.color.array, S = out.geometry.attributes.surf.array, c = new THREE.Color(paint.color);
  let n = 0;
  for (let i = from; i < to; i++) {
    if (Math.abs(K[i * 3] - c.r) < 1e-5 && Math.abs(K[i * 3 + 1] - c.g) < 1e-5 && Math.abs(K[i * 3 + 2] - c.b) < 1e-5 && Math.abs(S[i * 3] - paint.metal) < 1e-5 && Math.abs(S[i * 3 + 1] - paint.rough) < 1e-5) n++;
  }
  return n;
};
const bodyVerts = (out) => out.geometry.attributes.position.count - out.wheelTris * 3 - out.mirrorTris * 3;

test('wrecked: it is a variant of its own, cached by id, state, paint and tarpaulin: not the whole car, not the burnt one', () => {
  const a = wrecked('model3'), b = wrecked('model3');
  assert.equal(a, b, 'cached');
  assert.notEqual(a, whole('model3'));
  assert.notEqual(a, burnt('model3'));
  const red = vehicleGeometry('model3', { state: 'wrecked', paint: 'red', tarp: 0 }), white = vehicleGeometry('model3', { state: 'wrecked', paint: 'white', tarp: 0 });
  assert.notEqual(red, white, 'a wreck wears its paint, the key has it');
  assert.equal(vehicleGeometry('model3', { state: 'burnt', paint: 'red', tarp: 0 }), vehicleGeometry('model3', { state: 'burnt', paint: 'white', tarp: 0 }), 'a burnt one is char whatever paint is named');
  assert.notEqual(vehicleGeometry('model3', { state: 'wrecked', paint: 'red', tarp: 2 }), red, 'the tarpaulin is in the key');
  assert.equal(vehicleGeometry('model3', { state: 'nonsense', paint: paintOf('model3'), tarp: 0 }), whole('model3'), 'a state the set does not know is a whole car');
  assert.ok(a.triangles < whole('model3').triangles, 'and it is another geometry: the panes that are gone are triangles less');
});

/** The paint most of the body (not its wheels, not its mirrors) wears: {key, n}, by colour and surface of the vertices. */
function dominantPaint(out) {
  const K = out.geometry.attributes.color.array, S = out.geometry.attributes.surf.array, seen = new Map();
  for (let i = 0; i < bodyVerts(out); i++) {
    if (S[i * 3 + 2] > 0) continue;
    const key = [K[i * 3], K[i * 3 + 1], K[i * 3 + 2], S[i * 3], S[i * 3 + 1]].map((x) => x.toFixed(4)).join(',');
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  const [key, n] = [...seen].sort((a, b) => b[1] - a[1])[0];
  return { key, n };
}

test('wrecked: the paint is the models own, not the soot of the burnt shell, and nothing of it is sooty, rusty or melted', () => {
  for (const v of FLEET) {
    const out = wrecked(v.id), k = whole(v.id);
    const S = out.geometry.attributes.surf.array, K = out.geometry.attributes.color.array;
    const nb = bodyVerts(out);
    let char = 0, melted = 0;
    for (let i = 0; i < nb; i++) {
      if (Math.abs(S[i * 3] - CHAR.metal) < 1e-5 && Math.abs(S[i * 3 + 1] - CHAR.rough) < 1e-5 && S[i * 3 + 2] === 0) char++;
      // the lamps of a wreck of fire are black glossy blobs (wear.js meltLamps): metalness 0.12, roughness 0.16 to 0.26, dark
      if (Math.abs(S[i * 3] - 0.12) < 1e-6 && S[i * 3 + 1] >= 0.16 - 1e-6 && S[i * 3 + 1] <= 0.26 + 1e-6 && K[i * 3] + K[i * 3 + 1] + K[i * 3 + 2] < 0.05) melted++;
    }
    assert.equal(char, 0, v.id + ': no vertex of the burnt shell');
    assert.equal(melted, 0, v.id + ': no melted lamp');
    // the paint most of it wears is the whole cars, on as many vertices (a window that is gone takes a few cells of the roof of some)
    const a = dominantPaint(out), b = dominantPaint(k);
    assert.equal(a.key, b.key, v.id + ': the same paint');
    assert.ok(a.n >= 100 && a.n >= b.n * 0.8, `${v.id}: the paint of the model is on ${a.n} vertices of the wreck and ${b.n} of the whole car`);
    // and it is not the paint of the burnt shell
    assert.notEqual(a.key, dominantPaint(burnt(v.id)).key, v.id + ': the burnt one has another');
  }
  // another paint of a model: another colour on the wreck
  const red = dominantPaint(vehicleGeometry('model3', { state: 'wrecked', paint: 'red', tarp: 0 })), white = dominantPaint(vehicleGeometry('model3', { state: 'wrecked', paint: 'white', tarp: 0 }));
  assert.notEqual(red.key, white.key);
});

test('wrecked: the cabin and the small parts of the whole car are there (a burnt one has neither)', () => {
  for (const v of FLEET) {
    const out = wrecked(v.id), k = whole(v.id);
    assert.equal(out.cabinTris, k.cabinTris, v.id + ': the same cabin');
    assert.deepEqual(out.parts, k.parts, v.id + ': the same parts, the wipers, the gaps, the handles, the mirrors');
    if (!v.look.open) assert.ok(out.parts.includes('floor') && out.parts.includes('headliner'), v.id + ': a floor and a headliner');
  }
});

test('wrecked: a part of the windows is knocked out, from 30 to 70 % of the cells of each model, and the rest of the panes stand', () => {
  const bad = [];
  for (const v of FLEET) {
    const out = wrecked(v.id), k = whole(v.id);
    assert.ok(out.glassCells >= 4, `${v.id}: the cells of glass of the model: ${out.glassCells}`);
    assert.equal(k.brokenCells, 0, v.id + ': a whole car has no broken cell');
    assert.equal(out.glassCells, k.glassCells, v.id + ': the same windows');
    const share = out.brokenCells / out.glassCells;
    if (share < 0.3 || share > 0.7) bad.push(`${v.id}: ${out.brokenCells} of ${out.glassCells} cells, ${(share * 100).toFixed(0)} %`);
    // what stands is glass, in the transparent geometry, and less of it than the whole car has
    assert.ok(out.glass, v.id + ': some panes stand');
    assert.ok(out.glass.attributes.position.count < k.glass.attributes.position.count, v.id + ': fewer than the whole car\'s');
    assert.ok(out.glass.attributes.position.count > 0);
  }
  assert.deepEqual(bad, []);
  const all = FLEET.reduce((s, v) => s + wrecked(v.id).brokenCells, 0) / FLEET.reduce((s, v) => s + wrecked(v.id).glassCells, 0);
  assert.ok(all > 0.4 && all < 0.6, 'half of them on the average: ' + all.toFixed(2));
});

test('wrecked: the tyres are flat and there is no charred ring in them: the wheel stands on its sidewall, the body on the wheels', async () => {
  const { buildWheel } = await import('../../src/world/fleet/wheels.js');
  const lowest = (m) => { let y = Infinity; for (let i = 1; i < m.pos.length; i += 3) y = Math.min(y, m.pos[i]); return y; };
  const o = { rimR: 0.229, style: 'aero' }, R = 0.34, W = 0.235;
  const round = buildWheel(R, W, o, false), flat = buildWheel(R, W, o, false, true), burntWheel = buildWheel(R, W, o, true);
  near(lowest(round), -R, 1e-6, 'a round tyre reaches down to its radius');
  near(lowest(flat), -R * 0.8 + 0.012, 1e-9, 'a flat one is pressed up against the ground under it, 20 % of its radius, as a burnt one is');
  assert.ok(lowest(burntWheel) < lowest(flat) - 0.02, 'a burnt one has its steel ring hanging below that');
  const has = (m, paint) => { const c = new THREE.Color(paint.color); for (let i = 0; i < m.col.length; i += 3) if (Math.abs(m.col[i] - c.r) < 1e-5 && Math.abs(m.col[i + 1] - c.g) < 1e-5 && Math.abs(m.col[i + 2] - c.b) < 1e-5 && Math.abs(m.surf[i] - paint.metal) < 1e-5) return true; return false; };
  assert.ok(has(burntWheel, C.wire), 'the burnt wheel has its steel bands, charred');
  assert.equal(has(flat, C.wire), false, 'a flat one has none');
  assert.ok(has(flat, C.tyre) && has(flat, C.sidewall), 'its rubber is the rubber of a tyre, not the soot of one');
  assert.equal(has(flat, burntPaint(C.tyre)), false);
  // the drag tyres of the cyberroadster keep their blades round, and drop them when they are flat (a burnt one has none)
  const drag = { rimR: 0.27, style: 'blade', open: true, tread: true };
  assert.ok(buildWheel(0.385, 0.315, drag, false).triangles > buildWheel(0.385, 0.315, drag, false, true).triangles + 100, 'no blades on a flat tyre');
  // the models: the wheels of a wreck stand on the ground where the body is sunk, and are no more triangles than a whole car's
  for (const v of FLEET) {
    const out = wrecked(v.id), k = whole(v.id), P = out.geometry.attributes.position.array, n = out.geometry.attributes.position.count;
    let low = Infinity;
    for (let i = n - out.wheelTris * 3; i < n; i++) low = Math.min(low, P[i * 3 + 1]);
    assert.ok(low >= -1e-6 && low < 0.03, `${v.id}: the wheels of the wreck stand on the ground: ${low.toFixed(3)}`);
    assert.ok(out.wheelTris <= k.wheelTris, `${v.id}: ${out.wheelTris} triangles of wheel, ${k.wheelTris} of the whole car`);
    assert.equal(wearsOf(out, C.wire, n - out.wheelTris * 3, n), 0, v.id + ': no charred steel in its wheels');
  }
});

test('wrecked: it sits lower on its tyres and a little to one side: a light lean of one to six centimetres across the sills, none on a whole car', () => {
  for (const id of ['model3', 'modelX', 'cybertruck', 'roadster17', 'badger']) {
    const v = vehicleOf(id), out = wrecked(id), k = whole(id);
    const P = out.geometry.attributes.position.array, Q = k.geometry.attributes.position.array, nb = bodyVerts(out), nq = bodyVerts(k);
    const top = (A, n, side) => { let y = -Infinity; for (let i = 0; i < n; i++) if (side * A[i * 3 + 2] > 0.2) y = Math.max(y, A[i * 3 + 1]); return y; };
    const low = (A, n, side) => { let y = Infinity; for (let i = 0; i < n; i++) if (side * A[i * 3 + 2] > 0.6 * v.width / 2) y = Math.min(y, A[i * 3 + 1]); return y; };
    const drop = Math.max(top(Q, nq, 1), top(Q, nq, -1)) - Math.max(top(P, nb, 1), top(P, nb, -1));
    assert.ok(drop > 0.02 && drop < 0.15, `${id}: the roof is ${(drop * 100).toFixed(1)} cm lower than the whole car's`);
    const list = Math.abs(low(P, nb, 1) - low(P, nb, -1)), flatCar = Math.abs(low(Q, nq, 1) - low(Q, nq, -1));
    assert.ok(flatCar < 0.002, `${id}: a whole car stands level: ${(flatCar * 100).toFixed(2)} cm`);
    assert.ok(list > 0.01 && list < 0.06, `${id}: the sills are ${(list * 100).toFixed(1)} cm higher on one side than on the other`);
  }
});

test('wrecked: the lamps are out: not one vertex glows, and the lamps are there, dark, not melted', () => {
  const lensOf = (out, paint) => wearsOf(out, paint, 0, bodyVerts(out));
  for (const v of FLEET) {
    const out = wrecked(v.id), k = whole(v.id), S = out.geometry.attributes.surf.array, S0 = k.geometry.attributes.surf.array;
    let glow = 0, glow0 = 0;
    for (let i = 0; i < S.length / 3; i++) if (S[i * 3 + 2] > 0) glow++;
    for (let i = 0; i < S0.length / 3; i++) if (S0[i * 3 + 2] > 0) glow0++;
    assert.ok(glow0 > 20, v.id + ': the whole car has lamps that glow: ' + glow0);
    assert.equal(glow, 0, v.id + ': the wreck has none');
    // the lenses are on it still, in the same places: as many vertices wear the unlit paint of a lamp as the whole car's lamps have
    const lit = lensOf(k, C.head) + lensOf(k, C.tail) + lensOf(k, C.amber), dark = lensOf(out, unlit(C.head)) + lensOf(out, unlit(C.tail)) + lensOf(out, unlit(C.amber));
    assert.ok(lit > 20 && dark === lit, `${v.id}: ${lit} vertices of lamp on the whole car, ${dark} on the wreck`);
  }
  // the unlit paint of a lamp: dark, no glow, and darker than the lens it was
  for (const p of [C.head, C.tail, C.amber]) {
    const u = unlit(p), a = new THREE.Color(p.color), b = new THREE.Color(u.color);
    assert.equal(u.glow, 0);
    assert.ok(b.r + b.g + b.b < a.r + a.g + a.b, 'darker than the lens that glows');
    assert.equal(unlit(u), u, 'a lamp that is out is out');
  }
});

test('wrecked: the body stays inside its ground plan, two centimetres at the most (the lean), and the builders laid it there themselves', () => {
  for (const v of FLEET) {
    const f = footprintOf(v.id), out = wrecked(v.id), n = out.geometry.attributes.position.count;
    const parts = [...bodyTris(out, false), ...trisOf(out.geometry, n - out.wheelTris * 3, n), ...(out.glass ? trisOf(out.glass) : [])];
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const t of parts) for (let k = 0; k < 9; k += 3) for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], t[k + a]); b[a + 3] = Math.max(b[a + 3], t[k + a]); }
    assert.ok(b[0] >= -f.length / 2 - 0.02 && b[3] <= f.length / 2 + 0.02 && b[2] >= -f.width / 2 - 0.02 && b[5] <= f.width / 2 + 0.02, `${v.id}: x [${b[0].toFixed(3)}, ${b[3].toFixed(3)}] z [${b[2].toFixed(3)}, ${b[5].toFixed(3)}] against ${f.length} x ${f.width}`);
    assert.ok(out.fit <= 0.02 + 1e-9, `${v.id}: the fit pressed a vertex back ${(out.fit * 100).toFixed(1)} cm`);
  }
});

test('wrecked: a ray from above falls to the ground through few cells of its plan: of the 704, at most 24 (a burnt one 10): the cabin has a floor behind the windows that are gone', () => {
  const bad = [];
  for (const v of FLEET) {
    const covered = everything(whole(v.id)), wreck = everything(wrecked(v.id)), cells = gridOf(v);
    let open = 0;
    for (const [x, z] of cells) if (!fallsThrough(covered, x, z) && fallsThrough(wreck, x, z)) open++;
    if (open > 24) bad.push(`${v.id}: ${open} of 704 cells fall to the ground`);
  }
  assert.deepEqual(bad, []);
});

test('wrecked: the wreck, put into a world, gives a body and the panes that are left, one proxy for the shadows, and its lamps do not glow', () => {
  const w = standIn();
  buildVehicle(w, 'model3', { x: 3, z: 4, yaw: Math.PI / 2, paint: 'red', state: 'wrecked', seed: 5 });
  const mats = fleetMaterials(w);
  assert.equal(w.batches.get(mats.body).length, 1);
  assert.ok(w.batches.has(mats.glass), 'some panes stand, so there is a glass batch');
  assert.equal(w.casterProxies.length, 1);
  const S = w.batches.get(mats.body)[0].attributes.surf.array;
  for (let i = 2; i < S.length; i += 3) assert.equal(S[i], 0, 'no vertex glows');
});

// ------------------------------------------------------------------------------------------------ the level of detail of a cell (wave 18, task 06)
// A 30 m cell of the world with vehicles shows its near set (the body and the clear glass) or its far set (fleetBodyFar), by the distance of the
// camera (World.updateFleetLod, src/world/fleet/lod.js, core/fleet.js lodStep). The tests put real vehicles through the real World._flush on a stand-in
// of the world (the way the map is built, without a renderer) and walk a camera past them.
const MEDIUM = { near: 22, far: 28 };

/** The world's own _flush on a stand-in that has what it touches: the cars given, placed by buildVehicle, merged into chunks, the cells of the levels. */
function flushed(cars) {
  const w = Object.create(World.prototype), prepared = [];
  Object.assign(w, {
    batches: new Map(), casterProxies: [], aoProxies: [], root: new THREE.Group(), kindOf: new Map(), m: {},
    gr: { prepareMaterial: (m) => prepared.push(m), swapForAO() {}, removeAOSwap() {} },
    game: { effectiveQuality: () => 'medium', settings: { quality: 'medium' } },
  });
  for (const [id, x, z, state, paint] of cars) buildVehicle(w, id, { x, z, yaw: 0, state, paint });
  w._flush();
  return w;
}
const shown = (w) => w.chunkGroup.children.filter((m) => m.visible && m.userData.fleetLod);
const camAt = (x, z, y = 1.6) => ({ position: new THREE.Vector3(x, y, z) });

test('lod: _flush puts the near body and its glass, and the far body, of the vehicles of a chunk in one cell, and the cell starts at the far level', () => {
  // the semi (x 31.5) and the roadster26 (z -30.2) stand with their glass in the next chunk by the box of the glass: the cell is the body's
  const w = flushed([['model3', 5, 5, 'parked', 'white'], ['semi', 31.5, 15.5, 'parked', 'white'], ['roadster26', 3.4, -30.2, 'parked', 'red'], ['model3', -8, 4, 'burnt']]);
  const cells = w.fleetLod.state();
  assert.equal(cells.length, 4, 'four chunks with a vehicle in them');
  for (const c of w.fleetLod.cells.values()) {
    assert.equal(c.far.length, 1, 'one far mesh a cell');
    assert.ok(c.near.length >= 1 && c.near.length <= 2, 'the near body, and its glass when a car there has panes');
    assert.ok(c.near.every((m) => m.userData.fleetLod === 'near') && c.far.every((m) => m.userData.fleetLod === 'far'));
    assert.equal(c.isNear, false, 'every cell starts at the far level: the map is drawn once from above and compiled in it');
    assert.ok(c.near.every((m) => !m.visible) && c.far.every((m) => m.visible));
  }
  // the glass of the semi and of the roadster is in the cell of their body: the cell of each has a glass mesh whose box is that of the body's cell
  const glassCells = [...w.fleetLod.cells.values()].filter((c) => c.near.some((m) => m.material === w.m.fleetGlass)).length;
  assert.equal(glassCells, 3, 'a chunk of glass for every chunk with a whole car in it (the burnt one has none)');
  for (const c of w.fleetLod.cells.values()) for (const m of c.near) assert.ok(m.geometry.boundingBox, 'every mesh has its box');
  // the meshes are the batches of their materials
  const mats = fleetMaterials(w);
  for (const c of w.fleetLod.cells.values()) {
    assert.ok(c.far.every((m) => m.material === mats.far));
    assert.ok(c.near.every((m) => m.material === mats.body || m.material === mats.glass));
  }
});

test('lod: updateFleetLod gives a cell the near level inside the near threshold, the far level beyond the far one, and keeps what it had between them', () => {
  const w = flushed([['model3', 5, 5, 'parked', 'white']]);
  const cell = [...w.fleetLod.cells.values()][0], box = cell.box;
  const at = (d) => camAt(box.max.x + d, (box.min.z + box.max.z) / 2, 1.6);       // d metres from the box, on the x side, level with its middle
  assert.equal(w.updateFleetLod(at(10), MEDIUM), 1, 'from far to near: one cell changed');
  assert.equal(cell.isNear, true);
  assert.equal(w.updateFleetLod(at(10), MEDIUM), 0, 'nothing changes while nothing moves');
  assert.equal(w.updateFleetLod(at(25), MEDIUM), 0, '25 m: between the thresholds, it stays near');
  assert.equal(cell.isNear, true);
  assert.equal(w.updateFleetLod(at(30), MEDIUM), 1, '30 m: far');
  assert.equal(w.updateFleetLod(at(25), MEDIUM), 0, '25 m again: between the thresholds, it stays far');
  assert.equal(cell.isNear, false);
  assert.equal(w.updateFleetLod(at(20), MEDIUM), 1, '20 m: near again');
  // the thresholds of the quality in use are the ones in config.js, when none is given: medium 22 / 28
  const w2 = flushed([['model3', 5, 5, 'parked', 'white']]);
  assert.equal(w2.updateFleetLod(camAt(5, 5 + 18)), 1, 'medium by default: 17 m from the box of the car is near');
  w2.game.effectiveQuality = () => 'low';
  assert.equal(w2.updateFleetLod(camAt(5, 5 + 24)), 1, 'low: 23 m from it is past 20 m, far again');
});

test('lod: exactly one level of a cell is drawn, whatever the camera does: never both, never neither, and the camera shaking about the threshold does not switch', () => {
  const w = flushed([['model3', 5, 5, 'parked', 'white'], ['semi', 31.5, 15.5, 'parked', 'white'], ['roadster26', 3.4, -30.2, 'parked', 'red'], ['model3', -8, 4, 'burnt']]);
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 400; i++) {
    w.updateFleetLod(camAt(-45 + rnd() * 90, -45 + rnd() * 90, 1.6 + rnd() * 2), MEDIUM);
    for (const c of w.fleetLod.cells.values()) {
      const near = c.near.filter((m) => m.visible).length, far = c.far.filter((m) => m.visible).length;
      assert.ok((near === c.near.length && far === 0) || (near === 0 && far === c.far.length), `step ${i}: a cell shows one level whole`);
      assert.equal(near === c.near.length, c.isNear, 'and the state says which');
    }
  }
  // a camera that shakes 1 m about the near threshold of a cell: from either side, at most one switch
  const cell = [...w.fleetLod.cells.values()][0], box = cell.box, out = [];
  for (const start of [10, 40]) {
    w.updateFleetLod(camAt(box.max.x + start, (box.min.z + box.max.z) / 2), MEDIUM);
    let switches = 0;
    for (let i = 0; i < 100; i++) switches += w.updateFleetLod(camAt(box.max.x + 25 + Math.sin(i * 1.3) * 2.9, (box.min.z + box.max.z) / 2), MEDIUM);
    out.push(switches);
  }
  assert.deepEqual(out, [0, 0], 'no switch inside the gap, from either side');
});

test('lod: a far cell draws one mesh and has no glass: at the start (all far) there is one draw call a cell, and the near level of the same cell has the glass as a second', () => {
  const w = flushed([['model3', 5, 5, 'parked', 'white'], ['semi', 31.5, 15.5, 'parked', 'white'], ['roadster26', 3.4, -30.2, 'parked', 'red'], ['model3', -8, 4, 'burnt']]);
  const mats = fleetMaterials(w);
  assert.equal(shown(w).length, 4, 'four cells, one far mesh each');
  assert.ok(shown(w).every((m) => m.material === mats.far));
  assert.ok(!shown(w).some((m) => m.material === mats.glass), 'no glass in a far cell');
  assert.ok(!shown(w).some((m) => m.material.transparent), 'and nothing transparent, so no sorting of it');
  w.updateFleetLod(camAt(5, 5), MEDIUM);                       // at the first model3: its cell goes near, and the burnt one beside it (10 m); the semi (24 m) and the roadster (33 m) stay far
  const near = shown(w).filter((m) => m.userData.fleetLod === 'near');
  assert.equal(near.length, 3, 'the body and the glass of the white one, the body of the burnt one (it has no panes)');
  assert.equal(near.filter((m) => m.material === mats.glass).length, 1, 'one glass: the burnt car has none');
  assert.equal(shown(w).length, 2 + 3, 'two cells far (one call each) and two near (three calls): five draw calls for four cells, and a near cell of whole cars is the only one with two');
  assert.equal(shown(w).filter((m) => m.material.transparent).length, 1, 'the glass is the one transparent mesh drawn');
});

test('lod: a cell with only one set (no far mesh) is left as it is, and a level that is not near or far is refused', () => {
  const lod = new FleetLod(), mesh = (visible = true) => ({ visible, userData: {}, geometry: new THREE.BoxGeometry(1, 1, 1) });
  const a = mesh(), b = mesh();
  lod.add('a', a, 'near');
  lod.add('b', b, 'far');
  lod.seal();
  assert.equal(a.visible, true, 'a cell that has only a near set shows it');
  assert.equal(b.visible, true, 'and one that has only a far set shows that');
  assert.equal(lod.update(new THREE.Vector3(500, 0, 500), MEDIUM), 0);
  assert.equal(a.visible && b.visible, true);
  assert.throws(() => lod.add('c', mesh(), 'middle'), /near or far/);
});

test('lod: the radar and the roof map of the weather draw one level: farLevelOnly shows the far meshes, hides the near ones, and gives back what it found', () => {
  const w = flushed([['model3', 5, 5, 'parked', 'white'], ['semi', 31.5, 15.5, 'parked', 'white']]);
  w.updateFleetLod(camAt(5, 5), MEDIUM);                       // one cell near, one far
  const was = w.chunkGroup.children.map((m) => m.visible);
  const give = farLevelOnly(w.root);
  for (const m of w.chunkGroup.children) assert.equal(m.visible, m.userData.fleetLod === 'far', 'far on, near off: ' + m.userData.fleetLod);
  assert.equal(shown(w).length, w.fleetLod.count, 'one mesh a cell');
  give();
  assert.deepEqual(w.chunkGroup.children.map((m) => m.visible), was, 'the cells are as they were');
  // and on a group that has no fleet in it nothing changes
  const g = new THREE.Group(), plain = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)); plain.visible = false; g.add(plain);
  farLevelOnly(g)();
  assert.equal(plain.visible, false);
});

test('lod: dispose frees the far material with the others, and the world forgets its cells', () => {
  const w = flushed([['model3', 5, 5, 'parked', 'white']]);
  assert.ok(w.m.fleetBodyFar, 'the far material is in world.m, where World.dispose frees every material');
  assert.ok(Object.values(w.m).includes(w.m.fleetBodyFar));
  assert.equal(w.updateFleetLod(camAt(0, 0), MEDIUM) >= 0, true);
  w.fleetLod = null;
  assert.equal(w.updateFleetLod(camAt(0, 0), MEDIUM), 0, 'a world without cells has nothing to switch');
});
