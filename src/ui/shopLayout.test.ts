import { expect, it } from 'vitest';
import { shopLayout } from './shopLayout.ts';

it('sizes the Shoppe from projected offers across the old landscape cutoff', () => {
  for (const h of [519, 520, 521, 522, 540]) expect(shopLayout(960, h, 300)).toBe('spread');
  expect(shopLayout(480, 320, 155)).toBe('spread');
  expect(shopLayout(520, 340, 164)).toBe('spread');
  expect(shopLayout(390, 844, 354)).toBe('compact');
  expect(shopLayout(1440, 900, 460)).toBe('projected');
  expect(shopLayout(768, 1024, 520)).toBe('projected');
});

it('resists small changes from cabinet sway but adapts on rotation', () => {
  expect(shopLayout(960, 580, 343, 'spread')).toBe('spread');
  expect(shopLayout(960, 580, 343, 'compact')).toBe('compact');
  expect(shopLayout(960, 580, 360, 'spread')).toBe('compact');
  expect(shopLayout(580, 960, 320, 'spread')).toBe('compact');
  expect(shopLayout(768, 1024, 384, 'compact')).toBe('compact');
  expect(shopLayout(768, 1024, 402, 'compact')).toBe('projected');
});
