import * as THREE from 'three';
import type { PartId } from '../core/index.ts';
import { buildMachine, type Machine } from './pegMachines.ts';

const FIRST_VERTICES = 24_000;

/**
 * Every machine on the board in one multi-draw, however many different parts are out. A machine is
 * built the first time its part is on the board: a run meets a fraction of them.
 */
export class MachineBatch {
  readonly mesh: THREE.BatchedMesh;
  private readonly unit: number;
  private readonly built = new Map<PartId, Machine & { readonly shape: number }>();
  private readonly shown: (PartId | null)[];
  private room = FIRST_VERTICES;

  constructor(pegs: number, unit: number, material: THREE.Material) {
    this.unit = unit;
    this.shown = Array.from({ length: pegs }, () => null);
    this.mesh = new THREE.BatchedMesh(pegs, FIRST_VERTICES, 0, material);
    // The board is always whole on screen, and depth sorts its solids.
    this.mesh.frustumCulled = this.mesh.perObjectFrustumCulled = false;
    this.mesh.sortObjects = false;
    // One slot a peg from the start, tinted, so no strike or purchase compiles a new shader.
    const { shape } = this.machine('mint');
    const white = new THREE.Color(0xffffff);
    for (let peg = 0; peg < pegs; peg++) {
      const slot = this.mesh.addInstance(shape);
      this.mesh.setColorAt(slot, white);
      this.mesh.setVisibleAt(slot, false);
    }
  }

  /** The part's machine and where it stands, built on first use. */
  machine(part: PartId): Machine & { readonly shape: number } {
    const known = this.built.get(part);
    if (known) return known;
    const machine = buildMachine(part, this.unit);
    const { count } = machine.geometry.getAttribute('position');
    if (this.mesh.unusedVertexCount < count) {
      this.room = Math.max(this.room * 2, this.room + count);
      this.mesh.setGeometrySize(this.room, 0);
    }
    const added = { ...machine, shape: this.mesh.addGeometry(machine.geometry) };
    // The batch holds a copy.
    machine.geometry.dispose();
    this.built.set(part, added);
    return added;
  }

  /** Stand a part's machine on a peg, or clear the peg. */
  set(peg: number, part: PartId | null, place?: THREE.Matrix4): void {
    if (part !== this.shown[peg]) {
      if (part) this.mesh.setGeometryIdAt(peg, this.machine(part).shape);
      this.mesh.setVisibleAt(peg, part !== null);
      this.shown[peg] = part;
    }
    if (part && place) this.mesh.setMatrixAt(peg, place);
  }

  color(peg: number, tint: THREE.Color): void {
    this.mesh.setColorAt(peg, tint);
  }
}
