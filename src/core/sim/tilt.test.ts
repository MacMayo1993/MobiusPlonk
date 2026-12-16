import { expect, it } from 'vitest';
import {
  beginTiltLaunch,
  simulateDrop,
  startLiveDrop,
  startContract,
  step,
  STARTER_CABINET as cabinet,
  type DropInput,
} from '../index.ts';

const input: DropInput = { cabinet, seed: 1, x: 300, placements: new Map(), crit: true };

it('leaves every sample, event, score and piece of memory identical at neutral', () => {
  for (const options of [
    input,
    { ...input, dive: true },
    { ...input, relics: ['savantEscher', 'rubberBand', 'vanishingPoint'] as const },
  ]) {
    const expected = simulateDrop(options);
    const live = startLiveDrop(options);
    expect(live.frame.ticks).toBe(0);
    expect(live.frame.ledger.every((e) => e.tick === 0)).toBe(true);
    for (let t = 5; t < expected.ticks; t += 13) {
      expect(live.advance(t, NaN)).toBeUndefined();
      expect(live.frame.ticks).toBe(t);
      for (const track of live.frame.tracks) {
        const actual = track.xs.length - 1;
        expect(track.xs[actual]).toBe(expected.tracks[track.discId]!.xs[actual]);
      }
    }
    const drop = live.advance(Infinity);
    expect(drop).toEqual(expected);
    expect(live.advance(Infinity, -120)).toBe(drop);
  }
});

it('can change direction after launch on both faces without moving any previous sample', () => {
  const a = startLiveDrop(input),
    b = startLiveDrop(input);
  for (const live of [a, b]) {
    live.advance(15);
    expect(live.frame.tracks).toHaveLength(2);
  }
  a.advance(22, -120);
  b.advance(22, 120);
  for (const [i, t] of a.frame.tracks.entries()) {
    const other = b.frame.tracks[i]!;
    expect(t.xs.slice(0, 16)).toEqual(other.xs.slice(0, 16));
    expect(t.xs[16]!).toBeLessThan(other.xs[16]!);
    expect(t.xs[22]!).toBeLessThan(other.xs[22]!);
  }
  const left = a.advance(Infinity, -120)!;
  const right = b.advance(Infinity, 120)!;
  expect(left.ledger.filter((e) => e.kind === 'bin')).not.toEqual(
    right.ledger.filter((e) => e.kind === 'bin'),
  );
  expect(left.settlement.payout).not.toBe(right.settlement.payout);
});

it('replays the same bounded force intervals regardless of frame batching', () => {
  const play = (stride: number, strength: number) => {
    const live = beginTiltLaunch(startContract(5), 675);
    for (let t = stride; t <= 120; t += stride) live.advance(t, t <= 60 ? strength : -strength);
    live.advance(90, 20);
    return live.advance(Infinity)!;
  };
  expect(play(1, 120)).toEqual(play(15, 5000));
  expect(play(4, 0)).toEqual(step(startContract(5), { type: 'launch', at: 675 }));
});
