/**
 * The ten-round Contract and its economy. Section 5 of the design document.
 */

import { termsOf } from './ladder.ts';
import type { PartId } from './parts.ts';

export type RoundRuleId = 'highTension' | 'parityAudit';

export interface RoundDef {
  readonly name: string;
  readonly quota: number;
  readonly rule: RoundRuleId | null;
  readonly brief: string;
  /** A boss round: the run's boss (content/bosses.ts) sets the rule, the name and the brief. */
  readonly boss?: true;
}

export const ROUNDS: readonly RoundDef[] = [
  {
    name: 'First Contact',
    quota: 1400,
    rule: null,
    brief: 'The first edge drop should make the seam unmistakable.',
  },
  {
    name: 'First Fitting',
    quota: 1800,
    rule: null,
    brief: 'First level with a part you installed.',
  },
  {
    name: 'Hot Rails',
    quota: 2600,
    rule: 'highTension',
    brief: 'Fast meter. Crossings add double multiplier.',
  },
  {
    name: 'Live Circuit',
    quota: 4000,
    rule: null,
    brief: 'Plain rules and your full board.',
  },
  {
    name: 'House Test',
    quota: 7500,
    rule: null,
    brief: 'The first boss: read its rule in the workshop and build against it.',
    boss: true,
  },
  {
    name: 'Back Under Load',
    quota: 11600,
    rule: null,
    brief: 'Bring the upgraded board back online.',
  },
  {
    name: 'Redline',
    quota: 16200,
    rule: 'highTension',
    brief: 'Fast meter. Crossings add double multiplier.',
  },
  {
    name: 'Triple Fault',
    quota: 21000,
    rule: null,
    brief: 'The Shutter closes a catcher to repeat payouts.',
  },
  {
    name: 'Breaking Point',
    quota: 28000,
    rule: null,
    brief: 'A Rift joins the board. Rust and Leech now take another 25% on contact.',
  },
  {
    name: 'Last Trial',
    quota: 37000,
    rule: null,
    brief: 'The last boss. Clear the quota to unlock Endless.',
    boss: true,
  },
];

export const ROUND_RULES = {
  highTension: { seamMultFactorMilli: 2000, meterSpeedMilli: 1350 },
  parityAudit: { uncrossedPayoutMilli: 500 },
} as const satisfies Record<RoundRuleId, Readonly<Record<string, number>>>;

/** The ladder's second objective, shared by both catcher rows in the final Closing. */
export const HARD_CLOSING_COLUMNS = 5;

export type Stage = 1 | 2 | 3;
export const STAGES = {
  1: { name: 'Preview', share: 0.3, drops: 2 },
  2: { name: 'Gala', share: 0.6, drops: 3 },
  3: { name: 'Closing', share: 1, drops: 4 },
} as const;

/**
 * Each extra starting socket adds 15% of the level-adjusted goal. Limit the
 * surcharge to three base goals so level growth cannot also multiply the cap.
 */
export function mintQuotaFactor(extraSockets = 0, levelFactor = 1): number {
  return 1 + Math.min(3 / levelFactor, extraSockets * 0.15);
}

// Saves without a stage finish one round on the original scale, including Endless.
const UNSTAGED_QUOTAS = [500, 1200, 1900, 3600, 7500, 10200, 12800, 15800, 20000, 25000];

// Quotas can be read from a save without rebuilding a chain of past bosses.
export function levelQuota(round: number): number {
  let value = ROUNDS[Math.min(round, ROUNDS.length) - 1]!.quota;
  for (let n = ROUNDS.length; n < round && Number.isFinite(value); n++)
    value = nextEndlessQuota(value);
  return value;
}

export function stageQuota(
  base: number,
  round: number,
  stage?: Stage,
  extraSockets = 0,
  rung = 1,
): number {
  if (!stage) {
    let original = UNSTAGED_QUOTAS[Math.min(round, UNSTAGED_QUOTAS.length) - 1]!;
    for (let n = UNSTAGED_QUOTAS.length; n < round && Number.isFinite(original); n++)
      original = nextEndlessQuota(original);
    return original;
  }
  const level = 1 + 0.08 * Math.min(round - 1, ROUNDS.length - 1);
  const share = STAGES[stage].share;
  const goal = base * level * mintQuotaFactor(extraSockets, level) * share;
  return Math.max(1, Math.round((goal * termsOf(rung).goalFactorMilli) / 1000));
}

export const ECONOMY = {
  dropsPerRound: 5,
  startingCash: 4,
  shelfMarkupPerPurchase: 8,
  maxSealsPerClear: 6,
  /** Workshop pay on clearing a round: this, plus `cashPerUnusedDrop` for each drop left. */
  clearCash: 4,
  cashPerUnusedDrop: 1,
  rerollCost: 3,
  draftChoices: 3,
  shopSlots: 3,
  shopDiscSlots: 0,
  shopRelics: 2,
  shopParts: 1,
} as const;

/**
 * Seals awarded on clearing a round: front-loaded early so a player earns a full 10-seal Peg Pack
 * by Round 3 (4, 3, 3), then 2 per round for R4–R9, 6 on winning Round 10 (28 per full win), and
 * 3 base Seals per Endless clear, plus the cycle bonus in run/endless.ts.
 */
export const OVERKILL = {
  first: 2,
  second: 10,
  upgrade: 100,
  pack: 1000,
  savant: 1_000_000,
  cards: 3,
} as const;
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
  /**
   * Endless runs in cycles on the boss cadence (`BOSS_PLAN.endlessEvery`). A Closing clear adds
   * one Seal per level already played in the cycle, plus `carry` per completed cycle (up to
   * `maxCarry`), plus `bossSeals` on the boss level (run/endless.ts).
   */
  carry: 1,
  maxCarry: 3,
  bossSeals: 3,
  /** Workshop prizes by level within a cycle; the boss level grants `bossPrize`. */
  milestones: { 2: 'upgrade', 4: 'pack' },
  bossPrize: 'savant',
  /** Seals paid as well when the Closing's Overkill already earned the cycle's prize. */
  duplicateSeals: 2,
} as const;

/** The next Endless quota: the last one × 2.15, rounded to the nearest 50 (halves up). */
export function nextEndlessQuota(quota: number): number {
  const unit = ENDLESS.roundTo * 1000;
  return Math.floor((quota * ENDLESS.quotaGrowthMilli + unit / 2) / unit) * ENDLESS.roundTo;
}

/** Draft quality rules (GDD §5). */
export const DRAFT = {
  /** Parts that change where a disc goes. The first standard workshop always offers one. */
  routing: [
    'rubberBandPeg',
    'vanishingPointPeg',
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
