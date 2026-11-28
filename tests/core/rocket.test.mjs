// Wave 16: the rocket launcher, the tenth weapon. Its row and its numbers, the flight of the rocket
// (muzzle, walls, bots, vehicles, the end of its life), the blast (falloff, direct hit, cover, the
// player's own share), and the places a weapon has to be entered: the keys, the wheel, the shop, the stock.
import { test, assert, near } from '../harness.mjs';
import {
  ROCKET, WEAPON_SPECS, WEAPON_ORDER, START_WEAPONS, EXPLOSION, UPGRADE, reserveMax, upgradedSpec, waveTier, waveHpMult,
  applyAmmoPickup, ENEMY_TYPES,
} from '../../src/core/rules.js';
import { aimPoint, launchRocket, stepRocket, rocketBlast, rocketSelfDamage, scorchesWall } from '../../src/core/rocket.js';
import { makeBox } from '../../src/core/collision.js';
import { createEnemy } from '../../src/core/ai.js';
import { applyDamage } from '../../src/core/combat.js';
import {
  createArsenal, resetArsenal, tryFire, tickWeapons, switchTo, cycleWeapon, owns, addAmmo, setWeaponLevel, specOf, refillArsenal,
} from '../../src/core/weapons.js';
import { createGame, restart } from '../../src/core/waves.js';
import { buyWeapon, shopOffers } from '../../src/core/shop.js';
import { ACTIONS, DEFAULT_BINDINGS, mergeBindings, t, setLang, getLang } from '../../src/config.js';
import { slotDigit, slotRange } from '../../src/core/bindings.js';

const DT = 1 / 60;
const eye = { x: 0, y: 1.6, z: 0 };
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const unit = (v) => { const l = Math.hypot(v.x, v.y, v.z); return { x: v.x / l, y: v.y / l, z: v.z / l }; };

/** A rocket from (0, 1.2, 0) straight ahead (-z): nothing in its way unless the test puts something there. */
function straight(now = 0, colliders = []) {
  return launchRocket({ eye: { x: 0, y: 1.2, z: 0 }, muzzle: { x: 0, y: 1.2, z: 0 }, aim: { x: 0, y: 1.2, z: -50 }, now, colliders });
}

/** Fly a rocket in steps of dt until it goes off or `max` seconds pass. Returns {hit, steps, t}. */
function fly(r, world = {}, dt = DT, max = 6) {
  let hit = null, steps = 0;
  for (let time = 0; time < max && !hit; time += dt, steps++) hit = stepRocket(r, dt, { ...world, now: r.born + (steps + 1) * dt * 1000 });
  return { hit, steps, t: steps * dt };
}

const bot = (x, z, type = 'grunt', extra = {}) => createEnemy({ x, z, type, ...extra }, 1);

// ------------------------------------------------------------------- the numbers and the row
test('rocket: a fast, almost straight flight of about three seconds, a blast of four to five metres', () => {
  assert.ok(ROCKET.speed >= 35 && ROCKET.speed <= 45, 'speed ' + ROCKET.speed);
  assert.ok(ROCKET.lifeMs >= 2800 && ROCKET.lifeMs <= 3200, 'life ' + ROCKET.lifeMs);
  assert.ok(ROCKET.gravity >= 0 && ROCKET.gravity <= 3, 'gravity ' + ROCKET.gravity);
  assert.ok(ROCKET.radius >= 4 && ROCKET.radius <= 5, 'radius ' + ROCKET.radius);
  assert.ok(ROCKET.radius < 6, 'a rocket blasts less far than the grenade does');
  assert.ok(ROCKET.direct > 0 && ROCKET.selfScale > 0 && ROCKET.selfScale < 1 && ROCKET.selfReach >= 1);
  assert.ok(ROCKET.muzzleDepth > 0.5 && ROCKET.muzzleDepth < 1.2, 'it leaves the tube about a metre in front of the eye');
});

test('rocket: the tenth weapon, one round and a long reload, a small stock, dearer than the minigun and the flamer', () => {
  assert.equal(WEAPON_ORDER.length, 10);
  assert.equal(WEAPON_ORDER[9], 'rocket');
  const r = WEAPON_SPECS.rocket;
  assert.ok(r, 'a row');
  assert.equal(r.id, 'rocket');
  assert.equal(r.nameKey, 'w_rocket');
  assert.equal(r.mag, 1, 'one shot until the reload');
  assert.ok(r.reloadMs >= 2800 && r.reloadMs <= 3200, 'reload ' + r.reloadMs);
  assert.ok(r.reserve >= 5 && r.reserve <= 7, 'reserve ' + r.reserve);
  assert.equal(reserveMax(r), 12, 'the carrying limit is twelve rockets');
  assert.ok(r.price > WEAPON_SPECS.minigun.price && r.price > WEAPON_SPECS.flamer.price, 'price ' + r.price);
  assert.equal(r.rocket, true);
  assert.equal(r.damage, ROCKET.damage, 'the row shows the blast damage of ROCKET, there is one number');
  assert.equal(r.radius, ROCKET.radius, 'and its radius, for the card in the shop');
  assert.ok(!START_WEAPONS.includes('rocket'), 'bought, never given');
});

// ------------------------------------------------------------------------ the aim
test('rocket aim: the point the crosshair is on, as far as the first wall or bot', () => {
  const open = aimPoint({ eye, dir: { x: 0, y: 0, z: -1 } });
  near(open.z, -ROCKET.aimDist, 1e-9);
  near(open.y, 1.6, 1e-9);
  const wall = makeBox(0, 2, -12.2, 10, 4, 0.4);            // face at z = -12
  const w = aimPoint({ eye, dir: { x: 0, y: 0, z: -1 }, colliders: [wall] });
  near(w.z, -12, 1e-6);
  const b = bot(0, -7);
  const hitBot = aimPoint({ eye: { x: 0, y: 1.2, z: 0 }, dir: { x: 0, y: 0, z: -1 }, colliders: [wall], targets: [b] });
  assert.ok(hitBot.z > -7 && hitBot.z < -6.5, 'on the bot, in front of the wall: ' + hitBot.z);
  const floor = aimPoint({ eye, dir: unit({ x: 0, y: -1, z: -1 }) });
  near(floor.y, 0, 1e-6, 'the ground is a surface too');
});

// ---------------------------------------------------------------------------- launch
test('rocket launch: out of the muzzle towards the aim point, at the speed of ROCKET', () => {
  const muzzle = { x: 0.1, y: 1.5, z: -0.75 }, aim = { x: 0, y: 1.6, z: -30 };
  const r = launchRocket({ eye, muzzle, aim, now: 5000 });
  assert.deepEqual([r.x, r.y, r.z], [0.1, 1.5, -0.75]);
  near(Math.hypot(r.vx, r.vy, r.vz), ROCKET.speed, 1e-9);
  const want = unit({ x: aim.x - muzzle.x, y: aim.y - muzzle.y, z: aim.z - muzzle.z });
  near(dot(unit({ x: r.vx, y: r.vy, z: r.vz }), want), 1, 1e-9, 'along the line to the aim point');
  assert.equal(r.born, 5000);
  assert.equal(r.dieAt, 5000 + ROCKET.lifeMs);
});

test('rocket launch: pressed against a wall it starts in front of the face, not inside the wall', () => {
  const wall = makeBox(0, 2, -0.5, 4, 4, 0.2);               // face at z = -0.4
  const eyeAtWall = { x: 0, y: 1.6, z: -0.25 };
  const muzzle = { x: 0, y: 1.55, z: -1.0 };                  // beyond the wall: the tube would poke through
  const r = launchRocket({ eye: eyeAtWall, muzzle, aim: { x: 0, y: 1.6, z: -9 }, colliders: [wall] });
  assert.ok(r.z > -0.4 && r.z <= eyeAtWall.z, 'z = ' + r.z);
  const { hit } = fly(r, { colliders: [wall] });
  assert.equal(hit.kind, 'world');
  assert.ok(hit.z > -0.4, 'blows up on this side of the wall: ' + hit.z);
});

/**
 * The mouth of the tube as the game finds it (shooting.js fireRocket): a point ROCKET.muzzleDepth metres from the eye, on
 * the line to where the barrel shows on screen, a little right of and below the line of sight.
 */
function mouth(eyeAt, dir) {
  const right = unit({ x: -dir.z, y: 0, z: dir.x });           // dir x up
  const up = { x: right.y * dir.z - right.z * dir.y, y: right.z * dir.x - right.x * dir.z, z: right.x * dir.y - right.y * dir.x };
  const v = unit({ x: dir.x + right.x * 0.18 - up.x * 0.18, y: dir.y + right.y * 0.18 - up.y * 0.18, z: dir.z + right.z * 0.18 - up.z * 0.18 });
  return { x: eyeAt.x + v.x * ROCKET.muzzleDepth, y: eyeAt.y + v.y * ROCKET.muzzleDepth, z: eyeAt.z + v.z * ROCKET.muzzleDepth };
}

test('rocket launch: against a wall closer than the muzzle it never flies back at the shooter, it goes off on this side of the wall', () => {
  // the eye stands (0.3, 0.6, 0.85 m) from a wall: standing (1.62) and crouched (0.92), looking level and a little up
  for (const eyeY of [1.62, 0.92]) {
    for (const pitch of [0, 0.4]) {
      for (const dist of [0.3, 0.6, 0.85, 0.89]) {
        const where = ` eye ${eyeY}, pitch ${pitch}, wall at ${dist} m`;
        const e = { x: 0, y: eyeY, z: 0 }, dir = unit({ x: 0, y: Math.sin(pitch), z: -Math.cos(pitch) });
        const face = dist * Math.cos(pitch);                                 // the crosshair is `dist` metres along the line of sight
        const wall = makeBox(0, 3, -(face + 0.2), 12, 8, 0.4);              // face at z = -face
        const colliders = [wall];
        const aim = aimPoint({ eye: e, dir, colliders });
        assert.ok(aim.t < ROCKET.muzzleDepth, 'the crosshair is on the wall, nearer than the muzzle:' + where);
        const r = launchRocket({ eye: e, muzzle: mouth(e, dir), aim, now: 0, colliders });
        assert.ok(dot({ x: r.vx, y: r.vy, z: r.vz }, dir) > 0.1 * ROCKET.speed, 'it does not fly against the line of sight:' + where + ' v=' + [r.vx, r.vy, r.vz].map((x) => x.toFixed(1)));
        assert.ok(r.z > -face - 1e-9 && r.z <= 0, 'it starts on this side of the wall:' + where + ' z=' + r.z);
        const { hit } = fly(r, { colliders });
        assert.equal(hit.kind, 'world', 'it blows up on the wall, not in the air behind the shooter:' + where);
        assert.ok(hit.z > -face - 1e-9 && hit.z < 0, 'between the face and the eye:' + where + ' z=' + hit.z);
      }
    }
  }
});

test('rocket launch: a bot closer than the muzzle takes the rocket (the tube does not reach through him), a wall just beyond the muzzle still does', () => {
  const e = { x: 0, y: 1.6, z: 0 }, dir = { x: 0, y: 0, z: -1 };
  const b = bot(0, -0.5);                                                    // an arm's length away: its chest is nearer than the muzzle
  const aim = aimPoint({ eye: e, dir, targets: [b] });
  assert.ok(aim.t < ROCKET.muzzleDepth, 'the crosshair is on him, nearer than the muzzle: ' + aim.t);
  const r = launchRocket({ eye: e, muzzle: mouth(e, dir), aim, colliders: [] });
  assert.ok(dot({ x: r.vx, y: r.vy, z: r.vz }, dir) > 0, 'not backwards');
  const { hit } = fly(r, { colliders: [], targets: [b] });
  assert.equal(hit.kind, 'target');
  assert.equal(hit.target, b);
  // a wall a little beyond the muzzle: the rocket flies the short way to the point the crosshair is on
  const wall = makeBox(0, 3, -(1.2 + 0.2), 12, 8, 0.4);
  const a2 = aimPoint({ eye: e, dir, colliders: [wall] });
  const r2 = launchRocket({ eye: e, muzzle: mouth(e, dir), aim: a2, colliders: [wall] });
  assert.ok(dot({ x: r2.vx, y: r2.vy, z: r2.vz }, dir) > 0);
  const h2 = fly(r2, { colliders: [wall] }).hit;
  assert.equal(h2.kind, 'world');
  assert.ok(h2.z > -1.2 - 1e-9 && h2.z < -0.5, 'on the wall: ' + h2.z);
});

// ---------------------------------------------------------------------------- flight
test('rocket flight: nearly straight, 40 metres in the first second, a drop of well under a metre', () => {
  const r = straight();
  const t0 = { y: r.y, z: r.z };
  for (let i = 0; i < 60; i++) assert.equal(stepRocket(r, DT, { now: (i + 1) * DT * 1000 }), null);
  near(t0.z - r.z, ROCKET.speed, 0.01, 'the distance after one second');
  const drop = t0.y - r.y;
  assert.ok(drop > 0.05 && drop < 0.5, 'it drops a little: ' + drop);
});

test('rocket flight: goes off in the air when its time is up, after about three seconds', () => {
  // from three metres up, so that the little drop of the flight does not bring it to the ground first
  const r = launchRocket({ eye: { x: 0, y: 3, z: 0 }, muzzle: { x: 0, y: 3, z: 0 }, aim: { x: 0, y: 3, z: -50 }, now: 1000 });
  const { hit, t: secs } = fly(r);
  assert.equal(hit.kind, 'time');
  assert.ok(Math.abs(secs - ROCKET.lifeMs / 1000) < 2 * DT, 'after ' + secs + ' s');
  assert.ok(hit.z < -100 && hit.z > -125, 'about 120 m away: ' + hit.z);
  assert.equal(hit.cz, hit.z, 'the blast is where it was');
});

test('rocket flight: the first touch of a wall blows it up at the face, the blast a little off the wall', () => {
  const wall = makeBox(0, 2, -30.3, 12, 6, 0.8);             // face at z = -29.9
  const r = straight();
  const { hit } = fly(r, { colliders: [wall] });
  assert.equal(hit.kind, 'world');
  near(hit.z, -29.9 + ROCKET.body, 1e-6, 'the ball stops on the face');
  assert.deepEqual([hit.nx, hit.ny, hit.nz], [0, 0, 1], 'the normal faces the shooter');
  assert.ok(hit.cz > hit.z && hit.cz < hit.z + 0.5, 'the centre of the blast is out in front of the wall: ' + hit.cz);
});

test('rocket flight: a thin wall is not passed, however long the step', () => {
  const thin = makeBox(0, 2, -10, 6, 4, 0.05);
  for (const dt of [1 / 60, 1 / 30, 0.1]) {
    const { hit } = fly(straight(0, []), { colliders: [thin] }, dt);
    assert.equal(hit.kind, 'world', 'step ' + dt);
    assert.ok(hit.z > -10 + 0.02 && hit.z < -9.9, 'at the face with step ' + dt + ': ' + hit.z);
  }
});

test('rocket flight: aimed at the ground it blows up on it', () => {
  const r = launchRocket({ eye, muzzle: { x: 0, y: 1.5, z: -0.7 }, aim: { x: 0, y: 0, z: -8 } });
  const { hit } = fly(r, { colliders: [] });
  assert.equal(hit.kind, 'world');
  assert.equal(hit.ny, 1);
  assert.ok(hit.y < 0.2 && hit.cy > hit.y, 'on the ground, the centre just above it: ' + hit.y + ' ' + hit.cy);
});

test('rocket flight: the first bot on its way takes it, in the zone that was hit', () => {
  const b = bot(0, -20), behind = makeBox(0, 2, -40.2, 12, 6, 0.4);
  const { hit } = fly(straight(), { colliders: [behind], targets: [b] });
  assert.equal(hit.kind, 'target');
  assert.equal(hit.target, b);
  assert.equal(hit.zone, 'body', 'the chest is at 1.2 m');
  near(hit.z, -20 + 0.29, 1e-6, 'on the surface of the body');
  assert.ok(hit.cz > hit.z, 'the centre is a little towards the shooter');
});

test('rocket flight: a wall in front of a bot covers it; a dead bot and the player are no targets', () => {
  const b = bot(0, -20), wall = makeBox(0, 2, -10.2, 12, 6, 0.4);
  assert.equal(fly(straight(), { colliders: [wall], targets: [b] }).hit.kind, 'world');
  const dead = bot(0, -20); dead.alive = false;
  const far = makeBox(0, 2, -30.2, 12, 6, 0.4);
  const { hit } = fly(straight(), { colliders: [far], targets: [dead] });
  assert.equal(hit.kind, 'world', 'flew through the dead bot');
  assert.ok(hit.z < -29);
});

test('rocket flight: a vehicle is a target of its own, with the one zone it has', () => {
  const v = { id: 'v1', kind: 'vehicle', x: 0, y: 0, z: -15, yaw: 0, length: 2, width: 0.8, height: 1.2, alive: true, hp: 140, armor: 0.8 };
  const { hit } = fly(straight(), { colliders: [], targets: [v] });
  assert.equal(hit.kind, 'target');
  assert.equal(hit.target, v);
  assert.equal(hit.zone, 'vehicle');
  near(hit.z, -14, 1e-6);
});

test('rocket flight: a scorch is burnt only into a hard surface that faces sideways or down, never in the air', () => {
  const wall = makeBox(0, 2, -30.3, 12, 6, 0.8);
  const onWall = fly(straight(), { colliders: [wall] }).hit;
  assert.equal(onWall.kind, 'world');
  assert.equal(scorchesWall(onWall), true, 'a wall');
  const onGround = fly(launchRocket({ eye, muzzle: { x: 0, y: 1.5, z: -0.7 }, aim: { x: 0, y: 0, z: -8 } }), { colliders: [] }).hit;
  assert.equal(onGround.kind, 'world');
  assert.equal(scorchesWall(onGround), false, 'the ground has a scorch of its own');
  const b = bot(0, -20);
  const onBot = fly(straight(), { colliders: [], targets: [b] }).hit;
  assert.equal(onBot.kind, 'target');
  assert.equal(scorchesWall(onBot), false, 'a bot is not a wall: the normal of a hit on him is only the way back along the flight');
  const inAir = fly(launchRocket({ eye: { x: 0, y: 3, z: 0 }, muzzle: { x: 0, y: 3, z: 0 }, aim: { x: 0, y: 3, z: -50 } }), {}).hit;
  assert.equal(inAir.kind, 'time');
  assert.equal(scorchesWall(inAir), false, 'nothing hangs in the air');
  assert.equal(scorchesWall({ kind: 'world', nx: 0, ny: 0, nz: 0 }), false, 'a surface with no normal is no surface');
});

// ----------------------------------------------------------------------------- blast
/** A bot whose chest (0.95 m up) is `d` metres from a centre at (0, 0.95, 0). */
const at = (d, extra) => bot(d, 0, 'grunt', extra);
const centre = { x: 0, y: 0.95, z: 0 };

test('rocket blast: full damage in the centre, falling with the square of the distance to nothing at the radius', () => {
  const list = rocketBlast({ center: centre, targets: [at(0), at(ROCKET.radius / 2), at(ROCKET.radius - 0.2), at(ROCKET.radius + 0.1)] });
  assert.equal(list.length, 3, 'the one beyond the radius is not hurt');
  near(list[0].damage, ROCKET.damage, 1e-9);                                  // 190 in the middle
  near(list[1].damage, ROCKET.damage * 0.25, 1e-9);                           // (1 - 1/2)^2 of it halfway out
  near(list[2].damage, ROCKET.damage * (0.2 / ROCKET.radius) ** 2, 1e-9);     // almost nothing at the edge
  assert.ok(list.every((d) => !d.direct && !d.shielded));
});

test('rocket blast: cover in between takes most of it (as for every blast)', () => {
  const wall = makeBox(1.2, 1.5, 0, 0.3, 3, 6);
  const [open] = rocketBlast({ center: centre, targets: [at(2.25)] });
  const [cover] = rocketBlast({ center: centre, targets: [at(2.25)], colliders: [wall] });
  near(open.damage, ROCKET.damage * 0.25, 1e-9);
  near(cover.damage, open.damage * EXPLOSION.shielded, 1e-9);
  assert.equal(cover.shielded, true);
});

test('rocket blast: the bot it hit takes the direct hit on top, covered or not, and upgrades make both stronger', () => {
  const b = at(0.5), other = at(0.5);
  const list = rocketBlast({ center: centre, targets: [b, other], direct: b });
  const blast = ROCKET.damage * (1 - 0.5 / ROCKET.radius) ** 2;
  near(list[0].damage, blast + ROCKET.direct, 1e-9);
  assert.equal(list[0].direct, true);
  near(list[1].damage, blast, 1e-9, 'the bot next to it gets the blast only');
  assert.equal(list[1].direct, false);
  const strong = rocketBlast({ center: centre, targets: [b], direct: b, scale: 1.36 });
  near(strong[0].damage, (blast + ROCKET.direct) * 1.36, 1e-9);
  // a direct hit is a hit even when the blast cannot reach the chest of the bot (its legs were hit)
  const legs = at(ROCKET.radius + 1);
  const only = rocketBlast({ center: centre, targets: [legs], direct: legs });
  assert.equal(only.length, 1);
  near(only[0].damage, ROCKET.direct, 1e-9);
});

test('rocket blast: a bot of any wave dies of a direct hit, a heavy of one or two, a boss of four or more', () => {
  const hits = (type, wave) => {
    const b = createEnemy({ x: 0.3, z: 0, type, hpMult: waveHpMult(wave) }, waveTier(wave));
    let n = 0;
    while (b.hp > 0 && n < 20) {
      const [d] = rocketBlast({ center: { x: 0, y: 0.95, z: 0 }, targets: [b], direct: b });
      applyDamage(b, d.damage, 'body');
      n++;
    }
    return n;
  };
  for (const wave of [1, 5, 10]) {
    assert.equal(hits('grunt', wave), 1, 'grunt, wave ' + wave);
    assert.equal(hits('rusher', wave), 1, 'rusher, wave ' + wave);
    assert.ok(hits('heavy', wave) <= 2, 'heavy, wave ' + wave + ': ' + hits('heavy', wave));
  }
  assert.ok(hits('bossCommander', 5) >= 4, 'a boss is not a switch: ' + hits('bossCommander', 5));
  assert.ok(hits('bossBiker', 5) >= 3);
});

test('rocket blast: the bots round a hit are hurt by the blast, a grunt in a group at a metre dies of it', () => {
  const near1 = at(1.0);
  const [d] = rocketBlast({ center: centre, targets: [near1] });
  assert.ok(d.damage >= ENEMY_TYPES.grunt.hp, 'a metre from the centre is lethal for a grunt of wave 1: ' + d.damage);
  const [far] = rocketBlast({ center: centre, targets: [at(3.5)] });
  assert.ok(far.damage < 30, 'three and a half metres away it is a scratch: ' + far.damage);
});

// ------------------------------------------------------------------ the player's own share
const player = (d) => ({ id: 'player', x: d, y: 0, z: 0, alive: true });
const chest = { x: 0, y: 1.14, z: 0 };            // a player stands 1.2 times as big as a bot: chest at 0.95 * 1.2

test('rocket self damage: the player is hurt a little further out and for a share of the damage', () => {
  // radius 4.5 * 1.3 = 5.85 m, damage 190 * 0.6 = 114: at 2 m (1 - 2 / 5.85)^2 * 114
  near(rocketSelfDamage({ center: chest, player: player(2) }), 49.376, 0.05);
  near(rocketSelfDamage({ center: chest, player: player(0), maxHealth: 1e9 }), ROCKET.damage * ROCKET.selfScale, 1e-9, 'the blast on his chest, without the limit of a full health bar');
  assert.equal(rocketSelfDamage({ center: chest, player: player(5.9) }), 0, 'beyond 5.85 m: nothing');
  assert.ok(rocketSelfDamage({ center: chest, player: player(5.0) }) > 0, 'but 5 m out the blast still reaches him, it is a bigger blast than the barrel\'s');
});

test('rocket self damage: close up it hurts a lot but a full health bar survives it, from the muzzle out', () => {
  for (const d of [0.85, 1, 1.5, 2]) {
    const dmg = rocketSelfDamage({ center: chest, player: player(d) });
    assert.ok(dmg >= 45 && dmg < 100, d + ' m: ' + dmg);
  }
  assert.ok(rocketSelfDamage({ center: chest, player: player(0.85) }) > rocketSelfDamage({ center: chest, player: player(2) }));
});

test('rocket self damage: an own rocket never kills a full health bar, at any upgrade, however close the wall it hits', () => {
  const full = createGame(1).player.maxHealth;
  assert.equal(full, 100, 'the health the core gives the player');
  assert.ok(ROCKET.selfSpare > 0 && ROCKET.selfSpare < full, 'the limit is a number of ROCKET');
  const levels = [];
  for (let l = 0; l <= UPGRADE.maxLevel; l++) levels.push(upgradedSpec(WEAPON_SPECS.rocket, l).damage / ROCKET.damage);
  assert.ok(levels[UPGRADE.maxLevel] > 1.3, 'the strongest launcher blasts harder: ' + levels[UPGRADE.maxLevel]);
  // straight on the chest and at the distances of a wall in front of the nose (0.95 m: 113.6, 1.2 m: 102.6 before the limit)
  for (const scale of levels) {
    for (const d of [0, 0.2, 0.5, 0.95, 1.2, 2]) {
      const dmg = rocketSelfDamage({ center: chest, player: player(d), scale, maxHealth: full });
      assert.ok(dmg < full, `scale ${scale} at ${d} m: ${dmg}`);
    }
  }
  near(rocketSelfDamage({ center: chest, player: player(0), scale: levels[UPGRADE.maxLevel], maxHealth: full }), full - ROCKET.selfSpare, 1e-9, 'the most one blast takes');
  // the real thing: the launcher at its best, fired at a wall in front of the face, standing and crouched
  for (const eyeY of [1.62, 0.92]) {
    for (const dist of [0.3, 0.6, 0.95, 1.2, 1.5]) {
      const e = { x: 0, y: eyeY, z: 0 }, dir = { x: 0, y: 0, z: -1 }, colliders = [makeBox(0, 3, -(dist + 0.2), 12, 8, 0.4)];
      const aim = aimPoint({ eye: e, dir, colliders });
      const r = launchRocket({ eye: e, muzzle: mouth(e, dir), aim, colliders });
      const { hit } = fly(r, { colliders });
      const dmg = rocketSelfDamage({
        center: { x: hit.cx, y: hit.cy, z: hit.cz }, player: { x: 0, y: 0, z: 0, alive: true }, colliders,
        scale: levels[UPGRADE.maxLevel], maxHealth: full,
      });
      assert.ok(dmg < full, `eye ${eyeY}, wall at ${dist} m: ${dmg}`);
    }
  }
  // a player who is already hurt can still be killed by it: the limit is for one blast, not a shield
  assert.ok(rocketSelfDamage({ center: chest, player: player(0), maxHealth: full }) > 30);
});

test('rocket self damage: cover takes most of it, a dead player takes none, an upgraded launcher hurts more', () => {
  const wall = makeBox(1, 1.5, 0, 0.3, 3, 6);
  const open = rocketSelfDamage({ center: chest, player: player(2) });
  near(rocketSelfDamage({ center: chest, player: player(2), colliders: [wall] }), open * EXPLOSION.shielded, 1e-9);
  assert.equal(rocketSelfDamage({ center: chest, player: { ...player(2), alive: false } }), 0);
  assert.ok(rocketSelfDamage({ center: chest, player: player(2), scale: 1.36 }) > open);
});

// ---------------------------------------------------------- where a weapon has to be entered
test('rocket keys: slot ten is the 0 key, in the bindings, the key screen and the hint', () => {
  assert.ok(ACTIONS.includes('slot10'));
  assert.deepEqual(DEFAULT_BINDINGS.slot10, ['Digit0']);
  assert.deepEqual(mergeBindings(null).slot10, ['Digit0']);
  assert.deepEqual(mergeBindings({ slot10: ['KeyZ'] }).slot10, ['KeyZ'], 'what a player chose is kept');
  WEAPON_ORDER.forEach((id, i) => {
    assert.ok(ACTIONS.includes('slot' + (i + 1)), id + ' has its slot action');
    assert.deepEqual(DEFAULT_BINDINGS['slot' + (i + 1)], [slotDigit(i)], id);
  });
  assert.deepEqual([0, 8, 9].map(slotDigit), ['Digit1', 'Digit9', 'Digit0']);
  // the hint of the controls screen: '1–9' became '1–0' on the row of digit keys
  const b = mergeBindings(null);
  assert.deepEqual(slotRange(b, 10), { codes: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'], digits: true });
  assert.equal(slotRange(b, 9).digits, true);
  const moved = { ...b, slot3: ['KeyZ'] };
  assert.equal(slotRange(moved, 10).digits, false, 'a moved key breaks the row');
  const nine = slotRange({ ...b, slot10: [] }, 10);
  assert.equal(nine.codes.length, 9, 'an empty slot is left out');
  assert.equal(nine.digits, true, 'and the rest still reads as the row of digits');
});

test('rocket keys: an old save that has put another action on 0 keeps it there, the tenth slot starts empty', () => {
  // a save of wave 15: nine slot actions, the map on the 0 key; no slot10 yet
  const old = {};
  for (const a of ACTIONS) if (a !== 'slot10') old[a] = [...DEFAULT_BINDINGS[a]];
  old.map = ['Digit0'];
  const merged = mergeBindings(old);
  assert.deepEqual(merged.map, ['Digit0'], 'what the player chose is kept');
  assert.deepEqual(merged.slot10, [], 'the 0 key is taken, so the tenth slot has no key until the player gives it one');
  const owners = new Map();
  for (const a of ACTIONS) for (const c of merged[a]) owners.set(c, [...(owners.get(c) || []), a]);
  for (const [code, list] of owners) assert.equal(list.length, 1, `${code} does two things: ${list.join(', ')}`);
  // free 0 key: the default; a player who emptied the slot on purpose gets nothing back
  const free = { ...old, map: ['KeyM'] };
  assert.deepEqual(mergeBindings(free).slot10, ['Digit0']);
  assert.deepEqual(mergeBindings({ ...free, slot10: [] }).slot10, []);
  assert.deepEqual(mergeBindings({ jump: ['Digit0'] }).slot10, []);
  assert.deepEqual(mergeBindings({ jump: ['Digit0'] }).slot9, ['Digit9'], 'the others are still the defaults');
  assert.deepEqual(Object.keys(mergeBindings({ jump: ['Digit0'] })), ACTIONS, 'in the order of ACTIONS');
});

test('rocket names: the launcher is called by its name in both languages', () => {
  const was = getLang();
  try {
    setLang('ru'); assert.equal(t('w_rocket').includes('Ракетомёт'), true, t('w_rocket'));
    setLang('en'); assert.equal(t('w_rocket').includes('Rocket launcher'), true, t('w_rocket'));
    assert.ok(t('statRadius') !== 'statRadius', 'the shop card names the radius');
    setLang('ru'); assert.ok(t('statRadius') !== 'statRadius' && t('statRadius') !== 'radius');
  } finally { setLang(was); }
});

test('rocket wheel and pad: the next-weapon button and the wheel walk through all ten, the rocket in its place', () => {
  const a = createArsenal('pistol');
  const seen = [a.current];
  for (let i = 0; i < 10; i++) { a.current = cycleWeapon(a, 1); seen.push(a.current); }
  assert.deepEqual(seen.slice(0, 11), [...WEAPON_ORDER, 'pistol']);
  a.current = 'pistol';
  assert.equal(cycleWeapon(a, -1), 'rocket', 'back from the first is the last');
});

// ------------------------------------------------------------- the stock, the shop, a new game
function inShop(money) {
  const g = createGame(1);
  restart(g, 0);
  g.phase = 'shop';
  g.shop = { wave: 1, refilled: false };
  g.money = money;
  return { g, a: createArsenal('rifle', START_WEAPONS) };
}

test('rocket shop: on sale in the list, bought for its price, carried at once with the full stock', () => {
  const { g, a } = inShop(20000);
  const card = shopOffers(g, a).weapons.find((w) => w.id === 'rocket');
  assert.ok(card && card.forSale && card.canBuy && !card.owned);
  assert.equal(card.price, WEAPON_SPECS.rocket.price);
  assert.equal(card.now.damage, ROCKET.damage);
  assert.equal(card.now.radius, ROCKET.radius);
  assert.deepEqual(buyWeapon(g, a, 'rocket'), { ok: true, cost: WEAPON_SPECS.rocket.price });
  assert.equal(g.money, 20000 - WEAPON_SPECS.rocket.price);
  assert.ok(owns(a, 'rocket'));
  assert.deepEqual(a.weapons.rocket, { mag: 1, reserve: WEAPON_SPECS.rocket.reserve });
  assert.equal(a.owned[a.owned.length - 1], 'rocket', 'in its slot, the last');
  assert.equal(switchTo(a, 'rocket', 1000), true, 'in the hands at once');
  tickWeapons(a, 1000 + WEAPON_SPECS.rocket.switchMs);
  assert.equal(a.current, 'rocket');
  assert.equal(buyWeapon(g, a, 'rocket').reason, 'owned');
});

test('rocket shop: too dear for a small purse, and a new game starts without it', () => {
  const { g, a } = inShop(WEAPON_SPECS.rocket.price - 1);
  assert.equal(buyWeapon(g, a, 'rocket').reason, 'money');
  assert.equal(shopOffers(g, a).weapons.find((w) => w.id === 'rocket').canBuy, false);
  g.money = 99999;
  buyWeapon(g, a, 'rocket');
  resetArsenal(a, 'rifle', START_WEAPONS);
  assert.equal(owns(a, 'rocket'), false, 'a new game: empty-handed as for the other guns');
  assert.deepEqual(a.owned, START_WEAPONS);
});

test('rocket stock: one shot, a three second reload, six more rockets and no more than twelve', () => {
  const a = createArsenal('rocket');
  const spec = WEAPON_SPECS.rocket;
  tickWeapons(a, 0);
  const shot = tryFire(a, 100);
  assert.equal(shot.ok, true);
  assert.equal(shot.pellets, 1);
  assert.equal(a.weapons.rocket.mag, 0);
  assert.equal(tryFire(a, 5000).reason, 'empty', 'the second click on an empty tube');
  assert.ok(a.reload, 'starts the reload by itself');
  tickWeapons(a, 5000 + spec.reloadMs - 100);
  assert.equal(a.weapons.rocket.mag, 0, 'still loading');
  tickWeapons(a, 5000 + spec.reloadMs + 1);
  assert.deepEqual(a.weapons.rocket, { mag: 1, reserve: spec.reserve - 1 });
  // the stock runs out after reserve + 1 rockets in all: a long reload between any two
  const b = createArsenal('rocket');
  let now = 0, fired = 0;
  for (let i = 0; i < 3000; i++, now += 100) {
    tickWeapons(b, now);
    const r = tryFire(b, now);
    if (r.ok) fired++;
    else if (r.reason === 'empty' && !r.reloading) break;
  }
  assert.equal(fired, spec.reserve + 1, 'every rocket of the stock was fired once');
  assert.deepEqual(b.weapons.rocket, { mag: 0, reserve: 0 });
});

test('rocket stock: an ammo box gives one rocket, the shop refill brings it back to the starting stock, upgrades keep the one round', () => {
  const spec = WEAPON_SPECS.rocket;
  const a = createArsenal('rocket');
  a.weapons.rocket.reserve = 3;
  assert.equal(addAmmo(a, 'rocket', 1), true);
  assert.equal(a.weapons.rocket.reserve, 4, 'a box is one magazine, which is one rocket');
  a.weapons.rocket.reserve = 12;
  assert.equal(addAmmo(a, 'rocket', 1), false, 'the limit is twelve');
  a.weapons.rocket.reserve = 11;
  addAmmo(a, 'rocket', 1);
  assert.equal(a.weapons.rocket.reserve, 12);
  const pick = [{ id: 'rocket', mag: 1, reserve: 12 }];
  assert.equal(applyAmmoPickup(pick), false, 'a pickup does not pass the limit either');
  a.weapons.rocket.mag = 0; a.weapons.rocket.reserve = 1;
  assert.equal(refillArsenal(a), true);
  assert.deepEqual(a.weapons.rocket, { mag: 1, reserve: spec.reserve });
  // upgrades: harder blast, quicker reload, softer kick; still one round, the same stock
  setWeaponLevel(a, 'rocket', UPGRADE.maxLevel);
  const up = specOf(a, 'rocket');
  assert.equal(up.mag, 1, 'a rocket launcher does not grow a drum');
  assert.equal(up.reserve, spec.reserve);
  assert.equal(reserveMax(up), 12);
  assert.ok(up.damage > spec.damage && up.reloadMs < spec.reloadMs && up.recoil.x < spec.recoil.x);
  assert.equal(up.radius, spec.radius, 'the radius stays');
  assert.equal(upgradedSpec(spec, 0), spec);
});
