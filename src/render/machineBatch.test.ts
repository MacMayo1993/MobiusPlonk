import * as THREE from 'three';
import { expect, it } from 'vitest';
import { PARTS, type PartId } from '../core/index.ts';
import { MachineBatch } from './machineBatch.ts';

it('stands any part on any peg, growing to hold every machine', () => {
  const ids = Object.keys(PARTS) as PartId[];
  const batch = new MachineBatch(ids.length, 1, new THREE.MeshBasicMaterial());
  const place = new THREE.Matrix4().makeTranslation(1, 2, 3);
  expect(ids.some((_, peg) => batch.mesh.getVisibleAt(peg))).toBe(false);
  ids.forEach((id, peg) => batch.set(peg, id, place));
  const shapes = ids.map((_, peg) => batch.mesh.getGeometryIdAt(peg));
  expect(new Set(shapes).size).toBe(ids.length);
  expect(batch.mesh.getMatrixAt(5, new THREE.Matrix4()).equals(place)).toBe(true);

  // A replaced part swaps its model, and a cleared peg hides it.
  batch.set(0, ids[1]!, place);
  expect(batch.mesh.getGeometryIdAt(0)).toBe(shapes[1]);
  batch.set(0, null);
  expect(batch.mesh.getVisibleAt(0)).toBe(false);
  expect(batch.mesh.getVisibleAt(1)).toBe(true);
});
