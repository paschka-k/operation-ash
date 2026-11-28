// Enemy soldiers: animation, hit zones, and AI that sees, hears, finds paths
// around buildings, hides behind cover, peeks out with a short aim warning and
// shoots in bursts. Accuracy depends on what the player is doing, difficulty
// rises through three tiers. The figure itself is built in soldier.js.
// Wave 14: riders come in on vehicles along the loops of the streets (riders.js) and fight on foot once
// they are off; bosses think with core/boss (the commander also throws grenades).

import { stepBody, standingHeight, raycast, clamp, damp } from '../core/collision.js';
import { createEnemy, thinkEnemy, enemyHurt, hearNoise, alertNearby, ENEMY_TYPES, enemyParams, botHitChance } from '../core/ai.js';
import { thinkBoss } from '../core/boss.js';
import { applyDamage, rayTargets } from '../core/combat.js';
import { waveComposition, waveTier } from '../core/rules.js';
import { buildSoldier, muzzleOf } from './soldier.js';
import { createRiders } from './riders.js';

export { ENEMY_TYPES, enemyParams };

const rnd = Math.random;
const rr = (a, b) => a + (b - a) * rnd();
const NONE = Object.freeze([]);

// --------------------------------------------------------------------- Enemy
// One bot in the scene. The decisions come from core/ai (thinkEnemy), this class
// moves the body, plays the animation, draws the aim laser and resolves the shot.
class Enemy {
  constructor(game, core) {
    this.game = game;
    this.core = core;
    core.view = this;
    core.vx = core.vz = core.vy = 0;
    core.radius = 0.33 * core.scale;
    core.height = 1.8 * core.scale;
    core.onGround = true;
    this.model = buildSoldier(core.type);
    game.gr.prepareMaterial(this.model.material);
    this.model.root.position.set(core.x, 0, core.z);
    game.gr.scene.add(this.model.root);
    this.walkPhase = rnd() * 6;
    this.deathT = 0;
    this.deathDir = rnd() < 0.7 ? -1 : 1;
    this.deathRoll = (rnd() - 0.5) * 0.5;
    this.remove = false;
  }

  // the rest of the game reads bots through these
  get pos() { return this.core; }
  get alive() { return this.core.alive; }
  get hp() { return this.core.hp; }
  get T() { return this.core.T; }
  get P() { return this.core.P; }
  get id() { return this.core.id; }
  get state() { return this.core.state; }
  get crouchK() { return this.core.crouch; }
  get lastFired() { return this.core.lastFiredAt / 1000; }

  // ------------------------------------------------------------------ per frame
  update(dt, world, now) {
    const c = this.core, g = this.game;
    if (!c.alive) { this.updateDeath(dt); return; }
    // on a vehicle the ride decides everything; off it (shot out, held up) the soldier's own AI takes over
    if (c.mounted) { g.enemies.riders.ride(this, dt, world, now); return; }
    const intent = c.T.boss ? thinkBoss(c, world, dt, now) : thinkEnemy(c, world, dt, now);

    // movement: smooth the velocity toward what the AI wants
    const slow = c.flinch > 0 ? 0.45 : 1;
    if (intent.speed > 0) {
      c.vx = damp(c.vx, intent.moveX * intent.speed * slow, 10, dt);
      c.vz = damp(c.vz, intent.moveZ * intent.speed * slow, 10, dt);
    } else {
      c.vx = damp(c.vx, 0, 12, dt);
      c.vz = damp(c.vz, 0, 12, dt);
    }
    this.separate(dt);
    stepBody(c, dt, g.world.colliders, { gravity: 22, stepHeight: 0.4 });
    const lim = (g.world.half ?? 45) - 0.7;   // 44.3 on every map of wave 15 (one arena)
    c.x = clamp(c.x, -lim, lim);
    c.z = clamp(c.z, -lim, lim);
    c.speedNow = Math.hypot(c.vx, c.vz);
    // the pose first: the muzzle of the shot and the laser is read off the gun as it is drawn
    this.animate(dt);

    // effects of the decision
    if (intent.cue) g.audio.telegraph(this.muzzlePos());
    if (intent.laser > 0) this.aimLaser(intent.laser);
    if (intent.alert) alertNearby(g.enemies.cores, c, world.player, intent.alert, rnd);
    if (intent.fire) this.shoot(intent.fire.dist, now);
    if (intent.grenade) this.throwGrenade(intent.grenade);
  }

  /**
   * The commander lobs a grenade at a spot on the ground. It flies and blows up like the player's
   * (wave 13), but its blast hurts the player, crates and barrels, never a bot, and credits nobody.
   */
  throwGrenade(target) {
    const c = this.core, s = c.scale, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
    // from the right hand raised above the shoulder: right of the body is -side in the body frame
    const fwd = 0.2, side = -0.25;
    const from = { x: c.x + (sy * fwd + cy * side) * s, y: c.y + 1.75 * s, z: c.z + (cy * fwd - sy * side) * s };
    this.game.grenades.launchAt(from, target, { owner: 'enemy' });
  }

  separate(dt) {
    const c = this.core;
    for (const o of this.game.enemies.cores) {
      if (o === c || !o.alive) continue;
      const dx = c.x - o.x, dz = c.z - o.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 0.85 * 0.85 && d2 > 1e-4) {
        const d = Math.sqrt(d2), push = (0.85 - d) * 5;
        c.vx += (dx / d) * push * dt * 8;
        c.vz += (dz / d) * push * dt * 8;
      }
    }
  }

  /** The muzzle of the gun as the model holds it now (crouched, flinching, riding, turned to aim). */
  muzzlePos() { return muzzleOf(this.model); }

  aimLaser(alpha) {
    const g = this.game, m = this.muzzlePos(), eye = g.player.eyePos();
    g.fx.laser(this.core.id % 6, m.x, m.y, m.z, eye.x, eye.y - 0.3, eye.z, alpha);
  }

  /**
   * Resolve one shot at the player. Walls block it, near misses crack past the ear. acc: the shooter's
   * accuracy, lower for a rider on the move (rideAim gives P.acc × T.mountedAcc).
   */
  shoot(dist, now, acc = this.core.P.acc) {
    const g = this.game, p = g.player, c = this.core, T = c.T;
    const m = this.muzzlePos();
    const eye = p.eyePos();
    const tx = p.pos.x, ty = eye.y - 0.35, tz = p.pos.z;

    const chance = botHitChance(acc, dist, c.seenTime, {
      speedFrac: p.speedFrac, sprinting: p.sprinting, crouched: p.crouchHeld, airborne: !p.pos.onGround,
    });
    const hit = rnd() < chance;

    let px = tx, py = ty, pz = tz;
    if (!hit) {
      const off = rr(0.35, 1.6);
      const a = rnd() * Math.PI * 2;
      px += Math.cos(a) * off; pz += Math.sin(a) * off; py += rr(-0.6, 0.5);
    }
    let dx = px - m.x, dy = py - m.y, dz = pz - m.z;
    const len = Math.hypot(dx, dy, dz);
    dx /= len; dy /= len; dz /= len;

    const wh = raycast(g.world.colliders, m.x, m.y, m.z, dx, dy, dz, hit ? len : 120, { bullets: true });
    const reach = Math.min(len, 90) * (hit ? 1 : 1.5);
    let ex = m.x + dx * reach, ey = m.y + dy * reach, ez = m.z + dz * reach;
    let delivered = hit;
    if (wh && (!hit || wh.t < len - 0.4)) {
      delivered = false;
      ex = wh.x; ey = wh.y; ez = wh.z;
      const kind = wh.box ? wh.box.kind : 'dirt';
      g.fx.impact(kind, wh.x, wh.y, wh.z, wh.nx, wh.ny, wh.nz, true);
      if (Math.hypot(wh.x - p.pos.x, wh.z - p.pos.z) < 22) g.audio.impact(kind, { x: wh.x, y: wh.y, z: wh.z });
      if (wh.box && wh.box.owner) g.props.damageOwner(wh.box.owner, T.dmg[0]);
    }
    if (delivered) {
      p.damage(rr(T.dmg[0], T.dmg[1]), c.x, c.z, 'bullet');
      ex = tx; ey = ty; ez = tz;
    } else {
      const rx = ex - m.x, ry = ey - m.y, rz = ez - m.z;
      const rl2 = rx * rx + ry * ry + rz * rz;
      if (rl2 > 1) {
        const t = clamp(((eye.x - m.x) * rx + (eye.y - m.y) * ry + (eye.z - m.z) * rz) / rl2, 0, 1);
        const cx = m.x + rx * t, cy = m.y + ry * t, cz = m.z + rz * t;
        if (Math.hypot(cx - eye.x, cy - eye.y, cz - eye.z) < 2.6 && t > 0.05 && t < 0.98) g.audio.whiz({ x: cx, y: cy, z: cz });
      }
    }
    g.fx.tracer(m.x, m.y, m.z, ex, ey, ez, 0xffb070, 0.016);
    g.fx.enemyFlash(m.x, m.y, m.z, T.weapon === 'rifle' ? 0.42 : 0.3);
    g.audio.gun(T.weapon === 'rifle' ? 'enemy' : 'enemyPistol', m);
    c.lastFiredAt = now;
    if (dist < 30 && rnd() < 0.4) g.fx.flashLight(m.x, m.y, m.z, 0xffa860, 3, 0.07, 9);
  }

  // -------------------------------------------------------------- animation
  animate(dt) {
    const M = this.model, c = this.core;
    const sp = c.speedNow;
    if (sp > 0.3) this.walkPhase += dt * (3.0 + sp * 1.55);
    const amp = clamp(sp / 3.6, 0, 1.3);
    const ph = this.walkPhase;
    const ck = c.crouch;

    M.legs[0].hip.rotation.x = Math.sin(ph) * 0.75 * amp * (1 - ck) - ck * 1.15;
    M.legs[1].hip.rotation.x = -Math.sin(ph) * 0.75 * amp * (1 - ck) - ck * 1.0;
    M.legs[0].knee.rotation.x = Math.max(0, -Math.sin(ph + 1.2)) * 0.95 * amp * (1 - ck) + ck * 1.95;
    M.legs[1].knee.rotation.x = Math.max(0, Math.sin(ph + 1.2)) * 0.95 * amp * (1 - ck) + ck * 1.8;
    M.hips.position.y = 0.93 + Math.abs(Math.sin(ph)) * 0.035 * amp * (1 - ck) - ck * 0.4 - (c.state === 'combat' && sp < 0.3 ? 0.03 : 0);
    // a hit jolts the torso back for a moment
    M.torso.rotation.x = 0.06 + amp * 0.08 + ck * 0.25 - Math.min(c.flinch, 0.18) * 1.6;
    const sinceShot = (this.game.time * 1000 - c.lastFiredAt) / 1000;
    M.gun.position.copy(M.gunRest).addScaledVector(M.gunBack, sinceShot < 0.08 ? 0.03 : 0);
    M.root.position.set(c.x, c.y, c.z);
    M.root.rotation.y = c.yaw;
  }

  updateDeath(dt) {
    const c = this.core, M = this.model;
    this.deathT += dt;
    const k = clamp(this.deathT / 0.7, 0, 1);
    const fall = k * k;
    M.root.rotation.x = this.deathDir * fall * (Math.PI / 2 - 0.08);
    M.root.rotation.z = this.deathRoll * fall;
    M.root.position.y = c.y + fall * 0.12 * c.scale;
    M.legs[0].hip.rotation.x = damp(M.legs[0].hip.rotation.x, 0.1, 6, dt);
    M.legs[1].hip.rotation.x = damp(M.legs[1].hip.rotation.x, -0.2, 6, dt);
    if (this.deathT > 8) {
      M.root.position.y -= (this.deathT - 8) * 0.12 * dt * 10;
      if (this.deathT > 11) this.remove = true;
    }
  }

  // ------------------------------------------------------------------ damage
  /**
   * amount is the damage of one projectile after range falloff. The zone and the
   * armour are applied by core/combat. Returns {killed, headshot}.
   */
  takeDamage(amount, zone, dir, source = 'player', point = null) {
    const c = this.core, g = this.game;
    if (!c.alive) return { killed: false };
    const r = applyDamage(c, amount, zone);
    const pt = point || { x: c.x, y: c.y + 1.2, z: c.z };
    g.fx.blood(pt.x, pt.y, pt.z, dir.x, dir.y, dir.z, zone === 'head' ? 1.6 : 1);
    g.audio.impact('flesh', pt);
    const pl = { x: g.player.pos.x, z: g.player.pos.z };
    const res = enemyHurt(c, { source, player: pl, rng: rnd });
    if (res.alert) alertNearby(g.enemies.cores, c, pl, res.alert, rnd);
    if (r.dead) {
      this.die(zone, source, dir);
      return { killed: true, headshot: zone === 'head' };
    }
    return { killed: false };
  }

  /**
   * The boss is down and this bot falls with him: the ordinary way of dying (the fall animation, a rider drops
   * off and his vehicle crashes on), paying the base score only (source 'boss'). Returns false if he was dead.
   */
  fallWithBoss() {
    if (!this.core.alive) return false;
    this.core.hp = 0;
    this.die('body', 'boss');
    return true;
  }

  die(zone, source, dir = null) {
    const c = this.core, g = this.game;
    c.alive = false;
    c.state = 'dead';
    c.sees = false;
    this.deathT = 0;
    // killed on the move: the rider drops off and his vehicle crashes on without him
    if (c.mounted) g.enemies.riders.riderKilled(this, dir);
    g.audio.enemyDeath({ x: c.x, y: c.y + 1, z: c.z });
    g.director.onKill(this, zone, source);
    if (source === 'boss') return;   // the wave is over in a moment: nothing worth dropping
    const r = rnd();
    if (r < 0.14) g.props.spawnPickup('ammo', c.x, c.z, 0, 40);
    else if (r < 0.22) g.props.spawnPickup('health', c.x, c.z, 0, 40);
  }
}

// ---------------------------------------------------------------------- squad
export class Enemies {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.cores = [];          // the core/ai bots, also the targets for core/combat
    this.budget = { path: 0, cover: 0 };
    this._eye = { x: 0, y: 0, z: 0 };
    // One hidden soldier of each type: its camouflage texture, geometry and shader get built with
    // the level, so the first bot of a wave does not stall a frame in the middle of a fight.
    for (const type of Object.keys(ENEMY_TYPES)) {
      const m = buildSoldier(type);
      game.gr.prepareMaterial(m.material);
      m.root.visible = false;
      game.gr.scene.add(m.root);
    }
    // wave 14: the riders' vehicles, wrecks and engine voices
    this.riders = createRiders(game, this);
    this._targets = [];
    this._targetsDirty = true;
    this.shield = 0;
  }

  /**
   * Targets for core/combat: the bots (dead ones are skipped there) and the riders' vehicles (kind
   * 'vehicle'). The list is rebuilt, never changed in place, so a loop over it survives a hit that
   * changes it. Inside shielded() it is empty: nothing there can reach a bot.
   */
  get targets() {
    if (this.shield > 0) return NONE;
    if (this._targetsDirty) {
      this._targets = this.cores.concat(this.riders.targets());
      this._targetsDirty = false;
    }
    return this._targets;
  }

  /** The set of targets changed (a bot or a vehicle came or went). */
  touchTargets() { this._targetsDirty = true; }

  /**
   * Run fn with every bot and vehicle out of reach of whatever it does (the commander's grenade: its blast
   * goes through props.explode, which hurts the player, crates and barrels, and nobody else then).
   */
  shielded(fn) {
    this.shield++;
    try { return fn(); } finally { this.shield--; }
  }

  /** Add a bot. opts: {state, lastSeen} for bots that arrive already hunting. */
  spawn(type, x, z, tier = 1, opts = {}) {
    const core = createEnemy({ x, z, type, ...opts }, tier, rnd);
    const e = new Enemy(this.game, core);
    // stand on whatever low thing is there (rubble spill, pallets), never inside it
    core.y = standingHeight(core.x, core.z, core.radius, this.game.world.colliders);
    this.list.push(e);
    this.cores.push(core);
    this.touchTargets();
    return e;
  }

  /**
   * Add a rider on his vehicle (wave 14) at s metres along `route` (core/routes). opts as for spawn, with
   * hpMult (the wave's health multiplier), which also goes to the vehicle. The core gets mounted = true,
   * ride (core/ride) and vehicle (its target for core/combat).
   */
  spawnRider(type, route, s, tier = 1, opts = {}) {
    const p = route.sample(s);
    const core = createEnemy({ ...opts, x: p.x, z: p.z, type, yaw: p.heading }, tier, rnd);
    const e = new Enemy(this.game, core);
    this.riders.mount(e, route, s, opts.hpMult);
    this.list.push(e);
    this.cores.push(core);
    this.touchTargets();
    return e;
  }

  /** Riders on their vehicles right now (at most maxRiders). */
  mountedCount() { return this.riders.mounted; }

  aliveCount() { let n = 0; for (const c of this.cores) if (c.alive) n++; return n; }

  /** Put a whole wave into the level at once (the game itself lets bots arrive one by one). */
  spawnWave(n, tier) {
    const pts = this.game.world.spawnPoints;
    let i = 0;
    for (const [type, count] of Object.entries(waveComposition(n))) {
      for (let k = 0; k < count; k++) { const p = pts[i++ % pts.length]; this.spawn(type, p.x, p.z, tier ?? waveTier(n)); }
    }
  }

  /** What the AI needs to know about the world this frame. */
  buildWorld() {
    const g = this.game, p = g.player;
    const eye = p.eyePos();
    this._eye.x = eye.x; this._eye.y = eye.y; this._eye.z = eye.z;
    return {
      player: {
        x: p.pos.x, y: p.pos.y, z: p.pos.z, eye: this._eye, alive: p.alive,
        speedFrac: p.speedFrac, sprinting: p.sprinting, crouched: p.crouchHeld, airborne: !p.pos.onGround,
      },
      colliders: g.world.colliders, nav: g.world.nav, coverIndex: g.world.coverIndex, spawnPoints: g.world.spawnPoints,
      rng: rnd, budget: this.budget,
    };
  }

  update(dt) {
    this.budget.path = 3;
    this.budget.cover = 2;
    const world = this.buildWorld();
    const now = this.game.time * 1000;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      e.update(dt, world, now);
      if (e.remove) {
        this.game.gr.scene.remove(e.model.root);
        e.model.dispose();
        this.list.splice(i, 1);
        const k = this.cores.indexOf(e.core);
        if (k >= 0) this.cores.splice(k, 1);
        this.touchTargets();
      }
    }
    this.riders.update(dt);
  }

  /** Enemies within radius hear a sound at x,z and go to investigate. */
  noise(x, z, radius) { hearNoise(this.cores, x, z, radius, rnd); }

  /**
   * Nearest living bot or vehicle on a ray. Returns {t, enemy, zone} or null; for a vehicle `enemy` is
   * its view (alive, pos, hp, T.key, P.hp: what the enemy health bar reads) and zone is 'vehicle'.
   */
  raycast(ox, oy, oz, dx, dy, dz, maxT) {
    const h = rayTargets({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }, maxT, this.targets);
    return h ? { t: h.t, enemy: h.target.view, zone: h.zone } : null;
  }

  clear() {
    for (const e of this.list) { this.game.gr.scene.remove(e.model.root); e.model.dispose(); }
    this.list.length = 0;
    this.cores.length = 0;
    this.riders.clear();
    this.touchTargets();
  }
}

/** The enemy squad. Returns {spawnWave(n, tier), update(dt), targets, aliveCount(), clear()}. */
export function createSquad(game) { return new Enemies(game); }
