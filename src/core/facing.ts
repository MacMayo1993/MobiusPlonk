/**
 * Facings: the eight ways a Vane Magnet's arrow can point, clockwise from up, in cabinet
 * units (y grows downward). Diagonals use √½ (a constant), so no trigonometry is needed.
 */

import type { Cabinet, Peg } from './cabinet.ts';

export type Facing = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const FACINGS = 8;

const D = Math.SQRT1_2;

/** Unit vectors by facing: up, up-right, right, down-right, down, down-left, left, up-left. */
export const FACING_VECTORS: readonly { readonly x: number; readonly y: number }[] = [
  { x: 0, y: -1 },
  { x: D, y: -D },
  { x: 1, y: 0 },
  { x: D, y: D },
  { x: 0, y: 1 },
  { x: -D, y: D },
  { x: -1, y: 0 },
  { x: -D, y: -D },
];

export const FACING_NAMES: readonly string[] = [
  'up',
  'up and right',
  'right',
  'down and right',
  'down',
  'down and left',
  'left',
  'up and left',
];

export function isFacing(value: unknown): value is Facing {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < FACINGS;
}

/** A new magnet points at the nearer rail (right from the centre), where the seam is. */
export function defaultFacing(cabinet: Cabinet, peg: Peg): Facing {
  return peg.x * 2 < cabinet.width ? 6 : 2;
}

/** One step clockwise: 45°. */
export function turnFacing(facing: Facing): Facing {
  return ((facing + 1) % FACINGS) as Facing;
}
