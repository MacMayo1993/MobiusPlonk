import { expect, it } from 'vitest';
import { Color, InstancedBufferAttribute, InstancedMesh, Matrix4 } from 'three';
import { PegInstances, TintedPegInstances } from './pegInstances.ts';

it('draws occupied sockets and moves their matrix, tint and shader data together', () => {
  const mesh = new InstancedMesh(undefined, undefined, 8);
  const atlas = new InstancedBufferAttribute(new Float32Array(16), 2);
  const batch = new TintedPegInstances(mesh, [atlas]);
  const position = (x: number) => new Matrix4().makeTranslation(x, 0, 0);
  expect(mesh.count).toBe(0);
  expect(mesh.visible).toBe(false);
  for (const id of [5, 0, 7]) {
    const slot = batch.set(id, position(id));
    atlas.setXY(slot, id, id + 1);
    batch.color(id, new Color(id / 8, 0, 1));
  }
  batch.set(5, null);
  batch.set(5, null);
  expect(mesh.count).toBe(2);
  expect(mesh.visible).toBe(true);
  expect([atlas.getX(0), atlas.getY(0)]).toEqual([7, 8]);
  const matrix = new Matrix4();
  mesh.getMatrixAt(0, matrix);
  expect(matrix.elements[12]).toBe(7);
  const tint = new Color();
  mesh.getColorAt(0, tint);
  expect(tint.r).toBe(7 / 8);
  expect(batch.set(7, position(3))).toBe(0);
  expect(batch.set(5, position(6))).toBe(2);
  for (const id of [5, 7, 0]) batch.set(id, null);
  expect(mesh.count).toBe(0);
  expect(mesh.visible).toBe(false);
});

it('gives a tinted batch its colour buffer before any socket is tinted, white so nothing changes', () => {
  // three.js compiles a different shader once a mesh has instanceColor: it must exist when the
  // start-up warm-up compiles, not appear with the first tint.
  const mesh = new InstancedMesh(undefined, undefined, 4);
  expect(mesh.instanceColor).toBeNull();
  new TintedPegInstances(mesh);
  const colours = mesh.instanceColor!;
  expect(colours).not.toBeNull();
  expect(Array.from(colours.array)).toEqual(new Array(12).fill(1));
  // A plain batch has no tint to give, and no colour buffer.
  const plain = new InstancedMesh(undefined, undefined, 4);
  expect('color' in new PegInstances(plain)).toBe(false);
  expect(plain.instanceColor).toBeNull();
});
