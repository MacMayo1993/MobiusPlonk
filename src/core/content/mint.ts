/**
 * The Mint: the idle home screen (design-log.md, 2026-12-04). Chips drop on their own and pay
 * brass; two chips of a tier merge into one of the next. Brass buys chips, rack slots and
 * upgrades for the Mint only. Nothing here reaches a Contract.
 */

export type TierId =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'sapphire'
  | 'ruby'
  | 'amethyst'
  | 'emerald'
  | 'diamond'
  | 'mobius';

export interface TierDef {
  readonly id: TierId;
  readonly name: string;
  /** Brass multiplier of a drop with this chip. Each tier is worth three of the one below. */
  readonly value: number;
  /** Mint level at which two chips of the tier below can be merged into this one. */
  readonly level: number;
}

/** The ladder, lowest first. A chip is stored as its index here. */
export const TIERS: readonly TierDef[] = [
  { id: 'bronze', name: 'Bronze', value: 1, level: 1 },
  { id: 'silver', name: 'Silver', value: 3, level: 1 },
  { id: 'gold', name: 'Gold', value: 9, level: 1 },
  { id: 'sapphire', name: 'Sapphire', value: 27, level: 3 },
  { id: 'ruby', name: 'Ruby', value: 81, level: 5 },
  { id: 'amethyst', name: 'Amethyst', value: 243, level: 7 },
  { id: 'emerald', name: 'Emerald', value: 729, level: 9 },
  { id: 'diamond', name: 'Diamond', value: 2187, level: 11 },
  { id: 'mobius', name: 'Möbius', value: 6561, level: 13 },
];

/** A price that grows with each purchase: `base × growth^n`, rounded half up. */
export interface PriceCurve {
  readonly base: number;
  readonly growthMilli: number;
}

export interface UpgradeDef extends PriceCurve {
  readonly maxLevel: number;
  /** Mint level at which the upgrade goes on sale. */
  readonly unlockLevel: number;
}

export const MINT = {
  /** Brass for a drop is its payout × the chip's value × bonuses ÷ this, half up, at least 1. */
  pointsPerBrass: 100,
  /** A drop in which the chip physically crossed the seam pays this much more. */
  seamMilli: 2000,
  /** Every Mint level above the first adds this to the brass of every drop. */
  levelBonusMilli: 100,
  /** The rack starts with this many slots and one Bronze chip. */
  startingSlots: 6,
  maxSlots: 12,
  /** Bronze chips grow quadratically because every new tier doubles the number needed. */
  chip: { base: 50, firstIncrease: 10, increasePerPurchase: 8 },
  /** One brass fee per pair, indexed by the tier of the two input coins. */
  mergeFees: [100, 1_000, 12_500, 200_000, 2_500_000, 25_000_000, 200_000_000, 1_000_000_000],
  /** Each slot past the starting ones. */
  slot: { base: 500, growthMilli: 2500 } satisfies PriceCurve,
  /** The hopper drops a chip every `intervalMs`, shortened by `stepMilli` per level. */
  hopper: {
    base: 200,
    growthMilli: 2200,
    maxLevel: 10,
    unlockLevel: 2,
    intervalMs: 2400,
    stepMilli: 960,
  } satisfies UpgradeDef & { intervalMs: number; stepMilli: number },
  /** Polish adds `bonusMilli` to the brass of every drop per level. */
  polish: {
    base: 1000,
    growthMilli: 1500,
    maxLevel: 20,
    unlockLevel: 4,
    bonusMilli: 200,
  } satisfies UpgradeDef & { bonusMilli: number },
  /** Night shift: each level lets the Mint earn for `hoursPerLevel` longer while away. */
  shift: {
    base: 1500,
    growthMilli: 3000,
    maxLevel: 6,
    unlockLevel: 3,
    hoursPerLevel: 1,
  } satisfies UpgradeDef & { hoursPerLevel: number },
  /** Brass earned while the Mint is closed or a Contract is on. */
  away: {
    /** Shorter absences earn nothing and bring no return screen. */
    minSeconds: 60,
    /** An absence counts for at most this long, plus the Night shift's hours. */
    capHours: 2,
    /** Away brass is this share of what the hopper would have made on screen. */
    efficiencyMilli: 500,
    /**
     * Drops simulated on the Mint's board to find what a drop pays on average. Payouts are
     * heavy-tailed (a rare drop pays a hundred times the median, and those carry much of the
     * average), so it takes a few hundred to land within about a third of the true mean.
     */
    calibrationDrops: 400,
  },
  /** Most chips in the air at once. The hopper waits while this many are. */
  maxAirborne: 8,
  /** Rest after landing, in rack tier order (Bronze through Möbius). */
  cooldownMs: [3000, 5000, 7000, 10000, 13000, 16000, 20000, 24000, 32000],
  /** Mint drops play back this much faster than a Contract's 1×. */
  flightSpeed: 1.25,
} as const;

/** Lifetime brass needed to reach each level: index 0 is level 1. */
export const MINT_LEVELS: readonly number[] = [
  0, 150, 600, 2_500, 10_000, 40_000, 150_000, 500_000, 1_500_000, 5_000_000, 10_000_000,
  20_000_000, 40_000_000, 80_000_000, 160_000_000,
];
