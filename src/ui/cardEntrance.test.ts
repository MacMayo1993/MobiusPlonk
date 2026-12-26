import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { greetCard, welcomeFor } from './cardEntrance.ts';
import { drawToken, middle, shower } from './sparkle.ts';

const page = (motion: string) => {
  const frame = vi.fn(() => 1);
  const canvas = { setAttribute: vi.fn(), getContext: () => ({}), remove: vi.fn() };
  vi.stubGlobal('requestAnimationFrame', frame);
  vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844, setTimeout, devicePixelRatio: 3 });
  vi.stubGlobal('document', {
    documentElement: { dataset: { motion }, hasAttribute: () => false },
    createElement: () => canvas,
    body: { append: vi.fn() },
  });
  return frame;
};
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('gives rarer cards more light and commons none', () => {
  expect(welcomeFor('common')).toBeNull();
  const counts = (['uncommon', 'rare', 'epic', 'legendary'] as const).map(
    (rarity) => welcomeFor(rarity)!.count,
  );
  expect(counts).toEqual([...counts].sort((a, b) => a - b));
});

it('throws nothing under Reduced motion, and nothing for a card that has left the page', () => {
  const frame = page('reduced');
  shower({ x: 0, y: 0, count: 5, colours: ['#fff'] });
  expect(frame).not.toHaveBeenCalled();
  const live = page('full');
  const getBoundingClientRect = vi.fn();
  greetCard({ isConnected: false, getBoundingClientRect } as unknown as Element, 'epic', 100);
  vi.advanceTimersByTime(200);
  expect(getBoundingClientRect).not.toHaveBeenCalled();
  expect(live).not.toHaveBeenCalled();
  shower({ x: 0, y: 0, count: 5, colours: ['#fff'] });
  expect(live).toHaveBeenCalledTimes(1);
});

it('has no middle for something that is not laid out', () => {
  expect(middle(null)).toBeNull();
  const box = { x: 10, y: 20, width: 40, height: 20 };
  expect(middle({ getBoundingClientRect: () => box } as unknown as Element)).toEqual({
    x: 30,
    y: 30,
    w: 40,
  });
});

it('shows the other side of a disc once it turns past edge-on', () => {
  const inks: string[] = [];
  const g = {
    globalAlpha: 1,
    set fillStyle(ink: string) {
      inks.push(ink);
    },
    setTransform: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
  const turn = (flip: number) => {
    inks.length = 0;
    drawToken(g, 'disc', 0, 0, 4, flip, 0, 'blue', 'red', { ratio: 1 });
    return inks[0];
  };
  expect([turn(0), turn(1.5), turn(1.7), turn(Math.PI)]).toEqual(['blue', 'blue', 'red', 'red']);
});
