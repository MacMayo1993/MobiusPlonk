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
    quota: 350,
    rule: null,
    brief: 'The first edge drop should make the seam unmistakable.',
  },
  {
    name: 'Installation',
    quota: 850,
    rule: null,
    brief: 'First round with a part you installed.',
  },
  {
    name: 'High Tension',
    quota: 1500,
    rule: 'highTension',
    brief: 'Rail crossings add double the usual multiplier, and the drop meter runs fast.',
  },
  {
    name: 'Overtime',
    quota: 3400,
    rule: null,
    brief: 'Plain rules and your full board.',
  },
  {
    name: 'Parity Audit',
    quota: 7500,
    rule: 'parityAudit',
    brief: 'A drop where no disc physically crossed a rail pays half.',
  },
  {
    name: 'Second Shift',
    quota: 9000,
    rule: null,
    brief: 'Bring the upgraded board back online.',
  },
  {
    name: 'Power Surge',
    quota: 11000,
    rule: 'highTension',
    brief: 'The meter runs fast. Cross a rail for double the usual seam multiplier.',
  },
  {
    name: 'Heavy Load',
    quota: 13500,
    rule: null,
    brief: 'The house adds a third hazard.',
  },
  {
    name: 'Peak Output',
    quota: 16500,
    rule: null,
    brief: 'Three red zones crowd the meter.',
  },
  {
    name: 'Final Audit',
    quota: 20000,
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
  /** Each completed quota pays permanent Mint brass. */
  quotaPointsPerBrass: 5,
  /** Workshop pay on clearing a round: this, plus `cashPerUnusedDrop` for each drop left. */
  clearCash: 4,
  cashPerUnusedDrop: 1,
  rerollCost: 3,
  draftChoices: 3,
  shopRelics: 2,
  shopParts: 1,
} as const;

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
