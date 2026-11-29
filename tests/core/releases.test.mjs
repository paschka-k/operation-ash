// Releases: one record per deploy, the version of package.json, and the two generated files.
import fs from 'node:fs';
import { test, assert } from '../harness.mjs';
import { RELEASES, renderChangelog, renderReleaseNotes, compareVersions } from '../../src/core/releases.js';
import { MAP_IDS } from '../../src/core/maps.js';
import { FLEET } from '../../src/core/fleet.js';
import { t, setLang, getLang, QUALITY } from '../../src/config.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const SECTIONS = ['added', 'changed', 'fixed', 'removed'];
const byVersion = (v) => RELEASES.find((r) => r.version === v);
/** A string of the game's interface in one language (the language of the game is restored). */
function inGame(lang, key) {
  const was = getLang();
  setLang(lang);
  try { return t(key); } finally { setLang(was); }
}

test('releases: package.json carries the version of the newest record', () => {
  assert.equal(JSON.parse(read('package.json')).version, RELEASES[0].version);
});

test('releases: package-lock.json carries the same version (or npm install rewrites it)', () => {
  const lock = JSON.parse(read('package-lock.json')), version = JSON.parse(read('package.json')).version;
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
});

test('releases: every deploy lists what was still rough, from the project records of its commit', () => {
  // .autopilot/PROGRESS.md of e3e6751 names three known bugs, of dc62181 eight; earlier deploys have "not done"
  assert.equal(byVersion('1.4.1').known.length, 3, '1.4.1');
  assert.equal(byVersion('1.4.0').known.length, 8, '1.4.0');
  for (const r of RELEASES) assert.ok(r.known.length >= 1, r.version + ' says nothing about what was rough');
});

test('releases: the notes call maps and weapons by the names the game shows', () => {
  for (const lang of ['ru', 'en']) {
    const maps = byVersion('1.5.0').notes[lang].join(' ').toLowerCase();
    for (const id of MAP_IDS) {
      const name = inGame(lang, 'map_' + id);
      assert.ok(maps.includes(name.toLowerCase()), lang + ' 1.5.0 misses the map "' + name + '"');
    }
    const fixes = byVersion('1.4.1').notes[lang].join(' ');
    for (const key of ['w_rifle', 'w_carbine']) {
      assert.ok(fixes.includes(inGame(lang, key)), lang + ' 1.4.1 misses the weapon "' + inGame(lang, key) + '"');
    }
    const launcher = byVersion('1.6.0').notes[lang].join(' ');
    assert.ok(launcher.includes(inGame(lang, 'w_rocket')), lang + ' 1.6.0 misses the weapon "' + inGame(lang, 'w_rocket') + '"');
    // wave 17 says on which maps the cars cost more draw calls, and calls those maps by the names the game shows
    const cars = byVersion('1.7.0').notes[lang].join(' ').toLowerCase();
    for (const id of ['block', 'night']) {
      const name = inGame(lang, 'map_' + id);
      assert.ok(cars.includes(name.toLowerCase()), lang + ' 1.7.0 misses the map "' + name + '"');
    }
  }
});

/**
 * What a player must not read: the id of one of the thirteen models of core/fleet.js as it stands in the code (model3, modelS,
 * badger, cyberbus ...: case matters, "models" is a word), a make, or a name that file gives to a prototype.
 */
const ID_RE = new RegExp(String.raw`\b(?:${FLEET.map((v) => v.id).join('|')})\b`);
const NAME_RE = /tesla|тесла|hoffman|badger|cyber(?:truck|bus|roadster|3)|roadster|\bmodel\s[3sxy]\b/i;
const MAKE = { test: (s) => ID_RE.test(s) || NAME_RE.test(s) };

test('releases: wave 17 names no make, no model and no id of a car in what the player reads', () => {
  // the game has no logos, emblems, plates or names of cars (the ids model3 and the like stay inside the code)
  for (const v of FLEET) {
    assert.ok(MAKE.test('the ' + v.id + ' stands there'), 'the check misses the id ' + v.id);
    assert.ok(MAKE.test('the `' + v.id + '` van'), 'the id in code ticks is caught: ' + v.id);
  }
  for (const name of ['Tesla', 'Тесла', 'Model 3', 'Model S', 'Model X', 'Model Y', 'Cybertruck', 'CyberBus', 'Cyber3', 'CyberRoadster', 'BADGER', 'Hoffman', 'Roadster']) assert.ok(MAKE.test('a ' + name + ' stands there'), 'the check misses ' + name);
  assert.ok(!MAKE.test('a few models of cars, all the front lamps of the semitrailer'), 'ordinary words are not names');
  const rec = byVersion('1.7.0');
  const text = [...rec.notes.ru, ...rec.notes.en, rec.title.ru, rec.title.en, ...rec.known.flatMap((k) => [k.ru, k.en])];
  for (const s of text) assert.ok(!MAKE.test(s), 'names a make, a model or an id: ' + s.slice(0, 60));
});

// The draw calls the clear glass adds, per map, as `npm run fleet` counts them against the base of FLEET_BUDGET (the same
// table stands in tests/tools/fleet-budget.test.mjs against the measure): +1 for every 30 m cell with a car that has windows.
const EXTRA_CALLS = { block: 6, night: 6, factory: 2, port: 1, oldtown: 1, airfield: 1, construction: 1, railyard: 0, winter: 0, desert: 0 };

// Wave 18, task 06: the clear glass goes in the chunk of its body, and the wrecks that have not burnt keep their windows: with every cell near, the extra calls per map
// as `npm run fleet` counts them (tests/tools/fleet-budget.test.mjs, the same table): the block 7, the night 8, the industrial zone 3, the construction site 2, three maps 1.
const EXTRA_CALLS_18 = { block: 7, night: 8, factory: 3, port: 1, oldtown: 1, airfield: 1, construction: 2, railyard: 0, winter: 0, desert: 0 };

/** {map name: more draw calls} from a text that says "6 (<names>), 2 (<names>)" in the way of its language. */
function callsNamed(text, lang) {
  const group = lang === 'ru' ? /на (\d+) \(([^)]*)\)/g : /(\d+) more on \(([^)]*)\)/g, name = lang === 'ru' ? /«([^»]+)»/g : /"([^"]+)"/g;
  const got = {};
  for (const [, n, names] of text.matchAll(group)) for (const [, nm] of names.matchAll(name)) got[nm] = Number(n);
  return got;
}

test('releases: the notes and the README name the seven maps where the clear glass costs more draw calls, with the right numbers', () => {
  const rec = byVersion('1.7.0');
  for (const lang of ['ru', 'en']) {
    const note = rec.notes[lang].find((s) => /вызов|draw calls/.test(s) && /Цена|price/.test(s));
    assert.ok(note, lang + ': the note of the price');
    const want = {};
    for (const [id, n] of Object.entries(EXTRA_CALLS)) if (n) want[inGame(lang, 'map_' + id)] = n;
    assert.deepEqual(callsNamed(note, lang), want, lang + ' notes');
    assert.ok(note.includes(lang === 'ru' ? 'на семи картах' : 'on seven maps'), lang + ': says seven');
    assert.ok(!/на этих двух|on these two/.test(note), lang + ': no "these two maps"');
  }
  // the README is the text of the current release: the table of wave 18 (EXTRA_CALLS_18, below)
  const readme = read('README.md');
  const para = readme.slice(readme.indexOf('Measured:'), readme.indexOf('## Photoscans'));
  const want = {};
  for (const [id, n] of Object.entries(EXTRA_CALLS_18)) if (n) want[inGame('en', 'map_' + id)] = n;
  assert.deepEqual(callsNamed(para, 'en'), want, 'README');
  assert.ok(para.includes('on seven maps') && !/on both/.test(para), 'README says seven maps, not both');
});

test('releases: the triangle counts in the record of 1.7.0 are the ones npm run fleet measured at the end of wave 17, and the README (of 1.8.0) takes those of wave 18', () => {
  // the record of 1.7.0 is the past and keeps its numbers: the block 113148 -> 88920, the night 132808 -> 106826, the thirteen whole models 92544 -> 72592.
  // tests/tools/fleet-budget.test.mjs holds the measure of wave 18 to the numbers of the README: the block 87606, the night 100386, the thirteen 76522, and
  // the far level 14912, 18344 and 12288.
  const rec = byVersion('1.7.0'), known = rec.known.map((k) => k.ru + ' ' + k.en).join(' ') + ' ' + rec.changes.changed.join(' '), readme = read('README.md');
  for (const want of ['113 148 -> 88 920', '132 808 -> 106 826', '113148 -> 88920', '132808 -> 106826', '92544 -> 72592']) assert.ok(known.includes(want), 'the record says ' + want);
  for (const want of ['87 606 triangles of cars instead of 113 148', '100 386 instead of 132 808', '76 522 triangles at the near level and 12 288 at the far one', '14 912 and 18 344']) assert.ok(readme.includes(want), 'the README says ' + want);
  for (const old of ['88 932', '88932', '72604']) assert.ok(!known.includes(old) && !readme.includes(old), 'the count of ' + old + ' was before the seams of the van were cut');
});

test('releases: the note on the invisible box holds the numbers the tests hold: 1 cm, 2 cm burnt, 5 cm for the tractor, the van and the pickup of the block', () => {
  // tests/tools/fleet-fit.test.mjs lets a body stand out of its box by TOL, and the lower boxes of the three parked vehicles
  // of the block (world/level.js parkedBoxes) keep 3 to 4 cm of the body outside: the text names the number the test holds
  assert.equal(Number(/const TOL = ([0-9.]+);/.exec(read('tests/tools/fleet-fit.test.mjs'))[1]), 0.05);
  const rec = byVersion('1.7.0'), readme = read('README.md');
  const ru = rec.notes.ru.find((s) => s.includes('Невидимая коробка')), en = rec.notes.en.find((s) => s.includes('invisible box'));
  for (const [what, re] of [['1 см', /не больше чем на 1 см/], ['2 см', /на 2\)/], ['5 см', /до 5 см/], ['тягач', /тягач/], ['фургон', /фургон/], ['пикап', /пикап/]]) assert.match(ru, re, 'ru: ' + what);
  for (const [what, re] of [['1 cm', /1 cm at most/], ['2 cm', /2 cm on a burnt car/], ['5 cm', /up to 5 cm/], ['tractor', /tractor/], ['van', /van/], ['pickup', /pickup/]]) assert.match(en, re, 'en: ' + what);
  const box = readme.slice(readme.indexOf('- Boxes:'), readme.indexOf('The cost is written down'));
  for (const re of [/by 1 cm at most/, /a burnt one by 2 cm/, /up to 5 cm/, /tractor/, /van/, /pickup/]) assert.match(box, re, 'README: ' + re);
});

test('releases: the README says of the upper box what the notes of 1.8.0 say: the roof and the windows, a face coarser than the cabin, the bonnet and the boot lid outside it', () => {
  // the numbers are the ones tests/tools/fleet-fit.test.mjs measures (0.26 to 0.65 m before the windscreen at 1.2 m, up to 1 m behind a roadster)
  const readme = read('README.md'), box = readme.slice(readme.indexOf('- Boxes:'), readme.indexOf('The cost is written down'));
  assert.ok(box.length > 200, 'the Boxes paragraph was found');
  assert.ok(box.includes('a shot at the roof or the windows hits the car'), 'the roof and the windows');
  assert.ok(!/or the bonnet|the bonnet hits/.test(box), 'no promise of a shot at the bonnet');
  for (const re of [/coarser than the cabin/, /0\.26 to 0\.65 m of air before the windscreen at 1\.2 m/, /up to 1 m behind the cabin of a roadster/, /stops in the air/, /bonnet and the boot lid are not in it/]) assert.match(box, re, 'README: ' + re);
});

test('releases: 1.7.0 carries over what 1.6.0 said was rough about the phone, as it is still true', () => {
  const known = byVersion('1.7.0').known;
  const has = (lang, ...res) => known.some((k) => res.every((re) => re.test(k[lang])));
  assert.ok(has('ru', /На телефоне фотосканы выключены по умолчанию/, /\?scans/, /качество низкое, пока вы не выберете своё/), 'ru: photoscans off and low quality on a phone');
  assert.ok(has('en', /On a phone the photoscans are off by default/, /\?scans/, /quality is low until you pick your own/), 'en: photoscans off and low quality on a phone');
  assert.ok(has('ru', /Полный экран и ландшафт игра просит по первому касанию, браузер вправе отказать/), 'ru: full screen and landscape');
  assert.ok(has('en', /asks for full screen and landscape on the first tap and the browser may refuse/), 'en: full screen and landscape');
});

test('releases: the changelog puts the bloom thresholds where they are, BLOOM_THRESHOLD of src/core/fleet.js, and not in the lamp block', () => {
  const added = byVersion('1.7.0').changes.added.join(' ');
  assert.ok(/`BLOOM_THRESHOLD \{day 3\.0, night 1\.2\}` in `src\/core\/fleet\.js`/.test(added), 'where the thresholds live');
  assert.ok(!/LAMPS` in[^.]*bloom \{/.test(added), 'the lamp block no longer holds them');
});

test('releases: the changelog says what moved on the generated maps, bonfires of the port included, and does not say the counts are the same', () => {
  const changed = byVersion('1.7.0').changes.changed.join('\n');
  assert.ok(!changed.includes('(their counts are the same)'), 'the port has 3 bonfires now, it had 2');
  assert.ok(changed.includes(`"${inGame('en', 'map_port')}" has 3 bonfires instead of 2`), 'the port\'s bonfires');
  assert.ok(/crates, barrels, spawn places and pickup places are the same/.test(changed), 'the counts that did stay');
});

test('releases: the past stays as it was (the oldest ten, in order), versions strictly falling, dates never rising, new on top', () => {
  // Only the tail is pinned: a new deploy puts a record on top and leaves the ten below it alone.
  const past = ['1.7.0', '1.6.0', '1.5.0', '1.4.1', '1.4.0', '1.3.0', '1.2.0', '1.1.0', '1.0.1', '1.0.0'];
  const versions = RELEASES.map((r) => r.version);
  assert.ok(versions.length >= past.length, 'the history lost a record');
  assert.deepEqual(versions.slice(-past.length), past);
  assert.equal(new Set(versions).size, versions.length, 'a version listed twice');
  for (let i = 1; i < RELEASES.length; i++) {
    assert.ok(compareVersions(RELEASES[i - 1].version, RELEASES[i].version) > 0, RELEASES[i].version);
    assert.ok(RELEASES[i - 1].date >= RELEASES[i].date, RELEASES[i].version + ' date');
  }
  for (const r of RELEASES) assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
});

test('releases: a past deploy names its commit (7 hex, unique), the current one has none yet', () => {
  assert.equal(RELEASES[0].commit, null);
  assert.equal(byVersion('1.5.0').commit, 'ad82339', 'the commit that was deployed as 1.5.0');
  assert.equal(byVersion('1.6.0').commit, '447faef', 'the commit that was deployed as 1.6.0');
  assert.equal(byVersion('1.7.0').commit, '54f472b', 'the commit that was deployed as 1.7.0');
  const seen = new Set();
  for (const r of RELEASES.slice(1)) {
    assert.match(r.commit, /^[0-9a-f]{7}$/, r.version);
    assert.ok(!seen.has(r.commit), 'duplicate ' + r.commit);
    seen.add(r.commit);
  }
});

test('releases: every record has both languages, notes and at least one change', () => {
  for (const r of RELEASES) {
    for (const l of ['ru', 'en']) {
      assert.ok(r.title[l] && r.title[l].length > 3, r.version + ' title ' + l);
      assert.ok(r.notes[l].length >= 2 && r.notes[l].every((s) => typeof s === 'string' && s.length > 10), r.version + ' notes ' + l);
    }
    assert.deepEqual(Object.keys(r.changes).sort(), [...SECTIONS].sort(), r.version);
    assert.ok(SECTIONS.some((k) => r.changes[k].length > 0), r.version + ' changes');
    for (const k of r.known) assert.ok(k.ru && k.en, r.version + ' known');
  }
  assert.ok(RELEASES[0].known.length >= 2, 'the current release is honest about what is rough');
});

/** Every string of a record with its path: titles, notes, changes, known. */
function* stringsOf(v, path = '') {
  if (typeof v === 'string') yield [path, v];
  else if (Array.isArray(v)) for (let i = 0; i < v.length; i++) yield* stringsOf(v[i], path + '[' + i + ']');
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) yield* stringsOf(x, path + '.' + k);
}
/** Any character below 0x20 but the line feed: a tab or a bell that an unescaped backslash in a JS string leaves in the text. */
const CONTROL = /[\x00-\x09\x0b-\x1f]/;

test('releases: no string of any record has a control character but the line feed (a backslash t in a JS string is a tab)', () => {
  // the check itself: it sees the tab that `\tools` makes, a carriage return, a bell and the end of the range, and passes a line feed and a backslash that is written twice
  for (const bad of ['a\tb', 'a\rb', 'a\x07b', 'a\x00b', 'a\x1fb', 'a\x08b']) assert.ok(CONTROL.test(bad), 'the check misses ' + JSON.stringify(bad));
  for (const ok of ['a\nb', 'C:\\tools\\play', ' ~ ', '«Квартал» · —']) assert.ok(!CONTROL.test(ok), 'the check flags ' + JSON.stringify(ok));
  let n = 0;
  for (const r of RELEASES) {
    for (const [path, str] of stringsOf(r, r.version)) {
      n++;
      assert.ok(!CONTROL.test(str), path + ' has a control character at ' + str.search(CONTROL) + ': ' + JSON.stringify(str.slice(Math.max(0, str.search(CONTROL) - 20), str.search(CONTROL) + 20)));
    }
  }
  assert.ok(n > 300, 'the strings were read: ' + n);
  // and the two generated files carry none either
  for (const f of ['CHANGELOG.md', 'RELEASE_NOTES.md']) assert.ok(!CONTROL.test(read(f)), f + ' has a control character at ' + read(f).search(CONTROL));
});

test('releases: 1.8.0 shows the command that starts the launcher from any folder with its backslashes, in both languages and in the generated notes', () => {
  const rec = byVersion('1.8.0');
  const ru = rec.notes.ru.find((s) => s.startsWith('Запуск на Windows')), en = rec.notes.en.find((s) => s.startsWith('Launch on Windows'));
  // in this file '\\' is one backslash: the text reads node "<game folder>\tools\play.mjs"
  assert.ok(ru.includes('node "<папка игры>\\tools\\play.mjs"'), 'ru: the command');
  assert.ok(en.includes('node "<game folder>\\tools\\play.mjs"'), 'en: the command');
  assert.ok(read('RELEASE_NOTES.md').includes('node "<game folder>\\tools\\play.mjs"'), 'the generated notes show it');
});

test('releases: the changelog groups changes by section, skips empty ones and marks the current release', () => {
  const fake = [
    { version: '2.0.0', date: '2030-01-02', commit: null, title: { ru: 'р', en: 'Second' }, notes: { ru: [], en: [] }, changes: { added: ['A one'], changed: [], fixed: ['F one', 'F two'], removed: [] }, known: [] },
    { version: '1.0.0', date: '2030-01-01', commit: 'abc1234', title: { ru: 'р', en: 'First' }, notes: { ru: [], en: [] }, changes: { added: ['Start'], changed: [], fixed: [], removed: [] }, known: [] },
  ];
  const md = renderChangelog(fake);
  assert.ok(md.startsWith('# Changelog\n'));
  assert.ok(md.indexOf('## 2.0.0 - 2030-01-02 (this release)') < md.indexOf('## 1.0.0 - 2030-01-01 (commit abc1234)'));
  assert.ok(md.includes('### Added\n\n- A one\n\n### Fixed\n\n- F one\n- F two\n'));
  assert.ok(!md.includes('### Changed') && !md.includes('### Removed'));
  assert.ok(md.endsWith('\n') && !md.endsWith('\n\n'));
});

test('releases: the release notes read per release, with known issues only where there are some', () => {
  const fake = [
    { version: '2.0.0', date: '2030-01-02', commit: null, title: { ru: 'р', en: 'Second' }, notes: { ru: ['р'], en: ['Fast cars', 'New map'] }, changes: { added: ['x'], changed: [], fixed: [], removed: [] }, known: [{ ru: 'р', en: 'Rough edge' }] },
    { version: '1.0.0', date: '2030-01-01', commit: 'abc1234', title: { ru: 'р', en: 'First' }, notes: { ru: ['р'], en: ['Hello'] }, changes: { added: ['x'], changed: [], fixed: [], removed: [] }, known: [] },
  ];
  const md = renderReleaseNotes(fake);
  assert.ok(md.startsWith('# Release notes\n'));
  assert.ok(md.includes('## 2.0.0: Second\n\n2030-01-02, this release\n\n- Fast cars\n- New map\n\nKnown issues:\n\n- Rough edge\n'));
  assert.ok(md.includes('## 1.0.0: First\n\n2030-01-01, commit abc1234\n\n- Hello\n'));
  assert.equal(md.split('Known issues:').length, 2);
});

// ---- 1.8.0 (wave 18)
// The numbers of the fleet in its text: `npm run fleet` and tests/tools/fleet-budget.test.mjs hold the measure of Node to the first group; the second is the measure of the
// browser (task 06, `?autostart&noscans`, 1280 x 720, the view from `playerStart`, the draw calls and triangles that the cars add to the frame) and stands in the text only.
const WAVE18 = {
  node: ['87 606', '100 386', '14 912', '18 344'],
  start: { block: [13, 9, '88 920', '45 964'], night: [7, 6, '38 708', '17 064'] },
  worst: { block: [13, 14], night: [14, 16], factory: [5, 6], construction: [3, 4] },
};
const names = (lang, ids) => ids.map((id) => inGame(lang, 'map_' + id));

test('releases: 1.8.0 is the top record, with no commit yet, and 1.7.0 below it has the commit of its deploy', () => {
  assert.equal(RELEASES[0].version, '1.8.0');
  assert.equal(RELEASES[0].commit, null);
  assert.equal(RELEASES[1].version, '1.7.0');
  assert.equal(RELEASES[1].commit, '54f472b');
  assert.match(RELEASES[0].date, /^2026-11-29$/, 'the day it was built');
});

test('releases: 1.8.0 names no make, no model and no id of a car in what the player reads, in either language', () => {
  const rec = byVersion('1.8.0');
  const text = [...rec.notes.ru, ...rec.notes.en, rec.title.ru, rec.title.en, ...rec.known.flatMap((k) => [k.ru, k.en])];
  assert.ok(text.length > 20, 'the text is read');
  for (const s of text) assert.ok(!MAKE.test(s), 'names a make, a model or an id: ' + s.slice(0, 60));
  // the developer's list may name the code (ids of the code stay out of it too, except where it quotes a function), but never a make
  for (const s of Object.values(rec.changes).flat()) assert.ok(!/tesla|тесла|hoffman/i.test(s), 'a make in the changelog: ' + s.slice(0, 60));
});

test('releases: the numbers of the fleet in the text of 1.8.0 and in the README are the ones npm run fleet prints and the browser measured, in both languages', () => {
  const rec = byVersion('1.8.0'), readme = read('README.md');
  for (const lang of ['ru', 'en']) {
    const notes = rec.notes[lang].join(' '), known = rec.known.map((k) => k[lang]).join(' ');
    for (const n of WAVE18.node) assert.ok(notes.includes(n), lang + ' notes: ' + n);
    for (const [id, [from, to, trisFrom, trisTo]] of Object.entries(WAVE18.start)) {
      const name = inGame(lang, 'map_' + id);
      assert.ok(notes.includes(name), lang + ' notes name the map ' + name);
      assert.ok(notes.includes(from + ' -> ' + to) && notes.includes(trisFrom + ' -> ' + trisTo), lang + ' ' + id + ': ' + from + ' -> ' + to + ' calls, ' + trisFrom + ' -> ' + trisTo + ' triangles');
    }
    assert.ok(notes.includes('48 %'), lang + ': at least 48 % fewer triangles from the start');
    // what the cars cost when every cell is near: more than 1.7.0 on four maps, named by the names the game shows, with the numbers
    for (const [id, [was, now]] of Object.entries(WAVE18.worst)) {
      const name = inGame(lang, 'map_' + id), at = known.indexOf('«' + name + '» ' + now) >= 0 || known.indexOf('"' + name + '" ' + now) >= 0;
      assert.ok(at, lang + ' known: ' + name + ' ' + now + ' instead of ' + was);
      assert.ok(known.includes(lang === 'ru' ? now + ' вместо ' + was : now + ' instead of ' + was), lang + ' known: ' + now + ' instead of ' + was);
    }
  }
  // the README says the same numbers
  for (const n of WAVE18.node) assert.ok(readme.includes(n), 'README: ' + n);
  assert.ok(readme.includes('13 -> 9 draw calls and 88 920 -> 45 964 triangles') && readme.includes('7 -> 6 and 38 708 -> 17 064'), 'README: the start of the block and of the night map');
  // and the worst case of the record is the table that fleet-budget.test.mjs holds: base calls (the cells) plus the glass
  for (const [id, [was, now]] of Object.entries(WAVE18.worst)) assert.ok(now > was && now - was <= 2, id + ': one or two more than 1.7.0');
  assert.deepEqual(Object.fromEntries(Object.entries(EXTRA_CALLS_18).filter(([, n]) => n)), { block: 7, night: 8, factory: 3, port: 1, oldtown: 1, airfield: 1, construction: 2 });
});

test('releases: the thresholds of the level of detail in the text of 1.8.0 and in the README are those of config.js', () => {
  const rec = byVersion('1.8.0'), readme = read('README.md');
  const L = (q) => QUALITY[q].fleetLod;
  const ru = rec.notes.ru.find((s) => s.startsWith('Деталь по расстоянию')), en = rec.notes.en.find((s) => s.startsWith('Level of detail'));
  assert.ok(ru && en, 'the note of the level of detail');
  assert.ok(ru.includes(L('medium').near + ' и ' + L('medium').far + ' м на среднем') && ru.includes(L('low').near + ' и ' + L('low').far + ' м на низком') && ru.includes(L('high').near + ' и ' + L('high').far + ' м на высоком'), 'ru thresholds');
  assert.ok(en.includes(L('medium').near + ' and ' + L('medium').far + ' m on medium') && en.includes(L('low').near + ' and ' + L('low').far + ' m on low') && en.includes(L('high').near + ' and ' + L('high').far + ' m on high'), 'en thresholds');
  assert.ok(readme.includes(L('medium').near + ' m on medium quality and back at ' + L('medium').far + ' m') && readme.includes(L('low').near + ' and ' + L('low').far + ' m on low') && readme.includes(L('high').near + ' and ' + L('high').far + ' m on high'), 'README thresholds');
});

test('releases: 1.8.0 says what was not checked or not done, as the tasks reported it', () => {
  const known = byVersion('1.8.0').known;
  const has = (lang, ...res) => known.some((k) => res.every((re) => re.test(k[lang])));
  // the black frame of the Galaxy S21 FE was not checked on the hardware; the protection and the ?debug page are what was built
  assert.ok(has('ru', /Galaxy S21 FE/, /не проверен на железе/, /\?debug/), 'ru: the black frame');
  assert.ok(has('en', /Galaxy S21 FE/, /not checked on the hardware/, /`\?debug`/), 'en: the black frame');
  // the safe mode only on a card that works
  assert.ok(has('ru', /Безопасный режим проверен только на исправной видеокарте/), 'ru: the safe mode');
  assert.ok(has('en', /safe mode was checked only on a working graphics card/), 'en: the safe mode');
  // a wreck has no open doors and no bonnet
  assert.ok(has('ru', /разбитых машин нет открытых дверей и капота/), 'ru: no open doors');
  assert.ok(has('en', /wreck has no open doors or bonnet/), 'en: no open doors');
  // the brakes of the covered wheels show through the slots
  assert.ok(has('ru', /Тормоза у закрытых колёс/, /прорези/), 'ru: the brakes');
  assert.ok(has('en', /brakes of the covered wheels/, /slots/), 'en: the brakes');
  // the mirror-like light from the surroundings and the glint of the sun are zero for every material of the game but the weapon in the hand; the cause is named
  // (the copy of the lights chunk of the cascaded shadows) and the repair is left for a round of its own; the cars got the reflection of the surroundings back, the glint of the sun on their lacquer is still zero
  assert.ok(has('ru', /зеркальное освещение окружением и прямой блик солнца равны нулю у всех материалов игры, кроме оружия в руках/, /_csmBegin/, /src\/render\/pipeline\.js/, /material\.dfg/, /multiScatteringCompensation/,
    /у машин восстановлено только отражение окружения/, /блик солнца на лаке остаётся нулевым/, /отдельным заходом/), 'ru: the reflection');
  assert.ok(has('en', /mirror-like light from the surroundings and the direct glint of the sun are zero for every material of the game except the weapon in the hand/, /_csmBegin/, /src\/render\/pipeline\.js/, /material\.dfg/, /multiScatteringCompensation/,
    /only the reflection of the surroundings is brought back/, /glint of the sun on the lacquer is still zero/, /separate round/), 'en: the reflection');
  // the faces of the upper box are straight and the glass is raked: the air between them stops a bullet (tests/tools/fleet-fit.test.mjs measures the numbers)
  assert.ok(has('ru', /Верхний ящик для пуль грубее кабины/, /0,26–0,65 м/, /до 1 м/, /останавливается в воздухе/), 'ru: the box is coarser than the cabin');
  assert.ok(has('en', /upper box for bullets is coarser than the cabin/, /0\.26 to 0\.65 m/, /up to 1 m/, /stops in the air/), 'en: the box is coarser than the cabin');
  // the sound by ear, the phone by emulation
  assert.ok(has('ru', /Звук на слух не проверен/), 'ru: the sound');
  assert.ok(has('en', /sound was not checked by ear/), 'en: the sound');
  assert.ok(has('ru', /проверен эмуляцией/), 'ru: the phone by emulation');
  assert.ok(has('en', /checked by emulation/), 'en: the phone by emulation');
});

test('releases: the notes of 1.8.0 cover what the tasks built, nothing else: touch, short windows, the black frame and ?debug, launch on Windows, lettering, the cars, the roof, the wrecks, the level of detail', () => {
  const rec = byVersion('1.8.0');
  const want = {
    ru: [/кнопке огня/, /Короткие окна/, /Чёрный кадр/, /\?debug/, /Запуск на Windows/, /Надписи на стенах/, /Машины, свет/, /Пули попадают в крышу и стёкла/, /Разбитые, но не сгоревшие/, /Деталь по расстоянию/, /Игра не тяжелее/],
    en: [/fire button/, /Short phone windows/, /Black frame/, /`\?debug`/, /Launch on Windows/, /lettering on walls/, /Cars, light/, /Bullets hit the roof and the windows/, /Wrecked cars that have not burnt/, /Level of detail/, /game is not heavier/],
  };
  for (const lang of ['ru', 'en']) {
    const text = rec.notes[lang].join('\n');
    for (const re of want[lang]) assert.match(text, re, lang + ' notes: ' + re);
    assert.equal(rec.notes[lang].length, want[lang].length - 1, lang + ': ten notes (the black frame is one of them, in two patterns)');
  }
  // the upper box takes the roof and the windows: the bonnet and the boot lid are said to be outside it, and nowhere is a shot at the bonnet promised
  const box = { ru: rec.notes.ru.find((s) => s.startsWith('Пули попадают')), en: rec.notes.en.find((s) => s.startsWith('Bullets hit')) };
  assert.ok(box.ru.includes('Капот и багажник в ящик не входят') && box.en.includes('The bonnet and the boot lid are not in it'), 'the bonnet and the boot lid are outside the box');
  assert.ok(!/капот[^.]*выше 0,9/i.test(box.ru) && !/bonnet[^.]*above 0\.9/i.test(box.en), 'no promise of a shot at the bonnet above 0.9 m');
  const fixedCars = rec.changes.fixed.find((s) => s.startsWith('Cars:'));
  assert.ok(/a bullet at the roof or the windows above 0\.9 m went through the car/.test(fixedCars) && !/bonnet above/.test(fixedCars), 'the changelog says the roof and the windows only');
  // the cheaper body of a burnt car: the measured 31.5 to 45.2 % (tests/tools/fleet-budget.test.mjs computes it) is 32 to 45
  assert.ok(rec.notes.ru.join(' ').includes('на 32-45 % дешевле') && rec.notes.en.join(' ').includes('32 to 45 % cheaper') && rec.changes.changed.join(' ').includes('32 to 45 % cheaper'), '32 to 45 %');
  assert.ok(!/32-46|32 to 46/.test(JSON.stringify(rec)), 'no 46 %');
  // 191 of 220 sheets (task 02), 11 wrecked, 12 burnt, 10 whole on nine maps (task 05, D01)
  assert.ok(rec.notes.ru.join(' ').includes('из 220 листов на десяти картах 191') && rec.notes.en.join(' ').includes('of 220 sheets on the ten maps 191'), '191 of 220');
  assert.ok(rec.notes.ru.join(' ').includes('разбитых 11') && rec.notes.en.join(' ').includes('11 wrecked'), '11 wrecked');
});

test('releases: .gitattributes keeps the .cmd files in CRLF, and play-windows.cmd has it in the working tree and nothing else', () => {
  assert.ok(/^\*\.cmd text eol=crlf$/m.test(read('.gitattributes')), '*.cmd text eol=crlf');
  const cmd = read('play-windows.cmd'), lines = cmd.split('\n');
  assert.ok(cmd.includes('\r\n'), 'play-windows.cmd has CRLF');
  assert.equal(cmd.replace(/\r\n/g, '').includes('\n') || cmd.replace(/\r\n/g, '').includes('\r'), false, 'every line ends in CRLF, none in a bare LF or CR');
  assert.ok(lines.length > 5);
  assert.ok(!/[^\x00-\x7f]/.test(cmd), 'plain ASCII (the Russian lines are printed by node from \\u codes)');
});

test('releases: CHANGELOG.md and RELEASE_NOTES.md match the data (run npm run notes)', () => {
  assert.equal(read('CHANGELOG.md'), renderChangelog(RELEASES));
  assert.equal(read('RELEASE_NOTES.md'), renderReleaseNotes(RELEASES));
});
