import * as THREE from 'three';

/* Solids that carry their own colour and finish per vertex, so one shader draws them all. */

/** Metalness, roughness and own light of a surface. */
export type Finish = readonly [metal: number, rough: number, glow: number];
export const ENAMEL: Finish = [0, 0.32, 0.1];
export const METAL: Finish = [0.85, 0.26, 0.12];
export const LAMP: Finish = [0, 0.4, 0.75];

export type Tone = THREE.ColorRepresentation;
export const BRASS = '#e0a93f';
export const STEEL = '#cfd6de';

export function paint(
  geometry: THREE.BufferGeometry,
  tone: Tone,
  finish: Finish,
): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  const { count } = flat.getAttribute('position');
  const colour = new THREE.Color(tone);
  const colours = new Float32Array(count * 3);
  const finishes = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colour.toArray(colours, i * 3);
    finishes.set(finish, i * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  flat.setAttribute('finish', new THREE.BufferAttribute(finishes, 3));
  return flat;
}

/** The one material every painted solid shares. */
export function paintedMaterial(): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    clearcoat: 0.6,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.1,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 finish;\nvarying vec3 vFinish;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFinish;')
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor = vFinish.x;\nroughnessFactor = vFinish.y;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vFinish.z;',
      );
  };
  material.customProgramCacheKey = () => 'painted-peg';
  return material;
}

export const lathe = (points: readonly (readonly [number, number])[], segments = 24) =>
  new THREE.LatheGeometry(
    points.map(([r, h]) => new THREE.Vector2(r, h)),
    segments,
  );

export function slab(points: readonly (readonly [number, number])[], depth: number, bevel: number) {
  return new THREE.ExtrudeGeometry(
    new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))),
    { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 },
  );
}
