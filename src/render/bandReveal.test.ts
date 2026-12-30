import * as THREE from 'three';
import { expect, it } from 'vitest';
import { createBandReveal, inwardIndex } from './bandReveal.ts';

it('orders a strip from both ends in to the middle, part by part', () => {
  const blocks = (from: number) => Array.from({ length: 12 }, (_, i) => from + i);
  const order = inwardIndex([blocks(0), blocks(100)], 4);
  expect(order.filter((_, i) => i % 3 === 0)).toEqual([0, 100, 9, 109, 3, 103, 6, 106]);
  expect([...order].sort((a, b) => a - b)).toEqual([...blocks(0), ...blocks(100)]);
});

/** A square loop: out past a window 4 wide, 6 back, and across. */
function reveal() {
  const path: THREE.Vector3[] = [];
  const corners = [
    [-2, 0],
    [-3, 0],
    [-3, -6],
    [3, -6],
    [3, 0],
    [2, 0],
  ].map(([x, z]) => new THREE.Vector3(x, 0, z));
  const line = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < corners.length; i++)
    line.add(new THREE.LineCurve3(corners[i - 1]!, corners[i]!));
  for (let k = 0; k <= 40; k++) path.push(line.getPointAt(k / 40));
  const root = new THREE.Group();
  const band = createBandReveal(root, { path, spread: 0.1, half: 2, plane: 0 });
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(Array.from({ length: 40 * 6 }, (_, i) => i));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  band.trim(mesh, 40);
  const from = (x: number, z: number): number => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(x, 0, z);
    camera.updateMatrixWorld();
    mesh.onBeforeRender(null!, null!, camera, geometry, mesh.material, null!);
    return geometry.drawRange.count / 6;
  };
  return { band, from };
}

it('leaves out what the board covers, and keeps every stretch beside it', () => {
  const { from } = reveal();
  // From far off almost the whole side of the loop shows past the window; close to, less of it.
  const far = from(0, 60);
  const near = from(0, 12);
  expect(far).toBeLessThan(40);
  expect(near).toBeLessThan(far);
  // Two units out and past the rail on each side is one unit of path each, of twenty in all.
  expect(near).toBeGreaterThan(4);
});

it('draws the whole band on a crossing, then closes', () => {
  const { band, from } = reveal();
  const rest = from(0, 20);
  expect(band.showing()).toBe(false);
  band.update(1, true);
  expect(from(0, 20)).toBe(40);
  expect(band.showing()).toBe(true);
  band.update(0.25, false);
  expect(from(0, 20)).toBeGreaterThan(rest);
  band.update(1, false);
  expect(from(0, 20)).toBe(rest);
  expect(band.showing()).toBe(false);
});

it('is whole when the case is seen from the side', () => {
  const { band, from } = reveal();
  expect(from(20, 5)).toBe(40);
  expect(band.showing()).toBe(true);
});
