import type { Face, PartId } from '../core/index.ts';

/** Colours from the design document's art direction. Presentation-only. */
export const PALETTE = {
  paper: 0xf3efe6,
  enamel: 0xf6f1e6,
  brass: 0xd4a94f,
  cobalt: 0x1f5ae0,
  vermilion: 0xe8431f,
  mint: 0x3ddc97,
  /** The cabinet's machined frame and the room around it. */
  graphite: 0x1a202c,
  ink: 0x07090d,
  /** Pale blue-white light: etched glass, idle rail slots. */
  etch: 0xbfd6ff,
  /** Brass light, for flashes. */
  spark: 0xffd27a,
} as const;

/** Face colours as surfaces, indexed by `Face`. */
export const FACE_COLORS: Readonly<Record<Face, number>> = {
  0: PALETTE.cobalt,
  1: PALETTE.vermilion,
};

/** Face colours as light: brighter, for glows, trails and flashes. */
export const FACE_GLOW: Readonly<Record<Face, number>> = { 0: 0x4d8dff, 1: 0xff6a3d };

/** Enamel colours of the parts: distinct hues that read on the dark board and on paper cards. */
export const PART_COLORS: Record<PartId, number> = {
  mint: 0x2fc98a,
  furnace: 0xff5a24,
  seamMagnet: 0xb44dff,
  parityAmplifier: 0xffa514,
  splitterPrism: 0x34c6f4,
  brassBumper: 0xc9973a,
  inverterGate: 0x13b3a2,
  chainBell: 0xf5d03b,
  ledgerPeg: 0x7ccf3a,
  scalingCore: 0xe0244f,
  stitchPair: 0x4a6cff,
};
