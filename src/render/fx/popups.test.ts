import { describe, expect, it } from 'vitest';
import { darken, splitStampReward, type ScoreOp } from '../../core/index.ts';
import {
  formatBoardChips,
  formatBoardMult,
  hitPoints,
  formatBoardTotal,
  formatSci,
  stampRewardText,
} from './popups.ts';

it('shows the realized gain from large flat hits without multiplying the gain twice', () => {
  expect(hitPoints({ chips: 1_008_000, multMilli: 1_000_000 }, 8_000, 0)).toBe('+8M pts');
  expect(hitPoints({ chips: 1_000_000, multMilli: 1_007_500 }, 0, 7_500)).toBe('+7.5M pts');
  expect(hitPoints({ chips: 10_100, multMilli: 110_000 }, 100, 10_000)).toBe('+111K pts');
  expect(hitPoints({ chips: 1_000_000_000, multMilli: 110_000 }, 200, 0)).toBeUndefined();
  expect(hitPoints({ chips: 108, multMilli: 1_000 }, 8, 0)).toBeUndefined();
});

describe('board scientific notation formatting', () => {
  it('formats scientific notation cleanly across powers of ten', () => {
    expect(formatSci(1000)).toBe('1e3');
    expect(formatSci(1840)).toBe('1.8e3');
    expect(formatSci(9999)).toBe('1e4');
    expect(formatSci(2_450_000)).toBe('2.45e6');
  });

  it('keeps small board figures exact and compacts high chips, mults, and totals', () => {
    expect(formatBoardChips(35)).toBe('35');
    expect(formatBoardChips(18_400)).toBe('1.8e4');
    expect(formatBoardMult(1500)).toBe('1.50');
    expect(formatBoardMult(240_000)).toBe('2.4e2');
    expect(formatBoardMult(2_400_000)).toBe('2.4e3');
    expect(formatBoardTotal(4250)).toBe('4,250');
    expect(formatBoardTotal(24_500)).toBe('2.45e4');
    expect(formatBoardTotal(2_450_000)).toBe('2.45e6');
  });
});

describe('stamp reward labels', () => {
  it('shows the copied operations and cash in order, keeping thousandths and repeated factors', () => {
    const copied: ScoreOp[] = [
      { kind: 'addChips', chips: 35 },
      { kind: 'mulMult', factorMilli: 1500 },
      { kind: 'mulMult', factorMilli: 1500 },
      { kind: 'addMult', milli: 125 },
    ];
    const { base, reward } = splitStampReward('fractal', [...copied, ...copied], 4);
    expect(base).toEqual({ ops: copied, cash: 2 });
    expect(stampRewardText(reward.ops, reward.cash)).toBe(
      '+35 PLONKS · ×1.50 mult (2×) · +0.125 mult · +$2',
    );
  });

  it('shows the recorded loss or inverse multiplier on a dark hit', () => {
    const chips: ScoreOp = { kind: 'addChips', chips: 30 };
    const factor: ScoreOp = { kind: 'mulMult', factorMilli: 1250 };
    expect(stampRewardText([darken(chips)], 0)).toBe('−30 PLONKS');
    const { reward } = splitStampReward('abstract', [darken(chips), darken(factor)], 0);
    expect(stampRewardText(reward.ops, reward.cash)).toBe('×0.80 mult');
  });
});
