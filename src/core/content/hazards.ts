/**
 * Hazards: pieces the house plants on empty pegs at the start of a round, to make the board
 * fight back. They go when the round ends. Data only; behaviour is in rules/hazards.ts.
 */

export interface HazardDef {
  readonly name: string;
  /** One sentence for the round banner, the codex and the accessible socket list. */
  readonly summary: string;
  readonly params: Readonly<Record<string, number>>;
}

/** Rust and Leech take this extra share of the current tally in rounds 6–10+, in thousandths. */
export const HAZARD_DRAIN = { firstRound: 6, rates: [100, 150, 200, 250, 300] } as const;

export function hazardDrainMilli(round: number): number {
  const { firstRound, rates } = HAZARD_DRAIN;
  return rates[Math.min(round - firstRound, rates.length - 1)] ?? 0;
}

export const HAZARDS = {
  toll: {
    name: 'Turnstile Toll',
    summary:
      'First crossing free. Then fill 3 notches on this rail; the next crossing flips without bonuses or card triggers.',
    params: { notches: 3 },
  },
  wetInk: {
    name: 'Wet Ink',
    summary:
      'Three marked pegs pay their first two activations per drop. Further activations dry up.',
    params: { targets: 3, uses: 2 },
  },
  crowdGate: {
    name: 'Crowd Control',
    summary: 'Two different PLONKS pass. Hold the third for one second, then release it sideways.',
    params: { visitors: 3, holdSeconds: 1, releaseSpeed: 420 },
  },
  shutter: {
    name: 'The Shutter',
    summary: 'Two extra payouts close this catcher to repeats. Land in it to reopen it.',
    params: { slats: 2 },
  },
  counterweight: {
    name: 'Counterweight',
    summary:
      'Hit one pan three times to kick toward the opposite rail. Hits on the other pan cancel one weight.',
    params: { weights: 3, kickSpeed: 520 },
  },
  rift: {
    name: 'Rift',
    summary:
      'Pulls PLONKS in and spits them through the twist as a black nega-PLONK. For two seconds after it comes back, everything it scores comes off the drop.',
    // negaTicks: how long the disc stays dark after it re-enters from the far rail (2 s at 120 Hz).
    params: { fieldRadius: 74, pullAccel: 1500, negaTicks: 240 },
  },
  rustPeg: {
    name: 'Rust Peg',
    summary:
      'Lose 20 PLONKS and bounce slower. From round 6, lose another 10–30% of current PLONKS.',
    // What a bounce off it keeps of the disc's speed, in thousandths.
    params: { chips: -20, bounceMilli: 350 },
  },
  leechPeg: {
    name: 'Leech Peg',
    summary: 'Lose 0.30 mult. From round 6, lose another 10–30% of current mult.',
    params: { multMilli: -300 },
  },
} as const satisfies Record<string, HazardDef>;

export type HazardId = keyof typeof HAZARDS;

export const HAZARD_IDS = Object.keys(HAZARDS) as HazardId[];

/**
 * One new penalty for each cleared Contract level. Rows and columns are zero-based on
 * the eleven-row cabinet. The Toll and Counterweight are in place by the first boss.
 */
const sequence = [
  { hazard: 'rustPeg', row: 3, col: 2 },
  { hazard: 'leechPeg', row: 7, col: 4 },
  { hazard: 'toll', row: 4, col: 0 },
  { hazard: 'counterweight', row: 5, col: 2 },
  { hazard: 'wetInk', row: 6, col: 1 },
  { hazard: 'crowdGate', row: 2, col: 5 },
  { hazard: 'shutter', row: 10, col: 4 },
  { hazard: 'rift', row: 8, col: 1 },
  { hazard: 'rustPeg', row: 1, col: 4 },
] as const satisfies readonly { hazard: HazardId; row: number; col: number }[];

export const HAZARD_PLAN = {
  sequence,
  endless: sequence.length,
  firstRow: 1,
  referenceLastRow: 10,
} as const;
