import { describe, expect, it } from 'vitest';
import { CENTRE_BIN_CROSSING_BONUS, PLAIN_PEG, SEAM_CROSSING } from './content/rules.ts';
import { applyOps, settle, START_TALLY, type ScoreOp } from './scoring.ts';

const cobaltPeg: ScoreOp = { kind: 'addChips', chips: PLAIN_PEG.cobaltChips };
const vermilionPeg: ScoreOp = { kind: 'addMult', milli: PLAIN_PEG.vermilionMultMilli };

describe('scoring', () => {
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
