import { describe, expect, it } from 'vitest';
import { CENTRE_BIN_CROSSING_BONUS, PLAIN_PEG, SEAM_CROSSING, TALLY_CAP } from './content/rules.ts';
import { applyOps, darken, settle, START_TALLY, type ScoreOp } from './scoring.ts';

const cobaltPeg: ScoreOp = { kind: 'addChips', chips: PLAIN_PEG.cobaltChips };
const vermilionPeg: ScoreOp = { kind: 'addMult', milli: PLAIN_PEG.vermilionMultMilli };

describe('scoring', () => {
  it('darkens gains into losses and leaves losses alone', () => {
    expect(darken({ kind: 'addChips', chips: 12 })).toEqual({ kind: 'addChips', chips: -12 });
    expect(darken({ kind: 'addMult', milli: 300 })).toEqual({ kind: 'addMult', milli: -300 });
    expect(darken({ kind: 'mulMult', factorMilli: 2000 })).toEqual({
      kind: 'mulMult',
      factorMilli: 500,
    });
    expect(darken({ kind: 'mulMult', factorMilli: 3000 })).toEqual({
      kind: 'mulMult',
      factorMilli: 333,
    });
    expect(darken({ kind: 'addChips', chips: -20 })).toEqual({ kind: 'addChips', chips: -20 });
    expect(darken({ kind: 'mulMult', factorMilli: 500 })).toEqual({
      kind: 'mulMult',
      factorMilli: 500,
    });
    // A dark disc can empty the tally but never take it below zero.
    expect(
      applyOps({ chips: 10, multMilli: 1200 }, [darken(cobaltPeg), darken(cobaltPeg)]),
    ).toEqual({ chips: 0, multMilli: 1200 });
  });

  it('reproduces the worked drop from design document section 4 (payout 221)', () => {
    // Three plain pegs on cobalt, the rail, two plain pegs on vermilion, then the centre ×2 bin.
    const ops: ScoreOp[] = [
      cobaltPeg,
      cobaltPeg,
      cobaltPeg,
      { kind: 'addChips', chips: SEAM_CROSSING.chips },
      { kind: 'addMult', milli: SEAM_CROSSING.multMilli },
      vermilionPeg,
      vermilionPeg,
      { kind: 'mulMult', factorMilli: 2000 },
      { kind: 'addChips', chips: CENTRE_BIN_CROSSING_BONUS.chips },
      { kind: 'addMult', milli: CENTRE_BIN_CROSSING_BONUS.multMilli },
    ];
    const tally = applyOps(START_TALLY, ops);
    expect(tally).toEqual({ chips: 64, multMilli: 3450 });
    expect(settle(tally)).toEqual({ raw: 221, taxMilli: 1000, payout: 221 });
  });

  it('applies a round tax after rounding, and rounds again', () => {
    expect(settle({ chips: 64, multMilli: 3450 }, 500)).toEqual({
      raw: 221,
      taxMilli: 500,
      payout: 111,
    });
  });

  it('multiplies the multiplier with half-up rounding to thousandths', () => {
    const t = applyOps(START_TALLY, [
      { kind: 'addMult', milli: 333 },
      { kind: 'mulMult', factorMilli: 1500 },
    ]);
    expect(t.multMilli).toBe(2000); // 1.333 × 1.5 = 1.9995 -> 2.000
  });
});

describe('tally ceiling', () => {
  it('stops chips and the multiplier at the cap, so settlement stays exact', () => {
    const many: ScoreOp[] = Array.from({ length: 400 }, () => ({
      kind: 'mulMult',
      factorMilli: 1250,
    }));
    const tally = applyOps({ chips: 999_999_999, multMilli: 1000 }, [
      { kind: 'addChips', chips: 10 },
      ...many,
      { kind: 'addMult', milli: 500 },
    ]);
    expect(tally.chips).toBe(TALLY_CAP.chips);
    expect(tally.multMilli).toBe(TALLY_CAP.multMilli);
    const { payout } = settle(tally);
    expect(Number.isSafeInteger(payout)).toBe(true);
    expect(payout).toBe(1_000_000_000_000_000);
    expect(settle({ ...tally, mirrorFactor: 1500 }).payout).toBe(1_500_000_000_000_000);
  });

  it('rounds each stage of a near-cap mirrored and taxed drop to the exact point', () => {
    expect(settle({ chips: 999_999_997, multMilli: 999_999_210, mirrorFactor: 1500 }, 500)).toEqual(
      {
        raw: 1_499_998_810_500_003,
        taxMilli: 500,
        payout: 749_999_405_250_002,
      },
    );
  });
});
