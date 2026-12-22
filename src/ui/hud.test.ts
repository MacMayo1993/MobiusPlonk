import { expect, it } from 'vitest';
import { goalMultiple } from './hud.ts';

it('rounds a goal multiple down, so it never claims an Overkill prize early', () => {
  expect([1, 1.29, 1.999, 9.99, 10.9, 99.99, 1000].map(goalMultiple)).toEqual([
    '1×',
    '1.2×',
    '1.9×',
    '9.9×',
    '10×',
    '99×',
    '1,000×',
  ]);
});
