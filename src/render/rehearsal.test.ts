import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { rehearse } from './rehearsal.ts';

function stage() {
  const scene = new THREE.Scene();
  const hidden = new THREE.Group();
  hidden.visible = false;
  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  const sparks = new THREE.InstancedMesh(glow.geometry, new THREE.MeshBasicMaterial(), 4);
  sparks.count = 0;
  const lamp = new THREE.PointLight();
  hidden.add(glow, sparks, lamp);
  const sun = new THREE.DirectionalLight();
  const spare = new THREE.PointLight();
  spare.visible = false;
  scene.add(hidden, sun, spare);
  const lit = () => {
    let count = 0;
    scene.traverseVisible((node) => {
      if (node instanceof THREE.Light) count++;
    });
    return count;
  };
  const state = () => ({
    shown: [hidden, glow, sparks, lamp, sun, spare].map((node) => node.visible),
    culled: [glow, sparks].map((node) => node.frustumCulled),
    paint: glow.material.visible,
    count: sparks.count,
  });
  return { scene, glow, sparks, lit, state };
}

/** Stands in for the renderer: it runs `draw` where the picture would be drawn. */
const rendererWith = (draw: () => void) => {
  let target: THREE.WebGLRenderTarget | null = null;
  return {
    getRenderTarget: () => target,
    setRenderTarget: (next: THREE.WebGLRenderTarget | null) => (target = next),
    render: draw,
  } as unknown as THREE.WebGLRenderer;
};

describe('the rehearsal', () => {
  it('draws what is hidden, without changing how many lights there are', () => {
    const { scene, glow, sparks, lit } = stage();
    const lights = lit();
    let drawn = false;
    const renderer = rendererWith(() => {
      drawn = true;
      expect(glow.parent!.visible && glow.visible && glow.material.visible).toBe(true);
      expect(sparks.count).toBe(1);
      expect(lit()).toBe(lights);
    });
    rehearse(renderer, scene, new THREE.PerspectiveCamera(), new THREE.WebGLRenderTarget(8, 8));
    expect(drawn).toBe(true);
  });

  it('puts everything back, even if the draw fails', () => {
    const { scene, state } = stage();
    const before = state();
    const target = new THREE.WebGLRenderTarget(8, 6);
    const renderer = rendererWith(() => {
      throw new Error('lost');
    });
    expect(() => rehearse(renderer, scene, new THREE.PerspectiveCamera(), target)).toThrow('lost');
    expect(state()).toEqual(before);
    expect(target.viewport.toArray()).toEqual([0, 0, 8, 6]);
    expect(renderer.getRenderTarget()).toBeNull();
  });
});
