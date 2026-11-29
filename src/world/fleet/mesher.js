// The Mesher: triangles with per-vertex colour and surface (metalness, roughness, glow), under a transform.
// Every vehicle part (hull strips, wheels, seats) is built into one of these and merged by Car.

import * as THREE from 'three';
import { clamp, vnoise, place } from './math.js';
import { C } from './surfaces.js';

const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color(), _c4 = new THREE.Color();
_c2.setHex(C.ash.color); _c3.setHex(C.rust.color); _c4.setHex(C.soot.color);

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();

/** Triangles with per-vertex colour and surface (metalness, roughness, glow), under a transform. */
export class Mesher {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.surf = [];
    this.matrix = null; this.flip = false;
    this.shade = null;       // (x, y, z) -> a factor on the colour of the vertex there (in the frame of this mesher): the occlusion by corners
    this.coarse = false;     // the far level of a model (wave 18): the small parts are left out, the round ones have fewer sides, a box has no cuts
  }

  /**
   * Whether a part of a far model is too small to be seen from where the far level is looked at, by its box (three sizes, the smallest first):
   * under a quarter of a metre every way, or a rod (its two smaller sizes under 6 cm), or a thin sheet (3 cm) that is no panel (its middle
   * size under 70 cm). A paint that glows is a lamp and is never left out.
   */
  _small(g, paint) {
    if (paint && paint.glow > 0) return false;
    g.computeBoundingBox();
    const b = g.boundingBox, s = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((p, q) => p - q);
    return s[2] < 0.25 || s[1] < 0.06 || (s[0] < 0.03 && s[1] < 0.7);
  }

  /** Run fn with every vertex it adds moved by m (after any transform already in force). */
  with(m, fn) {
    const prev = this.matrix, prevFlip = this.flip;
    this.matrix = prev ? prev.clone().multiply(m) : m.clone();
    this.flip = this.matrix.determinant() < 0;
    _nm.getNormalMatrix(this.matrix);
    this._nm = _nm.clone();
    fn();
    this.matrix = prev; this.flip = prevFlip;
    if (prev) { _nm.getNormalMatrix(prev); this._nm = _nm.clone(); } else this._nm = null;
  }

  _vert(p, n, paint) {
    _v.set(p[0], p[1], p[2]); _n.set(n[0], n[1], n[2]);
    if (this.matrix) { _v.applyMatrix4(this.matrix); _n.applyMatrix3(this._nm).normalize(); }
    this.pos.push(_v.x, _v.y, _v.z);
    this.nor.push(_n.x, _n.y, _n.z);
    const lin = paint.lin || (paint.lin = new THREE.Color(paint.color));
    const at = this.col.length;
    if (paint.mottle) {
      // soot with patches of grey ash and rust, by place on the body
      const a = vnoise(_v.x * 2.3 + 11, _v.y * 2.3, _v.z * 2.3), b = vnoise(_v.x * 4.1, _v.y * 4.1 + 7, _v.z * 4.1);
      _c1.copy(_c4).lerp(_c2, clamp((a - 0.5) * 2.6, 0, 0.8)).lerp(_c3, clamp((b - 0.6) * 3, 0, 0.7));
      _c1.multiplyScalar(0.88 + 0.24 * vnoise(_v.x * 9, _v.y * 9, _v.z * 9));   // a narrow range: the soot of the palette is the floor of the light
      this.col.push(_c1.r, _c1.g, _c1.b);
    } else if (paint.brushed) {
      const k = 0.94 + 0.1 * vnoise(_v.x * 1.7, _v.y * 6, _v.z * 1.7);
      this.col.push(lin.r * k, lin.g * k, lin.b * k);
    } else this.col.push(lin.r, lin.g, lin.b);
    if (this.shade) { const k = this.shade(_v.x, _v.y, _v.z); this.col[at] *= k; this.col[at + 1] *= k; this.col[at + 2] *= k; }
    this.surf.push(paint.metal ?? 0, paint.rough ?? 0.8, paint.glow ?? 0);
  }

  /** One triangle; n: one normal for all three or [na, nb, nc]. */
  tri(a, b, c, paint, na = null, nb = null, nc = null) {
    if (!paint) return;
    if (!na) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-12) return;
      nx /= l; ny /= l; nz /= l;
      na = nb = nc = [nx, ny, nz];
    }
    if (this.flip) { this._vert(a, na, paint); this._vert(c, nc, paint); this._vert(b, nb, paint); }
    else { this._vert(a, na, paint); this._vert(b, nb, paint); this._vert(c, nc, paint); }
  }

  quad(a, b, c, d, paint) { this.tri(a, b, c, paint); this.tri(a, c, d, paint); }

  /** A three.js geometry, placed by m, in one paint. shape(x, y, z) may move each vertex (local space). */
  geo(g, paint, m = null, shape = null, skip = null) {
    if (this.coarse && this._small(g, paint)) { g.dispose(); return; }
    const gg = g.index ? g.toNonIndexed() : g;
    if (!gg.attributes.normal) gg.computeVertexNormals();
    const P = gg.attributes.position, N = gg.attributes.normal;
    const run = () => {
      for (let i = 0; i + 2 < P.count; i += 3) {
        if (skip && skip.has(i / 3)) continue;
        const pts = [], ns = [];
        for (let k = 0; k < 3; k++) {
          let p = [P.getX(i + k), P.getY(i + k), P.getZ(i + k)];
          if (shape) p = shape(p);
          pts.push(p); ns.push([N.getX(i + k), N.getY(i + k), N.getZ(i + k)]);
        }
        this.tri(pts[0], pts[1], pts[2], paint, ns[0], ns[1], ns[2]);
      }
    };
    if (m) this.with(m, run); else run();
    g.dispose(); if (gg !== g) gg.dispose();
  }

  /**
   * A box (sizes along x, y, z) centred at (x, y, z), turned by (rx, ry, rz). o.seg: [nx, ny, nz] cuts of its faces (a panel that takes
   * a shade by corners needs vertices there); o.skip: faces left out, of 'px', 'nx', 'py', 'ny', 'pz', 'nz' (a bottom nobody sees).
   */
  box(paint, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0, o = null) {
    const seg = (!this.coarse && o && o.seg) || [1, 1, 1], g = new THREE.BoxGeometry(sx, sy, sz, seg[0], seg[1], seg[2]);
    let skip = null;
    if (o && o.skip) {
      skip = new Set();
      const order = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
      for (const name of o.skip) { const grp = g.groups[order.indexOf(name)]; for (let t = grp.start / 3; t < (grp.start + grp.count) / 3; t++) skip.add(t); }
    }
    this.geo(g, paint, place(x, y, z, rx, ry, rz), null, skip);
  }

  /**
   * A cushion: a box with rounded edges, as a superellipsoid (a sphere whose points are pushed out towards the corners of its box by the
   * power e: 1 is the sphere, a small number is the box). o.seg: [round, rings] of the sphere, o.e. Few triangles: (round * rings * 2 - 2 * round).
   */
  pill(paint, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0, o = {}) {
    const [w, h] = o.seg || [8, 4], e = o.e ?? 0.45, g = new THREE.SphereGeometry(1, w, h), P = g.attributes.position;
    const f = (c, size) => Math.sign(c) * Math.pow(Math.abs(c), e) * size / 2;
    for (let i = 0; i < P.count; i++) P.setXYZ(i, f(P.getX(i), sx), f(P.getY(i), sy), f(P.getZ(i), sz));
    g.computeVertexNormals();
    this.geo(g, paint, place(x, y, z, rx, ry, rz));
  }

  /** A flat strip from point a to point b, `width` wide, facing n (a seam laid on a cushion): two triangles. */
  strip(paint, a, b, width, n) {
    if (this.coarse) return;       // a seam laid on a cushion: not seen from far
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], s = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], l = Math.hypot(...s) || 1, k = width / 2 / l;
    const w = [s[0] * k, s[1] * k, s[2] * k];
    const A = [a[0] - w[0], a[1] - w[1], a[2] - w[2]], B = [b[0] - w[0], b[1] - w[1], b[2] - w[2]], C = [b[0] + w[0], b[1] + w[1], b[2] + w[2]], D = [a[0] + w[0], a[1] + w[1], a[2] + w[2]];
    const t = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])];
    if (t[0] * n[0] + t[1] * n[1] + t[2] * n[2] >= 0) this.quad(A, B, C, D, paint); else this.quad(A, D, C, B, paint);
  }

  /** A cylinder of radius r (r2 at the far end) and length len along 'x', 'y' or 'z', centred at (x, y, z). */
  cyl(paint, r, len, x, y, z, axis = 'y', seg = 10, r2 = r, open = false) {
    const g = new THREE.CylinderGeometry(r2, r, len, this.coarse ? Math.min(seg, 8) : seg, 1, open);
    if (axis === 'x') g.rotateZ(-Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    this.geo(g, paint);
  }

  /** A tube from point a to point b. */
  tube(paint, a, b, r, seg = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    if (len < 1e-4) return;
    const g = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
    const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1));
    this.geo(g, paint, m);
  }

  /**
   * A flat part cut from a side view: outline [[x, y], ...] (any order round), from z0 to z1. Convex or not
   * (three triangulates it).
   */
  plate(paint, outline, z0, z1) {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, curveSegments: 4 });
    g.translate(0, 0, z0);
    this.geo(g, paint);
  }

  /** Add everything of another mesher, placed by m. */
  merge(other, m = null) {
    const run = () => {
      const P = other.pos, N = other.nor, Cc = other.col, S = other.surf;
      for (let i = 0; i < P.length; i += 9) {
        const order = this.flip ? [0, 2, 1] : [0, 1, 2];
        for (const k of order) {
          const o = i + k * 3;
          _v.set(P[o], P[o + 1], P[o + 2]); _n.set(N[o], N[o + 1], N[o + 2]);
          if (this.matrix) { _v.applyMatrix4(this.matrix); _n.applyMatrix3(this._nm).normalize(); }
          this.pos.push(_v.x, _v.y, _v.z); this.nor.push(_n.x, _n.y, _n.z);
          this.col.push(Cc[o], Cc[o + 1], Cc[o + 2]); this.surf.push(S[o], S[o + 1], S[o + 2]);
        }
      }
    };
    if (m) this.with(m, run); else run();
  }

  get triangles() { return this.pos.length / 9; }

  /** The geometry: position, normal, colour, surf and uv (box projection, in metres times uvScale). */
  geometry(uvScale = 0.8) {
    const n = this.pos.length / 3, P = this.pos, uv = new Float32Array(n * 2);
    for (let t = 0; t + 2 < n; t += 3) {
      const o = t * 3;
      const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2];
      const vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2];
      const ax = Math.abs(uy * vz - uz * vy), ay = Math.abs(uz * vx - ux * vz), az = Math.abs(ux * vy - uy * vx);
      for (let k = 0; k < 3; k++) {
        const i = t + k, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        if (ax >= ay && ax >= az) { uv[i * 2] = z * uvScale; uv[i * 2 + 1] = y * uvScale; }
        else if (ay >= az) { uv[i * 2] = x * uvScale; uv[i * 2 + 1] = z * uvScale; }
        else { uv[i * 2] = x * uvScale; uv[i * 2 + 1] = y * uvScale; }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.surf, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }
}
