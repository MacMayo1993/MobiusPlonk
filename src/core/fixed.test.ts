import { describe, expect, it } from 'vitest';
import { formatMilli, mulMilli, roundHalfUp } from './fixed.ts';

describe('fixed', () => {
  it('rounds halves up', () => {
    expect(roundHalfUp(220.5)).toBe(221);
    expect(roundHalfUp(220.49)).toBe(220);
    expect(roundHalfUp(0)).toBe(0);
  });

  it('multiplies by a milli factor with half-up rounding', () => {
    expect(mulMilli(64, 3450)).toBe(221); // 220.8
    expect(mulMilli(221, 500)).toBe(111); // 110.5
    expect(mulMilli(1550, 2000)).toBe(3100);
    expect(mulMilli(1000, 1500)).toBe(1500);
  });

  it('formats milli values', () => {
    expect(formatMilli(3450)).toBe('3.45');
    expect(formatMilli(1000)).toBe('1.00');
  });
});
