/**
 * The ten-round Contract and its economy. Section 5 of the design document.
 */

import type { PartId } from './parts.ts';

export type RoundRuleId = 'highTension' | 'parityAudit';

export interface RoundDef {
  readonly name: string;
  readonly quota: number;
  readonly rule: RoundRuleId | null;
  readonly brief: string;
}

export const ROUNDS: readonly RoundDef[] = [
  {
    name: 'Commission',
    quota: 500,
    rule: null,
    brief: 'The first edge drop should make the seam unmistakable.',
  },
  {
    name: 'Installation',
    quota: 1200,
    rule: null,
    brief: 'First round with a part you installed.',
  },
  {
    name: 'High Tension',
    quota: 2100,
    rule: 'highTension',
    brief: 'Rail crossings add double the usual multiplier, and the drop meter runs fast.',
  },
  {
    name: 'Overtime',
    quota: 4750,
    rule: null,
    brief: 'Plain rules and your full board.',
  },
  {
    name: 'Parity Audit',
    quota: 10500,
    rule: 'parityAudit',
    brief: 'A drop where no disc physically crossed a rail pays half.',
  },
  {
    name: 'Second Shift',
    quota: 12600,
    rule: null,
    brief: 'Bring the upgraded board back online.',
  },
  {
    name: 'Power Surge',
    quota: 15400,
    rule: 'highTension',
    brief: 'The meter runs fast. Cross a rail for double the usual seam multiplier.',
  },
  {
    name: 'Heavy Load',
    quota: 18900,
    rule: null,
    brief: 'The house adds a third hazard.',
  },
  {
    name: 'Peak Output',
    quota: 23100,
    rule: null,
    brief: 'Three red zones crowd the meter.',
  },
  {
    name: 'Final Audit',
    quota: 28000,
    rule: 'parityAudit',
    brief: 'Cross a rail for full pay. Clear the quota to unlock Endless.',
  },
];

export const ROUND_RULES = {
  highTension: { seamMultFactorMilli: 2000, meterSpeedMilli: 1350 },
  parityAudit: { uncrossedPayoutMilli: 500 },
} as const satisfies Record<RoundRuleId, Readonly<Record<string, number>>>;

export const ECONOMY = {
  dropsPerRound: 5,
  startingCash: 4,
  maxSealsPerClear: 6,
  /** Workshop pay on clearing a round: this, plus `cashPerUnusedDrop` for each drop left. */
  clearCash: 4,
  cashPerUnusedDrop: 1,
  rerollCost: 3,
  draftChoices: 3,
  shopSlots: 6,
  shopRelics: 2,
  shopParts: 1,
} as const;

/**
 * Seals awarded on clearing a round: front-loaded early so a player earns a full 10-seal Peg Pack
 * by Round 3 (4, 3, 3), then 2 per round for R4–R9, 6 on winning Round 10 (28 per full win), and
 * 3 per Endless clear.
 */
export function sealsForRound(round: number): number {
  if (round <= 1) return 4;
  if (round <= 3) return 3;
  if (round < ROUNDS.length) return 2;
  if (round === ROUNDS.length) return 6;
  return 3;
}

export const ENDLESS = {
  /** Each Endless quota is the previous one times this, rounded to the nearest `roundTo`. */
  quotaGrowthMilli: 2150,
  roundTo: 50,
} as const;

/** Draft quality rules (GDD §5). */
export const DRAFT = {
  /** Parts that change where a disc goes. The first standard workshop always offers one. */
  routing: [
    'seamMagnet',
    'brassBumper',
    'chiralBumper',
    'inverterGate',
    'splitterPrism',
    'vaneMagnet',
    'blackHole',
    'turnstile',
    'springCup',
  ],
  /** Parts that send a disc through a rail. Offered before the audit round if the board has none. */
  physicalRouting: ['seamMagnet', 'chiralBumper', 'vaneMagnet', 'turnstile'],
  /** The workshop (by the round it leads into) that must offer a routing part. */
  routingRound: 2,
} as const satisfies {
  routing: readonly PartId[];
  physicalRouting: readonly PartId[];
  routingRound: number;
};
