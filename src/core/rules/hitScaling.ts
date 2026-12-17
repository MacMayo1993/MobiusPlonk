import type { RelicId } from '../content/relics.ts';
import { TALLY_CAP } from '../content/rules.ts';
import { MILLI, roundHalfUp } from '../fixed.ts';
import type { ScoreOp, Tally } from '../scoring.ts';

export const HIT_SCALING = {
  base: 1_000,
  multMilli: 20_000,
  maxPercent: 8,
  boostedHits: 3,
  fullFactors: 3,
} as const;

// Only fixed rewards. In particular, never scale a transfer, refund, copied score,
// already proportional payment, landing factor converted to base, or Savant again.
export const SCALING_RELICS: ReadonlySet<RelicId> = new Set<RelicId>([
  'brassResonance',
  'fullHouse',
  'pendulumDrop',
  'euclidsChord',
  'kleinLoop',
  'apertureShift',
  'billiardResonance',
  'chorusEffect',
  'frontispiece',
  'hinge',
  'returnTrip',
  'tallyStick',
  'ironHeart',
  'velvetRim',
  'railJet',
  'redshift',
  'afterimage',
  'wetPaint',
  'calledShot',
  'carousel',
  'kleinBottle',
  'rubberBand',
  'trapdoor',
  'safetyPin',
  'vanishingPoint',
]);

/** Keep the printed amount. Scale only the excess over the threshold, with a
 * bounded slope, so an upgraded +120 still beats +80. Round once per operation. */
function grow(value: number, current: number, threshold: number, cap: number) {
  if (value <= 0 || current <= threshold || current + value >= cap) return value;
  const weight = Math.min(value, (threshold * HIT_SCALING.maxPercent) / 100);
  return Math.min(cap - current, value + roundHalfUp(((current - threshold) * weight) / threshold));
}

function increased(op: ScoreOp, score: Tally): ScoreOp {
  if (op.kind === 'addChips') {
    const chips = grow(op.chips, score.chips, HIT_SCALING.base, TALLY_CAP.chips);
    if (chips !== op.chips) return { kind: 'addChips', chips };
  } else if (op.kind === 'addMult') {
    const milli = grow(op.milli, score.multMilli, HIT_SCALING.multMilli, TALLY_CAP.multMilli);
    if (milli !== op.milli) return { kind: 'addMult', milli };
  }
  return op;
}

interface HitReward {
  ops: ScoreOp[];
  credits?: { index: number; op: ScoreOp }[];
  scaled: boolean;
  repeatReduced: boolean;
}

// A polished hit combines the plain amount and the card. Re-price the plain
// share alone, so the card gets exactly the marginal reward, including rounding.
function creditShare(op: ScoreOp, next: ScoreOp, credit: ScoreOp, score: Tally): ScoreOp {
  if (op.kind === 'addChips' && next.kind === 'addChips' && credit.kind === 'addChips') {
    const plain = grow(op.chips - credit.chips, score.chips, HIT_SCALING.base, TALLY_CAP.chips);
    return { kind: 'addChips', chips: next.chips - plain };
  }
  if (op.kind === 'addMult' && next.kind === 'addMult' && credit.kind === 'addMult') {
    const plain = grow(
      op.milli - credit.milli,
      score.multMilli,
      HIT_SCALING.multMilli,
      TALLY_CAP.multMilli,
    );
    return { kind: 'addMult', milli: next.milli - plain };
  }
  return credit;
}

/** Only the amount above ×1 is halved on the fourth factor hit and later. */
function repeatFactor(op: ScoreOp): ScoreOp {
  if (op.kind !== 'mulMult' || op.factorMilli <= MILLI) return op;
  return { kind: 'mulMult', factorMilli: MILLI + roundHalfUp((op.factorMilli - MILLI) / 2) };
}

// Owned by one physical chip. Socket numbers and relic ids cannot collide.
// A socket and its embedded credits share one use. Repeated operations from a
// motif or Echo Chamber copy the final amount without buying a second boost.
export class HitScaling {
  private readonly boosts = new Map<number | RelicId, number>();
  private readonly factors = new Map<number, number>();

  apply(hit: HitReward, score: Tally, source: number | RelicId, start = 0) {
    const used = this.boosts.get(source) ?? 0;
    const eligible =
      (score.chips > HIT_SCALING.base || score.multMilli > HIT_SCALING.multMilli) &&
      (hit.scaled || used < HIT_SCALING.boostedHits);
    let factorCount: number | undefined;
    for (let i = start; i < hit.ops.length; i++) {
      const op = hit.ops[i]!;
      if (op.kind === 'mulMult') {
        if (typeof source !== 'number' || op.factorMilli <= MILLI) continue;
        if (factorCount === undefined) {
          factorCount = (this.factors.get(source) ?? 0) + 1;
          this.factors.set(source, factorCount);
        }
        if (factorCount > HIT_SCALING.fullFactors) {
          hit.ops[i] = repeatFactor(op);
          hit.repeatReduced = true;
        }
        continue;
      }
      if (!eligible) continue;
      const next = increased(op, score);
      if (next === op) continue;
      if (!hit.scaled) this.boosts.set(source, used + 1);
      hit.scaled = true;
      hit.ops[i] = next;
      const credit = hit.credits?.find((c) => c.index === i);
      if (credit) credit.op = creditShare(op, next, credit.op, score);
    }
  }
}
