import * as THREE from 'three';

/**
 * Compiling a shader is not all of its cost. The first draw also links it, reads its inputs back
 * and uploads its textures and shapes, and the board's hit effects, trails and score rims are
 * all hidden until a drop needs them, so that bill used to land in the middle of the first drop.
 *
 * Draw the whole scene once with everything shown, into one pixel, and put it back as it was.
 * Lights stay as they are: a different number of them would be a different set of shaders.
 */
export function rehearse(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  target: THREE.WebGLRenderTarget,
): void {
  const undo: (() => void)[] = [];
  const stand = (node: THREE.Object3D, dark: boolean): void => {
    const hidden = dark || !node.visible;
    if (node instanceof THREE.Light) {
      if (hidden && node.visible) {
        node.visible = false;
        undo.push(() => (node.visible = true));
      }
    } else {
      if (!node.visible) {
        node.visible = true;
        undo.push(() => (node.visible = false));
      }
      if (node.frustumCulled) {
        node.frustumCulled = false;
        undo.push(() => (node.frustumCulled = true));
      }
      if (node instanceof THREE.InstancedMesh && !node.count && node.instanceMatrix.count) {
        node.count = 1;
        undo.push(() => (node.count = 0));
      }
      const { material } = node as Partial<THREE.Mesh>;
      for (const m of Array.isArray(material) ? material : material ? [material] : [])
        if (!m.visible) {
          m.visible = true;
          undo.push(() => (m.visible = false));
        }
    }
    for (const child of node.children) stand(child, hidden);
  };
  const previous = renderer.getRenderTarget();
  const viewport = target.viewport.clone();
  try {
    stand(scene, false);
    scene.updateMatrixWorld();
    target.viewport.set(0, 0, 1, 1);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  } finally {
    target.viewport.copy(viewport);
    renderer.setRenderTarget(previous);
    for (const restore of undo.reverse()) restore();
  }
}
