import { describe, expect, it } from 'vitest';
import { formatLook, parseLook, PLAIN, SUGGESTED, TECHNIQUE_IDS, variantsOf } from './catalogue.ts';
import { bakeGrade, dropTension, grade, GRADE_STATES, type GradeId, type Rgb } from './grades.ts';
import { PALETTE } from '../palette.ts';

const scene = { light: [1, 0.94, 0.84], shade: [0.77, 0.87, 0.96] } as const;
const ids = variantsOf('grade') as GradeId[];
const rgb = (hex: number): Rgb => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const hue = ([r, g, b]: Rgb): number => {
  const top = Math.max(r, g, b);
  const span = top - Math.min(r, g, b);
  const h = top === r ? (g - b) / span : top === g ? 2 + (b - r) / span : 4 + (r - g) / span;
  return (h * 60 + 360) % 360;
};
const turn = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

describe('the catalogue', () => {
  it('offers three designs for each of five techniques', () => {
    expect(TECHNIQUE_IDS).toHaveLength(5);
    for (const id of TECHNIQUE_IDS) expect(variantsOf(id)).toHaveLength(3);
  });
  it('reads back every look it writes', () => {
    for (const look of [PLAIN, SUGGESTED]) expect(parseLook(formatLook(look))).toEqual(look);
    expect(formatLook(PLAIN)).toBe('');
  });
  it('drops unknown techniques and variants', () => {
    expect(parseLook('coat:mud,bloom:lots,grade:nocturne,,x')).toEqual({
      ...PLAIN,
      grade: 'nocturne',
    });
    expect(parseLook(null)).toEqual(PLAIN);
  });
});

describe('the grades', () => {
  const cases = ids.flatMap((id) => GRADE_STATES.map((state) => [id, state] as const));
  it.each(cases)('%s/%s keeps the two faces their own colours', (id, state) => {
    for (const face of [rgb(PALETTE.cobalt), rgb(PALETTE.vermilion)]) {
      expect(turn(hue(grade(id, state, face, scene)), hue(face))).toBeLessThan(14);
    }
  });
  it.each(cases)('%s/%s never darkens as its input brightens', (id, state) => {
    let last = -1;
    for (let i = 0; i <= 64; i++) {
      const v = i / 64;
      const [r, g, b] = grade(id, state, [v, v, v], scene);
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      expect(y).toBeGreaterThanOrEqual(last - 1e-9);
      last = y;
    }
  });
  it.each(ids)('%s cools and mutes under tension, and warms on a clear', (id) => {
    const stone: Rgb = [0.6, 0.58, 0.54];
    const warmth = (state: 'rest' | 'tense' | 'clear') => {
      const [r, , b] = grade(id, state, stone, scene);
      return r - b;
    };
    expect(warmth('tense')).toBeLessThan(warmth('rest'));
    expect(warmth('clear')).toBeGreaterThan(warmth('rest'));
  });
  it('bakes red across, blue by tile and green down', () => {
    const size = 4;
    const data = bakeGrade('gallery', 'rest', scene, size);
    const [r, g, b] = [3, 1, 2];
    const at = 4 * (g * size * size + b * size + r);
    const want = grade('gallery', 'rest', [1, 1 / 3, 2 / 3], scene);
    expect([...data.slice(at, at + 3)]).toEqual(want.map((v) => Math.round(v * 255)));
  });
});

describe('tension', () => {
  const over = (total: number) =>
    Array.from({ length: total }, (_, i) => dropTension(total - i, total, 0, 100));
  it('rises on the last two drops, but never on the opening one', () => {
    expect(over(4)).toEqual([0, 0, 0.45, 1]);
    expect(over(2)).toEqual([0, 1]);
    expect(over(1)).toEqual([0]);
  });
  it('lets go once the goal is met, and away from a round', () => {
    expect(dropTension(1, 4, 100, 100)).toBe(0);
    expect(dropTension(0, 0, 0, 0)).toBe(0);
  });
});
