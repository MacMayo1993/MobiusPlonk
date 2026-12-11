import { describe, expect, it } from 'vitest';
import { propOneFigure } from './propOne.ts';

const count = (svg: string, needle: string) => svg.split(needle).length - 1;

describe('Prop. I figure across a level', () => {
  it('adds one construction per round and draws only the new one', () => {
    const [one, two, three] = [1, 2, 3].map(propOneFigure);
    expect(count(one!, 'r="60"')).toBe(1);
    expect(count(two!, 'r="60"')).toBe(2);
    expect(count(three!, 'r="60"')).toBe(2);
    expect(count(three!, 'prop-one-fill')).toBe(1);
    for (const svg of [one!, two!, three!]) expect(count(svg, 'prop-one-draw')).toBe(1);
    expect(two).toMatch(/stroke="#326c90"[^>]*prop-one-draw/);
    expect(three).toMatch(/<path[^>]*fill="none"[^>]*prop-one-draw/);
  });

  it('clamps rounds outside 1 to 3', () => {
    expect(propOneFigure(0)).toBe(propOneFigure(1));
    expect(propOneFigure(7)).toBe(propOneFigure(3));
  });
});
