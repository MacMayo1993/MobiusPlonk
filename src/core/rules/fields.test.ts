import { describe, expect, it } from 'vitest';
import { buildPegs, STARTER_CABINET as cabinet } from '../cabinet.ts';
import { PARTS } from '../content/parts.ts';
import { FACING_VECTORS } from '../facing.ts';
import { fieldStrength, seamMagnetArrow } from './fields.ts';
import { PART_BEHAVIOURS } from './parts.ts';

const vane = PART_BEHAVIOURS.vaneMagnet.field!;
const right = FACING_VECTORS[2]!;

describe('field reach', () => {
  it('a Vane Magnet pulls, from the cone ahead of its arrow', () => {
    expect(vane.kind).toBe('pull');
    const { fieldRadius, innerRadius } = PARTS.vaneMagnet.params;
    const mid = (innerRadius + fieldRadius) / 2;
    expect(fieldStrength(vane, right, mid, 0)).toBeGreaterThan(0);
    expect(fieldStrength(vane, right, -mid, 0)).toBe(0);
    expect(fieldStrength(vane, right, 0, mid)).toBe(0);
    expect(fieldStrength(vane, right, fieldRadius, 0)).toBe(0);
  });

  it('acts all round the peg inside the capture radius, strongest near the peg', () => {
    const r = PARTS.vaneMagnet.params.innerRadius - 1;
    for (const [dx, dy] of [
      [r, 0],
      [-r, 0],
      [0, r],
      [0, -r],
    ] as const)
      expect(fieldStrength(vane, right, dx, dy)).toBeGreaterThan(0);
    expect(fieldStrength(vane, right, 10, 0)).toBeGreaterThan(fieldStrength(vane, right, 80, 0));
  });

  it('a Seam Magnet opens its cone toward the centre', () => {
    const pegs = buildPegs(cabinet);
    const left = pegs.find((p) => p.col === 0)!;
    const last = pegs.filter((p) => p.row === left.row).at(-1)!;
    expect(seamMagnetArrow(cabinet, left).x).toBe(1);
    expect(seamMagnetArrow(cabinet, last).x).toBe(-1);
    const seam = PART_BEHAVIOURS.seamMagnet.field!;
    expect(fieldStrength(seam, seamMagnetArrow(cabinet, left), 80, 0)).toBeGreaterThan(0);
    expect(fieldStrength(seam, seamMagnetArrow(cabinet, left), -80, 0)).toBe(0);
  });
});
