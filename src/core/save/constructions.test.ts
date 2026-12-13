import { describe, expect, it } from 'vitest';
import { startContract, type RunState } from '../run/state.ts';
import { step, type Command } from '../run/step.ts';
import { decodeRun, encodeRun } from './save.ts';

const incline = { kind: 'incline', from: 2, to: 22, left: 3 };
const strip = { kind: 'strip', from: 34, to: 55, left: 3 };
const legacy = (run: RunState, drawings: unknown) =>
  JSON.stringify({ schema: 2, rulesVersion: '0.66.0', run: { ...run, drawings } });

describe('retired Constructions', () => {
  const shop = step(
    { ...startContract(15), cash: 30, stage: 3, roundScore: 3000 },
    { type: 'launch', at: 500 },
  ).state;

  it('refunds active paths once and resumes with ordinary drop physics', () => {
    const clean = { ...startContract(8), cash: 20 };
    const recovered = decodeRun(
      legacy({ ...clean, cash: 14 }, [{ kind: 'strip', from: 3, to: 22, left: 1 }]),
    )!;
    expect(recovered).toEqual(clean);
    expect(decodeRun(encodeRun(recovered))).toEqual(clean);
    const launch = { type: 'launch', at: 500 } as const;
    expect(step(recovered, launch)).toEqual(step(clean, launch));
  });

  it('skips retired purchases while retaining an upgrade between two plans in Undo', () => {
    const upgraded = step(shop, { type: 'upgradePart', pegId: shop.placements[0]!.pegId }).state;
    const workshop = upgraded.workshop!;
    const before = workshop.undo[0]!;
    const undo = [
      { ...before, drawings: [] },
      { ...before, cash: shop.cash - 3, drawings: [incline] },
      { ...before, placements: upgraded.placements, cash: upgraded.cash - 3, drawings: [incline] },
    ];
    const saved = { ...upgraded, cash: upgraded.cash - 9, workshop: { ...workshop, undo } };
    const recovered = decodeRun(legacy(saved, [incline, strip]))!;
    expect(recovered).toEqual(upgraded);
    expect(step(recovered, { type: 'undo' })).toEqual(step(upgraded, { type: 'undo' }));
  });

  it('checks old anchors and lifetimes before granting any credit', () => {
    for (const drawings of [
      [{ ...strip, left: 0 }],
      [incline, incline],
      [{ ...strip, to: 999 }],
      [{ ...strip, kind: 'unknown' }],
    ]) {
      expect(decodeRun(legacy(shop, drawings))).toBeNull();
    }
  });

  it('rejects an obsolete purchase without spending cash or adding an undo step', () => {
    const result = step(shop, { type: 'construct', ...incline } as unknown as Command);
    expect(result.state).toBe(shop);
    expect(result.rejected).toBeTruthy();
  });
});
