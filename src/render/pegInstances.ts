import { InstancedBufferAttribute } from 'three';
import type { Color, InstancedMesh, Matrix4 } from 'three';

/** Pack visible sockets into the prefix that WebGL draws. Gameplay and picking still use socket IDs. */
export class PegInstances {
  protected readonly slotByPeg: Int32Array;
  private readonly pegBySlot: Int32Array;

  protected readonly mesh: InstancedMesh;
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
}

/**
 * A batch whose sockets each take a tint. Its colour buffer exists from construction, white so an
 * untinted slot looks as it would with none: three.js builds a different shader once a mesh has
 * `instanceColor`, so a buffer that appeared with the first tint would compile a program on that
 * frame (the first Black Hole's accretion ring once did). Only this class can tint, so a batch
 * cannot start tinting without allocating up front.
 */
export class TintedPegInstances extends PegInstances {
  constructor(mesh: InstancedMesh, attributes: readonly InstancedBufferAttribute[] = []) {
    mesh.instanceColor ??= new InstancedBufferAttribute(
      new Float32Array(mesh.instanceMatrix.count * 3).fill(1),
      3,
    );
    super(mesh, attributes);
  }

  color(peg: number, color: Color): void {
    const slot = this.slotByPeg[peg]!;
    if (slot < 0) return;
    this.mesh.setColorAt(slot, color);
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
