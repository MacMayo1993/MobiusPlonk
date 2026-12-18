import { expect, it } from 'vitest';
import { createStrikeBudget } from './director.ts';

it('limits simultaneous sprays and recovers on elapsed time, including at high playback speed', () => {
  const strikes = createStrikeBudget();
  expect(Array.from({ length: 4 }, () => strikes.take(false))).toEqual([true, true, true, false]);
  strikes.update(0.04);
  expect(strikes.take(false)).toBe(false);
  strikes.update(0.04);
  expect(strikes.take(false)).toBe(true);
  strikes.update(1);
  expect(strikes.take(true)).toBe(true);
  expect(strikes.take(true)).toBe(false);
  strikes.reset();
  expect(strikes.take(false)).toBe(true);
});
