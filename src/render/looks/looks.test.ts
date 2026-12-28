import type { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { Vector2 } from 'three';
import { describe, expect, it } from 'vitest';
import { createGradePass } from './gradePass.ts';
import { bakeGrade, dropTension, grade, GRADE_STATES, LUT_SIZE, type Rgb } from './grades.ts';
import { PALETTE } from '../palette.ts';

const scene = { light: [1, 0.94, 0.84], shade: [0.77, 0.87, 0.96] } as const;
const rgb = (hex: number): Rgb => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const hue = ([r, g, b]: Rgb): number => {
  const top = Math.max(r, g, b);
  const span = top - Math.min(r, g, b);
  const h = top === r ? (g - b) / span : top === g ? 2 + (b - r) / span : 4 + (r - g) / span;
  return (h * 60 + 360) % 360;
};
const turn = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

describe('the grade', () => {
  it.each(GRADE_STATES)('%s keeps the two faces their own colours', (state) => {
    for (const face of [rgb(PALETTE.cobalt), rgb(PALETTE.vermilion)]) {
      expect(turn(hue(grade(state, face, scene)), hue(face))).toBeLessThan(14);
    }
  });
  it.each(GRADE_STATES)('%s never darkens as its input brightens', (state) => {
    let last = -1;
    for (let i = 0; i <= 64; i++) {
      const v = i / 64;
      const [r, g, b] = grade(state, [v, v, v], scene);
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      expect(y).toBeGreaterThanOrEqual(last - 1e-9);
      last = y;
    }
  });
  it('cools and mutes under tension, and warms on a clear', () => {
    const stone: Rgb = [0.6, 0.58, 0.54];
    const warmth = (state: 'rest' | 'tense' | 'clear') => {
      const [r, , b] = grade(state, stone, scene);
      return r - b;
    };
    expect(warmth('tense')).toBeLessThan(warmth('rest'));
    expect(warmth('clear')).toBeGreaterThan(warmth('rest'));
  });
  it('bakes red across, blue by tile and green down', () => {
    const size = 4;
    const data = bakeGrade('rest', scene, size);
    const [r, g, b] = [3, 1, 2];
    const at = 4 * (g * size * size + b * size + r);
    const want = grade('rest', [1, 1 / 3, 2 / 3], scene);
    expect([...data.slice(at, at + 3)]).toEqual(want.map((v) => Math.round(v * 255)));
  });

  /** Reads a table the way the shader does: blended across red, green and blue. */
  const sample = (data: Uint8Array, size: number, colour: Rgb): number[] => {
    const at = colour.map((v) => v * (size - 1));
    const low = at.map((v) => Math.min(Math.floor(v), size - 2));
    const out = [0, 0, 0];
    for (let corner = 0; corner < 8; corner++) {
      const step = [corner & 1, (corner >> 1) & 1, corner >> 2];
      const weight = step.reduce((w, s, i) => {
        const f = at[i]! - low[i]!;
        return w * (s ? f : 1 - f);
      }, 1);
      const [r, g, b] = low.map((v, i) => v + step[i]!);
      const from = 4 * (g! * size * size + b! * size + r!);
      for (let i = 0; i < 3; i++) out[i]! += weight * data[from + i]!;
    }
    return out;
  };
  it.each(GRADE_STATES)('%s survives its small table', (state) => {
    const data = bakeGrade(state, scene);
    let worst = 0;
    let total = 0;
    let count = 0;
    for (let r = 0; r <= 1; r += 0.071)
      for (let g = 0; g <= 1; g += 0.067)
        for (let b = 0; b <= 1; b += 0.073) {
          const want = grade(state, [r, g, b], scene);
          sample(data, LUT_SIZE, [r, g, b]).forEach((v, i) => {
            const off = Math.abs(v - want[i as 0 | 1 | 2] * 255);
            worst = Math.max(worst, off);
            total += off;
            count++;
          });
        }
    expect(worst).toBeLessThan(8);
    expect(total / count).toBeLessThan(0.5);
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

describe('the grade in the final pass', () => {
  it('eases into tension, stays out of a replay, and picks up where the round stands', () => {
    const pass = {
      uniforms: {} as Record<string, { value: unknown }>,
      material: { fragmentShader: 'void main() {\n}', needsUpdate: false },
    };
    const grade = createGradePass(pass as unknown as OutputPass);
    const mixes = pass.uniforms['gradeMix']!.value as Vector2;
    const run = (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) grade.update(1 / 60);
    };
    expect(pass.material.fragmentShader).toContain('graded(gl_FragColor.rgb)');
    grade.setTension(1);
    run(0.2);
    expect(mixes.x).toBeGreaterThan(0.1);
    expect(mixes.x).toBeLessThan(0.9);
    run(3);
    expect(mixes.x).toBe(1);
    grade.setResting(true);
    run(1);
    expect(mixes.toArray()).toEqual([0, 0]);
    grade.setResting(false);
    expect(mixes.x).toBe(1);
  });
});
