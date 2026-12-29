import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { afterBootPaint } from './bootScreen.ts';

let report: (names: string[]) => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal(
    'PerformanceObserver',
    class {
      constructor(callback: (list: { getEntriesByName(name: string): string[] }) => void) {
        report = (names) => {
          callback({ getEntriesByName: (name) => names.filter((n) => n === name) });
        };
      }
      observe(): void {}
      disconnect(): void {}
    },
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('setup waits for the loading screen to be painted, then starts once', () => {
  const start = vi.fn();
  afterBootPaint(start);
  report(['first-paint']);
  vi.advanceTimersByTime(50);
  expect(start).not.toHaveBeenCalled();
  report(['first-paint', 'first-contentful-paint']);
  vi.advanceTimersByTime(0);
  expect(start).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(5000);
  expect(start).toHaveBeenCalledTimes(1);
});

test('a tab that never paints still starts', () => {
  const start = vi.fn();
  afterBootPaint(start);
  vi.advanceTimersByTime(499);
  expect(start).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(start).toHaveBeenCalledTimes(1);
});
