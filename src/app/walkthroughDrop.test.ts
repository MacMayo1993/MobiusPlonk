import { expect, it } from 'vitest';
import { walkthroughDrop } from './walkthroughDrop.ts';

it('flips one chip to red, hits the two featured pegs in order and lands in a top slot', () => {
  const drop = walkthroughDrop();
  const beats = drop.ledger.flatMap((e): string[] => {
    if (e.kind === 'cross') return [`flip:${e.face}`];
    if (e.kind === 'contact' && e.part) return [`${e.part}:${e.face}`];
    if (e.kind === 'bin') return [`bin:${e.row}`];
    return [];
  });
  expect(beats).toEqual(['flip:1', 'mint:1', 'furnace:1', 'bin:top']);
});

it('keeps the opening lesson under three seconds of flight, with no long waits between beats', () => {
  const { ledger, ticks } = walkthroughDrop();
  const seen = new Set<number>();
  const stops = ledger.filter((event) => {
    if (event.kind === 'contact') {
      if (event.part) return true;
      if (seen.has(event.face)) return false;
      seen.add(event.face);
      return true;
    }
    return event.kind === 'cross' || event.kind === 'bin';
  });
  expect(stops.map((e) => e.kind)).toEqual([
    'contact',
    'cross',
    'contact',
    'contact',
    'contact',
    'bin',
  ]);
  let previous = 0;
  for (const stop of stops) {
    expect(stop.tick - previous).toBeLessThan(150);
    previous = stop.tick;
  }
  expect(ticks).toBeLessThan(500);
});
