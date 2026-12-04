import { describe, expect, it } from 'vitest';
import { createRng, deriveSeed } from './rng.ts';

describe('rng', () => {
  it('matches golden values (changing these changes every seeded outcome)', () => {
    const r = createRng(12345);
    expect([r.nextU32(), r.nextU32(), r.nextU32()]).toEqual([2345461488, 1344865159, 2974739204]);
    expect(deriveSeed(12345, 'drop', 1, 0)).toBe(3161161272);
    expect(deriveSeed(12345, 'drop', 1, 1)).toBe(1570885667);
    expect(deriveSeed(12345, 'shop', 1, 0)).toBe(3435740692);
  });

  it('repeats for the same seed', () => {
    const a = createRng(7);
    const b = createRng(7);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('derives distinct streams for distinct paths', () => {
    const seeds = new Set<number>();
    for (let round = 1; round <= 5; round++) {
      for (let drop = 0; drop < 6; drop++) seeds.add(deriveSeed(99, 'drop', round, drop));
      seeds.add(deriveSeed(99, 'draft', round));
      seeds.add(deriveSeed(99, 'shop', round, 0));
    }
    expect(seeds.size).toBe(5 * 6 + 5 + 5);
    expect(deriveSeed(1, 'a', 1)).not.toBe(deriveSeed(1, 'a1'));
  });

  it('produces values in range with a sane mean', () => {
    const r = createRng(2026);
    let sum = 0;
    for (let i = 0; i < 20000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      sum += v;
    }
    expect(sum / 20000).toBeCloseTo(0.5, 1);
  });

  it('shuffles without losing items', () => {
    const items = [1, 2, 3, 4, 5, 6];
    expect(createRng(3).shuffle(items).sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
