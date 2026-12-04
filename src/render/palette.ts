import type { Face, PartId } from '../core/index.ts';

/** Colours from the design document's art direction. Presentation-only. */
export const PALETTE = {
  paper: 0xf2efe6,
  enamel: 0xf7f4ec,
  brass: 0xc89d46,
  brassDark: 0x8c6823,
  cobalt: 0x1d5aa8,
  vermilion: 0xd94826,
  emerald: 0x1f8a5b,
  binMult: 0xf1d8cd,
  binChips: 0xd9e0e8,
  binCash: 0xd6e8dc,
  /** The cabinet's lacquer and the void around it. */
  lacquer: 0x13211d,
  ink: 0x0b1714,
  /** The band's light: a cool teal, away from both disc faces. */
  band: 0x3fe0c5,
  /** Brass light, for flashes. */
  spark: 0xffd27a,
} as const;

/** Face colours as surfaces, indexed by `Face`. */
export const FACE_COLORS: Readonly<Record<Face, number>> = {
  0: PALETTE.cobalt,
  1: PALETTE.vermilion,
};

/** Face colours as light: brighter, for glows, trails and flashes. */
export const FACE_GLOW: Readonly<Record<Face, number>> = { 0: 0x4f9dff, 1: 0xff7a4a };

export const PART_COLORS: Record<PartId, number> = {
  mint: 0x1d5aa8,
  furnace: 0xd94826,
  seamMagnet: 0x8c6823,
  parityAmplifier: 0xb45309,
  splitterPrism: 0x6d28d9,
  brassBumper: 0xa16207,
  inverterGate: 0x0f766e,
  chainBell: 0xe0b85c,
  ledgerPeg: 0x1f8a5b,
  scalingCore: 0x991b1b,
  stitchPair: 0x0e7490,
};
