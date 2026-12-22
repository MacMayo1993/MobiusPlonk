import { expect, it } from 'vitest';
import { ribbonPath } from './steerRibbon.ts';

it('runs straight with no pull and bows toward the lean', () => {
  const from = { x: 100, y: 100 };
  const thumb = { x: 100, y: 300 };
  const control = (path: string) => Number(/Q(\S+)/.exec(path)![1]);
  expect(ribbonPath(from, thumb, 0)).toBe('M100.0 100.0Q100.0 200.0 100.0 300.0');
  expect(control(ribbonPath(from, thumb, 1))).toBeGreaterThan(100);
  expect(control(ribbonPath(from, thumb, -1))).toBeLessThan(100);
});
