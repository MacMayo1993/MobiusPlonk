import { expect, it } from 'vitest';
import { ROUNDS } from '../core/index.ts';
import { cabinetFinish, finishPalette } from './cabinetFinish.ts';

it('changes the cabinet only at each new finish and saves the eclipse for the last round', () => {
  expect(ROUNDS.map((_, i) => cabinetFinish(i + 1))).toEqual([
    'brass',
    'brass',
    'brass',
    'copper',
    'copper',
    'copper',
    'lapis',
    'lapis',
    'lapis',
    'eclipse',
  ]);
});

it('keeps the Endless hardware through repeated paintings and restores the original on restart', () => {
  const first = finishPalette(1);
  const endless = finishPalette(ROUNDS.length + 1);
  expect(cabinetFinish(ROUNDS.length + 1)).toBe('endless');
  expect(finishPalette(ROUNDS.length * 3)).toBe(endless);
  expect(endless.metal).not.toBe(first.metal);
  expect(finishPalette(1)).toBe(first);
});
