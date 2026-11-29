// The builder of one model: the hull lofted from cross sections, the strips laid on it, the wheels and the
// small parts, then the geometry and the low hull for the shadow and occlusion passes. The panes of glass are
// built into a mesher of their own (this.g), the door mirrors into another (this.mir): finish() makes three
// things of them, the body with its wheels, the glass, and the proxy.

import * as THREE from 'three';
import { lerp, clamp, vnoise, curve, place, MIRROR, sub, cross } from './math.js';
import { C, CHAR, FAR_PANE, bodyPaint, burnt, unlit } from './surfaces.js';
import { footprintOf } from '../../core/fleet.js';
import { Mesher } from './mesher.js';
import { wheelMesher, buildWheel, buildWheelFar } from './wheels.js';
import { paneKept, paneBroken } from './wear.js';

/** How far the body may stand out of its ground plan, metres (the ground plan test of the task allows a centimetre). */
const FIT = 0.006;

/** The list of a wreck that has not burnt (radians): a roll across and a pitch along, about the height LEAN_ABOUT (m). A burnt one leans 0.012 and 0.008. */
const LEAN = { roll: 0.02, pitch: -0.01 };
const LEAN_ABOUT = 0.9;

/** The far level (wave 18, task 06): the stations of its hull are this far apart (the key stations of the builders stay), and a tarpaulin is cut in rows this far apart. */
export const FAR_STEP = 0.6;
const FAR_TARP_STEP = 0.45;

/** The glass of a door mirror: reflective and dark, but not a pane (the panes are C.glass and C.clear, which go to the glass geometry). */
const MIRROR_GLASS = { color: 0x5c646c, metal: 0.9, rough: 0.06 };

// ------------------------------------------------------------------------------------- sections
// A half section runs from the bottom centre out and up the side to the top centre: eleven points,
//   0 bottom centre, 1 bottom edge, 2 sill, 3 widest, 4 under the shoulder, 5 belt (shoulder top),
//   6 middle of the side glass, 7 foot of the rail, 8 top of the rail, 9 roof, 10 top centre.
// Bands between them: 0 floor, 1 sill, 2-4 lower body, 5-6 side glass, 7 rail or pillar, 8-9 roof.
// st: {yb bottom, yc belt, yt top, hw half width at the widest, ht half width at the top edge}.

/** A rounded body (the saloons, crossovers, roadsters, the tractor's cab). */
export function roundSection(st, k = {}) {
  const { yb, yc, yt, hw, ht } = st;
  const side = yc - yb, up = yt - yc;
  const sill = Math.min(k.sill ?? 0.07, side * 0.3), low = k.low ?? 0.55, tuck = k.tuck ?? 0.9;
  const belt = k.belt ?? 0.965, gm = k.glassMid ?? 0.55, bulge = k.bulge ?? 0.015, rail = k.rail ?? 0.05;
  const zb = hw * belt, zr = Math.min(zb, ht + 0.035);
  return [
    [0, yb],
    [hw * tuck, yb],
    [hw * 0.985, yb + sill],
    [hw, yb + side * low],
    [hw * 0.993, yc - Math.min(0.04, side * 0.1)],
    [zb, yc],
    [lerp(zb, zr, gm) + bulge * Math.max(0, Math.sign(up)), yc + up * gm],
    [zr, yt - Math.min(rail, Math.abs(up) * 0.25)],
    [ht, yt - Math.min(0.012, Math.abs(up) * 0.06)],
    [ht * 0.5, yt - Math.min(0.004, Math.abs(up) * 0.02)],
    [0, yt],
  ];
}

/** Flat planes and hard edges (the stainless customs, the van and the bus). */
export function flatSection(st, k = {}) {
  const { yb, yc, yt, hw, ht } = st;
  const side = yc - yb, up = yt - yc;
  const chamfer = Math.min(k.chamfer ?? 0.06, side * 0.25), lean = k.lean ?? 0, belt = k.belt ?? 0.99;
  const zb = hw * belt, zr = Math.min(zb, ht + 0.012);
  return [
    [0, yb],
    [hw - chamfer, yb],
    [hw, yb + chamfer],
    [hw - lean * 0.5, yb + side * 0.5],
    [hw - lean, yc - 0.012],
    [zb - lean, yc],
    [lerp(zb - lean, zr, 0.5), yc + up * 0.5],
    [zr, yt - Math.min(0.012, Math.abs(up) * 0.2)],
    [ht, yt],
    [ht * 0.5, yt],
    [0, yt],
  ];
}

// --------------------------------------------------------------------------------------- builder
/**
 * The builder of one model: the hull, the strips on it, the wheels and the parts, then the geometry and
 * the low hull for the shadow and occlusion passes. o.lod 'far' (wave 18, task 06) builds the model for a camera that is far from it: stations
 * FAR_STEP apart and no arches, the panes painted dark in the body (no transparent batch), coarse strips, no mirrors, handles, seams, steering
 * wheel, seat seams or small parts (the Mesher leaves out the small ones of what the builders put in by hand), the wheels as drums, no proxy
 * hull of its own (the near level's is the one the shadows and the occlusion pass use).
 */
export class Car {
  constructor(v, o) {
    this.v = v;
    this.far = o.lod === 'far';
    this.burnt = o.state === 'burnt';
    this.wrecked = o.state === 'wrecked';      // wrecked without having burnt: its own paint, some windows out, flat tyres, a lean, its lamps out
    this.paint = this.burnt ? CHAR : bodyPaint(o.paint);
    this.glassCells = 0;                        // the cells of the hull that are glass, on both sides (_loft counts them)
    this.brokenCells = 0;                       // and how many of them are knocked out
    this.m = new Mesher();          // the body: sinks when the car burnt out
    this.m.coarse = this.far;
    this.g = new Mesher();          // the panes of glass (only whole cars have any: the windows of a wreck are holes)
    this.mir = new Mesher();        // the door mirrors, the one thing that stands out of the ground plan of the model
    this.w = new Mesher();          // the wheels
    this.parts = [];                // the names of the small parts and of the cabin, one entry per part (see part())
    this.proxyBoxes = [];
    this.axles = [];
    this.L = v.length; this.W = v.width; this.H = v.height;
    this.xF = v.length / 2; this.xR = -v.length / 2;
  }

  /** The mesher a paint is built into: the glass tints go to the panes, everything else to the body (the far level has no panes: they are its paint). */
  out(paint) { return !this.far && (paint === C.glass || paint === C.clear) ? this.g : this.m; }

  /** Note a part of the car by name ('wiper blade', 'seat', ...): tests and tools read the list from the geometry of the model. */
  part(name, n = 1) { for (let i = 0; i < n; i++) this.parts.push(name); }

  /** A paint as this car wears it (burnt: charred, lamps out; wrecked: as it was, but its lamps are out). */
  p(paint) {
    if (this.far && (paint === C.glass || paint === C.clear)) return paint === C.glass ? FAR_PANE.glass : FAR_PANE.clear;       // opaque, in the body
    return this.burnt ? (paint === this.paint || (paint && paint.body) ? CHAR : burnt(paint)) : this.wrecked ? unlit(paint) : paint;
  }

  // ------------------------------------------------------------------ hull
  /**
   * def: keys [[x, yb, yc, yt, hw, ht], ...] (any order), smooth, section (roundSection/flatSection),
   * shape (its options), step, smoothDeg, zones (see paintAt), arch: 'round'|'trapezoid', archR, wellDepth.
   */
  hull(def) {
    const keys = [...def.keys].sort((a, b) => a[0] - b[0]);
    const xs = keys.map((k) => k[0]);
    const f = [1, 2, 3, 4, 5].map((c) => curve(xs, keys.map((k) => k[c]), def.smooth !== false));
    this.stAt = (x) => ({ x, yb: f[0](x), yc: f[1](x), yt: f[2](x), hw: f[3](x), ht: f[4](x) });
    this.def = def;
    this.section = def.section || roundSection;
    // stations: the keys, an even step, and close pairs at the edges of the wheel arches
    const x0 = xs[0], x1 = xs[xs.length - 1], step = this.far ? FAR_STEP : (def.step ?? 0.16);
    const set = new Set(xs.map((x) => +x.toFixed(4)));
    for (let x = x0 + step; x < x1 - step * 0.4; x += step) set.add(+x.toFixed(4));
    for (const a of this.axles) {
      if (a.open || this.far) continue;       // the far level has no arches
      const r = a.ra;
      for (const k of [-1.012, -1, -0.92, -0.7, -0.4, 0, 0.4, 0.7, 0.92, 1, 1.012]) set.add(+(a.x + k * r).toFixed(4));
      if (a.trapezoid) for (const k of [-0.55, 0.55]) set.add(+(a.x + k * r).toFixed(4));
    }
    if (!this.far) for (const x of def.extra || []) set.add(+x.toFixed(4));
    let stations = [...set].filter((x) => x >= x0 - 1e-6 && x <= x1 + 1e-6).sort((a, b) => a - b);
    stations = stations.filter((x, i) => i === 0 || x - stations[i - 1] > 0.003);
    this.stations = stations;
    const grid = stations.map((x) => this.sectionAt(x));
    this._loft(stations, grid, def);
    // caps: the nose and the tail
    this._cap(stations[stations.length - 1], grid[grid.length - 1], 1, def.capF ?? this.paint);
    this._cap(stations[0], grid[0], -1, def.capR ?? this.paint);
    // wheel wells: a dark wall inside each arch so nobody sees through the car
    if (!this.far) for (const a of this.axles) if (!a.open) this._well(a);
    // the low hull for the shadow maps and the occlusion pass
    this._proxyHull();
  }

  /** The half section at x with the wheel arches cut out of it. */
  sectionAt(x) {
    const st = this.stAt(x), pts = this.section(st, this.def.shape || {});
    const ay = this.archY(x);
    if (ay > -1) for (const p of pts) if (p[1] < ay) p[1] = ay;
    return pts;
  }

  /** Height of the arch opening at x (or -9 outside every arch). */
  archY(x) {
    let y = -9;
    for (const a of this.axles) {
      const dx = Math.abs(x - a.x);
      if (a.open || this.far || dx > a.ra + 1e-6) continue;
      let h;
      if (a.trapezoid) h = dx < a.ra * 0.55 ? a.y + a.ra * 0.93 : a.y + a.ra * 0.93 - (dx - a.ra * 0.55) / (a.ra * 0.45) * a.ra * 1.05;
      else h = a.y + Math.sqrt(Math.max(0, a.ra * a.ra - dx * dx)) * (a.rise ?? 1);
      y = Math.max(y, h);
    }
    return y;
  }

  /**
   * Which paint a band of the hull wears at x (null: an opening). See roundSection for the bands.
   * zones: cowl, roofF, roofR, deck (the glasshouse from the foot of the windscreen to the foot of the rear
   * window), sideF/sideR (the side glass), pillars [[x, half width]], side: false (no side glass: open car),
   * roof 'glass'|'body'|'trim', rearGlass, rail, pillar, sill paints, open [x0, x1] (a cockpit without a
   * roof), lower(x, j) and upper(x, j) for paints of their own (return undefined to keep the default).
   */
  paintAt(x, j) {
    const z = this.def.zones || {}, body = this.paint;
    if (j === 0) return C.under;
    if (j < 5) { const q = z.lower && z.lower(x, j); return q !== undefined ? q : j === 1 ? (z.sill ?? body) : body; }
    if (z.open && x > z.open[0] && x < z.open[1]) return null;
    const q = z.upper && z.upper(x, j);
    if (q !== undefined) return q;
    const inHouse = z.cowl !== undefined && x < z.cowl && x > z.deck;
    if (!inHouse) return body;
    if (j <= 6) {
      // an open car has no side glass, but the foot of its windscreen has a pillar: the strips beside the glass were holes to the ground
      if (z.side === false) return x > z.deck ? (z.pillar ?? C.trim) : null;
      if (x > z.sideR && x < z.sideF && !(z.pillars || []).some(([px, ph]) => Math.abs(x - px) < ph)) return z.glass ?? C.glass;
      return z.pillar ?? C.trim;
    }
    if (j === 7) return z.rail ?? C.trim;
    if (x > z.roofF) return z.glass ?? C.glass;                                  // windscreen
    if (x < z.roofR) return z.rearGlass === false ? body : (z.glass ?? C.glass);   // rear window
    const roof = z.roof === 'body' ? body : z.roof === 'trim' ? C.trim : (z.glass ?? C.glass);
    return this.burnt && roof === (z.glass ?? C.glass) ? body : roof;      // the glass roof of a wreck is sooty metal, not a hole (its windows are)
  }

  _loft(xs, grid, def) {
    const N = xs.length, K = grid[0].length, cosT = Math.cos(((def.smoothDeg ?? 34) * Math.PI) / 180);
    const P = (i, j) => [xs[i], grid[i][j][1], grid[i][j][0]];
    // face normals of the quads (right half)
    const fn = [];
    for (let i = 0; i < N - 1; i++) {
      fn[i] = [];
      for (let j = 0; j < K - 1; j++) {
        const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
        // sum of the two triangles' cross products
        const n1 = cross(sub(b, a), sub(c, a)), n2 = cross(sub(c, a), sub(d, a));
        const n = [n1[0] + n2[0], n1[1] + n2[1], n1[2] + n2[2]], l = Math.hypot(...n);
        fn[i][j] = l < 1e-10 ? null : [n[0] / l, n[1] / l, n[2] / l];
      }
    }
    // a corner's normal: the faces around it that bend less than smoothDeg from this face
    const vn = (i, j, f) => {
      const s = [0, 0, 0];
      for (let di = -1; di <= 0; di++) for (let dj = -1; dj <= 0; dj++) {
        const qi = i + di, qj = j + dj;
        if (qi < 0 || qj < 0 || qi >= N - 1 || qj >= K - 1) continue;
        const g = fn[qi][qj];
        if (!g || g[0] * f[0] + g[1] * f[1] + g[2] * f[2] < cosT) continue;
        s[0] += g[0]; s[1] += g[1]; s[2] += g[2];
      }
      if (grid[i][j][0] < 1e-4) s[2] = 0;   // on the centre line the two halves meet smoothly
      const l = Math.hypot(...s);
      return l < 1e-8 ? f : [s[0] / l, s[1] / l, s[2] / l];
    };
    const open = def.inner || (() => false);
    this.glassCells = 0; this.brokenCells = 0;
    // The inside of the shell: an open car's cockpit has it all (the tub and its floor). A wreck has the shards of the panes that are left,
    // and nothing else here: a floor and a far wall come from _tub, coarse, because the skin is closed wherever it is not a window.
    const inside = (A, B, Cc, D, nA, nB, nC, nD, ip, s) => {
      const k = 0.03, q = (p, n) => [p[0] - n[0] * k, p[1] - n[1] * k, p[2] - n[2] * k];
      const iA = q(A, nA), iB = q(B, nB), iC = q(Cc, nC), iD = q(D, nD);
      const m = (p) => [p[0], p[1], p[2] * s], neg = (n) => [-n[0], -n[1], -n[2] * s];
      if (s > 0) { this.m.tri(iA, iC, iB, ip, neg(nA), neg(nC), neg(nB)); this.m.tri(iA, iD, iC, ip, neg(nA), neg(nD), neg(nC)); }
      else { this.m.tri(m(iA), m(iB), m(iC), ip, neg(nA), neg(nB), neg(nC)); this.m.tri(m(iA), m(iC), m(iD), ip, neg(nA), neg(nC), neg(nD)); }
    };
    for (let i = 0; i < N - 1; i++) {
      const xm = (xs[i] + xs[i + 1]) / 2, mid = !this.far && (this.burnt || this.wrecked) ? this.sectionAt(xm) : null;
      for (let j = 0; j < K - 1; j++) {
        const f = fn[i][j];
        if (!f) continue;
        let paint = this.paintAt(xm, j);
        const glassy = paint === C.glass || paint === C.clear;
        const sunk = open(xm, j), hole = !this.far && this.burnt && glassy;       // the far level has no holes: its windows are dark paint
        if (hole || j === 0) paint = null;      // the glass of a wreck is gone; the underside is not built, nobody sees it
        const A = P(i, j), B = P(i + 1, j), Cc = P(i + 1, j + 1), D = P(i, j + 1);
        const nA = vn(i, j, f), nB = vn(i + 1, j, f), nC = vn(i + 1, j + 1, f), nD = vn(i, j + 1, f);
        for (const s of [1, -1]) {
          const m = (p) => [p[0], p[1], p[2] * s], mn = (n) => [n[0], n[1], n[2] * s];
          // a wreck that has not burnt has some of its panes knocked out, in coherent patches (wear.js paneBroken); the cell is a hole, and what
          // stands is glass as on a whole car
          const smash = !this.far && this.wrecked && glassy && !sunk && paneBroken(xm, mid[j][1], j, s);
          if (glassy && !sunk) { this.glassCells++; if (smash || hole) this.brokenCells++; }
          if (paint && !smash) {
            const pp = this.p(paint), M = this.out(pp);
            if (s > 0) { M.tri(A, B, Cc, pp, nA, nB, nC); M.tri(A, Cc, D, pp, nA, nC, nD); }
            else { M.tri(m(A), m(Cc), m(B), pp, mn(nA), mn(nC), mn(nB)); M.tri(m(A), m(D), m(Cc), pp, mn(nA), mn(nD), mn(nC)); }
          }
          if (sunk) inside(A, B, Cc, D, nA, nB, nC, nD, this.burnt ? C.charTub : j === 0 ? C.floor : C.tub, s);
          else if (hole) {
            if (paneKept(xm, mid[j][1], j, s)) inside(A, B, Cc, D, nA, nB, nC, nD, C.charInside, s);     // wear.js breakGlass turns it round into a shard
          }
        }
      }
    }
    if ((this.burnt && !this.far) || def.inner) this._tub(xs);
  }

  /**
   * What a looker sees through the empty windows of a wreck, built coarse: a floor, the far wall up to the belt, the underside of the roof and
   * a bulkhead at each end of the cabin, at stations half a metre apart. The skin outside is closed wherever it is not a window, so the
   * shell behind the rest of it (it was 40 % of the triangles of a wreck) would be seen by nobody. An open car has the same under its
   * windscreen (the footwell: its glass is clear, and there was the ground behind it); its cockpit is built in the loft.
   */
  _tub(xs) {
    const z = this.def.zones || {};
    if (z.cowl === undefined) return;
    // an open car's cockpit is its own tub (above): the floor under the windscreen is what is left to build
    const from = z.open ? z.open[1] : (z.deck ?? xs[0]);
    const x0 = Math.max(xs[0] + 0.05, from - 0.05), x1 = Math.min(xs[xs.length - 1] - 0.05, z.cowl + 0.1), list = [];
    const ipFloor = this.burnt ? C.charTub : C.floor, ip = this.burnt ? C.charTub : C.tub;
    if (x1 - x0 < 0.3) return;
    const n = Math.max(1, Math.round((x1 - x0) / 0.5));
    for (let k = 0; k <= n; k++) list.push(x0 + ((x1 - x0) * k) / n);
    const ring = (x) => {
      // the right half of the inside at x, from the middle of the floor to the middle of the roof: floor out to the widest point of the body (so
      // that no ray from above slips between the wall and the skin), belt, foot of the roof rail, roof
      const q = this.sectionAt(x), at = (j, dz, dy) => [x, q[j][1] + dy, q[j][0] + dz], k = 0.03;
      const floor = q[0][1] + 0.06;
      return [[x, floor, 0], [x, floor, q[3][0] - k], at(5, -k, -0.01), at(7, -k, -k), [x, q[10][1] - k, 0]];
    };
    const rings = list.map(ring);
    const face = (a, b, c, d, nrm, paint = ip) => {
      const t = cross(sub(b, a), sub(c, a));
      if (t[0] * nrm[0] + t[1] * nrm[1] + t[2] * nrm[2] >= 0) this.m.quad(a, b, c, d, paint); else this.m.quad(a, d, c, b, paint);
    };
    for (let k = 0; k < rings.length - 1; k++) {
      const R0 = rings[k], R1 = rings[k + 1];
      for (const s of [1, -1]) {
        const m = (p) => [p[0], p[1], p[2] * s];
        for (const e of [0, 1, 3]) {          // the floor, the wall to the belt, the roof; not 2: that is the window, and it stays open
          const a = m(R0[e]), b = m(R1[e]), c = m(R1[e + 1]), d = m(R0[e + 1]);
          const dz = R0[e + 1][2] - R0[e][2], dy = R0[e + 1][1] - R0[e][1];
          if (Math.hypot(dz, dy) < 1e-4) continue;
          // the inward normal of the segment of the half section: outward is (dy, -dz) as (z, y) on the right side
          face(a, b, c, d, e === 0 ? [0, 1, 0] : [0, dz, -dy * s], e === 0 ? ipFloor : ip);
        }
      }
    }
    for (const [R, dir] of [[rings[0], 1], [rings[rings.length - 1], -1]]) {
      const full = [...R, ...R.slice(1, -1).reverse().map((p) => [p[0], p[1], -p[2]])];
      const c = [R[0][0], (R[0][1] + R[4][1]) / 2, 0];
      for (let e = 0; e < full.length; e++) {
        const a = full[e], b = full[(e + 1) % full.length], t = cross(sub(a, c), sub(b, c));
        if (Math.hypot(...t) < 1e-10) continue;
        if (t[0] * dir > 0) this.m.tri(c, a, b, ip, [dir, 0, 0], [dir, 0, 0], [dir, 0, 0]); else this.m.tri(c, b, a, ip, [dir, 0, 0], [dir, 0, 0], [dir, 0, 0]);
      }
    }
  }

  _cap(x, pts, dir, paint) {
    if (!paint) return;
    const full = [...pts.map(([z, y]) => [x, y, z]), ...pts.slice(1, -1).reverse().map(([z, y]) => [x, y, -z])];
    let cy = 0; for (const p of full) cy += p[1]; cy /= full.length;
    const c = [x, cy, 0], n = [dir, 0, 0];
    for (let i = 0; i < full.length; i++) {
      const a = full[i], b = full[(i + 1) % full.length];
      const t = cross(sub(a, c), sub(b, c));
      if (Math.hypot(...t) < 1e-10) continue;
      if (t[0] * dir > 0) this.m.tri(c, a, b, this.p(paint), n, n, n); else this.m.tri(c, b, a, this.p(paint), n, n, n);
    }
  }

  _well(a) {
    const st = this.stAt(a.x), z = Math.max(0.2, st.hw - (a.wellDepth ?? 0.34)), base = Math.min(st.yb, a.y - 0.05);
    const pts = [];
    for (let k = 0; k <= 10; k++) { const x = a.x - a.ra + (2 * a.ra * k) / 10; pts.push([x, Math.max(base, this.archY(x))]); }
    const c = [a.x, a.y, 0];
    for (const s of [1, -1]) {
      for (let k = 0; k < pts.length - 1; k++) {
        const p0 = [pts[k][0], pts[k][1], z * s], p1 = [pts[k + 1][0], pts[k + 1][1], z * s], cc = [c[0], c[1] - a.ra * 0.2, z * s];
        const n = [0, 0, s];
        if (s > 0) this.m.tri(cc, p1, p0, C.well, n, n, n); else this.m.tri(cc, p0, p1, C.well, n, n, n);
      }
    }
  }

  /** Shadow and occlusion hull: the hull at coarse stations, flat sides, plus boxes for the wheels. */
  _proxyHull() {
    const xs = [];
    for (let x = this.stations[0]; x < this.stations[this.stations.length - 1]; x += 0.45) xs.push(x);
    xs.push(this.stations[this.stations.length - 1]);
    const sec = (x) => {
      const s = this.stAt(x), yb = Math.max(s.yb, this.archY(x) > -1 ? this.archY(x) : s.yb);
      return [[0, yb], [s.hw * 0.97, yb], [s.hw, s.yc], [s.ht, s.yt], [0, s.yt]];
    };
    this.proxyLoft = { xs, sec };
  }

  // ------------------------------------------------------------------ queries on the hull
  /** Point and outward normal of the side at station x and height y (right side), or null. */
  sidePoint(x, y) {
    const pts = this.sectionAt(x);
    for (let j = 1; j < pts.length - 1; j++) {
      const [z0, y0] = pts[j], [z1, y1] = pts[j + 1];
      if ((y0 - y) * (y1 - y) <= 0 && y1 !== y0) {
        const t = (y - y0) / (y1 - y0), z = lerp(z0, z1, t);
        const ny = -(z1 - z0), nz = y1 - y0, l = Math.hypot(ny, nz) || 1;
        return { z, ny: ny / l, nz: nz / l };
      }
    }
    return null;
  }

  /** Height of the top of the side surface at x: a strip laid on the side (a lamp) may not reach above it. */
  crest(x) { const s = this.stAt(x); return Math.min(s.yc, s.yt); }

  /** Height and normal of the top at station x and half width z (|z| below the top edge), or null. */
  topPoint(x, z) {
    const pts = this.sectionAt(x);
    for (let j = pts.length - 2; j >= 4; j--) {
      const [z0, y0] = pts[j], [z1, y1] = pts[j + 1];
      if ((z0 - z) * (z1 - z) <= 0 && z0 !== z1) {
        const t = (z - z0) / (z1 - z0), y = lerp(y0, y1, t);
        const ny = -(z1 - z0), nz = y1 - y0, l = Math.hypot(ny, nz) || 1;
        return { y, ny: ny / l, nz: nz / l };
      }
    }
    return null;
  }

  /**
   * A strip laid on both sides from x0 to x1, between heights y0 and y1 (each may be a function of x),
   * `out` metres proud of the surface.
   */
  side(paint, x0, x1, y0, y1, o = {}) {
    const out = o.out ?? 0.004, ny = this.far ? 1 : (o.ny ?? 2);
    const nx = this.far ? Math.min(o.nx ?? 99, Math.max(1, Math.ceil(Math.abs(x1 - x0) / FAR_STEP))) : (o.nx ?? Math.max(2, Math.ceil(Math.abs(x1 - x0) / 0.1)));
    const Y0 = typeof y0 === 'function' ? y0 : () => y0, Y1 = typeof y1 === 'function' ? y1 : () => y1;
    const rows = [];
    for (let a = 0; a <= nx; a++) {
      const x = lerp(x0, x1, a / nx), row = [];
      for (let b = 0; b <= ny; b++) {
        const y = lerp(Y0(x), Y1(x), b / ny), sp = this.sidePoint(x, y);
        if (!sp) return;
        row.push([x, y + sp.ny * out, sp.z + sp.nz * out]);
      }
      rows.push(row);
    }
    this._grid(rows, this.p(paint), o.both !== false);
  }

  /** A strip on the top from x0 to x1 between half widths z0 and z1 (z0 may be negative: across the middle). */
  top(paint, x0, x1, z0, z1, o = {}) {
    const out = o.out ?? 0.004, nz = this.far ? Math.min(o.nz ?? 99, Math.max(1, Math.ceil(Math.abs(z1 - z0) / 0.5))) : (o.nz ?? Math.max(1, Math.ceil(Math.abs(z1 - z0) / 0.12)));
    const nx = this.far ? Math.min(o.nx ?? 99, Math.max(1, Math.ceil(Math.abs(x1 - x0) / FAR_STEP))) : (o.nx ?? Math.max(2, Math.ceil(Math.abs(x1 - x0) / 0.1)));
    const rows = [];
    for (let a = 0; a <= nx; a++) {
      const x = lerp(x0, x1, a / nx), row = [];
      for (let b = 0; b <= nz; b++) {
        const z = lerp(z0, z1, b / nz), tp = this.topPoint(x, Math.abs(z));
        if (!tp) return;
        row.push([x, tp.y + tp.ny * out, z + Math.sign(z || 1) * tp.nz * out]);
      }
      rows.push(row);
    }
    this._grid(rows, this.p(paint), o.both ?? false, true);
  }

  /** A grid of points rows[a][b] as quads facing out (the right side's order), mirrored when both. */
  _grid(rows, paint, both, flip = false) {
    const M = this.out(paint);
    for (let a = 0; a < rows.length - 1; a++) {
      for (let b = 0; b < rows[a].length - 1; b++) {
        let A = rows[a][b], B = rows[a + 1][b], Cc = rows[a + 1][b + 1], D = rows[a][b + 1];
        if (flip) [B, D] = [D, B];
        M.quad(A, B, Cc, D, paint);
        if (both) {
          const m = (p) => [p[0], p[1], -p[2]];
          M.quad(m(A), m(D), m(Cc), m(B), paint);
        }
      }
    }
  }

  /** Where the nose (end 1) or the tail (end -1) is at height y and |z|: the x of the surface there, or null. */
  endX(end, y, z) {
    const list = end > 0 ? [...this.stations].reverse() : this.stations, az = Math.abs(z);
    let prev = null;
    for (const x of list) {
      const sp = this.sidePoint(x, y), zz = sp ? sp.z : 0;
      if (zz >= az - 1e-6) {
        if (!prev) return x;
        return lerp(prev.x, x, clamp((az - prev.z) / Math.max(1e-6, zz - prev.z), 0, 1));
      }
      prev = { x, z: zz };
    }
    return null;
  }

  /**
   * A patch on the nose (end 1) or the tail (end -1), laid on the surface: z0..z1 across (mirrored when
   * z0 >= 0 unless both: false), y0..y1 up, `out` metres proud of it.
   */
  end(paint, end, z0, z1, y0, y1, o = {}) {
    const out = o.out ?? 0.006, nz = this.far ? Math.min(o.nz ?? 99, Math.max(1, Math.ceil(Math.abs(z1 - z0) / 0.5))) : (o.nz ?? Math.max(1, Math.ceil(Math.abs(z1 - z0) / 0.12)));
    const heights = this.far ? [y0, y1] : [y0, (y0 + y1) / 2, y1];
    const one = (za, zb) => {
      const rows = [];
      for (let b = 0; b <= nz; b++) {
        const z = lerp(za, zb, b / nz), row = [];
        for (const y of heights) {
          const x = this.endX(end, y, z);
          if (x === null) return;
          row.push([x + end * out, y, z]);
        }
        rows.push(row);
      }
      const pp = this.p(paint), M = this.out(pp);
      for (let b = 0; b < rows.length - 1; b++) {
        for (let k = 0; k < heights.length - 1; k++) {
          const A = rows[b][k], B = rows[b + 1][k], Cc = rows[b + 1][k + 1], D = rows[b][k + 1];
          const t = cross(sub(B, A), sub(D, A));
          if (t[0] * end > 0) M.quad(A, B, Cc, D, pp); else M.quad(A, D, Cc, B, pp);
        }
      }
    };
    one(z0, z1);
    if (z0 >= 0 && o.both !== false) one(-z1, -z0);
  }

  /**
   * A lamp on the nose or the tail: the lens (the paint, with its glow) in a dark housing a centimetre wider all round it, instead of a
   * flat strip of the glowing paint on the skin. The housing lies 3 mm under the lens (end() `out`), so nothing of the lens is lost.
   */
  lampEnd(paint, end, z0, z1, y0, y1, o = {}) {
    const pad = o.pad ?? 0.012, out = o.out ?? 0.006;
    this.end(C.lamp, end, z0 >= 0 ? Math.max(0, z0 - pad) : z0 - pad, z1 + pad, y0 - pad, y1 + pad, { ...o, out: out - 0.003 });
    this.end(paint, end, z0, z1, y0, y1, o);
  }

  // ------------------------------------------------------------------ wheels
  /**
   * Axles before the hull: [{x, R, w (tyre width), rim, rimR, style, caliper, dual}], arch radius and shape.
   * open: the wheels stand outside the body (no arch cut, no well; give z). Must be called before hull()
   * (the arches are cut where the axles are).
   */
  axle(x, o) {
    const R = o.R ?? this.v.wheelR;
    const flat = this.burnt || this.wrecked;       // a wreck sits on flat tyres
    const y = flat ? R * 0.8 : R;
    this.axles.push({ x, R, y: R, yDrawn: y, ra: o.ra ?? R + 0.055, trapezoid: o.arch === 'trapezoid', rise: o.rise, wellDepth: o.wellDepth, open: !!o.open, o });
  }

  /**
   * The wheels of the far level: drums (buildWheelFar), the outer face a few millimetres proud of the widest of the body (a wheel put where the
   * near level has it would be inside the body, which has no arch here: what would be left of it is the rubber under the sill), no second wheel of
   * a dual pair (it stands behind the first).
   */
  _farWheels() {
    for (const a of this.axles) {
      const o = a.o, st = this.stAt(a.x), w = o.w ?? 0.24;
      const zw = o.z ?? st.hw + 0.004 - w / 2;
      const key = ['far', o.style, o.rim ? o.rim.color : '', a.R.toFixed(3), w.toFixed(3), (o.rimR ?? a.R * 0.68).toFixed(3), a.open ? 'o' : 'c', this.burnt ? 'b' : 'p'].join('|');
      const wm = wheelMesher(key, () => buildWheelFar(a.R, w, { ...o, open: a.open }, this.burnt));
      for (const s of [1, -1]) {
        const m = place(a.x, a.yDrawn, s * zw);
        if (s < 0) m.multiply(MIRROR);
        this.w.merge(wm, m);
      }
      a.drop = a.y - a.yDrawn;
    }
  }

  _wheels() {
    if (this.far) { this._farWheels(); return; }
    for (const a of this.axles) {
      const o = a.o, st = this.stAt(a.x), w = o.w ?? 0.24;
      const zw = o.z ?? st.hw - w / 2 - (o.inset ?? 0.035);
      const key = [o.style, a.R.toFixed(3), w.toFixed(3), (o.rimR ?? a.R * 0.68).toFixed(3), o.caliper || '', this.burnt ? 'b' : this.wrecked ? 'f' : 'p'].join('|');
      const wm = wheelMesher(key, () => buildWheel(a.R, w, o, this.burnt, this.burnt || this.wrecked));
      const drop = a.y - a.yDrawn;
      for (const s of [1, -1]) {
        const zs = s * zw;
        const m = place(a.x, a.yDrawn, zs);
        if (s < 0) m.multiply(MIRROR);
        this.w.merge(wm, m);
        if (o.dual) {
          const m2 = place(a.x, a.yDrawn, zs - s * (w + 0.03));
          if (s < 0) m2.multiply(MIRROR);
          this.w.merge(wm, m2);
        }
      }
      a.drop = drop;
    }
  }

  // ------------------------------------------------------------------ small parts
  /**
   * A door mirror on a mount at (x, y) of the right side, mirrored, FOLDED against the door: a foot on the door, a short stalk and the
   * housing lying along the skin, trailing back, 1 cm off it. The collider of a place is cut from the width of the body, so a mirror
   * that stood out of it (up to 34 cm) was outside every box; folded, it stands out 8 cm at most (tests/tools/fleet-body.test.mjs).
   * Built into this.mir, the tail of the body, so that the ground plan of the model can be read without them.
   */
  mirrors(x, y, o = {}) {
    if (this.far) return;
    y = Math.min(y, this.stAt(x).yt - 0.04);
    const sp = this.sidePoint(x, y);
    if (!sp) return;
    const z = sp.z, len = o.len ?? 0.2, h = o.h ?? 0.11, d = Math.min(o.d ?? 0.07, 0.065), paint = this.p(o.paint ?? this.paint), M = this.mir;
    for (const s of [1, -1]) {
      const zc = s * (z + 0.012 + d / 2);
      const m = place(x - len * 0.2, y + (o.up ?? 0.03), zc, 0, s * 0.06, 0);
      M.with(m, () => M.geo(new THREE.CapsuleGeometry(h / 2, len - h, 2, 6).rotateZ(Math.PI / 2).scale(1, 1, d / h), paint));
      M.tube(this.p(o.stalk ?? C.trim), [x + 0.02, y - 0.03, s * (z - 0.005)], [x - len * 0.05, y + (o.up ?? 0.03) - 0.015, s * (z + 0.012)], 0.012, 4);
      M.box(this.p(C.trim), 0.07, 0.06, 0.014, x + 0.02, y - 0.03, s * (z + 0.003));   // the foot on the door
    }
    this.part('mirror', 2); this.part('mirror mount', 2);
  }

  /** Flush handles: a dark slot with a lip at each x, at height y (both sides: two handles for each x). */
  handles(xs, y, o = {}) {
    if (this.far) return;
    const len = o.len ?? 0.2, h = o.h ?? 0.035;
    for (const x of xs) {
      this.side(o.paint ?? C.trim, x - len / 2, x + len / 2, y - h / 2, y + h / 2, { out: 0.005, nx: 2, ny: 1 });
      this.part('handle', 2);
    }
  }

  /** Door cuts: thin dark lines up the side at each x between heights y0 and y1 (the gaps between the doors). */
  seams(xs, y0, y1, o = {}) {
    if (this.far) return;
    for (const x of xs) {
      const lean = o.lean ?? 0, w = o.w ?? 0.007;
      this.side(C.seam, x - w / 2, x + w / 2, y0, y1, { out: 0.0025, nx: 1, ny: 3 });
      if (lean) this.side(C.seam, x - w / 2 + lean, x + w / 2 + lean, y1, y1 + 0.001, { out: 0.0025, nx: 1, ny: 1 });
      this.part('door gap');
    }
  }

  /**
   * A seat: a cushion with rounded edges, a back that leans and a head restraint, at (x, z) facing +x, with a seam laid along the cushion
   * and another down the back. A wreck's are bare wire (nothing of the stuffing is left).
   */
  seats(x, zs, y, paint, o = {}) {
    const wd = o.w ?? 0.5, back = o.back ?? 0.62;
    const pp = this.burnt ? C.wire : paint;
    if (this.far) {
      // a cushion and a back leaning, two boxes (the far level of an open car: the tub and its seats are what is seen into the cockpit)
      for (const z of zs) {
        this.m.box(pp, 0.52, 0.14, wd, x, y + 0.06, z);
        this.m.box(pp, 0.14, back, wd * 0.92, x - 0.27, y + back / 2 + 0.05, z, 0, 0, 0.22);
      }
      return;
    }
    for (const z of zs) {
      this.m.pill(pp, 0.52, 0.14, wd, x, y + 0.06, z, 0, 0, -0.08);
      this.m.pill(pp, 0.14, back, wd * 0.92, x - 0.27, y + back / 2 + 0.05, z, 0, 0, 0.22);
      if (!this.burnt) {
        this.m.pill(pp, 0.1, 0.16, wd * 0.5, x - 0.36, y + back + 0.08, z, 0, 0, 0.22, { seg: [6, 3] });
        // the seams: along the cushion and down the back, laid on their tops (the cushion turns -0.08 about z, the back leans 0.22)
        const ca = Math.cos(0.22), sa = Math.sin(0.22), cx = x - 0.27, cy = y + back / 2 + 0.05, h = back * 0.28;
        this.m.strip(C.seam, [x - 0.2, y + 0.133 + 0.016, z], [x + 0.22, y + 0.133 - 0.016, z], 0.009, [0, 1, 0]);
        this.m.strip(C.seam, [cx + sa * h + ca * 0.072, cy - ca * h + sa * 0.072, z], [cx - sa * h + ca * 0.072, cy + ca * h + sa * 0.072, z], 0.009, [ca, sa, 0]);
        this.part('seat seam');
      }
      this.part('seat');
    }
  }

  /** The steering wheel at (x, y, z), its plane leaning back. o.seg: [sides of the rim, segments round it], the cabins use fewer. */
  steering(x, y, z, o = {}) {
    if (this.far) return;
    const [rs, ts] = o.seg || [5, 14];
    const g = new THREE.TorusGeometry(0.17, 0.018, rs, ts);
    this.m.geo(g, this.p(C.trim), place(x, y, z, 0, Math.PI / 2, 0).multiply(place(0, 0, 0, -0.45, 0, 0)));
    this.part('steering wheel');
  }

  // ------------------------------------------------------------------ tarpaulin
  /**
   * A tarpaulin thrown over the car from x0 back to the tail: it follows the body a few centimetres out,
   * wrinkled, hangs down the sides to a ragged hem and closes over the tail.
   */
  tarp(x0, paint) {
    const xR = this.stations[0] - 0.05;
    const xs = [];
    for (let x = x0; x > xR; x -= this.far ? FAR_TARP_STEP : 0.14) xs.push(x);
    xs.push(xR);
    xs.reverse();
    const wr = (x, y, z) => 0.012 * Math.sin(x * 11 + z * 5) + 0.018 * (vnoise(x * 3.1, y * 3.1, z * 3.1) - 0.5);
    const lo = this.stations[0], hi = this.stations[this.stations.length - 1];
    const top = this.tarpTop || (() => 0);
    const rows = xs.map((x, i) => {
      // the last row hangs straight down over the tail, as tall as the body a little ahead of it
      const st = this.stAt(clamp(i === 0 ? lo + 0.18 : x, lo, hi));
      const pts = this.section(st, this.def.shape || {}).slice(3).map(([z, y]) => [z, y > st.yc - 0.05 ? Math.max(y, top(x) - (st.hw - z) * 0.15) : y]);
      const out = [];
      const hem = Math.max(0.28, st.yb + 0.1) + 0.12 * vnoise(x * 2.3, 0, 1);
      out.push([x, hem, st.hw + 0.06 + wr(x, hem, 1)]);
      for (let j = 0; j < pts.length; j++) {
        const p = pts[j], a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)];
        let nz = b[1] - a[1], ny = -(b[0] - a[0]);
        const l = Math.hypot(nz, ny) || 1; nz /= l; ny /= l;
        const k = 0.05 + wr(x, p[1], p[0]);
        out.push([x, p[1] + ny * k, p[0] < 1e-4 ? 0 : p[0] + nz * k]);
      }
      return out;
    });
    this._grid(rows, paint, true);
    // the cloth falls over the tail
    const last = rows[0], full = [...last, ...last.slice(1, -1).reverse().map((p) => [p[0], p[1], -p[2]])];
    let cy = 0; for (const p of full) cy += p[1]; cy /= full.length;
    const c = [xR - 0.03, cy, 0], n = [-1, 0, 0];
    for (let i = 0; i < full.length; i++) {
      const a = full[i], b = full[(i + 1) % full.length];
      const t = cross(sub(a, c), sub(b, c));
      if (Math.hypot(...t) < 1e-10) continue;
      if (t[0] < 0) this.m.tri(c, a, b, paint, n, n, n); else this.m.tri(c, b, a, paint, n, n, n);
    }
  }

  // ------------------------------------------------------------------ finish
  /**
   * The model: {geometry, glass, proxy, triangles, wheelTris, mirrorTris, cabinTris, glassCells, brokenCells, parts, fit, sag}. cabinTris is what addCabin built (interior.js);
   * glassCells the cells of the hull that are glass and brokenCells those that are knocked out; sag how far a wreck sits down on its tyres (metres, 0 for a whole car). fit is the farthest _fit had to press a
   * vertex of the body or the glass back, metres (0: the builders laid everything inside the plan). geometry is the body, then the
   * door mirrors (mirrorTris of its triangles), then the wheels (wheelTris): the order the ground plan test and the
   * wheels' golden numbers rely on.
   */
  finish() {
    this._wheels();
    const out = new Mesher();
    const sunk = this.burnt || this.wrecked;
    const sag = sunk ? this.axles.reduce((s, a) => Math.max(s, a.drop || 0), 0) : 0;
    // a burnt car sits down on its rims, a little lopsided; a wrecked one on its flat tyres, listing a little more: it turns about the height of the
    // belt (LEAN_ABOUT), where the body is widest, so that the plan of the body does not grow out of the ground plan of its model
    const lean = this.burnt ? place(0, -sag, 0, 0.012, 0, -0.008)
      : this.wrecked ? place(0, -sag + LEAN_ABOUT, 0, LEAN.roll, 0, LEAN.pitch).multiply(place(0, -LEAN_ABOUT, 0)) : null;
    out.merge(this.m, lean);
    const nBody = out.pos.length;
    out.merge(this.mir, lean);
    out.merge(this.w);
    // the panes that are left of a wreck sit down with it
    let panes = this.g;
    if (lean && this.g.triangles) { panes = new Mesher(); panes.merge(this.g, lean); }
    const fit = Math.max(this._fit(out.pos, 0, nBody), this._fit(panes.pos, 0, panes.pos.length));
    const { geometry, glass } = this.splitGlass(out, panes);
    geometry.computeBoundingBox();
    const proxy = this.far ? null : this._proxyGeometry(sag);       // the far level takes the one of the near level (set.js)
    // the wheels are the tail of the geometry: wheelTris of its triangles
    return {
      geometry, glass, proxy, triangles: out.triangles + this.g.triangles, wheelTris: this.w.triangles, mirrorTris: this.mir.triangles,
      cabinTris: this.cabinTris || 0, glassCells: this.glassCells, brokenCells: this.brokenCells, parts: this.parts.slice(), fit, sag,
    };
  }

  /**
   * The body stays inside the ground plan of its catalogue row (core/fleet.js footprintOf, which the colliders of the
   * places are cut from) to FIT metres: whatever sticks out further, a lean, a dent or a part laid a little too far,
   * is pressed back to the edge of the plan. The mirrors and the wheels are not touched. Returns the farthest it moved
   * a vertex, metres: the pressing is a safety net, and a builder that leans on it hides a crooked shape
   * (tests/tools/fleet-body.test.mjs holds it to a centimetre on a whole model and two on a burnt one).
   */
  _fit(pos, from, to) {
    const f = footprintOf(this.v.id), hx = f.length / 2 + FIT, hz = f.width / 2 + FIT;
    let worst = 0;
    const press = (i, lim) => {
      const was = pos[i];
      if (was > lim) pos[i] = lim; else if (was < -lim) pos[i] = -lim;
      worst = Math.max(worst, Math.abs(was - pos[i]));
    };
    for (let i = from; i < to; i += 3) { press(i, hx); press(i + 2, hz); }
    return worst;
  }

  /**
   * The geometry of the merged body and wheels, and the panes of glass (built apart, see out()) as a geometry of
   * their own in the same vertex format, or null when the model has none: the windows of a wreck are holes.
   */
  splitGlass(out, panes = this.g) {
    return { geometry: out.geometry(), glass: panes.triangles ? panes.geometry() : null };
  }

  _proxyGeometry(sag) {
    const pm = new Mesher();
    const { xs, sec } = this.proxyLoft;
    const grid = xs.map(sec);
    for (let i = 0; i < xs.length - 1; i++) {
      for (let j = 0; j < grid[i].length - 1; j++) {
        const A = [xs[i], grid[i][j][1], grid[i][j][0]], B = [xs[i + 1], grid[i + 1][j][1], grid[i + 1][j][0]];
        const Cc = [xs[i + 1], grid[i + 1][j + 1][1], grid[i + 1][j + 1][0]], D = [xs[i], grid[i][j + 1][1], grid[i][j + 1][0]];
        pm.quad(A, B, Cc, D, C.under);
        const m = (p) => [p[0], p[1], -p[2]];
        pm.quad(m(A), m(D), m(Cc), m(B), C.under);
      }
    }
    for (const [i, dir] of [[0, -1], [xs.length - 1, 1]]) {
      const pts = grid[i], full = [...pts.map(([z, y]) => [xs[i], y, z]), ...pts.slice(1, -1).reverse().map(([z, y]) => [xs[i], y, -z])];
      for (let k = 1; k < full.length - 1; k++) {
        const t = cross(sub(full[k], full[0]), sub(full[k + 1], full[0]));
        if (t[0] * dir > 0) pm.tri(full[0], full[k], full[k + 1], C.under); else pm.tri(full[0], full[k + 1], full[k], C.under);
      }
    }
    for (const b of this.proxyBoxes) pm.box(C.under, ...b);
    for (const a of this.axles) {
      const st = this.stAt(a.x), w = a.o.w ?? 0.24, zw = a.o.z ?? st.hw - w / 2 - (a.o.inset ?? 0.035);
      for (const s of [1, -1]) pm.cyl(C.under, a.R, w * (a.o.dual ? 2 : 1), a.x, a.yDrawn + sag, s * zw, 'z', 8);
    }
    const g = new THREE.BufferGeometry();
    const pos = pm.pos.slice();
    if (sag) for (let i = 1; i < pos.length; i += 3) pos[i] -= sag;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pm.nor, 3));
    return g;
  }
}
