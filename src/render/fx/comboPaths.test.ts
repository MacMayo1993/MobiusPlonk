import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { PATH_GAP, PATH_RUN, createComboPaths } from './comboPaths.ts';

const at = [0, 1, 2, 3].map((x) => new THREE.Vector3(x, 0, 0));
const prefs = (reducedMotion = false) => ({ flashes: true, reducedMotion, popups: true });

it('draws a path and a ring for each mark, in one draw call', () => {
  const paths = createComboPaths(at, 0.2, prefs());
  paths.mark([
    { from: 0, to: 1, colour: 0xff0000, style: 'ready' },
    { from: 1, to: 2, colour: 0x00ff00, style: 'open' },
  ]);
  expect(paths.mesh.visible).toBe(true);
  expect(paths.mesh.count).toBe(4);
  paths.mark([]);
  expect(paths.mesh.visible).toBe(false);
});

it('calls each arrival once, in order, as the light gets there', () => {
  const paths = createComboPaths(at, 0.2, prefs());
  const arrive = vi.fn();
  paths.join(
    [
      { from: 0, to: 1, colour: 1 },
      { from: 0, to: 2, colour: 1 },
    ],
    arrive,
  );
  paths.update(PATH_RUN - 0.01);
  expect(arrive).not.toHaveBeenCalled();
  paths.update(0.02);
  expect(arrive.mock.calls.map(([p]) => p.to)).toEqual([1]);
  paths.update(PATH_GAP);
  paths.update(5);
  expect(arrive.mock.calls.map(([p]) => p.to)).toEqual([1, 2]);
  expect(paths.mesh.visible).toBe(true);
});

it('fades a timed path, and drops arrivals when cleared early', () => {
  const paths = createComboPaths(at, 0.2, prefs());
  const arrive = vi.fn();
  paths.join([{ from: 0, to: 1, colour: 1 }], arrive, 1);
  paths.update(1.01);
  expect(paths.mesh.visible).toBe(true);
  paths.update(1);
  expect(paths.mesh.visible).toBe(false);
  arrive.mockClear();
  paths.join([{ from: 0, to: 1, colour: 1 }], arrive);
  paths.clear();
  paths.update(1);
  expect(arrive).not.toHaveBeenCalled();
});

it('follows a reduced-motion change while paths are already up', () => {
  const live = prefs();
  const paths = createComboPaths(at, 0.2, live);
  const { still } = (paths.mesh.material as THREE.ShaderMaterial).uniforms;
  paths.mark([{ from: 0, to: 1, colour: 1, style: 'ready' }]);
  paths.update(0.016);
  expect(still!.value).toBe(0);
  live.reducedMotion = true;
  paths.update(0.016);
  expect(still!.value).toBe(1);
  live.reducedMotion = false;
  const arrive = vi.fn();
  paths.join([{ from: 0, to: 1, colour: 1 }], arrive);
  paths.update(0.016);
  expect(still!.value).toBe(0);
  expect(arrive).not.toHaveBeenCalled();
  live.reducedMotion = true;
  paths.update(0.016);
  expect(still!.value).toBe(1);
  expect(arrive).toHaveBeenCalledOnce();
});

it('arrives at once and holds still under reduced motion', () => {
  const paths = createComboPaths(at, 0.2, prefs(true));
  const arrive = vi.fn();
  paths.join([{ from: 0, to: 1, colour: 1 }], arrive);
  paths.update(0.016);
  expect(arrive).toHaveBeenCalledOnce();
  expect((paths.mesh.material as THREE.ShaderMaterial).uniforms.still!.value).toBe(1);
});

it('closes a ring on a hazard as the light arrives, and says while light is on its way', () => {
  const paths = createComboPaths(at, 0.2, prefs());
  const arrive = vi.fn();
  expect(paths.joining()).toBe(false);
  paths.join(
    [
      { from: 0, to: 1, colour: 1, seal: 'hold' },
      { from: 0, to: 2, colour: 1, seal: 'pass' },
      { from: 0, to: 3, colour: 1 },
    ],
    arrive,
  );
  // Three beams and two rings, still in one draw call.
  expect(paths.mesh.count).toBe(5);
  const info = paths.mesh.geometry.getAttribute('info');
  const rings = [0, 1, 2, 3, 4].filter((i) => info.getX(i) < 0);
  expect(rings.map((i) => info.getW(i))).toEqual([1, 0]);
  expect(info.getY(rings[0]!)).toBeCloseTo(PATH_RUN);
  expect(info.getY(rings[1]!)).toBeCloseTo(PATH_GAP + PATH_RUN);
  expect(paths.joining()).toBe(true);
  paths.update(PATH_RUN + 2 * PATH_GAP + 0.01);
  expect(arrive).toHaveBeenCalledTimes(3);
  expect(paths.joining()).toBe(false);
});
