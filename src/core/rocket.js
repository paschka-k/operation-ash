// core/rocket: how a rocket flies and what its blast does. Pure and deterministic: a rocket is a plain
// object, time comes in as `now` (ms) and `dt` (s), the level as its list of box colliders and the bots
// as the targets of core/combat.
//
//   const a = aimPoint({ eye, dir, colliders, targets });           // what the crosshair is on
//   const r = launchRocket({ eye, muzzle, aim: a, now, colliders }); // out of the tube, towards it
//   const hit = stepRocket(r, dt, { colliders, targets, now });     // null while it flies, then where it blew up
//   rocketBlast({ center: {x: hit.cx, y: hit.cy, z: hit.cz}, targets, colliders, direct: hit.target })
//   rocketSelfDamage({ center, player, colliders, scale, maxHealth }) // what the shooter's own blast does to him (never all his health)
//
// The rocket is a small ball swept along its move, so a fast rocket cannot pass a thin wall, and a ray
// against the bots in between. The numbers are in ROCKET (core/rules.js). The game layer (game/rockets.js)
// draws the rocket, applies the damages and makes the noise.

import { ROCKET, PLAYER } from './rules.js';
import { sweepBall } from './grenade.js';
import { rayTargets, explode } from './combat.js';
import { raycast } from './collision.js';

const SKIN = 2e-3;             // a rocket launched against a wall is kept this far off it
const MIN_FORWARD = 0.2;       // the flight from the tube to the aim point must go this much (a cosine) along the line of sight
const OFF_WALL = 0.15;         // the centre of the blast is this far off the surface it blew up on
const PLAYER_BODY = 1.2;       // the player is hurt at 1.2 times the height of a bot's chest, as every blast does (props.explode)

/**
 * The point the crosshair is on: the first wall, the ground or bot along the unit vector `dir` from `eye`
 * within maxDist, or the point at maxDist. Returns {x, y, z, t}. The rocket flies to this point from the
 * muzzle, which is not on the line of sight.
 */
export function aimPoint({ eye, dir, colliders = [], targets = [], maxDist = ROCKET.aimDist }) {
  const wall = raycast(colliders, eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, maxDist);
  const bot = rayTargets(eye, dir, wall ? wall.t : maxDist, targets);
  const t = bot ? bot.t : wall ? wall.t : maxDist;
  return { x: eye.x + dir.x * t, y: eye.y + dir.y * t, z: eye.z + dir.z * t, t };
}

/**
 * A rocket leaving the tube. muzzle: where the tube ends (world), aim: the point to fly at (aimPoint), eye: the camera
 * (the rocket starts where a wall between the eye and the muzzle stops it: against a wall the tube would poke through
 * it). now: the clock in ms.
 * It flies from the mouth of the tube to the aim point, unless that point is not in front of the mouth (the crosshair
 * is on a wall or a bot nearer than the muzzle): then it leaves the eye along the line of sight and goes off on the
 * thing the crosshair is on, on the shooter's side of it. A rocket never flies against the line of sight.
 */
export function launchRocket({ eye, muzzle, aim, now = 0, colliders = [] }) {
  let sx = muzzle.x, sy = muzzle.y, sz = muzzle.z;
  const ex = muzzle.x - eye.x, ey = muzzle.y - eye.y, ez = muzzle.z - eye.z, el = Math.hypot(ex, ey, ez);
  if (el > 1e-6) {
    const h = sweepBall(colliders, eye.x, eye.y, eye.z, ex / el, ey / el, ez / el, el, ROCKET.body);
    if (h) {
      const k = Math.max(0, h.t - SKIN);
      sx = eye.x + (ex / el) * k; sy = eye.y + (ey / el) * k; sz = eye.z + (ez / el) * k;
    }
  }
  // the line of sight to the aim point (the way the tube points, when the aim point is the eye itself)
  let lx = aim.x - eye.x, ly = aim.y - eye.y, lz = aim.z - eye.z;
  const ll = Math.hypot(lx, ly, lz);
  if (ll > 1e-6) { lx /= ll; ly /= ll; lz /= ll; }
  else if (el > 1e-6) { lx = ex / el; ly = ey / el; lz = ez / el; }
  else { lx = 0; ly = 0; lz = -1; }
  let dx = aim.x - sx, dy = aim.y - sy, dz = aim.z - sz;
  const len = Math.hypot(dx, dy, dz);
  if (len > 1e-6) { dx /= len; dy /= len; dz /= len; }
  if (len < 1e-6 || dx * lx + dy * ly + dz * lz < MIN_FORWARD) {
    sx = eye.x; sy = eye.y; sz = eye.z;
    dx = lx; dy = ly; dz = lz;
  }
  return {
    x: sx, y: sy, z: sz,
    vx: dx * ROCKET.speed, vy: dy * ROCKET.speed, vz: dz * ROCKET.speed,
    born: now, dieAt: now + ROCKET.lifeMs, owner: 'player',
  };
}

/** Move the rocket to the point of contact and describe it: where, which way the surface faces, where the blast is centred. */
function contact(r, kind, t, u, n, extra) {
  r.x += u.x * t; r.y += u.y * t; r.z += u.z * t;
  return {
    kind, x: r.x, y: r.y, z: r.z, nx: n.x, ny: n.y, nz: n.z,
    cx: r.x + n.x * OFF_WALL, cy: r.y + n.y * OFF_WALL, cz: r.z + n.z * OFF_WALL, ...extra,
  };
}

/**
 * Advance a rocket by dt seconds. Mutates it. Returns null while it flies, or where it blew up:
 *   {kind: 'world',  x, y, z, nx, ny, nz, cx, cy, cz}                 a wall, a prop or the ground
 *   {kind: 'target', ..., target, zone}                               a bot or a vehicle (the normal faces back along the flight)
 *   {kind: 'time',   ...}                                             its time ran out (no normal)
 * (x, y, z) is the point of contact, (cx, cy, cz) the centre of the blast, a little off the surface.
 * The first thing on its way ends the flight: a bot in front of a wall takes it, a bot behind it does not.
 */
export function stepRocket(r, dt, { colliders = [], targets = [], now = 0 } = {}) {
  r.vy -= ROCKET.gravity * dt;
  const sp = Math.hypot(r.vx, r.vy, r.vz), len = sp * dt;
  if (len > 1e-9) {
    const u = { x: r.vx / sp, y: r.vy / sp, z: r.vz / sp };
    const wall = sweepBall(colliders, r.x, r.y, r.z, u.x, u.y, u.z, len, ROCKET.body);
    const bot = rayTargets({ x: r.x, y: r.y, z: r.z }, u, wall ? wall.t : len, targets);
    if (bot) return contact(r, 'target', bot.t, u, { x: -u.x, y: -u.y, z: -u.z }, { target: bot.target, zone: bot.zone });
    if (wall) return contact(r, 'world', wall.t, u, { x: wall.nx, y: wall.ny, z: wall.nz }, {});
    r.x += u.x * len; r.y += u.y * len; r.z += u.z * len;
  }
  if (now >= r.dieAt) return contact(r, 'time', 0, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, {});
  return null;
}

/**
 * Does the blast burn a scorch into a wall? Only where it blew up on a hard surface (kind 'world') that has a normal
 * and does not face up: the normal of a hit on a bot is only the way back along the flight, and a rocket that went off
 * in the air has none, so a scorch there would hang in the air. (The scorch on the ground is the effect's own business.)
 */
export function scorchesWall(hit) {
  return hit.kind === 'world' && !!(hit.nx || hit.ny || hit.nz) && hit.ny < 0.7;
}

/**
 * What a blast does to the bots and vehicles round a centre: [{target, dist, damage, shielded, direct}] for
 * everyone it reaches (core/combat explode with the numbers of the rocket). `direct`: the target the rocket
 * hit; it takes ROCKET.direct on top of what the blast does to it, even where the blast cannot reach it.
 * scale: the launcher's upgrade (its damage over the plain row's), for the blast and the direct hit alike.
 */
export function rocketBlast({ center, targets = [], colliders = [], direct = null, scale = 1 }) {
  const out = explode({ center, radius: ROCKET.radius, damage: ROCKET.damage * scale, targets, colliders })
    .map((e) => ({ ...e, direct: false }));
  if (direct && direct.alive !== false) {
    const bonus = ROCKET.direct * scale, e = out.find((x) => x.target === direct);
    if (e) { e.damage += bonus; e.direct = true; }
    else {
      const dist = Math.hypot(center.x - direct.x, center.y - direct.y, center.z - direct.z);
      out.push({ target: direct, dist, damage: bonus, shielded: false, direct: true });
    }
  }
  return out;
}

/**
 * What the blast does to the player standing at `player` ({x, y, z, alive}, the point under his feet): he is
 * hurt a little further out than the bots (ROCKET.selfReach) and for ROCKET.selfScale of the damage, with
 * the cover shielding him as it shields them. 0 when he is out of reach or no longer alive. One blast never takes
 * more than `maxHealth` less ROCKET.selfSpare (the player's full health, from the core, by default), whatever
 * the launcher's upgrade `scale` and however close the wall: his own rocket hurts a full health bar, it does not kill it.
 */
export function rocketSelfDamage({ center, player, colliders = [], scale = 1, maxHealth = PLAYER.maxHealth }) {
  if (!player || player.alive === false) return 0;
  const body = { id: 'player', x: player.x, y: player.y, z: player.z, scale: PLAYER_BODY, alive: true };
  const [hurt] = explode({
    center, radius: ROCKET.radius * ROCKET.selfReach, damage: ROCKET.damage * ROCKET.selfScale * scale, targets: [body], colliders,
  });
  return hurt ? Math.min(hurt.damage, Math.max(0, maxHealth - ROCKET.selfSpare)) : 0;
}
