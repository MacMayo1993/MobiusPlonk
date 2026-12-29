import { clearRewards } from './endless.ts';
import { prizePegs } from './overkill.ts';
import { isSavant } from '../content/relics.ts';
import { activeChoices, rememberPath, validSetup, type ExhibitState } from './exhibits.ts';
import { EXHIBITS, isExhibit, strength, type Exhibit } from '../content/exhibits.ts';
import { HOUSE_RULES } from '../content/expansion.ts';
import { encounter, rememberDrop, visitorFor, type Bid } from './visitors.ts';
import type { AppliedDrop } from '../scoreTrace.ts';
import { runUpgradeCost, type UpgradeTarget } from '../content/upgrades.ts';
/**
 * The Contract step function: the only way a run changes (docs/architecture.md §4.7).
 *
 * `launch` simulates the drop and folds its result into the state in one step, so a drop is
 * committed the moment it is launched; presentation only plays it back. Invalid commands
 * return the state unchanged with a reason, so the UI can stay simple.
 */

import { socketsFor, buildPegs, cabinetById, type Cabinet } from '../cabinet.ts';
import { BOSS_PLAN } from '../content/bosses.ts';
import { soldOn } from '../content/boards.ts';
import { termsOf } from '../content/ladder.ts';
import { ECONOMY, HARD_CLOSING_COLUMNS, ROUNDS, sealsForRound } from '../content/contract.ts';
import { rackOf, designRanks } from './state.ts';
import { DISCS, RACK_SIZE, type DiscId } from '../content/discs.ts';
import { PARTS, isPairedPart, type PartId } from '../content/parts.ts';
import {
  RELICS,
  cardStampBlock,
  galleryCapacity,
  orientLedger,
  relicSaleValue,
  relicPurchaseBlock,
  type RelicId,
} from '../content/relics.ts';
import { PACKS, PAID_PACKS, type PaidPackKind } from '../content/packs.ts';
import { STAMPS } from '../content/stamps.ts';
import type { DropResult } from '../events.ts';
import { defaultFacing, FACING_NAMES, turnFacing, isFacing, type Facing } from '../facing.ts';
import { applyRoundPayout } from '../scoring.ts';
import { deriveSeed } from '../rng.ts';
import { keepArrangement, reorderGallery } from '../rules/gallery.ts';
import { simulateDrop, startLiveDrop, type DropInput } from '../sim/simulateDrop.ts';
import { meterFor, meterStop, meterX, zoneAt, type Aim } from './aim.ts';
import { planHazards } from './hazards.ts';
import { draftOffers, packCards, shopOfferPrice, shopOffers, shopStock } from './offers.ts';
import {
  EMPTY_BOARD,
  isHardClosing,
  discsForDrop,
  stageOpener,
  stageDrops,
  facingMap,
  hazardMap,
  placementMap,
  isBossRound,
  roundInfo,
  runQuota,
  sortPlacements,
  stampMap,
  type BoardMemory,
  type Placement,
  type RunState,
  type Workshop,
  type WorkshopSnapshot,
} from './state.ts';

export type PegEdit = {
  readonly type: 'editPeg';
  readonly pegId: number;
  readonly part: PartId;
  readonly rank: number;
  /** Omitted to uninstall the part. */
  readonly to?: number;
};

export type Command =
  | { readonly type: 'configure'; readonly id: Exhibit; readonly values: readonly number[] }
  | { readonly type: 'collectHold' }
  | { readonly type: 'bid'; readonly offer: Bid }
  | PegEdit
  | ({ readonly type: 'upgradeCard' } & UpgradeTarget)
  /** Drop at `at` on the drop meter (0 = left, AIM.span = right). */
  | { readonly type: 'launch'; readonly at: number }
  | { readonly type: 'pickPrize'; readonly part: PartId }
  | { readonly type: 'claimSavant'; readonly relic: RelicId }
  | { readonly type: 'pickDraft'; readonly index: number }
  | { readonly type: 'armDisc'; readonly disc: DiscId | null }
  | { readonly type: 'buyDisc'; readonly disc: DiscId }
  | { readonly type: 'buyPart' }
  /** Take a stamp off the shop shelf to strike on a peg (paid when placed). */
  | { readonly type: 'buyStamp'; readonly index: number }
  /** Buy one slot from the unified rerollable shop shelf (part, relic, disc, or stamp). */
  | {
      readonly type: 'buyShopOffer';
      readonly ledgerAxis?: 'row' | 'column';
      readonly index: number;
    }
  | { readonly type: 'place'; readonly pegId: number; readonly facing?: Facing }
  /** Turn a Vane Magnet 45° clockwise: free, between drops or in the workshop. */
  | { readonly type: 'turnMagnet'; readonly pegId: number }
  | { readonly type: 'cancelPlacement' }
  | { readonly type: 'stampCard'; readonly relic: RelicId }
  | { readonly type: 'sellRelic'; readonly relic: RelicId }
  /** Optional choices for owned movement cards between drops. */
  | { readonly type: 'launchEnd'; readonly top: boolean }
  | { readonly type: 'setChord'; readonly pair: readonly [number, number] }
  /**
   * Move the card in frame `from` to frame `to` (0 = leftmost); the cards between slide over.
   * Free, between drops and in the workshop, and never an undo step.
   */
  | { readonly type: 'reorderGallery'; readonly from: number; readonly to: number }
  | { readonly type: 'buyRelic'; readonly ledgerAxis?: 'row' | 'column'; readonly index: number }
  /** Upgrade an installed board part to the next rank (0 -> 1 -> 2 -> PLÖNKED). */
  | { readonly type: 'upgradePart'; readonly pegId: number }
  | { readonly type: 'buyPack'; readonly pack: PaidPackKind }
  | {
      readonly type: 'pickPack';
      readonly ledgerAxis?: 'row' | 'column';
      readonly pack: PaidPackKind;
      readonly index: number;
    }
  | { readonly type: 'skipPack'; readonly pack: PaidPackKind }
  | { readonly type: 'reroll' }
  | { readonly type: 'undo' }
  | { readonly type: 'leaveWorkshop' }
  | { readonly type: 'continueEndless' };

/** What a launch did to the Contract, for the presentation to announce. */
export type LaunchOutcome = 'continue' | 'stage' | 'cleared' | 'won' | 'lost' | 'finished';

export interface StepResult {
  readonly state: RunState;
  readonly drop?: DropResult;
  readonly applied?: AppliedDrop;
  /** Where a launch stopped the meter, and the zone it stopped in. */
  readonly aim?: Aim;
  readonly outcome?: LaunchOutcome;
  /** Parts a Crucible melted when this launch cleared the round. */
  readonly melted?: readonly { readonly pegId: number; readonly part: PartId }[];
  /** Permanent Mint reward committed by this clear. */
  readonly seals?: number;
  /** Set when the command was not allowed; the state is unchanged. */
  readonly rejected?: string;
}

function reject(state: RunState, reason: string): StepResult {
  return { state, rejected: reason };
}

function bumpPartMemory(
  placements: readonly Placement[],
  memory: BoardMemory,
  part: PartId,
  exclude?: readonly number[],
): BoardMemory {
  let changed = false;
  const pegs = { ...memory.pegs };
  for (const p of placements) {
    if (p.part === part && (!exclude || !exclude.includes(p.pegId))) {
      pegs[p.pegId] = (pegs[p.pegId] ?? 0) + 1;
      changed = true;
    }
  }
  return changed ? { ...memory, pegs } : memory;
}

function cabinetOf(state: RunState): Cabinet {
  const cabinet = cabinetById(state.cabinetId);
  if (!cabinet) throw new Error(`Unknown cabinet ${state.cabinetId}`);
  return cabinet;
}

/** Pay for the cleared round and open the workshop for the next one. */
function enterWorkshop(state: RunState): RunState {
  const nextRound = state.round + 1;
  const bounty = isBossRound(state.round) ? BOSS_PLAN.bounty : 0;
  const pay =
    ECONOMY.clearCash -
    termsOf(state.rung).payCut +
    state.dropsLeft * ECONOMY.cashPerUnusedDrop +
    bounty;
  const { prizes } = clearRewards(state);
  const stock = shopStock(state.seed, nextRound, 0, state.relics, state);
  const offers = shopOffers(state.seed, nextRound, 0, state.relics, state);
  return {
    ...state,
    phase: 'workshop',
    cash: state.cash + pay,
    // The round's hazards go with it.
    hazards: [],
    workshop: {
      nextRound,
      ...((prizes.upgrade || prizes.pack || prizes.savant) && { prizes }),
      purchases: 0,
      pay,
      draft: draftOffers(state.seed, nextRound, state.placements, 0, cabinetOf(state), state.rung),
      draftTaken: false,
      shopOffers: offers,
      shopRelics: stock.relics,
      shopPart: stock.part,
      shopStamps: stock.stamps,
      rerolls: 0,
      pending: null,
      undo: [],
    },
  };
}

/** The paid pack showing its cards, if one is waiting for a keep or a skip. */
export function openPack(workshop: Workshop): PaidPackKind | null {
  return PAID_PACKS.find((kind) => workshop.packs?.[kind]?.done === false) ?? null;
}

/** Why a pack's card could not be kept right now (so the pack is not sold), if so. */
export function packKeepBlock(state: RunState, pack: PaidPackKind): string | undefined {
  if (pack === 'plonk') return rackOf(state).length >= RACK_SIZE ? 'PLONK rack full' : undefined;
  return state.relics.length >= galleryCapacity(state.cardStamps) ? 'Gallery full' : undefined;
}

function snapshot(state: RunState, workshop: Workshop): WorkshopSnapshot {
  return {
    ...(state.exhibits && { exhibits: state.exhibits }),
    discRank: state.discRank ?? 0,
    ...(state.discRack && { discRack: state.discRack }),
    ...(state.discRanks && { discRanks: state.discRanks }),
    ...(state.cardStamps && { cardStamps: state.cardStamps }),
    relicRanks: state.relicRanks ?? {},
    loadedDisc: state.loadedDisc ?? null,
    boardMemory: state.boardMemory ?? EMPTY_BOARD,
    cash: state.cash,
    placements: state.placements,
    relics: state.relics,
    ...(workshop.prizes && { prizes: workshop.prizes }),
    draftTaken: workshop.draftTaken,
    ...(workshop.purchases === undefined ? {} : { purchases: workshop.purchases }),
    ...(workshop.shopOffers !== undefined ? { shopOffers: workshop.shopOffers } : {}),
    shopRelics: workshop.shopRelics,
    shopPart: workshop.shopPart,
    partsInstalled: state.stats.partsInstalled,
    stamps: state.stamps ?? [],
    shopStamps: workshop.shopStamps ?? [],
    ...(workshop.packs && { packs: workshop.packs }),
  };
}

/** Sample a disposable board using a stream isolated from live releases. */
export function previewPegLaunch(state: RunState, stop: number, sample: number) {
  return launch(state, stop, deriveSeed(state.seed, 'peg-preview', state.round, sample)).drop;
}
/** Play a drop on a stream of its own, for working out a daily goal. */
export function previewLaunch(state: RunState, stop: number, seed: number): RunState {
  return launch(state, stop, seed).state;
}
/**
 * Drop at a meter stop. A crit adds a disc. A negadisc (a red-zone stop) dives through the
 * twist before it plays, and pays its cash, but its payout comes off the round score, which
 * stops at zero.
 */
function launch(state: RunState, stop: number, previewSeed?: number): StepResult {
  if (state.phase !== 'aiming') return reject(state, 'Not aiming');
  if (!Number.isFinite(stop)) return reject(state, 'No meter position');
  const prepared = prepareLaunch(state, stop, previewSeed);
  return resolveLaunch(state, prepared, simulateDrop(prepared.input));
}

/** A steered launch uses the same frozen equipment, meter stop, seed and payout rules. */
export function beginTiltLaunch(state: RunState, stop: number) {
  if (state.phase !== 'aiming' || !Number.isFinite(stop)) throw new Error('Invalid live launch');
  const prepared = prepareLaunch(state, stop);
  const live = startLiveDrop(prepared.input);
  let result: StepResult | undefined;
  return {
    aim: prepared.aim,
    frame: live.frame,
    advance(tick: number, force = 0): StepResult | undefined {
      if (result) return result;
      const drop = live.advance(tick, force);
      if (drop) result = resolveLaunch(state, prepared, drop);
      return result;
    },
  };
}

function prepareLaunch(state: RunState, stop: number, previewSeed?: number) {
  const cabinet = cabinetOf(state);
  const info = roundInfo(state.round, state.seed);
  const at = meterStop(stop);
  const zone = zoneAt(meterFor(state), at);
  const nega = zone === 'red' || zone === 'void';
  const spentDisc = nega ? null : state.loadedDisc;
  const quota = runQuota(state);
  const plan = encounter(state, cabinet);
  const active = { ...state, relics: state.relics.filter((_, i) => !plan.covered.includes(i)) };
  const choices = activeChoices(state, cabinet);
  const input: DropInput = {
    exhibits: { ...state.exhibits, choices },
    encounter: plan,
    ...(state.bid && { bid: state.bid }),
    ...(isHardClosing(state) && { closingColumns: state.closingColumns ?? [] }),
    ...(active.relics.includes('savantGalton') && {
      galtonRound: {
        centerChips: state.galtonCenterChips ?? 0,
        pointsToClear: quota - state.roundScore,
      },
    }),
    cabinet,
    placements: placementMap(
      state.placements.filter(
        (p) => !plan.taken.includes(p.pegId) && p.pegId !== state.exhibits?.pawn,
      ),
    ),
    facing: facingMap(state.placements),
    hazards: hazardMap(state.hazards),
    ...(state.launchTop && { launchTop: true }),
    ...(state.chord && { chord: state.chord }),
    relics: state.relics,
    roundRule: info.rule,
    boss: info.boss,
    // The Pendulum leans left on the round's first drop, then swaps each drop.
    lean: state.dropIndex % 2 === 0 ? -1 : 1,
    x: meterX(cabinet, at),
    discs: discsForDrop(active),
    stageOpener: stageOpener(state),
    memory: state.boardMemory ?? EMPTY_BOARD,
    special: spentDisc ?? null,
    dive: nega,
    seed: previewSeed ?? deriveSeed(state.seed, 'drop', state.round, state.dropIndex),
    ...(previewSeed !== undefined && { recordTracks: false }),
    wallet: state.cash,
    roundsCleared: state.roundsCleared,
    lastDrop: state.dropsLeft === 1,
    ranks: state.placements,
    stampRanks: state.stamps ?? [],
    ...(state.cardStamps && { cardStamps: state.cardStamps }),
    relicRanks: state.relicRanks ?? {},
    discRank: state.discRank ?? 0,
    crit: zone === 'crit',
    stamps: stampMap(state.stamps),
  };
  const aim: Aim = { at, zone };
  return { input, aim, nega, quota, plan, info, spentDisc, choices };
}

function resolveLaunch(
  state: RunState,
  prepared: ReturnType<typeof prepareLaunch>,
  drop: DropResult,
): StepResult {
  const { aim, nega, quota, plan, info, spentDisc, choices } = prepared;
  const payout = drop.settlement.payout;
  const roundScore = applyRoundPayout(state.roundScore, payout, nega);
  // Parts used up in the drop (a shattered Glass Peg, a burnt-out Fuse) leave the board.
  const placements = drop.spent.length
    ? state.placements.filter((p) => !drop.spent.includes(p.pegId))
    : state.placements;
  const nextMemory =
    nega && payout > 0
      ? bumpPartMemory(
          placements.filter((p) => p.pegId !== state.exhibits?.pawn),
          drop.memory,
          'debtCollector',
        )
      : drop.memory;
  const columns = drop.closingColumns;
  const next = { ...state };
  delete next.bid;
  if (plan.visitor || visitorFor(state.seed, state.round + 1))
    next.house = rememberDrop(plan, drop.ledger);
  else delete next.house;
  const used = { ...state.exhibits?.used };
  let stake = 0;
  for (const event of drop.ledger) {
    if (event.kind !== 'relic' || event.cardStamp) continue;
    if (event.relic === 'bookmark' || event.relic === 'safetyPin' || event.relic === 'allIn')
      used[event.relic] = true;
    if (event.relic === 'allIn') stake -= event.cash;
  }
  for (const id of ['allIn', 'stencil', 'badPress', 'bookmark', 'vanishingPoint'] as const)
    delete choices[id];
  const exhibits: ExhibitState = { ...state.exhibits, trace: rememberPath(drop), choices, used };
  const played: RunState = {
    ...next,
    exhibits,
    ...(columns && { closingColumns: columns }),
    placements,
    boardMemory: nextMemory,
    ...(spentDisc && {
      discRack: rackOf(state).filter((_, i, rack) => i !== rack.indexOf(spentDisc)),
      discRanks: designRanks(state),
    }),
    loadedDisc: nega ? (state.loadedDisc ?? null) : null,
    discRank: nega ? (state.discRank ?? 0) : 0,
    roundScore,
    ...(drop.galtonCenterChips !== undefined && { galtonCenterChips: drop.galtonCenterChips }),
    dropsLeft: state.dropsLeft - 1,
    dropIndex: state.dropIndex + 1,
    cash: state.cash + drop.cashEarned,
    stats: {
      ...state.stats,
      drops: state.stats.drops + 1,
      bestDrop: nega ? state.stats.bestDrop : Math.max(state.stats.bestDrop, payout),
      totalScore: Math.max(0, state.stats.totalScore + roundScore - state.roundScore),
      crossings: state.stats.crossings + drop.stats.physicalCrossings,
      partsInstalled: state.stats.partsInstalled,
      cashEarned: state.stats.cashEarned + drop.cashEarned + stake,
    },
  };
  const report = {
    drop,
    aim,
    applied: {
      before: state.roundScore,
      requested: nega ? -payout : payout,
      after: roundScore,
      delta: roundScore - state.roundScore,
      cashBefore: state.cash,
      dropCash: drop.cashEarned,
      cashAfterDrop: played.cash,
      quota,
    },
  };
  // Every drop of a daily board counts, with or without the goal.
  if (state.daily)
    return played.dropsLeft > 0
      ? { state: played, ...report, outcome: 'continue' }
      : { state: { ...played, phase: 'lost' }, ...report, outcome: 'finished' };
  if (played.roundScore >= quota && (!columns || columns.length >= HARD_CLOSING_COLUMNS)) {
    if (state.stage === 1 || state.stage === 2) {
      const stage = state.stage === 1 ? 2 : 3;
      return {
        state: {
          ...played,
          exhibits: { ...exhibits, used: {} },
          stage,
          galtonCenterChips: 0,
          roundScore: 0,
          dropsLeft: stageDrops(state, stage),
        },
        ...report,
        outcome: 'stage',
      };
    }
    const { earned, endlessBonus } = clearRewards(played);
    const seals = sealsForRound(state.round) + earned.seals + endlessBonus;
    const { state: melted, melted: meltedParts } = meltCrucibles({
      ...played,
      roundsCleared: played.roundsCleared + 1,
    });
    const roundExhibits = { ...melted.exhibits, used: {} };
    delete roundExhibits.pawn;
    delete choices.safetyPin;
    const cleared = {
      ...melted,
      exhibits: roundExhibits,
      stats: {
        ...melted.stats,
        ...(earned.seals && { overkillSeals: (melted.stats.overkillSeals ?? 0) + earned.seals }),
        ...(endlessBonus && { endlessSeals: (melted.stats.endlessSeals ?? 0) + endlessBonus }),
      },
    };
    const extra = meltedParts.length ? { melted: meltedParts } : {};
    if (!info.endless && state.round + 1 > ROUNDS.length && !state.won) {
      return {
        state: {
          ...cleared,
          ...(cleared.exhibits.hold && {
            cash: cleared.cash + 1,
            exhibits: withoutHold(cleared.exhibits),
          }),
          phase: 'won',
          won: true,
        },
        ...report,
        seals,
        outcome: 'won',
        ...extra,
      };
    }
    return { state: enterWorkshop(cleared), ...report, seals, outcome: 'cleared', ...extra };
  }
  if (played.dropsLeft <= 0) {
    return { state: { ...played, phase: 'lost' }, ...report, outcome: 'lost' };
  }
  return { state: played, ...report, outcome: 'continue' };
}

/**
 * Each Crucible, in peg order, melts the part to its left in the same row (a pair goes whole)
 * and adds that part's price to what it keeps.
 */
function meltCrucibles(state: RunState): {
  state: RunState;
  melted: { pegId: number; part: PartId }[];
} {
  if (!state.placements.some((p) => p.part === 'crucible')) return { state, melted: [] };
  const cabinet = cabinetOf(state);
  const pegs = buildPegs(cabinet);
  const map = placementMap(state.placements);
  const facing = facingMap(state.placements);
  const memory = state.boardMemory ?? EMPTY_BOARD;
  const pegMemory = { ...memory.pegs };
  const melted: { pegId: number; part: PartId }[] = [];
  for (const { pegId } of state.placements) {
    if (state.exhibits?.pawn === pegId || map.get(pegId) !== 'crucible') continue;
    const peg = pegs[pegId]!;
    if (peg.col === 0) continue;
    const left = pegId - 1;
    const part = map.get(left);
    if (!part || state.exhibits?.pawn === left) continue;
    melted.push({ pegId: left, part });
    pegMemory[pegId] = (pegMemory[pegId] ?? 0) + PARTS[part].price;
    for (const id of displacedBy(cabinet, map, [left])) {
      map.delete(id);
      facing.delete(id);
      delete pegMemory[id];
    }
  }
  return {
    state: {
      ...state,
      placements: sortPlacements(map, facing, state.placements),
      boardMemory: { ...memory, pegs: pegMemory },
    },
    melted,
  };
}
export { socketsFor } from '../cabinet.ts';
/** Parts that placing here would remove (a Stitch Pair goes as a whole). */
export function displacedBy(
  cabinet: Cabinet,
  placements: ReadonlyMap<number, PartId>,
  sockets: readonly number[],
): number[] {
  const removed = new Set<number>();
  for (const socket of sockets) {
    const existing = placements.get(socket);
    if (!existing) continue;
    removed.add(socket);
    if (isPairedPart(existing)) {
      for (const id of socketsFor(cabinet, existing, socket) ?? [])
        if (placements.get(id) === existing) removed.add(id);
    }
  }
  return [...removed].sort((a, b) => a - b);
}

export function editInstalledPeg<T extends Placement>(
  cabinet: Cabinet,
  placements: readonly T[],
  edit: PegEdit,
  blocked: ReadonlySet<number>,
): { placements: T[]; from: number[]; to: number[] } | null {
  const map = placementMap(placements);
  const from = displacedBy(cabinet, map, [edit.pegId]);
  const source = placements.find((p) => p.pegId === edit.pegId);
  if (!source || source.part !== edit.part || (source.rank ?? 0) !== edit.rank) return null;
  const to = edit.to === undefined ? [] : socketsFor(cabinet, source.part, edit.to);
  if (
    !to ||
    (to.length && to.length !== from.length) ||
    to.some((id) => map.has(id) || blocked.has(id))
  )
    return null;
  const next = placements.flatMap((p) => {
    const index = from.indexOf(p.pegId);
    if (index === -1) return [p];
    const id = to[index];
    return id === undefined ? [] : [{ ...p, pegId: id }];
  });
  return { placements: next.sort((a, b) => a.pegId - b.pegId), from, to };
}

function place(state: RunState, target: number | RelicId, orientation?: Facing): StepResult {
  if (orientation !== undefined && !isFacing(orientation))
    return reject(state, 'Choose a valid direction');
  const workshop = state.workshop;
  const pending = workshop?.pending;
  if (state.phase !== 'placing' || !workshop || !pending) return reject(state, 'Nothing to place');
  const cabinet = cabinetOf(state);
  if (pending.source === 'stamp') {
    if (typeof target === 'string') {
      const blocked = cardStampBlock(
        state.relics,
        state.cardStamps,
        target,
        pending.stamp,
        state.relicRanks?.[target],
      );
      if (blocked) return reject(state, blocked);
    } else {
      if (pending.stamp === 'nonEuclidean')
        return reject(state, 'Non-Euclidean needs a gallery card');
      if (!buildPegs(cabinet)[target]) return reject(state, 'No peg there');
    }
    if (pending.price > state.cash) return reject(state, 'Not enough cash');
    // One stamp per peg: a new one replaces the old.
    const stamps = stampMap(state.stamps);
    if (typeof target === 'number') stamps.set(target, pending.stamp);
    const nextOffers =
      pending.shopIndex !== undefined && workshop.shopOffers
        ? workshop.shopOffers.map((o, i) => (i === pending.shopIndex ? null : o))
        : workshop.shopOffers;
    const memory = state.boardMemory ?? EMPTY_BOARD;
    const nextMemory =
      typeof target === 'number' ? bumpPartMemory(state.placements, memory, 'monolith') : memory;
    return {
      state: {
        ...state,
        phase: 'workshop',
        cash: state.cash - pending.price,
        boardMemory: nextMemory,
        ...(typeof target === 'string'
          ? { cardStamps: { ...state.cardStamps, [target]: pending.stamp } }
          : {
              stamps: [...stamps]
                .sort((a, b) => a[0] - b[0])
                .map(
                  ([id, stamp]) =>
                    (id !== target ? state.stamps?.find((p) => p.pegId === id) : undefined) ?? {
                      pegId: id,
                      stamp,
                    },
                ),
            }),
        workshop: {
          ...workshop,
          ...(nextOffers !== undefined ? { shopOffers: nextOffers } : {}),
          ...(pending.shopIndex === undefined
            ? { shopStamps: (workshop.shopStamps ?? []).filter((_, i) => i !== pending.index) }
            : {}),
          pending: null,
          undo: [...workshop.undo, snapshot(state, workshop)],
        },
      },
    };
  }
  if (typeof target !== 'number') return reject(state, 'Parts need a peg');
  const pegId = target;
  const sockets = socketsFor(cabinet, pending.part, pegId);
  if (!sockets) return reject(state, 'That socket cannot take this part');
  if (sockets.some((n) => n === state.exhibits?.pawn)) return reject(state, 'Pawned until Closing');
  if (pending.price > state.cash) return reject(state, 'Not enough cash');
  const map = placementMap(state.placements);
  const facing = facingMap(state.placements);
  const memory = state.boardMemory ?? EMPTY_BOARD;
  const pegMemory = { ...memory.pegs };
  for (const id of displacedBy(cabinet, map, sockets)) {
    delete pegMemory[id];
    map.delete(id);
    facing.delete(id);
  }
  const pegs = buildPegs(cabinet);
  for (const id of sockets) {
    map.set(id, pending.part);
    if (pending.part === 'vaneMagnet')
      facing.set(id, orientation ?? defaultFacing(cabinet, pegs[id]!));
  }
  // If this shop part carries a pre-attached stamp, strike it onto the peg(s).
  let nextStamps = state.stamps;
  if (pending.stamp) {
    const stamps = stampMap(state.stamps);
    for (const id of sockets) stamps.set(id, pending.stamp);
    nextStamps = [...stamps]
      .sort((a, b) => a[0] - b[0])
      .map(
        ([id, stamp]) =>
          (!sockets.includes(id) ? state.stamps?.find((p) => p.pegId === id) : undefined) ?? {
            pegId: id,
            stamp,
          },
      );
  }
  const nextOffers =
    pending.source === 'shop' && pending.shopIndex !== undefined && workshop.shopOffers
      ? workshop.shopOffers.map((o, i) => (i === pending.shopIndex ? null : o))
      : workshop.shopOffers;
  const nextPlacements = sortPlacements(map, facing, state.placements, sockets);
  const nextMemory = bumpPartMemory(
    nextPlacements,
    { ...memory, pegs: pegMemory },
    'monolith',
    sockets,
  );
  return {
    state: {
      ...state,
      phase: 'workshop',
      cash: state.cash - pending.price,
      boardMemory: nextMemory,
      placements: nextPlacements,
      ...(nextStamps !== undefined ? { stamps: nextStamps } : {}),
      stats: { ...state.stats, partsInstalled: state.stats.partsInstalled + 1 },
      workshop: {
        ...workshop,
        ...(pending.source === 'prize' && { prizes: { ...workshop.prizes, pack: false } }),
        draftTaken: workshop.draftTaken || pending.source === 'draft',
        ...(nextOffers !== undefined ? { shopOffers: nextOffers } : {}),
        shopPart:
          pending.source === 'shop' && pending.shopIndex === undefined ? null : workshop.shopPart,
        pending: null,
        undo: [...workshop.undo, snapshot(state, workshop)],
      },
    },
  };
}

function turnMagnet(state: RunState, pegId: number): StepResult {
  if (state.phase !== 'aiming' && state.phase !== 'workshop' && state.phase !== 'placing') {
    return reject(state, 'Magnets turn between drops and in the workshop');
  }
  const magnet = state.placements.find((p) => p.pegId === pegId && p.part === 'vaneMagnet');
  if (!magnet) return reject(state, 'No Vane Magnet there');
  const cabinet = cabinetOf(state);
  const facing = turnFacing(magnet.facing ?? defaultFacing(cabinet, buildPegs(cabinet)[pegId]!));
  return {
    state: {
      ...state,
      placements: state.placements.map((p) => (p === magnet ? { ...p, facing } : p)),
    },
  };
}

/** How a Vane Magnet points, in words (the socket list and announcements). */
export function facingName(state: RunState, pegId: number): string | null {
  const magnet = state.placements.find((p) => p.pegId === pegId && p.part === 'vaneMagnet');
  if (!magnet) return null;
  const cabinet = cabinetOf(state);
  return FACING_NAMES[magnet.facing ?? defaultFacing(cabinet, buildPegs(cabinet)[pegId]!)]!;
}

export function step(state: RunState, command: Command): StepResult {
  const w = state.workshop;
  const pawn = state.exhibits?.pawn;
  if (pawn !== undefined && 'pegId' in command && command.pegId === pawn)
    return reject(state, 'Pawned until Closing');
  if (!w || (w.purchases === undefined && !state.exhibits?.hold))
    return applyCommand(state, command);
  const paidPlacement =
    (command.type === 'place' || command.type === 'stampCard') &&
    w.pending &&
    w.pending.source !== 'draft' &&
    w.pending.source !== 'prize';
  const buying = command.type.startsWith('buy') || command.type === 'collectHold' || paidPlacement;
  const result = applyCommand(state, command);
  const collected =
    command.type === 'collectHold' ||
    (paidPlacement &&
      w.pending?.shopIndex === w.shopOffers?.length &&
      state.exhibits?.hold?.due === w.nextRound);
  if (buying && !result.rejected && result.state.phase === 'workshop' && result.state.workshop) {
    return {
      ...result,
      state: {
        ...result.state,
        ...(collected && { exhibits: withoutHold(result.state.exhibits) }),
        workshop: { ...result.state.workshop, purchases: (w.purchases ?? 0) + 1 },
      },
    };
  }
  return result;
}

// Leaving a legal offer behind costs the deposit. An unusable offer returns it.
export function holdUnavailable(state: RunState): boolean {
  const o = state.exhibits?.hold?.offer;
  if (!o) return false;
  if (o.kind === 'disc') return !!packKeepBlock(state, 'plonk');
  if (o.kind === 'relic') return !!relicPurchaseBlock(state.relics, o.relic, state.cardStamps);
  if (o.kind === 'stamp' && o.stamp === 'nonEuclidean')
    return !state.relics.some(
      (id) => !cardStampBlock(state.relics, state.cardStamps, id, o.stamp, state.relicRanks?.[id]),
    );
  return false;
}

function withoutHold(state?: ExhibitState) {
  const ex = { ...state };
  delete ex.hold;
  return ex;
}

function applyCommand(state: RunState, command: Command): StepResult {
  const workshop = state.workshop;
  switch (command.type) {
    case 'armDisc': {
      const { disc } = command;
      if (state.phase !== 'aiming' && state.phase !== 'workshop')
        return reject(state, 'Choose a PLONK between drops');
      if (workshop && openPack(workshop)) return reject(state, 'Finish the pack first');
      const rack = rackOf(state);
      if (disc !== null && !rack.includes(disc)) return reject(state, 'PLONK unavailable');
      const ranks = designRanks(state);
      return {
        state: {
          ...state,
          discRack: rack,
          discRanks: ranks,
          loadedDisc: disc,
          discRank: disc ? (ranks[disc] ?? 0) : 0,
        },
      };
    }
    case 'configure': {
      const { id, values } = command;
      if (
        !isExhibit(id) ||
        !state.relics.includes(id) ||
        !['aiming', 'workshop'].includes(state.phase)
      )
        return reject(state, 'Select an owned frame between drops');
      const ex = { ...state.exhibits };
      const cab = cabinetOf(state);
      const mode = EXHIBITS[id].mode;
      const [a = -1, b = -1] = values;
      if (workshop && openPack(workshop)) return reject(state, 'Finish the pack first');
      if (mode === 'pawn' || mode === 'reserve') {
        if (!workshop || values.length !== 1 || !Number.isSafeInteger(a))
          return reject(state, 'Choose an item in the Workshop');
        const next = { ...workshop, undo: [...workshop.undo, snapshot(state, workshop)] };
        if (id === 'pawnShop') {
          const item = state.placements.find((p) => p.pegId === a);
          if (!item || isPairedPart(item.part) || ex.pawn !== undefined)
            return reject(state, 'Choose one unpaired peg');
          ex.pawn = a;
          return {
            state: {
              ...state,
              exhibits: ex,
              workshop: next,
              cash: state.cash + strength('pawnShop', state.relicRanks?.pawnShop),
            },
          };
        }
        const offer = workshop.shopOffers?.[a];
        if (!offer || ex.hold || state.cash < 1)
          return reject(state, 'Choose one shelf item and pay $1');
        ex.hold = {
          offer,
          due: workshop.nextRound + 1,
          price: Math.max(
            1,
            shopOfferPrice(offer, workshop.purchases) -
              1 -
              strength('layaway', state.relicRanks?.layaway),
          ),
        };
        return {
          state: {
            ...state,
            exhibits: ex,
            cash: state.cash - 1,
            workshop: {
              ...next,
              shopOffers: workshop.shopOffers!.map((v, i) => (i === a ? null : v)),
            },
          },
        };
      }
      if ((mode === 'pin' || mode === 'stake') && workshop)
        return reject(state, 'Set this on the board before release');
      if ((id === 'bookmark' || id === 'allIn') && ex.used?.[id])
        return reject(state, 'Already used this stage');
      if (!validSetup(state, cab, id, values)) return reject(state, 'That target is unavailable');
      const choices = { ...ex.choices };
      if (values.length) choices[id] = [...values];
      else delete choices[id];
      ex.choices = choices;
      if (id === 'safetyPin') {
        if (state.dropIndex > 0 || encounter(state, cab).covered.includes(state.relics.indexOf(id)))
          return reject(state, 'Pin before the first drop with an exposed frame');
        const prior = state.exhibits?.choices?.safetyPin;
        if (!values.length && !prior) return { state };
        const from = prior?.[1] ?? a;
        if (values.length && prior && a !== from)
          return reject(state, 'Reset your existing pin first');
        const to = values.length ? b : prior![0]!;
        if (state.placements.some((p) => p.pegId === to))
          return reject(state, 'Original socket occupied');
        if (values.length) choices.safetyPin = [prior?.[0] ?? a, to];
        return {
          state: {
            ...state,
            exhibits: ex,
            hazards: state.hazards.map((h) => (h.pegId === from ? { ...h, pegId: to } : h)),
          },
        };
      }
      return { state: { ...state, exhibits: ex } };
    }
    case 'bid': {
      const plan = encounter(state, cabinetOf(state));
      if (
        state.phase !== 'aiming' ||
        state.bid ||
        plan.visitor !== 'auctioneer' ||
        !['pass', 'premium'].includes(command.offer)
      )
        return reject(state, 'Bidding is closed.');
      const cost = plan.price + (command.offer === 'premium' ? HOUSE_RULES.premiumExtra : 0);
      if (state.cash < cost) return reject(state, 'Not enough cash');
      return { state: { ...state, cash: state.cash - cost, bid: command.offer } };
    }
    case 'launch':
      return launch(state, command.at);
    case 'upgradePart': {
      const part = state.placements.find((p) => p.pegId === command.pegId);
      if (!part) return reject(state, 'No installed part on that peg');
      return applyCommand(state, {
        type: 'upgradeCard',
        pegId: part.pegId,
        ability: part.part,
        rank: part.rank ?? 0,
      });
    }
    case 'editPeg': {
      if (state.phase !== 'workshop' && state.phase !== 'aiming')
        return reject(state, 'Finish placing first');
      const result = editInstalledPeg(
        cabinetOf(state),
        state.placements,
        command,
        new Set(state.hazards.map((h) => h.pegId)),
      );
      if (!result) return reject(state, 'That peg or socket has changed');
      if ([...result.from, ...result.to].some((n) => n === state.exhibits?.pawn))
        return reject(state, 'Pawned until Closing');
      const memory = state.boardMemory ?? EMPTY_BOARD;
      const pegs = { ...memory.pegs };
      for (const [i, id] of result.from.entries()) {
        const dest = result.to[i];
        delete pegs[id];
        if (dest !== undefined) {
          delete pegs[dest];
          if (memory.pegs[id] !== undefined) pegs[dest] = memory.pegs[id];
        }
      }
      return {
        state: {
          ...state,
          placements: result.placements,
          boardMemory: { ...memory, pegs },
          workshop: workshop
            ? { ...workshop, undo: [...workshop.undo, snapshot(state, workshop)] }
            : null,
        },
      };
    }
    case 'upgradeCard': {
      const { ability, pegId, rank } = command;
      const part = state.placements.find((p) => p.pegId === pegId && p.part === ability);
      if (!(state.phase === 'workshop' && workshop) && !(state.phase === 'aiming' && part))
        return reject(state, 'Upgrade between levels');
      const relic = pegId === undefined ? state.relics.find((r) => r === ability) : undefined;
      const disc = pegId === undefined ? rackOf(state).find((id) => id === ability) : undefined;
      if (!part && !relic && !disc) return reject(state, 'Card is no longer here');
      const current =
        part?.rank ??
        (relic ? state.relicRanks?.[relic] : disc ? designRanks(state)[disc] : 0) ??
        0;
      const cost = runUpgradeCost(ability, current);
      if (rank !== current || cost === undefined) return reject(state, 'Card level changed');
      const price = workshop?.prizes?.upgrade ? 0 : cost;
      if (state.cash < price) return reject(state, 'Not enough run cash');
      const ids = part
        ? displacedBy(cabinetOf(state), placementMap(state.placements), [part.pegId])
        : [];
      const nextMemory = part
        ? bumpPartMemory(state.placements, state.boardMemory ?? EMPTY_BOARD, 'monolith')
        : state.boardMemory;
      return {
        state: {
          ...state,
          cash: state.cash - price,
          ...(nextMemory !== undefined ? { boardMemory: nextMemory } : {}),
          ...(part
            ? {
                placements: state.placements.map((p) =>
                  ids.includes(p.pegId) ? { ...p, rank: rank + 1 } : p,
                ),
              }
            : {}),
          ...(relic ? { relicRanks: { ...state.relicRanks, [relic]: rank + 1 } } : {}),
          ...(disc && {
            discRanks: { ...designRanks(state), [disc]: rank + 1 },
            ...(disc === state.loadedDisc && { discRank: rank + 1 }),
          }),
          workshop: workshop
            ? {
                ...workshop,
                ...(workshop.prizes?.upgrade && { prizes: { ...workshop.prizes, upgrade: false } }),
                undo: [...workshop.undo, snapshot(state, workshop)],
              }
            : null,
        },
      };
    }
    case 'pickPrize':
    case 'claimSavant': {
      if (state.phase !== 'workshop' || !workshop || openPack(workshop))
        return reject(state, 'Finish the current selection first');
      if (command.type === 'pickPrize') {
        if (!workshop.prizes?.pack || !prizePegs(state).includes(command.part))
          return reject(state, 'No such prize');
        return {
          state: {
            ...state,
            phase: 'placing',
            workshop: { ...workshop, pending: { source: 'prize', part: command.part, price: 0 } },
          },
        };
      }
      if (
        !workshop.prizes?.savant ||
        !Object.hasOwn(RELICS, command.relic) ||
        !isSavant(command.relic) ||
        !soldOn(state.cabinetId, command.relic)
      )
        return reject(state, 'No Savant selection');
      const block = relicPurchaseBlock(state.relics, command.relic, state.cardStamps);
      if (block) return reject(state, block);
      return {
        state: {
          ...state,
          relics: [...state.relics, command.relic],
          workshop: {
            ...workshop,
            prizes: { ...workshop.prizes, savant: false },
            undo: [...workshop.undo, snapshot(state, workshop)],
          },
        },
      };
    }
    case 'pickDraft': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      if (workshop.draftTaken) return reject(state, 'The draft is already taken');
      const part = workshop.draft[command.index];
      if (!part) return reject(state, 'No such draft offer');
      return {
        state: {
          ...state,
          phase: 'placing',
          workshop: { ...workshop, pending: { source: 'draft', part, price: 0 } },
        },
      };
    }
    case 'buyDisc': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      if (packKeepBlock(state, 'plonk')) return reject(state, 'PLONK rack full');
      if (!Object.hasOwn(DISCS, command.disc)) return reject(state, 'Unknown PLONK');
      const disc = DISCS[command.disc];
      if (disc.price > state.cash) return reject(state, 'Cannot buy that PLONK');
      return {
        state: {
          ...state,
          discRack: [...rackOf(state), command.disc],
          cash: state.cash - disc.price,
          workshop: { ...workshop, undo: [...workshop.undo, snapshot(state, workshop)] },
        },
      };
    }
    case 'buyPart': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      const part = workshop.shopPart;
      if (!part) return reject(state, 'The shop part is sold');
      const price = PARTS[part].price;
      if (price > state.cash) return reject(state, 'Not enough cash');
      return {
        state: {
          ...state,
          phase: 'placing',
          workshop: { ...workshop, pending: { source: 'shop', part, price } },
        },
      };
    }
    case 'buyStamp': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      const stamp = workshop.shopStamps?.[command.index];
      if (!stamp) return reject(state, 'No such motif');
      if (
        stamp === 'nonEuclidean' &&
        !state.relics.some(
          (id) =>
            !cardStampBlock(state.relics, state.cardStamps, id, stamp, state.relicRanks?.[id]),
        )
      )
        return reject(state, 'Needs an eligible card');
      const price = STAMPS[stamp].price;
      if (price > state.cash) return reject(state, 'Not enough cash');
      return {
        state: {
          ...state,
          phase: 'placing',
          workshop: {
            ...workshop,
            pending: { source: 'stamp', stamp, index: command.index, price },
          },
        },
      };
    }
    case 'collectHold':
    case 'buyShopOffer': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      const hold = state.exhibits?.hold;
      const collecting = command.type === 'collectHold';
      if (collecting && (!hold || hold.due !== workshop.nextRound || openPack(workshop)))
        return reject(state, 'No reservation due');
      const index = collecting ? (workshop.shopOffers?.length ?? 0) : command.index;
      const offer = collecting ? hold!.offer : workshop.shopOffers?.[index];
      if (!offer) return reject(state, 'That item is sold');
      const price = collecting ? hold!.price : shopOfferPrice(offer, workshop.purchases);
      if (price > state.cash) return reject(state, 'Not enough cash');
      const clearOffer = (workshop.shopOffers ?? []).map((o, i) => (i === index ? null : o));
      if (offer.kind === 'part') {
        return {
          state: {
            ...state,
            phase: 'placing',
            workshop: {
              ...workshop,
              pending: {
                source: 'shop',
                part: offer.part,
                price,
                ...(offer.stamp ? { stamp: offer.stamp } : {}),
                shopIndex: index,
              },
            },
          },
        };
      }
      if (offer.kind === 'stamp') {
        if (
          offer.stamp === 'nonEuclidean' &&
          !state.relics.some(
            (id) => !cardStampBlock(state.relics, state.cardStamps, id, 'nonEuclidean'),
          )
        )
          return reject(state, 'Needs an eligible card');
        return {
          state: {
            ...state,
            phase: 'placing',
            workshop: {
              ...workshop,
              pending: {
                source: 'stamp',
                stamp: offer.stamp,
                index: index,
                shopIndex: index,
                price,
              },
            },
          },
        };
      }
      if (offer.kind === 'disc') {
        if (packKeepBlock(state, 'plonk')) return reject(state, 'PLONK rack full');
        return {
          state: {
            ...state,
            discRack: [...rackOf(state), offer.disc],
            cash: state.cash - price,
            workshop: {
              ...workshop,
              shopOffers: clearOffer,
              undo: [...workshop.undo, snapshot(state, workshop)],
            },
          },
        };
      }
      const relic = orientLedger(offer.relic, collecting ? undefined : command.ledgerAxis);
      const blocked = relicPurchaseBlock(state.relics, relic, state.cardStamps);
      if (blocked) return reject(state, blocked);
      return {
        state: {
          ...state,
          cash: state.cash - price,
          relics: [...state.relics, relic],
          workshop: {
            ...workshop,
            shopOffers: clearOffer,
            undo: [...workshop.undo, snapshot(state, workshop)],
          },
        },
      };
    }
    case 'place':
      return place(state, command.pegId, command.facing);
    case 'turnMagnet':
      return turnMagnet(state, command.pegId);
    case 'cancelPlacement': {
      if (state.phase !== 'placing' || !workshop) return reject(state, 'Nothing to cancel');
      return { state: { ...state, phase: 'workshop', workshop: { ...workshop, pending: null } } };
    }
    case 'stampCard':
      return place(state, command.relic);
    case 'sellRelic': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      const id = command.relic;
      if (!state.relics.includes(id)) return reject(state, 'Card not owned');
      const ranks = { ...state.relicRanks };
      delete ranks[id];
      const cardStamps = { ...state.cardStamps };
      delete cardStamps[id];
      return {
        state: {
          ...state,
          cash: state.cash + relicSaleValue(id),
          ...(state.exhibits && {
            exhibits: {
              ...state.exhibits,
              choices: Object.fromEntries(
                Object.entries(state.exhibits.choices ?? {}).filter(([key]) => key !== id),
              ),
            },
          }),
          relics: state.relics.filter((owned) => owned !== id),
          relicRanks: ranks,
          cardStamps,
          workshop: { ...workshop, undo: [...workshop.undo, snapshot(state, workshop)] },
        },
      };
    }
    case 'launchEnd':
    case 'setChord': {
      if (!['aiming', 'workshop'].includes(state.phase))
        return reject(state, 'Adjust the frame between drops');
      if (command.type === 'launchEnd') {
        if (!state.relics.includes('antipodeLauncher') || typeof command.top !== 'boolean')
          return reject(state, 'Choose an owned launcher');
        return { state: { ...state, launchTop: command.top } };
      }
      const [a, b] = command.pair,
        pegs = buildPegs(cabinetOf(state));
      if (
        !state.relics.includes('euclidsChord') ||
        a === b ||
        ![a, b].every((p) => Number.isInteger(p) && pegs[p])
      )
        return reject(state, 'Choose two different portal pegs');
      return { state: { ...state, chord: [a, b] } };
    }
    case 'reorderGallery': {
      if (state.phase !== 'workshop' && state.phase !== 'placing' && state.phase !== 'aiming')
        return reject(state, 'Rearrange the gallery between drops');
      const relics = reorderGallery(state.relics, command.from, command.to);
      if (!relics) return reject(state, 'No card in that frame');
      if (command.from === command.to) return { state };
      return { state: { ...state, relics } };
    }
    case 'buyRelic': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      const offered = workshop.shopRelics[command.index];
      if (!offered) return reject(state, 'No such relic');
      const relic = orientLedger(offered, command.ledgerAxis);
      const blocked = relicPurchaseBlock(state.relics, relic, state.cardStamps);
      if (blocked) return reject(state, blocked);
      const price = RELICS[relic].price;
      if (price > state.cash) return reject(state, 'Not enough cash');
      return {
        state: {
          ...state,
          cash: state.cash - price,
          relics: [...state.relics, relic],
          workshop: {
            ...workshop,
            shopRelics: workshop.shopRelics.filter((_, i) => i !== command.index),
            undo: [...workshop.undo, snapshot(state, workshop)],
          },
        },
      };
    }
    case 'buyPack': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      if (!(PAID_PACKS as readonly string[]).includes(command.pack))
        return reject(state, 'No such pack');
      if (workshop.packs?.[command.pack]) return reject(state, 'That pack is opened');
      const price = PACKS[command.pack].price;
      if (price > state.cash) return reject(state, 'Not enough cash');
      const keepBlock = packKeepBlock(state, command.pack);
      if (keepBlock) return reject(state, keepBlock);
      const cards = packCards(
        state.seed,
        command.pack,
        workshop.nextRound,
        workshop.rerolls,
        state.relics,
        state,
      );
      if (cards.length === 0) return reject(state, 'That pack is empty');
      return {
        state: {
          ...state,
          cash: state.cash - price,
          // An opened pack shows its cards, so like a reroll it locks in everything before it.
          workshop: {
            ...workshop,
            packs: { ...workshop.packs, [command.pack]: { cards, done: false } },
            undo: [],
          },
        },
      };
    }
    case 'pickPack': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      const opened = workshop.packs?.[command.pack];
      if (!opened || opened.done) return reject(state, 'No open pack');
      const card = opened.cards[command.index];
      if (card === undefined) return reject(state, 'No such card');
      const packs = { ...workshop.packs, [command.pack]: { ...opened, done: true } };
      const nextWorkshop = {
        ...workshop,
        packs,
        undo: [...workshop.undo, snapshot(state, workshop)],
      };
      if (command.pack === 'plonk') {
        if (packKeepBlock(state, 'plonk')) return reject(state, 'PLONK rack full');
        if (!Object.hasOwn(DISCS, card)) return reject(state, 'Unknown PLONK');
        return {
          state: { ...state, discRack: [...rackOf(state), card as DiscId], workshop: nextWorkshop },
        };
      }
      if (!Object.hasOwn(RELICS, card)) return reject(state, 'Unknown card');
      const relic = orientLedger(card as RelicId, command.ledgerAxis);
      const blocked = relicPurchaseBlock(state.relics, relic, state.cardStamps);
      if (blocked) return reject(state, blocked);
      return {
        state: { ...state, relics: [...state.relics, relic], workshop: nextWorkshop },
      };
    }
    case 'skipPack': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      const opened = workshop.packs?.[command.pack];
      if (!opened || opened.done) return reject(state, 'No open pack');
      return {
        state: {
          ...state,
          workshop: {
            ...workshop,
            packs: { ...workshop.packs, [command.pack]: { ...opened, done: true } },
            undo: [...workshop.undo, snapshot(state, workshop)],
          },
        },
      };
    }
    case 'reroll': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      if (openPack(workshop)) return reject(state, 'Keep or skip a card from the open pack');
      const cost = ECONOMY.rerollCost + workshop.rerolls;
      if (cost > state.cash) return reject(state, 'Not enough cash');
      const rerolls = workshop.rerolls + 1;
      const stock = shopStock(state.seed, workshop.nextRound, rerolls, state.relics, state);
      const offers = shopOffers(state.seed, workshop.nextRound, rerolls, state.relics, state);
      const draft = workshop.draftTaken
        ? workshop.draft
        : draftOffers(
            state.seed,
            workshop.nextRound,
            state.placements,
            rerolls,
            cabinetOf(state),
            state.rung,
          );
      return {
        state: {
          ...state,
          cash: state.cash - cost,
          // A reroll shows new stock, so it locks in everything before it.
          workshop: {
            ...workshop,
            rerolls,
            draft,
            shopOffers: offers,
            shopRelics: stock.relics,
            shopPart: stock.part,
            shopStamps: stock.stamps,
            packs: {},
            undo: [],
          },
        },
      };
    }
    case 'undo': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      const last = workshop.undo[workshop.undo.length - 1];
      if (!last) return reject(state, 'Nothing to undo');
      return {
        state: {
          ...state,
          exhibits: last.exhibits ?? {},
          relicRanks: last.relicRanks ?? {},
          cardStamps: last.cardStamps ?? {},
          discRank: last.discRank ?? 0,
          discRanks: last.discRanks ?? designRanks(last),
          discRack: last.discRack ?? rackOf(last),
          loadedDisc: last.loadedDisc ?? null,
          boardMemory: last.boardMemory ?? EMPTY_BOARD,
          cash: last.cash,
          placements: last.placements,
          // Undo restores what was bought or sold, never how the gallery was arranged since.
          relics: keepArrangement(last.relics, state.relics),
          stamps: last.stamps ?? state.stamps ?? [],
          stats: { ...state.stats, partsInstalled: last.partsInstalled },
          workshop: {
            ...workshop,
            ...(last.prizes && { prizes: last.prizes }),
            draftTaken: last.draftTaken,
            ...(last.purchases === undefined ? {} : { purchases: last.purchases }),
            ...(last.shopOffers !== undefined ? { shopOffers: last.shopOffers } : {}),
            shopRelics: last.shopRelics,
            shopPart: last.shopPart,
            shopStamps: last.shopStamps ?? workshop.shopStamps ?? [],
            packs: last.packs ?? {},
            undo: workshop.undo.slice(0, -1),
          },
        },
      };
    }
    case 'leaveWorkshop': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      if (openPack(workshop)) return reject(state, 'Keep or skip a card from the open pack');
      return {
        state: {
          ...state,
          phase: 'aiming',
          ...(state.exhibits?.hold?.due === workshop.nextRound && {
            exhibits: withoutHold(state.exhibits),
            cash: state.cash + Number(holdUnavailable(state)),
          }),
          round: workshop.nextRound,
          boardMemory: {
            ...(state.boardMemory ?? EMPTY_BOARD),
            ...(state.boardMemory?.hazardStacks ? { hazardStacks: {} } : {}),
            lit: [],
            grounded: false,
          },
          roundScore: 0,
          galtonCenterChips: 0,
          stage: 1,
          dropsLeft: stageDrops(state, 1),
          dropIndex: 0,
          hazards: planHazards(
            workshop.nextRound,
            cabinetOf(state),
            state.placements,
            termsOf(state.rung).hazardsEarly,
          ).hazards,
          workshop: null,
        },
      };
    }
    case 'continueEndless': {
      if (state.phase !== 'won') return reject(state, 'The Contract is not won');
      const endless = { ...state };
      delete endless.closingColumns;
      return { state: enterWorkshop(endless) };
    }
  }
  // Older clients may send a command that has since been retired.
  return reject(state, 'Unknown command');
}
