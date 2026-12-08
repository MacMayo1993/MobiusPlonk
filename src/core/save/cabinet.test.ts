import { describe, expect, it } from 'vitest';
import { buildPegs, cabinetById, LEGACY_STARTER_CABINET, STARTER_CABINET } from '../cabinet.ts';
import { placementMap, startContract } from '../run/state.ts';
import { simulateDrop } from '../sim/simulateDrop.ts';
import { mintStep, startMint } from '../../meta/mint.ts';
import { decodeMint, encodeMint } from '../../meta/mintSave.ts';
import { savedCabinet } from './cabinet.ts';
import { decodeRun, encodeRun } from './save.ts';

const legacy = {
  ...LEGACY_STARTER_CABINET,
  id: 'starter',
};
const tag = (save: string, rulesVersion: string): string =>
  JSON.stringify({ ...JSON.parse(save), rulesVersion });
const pair = [0, 5].map((pegId) => ({ pegId, part: 'wormholePair' as const, rank: 2 }));

describe('legacy cabinet provenance', () => {
  it('keeps a known 58-peg Contract pair and its cash through re-encoding', () => {
    const original = { ...startContract(159, legacy, pair), cash: 75 };
    const recovered = decodeRun(tag(encodeRun(original, 3, 2), '0.40.0'))!;
    expect(recovered.cabinetId).toBe(LEGACY_STARTER_CABINET.id);
    expect(recovered.placements).toEqual(original.placements);
    expect(recovered.cash).toBe(75);
    expect(decodeRun(encodeRun(recovered, 3, 2))).toEqual(recovered);
    const cabinet = cabinetById(recovered.cabinetId)!;
    const x = buildPegs(cabinet)[0]!.x;
    expect(
      simulateDrop({ cabinet, x, seed: 159, placements: placementMap(recovered.placements) })
        .ledger,
    ).toContainEqual(expect.objectContaining({ kind: 'warp', pegId: 0, toPegId: 5 }));
  });

  it('keeps the original 58-peg Mint and restores a warp through its normal drop command', () => {
    const original = {
      ...startMint(159, legacy),
      chute: 0,
      brass: 1200,
      lifetime: 1200,
      placements: pair,
    };
    const recovered = decodeMint(tag(encodeMint(original), '0.39.0'))!;
    expect(recovered.cabinetId).toBe(LEGACY_STARTER_CABINET.id);
    expect(recovered.placements).toEqual(pair);
    expect(recovered.brass).toBe(1200);
    expect(decodeMint(encodeMint(recovered))).toEqual(recovered);
    expect(mintStep(recovered, { type: 'drop', slot: 0, now: 10_000 }).drop?.ledger).toContainEqual(
      expect.objectContaining({ kind: 'warp', pegId: 0, toPegId: 5 }),
    );
  });

  it('leaves new saves and later compatibility stamps on their existing decode path', () => {
    const placements = [{ pegId: 71, part: 'mint' as const }];
    const run = startContract(159, STARTER_CABINET, placements);
    const mint = { ...startMint(159), placements };
    expect(decodeRun(encodeRun(run))?.placements).toEqual(placements);
    expect(decodeMint(encodeMint(mint))?.placements).toEqual(placements);
    expect(savedCabinet('starter', '0.47.0')).toBe(STARTER_CABINET);
    expect(savedCabinet('starter-58', '0.47.0')).toBe(LEGACY_STARTER_CABINET);
    expect(savedCabinet('unknown', '0.40.0')).toBeUndefined();
  });
});
