/**
 * The drop tally and settlement (design document section 4).
 *
 * Ordinary discs share one tally; Rift ejecta share a debit tally. Settlement happens once, after
 * the last disc lands: chips × multiplier, rounded half up, then any round tax, rounded again.
 */

import { MILLI, mulMilli } from './fixed.ts';

export interface Tally {
  readonly chips: number;
  /** Multiplier in thousandths. */
  readonly multMilli: number;
}

/** Rift ejecta share a separate chips × multiplier tally for the remainder of the drop. */
export interface DropTally extends Tally {
  readonly rift?: Tally;
  readonly mirrorFactor?: number;
}

export const START_TALLY: Tally = { chips: 0, multMilli: MILLI };

export type ScoreOp =
  | { readonly kind: 'addChips'; readonly chips: number }
  | { readonly kind: 'addMult'; readonly milli: number }
  | { readonly kind: 'mulMult'; readonly factorMilli: number };

/** A negative operation (a hazard) takes the tally down to zero, never below. */
const lower = (value: number, delta: number): number =>
  delta < 0 ? Math.max(Math.min(value, 0), value + delta) : value + delta;

export function applyOp(tally: Tally, op: ScoreOp): Tally {
  switch (op.kind) {
    case 'addChips':
      return { chips: lower(tally.chips, op.chips), multMilli: tally.multMilli };
    case 'addMult':
      return { chips: tally.chips, multMilli: lower(tally.multMilli, op.milli) };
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

export function settle(tally: DropTally, taxMilli: number = MILLI): Settlement {
  const debit = tally.rift ? mulMilli(tally.rift.chips, tally.rift.multMilli) : 0;
  const net = mulMilli(tally.chips, tally.multMilli) - debit;
  const raw = tally.mirrorFactor
    ? Math.sign(net) * mulMilli(Math.abs(net), tally.mirrorFactor)
    : net;
  const payout = taxMilli === MILLI ? raw : Math.sign(raw) * mulMilli(Math.abs(raw), taxMilli);
  return { raw, taxMilli, payout };
}
