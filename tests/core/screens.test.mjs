// Wave 16: the screens (shop, main menu, settings, controls, pause, death, victory, "What's new", key bindings).
// The seam is the string table of config.js: a screen that names a string the table does not have shows the
// key itself, and one that only the Russian table has shows Russian text in the English interface (t() falls back).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, assert } from '../harness.mjs';
import { t, setLang, getLang } from '../../src/config.js';
import { WEAPON_SPECS, WEAPON_ORDER } from '../../src/core/rules.js';
import { Shop, slotKey } from '../../src/ui/shop.js';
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

test('shop card: the slot shows the key that selects the weapon, the tenth weapon is the 0 key', () => {
  assert.equal(slotKey(WEAPON_ORDER[0]), '1');
  assert.equal(slotKey(WEAPON_ORDER[8]), '9');
  assert.equal(slotKey('rocket'), '0');
});

test('shop card: the launcher shows the radius of its blast, the other weapons have none', () => {
  const keep = getLang();
  try {
    // statLine does not use the shop it hangs on
    const line = (id) => Shop.prototype.statLine.call(null, WEAPON_SPECS[id], null);
    setLang('ru');
    assert.match(line('rocket'), /радиус 4,5 м/, line('rocket'));
    assert.doesNotMatch(line('rifle'), /радиус/, line('rifle'));
    setLang('en');
    assert.match(line('rocket'), /radius 4\.5 m/, line('rocket'));
  } finally { setLang(keep); }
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
