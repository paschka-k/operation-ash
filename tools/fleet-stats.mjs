// What the parked vehicles cost, measured in Node (wave 17): the triangles of each model (whole, burnt out, proxy, wheels),
// and of the vehicles of each map (how many, in how many chunks, how many draw calls, triangles, vertex bytes), against
// FLEET_BUDGET of src/core/fleet.js. Exit code 1 when a budget is passed.
//
//   npm run fleet                          the tables, exit 1 over budget
//   npm run fleet -- --json                the same as JSON
//   npm run fleet -- --golden              rewrite tests/tools/golden/*.json from the code as it is now (after a change
//                                          of the wheels or the body made on purpose; the test pins them)
//   npm run fleet -- --golden wheels|body  only one of the two
//
// The maps are counted the way the game builds them: the layouts of src/core/mapgen.js with the rules of
// world/mapbuild.js fleetPiece (a copy: the model of a piece is p.model when the layout names one, else pickVehicle by the
// piece's seed), and the block of world/level.js (its eight street cars, its bus and its six parking places, whose list is
// copied below). Every vehicle goes through the real buildVehicle into a stand-in world, and the chunks are counted as
// World._flush makes them: one batch per material and per 30 m chunk by the middle of the bounding box. What this cannot
// see is whatever the game adds on top (the browser measure is in .autopilot/2026-11-28-wave-17-cars--wip/baseline.md).
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FLEET, FLEET_BUDGET, vehicleOf, placeOf, pickVehicle, pickPaint } from '../src/core/fleet.js';
import { MAP_IDS } from '../src/core/maps.js';
import { generateLayout } from '../src/core/mapgen.js';
import { vehicleGeometry, buildVehicle } from '../src/world/fleet.js';

const CHUNK = 30;                                  // World._flush
const QUARTER = Math.PI / 2;
const quarterOf = (yaw) => (((Math.round((yaw || 0) / QUARTER)) % 4) + 4) % 4;
const PIECE_PAINT = { metalGray: 'silver', metalRed: 'red', metalYellow: 'white' };   // mapbuild.js
const tris = (g) => (g ? g.attributes.position.count / 3 : 0);
const bytesOf = (g) => (g ? g.attributes.position.count * Object.values(g.attributes).reduce((s, a) => s + a.itemSize * a.array.BYTES_PER_ELEMENT, 0) : 0);

// ------------------------------------------------------------------------------------------------ models
/** Every model, whole and burnt out (first paint, no tarpaulin): triangles of the body and wheels with the glass, proxy, wheels. */
export function measureModels() {
  return FLEET.map((v) => {
    const parked = vehicleGeometry(v.id, { state: 'parked', paint: v.look.paints[0], tarp: 0 });
    const burnt = vehicleGeometry(v.id, { state: 'burnt', tarp: 0 });
    return {
      id: v.id, parked: tris(parked.geometry) + tris(parked.glass), burnt: tris(burnt.geometry) + tris(burnt.glass),
      proxy: Math.max(tris(parked.proxy), tris(burnt.proxy)), wheels: parked.wheelTris, glass: tris(parked.glass),
      body: tris(parked.geometry) - parked.wheelTris,
    };
  });
}

// ------------------------------------------------------------------------------------------------ maps
// The block's street cars: level.js World.car / coveredCar in World.build (yaw as _parked turns them: along z is a quarter,
// flip a half turn), the bus of details.js, and PARKING of level.js. A parking place is built when it is free: all six are.
const covered = (x, z) => 1 + (Math.round(Math.abs(x * 3 + z * 7)) % 4);
const BLOCK = [
  { id: 'model3', state: 'burnt', x: -9, z: 3.4, yaw: 0 },
  { id: 'modelY', paint: 'white', tarp: covered(9.5, -3.2), x: 9.5, z: -3.2, yaw: Math.PI },
  { id: 'roadster17', paint: 'red', x: 2.6, z: 12.5, yaw: QUARTER + Math.PI },
  { id: 'modelY', state: 'burnt', x: -3.2, z: -12, yaw: QUARTER },
  { id: 'roadster08', paint: 'green', tarp: covered(0, 24), x: 0, z: 24, yaw: QUARTER },
  { id: 'cyber3', paint: 'steel', tarp: covered(-20, -4), x: -20, z: -4, yaw: 0 },
  { id: 'model3', state: 'burnt', x: 20, z: 4.2, yaw: Math.PI },
  { id: 'roadster26', paint: 'white', x: 3.4, z: -30, yaw: QUARTER + Math.PI },
  { id: 'cyberbus', paint: 'matte', x: 2.5, z: -38.5, yaw: -QUARTER },
  { id: 'semi', paint: 'white', x: 31.5, z: 15.5, yaw: Math.PI },
  { id: 'cyberroadster', x: 14.8, z: 9.6, yaw: 0 },
  { id: 'modelS', paint: 'black', x: -27.5, z: 7.7, yaw: Math.PI },
  { id: 'modelX', paint: 'silver', x: -38.6, z: 8.0, yaw: 0 },
  { id: 'badger', paint: 'matte', x: -8.6, z: 16.8, yaw: -QUARTER },
  { id: 'cybertruck', paint: 'steel', x: 7.6, z: -28.2, yaw: QUARTER },
];

/** The vehicles of a generated map as mapbuild.fleetPiece builds them. */
function piecesOf(mapId) {
  const L = generateLayout(mapId), list = [];
  L.pieces.forEach((p, i) => {
    if (p.type !== 'car' && p.type !== 'bus') return;
    const slot = p.type === 'bus' ? 'bus' : ['car', 'sport'];
    const place = placeOf(p.w, p.d);
    const seed = Math.round(p.x * 10) * 31 + Math.round(p.z * 10) * 17 + i;
    const id = p.model ?? pickVehicle(slot, place.w, place.d, seed);
    if (!id) return;                                // the game draws the collider's box there
    const fire = (L.fires || []).some((f) => Math.abs(f.x - p.x) < 0.3 && Math.abs(f.z - p.z) < 0.3);
    const burnt = fire || p.kind === 'metalChar';
    const tarp = !burnt && slot !== 'bus' && i % 3 === 0 ? 1 + (Math.abs(seed) % 4) : 0;
    const v = vehicleOf(id), want = PIECE_PAINT[p.kind];
    list.push({
      id, x: p.x, y: p.y || 0, z: p.z, yaw: quarterOf(p.yaw) * QUARTER + (seed % 2 ? Math.PI : 0), state: burnt ? 'burnt' : 'parked', tarp, seed,
      paint: burnt ? undefined : v.look.paints.includes(want) ? want : pickPaint(id, seed),
    });
  });
  return list;
}

/** A stand-in for World with what buildVehicle touches: the batches, the shadow proxies, the materials. */
function standIn() {
  const batches = new Map();
  return { gr: null, m: {}, kindOf: new Map(), batches, casterProxies: [], aoProxies: [], _addGeo(mat, geo) { if (!batches.has(mat)) batches.set(mat, []); batches.get(mat).push(geo); } };
}

/** The chunks of 30 m a batch is merged into by World._flush: the geometries of each, keyed by the middle of the bounding box. */
function chunksOf(list) {
  const buckets = new Map();
  for (const g of list) {
    g.computeBoundingBox();
    const b = g.boundingBox, key = Math.floor((b.min.x + b.max.x) / 2 / CHUNK) * 1000 + Math.floor((b.min.z + b.max.z) / 2 / CHUNK);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(g);
  }
  return buckets;
}

/** One map: how many vehicles, burnt, under a tarpaulin, the chunks they stand in, the draw calls, triangles, proxy and vertex bytes. */
export function measureMap(mapId) {
  const list = mapId === 'block' ? BLOCK : piecesOf(mapId), w = standIn();
  for (const o of list) buildVehicle(w, o.id, { x: o.x, y: o.y, z: o.z, yaw: o.yaw, state: o.state, paint: o.paint, tarp: o.tarp, seed: o.seed });
  let calls = 0, cells = 0, trisN = 0, bytes = 0;
  for (const [mat, geos] of w.batches) {
    const n = chunksOf(geos).size;
    calls += n;
    if (mat === w.m.fleetBody) cells = n;
    for (const g of geos) { trisN += tris(g); bytes += bytesOf(g); }
  }
  return {
    id: mapId, vehicles: list.length, burnt: list.filter((o) => o.state === 'burnt').length, tarp: list.filter((o) => o.tarp).length,
    cells, calls, tris: trisN, proxy: w.casterProxies.reduce((s, g) => s + tris(g), 0), bytes,
  };
}

export const measureMaps = () => MAP_IDS.map(measureMap);

// ------------------------------------------------------------------------------------------------ budget
/** The ways the measure passes the budget, as sentences; none when it is within it. */
export function checkBudget(stats, budget = FLEET_BUDGET) {
  const bad = [];
  const over = (what, got, max, unit = '') => { if (got > max) bad.push(`${what}: ${got}${unit} over the budget ${max}${unit}`); };
  for (const m of stats.models) {
    const b = budget.model[m.id];
    if (!b) { bad.push(`model ${m.id}: no budget`); continue; }
    over(`model ${m.id} parked`, m.parked, b.parked);
    over(`model ${m.id} burnt`, m.burnt, b.burnt);
    over(`model ${m.id} proxy`, m.proxy, b.proxy);
  }
  for (const m of stats.maps) {
    const b = budget.map[m.id];
    if (!b) { bad.push(`map ${m.id}: no budget`); continue; }
    over(`map ${m.id} triangles`, m.tris, b.tris);
    over(`map ${m.id} proxy triangles`, m.proxy, b.proxy);
    over(`map ${m.id} draw calls of the body`, m.cells, b.calls);                                  // one per chunk with a vehicle, as before
    over(`map ${m.id} draw calls of the glass`, m.calls - m.cells, budget.callsPerCell * m.cells);   // at most one more in each of them
    over(`map ${m.id} vertex memory`, m.bytes, b.tris * 3 * budget.bytesPerVertex, ' bytes');
  }
  return bad;
}

export function collectStats() { return { models: measureModels(), maps: measureMaps() }; }

// ------------------------------------------------------------------------------------------------ golden numbers
const r4 = (x) => Math.round(x * 1e4) / 1e4;
function boxOf(pos, from, to) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = from; i < to; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], pos[i + k]); b[k + 3] = Math.max(b[k + 3], pos[i + k]); }
  return b.map(r4);
}

/**
 * The golden numbers of tests/tools/fleet-golden.test.mjs for the 26 variants (13 models x parked/burnt): of the wheels
 * (the tail of the geometry) their vertices and bounding box; of the rest of the body its vertices and bounding box and
 * the vertices and bounding box of the proxy. Boxes are [minx, miny, minz, maxx, maxy, maxz], rounded to 0.1 mm.
 */
export function goldenNumbers() {
  const wheels = {}, body = {};
  for (const v of FLEET) {
    for (const state of ['parked', 'burnt']) {
      const out = vehicleGeometry(v.id, { state, paint: state === 'burnt' ? 'char' : v.look.paints[0], tarp: 0 });
      const pos = out.geometry.attributes.position, wv = out.wheelTris * 3, key = v.id + '|' + state;
      wheels[key] = { verts: wv, bbox: boxOf(pos.array, (pos.count - wv) * 3, pos.count * 3) };
      body[key] = {
        verts: pos.count - wv, bbox: boxOf(pos.array, 0, (pos.count - wv) * 3),
        proxyVerts: out.proxy.attributes.position.count, proxyBbox: boxOf(out.proxy.attributes.position.array, 0, out.proxy.attributes.position.count * 3),
      };
    }
  }
  return { wheels, body };
}

const NOTES = {
  wheels: 'Wheels: the vertices at the tail of the model geometry (all wheels, drawn after the body); the bounding box is theirs.',
  body: 'Body: every vertex of the model geometry but the wheels; proxyVerts and proxyBbox are the shadow and occlusion hull.',
};
/** The text of a golden file: one variant to a line. */
function goldenText(which, variants) {
  const note = 'Golden numbers of the 26 variants (13 models x parked/burnt). First taken from the one-file world/fleet.js of commit 1034fec before it was split into src/world/fleet/ (wave 17, task 01); '
    + 'rewritten by `npm run fleet -- --golden` when the ' + which + ' was changed on purpose. ' + NOTES[which] + ' bbox is [minx, miny, minz, maxx, maxy, maxz] in metres, rounded to 0.1 mm.';
  const rows = Object.entries(variants).map(([k, v]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v).replace(/,"/g, ', "').replace(/":/g, '": '));
  return '{\n "_": ' + JSON.stringify(note) + ',\n "variants": {\n' + rows.join(',\n') + '\n }\n}\n';
}

// ------------------------------------------------------------------------------------------------ report
const pad = (s, n) => String(s).padStart(n);
const mb = (b) => (b / 1e6).toFixed(1);

function report(stats, bad) {
  const B = FLEET_BUDGET;
  console.log('MODELS      triangles                                   budget (max)');
  console.log('id               whole    burnt   proxy  wheels    body   glass |   whole    burnt   proxy');
  for (const m of stats.models) {
    const b = B.model[m.id] || {};
    console.log(`${m.id.padEnd(15)}${pad(m.parked, 7)}${pad(m.burnt, 9)}${pad(m.proxy, 8)}${pad(m.wheels, 8)}${pad(m.body, 8)}${pad(m.glass, 8)} |${pad(b.parked ?? '-', 8)}${pad(b.burnt ?? '-', 9)}${pad(b.proxy ?? '-', 8)}`);
  }
  const wheelShare = stats.models.reduce((s, m) => s + m.wheels, 0) / stats.models.reduce((s, m) => s + m.parked, 0);
  console.log(`the thirteen whole models: ${stats.models.reduce((s, m) => s + m.parked, 0)} triangles, ${(wheelShare * 100).toFixed(0)} % of them wheels\n`);
  console.log('MAPS        vehicles (burnt, tarp)  chunks  calls    triangles   proxy     MB |  budget: calls (+glass)   triangles   proxy     MB');
  for (const m of stats.maps) {
    const b = B.map[m.id] || {};
    console.log(`${m.id.padEnd(13)}${pad(m.vehicles, 8)} (${m.burnt}, ${m.tarp})`.padEnd(38) + `${pad(m.cells, 5)}${pad(m.calls, 7)}${pad(m.tris, 13)}${pad(m.proxy, 8)}${pad(mb(m.bytes), 7)} |${pad(b.calls ?? '-', 15)} (+${B.callsPerCell * m.cells})${pad(b.tris ?? '-', 12)}${pad(b.proxy ?? '-', 8)}${pad(b.tris ? mb(b.tris * 3 * B.bytesPerVertex) : '-', 7)}`);
  }
  console.log(`\nvertex: ${B.bytesPerVertex} bytes (position, normal, colour, surf, uv), no indices`);
  if (bad.length) { console.log('\nOVER THE BUDGET:'); for (const s of bad) console.log('  ' + s); } else console.log('\nwithin the budget');
}

// ------------------------------------------------------------------------------------------------ main
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.includes('--golden')) {
    const at = args[args.indexOf('--golden') + 1], which = at === 'wheels' || at === 'body' ? [at] : ['wheels', 'body'];
    const numbers = goldenNumbers(), dir = fileURLToPath(new URL('../tests/tools/golden/', import.meta.url));
    for (const w of which) { fs.writeFileSync(dir + w + '.json', goldenText(w, numbers[w])); console.log('wrote tests/tools/golden/' + w + '.json'); }
  } else {
    const stats = collectStats(), bad = checkBudget(stats);
    if (args.includes('--json')) console.log(JSON.stringify({ ...stats, over: bad }, null, 1)); else report(stats, bad);
    if (bad.length) process.exitCode = 1;
  }
}
