import { it, expect } from 'vitest';
import {
  buildPegs,
  STARTER_CABINET as cabinet,
  simulateDrop,
  startContract,
} from '../core/index.ts';
import {
  landingFocus,
  clearRoutes,
  traceJourneys,
  strongestPrint,
  savedPrint,
} from './plonkHistory.ts';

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
  const focus = landingFocus(drop, book, false)!;
  expect(focus.journey.score.points).toBe(printed.points);
  expect(focus.catcher?.discId).toBe(focus.journey.score.discId);
  expect(clearRoutes(drop, book, false)).toContain(focus.journey.route);
  expect(landingFocus(drop, book, true)).toBeUndefined();
  expect(printed.points).toEqual(Math.max(...drop.discScores.map((d) => d.points)));
  expect(strongestPrint(run, book, printed, false)).toBe(printed);
  expect(strongestPrint(run, book, null, true)).toBeNull();
  const next = { ...run, stats: { ...run.stats, drops: 1 } };
  expect(savedPrint(JSON.parse(JSON.stringify(printed)), next)).toEqual(printed);
  expect(savedPrint(printed, run)).toBeNull();
  expect(savedPrint(printed, { ...next, seed: 19 })).toBeNull();
  expect(savedPrint({ ...printed, route: [['<', 1, 1, 0]] }, next)).toBeNull();
});

it('draws the absorbed partner up to Violet Fusion without giving it a second payout', () => {
  const drop = simulateDrop({
    cabinet,
    seed: 1,
    x: buildPegs(cabinet)[2]!.x + 4,
    discs: 3,
    crit: true,
    launchSpacing: 5,
    relics: ['violetFusion'],
    placements: new Map(),
  });
  const journeys = traceJourneys(drop, 1);
  const routes = clearRoutes(drop, journeys, false);
  expect(routes).toHaveLength(drop.tracks.length);
  expect(routes.length).toBeGreaterThan(journeys.size);
  expect(routes.some((route) => route.some(([, , ink]) => ink === 2))).toBe(true);
  drop.tracks.forEach((track, i) => {
    const scored = journeys.get(track.discId);
    if (scored) expect(routes[i]).toBe(scored.route);
    expect(routes[i]!.at(-1)!.slice(0, 2)).toEqual([
      Math.round(track.xs.at(-1)!),
      Math.round(track.ys.at(-1)!),
    ]);
  });
});

it('pins both sides of a short portal hop even between normal route samples', () => {
  const drop = simulateDrop({ cabinet, seed: 1, x: 405, placements: new Map() });
  const original = drop.tracks[0]!;
  const track = {
    ...original,
    xs: new Float32Array([110, 115, 120, 148, 152]),
    ys: new Float32Array([140, 142, 144, 155, 157]),
    faces: new Uint8Array(5),
  };
  const j = traceJourneys(
    {
      ...drop,
      tracks: [track],
      ledger: [
        { kind: 'warp', pegId: 0, toPegId: 1, tick: track.startTick + 3, discId: track.discId },
      ],
    },
    1,
  ).get(track.discId)!;
  expect(j.route).toEqual([
    [110, 140, 0, 0],
    [120, 144, 0, 0],
    [148, 155, 0, 1],
    [152, 157, 0, 0],
  ]);
  expect(j.stops[1]).toMatchObject({ label: 'Wormhole', point: 2 });
});

it('records a mounted motif and marks the first Minimalist loss only once across journeys', () => {
  const stamps = buildPegs(cabinet).map(({ id }) => ({
    pegId: id,
    stamp: id % 2 ? ('minimalist' as const) : ('euclidean' as const),
  }));
  const drop = simulateDrop({
    cabinet,
    seed: 0,
    x: 300,
    discs: 3,
    placements: new Map(),
    stamps: new Map(stamps.map((s) => [s.pegId, s.stamp])),
  });
  const steps = [...traceJourneys(drop, 1, false, stamps).values()].flatMap((j) => j.stops);
  expect(steps.some((s) => s.stamp === 'euclidean' && s.label.includes('Euclidean'))).toBe(true);
  const broken = steps.filter((s) => s.stamp === 'minimalist');
  expect(broken.length).toBeGreaterThan(0);
  expect(new Set(broken.map((s) => s.peg)).size).toBe(broken.length);
  for (const s of broken) expect(s.label).toContain('Minimalist lost');
});

it('attaches the recorded gate turn to the contact while preserving the separate flip row', () => {
  const drop = simulateDrop({
    cabinet,
    seed: 5,
    x: 289,
    placements: new Map([[3, 'inverterGate']]),
  });
  const marker = drop.ledger.find((e) => e.kind === 'gateFlip')!;
  expect(marker).toBeDefined();
  const stops = traceJourneys(drop, 1).get(marker.discId)!.stops;
  const turned = stops.filter((s) => s.flip);
  expect(turned[0]?.flip).toBe(marker);
  expect(turned[0]?.effect?.kind).toBe('contact');
  expect(stops.find((s) => s.label === 'Gate flip')?.points).toBe(turned[0]?.points);
});
