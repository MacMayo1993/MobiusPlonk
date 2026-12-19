import type { Material } from 'three';

/**
 * A peg's socket, lens and engraving are several heights above the glass.
 * Ordinary perspective pushes each layer away from the camera axis by a
 * different amount. Give each peg one perspective anchor on the board, with
 * its local offsets in the board's projected X/Y basis. Keep the original
 * depth, normals and world position for occlusion, reflections and shadows.
 */
const projectedPeg = /* glsl */ `
  #include <project_vertex>
  #ifdef USE_INSTANCING
    vec4 socketView = modelViewMatrix * vec4(instanceMatrix[3].xy, 0.0, 1.0);
    vec2 localOffset = (mat3(instanceMatrix) * transformed).xy;
    socketView.xy += mat2(modelViewMatrix) * localOffset;
    vec4 socketClip = projectionMatrix * socketView;
    gl_Position.xy = socketClip.xy * (gl_Position.w / socketClip.w);
  #endif
`;

/** Install once per shared material, preserving the braid's shader and cache key. */
export function alignPegLayers(materials: Iterable<Material>) {
  for (const material of new Set(materials)) {
    const prepare = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = function (shader, renderer) {
      prepare.call(this, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', projectedPeg);
    };
    material.customProgramCacheKey = () => 'socket-projection:' + key;
  }
}
