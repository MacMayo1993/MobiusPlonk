import * as THREE from 'three';
import type { Cabinet } from '../core/index.ts';

/** Cabinet units (prototype pixels) per world unit. */
export const UNITS_PER_WORLD = 100;

/** Radius used to draw a PLONK and settle its rim against the glass, in cabinet units. */
export function drawnDiscRadius(cabinet: Cabinet): number {
  return (cabinet.discRadius + 6) * 1.25;
}

/** Height of the polished face of a payout slab above the board, in world units. */
export const SLAB_Z = 0.095;

export interface CabinetFrame {
  /** Visible cabinet edges in cabinet units (y down). */
  readonly top: number;
  readonly bottom: number;
  /** World-space size of the visible cabinet, for camera framing. */
  readonly worldWidth: number;
  readonly worldHeight: number;
  /** Cabinet units to a world-space vector; the visible cabinet is centred on the origin. */
  toWorld(x: number, y: number, z?: number): THREE.Vector3;
  /** Cabinet length to world length. */
  len(units: number): number;
}

export function cabinetFrame(cabinet: Cabinet): CabinetFrame {
  const top = (cabinet.topBins ? cabinet.topBins.top : cabinet.launchY - 60) - 10;
  const bottom = cabinet.binBottom + 10;
  const centreY = (top + bottom) / 2;
  const len = (units: number): number => units / UNITS_PER_WORLD;
  return {
    top,
    bottom,
    worldWidth: len(cabinet.railRight - cabinet.railLeft + 40),
    worldHeight: len(bottom - top),
    toWorld: (x, y, z = 0) => new THREE.Vector3(len(x - cabinet.width / 2), len(centreY - y), z),
    len,
  };
}
