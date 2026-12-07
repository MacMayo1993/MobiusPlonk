import { describe, expect, it } from 'vitest';
import { START_TALLY, type ScoreOp } from '../scoring.ts';
import {
  ahead,
  behind,
  keepArrangement,
  readAnswers,
  readFirst,
  readingOrder,
  readLast,
  readStep,
  reorderGallery,
} from './gallery.ts';

const plusTen: ScoreOp = { kind: 'addMult', milli: 10_000 };
const timesTwo: ScoreOp = { kind: 'mulMult', factorMilli: 2_000 };

describe('reading the gallery', () => {
  it('reads left to right for a blue chip and right to left for a red one', () => {
    expect(readStep(0)).toBe(1);
    expect(readStep(1)).toBe(-1);
    expect(readingOrder(4, 0)).toEqual([0, 1, 2, 3]);
    expect(readingOrder(4, 1)).toEqual([3, 2, 1, 0]);
    expect(readingOrder(0, 1)).toEqual([]);
  });

  it('[+10 mult, ×2 mult] pays differently on blue and red hits', () => {
    const gallery = [{ ops: [plusTen] }, { ops: [timesTwo] }];
    // Blue: (1 + 10) × 2. Red reads the ×2 first: 1 × 2 + 10.
    expect(readAnswers(START_TALLY, gallery, 0).multMilli).toBe(22_000);
    expect(readAnswers(START_TALLY, gallery, 1).multMilli).toBe(12_000);
  });

  it('a palindrome gallery pays the same both ways', () => {
    const gallery = [{ ops: [plusTen] }, { ops: [timesTwo] }, { ops: [plusTen] }];
    expect(readAnswers(START_TALLY, gallery, 0)).toEqual(readAnswers(START_TALLY, gallery, 1));
  });

  it('knows the frames ahead of and behind a card in each direction', () => {
    const blue = { slot: 1, step: 1, count: 3 } as const;
    const red = { slot: 1, step: -1, count: 3 } as const;
    expect([behind(blue), ahead(blue)]).toEqual([0, 2]);
    expect([behind(red), ahead(red)]).toEqual([2, 0]);
    expect(readFirst({ slot: 0, step: 1, count: 3 })).toBe(true);
    expect(readFirst({ slot: 0, step: -1, count: 3 })).toBe(false);
    expect(readLast({ slot: 0, step: -1, count: 3 })).toBe(true);
    expect(readLast({ slot: 2, step: 1, count: 3 })).toBe(true);
    // A lone card is read first and last.
    expect(readFirst({ slot: 0, step: -1, count: 1 })).toBe(true);
    expect(readLast({ slot: 0, step: 1, count: 1 })).toBe(true);
  });
});

describe('rearranging the gallery', () => {
  it('moves one card and slides the ones between', () => {
    const cards = ['a', 'b', 'c', 'd'];
    expect(reorderGallery(cards, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(reorderGallery(cards, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(reorderGallery(cards, 1, 1)).toEqual(cards);
    expect(cards).toEqual(['a', 'b', 'c', 'd']);
  });

  it('refuses a frame with no card', () => {
    expect(reorderGallery(['a', 'b'], 0, 2)).toBeNull();
    expect(reorderGallery(['a', 'b'], -1, 0)).toBeNull();
    expect(reorderGallery(['a', 'b'], 0.5, 1)).toBeNull();
  });

  it('an undo keeps the arrangement made since', () => {
    // Bought d, then rearranged: undoing the purchase keeps the new order.
    expect(keepArrangement(['a', 'b', 'c'], ['c', 'd', 'a', 'b'])).toEqual(['c', 'a', 'b']);
    // Sold b, then rearranged: the undo hangs b back in its old frame.
    expect(keepArrangement(['a', 'b', 'c'], ['c', 'a'])).toEqual(['c', 'b', 'a']);
    expect(keepArrangement(['a', 'b'], ['a', 'b'])).toEqual(['a', 'b']);
  });
});
