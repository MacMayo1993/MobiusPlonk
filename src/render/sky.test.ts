import { expect, it } from 'vitest';
import { backdropFor } from './backdrops.ts';
it('gives Endless a distinct sky even when the painting cycles back to daylight', () => {
  const phases = [1, 5, 8, 9, 10, 11].map((n) => backdropFor('game', n).sky);
  expect(phases).toEqual(['day', 'sunset', 'twilight', 'moonlight', 'eclipse', 'celestial']);
  const day = backdropFor('game', 1),
    later = backdropFor('game', 21);
  expect(day.url).toBe(later.url);
  expect(day.key).not.toBe(later.key);
  expect(backdropFor('mint', 10).sky).toBe('day');
});
