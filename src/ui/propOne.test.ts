import { describe, expect, it } from 'vitest';
import { PROP_ONE_VIEWBOX, propOneFigure } from './propOne.ts';

const count = (svg: string, needle: string) => svg.split(needle).length - 1;

describe('Prop. I figure across a level', () => {
  it('adds one construction per round and draws only the new one', () => {
    const figures = [1, 2, 3].map(propOneFigure);
    for (const svg of figures) expect(count(svg, 'prop-one-tip')).toBe(1);
    // The pen's bright tip retraces the new line, so leave it out of the construction.
    const [one, two, three] = figures.map((svg) => svg.replace(/<[^>]*prop-one-tip[^>]*>/g, ''));
    expect(count(one!, 'r="60"')).toBe(1);
    expect(count(two!, 'r="60"')).toBe(2);
    expect(count(three!, 'r="60"')).toBe(2);
    expect(count(three!, 'prop-one-fill')).toBe(1);
    for (const svg of [one!, two!, three!]) expect(count(svg, 'prop-one-draw')).toBe(1);
    expect(two).toMatch(/stroke="#326c90"[^>]*prop-one-draw/);
    expect(three).toMatch(/<path[^>]*fill="none"[^>]*prop-one-draw/);
  });

  it.each([1, 2, 3])('centres the visible compass circles in stage %i', (stage) => {
    const [left, top, width, height] = PROP_ONE_VIEWBOX.split(' ').map(Number);
    const circles = [
      ...propOneFigure(stage).matchAll(/<circle cx="([0-9.]+)" cy="([0-9.]+)" r="60"/g),
    ];
    const xs = circles.map((match) => Number(match[1]));
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBe(left! + width! / 2);
    for (const circle of circles) expect(Number(circle[2])).toBe(top! + height! / 2);
  });

  it('clamps rounds outside 1 to 3', () => {
    expect(propOneFigure(0)).toBe(propOneFigure(1));
    expect(propOneFigure(7)).toBe(propOneFigure(3));
  });
});
