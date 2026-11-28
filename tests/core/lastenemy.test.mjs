// Wave 16: the last enemy of a wave is marked on the maps once he has been the only one left for 90 seconds of play.
import { test, assert } from '../harness.mjs';
import { createLastEnemy, trackLastEnemy, resetLastEnemy } from '../../src/core/lastenemy.js';
import { LAST_ENEMY_REVEAL_SECS } from '../../src/core/rules.js';
import {
  createGame, restart, tickGame, enemyKilled, damagePlayer, leaveShop, reviveAtCheckpoint, setPaused,
} from '../../src/core/waves.js';

const SEC = 1000;

test('the reveal time is 90 seconds and lives in rules.js', () => {
  assert.equal(LAST_ENEMY_REVEAL_SECS, 90);
});

test('last enemy: marked exactly 90 s after he became the last one, announced once, then kept', () => {
  const st = createLastEnemy();
  assert.deepEqual(trackLastEnemy(st, 0, 3, 1000), { revealed: false, justRevealed: false });
  assert.deepEqual(trackLastEnemy(st, 0, 1, 10 * SEC), { revealed: false, justRevealed: false }, 'he became the last at 10 s');
  assert.equal(trackLastEnemy(st, 0, 1, 99.9 * SEC).revealed, false, '89.9 s are not enough');
  assert.deepEqual(trackLastEnemy(st, 0, 1, 100 * SEC), { revealed: true, justRevealed: true }, '90 s after 10 s');
  assert.deepEqual(trackLastEnemy(st, 0, 1, 100.05 * SEC), { revealed: true, justRevealed: false }, 'announced once');
  assert.equal(trackLastEnemy(st, 0, 1, 500 * SEC).revealed, true, 'and kept');
});

test('last enemy: needs an empty queue, and nobody else in play', () => {
  const st = createLastEnemy();
  trackLastEnemy(st, 0, 2, 0);
  assert.equal(trackLastEnemy(st, 0, 2, 200 * SEC).revealed, false, 'two in play');
  assert.equal(trackLastEnemy(st, 1, 1, 400 * SEC).revealed, false, 'one in play but another still to come');
  assert.equal(trackLastEnemy(st, 0, 0, 600 * SEC).revealed, false, 'nobody left');
});

test('last enemy: a change in the number left starts the count over', () => {
  const st = createLastEnemy();
  trackLastEnemy(st, 0, 1, 0);
  trackLastEnemy(st, 0, 1, 60 * SEC);
  trackLastEnemy(st, 1, 0, 61 * SEC);                         // a rider goes back into the queue: not the last one
  trackLastEnemy(st, 0, 1, 62 * SEC);                         // and comes out again: the count starts at 62 s
  assert.equal(trackLastEnemy(st, 0, 1, 151.9 * SEC).revealed, false, '89.9 s after 62 s');
  assert.equal(trackLastEnemy(st, 0, 1, 152 * SEC).revealed, true);
});

test('last enemy: resetting clears a marked enemy and the count', () => {
  const st = createLastEnemy();
  trackLastEnemy(st, 0, 1, 0);
  assert.equal(trackLastEnemy(st, 0, 1, 90 * SEC).revealed, true);
  resetLastEnemy(st);
  assert.equal(st.revealed, false);
  assert.equal(trackLastEnemy(st, 0, 1, 91 * SEC).revealed, false, 'the count restarts at the next look');
  assert.equal(trackLastEnemy(st, 0, 1, 180.9 * SEC).revealed, false);
  assert.equal(trackLastEnemy(st, 0, 1, 181 * SEC).revealed, true);
});

// ---- through the game cycle (core/waves): the event, the end of the wave, death, revival, pause
function advance(g, seconds, clock) {
  const events = [];
  for (let i = 0, n = Math.round(seconds / 0.05); i < n; i++) { clock.now += 50; events.push(...tickGame(g, 0.05, clock.now)); }
  return events;
}
/** Wave 1 with only one bot left in play: the wave started, all three bots came, two were shot. */
function oneLeft(seed = 1) {
  const g = createGame(seed), clock = { now: 0 };
  restart(g, 0);
  advance(g, 4.6, clock);
  advance(g, 8, clock);
  assert.equal(g.alive, 3);
  assert.equal(g.queue.length, 0);
  enemyKilled(g, { base: 100 }, clock.now);
  enemyKilled(g, { base: 100 }, clock.now);
  return { g, clock };
}

test('last enemy in a wave: the event comes once, 90 s after the second to last bot fell', () => {
  const { g, clock } = oneLeft();
  assert.equal(advance(g, 89, clock).filter((e) => e.type === 'lastEnemy').length, 0);
  assert.equal(g.lastEnemy.revealed, false);
  assert.equal(advance(g, 1.5, clock).filter((e) => e.type === 'lastEnemy').length, 1);
  assert.equal(g.lastEnemy.revealed, true);
  assert.equal(advance(g, 30, clock).filter((e) => e.type === 'lastEnemy').length, 0, 'once');
  assert.equal(g.lastEnemy.revealed, true);
});

test('last enemy in a wave: nothing while two are left, the count starts when the number drops to one', () => {
  const g = createGame(1), clock = { now: 0 };
  restart(g, 0);
  advance(g, 12, clock);
  enemyKilled(g, { base: 100 }, clock.now);                  // two left
  assert.equal(advance(g, 200, clock).filter((e) => e.type === 'lastEnemy').length, 0);
  enemyKilled(g, { base: 100 }, clock.now);                  // one left, from now on
  assert.equal(advance(g, 85, clock).filter((e) => e.type === 'lastEnemy').length, 0);
  assert.equal(advance(g, 6, clock).filter((e) => e.type === 'lastEnemy').length, 1);
});

test('last enemy in a wave: his fall ends the wave and the mark', () => {
  const { g, clock } = oneLeft();
  advance(g, 95, clock);
  assert.equal(g.lastEnemy.revealed, true);
  enemyKilled(g, { base: 100 }, clock.now);
  const ev = advance(g, 0.2, clock);
  assert.ok(ev.some((e) => e.type === 'waveCleared'));
  assert.equal(g.lastEnemy.revealed, false);
  leaveShop(g, clock.now);
  advance(g, 3.2, clock);
  assert.equal(g.wave, 2);
  assert.equal(g.lastEnemy.revealed, false, 'the next wave starts without a mark');
});

test('last enemy in a wave: death and revival clear the count', () => {
  const { g, clock } = oneLeft();
  advance(g, 95, clock);
  assert.equal(g.lastEnemy.revealed, true);
  damagePlayer(g, 1000, clock.now);
  assert.equal(g.phase, 'dead');
  assert.equal(g.lastEnemy.revealed, false, 'dead: no mark');
  clock.now += 20 * SEC;
  assert.equal(reviveAtCheckpoint(g, clock.now), true);
  advance(g, 4, clock);
  advance(g, 8, clock);
  assert.equal(g.wave, 1, 'the wave is played again');
  enemyKilled(g, { base: 100 }, clock.now);
  enemyKilled(g, { base: 100 }, clock.now);
  assert.equal(advance(g, 89, clock).filter((e) => e.type === 'lastEnemy').length, 0, 'the count restarts after the revival');
  assert.equal(advance(g, 1.5, clock).filter((e) => e.type === 'lastEnemy').length, 1);
});

test('last enemy in a wave: a pause does not count', () => {
  const { g, clock } = oneLeft();
  advance(g, 60, clock);
  setPaused(g, true);
  for (let i = 0; i < 100; i++) assert.deepEqual(tickGame(g, 0.05, clock.now), []);   // the clock of play stands still
  setPaused(g, false);
  assert.equal(advance(g, 29, clock).filter((e) => e.type === 'lastEnemy').length, 0, '89 s of play');
  assert.equal(advance(g, 1.5, clock).filter((e) => e.type === 'lastEnemy').length, 1);
});
