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

export const HAZARDS = {
  rift: {
    name: 'Rift',
    summary:
      'Pulls discs in and spits them through the twist as a black negadisc. For two seconds after it comes back, everything it scores comes off the drop.',
    // negaTicks: how long the disc stays dark after it re-enters from the far rail (2 s at 120 Hz).
    params: { fieldRadius: 74, pullAccel: 1500, negaTicks: 240 },
  },
  rustPeg: {
    name: 'Rust Peg',
    summary: '−20 chips on every touch, and a dead bounce that kills the disc’s speed.',
    // What a bounce off it keeps of the disc's speed, in thousandths.
    params: { chips: -20, bounceMilli: 350 },
  },
  leechPeg: {
    name: 'Leech Peg',
    summary: '−0.30 multiplier on every touch.',
    params: { multMilli: -300 },
  },
} as const satisfies Record<string, HazardDef>;

export type HazardId = keyof typeof HAZARDS;

export const HAZARD_IDS = Object.keys(HAZARDS) as HazardId[];

/** How many hazards each round brings, and where they may go. */
export const HAZARD_PLAN = {
  /** By round; the first round has none, so the seam is learnt on a clean board. */
  perRound: [0, 1, 1, 2, 2, 2, 2, 3, 3, 3],
  endless: 3,
  /** Hazards only go on empty pegs from this row down, never in the first row under the launch. */
  firstRow: 1,
  /** A Rift is the worst of them: at most this many a round. */
  maxRifts: 1,
  /** Relative odds of each kind. */
  weights: { rift: 1, rustPeg: 2, leechPeg: 2 },
} as const satisfies {
  perRound: readonly number[];
  endless: number;
  firstRow: number;
  maxRifts: number;
  weights: Record<HazardId, number>;
};
