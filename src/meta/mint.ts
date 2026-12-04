/**
 * The Mint's rules (docs/architecture.md §7): one serialisable `MintState`, changed only by
 * `mintStep`. Like a Contract's launch, a Mint drop is simulated and paid in one step, so the
 * brass is banked the moment the chip leaves the hopper; presentation only plays it back.
 *
 * Pure, like core: no clock, no host randomness. The hopper's timing lives in the app, which
 * issues `drop` commands; every drop's seed comes from the Mint's own stream.
 */

import {
  buildPegs,
  cabinetById,
  deriveSeed,
  mulMilli,
  MINT,
  MINT_LEVELS,
  placementMap,
  roundHalfUp,
  simulateDrop,
  sortPlacements,
  STARTER_CABINET,
  TIERS,
  type Cabinet,
  type DropResult,
  type PartId,
  type Placement,
  type PriceCurve,
} from '../core/index.ts';

export interface MintStats {
  readonly drops: number;
  /** Most brass from one drop. */
  readonly bestDrop: number;
  readonly merges: number;
  readonly crossings: number;
  /** Highest tier ever held. */
  readonly topTier: number;
}

export interface MintState {
  readonly seed: number;
  readonly cabinetId: string;
  /** The Mint's board. */
  readonly placements: readonly Placement[];
  readonly chute: number;
  readonly brass: number;
  /** All brass ever earned: sets the Mint level. */
  readonly lifetime: number;
  /** A tier index per slot, or null for an empty slot. */
  readonly rack: readonly (number | null)[];
  readonly chipsBought: number;
  readonly hopperLevel: number;
  readonly polishLevel: number;
  readonly stats: MintStats;
}

export type MintCommand =
  | { readonly type: 'drop'; readonly slot: number }
  | { readonly type: 'selectChute'; readonly chute: number }
  | { readonly type: 'buyChip' }
  | { readonly type: 'buySlot' }
  | { readonly type: 'upgradeHopper' }
  | { readonly type: 'upgradePolish' }
  /** Two chips of one tier become one of the next, in `to`. */
  | { readonly type: 'merge'; readonly from: number; readonly to: number }
  /** Swap two slots (either may be empty). */
  | { readonly type: 'move'; readonly from: number; readonly to: number };

export interface MintStepResult {
  readonly state: MintState;
  readonly drop?: DropResult;
  /** Brass the drop paid. */
  readonly brass?: number;
  /** Set when the command was refused; the state is unchanged. */
  readonly rejected?: string;
}

const EMPTY_STATS: MintStats = { drops: 0, bestDrop: 0, merges: 0, crossings: 0, topTier: 0 };

/** A new Mint: the starting board, an empty bank and one Bronze chip in the rack. */
export function startMint(seed: number, cabinet: Cabinet = STARTER_CABINET): MintState {
  const pegs = buildPegs(cabinet);
  const map = new Map<number, PartId>();
  for (const { row, col, part } of cabinet.starterParts) {
    const peg = pegs.find((p) => p.row === row && p.col === col);
    if (peg) map.set(peg.id, part);
  }
  const rack: (number | null)[] = Array.from({ length: MINT.startingSlots }, () => null);
  rack[0] = 0;
  return {
    seed: seed >>> 0,
    cabinetId: cabinet.id,
    placements: sortPlacements(map),
    chute: Math.floor((cabinet.chutes - 1) / 2),
    brass: 0,
    lifetime: 0,
    rack,
    chipsBought: 0,
    hopperLevel: 0,
    polishLevel: 0,
    stats: EMPTY_STATS,
  };
}

/** The `n`th price on a curve (n = purchases made so far). */
export function priceAt(curve: PriceCurve, n: number): number {
  let price = curve.base;
  for (let i = 0; i < n; i++) price = (price * curve.growthMilli) / 1000;
  return roundHalfUp(price);
}

export function levelFor(lifetime: number): number {
  let level = 1;
  while (level < MINT_LEVELS.length && lifetime >= MINT_LEVELS[level]!) level++;
  return level;
}

export interface LevelProgress {
  readonly level: number;
  /** Lifetime brass at the start of this level and at the next (null at the top). */
  readonly from: number;
  readonly to: number | null;
}

export function levelProgress(lifetime: number): LevelProgress {
  const level = levelFor(lifetime);
  return { level, from: MINT_LEVELS[level - 1]!, to: MINT_LEVELS[level] ?? null };
}

/** The highest tier a merge can make at this level. */
export function tierCap(level: number): number {
  let cap = 0;
  TIERS.forEach((tier, index) => {
    if (tier.level <= level) cap = index;
  });
  return cap;
}

export const chipPrice = (state: MintState): number => priceAt(MINT.chip, state.chipsBought);
export const slotPrice = (state: MintState): number =>
  priceAt(MINT.slot, state.rack.length - MINT.startingSlots);
export const hopperPrice = (state: MintState): number => priceAt(MINT.hopper, state.hopperLevel);
export const polishPrice = (state: MintState): number => priceAt(MINT.polish, state.polishLevel);

/** Time between hopper drops at a hopper level, in milliseconds. */
export function hopperInterval(level: number): number {
  let interval = MINT.hopper.intervalMs;
  for (let i = 0; i < level; i++) interval = (interval * MINT.hopper.stepMilli) / 1000;
  return roundHalfUp(interval);
}

/** Bonus on every drop's brass from Polish and the Mint level, in thousandths. */
export function brassBonusMilli(polishLevel: number, level: number): number {
  return 1000 + polishLevel * MINT.polish.bonusMilli + (level - 1) * MINT.levelBonusMilli;
}

/** Brass for a drop: payout × the chip's value, doubled for a seam crossing, plus bonuses. */
export function dropBrass(
  payout: number,
  crossed: boolean,
  tier: number,
  bonusMilli: number,
): number {
  const value = TIERS[tier]!.value;
  const seam = mulMilli(payout * value, crossed ? MINT.seamMilli : 1000);
  return Math.max(1, roundHalfUp(mulMilli(seam, bonusMilli) / MINT.pointsPerBrass));
}

/**
 * A pair that can merge right now, lowest tier first, merging into the earlier slot. Slots in
 * `busy` (chips in the air) are left out.
 */
export function findMerge(
  state: MintState,
  busy: ReadonlySet<number> = new Set(),
): { from: number; to: number } | null {
  const cap = tierCap(levelFor(state.lifetime));
  const firstOf = new Map<number, number>();
  let best: { from: number; to: number; tier: number } | null = null;
  for (let slot = 0; slot < state.rack.length; slot++) {
    const tier = state.rack[slot];
    if (tier === null || tier === undefined || busy.has(slot) || tier >= cap) continue;
    const first = firstOf.get(tier);
    if (first === undefined) firstOf.set(tier, slot);
    else if (!best || tier < best.tier) best = { from: slot, to: first, tier };
  }
  return best ? { from: best.from, to: best.to } : null;
}

const reject = (state: MintState, reason: string): MintStepResult => ({ state, rejected: reason });

function spend(state: MintState, price: number): MintState | null {
  return state.brass >= price ? { ...state, brass: state.brass - price } : null;
}

function drop(state: MintState, slot: number): MintStepResult {
  const tier = state.rack[slot];
  if (tier === undefined || tier === null) return reject(state, 'That slot is empty');
  const cabinet = cabinetById(state.cabinetId);
  if (!cabinet) return reject(state, 'Unknown cabinet');
  const result = simulateDrop({
    cabinet,
    placements: placementMap(state.placements),
    chute: state.chute,
    seed: deriveSeed(state.seed, 'mint', state.stats.drops),
  });
  const crossings = result.stats.physicalCrossings;
  const bonus = brassBonusMilli(state.polishLevel, levelFor(state.lifetime));
  const brass = dropBrass(result.settlement.payout, crossings > 0, tier, bonus);
  return {
    state: {
      ...state,
      brass: state.brass + brass,
      lifetime: state.lifetime + brass,
      stats: {
        ...state.stats,
        drops: state.stats.drops + 1,
        bestDrop: Math.max(state.stats.bestDrop, brass),
        crossings: state.stats.crossings + crossings,
      },
    },
    drop: result,
    brass,
  };
}

function merge(state: MintState, from: number, to: number): MintStepResult {
  const a = state.rack[from];
  const b = state.rack[to];
  if (from === to || a === undefined || b === undefined || a === null || b === null)
    return reject(state, 'Pick two chips');
  if (a !== b) return reject(state, 'Only chips of the same tier merge');
  const next = a + 1;
  const tier = TIERS[next];
  if (!tier) return reject(state, `${TIERS[a]!.name} is the top tier`);
  if (levelFor(state.lifetime) < tier.level)
    return reject(state, `Reach level ${tier.level} to mint ${tier.name}`);
  const rack = [...state.rack];
  rack[to] = next;
  rack[from] = null;
  return {
    state: {
      ...state,
      rack,
      stats: {
        ...state.stats,
        merges: state.stats.merges + 1,
        topTier: Math.max(state.stats.topTier, next),
      },
    },
  };
}

function move(state: MintState, from: number, to: number): MintStepResult {
  const size = state.rack.length;
  if (from === to || from < 0 || to < 0 || from >= size || to >= size)
    return reject(state, 'No such slot');
  if (state.rack[from] === null) return reject(state, 'That slot is empty');
  const rack = [...state.rack];
  [rack[from], rack[to]] = [rack[to]!, rack[from]!];
  return { state: { ...state, rack } };
}

function upgrade(
  state: MintState,
  key: 'hopperLevel' | 'polishLevel',
  def: { readonly maxLevel: number; readonly unlockLevel: number },
  price: number,
): MintStepResult {
  if (levelFor(state.lifetime) < def.unlockLevel)
    return reject(state, `Unlocks at level ${def.unlockLevel}`);
  if (state[key] >= def.maxLevel) return reject(state, 'Fully upgraded');
  const paid = spend(state, price);
  if (!paid) return reject(state, 'Not enough brass');
  return { state: { ...paid, [key]: state[key] + 1 } };
}

export function mintStep(state: MintState, command: MintCommand): MintStepResult {
  switch (command.type) {
    case 'drop':
      return drop(state, command.slot);
    case 'selectChute': {
      const cabinet = cabinetById(state.cabinetId);
      if (!cabinet || command.chute < 0 || command.chute >= cabinet.chutes)
        return reject(state, 'No such chute');
      return { state: { ...state, chute: command.chute } };
    }
    case 'buyChip': {
      const slot = state.rack.indexOf(null);
      if (slot < 0) return reject(state, 'The rack is full. Merge chips or buy a slot.');
      const paid = spend(state, chipPrice(state));
      if (!paid) return reject(state, 'Not enough brass');
      const rack = [...state.rack];
      rack[slot] = 0;
      return { state: { ...paid, rack, chipsBought: state.chipsBought + 1 } };
    }
    case 'buySlot': {
      if (state.rack.length >= MINT.maxSlots) return reject(state, 'The rack is at its largest');
      const paid = spend(state, slotPrice(state));
      if (!paid) return reject(state, 'Not enough brass');
      return { state: { ...paid, rack: [...state.rack, null] } };
    }
    case 'upgradeHopper':
      return upgrade(state, 'hopperLevel', MINT.hopper, hopperPrice(state));
    case 'upgradePolish':
      return upgrade(state, 'polishLevel', MINT.polish, polishPrice(state));
    case 'merge':
      return merge(state, command.from, command.to);
    case 'move':
      return move(state, command.from, command.to);
  }
}
