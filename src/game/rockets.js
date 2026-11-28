// Rockets in the world: fired by the player's launcher, flying by the rules of core/rocket, drawn as one
// pool of copies, blowing up where they touch something (or in the air when their time is up).
//
//   const rockets = createRockets(game);   // after the level, the props and the effects exist
//   rockets.launch({ eye, dir, muzzle, scale });   // shooting calls it when a rocket leaves the tube
//   rockets.update(dt);                    // every simulated frame
//   rockets.clear();                       // new game, the shop, back to the menu
//
// game/grenades.js owns one of these (g.grenades.rockets) and updates and clears it with the grenades: both
// are things thrown or fired that must not outlive their wave. Only the player fires rockets; no bot does.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { InstancePool } from '../world/pool.js';
import { aimPoint, launchRocket, stepRocket, rocketBlast, rocketSelfDamage, scorchesWall } from '../core/rocket.js';
import { recordShots } from '../core/waves.js';
import { ROCKET } from '../core/rules.js';
import { clamp } from '../core/collision.js';

const TAIL = 0.4;   // metres from the middle of the rocket to its nozzle: where the flame and the smoke start

/**
 * The rocket in flight, along +y with its nose up: olive body, a warhead with a red band, four fins and the
 * nozzle at the tail, painted per vertex. The same rocket as the one in the launcher's tube (weapons/guns.js).
 */
function rocketGeometry() {
  const parts = [];
  const paint = (g, hex) => {
    const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g.index ? g.toNonIndexed() : g;
  };
  parts.push(paint(new THREE.CylinderGeometry(0.031, 0.031, 0.58, 12).translate(0, -0.06, 0), 0x4d5536));
  parts.push(paint(new THREE.CylinderGeometry(0.0335, 0.0335, 0.03, 12).translate(0, 0.07, 0), 0x8e1f18));
  parts.push(paint(new THREE.CylinderGeometry(0.047, 0.047, 0.1, 14).translate(0, 0.28, 0), 0x2c2e2a));
  parts.push(paint(new THREE.CylinderGeometry(0.004, 0.047, 0.17, 14).translate(0, 0.415, 0), 0x2c2e2a));
  parts.push(paint(new THREE.CylinderGeometry(0.021, 0.031, 0.07, 12).translate(0, -0.375, 0), 0x6b6f73));
  for (let i = 0; i < 4; i++) {
    parts.push(paint(new THREE.BoxGeometry(0.005, 0.13, 0.075).translate(0, -0.3, 0.06).rotateY((i * Math.PI) / 2), 0x34372a));
  }
  return mergeGeometries(parts, false);
}

const _up = new THREE.Vector3(0, 1, 0), _dir = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

export class Rockets {
  constructor(game) {
    this.game = game;
    this.list = [];
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 });
    game.gr.prepareMaterial(material);
    // a thin cylinder stands in for it in the shadow maps; it stays out of the occlusion pass (it is small and quick)
    const proxy = new THREE.CylinderGeometry(0.04, 0.04, 0.9, 8);
    this.pool = new InstancePool({ geometry: rocketGeometry(), material, proxy, gr: game.gr, capacity: 4, occlude: false });
    this.pool.group.name = 'rockets';
    game.gr.scene.add(this.pool.group);
  }

  /** Where a rocket stands and which way it points: its nose along the flight. */
  matrix(n) {
    _dir.set(n.vx, n.vy, n.vz).normalize();
    return _m.compose(_p.set(n.x, n.y, n.z), _q.setFromUnitVectors(_up, _dir), _s);
  }

  /**
   * Fire a rocket from `muzzle` (world) for a shooter whose eye is at `eye`, looking along the unit vector `dir`:
   * it flies to the point the crosshair is on. scale: the launcher's upgrade (core/rocket rocketBlast).
   * Returns the rocket.
   */
  launch({ eye, dir, muzzle, scale = 1 }) {
    const g = this.game, colliders = g.world.colliders;
    const aim = aimPoint({ eye, dir, colliders, targets: g.enemies.targets });
    const n = launchRocket({ eye, muzzle, aim, now: g.time * 1000, colliders });
    n.scale = scale;
    n.light = null;
    n.handle = this.pool.add(this.matrix(n));
    this.list.push(n);
    return n;
  }

  update(dt) {
    const g = this.game, now = g.time * 1000, cam = g.gr.camera.position;
    let hissAt = null, hissD = Infinity;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const n = this.list[i], px = n.x, py = n.y, pz = n.z;
      const hit = stepRocket(n, dt, { colliders: g.world.colliders, targets: g.enemies.targets, now });
      // the flame and the smoke come out of the nozzle, behind the middle of the rocket
      const k = TAIL / Math.hypot(n.vx, n.vy, n.vz);
      g.fx.rocketTrail(px - n.vx * k, py - n.vy * k, pz - n.vz * k, n.x - n.vx * k, n.y - n.vy * k, n.z - n.vz * k);
      if (hit) {
        this.list.splice(i, 1);
        this.pool.remove(n.handle);
        g.fx.releaseLight(n.light);
        this.blast(n, hit);
        continue;
      }
      this.pool.set(n.handle, this.matrix(n));
      n.light = g.fx.followLight(n.light, n.x - n.vx * k * 1.2, n.y - n.vy * k * 1.2, n.z - n.vz * k * 1.2);
      const d = Math.hypot(n.x - cam.x, n.y - cam.y, n.z - cam.z);
      if (d < hissD) { hissD = d; hissAt = n; }
    }
    // one hissing voice, on the nearest rocket; nothing sounds in a menu or after the player has died
    g.audio.rocketHiss(hissAt && g.state === 'playing' ? { x: hissAt.x, y: hissAt.y, z: hissAt.z } : null);
  }

  /**
   * The blast of a rocket that went off at `hit` (core/rocket stepRocket): the sight and the sound, the barrels and
   * crates it sets off, the bots and vehicles it hurts (the one it hit most), the player's own share, the shake of
   * the camera. Once the player is dead a rocket still goes off, but hurts nobody: kills after death would be
   * credited to a player who is no longer in the fight (as with a grenade).
   */
  blast(n, hit) {
    const g = this.game, pl = g.player, center = { x: hit.cx, y: hit.cy, z: hit.cz }, colliders = g.world.colliders;
    g.fx.rocketBlast(center.x, center.y, center.z, hit.nx, hit.ny, hit.nz, undefined, scorchesWall(hit));
    g.audio.rocketExplosion(center.x, center.y, center.z);
    const pd = Math.hypot(pl.pos.x - center.x, pl.pos.y + 1 - center.y, pl.pos.z - center.z), S = ROCKET.shake;
    pl.shake(clamp(S.near - pd / S.fade, S.min, S.near));
    g.enemies.noise(center.x, center.z, ROCKET.noise);
    if (!pl.alive) return;

    // barrels and crates in reach go up one after another; the call hurts nobody by itself (no damage), the
    // barrels' own blasts do, as always
    g.props.explode(center.x, center.y, center.z, ROCKET.radius, 0, 'rocket');

    let any = false, kill = false;
    for (const d of rocketBlast({ center, targets: g.enemies.targets, colliders, direct: hit.target || null, scale: n.scale })) {
      const t = d.target, res = t.view.takeDamage(d.damage, 'body', { x: t.x - center.x, y: 0.4, z: t.z - center.z }, 'rocket');
      any = true;
      if (res.killed) kill = true;
    }
    if (any) {
      recordShots(g.director.core, 0, 1);
      g.hud.hitmarker(kill, false);
      g.audio.hitmarker(kill, false);
    }
    const mine = rocketSelfDamage({ center, player: { x: pl.pos.x, y: pl.pos.y, z: pl.pos.z, alive: pl.alive }, colliders, scale: n.scale, maxHealth: g.director.core.player.maxHealth });
    if (mine > 1) pl.damage(mine, center.x, center.z, 'rocket');
  }

  /** Rockets in flight, for tests and the HUD. */
  get active() { return this.list.length; }

  clear() {
    for (const n of this.list) this.game.fx.releaseLight(n.light);
    this.list.length = 0;
    this.pool.clear();
    this.game.audio.rocketHiss(null);
  }
}

/** Rockets in the world. Returns {launch({eye, dir, muzzle, scale}), update(dt), clear()}. */
export function createRockets(game) { return new Rockets(game); }
