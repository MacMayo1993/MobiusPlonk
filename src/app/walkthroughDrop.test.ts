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
