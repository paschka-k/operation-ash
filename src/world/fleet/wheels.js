// The wheels: a tyre with its sidewall and tread, the rim barrel, the face of the rim in the style of the model, the
// brake disc and the calliper. A wheel is built once per kind and copied into every car (the cache WHEELS).

import { TAU, lerp, place } from './math.js';
import { C, burnt } from './surfaces.js';
import { Mesher } from './mesher.js';

export const WHEELS = new Map();
export function wheelMesher(key, make) {
  let w = WHEELS.get(key);
  if (!w) { w = make(); WHEELS.set(key, w); }
  return w;
}

/**
 * One wheel at the origin, its axle along z, the outer face towards +z: tyre (tread and sidewall), rim with
 * the spokes of its style, hub, brake disc and calliper. A burnt wheel has a flat, charred tyre.
 */
export function buildWheel(R, W, o, isBurnt) {
  const m = new Mesher(), hw = W / 2, rimR = o.rimR ?? R * 0.68;
  const P = (p) => (isBurnt ? burnt(p) : p);
  const flatY = isBurnt ? -R * 0.8 + 0.012 : -9;
  // the tyre: lathe of (r, z) about z; a flat one is pressed against the ground under it
  const prof = [
    [rimR + 0.004, -hw * 0.84], [rimR + (R - rimR) * 0.4, -hw * 1.0], [R - (R - rimR) * 0.22, -hw * 0.98],
    [R - 0.01, -hw * 0.86], [R, -hw * 0.6], [R, hw * 0.6], [R - 0.01, hw * 0.86],
    [R - (R - rimR) * 0.22, hw * 0.98], [rimR + (R - rimR) * 0.4, hw * 1.0], [rimR + 0.004, hw * 0.84],
  ];
  const seg = o.seg ?? 22;
  const ring = (r, z, a) => [r * Math.cos(a), r * Math.sin(a), z];
  const squash = (p) => {
    if (p[1] >= flatY) return p;
    const k = (flatY - p[1]);
    return [p[0], flatY, p[2] + Math.sign(p[2]) * k * 0.35];
  };
  for (let s = 0; s < seg; s++) {
    const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU;
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, z0] = prof[k], [r1, z1] = prof[k + 1];
      const tread = k >= 3 && k <= 5;
      const paint = P(tread ? C.tyre : C.sidewall);
      const A = squash(ring(r0, z0, a0)), B = squash(ring(r0, z0, a1)), Cc = squash(ring(r1, z1, a1)), D = squash(ring(r1, z1, a0));
      // smooth normals round the tyre: from the profile's own slope
      const nz0 = -(r1 - r0), nr0 = z1 - z0, l = Math.hypot(nz0, nr0) || 1;
      const nA = [Math.cos(a0) * nr0 / l, Math.sin(a0) * nr0 / l, nz0 / l], nB = [Math.cos(a1) * nr0 / l, Math.sin(a1) * nr0 / l, nz0 / l];
      m.tri(A, B, Cc, paint, nA, nB, nB); m.tri(A, Cc, D, paint, nA, nB, nA);
    }
  }
  // tread blocks: shallow grooves across the crown
  if (!isBurnt && o.tread) {
    const n = Math.round(seg * 2.5);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      m.box(C.sidewall, 0.012, 0.004, W * 0.5, Math.cos(a) * (R + 0.0012), Math.sin(a) * (R + 0.0012), (i % 2 ? 0.05 : -0.05) * W, 0, 0, a);
    }
  }
  // the rim barrel, seen through the spokes (facing the axle), and the lip at the face
  const face = hw * 0.78;
  const barrel = [];
  for (let s = 0; s < seg; s++) {
    const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU;
    const A = ring(rimR, -hw * 0.8, a0), B = ring(rimR, -hw * 0.8, a1), Cc = ring(rimR, face, a1), D = ring(rimR, face, a0);
    const i0 = [-Math.cos(a0), -Math.sin(a0), 0], i1 = [-Math.cos(a1), -Math.sin(a1), 0];
    m.tri(A, D, Cc, P(C.rimDark), i0, i0, i1);
    m.tri(A, Cc, B, P(C.rimDark), i0, i1, i1);
    // the lip: a ring facing out
    const L0 = ring(rimR - 0.016, face + 0.004, a0), L1 = ring(rimR - 0.016, face + 0.004, a1), L2 = ring(rimR + 0.006, face, a1), L3 = ring(rimR + 0.006, face, a0);
    m.quad(L0, L3, L2, L1, P(o.lip ?? o.rim ?? C.rimSilver));
  }
  // the brake disc and its calliper behind the spokes
  const discR = rimR * 0.82;
  m.cyl(P(C.disc), discR, 0.028, 0, 0, -hw * 0.15, 'z', 18);
  m.cyl(P(C.hub), discR * 0.42, 0.06, 0, 0, -hw * 0.05, 'z', 10);
  const cal = P(o.caliper === 'red' ? C.caliperRed : C.caliperGrey);
  m.box(cal, 0.1, rimR * 0.36, 0.09, 0, 0, 0, 0, 0, 0);
  m.with(place(0, 0, -hw * 0.12, 0, 0, o.caliperAt ?? 2.2), () => m.box(cal, rimR * 0.36, rimR * 0.5, 0.075, discR * 0.86, 0, 0));
  // the face of the rim, by style
  rimFace(m, o.style || 'spoke5', rimR, face, P, o);
  // centre cap
  m.cyl(P(o.cap ?? C.hub), rimR * 0.13, 0.03, 0, 0, face - 0.01, 'z', 10);
  if (isBurnt) {
    // the tyre burnt down to its steel bands in places
    m.cyl(C.wire, R * 0.86, W * 0.5, 0, -0.002, 0, 'z', 14, R * 0.86, true);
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
  const r0 = rimR * 0.2, r1 = rimR - 0.008, dish = o.dish ?? 0.035;
  const main = P(o.rim ?? C.rimSilver);
  const disc = (paint, rA, rB, z, seg = 20) => {
    const prof = [[rA, z], [rB, z]];
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU;
      const A = [prof[0][0] * Math.cos(a0), prof[0][0] * Math.sin(a0), z], B = [prof[0][0] * Math.cos(a1), prof[0][0] * Math.sin(a1), z];
      const Cc = [rB * Math.cos(a1), rB * Math.sin(a1), z], D = [rB * Math.cos(a0), rB * Math.sin(a0), z];
      m.quad(A, D, Cc, B, paint);
    }
  };
  // the hub boss
  m.cyl(main, r0, 0.05, 0, 0, face - 0.03 - dish, 'z', 12);
  disc(main, 0, r0, face - 0.005 - dish, 12);
  switch (style) {
    case 'aero': {
      // a flat cover, dark, with five swept blades lighter than it
      disc(P(C.aero), r0, r1, face - 0.012, 22);
      for (let i = 0; i < 5; i++) spoke(m, P(o.blade ?? C.rimGrey), (i / 5) * TAU, r0 * 1.1, r1 * 0.97, 0.05, 0.11, face - 0.004, face - 0.006, 0.01, 0.9, 3);
      break;
    }
    case 'spoke5': {
      for (let i = 0; i < 5; i++) for (const d of [-0.11, 0.11]) spoke(m, main, (i / 5) * TAU + d, r0, r1, 0.045, 0.035, face - dish, face, 0.03, 0, 2);
      break;
    }
    case 'spoke6': {
      for (let i = 0; i < 6; i++) spoke(m, main, (i / 6) * TAU, r0, r1, 0.07, 0.045, face - dish, face, 0.035, 0, 2);
      break;
    }
    case 'spoke10': {
      for (let i = 0; i < 10; i++) spoke(m, main, (i / 10) * TAU, r0, r1, 0.03, 0.028, face - dish, face, 0.03, 0.12, 2);
      break;
    }
    case 'turbine': {
      disc(P(C.rimDark), r0, r1, face - 0.03, 20);
      for (let i = 0; i < 12; i++) spoke(m, main, (i / 12) * TAU, r0, r1, 0.04, 0.05, face - dish * 0.5, face, 0.02, 0.55, 3);
      break;
    }
    case 'blade': {
      for (let i = 0; i < 10; i++) spoke(m, main, (i / 10) * TAU, r0, r1, 0.03, 0.065, face - dish, face, 0.03, 0.75, 3);
      break;
    }
    case 'hex': {
      // the pickup's cover: six flat facets round a hexagonal hub, dark
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
        const A = [r0 * Math.cos(a0), r0 * Math.sin(a0), face], B = [r0 * Math.cos(a1), r0 * Math.sin(a1), face];
        const am = (a0 + a1) / 2;
        const Cc = [r1 * Math.cos(a1), r1 * Math.sin(a1), face - 0.025], D = [r1 * Math.cos(a0), r1 * Math.sin(a0), face - 0.025];
        const M = [r1 * 1.0 * Math.cos(am), r1 * Math.sin(am), face - 0.02];
        m.tri(A, D, M, P(i % 2 ? C.aero : C.rimGrey)); m.tri(A, M, B, P(i % 2 ? C.aero : C.rimGrey)); m.tri(B, M, Cc, P(i % 2 ? C.aero : C.rimGrey));
      }
      disc(P(C.aero), r1 * 0.98, r1, face - 0.025, 24);
      break;
    }
    case 'truck': {
      // a steel disc: dished plate with hand holes and ten nuts
      const ringR = rimR * 0.62;
      disc(main, r0, ringR * 0.8, face - dish, 20);
      disc(main, ringR * 1.25, r1, face - dish * 0.5, 22);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        m.cyl(P(C.rimSilver), 0.016, 0.04, Math.cos(a) * ringR * 0.55, Math.sin(a) * ringR * 0.55, face - dish + 0.01, 'z', 6);
      }
      for (let i = 0; i < 5; i++) spoke(m, main, (i / 5) * TAU + 0.3, ringR * 0.8, ringR * 1.25, 0.12, 0.14, face - dish, face - dish * 0.5, 0.01, 0, 1);
      break;
    }
    default: break;
  }
}
