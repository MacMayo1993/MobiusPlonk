/**
 * Where the gallery's cards go: one shelf over the board, or, when the screen is wide enough to
 * leave better room there, a column on each side of it. Lengths are world units.
 */
export type GalleryLayout =
  | { readonly kind: 'shelf'; readonly width: number; readonly height: number }
  | {
      readonly kind: 'sides';
      /** Distance from the board's middle to the middle of a column. */
      readonly x: number;
      readonly width: number;
      readonly height: number;
    };

/** The least shelf: a slot too short for more keeps the board's size. */
export const SHELF = { width: 6, height: 0.98 } as const;
/** Room over a shelf's own height for its rails and mounts. */
export const SHELF_MOUNT = 0.14;
/** The tallest shelf, as a share of the board's width. */
const SHELF_SHARE = 0.265;
/** Pixels kept clear between a column and what is beside it, and round a shelf. */
const GAP = 6;
/** Half the board and its side tunnels, as a share of the board's width. */
const FLANK = 0.565;
const SIDE_MIN_PX = 48;
const SIDE_MAX_PX = 150;
/** A side card's height against its width. */
const SIDE_SHAPE = 1.24;

export interface GalleryRoom {
  readonly boardWidth: number;
  /** Pixels per world unit with a shelf, and with nothing over the board. */
  readonly shelfScale: number;
  readonly openScale: number;
  /** World units over the board that a shelf can use without shrinking it. */
  readonly spare: number;
  readonly viewport: number;
  /** Whether a shelf may run past the board. Not while the board fills the screen for placing. */
  readonly spread: boolean;
  readonly slotHeight: number;
  /** Clear pixels from the board's middle to whatever is nearest on either side. */
  readonly beside: number;
}

export function galleryLayout(room: GalleryRoom): GalleryLayout {
  const { boardWidth, shelfScale, openScale } = room;
  const height = Math.max(
    SHELF.height,
    Math.min(boardWidth * SHELF_SHARE, room.spare - SHELF_MOUNT),
  );
  // As wide as the board. Where a short screen narrows the board, wide enough for square cards.
  const width =
    Math.min(
      Math.max(boardWidth, room.spread ? height * 7 : 0) + 0.1,
      // The mounts and end caps reach past the cards.
      (room.viewport - 2 * GAP) / shelfScale,
    ) - 0.1;
  const flank = boardWidth * FLANK * openScale;
  const side = Math.min(SIDE_MAX_PX, room.beside - flank - 2 * GAP);
  if (side < SIDE_MIN_PX || side < ((width * shelfScale) / 6) * 1.1)
    return { kind: 'shelf', width, height };
  return {
    kind: 'sides',
    x: (flank + GAP + side / 2) / openScale,
    width: side / openScale,
    height: (room.slotHeight - 2 * GAP) / openScale,
  };
}

export interface CardPlace {
  /** From the board's middle, and from the middle of the shelf or column. y is up. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Wider than tall: the name goes beside the art. */
  readonly wide: boolean;
}

/** Frame `index` of `count`. Columns fill left first, top to bottom, so blue still reads 1 to n. */
export function cardPlace(layout: GalleryLayout, index: number, count: number): CardPlace {
  const { width, height } = layout;
  if (layout.kind === 'shelf') {
    const pitch = Math.min(width / count, height * 2.3);
    const wide = pitch > height * 1.45;
    return {
      x: (index - (count - 1) / 2) * pitch,
      y: 0,
      width: pitch * 0.965,
      height: height * 0.95,
      wide,
    };
  }
  const left = Math.ceil(count / 2);
  const right = index >= left;
  const rows = right ? count - left : left;
  const row = right ? index - left : index;
  // Both columns use the fuller one's size, so the cards match.
  const pitch = Math.min(height / left, width * SIDE_SHAPE * 1.05);
  const card = pitch * 0.95;
  // Never wider than tall: a short column's cards narrow, and stay by the board.
  const across = Math.min(width, card);
  const x = layout.x - (width - across) / 2;
  return {
    x: right ? x : -x,
    y: ((rows - 1) / 2 - row) * pitch,
    width: across,
    height: card,
    wide: false,
  };
}
