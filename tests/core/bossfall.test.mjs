// Wave 16: the boss of a wave falls and the rest of the wave falls with him.
import { test, assert, near } from '../harness.mjs';
import {
  createGame, restart, tickGame, enemyKilled, leaveShop, bossFell, bossFallDelays,
} from '../../src/core/waves.js';
import { killScore, BOSS_FALL, ENEMY_TYPES } from '../../src/core/rules.js';

function advance(g, seconds, clock) {
  const events = [];
  for (let i = 0, n = Math.round(seconds / 0.05); i < n; i++) { clock.now += 50; events.push(...tickGame(g, 0.05, clock.now)); }
  return events;
}
function playWave(g, clock) {
  const due = [];
  for (let i = 0; i < 6000; i++) {
    clock.now += 50;
    const ev = tickGame(g, 0.05, clock.now);
    for (const e of ev) if (e.type === 'spawn') due.push(clock.now + 500);
    while (due.length && due[0] <= clock.now) { due.shift(); enemyKilled(g, { base: 100 }, clock.now); }
    if (ev.some((e) => e.type === 'waveCleared' || e.type === 'victory')) return;
  }
}
/** The wave of a boss (5, 10, ...) some seconds in: the boss and his first bots are in play, more wait in the queue. */
function bossWave(wave = 5, seed = 1) {
  const g = createGame(seed), clock = { now: 0 };
  restart(g, 0);
  advance(g, 5, clock);
  while (g.wave < wave) {
    playWave(g, clock);
    leaveShop(g, clock.now);
    advance(g, 3.2, clock);
  }
  const spawns = advance(g, 7, clock).filter((e) => e.type === 'spawn');
  return { g, clock, spawns };
}

test('boss fall: the numbers live in rules.js, the ladder takes 0.6 s at most', () => {
  assert.equal(BOSS_FALL.ladderSecs, 0.6);
  assert.equal(BOSS_FALL.maxStep, 0.15);
});

test('boss fall: the bots in play fall in a ladder of at most 0.6 s, a few of them not slower than 0.15 s apart', () => {
  assert.deepEqual(bossFallDelays(0), []);
  assert.deepEqual(bossFallDelays(1).map((d) => +d.toFixed(3)), [0.15]);
  assert.deepEqual(bossFallDelays(3).map((d) => +d.toFixed(3)), [0.15, 0.3, 0.45]);
  const twelve = bossFallDelays(12);
  assert.equal(twelve.length, 12);
  near(twelve[0], 0.05, 1e-9);
  near(twelve[11], 0.6, 1e-9);
  for (let i = 1; i < 12; i++) near(twelve[i] - twelve[i - 1], 0.05, 1e-9);
  assert.ok(bossFallDelays(40).every((d) => d > 0 && d <= 0.6 + 1e-9));
});

test('boss fall: the queue is emptied and the bots in play are counted', () => {
  const { g, clock, spawns } = bossWave(5);
  assert.equal(spawns[0].enemyType, 'bossBiker', 'the boss opens his wave');
  const queued = g.queue.length, inPlay = g.alive;
  assert.ok(queued >= 3 && inPlay >= 3, 'queued ' + queued + ', in play ' + inPlay);
  enemyKilled(g, { base: ENEMY_TYPES.bossBiker.score }, clock.now);
  const r = bossFell(g);
  assert.equal(r.dropped, queued);
  assert.equal(r.finish, inPlay - 1, 'everyone but the boss');
  assert.equal(r.delays.length, r.finish);
  assert.ok(r.delays.every((d, i) => d > 0 && d <= BOSS_FALL.ladderSecs + 1e-9 && (i === 0 || d > r.delays[i - 1])));
  assert.deepEqual(g.queue, []);
  assert.equal(g.waveEnemiesLeft, inPlay - 1);
});

test('boss fall: nobody else comes in, and the wave ends in the usual way within a second', () => {
  const { g, clock } = bossWave(5);
  const base = ENEMY_TYPES.grunt.score;
  enemyKilled(g, { base: ENEMY_TYPES.bossBiker.score }, clock.now);
  const r = bossFell(g);
  const scoreBefore = g.score, moneyBefore = g.money, killsBefore = g.player.kills;
  const fell = r.delays.map((d) => clock.now + d * 1000);
  const events = [];
  let i = 0, cleared = null;
  for (let step = 0; step < 100 && !cleared; step++) {
    clock.now += 50;
    events.push(...tickGame(g, 0.05, clock.now));
    while (i < fell.length && fell[i] <= clock.now) { enemyKilled(g, { base, source: 'boss' }, clock.now); i++; }
    cleared = events.find((e) => e.type === 'waveCleared');
    assert.ok(g.alive >= 0);
  }
  assert.ok(cleared, 'the wave is cleared');
  assert.equal(cleared.wave, 5);
  assert.ok(events.every((e) => e.type !== 'spawn'), 'no bot comes in after the boss');
  assert.equal(g.phase, 'shop');
  assert.equal(g.alive, 0);
  assert.equal(g.score - scoreBefore, base * r.finish + 250 * 5, 'the base score of every bot, and the usual wave clear bonus');
  assert.equal(g.money - moneyBefore, base * r.finish + (g.stage.paid), 'the base money of every bot, and the usual stage reward');
  assert.equal(g.player.kills - killsBefore, r.finish, 'every bot counts once');
});

test('boss fall: the commander of wave 10 takes the last wave down with him: victory', () => {
  const { g, clock, spawns } = bossWave(10);
  assert.equal(spawns[0].enemyType, 'bossCommander');
  enemyKilled(g, { base: ENEMY_TYPES.bossCommander.score }, clock.now);
  const r = bossFell(g);
  assert.ok(r.finish > 0 && r.dropped > 0);
  const events = [];
  for (let i = 0, left = r.finish; i < 40 && !events.some((e) => e.type === 'victory'); i++) {
    clock.now += 50;
    events.push(...tickGame(g, 0.05, clock.now));
    if (left > 0 && i % 2 === 1) { enemyKilled(g, { base: 100, source: 'boss' }, clock.now); left--; }
  }
  assert.ok(events.some((e) => e.type === 'victory'), 'the last wave ends with the victory screen');
  assert.equal(g.phase, 'victory');
});

test('boss fall: nothing happens outside a fight, and a second call drops nothing twice', () => {
  const { g } = bossWave(5);
  const first = bossFell(g);
  assert.ok(first.dropped > 0);
  const second = bossFell(g);
  assert.equal(second.dropped, 0);
  assert.equal(second.finish, first.finish);
  g.phase = 'shop';
  assert.deepEqual(bossFell(g), { finish: 0, dropped: 0, delays: [] });
});

test('boss fall: a kill from the boss pays the base only, no streak, no headshot, and the alive count never goes below zero', () => {
  assert.equal(killScore({ base: 100, head: true, streak: 9, source: 'boss' }), 100);
  assert.equal(killScore({ base: 100, head: true, streak: 9, source: 'player' }), 100 + 50 + 80, 'the usual kill is unchanged');
  const g = createGame(1);
  restart(g, 0);
  g.alive = 2; g.streak = 6; g.streakUntil = 5000; g.bestStreak = 6;
  const k = enemyKilled(g, { base: 100, headshot: true, source: 'boss' }, 1000);
  assert.equal(k.points, 100);
  assert.equal(g.score, 100);
  assert.equal(g.money, 100);
  assert.equal(g.waveMoney, 100);
  assert.equal(g.streak, 6, 'the streak neither grows nor ends');
  assert.equal(g.streakUntil, 5000);
  assert.equal(g.player.headshots, 0);
  assert.equal(g.waveHeadshots, 0);
  assert.equal(g.player.kills, 1);
  enemyKilled(g, { base: 100, source: 'boss' }, 1000);
  enemyKilled(g, { base: 100, source: 'boss' }, 1000);
  assert.equal(g.alive, 0, 'not below zero');
});
