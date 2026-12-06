/**
 * Base scoring and resolution rules from the design document (sections 4 and 6).
 * Multipliers are in thousandths: 150 means +0.15.
 */

/**
 * Bump whenever a change alters outcomes for the same seed and inputs (physics, scoring, RNG,
 * content numbers). Saves and Night Mint calibrations record the version they were made under.
 */
export const RULES_VERSION = '0.27.0';

/**
 * Ceilings on the drop tally, so chips × multiplier stays below 10^15, inside exact integer
 * arithmetic (`fixed.ts` is exact while value × milli < 2^53). A multiplier of ×1,000,000 or a
 * million chips is far past any quota; the ceiling only stops a runaway combo.
 */
export const TALLY_CAP = {
  chips: 1_000_000,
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
  /** Most discs alive at once (Splitter Prism, Twin Hopper). */
  maxLiveDiscs: 6,
} as const;
