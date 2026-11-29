// The budget of the parked vehicles (wave 17, task 01; wave 18, task 05: the wreck that has not burnt, 'wrecked'): what each model and each map may cost, measured in Node by
// tools/fleet-stats.mjs (npm run fleet) against FLEET_BUDGET of src/core/fleet.js. Needs three.js, so it lives here and
// not in tests/core. The tests that change the budget work on copies of it.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test, assert } from '../harness.mjs';
import { FLEET, FLEET_BUDGET } from '../../src/core/fleet.js';
import { MAP_IDS } from '../../src/core/maps.js';
import { collectStats, checkBudget, measureMap } from '../../tools/fleet-stats.mjs';
import { generateLayout, vehicleLook } from '../../src/core/mapgen.js';

const STATS = collectStats();
const copy = (o) => JSON.parse(JSON.stringify(o));
/** A budget exactly as big as what was measured (the tightest that passes). */
function tight() {
  const b = copy(FLEET_BUDGET);
  for (const m of STATS.models) b.model[m.id] = { parked: m.parked, burnt: m.burnt, wrecked: m.wrecked, proxy: m.proxy };
  for (const m of STATS.maps) b.map[m.id] = { tris: m.tris, calls: m.cells, proxy: m.proxy };
  return b;
}

test('budget: every model and every map is measured', () => {
  assert.deepEqual(STATS.models.map((m) => m.id), FLEET.map((v) => v.id));
  assert.deepEqual(STATS.maps.map((m) => m.id), MAP_IDS);
  for (const m of STATS.models) assert.ok(m.parked > 0 && m.burnt > 0 && m.wrecked > 0 && m.proxy > 0 && m.wheels > 0 && m.wheels < m.parked, m.id);
  // the block's vehicles: 8 street cars and the bus listed in the tool, the 6 places of PARKING (level.js) as they are, in 7 chunks of 30 m
  const block = STATS.maps.find((m) => m.id === 'block');
  assert.equal(block.vehicles, 15);
  assert.equal(block.cells, 7);
  for (const m of STATS.maps) assert.ok(m.vehicles >= 1 && m.cells >= 1 && m.cells <= m.vehicles && m.calls >= m.cells, m.id);
});

test('budget: the fleet is within FLEET_BUDGET, every model and every map', () => {
  assert.deepEqual(checkBudget(STATS), []);
});

test('budget: a measure passes only a budget that is big enough, down to one triangle', () => {
  assert.deepEqual(checkBudget(STATS, tight()), [], 'the tightest budget passes');
  for (const m of STATS.models) {
    for (const key of ['parked', 'burnt', 'wrecked', 'proxy']) {
      const b = tight();
      b.model[m.id][key] -= 1;
      const bad = checkBudget(STATS, b);
      assert.equal(bad.length, 1, `${m.id} ${key} one under: ${bad.join('; ')}`);
      assert.ok(bad[0].includes(`model ${m.id} ${key}`), bad[0]);
    }
  }
  for (const m of STATS.maps) {
    for (const key of ['tris', 'proxy', 'calls']) {
      const b = tight();
      b.map[m.id][key] -= 1;
      const bad = checkBudget(STATS, b);
      assert.ok(bad.length >= 1 && bad.every((s) => s.includes('map ' + m.id)), `${m.id} ${key} one under: ${bad.join('; ')}`);
    }
  }
});

test('budget: the glass may cost one draw call more per chunk with a vehicle, and no more', () => {
  // absolute: the calls are the chunks of the bodies plus the chunks of the glass whatever the measure found (the glass is
  // there since wave 17 task 03), so the test holds with the glass in the fleet and without it
  const withGlass = (glass) => ({ ...STATS, maps: STATS.maps.map((m) => ({ ...m, calls: m.cells + glass(m) })) });
  assert.deepEqual(checkBudget(withGlass(() => 0)), [], 'no glass at all');
  assert.deepEqual(checkBudget(withGlass((m) => m.cells * FLEET_BUDGET.callsPerCell)), [], 'a batch of glass in every chunk');
  const bad = checkBudget(withGlass((m) => (m.id === 'block' ? m.cells + 1 : 0)));
  assert.equal(bad.length, 1, 'one call more than that: ' + bad.join('; '));
  assert.ok(bad[0].includes('map block draw calls of the glass'), bad[0]);
  // the opaque chunks do not grow: a chunk more than the budget knows is over, glass or no glass
  const grown = { ...STATS, maps: STATS.maps.map((m) => (m.id === 'night' ? { ...m, cells: m.cells + 1, calls: m.calls + 1 } : m)) };
  assert.ok(checkBudget(grown).some((s) => s.includes('map night draw calls of the body')));
});

test('budget: the triangles of the fleet are the ones `npm run fleet` prints (the release notes and the README of 1.8.0 print them: task 06)', () => {
  // `npm run fleet` at the end of wave 18, task 05. The numbers of 1.7.0 (88920 and 106826, 72592 and 40 %) are gone: task 03 made the bodies of the
  // wrecks, the interiors and the lamps cheaper or dearer, and this task puts wrecks that have not burnt in place of some whole cars and of the scorched
  // ones (they have their cabin, their panes and their small parts, a burnt-out car has none). tests/core/releases.test.mjs holds the text of 1.7.0 to
  // the numbers of 1.7.0; the text of 1.8.0 takes these.
  const tris = (id) => STATS.maps.find((m) => m.id === id).tris;
  assert.equal(tris('block'), 87606);
  assert.equal(tris('night'), 100386);
  assert.equal(STATS.models.reduce((s, m) => s + m.parked, 0), 76522);
  assert.equal(Math.round(STATS.models.reduce((s, m) => s + m.wheels, 0) / STATS.models.reduce((s, m) => s + m.parked, 0) * 100), 41, 'the wheels are 41 % of them');
});

test('budget: the vehicles of the maps are counted by the look the game draws them in: burnt, wrecked and whole, from core/mapgen vehicleLook, the one place that says it', () => {
  const rule = (f) => fs.readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
  // no second copy of the rule in the tool or in the world layer: neither of them names the look that makes a car burnt or wrecked
  for (const f of ['../../tools/fleet-stats.mjs', '../../src/world/mapbuild.js']) {
    assert.ok(!/kind === 'metalChar'/.test(rule(f)) && /vehicleLook\(/.test(rule(f)), f + ': asks vehicleLook, has no rule of its own');
  }
  // and what the tool counts is what the layout says: the states of the vehicles of every map, and the number of them on fire
  const was = { burnt: 0, wrecked: 0, parked: 0 };
  for (const m of STATS.maps) {
    if (m.id === 'block') continue;
    const L = generateLayout(m.id), looks = L.pieces.map((p, i) => ((p.type === 'car' || p.type === 'bus') ? vehicleLook(p, i, L.fires) : null)).filter(Boolean);
    assert.equal(m.vehicles, looks.length, m.id);
    assert.equal(m.burnt, looks.filter((l) => l.state === 'burnt').length, m.id + ' burnt');
    assert.equal(m.wrecked, looks.filter((l) => l.state === 'wrecked').length, m.id + ' wrecked');
    assert.equal(m.tarp, looks.filter((l) => l.tarp).length, m.id + ' tarpaulins');
    for (const l of looks) was[l.state]++;
  }
  assert.deepEqual(was, { burnt: 12, wrecked: 11, parked: 10 }, 'the nine maps: on fire, wrecked, whole');
  // the block, as it is built: two burnt-out cars, one wreck that has not burnt (the third of the three that were burnt out), tarpaulins on three
  const block = STATS.maps.find((m) => m.id === 'block');
  assert.deepEqual([block.vehicles, block.burnt, block.wrecked, block.tarp], [15, 2, 1, 3]);
  // a wrecked variant in the counts: a map of nothing but wrecks costs the wrecks, not the whole cars (a map is its vehicles' sum)
  assert.equal(measureMap('night').wrecked, 5);
});

test('budget: the clear glass costs one draw call per chunk with a car that has panes, map by map: a wreck that has not burnt has panes, a burnt-out one has none', () => {
  // calls beyond the base of FLEET_BUDGET (one per chunk with a vehicle): +1 for every chunk with a car that has windows. At the end of 1.7.0 (the
  // notes of 1.7.0 print it) the table was { block: 6, night: 6, factory: 2, construction: 1, port: 1, oldtown: 1, airfield: 1, railyard: 0, winter: 0,
  // desert: 0 }. Wave 18, task 05: the wrecks that have not burnt keep part of their panes, and a chunk that had only burnt-out cars has a batch of
  // glass now: the night 6 -> 8, the factory 2 -> 3, the construction site 1 -> 2 (the others as before). The text of 1.8.0 (task 06) prints these.
  const EXTRA = { block: 6, night: 8, factory: 3, port: 1, oldtown: 1, airfield: 1, construction: 2, railyard: 0, winter: 0, desert: 0 };
  const got = {};
  for (const m of STATS.maps) got[m.id] = m.calls - FLEET_BUDGET.map[m.id].calls;
  assert.deepEqual(got, EXTRA);
});

test('budget: the stand-in of a World for buildVehicle and the default paint of a variant are written once, in tools/fleet-stats.mjs', () => {
  // four copies of the stand-in and seven of the choice of paint were the same thing said again: a change of what
  // buildVehicle touches or of the first paint of a model had to be made in all of them. The tests import both.
  const here = fileURLToPath(import.meta.url), dir = path.dirname(here);
  const files = [fileURLToPath(new URL('../../tools/fleet-stats.mjs', import.meta.url)),
    ...fs.readdirSync(dir).filter((n) => n.endsWith('.test.mjs')).map((n) => path.join(dir, n))].filter((f) => f !== here);
  const count = (re) => files.map((f) => [path.basename(f), (fs.readFileSync(f, 'utf8').match(re) || []).length]).filter(([, n]) => n);
  assert.deepEqual(count(/_addGeo\(mat, geo\) \{/g), [['fleet-stats.mjs', 1]], 'the stand-in of a world');
  assert.deepEqual(count(/\? 'char' :/g), [['fleet-stats.mjs', 1]], 'a wreck is char, a whole car the first paint of its model');
  assert.deepEqual(count(/look\.paints\[0\]/g), [['fleet-stats.mjs', 1]], 'the first paint of a model');
});

test('budget: the memory of the vertices counts 56 bytes a vertex and does not grow', () => {
  const night = STATS.maps.find((m) => m.id === 'night');
  assert.equal(night.bytes, night.tris * 3 * FLEET_BUDGET.bytesPerVertex, 'position, normal, colour, surf, uv: 14 floats, no indices');
  assert.ok(night.bytes <= 22.32e6, 'the night map: ' + night.bytes + ' bytes against 22.3 MB');
  const fat = tight();                                 // as big as the measure, so that the byte count alone can trip it (the wheels of task 02 left the fleet far under the base)
  fat.bytesPerVertex = 55;                              // the vertices got a byte fatter than the budget knows
  assert.ok(checkBudget(STATS, fat).some((s) => s.includes('vertex memory')));
});

test('budget: npm run fleet prints its tables and exits 0 within the budget', () => {
  const tool = fileURLToPath(new URL('../../tools/fleet-stats.mjs', import.meta.url));
  const r = spawnSync(process.execPath, [tool, '--json'], { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.equal(j.models.length, 13);
  assert.equal(j.maps.length, 10);
  assert.deepEqual(j.over, []);
  const t = spawnSync(process.execPath, [tool], { encoding: 'utf8' });
  assert.equal(t.status, 0);
  assert.ok(/within the budget/.test(t.stdout) && /model3/.test(t.stdout) && /night/.test(t.stdout));
});
