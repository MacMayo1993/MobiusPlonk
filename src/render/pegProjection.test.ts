import { MeshBasicMaterial, ShaderChunk, type WebGLRenderer } from 'three';
import { expect, it } from 'vitest';
import { alignPegLayers } from './pegProjection.ts';

it('anchors instanced layers and batched machines to their sockets alike', () => {
  const material = new MeshBasicMaterial();
  alignPegLayers([material]);
  const shader = { vertexShader: '#include <project_vertex>', fragmentShader: '', uniforms: {} };
  material.onBeforeCompile(shader as never, null as unknown as WebGLRenderer);
  expect(shader.vertexShader).toContain('mat4 pegMatrix = instanceMatrix;');
  expect(shader.vertexShader).toContain('mat4 pegMatrix = batchingMatrix;');
  // The name three.js gives a batched object's transform.
  const chunks: Record<string, string> = ShaderChunk;
  expect(chunks.batching_vertex).toContain('mat4 batchingMatrix =');
});
