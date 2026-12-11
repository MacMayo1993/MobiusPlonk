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

/** How many hazards each round brings, and where they may go. */
export const HAZARD_PLAN = {
  /**
   * By round; the first round has none, so the seam is learnt on a clean board. Every later
   * round carries one more than the old ramp (0, 1, 1, 2, 2, 3, 3, 4, 4, 5): the house's roll.
   */
  perRound: [0, 2, 2, 3, 3, 4, 4, 5, 5, 6],
  endless: 6,
  /** Hazards only go on empty pegs from this row down, never in the first row under the launch. */
  firstRow: 1,
  /** A Rift is the worst of them: at most this many a round. */
  maxRifts: 1,
  /** Relative odds of each kind. */
  weights: {
    rift: 1,
    rustPeg: 2,
    leechPeg: 2,
    toll: 1,
    wetInk: 1,
    crowdGate: 1,
    shutter: 1,
    counterweight: 1,
  },
} as const satisfies {
  perRound: readonly number[];
  endless: number;
  firstRow: number;
  maxRifts: number;
  weights: Record<HazardId, number>;
};
