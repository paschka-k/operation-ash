// The paints of the vehicles: the palette of every surface (colour, metalness, roughness, glow), the paint of
// a body by its name, and the burnt versions of them. A paint is a plain object; the Mesher writes it per vertex.

import * as THREE from 'three';
import { PAINTS } from '../../core/fleet.js';

// ------------------------------------------------------------------------------------------- lamps
/**
 * The light of the lamps, in one block. The emission of a vertex is its linear colour times `glow` (fleetMaterial adds
 * vColor * surf.z to the lit colour), so a lamp's brightness is the luminance of its colour times its glow, in HDR.
 * Bloom (medium and high; there is none on low) takes a pixel whose luminance passes the threshold of the grade of the
 * atmosphere (BLOOM_THRESHOLD of core/fleet.js, which render/pipeline.js _applyGrade sets: 3.0 by day, 1.2 on a night
 * atmosphere), luminance by three.js weights 0.2127, 0.7152, 0.0722 of the linear colour (WebGLProgram luminance()).
 * So a lamp must sit between the two: above 1.2 with a margin, so that it glows at night, and below 3.0, so that it does
 * not by day. The numbers: head 0.896 x 2.4 = 2.15, tail 0.221 x 7.2 = 1.59, amber 0.383 x 5.2 = 1.99
 * (tests/tools/fleet-wear.test.mjs recomputes them). A red this bright goes salmon in the ACES tone mapping (1.6 of red is
 * already 255, 80, 40), and without a bloom to carry it a lamp that bright reads as switched on in daylight, so the
 * material scales the glow and the colour of a lamp by `uLamp` (materials.js): 1 at night where the bloom pass runs,
 * LAMP_DAY = 0.14 by day and on low, which has no bloom. There a lamp is only coloured, the tail lamp still red, and the
 * glow of a head lamp is 0.14 x 2.15 = 0.30 in the HDR buffer. A burnt car's lamps have no glow (burnt() in this file).
 */
export const LAMPS = {
  head: { color: 0xf6f3ea, metal: 0.1, rough: 0.12, glow: 2.4 },
  tail: { color: 0xff1a10, metal: 0.1, rough: 0.2, glow: 7.2 },
  tailDim: { color: 0x5a0605, metal: 0.2, rough: 0.15, glow: 0.8 },     // a lamp that is off
  amber: { color: 0xff8618, metal: 0, rough: 0.3, glow: 5.2 },
};
/** The brightness of a lamp in the HDR buffer: the luminance of its colour times its glow. */
export function lampLuma(lamp) {
  const c = new THREE.Color(lamp.color);
  return (0.2126729 * c.r + 0.7151522 * c.g + 0.072175 * c.b) * lamp.glow;
}
const lamp = (l) => ({ color: l.color, metal: l.metal, rough: l.rough, glow: l.glow });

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
  rubberRib: { color: 0x2a2b2e, metal: 0, rough: 0.5 },     // the rim-guard rib of a sidewall: smoother, a little lighter
  bead: { color: 0x0e0e0f, metal: 0, rough: 0.96 },         // the rubber where the tyre meets the rim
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
  head: lamp(LAMPS.head),
  lamp: { color: 0x1d2024, metal: 0.7, rough: 0.12 },
  tail: lamp(LAMPS.tail),
  tailDim: lamp(LAMPS.tailDim),
  amber: lamp(LAMPS.amber),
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
