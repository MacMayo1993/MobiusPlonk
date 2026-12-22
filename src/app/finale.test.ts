import { expect, it } from 'vitest';
import type { BinSpec } from '../core/index.ts';
import { createFinaleClock, FINALE_SPEED, winningCatchers, type FinaleState } from './finale.ts';

const mult = (factorMilli: number): BinSpec =>
  ({ label: '', effect: { kind: 'mult', factorMilli } }) as BinSpec;
const chips = (n: number): BinSpec =>
  ({ label: '', effect: { kind: 'chips', chips: n } }) as BinSpec;
const bins = [mult(4000), chips(50), mult(1500), mult(4000)];
const state = (next: Partial<FinaleState> = {}): FinaleState => ({
  bins,
  tally: { chips: 100, multMilli: 1000 },
  own: { chips: 100, multMilli: 1000 },
  taxMilli: 1000,
  banked: 0,
  target: 400,
  ...next,
});

it('lights only the catchers that reach the goal from the live tally', () => {
  expect(winningCatchers(state())).toEqual([0, 3]);
  expect(winningCatchers(state({ target: 401 }))).toEqual([]);
  expect(winningCatchers(state({ banked: 250 }))).toEqual([0, 1, 2, 3]);
});

it('keeps landed PLONKS out of the last one’s catcher multiplier', () => {
  // 300 already landed: ×4 pays on the last PLONK's own 100 only.
  const tally = { chips: 400, multMilli: 1000, discCount: 2 };
  expect(winningCatchers(state({ tally, target: 700 }))).toEqual([0, 3]);
  expect(winningCatchers(state({ tally, target: 701 }))).toEqual([]);
});

it('applies the round tax, boss landing rules, jackpots and Hard Closing columns', () => {
  expect(winningCatchers(state({ taxMilli: 500 }))).toEqual([]);
  expect(winningCatchers(state({ rule: 'customsHouse', target: 160 }))).toEqual([0, 3]);
  expect(winningCatchers(state({ rule: 'customsHouse', target: 201 }))).toEqual([]);
  expect(winningCatchers(state({ rule: 'blank', target: 251 }))).toEqual([]);
  expect(winningCatchers(state({ jackpots: { 1: 250 } }))).toEqual([0, 1, 3]);
  expect(winningCatchers(state({ columns: [0, 1, 2, 4] }))).toEqual([3]);
});

it('slows near the catchers, and gives the speed back when the budget is spent', () => {
  const clock = createFinaleClock();
  expect(clock.update(0.1, false)).toBe(1);
  for (let i = 0; i < 10; i++) clock.update(0.1, true);
  expect(clock.update(0.1, true)).toBeCloseTo(FINALE_SPEED);
  for (let i = 0; i < 30; i++) clock.update(0.1, true);
  expect(clock.update(0.1, true)).toBe(1);
});
