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

it('keeps individual socket scores across stages and reloads, then clears them for the next round', () => {
  const run = startContract(7);
  const parts = new Map<number, PartId>(buildPegs(cabinet).map((p) => [p.id, 'furnace']));
  const drop = simulateDrop({ cabinet, placements: parts, discs: 2, x: 300, seed: 3 });
  const first = roundContributions(resumeContributions(null, run), run, drop, parts, false);
  const sockets = Object.entries(first.pegPoints!);
  expect(sockets.length).toBeGreaterThan(1);
  expect(sockets.reduce((n, [, pts]) => n + pts, 0)).toBe(
    first.rows.find((row) => row.id === 'part:furnace')!.points,
  );
  const second = { ...run, stage: 2 as const, dropIndex: 1 };
  const carry = resumeContributions(JSON.parse(JSON.stringify(first)), second);
  expect(carry.rows).toEqual([]);
  expect(carry.pegPoints).toEqual(first.pegPoints);
  const loss = roundContributions(carry, second, drop, parts, true);
  expect(Object.values(loss.pegPoints!).every((points) => points === 0)).toBe(true);
  expect(resumeContributions(first, { ...run, round: 2 }).pegPoints).toBeUndefined();
  expect(resumeContributions(first, { ...second, seed: 8 }).pegPoints).toBeUndefined();
});
it('counts real contacts in the heatmap independently of point grants and persists them across stages', () => {
  const run = startContract(12);
  const parts = new Map<number, PartId>();
  const drop = simulateDrop({ cabinet, seed: 12, x: 300, placements: parts, discs: 2 });
  const hits = drop.ledger.filter((e) => e.kind === 'contact' && !e.passed);
  const first = roundContributions(resumeContributions(null, run), run, drop, parts, false);
  expect(Object.values(first.pegHits!).reduce((n, h) => n + h, 0)).toBe(hits.length);
  const next = { ...run, stage: 2 as const, dropIndex: 1 };
  const restored = resumeContributions(JSON.parse(JSON.stringify(first)), next);
  expect(restored.pegHits).toEqual(first.pegHits);
  const second = roundContributions(restored, next, drop, parts, true);
  expect(Object.values(second.pegHits!).reduce((n, h) => n + h, 0)).toBe(hits.length * 2);
  expect(resumeContributions({ ...first, pegHits: { 1: -1 } }, next).pegHits).toBeUndefined();
  expect(resumeContributions(first, { ...next, round: 2 }).pegHits).toBeUndefined();
});
