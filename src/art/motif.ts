import type { StampId } from '../core/index.ts';

/** The same dies cut the 3D socket collars and print their silhouettes on paper.
 * Coordinates are in hundredths of the outer radius, with +y towards the top rail. */
export type PegMotif = Exclude<StampId, 'nonEuclidean'>;
export type Die = PegMotif | 'broken';
type Point = [number, number];
interface Piece {
  outline: Point[];
  hole?: Point[];
}

function repeat(n: number, outline: Point[], offset = 0): Piece[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n + offset;
    const c = Math.cos(a),
      s = Math.sin(a);
    return { outline: outline.map(([x, y]) => [x * c - y * s, x * s + y * c]) };
  });
}

function arc(radius: number, gap = 0): Point[] {
  const count = gap ? 14 : 28;
  return Array.from({ length: count }, (_, i) => {
    const a = gap ? gap + ((Math.PI - 2 * gap) * i) / (count - 1) : (2 * Math.PI * i) / count;
    return [radius * Math.cos(a), radius * Math.sin(a)];
  });
}

// The twisted lobes need open counters even with a jewel fitted over the centre.
const lobe: Point[] = [
  [-6, 38],
  [13, 61],
  [30, 69],
  [47, 70],
  [65, 63],
  [79, 49],
  [87, 30],
  [88, 10],
  [81, -10],
  [70, -23],
  [51, -33],
  [32, -31],
  [26, -15],
  [47, -12],
  [59, -3],
  [64, 12],
  [60, 27],
  [49, 36],
  [36, 37],
  [19, 26],
];

export const DIES: Record<Die, Piece[]> = {
  euclidean: repeat(4, [
    [-24, 35],
    [-24, 87],
    [-20, 91],
    [20, 91],
    [24, 87],
    [24, 35],
  ]),
  abstract: repeat(
    4,
    [
      [-14, 35],
      [-26, 71],
      [-25, 90],
      [0, 79],
      [25, 90],
      [26, 71],
      [14, 35],
    ],
    Math.PI / 4,
  ),
  surreal: repeat(2, lobe),
  renaissance: [
    {
      outline: [
        [-65, -37],
        [-77, 48],
        [-46, 25],
        [-40, 72],
        [-18, 48],
        [0, 91],
        [18, 48],
        [40, 72],
        [46, 25],
        [77, 48],
        [65, -37],
        [34, -37],
        [34, 31],
        [-34, 31],
        [-34, -37],
      ],
    },
    {
      outline: [
        [-62, -46],
        [62, -46],
        [57, -65],
        [0, -84],
        [-57, -65],
      ],
    },
  ],
  fractal: repeat(3, [
    [0, 96],
    [-40, 36],
    [-17, 36],
    [0, 56],
    [17, 36],
    [40, 36],
  ]),
  minimalist: [{ outline: arc(91), hole: arc(75) }],
  broken: repeat(2, [...arc(91, 0.35), ...arc(75, 0.35).reverse()], Math.PI / 4),
};

/** The forked multiplication sign becomes an addition sign after the first payment. */
export const ABSTRACT_TURN = Math.PI / 4;

export const MOTIF_COLORS: Record<PegMotif, number> = {
  euclidean: 0x62caff,
  surreal: 0xfe78b2,
  abstract: 0xff8736,
  renaissance: 0xf7c443,
  fractal: 0xb48aff,
  minimalist: 0xe8e4da,
};
