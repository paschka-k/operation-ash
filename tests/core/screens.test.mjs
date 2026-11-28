// Wave 16: the screens (shop, main menu, settings, controls, pause, death, victory, "What's new", key bindings).
// The seam is the string table of config.js: a screen that names a string the table does not have shows the
// key itself, and one that only the Russian table has shows Russian text in the English interface (t() falls back).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, assert } from '../harness.mjs';
import { t, setLang, getLang, STRINGS } from '../../src/config.js';
import { WEAPON_SPECS, WEAPON_ORDER } from '../../src/core/rules.js';
import { actionName } from '../../src/ui/keys.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCREEN_FILES = ['src/ui/shop.js', 'src/ui/whatsnew.js', 'src/ui/keys.js', 'src/ui/hud.js'];

/** The string keys a source file names outright: t('key'), data-t="key", dataset.t. Built keys (`ctl_${k}`) are skipped. */
function staticKeys(file) {
  const src = fs.readFileSync(path.join(root, file), 'utf8');
  const keys = new Set();
  for (const re of [/\bt\('([A-Za-z][A-Za-z0-9_]*)'/g, /data-t="([A-Za-z][A-Za-z0-9_]*)"/g, /tf\('([A-Za-z][A-Za-z0-9_]*)'/g]) {
    for (const m of src.matchAll(re)) if (!m[1].endsWith('_')) keys.add(m[1]);   // 'map_' + id is a prefix, not a key
  }
  return [...keys].sort();
}

test('screens: every string the screens name is in both tables, and English reads as English', () => {
  const keep = getLang();
  try {
    for (const file of SCREEN_FILES) {
      const keys = staticKeys(file);
      assert.ok(keys.length > 3, file + ': found the keys it uses');
      for (const k of keys) {
        setLang('ru');
        const ru = t(k);
        setLang('en');
        const en = t(k);
        assert.notEqual(ru, k, `${file}: "${k}" is not in the Russian table`);
        assert.notEqual(en, k, `${file}: "${k}" is not in the English table`);
        // t() falls back to the Russian text, so a missing English string shows up as Cyrillic
        assert.ok(!/[А-Яа-яЁё]/.test(en), `${file}: "${k}" has no English string (shows "${en}")`);
      }
    }
  } finally { setLang(keep); }
});

/** The {fields} of a string, sorted: 'Куплено {n} за {p}' -> 'n,p'. */
const fieldsOf = (str) => [...String(str).matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((m) => m[1]).sort().join(',');

test('strings: the Russian and the English table are the same keys with the same {fields}, English is English', () => {
  const ru = Object.keys(STRINGS.ru), en = Object.keys(STRINGS.en);
  assert.ok(ru.length > 250, 'the whole table: ' + ru.length);
  assert.deepEqual(ru.filter((k) => !(k in STRINGS.en)), [], 'keys only the Russian table has');
  assert.deepEqual(en.filter((k) => !(k in STRINGS.ru)), [], 'keys only the English table has');
  for (const k of ru) {
    assert.ok(typeof STRINGS.ru[k] === 'string' && STRINGS.ru[k].length > 0, `ru "${k}" is a text`);
    assert.ok(typeof STRINGS.en[k] === 'string' && STRINGS.en[k].length > 0, `en "${k}" is a text`);
    assert.equal(fieldsOf(STRINGS.en[k]), fieldsOf(STRINGS.ru[k]), `"${k}": the {fields} of the two languages differ`);
    assert.ok(!/[А-Яа-яЁё]/.test(STRINGS.en[k]), `en "${k}" has Russian in it: ${STRINGS.en[k]}`);
  }
});

test('strings: what this wave took off the screens is gone from both tables (the carried list, the tenth slot row, the weapon button label)', () => {
  for (const k of ['shopCarry', 'act_slot10', 'tb_weapons']) {
    assert.ok(!(k in STRINGS.ru) && !(k in STRINGS.en), `"${k}" is not used by any screen`);
  }
});

test('shop card: only the launcher has a blast radius to show, and both languages name it with a metres unit', () => {
  const withRadius = WEAPON_ORDER.filter((id) => Number.isFinite(WEAPON_SPECS[id].radius));
  assert.deepEqual(withRadius, ['rocket']);
  for (const lang of ['ru', 'en']) {
    assert.ok(STRINGS[lang].statRadius, lang + ': the stat is named');
    assert.ok(STRINGS[lang].metres.includes('{n}'), lang + ': the metres unit takes the number');
  }
});

test('key screen: a slot of any number is named from its weapon, with no string of its own', () => {
  const keep = getLang();
  try {
    setLang('ru');
    assert.equal(actionName('slot2'), 'Слот 2 · ' + t(WEAPON_SPECS[WEAPON_ORDER[1]].nameKey));
    assert.equal(actionName('slot10'), 'Слот 10 · ' + t(WEAPON_SPECS.rocket.nameKey));
    // a slot with no weapon behind it is just "Slot N" (it was the raw key "act_slot11" before the general path)
    assert.equal(actionName('slot11'), 'Слот 11');
    setLang('en');
    assert.equal(actionName('slot11'), 'Slot 11');
  } finally { setLang(keep); }
});
