import type { Color, InstancedBufferAttribute, InstancedMesh, Matrix4 } from 'three';

/** Pack visible sockets into the prefix that WebGL draws. Gameplay and picking still use socket IDs. */
export class PegInstances {
  private readonly slotByPeg: Int32Array;
  private readonly pegBySlot: Int32Array;

  private readonly mesh: InstancedMesh;
  private readonly attributes: readonly InstancedBufferAttribute[];

  constructor(mesh: InstancedMesh, attributes: readonly InstancedBufferAttribute[] = []) {
    this.mesh = mesh;
    this.attributes = attributes;
    this.slotByPeg = new Int32Array(mesh.count).fill(-1);
    this.pegBySlot = new Int32Array(mesh.count);
    mesh.count = 0;
    mesh.visible = false;
    // The batch changes membership whenever the board is edited or a filament lights.
    mesh.frustumCulled = false;
  }

  set(peg: number, matrix: Matrix4 | null): number {
    const mesh = this.mesh;
    let slot = this.slotByPeg[peg]!;
    if (matrix) {
      if (slot < 0) {
        slot = mesh.count++;
        this.pegBySlot[slot] = peg;
        this.slotByPeg[peg] = slot;
        mesh.visible = true;
      }
      mesh.setMatrixAt(slot, matrix);
      mesh.instanceMatrix.needsUpdate = true;
      return slot;
    }
    if (slot < 0) return -1;
    const last = --mesh.count;
    if (slot !== last) {
      const moved = this.pegBySlot[last]!;
      this.slotByPeg[moved] = slot;
      this.pegBySlot[slot] = moved;
      for (const attribute of [mesh.instanceMatrix, mesh.instanceColor, ...this.attributes]) {
        if (!attribute) continue;
        attribute.copyAt(slot, attribute, last);
        attribute.needsUpdate = true;
      }
    }
    this.slotByPeg[peg] = -1;
    mesh.visible = mesh.count > 0;
    return -1;
  }

  color(peg: number, color: Color): void {
    const slot = this.slotByPeg[peg]!;
    if (slot < 0) return;
    this.mesh.setColorAt(slot, color);
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
