// The materials of the fleet in a world: the body (opaque, one material for every vehicle, everything painted per
// vertex), the same body again for the far level (fleetBodyFar: its own batch, so that a cell can show either level) and the glass
// (transparent, drawn in a batch of its own, near level only). A world keeps all three in world.m, so World.dispose frees them.

import * as THREE from 'three';
import { vnoise } from './math.js';

/** A small tiling grime (colour) and a roughness that goes with it. */
function grime() {
  const N = 128, col = new Uint8Array(N * N * 4), rgh = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const f = (s, k) => vnoise((x / N) * k + s, (y / N) * k, s) ;
      // tileable enough at this scale: blend the noise with its mirror at the edges
      const n = 0.55 * f(1, 6) + 0.3 * f(2, 14) + 0.15 * f(3, 40);
      const dirt = THREE.MathUtils.smoothstep(n, 0.52, 0.8), fine = f(4, 64);
      const v = 1 - 0.07 * dirt - 0.03 * fine, i = (y * N + x) * 4;
      col[i] = col[i + 1] = Math.round(255 * v); col[i + 2] = Math.round(255 * v * (1 - 0.03 * dirt)); col[i + 3] = 255;
      rgh[i] = 255; rgh[i + 1] = Math.round(255 * (0.86 + 0.14 * dirt - 0.05 * fine)); rgh[i + 2] = 255; rgh[i + 3] = 255;
    }
  }
  const tex = (data) => {
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = 4; t.needsUpdate = true;
    return t;
  };
  return { map: tex(col), rough: tex(rgh) };
}


/**
 * How much of the glow of the lamps is let through: all of it at night where the bloom pass lets a lamp glow, and this
 * share where nothing blooms (by day, and on low, which has no bloom). A red of 7 in the HDR buffer turns salmon in the
 * tone map; about a seventh of it stays red.
 */
const LAMP_DAY = 0.14;
const lampFactor = (gr) => (gr && gr.atm && gr.atm.night && gr.bloom ? 1 : LAMP_DAY);

/**
 * The gloss of the lacquer. The environment of the scene is the sky and a plane of ground bounce, nothing of the street, and a
 * paint (a dielectric: F0 0.04) shows of it only what Fresnel lets through, so a dark body read as a flat plane. Two numbers
 * of the shader: `uEnv` multiplies what the environment gives to the specular light of a paint (less on a metal: a chrome rim
 * or a steel panel already shines as much as it should), `uRim` lifts it at the edge, where the Fresnel term of a real clear
 * coat is strong and the geometry of the body is turning away. Both are uniforms read in onBeforeCompile; the material has no
 * envMap of its own (the scene gives it), so material.envMapIntensity would do nothing.
 */
const GLOSS = { env: 1.4, rim: 0.9 };

/**
 * The lights chunk the renderer builds its cascaded shadows from (pipeline.js _csmBegin) is a copy that never sets material.dfg, the lookup
 * of the split-sum table that scales the specular of the environment: it stays 0, and with it every reflection of the sky off every
 * material of the game (a black car was black, wave 18). The fleet sets it itself, where the reflection is read.
 */
const DFG = 'material.dfg = texture2D( dfgLUT, vec2( material.roughness, saturate( dot( geometryNormal, geometryViewDir ) ) ) ).rg;';

/** What the two body materials of a world share: the uniforms (the lamp factor and the gloss) and the grime textures, so that a tuned number is tuned once and a texture is freed once. */
function bodyShared(gr) {
  const tex = grime();
  tex.map.colorSpace = THREE.SRGBColorSpace;
  return { lamp: { value: lampFactor(gr) }, gloss: { env: { value: GLOSS.env }, rim: { value: GLOSS.rim } }, tex };
}

/** The one material of the set for a renderer: colour per vertex times grime, metalness, roughness and glow from `surf`. */
export function fleetMaterial(gr) { return bodyMaterial(gr, bodyShared(gr)); }

/** A material of the body from what is shared (bodyShared): two of them are the same program with the same uniforms. */
function bodyMaterial(gr, shared) {
  const { lamp, tex, gloss } = shared, { env, rim } = gloss;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, map: tex.map, roughnessMap: tex.rough });
  // shadows and occlusion come from the low hulls (World.casterProxies, World.aoProxies)
  m.userData = { casterProxy: true, aoProxy: true, texWorld: [1.25, 1.25], gloss };     // gloss: the two uniforms, to be tuned from a console
  if (gr && gr.prepareMaterial) gr.prepareMaterial(m);
  const hook = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeRender = () => { lamp.value = lampFactor(gr); };
  m.onBeforeCompile = (shader, renderer) => {
    if (hook) hook.call(m, shader, renderer);
    shader.uniforms.uLamp = lamp; shader.uniforms.uEnv = env; shader.uniforms.uRim = rim;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 surf;\nvarying vec3 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSurf;\nuniform float uLamp;\nuniform float uEnv;\nuniform float uRim;')
      .replace('#include <lights_fragment_maps>', [
        DFG,
        '#include <lights_fragment_maps>',
        '#if defined( RE_IndirectSpecular )',
        // the edge lift is for the dark paints: a light one is already near white there and would only blow out
        'float fleetRim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 ) * ( 1.0 - clamp( dot( diffuseColor.rgb, vec3( 0.2127, 0.7152, 0.0722 ) ) * 1.6, 0.0, 0.8 ) );',
        'radiance *= mix( uEnv, 1.0 + 0.3 * ( uEnv - 1.0 ), metalnessFactor ) * ( 1.0 + uRim * fleetRim );',
        '#endif',
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor * vSurf.y, 0.04, 1.0 );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vSurf.x;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vSurf.z * uLamp;\ndiffuseColor.rgb *= mix( 1.0, uLamp, clamp( vSurf.z, 0.0, 1.0 ) );');
  };
  m.customProgramCacheKey = () => (key ? key.call(m) : '') + '+fleet';
  m.needsUpdate = true;
  return m;
}


/** The glass numbers in one place: how clear a pane is looked through, how opaque it gets looked along, and how fast. */
const GLASS = { opacity: 0.4, grazing: 0.9, power: 3 };

/**
 * The glass of the vehicles: a transparent material of its own, so that its batch is drawn after the opaque level
 * and the cabin shows through. It writes no depth and casts no shadow and no occlusion (the low hull of the body
 * does, userData.casterProxy); only front faces are drawn, there is no back side. The glass geometry has the
 * vertex format of the body (position, normal, colour, surf, uv); its colour per vertex is the tint of the model.
 */
export function fleetGlass(gr) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.14, transparent: true, opacity: GLASS.opacity, depthWrite: false });
  m.name = 'fleetGlass';
  m.userData = { casterProxy: true };
  if (gr && gr.prepareMaterial) gr.prepareMaterial(m);
  // a pane shows the cabin when it is looked through and the sky when it is looked along: the nearer to the plane of the
  // glass the view, the more opaque it is (a Fresnel term on the alpha, so that the reflection of the environment shows)
  const hook = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    if (hook) hook.call(m, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', DFG + '\n#include <lights_fragment_maps>').replace('#include <opaque_fragment>', [
      `float paneFresnel = pow( 1.0 - clamp( abs( dot( normalize( vViewPosition ), normal ) ), 0.0, 1.0 ), ${GLASS.power.toFixed(1)} );`,
      `diffuseColor.a = mix( diffuseColor.a, ${GLASS.grazing.toFixed(2)}, paneFresnel );`,
      '#include <opaque_fragment>',
    ].join('\n'));
  };
  m.customProgramCacheKey = () => (key ? key.call(m) : '') + '+fleetGlass';
  m.needsUpdate = true;
  return m;
}

/**
 * The materials of the fleet in a world (made once, kept in world.m so World.dispose frees them). The glass
 * batch of a world that has no glass in it has no geometry and is not drawn.
 */
export function fleetMaterials(w) {
  if (!w.m.fleetBody) {
    const shared = bodyShared(w.gr);
    w.m.fleetBody = bodyMaterial(w.gr, shared);
    w.m.fleetBodyFar = bodyMaterial(w.gr, shared);      // the same shader and key of the program: a cell that is far draws it in place of the body and the glass
    w.kindOf.set(w.m.fleetBody, 'metal');
    w.kindOf.set(w.m.fleetBodyFar, 'metal');
  }
  if (!w.m.fleetGlass) w.m.fleetGlass = fleetGlass(w.gr);
  return { body: w.m.fleetBody, far: w.m.fleetBodyFar, glass: w.m.fleetGlass };
}
