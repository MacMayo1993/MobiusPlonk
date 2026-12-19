import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPegMarks } from './pegMarks.ts';

function rings(marks: ReturnType<typeof createPegMarks>): THREE.InstancedMesh {
  const found = marks.root.children.find(
    (child): child is THREE.InstancedMesh =>
      child instanceof THREE.InstancedMesh && child.material instanceof THREE.MeshPhysicalMaterial,
  );
  if (!found) throw new Error('no ring batch');
  return found;
}

describe('peg marks', () => {
  const positions = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0)];

  it('gives the orbiting rings a colour buffer before any peg is marked', () => {
    // Warm-up compiles the shader from the empty batch; the first Black Hole must not change it.
    const marks = createPegMarks(positions, 0.1, 0.2);
    const batch = rings(marks);
    expect(batch.visible).toBe(false);
    expect(batch.count).toBe(0);
    const colours = batch.instanceColor;
    expect(colours).not.toBeNull();
    marks.set(1, { kind: 'pull', colour: 0x8844ff, radius: 0.4 });
    expect(batch.count).toBe(1);
    expect(batch.instanceColor).toBe(colours);
    expect(colours!.getX(0)).toBeCloseTo(new THREE.Color(0x8844ff).r, 5);
  });
});
