/**
 * Cabinet geometry: the board a Contract is played on, as data.
 *
 * Units are the prototype's: its cabinet is 600 wide and 680 tall, x grows right and y grows
 * down. Keeping those units means numbers in the design document ("adjacent means within 88")
 * and in the prototype apply unchanged.
 */

import type { PartId } from './content/parts.ts';

export type BinEffect =
  | { readonly kind: 'mult'; readonly factorMilli: number }
  | { readonly kind: 'chips'; readonly chips: number }
  | { readonly kind: 'cash'; readonly cash: number };

export interface BinSpec {
  readonly label: string;
  readonly effect: BinEffect;
  /** Centre bins pay the crossing bonus to discs that physically crossed. */
  readonly centre: boolean;
}

export interface PegRowSpec {
  readonly y: number;
  readonly count: number;
  /** Distance between the first and last peg centres in the row. */
  readonly span: number;
}

/** How a disc leaving through one rail re-enters through the other. */
export type SeamSpec =
  /** Re-enter at the same height (the starting cabinet). */
  | { readonly kind: 'sameHeight' }
  /** Re-enter shifted by `dy` (a later cabinet with offset rail exits). */
  | { readonly kind: 'offset'; readonly dy: number }
  /** The rails join without the half-twist: same height, same face. */
  | { readonly kind: 'untwisted' };

export interface Cabinet {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  /** x of the inner face of each brass rail. */
  readonly railLeft: number;
  readonly railRight: number;
  /** y where discs are released. */
  readonly launchY: number;
  readonly binTop: number;
  readonly binBottom: number;
  readonly discRadius: number;
  readonly pegRadius: number;
  readonly chutes: number;
  readonly rows: readonly PegRowSpec[];
  readonly bins: readonly BinSpec[];
  readonly seam: SeamSpec;
  /**
   * When true, gravity follows the visible face: cobalt discs fall, vermilion discs rise.
   * A crossing or an Inverter flip turns a falling disc into a rising one. Requires `topBins`.
   */
  readonly gravityFollowsFace: boolean;
  /** Bins along the top edge that catch rising discs. Same count as `bins`. */
  readonly topBins: {
    readonly top: number;
    readonly bottom: number;
    readonly bins: readonly BinSpec[];
  } | null;
  /**
   * A column with no floor at either end. The first time a disc reaches it, the disc leaves and
   * comes back in at the other end of the same column, on the same face. After that the column
   * catches that disc like any other. Requires `topBins`.
   */
  readonly openColumn?: number;
  /** Parts installed when a Contract starts. */
  readonly starterParts: readonly {
    readonly row: number;
    readonly col: number;
    readonly part: PartId;
  }[];
}

export interface Peg {
  /** Row-major index; stable for a cabinet and used to order simultaneous events. */
  readonly id: number;
  readonly row: number;
  readonly col: number;
  readonly x: number;
  readonly y: number;
}

export type Side = 'left' | 'right';

const PROTOTYPE_BINS: readonly BinSpec[] = [
  { label: '×1.5', effect: { kind: 'mult', factorMilli: 1500 }, centre: false },
  { label: '+40', effect: { kind: 'chips', chips: 40 }, centre: false },
  { label: '$3', effect: { kind: 'cash', cash: 3 }, centre: true },
  { label: '×2.0', effect: { kind: 'mult', factorMilli: 2000 }, centre: true },
  { label: '+40', effect: { kind: 'chips', chips: 40 }, centre: false },
  { label: '×1.5', effect: { kind: 'mult', factorMilli: 1500 }, centre: false },
];

const BOTTOM_BINS: readonly BinSpec[] = [
  ...PROTOTYPE_BINS.slice(0, -1),
  { label: '×4.0', effect: { kind: 'mult', factorMilli: 4000 }, centre: false },
];

/** Alternating rows of 6 and 7 pegs, 62 apart, from y = 148 (prototype layout). */
const pegRows = (count: number): PegRowSpec[] =>
  Array.from({ length: count }, (_, r) =>
    r % 2 === 0
      ? { y: 148 + r * 62, count: 6, span: 390 }
      : { y: 148 + r * 62, count: 7, span: 455 },
  );

/**
 * Eleven staggered rows (7-6-7…-6-7, 72 pegs) spanning y = 120..670 (55 apart), using the
 * headroom freed by the top and bottom brass launch slits.
 */
const starterPegRows = (): PegRowSpec[] =>
  Array.from({ length: 11 }, (_, r) =>
    r % 2 === 0
      ? { y: 120 + r * 55, count: 7, span: 455 }
      : { y: 120 + r * 55, count: 6, span: 390 },
  );

/**
 * The starting cabinet: eleven staggered rows (72 pegs, 7-6-7…-6-7) with top and bottom launch
 * slits just inside the bin lips, and gravity following the face. Rising (vermilion) discs land
 * in a top row of bins, the bottom row mirrored left to right.
 */
export const STARTER_CABINET: Cabinet = {
  id: 'starter',
  width: 600,
  height: 790,
  railLeft: 46,
  railRight: 554,
  launchY: 88,
  binTop: 714,
  binBottom: 778,
  // The former visible radius was 24.375. Use the same rim for drawing and collisions.
  discRadius: 24.375 * 0.85,
  pegRadius: 11.5,
  chutes: 6,
  rows: starterPegRows(),
  bins: BOTTOM_BINS,
  seam: { kind: 'sameHeight' },
  gravityFollowsFace: true,
  topBins: { top: 12, bottom: 76, bins: [...BOTTOM_BINS].reverse() },
  starterParts: [
    { row: 3, col: 1, part: 'mint' },
    { row: 3, col: 4, part: 'furnace' },
  ],
};

/** The original socket coordinates and catchers from the last 58-peg release. */
export const LEGACY_STARTER_CABINET: Cabinet = {
  ...STARTER_CABINET,
  id: 'starter-58',
  height: 804,
  launchY: 96,
  binTop: 712,
  binBottom: 780,
  rows: pegRows(9),
  topBins: { top: 12, bottom: 80, bins: [...BOTTOM_BINS].reverse() },
  starterParts: [
    { row: 2, col: 1, part: 'mint' },
    { row: 2, col: 4, part: 'furnace' },
  ],
};

/** Earlier 58-peg releases used the same sockets with the original final catcher. */
export const EARLY_LEGACY_STARTER_CABINET: Cabinet = {
  ...LEGACY_STARTER_CABINET,
  id: 'starter-58-classic',
  bins: PROTOTYPE_BINS,
  topBins: { top: 12, bottom: 80, bins: [...PROTOTYPE_BINS].reverse() },
};

/**
 * The prototype exactly: seven rows, 680 tall, gravity always down and no top bins. Kept for
 * comparing the port against prototype/harness.mjs and for balance comparisons.
 */
export const PROTOTYPE_CABINET: Cabinet = {
  ...STARTER_CABINET,
  id: 'prototype',
  discRadius: 13.5,
  bins: PROTOTYPE_BINS,
  height: 680,
  launchY: 96,
  binTop: 588,
  binBottom: 656,
  rows: pegRows(7),
  gravityFollowsFace: false,
  topBins: null,
  starterParts: [
    { row: 2, col: 1, part: 'mint' },
    { row: 2, col: 4, part: 'furnace' },
  ],
};

/** The first board with its rails joined straight: a crossing keeps the disc's face. */
export const CYLINDER_CABINET: Cabinet = {
  ...STARTER_CABINET,
  id: 'cylinder',
  seam: { kind: 'untwisted' },
};

/** The first board with one column joined end to end as well as rail to rail. */
export const KLEIN_CABINET: Cabinet = {
  ...STARTER_CABINET,
  id: 'klein',
  openColumn: 1,
};

/** Rails that turn a disc over. */
export const twistedRails = (cabinet: Cabinet): boolean => cabinet.seam.kind !== 'untwisted';

/** Boards whose sockets sit in the same places, so a part fits one as it fits the other. */
export const sameSockets = (a: Cabinet, b: Cabinet): boolean =>
  a.rows.length === b.rows.length &&
  a.rows.every((row, i) => {
    const other = b.rows[i]!;
    return row.y === other.y && row.count === other.count && row.span === other.span;
  });

/** The glass lip compresses on impact. The solid contact is the centreline of its torus. */
export function pegCapRadius(cabinet: Cabinet): number {
  return cabinet.pegRadius - 2;
}

export function pegRingRadius(cabinet: Cabinet): number {
  return pegCapRadius(cabinet) * 0.74;
}

export function pegContactDistance(cabinet: Cabinet): number {
  if (cabinet.id === 'prototype') return cabinet.discRadius + cabinet.pegRadius;
  // At the tightest stagger (32.5 across, 55 down) the half-gap is 31.94.
  // Let a Heavy Coin compress the ring further so separation slop cannot plug the gap.
  return Math.min(31, cabinet.discRadius + pegRingRadius(cabinet));
}

/** Peg positions, centred horizontally in the cabinet. */
export function buildPegs(cabinet: Cabinet): Peg[] {
  const pegs: Peg[] = [];
  cabinet.rows.forEach((row, r) => {
    const startX = (cabinet.width - row.span) / 2;
    const dx = row.count > 1 ? row.span / (row.count - 1) : 0;
    for (let c = 0; c < row.count; c++) {
      pegs.push({ id: pegs.length, row: r, col: c, x: startX + c * dx, y: row.y });
    }
  });
  return pegs;
}

export function playWidth(cabinet: Cabinet): number {
  return cabinet.railRight - cabinet.railLeft;
}

/** Mouth of the cabinet where a free chip starts on its current face. */
export function launchHeight(cabinet: Cabinet, face: 0 | 1): number {
  return face === 1 && cabinet.gravityFollowsFace && cabinet.topBins
    ? cabinet.binTop - (isLegacyStarter(cabinet.id) ? cabinet.discRadius * 1.5 : 12)
    : cabinet.launchY;
}

/** x of the centre of chute `index` (0 = leftmost). */
export function chuteX(cabinet: Cabinet, index: number): number {
  return cabinet.railLeft + (index + 0.5) * (playWidth(cabinet) / cabinet.chutes);
}

/** Bin index under x, clamped to the cabinet. Top and bottom rows share columns. */
export function binIndexAt(cabinet: Cabinet, x: number): number {
  const i = Math.floor((x - cabinet.railLeft) / (playWidth(cabinet) / cabinet.bins.length));
  return Math.max(0, Math.min(cabinet.bins.length - 1, i));
}

/** Nearest bottom chips bin by horizontal distance. Ties go left. */
export function jackpotBin(cabinet: Cabinet, x: number): number | null {
  const width = playWidth(cabinet) / cabinet.bins.length;
  let nearest: number | null = null;
  let distance = Infinity;
  cabinet.bins.forEach((bin, i) => {
    const dx = Math.abs(x - (cabinet.railLeft + (i + 0.5) * width));
    if (bin.effect.kind === 'chips' && dx < distance) {
      distance = dx;
      nearest = i;
    }
  });
  return nearest;
}

/** Where a disc that left through `side` at height `y` comes back in. */
export function seamExit(cabinet: Cabinet, side: Side, y: number): { side: Side; y: number } {
  const entry: Side = side === 'left' ? 'right' : 'left';
  return { side: entry, y: cabinet.seam.kind === 'offset' ? y + cabinet.seam.dy : y };
}

/** Free space between a row's outermost pegs and the rails. Below a disc diameter, discs cannot fall past. */
export function railGap(cabinet: Cabinet, row: PegRowSpec): number {
  return (cabinet.width - row.span) / 2 - cabinet.railLeft - cabinet.pegRadius;
}

/** Cabinets by id, so a saved run can name its board. */
const isLegacyStarter = (id: string) =>
  id === LEGACY_STARTER_CABINET.id || id === EARLY_LEGACY_STARTER_CABINET.id;

const CABINETS: Readonly<Record<string, Cabinet>> = {
  [STARTER_CABINET.id]: STARTER_CABINET,
  [LEGACY_STARTER_CABINET.id]: LEGACY_STARTER_CABINET,
  [EARLY_LEGACY_STARTER_CABINET.id]: EARLY_LEGACY_STARTER_CABINET,
  [PROTOTYPE_CABINET.id]: PROTOTYPE_CABINET,
  [CYLINDER_CABINET.id]: CYLINDER_CABINET,
  [KLEIN_CABINET.id]: KLEIN_CABINET,
};

export function cabinetById(id: string): Cabinet | undefined {
  return CABINETS[id];
}

/** The two outer pegs of a row: the sockets a Stitch Pair occupies. */
export function edgeSockets(cabinet: Cabinet, row: number): [left: Peg, right: Peg] | null {
  const pegs = buildPegs(cabinet).filter((peg) => peg.row === row);
  const left = pegs[0];
  const right = pegs[pegs.length - 1];
  return left && right && left !== right ? [left, right] : null;
}

/** The peg in the same row at the mirrored position across the board (itself at a row's centre). */
export function mirrorSocket(cabinet: Cabinet, peg: Peg): Peg {
  const row = cabinet.rows[peg.row]!;
  const firstId = peg.id - peg.col;
  return buildPegs(cabinet)[firstId + row.count - 1 - peg.col]!;
}

/** The next peg to the right in the same row; past the row's end, through the seam to its first. */
export function rightSocket(cabinet: Cabinet, peg: Peg): Peg {
  const row = cabinet.rows[peg.row]!;
  const firstId = peg.id - peg.col;
  return buildPegs(cabinet)[firstId + ((peg.col + 1) % row.count)]!;
}

export function socketsFor(cabinet: Cabinet, part: PartId, pegId: number): number[] | null {
  const peg = buildPegs(cabinet)[pegId];
  if (!peg) return null;
  if (part === 'rubberBandPeg') {
    // Disjoint neighbors so either endpoint locates the same pair, even
    // with several bands in a row. Odd rows leave the far right peg free.
    const left = peg.col - (peg.col % 2);
    if (left + 1 >= cabinet.rows[peg.row]!.count) return null;
    const a = peg.id - peg.col + left;
    return [a, a + 1];
  }
  if (part === 'wormholePair') {
    const partner = mirrorSocket(cabinet, peg);
    return partner.id === peg.id ? null : [peg.id, partner.id].sort((a, b) => a - b);
  }
  if (part !== 'stitchPair') return [peg.id];
  const edges = edgeSockets(cabinet, peg.row);
  if (!edges || (edges[0].id !== peg.id && edges[1].id !== peg.id)) return null;
  return [edges[0].id, edges[1].id];
}
