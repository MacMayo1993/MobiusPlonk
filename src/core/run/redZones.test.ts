import { describe, expect, it, vi } from 'vitest';
import { meterFor, zoneAt } from './aim.ts';
import { startContract, type RunState } from './state.ts';
import { step } from './step.ts';

// Red zones are switched off for now (design log, 2026-12-05). These tests switch them back on
// so the negadisc rules keep working for when they return.
vi.mock('../content/aim.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../content/aim.ts')>();
  return {
    AIM: { ...actual.AIM, redZones: [1, 1, 2, 2, 2, 2, 2, 2, 3, 3], endlessRedZones: 3 },
  };
});

/** A stop on the next drop's meter in a red zone, and one outside every zone. */
function stops(state: RunState): { red: number; plain: number } {
  const meter = meterFor(state);
  let plain = 0;
  while (zoneAt(meter, plain) !== null) plain++;
  return { red: meter.zones.find((z) => z.kind === 'red')!.from, plain };
}

describe('red zones, when switched on', () => {
  it('take a negadisc off the round score, never below zero', () => {
    const s: RunState = { ...startContract(6), round: 5, roundScore: 5000 };
    const at = stops(s).red;
    const nega = step(s, { type: 'launch', at });
    expect(nega.aim).toEqual({ at, zone: 'red' });
    const payout = nega.drop!.settlement.payout;
    expect(payout).toBeGreaterThan(0);
    expect(nega.state.roundScore).toBe(5000 - payout);
    expect(nega.state.cash).toBe(s.cash + nega.drop!.cashEarned);
    expect(nega.state.stats.bestDrop).toBe(0);
    expect(nega.state.dropsLeft).toBe(s.dropsLeft - 1);
    const broke = step({ ...s, roundScore: 3 }, { type: 'launch', at });
    expect(broke.state.roundScore).toBe(0);
    expect(broke.state.stats.totalScore).toBe(0);
  });

  it('send the negadisc diving through the twist, and only the negadisc', () => {
    const s: RunState = { ...startContract(6), round: 5, roundScore: 5000 };
    const dives = (at: number): boolean | undefined => {
      const launch = step(s, { type: 'launch', at }).drop!.ledger[0]!;
      return launch.kind === 'launch' ? launch.dive : undefined;
    };
    const { red, plain } = stops(s);
    expect(dives(red)).toBe(true);
    expect(dives(plain)).toBeUndefined();
  });

  it('are one fewer with a Grounding Strap', () => {
    const s = startContract(12);
    const reds = (state: RunState): number =>
      meterFor(state).zones.filter((z) => z.kind === 'red').length;
    const overtime = { ...s, round: 4 };
    expect(reds(overtime)).toBe(2);
    expect(reds({ ...overtime, relics: ['groundingStrap'] })).toBe(1);
    expect(reds({ ...s, relics: ['groundingStrap'] })).toBe(0);
  });
});
