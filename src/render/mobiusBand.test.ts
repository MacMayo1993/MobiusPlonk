import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { CYLINDER_CABINET, STARTER_CABINET, type Side } from '../core/index.ts';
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

it('trails a comet that changes ink where the chip turns over, and puts it away on arrival', () => {
  const band = createMobiusBand(
    STARTER_CABINET,
    cabinetFrame(STARTER_CABINET),
    () => new THREE.Group(),
  );
  const comet = band.root.getObjectByName('Ride comet') as THREE.Mesh;
  expect(comet.visible).toBe(false);
  band.ride({ from: 'left', y: 0, faceBefore: 0, negadisc: false, duration: 1, onDone: () => {} });
  const ink = comet.geometry.getAttribute('color');
  const last = ink.count - 1;
  const isRed = (i: number) => ink.getX(i) > ink.getZ(i);
  band.update(0.3);
  expect(comet.visible).toBe(true);
  expect([isRed(0), isRed(last)]).toEqual([false, false]);
  band.update(0.35);
  expect([isRed(0), isRed(last)]).toEqual([true, false]);
  const at = comet.geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) expect(Number.isFinite(at.getX(i) + at.getY(i))).toBe(true);
  band.update(1);
  expect(comet.visible).toBe(false);
});

it.each([STARTER_CABINET, CYLINDER_CABINET])(
  'sets the chip down at the height it left ($id)',
  (cab) => {
    const frame = cabinetFrame(cab);
    const band = createMobiusBand(cab, frame, () => new THREE.Group());
    const light = band.root.getObjectByName('ghost light')!;
    const straight = cab === CYLINDER_CABINET ? true : undefined;
    for (const from of ['left', 'right'] as const) {
      const y = cab.binTop * 0.3;
      band.ride({
        from,
        y,
        faceBefore: 0,
        straight,
        negadisc: false,
        duration: 1,
        onDone: () => {},
      });
      band.update(0.001);
      const start = light.position.y;
      band.update(0.998);
      expect(light.position.y).toBeCloseTo(start, 1);
      band.update(1);
    }
  },
);

it('swells into a flip instead of switching on', () => {
  const band = createMobiusBand(
    STARTER_CABINET,
    cabinetFrame(STARTER_CABINET),
    () => new THREE.Group(),
  );
  band.illuminateFlip(1, false);
  const seen: number[] = [];
  for (let i = 0; i < 12; i++) {
    band.update(1 / 60);
    seen.push(band.backlight());
  }
  expect(seen[0]).toBeLessThan(0.15);
  expect(Math.max(...seen)).toBeGreaterThan(0.5);
  for (let i = 1; i < seen.length; i++) expect(seen[i]! - seen[i - 1]!).toBeLessThan(0.12);
});
