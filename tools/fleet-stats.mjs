// What the parked vehicles cost, measured in Node (wave 17): the triangles of each model (whole, burnt out, wrecked, proxy, wheels),
// and of the vehicles of each map (how many, in how many chunks, how many draw calls, triangles, vertex bytes), against
// FLEET_BUDGET of src/core/fleet.js. Exit code 1 when a budget is passed. Wave 18, task 06: every model and every map is counted at both levels
// of detail: tris and calls are the near level (every cell near: the most a frame can draw of it), far and farCalls the far level, and the
// vertex memory (bytes) both of them, which the game keeps all the time.
//
//   npm run fleet                          the tables, exit 1 over budget
//   npm run fleet -- --json                the same as JSON
//   npm run fleet -- --golden              rewrite tests/tools/golden/*.json from the code as it is now (after a change
//                                          of the wheels or the body made on purpose; the test pins them)
//   npm run fleet -- --golden wheels|body  only one of the two
//
// The maps are counted the way the game builds them: the layouts of src/core/mapgen.js with the look of each vehicle
// piece that world/mapbuild.js fleetPiece draws, which is vehicleLook of src/core/mapgen.js, asked here as there (no copy of the rule:
// burnt for a fire, wrecked for scorched metal and a quarter of the whole ones, a tarpaulin on every third), and the block of world/level.js (its eight street cars and its bus, listed
// below, and its six parking places, PARKING of level.js itself). Every vehicle goes through the real buildVehicle into a stand-in world, and the chunks are counted as
// World._flush makes them: one batch per material and per 30 m chunk by the middle of the bounding box. What this cannot
// see is whatever the game adds on top (the browser measure is in .autopilot/2026-11-28-wave-17-cars--wip/baseline.md).
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FLEET, FLEET_BUDGET, vehicleOf } from '../src/core/fleet.js';
import { MAP_IDS } from '../src/core/maps.js';
import { generateLayout, vehicleLook } from '../src/core/mapgen.js';
import { vehicleGeometry, buildVehicle } from '../src/world/fleet.js';
import { PARKING } from '../src/world/level.js';

const CHUNK = 30;                                  // World._flush
const QUARTER = Math.PI / 2;
const tris = (g) => (g ? g.attributes.position.count / 3 : 0);
const bytesOf = (g) => (g ? g.attributes.position.count * Object.values(g.attributes).reduce((s, a) => s + a.itemSize * a.array.BYTES_PER_ELEMENT, 0) : 0);

// ------------------------------------------------------------------------------------------------ models
/**
 * The paint a variant of a model is built in when nothing else names one: the first the model comes in, char for a burnt-out
 * one (a paint that is given wins on a whole car and on a wreck that has not burnt). The one place that says it: the tests import it.
 */
export const paintOf = (id, state = 'parked', paint = undefined) => (state === 'burnt' ? 'char' : (paint ?? vehicleOf(id).look.paints[0]));
/** A model in the dress the budget and the golden numbers count it in: its default paint, no tarpaulin (cached by vehicleGeometry). */
export const variantOf = (id, state = 'parked', lod = 'near') => vehicleGeometry(id, { state, paint: paintOf(id, state), tarp: 0, lod });

/** The states a model is counted in, as vehicleGeometry knows them. */
export const STATES = ['parked', 'burnt', 'wrecked'];

/**
 * Every model, whole, burnt out and wrecked (first paint, no tarpaulin): triangles of the body and wheels with the glass, proxy, wheels; and far, the
 * same three of the far level (its glass is none: its panes are body).
 */
export function measureModels() {
  return FLEET.map((v) => {
    const parked = variantOf(v.id), burnt = variantOf(v.id, 'burnt'), wrecked = variantOf(v.id, 'wrecked');
    const far = Object.fromEntries(STATES.map((s) => [s, tris(variantOf(v.id, s, 'far').geometry)]));
    return {
      id: v.id, parked: tris(parked.geometry) + tris(parked.glass), burnt: tris(burnt.geometry) + tris(burnt.glass),
      wrecked: tris(wrecked.geometry) + tris(wrecked.glass), far,
      proxy: Math.max(tris(parked.proxy), tris(burnt.proxy), tris(wrecked.proxy)), wheels: parked.wheelTris, glass: tris(parked.glass),
      body: tris(parked.geometry) - parked.wheelTris,
    };
  });
}

// ------------------------------------------------------------------------------------------------ maps
// The block's street cars: level.js World.car / coveredCar in World.build (yaw as _parked turns them: along z is a quarter,
// flip a half turn), the bus of details.js, and PARKING of level.js (as it is, not a copy). A parking place is built when it is free: all six are.
// tests/tools/fleet-fit.test.mjs holds this list to the cars World.build really stands (their model, place, state and paint).
const covered = (x, z) => 1 + (Math.round(Math.abs(x * 3 + z * 7)) % 4);
export const BLOCK = [
  { id: 'model3', state: 'burnt', x: -9, z: 3.4, yaw: 0 },
  { id: 'modelY', paint: 'white', tarp: covered(9.5, -3.2), x: 9.5, z: -3.2, yaw: Math.PI },
  { id: 'roadster17', paint: 'red', x: 2.6, z: 12.5, yaw: QUARTER + Math.PI },
  { id: 'modelY', state: 'burnt', x: -3.2, z: -12, yaw: QUARTER },
  { id: 'roadster08', paint: 'green', tarp: covered(0, 24), x: 0, z: 24, yaw: QUARTER },
  { id: 'cyber3', paint: 'steel', tarp: covered(-20, -4), x: -20, z: -4, yaw: 0 },
  { id: 'model3', state: 'wrecked', paint: 'blue', x: 20, z: 4.2, yaw: Math.PI },
  { id: 'roadster26', paint: 'white', x: 3.4, z: -30, yaw: QUARTER + Math.PI },
  { id: 'cyberbus', paint: 'matte', x: 2.5, z: -38.5, yaw: -QUARTER },
  ...PARKING,
];

/** The vehicles of a generated map as mapbuild.fleetPiece builds them: the look of each car and bus piece that has a model (vehicleLook). */
function piecesOf(mapId) {
  const L = generateLayout(mapId), list = [];
  L.pieces.forEach((p, i) => {
    if (p.type !== 'car' && p.type !== 'bus') return;
    const look = vehicleLook(p, i, L.fires);
    if (look) list.push(look);                      // without a model the game draws the collider's box there
  });
  return list;
}

/**
 * A stand-in for World with what buildVehicle touches: the batches (by material), the shadow proxies, the materials;
 * gr records the materials it prepares. The one stand-in of the tool and of the tests that build a vehicle in Node.
 */
export function standIn() {
  const prepared = [], batches = new Map();
  return {
    prepared, batches, gr: { prepareMaterial: (m) => prepared.push(m) }, m: {}, kindOf: new Map(), casterProxies: [], aoProxies: [],
    // `like`: the geometry whose box says which 30 m cell the batch goes in (World._addGeo): the far body and the glass of a place go where its near body goes
    _addGeo(mat, geo, like) { if (like) geo.userData.like = like; if (!batches.has(mat)) batches.set(mat, []); batches.get(mat).push(geo); },
  };
}

/**
 * The chunks of 30 m a batch is merged into by World._flush: the geometries of each, keyed by the middle of the bounding box (of the geometry
 * `like` that a far body and a glass pane name, the near body of their place).
 */
function chunksOf(list) {
  const buckets = new Map();
  for (const g of list) {
    g.computeBoundingBox();
    const like = g.userData.like;
    if (like && !like.boundingBox) like.computeBoundingBox();
    const b = (like || g).boundingBox, key = Math.floor((b.min.x + b.max.x) / 2 / CHUNK) * 1000 + Math.floor((b.min.z + b.max.z) / 2 / CHUNK);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(g);
  }
  return buckets;
}

/**
 * One map: how many vehicles, burnt, wrecked, under a tarpaulin, the chunks they stand in, and the near level: its draw calls (the chunks of the body,
 * cells, and of the glass), triangles and vertex bytes; the far level: its draw calls (farCalls: one per chunk, as many as cells), triangles (far) and
 * bytes; the proxy; and bytes, all the vertex memory of both levels.
 */
export function measureMap(mapId) {
  const list = mapId === 'block' ? BLOCK : piecesOf(mapId), w = standIn();
  for (const o of list) buildVehicle(w, o.id, { x: o.x, y: o.y, z: o.z, yaw: o.yaw, state: o.state, paint: o.paint, tarp: o.tarp, seed: o.seed });
  let calls = 0, cells = 0, trisN = 0, nearBytes = 0, farCalls = 0, farTris = 0, farBytes = 0;
  for (const [mat, geos] of w.batches) {
    const n = chunksOf(geos).size;
    if (mat === w.m.fleetBodyFar) { farCalls = n; for (const g of geos) { farTris += tris(g); farBytes += bytesOf(g); } continue; }
    calls += n;
    if (mat === w.m.fleetBody) cells = n;
    for (const g of geos) { trisN += tris(g); nearBytes += bytesOf(g); }
  }
  return {
    id: mapId, vehicles: list.length, burnt: list.filter((o) => o.state === 'burnt').length, wrecked: list.filter((o) => o.state === 'wrecked').length,
    tarp: list.filter((o) => o.tarp).length,
    cells, calls, tris: trisN, far: farTris, farCalls, proxy: w.casterProxies.reduce((s, g) => s + tris(g), 0), nearBytes, farBytes, bytes: nearBytes + farBytes,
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
    over(`model ${m.id} wrecked`, m.wrecked, b.wrecked);
    over(`model ${m.id} proxy`, m.proxy, b.proxy);
    // the far level (wave 18, task 06): a share of the near level, and a ceiling of its own
    for (const s of STATES) {
      over(`model ${m.id} far ${s}`, m.far[s], b.far[s]);
      over(`model ${m.id} far ${s} share of the near level`, m.far[s], Math.floor(m[s] * budget.farShare));
    }
  }
  for (const m of stats.maps) {
    const b = budget.map[m.id];
    if (!b) { bad.push(`map ${m.id}: no budget`); continue; }
    over(`map ${m.id} triangles`, m.tris, b.tris);
    over(`map ${m.id} far triangles`, m.far, b.far);
    over(`map ${m.id} draw calls of the far level`, m.farCalls, b.calls);                          // one per chunk, and no glass
    over(`map ${m.id} proxy triangles`, m.proxy, b.proxy);
    over(`map ${m.id} draw calls of the body`, m.cells, b.calls);                                  // one per chunk with a vehicle, as before
    over(`map ${m.id} draw calls of the glass`, m.calls - m.cells, budget.callsPerCell * m.cells);   // at most one more in each of them
    over(`map ${m.id} vertex memory`, m.bytes, (b.tris + b.far) * 3 * budget.bytesPerVertex, ' bytes');       // both levels are kept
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
 * The golden numbers of tests/tools/fleet-golden.test.mjs for the 39 variants (13 models x parked/burnt/wrecked): of the wheels
 * (the tail of the geometry) their vertices and bounding box; of the rest of the body its vertices and bounding box and
 * the vertices and bounding box of the proxy; and for the far level of each (key + '|far', in body) the vertices and the box of its body and
 * of its wheels. Boxes are [minx, miny, minz, maxx, maxy, maxz], rounded to 0.1 mm.
 */
export function goldenNumbers() {
  const wheels = {}, body = {};
  for (const v of FLEET) {
    for (const state of STATES) {
      const out = variantOf(v.id, state);
      const pos = out.geometry.attributes.position, wv = out.wheelTris * 3, key = v.id + '|' + state;
      wheels[key] = { verts: wv, bbox: boxOf(pos.array, (pos.count - wv) * 3, pos.count * 3) };
      body[key] = {
        verts: pos.count - wv, bbox: boxOf(pos.array, 0, (pos.count - wv) * 3),
        proxyVerts: out.proxy.attributes.position.count, proxyBbox: boxOf(out.proxy.attributes.position.array, 0, out.proxy.attributes.position.count * 3),
      };
      // the far level (wave 18, task 06): its body and its wheels in one entry (it has no proxy of its own, it takes the one of the near level)
      const far = variantOf(v.id, state, 'far'), fpos = far.geometry.attributes.position, fwv = far.wheelTris * 3;
      body[key + '|far'] = {
        verts: fpos.count - fwv, bbox: boxOf(fpos.array, 0, (fpos.count - fwv) * 3),
        wheelVerts: fwv, wheelBbox: boxOf(fpos.array, (fpos.count - fwv) * 3, fpos.count * 3),
      };
    }
  }
  return { wheels, body };
}

const NOTES = {
  wheels: 'Wheels: the vertices at the tail of the model geometry (all wheels, drawn after the body); the bounding box is theirs.',
  body: 'Body: every vertex of the model geometry but the wheels; proxyVerts and proxyBbox are the shadow and occlusion hull. The entries ending in |far are the far level (wave 18, task 06, 39 more): its body (verts, bbox) and its wheels (wheelVerts, wheelBbox) in one entry, no proxy of its own.',
};
/** The text of a golden file: one variant to a line. */
function goldenText(which, variants) {
  const note = 'Golden numbers of the 39 variants (13 models x parked/burnt/wrecked). First taken from the one-file world/fleet.js of commit 1034fec before it was split into src/world/fleet/ (wave 17, task 01; the 26 variants '
    + 'of parked and burnt), the wrecked ones added in wave 18; rewritten by `npm run fleet -- --golden` when the ' + which + ' was changed on purpose. ' + NOTES[which] + ' bbox is [minx, miny, minz, maxx, maxy, maxz] in metres, rounded to 0.1 mm.';
  const rows = Object.entries(variants).map(([k, v]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v).replace(/,"/g, ', "').replace(/":/g, '": '));
  return '{\n "_": ' + JSON.stringify(note) + ',\n "variants": {\n' + rows.join(',\n') + '\n }\n}\n';
}

// ------------------------------------------------------------------------------------------------ report
const pad = (s, n) => String(s).padStart(n);
const mb = (b) => (b / 1e6).toFixed(1);

function report(stats, bad) {
  const B = FLEET_BUDGET;
  console.log('MODELS      triangles, near level (far level: the three in the last columns)       budget (max)');
  console.log('id               whole    burnt  wrecked   proxy  wheels    body   glass |   whole    burnt  wrecked   proxy | far: whole  burnt wrecked (budget whole)');
  for (const m of stats.models) {
    const b = B.model[m.id] || {};
    console.log(`${m.id.padEnd(15)}${pad(m.parked, 7)}${pad(m.burnt, 9)}${pad(m.wrecked, 9)}${pad(m.proxy, 8)}${pad(m.wheels, 8)}${pad(m.body, 8)}${pad(m.glass, 8)} |${pad(b.parked ?? '-', 8)}${pad(b.burnt ?? '-', 9)}${pad(b.wrecked ?? '-', 9)}${pad(b.proxy ?? '-', 8)} |${pad(m.far.parked, 11)}${pad(m.far.burnt, 7)}${pad(m.far.wrecked, 8)}${pad(b.far ? b.far.parked : '-', 8)}`);
  }
  const wheelShare = stats.models.reduce((s, m) => s + m.wheels, 0) / stats.models.reduce((s, m) => s + m.parked, 0);
  const farWhole = stats.models.reduce((s, m) => s + m.far.parked, 0);
  console.log(`the thirteen whole models: ${stats.models.reduce((s, m) => s + m.parked, 0)} triangles, ${(wheelShare * 100).toFixed(0)} % of them wheels; at the far level ${farWhole}\n`);
  console.log('MAPS        vehicles (burnt, wrecked, tarp)  chunks  calls    triangles   proxy | far: calls   triangles |     MB (both levels) |  budget: calls (+glass)   triangles    far   proxy     MB');
  for (const m of stats.maps) {
    const b = B.map[m.id] || {};
    console.log(`${m.id.padEnd(13)}${pad(m.vehicles, 8)} (${m.burnt}, ${m.wrecked}, ${m.tarp})`.padEnd(46) + `${pad(m.cells, 5)}${pad(m.calls, 7)}${pad(m.tris, 13)}${pad(m.proxy, 8)} |${pad(m.farCalls, 11)}${pad(m.far, 12)} |${pad(mb(m.bytes), 8)}              |${pad(b.calls ?? '-', 15)} (+${B.callsPerCell * m.cells})${pad(b.tris ?? '-', 12)}${pad(b.far ?? '-', 7)}${pad(b.proxy ?? '-', 8)}${pad(b.tris ? mb((b.tris + b.far) * 3 * B.bytesPerVertex) : '-', 7)}`);
  }
  console.log(`\nvertex: ${B.bytesPerVertex} bytes (position, normal, colour, surf, uv), no indices; both levels are kept in memory (the far level is at most ${B.farShare * 100} % of the near one)`);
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
