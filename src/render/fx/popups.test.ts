import { describe, expect, it } from 'vitest';
import { darken, splitStampReward, type ScoreOp } from '../../core/index.ts';
import { stampRewardText } from './popups.ts';

describe('stamp reward labels', () => {
  it('shows the copied operations and cash in order, keeping thousandths and repeated factors', () => {
    const copied: ScoreOp[] = [
      { kind: 'addChips', chips: 35 },
      { kind: 'mulMult', factorMilli: 1500 },
      { kind: 'mulMult', factorMilli: 1500 },
      { kind: 'addMult', milli: 125 },
    ];
    const { base, reward } = splitStampReward('echoSeal', [...copied, ...copied], 4);
    expect(base).toEqual({ ops: copied, cash: 2 });
    expect(stampRewardText(reward.ops, reward.cash)).toBe(
      '+35 chips · ×1.50 mult (2×) · +0.125 mult · +$2',
    );
  });

  it('shows the recorded loss or inverse multiplier on a dark hit', () => {
    const chips: ScoreOp = { kind: 'addChips', chips: 30 };
    const factor: ScoreOp = { kind: 'mulMult', factorMilli: 1250 };
    expect(stampRewardText([darken(chips)], 0)).toBe('−30 chips');
    const { reward } = splitStampReward('gilt', [darken(chips), darken(factor)], 0);
    expect(stampRewardText(reward.ops, reward.cash)).toBe('×0.80 mult');
  });
});
