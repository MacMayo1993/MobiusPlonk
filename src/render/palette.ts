import type { PartId } from '../core/index.ts';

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
} as const;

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
