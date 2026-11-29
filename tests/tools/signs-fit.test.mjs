// The sheets on the walls (wave 18, task 02): the stencils and posters that addDetails hangs at eye level lie on a wall,
// and the lines on them are written inside their canvases. Before, "ОПАСНО · МИНЫ" hung across a doorway with its ends
// cut off by the texture: the wall was probed by one ray at the middle of a 1.9 m sheet, and the text was drawn at a
// fixed size whatever its width. Needs three.js (the maps are built), so it lives here and not in tests/core.
//
// Every map is built whole in Node with stand-ins for what a browser brings (the canvas of the decals, the texture
// sets, the renderer, the props that stand crates and barrels): its colliders are then the game's own. The sheets
// are caught as they are handed to World.quad by addDetails.
import * as THREE from 'three';
import { test, assert } from '../harness.mjs';
import { MAP_IDS } from '../../src/core/maps.js';
import { generateLayout } from '../../src/core/mapgen.js';
import { makeBox, raycast } from '../../src/core/collision.js';
import { World } from '../../src/world/level.js';
import { buildGenerated, MAP_SEEDS } from '../../src/world/mapbuild.js';
import { Props } from '../../src/world/props.js';
import { decorMaterials } from '../../src/world/details.js';

const GRID = 0.2;       // m between the points checked on a sheet
const REACH = 0.3;      // m: the ray starts this far in front of the sheet and looks into the wall
const TOL = 0.03;       // m: the wall's face is at most this far from the sheet's plane
const SIZES = { stencil: { max: 1.9, min: 0.9 }, poster: { max: 0.6, min: 0.4 } };   // widths, m

/** The standing-in game of a map built in Node: no canvas, no renderer, textures that are bare objects, props that only stand boxes. */
function stand() {
  const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
  const sets = {};
  const set = () => ({ map: new THREE.Texture(), normalMap: new THREE.Texture(), orm: new THREE.Texture() });
  const game = {
    gr: { scene: new THREE.Scene(), swapForAO() {} },
    textures: new Proxy({}, { get: (t, k) => (typeof k === 'string' ? (sets[k] ||= set()) : undefined) }),
    fx: { fire() {} },
    props: {
      crates: [], barrels: [],
      canPlace(x, z, r) { return Props.prototype.canPlace.call(this, x, z, r); },    // the game's own rule
      get world() { return game.world; },
      addCrate(x, z, size) { const b = makeBox(x, size / 2, z, size, size, size, { kind: 'wood', owner: this }); game.world.addCollider(b); this.crates.push(b); },
      addBarrel(x, z) { const b = makeBox(x, 0.45, z, 0.6, 0.9, 0.6, { kind: 'metal', owner: this }); game.world.addCollider(b); this.barrels.push(b); },
      spawnPickup() {},
    },
  };
  return { game, noop };
}

/** One map built whole, and the sheets addDetails hung on it: [{kind, cx, cy, cz, w, h, yaw, pitch, roll}]. */
function buildMap(id) {
  const { game, noop } = stand();
  const sheets = [];
  const keep = World.prototype.quad, limit = Error.stackTraceLimit;
  World.prototype.quad = function (mat, cx, cy, cz, w, h, yaw, pitch = 0, roll = 0) {
    // the sheets are the stencils and posters that addDetails hangs; not the billboard (5 m) and not what the pieces of a map draw
    const dm = this.dm;
    if (dm && w <= 2 && (dm.stencils.includes(mat) || dm.posters.includes(mat)) && /addDetails/.test(new Error().stack)) {
      sheets.push({ kind: dm.stencils.includes(mat) ? 'stencil' : 'poster', cx, cy, cz, w, h, yaw, pitch, roll });
    }
    return keep.call(this, mat, cx, cy, cz, w, h, yaw, pitch, roll);
  };
  const doc = globalThis.document, warn = console.warn;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => noop }) };
  console.warn = () => {};
  Error.stackTraceLimit = 30;
  try {
    const world = id === 'block' ? new World(game) : new World(game, { mapId: id, seed: MAP_SEEDS[id] });
    game.world = world;
    if (id === 'block') world.build(); else buildGenerated(world, generateLayout(id));
    return { world, sheets };
  } finally {
    World.prototype.quad = keep;
    Error.stackTraceLimit = limit;
    if (doc === undefined) delete globalThis.document; else globalThis.document = doc;
    console.warn = warn;
  }
}
const built = new Map();
const mapOf = (id) => { if (!built.has(id)) built.set(id, buildMap(id)); return built.get(id); };

/**
 * The points of a sheet that do not lie on a wall: a grid of 0.2 m over the sheet (its edges too, turned the way the
 * sheet is), a ray from 0.3 m in front of each point into the wall; the first collider it meets must have its face
 * within 3 cm of the sheet's plane and face the sheet.
 */
function offWall(world, s) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(s.pitch, s.yaw, s.roll, 'YXZ'));
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q), c = new THREE.Vector3(s.cx, s.cy, s.cz);
  const nu = Math.max(1, Math.ceil(s.w / GRID)), nv = Math.max(1, Math.ceil(s.h / GRID));
  const bad = [];
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const p = new THREE.Vector3((i / nu - 0.5) * s.w, (j / nv - 0.5) * s.h, 0).applyQuaternion(q).add(c);
      const hit = raycast(world.colliders, p.x + n.x * REACH, p.y + n.y * REACH, p.z + n.z * REACH, -n.x, -n.y, -n.z, 1, { noGround: true });
      const gap = hit ? hit.t - REACH : NaN;      // how far behind the sheet's plane the face is
      const facing = hit ? hit.nx * n.x + hit.ny * n.y + hit.nz * n.z : 0;
      if (!hit || !(Math.abs(gap) <= TOL) || facing < 0.99) bad.push({ x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), gap: hit ? +gap.toFixed(3) : null });
    }
  }
  return { bad, points: (nu + 1) * (nv + 1) };
}

for (const id of MAP_IDS) {
  test(`signs-fit: every stencil and poster of ${id === 'block' ? 'the block' : 'the map ' + id} lies on a wall`, () => {
    const { world, sheets } = mapOf(id);
    assert.ok(sheets.length >= 8, `the map has sheets at all (${sheets.length})`);
    const lines = [];
    for (const s of sheets) {
      const { bad, points } = offWall(world, s);
      if (bad.length) lines.push(`${s.kind} ${s.w.toFixed(2)} x ${s.h.toFixed(2)} at (${s.cx.toFixed(2)}, ${s.cy}, ${s.cz.toFixed(2)}): ${bad.length} of ${points} points off the wall, first ${JSON.stringify(bad[0])}`);
    }
    assert.deepEqual(lines, [], `${lines.length} of ${sheets.length} sheets hang in the air`);
  });
}

test('signs-fit: a sheet is a whole sheet or none: stencils 0.9 to 1.9 m wide, posters 0.4 to 0.6 m, never stretched', () => {
  for (const id of MAP_IDS) {
    for (const s of mapOf(id).sheets) {
      const z = SIZES[s.kind];
      assert.ok(s.w >= z.min - 1e-9 && s.w <= z.max + 1e-9, `${id} ${s.kind} ${s.w.toFixed(3)} m wide`);
      // the picture keeps its shape: height follows width (stencil 1.9 x 0.72, poster 0.6 x 0.9)
      const aspect = s.kind === 'stencil' ? 0.72 / 1.9 : 0.9 / 0.6;
      assert.ok(Math.abs(s.h / s.w - aspect) < 1e-6, `${id} ${s.kind} ${s.w.toFixed(3)} x ${s.h.toFixed(3)} is stretched`);
    }
  }
});

test('signs-fit: the block keeps most of its sheets, some of them narrower than before', () => {
  const { sheets } = mapOf('block');
  assert.ok(sheets.length >= 10, 'sheets left on the block: ' + sheets.length);
});

// ---- the lines are written inside their canvases

/** A canvas whose text is measured by a fixed rule (0.7 em a letter, wider than Arial Bold's capitals) and whose fillText is recorded. */
function measuredDocument(lines) {
  const em = 0.7;
  return {
    createElement() {
      const canvas = { width: 0, height: 0, style: {} };
      canvas.getContext = () => {
        const state = { font: '10px sans-serif', textAlign: 'start' };
        const px = () => Number(/(\d+(?:\.\d+)?)px/.exec(state.font)[1]);
        const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
        return new Proxy(state, {
          get(t, k) {
            if (k === 'measureText') return (s) => ({ width: s.length * px() * em });
            if (k === 'fillText') return (s, x) => lines.push({ text: s, x, align: state.textAlign, px: px(), width: s.length * px() * em, canvas: canvas.width });
            return k in t ? t[k] : noop;
          },
          set(t, k, v) { t[k] = v; return true; },
        });
      };
      return canvas;
    },
  };
}

test('signs-fit: every line of the stencils and posters is written inside its canvas, with room at both ends', () => {
  const lines = [], doc = globalThis.document;
  globalThis.document = measuredDocument(lines);
  try { decorMaterials({ rng: () => 0.5 }); } finally { if (doc === undefined) delete globalThis.document; else globalThis.document = doc; }
  assert.deepEqual(lines.map((l) => l.text).sort(), ['ВОЗНАГРАЖДЕНИЕ', 'ДЕРЖИСЬ', 'ИЩЕТ', 'ЛИМОНАД', 'ОПАСНО · МИНЫ', 'СЕКТОР 4', 'ЭВАКУАЦИЯ →']);
  for (const l of lines) {
    assert.equal(l.align, 'center', l.text);
    const from = l.x - l.width / 2, to = l.x + l.width / 2;
    assert.ok(from >= 4 && to <= l.canvas - 4, `"${l.text}" is ${l.width.toFixed(0)} px wide at ${l.px} px in a canvas of ${l.canvas} px (${from.toFixed(0)} to ${to.toFixed(0)})`);
  }
});
