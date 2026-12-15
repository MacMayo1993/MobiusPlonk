/**
 * The drop tally and settlement (design document section 4).
 *
 * Every disc owns its base points and multiplier. A dark negadisc (a Rift ejecta, for its spell after the dive)
 * scores in reverse: what would have raised the tally lowers it instead, never below zero.
 * Round each disc, sum once, then apply drop-wide effects and round tax.
 */

import { OPENING_CHIPS, TALLY_CAP } from './content/rules.ts';
import { MILLI, mulMilli, roundHalfUp } from './fixed.ts';

export interface Tally {
  readonly chips: number;
  /** Multiplier in thousandths. */
  readonly multMilli: number;
}

export interface DropTally extends Tally {
  /** Present only on the sum of multiple independently rounded scores. */
  readonly discCount?: number;
  readonly mirrorFactor?: number;
}

/** Combine Looking Glass and any repeat payments using the same settlement ceiling. */
export function payoutProduct(previous: number, factor: number): number {
  return Math.min(TALLY_CAP.payoutFactor, mulMilli(previous, factor));
}

export const DISC_START: Tally = { chips: OPENING_CHIPS, multMilli: MILLI };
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
  const net = Math.min(TALLY_CAP.subtotal, mulMilli(tally.chips, tally.multMilli));
  const raw = tally.mirrorFactor
    ? Math.sign(net) * mulMilli(Math.abs(net), tally.mirrorFactor)
    : net;
  const payout = taxMilli === MILLI ? raw : Math.sign(raw) * mulMilli(Math.abs(raw), taxMilli);
  return { raw, taxMilli, payout };
}

/** Credit a settled drop to its round. A Nega-PLONK reverses the payout and the bank floors at zero. */
export function applyRoundPayout(banked: number, payout: number, nega: boolean): number {
  return Math.max(0, banked + (nega ? -payout : payout));
}

/** Personal scores survive landing. Fusion consumes the second account permanently.
 * Global bonuses are evaluated only once, after the last landing. */
export class DiscScores {
  readonly accounts = new Map<number, Tally>();

  open(id: number): void {
    this.accounts.set(id, DISC_START);
  }

  get(id: number): Tally {
    return this.accounts.get(id) ?? DISC_START;
  }

  compound(id: number, keepMult = false): void {
    const score = this.get(id);
    this.accounts.set(id, {
      chips: chipsCap(settle(score).raw),
      multMilli: keepMult ? score.multMilli : MILLI,
    });
  }

  fuse(id: number, other: number): void {
    this.accounts.set(id, {
      chips: chipsCap(settle(this.get(id)).raw + settle(this.get(other)).raw),
      multMilli: MILLI,
    });
    this.accounts.delete(other);
  }

  total(): DropTally {
    if (this.accounts.size === 0) return START_TALLY;
    if (this.accounts.size === 1) return this.accounts.values().next().value!;
    let chips = 0;
    for (const account of this.accounts.values()) {
      chips = Math.min(TALLY_CAP.subtotal, chips + settle(account).raw);
    }
    return { chips, multMilli: MILLI, discCount: this.accounts.size };
  }
}

/**
 * Pay a personal landing bonus with ordinary replayable operations. When mult
 * would clip, use base instead. If neither axis alone fits, fill mult first
 * and round the remaining base at that ceiling. Keep both existing caps.
 */
export function landingOps(score: Tally, bonus: number): ScoreOp[] {
  const factor = MILLI + bonus;
  const boosted = mulMilli(score.multMilli, factor);
  if (boosted <= TALLY_CAP.multMilli) return [{ kind: 'mulMult', factorMilli: factor }];
  const base = mulMilli(score.chips, factor);
  if (base <= TALLY_CAP.chips) return [{ kind: 'addChips', chips: base - score.chips }];
  const target = Math.min(TALLY_CAP.subtotal, mulMilli(settle(score).raw, factor));
  const atMaxMult = roundHalfUp(target / (TALLY_CAP.multMilli / MILLI));
  return [
    { kind: 'addMult', milli: TALLY_CAP.multMilli - score.multMilli },
    { kind: 'addChips', chips: atMaxMult - score.chips },
  ];
}

/** A pooled subtotal can already exceed the base cap of a single PLONK. */
export function applyScore(tally: DropTally, ops: readonly ScoreOp[]): DropTally {
  if (!tally.discCount) return applyOps(tally, ops);
  let { chips, multMilli } = tally;
  for (const op of ops) {
    if (op.kind === 'addChips') chips = Math.min(TALLY_CAP.subtotal, lower(chips, op.chips));
    else multMilli = applyOp({ chips, multMilli }, op).multMilli;
  }
  return { chips, multMilli, discCount: tally.discCount };
}
