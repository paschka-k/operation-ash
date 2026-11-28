// Releases: one record per deploy, the version of package.json, and the two generated files.
import fs from 'node:fs';
import { test, assert } from '../harness.mjs';
import { RELEASES, renderChangelog, renderReleaseNotes, compareVersions } from '../../src/core/releases.js';
import { MAP_IDS } from '../../src/core/maps.js';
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

test('releases: wave 17 names no make and no model of a car in what the player reads', () => {
  // the game has no logos, emblems, plates or names of cars (the ids model3 and the like stay inside the code)
  const MAKE = /tesla|тесла|\bmodel\s[3sxy]\b/i;
  const rec = byVersion('1.7.0');
  const text = [...rec.notes.ru, ...rec.notes.en, rec.title.ru, rec.title.en, ...rec.known.flatMap((k) => [k.ru, k.en])];
  for (const s of text) assert.ok(!MAKE.test(s), 'names a make or a model: ' + s.slice(0, 60));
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
