/**
 * The Mint's rules (docs/architecture.md §7): one serialisable `MintState`, changed only by
 * `mintStep`. Like a Contract's launch, a Mint drop is simulated and paid in one step, so the
 * brass is banked the moment the chip leaves the hopper; presentation only plays it back.
 *
 * Pure, like core: no clock, no host randomness. The hopper's timing lives in the app, which
 * issues `drop` commands; every drop's seed comes from the Mint's own stream.
 */

import {
  BRASS_COSTS,
  EMPTY_BOARD,
  type BoardMemory,
  type UpgradeTarget,
  buildPegs,
  cabinetById,
  chuteX,
  createRng,
  defaultFacing,
  deriveSeed,
  displacedBy,
  editInstalledPeg,
  type PegEdit,
  facingMap,
  mulMilli,
  MINT,
  MINT_LEVELS,
  PART_IDS,
  PARTS,
  PLONK_RANK,
  TALLY_CAP,
  PHYSICS,
  placementMap,
  roundHalfUp,
  simulateDrop,
  socketsFor,
  sortPlacements,
  STARTER_CABINET,
  TIERS,
  turnFacing,
  type Cabinet,
  type DropResult,
  type PartId,
  type Placement,
  type PriceCurve,
} from '../core/index.ts';

export const SEAL_SHOP = {
  /** Starter stipend granted to every new Mint so players can open packs right away. */
  startingSeals: 30,
  packPrice: 10,
  packChoices: 3,
  /** Pack-forged Mint parts carry into this many PLÖNK RUNs before wearing off. */
  partRuns: 5,
  /** Every this many Mint levels grants one permanent peg anchor (Lv 3, 6, 9, 12, 15). */
  anchorEveryLevels: 3,
  stampPrices: [4, 8, 12],
  brassPerRank: 2,
  doublePrice: 2,
  quadPrice: 4,
  quadBrassFactor: 4,
  doubleMs: 2 * 60 * 60 * 1000,
  skins: { aurora: { name: 'Aurora', price: 3 }, porcelain: { name: 'Porcelain', price: 5 } },
} as const;

export type PartRarity = 'common' | 'uncommon' | 'rare';

/** Pack rarity tier derived from the part's shop value. */
export function partRarity(part: PartId): PartRarity {
  const price = PARTS[part].price;
  if (price <= 4) return 'common';
  if (price === 5) return 'uncommon';
  return 'rare';
}

/** A placement on the Mint board: starter and anchored parts are permanent (`runsLeft` absent). */
export interface MintPlacement extends Placement {
  /** Follows the original stock copy through edits. Pack replacements never inherit it. */
  readonly starter?: true;
  readonly runsLeft?: number;
  readonly onLoan?: true;
}

const RARITY_WEIGHTS: readonly { readonly rarity: PartRarity; readonly weight: number }[] = [
  { rarity: 'common', weight: 45 },
  { rarity: 'uncommon', weight: 38 },
  { rarity: 'rare', weight: 17 },
];

function drawPack(seed: number, opened: number): PartId[] {
  const rng = createRng(deriveSeed(seed, 'pack', opened));
  const byRarity: Record<PartRarity, PartId[]> = { common: [], uncommon: [], rare: [] };
  for (const id of PART_IDS) byRarity[partRarity(id)].push(id);
  const picks: PartId[] = [];
  const chosen = new Set<PartId>();
  while (picks.length < SEAL_SHOP.packChoices && chosen.size < PART_IDS.length) {
    const available = RARITY_WEIGHTS.filter((entry) =>
      byRarity[entry.rarity].some((id) => !chosen.has(id)),
    );
    const totalWeight = available.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = rng.next() * totalWeight;
    let bucket = available[available.length - 1]!.rarity;
    for (const entry of available) {
      roll -= entry.weight;
      if (roll < 0) {
        bucket = entry.rarity;
        break;
      }
    }
    const pool = byRarity[bucket].filter((id) => !chosen.has(id));
    const pick = pool[Math.floor(rng.next() * pool.length)]!;
    chosen.add(pick);
    picks.push(pick);
  }
  return picks;
}

/** Permanent peg anchors unlocked at this lifetime brass (one every 3 Mint levels). */
export function anchorsTotal(lifetime: number): number {
  return Math.floor(levelFor(lifetime) / SEAL_SHOP.anchorEveryLevels);
}

/** Permanent peg anchors currently ready to bolt onto a forged Mint part. */
export function anchorsAvailable(state: MintState): number {
  return Math.max(0, anchorsTotal(state.lifetime) - state.anchorsUsed);
}

function sortMintPlacements(
  placements: readonly Placement[],
  runs: ReadonlyMap<number, number>,
  previous: readonly MintPlacement[],
  replaced: readonly number[] = [],
): MintPlacement[] {
  return placements.map((entry) => {
    const left = runs.get(entry.pegId);
    const prior = replaced.includes(entry.pegId)
      ? undefined
      : previous.find((p) => p.pegId === entry.pegId && p.part === entry.part);
    return {
      ...entry,
      ...(left !== undefined ? { runsLeft: left } : {}),
      ...(prior?.onLoan ? { onLoan: true as const } : {}),
      ...(prior?.starter ? { starter: true as const } : {}),
    };
  });
}

function runsMap(placements: readonly MintPlacement[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const entry of placements) {
    if (entry.runsLeft !== undefined) map.set(entry.pegId, entry.runsLeft);
  }
  return map;
}
export type MintSkin = keyof typeof SEAL_SHOP.skins;
type MintBoost = 'doubleDiscs' | 'quadBrass';
export function activeMintBoost(state: MintState, now: number): MintBoost | null {
  return now >= state.doubleUntil - SEAL_SHOP.doubleMs &&
    now < state.doubleUntil &&
    state.doubleUntil > 0
    ? (state.boostKind ?? 'doubleDiscs')
    : null;
}

export interface MintStats {
  readonly drops: number;
  /** Most brass from one drop. */
  readonly bestDrop: number;
  /** Most recently landed Mint payout. Older saves have no landing record. */
  readonly lastDrop?: number;
  readonly merges: number;
  readonly crossings: number;
  /** Highest tier ever held. */
  readonly topTier: number;
}

export interface MintState {
  readonly seed: number;
  readonly cabinetId: string;
  /** The Mint's board: starter and anchored parts are permanent; pack parts carry `runsLeft`. */
  readonly placements: readonly MintPlacement[];
  /** Carry the charge, paint, print and evolved collection banks across Mint drops. */
  readonly pegCarry?: Pick<BoardMemory, 'pegs' | 'coats' | 'stencilPrint'>;

  readonly chute: number;
  readonly brass: number;
  /** Lifetime Contract brass already deposited in this Mint. */
  readonly contractBrass: number;
  readonly seals: number;
  readonly contractSeals: number;
  readonly stampLevel: number;
  readonly skins: readonly MintSkin[];
  readonly skin: MintSkin | null;
  /** Both timed boosts use this expiry. Earlier saves only had Double Discs. */
  readonly doubleUntil: number;
  readonly boostKind?: MintBoost;
  /** An opened Peg Pack waiting for the player to pick 1 of 3 (or skip). */
  readonly pendingPack: readonly PartId[] | null;
  /** Total Peg Packs opened (advances the deterministic pack RNG stream). */
  readonly packsOpened: number;
  /** Mint-level permanent peg anchors spent so far. */
  readonly anchorsUsed: number;
  /** All brass ever earned: sets the Mint level. */
  readonly lifetime: number;
  /** A tier index per slot, or null for an empty slot. */
  readonly rack: readonly (number | null)[];
  /** Wall-clock deadlines travel with the coins when the rack is rearranged. */
  readonly readyAt: readonly number[];
  readonly queuedSlot: number | null;
  readonly chipsBought: number;
  readonly hopperLevel: number;
  readonly polishLevel: number;
  readonly shiftLevel: number;
  /** When the Mint was last on screen (ms since 1970, from the app); 0 before the first time. */
  readonly seenAt: number;
  readonly stats: MintStats;
}

export type MintCommand =
  | PegEdit
  | ({ readonly type: 'upgradeCard' } & UpgradeTarget)
  | { readonly type: 'queueChip'; readonly slot: number; readonly now: number }
  | {
      readonly type: 'landChip';
      readonly brass?: number;
      readonly slot: number;
      readonly deadline: number;
      readonly now: number;
    }
  | { readonly type: 'drop'; readonly slot: number; readonly now?: number }
  | { readonly type: 'selectChute'; readonly chute: number }
  | { readonly type: 'buyChip' }
  | { readonly type: 'depositContracts'; readonly earned: number; readonly seals?: number }
  | { readonly type: 'buyStamp' }
  | { readonly type: 'buyDouble' | 'buyQuadBrass'; readonly now: number }
  | { readonly type: 'selectSkin'; readonly skin: MintSkin | null }
  /** Spend 10 seals to rip open a 3-card Peg Pack. */
  | { readonly type: 'openPack' }
  /** Install one of the 3 parts from the open Peg Pack onto a Mint peg (5 run charges). */
  | { readonly type: 'installPackPart'; readonly index: number; readonly pegId: number }
  /** Discard the open Peg Pack without installing a part. */
  | { readonly type: 'skipPack' }
  /** Spend one Mint-level anchor to make a forged Mint part permanent (∞ runs). */
  | { readonly type: 'anchorPart'; readonly pegId: number }
  /** Spend one use of the selected invention, including both halves of a pair. */
  | { readonly type: 'issueInvention'; readonly pegId: number; readonly opening: boolean }
  /** Turn a Vane Magnet installed on the Mint board 45° clockwise. */
  | { readonly type: 'turnMagnet'; readonly pegId: number }
  | { readonly type: 'buySlot' }
  | { readonly type: 'upgradeHopper' }
  | { readonly type: 'upgradePolish' }
  | { readonly type: 'upgradeShift' }
  /** The Mint is on screen at `now`. */
  | { readonly type: 'seen'; readonly now: number }
  /** The Mint is back on screen at `now`: pay for the time since it was last seen. */
  | { readonly type: 'collectAway'; readonly now: number }
  | {
      readonly type: 'creditAway';
      readonly from: number;
      readonly now: number;
      readonly seed: number;
      readonly report: AwayReport;
    }

  /** Two chips of one tier become one of the next, in `to`. */
  | {
      readonly type: 'merge';
      readonly from: number;
      readonly to: number;
      readonly expectedTier?: number;
    }
  /** Swap two slots (either may be empty). */
  | { readonly type: 'move'; readonly from: number; readonly to: number };

/** What an absence paid. */
export interface AwayReport {
  /** How long the Mint was away, in whole seconds. */
  readonly seconds: number;
  /** The part of it that earned (at most the cap). */
  readonly counted: number;
  readonly brass: number;
}

export interface MintStepResult {
  readonly state: MintState;
  readonly drop?: DropResult;
  /** Brass the drop paid. */
  readonly brass?: number;
  readonly away?: AwayReport;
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
    placements: sortPlacements(map).map((p) => ({ ...p, starter: true })),
    chute: Math.floor((cabinet.chutes - 1) / 2),
    brass: 0,
    contractBrass: 0,
    seals: SEAL_SHOP.startingSeals,
    contractSeals: 0,
    stampLevel: 0,
    skins: [],
    skin: null,
    doubleUntil: 0,
    pendingPack: null,
    packsOpened: 0,
    anchorsUsed: 0,
    lifetime: 0,
    rack,
    readyAt: [],
    queuedSlot: null,
    chipsBought: 0,
    hopperLevel: 0,
    polishLevel: 0,
    shiftLevel: 0,
    seenAt: 0,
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

export function chipPrice(state: MintState): number {
  const { base, firstIncrease, increasePerPurchase } = MINT.chip;
  const bought = state.chipsBought;
  return base + bought * firstIncrease + ((bought * (bought - 1)) / 2) * increasePerPurchase;
}
export const slotPrice = (state: MintState): number =>
  priceAt(MINT.slot, state.rack.length - MINT.startingSlots);
export const hopperPrice = (state: MintState): number => priceAt(MINT.hopper, state.hopperLevel);
export const polishPrice = (state: MintState): number => priceAt(MINT.polish, state.polishLevel);
export const shiftPrice = (state: MintState): number => priceAt(MINT.shift, state.shiftLevel);

/** Time between hopper drops at a hopper level, in milliseconds. */
export function hopperInterval(level: number): number {
  let interval = MINT.hopper.intervalMs;
  for (let i = 0; i < level; i++) interval = (interval * MINT.hopper.stepMilli) / 1000;
  return roundHalfUp(interval);
}

/** A reserved coin gets the next free launch once ready. Other coins can fly in the meantime. */
export function nextHopperSlot(
  state: MintState,
  last: number,
  airborne: Pick<ReadonlySet<number>, 'size' | 'has'>,
  now: number,
): number | null {
  if (airborne.size >= MINT.maxAirborne) return null;
  const ready = (slot: number) =>
    state.rack[slot] != null && !airborne.has(slot) && (state.readyAt[slot] ?? 0) <= now;
  return hopperLine(state.rack.length, last, state.queuedSlot, ready)[0] ?? null;
}

export function hopperLine(
  size: number,
  last: number,
  queued: number | null,
  ready: (slot: number) => boolean,
): number[] {
  const start = queued !== null && ready(queued) ? queued : last + 1;
  const line: number[] = [];
  for (let k = 0; k < size; k++) {
    const slot = (start + k) % size;
    if (ready(slot)) line.push(slot);
  }
  return line;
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

/** A launch locks in its boost for both the live estimate and banked payout. */
export function launchBrass(
  state: MintState,
  payout: number,
  crossed: boolean,
  tier: number,
  boost: MintBoost | null,
): number {
  const bonus = brassBonusMilli(state.polishLevel, levelFor(state.lifetime));
  const stamp = state.stampLevel * SEAL_SHOP.brassPerRank * (boost === 'doubleDiscs' ? 2 : 1);
  return (
    (dropBrass(payout, crossed, tier, bonus) + stamp) *
    (boost === 'quadBrass' ? SEAL_SHOP.quadBrassFactor : 1)
  );
}

const reject = (state: MintState, reason: string): MintStepResult => ({ state, rejected: reason });

/** The longest absence that earns, in seconds, at a Night shift level. */
export function awayCap(shiftLevel: number): number {
  return (MINT.away.capHours + shiftLevel * MINT.shift.hoursPerLevel) * 3600;
}

/** The Mint's board, measured: what a drop pays and how long it flies, on average. */
export interface Calibration {
  /** Payout of a drop, doubled when it crosses the seam (mean). */
  readonly points: number;
  /** Seconds a drop is in the air on screen (mean). */
  readonly flight: number;
}

/**
 * Simulates `MINT.away.calibrationDrops` drops down the current chute on the calibration stream,
 * which no real drop uses, and averages them. A plain mean: leaving out the extremes would cut
 * the rare big drops, which carry much of what the hopper earns.
 */
export function calibrate(state: MintState, discs = 1): Calibration {
  const cabinet = cabinetById(state.cabinetId);
  if (!cabinet) return { points: 0, flight: 1 };
  const placements = placementMap(state.placements);
  const facing = facingMap(state.placements);
  let points = 0;
  let ticks = 0;
  let memory = mintPegMemory(state.placements, state.pegCarry);
  for (let trial = 0; trial < MINT.away.calibrationDrops; trial++) {
    const result = simulateDrop({
      cabinet,
      memory,
      placements,
      ranks: state.placements,
      facing,
      x: chuteX(cabinet, state.chute),
      discs,
      recordTracks: false,
      seed: deriveSeed(state.seed, 'calibration', state.chute, trial),
    });
    memory = mintPegMemory(state.placements, result.memory);
    const crossed = result.stats.physicalCrossings > 0;
    points += mulMilli(result.settlement.payout, crossed ? MINT.seamMilli : 1000);
    ticks += result.ticks;
  }
  const drops = MINT.away.calibrationDrops;
  return { points: points / drops, flight: ticks / drops / PHYSICS.tickHz / MINT.flightSpeed };
}

/**
 * Brass per second the hopper would make on screen with this rack and board, with no taps: one
 * chip per hopper interval, unless too few chips are back from their last flight.
 */
export function mintRate(
  state: MintState,
  calibration: Calibration = calibrate(state),
  discs = 1,
): number {
  const chips = state.rack.filter((tier): tier is number => tier !== null);
  if (chips.length === 0) return 0;
  const flight = Math.max(calibration.flight, 0.001);
  // Replay the hopper with the measured mean flight. A mixed rack can release
  // several Bronze chips while its most valuable coin is still cooling.
  const available = chips.map(() => 0);
  const landings: number[] = [];
  const interval = hopperInterval(state.hopperLevel) / 1000;
  let time = 0;
  let last = -1;
  let totalValue = 0;
  const launches = 1024;
  for (let i = 0; i <= launches; i++) {
    if (landings.length >= MINT.maxAirborne) time = Math.max(time, landings.shift()!);
    time = Math.max(time, Math.min(...available));
    while (landings.length && landings[0]! <= time) landings.shift();
    if (i === launches) break;
    do {
      last = (last + 1) % chips.length;
    } while (available[last]! > time);
    const tier = chips[last]!;
    available[last] = time + flight + MINT.cooldownMs[tier]! / 1000;
    landings.push(time + flight);
    totalValue += TIERS[tier]!.value;
    time += interval;
  }
  const bonus = brassBonusMilli(state.polishLevel, levelFor(state.lifetime));
  return (
    ((calibration.points * totalValue * bonus) / 1000 / MINT.pointsPerBrass +
      launches * state.stampLevel * SEAL_SHOP.brassPerRank * discs) /
    time
  );
}

export function collectAway(state: MintState, now: number, measure = calibrate): MintStepResult {
  if (!Number.isSafeInteger(now) || now < 0) return reject(state, 'Bad time');
  const seen = { ...state, seenAt: Math.max(state.seenAt, now) };
  // A clock correction cannot reopen a previously counted interval.
  if (state.seenAt === 0 || now <= state.seenAt) return { state: seen };
  const seconds = Math.floor((now - state.seenAt) / 1000);
  if (seconds < MINT.away.minSeconds) return { state: seen };
  const counted = Math.min(seconds, awayCap(state.shiftLevel));
  const start = Math.max(state.seenAt, state.doubleUntil - SEAL_SHOP.doubleMs);
  const end = Math.min(state.seenAt + counted * 1000, state.doubleUntil);
  const boosted = Math.max(0, end - start) / 1000;
  const normal = counted - boosted;
  const gross =
    state.boostKind === 'quadBrass'
      ? mintRate(state, measure(state, 1)) * (normal + boosted * SEAL_SHOP.quadBrassFactor)
      : (normal > 0 ? mintRate(state, measure(state, 1)) * normal : 0) +
        (boosted > 0 ? mintRate(state, measure(state, 2), 2) * boosted : 0);
  const brass = roundHalfUp((gross * MINT.away.efficiencyMilli) / 1000);
  return {
    state: { ...seen, brass: state.brass + brass, lifetime: state.lifetime + brass },
    away: { seconds, counted, brass },
  };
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

function spend(state: MintState, price: number): MintState | null {
  return state.brass >= price ? { ...state, brass: state.brass - price } : null;
}

// Isolate the Mint from Contract-only effects such as jackpots, hazard
// penalties and growing ledgers. Calibration advances a private copy.
function mintPegMemory(
  placements: readonly MintPlacement[],
  previous?: MintState['pegCarry'],
): BoardMemory {
  if (!previous) return EMPTY_BOARD;
  const pegs: Record<number, number> = {};
  for (const { part, pegId, rank } of placements) {
    if (
      previous.pegs[pegId] &&
      (part === 'supernovaPeg' ||
        (rank === PLONK_RANK && (part === 'escrowPeg' || part === 'tallyPeg')))
    )
      pegs[pegId] = Math.max(-TALLY_CAP.chips, Math.min(TALLY_CAP.chips, previous.pegs[pegId]!));
  }
  return {
    ...EMPTY_BOARD,
    pegs,
    ...(previous.stencilPrint && { stencilPrint: previous.stencilPrint }),
    ...(previous.coats &&
      placements.some((p) => p.part === 'wetPaintPeg') && { coats: previous.coats }),
  };
}
function withPegCarry(state: MintState, previous?: MintState['pegCarry']): MintState {
  const { pegs, coats, stencilPrint } = mintPegMemory(state.placements, previous);
  const next = { ...state };
  if (Object.keys(pegs).length || coats || stencilPrint)
    next.pegCarry = { pegs, ...(coats && { coats }), ...(stencilPrint && { stencilPrint }) };
  else delete next.pegCarry;
  return next;
}

function drop(state: MintState, slot: number, now: number): MintStepResult {
  const tier = state.rack[slot];
  if (tier === undefined || tier === null) return reject(state, 'That slot is empty');
  if (!Number.isSafeInteger(now) || now < 0) return reject(state, 'Bad time');
  if ((state.readyAt[slot] ?? 0) > now) return reject(state, 'PLONK is cooling');
  const cabinet = cabinetById(state.cabinetId);
  if (!cabinet) return reject(state, 'Unknown cabinet');
  const boost = activeMintBoost(state, now);
  const result = simulateDrop({
    cabinet,
    memory: mintPegMemory(state.placements, state.pegCarry),
    ranks: state.placements,
    placements: placementMap(state.placements),
    facing: facingMap(state.placements),
    x: chuteX(cabinet, state.chute),
    discs: boost === 'doubleDiscs' ? 2 : 1,
    seed: deriveSeed(state.seed, 'mint', state.stats.drops),
  });
  const crossings = result.stats.physicalCrossings;
  const cooldown = MINT.cooldownMs[tier]!;
  const readyAt = state.rack.map((_, i) => state.readyAt[i] ?? 0);
  if (cooldown)
    readyAt[slot] =
      now + Math.ceil((1000 * result.ticks) / PHYSICS.tickHz / MINT.flightSpeed) + cooldown;
  const brass = launchBrass(state, result.settlement.payout, crossings > 0, tier, boost);
  return {
    state: {
      ...withPegCarry(state, result.memory),
      brass: state.brass + brass,
      lifetime: state.lifetime + brass,
      stats: {
        ...state.stats,
        drops: state.stats.drops + 1,
        bestDrop: Math.max(state.stats.bestDrop, brass),
        crossings: state.stats.crossings + crossings,
      },
      readyAt,
      queuedSlot: state.queuedSlot === slot ? null : state.queuedSlot,
    },
    drop: result,
    brass,
  };
}

function merge(state: MintState, from: number, to: number, expectedTier?: number): MintStepResult {
  const a = state.rack[from];
  const b = state.rack[to];
  if (from === to || a === undefined || b === undefined || a === null || b === null)
    return reject(state, 'Pick two PLONKS');
  if (a !== b) return reject(state, 'Only PLONKS of the same tier merge');
  if (expectedTier !== undefined && a !== expectedTier)
    return reject(state, 'Rack changed. Choose the pair again.');
  const next = a + 1;
  const tier = TIERS[next];
  if (!tier) return reject(state, `${TIERS[a]!.name} is the top tier`);
  if (levelFor(state.lifetime) < tier.level)
    return reject(state, `Reach level ${tier.level} to mint ${tier.name}`);
  const paid = spend(state, MINT.mergeFees[a]!);
  if (!paid) return reject(state, 'Not enough brass');
  const rack = [...state.rack];
  rack[to] = next;
  rack[from] = null;
  const readyAt = rack.map((_, i) => state.readyAt[i] ?? 0);
  readyAt[to] = Math.max(readyAt[from]!, readyAt[to]!);
  readyAt[from] = 0;
  return {
    state: {
      ...paid,
      rack,
      readyAt,
      queuedSlot: state.queuedSlot === from ? to : state.queuedSlot,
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
  const readyAt = rack.map((_, i) => state.readyAt[i] ?? 0);
  [readyAt[from], readyAt[to]] = [readyAt[to]!, readyAt[from]!];
  const queuedSlot =
    state.queuedSlot === from ? to : state.queuedSlot === to ? from : state.queuedSlot;
  return { state: { ...state, rack, readyAt, queuedSlot } };
}

function upgrade(
  state: MintState,
  key: 'hopperLevel' | 'polishLevel' | 'shiftLevel',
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
    case 'queueChip': {
      const { slot, now } = command;
      if (state.rack[slot] == null || !Number.isSafeInteger(now) || now < 0)
        return reject(state, 'Choose a cooling PLONK');
      if (state.queuedSlot === slot) return { state: { ...state, queuedSlot: null } };
      if ((state.readyAt[slot] ?? 0) <= now) return reject(state, 'PLONK is ready');
      return { state: { ...state, queuedSlot: slot } };
    }
    case 'landChip': {
      const { slot, now, deadline } = command;
      const tier = state.rack[slot];
      if (
        tier == null ||
        !Number.isSafeInteger(now) ||
        now < 0 ||
        (state.readyAt[slot] ?? 0) !== deadline ||
        (command.brass !== undefined && (!Number.isSafeInteger(command.brass) || command.brass < 0))
      )
        return { state };
      const readyAt = [...state.readyAt];
      if (deadline) readyAt[slot] = Math.max(deadline, now + MINT.cooldownMs[tier]!);
      const stats =
        command.brass === undefined ? state.stats : { ...state.stats, lastDrop: command.brass };
      return { state: { ...state, readyAt, stats } };
    }
    case 'drop':
      return drop(state, command.slot, command.now ?? state.seenAt);
    case 'selectChute': {
      const cabinet = cabinetById(state.cabinetId);
      if (!cabinet || command.chute < 0 || command.chute >= cabinet.chutes)
        return reject(state, 'No such chute');
      return { state: { ...state, chute: command.chute } };
    }
    case 'depositContracts': {
      const total = command.earned;
      if (!Number.isSafeInteger(total) || total < 0)
        return reject(state, 'Invalid Contract payout');
      const sealTotal = command.seals ?? state.contractSeals;
      if (!Number.isSafeInteger(sealTotal) || sealTotal < 0)
        return reject(state, 'Invalid seal payout');
      const seals = Math.max(0, sealTotal - state.contractSeals);
      const brass = Math.max(0, total - state.contractBrass);
      if (!seals && !brass) return { state };
      return {
        state: {
          ...state,
          brass: state.brass + brass,
          lifetime: state.lifetime + brass,
          contractBrass: state.contractBrass + brass,
          contractSeals: state.contractSeals + seals,
          seals: state.seals + seals,
        },
        brass,
      };
    }
    case 'buyStamp': {
      const price = SEAL_SHOP.stampPrices[state.stampLevel];
      if (price === undefined) return reject(state, 'PLONK stamp is fully upgraded');
      if (price > state.seals) return reject(state, 'Not enough seals');
      return { state: { ...state, seals: state.seals - price, stampLevel: state.stampLevel + 1 } };
    }
    case 'buyDouble':
    case 'buyQuadBrass': {
      if (
        !Number.isSafeInteger(command.now) ||
        command.now <= 0 ||
        !Number.isSafeInteger(command.now + SEAL_SHOP.doubleMs)
      )
        return reject(state, 'Invalid time');
      if (command.now < state.doubleUntil) return reject(state, 'A Mint boost is already active');
      const quad = command.type === 'buyQuadBrass';
      const price = quad ? SEAL_SHOP.quadPrice : SEAL_SHOP.doublePrice;
      if (state.seals < price) return reject(state, 'Not enough seals');
      return {
        state: {
          ...state,
          seals: state.seals - price,
          boostKind: quad ? 'quadBrass' : 'doubleDiscs',
          doubleUntil: command.now + SEAL_SHOP.doubleMs,
        },
      };
    }
    case 'selectSkin': {
      const skin = command.skin;
      if (skin === null || state.skins.includes(skin)) return { state: { ...state, skin } };
      if (!Object.hasOwn(SEAL_SHOP.skins, skin)) return reject(state, 'Unknown finish');
      const price = SEAL_SHOP.skins[skin].price;
      if (price > state.seals) return reject(state, 'Not enough seals');
      return {
        state: { ...state, seals: state.seals - price, skin, skins: [...state.skins, skin] },
      };
    }
    case 'openPack': {
      if (state.pendingPack !== null) return reject(state, 'Finish your open pack first');
      if (state.seals < SEAL_SHOP.packPrice) return reject(state, 'Not enough seals');
      const pack = drawPack(state.seed, state.packsOpened);
      return {
        state: {
          ...state,
          seals: state.seals - SEAL_SHOP.packPrice,
          pendingPack: pack,
          packsOpened: state.packsOpened + 1,
        },
      };
    }
    case 'installPackPart': {
      if (!state.pendingPack) return reject(state, 'No open pack');
      const part = state.pendingPack[command.index];
      if (!part || !Object.hasOwn(PARTS, part)) return reject(state, 'No such card in pack');
      const cabinet = cabinetById(state.cabinetId);
      if (!cabinet) return reject(state, 'Unknown cabinet');
      const sockets = socketsFor(cabinet, part, command.pegId);
      if (!sockets) return reject(state, 'That part does not fit there');
      const pegs = buildPegs(cabinet);
      const map = placementMap(state.placements);
      const facings = facingMap(state.placements);
      const runs = runsMap(state.placements);
      for (const id of displacedBy(cabinet, map, sockets)) {
        map.delete(id);
        facings.delete(id);
        runs.delete(id);
      }
      for (const id of sockets) {
        map.set(id, part);
        runs.set(id, SEAL_SHOP.partRuns);
        if (part === 'vaneMagnet') facings.set(id, defaultFacing(cabinet, pegs[id]!));
        else facings.delete(id);
      }
      const charges = { ...state.pegCarry?.pegs };
      for (const id of sockets) delete charges[id];
      return {
        state: withPegCarry(
          {
            ...state,
            pendingPack: null,
            placements: sortMintPlacements(
              sortPlacements(map, facings, state.placements, sockets),
              runs,
              state.placements,
              sockets,
            ),
          },
          { ...state.pegCarry, pegs: charges },
        ),
      };
    }
    case 'skipPack': {
      if (!state.pendingPack) return reject(state, 'No open pack');
      return { state: { ...state, pendingPack: null } };
    }
    case 'anchorPart': {
      if (anchorsAvailable(state) <= 0) return reject(state, 'No permanent anchors available');
      const cabinet = cabinetById(state.cabinetId);
      if (!cabinet) return reject(state, 'Unknown cabinet');
      const target = state.placements.find((p) => p.pegId === command.pegId);
      if (!target) return reject(state, 'No part on that peg');
      if (target.runsLeft === undefined) return reject(state, 'Already permanent');
      const sockets = socketsFor(cabinet, target.part, command.pegId) ?? [command.pegId];
      const map = placementMap(state.placements);
      const facings = facingMap(state.placements);
      const runs = runsMap(state.placements);
      for (const id of sockets) runs.delete(id);
      return {
        state: {
          ...state,
          anchorsUsed: state.anchorsUsed + 1,
          placements: sortMintPlacements(
            sortPlacements(map, facings, state.placements),
            runs,
            state.placements,
          ),
        },
      };
    }
    case 'issueInvention': {
      const source = state.placements.find((p) => p.pegId === command.pegId);
      const cabinet = cabinetById(state.cabinetId);
      const ids = source && cabinet && socketsFor(cabinet, source.part, source.pegId);
      if (
        !ids ||
        !ids.every((id) => state.placements.some((p) => p.pegId === id && p.part === source.part))
      )
        return reject(state, 'That invention has changed.');
      const placements: MintPlacement[] = [];
      for (const p of state.placements) {
        const selected = ids.includes(p.pegId);
        if (selected && p.runsLeft === 1) continue;
        const entry = { ...p };
        if (command.opening) delete entry.onLoan;
        if (command.opening && selected) entry.onLoan = true;
        if (selected && p.runsLeft !== undefined) entry.runsLeft = p.runsLeft - 1;
        placements.push(entry);
      }
      return { state: withPegCarry({ ...state, placements }, state.pegCarry) };
    }
    case 'turnMagnet': {
      const cabinet = cabinetById(state.cabinetId);
      if (!cabinet) return reject(state, 'Unknown cabinet');
      const map = placementMap(state.placements);
      if (map.get(command.pegId) !== 'vaneMagnet') return reject(state, 'No Vane Magnet there');
      const pegs = buildPegs(cabinet);
      const peg = pegs[command.pegId];
      if (!peg) return reject(state, 'No such peg');
      const facings = facingMap(state.placements);
      const runs = runsMap(state.placements);
      facings.set(
        command.pegId,
        turnFacing(facings.get(command.pegId) ?? defaultFacing(cabinet, peg)),
      );
      return {
        state: {
          ...state,
          placements: sortMintPlacements(
            sortPlacements(map, facings, state.placements),
            runs,
            state.placements,
          ),
        },
      };
    }
    case 'editPeg': {
      const cabinet = cabinetById(state.cabinetId);
      const result = cabinet && editInstalledPeg(cabinet, state.placements, command, new Set());
      if (!result) return reject(state, 'That peg or socket has changed');
      const pegs = { ...state.pegCarry?.pegs };
      if (command.to !== undefined) {
        delete pegs[command.to];
        if (pegs[command.pegId]) pegs[command.to] = pegs[command.pegId]!;
      }
      delete pegs[command.pegId];
      return {
        state: withPegCarry(
          { ...state, placements: result.placements },
          { ...state.pegCarry, pegs },
        ),
      };
    }
    case 'upgradeCard': {
      const p = state.placements.find(
        (p) => p.pegId === command.pegId && p.part === command.ability,
      );
      const cabinet = cabinetById(state.cabinetId);
      if (!p || !cabinet || (p.rank ?? 0) !== command.rank)
        return reject(state, 'This peg has changed');
      const price = BRASS_COSTS[command.rank];
      if (price === undefined) return reject(state, 'Already PLONKed');
      const paid = spend(state, price);
      if (!paid) return reject(state, 'Not enough brass');
      const ids = displacedBy(cabinet, placementMap(state.placements), [p.pegId]);
      return {
        state: {
          ...paid,
          placements: state.placements.map((entry) =>
            ids.includes(entry.pegId) ? { ...entry, rank: command.rank + 1 } : entry,
          ),
        },
      };
    }
    case 'buyChip': {
      const slot = state.rack.indexOf(null);
      if (slot < 0) return reject(state, 'The rack is full. Merge PLONKS or buy a slot.');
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
    case 'upgradeShift':
      return upgrade(state, 'shiftLevel', MINT.shift, shiftPrice(state));
    case 'seen':
      if (!Number.isSafeInteger(command.now) || command.now < 0) return reject(state, 'Bad time');
      return { state: { ...state, seenAt: Math.max(state.seenAt, command.now) } };
    case 'creditAway': {
      // The worker priced the interval at entry. Preserve intervening purchases and drops.
      if (
        state.seed !== command.seed ||
        state.seenAt !== command.from ||
        command.now <= command.from
      )
        return { state };
      const { brass } = command.report;
      if (!Number.isSafeInteger(brass) || brass < 0) return reject(state, 'Invalid away earnings');
      return {
        state: {
          ...state,
          seenAt: command.now,
          brass: state.brass + brass,
          lifetime: state.lifetime + brass,
        },
        away: command.report,
      };
    }
    case 'collectAway':
      return collectAway(state, command.now);
    case 'merge':
      return merge(state, command.from, command.to, command.expectedTier);
    case 'move':
      return move(state, command.from, command.to);
  }
}
