// The materials of the fleet in a world: the body (opaque, one material for every vehicle, everything painted per
// vertex) and the glass (transparent, drawn in a batch of its own). A world keeps both in world.m, so
// World.dispose frees them.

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


/** The one material of the set for a renderer: colour per vertex times grime, metalness, roughness and glow from `surf`. */
export function fleetMaterial(gr) {
  const tex = grime();
  tex.map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, map: tex.map, roughnessMap: tex.rough });
  // shadows and occlusion come from the low hulls (World.casterProxies, World.aoProxies)
  m.userData = { casterProxy: true, aoProxy: true, texWorld: [1.25, 1.25] };
  if (gr && gr.prepareMaterial) gr.prepareMaterial(m);
  const hook = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    if (hook) hook.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 surf;\nvarying vec3 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSurf;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor * vSurf.y, 0.04, 1.0 );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vSurf.x;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vSurf.z;');
  };
  m.customProgramCacheKey = () => (key ? key.call(m) : '') + '+fleet';
  m.needsUpdate = true;
  return m;
}


/**
 * The glass of the vehicles: a transparent material of its own, so that its batch is drawn after the opaque level
 * and the cabin shows through. It writes no depth and casts no shadow and no occlusion (the low hull of the body
 * does, userData.casterProxy); only front faces are drawn, there is no back side. The glass geometry has the
 * vertex format of the body (position, normal, colour, surf, uv); its colour per vertex is the tint of the model.
 */
export function fleetGlass(gr) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.05, transparent: true, opacity: 0.45, depthWrite: false });
  m.name = 'fleetGlass';
  m.userData = { casterProxy: true };
  if (gr && gr.prepareMaterial) gr.prepareMaterial(m);
  return m;
}

/**
 * The materials of the fleet in a world (made once, kept in world.m so World.dispose frees them). The glass
 * batch of a world that has no glass in it has no geometry and is not drawn.
 */
export function fleetMaterials(w) {
  if (!w.m.fleetBody) {
    w.m.fleetBody = fleetMaterial(w.gr);
    w.kindOf.set(w.m.fleetBody, 'metal');
  }
  if (!w.m.fleetGlass) w.m.fleetGlass = fleetGlass(w.gr);
  return { body: w.m.fleetBody, glass: w.m.fleetGlass };
}
