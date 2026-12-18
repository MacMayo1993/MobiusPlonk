import { expect, it } from 'vitest';
import { coveredFrames } from './coveredFrames.ts';

it('sleeps only under a settled cover and wakes for nested sheets, edits and play', () => {
  const frames = coveredFrames();
  const page = {},
    dialog = {};
  const settle = (cover: object) => {
    expect(frames.shouldDraw(cover, 0.01)).toBe(true);
    for (let i = 0; i < 16; i++) frames.shouldDraw(cover, 0.1);
    expect(frames.shouldDraw(cover, 0.1)).toBe(false);
  };
  settle(page);
  frames.wake();
  settle(page);
  settle(dialog);
  settle(page);
  for (let i = 0; i < 30; i++) expect(frames.shouldDraw(null, 0.1)).toBe(true);
  settle(page);
});
