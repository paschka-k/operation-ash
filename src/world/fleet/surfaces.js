// The paints of the vehicles: the palette of every surface (colour, metalness, roughness, glow), the paint of
// a body by its name, and the burnt versions of them. A paint is a plain object; the Mesher writes it per vertex.

import * as THREE from 'three';
import { PAINTS } from '../../core/fleet.js';

// ------------------------------------------------------------------------------------------- paints
/** Surface paints: sRGB colour, metalness, roughness, glow (emission in units of the colour). */
export const C = {
  under: { color: 0x121314, metal: 0.1, rough: 0.9 },
  well: { color: 0x0b0b0c, metal: 0, rough: 0.95 },
  trim: { color: 0x0c0d0f, metal: 0.35, rough: 0.22 },
  matte: { color: 0x17181a, metal: 0, rough: 0.72 },
  grille: { color: 0x0e0f10, metal: 0.2, rough: 0.55 },
  glass: { color: 0x07090c, metal: 0.6, rough: 0.05 },
  clear: { color: 0x34434d, metal: 0.55, rough: 0.04 },
  tank: { color: 0xa3150f, metal: 0.3, rough: 0.35 },
  chrome: { color: 0xc9ccd0, metal: 1, rough: 0.14 },
  tyre: { color: 0x151515, metal: 0, rough: 0.93 },
  sidewall: { color: 0x1d1d1f, metal: 0, rough: 0.8 },
  rimSilver: { color: 0xa3a8ae, metal: 0.92, rough: 0.28 },
  rimGrey: { color: 0x4a4e54, metal: 0.8, rough: 0.34 },
  rimDark: { color: 0x26282c, metal: 0.65, rough: 0.36 },
  rimBlack: { color: 0x101113, metal: 0.4, rough: 0.42 },
  aero: { color: 0x34373c, metal: 0.35, rough: 0.42 },
  rimWhite: { color: 0xd8dad8, metal: 0.3, rough: 0.4 },
  disc: { color: 0x66686c, metal: 0.9, rough: 0.48 },
  hub: { color: 0x2e3033, metal: 0.7, rough: 0.5 },
  caliperRed: { color: 0xb3141a, metal: 0.2, rough: 0.4 },
  caliperGrey: { color: 0x3c3e42, metal: 0.5, rough: 0.5 },
  head: { color: 0xf6f3ea, metal: 0.1, rough: 0.12, glow: 1.5 },
  lamp: { color: 0x1d2024, metal: 0.7, rough: 0.12 },
  tail: { color: 0xb80d0a, metal: 0.1, rough: 0.2, glow: 1.3 },
  tailDim: { color: 0x5a0605, metal: 0.2, rough: 0.15, glow: 0.35 },
  amber: { color: 0xff8618, metal: 0, rough: 0.3, glow: 0.9 },
  seam: { color: 0x0a0a0b, metal: 0, rough: 0.9 },
  seat: { color: 0x151413, metal: 0, rough: 0.72 },
  seatRed: { color: 0xa0160f, metal: 0, rough: 0.55 },
  seatWhite: { color: 0xd6d3cb, metal: 0, rough: 0.5 },
  tub: { color: 0x0f0f10, metal: 0, rough: 0.85 },
  steel: { color: 0x9a9da1, metal: 0.82, rough: 0.38 },
  rivet: { color: 0x6c6f73, metal: 0.9, rough: 0.3 },
  frame: { color: 0x1a1b1d, metal: 0.5, rough: 0.45 },
  nozzle: { color: 0x2a2b2e, metal: 0.9, rough: 0.3 },
  // the burnt shell
  soot: { color: 0x1b1714, metal: 0.15, rough: 0.9 },
  ash: { color: 0x4f4b47, metal: 0.1, rough: 0.95 },
  rust: { color: 0x43271a, metal: 0.25, rough: 0.85 },
  charInside: { color: 0x0d0b0a, metal: 0, rough: 1 },
  wire: { color: 0x2c2826, metal: 0.2, rough: 0.9 },
};

/** A paint from a name of core/fleet PAINTS or an sRGB number; bodies are glossy, the matte and steel ones less so. */
export function bodyPaint(name) {
  const hex = typeof name === 'number' ? name : (PAINTS[name] ?? PAINTS.silver);
  if (name === 'steel') return { color: hex, metal: 0.62, rough: 0.4, brushed: true, body: true };
  if (name === 'matte') return { color: hex, metal: 0.05, rough: 0.62, body: true };
  if (name === 'teal') return { color: hex, metal: 0.55, rough: 0.12, body: true };
  const metallic = name === 'silver' || name === 'grey' || name === 'blue' || name === 'red';
  return { color: hex, metal: metallic ? 0.3 : 0.04, rough: metallic ? 0.16 : 0.1, body: true };
}

// a burnt car is soot, ash and rust in patches; trim and rubber go black and dull, lamps go out
const SOOT = new THREE.Color(0x1b1714);
const burntCache = new WeakMap();
export function burnt(p) {
  if (!p || p.burnt) return p;
  let b = burntCache.get(p);
  if (!b) {
    const c = new THREE.Color(p.color).lerp(SOOT, p.metal > 0.8 ? 0.6 : 0.82);
    b = { color: c.getHex(), metal: (p.metal ?? 0) * 0.3, rough: Math.min(1, 0.6 + (p.rough ?? 0.8) * 0.4), glow: 0, burnt: true };
    burntCache.set(p, b);
  }
  return b;
}
/** The mottled shell of a burnt body (colour chosen per vertex in Mesher). */
export const CHAR = { color: 0x1b1714, metal: 0.18, rough: 0.9, mottle: true, burnt: true };
