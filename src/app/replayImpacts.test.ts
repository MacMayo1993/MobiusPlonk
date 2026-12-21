import { describe, expect, it } from 'vitest';
import { PHYSICS, STARTER_CABINET as cabinet, simulateDrop } from '../core/index.ts';
import { traceJourneys, type Stop } from './plonkHistory.ts';
import { prepareTracks, sampleTracks } from '../render/dropTracks.ts';
import { replayLightClock, replayOrigin } from '../render/replayMotion.ts';
import { highlightPace, replayImpacts, specialsPace } from '../ui/replayImpacts.ts';

const gate: Stop = {
  tick: 124,
  point: 20,
  label: 'Inverter Gate · Scaled',
  event: 42,
  part: 'inverterGate',
  peg: 42,
  chips: 1205,
  multMilli: 6450,
  points: 7772,
};
const stops: Stop[] = [
  { tick: 0, point: 0, label: 'Launch', chips: 1151, multMilli: 6200, points: 7136 },
  gate,
  { tick: 124, point: 20, label: 'Gate flip', peg: 42, chips: 1205, multMilli: 6450, points: 7772 },
  { tick: 158, point: 27, label: 'Rust', peg: 11, chips: 1185, multMilli: 6450, points: 7643 },
  {
    tick: 175,
    point: 31,
    label: 'Slot',
    bin: { row: 'bottom', index: 1 },
    chips: 1185,
    multMilli: 12900,
    points: 15286,
    factorMilli: 2000,
  },
  { tick: 175, point: 31, label: 'Final score', chips: 1185, multMilli: 12900, points: 15286 },
];

describe('recorded replay impacts', () => {
  it('keeps the Inverter Gate reward lit across a same-tick flip and counts a slot only once', () => {
    const { rewards, strikes, best } = replayImpacts(stops);
    expect(rewards[0]).toBeUndefined();
    expect(rewards[2]).toBe(rewards[1]);
    expect(rewards[2]).toEqual(
      expect.objectContaining({ points: 636, chips: 54, mult: 250, stop: gate, tone: 'mult' }),
    );
    expect(strikes[2]).toBeUndefined();
    expect(best).toBe(rewards[1]);
    expect(rewards[3]).toMatchObject({ points: -129, tone: 'loss' });
    expect(rewards[4]).toMatchObject({ points: 7643, tone: 'factor' });
    expect(rewards[5]).toBe(rewards[4]);
    expect(strikes[5]).toBeUndefined();
  });

  it('rebuilds only recent strikes on a seek, including separate rows on the same tick', () => {
    const joined = stops.map((s, i) => (i === 3 ? { ...s, tick: 124 } : s));
    const glowing = new Map<number, number>();
    const hits: number[] = [];
    const clock = replayLightClock(replayImpacts(joined).strikes, {
      clear: () => glowing.clear(),
      strike(hit) {
        hits.push(hit.index);
        glowing.set(hit.index, 0);
      },
      advance(dt) {
        for (const [i, s] of glowing) glowing.set(i, s + dt);
      },
    });
    expect(clock(0, 0)).toBeUndefined();
    expect(clock(124, 3)?.index).toBe(3);
    expect(hits).toEqual([1, 3]);
    expect(clock(124, 2)?.index).toBe(1);
    expect([...glowing]).toEqual([[1, 0]]);
    clock(124, 2);
    clock(124, 2);
    expect(hits).toEqual([1, 3, 1]);
    clock(130, 3);
    expect(glowing.get(3)).toBeCloseTo(6 / PHYSICS.tickHz);
    expect(clock(400, 5)).toBeUndefined();
    expect(glowing.size).toBe(0);
    expect(clock(175, 5)?.stop.bin?.index).toBe(1);
    expect(clock(0, 0)).toBeUndefined();
    expect(glowing.size).toBe(0);
  });

  it('gives the best hit time to read without skipping the next one or drifting across frames', () => {
    const impacts = replayImpacts(stops);
    const pace = highlightPace(impacts, [0, 200, 200, 325, 500, 500]);
    expect(pace(100, 100)).toBe(200);
    expect(pace(190, 100)).toBeGreaterThan(200);
    expect(pace(200, 410)).toBeLessThan(325);
    expect(pace(200, 535)).toBe(325);
    expect(pace(325, 25)).toBe(350);
    let ms = 0;
    for (let i = 0; i < 45; i++) ms = pace(ms, 20);
    expect(ms).toBeCloseTo(pace(0, 900));
    expect(ms).toBeCloseTo(490);
    const simultaneous = highlightPace(impacts, [0, 200, 200, 200, 500, 500]);
    expect(simultaneous(150, 100)).toBe(250);
  });

  it('separates stamped, harmful and special pegs from plain hits and zero-point flips', () => {
    const contacts = [
      stops[0]!,
      gate,
      stops[2]!,
      { ...stops[3]!, hazard: 'rustPeg' as const },
      { ...stops[3]!, tick: 170, event: 44, stamp: 'euclidean' as const },
      { ...stops[3]!, tick: 180, event: 45 },
      { ...stops[5]!, tick: 190 },
    ];
    expect(replayImpacts(contacts).specials).toEqual([1, 3, 4]);
    const pace = highlightPace(replayImpacts(contacts), [0, 100, 100, 200, 300, 400, 500]);
    expect(pace(200, 100)).toBeLessThan(300);
    expect(pace(400, 100)).toBe(500);
  });

  it('keeps one Furnace caption through its pulses and preserves individual payouts', () => {
    const furnace = { ...gate, part: 'furnace' as const, label: 'Furnace Peg' };
    const first = {
      tick: 124,
      point: 20,
      label: 'Pulse',
      pulseSource: 42,
      peg: 40,
      chips: 1215,
      multMilli: 6450,
      points: 7837,
    };
    const second = { ...first, peg: 41, chips: 1225, points: 7901 };
    const impacts = replayImpacts([stops[0]!, furnace, first, second, stops[4]!, stops[5]!]);
    expect(impacts.strikes[2]?.points).toBe(65);
    expect(impacts.strikes[3]?.points).toBe(64);
    expect(impacts.rewards[3]).toMatchObject({
      index: 1,
      pulses: 2,
      points: 765,
      chips: 74,
      mult: 250,
    });
    expect(highlightPace(impacts, [0, 100, 100, 100, 200, 200])(100, 200)).toBeLessThan(200);
    expect(furnace.points).toBe(7772);
  });

  it('follows the actual Galton parent into a fork, including nested forks and offset display ids', () => {
    const drop = simulateDrop({
      cabinet,
      seed: 4,
      x: 289,
      placements: new Map([[3, 'splitterPrism']]),
      relics: ['savantGalton'],
    });
    const journeys = traceJourneys(drop, 1);
    const tracks = prepareTracks(cabinet, drop, undefined, 83);
    expect(journeys.get(0)?.origin).toBeUndefined();
    expect(journeys.get(1)?.origin).toMatchObject({ parent: 0, item: 'splitterPrism', peg: 3 });
    expect(journeys.get(2)?.origin).toMatchObject({ parent: 0, item: 'savantGalton', peg: 3 });
    expect(journeys.get(3)?.origin).toMatchObject({ parent: 1, item: 'savantGalton', peg: 3 });
    for (const child of tracks.slice(1)) {
      const journey = journeys.get(child.track.discId)!;
      const parent = tracks.find((t) => t.track.discId === journey.origin!.parent)!;
      const cue = replayOrigin(parent, child)!;
      const start = child.track.startTick;
      expect(cue.at(cue.reveal)).toEqual({ before: false, sample: start, pan: 0 });
      expect(cue.at(start).pan).toBe(1);
      const earlier = cue.at(cue.reveal - 20);
      expect(earlier.before).toBe(true);
      const states: Parameters<typeof sampleTracks>[2] = [];
      sampleTracks(tracks, earlier.sample, states);
      expect(states.some((s) => s.id === parent.id)).toBe(true);
      expect(states.some((s) => s.id === child.id)).toBe(false);
      expect(journey.stops[0]?.tick).toBe(start);
    }
  });

  it.each(['savantEscher', 'binEcho'] as const)(
    'uses the catcher, not a placeholder peg, for %s',
    (relic) => {
      const drop = simulateDrop({
        cabinet,
        seed: 4,
        x: 289,
        placements: new Map([[3, 'splitterPrism']]),
        relics: [relic],
      });
      const child = traceJourneys(drop, 1).get(2)!;
      expect(child.origin).toMatchObject({ parent: 1, item: relic, bin: { row: 'top', index: 3 } });
      expect(child.origin?.peg).toBeUndefined();
    },
  );

  it('uses the recorded chip only and lights both ends of a real Quotient save', () => {
    const drop = simulateDrop({
      cabinet,
      seed: 4,
      x: 289,
      crit: true,
      placements: new Map([
        [3, 'splitterPrism'],
        [4, 'inverterGate'],
        [7, 'mint'],
        [10, 'quotientPeg'],
        [12, 'furnace'],
        [18, 'mint'],
        [20, 'furnace'],
        [25, 'mint'],
        [31, 'furnace'],
        [33, 'mint'],
        [49, 'mint'],
        [51, 'furnace'],
        [60, 'mint'],
      ]),
      hazards: new Map([
        [11, 'rustPeg'],
        [23, 'leechPeg'],
      ]),
    });
    const journey = traceJourneys(drop, 1).get(2)!;
    const before = structuredClone(journey);
    const { rewards, strikes, best } = replayImpacts(journey.stops);
    expect(strikes.find((x) => x?.tone === 'save')).toMatchObject({
      sources: [10],
      stop: { peg: 11 },
    });
    expect(strikes.find((x) => x?.tone === 'loss')).toMatchObject({
      stop: { peg: 23 },
      points: -68,
    });
    expect(best).toMatchObject({ points: 195, stop: { part: 'furnace' } });
    const last = rewards.at(-1)!;
    expect(last.stop.bin).toEqual({ row: 'bottom', index: 4 });
    expect(last.stop.points).toBe(journey.score.points);
    expect(journey).toEqual(before);
  });
});

describe('Specials playback', () => {
  // An Inverter Gate and its flip share a tick. The following ordinary
  // contact and the catcher stay in the same order on the original timeline.
  const times = [0, 680, 680, 1000, 1600, 2300];
  const impacts = replayImpacts(stops);

  it('keeps the spawn and landing at normal speed and rushes the ordinary contacts', () => {
    const pace = specialsPace(impacts, times);
    expect(pace(-600, 100)).toBe(-500);
    expect(pace(-50, 100)).toBe(150);
    expect(pace(0, 200)).toBe(600);
    expect(pace(600, 100)).toBe(680);
    expect(pace(680, 100)).toBe(720);
    expect(pace(680, 450)).toBe(860);
    expect(pace(930, 100)).toBe(1230);
    expect(pace(1450, 100)).toBe(1650);
    expect(pace(1600, 500)).toBe(2100);
  });

  it('does not jump over an impact in a fast frame, even after seeking or changing modes', () => {
    const pace = specialsPace(impacts, times);
    expect(pace(590, 200)).toBeCloseTo(680 + (200 - 10 / 3 - 100) * 0.4);
    expect(pace(1600, 20)).toBe(1620);
    expect(pace(700, 20)).toBe(708);
    expect(pace(300, 20)).toBe(360);
    let time = -80;
    for (let n = 0; n < 100; n++) time = pace(time, 12);
    expect(time).toBeCloseTo(pace(-80, 1200));
  });

  it('slows a pulse cluster once and makes a one-tick rescue readable before the next hit', () => {
    const tap = {
      ...stops[3]!,
      tick: 125,
      guard: { source: 10, target: 11, part: 'quotientPeg' as const, bonusMilli: 0 },
    };
    const chain = replayImpacts([
      stops[0]!,
      gate,
      { ...gate, event: 48, peg: 41, pulseSource: 42 },
      tap,
      stops[4]!,
      stops[5]!,
    ]);
    const pace = specialsPace(chain, [0, 100, 100, 108, 116, 500]);
    expect(pace(100, 200)).toBeLessThan(108);
    expect(pace(100, 280)).toBeCloseTo(108);
    expect(pace(108, 200)).toBeLessThan(116);
    expect(pace(100, 580)).toBeCloseTo(136);
  });

  it('keeps a plain-only flight at normal speed', () => {
    const plain = replayImpacts([stops[0]!, stops[3]!, stops[4]!, stops[5]!]);
    expect(specialsPace(plain, [0, 160, 400, 700])(100, 150)).toBe(250);
  });
});
