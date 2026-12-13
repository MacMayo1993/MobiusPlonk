import { it, expect } from 'vitest';
import { STARTER_CABINET as cabinet, simulateDrop, startContract } from '../core/index.ts';
import { traceJourneys, strongestPrint, savedPrint } from './plonkHistory.ts';

it('follows the actual red and blue route without drawing a line across the seam', () => {
  const drop = simulateDrop({ cabinet, seed: 1, x: 405, placements: new Map() });
  const journey = traceJourneys(drop, 1).get(0)!;
  const flips = journey.stops.filter((s) => s.label.endsWith('rail'));
  expect(flips.map((s) => journey.route[s.point]![2])).toEqual([1, 0]);
  expect(flips.map((s) => s.multMilli)).toEqual([1250, 1950]);
  expect(journey.route.filter((p) => p[3])).toHaveLength(2);
  expect(journey.stops.at(-1)).toMatchObject({ chips: 230, multMilli: 7800 });
  expect(journey.score.points).toBe(1794);
});

it('keeps each sibling and the strongest scoring route separate from the drop total', () => {
  const drop = simulateDrop({
    cabinet,
    seed: 1,
    x: 300,
    discs: 3,
    crit: true,
    placements: new Map(),
  });
  const book = traceJourneys(drop, 1);
  expect(book.size).toBeGreaterThan(1);
  for (const entry of drop.discScores) {
    const j = book.get(entry.discId)!;
    expect(j.stops.at(-1)).toMatchObject({ chips: entry.chips, multMilli: entry.multMilli });
    expect(j.stops.every((s) => !!j.route[s.point])).toBe(true);
  }
  const run = startContract(1);
  const printed = strongestPrint(run, book, null, false)!;
  expect(printed.points).toEqual(Math.max(...drop.discScores.map((d) => d.points)));
  expect(strongestPrint(run, book, printed, false)).toBe(printed);
  expect(strongestPrint(run, book, null, true)).toBeNull();
  const next = { ...run, stats: { ...run.stats, drops: 1 } };
  expect(savedPrint(JSON.parse(JSON.stringify(printed)), next)).toEqual(printed);
  expect(savedPrint(printed, run)).toBeNull();
  expect(savedPrint(printed, { ...next, seed: 19 })).toBeNull();
  expect(savedPrint({ ...printed, route: [['<', 1, 1, 0]] }, next)).toBeNull();
});
