import { expect, it } from 'vitest';
import { touchesBadge } from './badgeClearance.ts';

it('hides a label at the centre, edges and rounded corners of a flying chip', () => {
  expect(touchesBadge(0, 0, 5, 20, 12)).toBe(true);
  expect(touchesBadge(-15, 0, 5, 20, 12)).toBe(true);
  expect(touchesBadge(13, -10, 5, 20, 12)).toBe(true);
  expect(touchesBadge(-14, -10, 5, 20, 12)).toBe(false);
  expect(touchesBadge(0, 11.1, 5, 20, 12)).toBe(false);
});
