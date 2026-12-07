import { describe, expect, it } from 'vitest';
import baseline from '../../tools/scoring/baseline.json';
import { scoringFingerprints } from '../../tools/scoring/fingerprint.ts';
import { auditRun, replayCases, replayCommands } from '../../tools/scoring/fixtures.ts';
import {
  applyOps,
  buildPegs,
  meterFor,
  mulMilli,
  RULES_VERSION,
  settle,
  STARTER_CABINET,
  step,
  traceDrop,
  simulateDrop,
  TALLY_CAP,
  type ScoreOp,
} from './index.ts';

describe('scoring audit', () => {
  it('preserves the pinned saves, ordered events, tracks, payouts, cash and next states', () => {
    expect(RULES_VERSION).toBe(baseline.rules);
    expect(scoringFingerprints()).toEqual(baseline.fixtures);
  });

  it('reconciles operations, settlement and wallet for every fixed-seed replay', () => {
    for (const { seed, loadout } of replayCases) {
      for (const { drop, applied, state } of replayCommands(auditRun(seed, loadout))) {
        const trace = traceDrop(drop, applied, state.cash);
        expect(trace.events.filter(({ event }) => event.kind === 'settle')).toHaveLength(1);
        expect(trace.tally).toEqual(drop.finalTally);
        expect(trace.cash).toBe(drop.cashEarned);
        expect(settle(trace.tally, trace.settlement.taxMilli)).toEqual(drop.settlement);
        for (const frame of trace.events) {
          if (!('ops' in frame.event)) continue;
          expect(frame.operations.map(({ op }) => op)).toEqual(frame.event.ops);
          const { chips, multMilli } = applyOps(frame.before, frame.event.ops);
          expect(frame.after).toMatchObject({ chips, multMilli });
          expect(frame.cashAfter - frame.cashBefore).toBe(frame.event.cash);
          expect(frame.cashSources.reduce((sum, { amount }) => sum + amount, 0)).toBe(
            frame.event.cash,
          );
          expect(Number.isSafeInteger(chips) && Number.isSafeInteger(multMilli)).toBe(true);
        }
        expect(applied.delta).toBe(applied.after - applied.before);
        expect(applied.cashBefore + trace.cash).toBe(applied.cashAfterDrop);
        expect(trace.wallet!.final).toBe(applied.cashAfterDrop + (state.workshop?.pay ?? 0));
        expect(Number.isSafeInteger(drop.settlement.payout)).toBe(true);
      }
    }
  });

  it('records only the loss that can be deducted from the current stage', () => {
    const run = { ...auditRun(2, 'midgame'), roundScore: 80 };
    const red = meterFor(run).zones.find((zone) => zone.kind === 'red')!;
    const result = step(run, { type: 'launch', at: Math.floor((red.from + red.to) / 2) });
    expect(result.applied!.requested).toBeLessThan(-80);
    expect(result.applied).toMatchObject({ before: 80, after: 0, delta: -80 });
    expect(result.state.roundScore).toBe(0);
    expect(result.state.cash - run.cash).toBe(result.drop!.cashEarned);
  });

  it('distinguishes repeated credit from direct Abstract hits and catcher rewards', () => {
    const cabinet = STARTER_CABINET;
    const pegs = buildPegs(cabinet);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 16; seed++) {
      const drop = simulateDrop({
        cabinet,
        x: 100,
        seed,
        discs: 3,
        placements: new Map(pegs.map((peg) => [peg.id, peg.id % 3 === 0 ? 'echoChamber' : 'mint'])),
        stamps: new Map(pegs.map((peg) => [peg.id, peg.id % 2 ? 'abstract' : 'fractal'])),
        relics: ['savantDali', 'savantEuclid', 'savantGalton'],
        galtonRound: { centerChips: 40, pointsToClear: 1 },
      });
      for (const { operations } of traceDrop(drop).events) {
        for (const { cause } of operations) seen.add(cause);
      }
    }
    for (const cause of [
      'direct-contact',
      'peg-motif',
      'echo-repeat',
      'fractal-repeat',
      'catcher',
      'catcher-repeat',
      'euclid-replay',
      'galton-closing',
    ])
      expect(seen).toContain(cause);
  });

  it('matches exact signed integer rounding and caps through large fixed-point sequences', () => {
    function exact(value: number, milli: number): number {
      const n = BigInt(value) * BigInt(milli) + 500n;
      return Number((n < 0n ? n - 999n : n) / 1000n);
    }
    for (const value of [-999_999_999, -3, 3, 999_999_999]) {
      for (const milli of [500, 1001, 9_000_000, 999_999_999]) {
        expect(mulMilli(value, milli)).toBe(exact(value, milli));
      }
    }
    const factors = [9_999_999, 1, 4000, 333, 2_147_483_647, 1001];
    const ops: ScoreOp[] = factors.map((factorMilli) => ({ kind: 'mulMult', factorMilli }));
    const chips = TALLY_CAP.chips;
    const initial = { chips, multMilli: TALLY_CAP.multMilli - 1 };
    const multMilli = factors.reduce(
      (n, factor) => Math.min(TALLY_CAP.multMilli, exact(n, factor)),
      initial.multMilli,
    );
    expect(applyOps(initial, ops)).toEqual({ chips, multMilli });
    const raw = exact(exact(chips, multMilli), 2000);
    expect(settle({ chips, multMilli, mirrorFactor: 2000 }, 501)).toEqual({
      raw,
      taxMilli: 501,
      payout: exact(raw, 501),
    });
  });
});
