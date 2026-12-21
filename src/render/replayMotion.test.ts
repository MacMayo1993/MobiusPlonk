import { expect, it, vi } from 'vitest';
import { PHYSICS, STARTER_CABINET as cabinet, simulateDrop, startLiveDrop } from '../core/index.ts';
import { traceJourneys } from '../app/plonkHistory.ts';
import { journeyTimeline } from '../ui/plonkTrail.ts';
import { prepareTracks, sampleTracks, SETTLE_TICKS, type DisplayTrack } from './dropTracks.ts';
import { createPlayback } from './playback.ts';
import { replayMotion } from './replayMotion.ts';
import type { DiscState } from './discsView.ts';

it('records the steered flight by reference, even when skipped, without replaying settlement', () => {
  const live = startLiveDrop({ cabinet, x: 302, seed: 1, crit: true, placements: new Map() });
  const player = createPlayback({ sync() {} }, cabinet);
  let tracks: readonly DisplayTrack[] = [];
  const onFinish = vi.fn();
  player.start(
    { frame: live.frame, advance: (t) => live.advance(t, 120) },
    {
      onEvent: vi.fn(),
      onFinish,
      onRecord: (result) => {
        tracks = result;
      },
    },
  );
  player.update(0.15);
  player.skip();
  const result = live.advance(Infinity)!;
  expect(tracks).toHaveLength(2);
  expect(tracks[0]!.track).toBe(result.tracks[0]);
  const automatic = simulateDrop({ cabinet, x: 302, seed: 1, crit: true, placements: new Map() });
  expect(tracks[0]!.track.xs[18]).not.toEqual(automatic.tracks[0]!.xs[18]);
  const j = traceJourneys(result, 1).get(0)!;
  const cuts = new Set(j.routeTicks.filter((_, i) => j.route[i]![3]));
  const clip = replayMotion(tracks[0]!, cuts, cabinet.discRadius);
  const saved = structuredClone(result);
  const at = clip.at(18);
  const states: DiscState[] = [];
  sampleTracks(tracks, at.tick, states);
  expect(states[0]!.x).toBe(result.tracks[0]!.xs[18]);
  expect(clip.end).toBe(tracks[0]!.landing!.tick + SETTLE_TICKS);
  expect(clip.at(clip.end + 500).tick).toBe(clip.end);
  expect(clip.at(18)).toEqual(at);
  player.clearResting();
  expect(result).toEqual(saved);
  expect(onFinish).toHaveBeenCalledTimes(1);
});

it('anchors a split at its own birth, maps scoring to real ticks, and finishes the pocket bounce', () => {
  const drop = simulateDrop({
    cabinet,
    x: 302,
    seed: 1,
    placements: new Map([[3, 'splitterPrism']]),
    ranks: [{ pegId: 3, rank: 3 }],
  });
  const j = traceJourneys(drop, 2).get(1)!;
  const twin = prepareTracks(cabinet, drop, undefined, 123).find((t) => t.track.discId === 1)!;
  expect(twin.track.startTick).toBeGreaterThan(0);
  expect(j.routeTicks[0]).toBe(twin.track.startTick);
  const clip = replayMotion(twin, new Set(), cabinet.discRadius);
  const clock = journeyTimeline(j, clip.end);
  expect(clock.tickAt(0)).toBe(twin.track.startTick);
  expect(clock.tickAt(clock.duration)).toBe(clip.end);
  for (const [i, stop] of j.stops.slice(0, -1).entries()) {
    expect(clock.tickAt(clock.stopTimes[i]!)).toBe(stop.tick);
    expect(clock.at(clock.stopTimes[i]!).stop).toBeGreaterThanOrEqual(i);
  }
  expect(clock.at(clock.duration - 1).stop).toBe(j.stops.length - 2);
  expect(clock.at(clock.duration).stop).toBe(j.stops.length - 1);
  const landed: DiscState[] = [];
  sampleTracks([twin], clip.at(clock.tickAt(clock.duration)).tick, landed);
  expect(landed).toEqual([twin.landing!.state]);
});

it('cuts the lens, face and guide together without panning through the cabinet', () => {
  const drop = simulateDrop({ cabinet, x: 405, seed: 1, placements: new Map() });
  const j = traceJourneys(drop, 1).get(0)!;
  const cuts = new Set(j.routeTicks.filter((_, i) => j.route[i]![3]));
  const clip = replayMotion(prepareTracks(cabinet, drop)[0]!, cuts, cabinet.discRadius);
  const clock = journeyTimeline(j, clip.end);
  expect(cuts.size).toBe(2);
  for (const tick of cuts) {
    const out = clip.at(tick - 0.1),
      back = clip.at(tick);
    expect(out.tick).toBe(tick - 1);
    expect(back.tick).toBe(tick);
    expect(Math.abs(out.x - back.x)).toBeGreaterThan(420);
    expect(out.spin).toBe(back.spin);
    const ms = (tick * 1000) / PHYSICS.tickHz;
    expect(clock.at(ms).stroke).toBe(clock.at(ms - 1).stroke + 1);
    expect(clip.at(tick)).toEqual(back);
  }
});

it('holds before a short portal jump rather than interpolating into it', () => {
  const selected: DisplayTrack = {
    id: 2,
    finish: undefined,
    landing: undefined,
    entryOffsetY: 0,
    track: {
      discId: 2,
      startTick: 301,
      xs: new Float32Array([101, 102, 103, 119, 120]),
      ys: new Float32Array([20, 21, 22, 44, 45]),
      faces: new Uint8Array(5),
    },
  };
  const clip = replayMotion(selected, new Set([304]), cabinet.discRadius);
  expect(clip.at(303.9).tick).toBe(303);
  expect(clip.at(303.9).x).toBeLessThanOrEqual(103);
  expect(clip.at(304).x).toBeGreaterThanOrEqual(119);
  expect(clip.at(302.5).tick).toBe(302.5);
});
