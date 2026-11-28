// The budget of the parked vehicles (wave 17, task 01): what each model and each map may cost, measured in Node by
// tools/fleet-stats.mjs (npm run fleet) against FLEET_BUDGET of src/core/fleet.js. Needs three.js, so it lives here and
// not in tests/core. The tests that change the budget work on copies of it.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test, assert } from '../harness.mjs';
import { FLEET, FLEET_BUDGET } from '../../src/core/fleet.js';
import { MAP_IDS } from '../../src/core/maps.js';
import { collectStats, checkBudget } from '../../tools/fleet-stats.mjs';

const STATS = collectStats();
const copy = (o) => JSON.parse(JSON.stringify(o));
/** A budget exactly as big as what was measured (the tightest that passes). */
function tight() {
  const b = copy(FLEET_BUDGET);
  for (const m of STATS.models) b.model[m.id] = { parked: m.parked, burnt: m.burnt, proxy: m.proxy };
  for (const m of STATS.maps) b.map[m.id] = { tris: m.tris, calls: m.cells, proxy: m.proxy };
  return b;
}

test('budget: every model and every map is measured', () => {
  assert.deepEqual(STATS.models.map((m) => m.id), FLEET.map((v) => v.id));
  assert.deepEqual(STATS.maps.map((m) => m.id), MAP_IDS);
  for (const m of STATS.models) assert.ok(m.parked > 0 && m.burnt > 0 && m.proxy > 0 && m.wheels > 0 && m.wheels < m.parked, m.id);
  // the block's vehicles are listed in the tool by hand (level.js): 8 on the streets, the bus, 6 parking places, in 7 chunks of 30 m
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
    for (const key of ['parked', 'burnt', 'proxy']) {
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
