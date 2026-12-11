import { describe, expect, it } from 'vitest';
import {
  binIndexAt,
  buildPegs,
  chuteX,
  PROTOTYPE_CABINET,
  railGap,
  pegContactDistance,
  pegRingRadius,
  seamExit,
  STARTER_CABINET as cab,
} from './cabinet.ts';

describe('starter cabinet', () => {
  const pegs = buildPegs(cab);

  it('has six chutes and eleven staggered rows (72 pegs) between the top and bottom launch slits', () => {
    expect(pegs).toHaveLength(72);
    expect(cab.rows.map((r) => r.count)).toEqual([7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7]);
    expect(pegs[0]).toMatchObject({ id: 0, row: 0, col: 0, x: 72.5, y: 120 });
    expect(buildPegs(PROTOTYPE_CABINET)).toHaveLength(45);
    expect(cab.rows[0]!.y - cab.topBins!.bottom).toBe(cab.binTop - cab.rows.at(-1)!.y);
  });

  it('uses the reduced visible rim and leaves an open lane even for a ranked Heavy Coin', () => {
    expect(cab.discRadius).toBe(24.375 * 0.85);
    expect(pegContactDistance(cab)).toBe(cab.discRadius + pegRingRadius(cab));
    const heavy = { ...cab, discRadius: cab.discRadius * 1.3 };
    const gap = Math.hypot(55, 32.5);
    expect(pegContactDistance(heavy)).toBeGreaterThan(pegContactDistance(cab));
    expect((pegContactDistance(heavy) + 0.5) * 2).toBeLessThan(gap);
  });

  it('places the starter Mint and Furnace on the upper-mid 6-peg row', () => {
    const at = (row: number, col: number) => pegs.find((p) => p.row === row && p.col === col);
    expect(at(3, 1)?.id).toBe(21);
    expect(at(3, 4)?.id).toBe(24);
  });

  it('centres chutes and bins between the rails', () => {
    expect(chuteX(cab, 0)).toBeCloseTo(88.33, 2);
    expect(binIndexAt(cab, chuteX(cab, 3))).toBe(3);
    expect(binIndexAt(cab, -100)).toBe(0);
    expect(binIndexAt(cab, 9999)).toBe(5);
  });

  it('wraps at the same height through the seam', () => {
    expect(seamExit(cab, 'left', 300)).toEqual({ side: 'right', y: 300 });
  });

  it('documents the 7-peg rows trapping discs at the rail (see docs/architecture.md)', () => {
    const sevenPegRow = cab.rows[0]!;
    expect(railGap(cab, sevenPegRow)).toBe(15);
    expect(railGap(cab, sevenPegRow)).toBeLessThan(cab.discRadius * 2);
  });
});
