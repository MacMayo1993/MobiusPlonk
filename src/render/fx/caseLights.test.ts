import * as THREE from 'three';
import { expect, it } from 'vitest';
import { createCaseLights, payoutTier } from './caseLights.ts';
import { createBinPulses } from './binPulses.ts';

const pegs = [
  new THREE.Vector3(0.3, 0.7, 0),
  new THREE.Vector3(0.8, -0.2, 0),
  new THREE.Vector3(-1, -0.5, 0),
];
const enabled = () => ({ flashes: true, reducedMotion: false, popups: false });

it('uses the signed final drop for a single response and reserves peg lights for billions', () => {
  const thresholds = [1e6, 1e8, 1e9, 1e12];
  expect(thresholds.map(payoutTier)).toEqual([1, 2, 3, 4]);
  expect(thresholds.map((p) => payoutTier(p - 1))).toEqual([0, 1, 2, 3]);
  const fx = createCaseLights(5, 7, pegs, enabled());
  const { phase, source } = fx.rim.material.uniforms;
  fx.catchAt('bottom', 1);
  fx.touch(0);
  fx.pay(1e6);
  expect(phase!.value).toBe(0);
  expect(source!.value).toBe(3.5);
  expect(fx.marks.visible).toBe(false);
  fx.update(1);
  fx.touch(2);
  fx.pay(-1e12);
  expect(phase!.value).toBe(1);
  expect(fx.marks.count).toBe(0);
  fx.pay(1e12);
  expect(fx.marks.count).toBe(0);
});

it('replays distinct contacts in order and starts the rim from the actual last pocket', () => {
  const prefs = enabled();
  const fx = createCaseLights(5, 7, pegs, prefs);
  fx.touch(2);
  fx.touch(2);
  fx.touch(0);
  fx.touch(24);
  fx.catchAt('bottom', 1.5);
  fx.catchAt('top', -1);
  fx.pay(1e9);
  expect(fx.rim.material.uniforms.source!.value).toBe(15.5);
  expect(fx.marks.count).toBe(2);
  const stamp = fx.marks.geometry.getAttribute('stamp');
  expect(stamp.getX(0)).toBeCloseTo(-1);
  expect(stamp.getX(1)).toBeCloseTo(0.3);
  expect(stamp.getZ(0)).toBeLessThan(stamp.getZ(1));
  fx.update(0.44);
  expect(fx.marks.visible).toBe(true);
  fx.update(0.5);
  expect(fx.marks.visible).toBe(false);
  fx.touch(1);
  fx.clear();
  fx.pay(1e12);
  expect(fx.marks.count).toBe(0);
  for (const key of ['reducedMotion', 'flashes'] as const) {
    Object.assign(prefs, enabled());
    fx.touch(0);
    fx.pay(1e9);
    prefs[key] = !prefs[key];
    fx.update(0.01);
    expect(fx.marks.visible).toBe(false);
    fx.touch(0);
    fx.pay(1e12);
    expect(fx.rim.material.uniforms.phase!.value).toBe(1);
  }
});

it('mirrors light travel from mouth to stop and coalesces stacked arrivals into one draw', () => {
  const prefs = enabled();
  const bottom = { centre: new THREE.Vector3(1, -3, 0), lipY: -2.6, light: 0xff7700 };
  const top = { centre: new THREE.Vector3(-1, 3, 0), lipY: 2.6, light: 0x2277ff };
  const lights = createBinPulses(0.8, [bottom, top], prefs);
  for (let i = 0; i < 10; i++) lights.fire(bottom, 1.1);
  lights.fire(top, 1);
  lights.update(0.06);
  expect(lights.root.count).toBe(2);
  expect(lights.root.geometry.getAttribute('beat').getY(0)).toBeCloseTo(1.4);
  for (const [i, bin] of [bottom, top].entries()) {
    const matrix = new THREE.Matrix4();
    lights.root.getMatrixAt(i, matrix);
    const world = (y: number) => new THREE.Vector3(0, y, 0).applyMatrix4(matrix);
    expect(world(0).y).toBeCloseTo(bin.lipY);
    expect(world(0.5).y).toBeCloseTo(bin.centre.y);
    expect(world(1).y).toBeCloseTo(2 * bin.centre.y - bin.lipY);
  }
  lights.update(0.6);
  expect(lights.root.visible).toBe(false);
  lights.fire(top, 1);
  prefs.reducedMotion = true;
  lights.update(0.01);
  expect(lights.root.count).toBe(0);
  prefs.reducedMotion = false;
  prefs.flashes = false;
  lights.fire(top, 1);
  prefs.flashes = true;
  lights.update(0.01);
  expect(lights.root.visible).toBe(false);
});
