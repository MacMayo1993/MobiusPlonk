import type * as THREE from 'three';

const DIFFUSE = 'vec4 diffuseColor = vec4( diffuse, opacity );';
const EMISSIVE = 'vec3 totalEmissiveRadiance = emissive;';

/**
 * Per-instance opacity and, on a lit material, per-instance emissive light for an
 * `InstancedMesh`, so a row of pockets can light one at a time and still draw in one call. The
 * geometry carries `instanceOpacity` (float, multiplies the material's opacity) and
 * `instanceEmissive` (vec3, adds to the material's emissive). Install before the first render;
 * the variant has its own program cache key.
 */
export function instanceTints<T extends THREE.Material>(
  material: T,
  parts: { readonly opacity?: boolean; readonly emissive?: boolean },
): T {
  const prepare = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    let declare = '';
    let pass = '';
    let fragment = shader.fragmentShader;
    if (parts.opacity) {
      declare += 'attribute float instanceOpacity;\nvarying float vInstanceOpacity;\n';
      pass += 'vInstanceOpacity = instanceOpacity;\n';
      fragment =
        'varying float vInstanceOpacity;\n' +
        swap(fragment, DIFFUSE, 'vec4 diffuseColor = vec4( diffuse, opacity * vInstanceOpacity );');
    }
    if (parts.emissive) {
      declare += 'attribute vec3 instanceEmissive;\nvarying vec3 vInstanceEmissive;\n';
      pass += 'vInstanceEmissive = instanceEmissive;\n';
      fragment =
        'varying vec3 vInstanceEmissive;\n' +
        swap(fragment, EMISSIVE, 'vec3 totalEmissiveRadiance = emissive + vInstanceEmissive;');
    }
    shader.vertexShader =
      declare +
      swap(shader.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\n' + pass);
    shader.fragmentShader = fragment;
  };
  material.customProgramCacheKey = () =>
    `instance-tints:${parts.opacity ? 'o' : ''}${parts.emissive ? 'e' : ''}:${key}`;
  return material;
}

/** Replace a line three's shader is known to contain; fail loudly if a three update moved it. */
function swap(source: string, line: string, next: string): string {
  if (!source.includes(line)) throw new Error(`instanceTints: shader has no "${line}"`);
  return source.replace(line, next);
}
