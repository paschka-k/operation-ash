// The map: a ruined city block, about 90 x 90 m. Builds static geometry (merged
// per material for few draw calls), AABB colliders, a navigation grid, spawn
// points and decorative skyline. Dynamic props (crates, barrels, pickups) live
// in props.js and are placed from here.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeBox, makeRng, clamp, raycast } from '../core/collision.js';
import { addBigProps, addDetails, addInteriors } from './details.js';
import { generateCoverPoints, indexCover } from '../core/cover.js';
import { createProps as createPropsFor } from './props.js';
import { NavGrid } from '../core/nav.js';
import { pbrMaterial } from '../render/materials.js';
import { getScanParts } from '../render/models.js';
import { lightOnly, writeNothing } from './pool.js';
import { MAP_HALF, QUALITY } from '../config.js';
import { routesFor, onRoute, ROUTE_KEEP_CLEAR } from '../core/routes.js';
import { generateLayout, pieceSeed } from '../core/mapgen.js';
import { buildGenerated, placeLayout, MAP_SEEDS } from './mapbuild.js';
import { buildVehicle } from './fleet.js';
import { FleetLod } from './fleet/lod.js';
import { vehicleOf, pickVehicle, placeOf, colliderOf, cabinBoxOf, footprintOf, noseAlongX, quarterOf } from '../core/fleet.js';

const STOREY = 3.4;

/** The paint a car of the block wears when its spot names none: by the material it used to be drawn in. */
const PAINT_BY_MAT = { metalGray: 'silver', metalRed: 'red', metalYellow: 'white', metalGreen: 'green' };

/**
 * The block's parking places of wave 15 (G07-G14), one model each, so that every model of the set stands on
 * the block. Placed after every call of world.rng, clear of the riders' loops (ROUTE_KEEP_CLEAR + 0.5 m), of
 * the spawn and supply points, the player's start and the crates and barrels of World._places.
 * yaw: 0 nose to +x, PI nose to -x, PI/2 nose to -z, -PI/2 nose to +z.
 */
export const PARKING = [
  { id: 'semi', x: 31.5, z: 15.5, yaw: Math.PI, paint: 'white' },          // the tractor by the container yard
  { id: 'cyberroadster', x: 14.8, z: 9.6, yaw: 0 },
  { id: 'modelS', x: -27.5, z: 7.7, yaw: Math.PI, paint: 'black' },
  { id: 'modelX', x: -38.6, z: 8.0, yaw: 0, paint: 'silver' },
  { id: 'badger', x: -8.6, z: 16.8, yaw: -Math.PI / 2, paint: 'matte' },
  { id: 'cybertruck', x: 7.6, z: -28.2, yaw: Math.PI / 2, paint: 'steel' },
];

/**
 * The colliders of a parked model in its own frame (x along it): [x0, x1, y0, y1, half width]. A car is
 * waist-high cover like the block's cars always were, the box colliderOf gives (the body and the tyres that
 * stand out of it, so a bumper is hit and walked against); the van, the pickup and the tractor get their cab
 * too. The low boxes of the three of them keep 4 cm of the body outside (wave 17: at most 5 cm may stand out).
 */
function parkedBoxes(v) {
  const f = footprintOf(v.id), L = f.length / 2, hw = f.width / 2, e = 0.04;
  switch (v.id) {
    case 'semi': return [[0.55, L - e, 0, 3.6, hw - e], [-L + e, 0.55, 0, 1.3, hw - e]];
    case 'badger': return [[-L + e, L - e, 0, 1.0, hw - 0.03], [-L + 0.15, L - 0.9, 1.0, 2.0, hw - 0.08]];
    case 'cybertruck': return [[-L + e, L - e, 0, 1.15, hw - 0.03], [-0.9, 1.3, 1.15, 1.7, hw - 0.2]];
    default: return [[-L, L, 0, colliderOf(v.id).h, hw]];
  }
}

/** The yaw a street car of the block is drawn at: its nose to +x along x, to -z across, the other way round when flipped (World.car). */
const streetYaw = (alongX, flip) => (alongX ? 0 : Math.PI / 2) + (flip ? Math.PI : 0);

/** The seed of a street spot of the block, from where it is (never world.rng: its calls are the block's looks): a layout piece's seed, number 0. */
const spotSeed = (cx, cz) => pieceSeed({ x: cx, z: cz }, 0);

function bakeBoxGeometry(w, h, d, cx, cy, cz, rx, ry, rz, texW, texH) {
  const g = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(cx, cy, cz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = z / texW; v = y / texH; }
    else if (ay >= az) { u = x / texW; v = z / texH; }
    else { u = x / texW; v = y / texH; }
    uv.setXY(i, u, v);
  }
  g.deleteAttribute('uv1');
  return g;
}

function bakeCylinderGeometry(rt, rb, h, seg, cx, cy, cz, rx, rz, texW, texH) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(cx, cy, cz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)),
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + pos.getZ(i)) / texW, pos.getY(i) / texH);
  return g;
}

// One sandbag: a filled cloth pillow, gathered and tied at both ends. Rings of a rounded box
// section along the bag, shrinking to a point at the ends. u runs along the bag, v around it from
// underneath, as the sandbag texture expects (materials.js). Local space: length along x, centred.
const BAG_U = [0, 0.05, 0.17, 0.5, 0.83, 0.95, 1];
const BAG_V = 8;
function bagGeometry(L, W, H, tint) {
  const nU = BAG_U.length, ring = BAG_V + 1;
  const pos = new Float32Array(nU * ring * 3), uv = new Float32Array(nU * ring * 2), col = new Float32Array(nU * ring * 3);
  const sq = (c, p) => Math.sign(c) * Math.pow(Math.abs(c), p);
  for (let i = 0; i < nU; i++) {
    const u = BAG_U[i];
    const e = Math.abs(2 * u - 1);
    const s = Math.pow(Math.max(0, 1 - Math.pow(e, 6)), 0.32);    // full along the middle, gathered at the ends
    const shade = 0.72 + 0.28 * s;                                  // the creases at the ties are darker
    for (let j = 0; j < ring; j++) {
      const phi = -Math.PI / 2 + (2 * Math.PI * j) / BAG_V;        // from underneath, round by the front
      const k = (i * ring + j) * 3;
      // a squashed, rounded section: flatter top and bottom where the bags press on each other
      pos[k] = (u - 0.5) * L;
      pos[k + 1] = sq(Math.sin(phi), 0.55) * (H / 2) * s;
      pos[k + 2] = sq(Math.cos(phi), 0.7) * (W / 2) * (0.35 + 0.65 * s);
      uv[(i * ring + j) * 2] = u;
      uv[(i * ring + j) * 2 + 1] = j / BAG_V;
      col[k] = tint[0] * shade; col[k + 1] = tint[1] * shade; col[k + 2] = tint[2] * shade;
    }
  }
  const idx = [];
  for (let i = 0; i < nU - 1; i++) {
    for (let j = 0; j < BAG_V; j++) {
      const a = i * ring + j, b = a + 1, c = a + ring, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Cloth shades a bag can have: fresh jute, faded, greenish army stock, grey with dust. */
const BAG_TINTS = [[1, 1, 1], [1.06, 1.02, 0.92], [0.9, 0.95, 0.84], [0.84, 0.83, 0.82], [0.96, 0.9, 0.82]];

/**
 * The triangles of many geometries as one mesh without materials: positions, and normals when
 * asked. The shadow pass and the ambient occlusion pass do not look at materials, so for them
 * the whole static level can be one draw call instead of one per material and map chunk.
 */
function mergedShape(geos, withNormals, side = THREE.FrontSide) {
  let count = 0;
  for (const g of geos) count += g.index ? g.index.count : g.attributes.position.count;
  const pos = new Float32Array(count * 3), nor = withNormals ? new Float32Array(count * 3) : null;
  let o = 0;
  for (const g of geos) {
    const p = g.attributes.position, nn = g.attributes.normal, idx = g.index;
    const n = idx ? idx.count : p.count;
    for (let i = 0; i < n; i++, o += 3) {
      const k = idx ? idx.getX(i) : i;
      pos[o] = p.getX(k); pos[o + 1] = p.getY(k); pos[o + 2] = p.getZ(k);
      if (nor) { nor[o] = nn.getX(k); nor[o + 1] = nn.getY(k); nor[o + 2] = nn.getZ(k); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (nor) geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  // Both passes that use these meshes bring their own material. This one writes nothing, so a
  // shape that ever did reach the colour pass would cost a draw call and show nothing.
  const mesh = new THREE.Mesh(geo, writeNothing(side));
  mesh.matrixAutoUpdate = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * One mesh that only exists in the shadow maps. The low sun makes every cascade's light box
 * sweep the whole block, so each cascade used to redraw every chunk of every material: about
 * 1100 draw calls for 47 thousand triangles.
 * A directional light looks through an orthographic frustum, the player's camera through a
 * perspective one. This mesh answers the frustum test only for the first kind, so the colour
 * and ambient occlusion passes never see it.
 */
function shadowCaster(geos, side) {
  const mesh = mergedShape(geos, false, side);
  mesh.name = 'shadowCaster';
  mesh.castShadow = true;
  mesh.intersectsFrustum = lightOnly;
  return mesh;
}

export class World {
  /**
   * opts (wave 15): {mapId, seed}. Without them this is the block of map 1, built by build() with its
   * own seed; a generated map gets its id and a seed of its own and is built by buildGenerated().
   */
  constructor(game, opts = {}) {
    this.game = game;
    this.gr = game.gr;
    this.scene = game.gr.scene;
    this.tex = game.textures;
    this.mapId = opts.mapId || 'block';
    this.half = MAP_HALF;
    this.routes = routesFor(this.mapId);   // the rider loops of this map (core/routes)
    this.layout = null;                    // the generated layout; null on the block
    this.sharedMats = new Set();           // materials of the model pack baked in by scan(): not ours to dispose
    this.rng = makeRng(opts.seed ?? 20261010);
    this.colliders = [];
    // 0.5 m cells so door openings (2 to 2.6 m wide) stay passable for bots after the agent margin
    this.nav = new NavGrid(MAP_HALF, 0.5, 0.4);
    this.spawnPoints = [];
    this.pickupPoints = [];
    this.fireSpots = [];
    this.batches = new Map();
    this.casterProxies = [];   // plain shapes that cast the shadow of detailed geometry (see _flush)
    this.aoProxies = [];       // plain shapes (with normals) the occlusion pass sees in place of detailed geometry
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.playerStart = { x: 0, z: 36, yaw: 0 };
    this._materials();
  }

  // ------------------------------------------------------------ materials
  _materials() {
    const T = this.tex;
    const P = (set, o) => pbrMaterial(set, o);
    const overlay = (m) => {
      m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
      return m;
    };
    this.m = {
      concrete: P(T.concrete),
      concreteDark: P(T.concrete, { color: 0x8b8782 }),
      concreteWarm: P(T.concrete, { color: 0xd8c9b4 }),
      plaster: P(T.plaster, { patches: true }),
      plasterWarm: P(T.plaster, { color: 0xe9d3a8, patches: true }),
      plasterGreen: P(T.plaster, { color: 0xa9bfa0, patches: true }),
      plasterBlue: P(T.plaster, { color: 0x9db0c4, patches: true }),
      brick: P(T.brick),
      brickDark: P(T.brick, { color: 0xa88f82 }),
      asphalt: overlay(P(T.asphalt)),
      sidewalk: overlay(P(T.concrete, { color: 0xbab4aa })),
      floor: overlay(P(T.concrete, { color: 0x9c978f })),
      dirt: P(T.dirt),
      wood: P(T.wood),
      woodDark: P(T.wood, { color: 0x7a6858 }),
      sandbag: P(T.sandbag),
      // the bags of a sandbag wall: one cloth texture over each bag, shaded per bag by vertex colour
      sandbagBag: (() => { const b = P(T.sandbag); b.vertexColors = true; b.userData.casterProxy = true; return b; })(),
      metalGray: P(T.metal, { color: 0x6c7075 }),
      metalGreen: P(T.metal, { color: 0x4a5c45 }),
      metalRed: P(T.metal, { color: 0x9a2a1e }),
      metalChar: P(T.metal, { color: 0x58514a }),
      metalYellow: P(T.metal, { color: 0xb59a2a }),
      containerRed: P(T.container, { color: 0x8c3328 }),
      containerBlue: P(T.container, { color: 0x2f4d73 }),
      containerGreen: P(T.container, { color: 0x4a6a4a }),
      containerRust: P(T.container, { color: 0x9a6a46 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 }),
      window: new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.15, metalness: 0.2 }),
      // worn road paint: at full white the markings glowed, even in shade
      paintWhite: overlay(new THREE.MeshStandardMaterial({ color: 0x77756d, roughness: 0.9 })),
      paintYellow: overlay(new THREE.MeshStandardMaterial({ color: 0x8a701c, roughness: 0.9 })),
      rebar: new THREE.MeshStandardMaterial({ color: 0x4a2f22, roughness: 0.7, metalness: 0.6 }),
      // soot: its density comes from the alpha of the vertex colours (see crater())
      scorch: overlay(new THREE.MeshStandardMaterial({ color: 0x1a1613, roughness: 1, transparent: true, vertexColors: true, depthWrite: false })),
    };
    this.kindOf = new Map([
      [this.m.concrete, 'concrete'], [this.m.concreteDark, 'concrete'], [this.m.concreteWarm, 'concrete'],
      [this.m.plaster, 'plaster'], [this.m.plasterWarm, 'plaster'], [this.m.plasterGreen, 'plaster'], [this.m.plasterBlue, 'plaster'],
      [this.m.brick, 'brick'], [this.m.brickDark, 'brick'], [this.m.wood, 'wood'], [this.m.woodDark, 'wood'],
      [this.m.sandbag, 'sand'], [this.m.sandbagBag, 'sand'], [this.m.metalGray, 'metal'], [this.m.metalGreen, 'metal'], [this.m.metalRed, 'metal'],
      [this.m.metalChar, 'metal'], [this.m.metalYellow, 'metal'], [this.m.containerRed, 'metal'], [this.m.containerBlue, 'metal'],
      [this.m.containerGreen, 'metal'], [this.m.containerRust, 'metal'], [this.m.rubber, 'concrete'],
    ]);
  }

  // ------------------------------------------------------------- batching
  /**
   * Queue a geometry for the batch of a material. `like` (wave 18, the fleet): another geometry whose box says which chunk this one goes in, in
   * place of its own, so that the near body, the glass and the far body of a vehicle are always in the same chunk (World.updateFleetLod).
   */
  _addGeo(mat, geo, like = null) {
    let list = this.batches.get(mat);
    if (!list) { list = []; this.batches.set(mat, list); }
    if (like) geo.userData.like = like;
    list.push(geo);
  }

  /**
   * Merge the queued geometry into a few big meshes. One mesh per material AND per map
   * chunk: a single mesh per material spans the whole map and can never be culled, so the
   * main pass, the ambient occlusion pass and every shadow cascade would all draw the
   * entire level. With chunks each pass only draws what its frustum touches.
   */
  _flush() {
    const CHUNK = 30;
    this.chunks = 0;
    const casters = new Map();   // material side -> geometries that cast a plain shadow
    const solids = [];           // everything opaque, for the ambient occlusion pass
    const chunks = new THREE.Group();
    const fleetLod = new FleetLod();     // the meshes of the vehicles, by chunk: the near body and glass, the far body (fleet/lod.js)
    for (const [mat, list] of this.batches) {
      if (!list.length) continue;
      const buckets = new Map();
      for (const g of list) {
        g.computeBoundingBox();
        const like = g.userData.like;
        if (like && !like.boundingBox) like.computeBoundingBox();
        const b = (like || g).boundingBox;
        const key = Math.floor((b.min.x + b.max.x) / 2 / CHUNK) * 1000 + Math.floor((b.min.z + b.max.z) / 2 / CHUNK);
        let arr = buckets.get(key);
        if (!arr) buckets.set(key, (arr = []));
        arr.push(g);
      }
      for (const [cell, arr] of buckets) {
        const geo = mergeGeometries(arr, false);
        arr.forEach((g) => g.dispose());
        const mesh = new THREE.Mesh(geo, mat);
        const overlay = mat.polygonOffset;
        // A cut-out material (the wire fence) needs its own texture in the shadow pass and keeps
        // casting by itself. Everything else casts through the shared shadow mesh built below.
        const cutout = mat.alphaTest > 0 || !!mat.alphaMap;
        mesh.castShadow = !overlay && cutout;
        // a sandbag wall casts the shadow of a plain block (casterProxies) instead of every bag
        if (!overlay && !cutout && !mat.userData.casterProxy) {
          let sameSide = casters.get(mat.side);
          if (!sameSide) casters.set(mat.side, (sameSide = []));
          sameSide.push(geo);
        }
        // a parked vehicle (world/fleet.js) shows the occlusion pass its low hull (aoProxies) instead
        if (!mat.transparent && !cutout && !mat.userData.aoProxy) solids.push(geo);
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = true;
        if (mat === this.m.fleetBody || mat === this.m.fleetGlass) fleetLod.add(cell, mesh, 'near');
        else if (mat === this.m.fleetBodyFar) fleetLod.add(cell, mesh, 'far');
        chunks.add(mesh);
        this.chunks++;
      }
    }
    this.batches.clear();
    if (this.casterProxies.length) {
      let sameSide = casters.get(THREE.FrontSide);
      if (!sameSide) casters.set(THREE.FrontSide, (sameSide = []));
      sameSide.push(...this.casterProxies);
      this.casterProxies = [];
    }
    if (this.aoProxies.length) { solids.push(...this.aoProxies); this.aoProxies = []; }
    this.root.add(chunks);
    fleetLod.seal();
    this.fleetLod = fleetLod;
    this.chunkGroup = chunks;    // dispose() forgets its swap in the occlusion pass
    for (const [side, geos] of casters) this.root.add(shadowCaster(geos, side));
    // The ambient occlusion pass draws depth and normals with one material for everything:
    // it gets the opaque level as a single mesh in place of all the chunks.
    const shape = mergedShape(solids, true);
    shape.name = 'occlusionShape';
    shape.frustumCulled = false;
    this.root.add(shape);
    this.gr.swapForAO(chunks, shape);
  }

  /**
   * Add a box. Visual always, collider unless opts.collide === false.
   * Position is the box centre.
   */
  box(cx, cy, cz, w, h, d, mat, opts = {}) {
    if (this.items && !opts.structural && h > 0.04 && Math.max(w, h, d) <= 2.4) this.items.push(cx, cy, cz);
    const tw = mat.userData.texWorld || [1, 1];
    const g = bakeBoxGeometry(w, h, d, cx, cy, cz, opts.rx || 0, opts.ry || 0, opts.rz || 0, tw[0], tw[1]);
    this._addGeo(mat, g);
    if (opts.collide === false) return null;
    const c = makeBox(cx, cy, cz, w, h, d, { kind: opts.kind || this.kindOf.get(mat) || 'concrete' });
    if (opts.blocksBullets === false) c.blocksBullets = false;
    if (opts.navIgnore) c.navIgnore = true;
    this.addCollider(c);
    return c;
  }

  cylinder(cx, cy, cz, r, h, mat, seg = 14) {
    if (this.items) this.items.push(cx, cy, cz);
    const tw = mat.userData.texWorld || [1, 1];
    this._addGeo(mat, bakeCylinderGeometry(r, r, h, seg, cx, cy, cz, 0, 0, tw[0], tw[1]));
  }

  addCollider(c) {
    this.colliders.push(c);
    this.nav.addBox(c);
  }

  removeCollider(c) {
    const i = this.colliders.indexOf(c);
    if (i >= 0) this.colliders.splice(i, 1);
    this.nav.removeBox(c);
  }

  // ------------------------------------------------------------- walls
  /**
   * Wall along an axis. axis 'x' runs along x at z=fixed, 'z' runs along z at x=fixed.
   * openings: [{from,to,bottom,top}] in world units along the axis.
   * Returns the pieces as they stand: [{s, e, top, open}] (open: a hole from the ground up).
   */
  wall(axis, fixed, a0, a1, thick, H, openings, mat, opts = {}) {
    const breakage = opts.breakage || 0;
    const rng = this.rng;
    const pts = new Set([a0, a1]);
    for (const o of openings) { pts.add(clamp(o.from, a0, a1)); pts.add(clamp(o.to, a0, a1)); }
    const sorted = [...pts].sort((p, q) => p - q);
    const spans = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      const s = sorted[i], e = sorted[i + 1];
      if (e - s < 0.04) continue;
      const n = Math.max(1, Math.ceil((e - s) / 2.6));
      for (let k = 0; k < n; k++) spans.push([s + ((e - s) * k) / n, s + ((e - s) * (k + 1)) / n]);
    }
    const add = (s, e, y0, y1) => {
      if (y1 - y0 < 0.03) return;
      const mid = (s + e) / 2, len = e - s, cy = (y0 + y1) / 2, hh = y1 - y0;
      if (axis === 'x') this.box(mid, cy, fixed, len, hh, thick, mat, { structural: true });
      else this.box(fixed, cy, mid, thick, hh, len, mat, { structural: true });
    };
    const pieces = [];
    for (const [s, e] of spans) {
      const mid = (s + e) / 2;
      const cover = openings.filter((o) => o.from <= mid && o.to >= mid).sort((p, q) => p.bottom - q.bottom);
      let topH = H;
      if (breakage > 0) {
        topH = H * (1 - breakage * rng() * 0.75);
        if (rng() < 0.16 * breakage) topH = Math.max(0.9, H * (0.18 + rng() * 0.2));
      }
      let cursor = 0;
      for (const o of cover) {
        if (o.bottom > cursor + 0.02) add(s, e, cursor, Math.min(o.bottom, topH));
        cursor = Math.max(cursor, o.top);
        if (cursor >= topH) break;
      }
      if (topH > cursor + 0.02) add(s, e, cursor, topH);
      pieces.push({ s, e, top: topH, open: cover.some((o) => o.bottom <= 0.02 && o.top >= topH) });
    }
    return pieces;
  }

  // ----------------------------------------------------------- buildings
  /**
   * A shot-up building. doors: [{side:'n'|'s'|'e'|'w', at, width}] where `at` is the
   * world coordinate along that wall. breaches: [{side, from, to}] full height holes.
   */
  building(o) {
    const rng = this.rng;
    const { cx, cz, w, d } = o;
    const storeys = o.storeys || 2;
    const H = storeys * STOREY;
    const t = o.thick || 0.45;
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    const mat = o.mat || this.m.brick;
    const breakage = o.breakage ?? 0.5;

    const sideOpenings = (side, a, b) => {
      const list = [];
      const doors = (o.doors || []).filter((q) => q.side === side);
      const breaches = (o.breaches || []).filter((q) => q.side === side);
      for (const dr of doors) list.push({ from: dr.at - dr.width / 2, to: dr.at + dr.width / 2, bottom: 0, top: dr.height || 2.5 });
      for (const br of breaches) list.push({ from: br.from, to: br.to, bottom: 0, top: H + 1 });
      const spacing = o.windowEvery || 3.7;
      const wlen = b - a;
      const count = Math.max(1, Math.floor((wlen - 2.4) / spacing));
      const pad = (wlen - (count - 1) * spacing) / 2;
      for (let i = 0; i < count; i++) {
        const c = a + pad + i * spacing;
        for (let s = 0; s < storeys; s++) {
          const bottom = s * STOREY + 0.95, top = s * STOREY + 2.45;
          const wf = c - 0.7, wt = c + 0.7;
          const clash = list.some((q) => q.from < wt + 0.3 && q.to > wf - 0.3 && q.bottom < top && q.top > bottom);
          if (clash) continue;
          if (rng() < (o.windowSkip ?? 0.12)) continue;
          list.push({ from: wf, to: wt, bottom, top });
          this.windows.push({ side, c, bottom, top, storey: s, x0, x1, z0, z1, storeys });
        }
      }
      return list;
    };

    // West and east walls span the full depth, north and south fit between them.
    const firstWindow = this.windows.length;
    const wSpans = this.wall('z', x0 + t / 2, z0, z1, t, H, sideOpenings('w', z0, z1), mat, { breakage });
    const eSpans = this.wall('z', x1 - t / 2, z0, z1, t, H, sideOpenings('e', z0, z1), mat, { breakage });
    const nSpans = this.wall('x', z0 + t / 2, x0 + t, x1 - t, t, H, sideOpenings('n', x0 + t, x1 - t), mat, { breakage });
    const sSpans = this.wall('x', z1 - t / 2, x0 + t, x1 - t, t, H, sideOpenings('s', x0 + t, x1 - t), mat, { breakage });
    // wave 15 (R02.7): sills, lintels, frames, floor belts, cornices; no colliders, no random numbers
    this._facade({
      w: { axis: 'z', face: x0, out: -1, a0: z0, a1: z1, spans: wSpans },
      e: { axis: 'z', face: x1, out: 1, a0: z0, a1: z1, spans: eSpans },
      n: { axis: 'x', face: z0, out: -1, a0: x0 + t, a1: x1 - t, spans: nSpans },
      s: { axis: 'x', face: z1, out: 1, a0: x0 + t, a1: x1 - t, spans: sSpans },
    }, this.windows.slice(firstWindow), H, storeys, t, mat);

    // Ground floor slab (visual only) and broken upper floors.
    this.box(cx, 0.015, cz, w - 2 * t, 0.03, d - 2 * t, this.m.floor, { collide: false });
    for (let s = 1; s <= storeys; s++) {
      const y = s * STOREY;
      const present = s === storeys ? (o.roof === 'none' ? 0 : 0.35) : 0.7;
      for (let ix = x0 + t; ix < x1 - t - 0.1; ix += 2) {
        for (let iz = z0 + t; iz < z1 - t - 0.1; iz += 2) {
          if (rng() > present) continue;
          const sx = Math.min(2, x1 - t - ix), sz = Math.min(2, z1 - t - iz);
          this.box(ix + sx / 2, y - 0.15, iz + sz / 2, sx, 0.3, sz, this.m.concrete, { structural: true });
        }
      }
    }

    // Interior partitions with doorways. A partition never lands on an exterior door or
    // breach (it would seal the building), and its own doorway is wide enough for bots.
    const ext = [
      ...(o.doors || []).map((dr) => ({ side: dr.side, from: dr.at - dr.width / 2, to: dr.at + dr.width / 2 })),
      ...(o.breaches || []),
    ];
    const clearOfOpenings = (pos, sides) => !ext.some((q) => sides.includes(q.side) && pos > q.from - 1.4 && pos < q.to + 1.4);
    const parts = o.partitions ?? (w > 14 ? 2 : 1);
    const placed = [];
    for (let i = 0; i < parts; i++) {
      const alongX = w > d ? false : true; // partitions cut the longer side
      for (let attempt = 0; attempt < 10; attempt++) {
        if (!alongX) {
          const xx = clamp(x0 + t + (w - 2 * t) * (0.3 + 0.4 * rng()) + (i ? 4 : 0) * (rng() - 0.5), x0 + 3, x1 - 3);
          const dc = z0 + t + (d - 2 * t) * (0.25 + 0.5 * rng());
          if (!clearOfOpenings(xx, ['n', 's']) || placed.some((q) => Math.abs(q - xx) < 3)) continue;
          this.wall('z', xx, z0 + t, z1 - t, 0.25, STOREY, [{ from: dc - 1.0, to: dc + 1.0, bottom: 0, top: 2.4 }], this.m.plaster, { breakage: 0.35 });
          placed.push(xx);
        } else {
          const zz = clamp(z0 + t + (d - 2 * t) * (0.3 + 0.4 * rng()) + (i ? 3 : 0) * (rng() - 0.5), z0 + 3, z1 - 3);
          const dc = x0 + t + (w - 2 * t) * (0.25 + 0.5 * rng());
          if (!clearOfOpenings(zz, ['w', 'e']) || placed.some((q) => Math.abs(q - zz) < 3)) continue;
          this.wall('x', zz, x0 + t, x1 - t, 0.25, STOREY, [{ from: dc - 1.0, to: dc + 1.0, bottom: 0, top: 2.4 }], this.m.plaster, { breakage: 0.35 });
          placed.push(zz);
        }
        break;
      }
    }

    // Rubble where the walls broke. It is a low spill (two 0.18 m steps), not a mound: anything
    // taller than a bot can step over would turn the breach back into a wall for the nav grid.
    const SPILL = 0.36;
    for (const br of o.breaches || []) {
      const mid = (br.from + br.to) / 2;
      if (br.side === 'n') this.rubble(mid, z0 - 0.4, (br.to - br.from) * 0.5, SPILL);
      if (br.side === 's') this.rubble(mid, z1 + 0.4, (br.to - br.from) * 0.5, SPILL);
      if (br.side === 'w') this.rubble(x0 - 0.4, mid, (br.to - br.from) * 0.5, SPILL);
      if (br.side === 'e') this.rubble(x1 + 0.4, mid, (br.to - br.from) * 0.5, SPILL);
    }

    for (const dr of o.doors || []) this.doorList.push({ side: dr.side, at: dr.at, width: dr.width, x0, x1, z0, z1, storeys });
    if (this.openings) {
      for (const dr of o.doors || []) this.openings.push({ side: dr.side, from: dr.at - dr.width / 2, to: dr.at + dr.width / 2, x0, x1, z0, z1 });
      for (const br of o.breaches || []) this.openings.push({ side: br.side, from: br.from, to: br.to, x0, x1, z0, z1 });
    }
    this.footprints.push({ x0, x1, z0, z1 });
    return { x0, x1, z0, z1 };
  }

  /**
   * Depth for the facades of a building (R02.7): at every window a sill, a lintel, surrounds and
   * an empty frame set back in the opening; a belt at every floor; a cornice and a coping on top
   * of each piece of wall that still stands near its full height. Drawn only: no colliders, and
   * no random numbers (the level's sequence stays as it was). The wall pieces as they broke
   * (sides[k].spans, from wall()) decide where trim can go, so none of it hangs in the air.
   * sides: {n, s, w, e: {axis, face, out, a0, a1, spans}}; wins: the building's windows.
   */
  _facade(sides, wins, H, storeys, t, wallMat) {
    const m = this.m;
    const trimMat = wallMat === m.concrete ? m.concreteWarm : m.concrete;
    const vis = { collide: false, structural: true };
    // a box along a side: centred at `a` along the wall, at height y; across the wall from `inn`
    // metres inside the outer face to `out` metres outside it (negative: set back into the opening)
    const trim = (S, a, y, along, h, outD, innD, mat) => {
      const across = outD + innD;
      if (across <= 0.001 || along <= 0.001 || h <= 0.001) return;
      const c = S.face + S.out * (outD - innD) / 2;
      if (S.axis === 'x') this.box(a, y, c, along, h, across, mat, vis);
      else this.box(c, y, a, across, h, along, mat, vis);
    };
    // how high the wall stands everywhere between a0 and a1 (0 where it is open)
    const topAt = (S, a0, a1) => {
      let top = Infinity;
      for (const p of S.spans) if (p.e > a0 && p.s < a1) top = Math.min(top, p.open ? 0 : p.top);
      return top === Infinity ? 0 : top;
    };
    // at a corner the trim of the north and south walls runs on over the end of the side wall,
    // and that of the side walls over the outer face of the other: only where that wall stands
    const corner = (key, end) => {
      const S = sides[key];
      const other = S.axis === 'x' ? (end === 0 ? sides.w : sides.e) : (end === 0 ? sides.n : sides.s);
      const at = S.axis === 'x' ? S.face : (S.out < 0 ? other.a0 : other.a1);
      return { other, at, ext: S.axis === 'x' ? t + 0.08 : 0.08 };
    };
    const band = (key, p, y, h, outD, innD, need) => {
      const S = sides[key];
      let a0 = p.s, a1 = p.e;
      for (const end of [0, 1]) {
        if (Math.abs((end === 0 ? a0 : a1) - (end === 0 ? S.a0 : S.a1)) > 0.01) continue;
        const k = corner(key, end);
        if (topAt(k.other, k.at - 0.3, k.at + 0.3) < need) continue;
        if (end === 0) a0 -= k.ext; else a1 += k.ext;
      }
      trim(S, (a0 + a1) / 2, y, a1 - a0, h, outD, innD, trimMat);
    };

    for (const r of wins) {
      const S = sides[r.side];
      const wf = r.c - 0.7, wt = r.c + 0.7, hgt = r.top - r.bottom, midY = (r.top + r.bottom) / 2;
      const top = topAt(S, wf - 0.2, wt + 0.2);
      if (top < r.bottom + 0.3) continue;                      // the wall is gone around it
      trim(S, r.c, r.bottom - 0.045, 1.66, 0.09, 0.1, t * 0.6, trimMat);   // sill, also lining the reveal floor
      if (top < r.top + 0.05) continue;
      trim(S, wf - 0.07, midY, 0.14, hgt, 0.035, 0.02, trimMat);        // surrounds
      trim(S, wt + 0.07, midY, 0.14, hgt, 0.035, 0.02, trimMat);
      if (top >= r.top + 0.25) trim(S, r.c, r.top + 0.1, 1.68, 0.2, 0.055, 0.02, trimMat);   // lintel
      // an empty frame, set back in the opening (the glass is long gone)
      trim(S, r.c, r.top - 0.035, 1.4, 0.07, -0.14, 0.22, m.woodDark);
      trim(S, r.c, r.bottom + 0.035, 1.4, 0.07, -0.14, 0.22, m.woodDark);
      trim(S, wf + 0.035, midY, 0.07, hgt, -0.14, 0.22, m.woodDark);
      trim(S, wt - 0.035, midY, 0.07, hgt, -0.14, 0.22, m.woodDark);
      trim(S, r.c, midY, 0.05, hgt, -0.15, 0.21, m.woodDark);
    }

    for (const key of ['n', 's', 'w', 'e']) {
      for (const p of sides[key].spans) {
        if (p.open) continue;
        for (let k = 1; k < storeys; k++) {
          const y = k * STOREY + 0.02;
          if (p.top >= y + 0.3) band(key, p, y, 0.16, 0.07, 0.02, y + 0.3);   // belt between floors
        }
        if (p.top >= H - 1.2 && p.top >= 2.6) {
          band(key, p, p.top - 0.5, 0.24, 0.12, 0.02, p.top - 0.5);         // cornice under the parapet
          band(key, p, p.top + 0.04, 0.08, 0.06, t + 0.04, p.top);          // coping on the wall top
        }
      }
    }
  }

  // -------------------------------------------------------------- rubble
  /** A stepped mound of debris that can be climbed. */
  rubble(cx, cz, r, h = 1.1) {
    const rng = this.rng;
    if (this.rubbleSpots) this.rubbleSpots.push({ x: cx, z: cz, r });
    const m = rng() < 0.5 ? this.m.concrete : this.m.concreteDark;
    // stepped colliders
    const levels = h > 0.8 ? 3 : 2;
    for (let i = 0; i < levels; i++) {
      const k = 1 - i / levels;
      const rw = r * (0.55 + 0.45 * k) * (0.9 + rng() * 0.2), rd = r * (0.45 + 0.4 * k) * (0.9 + rng() * 0.2);
      const hh = (h * (i + 1)) / levels;
      this.box(cx + (rng() - 0.5) * 0.3 * r, hh / 2, cz + (rng() - 0.5) * 0.3 * r, rw * 2, hh, rd * 2, m, { kind: 'concrete', blocksBullets: true });
    }
    // loose chunks, visual only
    const n = Math.round(10 + r * 5);
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, rad = Math.sqrt(rng()) * r * 1.15;
      const s = 0.15 + rng() * 0.5;
      this.box(cx + Math.cos(a) * rad, s * 0.35 + rng() * h * (1 - rad / (r * 1.2)) * 0.8, cz + Math.sin(a) * rad * 0.8,
        s * (0.7 + rng()), s * (0.5 + rng() * 0.7), s * (0.7 + rng()), rng() < 0.7 ? m : this.m.brickDark,
        { collide: false, rx: rng() * 3, ry: rng() * 3, rz: rng() * 3 });
    }
    // rebar
    for (let i = 0; i < 3; i++) {
      const a = rng() * Math.PI * 2, rad = rng() * r * 0.6;
      this.box(cx + Math.cos(a) * rad, h + 0.2, cz + Math.sin(a) * rad, 0.03, 0.9 + rng() * 0.8, 0.03, this.m.rebar,
        { collide: false, rx: rng() * 0.6 - 0.3, rz: rng() * 0.6 - 0.3 });
    }
  }

  debris(count, x0, x1, z0, z1) {
    const rng = this.rng;
    for (let i = 0; i < count; i++) {
      const x = x0 + (x1 - x0) * rng(), z = z0 + (z1 - z0) * rng();
      const s = 0.06 + rng() * 0.22;
      this.box(x, s * 0.3, z, s * (1 + rng()), s * 0.6, s * (1 + rng()), rng() < 0.6 ? this.m.concreteDark : this.m.brickDark,
        { collide: false, ry: rng() * 3, rx: rng() * 0.5, rz: rng() * 0.5 });
    }
  }

  // --------------------------------------------------------------- props
  /**
   * Bake a scanned model into the static level at cx, cz, turned by yaw. Returns false when
   * the scan is not there, and the caller builds the prop from boxes as before.
   */
  scan(id, cx, cz, yaw = 0) {
    const parts = getScanParts(id);
    if (!parts) return false;
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(cx, 0, cz);
    for (const p of parts) {
      this.sharedMats.add(p.material);
      this._addGeo(p.material, p.geometry.clone().applyMatrix4(m));
    }
    return true;
  }

  jersey(cx, cz, yaw = 0) {
    const horiz = Math.abs(Math.sin(yaw)) < 0.5;
    const w = horiz ? 3 : 0.7, d = horiz ? 0.7 : 3;
    if (this.scan('concrete_barrier', cx, cz, horiz ? 0 : Math.PI / 2)) {
      this.addCollider(makeBox(cx, 0.4, cz, w, 0.8, d, { kind: 'concrete' }));
      return;
    }
    this.box(cx, 0.4, cz, w, 0.8, d, this.m.concrete, { kind: 'concrete' });
    // wedge look: a narrower top block
    this.box(cx, 0.88, cz, horiz ? w - 0.1 : 0.35, 0.16, horiz ? 0.35 : d - 0.1, this.m.concrete, { collide: false });
  }

  /**
   * A wall of sandbags, 1 m high and 0.7 m thick: the same block collider as always, drawn as
   * rows of filled bags in two lines, the rows offset by half a bag with a bag laid across at
   * each end. Sizes, tilts and cloth shades vary bag by bag from a generator seeded by the wall's
   * own position, so the level's random sequence is not touched.
   */
  sandbags(cx, cz, len = 3, alongX = true) {
    const w = alongX ? len : 0.7, d = alongX ? 0.7 : len;
    this.addCollider(makeBox(cx, 0.5, cz, w, 1.0, d, { kind: 'sand' }));
    this.sandbagBags(cx, cz, len, alongX);
  }

  /** The bags of a sandbag wall and its shadow block, without the collider (generated maps bring their own). */
  sandbagBags(cx, cz, len = 3, alongX = true) {
    const w = alongX ? len : 0.7, d = alongX ? 0.7 : len;
    // the shadow maps get a block a little inside the bags, so the bags' sunlit faces stay lit
    const proxy = new THREE.BoxGeometry(w - 0.16, 0.9, d - 0.16).toNonIndexed();
    proxy.translate(cx, 0.45, cz);
    for (const k of Object.keys(proxy.attributes)) if (k !== 'position') proxy.deleteAttribute(k);
    this.casterProxies.push(proxy);
    const rnd = makeRng((Math.round(cx * 100) * 73856093) ^ (Math.round(cz * 100) * 19349663) ^ (Math.round(len * 100) * 83492791) ^ (alongX ? 1 : 2));
    const T = 0.7, ROWS = 6, PITCH = 0.165, BAG_H = 0.2;
    const n = Math.max(2, Math.round(len / 0.6));
    const step = len / n;
    const mat = this.m.sandbagBag;
    const turn = new THREE.Matrix4(), place = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    // a: along the wall from its centre, c: across it, yawAcross: the bag lies across the wall
    const bag = (a, y, c, L, W, yawAcross) => {
      const tint = BAG_TINTS[Math.floor(rnd() * BAG_TINTS.length)];
      const k = 0.88 + rnd() * 0.2;
      const g = bagGeometry(L * (0.95 + rnd() * 0.08), W * (0.94 + rnd() * 0.1), BAG_H * (0.88 + rnd() * 0.2), [tint[0] * k, tint[1] * k, tint[2] * k]);
      const yaw = (alongX ? 0 : Math.PI / 2) + (yawAcross ? Math.PI / 2 : 0) + (rnd() - 0.5) * 0.09 + (rnd() < 0.5 ? Math.PI : 0);
      e.set((rnd() - 0.5) * 0.06, yaw, (rnd() - 0.5) * 0.08);
      const jx = (rnd() - 0.5) * 0.03, jz = (rnd() - 0.5) * 0.03;
      p.set(cx + (alongX ? a : c) + jx, y, cz + (alongX ? c : a) + jz);
      place.compose(p, q.setFromEuler(e), one);
      g.applyMatrix4(turn.copy(place));
      this._addGeo(mat, g);
    };
    for (let r = 0; r < ROWS; r++) {
      const y = BAG_H / 2 + r * PITCH;
      if (r % 2 === 0) {
        for (let i = 0; i < n; i++) {
          const a = -len / 2 + step * (i + 0.5);
          bag(a, y, -T / 4, step + 0.06, T / 2 + 0.02, false);
          bag(a, y, T / 4, step + 0.06, T / 2 + 0.02, false);
        }
      } else {
        for (let i = 0; i < n - 1; i++) {
          const a = -len / 2 + step * (i + 1);
          bag(a, y, -T / 4, step + 0.06, T / 2 + 0.02, false);
          bag(a, y, T / 4, step + 0.06, T / 2 + 0.02, false);
        }
        // a bag across the wall closes each end of the offset row
        bag(-len / 2 + step / 4, y, 0, T + 0.06, step / 2 + 0.03, true);
        bag(len / 2 - step / 4, y, 0, T + 0.06, step / 2 + 0.03, true);
      }
    }
  }

  /**
   * A car on a street of the block, drawn as a model of the set (world/fleet.js) and boxed as that model: its
   * footprint turned by yaw, 0.9 m high (core/fleet colliderOf; wave 17, it was 4.3 x 1.8 whatever the model), and
   * its cabin above that box, for bullets and the eye only (cabinBoxOf, wave 18). Returns the lower box.
   * look: {id, state, paint, flip, tarp}; without it the model comes from the spot's own seed (never
   * world.rng) and a car in metalChar is a burnt one; state 'wrecked' is a wreck that has not burnt.
   */
  car(cx, cz, yaw = 0, paint = this.m.metalChar, look = null) {
    const id = this._modelAt(cx, cz, look), alongX = noseAlongX(yaw);
    const k = colliderOf(id, yaw);
    // the lower box walls the body in; the cabin above it only meets a bullet or a look
    const c = makeBox(cx, k.h / 2, cz, k.sx, k.h, k.sz, { kind: 'metal' });
    this.addCollider(c);
    this._cabin(id, cx, cz, streetYaw(alongX, look && look.flip));
    // the two small objects the cabin of the old box car counted for countVisibleItems
    if (this.items) for (let n = 0; n < 2; n++) this.items.push(cx + (alongX ? -0.2 : 0), 1.1, cz + (alongX ? 0 : -0.2));
    this._parked(id, cx, cz, alongX, paint, look);
    this.fireSpots.push({ x: cx, z: cz });
    return c;
  }

  /** A car left under a tarpaulin: the collider of its model, a model of the set with a tarpaulin over its back half (no scan). */
  coveredCar(cx, cz, yaw = 0, paint = this.m.metalChar, look = null) {
    const id = this._modelAt(cx, cz, look), alongX = noseAlongX(yaw);
    const k = colliderOf(id, yaw);
    const c = makeBox(cx, k.h / 2, cz, k.sx, k.h, k.sz, { kind: 'metal' });
    this.addCollider(c);
    this._cabin(id, cx, cz, streetYaw(alongX, look && look.flip));
    this._parked(id, cx, cz, alongX, paint, { tarp: 1 + (Math.round(Math.abs(cx * 3 + cz * 7)) % 4), state: 'parked', ...(look || {}) });
    return c;
  }

  /**
   * The cabin of a model standing at (cx, cz) with its nose turned to yaw: a box above its lower box, only for bullets and the eye
   * (core/fleet cabinBoxOf; bodies, the bots' grid and the cover points do not see it). Returns it.
   */
  _cabin(id, cx, cz, yaw) {
    const k = cabinBoxOf(id, yaw);
    const box = makeBox(cx + k.ox, (k.y0 + k.y1) / 2, cz + k.oz, k.sx, k.y1 - k.y0, k.sz, { kind: 'metal', bulletOnly: true });
    this.addCollider(box);
    return box;
  }

  /** The model of a street spot of the block (car, coveredCar): the id its look names, else the one the spot's seed picks. */
  _modelAt(cx, cz, look) {
    const place = placeOf(4.3, 1.8);
    return (look && look.id) || pickVehicle(['car', 'sport'], place.w, place.d, spotSeed(cx, cz));
  }

  /** The model id on a street spot (car, coveredCar), in the state and paint of its look. */
  _parked(id, cx, cz, alongX, mat, look) {
    const o = look || {};
    const seed = spotSeed(cx, cz);
    const name = Object.keys(this.m).find((k) => this.m[k] === mat);
    const state = o.state || (mat === this.m.metalChar ? 'burnt' : 'parked');
    const yaw = streetYaw(alongX, o.flip);
    const want = PAINT_BY_MAT[name], v = vehicleOf(id);
    const paint = o.paint || (v.look.paints.includes(want) ? want : undefined);
    buildVehicle(this, id, { x: cx, z: cz, yaw, state, paint, tarp: o.tarp, seed });
  }

  /**
   * The parking places of wave 15 (PARKING): each model with colliders of its own (parkedBoxes). Called after
   * every call of world.rng; a place that is not free (or touches a loop) stays empty.
   */
  _parking() {
    const margin = ROUTE_KEEP_CLEAR + 0.5;
    for (const p of PARKING) {
      const v = vehicleOf(p.id);
      const q = quarterOf(p.yaw), co = [1, 0, -1, 0][q], si = [0, 1, 0, -1][q];
      const along = q % 2 === 0, { sx, sz } = colliderOf(p.id, p.yaw);
      if (!this.fits(p.x, p.z, sx, sz, 0.2)) continue;
      let clear = true;
      for (let u = -0.5; u <= 0.5 && clear; u += 0.125) {
        for (const [dx, dz] of [[u * sx, -sz / 2], [u * sx, sz / 2], [-sx / 2, u * sz], [sx / 2, u * sz]]) {
          if (onRoute(p.x + dx, p.z + dz, margin, this.routes)) { clear = false; break; }
        }
      }
      if (!clear) continue;
      for (const [x0, x1, y0, y1, hw] of parkedBoxes(v)) {
        // the box in the model's frame turned like the model (x' = x cos + z sin, z' = -x sin + z cos)
        const lx = (x0 + x1) / 2, lw = x1 - x0;
        const cx = p.x + lx * co, cz = p.z - lx * si;
        this.addCollider(makeBox(cx, (y0 + y1) / 2, cz, along ? lw : hw * 2, y1 - y0, along ? hw * 2 : lw, { kind: 'metal' }));
      }
      this._cabin(p.id, p.x, p.z, p.yaw);
      buildVehicle(this, p.id, { x: p.x, z: p.z, yaw: p.yaw, paint: p.paint });
    }
  }

  _uvFix(g) {
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + pos.getZ(i), pos.getY(i));
    return g;
  }

  container(cx, cz, alongX, mat, y = 0) {
    const L = 6.0, Wd = 2.4, Ht = 2.6;
    const w = alongX ? L : Wd, d = alongX ? Wd : L;
    return this.box(cx, y + Ht / 2, cz, w, Ht, d, mat, { kind: 'metal' });
  }

  dumpster(cx, cz, alongX = true) {
    const w = alongX ? 1.9 : 1.1, d = alongX ? 1.1 : 1.9;
    this.box(cx, 0.6, cz, w, 1.2, d, this.m.metalGreen, { kind: 'metal' });
    this.box(cx, 1.25, cz, w + 0.05, 0.08, d + 0.05, this.m.metalGreen, { collide: false, rz: 0.08 });
  }

  lamp(cx, cz, fallen = false, rot = 0) {
    this.lampList.push({ x: cx, z: cz, fallen });
    if (fallen) {
      this.box(cx, 0.08, cz, 5.5, 0.16, 0.16, this.m.metalGray, { collide: false, ry: rot });
      this.box(cx + Math.cos(rot) * -2.6, 0.18, cz + Math.sin(rot) * 2.6, 0.9, 0.12, 0.3, this.m.metalGray, { collide: false, ry: rot });
    } else {
      this.box(cx, 2.8, cz, 0.16, 5.6, 0.16, this.m.metalGray, { kind: 'metal', blocksBullets: false });
      this.box(cx + 0.6, 5.5, cz, 1.4, 0.1, 0.1, this.m.metalGray, { collide: false });
    }
  }

  // ------------------------------------------------------- facade windows
  _dummyWindows(axis, fixed, a0, a1, y0, rows, face) {
    // dark quads with a sill, drawn on the inner face of the perimeter wall
    for (let a = a0 + 2.2; a < a1 - 1.5; a += 4.2) {
      for (let r = 0; r < rows; r++) {
        if (this.rng() < 0.18) continue;
        const y = y0 + r * STOREY + 1.7;
        if (axis === 'x') {
          this.box(a, y, fixed + face * 0.03, 1.4, 1.5, 0.08, this.m.window, { collide: false });
          this.box(a, y - 0.8, fixed + face * 0.1, 1.7, 0.1, 0.22, this.m.concrete, { collide: false });
        } else {
          this.box(fixed + face * 0.03, y, a, 0.08, 1.5, 1.4, this.m.window, { collide: false });
          this.box(fixed + face * 0.1, y - 0.8, a, 0.22, 0.1, 1.7, this.m.concrete, { collide: false });
        }
      }
    }
  }

  perimeter() {
    const rng = this.rng;
    const E = MAP_HALF, thick = 8;
    const mats = [this.m.brick, this.m.plaster, this.m.brickDark, this.m.plasterWarm, this.m.concrete];
    const side = (axis, sign) => {
      // axis 'x': wall runs along x at z = sign*(E+thick/2)
      const fixed = sign * (E + thick / 2);
      for (let a = -E - thick; a < E + thick; a += 7) {
        const len = Math.min(7, E + thick - a) + 0.02;
        const h = 8 + rng() * 9;
        const mat = mats[Math.floor(rng() * mats.length)];
        const mid = a + len / 2;
        if (axis === 'x') this.box(mid, h / 2, fixed, len, h, thick, mat);
        else this.box(fixed, h / 2, mid, thick, h, len, mat);
      }
      // inner face windows
      const inner = sign * E;
      this._dummyWindows(axis, inner, -E + 1, E - 1, 0, 3, -sign);
    };
    side('x', 1); side('x', -1); side('z', 1); side('z', -1);
  }

  /**
   * The dead city around the block: towers with setbacks, roof plant, antennas and shelled
   * tops, so the horizon is a broken silhouette and not a row of boxes. One merged mesh,
   * one material, no shadows; the fog does the aerial perspective.
   */
  skyline() {
    const rng = this.rng;
    const W = 256, H = 512, BAYS = 8, FLOORS = 16;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const e = document.createElement('canvas');
    e.width = W; e.height = H;
    const ge = e.getContext('2d');
    g.fillStyle = '#8f8a80'; g.fillRect(0, 0, W, H);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
    const bayW = W / BAYS, floorH = H / FLOORS;
    for (let fy = 0; fy < FLOORS; fy++) {
      const burnt = rng() < 0.2;
      for (let bx = 0; bx < BAYS; bx++) {
        const x = bx * bayW + 5, y = fy * floorH + 7, w = bayW - 10, h = floorH - 13;
        const r = rng();
        g.fillStyle = burnt ? '#0b0a09' : r < 0.14 ? '#191714' : r < 0.6 ? '#222a31' : '#2d363e';
        g.fillRect(x, y, w, h);
        if (!burnt && r > 0.88) { g.fillStyle = 'rgba(170,185,200,0.28)'; g.fillRect(x, y, w, h * 0.45); }
        if (!burnt && rng() < 0.045) { ge.fillStyle = rng() < 0.5 ? '#ffb55a' : '#ffd9a0'; ge.fillRect(x + 2, y + 2, w - 4, h - 4); }
      }
      if (burnt) {
        const grad = g.createLinearGradient(0, (fy - 1) * floorH, 0, fy * floorH + 6);
        grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,0.6)');
        g.fillStyle = grad; g.fillRect(0, (fy - 1) * floorH, W, floorH + 6);
      }
      g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, fy * floorH, W, 2);
    }
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(22,17,12,${(0.04 + rng() * 0.09).toFixed(3)})`; g.fillRect(rng() * W, 0, 2 + rng() * 7, H); }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
    const em = new THREE.CanvasTexture(e);
    em.colorSpace = THREE.SRGBColorSpace; em.wrapS = em.wrapT = THREE.RepeatWrapping;
    const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.85, vertexColors: true });

    const TINTS = [[1, 0.98, 0.94], [0.86, 0.66, 0.56], [0.74, 0.82, 0.9], [0.56, 0.56, 0.58], [0.95, 0.88, 0.74]];
    const geos = [];
    // One box of a tower. Facades are mapped in metres (a bay is 3 m, a floor 3.4 m), roofs get plain concrete.
    const part = (w, h, d, x, y, z, tint, shade, uo, vo) => {
      const g2 = new THREE.BoxGeometry(w, h, d);
      const uv = g2.attributes.uv, nor = g2.attributes.normal;
      const col = new Float32Array(uv.count * 3);
      for (let k = 0; k < uv.count; k++) {
        const roof = Math.abs(nor.getY(k)) > 0.5;
        const span = Math.abs(nor.getX(k)) > 0.5 ? d : w;
        if (roof) uv.setXY(k, 0.008, 0.004);
        else uv.setXY(k, uo + (uv.getX(k) * span) / (BAYS * 3), vo + (uv.getY(k) * h) / (FLOORS * 3.4));
        const s = roof ? shade * 0.55 : shade;
        col[k * 3] = tint[0] * s; col[k * 3 + 1] = tint[1] * s; col[k * 3 + 2] = tint[2] * s;
      }
      g2.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g2.translate(x, y + h / 2, z);
      geos.push(g2);
    };
    const COUNT = 54;
    for (let i = 0; i < COUNT; i++) {
      const a = (i / COUNT) * Math.PI * 2 + rng() * 0.1;
      const dist = 105 + rng() * 125;
      const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
      const w = 14 + rng() * 22, d = 14 + rng() * 22;
      const tint = TINTS[Math.floor(rng() * TINTS.length)], shade = 0.55 + rng() * 0.4;
      const uo = Math.floor(rng() * BAYS) / BAYS, vo = Math.floor(rng() * FLOORS) / FLOORS;
      const h1 = 22 + rng() * 60;
      part(w, h1, d, x, -2, z, tint, shade, uo, vo);
      let topY = h1 - 2, tw = w, td = d;
      if (rng() < 0.55) { // setback tower
        tw = w * (0.5 + rng() * 0.25); td = d * (0.5 + rng() * 0.25);
        const h2 = 10 + rng() * 38;
        part(tw, h2, td, x + (rng() - 0.5) * (w - tw) * 0.6, topY, z + (rng() - 0.5) * (d - td) * 0.6, tint, shade * 0.95, uo, vo);
        topY += h2;
      }
      const r = rng();
      if (r < 0.3) { // shelled: a jagged crown of wall stubs instead of a flat roof
        const n = 4 + Math.floor(rng() * 4);
        for (let k = 0; k < n; k++) {
          const sw = tw * (0.14 + rng() * 0.22), sd = td * (0.14 + rng() * 0.22), sh = 2 + rng() * 9;
          part(sw, sh, sd, x + (rng() - 0.5) * (tw - sw), topY, z + (rng() - 0.5) * (td - sd), tint, shade * 0.8, uo, vo);
        }
      } else {
        if (r < 0.75) part(3 + rng() * 5, 2.5 + rng() * 3, 3 + rng() * 4, x + (rng() - 0.5) * tw * 0.5, topY, z + (rng() - 0.5) * td * 0.5, TINTS[3], shade * 0.8, 0, 0);
        if (r > 0.6) part(0.5, 9 + rng() * 14, 0.5, x + (rng() - 0.5) * tw * 0.4, topY, z + (rng() - 0.5) * td * 0.4, TINTS[3], 0.5, 0.004, 0);
      }
    }
    const mesh = new THREE.Mesh(mergeGeometries(geos, false), mat);
    mesh.castShadow = false; mesh.receiveShadow = false;
    this.root.add(mesh);
    this.skylineMesh = mesh;
  }

  // ------------------------------------------------------------- ground
  ground() {
    const m = this.m;
    // base dirt, huge
    const base = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), m.dirt);
    base.rotation.x = -Math.PI / 2;
    base.receiveShadow = true;
    // world-space UVs for the plane
    const pos = base.geometry.attributes.position, uv = base.geometry.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 3, -pos.getY(i) / 3);
    this.root.add(base);

    const E = MAP_HALF;
    // streets
    this.box(0, 0.011, 0, E * 2 + 20, 0.022, 12, m.asphalt, { collide: false });
    this.box(0, 0.012, 0, 12, 0.024, E * 2 + 20, m.asphalt, { collide: false });
    // sidewalks: a 2.5 m strip along each street edge of every quadrant
    const len = E + 5 - 6;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const mid = 6 + len / 2;
      this.box(sx * mid, 0.025, sz * 7.25, len, 0.05, 2.5, m.sidewalk, { collide: false });
      this.box(sx * 7.25, 0.025, sz * mid, 2.5, 0.05, len, m.sidewalk, { collide: false });
    }
    // markings
    for (let x = -E + 2; x < E; x += 5) {
      if (Math.abs(x) < 8) continue;
      this.box(x, 0.026, 0, 2.4, 0.01, 0.14, m.paintWhite, { collide: false });
    }
    for (let z = -E + 2; z < E; z += 5) {
      if (Math.abs(z) < 8) continue;
      this.box(0, 0.027, z, 0.14, 0.01, 2.4, m.paintWhite, { collide: false });
    }
    // crosswalks
    for (let i = -5; i <= 5; i++) {
      const o = i * 1.0;
      for (const s of [-1, 1]) {
        this.box(o, 0.028, s * 7.1, 0.5, 0.01, 1.6, m.paintWhite, { collide: false });
        this.box(s * 7.1, 0.028, o, 1.6, 0.01, 0.5, m.paintWhite, { collide: false });
      }
    }
    // yellow double line along the main street edges near the intersection
    this.box(-25, 0.029, 0.35, 38, 0.01, 0.1, m.paintYellow, { collide: false });
    this.box(25, 0.029, 0.35, 38, 0.01, 0.1, m.paintYellow, { collide: false });
    this.box(-25, 0.029, -0.35, 38, 0.01, 0.1, m.paintYellow, { collide: false });
    this.box(25, 0.029, -0.35, 38, 0.01, 0.1, m.paintYellow, { collide: false });
  }

  crater(cx, cz, r) {
    // A stain of soot, dense in the middle and gone at the rim. A plain dark disc read as a
    // black hole in the street.
    const SEG = 28, rings = [[0, 0.88], [0.45, 0.84], [0.78, 0.46], [1.12, 0]];   // [share of r, density]
    const pos = [], nor = [], col = [], uv = [], idx = [];
    for (const [k, a] of rings) {
      for (let i = 0; i < SEG; i++) {
        const ang = (i / SEG) * Math.PI * 2, wobble = k > 0.5 ? 1 + 0.12 * Math.sin(ang * 3 + cx) + 0.07 * Math.sin(ang * 7 + cz) : 1;
        const x = cx + Math.cos(ang) * r * k * wobble, z = cz + Math.sin(ang) * r * k * wobble;
        pos.push(x, 0.036, z); nor.push(0, 1, 0); col.push(1, 1, 1, a); uv.push(x / 3, z / 3);
      }
    }
    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < SEG; i++) {
        const a = j * SEG + i, b = j * SEG + ((i + 1) % SEG), c = a + SEG, d = b + SEG;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this._addGeo(this.m.scorch, g);
    // ring of chunks
    const rng = this.rng;
    for (let i = 0; i < 22; i++) {
      const a = rng() * Math.PI * 2, rad = r * (0.85 + rng() * 0.5), s = 0.2 + rng() * 0.45;
      this.box(cx + Math.cos(a) * rad, s * 0.3, cz + Math.sin(a) * rad, s * 1.3, s * 0.7, s * 1.1, this.m.concreteDark,
        { collide: false, ry: rng() * 3, rz: rng() * 0.5 });
    }
  }

  // ------------------------------------------------------------- helpers
  /** True if the footprint is free of solid colliders and inside the map. */
  fits(cx, cz, w, d, pad = 0.25) {
    const lim = MAP_HALF - 1;
    if (Math.abs(cx) + w / 2 > lim || Math.abs(cz) + d / 2 > lim) return false;
    const x0 = cx - w / 2 - pad, x1 = cx + w / 2 + pad, z0 = cz - d / 2 - pad, z1 = cz + d / 2 + pad;
    for (const c of this.colliders) {
      if (c.maxY < 0.12) continue;
      if (c.maxX > x0 && c.minX < x1 && c.maxZ > z0 && c.minZ < z1) return false;
    }
    return true;
  }

  /**
   * Find a wall surface by shooting a horizontal ray from (x,y,z) + n*dist toward
   * the wall. Returns {x,y,z,nx,nz} on the wall face or null.
   */
  mountOnWall(x, y, z, nx, nz, dist = 4) {
    const h = raycast(this.colliders, x + nx * dist, y, z + nz * dist, -nx, 0, -nz, dist + 3, { noGround: true });
    if (!h || !h.box || (h.nx === 0 && h.nz === 0)) return null;
    if (Math.abs(h.ny) > 0.5) return null;
    return { x: h.x, y, z: h.z, nx: h.nx, nz: h.nz };
  }

  /** A thin beam between two points, used for cables and rods. */
  segment(mat, ax, ay, az, bx, by, bz, th = 0.03) {
    if (this.items) this.items.push((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    if (len < 0.01) return;
    const g = new THREE.BoxGeometry(th, th, len);
    const dummy = new THREE.Object3D();
    dummy.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    dummy.lookAt(bx, by, bz);
    dummy.updateMatrix();
    g.applyMatrix4(dummy.matrix);
    this._addGeo(mat, g);
  }

  /** A flat quad (uv 0..1) whose normal points along (sin yaw, cos yaw), tilted by pitch. */
  quad(mat, cx, cy, cz, w, h, yaw, pitch = 0, roll = 0) {
    if (this.items) this.items.push(cx, cy, cz);
    const g = new THREE.PlaneGeometry(w, h);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(cx, cy, cz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(m);
    this._addGeo(mat, g);
  }

  // names of the level contract
  get coverPoints() { return this.cover; }
  get pickupSpots() { return this.pickupPoints; }
  get group() { return this.root; }

  // -------------------------------------------------------------- build
  build() {
    const m = this.m;
    this.footprints = [];
    this.windows = [];
    this.lampList = [];
    this.doorList = [];
    this.openings = []; // doors and breaches, so furniture never blocks them
    this.rubbleSpots = [];
    this.items = [];
    const rng = this.rng;
    this.ground();
    this.perimeter();

    // ---------- buildings
    this.building({ cx: -27, cz: -28, w: 22, d: 16, storeys: 3, mat: m.brick, breakage: 0.6,
      doors: [{ side: 's', at: -30, width: 2.4 }, { side: 'e', at: -26, width: 2.2 }, { side: 'w', at: -30, width: 2.2 }],
      breaches: [{ side: 'n', from: -29, to: -24 }, { side: 's', from: -21.5, to: -19 }] });
    this.building({ cx: 28, cz: -27, w: 18, d: 14, storeys: 3, mat: m.plasterWarm, breakage: 0.55,
      doors: [{ side: 's', at: 24, width: 2.4 }, { side: 'w', at: -26, width: 2.2 }, { side: 'e', at: -29, width: 2.2 }],
      breaches: [{ side: 'n', from: 25, to: 30 }, { side: 'w', from: -31, to: -29.5 }] });
    this.building({ cx: 35, cz: -14, w: 10, d: 8, storeys: 1, mat: m.brickDark, breakage: 0.4, windowEvery: 3.1, windowSkip: 0.05, partitions: 0,
      doors: [{ side: 's', at: 35, width: 2.4 }, { side: 'w', at: -14, width: 2 }],
      breaches: [{ side: 'e', from: -16, to: -13 }] });
    this.building({ cx: -30, cz: 26, w: 18, d: 10, storeys: 2, mat: m.concrete, breakage: 0.7,
      doors: [{ side: 'n', at: -33, width: 2.6 }, { side: 'e', at: 25, width: 2.2 }],
      breaches: [{ side: 's', from: -34, to: -28 }, { side: 'n', from: -26, to: -23.5 }] });
    this.building({ cx: -38, cz: 16, w: 8, d: 10, storeys: 2, mat: m.plasterBlue, breakage: 0.7, partitions: 1,
      doors: [{ side: 'e', at: 16, width: 2.4 }, { side: 'n', at: -39, width: 2.2 }],
      breaches: [{ side: 'w', from: 13, to: 17 }] });
    this.building({ cx: -15, cz: 20, w: 8, d: 8, storeys: 1, mat: m.plasterGreen, breakage: 0.45, partitions: 0, windowEvery: 3,
      doors: [{ side: 'w', at: 20, width: 2.2 }, { side: 'e', at: 20, width: 2.2 }, { side: 'n', at: -15, width: 2 }],
      breaches: [] });
    this.building({ cx: 29, cz: 28, w: 20, d: 14, storeys: 2, mat: m.plaster, breakage: 0.5, partitions: 2, windowEvery: 4.2,
      doors: [{ side: 'n', at: 24, width: 3.6 }, { side: 'w', at: 28, width: 3.6 }, { side: 'n', at: 33, width: 2.2 }],
      breaches: [{ side: 'e', from: 25, to: 31 }, { side: 's', from: 26, to: 29 }] });
    this.building({ cx: 14, cz: 16, w: 8, d: 7, storeys: 1, mat: m.brick, breakage: 0.4, partitions: 0, windowEvery: 3,
      doors: [{ side: 'n', at: 14, width: 2.2 }, { side: 'w', at: 16, width: 2 }],
      breaches: [{ side: 's', from: 12, to: 14.5 }] });
    this.building({ cx: -14, cz: -16, w: 8, d: 8, storeys: 2, mat: m.concrete, breakage: 0.65, partitions: 1, windowEvery: 3,
      doors: [{ side: 's', at: -14, width: 2.4 }, { side: 'e', at: -16, width: 2 }],
      breaches: [{ side: 'w', from: -19, to: -16 }] });
    this.building({ cx: 14, cz: -17, w: 7, d: 7, storeys: 1, mat: m.plasterWarm, breakage: 0.5, partitions: 0, windowEvery: 3,
      doors: [{ side: 's', at: 14, width: 2.2 }, { side: 'w', at: -17, width: 2 }],
      breaches: [{ side: 'n', from: 12, to: 15 }] });

    // ---------- the intersection: a defensive position
    this.jersey(-3.5, 3.2, 0);
    this.jersey(3.5, 3.2, 0);
    this.jersey(0, -3.5, 0);
    this.jersey(-3.5, -3.5, Math.PI / 2);
    this.sandbags(0, 7.4, 3.4, true);
    this.sandbags(-4.5, 8.4, 2.6, false);
    this.sandbags(4.5, 8.4, 2.6, false);
    this.sandbags(-12, -2.6, 3, true);
    this.sandbags(12, 2.6, 3, true);
    // wave 15: the same spots and colliders, drawn as models of the set (fires burn on two of them: the burnt-out ones; the blue wreck at 20, 4.2 has not burnt)
    this.car(-9, 3.4, 0, m.metalChar, { id: 'model3', state: 'burnt' });
    this.coveredCar(9.5, -3.2, 0, m.metalGray, { id: 'modelY', paint: 'white', flip: true });
    this.car(2.6, 12.5, Math.PI / 2, m.metalChar, { id: 'roadster17', state: 'parked', paint: 'red', flip: true });
    this.car(-3.2, -12, Math.PI / 2, m.metalRed, { id: 'modelY', state: 'burnt' });
    this.coveredCar(0, 24, Math.PI / 2, m.metalChar, { id: 'roadster08', paint: 'green' });
    this.coveredCar(-20, -4, 0, m.metalGray, { id: 'cyber3', paint: 'steel' });
    this.car(20, 4.2, 0, m.metalChar, { id: 'model3', state: 'wrecked', paint: 'blue', flip: true });
    this.car(3.4, -30, Math.PI / 2, m.metalYellow, { id: 'roadster26', paint: 'white', flip: true });
    this.crater(-2, 0, 3.2);
    this.crater(15, -2, 2.4);
    this.crater(-1.5, 21, 2.0);
    this.crater(-22, 3.5, 2.2);

    // ---------- container yard (south east) with a sniper perch
    this.container(40.2, 14, false, m.containerRed);
    this.container(40.2, 20.6, false, m.containerBlue);
    this.container(40.2, 5, false, m.containerRust);
    // two concrete steps lead up to the roof of the red container
    this.box(37, 0.45, 14.4, 1.4, 0.9, 1.4, m.concrete);
    this.box(37, 0.9, 16, 1.4, 1.8, 1.4, m.concreteDark);
    this.container(24, 41, true, m.containerGreen);
    this.container(31, 41, true, m.containerRed);
    this.container(17, 41, true, m.containerBlue);

    // ---------- other cover and platforms
    this.dumpster(-8.5, 12, true);
    this.dumpster(8.5, -11, false);
    this.dumpster(-36, -9.5, true);
    this.rubble(-9, 30, 2.8, 1.2);
    this.rubble(10, 33, 3.2, 1.3);
    this.rubble(-33, -8, 2.5, 1.0);
    this.rubble(22, -8.5, 2.8, 1.2);
    this.rubble(-8, -26, 3, 1.3);
    this.rubble(-42, 36, 3.5, 1.3);
    this.rubble(40, -38, 3.4, 1.3);
    this.rubble(-20, -42, 2.6, 1.1);
    this.rubble(4.5, 38, 2.2, 1.0);
    // low walls the player can hop over
    this.box(-20, 0.5, 12, 5, 1.0, 0.4, m.brick);
    this.box(-17.7, 0.5, 14.2, 0.4, 1.0, 4.4, m.brick);
    this.box(18, 0.5, -10.5, 4, 1.0, 0.4, m.brickDark);
    this.box(11, 0.5, 30, 6, 1.0, 0.4, m.concrete);
    this.box(-9, 0.5, 38.5, 0.4, 1.0, 5, m.plaster);
    this.box(33, 0.5, 2.4, 0.4, 1.0, 3.6, m.concrete);

    // ---------- lamps
    for (const [x, z, fall, rot] of [[-14, 6.8, false], [14, -6.8, false], [-28, -6.8, false], [30, 6.8, true, 0.4], [6.8, -22, false], [-6.8, 30, true, 1.2], [6.8, 18, false], [-6.8, -34, false]]) {
      this.lamp(x, z, fall, rot);
    }

    // scattered debris
    this.debris(120, -E(), E(), -E(), E());

    // ---------- props, wall details, thousands of small objects, skyline
    addBigProps(this);
    addInteriors(this);
    addDetails(this);
    this.skyline();
    // wave 15: the new parking places, after every call of world.rng (they use none)
    this._parking();
    this._flush();

    this._places();
    this._spawns();
    return this;
  }

  /** Dynamic props: crates, barrels, fires, pickups. Called after build(). */
  _places() {
    if (this.layout) { placeLayout(this); return; }   // a generated map: from its layout (mapbuild.js)
    const props = this.game.props;
    // crates around cover and inside buildings
    const crates = [
      [-5, 5.5], [-5, 6.6], [5.2, -6], [-10.5, 8.3], [2, 15.5], [-2, 17], [8, 21], [19.8, 8], [24, 12], [14, -7], [-14, -9],
      [-22, 8], [-26, 12], [-33.5, 22], [-29, 26.5], [-23, 29], [-16, 20.5], [-39, 14], [-37, 18.5], [26.5, 24], [32, 30.5],
      [35, 25], [22, 32.5], [-26, -26], [-32, -31], [-19, -33], [-14.5, -16.5], [-12, -13.5], [22, -28], [31, -24], [34, -30],
      [34.5, -14.2], [14, -17.5], [12.5, -19], [-36, -22], [-10, -40], [12, -38], [-24, 40], [42, -2],
    ];
    for (const [x, z] of crates) {
      const s = 0.85 + this.rng() * 0.3;
      if (!props.canPlace(x, z, s * 0.7)) continue;
      props.addCrate(x, z, s);
      if (this.rng() < 0.28 && props.canPlace(x + 1.1, z, 0.5)) props.addCrate(x + 1.05, z + 0.2, 0.7);
    }
    // explosive barrels in clusters, grey drums for cover
    const barrels = [
      [-6.5, 9.5, true], [7, 10, true], [-24, 22, true], [-28, -24, true], [-12, -19, true], [30, -26, true], [27, 25, true],
      [36, 26.5, true], [-4, -9, true], [6, -14, true], [-35, 14, true], [18, 6, true], [-17, 6, true], [22, -13, true],
      [-6, 34, true], [2, -38, true], [-40, -30, true], [41, 37, true],
    ];
    for (const [x, z, expl] of barrels) {
      if (!props.canPlace(x, z, 0.4)) continue;
      props.addBarrel(x, z, expl);
      if (this.rng() < 0.4 && props.canPlace(x + 0.8, z + 0.3, 0.4)) props.addBarrel(x + 0.75, z + 0.35, true);
    }
    // fires for atmosphere: two on the burnt-out cars, two elsewhere; none on the wreck that has not burnt (wave 18, story 34)
    const fires = [[-9, 3.4, 1.2, 0.8], [-3.2, -12, 1.2, 0.8], [27, 25, 1.0, 0.9], [-26, -24, 1.0, 0.9]];
    fires.forEach(([x, z, y, s], i) => {
      this.game.fx.fire(x, y, z, s, -1, i < 2);
    });

    // fixed supply points: ammo comes back after 25 s, medkits after 35 s
    this.pickupPoints = [
      [0, 18], [-8, 6], [8, -7], [-22, 4], [22, 4], [0, -22], [-30, -12], [30, -6], [-12, 30], [20, 20],
    ].map(([x, z]) => ({ x, z }));
    this.pickupPoints = this.pickupPoints.map((pt) => this.nav.nearestFree(pt.x, pt.z, 12) || pt);
    this.pickupPoints.forEach((pt, i) => {
      const type = i % 5 < 3 ? 'ammo' : 'health';
      props.spawnPickup(type, pt.x, pt.z, 0, 0, type === 'ammo' ? 25 : 35);
    });
    if (this.reach) this.rebuildCover();
  }

  _spawns() {
    // candidate enemy spawn points spread across the map, validated against the nav grid
    const cand = [
      [-30, -34], [-24, -24], [-33, -14], [-12, -30], [-44, -2], [-40, 28], [-24, 36], [-12, 12], [-28, 34],
      [12, -30], [24, -36], [38, -26], [40, -8], [20, -14], [8, -36], [0, -42],
      [40, 30], [30, 38], [18, 30], [12, 22], [42, 14], [-12, 40], [-4, 26], [34, 4],
    ];
    // only keep points the player can actually reach on foot
    const reach = this.nav.reachableFrom(this.playerStart.x, this.playerStart.z);
    for (const [x, z] of cand) {
      const p = this.nav.nearestFree(x, z, 8);
      if (!p) continue;
      if (!reach[this.nav.idx(this.nav.toCell(p.x), this.nav.toCell(p.z))]) continue;
      this.spawnPoints.push(p);
    }
    this.reach = reach;
    this.rebuildCover();
  }

  /** Cover points for the bot AI, regenerated whenever props change. */
  rebuildCover() {
    this.cover = generateCoverPoints(this.colliders, this.nav, this.reach || null);
    this.coverIndex = indexCover(this.cover, MAP_HALF);
  }

  update(dt, time) {}

  /**
   * Show each cell of parked vehicles (a 30 m chunk of the map) at the level of detail its distance from the camera calls for (wave 18, task 06; the
   * near body with its clear glass, or the far body: fleet/lod.js, core/fleet.js lodStep). `range` is {near, far} in metres, by default the one of the
   * quality in use (config.js QUALITY[..].fleetLod). Game.frame calls it after the camera has moved and before the frame is drawn. Returns how many
   * cells changed level.
   */
  updateFleetLod(camera, range = null) {
    if (!this.fleetLod || !this.fleetLod.count) return 0;
    const r = range || QUALITY[this.game.effectiveQuality ? this.game.effectiveQuality() : this.game.settings.quality].fleetLod;
    return this.fleetLod.update(camera.position || camera, r);
  }

  /**
   * Throw the map away (wave 15): its group leaves the scene, and its geometry, its own materials
   * (this.m, this.dm, the skyline, the shapes of the shadow and occlusion passes) and the textures it
   * drew itself are freed; its swap in the occlusion pass goes. The shared texture sets
   * (game.textures) and the materials of the model pack (scan) stay. Props, scatter, bots and
   * effects are the caller's to clear first (game/maps.js).
   */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.remove(this.root);
    if (this.chunkGroup) this.gr.removeAOSwap(this.chunkGroup);
    const geos = new Set(), mats = new Set(), texs = new Set();
    const addMat = (m) => { for (const one of Array.isArray(m) ? m : [m]) if (one && !this.sharedMats.has(one)) mats.add(one); };
    this.root.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) addMat(o.material);
    });
    for (const m of Object.values(this.m || {})) addMat(m);
    for (const v of Object.values(this.dm || {})) addMat(v);
    // the texture sets are shared by every map (and by the scatter); only what this map drew goes
    const shared = new Set();
    for (const set of Object.values(this.tex || {})) for (const k of ['map', 'normalMap', 'orm']) if (set[k]) shared.add(set[k]);
    for (const m of mats) {
      for (const k of ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
        const t = m[k];
        if (t && t.isTexture && !shared.has(t)) texs.add(t);
      }
    }
    const csm = this.gr.csm;
    for (const g of geos) g.dispose();
    for (const m of mats) {
      m.dispose();
      if (csm && csm.shaders) csm.shaders.delete(m);   // CSM keeps every material it set up
    }
    for (const t of texs) t.dispose();
    this.root.clear();
    this.colliders.length = 0;
    this.spawnPoints.length = 0;
    this.cover = [];
    this.coverIndex = null;
    this.items = [];
    this.batches.clear();
    this.fleetLod = null;
    this.kindOf = new Map();
    this.m = {};
    this.dm = null;
    this.skylineMesh = null;
  }
}

function E() { return MAP_HALF - 1.5; }

/**
 * Build the whole level: colliders, spawn points, cover points, player start,
 * pickup spots and the group with all static geometry. `game` supplies the
 * renderer, the texture pack, effects and props that the level places.
 * mapId (wave 15): 'block' is the hand-built city block of World.build(); any other id of core/maps is
 * built from its generated layout (core/mapgen) by buildGenerated (mapbuild.js).
 * Returns the level: {mapId, half, routes, layout, colliders, spawnPoints, coverPoints, playerStart, pickupSpots, group, ...}.
 */
export function buildLevel(scene, game, mapId = 'block') {
  const id = mapId || 'block';
  const level = id === 'block' ? new World(game) : new World(game, { mapId: id, seed: MAP_SEEDS[id] });
  game.world = level;                                  // props place themselves through the level
  if (!game.props) game.props = createPropsFor(game);
  if (id === 'block') level.build();
  else buildGenerated(level, generateLayout(id));
  return level;
}
