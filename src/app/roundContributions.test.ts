import { expect, it } from 'vitest';
import {
  buildPegs,
  simulateDrop,
  startContract,
  STARTER_CABINET as cabinet,
  type PartId,
} from '../core/index.ts';
import { roundContributions, resumeContributions } from './roundContributions.ts';

it('accounts for every point across drops, including the zero floor, after a save and resume', () => {
  let run = startContract(0);
  const parts = new Map<number, PartId>(buildPegs(cabinet).map((p) => [p.id, 'mint']));
  let stats = resumeContributions(null, run);
  let cash = 0;
  for (const negative of [true, false, false, true]) {
    const drop = simulateDrop({
      cabinet,
      placements: parts,
      discs: 2,
      x: 300,
      seed: run.dropIndex,
    });
    cash += drop.cashEarned;
    stats = roundContributions(
      resumeContributions(JSON.parse(JSON.stringify(stats)), run),
      run,
      drop,
      parts,
      negative,
    );
    expect(stats.score).toBe(
      Math.max(0, run.roundScore + (negative ? -1 : 1) * drop.settlement.payout),
    );
    expect(stats.rows.reduce((n, r) => n + r.points, 0)).toBe(stats.score);
    expect(stats.rows.reduce((n, r) => n + r.cash, 0)).toBe(cash);
    run = { ...run, dropIndex: run.dropIndex + 1, roundScore: stats.score };
  }
  expect(stats.rows.some((r) => r.id === 'part:mint' && r.cash > 0)).toBe(true);
  expect(stats.rows.some((r) => r.id === 'floor' && r.points > 0)).toBe(true);
  expect(resumeContributions(stats, { ...run, stage: 2, roundScore: 0 }).rows).toEqual([]);
  expect(resumeContributions({}, run).rows[0]?.points).toBe(run.roundScore);
});
