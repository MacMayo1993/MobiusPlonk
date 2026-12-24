import { expect, it } from 'vitest';
import { createCardLean, createGrip } from './cardLean.ts';

it('leans to the hand, then rocks back to level and stops', () => {
  const card = createCardLean();
  card.aim(3, -0.5);
  for (let i = 0; i < 240; i++) card.update(1 / 60);
  expect([card.x, card.y]).toEqual([1, -0.5]);
  card.aim(0, 0);
  let lowest = 0;
  let frames = 0;
  while (card.update(1 / 60) && frames++ < 600) lowest = Math.min(lowest, card.x);
  expect(lowest).toBeLessThan(-0.1);
  expect(frames).toBeLessThan(180);
  expect(card.x).toBe(0);
});

it('stays bounded on a slow frame', () => {
  const card = createCardLean();
  card.nudge(6, 0);
  for (let i = 0; i < 40; i++) {
    card.update(0.4);
    expect(Math.abs(card.x)).toBeLessThan(1);
  }
});

it('reads tilt from the way the phone is held and forgets an old grip', () => {
  const grip = createGrip();
  expect(grip(50, 5, 0)).toEqual({ x: 0, y: 0 });
  expect(grip(50, 15, 0).x).toBeCloseTo(0.5);
  let last = 1;
  for (let i = 0; i < 600; i++) last = grip(50, 15, 0).x;
  expect(last).toBeLessThan(0.01);
  // Rotating the screen starts from the new pose instead of throwing the card over.
  expect(grip(50, 15, 90)).toEqual({ x: 0, y: 0 });
});
