import { expect, it } from 'vitest';
import { STARTER_CABINET as cabinet, simulateDrop } from '../core/index.ts';
import { clearRoutes, landingFocus, traceJourneys, type PathPoint } from '../app/plonkHistory.ts';
import { journeyTimeline, plonkTrail } from './plonkTrail.ts';
import { clearPathArt, hitChange } from './plonkHistory.ts';

it('replays the actual score step by step, keeping cash separate and accounting for rounding', () => {
  const drop = simulateDrop({
    cabinet,
    seed: 1,
    x: 405,
    placements: new Map([
      [11, 'mint'],
      [10, 'furnace'],
    ]),
    hazards: new Map([
      [4, 'rustPeg'],
      [18, 'leechPeg'],
      [17, 'rustPeg'],
    ]),
  });
  const { stops, score } = traceJourneys(drop, 1).get(0)!;
  const change = (i: number) => hitChange(stops[i]!, stops[i - 1]!);
  expect(stops.slice(0, 4).map((s) => s.points)).toEqual([8, 43, 69, 37]);
  expect(stops[1]).toMatchObject({ peg: 11, part: 'mint', cash: 2 });
  expect(change(1)).toBe('+35 base · +$2');
  expect(change(2)).toBe('+0.6 mult');
  expect(stops[3]).toMatchObject({ peg: 4, hazard: 'rustPeg', label: 'Rust Peg' });
  expect(change(3)).toBe('−20 base');
  expect(stops[6]?.label).toBe('Plain peg');
  expect(change(7)).toBe('−0.3 mult');
  expect(stops.at(-2)?.points).toBe(score.points);
  expect(stops.at(-1)?.points).toBe(492);
});

it('links the actual Quotient Peg to the converted hit without adding another reward', () => {
  for (const [hazard, label, effect, total] of [
    ['rustPeg', 'Quotient Peg → Rust Peg', '+20 base', 28],
    ['leechPeg', 'Quotient Peg → Leech Peg', '+0.3 mult', 10],
    ['rift', 'Quotient Peg shields Rift', 'Corruption blocked', 8],
  ] as const) {
    const drop = simulateDrop({
      cabinet,
      seed: 1,
      x: 405,
      placements: new Map([[10, 'quotientPeg']]),
      hazards: new Map([[11, hazard]]),
    });
    const { stops } = traceJourneys(drop, 1).get(0)!;
    expect(stops[1]).toMatchObject({
      label,
      peg: 11,
      points: total,
      quotientLinks: [{ source: 10, target: 11, hazard }],
    });
    expect(hitChange(stops[1]!, stops[0]!)).toBe(effect);
  }
});

it('shows a floored penalty and separates a catcher factor from an additive mult', () => {
  const drop = simulateDrop({
    cabinet,
    seed: 1,
    x: 405,
    placements: new Map(),
    hazards: new Map([[11, 'rustPeg']]),
  });
  const { stops } = traceJourneys(drop, 1).get(0)!;
  expect(stops[1]?.points).toBe(0);
  expect(stops[1]?.quotientLinks).toBeUndefined();
  expect(hitChange(stops[1]!, stops[0]!)).toBe('−8 base');
  const plain = simulateDrop({ cabinet, seed: 1, x: 405, placements: new Map() });
  const hits = traceJourneys(plain, 1).get(0)!.stops;
  expect(hitChange(hits.at(-2)!, hits.at(-3)!)).toBe('×4 mult');
});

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

it('traces the top personal score exactly once and frames its own landing slot', () => {
  const drop = simulateDrop({
    cabinet,
    seed: 1,
    x: 300,
    discs: 3,
    crit: true,
    placements: new Map(),
  });
  const journeys = traceJourneys(drop, 2);
  const routes = clearRoutes(drop, journeys, false);
  const focus = landingFocus(drop, journeys, false)!;
  const art = clearPathArt(cabinet, 2, 786, routes, focus);
  const all = clearPathArt(cabinet, 2, 786, routes);
  expect(art.match(/<path /g)).toHaveLength(all.match(/<path /g)!.length);
  expect(art.match(/id="lead-trail"/g)).toHaveLength(1);
  expect(all).not.toContain('lead-trail');
  const hit = focus.catcher!;
  const w = (cabinet.railRight - cabinet.railLeft) / cabinet.bins.length;
  const top = hit.row === 'top' ? cabinet.topBins!.top : cabinet.binTop;
  expect(art).toContain(`<rect x="${cabinet.railLeft + hit.bin * w + 3}" y="${top + 3}"`);
});

it('takes the lead marker through each change of ink in order without bridging portals', () => {
  const route: PathPoint[] = [
    [0, 0, 0, 0],
    [10, 10, 0, 0],
    [90, 40, 1, 1],
    [80, 30, 1, 0],
    [12, 65, 0, 1],
    [14, 80, 0, 0],
  ];
  const result = simulateDrop({ cabinet, seed: 1, x: 405, placements: new Map() });
  const j = traceJourneys(result, 1).get(0)!;
  const art = clearPathArt(cabinet, 2, 786, [route], {
    journey: { ...j, route },
    catcher: undefined,
  });
  expect(art).toContain("offset-path:path('M0 0L10 10M90 40L80 30M12 65L14 80')");
  expect(clearPathArt(cabinet, 2, 786, [route])).not.toContain('lead-runner');
});
