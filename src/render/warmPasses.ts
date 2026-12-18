import * as THREE from 'three';
import type { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * compileAsync visits the scene's materials but skips the renderer's background,
 * shadow pass and final colour conversion. Exercise those on a single pixel with
 * the same light counts as the cabinet. No gameplay objects move or draw.
 */
export function warmPasses(
  renderer: THREE.WebGLRenderer,
  source: THREE.Scene,
  output: OutputPass,
  texture: THREE.Texture,
): void {
  const sample = new THREE.Scene();
  sample.background = texture;
  const sun: THREE.DirectionalLight[] = [];
  source.traverseVisible((node) => {
    if (!(node instanceof THREE.Light)) return;
    const light = node.clone();
    if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.shadow.mapSize.set(2, 2);
      sun.push(light);
    }
    sample.add(light);
  });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 2;
  const geo = new THREE.PlaneGeometry();
  const materials: THREE.MeshDepthMaterial[] = [];
  const batches: THREE.InstancedMesh[] = [];
  // Plain hardware, coloured peg batches and the mapped faces of both flying
  // and banked chips select different shader keys in the shadow pass.
  for (const map of [null, texture]) {
    const mat = new THREE.MeshDepthMaterial({ map, side: THREE.BackSide });
    mat.shadowSide = THREE.BackSide;
    materials.push(mat);
    const single = new THREE.Mesh(geo, mat);
    const batch = new THREE.InstancedMesh(geo, mat, 1);
    sample.add(single, batch);
    batches.push(batch);
    if (!map) {
      const painted = new THREE.InstancedMesh(geo, mat, 1);
      painted.setColorAt(0, new THREE.Color());
      batches.push(painted);
      sample.add(painted);
    }
  }
  for (const child of sample.children) if (child instanceof THREE.Mesh) child.castShadow = true;
  const input = new THREE.WebGLRenderTarget(1, 1);
  const target = new THREE.WebGLRenderTarget(1, 1);
  const previous = renderer.getRenderTarget();
  const screen = output.renderToScreen;
  try {
    renderer.setRenderTarget(input);
    // Shadows use the last light state prepared for this scene. Seed it before
    // the tiny draw so depth programs match the cabinet on the very first pass.
    renderer.compile(sample, camera);
    renderer.render(sample, camera);
    output.renderToScreen = false;
    output.render(renderer, target, input, 0, false);
  } finally {
    output.renderToScreen = screen;
    renderer.setRenderTarget(previous);
    input.dispose();
    target.dispose();
    geo.dispose();
    for (const light of sun) light.shadow.dispose();
    for (const batch of batches) batch.dispose();
    for (const material of materials) material.dispose();
  }
}
