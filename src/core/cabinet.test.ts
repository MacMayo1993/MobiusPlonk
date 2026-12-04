import { describe, expect, it } from 'vitest';
import {
  binIndexAt,
  buildPegs,
  chuteX,
  railGap,
  seamExit,
  STARTER_CABINET as cab,
} from './cabinet.ts';

describe('starter cabinet', () => {
  const pegs = buildPegs(cab);

  it('has six chutes, seven rows and 45 pegs, like the prototype', () => {
    expect(pegs).toHaveLength(45);
    expect(cab.rows.map((r) => r.count)).toEqual([6, 7, 6, 7, 6, 7, 6]);
    expect(pegs[0]).toMatchObject({ id: 0, row: 0, col: 0, x: 105, y: 148 });
  });

  it('places the starter Mint and Furnace where the prototype does', () => {
    const at = (row: number, col: number) => pegs.find((p) => p.row === row && p.col === col);
    expect(at(2, 1)?.id).toBe(14);
    expect(at(2, 4)?.id).toBe(17);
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
    const sevenPegRow = cab.rows[1]!;
    expect(railGap(cab, sevenPegRow)).toBe(15);
    expect(railGap(cab, sevenPegRow)).toBeLessThan(cab.discRadius * 2);
  });
});
