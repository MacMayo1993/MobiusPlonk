import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createSpotlight } from './spotlight.ts';

function draw(spot: ReturnType<typeof createSpotlight>, camera: THREE.Camera) {
  const material = spot.mesh.material as THREE.ShaderMaterial;
  spot.mesh.onBeforeRender(
    null as never,
    null as never,
    camera,
    spot.mesh.geometry,
    material,
    null as never,
  );
  return material.uniforms as Record<string, { value: unknown }>;
}

describe('peg showcase spotlight', () => {
  const camera = new THREE.PerspectiveCamera(30, 0.5, 0.1, 80);
  camera.position.set(0, 0, 10);
  camera.lookAt(1, 0.5, 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();

  it('exists hidden from start-up, so its shader is built with the rest', () => {
    const spot = createSpotlight({ reducedMotion: false, popups: true, flashes: true });
    expect(spot.mesh.visible).toBe(false);
    expect(spot.active()).toBe(false);
  });

  it('closes in on the point the drawing camera sees, then opens out and hides', () => {
    const spot = createSpotlight({ reducedMotion: false, popups: true, flashes: true });
    spot.show(new THREE.Vector3(1, 0.5, 0), 0.4);
    const start = draw(spot, camera);
    const centre = start.centre!.value as THREE.Vector2;
    expect(centre.x).toBeCloseTo(0, 5);
    expect(centre.y).toBeCloseTo(0, 5);
    const wide = start.radius!.value as number;
    expect(start.dim!.value).toBe(0);
    for (let i = 0; i < 60; i++) spot.update(1 / 60);
    const closed = draw(spot, camera);
    expect(closed.radius!.value as number).toBeLessThan(wide / 3);
    expect(closed.dim!.value as number).toBeGreaterThan(0.5);
    spot.hide();
    for (let i = 0; i < 60; i++) spot.update(1 / 60);
    expect(spot.mesh.visible).toBe(false);
  });

  it('fades in place under reduced motion: the pool does not close in', () => {
    const spot = createSpotlight({ reducedMotion: true, popups: true, flashes: true });
    spot.show(new THREE.Vector3(1, 0.5, 0), 0.4);
    const first = draw(spot, camera).radius!.value as number;
    for (let i = 0; i < 30; i++) spot.update(1 / 60);
    expect(draw(spot, camera).radius!.value).toBeCloseTo(first, 8);
  });
});
