/**
 * Base scoring and resolution rules from the design document (sections 4 and 6).
 * Multipliers are in thousandths: 150 means +0.15.
 */

/**
 * Bump whenever a change alters outcomes for the same seed and inputs (physics, scoring, RNG,
 * content numbers). Saves and Night Mint calibrations record the version they were made under.
 */
export const RULES_VERSION = '0.73.2';

/**
 * Per-PLONK ceilings before Looking Glass and round tax. Mult is stored in thousandths.
 */
export const TALLY_CAP = {
  /** Even at both tally ceilings the final payout stays below Number.MAX_SAFE_INTEGER. */
  payoutFactor: 4000,
  subtotal: 1_000_000_000_000_000,
  chips: 1_000_000_000,
  multMilli: 1_000_000_000,
} as const;

/** What a plain (empty) peg does on direct contact, by the disc's visible face. */
export const PLAIN_PEG = {
  cobaltChips: 8,
  vermilionMultMilli: 150,
} as const;

/** A physical crossing of the seam (a disc leaving one rail and entering the other). */
export const SEAM_CROSSING = {
  chips: 15,
  multMilli: 250,
} as const;

/** A red launch can start building mult before it ever reaches a blue peg. */
export const OPENING_CHIPS = 8;

/** The Sympathetic Bins extra trigger. Actual landings always pay the printed factor. */
export const REPEAT_BIN_MULT_MILLI = 500;

/** Bonus from either centre bin when the landing disc has physically crossed. */
export const CENTRE_BIN_CROSSING_BONUS = {
  chips: 25,
  multMilli: 350,
} as const;

/** Resolution conventions (section 6). Lengths are in cabinet units. */
export const RESOLUTION = {
  /** Pegs whose centres are within this distance are adjacent. */
  adjacencyRadius: 88,
  /** What a Bell or Furnace gives when it is pulsed, at full strength. */
  pulsedBellOrFurnace: { chips: 12, multMilli: 150 },
  /** Stop generating triggers after this many scoring contacts in one drop. */
  maxScoringContactsPerDrop: 800,
  /** Stop generating triggers after this much simulated time in one drop. */
  maxDropSeconds: 60,
  /** After this many actual seam or gate flips, the rails bounce this chip. */
  maxFlipsPerDisc: 12,
  /** A close succession of flips locks its face sooner. */
  rapidFlipCount: 6,
  rapidFlipSeconds: 2,
  /** Most discs alive at once (Splitter Prism, Twin Hopper). */
  maxLiveDiscs: 6,
} as const;
