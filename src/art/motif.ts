import type { StampId } from '../core/index.ts';

/** Profile of the metal surrounding a circular bore. The same cross sections
 * drive the machined bezels and the little diagrams in the book and shop. */
export type PegMotif = Exclude<StampId, 'nonEuclidean'>;
export type Die = PegMotif | 'broken';

interface DieSpec {
  metal: number;
  inlay: number;
  /** Outer radius at each polar angle, relative to the largest blank. */
  radius: (angle: number) => number;
  steps: number;
}

// The two brass indices switch from vertical to horizontal. A quarter turn
// leaves the copper housing on its diagonal even after the first payment.
export const ABSTRACT_TURN = Math.PI / 2;
const DIAGONAL = Math.PI / 4;
const square = (a: number) => 0.818 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));

export const DIES: Record<Die, DieSpec> = {
  // Brass instrument case with four clipped corners and a blued recess.
  euclidean: {
    metal: 0xf1d39a,
    inlay: 0x357da5,
    steps: 48,
    radius: (a) =>
      Math.min(
        square(a),
        0.986 / Math.max(Math.abs(Math.cos(a + DIAGONAL)), Math.abs(Math.sin(a + DIAGONAL))),
      ),
  },
  // A square copper collet indexed on the diagonal, with lightly rounded tips.
  abstract: {
    metal: 0xffb487,
    inlay: 0xb3562f,
    steps: 48,
    radius: (a) => Math.min(1, square(a + DIAGONAL)),
  },
  // A level oval. Its two short sides leave equal clearance for the rank teeth.
  surreal: {
    metal: 0xf6dea6,
    inlay: 0x27877c,
    steps: 48,
    radius: (a) => 1 / Math.hypot(Math.cos(a), Math.sin(a) / 0.842),
  },
  // A reeded coin edge.
  renaissance: {
    metal: 0xffdf8b,
    inlay: 0xd79b41,
    steps: 72,
    radius: (a) => 0.88 + 0.045 * Math.cos(12 * a),
  },
  // Matching upper and lower facets keep the purple setting balanced on both axes.
  fractal: {
    metal: 0xe0d3c9,
    inlay: 0x8062a2,
    steps: 48,
    radius: (a) =>
      Math.min(0.965, 0.845 / Math.cos(a - Math.round(a / (Math.PI / 3)) * (Math.PI / 3))),
  },
  minimalist: { metal: 0xf2efe2, inlay: 0xe8e6dc, steps: 40, radius: () => 0.904 },
  broken: { metal: 0xbac1c5, inlay: 0x4c5359, steps: 16, radius: () => 0.904 },
};

// Hits and score text need to read over glass even where the seated inlay is dark.
export const MOTIF_COLORS: Record<PegMotif, number> = {
  euclidean: 0x8dd2f5,
  abstract: 0xffa369,
  surreal: 0x77d7bd,
  renaissance: 0xe6c779,
  fractal: 0xb498d4,
  minimalist: 0xe8e4da,
};

/** A spent snap ring has two gaps cut through both the flange and the lining. */
export function dieArcs(die: Die): number[][] {
  const { steps } = DIES[die];
  const arc = (from: number, span: number) =>
    Array.from({ length: steps + 1 }, (_, i) => from + (span * i) / steps);
  if (die !== 'broken') return [arc(0, Math.PI * 2)];
  const start = Math.PI / 4 + 0.29;
  return [arc(start, Math.PI - 0.58), arc(start + Math.PI, Math.PI - 0.58)];
}
