import { expect, it } from 'vitest';
import { pointsWithout } from './receiptView.ts';

it('compares each scoring source with the whole drop independently', () => {
  expect([9110, 5500, 4052, 1689].map((worth) => pointsWithout(10598, { worth }))).toEqual([
    '1,488',
    '5,098',
    '6,546',
    '8,909',
  ]);
});

it('keeps signed debits, capped changes and trigger-only rows distinct', () => {
  expect(pointsWithout(-200, { worth: -50 })).toBe('−150');
  expect(pointsWithout(0, { worth: -100 })).toBe('100');
  expect(pointsWithout(-80, { worth: -80 })).toBe('0');
  expect(pointsWithout(200, { worth: 0, structuralOnly: true })).toBeNull();
});
