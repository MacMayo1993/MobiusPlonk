import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { boardReady, PAINTING_WAIT } from './boardReady.ts';
import { coveredFrames } from './coveredFrames.ts';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('the board is ready on the first draw with its painting, once', () => {
  const announce = vi.fn();
  const ready = boardReady(announce);
  ready.drawn();
  ready.painted();
  expect(announce).not.toHaveBeenCalled();
  ready.drawn();
  ready.drawn();
  vi.advanceTimersByTime(PAINTING_WAIT * 2);
  expect(announce).toHaveBeenCalledTimes(1);
});

test('a painting that never arrives does not hold the board behind a dialog', () => {
  const announce = vi.fn();
  const ready = boardReady(announce);
  const frames = coveredFrames();
  const dialog = {};
  let drawn = 0;
  // A page restored under a dialog, at 60 frames a second.
  for (let elapsed = 0; elapsed < PAINTING_WAIT + 100; elapsed += 1000 / 60) {
    if (frames.shouldDraw(dialog, 1 / 60)) {
      ready.drawn();
      drawn++;
    }
    vi.advanceTimersByTime(1000 / 60);
  }
  expect(drawn / 60).toBeLessThan(PAINTING_WAIT / 1000);
  expect(announce).toHaveBeenCalledTimes(1);
});

test('a stage taken down says nothing', () => {
  const announce = vi.fn();
  const ready = boardReady(announce);
  ready.drawn();
  ready.dispose();
  vi.advanceTimersByTime(PAINTING_WAIT * 2);
  expect(announce).not.toHaveBeenCalled();
});
