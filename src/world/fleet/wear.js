// The wear of a vehicle: the lacquer, the dirt at the sills and arches and the scuffs of a whole one; the dents, the
// soot, the rust, the broken windows and the melted lamps of a burnt one. Wave 17, task 02.
//
// Two stages, because a model is built once and cached while a place has its own seed:
//   applyWear(car)                       in the cache, for every example of the model alike: the topology of a burnt
//                                        car (windows knocked out or left as sooty shards, lamps melted)
//   wearInstance(geometry, seed, o)      on the clone of an example, before it is placed (set.js buildVehicle): the lacquer,
//                                        dirt, scuffs, soot, rust and dents by the seed of the place
// Both work on the finished triangles and change no count: they move vertices and write colour, roughness and
// metalness. Nothing here makes a pane of glass (the glass paints go to the transparent batch of the model); the
// shards of a wreck are the opaque, sooty paint of their own.

import * as THREE from 'three';
import { clamp, lerp, smooth, vnoise } from './math.js';
import { C, CHAR, bodyPaint, burnt } from './surfaces.js';

const lin = (hex) => new THREE.Color(hex);
const DIRT = lin(0x3b3127), PRIMER = lin(0x73777a), RUST = lin(0x5c3319), ASH = lin(0x6b6762), BARE = lin(0x7f7d7a), MELT = lin(0x0b0a09);
const INSIDE = lin(C.charInside.color);

/** A deterministic stream 0..1 from a seed (a float: the seed of a place, x * 7.13 + z * 3.71). */
function rngOf(seed) {
  let a = (Math.round(Number(seed) * 1000) | 0) ^ 0x2545f491;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next(); next(); next();
  return next;
}
/** A hash of an integer, 0..1 (the same for the same number). */
function hash1(n) {
  let h = Math.imul(n | 0, 374761393) ^ 0x1b873593;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
/** Distance from the point (a, b) to the segment p-q (each [a, b]). */
function distSeg(a, b, p, q) {
  const dx = q[0] - p[0], dy = q[1] - p[1], l2 = dx * dx + dy * dy;
  const t = l2 < 1e-12 ? 0 : clamp(((a - p[0]) * dx + (b - p[1]) * dy) / l2, 0, 1);
  return Math.hypot(a - (p[0] + dx * t), b - (p[1] + dy * t));
}

// ============================================================================================== stage 1: the cache
/**
 * The wear the model shares in all its examples (the car being built, after addDetails and before the tarpaulin).
 * A whole car has none of it: its lacquer and dirt come by place, in wearInstance.
 */
export function applyWear(car) {
  if (!car.burnt) return;
  if (!car.far) breakGlass(car);       // the far level has no shell behind its windows: they are dark paint
  meltLamps(car);
}

const SHARD = lin(0x383d41);
/**
 * Whether the pane of a wreck that has not burnt, at the station x (the middle of the cell), whose band starts at height y, on the side
 * (+1, -1), is knocked out: decided in coherent patches by the place on the car, so a window is gone here and stands there. The loft
 * (car.js) leaves a hole where it says yes and builds the pane where it says no; no shard is left behind. About half of the cells of
 * a model go (tests/tools/fleet-body.test.mjs holds each model to 30 to 70 %).
 */
export function paneBroken(xm, y, band, side) {
  return vnoise(xm * 2.9 + 11.3, y * 3.7 + band * 1.3, side < 0 ? 4.1 : 8.7) < BROKEN_BELOW;
}
const BROKEN_BELOW = 0.53;
/**
 * Whether the pane of a wreck at the station x (the middle of the cell), whose band starts at height y, on the side (+1, -1), is left in its
 * frame: decided in coherent patches by the place on the car, so a pane is knocked out here and stands there. The loft (car.js) builds the
 * shell behind a window only where this says yes; breakGlass turns it round into a shard.
 */
export function paneKept(xm, y, band, side) {
  return vnoise(xm * 2.3 + 5.1, y * 3.1 + band, side < 0 ? 7.3 : 2.9) > 0.5;
}
/**
 * The windows of a wreck. The loft leaves holes where the glass was, and builds the inside of the shell behind a window only
 * where a pane is left (paneKept, in coherent patches by the place on the car: a pane is knocked out here and stands there),
 * facing the cabin. Those inner cells are turned round here to face out and painted dark and sooty: what is left of a pane is a
 * recessed, cracked piece (every triangle a little different in shade, calmly, a crack only glossier). No triangle is added or
 * taken away. Returns {cells, kept}: the glass cells of the model (car.glassCells) and the ones left.
 */
export function breakGlass(car) {
  const m = car.m, P = m.pos, N = m.nor, K = m.col, S = m.surf, xs = car.stations;
  if (!xs || xs.length < 2 || !car.def) return { cells: 0, kept: 0 };
  const sections = new Map(), cells = new Map();
  const sectionOf = (i) => {
    let s = sections.get(i);
    if (!s) { s = car.sectionAt((xs[i] + xs[i + 1]) / 2); sections.set(i, s); }
    return s;
  };
  const near = (a, b) => Math.abs(a - b) < 2e-5;
  let kept = 0;
  const tris = P.length / 9;
  for (let t = 0; t < tris; t++) {
    const o = t * 9;
    if (S[o] !== 0 || S[o + 1] !== 1 || S[o + 2] !== 0 || !near(K[o], INSIDE.r) || !near(K[o + 1], INSIDE.g) || !near(K[o + 2], INSIDE.b)) continue;   // not the inside of the shell
    // where the cell is on the outer surface: the middle of the triangle taken out along its (inward) normal by the 3 cm of the shell
    const x = (P[o] + P[o + 3] + P[o + 6]) / 3 - (N[o] + N[o + 3] + N[o + 6]) / 3 * 0.03, y = (P[o + 1] + P[o + 4] + P[o + 7]) / 3 - (N[o + 1] + N[o + 4] + N[o + 7]) / 3 * 0.03;
    const z = (P[o + 2] + P[o + 5] + P[o + 8]) / 3 - (N[o + 2] + N[o + 5] + N[o + 8]) / 3 * 0.03;
    let lo = 0, hi = xs.length - 2;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid - 1; }
    const sec = sectionOf(lo), xm = (xs[lo] + xs[lo + 1]) / 2;
    let band = -1, best = Infinity;
    for (let j = 0; j < sec.length - 1; j++) {
      const d = distSeg(Math.abs(z), y, sec[j], sec[j + 1]);
      if (d < best) { best = d; band = j; }
    }
    if (band < 1) continue;
    const was = car.paintAt(xm, band);
    if (was !== C.glass && was !== C.clear) continue;
    const key = lo * 64 + band * 2 + (z < 0 ? 1 : 0);
    let keep = cells.get(key);
    if (keep === undefined) {
      keep = paneKept(xm, sec[band][1], band, z < 0 ? -1 : 1);
      cells.set(key, keep);
      if (keep) kept++;
    }
    if (!keep) continue;
    // face out: swap two vertices, turn the normals round
    for (const arr of [P, N, K, S]) for (let k = 0; k < 3; k++) { const tmp = arr[o + 3 + k]; arr[o + 3 + k] = arr[o + 6 + k]; arr[o + 6 + k] = tmp; }
    for (let k = 0; k < 9; k++) N[o + k] = -N[o + k];
    // calm: every triangle a little different (within 13 % of the shade), a crack only a little glossier
    const a = hash1(t * 3 + 1), b = hash1(t * 3 + 2), crack = b < 0.16;
    const f = 0.87 + 0.26 * a;
    for (let v = 0; v < 3; v++) {
      const q = o + v * 3;
      K[q] = SHARD.r * f; K[q + 1] = SHARD.g * f; K[q + 2] = SHARD.b * f;
      S[q] = crack ? 0.7 : 0.4; S[q + 1] = crack ? 0.12 : 0.22; S[q + 2] = 0;
    }
  }
  return { cells: car.glassCells ?? cells.size, kept };
}

/**
 * The lamps of a wreck (the burnt paints of the head, tail and amber lamps and the housings): the plastic has run, so
 * it is glossy black-brown, swollen a few millimetres out of the body and sagged a little. They give no light
 * (burnt() has taken the glow). The same for every example.
 */
export function meltLamps(car) {
  const m = car.m, P = m.pos, N = m.nor, K = m.col, S = m.surf, n = P.length / 3;
  const kinds = [C.head, C.tail, C.amber, C.lamp].map((p) => burnt(p));
  for (let i = 0; i < n; i++) {
    const s = i * 3;
    if (S[s + 2] !== 0) continue;
    let hit = false;
    for (const q of kinds) if (Math.abs(S[s] - q.metal) < 1e-5 && Math.abs(S[s + 1] - q.rough) < 1e-5) { hit = true; break; }
    if (!hit) continue;
    const x = P[s], y = P[s + 1], z = P[s + 2], h = vnoise(x * 21, y * 21, z * 21);
    const out = 0.002 + 0.007 * h;
    P[s] += N[s] * out; P[s + 1] += N[s + 1] * out - 0.004 * h; P[s + 2] += N[s + 2] * out;
    K[s] = lerp(K[s], MELT.r, 0.92); K[s + 1] = lerp(K[s + 1], MELT.g, 0.92); K[s + 2] = lerp(K[s + 2], MELT.b, 0.92);   // the head lamp, white, burnt to the lighter soot of the palette, still ends dark
    S[s] = 0.12; S[s + 1] = 0.16 + 0.1 * h;
  }
}

// ======================================================================================= stage 2: the place's seed
const TEAL = bodyPaint('teal'), SHEET = { color: 0x6c7074, metal: 0.78, rough: 0.34 };
const linOf = (p) => { const c = lin(p.color); return { r: c.r, g: c.g, b: c.b, metal: p.metal, rough: p.rough }; };

/**
 * Wear a clone of the model's geometry for the place whose seed is given (call it on geometry.clone(), never on the
 * cached geometry). o: {state: 'parked'|'burnt', paint: the paint name of the example, id, wheelTris: the triangles
 * at the tail that are the wheels (left alone), arches: [{x, y, ra}] of the model}. The number of vertices does not
 * change; the wheels are not touched.
 *   whole:  the lacquer (roughness varies in patches, shinier on the roof and the bonnet, duller low down; metal flake
 *           in about half of the solid paints), dirt at the sills, the bumpers and round the arches, a few scuffs
 *           down to the primer at the bumper corners and the doors
 *   burnt:  rust low down and by the arches, soot on top, patches of ash and bare steel, and the dents: up to 4 cm
 *           pressed in towards the middle of the car, the normals following them
 *   wrecked (a wreck that has not burnt): the lacquer, dirt and scuffs of a whole car, twice the scuffs, and dents of 4 to 6 cm; no soot or rust.
 * o.also: other geometries of the same place (the panes of glass that are left in a wreck), dented with the same hollows by place,
 * so that a pane follows its frame in.
 */
export function wearInstance(geometry, seed, o = {}) {
  const A = geometry.attributes;
  const n = A.position.count - (o.wheelTris || 0) * 3;
  if (n <= 0) return geometry;
  const w = { P: A.position.array, N: A.normal.array, K: A.color.array, S: A.surf.array, n };
  const rnd = rngOf(seed), off = [rnd() * 70, rnd() * 70, rnd() * 70];
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = w.P[i * 3 + k]; if (v < box[k]) box[k] = v; if (v > box[k + 3]) box[k + 3] = v; }
  const extra = (o.also || []).map((g) => ({ g, P: g.attributes.position.array, N: g.attributes.normal.array, n: g.attributes.position.count }));
  if (o.state === 'burnt') { charred(w, rnd, off, box); dent(w, rnd, off, box, DENTS.burnt, extra); }
  else if (o.state === 'wrecked') { polish(w, rnd, off, box, o); dent(w, rnd, off, box, DENTS.wrecked, extra); }
  else polish(w, rnd, off, box, o);
  geometry.computeBoundingBox();
  for (const e of extra) e.g.computeBoundingBox();
  return geometry;
}

/** A soft patch: the ellipsoid (cx, cy, cz) with radii (rx, ry, rz); 1 at its middle, 0 outside. */
function patch(x, y, z, p) {
  const q = ((x - p[0]) / p[3]) ** 2 + ((y - p[1]) / p[4]) ** 2 + ((z - p[2]) / p[5]) ** 2;
  return q >= 1 ? 0 : (1 - q) * (1 - q);
}

/** The lacquer, the dirt and the scuffs of a whole car. */
function polish(w, rnd, off, box, o) {
  const { P, N, K, S, n } = w;
  const cand = [linOf(bodyPaint(o.paint))];
  if (o.id === 'cyberroadster') cand.push(linOf(TEAL), linOf(SHEET));
  // how much flake (solid paints only: some of them), and how dirty this one is
  const flake = cand[0].metal < 0.2 && rnd() < 0.5 ? 0.12 + rnd() * 0.14 : 0;
  const dirty = 0.3 + 0.7 * rnd();
  // scuffs: down to the primer at a bumper corner and on the doors, low
  const scuffs = [];
  const count = (o.state === 'wrecked' ? 7 : 3) + Math.floor(rnd() * 3), zmax = Math.max(box[5], -box[2]);       // a wreck is scraped twice as much
  for (let k = 0; k < count; k++) {
    const side = rnd() < 0.5 ? -1 : 1, ey = 0.28 + rnd() * 0.24;
    if (rnd() < 0.45) scuffs.push([rnd() < 0.5 ? box[0] : box[3], ey, side * zmax * (0.4 + rnd() * 0.4), 0.16 + rnd() * 0.1, 0.05 + rnd() * 0.05, 0.4]);
    else scuffs.push([lerp(box[0] + 0.8, box[3] - 0.8, rnd()), ey, side * zmax, 0.2 + rnd() * 0.25, 0.03 + rnd() * 0.05, 0.3]);
  }
  const arches = o.arches || [];
  for (let i = 0; i < n; i++) {
    const s = i * 3;
    if (S[s + 2] !== 0) continue;
    let c = null;
    for (const q of cand) if (Math.abs(S[s] - q.metal) < 1e-4 && Math.abs(S[s + 1] - q.rough) < 1e-4) { c = q; break; }
    if (!c) continue;
    const tol = 0.14 * Math.max(c.r, c.g, c.b, 0.04);
    if (Math.abs(K[s] - c.r) > tol || Math.abs(K[s + 1] - c.g) > tol || Math.abs(K[s + 2] - c.b) > tol) continue;   // another paint of the same finish
    const x = P[s], y = P[s + 1], z = P[s + 2], ny = N[s + 1];
    // the lacquer
    const g = 1 + (vnoise(x * 1.4 + off[0], y * 1.4 + off[1], z * 1.4 + off[2]) - 0.5) * 0.9;
    let rough = clamp(S[s + 1] * g * (ny > 0.6 ? 0.86 : y < 0.45 ? 1.14 : 1), 0.04, 1);
    let metal = c.metal + (flake ? flake * (0.55 + 0.9 * vnoise(x * 7 + off[1], y * 7 + off[2], z * 7 + off[0])) : (vnoise(x * 5 + off[2], y * 5, z * 5 + off[0]) - 0.5) * 0.08);
    // the dirt: low on the body, and round the arches
    let d = 1 - smooth(clamp((y - box[1] - 0.05) / 0.45, 0, 1));
    d *= 0.85;
    for (const a of arches) {
      const da = 1 - smooth(clamp((Math.hypot(x - a.x, y - a.y) - a.ra) / 0.2, 0, 1));
      if (da > d) d = da;
    }
    d = clamp(d * dirty * (0.55 + 0.9 * vnoise(x * 5 + off[1], y * 9 + off[0], z * 5 + off[2])), 0, 1);
    let r = K[s], gg = K[s + 1], b = K[s + 2];
    if (d > 0) {
      const t = d * 0.8;
      r = lerp(r, DIRT.r, t); gg = lerp(gg, DIRT.g, t); b = lerp(b, DIRT.b, t);
      rough = lerp(rough, 0.93, d); metal *= 1 - d * 0.9;
    }
    // the scuffs
    for (const p of scuffs) {
      const e = patch(x, y, z, p);
      if (e <= 0) continue;
      const t = e * 0.6;
      r = lerp(r, PRIMER.r, t); gg = lerp(gg, PRIMER.g, t); b = lerp(b, PRIMER.b, t);
      rough = lerp(rough, 0.6, e); metal = lerp(metal, 0.3, e);
    }
    K[s] = r; K[s + 1] = gg; K[s + 2] = b;
    S[s] = clamp(metal, 0, 0.92); S[s + 1] = rough;
  }
}

/** The soot, the rust, the ash and the bare steel of a burnt shell (the mottle of its paint stays under them). */
function charred(w, rnd, off, box) {
  const { P, N, K, S, n } = w;
  const near = (a, b) => Math.abs(a - b) < 1e-4;
  const ash = [], bare = [];
  const pick = (k, list) => { for (let q = 0; q < k; q++) list.push([lerp(box[0], box[3], rnd()), lerp(box[1] + 0.2, box[4], rnd()), lerp(box[2], box[5], rnd())]); };
  pick(2, ash); pick(3, bare);
  for (const p of ash) p.push(0.7 + rnd() * 0.6, 0.45 + rnd() * 0.3, 0.8 + rnd() * 0.5);
  for (const p of bare) p.push(0.25 + rnd() * 0.3, 0.06 + rnd() * 0.06, 0.3);
  for (let i = 0; i < n; i++) {
    const s = i * 3;
    if (!near(S[s], CHAR.metal) || !near(S[s + 1], CHAR.rough) || S[s + 2] !== 0) continue;
    const x = P[s], y = P[s + 1], z = P[s + 2], ny = N[s + 1];
    let r = K[s], g = K[s + 1], b = K[s + 2], metal = S[s], rough = S[s + 1];
    // rust: low down, in blotches
    const low = 1 - smooth(clamp((y - 0.2) / 0.7, 0, 1));
    const rust = smooth(clamp((vnoise(x * 2.6 + off[0], y * 3.4 + off[1], z * 2.6 + off[2]) - 0.42) / 0.3, 0, 1)) * (0.06 + 0.94 * low);
    if (rust > 0) {
      const t = rust * 0.75;
      r = lerp(r, RUST.r, t); g = lerp(g, RUST.g, t); b = lerp(b, RUST.b, t);
      metal = lerp(metal, 0.3, rust); rough = lerp(rough, 0.86, rust);
    }
    // soot: what faces up is blacker
    if (ny > 0) {
      const sk = 1 - 0.3 * clamp(ny, 0, 1) * (0.45 + 0.55 * vnoise(x * 1.7 + off[2], y * 1.7 + off[0], z * 1.7 + off[1]));
      r *= sk; g *= sk; b *= sk;
    }
    for (const p of ash) {
      const e = patch(x, y, z, p);
      if (e <= 0) continue;
      const t = e * 0.45;
      r = lerp(r, ASH.r, t); g = lerp(g, ASH.g, t); b = lerp(b, ASH.b, t);
      rough = lerp(rough, 0.97, e); metal = lerp(metal, 0.05, e);
    }
    for (const p of bare) {
      const e = patch(x, y, z, p);
      if (e <= 0) continue;
      const t = e * 0.55;
      r = lerp(r, BARE.r, t); g = lerp(g, BARE.g, t); b = lerp(b, BARE.b, t);
      rough = lerp(rough, 0.5, e); metal = lerp(metal, 0.55, e);
    }
    K[s] = r; K[s + 1] = g; K[s + 2] = b; S[s] = metal; S[s + 1] = rough;
  }
}

/** The deepest a dent of a burnt shell goes, metres. */
export const DENT_MAX = 0.04;
/** The deepest a dent of a wreck that has not burnt goes, metres: it was hit, not burnt down (wave 18). */
export const DENT_MAX_WRECKED = 0.06;
/**
 * The hollows of a place: how many (n and up to 3 more), how wide each is (r0 and a share of rSpan, metres), how deep (lo and a share of span)
 * and the deepest the sum of them may be. A wreck that was hit has more of them, wider and deeper.
 */
const DENTS = {
  burnt: { n: 8, r0: 0.2, rSpan: 0.42, lo: 0.014, span: 0.026, max: DENT_MAX },
  wrecked: { n: 12, r0: 0.25, rSpan: 0.45, lo: 0.03, span: 0.03, max: DENT_MAX_WRECKED },
};

/**
 * Dents: a handful of round, crinkled hollows pressed in towards the middle of the car (a point of its axis, so the
 * bounding box can only shrink). A dent is a function of the position alone, so vertices that share a place move
 * together and nothing tears. The normals are tilted by the slope of the depth, so the light sees the hollows.
 * spec: how deep (DENTS). extra: more sets of vertices {P, N, n} of the same place that the same hollows are pressed into.
 */
function dent(w, rnd, off, box, spec, extra = []) {
  const { P, N, n } = w;
  const count = spec.n + Math.floor(rnd() * 4), list = [];
  for (let k = 0; k < count; k++) {
    const i = Math.floor(rnd() * n) * 3;
    list.push([P[i], P[i + 1], P[i + 2], spec.r0 + rnd() * spec.rSpan, spec.lo + rnd() * spec.span]);
  }
  const depth = (x, y, z) => {
    let d = 0;
    for (const p of list) {
      const q = ((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) / (p[3] * p[3]);
      if (q < 1) d += p[4] * (1 - q) * (1 - q);
    }
    if (d <= 0) return 0;
    return Math.min(spec.max, d * (0.7 + 0.6 * vnoise(x * 14 + off[0], y * 14 + off[1], z * 14 + off[2])));
  };
  const xlo = box[0] * 0.4, xhi = box[3] * 0.4, ym = (box[1] + box[4]) / 2, e = 0.04;
  const press = (P, N, n) => {
    for (let i = 0; i < n; i++) {
      const s = i * 3, x = P[s], y = P[s + 1], z = P[s + 2];
      const d0 = depth(x, y, z);
      if (d0 < 1e-4) continue;
      // towards the axis of the car
      let dx = clamp(x, xlo, xhi) - x, dy = ym - y, dz = -z;
      const L = Math.hypot(dx, dy, dz) || 1;
      dx /= L; dy /= L; dz /= L;
      const nx = N[s], ny = N[s + 1], nz = N[s + 2];
      // the slope of the depth along two tangents of the surface
      let t1x = ny, t1y = -nx, t1z = 0, tl = Math.hypot(t1x, t1y);
      if (tl < 0.2) { t1x = 0; t1y = nz; t1z = -ny; tl = Math.hypot(t1y, t1z) || 1; }
      t1x /= tl; t1y /= tl; t1z /= tl;
      const t2x = ny * t1z - nz * t1y, t2y = nz * t1x - nx * t1z, t2z = nx * t1y - ny * t1x;
      const g1 = (depth(x + e * t1x, y + e * t1y, z + e * t1z) - depth(x - e * t1x, y - e * t1y, z - e * t1z)) / (2 * e);
      const g2 = (depth(x + e * t2x, y + e * t2y, z + e * t2z) - depth(x - e * t2x, y - e * t2y, z - e * t2z)) / (2 * e);
      const k = nx * dx + ny * dy + nz * dz > 0 ? -1 : 1;     // a normal that faces the inside (the inner shell, a shard) tilts the other way
      let mx = nx + k * (g1 * t1x + g2 * t2x), my = ny + k * (g1 * t1y + g2 * t2y), mz = nz + k * (g1 * t1z + g2 * t2z);
      const ml = Math.hypot(mx, my, mz) || 1;
      N[s] = mx / ml; N[s + 1] = my / ml; N[s + 2] = mz / ml;
      const d = Math.min(d0, 0.9 * L);
      P[s] = x + dx * d; P[s + 1] = y + dy * d; P[s + 2] = z + dz * d;
    }
  };
  for (const set of [{ P, N, n }, ...extra]) press(set.P, set.N, set.n);
}
