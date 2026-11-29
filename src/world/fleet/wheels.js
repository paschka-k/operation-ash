// The wheels: a tyre with its sidewall and tread, the rim barrel, the face of the rim in the style of the model, the
// brake disc and the calliper. A wheel is built once per kind and copied into every car (the cache WHEELS).
//
// A wheel is the dearest part of a car (it was 59 % of its triangles), so it is built only where it can be seen:
//   - the tyre is one lathe with few rings. Its outer sidewall carries the relief (the rim-guard rib and the valley
//     under it), its tread a groove along the crown; the inner sidewall is one cheap cone. The crown and the inner
//     half are left out over the top of the wheel, where the arch and the floor of the car cover them
//   - the sides round the tyre follow its radius (a sagitta of 5.5 mm: no polygon shows from 3 m)
//   - the brake disc, the hub and the calliper are drawn on their visible side only, the rim face by its style
//     with as few segments as keep the shape of its spokes
//   - every style has a brake (wave 18): the solid covers of the aero, turbine and hex wheels have slots between their blades and spokes
//     (every other facet of the hex), and the disc and the calliper lie behind them, a little coarser than behind an open style

import { TAU, lerp, place } from './math.js';
import { C, burnt } from './surfaces.js';
import { Mesher } from './mesher.js';

export const WHEELS = new Map();
export function wheelMesher(key, make) {
  let w = WHEELS.get(key);
  if (!w) { w = make(); WHEELS.set(key, w); }
  return w;
}

/** Styles whose face is a cover with slots in it: a coarser disc behind it, no barrel (see buildWheel). */
const COVERED = new Set(['aero', 'turbine', 'hex']);

/** Sides round a tyre of radius R: even, so that the top and the bottom are corners; the polygon is off the circle by 5.5 mm at most. */
export const tyreSides = (R) => 2 * Math.max(8, Math.ceil(Math.PI / Math.acos(1 - 0.0055 / R) / 2));

// ------------------------------------------------------------------------------------------------ small parts
/** A ring of quads in the plane z (facing +z): radius rA to rB, `seg` sides. */
function annulus(m, paint, rA, rB, z, seg) {
  for (let s = 0; s < seg; s++) {
    const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU;
    const A = [rA * Math.cos(a0), rA * Math.sin(a0), z], B = [rA * Math.cos(a1), rA * Math.sin(a1), z];
    const D = [rB * Math.cos(a0), rB * Math.sin(a0), z], Cc = [rB * Math.cos(a1), rB * Math.sin(a1), z];
    m.quad(A, D, Cc, B, paint);
  }
}

/** A flat fan of `seg` triangles facing +z, centre (cx, cy), radius r, at height z. */
function fan(m, paint, cx, cy, r, z, seg) {
  for (let s = 0; s < seg; s++) {
    const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU;
    m.tri([cx, cy, z], [cx + r * Math.cos(a0), cy + r * Math.sin(a0), z], [cx + r * Math.cos(a1), cy + r * Math.sin(a1), z], paint);
  }
}

/** The side of a drum round the axle (radius r, from zBack to zFront, normals out) and its front cap (facing +z); no back. */
function drum(m, paint, r, zBack, zFront, seg, capR = r, cap = true) {
  for (let s = 0; s < seg; s++) {
    const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const n0 = [c0, s0, 0], n1 = [c1, s1, 0];
    const A = [r * c0, r * s0, zBack], B = [r * c1, r * s1, zBack], Cc = [capR * c1, capR * s1, zFront], D = [capR * c0, capR * s0, zFront];
    m.tri(A, B, Cc, paint, n0, n1, n1); m.tri(A, Cc, D, paint, n0, n1, n0);
    if (cap) m.tri([0, 0, zFront], D, Cc, paint, [0, 0, 1], [0, 0, 1], [0, 0, 1]);
  }
}

/** A box without its back (-z) face, centred at (x, y, z) in the frame in force. */
function slab(m, paint, sx, sy, sz, x, y, z) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const p = (i, j, k) => [x + hx * i, y + hy * j, z + hz * k];
  m.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), paint);         // +z
  m.quad(p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1), paint);         // +x
  m.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), paint);     // -x
  m.quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), paint);         // +y
  m.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), paint);     // -y
}

// ------------------------------------------------------------------------------------------------ the tyre
/**
 * The tyre as one lathe of (r, z) about the axle, the outer face towards +z. Each point of the profile has a
 * soft or a hard normal (hard: the two segments round it keep their own, a crisp edge). Segments 0..3 (the inner
 * wall, the inner shoulder and the crown) are left out over the top of the wheel; segments 4..7 are the
 * outer shoulder and the sidewall with its relief, drawn all round.
 */
function tyre(m, R, hw, rimR, seg, P, flatY, open) {
  const rho = R - rimR;
  const prof = [
    [rimR + 0.004, -hw * 0.86, 1],     // 0 bead, inner
    [rimR + rho * 0.68, -hw, 0],       // 1 the bulge of the inner wall
    [R, -hw * 0.8, 1],                 // 2 the inner edge of the crown
    [R - 0.004, 0, 1],                 // 3 the groove along the crown
    [R, hw * 0.8, 1],                  // 4 the outer edge of the crown
    [rimR + rho * 0.68, hw, 0],        // 5 the bulge of the outer sidewall
    [rimR + rho * 0.34, hw * 0.94, 1], // 6 the valley
    [rimR + rho * 0.14, hw * 0.99, 1], // 7 the top of the rim-guard rib
    [rimR + 0.004, hw * 0.88, 1],      // 8 bead, outer
  ];
  const paints = [C.sidewall, C.sidewall, C.tyre, C.tyre, C.sidewall, C.sidewall, C.rubberRib, C.bead];
  const norm = prof.slice(0, -1).map(([r0, z0], k) => {
    const [r1, z1] = prof[k + 1], dr = r1 - r0, dz = z1 - z0, l = Math.hypot(dr, dz) || 1;
    return [dz / l, -dr / l];              // (radial, axial) of the outward normal of the segment
  });
  const pointNormal = (k, side) => {       // the normal at profile point k seen from the segment on `side` (-1: before it, +1: after it)
    const own = norm[side < 0 ? k - 1 : k];
    if (prof[k][2] || k === 0 || k === prof.length - 1) return own;
    const a = norm[k - 1], b = norm[k], x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };
  // a flat tyre is pressed against the ground under it
  const ring = (r, z, a) => {
    const p = [r * Math.cos(a), r * Math.sin(a), z];
    if (p[1] >= flatY) return p;
    const k = flatY - p[1];
    return [p[0], flatY, p[2] + Math.sign(p[2]) * k * 0.35];
  };
  const a0 = -TAU / 4;                     // a corner at the bottom
  for (let s = 0; s < seg; s++) {
    const t0 = a0 + (s / seg) * TAU, t1 = a0 + ((s + 1) / seg) * TAU, mid = Math.sin((t0 + t1) / 2);
    const hidden = !open && mid > 0.5;     // over the top of the wheel
    for (let k = 0; k < prof.length - 1; k++) {
      if (hidden && k < 4) continue;
      const [r0, z0] = prof[k], [r1, z1] = prof[k + 1], paint = P(paints[k]);
      const na = pointNormal(k, 1), nb = pointNormal(k + 1, -1);
      const n = (nn, t) => [Math.cos(t) * nn[0], Math.sin(t) * nn[0], nn[1]];
      const A = ring(r0, z0, t0), B = ring(r0, z0, t1), Cc = ring(r1, z1, t1), D = ring(r1, z1, t0);
      m.tri(A, B, Cc, paint, n(na, t0), n(na, t1), n(nb, t1)); m.tri(A, Cc, D, paint, n(na, t0), n(nb, t1), n(nb, t0));
    }
  }
}

/** Blades across the crown of a drag tyre: an edge and a top each, standing 7 mm out of it. */
function lugs(m, R, W, seg) {
  const n = Math.round(seg * 1.6), hw = 0.002, r0 = R - 0.001, r1 = R + 0.0072;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, ca = Math.cos(a), sa = Math.sin(a), side = i % 2 ? 0.05 : -0.05;
    const za = (side - 0.25) * W, zb = (side + 0.25) * W;
    const q = (r, t, z) => [ca * r - sa * t, sa * r + ca * t, z];
    const paint = C.sidewall;
    m.quad(q(r1, -hw, za), q(r1, hw, za), q(r1, hw, zb), q(r1, -hw, zb), paint);                  // top
    m.quad(q(r0, hw, za), q(r1, hw, za), q(r1, hw, zb), q(r0, hw, zb), paint);                    // the leading edge
    m.quad(q(r0, -hw, zb), q(r1, -hw, zb), q(r1, -hw, za), q(r0, -hw, za), paint);                // the trailing edge
    m.quad(q(r0, -hw, zb), q(r0, hw, zb), q(r1, hw, zb), q(r1, -hw, zb), paint);                  // the ends
    m.quad(q(r0, hw, za), q(r0, -hw, za), q(r1, -hw, za), q(r1, hw, za), paint);
  }
}

// ------------------------------------------------------------------------------------------------ the wheel
/**
 * One wheel at the origin, its axle along z, the outer face towards +z: tyre (tread and sidewall), rim with
 * the spokes of its style, hub, brake disc and calliper. A burnt wheel has a flat, charred tyre, and its steel bands showing; a wheel of a
 * wreck that has not burnt (flat, the fifth argument, without isBurnt) has a flat tyre of its own rubber, no ring, no blades of a drag
 * tyre. o.open: the wheel stands outside the body, so nothing of its tyre is left out.
 */
export function buildWheel(R, W, o, isBurnt, flat = isBurnt) {
  const m = new Mesher(), hw = W / 2, rimR = o.rimR ?? R * 0.68;
  const P = (p) => (isBurnt ? burnt(p) : p);
  const flatY = flat ? -R * 0.8 + 0.012 : -9;
  const seg = o.seg ?? tyreSides(R), rseg = seg >= 22 ? 18 : 16;
  tyre(m, R, hw, rimR, seg, P, flatY, !!o.open);
  // tread blocks: shallow grooves across the crown
  if (!flat && o.tread) lugs(m, R, W, seg);
  // the lip at the face of the rim, a ring facing out
  const face = hw * 0.78, style = o.style || 'spoke5';
  const ring = (r, z, a) => [r * Math.cos(a), r * Math.sin(a), z];
  for (let s = 0; s < rseg; s++) {
    const a0 = (s / rseg) * TAU, a1 = ((s + 1) / rseg) * TAU;
    const L0 = ring(rimR - 0.016, face + 0.004, a0), L1 = ring(rimR - 0.016, face + 0.004, a1), L2 = ring(rimR + 0.006, face, a1), L3 = ring(rimR + 0.006, face, a0);
    m.quad(L0, L3, L2, L1, P(o.lip ?? o.rim ?? C.rimSilver));
  }
  const slotted = COVERED.has(style);
  {
    // the rim barrel, seen through the spokes (facing the axle); behind the slots of a cover the brake is what is seen, not the barrel
    if (!slotted) for (let s = 0; s < rseg; s++) {
      const a0 = (s / rseg) * TAU, a1 = ((s + 1) / rseg) * TAU;
      const A = ring(rimR, -hw * 0.8, a0), B = ring(rimR, -hw * 0.8, a1), Cc = ring(rimR, face, a1), D = ring(rimR, face, a0);
      const i0 = [-Math.cos(a0), -Math.sin(a0), 0], i1 = [-Math.cos(a1), -Math.sin(a1), 0];
      m.tri(A, D, Cc, P(C.rimDark), i0, i0, i1);
      m.tri(A, Cc, B, P(C.rimDark), i0, i1, i1);
    }
    // the brake disc (its face and its edge: the back of it faces the car) and its calliper behind the spokes
    const discR = rimR * 0.82, discZ = -hw * 0.15, dseg = slotted ? 10 : 14;
    annulus(m, P(C.disc), discR * 0.42, discR, discZ + 0.014, dseg);
    for (let s = 0; s < dseg; s++) {
      const a0 = (s / dseg) * TAU, a1 = ((s + 1) / dseg) * TAU;
      const n0 = [Math.cos(a0), Math.sin(a0), 0], n1 = [Math.cos(a1), Math.sin(a1), 0];
      const A = ring(discR, discZ - 0.014, a0), B = ring(discR, discZ - 0.014, a1), Cc = ring(discR, discZ + 0.014, a1), D = ring(discR, discZ + 0.014, a0);
      m.tri(A, B, Cc, P(C.disc), n0, n1, n1); m.tri(A, Cc, D, P(C.disc), n0, n1, n0);
    }
    drum(m, P(C.hub), discR * 0.42, -hw * 0.05 - 0.03, -hw * 0.05 + 0.03, 8);
    const cal = P(o.caliper === 'red' ? C.caliperRed : C.caliperGrey);
    // the hex cover is open in every other facet, and the calliper stands in the middle of one of them
    m.with(place(0, 0, -hw * 0.12, 0, 0, o.caliperAt ?? (style === 'hex' ? Math.PI / 2 : 2.2)), () => slab(m, cal, rimR * 0.36, rimR * 0.5, 0.075, discR * 0.86, 0, 0));
  }
  // the face of the rim, by style
  rimFace(m, style, rimR, face, P, o);
  // centre cap
  fan(m, P(o.cap ?? C.hub), 0, 0, rimR * 0.13, face + 0.005, 8);
  if (isBurnt) {
    // the tyre burnt down to its steel bands in places
    m.cyl(C.wire, R * 0.86, W * 0.5, 0, -0.002, 0, 'z', 10, R * 0.86, true);
  }
  return m;
}

// ------------------------------------------------------------------------------------------------ the far level
/** Sides of the drum a far wheel is: even, with a flat side at the top and at the bottom (corners at 0 and 180 degrees, so that the length of the wheel is its diameter). */
const FAR_SIDES = 10;

/**
 * A wheel of the far level (wave 18, task 06): a tyre as a drum of ten sides with its outer face, and the face of the rim on it as a ten-sided
 * disc of the colour of the rim of the style: 40 triangles instead of 300 to 600. No brake, no spokes, no tread, no inner side (the drum is
 * inside the body, whose arch the far level does not cut, and what is left to see of it is the tyre under the sill and the disc against the
 * door). The same axle and the same outer face as buildWheel, so that the two levels put a wheel where the other puts it. A flat tyre (a burnt car
 * and a wreck) is the same drum: Car has lowered the centre of the wheel to 0.8 of its radius, and what is left under the ground is under the ground.
 * o.open: the wheel stands outside the body, so its inner face is drawn too.
 */
export function buildWheelFar(R, W, o, isBurnt) {
  const m = new Mesher(), hw = W / 2, seg = FAR_SIDES;
  const P = (p) => (isBurnt ? burnt(p) : p);
  const r = R, rimR = Math.min(o.rimR ?? R * 0.68, r * 0.92);
  const tyrePaint = P(C.tyre), rimPaint = P(COVERED.has(o.style) ? C.aero : (o.rim ?? C.rimSilver));
  const at = (rad, z, s) => { const a = (s / seg) * TAU; return [rad * Math.cos(a), rad * Math.sin(a), z]; };
  for (let s = 0; s < seg; s++) {
    const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU, n0 = [Math.cos(a0), Math.sin(a0), 0], n1 = [Math.cos(a1), Math.sin(a1), 0];
    const A = at(r, -hw, s), B = at(r, -hw, s + 1), Cc = at(r, hw, s + 1), D = at(r, hw, s);
    m.tri(A, B, Cc, tyrePaint, n0, n1, n1); m.tri(A, Cc, D, tyrePaint, n0, n1, n0);
    m.tri([0, 0, hw], D, Cc, tyrePaint, [0, 0, 1], [0, 0, 1], [0, 0, 1]);
    const z = hw + 0.003;
    m.tri([0, 0, z], at(rimR, z, s), at(rimR, z, s + 1), rimPaint, [0, 0, 1], [0, 0, 1], [0, 0, 1]);
    if (o.open) m.tri([0, 0, -hw], at(r, -hw, s + 1), at(r, -hw, s), tyrePaint, [0, 0, -1], [0, 0, -1], [0, 0, -1]);
  }
  return m;
}

/** A spoke from radius r0 to r1 at angle a, w0/w1 wide, bent by twist (radians from hub to rim), dished. */
function spoke(m, paint, a, r0, r1, w0, w1, z0, z1, th, twist = 0, n = 3) {
  const rows = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, r = lerp(r0, r1, t), ang = a + twist * t, w = lerp(w0, w1, t) / 2, z = lerp(z0, z1, t);
    const da = w / r;
    rows.push([[r * Math.cos(ang - da), r * Math.sin(ang - da), z], [r * Math.cos(ang + da), r * Math.sin(ang + da), z]]);
  }
  for (let i = 0; i < n; i++) {
    const [a0, b0] = rows[i], [a1, b1] = rows[i + 1];
    m.quad(a0, a1, b1, b0, paint);                 // face (towards +z)
    const dn = (p) => [p[0], p[1], p[2] - th];
    m.quad(a0, dn(a0), dn(a1), a1, paint);         // one edge
    m.quad(b0, b1, dn(b1), dn(b0), paint);         // the other edge
  }
}

export function rimFace(m, style, rimR, face, P, o) {
  const r0 = rimR * 0.2, r1 = rimR - 0.004, dish = o.dish ?? 0.035;
  const main = P(o.rim ?? C.rimSilver);
  // the hub boss: its side and its flat top, the disc under it is not drawn
  drum(m, main, r0, face - 0.055 - dish, face - 0.005 - dish, 8);
  switch (style) {
    case 'aero': {
      // a flat cover with five swept blades lighter than it: a dark ring at the hub and one at the rim, and between the blades the brake
      annulus(m, P(C.aero), r0, r0 * 1.9, face - 0.012, 8);
      annulus(m, P(C.aero), r1 * 0.9, r1, face - 0.012, 12);
      for (let i = 0; i < 5; i++) spoke(m, P(o.blade ?? C.rimGrey), (i / 5) * TAU, r0 * 1.1, r1 * 0.97, 0.05, 0.11, face - 0.004, face - 0.006, 0.01, 0.9, 2);
      break;
    }
    case 'spoke5': {
      for (let i = 0; i < 5; i++) for (const d of [-0.11, 0.11]) spoke(m, main, (i / 5) * TAU + d, r0, r1, 0.045, 0.035, face - dish, face, 0.03, 0, 1);
      break;
    }
    case 'spoke6': {
      for (let i = 0; i < 6; i++) spoke(m, main, (i / 6) * TAU, r0, r1, 0.07, 0.045, face - dish, face, 0.035, 0, 1);
      break;
    }
    case 'spoke10': {
      for (let i = 0; i < 10; i++) spoke(m, main, (i / 10) * TAU, r0, r1, 0.03, 0.028, face - dish, face, 0.03, 0.12, 1);
      break;
    }
    case 'turbine': {
      annulus(m, P(C.rimDark), r0, r0 * 1.8, face - 0.03, 8);
      annulus(m, P(C.rimDark), r1 * 0.88, r1, face - 0.03, 12);
      for (let i = 0; i < 12; i++) spoke(m, main, (i / 12) * TAU, r0, r1, 0.04, 0.05, face - dish * 0.5, face, 0.02, 0.55, 2);
      break;
    }
    case 'blade': {
      for (let i = 0; i < 10; i++) spoke(m, main, (i / 10) * TAU, r0, r1, 0.03, 0.065, face - dish, face, 0.03, 0.75, 2);
      break;
    }
    case 'hex': {
      // the pickup's cover: six flat facets round a hexagonal hub, dark; every other one is a slot, with the brake behind it
      const n = 6;
      for (let i = 0; i < n; i++) {
        if (i % 2 === 0) continue;
        const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
        const A = [r0 * Math.cos(a0), r0 * Math.sin(a0), face], B = [r0 * Math.cos(a1), r0 * Math.sin(a1), face];
        const am = (a0 + a1) / 2;
        const Cc = [r1 * Math.cos(a1), r1 * Math.sin(a1), face - 0.025], D = [r1 * Math.cos(a0), r1 * Math.sin(a0), face - 0.025];
        const M = [r1 * Math.cos(am), r1 * Math.sin(am), face - 0.02];
        const p = P(i % 2 ? C.aero : C.rimGrey);
        m.tri(A, D, M, p); m.tri(A, M, B, p); m.tri(B, M, Cc, p);
      }
      break;
    }
    case 'truck': {
      // a steel disc: dished plate with hand holes and ten nuts
      const ringR = rimR * 0.62;
      annulus(m, main, r0, ringR * 0.8, face - dish, 12);
      annulus(m, main, ringR * 1.25, r1, face - dish * 0.5, 16);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        fan(m, P(C.rimSilver), Math.cos(a) * ringR * 0.55, Math.sin(a) * ringR * 0.55, 0.016, face - dish + 0.012, 6);
      }
      for (let i = 0; i < 5; i++) spoke(m, main, (i / 5) * TAU + 0.3, ringR * 0.8, ringR * 1.25, 0.12, 0.14, face - dish, face - dish * 0.5, 0.01, 0, 1);
      break;
    }
    default: break;
  }
}
