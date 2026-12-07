/**
 * The drop tally and settlement (design document section 4).
 *
 * Every disc shares one tally. A dark negadisc (a Rift ejecta, for its spell after the dive)
 * scores in reverse: what would have raised the tally lowers it instead, never below zero.
 * Settlement happens once, after the last disc lands: chips × multiplier, rounded half up, then
 * any round tax, rounded again.
 */

import { TALLY_CAP } from './content/rules.ts';
import { MILLI, mulMilli, roundHalfUp } from './fixed.ts';

export interface Tally {
  readonly chips: number;
  /** Multiplier in thousandths. */
  readonly multMilli: number;
}

export interface DropTally extends Tally {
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

/** Gains stop at the tally's ceiling (content/rules.ts TALLY_CAP). */
const chipsCap = (chips: number): number => Math.min(chips, TALLY_CAP.chips);
const multCap = (milli: number): number => Math.min(milli, TALLY_CAP.multMilli);

export function applyOp(tally: Tally, op: ScoreOp): Tally {
  switch (op.kind) {
    case 'addChips':
      return { chips: chipsCap(lower(tally.chips, op.chips)), multMilli: tally.multMilli };
    case 'addMult':
      return { chips: tally.chips, multMilli: multCap(lower(tally.multMilli, op.milli)) };
    case 'mulMult':
      return {
        chips: tally.chips,
        multMilli: multCap(mulMilli(tally.multMilli, op.factorMilli)),
      };
  }
}

/**
 * An operation at `milli` thousandths of its size (Fractal): sums scale, and a multiplier scales
 * its distance from ×1, so ×2 at half size is ×1.5. Rounded half up.
 */
export function scaleOp(op: ScoreOp, milli: number): ScoreOp {
  switch (op.kind) {
    case 'addChips':
      return { kind: 'addChips', chips: mulMilli(op.chips, milli) };
    case 'addMult':
      return { kind: 'addMult', milli: mulMilli(op.milli, milli) };
    case 'mulMult':
      return { kind: 'mulMult', factorMilli: MILLI + mulMilli(op.factorMilli - MILLI, milli) };
  }
}

/**
 * A gain turned into the matching loss, for a dark negadisc: +chips and +mult become −chips and
 * −mult, and a multiplier above 1 divides instead. Losses (hazards) stay losses.
 */
export function darken(op: ScoreOp): ScoreOp {
  switch (op.kind) {
    case 'addChips':
      return op.chips > 0 ? { kind: 'addChips', chips: -op.chips } : op;
    case 'addMult':
      return op.milli > 0 ? { kind: 'addMult', milli: -op.milli } : op;
    case 'mulMult':
      return op.factorMilli > MILLI
        ? { kind: 'mulMult', factorMilli: roundHalfUp((MILLI * MILLI) / op.factorMilli) }
        : op;
  }
}

/**
 * A loss turned into the matching gain (a Quotient Peg's neighbouring hazards): −chips and −mult
 * become +chips and +mult, and a multiplier below 1 divides instead. Gains stay gains.
 */
export function brighten(op: ScoreOp): ScoreOp {
  switch (op.kind) {
    case 'addChips':
      return op.chips < 0 ? { kind: 'addChips', chips: -op.chips } : op;
    case 'addMult':
      return op.milli < 0 ? { kind: 'addMult', milli: -op.milli } : op;
    case 'mulMult':
      return op.factorMilli < MILLI && op.factorMilli > 0
        ? { kind: 'mulMult', factorMilli: roundHalfUp((MILLI * MILLI) / op.factorMilli) }
        : op;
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
  const net = mulMilli(tally.chips, tally.multMilli);
  const raw = tally.mirrorFactor
    ? Math.sign(net) * mulMilli(Math.abs(net), tally.mirrorFactor)
    : net;
  const payout = taxMilli === MILLI ? raw : Math.sign(raw) * mulMilli(Math.abs(raw), taxMilli);
  return { raw, taxMilli, payout };
}
