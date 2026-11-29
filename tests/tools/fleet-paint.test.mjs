// The paint and the light of the vehicles (wave 18, task 03): no surface of a car is black, and the body mirrors the sky.
// Needs three.js (the colours are read through THREE.Color, the material is the real one), so it lives in tests/tools.
// The floor is the one number of the task: 0.02 in linear luminance (about sRGB 39 of 255), which is where a black paint
// really stands (0.02 to 0.04), against the 0.003 to 0.009 the palette had: under the sun a colour that dark comes out as
// a flat black plane with nothing to reflect (the pictures of the player, wave 18).
import * as THREE from 'three';
import { test, assert } from '../harness.mjs';
import { FLEET, PAINTS } from '../../src/core/fleet.js';
import { C, CHAR, bodyPaint, burnt } from '../../src/world/fleet/surfaces.js';
import { fleetMaterial, fleetGlass } from '../../src/world/fleet/materials.js';
import { vehicleGeometry } from '../../src/world/fleet.js';
import { paintOf } from '../../tools/fleet-stats.mjs';

const FLOOR = 0.02;
/** Linear luminance of a colour given as an sRGB number (the weights three.js uses for it). */
const luma = (hex) => { const c = new THREE.Color(hex); return 0.2126729 * c.r + 0.7151522 * c.g + 0.072175 * c.b; };
/** The panes and the lamps are meant to be dark or to glow; every other paint of the palette is a surface to be lit. */
const surfaces = () => Object.entries(C).filter(([name, p]) => name !== 'glass' && name !== 'clear' && !(p.glow > 0));

test('paint: no paint of the palette is darker than 0.02 in linear luminance, but the panes and the lamps', () => {
  const list = surfaces();
  assert.ok(list.length >= 30, 'the palette is read, not skipped: ' + list.length + ' paints');
  const dark = list.filter(([, p]) => luma(p.color) < FLOOR - 1e-9).map(([name, p]) => name + ' ' + luma(p.color).toFixed(4));
  assert.deepEqual(dark, [], dark.length + ' paints are darker than ' + FLOOR);
});

test('paint: every body paint of the fleet (PAINTS, as bodyPaint makes it) is over the floor, and so is its burnt version, the char and the soot', () => {
  const names = Object.keys(PAINTS), bad = [];
  assert.ok(names.length >= 10, 'the paints of the catalogue: ' + names.length);
  for (const name of names) {
    const p = bodyPaint(name);
    if (luma(p.color) < FLOOR - 1e-9) bad.push(name + ' ' + luma(p.color).toFixed(4));
    if (luma(burnt(p).color) < FLOOR - 1e-9) bad.push('burnt ' + name + ' ' + luma(burnt(p).color).toFixed(4));
  }
  if (luma(CHAR.color) < FLOOR - 1e-9) bad.push('CHAR ' + luma(CHAR.color).toFixed(4));
  for (const [name, p] of surfaces()) if (luma(burnt(p).color) < FLOOR - 1e-9) bad.push('burnt ' + name + ' ' + luma(burnt(p).color).toFixed(4));
  assert.deepEqual(bad, []);
  // a light paint stays light: the floor lifts the dark ones, it does not grey the rest
  assert.ok(luma(bodyPaint('white').color) > 0.5, 'white is white');
  assert.ok(luma(bodyPaint('black').color) < 0.06, 'and black is still the darkest paint of the catalogue');
  assert.ok(luma(bodyPaint('black').color) < luma(bodyPaint('grey').color), 'darker than grey');
});

test('paint: on a built model (whole and burnt) the share of body vertices darker than 0.015 is nil: only the glass-like parts (mirror glass, painted door windows) stay dark', () => {
  for (const v of FLEET) {
    for (const state of ['parked', 'burnt']) {
      const g = vehicleGeometry(v.id, { state, paint: paintOf(v.id, state), tarp: 0 }).geometry, K = g.attributes.color.array, S = g.attributes.surf.array;
      let n = 0, dark = 0;
      for (let i = 0; i < K.length / 3; i++) {
        if (S[i * 3 + 2] > 0) continue;                                                // a lamp
        if (Math.abs(S[i * 3] - 0.12) < 1e-6 && S[i * 3 + 1] < 0.27) continue;         // a melted lamp of a wreck (wear.js meltLamps: no glow, glossy, dark)
        if (S[i * 3] >= 0.5 && S[i * 3 + 1] <= 0.12) continue;                         // glass-like: a mirror, the window of a door, the screen
        n++;
        if (0.2126729 * K[i * 3] + 0.7151522 * K[i * 3 + 1] + 0.072175 * K[i * 3 + 2] < 0.015) dark++;
      }
      assert.ok(n > 1000, v.id + ' ' + state + ': vertices read ' + n);
      assert.ok(dark === 0, `${v.id} ${state}: ${dark} of ${n} vertices are darker than 0.015 (a black plane under the sun)`);
    }
  }
});

/** The program of the body material: the hook of fleetMaterial run on a stand-in of the shader with the chunks it replaces. */
function bodyShader() {
  const gr = { prepareMaterial() {}, atm: { night: false }, bloom: {} };
  const m = fleetMaterial(gr), shader = {
    uniforms: {}, vertexShader: ['#include <common>', '#include <begin_vertex>'].join('\n'),
    fragmentShader: ['#include <common>', '#include <roughnessmap_fragment>', '#include <metalnessmap_fragment>', '#include <lights_fragment_maps>', '#include <emissivemap_fragment>'].join('\n'),
  };
  m.onBeforeCompile(shader, null);
  return { m, shader };
}

test('gloss: the body reflects the sky more than the stock material: a multiplier of the reflection of the environment is a uniform of the shader, and the edge gets a Fresnel lift', () => {
  const { m, shader } = bodyShader();
  assert.ok(shader.uniforms.uEnv && shader.uniforms.uEnv.value > 1.2 && shader.uniforms.uEnv.value <= 4, 'uEnv, a multiplier over one: ' + (shader.uniforms.uEnv && shader.uniforms.uEnv.value));
  assert.ok(shader.uniforms.uRim && shader.uniforms.uRim.value > 0 && shader.uniforms.uRim.value <= 3, 'uRim, the strength of the edge');
  assert.ok(/uniform float uEnv;/.test(shader.fragmentShader) && /uniform float uRim;/.test(shader.fragmentShader), 'both are declared in the fragment shader');
  const at = shader.fragmentShader.indexOf('#include <lights_fragment_maps>'), tail = shader.fragmentShader.slice(at);
  assert.ok(at >= 0 && /radiance \*= /.test(tail), 'the radiance the environment gave is scaled right after it is added');
  assert.ok(/pow\( 1\.0 - saturate\( dot\( geometryNormal, geometryViewDir \) \)/.test(tail), 'by a Fresnel term of the angle between the normal and the view');
  assert.ok(/uEnv/.test(tail) && /uRim/.test(tail.slice(tail.indexOf('radiance *='))), 'with both numbers');
  assert.equal(m.envMapIntensity, 1, 'envMapIntensity is not touched: it does nothing without an envMap of the material (the scene gives it)');
  // the lights chunk of the renderer (cascaded shadows) never sets material.dfg, so the specular of the environment was 0 on every material:
  // the fleet sets it where it reads the reflection, before the chunk that adds it, for the body and for the glass
  assert.ok(/material\.dfg = texture2D\( dfgLUT, vec2\( material\.roughness, saturate\( dot\( geometryNormal, geometryViewDir \) \) \) \)\.rg;/.test(shader.fragmentShader), 'material.dfg is set');
  assert.ok(shader.fragmentShader.indexOf('material.dfg =') < shader.fragmentShader.indexOf('#include <lights_fragment_maps>'), 'before the reflection is read');
  const glass = { uniforms: {}, vertexShader: '', fragmentShader: ['#include <lights_fragment_maps>', '#include <opaque_fragment>'].join('\n') };
  fleetGlass({ prepareMaterial() {} }).onBeforeCompile(glass, null);
  assert.ok(glass.fragmentShader.indexOf('material.dfg =') >= 0 && glass.fragmentShader.indexOf('material.dfg =') < glass.fragmentShader.indexOf('#include <lights_fragment_maps>'), 'and so does the glass');
  assert.ok(m.customProgramCacheKey().includes('+fleet'), 'the program key still tells the body shader from the stock one');
});

test('gloss: the glass is not a mirror of every facet of its flat hull: a roughness of 0.1 to 0.2', () => {
  const g = fleetGlass({ prepareMaterial() {} });
  assert.ok(g.roughness >= 0.1 && g.roughness <= 0.2, 'roughness ' + g.roughness);
});
