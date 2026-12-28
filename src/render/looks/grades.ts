import type { Look } from './catalogue.ts';

/**
 * Colour grades as plain functions of display colour, baked into lookup tables. The shader only
 * reads the table, so a grade costs the same whatever it does, and it can be tested without a GPU.
 */
export type Rgb = readonly [number, number, number];
export type GradeId = NonNullable<Look['grade']>;

/** `rest` in play, `tense` on the last PLÖNKs with the goal unmet, `clear` as a round clears. */
export const GRADE_STATES = ['rest', 'tense', 'clear'] as const;
export type GradeState = (typeof GRADE_STATES)[number];

/** What a painting lends the grade: the colour of its light and of its sky. */
export interface SceneTint {
  readonly light: Rgb;
  readonly shade: Rgb;
}

/** Entries along each side of a table. */
export const LUT_SIZE = 32;

const clamp = (n: number): number => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const step = (from: number, to: number, x: number): number => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const luma = ([r, g, b]: Rgb): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const each = (c: Rgb, f: (value: number, channel: 0 | 1 | 2) => number): Rgb => [
  f(c[0], 0),
  f(c[1], 1),
  f(c[2], 2),
];

/**
 * How far a colour is from grey. Cobalt and vermilion tell the player which face is up, so tints
 * fall away as this rises: a grade colours the stone, brass and sky, not the faces.
 */
export function chroma([r, g, b]: Rgb): number {
  return Math.max(r, g, b) - Math.min(r, g, b);
}

/** Tint without changing brightness: `ink` split about its own grey. */
function tint(c: Rgb, ink: Rgb, amount: number): Rgb {
  const grey = luma(ink);
  const free = amount * (1 - step(0.16, 0.42, chroma(c)));
  return each(c, (v, i) => v + (ink[i] - grey) * free);
}

/** A film curve about mid grey; 0 leaves the colour alone. Black and white stay put. */
function contrast(c: Rgb, amount: number): Rgb {
  return each(c, (v) => mix(v, v * v * (3 - 2 * v), amount));
}

function saturate(c: Rgb, amount: number): Rgb {
  const grey = luma(c);
  return each(c, (v) => grey + (v - grey) * amount);
}

function splitTone(c: Rgb, shade: Rgb, light: Rgb, low: number, high: number): Rgb {
  const y = luma(c);
  return tint(tint(c, shade, low * (1 - step(0.05, 0.6, y))), light, high * step(0.35, 0.95, y));
}

const COOL: Rgb = [0.3, 0.52, 0.72];
const GOLD: Rgb = [1, 0.8, 0.46];
const TEAL: Rgb = [0.1, 0.42, 0.5];
const BRASS: Rgb = [1, 0.76, 0.42];
const CREAM: Rgb = [1, 0.92, 0.76];

const LOOKS: Record<GradeId, (c: Rgb, scene: SceneTint) => Rgb> = {
  gallery: (c, scene) =>
    splitTone(saturate(contrast(c, 0.22), 1.04), scene.shade, scene.light, 0.2, 0.2),
  technicolor: (c) => {
    // Each dye takes a little from the other two records, which is what deepens a primary.
    const strip = each(c, (v, i) => {
      const others = (c[(i + 1) % 3]! + c[(i + 2) % 3]!) / 2;
      return v + (v - others) * 0.24;
    });
    return tint(contrast(strip, 0.42), CREAM, 0.24 * step(0.6, 1, luma(c)));
  },
  nocturne: (c) => {
    const y = luma(c);
    const dimmed = each(c, (v) => v * mix(0.68, 0.98, step(0.1, 0.9, y)));
    return splitTone(saturate(contrast(dimmed, 0.4), 0.9), TEAL, BRASS, 0.3, 0.36);
  },
};

/** The game's state sits on top of the grade, so every grade answers it the same way. */
const STATES: Record<GradeState, (c: Rgb) => Rgb> = {
  rest: (c) => c,
  // Faces keep more of their colour than the room does.
  tense: (c) =>
    tint(contrast(saturate(c, mix(0.5, 0.92, step(0.16, 0.42, chroma(c)))), 0.3), COOL, 0.26),
  clear: (c) =>
    tint(
      each(c, (v) => v + 0.07 * v * (1 - v) * 4),
      GOLD,
      0.34,
    ),
};

export function grade(id: GradeId, state: GradeState, colour: Rgb, scene: SceneTint): Rgb {
  return each(STATES[state](each(LOOKS[id](colour, scene), clamp)), clamp);
}

/**
 * One state's table as a strip: `LUT_SIZE` tiles of red across and green down, one per step of
 * blue. A strip needs no 3D textures, which the final pass's GLSL can't sample.
 */
export function bakeGrade(
  id: GradeId,
  state: GradeState,
  scene: SceneTint,
  size = LUT_SIZE,
): Uint8Array {
  const data = new Uint8Array(size * size * size * 4);
  const top = size - 1;
  for (let g = 0; g < size; g++)
    for (let b = 0; b < size; b++)
      for (let r = 0; r < size; r++) {
        const at = 4 * (g * size * size + b * size + r);
        const out = grade(id, state, [r / top, g / top, b / top], scene);
        for (let i = 0; i < 3; i++) data[at + i] = Math.round(out[i as 0 | 1 | 2] * 255);
        data[at + 3] = 255;
      }
  return data;
}

/**
 * How tense the round is, while its goal is unmet: full on the last drop, and some on the one
 * before. A round's opening drop is never tense, however few drops the round has.
 */
export function dropTension(left: number, total: number, score: number, goal: number): number {
  if (score >= goal || left > 2 || left >= total) return 0;
  return left === 2 ? 0.45 : 1;
}
