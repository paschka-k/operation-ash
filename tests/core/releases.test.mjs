// Releases: one record per deploy, the version of package.json, and the two generated files.
import fs from 'node:fs';
import { test, assert } from '../harness.mjs';
import { RELEASES, renderChangelog, renderReleaseNotes, compareVersions } from '../../src/core/releases.js';
import { MAP_IDS } from '../../src/core/maps.js';
import { FLEET } from '../../src/core/fleet.js';
import { t, setLang, getLang } from '../../src/config.js';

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
  const readme = read('README.md');
  const para = readme.slice(readme.indexOf('Measured:'), readme.indexOf('## Photoscans'));
  const want = {};
  for (const [id, n] of Object.entries(EXTRA_CALLS)) if (n) want[inGame('en', 'map_' + id)] = n;
  assert.deepEqual(callsNamed(para, 'en'), want, 'README');
  assert.ok(para.includes('on seven maps') && !/on both/.test(para), 'README says seven maps, not both');
});

test('releases: the triangle counts in the record of 1.7.0 and in the README are the ones npm run fleet measures', () => {
  // tests/tools/fleet-budget.test.mjs holds the measure to the same numbers: the block 113148 -> 88920, the night 132808 -> 106826,
  // the thirteen whole models 92544 -> 72592
  const rec = byVersion('1.7.0'), known = rec.known.map((k) => k.ru + ' ' + k.en).join(' ') + ' ' + rec.changes.changed.join(' '), readme = read('README.md');
  for (const want of ['113 148 -> 88 920', '132 808 -> 106 826', '113148 -> 88920', '132808 -> 106826', '92544 -> 72592']) assert.ok(known.includes(want), 'the record says ' + want);
  assert.ok(readme.includes('88 920 triangles of cars instead of 113 148') && readme.includes('106 826 instead of 132 808'), 'the README says the same');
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

test('releases: CHANGELOG.md and RELEASE_NOTES.md match the data (run npm run notes)', () => {
  assert.equal(read('CHANGELOG.md'), renderChangelog(RELEASES));
  assert.equal(read('RELEASE_NOTES.md'), renderReleaseNotes(RELEASES));
});
