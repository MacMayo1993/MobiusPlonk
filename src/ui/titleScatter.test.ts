import { expect, it } from 'vitest';
import { scatterPoint } from './titleScatter.ts';

it('leaves from the letter, bends on the way and lands exactly on the peg', () => {
  const at = { x: 0, y: 0 };
  const go = (t: number) => {
    scatterPoint({ x: 10, y: 20 }, { x: 110, y: 420 }, 40, t, at);
    return { ...at };
  };
  expect(go(-0.4)).toEqual({ x: 10, y: 20 });
  expect(go(1).x).toBeCloseTo(110);
  expect(go(1.3).y).toBeCloseTo(420);
  expect(go(0.5).x).toBeGreaterThan(50);
});
