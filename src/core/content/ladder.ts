/**
 * The difficulty ladder. Each step keeps every rule below it and adds one of its own. Winning a
 * step opens the next one on that board (app/records.ts keeps the marks).
 */
export interface Rung {
  readonly name: string;
  /** What this step adds, in one sentence. */
  readonly rule: string;
}

/** The first step of each rule, and how hard it bites. */
export const LADDER_RULES = {
  columns: { from: 2 },
  purse: { from: 3, cut: 2 },
  hazards: { from: 4, early: 1 },
  goals: { from: 5, factorMilli: 1200 },
  lastCall: { from: 6, drops: 1 },
} as const;

export const LADDER: readonly Rung[] = [
  { name: 'Standard', rule: 'Meet the score goal in every round.' },
  {
    name: 'Hard Closing',
    rule: 'The final round also needs PLONKS in five different columns, top or bottom.',
  },
  { name: 'Thin Purse', rule: `Clearing a level pays $${LADDER_RULES.purse.cut} less.` },
  { name: 'Early Trouble', rule: 'Every hazard arrives one level sooner, from level 1.' },
  { name: 'High Goals', rule: 'Every goal is 20% higher.' },
  { name: 'Last Call', rule: 'Closing gives three drops, not four.' },
];

/** Steps run from 1 to this. A run without one is on the first step. */
export const TOP_RUNG = LADDER.length;

export const isRung = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= TOP_RUNG;

/** Everything a step changes, with the steps below it included. */
export function termsOf(rung = 1) {
  const { columns, purse, hazards, goals, lastCall } = LADDER_RULES;
  return {
    /** The final Closing also asks for lit columns. */
    columns: rung >= columns.from,
    /** Taken off the pay for clearing a level. */
    payCut: rung >= purse.from ? purse.cut : 0,
    /** Levels by which each hazard arrives early. */
    hazardsEarly: rung >= hazards.from ? hazards.early : 0,
    goalFactorMilli: rung >= goals.from ? goals.factorMilli : 1000,
    /** Drops taken off each Closing. */
    closingCut: rung >= lastCall.from ? lastCall.drops : 0,
  };
}
