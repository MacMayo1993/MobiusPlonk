import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { STARTER_CABINET } from '../core/index.ts';
import { cabinetFrame, drawnDiscRadius } from './coords.ts';
import { createDiscsView } from './discsView.ts';

vi.mock('./textures.ts', () => ({ glowTexture: () => new THREE.Texture() }));

it('caps the airborne brushstroke and resets it across wraps, reduced motion and landings', () => {
  const frame = cabinetFrame(STARTER_CABINET);
  const radius = frame.len(drawnDiscRadius(STARTER_CABINET));
  const prefs = { reducedMotion: false, popups: true, flashes: true };
  const factory = vi.fn(() => new THREE.Group());
  const view = createDiscsView(frame, factory, radius, prefs);
  function move(x: number, resting = false) {
    view.sync([{ id: 0, x, y: 50, face: 0, resting }]);
    view.update(1 / 60);
  }
  move(100);
  const trail = view.root.children.find(
    (o): o is THREE.Mesh => o instanceof THREE.Mesh && o.geometry.hasAttribute('color'),
  )!;
  const trailLength = () => {
    const { geometry } = trail;
    const ends = geometry.getAttribute('position');
    return ends.getX(0) - ends.getX(geometry.drawRange.count / 3);
  };
  for (let x = 120; x <= 180; x += 20) move(x);
  expect(trailLength()).toBeCloseTo(3 * radius);
  move(181);
  expect(trailLength()).toBeGreaterThan(0);
  expect(trailLength()).toBeLessThan(radius);
  move(400);
  expect(trail.geometry.drawRange.count).toBe(0);
  move(410);
  expect(trail.geometry.drawRange.count).toBeGreaterThan(0);
  prefs.reducedMotion = true;
  move(420);
  expect(trail.visible).toBe(false);
  prefs.reducedMotion = false;
  move(430);
  expect(trail.geometry.drawRange.count).toBe(0);
  move(430, true);
  expect(factory).toHaveBeenLastCalledWith(undefined, false);
  expect(trail.visible).toBe(false);
});

it('only protects visible flying chips and follows the rendered rim at Heavy Coin scale', () => {
  const frame = cabinetFrame(STARTER_CABINET);
  const view = createDiscsView(frame, () => new THREE.Group(), 0.1, {
    reducedMotion: true,
    popups: false,
    flashes: false,
  });
  view.sync(
    [0, 1, 2, 3].map((id) => ({ id, x: 85 + id * 20, y: 100, face: 0, resting: id === 3 })),
  );
  view.setHidden(1, true);
  view.setScale(1.5);
  const visit = vi.fn();
  view.forEachFlying(visit);
  expect(visit).toHaveBeenCalledTimes(2);
  expect(visit.mock.calls[0]![1]).toBeCloseTo(0.1 * 1.5 * 1.185);
  view.sync([]);
  view.forEachFlying(visit);
  expect(visit).toHaveBeenCalledTimes(2);
});
