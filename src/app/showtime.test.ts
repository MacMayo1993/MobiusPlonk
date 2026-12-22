import { expect, it, vi } from 'vitest';
import { createShowtime } from './showtime.ts';

it('runs cues in time order, then ends once', () => {
  const show = createShowtime();
  const log: string[] = [];
  show.play(
    [
      { at: 0.5, run: () => log.push('b') },
      { at: 0.1, run: () => log.push('a') },
    ],
    1,
    () => log.push('end'),
  );
  show.update(0.2);
  expect(log).toEqual(['a']);
  show.update(0.9);
  expect(log).toEqual(['a', 'b', 'end']);
  show.update(5);
  show.finish();
  expect(log).toHaveLength(3);
  expect(show.playing()).toBe(false);
});

it('cuts to the end without the cues it skipped, and ends the show it replaces', () => {
  const show = createShowtime();
  const cue = vi.fn();
  const first = vi.fn();
  const second = vi.fn();
  show.play([{ at: 0.5, run: cue }], 1, first);
  show.play([], 1, second);
  expect(first).toHaveBeenCalledOnce();
  show.finish();
  expect(second).toHaveBeenCalledOnce();
  expect(cue).not.toHaveBeenCalled();
});
