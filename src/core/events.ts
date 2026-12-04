/**
 * The drop ledger: what the simulation reports and the presentation plays back.
 *
 * This is the contract between src/core and everything that draws, sounds or explains a drop.
 * Each scoring event carries the tally after it, so any frame of playback can show running
 * totals without recomputing, and the end-of-drop strip can reconstruct every term.
 *
 * Simultaneous events are ordered by (tick, discId, pegId).
 */

import type { Side } from './cabinet.ts';
import type { PartId } from './content/parts.ts';
import type { ScoreOp, Settlement, Tally } from './scoring.ts';

/** 0 = cobalt (one punched dot), 1 = vermilion (two stamped bars). */
export type Face = 0 | 1;

interface Scored {
  readonly ops: readonly ScoreOp[];
  readonly cash: number;
  readonly after: Tally;
}

export type LedgerEvent =
  | {
      readonly kind: 'launch';
      readonly tick: number;
      readonly discId: number;
      readonly chute: number;
      readonly face: Face;
    }
  /** A disc touched a peg (contact entry, after the per disc/peg cooldown). */
  | (Scored & {
      readonly kind: 'contact';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
      readonly part: PartId | null;
      readonly face: Face;
    })
  /** A part fired a neighbouring peg without a disc touching it. Pulses never chain. */
  | (Scored & {
      readonly kind: 'pulse';
      readonly tick: number;
      readonly discId: number;
      readonly sourcePegId: number;
      readonly pegId: number;
      readonly strengthMilli: number;
    })
  /** A physical seam crossing: the disc left through one rail and entered the other. */
  | (Scored & {
      readonly kind: 'cross';
      readonly tick: number;
      readonly discId: number;
      readonly from: Side;
      readonly y: number;
      readonly face: Face;
    })
  /** A local flip by an Inverter Gate. Does not count as a physical crossing. */
  | (Scored & {
      readonly kind: 'gateFlip';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
      readonly face: Face;
    })
  | {
      readonly kind: 'split';
      readonly tick: number;
      readonly discId: number;
      readonly twinId: number;
      readonly pegId: number;
      readonly twinFace: Face;
    }
  | (Scored & {
      readonly kind: 'stitchCharge';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
    })
  | (Scored & {
      readonly kind: 'stitchRelease';
      readonly tick: number;
      readonly discId: number;
      readonly pegId: number;
    })
  | (Scored & {
      readonly kind: 'bin';
      readonly tick: number;
      readonly discId: number;
      readonly bin: number;
      readonly face: Face;
    })
  /** The drop hit a safety cap; remaining discs were swept into the bins beneath them. */
  | { readonly kind: 'cap'; readonly tick: number; readonly reason: 'contacts' | 'time' }
  | (Settlement & {
      readonly kind: 'settle';
      readonly tick: number;
      readonly physicalCrossings: number;
    });

/** Disc positions per simulation tick, for playback. Render-only, so Float32 is fine. */
export interface DiscTrack {
  readonly discId: number;
  readonly startTick: number;
  readonly xs: Float32Array;
  readonly ys: Float32Array;
}

export interface DropResult {
  readonly ledger: readonly LedgerEvent[];
  readonly tracks: readonly DiscTrack[];
  readonly settlement: Settlement;
  readonly cashEarned: number;
  readonly ticks: number;
}
