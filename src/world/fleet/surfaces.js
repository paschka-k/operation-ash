// The paints of the vehicles: the palette of every surface (colour, metalness, roughness, glow), the paint of
// a body by its name, and the burnt versions of them. A paint is a plain object; the Mesher writes it per vertex.
//
// No surface is darker than 0.02 in linear luminance, about sRGB 39 of 255, but the panes and the lamps: that is
// where a black paint really stands (0.02 to 0.04). The palette had 0.003 to 0.009, and under the sun a colour that dark is
// a flat black plane that nothing can be told apart in (wave 18, the pictures of the player). tests/tools/fleet-paint.test.mjs
// goes over every paint.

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
  under: { color: 0x3c3f43, metal: 0.1, rough: 0.85 },
  well: { color: 0x2a2a2c, metal: 0, rough: 0.95 },
  trim: { color: 0x2e3033, metal: 0.35, rough: 0.22 },
  matte: { color: 0x3a3b3e, metal: 0, rough: 0.7 },
  grille: { color: 0x2c2d2f, metal: 0.2, rough: 0.55 },
  glass: { color: 0x07090c, metal: 0.6, rough: 0.05 },
  clear: { color: 0x34434d, metal: 0.55, rough: 0.04 },
  tank: { color: 0xa3150f, metal: 0.3, rough: 0.35 },
  chrome: { color: 0xc9ccd0, metal: 1, rough: 0.14 },
  tyre: { color: 0x2c2c2c, metal: 0, rough: 0.93 },
  sidewall: { color: 0x333335, metal: 0, rough: 0.8 },
  rubberRib: { color: 0x3d3e42, metal: 0, rough: 0.5 },     // the rim-guard rib of a sidewall: smoother, a little lighter
  bead: { color: 0x28282a, metal: 0, rough: 0.96 },         // the rubber where the tyre meets the rim
  rimSilver: { color: 0xa3a8ae, metal: 0.92, rough: 0.28 },
  rimGrey: { color: 0x4a4e54, metal: 0.8, rough: 0.34 },
  rimDark: { color: 0x3a3d42, metal: 0.65, rough: 0.36 },
  rimBlack: { color: 0x2e3034, metal: 0.4, rough: 0.42 },
  aero: { color: 0x34373c, metal: 0.35, rough: 0.42 },
  rimWhite: { color: 0xd8dad8, metal: 0.3, rough: 0.4 },
  disc: { color: 0x66686c, metal: 0.9, rough: 0.48 },
  hub: { color: 0x2e3033, metal: 0.7, rough: 0.5 },
  caliperRed: { color: 0xb3141a, metal: 0.2, rough: 0.4 },
  caliperGrey: { color: 0x3c3e42, metal: 0.5, rough: 0.5 },
  head: lamp(LAMPS.head),
  lamp: { color: 0x3a3f46, metal: 0.7, rough: 0.12 },       // the housing of a lamp: dark glossy plastic, not an emitter
  tail: lamp(LAMPS.tail),
  tailDim: lamp(LAMPS.tailDim),
  amber: lamp(LAMPS.amber),
  seam: { color: 0x27272a, metal: 0, rough: 0.9 },
  seat: { color: 0x3b3834, metal: 0, rough: 0.72 },
  seatRed: { color: 0xa0160f, metal: 0, rough: 0.55 },
  seatWhite: { color: 0xd6d3cb, metal: 0, rough: 0.5 },
  seatTan: { color: 0x9a7650, metal: 0, rough: 0.6 },          // leather: the seats of an open car, told apart from the floor of its pit
  floor: { color: 0x5c5f64, metal: 0, rough: 0.9 },            // the floor of a cockpit: the lightest thing in a pit that only the sky lights
  tub: { color: 0x34353a, metal: 0, rough: 0.85 },
  steel: { color: 0x9a9da1, metal: 0.82, rough: 0.38 },
  rivet: { color: 0x6c6f73, metal: 0.9, rough: 0.3 },
  frame: { color: 0x50545a, metal: 0.5, rough: 0.45 },
  nozzle: { color: 0x2a2b2e, metal: 0.9, rough: 0.3 },
  // the burnt shell
  soot: { color: 0x3a3430, metal: 0.15, rough: 0.9 },
  ash: { color: 0x4f4b47, metal: 0.1, rough: 0.95 },
  rust: { color: 0x43271a, metal: 0.25, rough: 0.85 },
  charInside: { color: 0x2c2826, metal: 0, rough: 1 },          // the inside of a pane that is left in a wreck: wear.js breakGlass looks for exactly this
  charTub: { color: 0x34302d, metal: 0, rough: 1 },             // what is seen through the windows of a wreck: its floor and far wall (car.js _tub)
  wire: { color: 0x2c2826, metal: 0.2, rough: 0.9 },
};

/**
 * The panes of the far level (wave 18, task 06): there is no transparent batch in a far cell, so the glass is paint of the body, opaque and
 * dark, and glossy enough to show the sky at an edge (the material of the body reflects it: fleetMaterial). The two tints of C.glass and
 * C.clear, darkened the way the cabin behind a pane would darken them. Not in C: the palette test holds every surface of C over a floor,
 * and a pane is the one thing meant to be dark.
 */
export const FAR_PANE = {
  glass: { color: 0x0b0e12, metal: 0.6, rough: 0.1 },
  clear: { color: 0x1d272e, metal: 0.55, rough: 0.1 },
};

/** The darkest a body paint may be, linear luminance (the weights of three.js): a little over the 0.02 of the palette (see the head of this file). */
const BODY_FLOOR = 0.026;
/** A colour (sRGB number) no darker than `min` in linear luminance: darker ones are scaled up in linear space, so the hue stays. */
export function lifted(hex, min = BODY_FLOOR) {
  const c = new THREE.Color(hex), l = 0.2126729 * c.r + 0.7151522 * c.g + 0.072175 * c.b;
  return l >= min || l <= 0 ? hex : c.multiplyScalar(min / l).getHex();
}

/**
 * A paint from a name of core/fleet PAINTS or an sRGB number; bodies are glossy, the matte and steel ones less so. A black
 * paint is lifted to BODY_FLOOR (core/fleet.js keeps its catalogue number, 0x111214, which is 0.006): the gloss of the lacquer
 * has the sky to show on a dark body only when the body is not black to the last bit.
 */
export function bodyPaint(name) {
  const hex = lifted(typeof name === 'number' ? name : (PAINTS[name] ?? PAINTS.silver));
  if (name === 'steel') return { color: hex, metal: 0.62, rough: 0.4, brushed: true, body: true };
  if (name === 'matte') return { color: hex, metal: 0.05, rough: 0.62, body: true };
  if (name === 'teal') return { color: hex, metal: 0.55, rough: 0.12, body: true };
  const metallic = name === 'silver' || name === 'grey' || name === 'blue' || name === 'red';
  return { color: hex, metal: metallic ? 0.3 : 0.04, rough: metallic ? 0.16 : 0.1, body: true };
}

// a burnt car is soot, ash and rust in patches; trim and rubber go black and dull, lamps go out
const SOOT = new THREE.Color(C.soot.color);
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
// the lamps of a wreck that has not burnt: the lenses are whole, but nothing lights them
const HOUSING = new THREE.Color(C.lamp.color);
const unlitCache = new WeakMap();
/**
 * A lamp paint as it is when the lamp is out (a wrecked car's): the same surface, no glow, and the lens a good deal darker (a lens that
 * only glows at night is a plain bright patch by day without its glow). Not a melted lamp: that is wear.js meltLamps, of a burnt car.
 * A paint that does not glow is returned as it is, and an unlit one is returned itself.
 */
export function unlit(p) {
  if (!p || p.unlit || !(p.glow > 0)) return p;
  let u = unlitCache.get(p);
  if (!u) {
    u = { color: new THREE.Color(p.color).lerp(HOUSING, 0.62).getHex(), metal: p.metal, rough: p.rough, glow: 0, unlit: true };
    unlitCache.set(p, u);
  }
  return u;
}

/** The mottled shell of a burnt body (colour chosen per vertex in Mesher). */
export const CHAR = { color: C.soot.color, metal: 0.18, rough: 0.9, mottle: true, burnt: true };
