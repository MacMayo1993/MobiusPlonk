import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { STARTER_CABINET, type Side } from '../core/index.ts';
import { cabinetFrame } from './coords.ts';
import { createMobiusBand } from './mobiusBand.ts';

// Every painted texture needs a canvas; a blank one stands in for each.
vi.mock('./textures.ts', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return Object.fromEntries(
    Object.entries(actual).map(([name, value]) => [
      name,
      typeof value === 'function' ? () => new THREE.Texture() : value,
    ]),
  );
});

/** The lights three.js counts when it builds a shader: visible ones under visible parents. */
function visibleLights(root: THREE.Object3D): number {
  let count = 0;
  root.traverseVisible((object) => {
    if ((object as THREE.Light).isLight) count++;
  });
  return count;
}

it('rides without changing the number of lights, so no shader rebuilds mid-drop', () => {
  const band = createMobiusBand(
    STARTER_CABINET,
    cabinetFrame(STARTER_CABINET),
    () => new THREE.Group(),
  );
  const light = band.root.getObjectByName('ghost light') as THREE.PointLight;
  const ride = (from: Side, y: number) =>
    band.ride({ from, y, faceBefore: 0, negadisc: false, duration: 1, onDone: () => {} });
  const idle = visibleLights(band.root);
  expect(light.intensity).toBe(0);

  expect(ride('left', 0)).toBe(true);
  band.update(0.3);
  expect(ride('right', 0.5)).toBe(true);
  band.update(0.3);
  expect(visibleLights(band.root)).toBe(idle);
  expect(light.intensity).toBeGreaterThan(0);

  band.update(2);
  expect(band.isRiding()).toBe(false);
  expect(visibleLights(band.root)).toBe(idle);
  expect(light.intensity).toBe(0);
});
