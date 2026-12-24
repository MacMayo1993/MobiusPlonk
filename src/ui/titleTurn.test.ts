import { expect, it } from 'vitest';
import { createTitleTurn } from './titleTurn.ts';

const settle = (turn: ReturnType<typeof createTitleTurn>, dt = 1 / 60) => {
  const swaps: number[] = [];
  let seconds = 0;
  let steepest = 0;
  while (turn.busy() && seconds < 5) {
    const swap = turn.update(dt);
    if (swap) swaps.push(swap);
    steepest = Math.max(steepest, Math.abs(turn.angle()));
    seconds += dt;
  }
  return { swaps, seconds, steepest };
};

it.each([1, -1] as const)('turns once, swaps while edge on and settles (step %i)', (step) => {
  const turn = createTitleTurn();
  expect(turn.go(step)).toBe(true);
  // A second press before the swap does not double the turn.
  expect(turn.go(step)).toBe(false);
  const { swaps, seconds, steepest } = settle(turn);
  expect(swaps).toEqual([step]);
  expect(seconds).toBeLessThan(1);
  // The back of the cabinet never faces the player.
  expect(steepest).toBeLessThanOrEqual(Math.PI / 2 + 1e-6);
  expect(turn.angle()).toBe(0);
});

it('swaps exactly once on a slow phone', () => {
  const turn = createTitleTurn();
  turn.go(1);
  expect(settle(turn, 0.1).swaps).toEqual([1]);
});

it('springs back from a small drag and carries over a long one or a flick', () => {
  const turn = createTitleTurn();
  turn.drag(-0.1);
  expect(turn.angle()).toBeLessThan(0);
  expect(turn.release(0)).toBe(false);
  expect(settle(turn).swaps).toEqual([]);
  turn.drag(-0.4);
  expect(turn.release(0)).toBe(true);
  expect(settle(turn).swaps).toEqual([1]);
  turn.drag(0.08);
  expect(turn.release(1.4)).toBe(true);
  expect(settle(turn).swaps).toEqual([-1]);
  // Pulling back before letting go cancels.
  turn.drag(-0.15);
  expect(turn.release(1.4)).toBe(false);
});

it('never lets a finger turn the board edge on', () => {
  const turn = createTitleTurn();
  turn.drag(5);
  expect(turn.angle()).toBeLessThan(Math.PI / 2);
});
