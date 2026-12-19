import type { Die } from './motif.ts';

// Unroll each enamel channel into a strip. The first coordinate is degrees
// from the right, the second runs from the bore (0) to the metal lip (1).
// Both the cabinet texture and the printed diagrams use these same cuts.
type Cut = [degrees: number, across: number];
interface Inlay {
  colour: number;
  points: Cut[];
}

function repeat(count: number, ...marks: Inlay[]): Inlay[] {
  return Array.from({ length: count }, (_, i) =>
    marks.map(({ colour, points }) => ({
      colour,
      points: points.map(([a, v]): Cut => [a + (360 * i) / count, v]),
    })),
  ).flat();
}

function bar(colour: number, start: number, end: number, slant = 0): Inlay {
  return {
    colour,
    points: [
      [start, 0],
      [end, 0],
      [end + slant, 1],
      [start + slant, 1],
    ],
  };
}

function ribbon(colour: number, lower: number, upper: number, depth = 0): Inlay {
  const edge = (level: number): Cut[] =>
    Array.from({ length: 65 }, (_, i) => [
      (360 * i) / 64,
      level + depth * Math.sin((i * Math.PI) / 8),
    ]);
  return { colour, points: [...edge(lower), ...edge(upper).reverse()] };
}

export const INLAYS: Record<Die, Inlay[]> = {
  // Twin straight scales flanking each square corner.
  euclidean: repeat(4, bar(0xbaebff, 28, 38), bar(0xbaebff, 52, 62), bar(0x287fe0, 38, 52)),
  // Leave both copper pins on clear enamel as they turn through 90 degrees.
  abstract: repeat(8, bar(0x29171a, 10, 24, 10), bar(0xffad54, 24, 28, 10)),
  // A continuous pale vein through two shades of malachite.
  surreal: [ribbon(0x2ed4aa, 0.27, 0.72, 0.28), ribbon(0xb5ffe6, 0.5, 0.72, 0.28)],
  // A garnet lozenge in every other flute of the gold rim.
  renaissance: repeat(
    6,
    {
      colour: 0x68172a,
      points: [
        [-16, 0.59],
        [0, 0],
        [16, 0.59],
        [0, 1],
      ],
    },
    {
      colour: 0xf22844,
      points: [
        [-11, 0.59],
        [0, 0.17],
        [11, 0.59],
        [0, 0.91],
      ],
    },
  ),
  // Nested violet facets meet at each vertex of the hexagon.
  fractal: repeat(
    6,
    {
      colour: 0xbe82ff,
      points: [
        [4, 0],
        [20, 0],
        [30, 0.33],
        [40, 0],
        [56, 0],
        [30, 1],
      ],
    },
    {
      colour: 0xfceaff,
      points: [
        [16, 1],
        [30, 0.37],
        [44, 1],
      ],
    },
  ),
  minimalist: [ribbon(0x222731, 0.42, 0.72)],
  broken: [],
};
