import { expect, it } from 'vitest';
import { placeScores, scoreBox, type ScoreBox } from './scoreLayout.ts';

function tag(priority: number, x = 158, y = 255): ScoreBox {
  return {
    ...scoreBox(),
    priority,
    x,
    y,
    gap: 16,
    totalWidth: 68,
    totalHeight: 20,
    formulaWidth: 106,
    formulaHeight: 14,
  };
}

const overlaps = (a: ScoreBox, b: ScoreBox) =>
  a.left < b.left + b.width &&
  b.left < a.left + a.width &&
  a.top < b.top + b.height &&
  b.top < a.top + a.height;

it('protects the latest equation, fits an overlapping split and restores separated tags', () => {
  const scores = [tag(1), tag(3), tag(2), tag(5), tag(4)];
  placeScores(scores, 320, 92, 540);
  expect(scores[0]!.priority).toBe(5);
  expect(scores[0]!.compact).toBe(false);
  expect(scores.some((s) => s.compact)).toBe(true);
  scores.forEach((s, i) => {
    expect(s.width).toBeGreaterThanOrEqual(s.totalWidth);
    expect(scores.slice(0, i).some((other) => overlaps(s, other))).toBe(false);
    s.y = 140 + i * 78;
  });
  placeScores(scores, 320, 92, 540);
  expect(scores.every((s) => !s.compact)).toBe(true);
});

it('keeps both rails and the HUD clear and leaves a stable cluster still', () => {
  const scores = [tag(2, 4, 95), tag(1, 319, 535), tag(3, 100, 310)];
  placeScores(scores, 320, 92, 540);
  for (const s of scores) {
    expect(s.left).toBeGreaterThanOrEqual(4);
    expect(s.left + s.width).toBeLessThanOrEqual(316);
    expect(s.top).toBeGreaterThanOrEqual(96);
    expect(s.top + s.height).toBeLessThanOrEqual(536);
  }
  const previous = structuredClone(scores);
  placeScores(scores, 320, 92, 540);
  expect(scores).toEqual(previous);
});
