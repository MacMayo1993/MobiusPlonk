/**
 * The drop tally and settlement (design document section 4).
 *
 * All discs in a drop share one tally. Events apply in order; settlement happens once, after
 * the last disc lands: chips × multiplier, rounded half up, then any round tax, rounded again.
 */

import { MILLI, mulMilli } from './fixed.ts';

export interface Tally {
  readonly chips: number;
  /** Multiplier in thousandths. */
  readonly multMilli: number;
}

export const START_TALLY: Tally = { chips: 0, multMilli: MILLI };

export type ScoreOp =
  | { readonly kind: 'addChips'; readonly chips: number }
  | { readonly kind: 'addMult'; readonly milli: number }
  | { readonly kind: 'mulMult'; readonly factorMilli: number };

export function applyOp(tally: Tally, op: ScoreOp): Tally {
  switch (op.kind) {
    case 'addChips':
      return { chips: tally.chips + op.chips, multMilli: tally.multMilli };
    case 'addMult':
      return { chips: tally.chips, multMilli: tally.multMilli + op.milli };
    case 'mulMult':
      return { chips: tally.chips, multMilli: mulMilli(tally.multMilli, op.factorMilli) };
  }
}

export function applyOps(tally: Tally, ops: readonly ScoreOp[]): Tally {
  return ops.reduce(applyOp, tally);
}

export interface Settlement {
  /** chips × multiplier, rounded half up. */
  readonly raw: number;
  /** Factor applied by the round rule, in thousandths (1000 when untaxed). */
  readonly taxMilli: number;
  readonly payout: number;
}

export function settle(tally: Tally, taxMilli: number = MILLI): Settlement {
  const raw = mulMilli(tally.chips, tally.multMilli);
  const payout = taxMilli === MILLI ? raw : mulMilli(raw, taxMilli);
  return { raw, taxMilli, payout };
}
