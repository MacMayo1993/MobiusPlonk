/**
 * Fixed-point helpers for scoring.
 *
 * The multiplier is stored as an integer number of thousandths ("milli"), so 1.55 is 1550.
 * Chips and cash are plain integers. Every rounding in the rules goes through this file and
 * rounds half up, as the design document specifies.
 */

/** A multiplier of exactly 1, in thousandths. */
export const MILLI = 1000;

/** Round a non-negative number to the nearest integer, halves going up. */
export function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}

/**
 * Multiply an integer by a milli factor and round half up: `mulMilli(64, 3450)` is 221.
 * Exact while `value * milli` stays below 2^53.
 */
export function mulMilli(value: number, milli: number): number {
  return Math.floor((value * milli + MILLI / 2) / MILLI);
}

/** Format a milli value for display, e.g. 3450 -> "3.45". */
export function formatMilli(milli: number, digits = 2): string {
  return (milli / MILLI).toFixed(digits);
}
