// Wave 15: ten maps; the map of the next wave is picked in the shop after wave 5 and in the endless mode;
// the checkpoint remembers the map, so a revival fights on the map of the wave of death.
// Wave 16: the map of every wave is drawn at random from the ten, never the one of the wave before; the
// shop shows the map that fell, and a pick of the player from wave 6 on still wins.
import { test, assert } from '../harness.mjs';
import {
  MAP_IDS, MAPS, MAP_CHOICE_FROM_WAVE, randomMap, openingMap, createMapRng, mapChoiceOpen, chooseMap,
} from '../../src/core/maps.js';
import { createRng } from '../../src/core/math.js';
import * as rules from '../../src/core/rules.js';
import {
  createGame, restart, tickGame, enemyKilled, damagePlayer, leaveShop, continueEndless, reviveAtCheckpoint,
} from '../../src/core/waves.js';

function advance(g, seconds, clock) {
  const events = [];
  for (let i = 0, n = Math.round(seconds / 0.05); i < n; i++) { clock.now += 50; events.push(...tickGame(g, 0.05, clock.now)); }
  return events;
}
/** Play the current wave to its end; with dieAfter kills the player dies instead. Returns all the events. */
function playWave(g, clock, dieAfter = Infinity) {
  const due = [], out = [];
  let killed = 0;
  for (let i = 0; i < 6000; i++) {
    clock.now += 50;
    const ev = tickGame(g, 0.05, clock.now);
    for (const e of ev) { out.push(e); if (e.type === 'spawn') due.push(clock.now + 500); }
    while (due.length && due[0] <= clock.now) {
      due.shift();
      if (killed >= dieAfter) { damagePlayer(g, 1000, clock.now); return out; }
      enemyKilled(g, { base: 100 }, clock.now);
      killed++;
    }
    if (ev.some((e) => e.type === 'waveCleared' || e.type === 'victory')) return out;
  }
  return out;
}
/** From a fresh game to the shop after wave n. */
function shopAfter(n, seed = 1) {
  const g = createGame(seed), clock = { now: 0 };
  restart(g, 0);
  advance(g, 5, clock);
  for (;;) {
    playWave(g, clock);
    if (g.wave >= n) break;
    leaveShop(g, clock.now);
    advance(g, 3.2, clock);
  }
  return { g, clock };
}
/** Play some waves in a row (into the endless mode past ten); one row per wave: its map and the offer after it. */
function playGame(seed, waves) {
  const g = createGame(seed), clock = { now: 0 };
  restart(g, 0);
  advance(g, 5, clock);
  const log = [];
  for (let n = 1; n <= waves; n++) {
    const row = { wave: g.wave, map: g.map, checkpointMap: g.checkpoint.map };
    playWave(g, clock);
    if (g.phase === 'victory') continueEndless(g, clock.now);
    row.offer = g.shop.map; row.drawn = g.shop.drawn;
    log.push(row);
    if (n < waves) { leaveShop(g, clock.now); advance(g, 3.2, clock); }
  }
  return log;
}

test('maps: ten maps, the block first in the list', () => {
  assert.deepEqual(MAP_IDS, ['block', 'port', 'factory', 'oldtown', 'railyard', 'airfield', 'winter', 'night', 'desert', 'construction']);
  assert.equal(MAPS.length, 10);
  MAPS.forEach((m, i) => {
    assert.equal(m.id, MAP_IDS[i]);
    assert.equal(m.order, i + 1);
    assert.equal(m.nameKey, 'map_' + m.id);
    assert.equal(m.themeKey, 'mapTheme_' + m.id);
  });
});

test('maps: the choice opens with wave 6 (the rule lives in rules.js) and always in the endless mode', () => {
  assert.equal(rules.MAP_CHOICE_FROM_WAVE, 6);
  assert.equal(MAP_CHOICE_FROM_WAVE, 6);
  for (let n = 1; n <= 5; n++) assert.equal(mapChoiceOpen(n, false), false, 'wave ' + n);
  for (let n = 6; n <= 10; n++) assert.equal(mapChoiceOpen(n, false), true, 'wave ' + n);
  assert.equal(mapChoiceOpen(2, true), true);
  assert.equal(mapChoiceOpen(11, true), true);
});

test('maps: a random map is never the previous one, takes one number of the stream and reaches all the others', () => {
  const rng = createRng(7);
  let calls = 0;
  const counting = () => { calls++; return rng(); };
  for (const prev of MAP_IDS) {
    const seen = new Set();
    for (let i = 0; i < 300; i++) {
      const id = randomMap(counting, prev);
      assert.ok(MAP_IDS.includes(id), 'a known map: ' + id);
      assert.notEqual(id, prev, 'never the previous map');
      seen.add(id);
    }
    assert.equal(seen.size, 9, 'all nine others come up after ' + prev);
  }
  assert.equal(calls, 3000, 'one number per draw');
  const any = new Set();
  for (let i = 0; i < 400; i++) any.add(randomMap(rng, null));
  assert.equal(any.size, 10, 'without a previous map all ten are possible');
  assert.ok(MAP_IDS.includes(randomMap(rng, 'atlantis')), 'an unknown previous map excludes nothing');
});

test('maps: wave 1 is on a map that comes from the seed: the same seed, the same map; the games differ', () => {
  const opening = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const g = createGame(seed);
    restart(g, 0);
    assert.equal(g.map, openingMap(seed), 'seed ' + seed);
    assert.equal(g.checkpoint.map, g.map, 'the checkpoint of wave 1 keeps it');
    assert.equal(openingMap(seed), openingMap(seed));
    opening.add(g.map);
  }
  assert.ok(opening.size >= 6, 'forty seeds open on ' + opening.size + ' different maps');
  const g = createGame(5);
  restart(g, 0);
  const first = g.map;
  restart(g, 1000);
  assert.equal(g.map, first, 'a restart with the same seed starts the same chain');
});

test('maps: every wave is on a random map, never the one of the wave before, in the endless mode too', () => {
  for (const seed of [1, 2, 3, 11]) {
    const log = playGame(seed, 26);
    const used = new Set();
    log.forEach((row, i) => {
      assert.equal(row.wave, i + 1);
      assert.ok(MAP_IDS.includes(row.map), 'known map: ' + row.map);
      assert.equal(row.checkpointMap, row.map, 'the checkpoint of wave ' + row.wave);
      assert.notEqual(row.offer, row.map, 'seed ' + seed + ': the offer after wave ' + row.wave + ' is not the map just played');
      assert.equal(row.drawn, row.offer, 'nothing picked: the offer is the draw');
      if (i > 0) assert.equal(row.map, log[i - 1].offer, 'wave ' + row.wave + ' is fought on the map the shop showed');
      used.add(row.map);
    });
    assert.ok(used.size >= 6, 'seed ' + seed + ': 26 waves on ' + used.size + ' maps');
  }
});

test('maps: the chain follows the seed: the same seed plays the same maps, another seed does not', () => {
  const chain = (seed) => playGame(seed, 12).map((r) => r.map).join(',');
  assert.equal(chain(4), chain(4));
  assert.notEqual(chain(4), chain(5));
});

test('maps: drawing the maps leaves the rest of the seed alone: the bots come in the same order on any chain of maps', () => {
  const run = (swap) => {
    const g = createGame(8), clock = { now: 0 };
    restart(g, 0);
    if (swap) g.mapRng = createRng(99991);
    advance(g, 5, clock);
    const types = [], maps = [];
    for (let n = 1; n <= 4; n++) {
      maps.push(g.map);
      for (const e of playWave(g, clock)) if (e.type === 'spawn') types.push(e.enemyType);
      leaveShop(g, clock.now);
      advance(g, 3.2, clock);
    }
    return { types: types.join(','), maps: maps.join(',') };
  };
  const a = run(false), b = run(true);
  assert.equal(a.types, b.types, 'the bots of waves 1-4');
  assert.notEqual(a.maps, b.maps, 'while the maps do follow their own stream');
});

test('maps: the stream of the maps is its own and depends on the seed only', () => {
  const seq = (r) => [r(), r(), r()].join(',');
  assert.equal(seq(createMapRng(3)), seq(createMapRng(3)));
  assert.notEqual(seq(createMapRng(3)), seq(createMapRng(4)));
  assert.notEqual(seq(createMapRng(3)), seq(createRng(3)), 'not the stream of the bots');
});

test('maps: chooseMap is closed before the shop of wave 5 and outside the shop', () => {
  const { g } = shopAfter(4);
  assert.deepEqual(chooseMap(g, 'night'), { ok: false, reason: 'closed' });
  assert.equal(g.shop.map, g.shop.drawn, 'a closed choice leaves the draw as it is');
  leaveShop(g, 0);
  assert.deepEqual(chooseMap(g, 'night'), { ok: false, reason: 'closed' }, 'not in the shop');
});

test('maps: before wave 6 "to battle" takes the map that fell', () => {
  for (let n = 1; n <= 4; n++) {
    const { g, clock } = shopAfter(n, 6);
    const drawn = g.shop.drawn;
    assert.notEqual(drawn, g.map);
    leaveShop(g, clock.now);
    assert.equal(g.map, drawn, 'after wave ' + n);
    assert.equal(g.checkpoint.map, drawn);
    assert.equal(g.checkpoint.wave, n + 1);
  }
});

test('maps: after wave 5 the choice is any of the ten maps, and "to battle" takes it', () => {
  const { g, clock } = shopAfter(5);
  const drawn = g.shop.drawn;
  assert.equal(g.shop.map, drawn, 'the drawn map is offered first');
  assert.notEqual(drawn, g.map);
  assert.deepEqual(chooseMap(g, 'atlantis'), { ok: false, reason: 'unknown' });
  assert.deepEqual(chooseMap(g, 'desert'), { ok: true });
  assert.deepEqual(chooseMap(g, 'block'), { ok: true });
  assert.equal(g.shop.map, 'block');
  assert.equal(g.shop.drawn, drawn, 'what fell is remembered next to the pick');
  leaveShop(g, clock.now);
  assert.equal(g.map, 'block');
  assert.equal(g.checkpoint.map, 'block');
  assert.equal(g.checkpoint.wave, 6);
});

test('maps: the pick of the shop beats the draw, and the next draw avoids the picked map', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { g, clock } = shopAfter(5, seed);
    const pick = MAP_IDS[seed % 10];
    chooseMap(g, pick);
    leaveShop(g, clock.now);
    advance(g, 3.2, clock);
    assert.equal(g.map, pick, 'seed ' + seed);
    playWave(g, clock);
    assert.notEqual(g.shop.map, pick, 'seed ' + seed + ': after a picked map the draw leaves it');
  }
});

test('maps: a revival goes back to the map of the wave of death, and the draw after it avoids that map', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const { g, clock } = shopAfter(5, seed);
    chooseMap(g, 'winter');
    leaveShop(g, clock.now);
    advance(g, 3.2, clock);
    assert.equal(g.wave, 6);
    playWave(g, clock, 2);
    assert.equal(g.phase, 'dead');
    g.map = 'port';                      // whatever the game layer did since, the checkpoint decides
    assert.equal(reviveAtCheckpoint(g, clock.now), true);
    assert.equal(g.map, 'winter');
    advance(g, 3.6, clock);
    assert.equal(g.wave, 6, 'the wave of death is played again');
    playWave(g, clock);
    assert.equal(g.phase, 'shop');
    assert.notEqual(g.shop.map, 'winter', 'seed ' + seed + ': not the map just replayed');
  }
});

test('maps: a restart is a new chain from the opening map of the seed', () => {
  const { g, clock } = shopAfter(5, 3);
  chooseMap(g, 'night');
  restart(g, clock.now);
  assert.equal(g.map, openingMap(3));
  assert.equal(g.checkpoint.map, g.map);
});

test('maps: a checkpoint without a map (an older save) revives on the block', () => {
  const { g, clock } = shopAfter(1);
  leaveShop(g, clock.now);
  advance(g, 3.2, clock);
  playWave(g, clock, 1);
  assert.equal(g.phase, 'dead');
  delete g.checkpoint.map;
  reviveAtCheckpoint(g, clock.now);
  assert.equal(g.map, 'block');
});

test('maps: the endless mode opens the choice at once and draws the map as before', () => {
  const { g, clock } = shopAfter(9, 2);
  leaveShop(g, clock.now);
  advance(g, 3.2, clock);
  const wave10 = g.map;
  playWave(g, clock);
  assert.equal(g.phase, 'victory');
  assert.equal(continueEndless(g, clock.now), true);
  assert.equal(g.phase, 'shop');
  assert.notEqual(g.shop.map, wave10, 'wave 11 is not on the map of wave 10');
  assert.equal(g.shop.map, g.shop.drawn);
  assert.deepEqual(chooseMap(g, 'factory'), { ok: true });
  leaveShop(g, clock.now);
  assert.equal(g.map, 'factory');
  advance(g, 3.2, clock);
  playWave(g, clock);
  assert.equal(g.wave, 11);
  assert.notEqual(g.shop.map, 'factory', 'the draw after the pick avoids it');
  assert.deepEqual(chooseMap(g, 'night'), { ok: true });
});
