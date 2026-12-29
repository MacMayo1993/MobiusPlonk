/**
 * The boards a Contract can be played on. Geometry and joins are in cabinet.ts; this is what a
 * player reads when choosing one, and what the Workshop leaves out because the board cannot pay it.
 */
import type { CollectibleId } from './unlocks.ts';

export interface BoardDef {
  readonly name: string;
  /** What the board changes, in a few words. */
  readonly rule: string;
  readonly summary: string;
  /** Cards that could never do their job here. Neither packs nor shelves deal them. */
  readonly unsold: readonly CollectibleId[];
}

export const BOARDS = {
  starter: {
    name: 'Möbius',
    rule: 'Rails flip a PLONK',
    summary: 'Cross a rail and come back in on the other face. Blue falls, red rises.',
    unsold: [],
  },
  cylinder: {
    name: 'Cylinder',
    rule: 'Rails never flip',
    summary:
      'The rails join without the twist. A PLONK crosses and keeps its color, so only a gate, a twin or a crit reaches the top row.',
    // Each waits for a rail to change a PLONK's face. Möbius stays: Inverter Gates pay it too.
    unsold: ['stitchPair', 'seamTwin', 'savantEuclid'],
  },
  klein: {
    name: 'Klein',
    rule: 'One column is open at both ends',
    summary:
      'Rails flip, and one column has no floor. Each PLONK can fall through it once and come back in at the other end.',
    unsold: [],
  },
} as const satisfies Record<string, BoardDef>;

export type BoardId = keyof typeof BOARDS;
export const BOARD_IDS = Object.keys(BOARDS) as BoardId[];

/** Older layouts of the first board read as that board. */
export const boardIdOf = (cabinetId: string): BoardId =>
  BOARD_IDS.find((id) => id === cabinetId) ?? 'starter';

export const boardOf = (cabinetId: string): BoardDef => BOARDS[boardIdOf(cabinetId)];

export const soldOn = (cabinetId: string, id: CollectibleId): boolean =>
  !boardOf(cabinetId).unsold.includes(id);

/** Whether a run may be offered a card: its board sells it, and it was earned when the run began. */
export const canDeal = (
  run: {
    readonly cabinetId: string;
    readonly locked?: readonly CollectibleId[] | undefined;
  },
  id: CollectibleId,
): boolean => soldOn(run.cabinetId, id) && !run.locked?.includes(id);
