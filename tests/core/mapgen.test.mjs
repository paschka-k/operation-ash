// Wave 15: the nine generated maps. Every map must be playable the way the block is: the player starts
// free, bots appear far enough and can walk to him, riders have loops with room, buildings have doors,
// there is a height to climb on foot, and the supplies stand neither in walls nor on the loops.
import { test, assert, near } from '../harness.mjs';
import { generateLayout, layoutColliders, PIECE_TYPES, PIECE_SHAPES, mapSchema, pieceSeed, noseYawOf, vehicleLook } from '../../src/core/mapgen.js';
import { MAP_IDS } from '../../src/core/maps.js';
import { NavGrid } from '../../src/core/nav.js';
import { buildRoute, routeClearance, onRoute, ROUTE_KEEP_CLEAR, ROUTES } from '../../src/core/routes.js';
import { stepBody, overlapsAny } from '../../src/core/collision.js';
import { generateCoverPoints } from '../../src/core/cover.js';
import { PLAYER } from '../../src/core/rules.js';

const NEW = MAP_IDS.filter((id) => id !== 'block');
const HALF = 45;

/** The nav grid the game builds: 45 m half extent, 0.5 m cells, 0.4 m agent margin. */
function navOf(cols) {
  const nav = new NavGrid(HALF, 0.5, 0.4);
  for (const c of cols) nav.addBox(c);
  return nav;
}
const at = (nav, mask, x, z) => mask[nav.idx(nav.toCell(x), nav.toCell(z))] === 1;
const level = new Map();
/** Layout, colliders, nav grid and the cells reachable from the start, once per map. */
function world(id) {
  if (!level.has(id)) {
    const L = generateLayout(id), cols = layoutColliders(L), nav = navOf(cols);
    level.set(id, { L, cols, nav, reach: nav.reachableFrom(L.playerStart.x, L.playerStart.z), routes: L.routes.map(buildRoute) });
  }
  return level.get(id);
}
/** Does a circle of radius r at (x, z) touch a collider (the rule of Props.canPlace)? */
function inWall(cols, x, z, r) {
  for (const c of cols) {
    if (c.maxY < 0.1) continue;
    const cx = Math.min(Math.max(x, c.minX), c.maxX), cz = Math.min(Math.max(z, c.minZ), c.maxZ);
    if ((cx - x) ** 2 + (cz - z) ** 2 < (r + 0.12) ** 2) return true;
  }
  return false;
}

test('mapgen: nine generated maps with their own themes; the block is not data', () => {
  assert.equal(NEW.length, 9);
  const names = new Set();
  for (const id of NEW) {
    const L = generateLayout(id);
    assert.equal(L.id, id);
    assert.equal(L.half, 45, id);
    assert.equal(L.atmosphere, id, id);
    assert.equal(typeof L.theme.name, 'string');
    assert.ok(L.theme.palette && L.theme.wallKinds.length > 0 && L.theme.scatter && L.theme.scatter.mix, id + ' theme');
    assert.ok(typeof L.ground.kind === 'string', id);
    names.add(L.theme.name);
    for (const k of ['roads', 'buildings', 'pieces', 'routes', 'spawns', 'pickups', 'crates', 'barrels', 'fires', 'lamps', 'vantage']) {
      assert.ok(Array.isArray(L[k]), id + '.' + k);
    }
    for (const k of ['x', 'y', 'z', 'tx', 'ty', 'tz']) assert.ok(Number.isFinite(L.menuView[k]), id + ' menuView.' + k);
  }
  assert.equal(names.size, 9, 'one theme per map');
  assert.throws(() => generateLayout('block'));
  assert.throws(() => generateLayout('atlantis'));
});

test('mapgen: the same map comes out the same from a fresh copy of the generator (seeded, no hidden state)', async () => {
  const fresh = await import(new URL('../../src/core/mapgen.js?again', import.meta.url).href);
  for (const id of NEW) {
    const a = generateLayout(id), b = fresh.generateLayout(id);
    assert.notEqual(a, b, 'two module copies, two builds');
    assert.deepEqual(JSON.parse(JSON.stringify(b)), JSON.parse(JSON.stringify(a)), id);
    assert.deepEqual(fresh.layoutColliders(b), layoutColliders(a), id + ' colliders');
  }
});

test('mapgen: nine different layouts, not one grid in other colours', () => {
  // 1 m occupancy of the building footprints; two maps may share at most a third of their built area
  const grids = NEW.map((id) => {
    const g = new Uint8Array(90 * 90);
    for (const b of generateLayout(id).buildings) {
      for (let z = Math.ceil(b.cz - b.d / 2 + HALF); z < b.cz + b.d / 2 + HALF; z++) {
        for (let x = Math.ceil(b.cx - b.w / 2 + HALF); x < b.cx + b.w / 2 + HALF; x++) g[z * 90 + x] = 1;
      }
    }
    return g;
  });
  for (let i = 0; i < NEW.length; i++) {
    for (let j = i + 1; j < NEW.length; j++) {
      let both = 0, any = 0;
      for (let k = 0; k < grids[i].length; k++) { both += grids[i][k] & grids[j][k]; any += grids[i][k] | grids[j][k]; }
      assert.ok(both / any < 0.34, NEW[i] + ' and ' + NEW[j] + ' share ' + (both / any).toFixed(2) + ' of their buildings');
    }
    const roads = JSON.stringify(generateLayout(NEW[i]).roads);
    for (let j = i + 1; j < NEW.length; j++) assert.notEqual(JSON.stringify(generateLayout(NEW[j]).roads), roads, NEW[i] + '/' + NEW[j]);
  }
});

test('mapgen: every collider is a sane box inside the arena, closed by the perimeter', () => {
  for (const id of NEW) {
    const { cols } = world(id);
    assert.ok(cols.length > 100, id + ': ' + cols.length);
    for (const c of cols) {
      for (const k of ['minX', 'maxX', 'minY', 'maxY', 'minZ', 'maxZ']) assert.ok(Number.isFinite(c[k]), id + ' ' + k);
      assert.ok(c.maxX > c.minX && c.maxY > c.minY && c.maxZ > c.minZ, id + ' empty box');
      assert.ok(c.minY >= -1e-9, id + ' below ground');
      if (c.part === 'perimeter') continue;
      assert.ok(c.minX >= -HALF && c.maxX <= HALF && c.minZ >= -HALF && c.maxZ <= HALF,
        id + ': box out of the arena ' + JSON.stringify([c.minX, c.minZ, c.maxX, c.maxZ]));
    }
    const inside = (x, z) => cols.some((c) => x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ && c.minY < 1 && c.maxY > 3);
    for (const [x, z] of [[0, -45.5], [0, 45.5], [-45.5, 0], [45.5, 0], [44, -45.5], [-45.5, 44]]) {
      assert.ok(inside(x, z), id + ': no wall at ' + x + ', ' + z);
    }
  }
});

test('mapgen: the player starts free and looks into the map', () => {
  for (const id of NEW) {
    const { L, cols, nav, reach } = world(id);
    const s = L.playerStart;
    const body = { x: s.x, y: 0, z: s.z, radius: PLAYER.radius, height: PLAYER.height };
    assert.equal(overlapsAny(body, cols), false, id + ': the start is inside something');
    assert.equal(nav.blockedAt(s.x, s.z), false, id);
    let cells = 0;
    for (const v of reach) cells += v;
    assert.ok(cells * 0.25 > 2000, id + ': only ' + cells * 0.25 + ' m2 to walk');
    // forward is (-sin yaw, -cos yaw); the centre of the map is ahead of the player
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), len = Math.hypot(s.x, s.z);
    assert.ok((fx * -s.x + fz * -s.z) / len > 0.5, id + ': the start looks away from the map');
  }
});

test('mapgen: at least 16 spawn points outside the colliders, reachable from the start, 10 of them over 20 m away', () => {
  for (const id of NEW) {
    const { L, cols, nav, reach } = world(id);
    assert.ok(L.spawns.length >= 16, id + ': ' + L.spawns.length + ' spawns');
    let far = 0;
    for (const p of L.spawns) {
      assert.equal(nav.blockedAt(p.x, p.z), false, id + ' spawn in a wall ' + p.x + ', ' + p.z);
      assert.equal(inWall(cols, p.x, p.z, 0.3), false, id + ' spawn touches a collider ' + p.x + ', ' + p.z);
      assert.ok(at(nav, reach, p.x, p.z), id + ' spawn out of reach ' + p.x + ', ' + p.z);
      if (Math.hypot(p.x - L.playerStart.x, p.z - L.playerStart.z) > 20) far++;
    }
    assert.ok(far >= 10, id + ': only ' + far + ' spawns farther than 20 m');
  }
});

test('mapgen: no free ground cut off from the start bigger than 15 m2 (where the player could stand and the bots never come)', () => {
  // the small ones are the basins of the fountains (12, 5 and 5.5 m2): nobody stands in them for long
  for (const id of NEW) {
    const { nav, reach } = world(id);
    const seen = new Uint8Array(nav.n * nav.n);
    for (let z = 0; z < nav.n; z++) {
      for (let x = 0; x < nav.n; x++) {
        const first = nav.idx(x, z);
        if (seen[first] || reach[first] || nav.blockedCell(x, z)) continue;
        // a pocket of free cells, grown over all eight neighbours (never smaller than the bots would see it)
        const stack = [first];
        seen[first] = 1;
        let cells = 0;
        while (stack.length) {
          const c = stack.pop(), cx = c % nav.n, cz = (c / nav.n) | 0;
          cells++;
          for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (nav.blockedCell(cx + dx, cz + dz)) continue;
              const k = nav.idx(cx + dx, cz + dz);
              if (seen[k] || reach[k]) continue;
              seen[k] = 1;
              stack.push(k);
            }
          }
        }
        const area = cells * nav.cell * nav.cell;
        assert.ok(area <= 15, id + ': ' + area + ' m2 of free ground cut off from the start, near ' + nav.toWorld(x) + ', ' + nav.toWorld(z));
      }
    }
  }
});

test('mapgen: on the port nobody gets off the quay onto the water, not even with a jump from a bollard', () => {
  // the worst case: standing on a bollard (0.6 m) right at the quay (1.3 m), running north and jumping
  // whenever the feet touch something, at walking and at sprinting speed (PLAYER, the controller's step 0.46 m)
  const { L, cols } = world('port');
  const bollards = L.pieces.filter((p) => p.type === 'box' && p.kind === 'bollard');
  assert.ok(bollards.length >= 4, 'bollards along the quay: ' + bollards.length);
  for (const speed of [PLAYER.walk, PLAYER.sprint]) {
    for (const b of bollards) {
      const body = { x: b.x, y: b.y + b.h, z: b.z, vx: 0, vy: 0, vz: 0, radius: PLAYER.radius, height: PLAYER.height, onGround: true };
      assert.equal(overlapsAny(body, cols), false, 'standing on the bollard at ' + b.x);
      let north = Infinity;
      for (let i = 0; i < 120 * 5; i++) {
        body.vx = 0; body.vz = -speed;
        if (body.onGround) { body.vy = PLAYER.jump; body.onGround = false; }
        stepBody(body, 1 / 120, cols, { gravity: PLAYER.gravity, stepHeight: 0.46 });
        north = Math.min(north, body.z - body.radius);
      }
      assert.ok(north >= -35 - 1e-6, 'port: from the bollard at ' + b.x + ' at ' + speed + ' m/s the body reached z ' + north.toFixed(2) +
        ' and ended at ' + [body.x, body.y, body.z].map((n) => n.toFixed(2)));
    }
  }
});

test('mapgen: at least 6 buildings with doors that open into a reachable inside', () => {
  for (const id of NEW) {
    const { L, cols, nav, reach } = world(id);
    const withDoors = L.buildings.filter((b) => b.doors.length > 0);
    assert.ok(withDoors.length >= 6, id + ': ' + withDoors.length + ' buildings with doors');
    for (const b of withDoors) {
      const x0 = b.cx - b.w / 2, x1 = b.cx + b.w / 2, z0 = b.cz - b.d / 2, z1 = b.cz + b.d / 2;
      for (const dr of b.doors) {
        assert.ok(dr.width >= 1.8 && dr.height >= 2.2, id + ' door too small');
        // the middle of the doorway at waist height is free, and one step inside is reachable
        const p = { n: [dr.at, z0 + b.thick / 2], s: [dr.at, z1 - b.thick / 2], w: [x0 + b.thick / 2, dr.at], e: [x1 - b.thick / 2, dr.at] }[dr.side];
        const into = { n: [0, 1.4], s: [0, -1.4], w: [1.4, 0], e: [-1.4, 0] }[dr.side];
        const blocked = cols.some((c) => p[0] > c.minX && p[0] < c.maxX && p[1] > c.minZ && p[1] < c.maxZ && c.minY < 1 && c.maxY > 1);
        assert.equal(blocked, false, id + ': the door at ' + p + ' is walled up');
        assert.ok(at(nav, reach, p[0] + into[0], p[1] + into[1]), id + ': cannot walk in through the door at ' + p);
      }
    }
  }
});

test('mapgen: a height on every map, climbed on foot by steps of at most 0.45 m', () => {
  for (const id of NEW) {
    const { L, cols, nav, reach } = world(id);
    const stairs = L.pieces.filter((p) => p.type === 'stairs');
    assert.ok(stairs.length >= 1 && L.vantage.length >= 1, id + ': nothing to climb');
    let climbed = 0;
    for (const st of stairs) {
      const steps = PIECE_SHAPES.stairs(st).sort((a, b) => a.maxY - b.maxY);
      let prev = st.y || 0;
      for (const c of steps) { assert.ok(c.maxY - prev <= 0.45 + 1e-9, id + ': a step of ' + (c.maxY - prev).toFixed(2) + ' m'); prev = c.maxY; }
      const top = prev, dx = Math.sin(st.yaw), dz = Math.cos(st.yaw);
      const v = L.vantage.find((q) => Math.abs(q.y - top) < 0.05 && Math.hypot(q.x - (st.x + dx * st.d / 2), q.z - (st.z + dz * st.d / 2)) < 2.5);
      assert.ok(v, id + ': the stairs at ' + st.x + ', ' + st.z + ' lead to no vantage point');
      // walk from the foot of the stairs straight to the vantage point
      const foot = { x: st.x - dx * (st.d / 2 + 1), z: st.z - dz * (st.d / 2 + 1) };
      assert.ok(at(nav, reach, foot.x, foot.z), id + ': the foot of the stairs is out of reach');
      const body = { x: foot.x, y: 0, z: foot.z, vx: 0, vy: 0, vz: 0, radius: PLAYER.radius, height: PLAYER.height, onGround: true };
      for (let i = 0; i < 600; i++) {
        const ex = v.x - body.x, ez = v.z - body.z, d = Math.hypot(ex, ez);
        if (d < 0.1) break;
        body.vx = (ex / d) * Math.min(PLAYER.walk, d * 60); body.vz = (ez / d) * Math.min(PLAYER.walk, d * 60);
        stepBody(body, 1 / 60, cols);
      }
      assert.ok(Math.hypot(v.x - body.x, v.z - body.z) < 0.3 && Math.abs(body.y - v.y) < 0.05,
        id + ': walking up ended at ' + [body.x, body.y, body.z].map((n) => n.toFixed(2)) + ' instead of ' + [v.x, v.y, v.z]);
      assert.ok(v.y >= 2.4, id + ': a height of ' + v.y);
      climbed++;
    }
    assert.ok(climbed >= 1, id);
  }
});

test('mapgen: one to three rider loops over 30 m, inside 44 m, 0.8 m from every collider above 0.42 m', () => {
  for (const id of NEW) {
    const { L, cols, routes } = world(id);
    assert.ok(L.routes.length >= 1 && L.routes.length <= 3, id + ': ' + L.routes.length + ' loops');
    assert.equal(new Set(L.routes.map((r) => r.id)).size, L.routes.length, id + ' loop ids');
    for (const r of routes) {
      assert.ok(r.length > 30, id + '/' + r.id + ': ' + r.length.toFixed(1) + ' m');
      for (let s = 0; s < r.length; s += 0.5) {
        const p = r.sample(s);
        assert.ok(Math.abs(p.x) < 44 && Math.abs(p.z) < 44, id + '/' + r.id + ' leaves the map at s = ' + s);
      }
      const gap = routeClearance(r, cols, 0.5);
      assert.ok(gap >= 0.8, id + '/' + r.id + ': ' + gap.toFixed(3) + ' m');
    }
  }
});

test('mapgen: crates, barrels and supplies stand neither in walls nor on the loops, and can be reached', () => {
  for (const id of NEW) {
    const { L, cols, nav, reach, routes } = world(id);
    assert.ok(L.crates.length >= 12, id + ': ' + L.crates.length + ' crates');
    assert.ok(L.barrels.length >= 6, id + ': ' + L.barrels.length + ' barrels');
    assert.ok(L.pickups.length >= 8, id + ': ' + L.pickups.length + ' pickups');
    assert.ok(L.pickups.some((p) => p.type === 'ammo') && L.pickups.some((p) => p.type === 'health'), id);
    const things = [
      ...L.crates.map((c) => ({ ...c, r: c.size * 0.7, what: 'crate' })),
      ...L.barrels.map((b) => ({ ...b, r: 0.4, what: 'barrel' })),
      ...L.pickups.map((p) => ({ ...p, r: 0.4, what: 'pickup' })),
    ];
    for (const t of things) {
      const where = id + ' ' + t.what + ' at ' + t.x + ', ' + t.z;
      assert.ok(Math.abs(t.x) <= HALF - 1.5 && Math.abs(t.z) <= HALF - 1.5, where + ' is off the map');
      assert.equal(inWall(cols, t.x, t.z, t.r), false, where + ' is in a wall');
      assert.equal(onRoute(t.x, t.z, t.r + ROUTE_KEEP_CLEAR, routes), false, where + ' is on a loop');
      assert.ok(Math.hypot(t.x - L.playerStart.x, t.z - L.playerStart.z) >= 4, where + ' is on the start');
      assert.ok(at(nav, reach, t.x, t.z) || t.what === 'crate' || t.what === 'barrel', where + ' cannot be reached');
    }
    for (let i = 0; i < things.length; i++) {
      for (let j = i + 1; j < things.length; j++) {
        const a = things[i], b = things[j];
        assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= a.r + b.r, id + ': ' + a.what + ' and ' + b.what + ' overlap at ' + a.x + ', ' + a.z);
      }
    }
    // with the crates and barrels standing, every spawn point and supply is still reachable
    const all = navOf([
      ...cols,
      ...L.crates.map((c) => ({ minX: c.x - c.size / 2, maxX: c.x + c.size / 2, minY: 0, maxY: c.size, minZ: c.z - c.size / 2, maxZ: c.z + c.size / 2, solid: true })),
      ...L.barrels.map((b) => ({ minX: b.x - 0.3, maxX: b.x + 0.3, minY: 0, maxY: 0.9, minZ: b.z - 0.3, maxZ: b.z + 0.3, solid: true })),
    ]);
    const reach2 = all.reachableFrom(L.playerStart.x, L.playerStart.z);
    for (const p of [...L.spawns, ...L.pickups]) assert.ok(at(all, reach2, p.x, p.z), id + ': crates cut off ' + p.x + ', ' + p.z);
  }
});

test('mapgen: lamps on every map, at least 8 on the night map; fires stand on the map', () => {
  for (const id of NEW) {
    const L = generateLayout(id);
    assert.ok(L.lamps.length >= 2, id + ': ' + L.lamps.length + ' lamps');
    for (const l of L.lamps) {
      assert.ok(Number.isFinite(l.x) && Number.isFinite(l.z) && l.y > 2 && Number.isInteger(l.color), id + ' lamp');
      assert.ok(Math.abs(l.x) < HALF && Math.abs(l.z) < HALF, id + ' lamp off the map');
    }
    for (const f of L.fires) assert.ok(Math.abs(f.x) < HALF && Math.abs(f.z) < HALF && f.s > 0, id + ' fire');
  }
  assert.ok(generateLayout('night').lamps.length >= 8, 'night: ' + generateLayout('night').lamps.length);
});

test('mapgen: every piece has a type from the closed list, and every type has a collision shape', () => {
  for (const type of PIECE_TYPES) {
    assert.equal(typeof PIECE_SHAPES[type], 'function', type);
    const boxes = PIECE_SHAPES[type]({ type, x: 3, z: -2, y: 0, yaw: Math.PI / 2, w: 4, h: 3.4, d: 6 });
    assert.ok(Array.isArray(boxes), type);
    for (const c of boxes) assert.ok(c.maxX > c.minX && c.maxY > c.minY && c.maxZ > c.minZ && c.solid !== undefined, type + ' box');
  }
  for (const id of NEW) {
    for (const p of generateLayout(id).pieces) {
      assert.ok(PIECE_TYPES.includes(p.type), id + ': unknown piece ' + p.type);
      for (const k of ['x', 'z', 'y', 'yaw', 'w', 'h', 'd']) assert.ok(Number.isFinite(p[k]), id + ' ' + p.type + '.' + k);
    }
  }
});

test('mapgen: a quarter turn swaps the footprint of a piece, half a turn keeps it', () => {
  const box = (yaw) => PIECE_SHAPES.container({ type: 'container', x: 10, z: 5, y: 0, yaw, w: 6, h: 2.6, d: 2 })[0];
  const a = box(0), b = box(Math.PI / 2), c = box(Math.PI);
  assert.deepEqual([a.minX, a.maxX, a.minZ, a.maxZ], [7, 13, 4, 6]);
  assert.deepEqual([b.minX, b.maxX, b.minZ, b.maxZ], [9, 11, 2, 8]);
  assert.deepEqual([c.minX, c.maxX, c.minZ, c.maxZ], [7, 13, 4, 6]);
});

test('mapgen: a schema for the shop card of every map, the block from its hand-built table', () => {
  for (const id of MAP_IDS) {
    const s = mapSchema(id);
    assert.equal(s.half, 45, id);
    assert.ok(s.buildings.length >= 6, id + ' buildings');
    assert.ok(s.roads.length >= 1, id + ' roads');
    assert.ok(s.routes.length >= 1, id + ' routes');
    for (const r of [...s.buildings, ...s.roads]) assert.ok(r.x1 > r.x0 && r.z1 > r.z0, id + ' rect');
    for (const line of s.routes) for (const p of line) assert.ok(p.length === 2 && Math.abs(p[0]) < 45 && Math.abs(p[1]) < 45, id + ' route point');
  }
  const block = mapSchema('block');
  assert.equal(block.buildings.length, 10);
  assert.equal(block.roads.length, 2);
  assert.equal(block.routes.length, ROUTES.length);
  assert.ok(block.buildings.some((b) => b.x0 === -38 && b.x1 === -16 && b.z0 === -36 && b.z1 === -20), 'the big house in the north west');
  assert.deepEqual(mapSchema('port').buildings.length >= generateLayout('port').buildings.length, true);
});

// ---- wave 17 (G02): the box of a car or bus piece is the box of the model that stands on it
import { colliderOf, cabinBoxOf, footprintOf, vehicleOf, pickVehicle, placeOf } from '../../src/core/fleet.js';

const QUARTER = Math.PI / 2;
const VEHICLES = (L) => L.pieces.map((p, i) => ({ p, i })).filter(({ p }) => p.type === 'car' || p.type === 'bus');

test('mapgen: a car or bus piece with a model is boxed by colliderOf, a quarter turn swaps the sides, 0.9 m high', () => {
  for (const type of ['car', 'bus']) {
    for (const id of type === 'car' ? ['model3', 'cyberroadster', 'roadster08'] : ['cyberbus']) {
      for (let q = 0; q < 4; q++) {
        const p = { type, x: 3, z: -2, y: 0, yaw: q * QUARTER, w: type === 'car' ? 4.3 : 11, h: type === 'car' ? 1.45 : 3, d: type === 'car' ? 1.8 : 2.5, model: id };
        const [box, ...more] = PIECE_SHAPES[type](p);
        const c = colliderOf(id, p.yaw);
        assert.equal(more.length, 0, type);
        near(box.maxX - box.minX, c.sx, 1e-9, id + ' sx at ' + q);
        near(box.maxZ - box.minZ, c.sz, 1e-9, id + ' sz at ' + q);
        near((box.minX + box.maxX) / 2, 3, 1e-9);
        near((box.minZ + box.maxZ) / 2, -2, 1e-9);
        if (type === 'car') { near(box.minY, 0, 1e-9); near(box.maxY, 0.9, 1e-9); } else { near(box.minY, 0.35, 1e-9); near(box.maxY, 3, 1e-9); }
      }
    }
  }
  // the model is longer than the old box of 4.3 x 1.8: the long side of a model3 is 4.72 m along its nose
  const along = PIECE_SHAPES.car({ type: 'car', x: 0, z: 0, y: 0, yaw: 0, w: 4.3, h: 1.45, d: 1.8, model: 'model3' })[0];
  near(along.maxX - along.minX, 4.72, 1e-9);
});

test('mapgen: a car piece without a model keeps the box of its own size', () => {
  const car = PIECE_SHAPES.car({ type: 'car', x: 0, z: 0, y: 0, yaw: QUARTER, w: 4.3, h: 1.45, d: 1.8 })[0];
  near(car.maxX - car.minX, 1.8, 1e-9); near(car.maxZ - car.minZ, 4.3, 1e-9); near(car.maxY, 0.9, 1e-9);
  const bus = PIECE_SHAPES.bus({ type: 'bus', x: 0, z: 0, y: 0, yaw: 0, w: 11, h: 3, d: 2.5 })[0];
  near(bus.maxX - bus.minX, 11, 1e-9); near(bus.minY, 0.35, 1e-9);
});

test('mapgen: every car and bus of the nine maps names its model, and the collider in the layout is that model\'s box', () => {
  let count = 0;
  for (const id of NEW) {
    const { L, cols } = world(id);
    for (const { p, i } of VEHICLES(L)) {
      assert.ok(vehicleOf(p.model), `${id}: the ${p.type} at ${p.x}, ${p.z} has no model (${p.model})`);
      const boxes = cols.filter((c) => c.part === 'piece' && c.ref === i && !c.bulletOnly);
      assert.equal(boxes.length, 1, id + ' boxes of ' + p.type);
      // wave 18: a car has its cabin above that box (a box only for bullets), a bus is boxed to its roof already
      assert.equal(cols.filter((c) => c.part === 'piece' && c.ref === i && c.bulletOnly).length, p.type === 'car' ? 1 : 0, id + ' cabin boxes of ' + p.type);
      const c = colliderOf(p.model, p.yaw), b = boxes[0];
      near(b.maxX - b.minX, c.sx, 1e-6, `${id} ${p.model} sx`); near(b.maxZ - b.minZ, c.sz, 1e-6, `${id} ${p.model} sz`);
      const f = footprintOf(p.model);
      near(p.w, f.length, 1e-9); near(p.d, f.width, 1e-9);   // the piece says the same as its box
      count++;
    }
  }
  assert.equal(count, 33, 'cars and buses on the nine maps');
});

/** The source files of src/ and tools/ (as 'src/core/mapgen.js') whose text matches re: where a rule or a formula is written. */
function sourcesWith(re) {
  const found = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const at = new URL(e.name + (e.isDirectory() ? '/' : ''), dir);
      if (e.isDirectory()) walk(at);
      else if (/\.(m?js)$/.test(e.name) && re.test(fs.readFileSync(at, 'utf8'))) found.push(at.pathname.replace(/^.*\/(src|tools)\//, '$1/'));
    }
  };
  walk(new URL('../../src/', import.meta.url)); walk(new URL('../../tools/', import.meta.url));
  return found;
}

// Pin of the old formula: the seed of a piece as wave 15 wrote it. The layout, the world layer's tarpaulin, flip and paint
// of a vehicle and the cost tool all take it from pieceSeed; this copy stays here to catch a change of the numbers.
const OLD_PIECE_SEED = (p, i) => Math.round(p.x * 10) * 31 + Math.round(p.z * 10) * 17 + i;

test('mapgen: pieceSeed is the formula of the old layouts, and it is written once: the world layer and the tools take it from here', () => {
  for (const [x, z, i] of [[0, 0, 0], [3.4, -9, 5], [-12.25, 7.75, 31], [31.5, 15.5, 0], [-0.04, 0.06, 2]]) {
    assert.equal(pieceSeed({ x, z }, i), OLD_PIECE_SEED({ x, z }, i), `${x}, ${z}, ${i}`);
  }
  // a second copy of the formula in src/ or tools/ drifts when one of them is retuned: the places that need the seed of a
  // spot import pieceSeed (level.js: spotSeed = pieceSeed({x, z}, 0); tools/fleet-stats.mjs: pieceSeed(p, i))
  assert.deepEqual(sourcesWith(/\*\s*10\)\s*\*\s*31\b/), ['src/core/mapgen.js']);
});

test('mapgen: the turn of a yaw to its nearest quarter is written once (quarterOf of core/fleet.js): the layout and the world layer import it', () => {
  // mapgen.js and world/mapbuild.js each had a copy of (round(yaw / quarter) mod 4); one that is changed alone makes a box lie
  // one way and its drawing another at a yaw between two quarters
  assert.deepEqual(sourcesWith(/\)\s*%\s*4\)\s*\+\s*4\)\s*%\s*4/), ['src/core/fleet.js']);
});

test('mapgen: the places of spawns, pickups, crates and barrels are as many as before the boxes of the models, and the bonfires too but one: the port has 3, it had 2', () => {
  // recorded from the code of commit 447faef (wave 16) by laying the nine maps; the release notes of 1.7.0 say the same
  const FIRES = { port: 3, factory: 1, oldtown: 1, railyard: 1, airfield: 2, winter: 1, night: 4, desert: 1, construction: 1 };
  assert.deepEqual(Object.keys(FIRES), NEW);
  for (const id of NEW) {
    const { L } = world(id);
    assert.deepEqual([L.spawns.length, L.pickups.length, L.crates.length, L.barrels.length, L.fires.length], [24, 10, 30, 16, FIRES[id]], id);
  }
});

test('mapgen: the box of a car or bus piece follows the nearest quarter of its yaw, with a model or without, and a yaw that is no number is refused', () => {
  // 0.6 and -0.6 rad are 34 degrees: the nearest quarter is 0, so the nose is along x. |sin yaw| < 0.5 used to put the
  // model's box across at that yaw while the old box and the footprint of the piece (lbox, pieceRect) lay along.
  for (const yaw of [0.6, -0.6, Math.PI - 0.6, QUARTER + 0.6, -QUARTER - 0.6]) {
    const q = Math.round(yaw / QUARTER);
    const turned = { type: 'car', x: 3, z: -2, y: 0, w: 4.3, h: 1.45, d: 1.8 };
    const [bare] = PIECE_SHAPES.car({ ...turned, yaw }), [boxed] = PIECE_SHAPES.car({ ...turned, yaw, model: 'model3' });
    const c = colliderOf('model3', q * QUARTER);
    near(boxed.maxX - boxed.minX, c.sx, 1e-9, 'sx at ' + yaw); near(boxed.maxZ - boxed.minZ, c.sz, 1e-9, 'sz at ' + yaw);
    assert.equal(boxed.maxX - boxed.minX > boxed.maxZ - boxed.minZ, bare.maxX - bare.minX > bare.maxZ - bare.minZ, 'model and old box lie the same way at ' + yaw);
    assert.equal(boxed.maxX - boxed.minX > boxed.maxZ - boxed.minZ, q % 2 === 0, 'along x for an even quarter: ' + yaw);
  }
  for (const make of [() => PIECE_SHAPES.car({ type: 'car', x: 0, z: 0, y: 0, yaw: NaN, w: 4.3, h: 1.45, d: 1.8, model: 'model3' }),
    () => PIECE_SHAPES.car({ type: 'car', x: 0, z: 0, y: 0, yaw: NaN, w: 4.3, h: 1.45, d: 1.8 }),
    () => PIECE_SHAPES.water({ type: 'water', x: 0, z: 0, y: 0, yaw: Infinity, w: 40, h: 0.1, d: 10, wall: 1 })]) assert.throws(make, /yaw/);
});

// A vehicle stands as the model its seed picks among those that fit its place (pickVehicle at the place round the
// old 4.3 x 1.8 box, or 11 x 2.5 for a bus), as the world layer chose it before the layout did. One of the 33 had to
// give way: the cyberroadster of the factory's piece 30 would stand 0.26 m out of its place on each side, across a
// strip the riders' loops keep clear, so a smaller model of its class stands there.
const GAVE_WAY = { 'factory:30': { picked: 'cyberroadster', stands: 'roadster26' } };

test('mapgen: every vehicle stands as the model its seed picks, but the one that gave way for want of room', () => {
  const gave = [];
  for (const id of NEW) {
    const { L } = world(id);
    for (const { p, i } of VEHICLES(L)) {
      const place = p.type === 'bus' ? placeOf(11, 2.5) : placeOf(4.3, 1.8);
      const seed = OLD_PIECE_SEED(p, i);
      const picked = pickVehicle(p.type === 'bus' ? 'bus' : ['car', 'sport'], place.w, place.d, seed);
      if (p.model !== picked) gave.push([`${id}:${i}`, { picked, stands: p.model }]);
    }
  }
  assert.deepEqual(Object.fromEntries(gave), GAVE_WAY);
});

import fs from 'node:fs';
import crypto from 'node:crypto';

/** sha1 (16 hex digits) of a value as JSON. */
const digest = (v) => crypto.createHash('sha1').update(JSON.stringify(v)).digest('hex').slice(0, 16);

test('mapgen: the vehicles\' models move nothing the plan laid and spend none of its random numbers (pieces and plan as recorded)', () => {
  // The plan is a chain of draws from one generator: a single draw more or less anywhere changes everything laid after
  // it. So the pieces (a vehicle without the size its model gives it now) and all the rest of the plan stay as the code
  // before wave 17 laid them (tests/core/fixtures/layout-plan.json), whichever model stands on each car and bus.
  const golden = JSON.parse(fs.readFileSync(new URL('./fixtures/layout-plan.json', import.meta.url), 'utf8')).maps;
  assert.deepEqual(Object.keys(golden), NEW);
  for (const id of NEW) {
    const { L } = world(id), isVehicle = (p) => p.type === 'car' || p.type === 'bus';
    const got = {
      cars: L.pieces.filter((p) => p.type === 'car').length,
      buses: L.pieces.filter((p) => p.type === 'bus').length,
      pieces: digest(L.pieces.map((p) => (isVehicle(p) ? [p.type, p.x, p.z, p.y, p.yaw, p.h, p.kind] : [p.type, p.x, p.z, p.y, p.yaw, p.w, p.h, p.d, p.kind]))),
      plan: digest({ roads: L.roads, buildings: L.buildings, routes: L.routes, lamps: L.lamps, vantage: L.vantage, playerStart: L.playerStart, menuView: L.menuView, theme: L.theme.name }),
    };
    assert.deepEqual(got, golden[id], id);
  }
});

// ---- wave 18: the cabin box of a car piece (core/fleet cabinBoxOf), standing where the world layer draws the cabin

test('mapgen: noseYawOf is the nearest quarter of the yaw, and half a turn more for the odd seeds: the way the world layer turns a vehicle', () => {
  // 3, -2: the seed of piece number i is 30 * 31 - 20 * 17 + i = 590 + i, an even number for an even i
  const p = { x: 3, z: -2, yaw: QUARTER };
  assert.equal(pieceSeed(p, 0), 590);
  assert.equal(noseYawOf(p, 0), QUARTER, 'an even seed keeps the nose where the piece says');
  assert.equal(noseYawOf(p, 1), QUARTER + Math.PI, 'an odd one turns it the other way');
  assert.equal(noseYawOf({ x: 3, z: -2, yaw: 0.6 }, 2), 0, '34 degrees is the quarter 0');
  assert.equal(noseYawOf({ x: 3, z: -2 }, 0), 0, 'a piece without a yaw stands as yaw 0');
  // a negative seed that is odd turns the nose as well (the layers took `seed % 2` as a truth, -1 is one)
  assert.equal(pieceSeed({ x: -3, z: 2 }, 1), -589);
  assert.equal(noseYawOf({ x: -3, z: 2, yaw: 0 }, 1), Math.PI);
  assert.throws(() => noseYawOf({ x: 0, z: 0, yaw: NaN }, 0), /yaw/);
});

test('mapgen: a car piece with a model is boxed twice, the lower box and above it its cabin; a car without a model, a call without a number, a bus: once', () => {
  for (const id of ['model3', 'semi', 'cyberroadster', 'roadster08', 'cybertruck']) {
    for (let q = 0; q < 4; q++) {
      for (const i of [0, 1]) {
        const p = { type: 'car', x: 3, z: -2, y: 0, yaw: q * QUARTER, w: 4.3, h: 1.45, d: 1.8, model: id };
        const [low, top, ...more] = PIECE_SHAPES.car(p, i);
        assert.equal(more.length, 0);
        assert.ok(!low.bulletOnly, 'the first is the box of the model, as it was');
        assert.equal(top.bulletOnly, true, 'the second is only for bullets and the eye');
        assert.equal(top.kind, 'metal');
        const k = cabinBoxOf(id, noseYawOf(p, i));
        near(top.maxX - top.minX, k.sx, 1e-9, id + ' sx'); near(top.maxZ - top.minZ, k.sz, 1e-9, id + ' sz');
        near((top.minX + top.maxX) / 2, 3 + k.ox, 1e-9, `${id} q${q} i${i}: the middle of the cabin along x`);
        near((top.minZ + top.maxZ) / 2, -2 + k.oz, 1e-9, `${id} q${q} i${i}: and along z`);
        near(top.minY, low.maxY, 1e-9, 'it stands on the lower box'); near(top.maxY, k.y1, 1e-9, 'up to the roof');
        assert.ok(top.minX >= low.minX - 1e-9 && top.maxX <= low.maxX + 1e-9 && top.minZ >= low.minZ - 1e-9 && top.maxZ <= low.maxZ + 1e-9, 'inside the lower box along the ground');
      }
    }
  }
  const car = { type: 'car', x: 3, z: -2, y: 0, yaw: 0, w: 4.3, h: 1.45, d: 1.8 };
  assert.equal(PIECE_SHAPES.car({ ...car, model: 'model3' }).length, 1, 'called without the number of the piece: the lower box');
  assert.equal(PIECE_SHAPES.car(car, 3).length, 1, 'a car without a model');
  assert.equal(PIECE_SHAPES.bus({ type: 'bus', x: 0, z: 0, y: 0, yaw: 0, w: 11, h: 3, d: 2.5, model: 'cyberbus' }, 3).length, 1, 'a bus is a box to its roof');
  assert.throws(() => PIECE_SHAPES.car({ ...car, yaw: NaN, model: 'model3' }, 0), /yaw/);
});

test('mapgen: the layouts carry the cabin of every car, and the grid of the bots and the cover points are those without it', () => {
  let cabins = 0;
  for (const id of NEW) {
    const { L, cols } = world(id), lower = cols.filter((c) => !c.bulletOnly);
    const top = cols.filter((c) => c.bulletOnly);
    assert.equal(top.length, L.pieces.filter((p) => p.type === 'car').length, id + ': a cabin for each car');
    for (const t of top) { assert.equal(t.part, 'piece'); assert.equal(L.pieces[t.ref].type, 'car'); }
    cabins += top.length;
    for (const [cell, margin] of [[0.5, 0.4], [1, 0.45]]) {
      const a = new NavGrid(HALF, cell, margin), b = new NavGrid(HALF, cell, margin);
      for (const c of cols) a.addBox(c);
      for (const c of lower) b.addBox(c);
      assert.deepEqual(Array.from(a.count), Array.from(b.count), `${id}: the grid of ${cell} m cells is the grid without the cabins, cell for cell`);
      if (cell === 1) assert.deepEqual(generateCoverPoints(cols, a), generateCoverPoints(lower, b), id + ': the cover points are the same');
    }
  }
  assert.ok(cabins >= 20, 'cars on the nine maps carry cabins: ' + cabins);
});

// the state of a vehicle piece, by where it stands, its look and what burns near it (core/mapgen vehicleLook, which the world layer and tools/fleet-stats.mjs both ask)
test('mapgen: vehicleLook says burnt for a fire, wrecked for scorched metal and for a fourth of the others by their seed, parked for the rest, a tarpaulin on every third of those', () => {
  const at = (x, z, kind, type = 'car') => ({ type, x, z, y: 0, yaw: 0, w: 4.7, h: 1.45, d: 1.9, kind, model: type === 'bus' ? 'cyberbus' : 'model3' });
  // the seed of (10, 10) number i is 31 * 100 + 17 * 100 + i = 4800 + i: its size is 0, 1, 2, 3 of 4 for i = 0, 1, 2, 3 and again
  const whole = (i, kind = 'metalGray', type = 'car', fires = []) => vehicleLook(at(10, 10, kind, type), i, fires);
  assert.equal(pieceSeed(at(10, 10), 1), 4801);
  // fire first: burnt, charred paint (none named), no tarpaulin, even where the metal is scorched too
  const fire = vehicleLook(at(10, 10, 'metalChar'), 3, [{ x: 10.1, z: 9.9 }]);
  assert.deepEqual([fire.state, fire.paint, fire.tarp], ['burnt', undefined, 0]);
  assert.equal(vehicleLook(at(10, 10, 'metalGray'), 7, [{ x: 10.5, z: 10 }]).state, 'wrecked', 'a fire half a metre off is not on it: the piece is judged by its seed (4807)');
  assert.equal(vehicleLook(at(10, 10, 'metalGray'), 7, [{ x: 10.1, z: 10 }]).state, 'burnt');
  // scorched metal without a fire: wrecked, with a paint of its own and no tarpaulin, whatever its number and seed
  for (const i of [1, 2, 3, 6]) {
    const char = whole(i, 'metalChar');
    assert.equal(char.state, 'wrecked', 'i = ' + i);
    assert.equal(char.tarp, 0);
    assert.ok(vehicleOf('model3').look.paints.includes(char.paint), 'a paint the model comes in: ' + char.paint);
  }
  // a whole one: a fourth of them, those of 3 in 4 by the size of the seed, is wrecked, and then it is no whole car to have a tarpaulin
  const states = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => [i, pieceSeed(at(10, 10), i) % 4, whole(i).state, whole(i).tarp > 0]);
  assert.deepEqual(states, [
    [1, 1, 'parked', false], [2, 2, 'parked', false], [3, 3, 'wrecked', false], [4, 0, 'parked', false],
    [5, 1, 'parked', false], [6, 2, 'parked', true], [7, 3, 'wrecked', false], [8, 0, 'parked', false],
  ]);
  const tarped = whole(6);
  assert.ok(tarped.tarp >= 1 && tarped.tarp <= 4, 'i = 6: a fabric of the four');
  assert.equal(tarped.tarp, 1 + Math.abs(pieceSeed(at(10, 10), 6)) % 4, 'the fabric of a tarpaulin is what it was: by the size of the seed');
  // a negative seed is counted by its size, as the tarpaulin's fabric is: -4799 is 3 of 4 (JavaScript says -3 for -4799 % 4)
  assert.equal(pieceSeed(at(-10, -10), 1), -4799);
  assert.equal(vehicleLook(at(-10, -10, 'metalGray'), 1, []).state, 'wrecked', '-4799: size 4799, 3 of 4');
  assert.equal(pieceSeed(at(-10, -10), 3), -4797);
  assert.deepEqual([vehicleLook(at(-10, -10, 'metalGray'), 3, []).state, vehicleLook(at(-10, -10, 'metalGray'), 3, []).tarp > 0], ['parked', true], '-4797: size 4797, 1 of 4, i = 3 under a tarpaulin');
  assert.equal(vehicleLook(at(-10, -10, 'metalGray'), 4, []).state, 'parked', '-4796: size 4796, 0 of 4');
  // the bus has no tarpaulin, the others the same rule; a paint the piece names when the model comes in it, else the seed's
  const bus = whole(6, 'metalGray', 'bus');
  assert.deepEqual([bus.state, bus.tarp], ['parked', 0]);
  assert.equal(whole(3, 'metalGray', 'bus').state, 'wrecked', 'a bus too: 4803 is 3 of 4');
  const red = vehicleLook({ ...at(10, 10, 'metalRed'), model: 'model3' }, 2, []);
  assert.equal(red.paint, 'red');
  const yellowSport = vehicleLook({ ...at(10, 10, 'metalYellow'), model: 'roadster08' }, 2, []);
  assert.equal(yellowSport.paint, 'white', 'metalYellow is white');
  assert.equal(vehicleLook({ ...at(10, 10, 'metalRed'), model: 'cyberroadster' }, 2, []).paint, 'teal', 'a model that does not come in red: its own');
  // the placement: where it stands, the nose of noseYawOf, the seed of the piece
  const look = vehicleLook({ ...at(10, 10, 'metalGray'), yaw: QUARTER, y: 0.5 }, 1, []);
  assert.deepEqual([look.id, look.x, look.y, look.z, look.seed, look.yaw], ['model3', 10, 0.5, 10, 4801, QUARTER + Math.PI]);
  assert.equal(vehicleLook({ ...at(10, 10, 'metalGray'), model: undefined }, 1, []), null, 'no model: the world layer draws the box');
});

test('mapgen: on the nine maps every fire is a burnt car, scorched metal is wrecked, and a wreck stands on five of the maps', () => {
  // recorded by laying the nine maps: 33 vehicles, 12 of them on fire (the same twelve that burnt out before), 11 wrecked (5 of scorched
  // metal with no fire, 6 whole ones by their seed), 10 whole, 4 of those under a tarpaulin (it was 7: three of the covered ones are wrecks now)
  let burnt = 0, wrecked = 0, parked = 0, tarp = 0;
  const maps = [];
  for (const id of NEW) {
    const { L } = world(id);
    const looks = VEHICLES(L).map(({ p, i }) => vehicleLook(p, i, L.fires));
    burnt += looks.filter((l) => l.state === 'burnt').length; wrecked += looks.filter((l) => l.state === 'wrecked').length;
    parked += looks.filter((l) => l.state === 'parked').length; tarp += looks.filter((l) => l.tarp).length;
    if (looks.some((l) => l.state === 'wrecked')) maps.push(id);
    for (const { p, i } of VEHICLES(L)) if (L.fires.some((f) => Math.abs(f.x - p.x) < 0.3 && Math.abs(f.z - p.z) < 0.3)) assert.equal(vehicleLook(p, i, L.fires).state, 'burnt', `${id} ${i}: on fire`);
  }
  assert.deepEqual([burnt, wrecked, parked, tarp], [12, 11, 10, 4]);
  assert.deepEqual(maps, ['port', 'factory', 'airfield', 'night', 'construction'], 'a wreck on five of the nine maps or more');
});
