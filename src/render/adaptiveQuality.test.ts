import { expect, it } from 'vitest';
import { adaptiveQuality, pixelCap, type Quality } from './adaptiveQuality.ts';

function clock() {
  const quality = adaptiveQuality();
  let t = 0;
  let level: Quality = quality.sample(t);
  return {
    reset: quality.reset,
    run(frames: number, ms: number) {
      for (let i = 0; i < frames; i++) level = quality.sample((t += ms));
      return level;
    },
  };
}

it('responds only to sustained slow play and restores detail gradually', () => {
  const q = clock();
  expect(q.run(300, 16.7)).toBe('full');
  expect(q.run(1, 800)).toBe('full');
  expect(q.run(240, 16.7)).toBe('full');
  expect(q.run(65, 40)).toBe('balanced');
  expect(q.run(80, 40)).toBe('light');
  expect(q.run(360, 16.7)).toBe('light');
  expect(q.run(320, 16.7)).toBe('balanced');
  expect(q.run(600, 16.7)).toBe('balanced');
  expect(q.run(600, 16.7)).toBe('full');
});

it('discards partial windows around hidden, paused and resize intervals', () => {
  const q = clock();
  for (let i = 0; i < 5; i++) {
    expect(q.run(45, 40)).toBe('full');
    q.reset();
    expect(q.run(1, 18000)).toBe('full');
  }
  expect(q.run(55, 40)).toBe('balanced');
  q.reset();
  expect(q.run(1, 9000)).toBe('balanced');
});

it('draws fewer pixels only at the lightest level', () => {
  expect(pixelCap('full')).toBe(2);
  expect(pixelCap('balanced')).toBe(2);
  expect(pixelCap('light')).toBe(1.5);
});
