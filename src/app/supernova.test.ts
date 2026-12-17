import { expect, it } from 'vitest';
import {
  EMPTY_BOARD,
  STARTER_CABINET as cabinet,
  simulateDrop,
  startContract,
  settle,
  type PartId,
} from '../core/index.ts';
import { cardActivity } from './cardActivity.ts';
import { buildPartDemo } from './cardDemos.ts';
import { pegGuide } from './pegGuide.ts';
import { traceJourneys } from './plonkHistory.ts';
import { resumeContributions, roundContributions } from './roundContributions.ts';

it('shows an instant Supernova even when the saved charge starts and ends at zero', () => {
  const placements = new Map<number, PartId>([
    [3, 'glassPeg'],
    [11, 'glassPeg'],
    [10, 'furnace'],
    [35, 'supernovaPeg'],
  ]);
  const run = {
    ...startContract(1),
    round: 16,
    roundsCleared: 15,
    placements: [...placements].map(([pegId, part]) => ({ pegId, part })),
    boardMemory: { ...EMPTY_BOARD, pegs: { 35: 0 } },
  };
  const drop = simulateDrop({
    cabinet,
    seed: 1,
    x: 302,
    placements,
    memory: run.boardMemory,
    roundsCleared: 15,
  });
  const hits = drop.ledger.filter((e) => e.kind === 'contact' && e.pegId === 35);
  expect(hits.length).toBeGreaterThan(1);
  expect(hits[0]).toMatchObject({ novaBursts: [{ pegId: 35, bonusMilli: 500 }] });
  expect(hits.slice(1).some((e) => 'novaBursts' in e)).toBe(false);
  expect(drop.memory.pegs[35]).toBe(0);
  const payment = drop.ledger.find((e) => e.kind === 'transfer');
  const points = payment!.novaBursts![0]!.points;
  expect(points).toBeGreaterThan(0);
  expect(pegGuide('supernovaPeg', run, drop, 35)).toContain('Fired last drop · +50%');
  expect(pegGuide('supernovaPeg', run, drop, 34)).toContain('0/400');
  expect(cardActivity(run, cabinet, 510, drop, []).join(' ')).toContain(
    'fired · P1 +50% at landing · +' + points.toLocaleString('en-US') + ' pts',
  );
  const labels = traceJourneys(drop, 1)
    .get(0)!
    .stops.map((s) => s.label);
  expect(labels).toContain('Supernova fired · +50% at landing');
  expect(labels).toContain('Supernova · Landing +50%');
});

it('shows stored charge without announcing a payout, and starts the guide at its true charge', () => {
  const run = { ...startContract(1), placements: [{ pegId: 3, part: 'supernovaPeg' as const }] };
  const drop = simulateDrop({
    cabinet,
    seed: 1,
    x: 302,
    placements: new Map([[3, 'supernovaPeg']]),
  });
  const charge = drop.memory.pegs[3]!;
  expect(charge).toBeGreaterThan(0);
  expect(charge).toBeLessThan(400);
  expect(drop.ledger.some((e) => 'novaBursts' in e)).toBe(false);
  expect(cardActivity(run, cabinet, 510, drop, []).join(' ')).toContain(
    'charged to ' + charge + '/400',
  );
  const scene = buildPartDemo('supernovaPeg');
  expect(scene.pegMemory?.[scene.inspectPeg!]).toBe(399);
});

it('splits a single additive landing gain between the actual sockets by rank', () => {
  const placements = new Map<number, PartId>([
    [3, 'supernovaPeg'],
    [10, 'supernovaPeg'],
  ]);
  const drop = simulateDrop({
    cabinet,
    seed: 1,
    x: 302,
    placements,
    ranks: [{ pegId: 10, rank: 3 }],
    memory: { ...EMPTY_BOARD, pegs: { 3: 399, 10: 399 } },
  });
  const payments = drop.ledger.filter((e) => e.kind === 'transfer');
  expect(payments).toHaveLength(1);
  expect(payments[0]).toMatchObject({
    landingBonus: 1250,
    novaBursts: [
      { pegId: 3, bonusMilli: 500 },
      { pegId: 10, bonusMilli: 750 },
    ],
  });
  const run = startContract(1);
  const initial = resumeContributions(null, run);
  const stats = roundContributions(initial, run, drop, placements, false);
  const before = drop.ledger.slice(0, drop.ledger.indexOf(payments[0]!));
  const previous = before.findLast((e) => 'after' in e)!;
  const raw = settle(previous.after).raw;
  const gain = settle(payments[0]!.after).raw - raw;
  expect(gain).toBeGreaterThan(0);
  const pre = roundContributions(
    initial,
    run,
    { ...drop, ledger: before, settlement: settle(previous.after) },
    placements,
    false,
  );
  const first = Math.round(gain * 0.4);
  for (const [id, share] of [
    [3, first],
    [10, gain - first],
  ] as const) {
    expect(payments[0]!.novaBursts).toContainEqual(
      expect.objectContaining({ pegId: id, points: share }),
    );
    expect(stats.pegPoints![id]! - pre.pegPoints![id]!).toBe(share);
    expect(stats.activity!.sockets[id]!.points - pre.activity!.sockets[id]!.points).toBe(share);
  }
  expect(stats.rows.reduce((n, r) => n + r.points, 0)).toBe(drop.settlement.payout);
  expect(
    traceJourneys(drop, 1)
      .get(0)!
      .stops.some((s) => s.label === '2 Supernovas · Landing +125%'),
  ).toBe(true);
});
