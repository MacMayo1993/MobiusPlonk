import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createSpotlight } from './spotlight.ts';

/** A renderer drawing into a `width` × `height` viewport, as far as the spotlight asks. */
function viewport(width: number, height: number): THREE.WebGLRenderer {
  return { getCurrentViewport: (v: THREE.Vector4) => v.set(0, 0, width, height) } as never;
}

function draw(
  spot: ReturnType<typeof createSpotlight>,
  camera: THREE.Camera,
  renderer = viewport(400, 800),
) {
  const material = spot.mesh.material as THREE.ShaderMaterial;
  spot.mesh.onBeforeRender(
    renderer,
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

  it('stays round on a canvas cut from a taller virtual frame (an off-centre board slot)', () => {
    // The stage frames an off-centre slot with setViewOffset: the camera's aspect is then the
    // virtual frame's (400 × 1200), while clip space spans the 400 × 800 canvas.
    const framed = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
    framed.setViewOffset(400, 1200, 0, 100, 400, 800);
    framed.position.set(0, 0, 10);
    framed.lookAt(0, 0, 0);
    framed.updateMatrixWorld();
    expect(framed.aspect).toBeCloseTo(1 / 3, 8);
    const at = new THREE.Vector3(0, 0, 0);
    const spot = createSpotlight({ reducedMotion: true, popups: true, flashes: true });
    spot.show(at, 0.2);
    for (let i = 0; i < 30; i++) spot.update(1 / 60);
    const uniforms = draw(spot, framed, viewport(400, 800));
    expect(uniforms.aspect!.value).toBeCloseTo(0.5, 8);
    // The shader's metric, (Δx · aspect, Δy) in clip space: a world point the pool's radius
    // above the centre lies on its edge, as one beside it does.
    const centre = at.clone().project(framed);
    const above = new THREE.Vector3(0, 0.2, 0).project(framed);
    const beside = new THREE.Vector3(0.2, 0, 0).project(framed);
    const radius = uniforms.radius!.value as number;
    expect(Math.abs(above.y - centre.y) / radius).toBeCloseTo(1, 2);
    expect((Math.abs(beside.x - centre.x) * 0.5) / radius).toBeCloseTo(1, 2);
  });

  it('fades in place under reduced motion: the pool does not close in', () => {
    const spot = createSpotlight({ reducedMotion: true, popups: true, flashes: true });
    spot.show(new THREE.Vector3(1, 0.5, 0), 0.4);
    const first = draw(spot, camera).radius!.value as number;
    for (let i = 0; i < 30; i++) spot.update(1 / 60);
    expect(draw(spot, camera).radius!.value).toBeCloseTo(first, 8);
  });
});
