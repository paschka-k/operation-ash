// The budget of the parked vehicles (wave 17, task 01; wave 18, task 05: the wreck that has not burnt, 'wrecked'; wave 18, task 06: the far level and
// the ceilings lowered to the cars of wave 18): what each model and each map may cost, measured in Node by
// tools/fleet-stats.mjs (npm run fleet) against FLEET_BUDGET of src/core/fleet.js. Needs three.js, so it lives here and
// not in tests/core. The tests that change the budget work on copies of it.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test, assert } from '../harness.mjs';
import { FLEET, FLEET_BUDGET } from '../../src/core/fleet.js';
import { MAP_IDS } from '../../src/core/maps.js';
import { collectStats, checkBudget, measureMap, variantOf } from '../../tools/fleet-stats.mjs';
import { generateLayout, vehicleLook } from '../../src/core/mapgen.js';
import { RELEASES } from '../../src/core/releases.js';
import { t, setLang, getLang } from '../../src/config.js';

const STATS = collectStats();
const copy = (o) => JSON.parse(JSON.stringify(o));
/** A budget exactly as big as what was measured (the tightest that passes). */
function tight() {
  const b = copy(FLEET_BUDGET);
  for (const m of STATS.models) b.model[m.id] = { parked: m.parked, burnt: m.burnt, wrecked: m.wrecked, proxy: m.proxy, far: { ...m.far } };
  for (const m of STATS.maps) b.map[m.id] = { tris: m.tris, far: m.far, calls: m.cells, proxy: m.proxy };
  return b;
}

test('budget: every model and every map is measured', () => {
  assert.deepEqual(STATS.models.map((m) => m.id), FLEET.map((v) => v.id));
  assert.deepEqual(STATS.maps.map((m) => m.id), MAP_IDS);
  for (const m of STATS.models) assert.ok(m.parked > 0 && m.burnt > 0 && m.wrecked > 0 && m.proxy > 0 && m.wheels > 0 && m.wheels < m.parked, m.id);
  // and the far level of each, in the three states, far fewer triangles than the near one
  for (const m of STATS.models) for (const s of ['parked', 'burnt', 'wrecked']) assert.ok(m.far[s] > 0 && m.far[s] < m[s], m.id + ' ' + s + ' far');
  // the block's vehicles: 8 street cars and the bus listed in the tool, the 6 places of PARKING (level.js) as they are, in 7 chunks of 30 m
  const block = STATS.maps.find((m) => m.id === 'block');
  assert.equal(block.vehicles, 15);
  assert.equal(block.cells, 7);
  for (const m of STATS.maps) assert.ok(m.vehicles >= 1 && m.cells >= 1 && m.cells <= m.vehicles && m.calls >= m.cells, m.id);
  // the far level: a body in the same cells as the near body (the three of a place go together), one draw call each and no glass, far fewer triangles
  for (const m of STATS.maps) {
    assert.equal(m.farCalls, m.cells, m.id + ': the far level draws one call per cell');
    assert.ok(m.far > 0 && m.far < m.tris * 0.3, m.id + ': the far level is under 30 % of the near one (' + m.far + ' of ' + m.tris + ')');
    assert.equal(m.bytes, m.nearBytes + m.farBytes, m.id + ': the memory is both levels');
  }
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
  for (const m of STATS.models) {
    for (const key of ['parked', 'burnt', 'wrecked']) {
      const b = tight();
      b.model[m.id].far[key] -= 1;
      const bad = checkBudget(STATS, b);
      assert.equal(bad.length, 1, `${m.id} far ${key} one under: ${bad.join('; ')}`);
      assert.ok(bad[0].includes(`model ${m.id} far ${key}`), bad[0]);
    }
  }
  for (const m of STATS.maps) {
    for (const key of ['tris', 'far', 'proxy', 'calls']) {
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

test('budget: the triangles of the fleet are the ones `npm run fleet` prints (the release notes and the README of 1.8.0 print them: tests/core/releases.test.mjs)', () => {
  // `npm run fleet` at the end of wave 18, task 06. The numbers of 1.7.0 (88920 and 106826, 72592 and 40 %) are gone: task 03 made the bodies of the
  // wrecks, the interiors and the lamps cheaper or dearer, and task 05 put wrecks that have not burnt in place of some whole cars and of the scorched
  // ones (they have their cabin, their panes and their small parts, a burnt-out car has none). tests/core/releases.test.mjs holds the text of 1.7.0 to
  // the numbers of 1.7.0; the text of 1.8.0 takes these, and the far level of this task.
  const tris = (id) => STATS.maps.find((m) => m.id === id).tris, far = (id) => STATS.maps.find((m) => m.id === id).far;
  assert.equal(tris('block'), 87606);
  assert.equal(tris('night'), 100386);
  assert.equal(far('block'), 14912, 'the far level of the block');
  assert.equal(far('night'), 18344, 'the far level of the night map');
  assert.equal(STATS.models.reduce((s, m) => s + m.parked, 0), 76522);
  assert.equal(STATS.models.reduce((s, m) => s + m.far.parked, 0), 12288, 'the thirteen whole models at the far level');
  assert.equal(Math.round(STATS.models.reduce((s, m) => s + m.wheels, 0) / STATS.models.reduce((s, m) => s + m.parked, 0) * 100), 41, 'the wheels are 41 % of them');
});

test('budget: the ceilings of FLEET_BUDGET are what the cars cost at the end of wave 18 plus 10 % (rounded up to ten), no more: lowered with the cars', () => {
  // 1.7.0 left them at the base of 1.6.0 (92544 triangles for the thirteen models, 113148 on the block): 21 % over what the cars cost
  const ok = (what, ceiling, actual) => assert.ok(ceiling >= actual && ceiling <= actual * 1.1 + 10, `${what}: the ceiling ${ceiling} against ${actual} (at most ${Math.floor(actual * 1.1 + 10)})`);
  for (const m of STATS.models) {
    const b = FLEET_BUDGET.model[m.id];
    ok(m.id + ' parked', b.parked, m.parked); ok(m.id + ' burnt', b.burnt, m.burnt);
    // a wreck that has not burnt may cost what a whole car may (tests/core/fleet.test.mjs): the ceiling of the whole car, over what the wreck costs
    ok(m.id + ' wrecked (the ceiling of the whole car)', b.wrecked, m.parked); assert.ok(m.wrecked <= b.wrecked, m.id + ' wrecked');
    for (const s of ['parked', 'burnt', 'wrecked']) ok(m.id + ' far ' + s, b.far[s], m.far[s]);
    assert.equal(b.proxy, m.proxy, m.id + ': the proxy has not changed');
  }
  for (const m of STATS.maps) {
    const b = FLEET_BUDGET.map[m.id];
    ok(m.id + ' tris', b.tris, m.tris); ok(m.id + ' far', b.far, m.far);
    assert.equal(b.calls, m.cells, m.id + ': one call a chunk');
    assert.equal(b.proxy, m.proxy, m.id + ': the proxy has not changed');
  }
  assert.equal(FLEET_BUDGET.farShare, 0.3, 'a far model is at most 30 % of its near level');
  assert.equal(FLEET_BUDGET.callsPerCell, 1);
});

test('budget: a far level that costs more than its share of the near level is over the budget whatever its own ceiling says', () => {
  const b = tight();
  const m = STATS.models[0], big = Math.floor(m.parked * FLEET_BUDGET.farShare) + 1;
  const stats = { ...STATS, models: STATS.models.map((x) => (x === m ? { ...x, far: { ...x.far, parked: big } } : x)) };
  b.model[m.id].far.parked = big + 100;                       // its own ceiling would let it through
  const bad = checkBudget(stats, b);
  assert.equal(bad.length, 1, bad.join('; '));
  assert.ok(bad[0].includes(`model ${m.id} far parked share of the near level`), bad[0]);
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
  // Task 06: the glass of a car goes in the chunk of its body (it follows its body from the near level to the far one), not in the chunk of its own box: the
  // semi and one roadster of the block stood with their body in one chunk and their glass in the next, among the glass of other cars, and the block gets
  // 7 chunks of glass in place of 6 when every cell is near (a far cell has no glass, so at a distance it is fewer, not more).
  const EXTRA = { block: 7, night: 8, factory: 3, port: 1, oldtown: 1, airfield: 1, construction: 2, railyard: 0, winter: 0, desert: 0 };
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
  assert.deepEqual(count(/_addGeo\(mat, geo, like\) \{/g), [['fleet-stats.mjs', 1]], 'the stand-in of a world');
  assert.deepEqual(count(/\? 'char' :/g), [['fleet-stats.mjs', 1]], 'a wreck is char, a whole car the first paint of its model');
  assert.deepEqual(count(/look\.paints\[0\]/g), [['fleet-stats.mjs', 1]], 'the first paint of a model');
});

test('budget: the memory of the vertices counts 56 bytes a vertex, both levels kept, and does not grow past 22.3 MB on the night map (the ceiling too)', () => {
  const night = STATS.maps.find((m) => m.id === 'night');
  assert.equal(night.bytes, (night.tris + night.far) * 3 * FLEET_BUDGET.bytesPerVertex, 'position, normal, colour, surf, uv: 14 floats, no indices; the near level and the far one');
  assert.ok(night.bytes <= 22.32e6, 'the night map: ' + night.bytes + ' bytes against 22.3 MB');
  // the ceiling itself, which the measure is held to (a test above), is under it too. 22.3 MB was the ceiling of 1.7.0 on the night map (the base of 1.6.0, 132808 triangles of one
  // level, left in place), not what 1.7.0 used: that was 17.9 MB. 1.8.0 keeps two levels in 19.9 MB and lowers the ceiling to 21.9 (the test below holds the notes to these numbers)
  for (const [id, b] of Object.entries(FLEET_BUDGET.map)) assert.ok((b.tris + b.far) * 3 * FLEET_BUDGET.bytesPerVertex <= 22.32e6, id + ': the ceiling of its memory is 22.3 MB at most');
  const fat = tight();                                 // as big as the measure, so that the byte count alone can trip it (the wheels of task 02 left the fleet far under the base)
  fat.bytesPerVertex = 55;                              // the vertices got a byte fatter than the budget knows
  assert.ok(checkBudget(STATS, fat).some((s) => s.includes('vertex memory')));
});

/** A string of the game's interface in one language (the language of the game is restored). */
function inGame(lang, key) {
  const was = getLang();
  setLang(lang);
  try { return t(key); } finally { setLang(was); }
}
const record180 = () => RELEASES.find((r) => r.version === '1.8.0');
const mb = (bytes) => (bytes / 1e6).toFixed(1);

test('budget: the notes of 1.8.0 name the memory of the vertices as it grew from the 1.7.0 the record of 1.7.0 gives, and the ceiling of 22.3 MB on its own, in both languages', () => {
  // 1.7.0 kept one level: the triangles its record prints (tests/core/releases.test.mjs holds the record of 1.7.0 to them), 56 bytes a vertex, no indices
  const WAS = { block: 88920, night: 106826 }, WAS_CEILING_NIGHT = 132808;
  const was = (id) => WAS[id] * 3 * FLEET_BUDGET.bytesPerVertex, now = (id) => STATS.maps.find((m) => m.id === id).bytes;
  // the figures worked out by hand from `npm run fleet` (night 17.9 -> 19.9, block 14.9 -> 17.2) and the ceiling of 1.7.0
  assert.deepEqual(['night', 'block'].map((id) => [mb(was(id)), mb(now(id)), mb(now(id) - was(id))]), [['17.9', '19.9', '2.0'], ['14.9', '17.2', '2.3']]);
  assert.equal(mb(WAS_CEILING_NIGHT * 3 * FLEET_BUDGET.bytesPerVertex), '22.3');
  const b = FLEET_BUDGET.map.night, budgetNow = mb((b.tris + b.far) * 3 * FLEET_BUDGET.bytesPerVertex);
  assert.equal(budgetNow, '21.9', 'the budget of the night map now');
  const rec = record180();
  const ru = rec.notes.ru.find((s) => s.startsWith('Игра не тяжелее')), en = rec.notes.en.find((s) => s.startsWith('The game is not heavier'));
  assert.ok(ru && en, 'the note of the weight');
  const comma = (s) => s.replace('.', ',');
  const grew = (id) => [mb(was(id)), mb(now(id)), mb(now(id) - was(id))];
  const [nw, nn, ng] = grew('night'), [bw, bn, bg] = grew('block');
  const ruLine = (name, [w, n, g]) => `на «${name}» с ${comma(w)} до ${comma(n)} МБ (на ${comma(g)} МБ больше)`;
  assert.ok(ru.includes(ruLine('Ночном центре', [nw, nn, ng])), 'ru: the night map');
  assert.ok(ru.includes(ruLine('Квартале', [bw, bn, bg])), 'ru: the block');
  assert.ok(ru.includes(`Потолок памяти на ночной карте, ${comma(mb(WAS_CEILING_NIGHT * 3 * FLEET_BUDGET.bytesPerVertex))} МБ, не пройден: бюджет парка для неё теперь ${comma(budgetNow)} МБ, занято ${comma(nn)} МБ.`), 'ru: the ceiling');
  const enLine = (name, [w, n, g]) => `on "${name}" from ${w} to ${n} MB (${g} MB more)`;
  assert.ok(en.includes(enLine(inGame('en', 'map_night'), [nw, nn, ng])), 'en: the night map');
  assert.ok(en.includes(enLine(inGame('en', 'map_block'), [bw, bn, bg])), 'en: the block');
  assert.ok(en.includes(`The ceiling of the memory on the night map, ${mb(WAS_CEILING_NIGHT * 3 * FLEET_BUDGET.bytesPerVertex)} MB, is not passed: the budget of the fleet for it is ${budgetNow} MB now and ${nn} MB is used.`), 'en: the ceiling');
  // the note no longer says the game got lighter than it was in the memory: the old claim "about 20 MB, under the 22.3 it was" is gone
  assert.ok(!/меньше прежних|under the 22\.3/.test(ru + ' ' + en), 'no "under the 22.3 it was"');
  // and the README says the same, with the same figures (it is the text of the current release)
  const readme = fs.readFileSync(fileURLToPath(new URL('../../README.md', import.meta.url)), 'utf8');
  const readmeLine = (name, [w, n, g]) => `"${name}" from ${w} to about ${n} MB (${g} MB more)`;
  assert.ok(readme.includes(readmeLine(inGame('en', 'map_night'), [nw, nn, ng])), 'README: the night map');
  assert.ok(readme.includes(readmeLine(inGame('en', 'map_block'), [bw, bn, bg])), 'README: the block');
  assert.ok(readme.includes(`the ceiling of ${mb(WAS_CEILING_NIGHT * 3 * FLEET_BUDGET.bytesPerVertex)} MB on the night map is not passed (the budget for it is ${budgetNow} MB now)`), 'README: the ceiling');
  assert.ok(!/under the 22\.3 MB they were|about 20 MB/.test(readme), 'README: no "about 20 MB, under the 22.3 MB they were"');
});

test('budget: the cheaper body of a burnt car in the notes of 1.8.0 is the measured share, rounded: the body of a burnt car without its wheels against the one of 1.7.0, 13 models', () => {
  // the burnt-out body without wheels, in triangles, as 1.7.0 built it (tests/tools/golden/body.json at 54f472b: verts / 3)
  const WAS = {
    semi: 2836, roadster08: 4764, roadster17: 4496, roadster26: 5394, model3: 4880, modelS: 4900, modelX: 5144, modelY: 4756,
    badger: 4164, cyberbus: 4376, cyber3: 4608, cyberroadster: 4880, cybertruck: 4864,
  };
  assert.deepEqual(Object.keys(WAS), FLEET.map((v) => v.id));
  const shares = FLEET.map((v) => {
    const out = variantOf(v.id, 'burnt');
    return 1 - (out.geometry.attributes.position.count / 3 - out.wheelTris) / WAS[v.id];
  });
  const lo = Math.min(...shares) * 100, hi = Math.max(...shares) * 100;
  assert.equal(lo.toFixed(1), '31.5');
  assert.equal(hi.toFixed(1), '45.2');
  const rec = record180(), a = Math.round(lo), z = Math.round(hi);
  assert.deepEqual([a, z], [32, 45]);
  assert.ok(rec.notes.ru.join(' ').includes(`на ${a}-${z} % дешевле`), 'ru notes');
  assert.ok(rec.notes.en.join(' ').includes(`${a} to ${z} % cheaper`), 'en notes');
  assert.ok(rec.changes.changed.join(' ').includes(`${a} to ${z} % cheaper`), 'the changelog');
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
