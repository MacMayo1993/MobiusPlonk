import { expect, it } from 'vitest';
import { STARTER_CABINET as cabinet, simulateDrop } from '../core/index.ts';
import { traceJourneys, type PathPoint } from '../app/plonkHistory.ts';
import { journeyTimeline, plonkTrail } from './plonkTrail.ts';
import { clearPathArt } from './plonkHistory.ts';

it('lifts the pen at rail crossings and same-face warps and draws siblings independently', () => {
  const art = clearPathArt(cabinet, 2, 786, [
    [
      [275, 88, 0, 0],
      [550, 240, 0, 0],
      [49, 240, 1, 1],
      [110, 210, 1, 0],
      [450, 180, 1, 1],
      [430, 68, 1, 0],
    ],
    [
      [275, 702, 1, 0],
      [315, 612, 1, 0],
    ],
  ]);
  expect(art).not.toContain('<circle');
  expect(art.match(/<path /g)).toHaveLength(3);
  expect(art).toContain('viewBox="46 2 508 786"');
  expect(art).toContain('d="M275 88L550 240"');
  expect(art).toContain('d="M49 240L110 210M450 180L430 68"');
  expect(art).toContain('d="M275 702L315 612"');
  expect(art).not.toContain('L49 240');
  expect(art).not.toContain('L450 180');
});

it('distinguishes all four faces on glass', () => {
  const colours = [0, 1, 2, 3].map((ink) => {
    const art = clearPathArt(cabinet, 2, 786, [
      [
        [260, 88, ink, 0],
        [270, 92, ink, 0],
      ],
    ]);
    return art.match(/<path [^>]*stroke="([^"]+)"/)?.[1];
  });
  expect(colours).not.toContain(undefined);
  expect(new Set(colours).size).toBe(4);
});

it('smooths out a short reversal without changing the recorded hits or either endpoint', () => {
  const path: PathPoint[] = [
    [120, 88, 0, 0],
    [120, 130, 0, 0],
    [120, 124, 0, 0],
    [120, 130, 0, 0],
    [120, 168, 0, 0],
  ];
  const saved = structuredClone(path);
  const { strokes, offsets, length } = plonkTrail(path);
  expect(strokes[0]!.d).toMatch(/^M120 88Q.*120 168$/);
  expect(length).toBeCloseTo(80);
  expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
  expect(path).toEqual(saved);
});

it('joins an in-place flip but separates teleports and preserves stationary strokes', () => {
  const { strokes, offsets } = plonkTrail([
    [100, 88, 0, 0],
    [100, 100, 1, 0],
    [108, 105, 1, 0],
    [395, 420, 1, 1],
    [120, 650, 3, 1],
    [120, 650, 3, 0],
  ]);
  expect(strokes.map((s) => s.d)).toEqual([
    'M100 88L100 100',
    'M100 100L108 105',
    'M395 420',
    'M120 650L120 650',
  ]);
  expect(offsets.at(-1)).toBeLessThan(60);
  expect(offsets.every(Number.isFinite)).toBe(true);
});

it('moves between events, follows both flips in order, and rewinds from the final score', () => {
  const drop = simulateDrop({ cabinet, seed: 1, x: 405, placements: new Map() });
  const j = traceJourneys(drop, 1).get(0)!;
  const replay = journeyTimeline(j);
  const start = replay.at(0);
  expect(start).toEqual({ stroke: 0, stop: 0, fraction: 0 });
  const mid = replay.at(replay.stopTimes[1]! / 2);
  expect(mid.stop).toBe(0);
  expect(mid.fraction).toBeGreaterThan(0);
  expect(mid.fraction).toBeLessThan(replay.at(replay.stopTimes[1]!).fraction);
  for (const [i, stop] of j.stops.entries()) {
    if (!stop.label.endsWith('rail')) continue;
    const ms = replay.stopTimes[i]!;
    expect(replay.at(ms - 1).fraction).toBe(1);
    const frame = replay.at(ms);
    expect(frame.fraction).toBe(0);
    expect(replay.strokes[frame.stroke]!.ink).toBe(j.route[stop.point]![2]);
  }
  expect(replay.at(replay.duration)).toEqual({ stroke: 2, stop: j.stops.length - 1, fraction: 1 });
  expect(replay.at(0)).toEqual(start);
});
