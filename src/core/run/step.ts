/**
 * The Contract step function: the only way a run changes (docs/architecture.md §4.7).
 *
 * `launch` simulates the drop and folds its result into the state in one step, so a drop is
 * committed the moment it is launched; presentation only plays it back. Invalid commands
 * return the state unchanged with a reason, so the UI can stay simple.
 */

import { buildPegs, cabinetById, edgeSockets, type Cabinet } from '../cabinet.ts';
import { ECONOMY } from '../content/contract.ts';
import { DISCS, type DiscId } from '../content/discs.ts';
import { PARTS, type PartId } from '../content/parts.ts';
import { RELICS } from '../content/relics.ts';
import type { DropResult } from '../events.ts';
import { defaultFacing, FACING_NAMES, turnFacing } from '../facing.ts';
import { deriveSeed } from '../rng.ts';
import { simulateDrop } from '../sim/simulateDrop.ts';
import { meterFor, meterStop, meterX, zoneAt, type Aim } from './aim.ts';
import { plantHazards } from './hazards.ts';
import { draftOffers, shopStock } from './offers.ts';
import {
  EMPTY_BOARD,
  discsForDrop,
  dropsForRound,
  facingMap,
  hazardMap,
  placementMap,
  roundInfo,
  sortPlacements,
  type RunState,
  type Workshop,
  type WorkshopSnapshot,
} from './state.ts';

export type Command =
  /** Drop at `at` on the drop meter (0 = left, AIM.span = right). */
  | { readonly type: 'launch'; readonly at: number }
  | { readonly type: 'pickDraft'; readonly index: number }
  | { readonly type: 'buyDisc'; readonly disc: DiscId }
  | { readonly type: 'buyPart' }
  | { readonly type: 'place'; readonly pegId: number }
  /** Turn a Vane Magnet 45° clockwise: free, between drops or in the workshop. */
  | { readonly type: 'turnMagnet'; readonly pegId: number }
  | { readonly type: 'cancelPlacement' }
  | { readonly type: 'buyRelic'; readonly index: number }
  | { readonly type: 'reroll' }
  | { readonly type: 'undo' }
  | { readonly type: 'leaveWorkshop' }
  | { readonly type: 'continueEndless' };

/** What a launch did to the Contract, for the presentation to announce. */
export type LaunchOutcome = 'continue' | 'cleared' | 'won' | 'lost';

export interface StepResult {
  readonly state: RunState;
  readonly drop?: DropResult;
  /** Where a launch stopped the meter, and the zone it stopped in. */
  readonly aim?: Aim;
  readonly outcome?: LaunchOutcome;
  /** Permanent Mint reward committed by this clear. */
  readonly mintBrass?: number;
  /** Set when the command was not allowed; the state is unchanged. */
  readonly rejected?: string;
}

function reject(state: RunState, reason: string): StepResult {
  return { state, rejected: reason };
}

function cabinetOf(state: RunState): Cabinet {
  const cabinet = cabinetById(state.cabinetId);
  if (!cabinet) throw new Error(`Unknown cabinet ${state.cabinetId}`);
  return cabinet;
}

/** Pay for the cleared round and open the workshop for the next one. */
function enterWorkshop(state: RunState): RunState {
  const nextRound = state.round + 1;
  const pay = ECONOMY.clearCash + state.dropsLeft * ECONOMY.cashPerUnusedDrop;
  const stock = shopStock(state.seed, nextRound, 0, state.relics);
  return {
    ...state,
    phase: 'workshop',
    cash: state.cash + pay,
    // The round's hazards go with it.
    hazards: [],
    workshop: {
      nextRound,
      pay,
      draft: draftOffers(state.seed, nextRound, state.placements),
      draftTaken: false,
      shopRelics: stock.relics,
      shopPart: stock.part,
      rerolls: 0,
      pending: null,
      undo: [],
    },
  };
}

function snapshot(state: RunState, workshop: Workshop): WorkshopSnapshot {
  return {
    loadedDisc: state.loadedDisc ?? null,
    boardMemory: state.boardMemory ?? EMPTY_BOARD,
    cash: state.cash,
    placements: state.placements,
    relics: state.relics,
    draftTaken: workshop.draftTaken,
    shopRelics: workshop.shopRelics,
    shopPart: workshop.shopPart,
    partsInstalled: state.stats.partsInstalled,
  };
}

/**
 * Drop at a meter stop. A crit adds a disc. A negadisc (a red-zone stop) dives through the
 * twist before it plays, and pays its cash, but its payout comes off the round score, which
 * stops at zero.
 */
function launch(state: RunState, stop: number): StepResult {
  if (state.phase !== 'aiming') return reject(state, 'Not aiming');
  if (!Number.isFinite(stop)) return reject(state, 'No meter position');
  const cabinet = cabinetOf(state);
  const info = roundInfo(state.round);
  const at = meterStop(stop);
  const zone = zoneAt(meterFor(state), at);
  const drop = simulateDrop({
    cabinet,
    placements: placementMap(state.placements),
    facing: facingMap(state.placements),
    hazards: hazardMap(state.hazards),
    relics: state.relics,
    roundRule: info.rule,
    x: meterX(cabinet, at),
    discs: discsForDrop(state) + (zone === 'crit' ? 1 : 0),
    memory: state.boardMemory ?? EMPTY_BOARD,
    special: state.loadedDisc ?? null,
    dive: zone === 'red',
    seed: deriveSeed(state.seed, 'drop', state.round, state.dropIndex),
    wallet: state.cash,
    roundsCleared: state.roundsCleared,
  });
  const aim: Aim = { at, zone };
  const payout = drop.settlement.payout;
  const nega = zone === 'red';
  const roundScore = Math.max(0, state.roundScore + (nega ? -payout : payout));
  const played: RunState = {
    ...state,
    boardMemory: drop.memory,
    loadedDisc: null,
    roundScore,
    dropsLeft: state.dropsLeft - 1,
    dropIndex: state.dropIndex + 1,
    cash: state.cash + drop.cashEarned,
    stats: {
      drops: state.stats.drops + 1,
      bestDrop: nega ? state.stats.bestDrop : Math.max(state.stats.bestDrop, payout),
      totalScore: Math.max(0, state.stats.totalScore + roundScore - state.roundScore),
      crossings: state.stats.crossings + drop.stats.physicalCrossings,
      partsInstalled: state.stats.partsInstalled,
      cashEarned: state.stats.cashEarned + drop.cashEarned,
    },
  };
  if (played.roundScore >= info.quota) {
    const mintBrass = Math.floor(info.quota / ECONOMY.quotaPointsPerBrass);
    const cleared = { ...played, roundsCleared: played.roundsCleared + 1 };
    if (!info.endless && roundInfo(state.round + 1).endless && !state.won) {
      return {
        state: { ...cleared, phase: 'won', won: true },
        drop,
        aim,
        mintBrass,
        outcome: 'won',
      };
    }
    return { state: enterWorkshop(cleared), drop, aim, mintBrass, outcome: 'cleared' };
  }
  if (played.dropsLeft <= 0) {
    return { state: { ...played, phase: 'lost' }, drop, aim, outcome: 'lost' };
  }
  return { state: played, drop, aim, outcome: 'continue' };
}

/** Sockets a part would occupy if placed on `pegId`, or null if it cannot go there. */
export function socketsFor(cabinet: Cabinet, part: PartId, pegId: number): number[] | null {
  const peg = buildPegs(cabinet)[pegId];
  if (!peg) return null;
  if (part !== 'stitchPair') return [peg.id];
  const edges = edgeSockets(cabinet, peg.row);
  if (!edges || (edges[0].id !== peg.id && edges[1].id !== peg.id)) return null;
  return [edges[0].id, edges[1].id];
}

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
    if (existing === 'stitchPair') {
      const peg = buildPegs(cabinet)[socket]!;
      for (const edge of edgeSockets(cabinet, peg.row) ?? []) {
        if (placements.get(edge.id) === 'stitchPair') removed.add(edge.id);
      }
    }
  }
  return [...removed].sort((a, b) => a - b);
}

function place(state: RunState, pegId: number): StepResult {
  const workshop = state.workshop;
  const pending = workshop?.pending;
  if (state.phase !== 'placing' || !workshop || !pending) return reject(state, 'Nothing to place');
  const cabinet = cabinetOf(state);
  const sockets = socketsFor(cabinet, pending.part, pegId);
  if (!sockets) return reject(state, 'That socket cannot take this part');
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
    if (pending.part === 'vaneMagnet') facing.set(id, defaultFacing(cabinet, pegs[id]!));
  }
  return {
    state: {
      ...state,
      phase: 'workshop',
      cash: state.cash - pending.price,
      boardMemory: { ...memory, pegs: pegMemory },
      placements: sortPlacements(map, facing),
      stats: { ...state.stats, partsInstalled: state.stats.partsInstalled + 1 },
      workshop: {
        ...workshop,
        draftTaken: workshop.draftTaken || pending.source === 'draft',
        shopPart: pending.source === 'shop' ? null : workshop.shopPart,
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
  const workshop = state.workshop;
  switch (command.type) {
    case 'launch':
      return launch(state, command.at);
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
      if (state.loadedDisc) return reject(state, 'A disc is already loaded');
      if (!Object.hasOwn(DISCS, command.disc)) return reject(state, 'Unknown disc');
      const disc = DISCS[command.disc];
      if (disc.price > state.cash) return reject(state, 'Cannot buy that disc');
      return {
        state: {
          ...state,
          loadedDisc: command.disc,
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
    case 'place':
      return place(state, command.pegId);
    case 'turnMagnet':
      return turnMagnet(state, command.pegId);
    case 'cancelPlacement': {
      if (state.phase !== 'placing' || !workshop) return reject(state, 'Nothing to cancel');
      return { state: { ...state, phase: 'workshop', workshop: { ...workshop, pending: null } } };
    }
    case 'buyRelic': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      const relic = workshop.shopRelics[command.index];
      if (!relic) return reject(state, 'No such relic');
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
    case 'reroll': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      if (ECONOMY.rerollCost > state.cash) return reject(state, 'Not enough cash');
      const rerolls = workshop.rerolls + 1;
      const stock = shopStock(state.seed, workshop.nextRound, rerolls, state.relics);
      return {
        state: {
          ...state,
          cash: state.cash - ECONOMY.rerollCost,
          // A reroll shows new stock, so it locks in everything before it.
          workshop: {
            ...workshop,
            rerolls,
            shopRelics: stock.relics,
            shopPart: stock.part,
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
          loadedDisc: last.loadedDisc ?? null,
          boardMemory: last.boardMemory ?? EMPTY_BOARD,
          cash: last.cash,
          placements: last.placements,
          relics: last.relics,
          stats: { ...state.stats, partsInstalled: last.partsInstalled },
          workshop: {
            ...workshop,
            draftTaken: last.draftTaken,
            shopRelics: last.shopRelics,
            shopPart: last.shopPart,
            undo: workshop.undo.slice(0, -1),
          },
        },
      };
    }
    case 'leaveWorkshop': {
      if (state.phase !== 'workshop' || !workshop) return reject(state, 'Not in the workshop');
      return {
        state: {
          ...state,
          phase: 'aiming',
          round: workshop.nextRound,
          boardMemory: { ...(state.boardMemory ?? EMPTY_BOARD), lit: [], grounded: false },
          roundScore: 0,
          dropsLeft: dropsForRound(state.relics),
          dropIndex: 0,
          hazards: plantHazards(state.seed, workshop.nextRound, cabinetOf(state), state.placements),
          workshop: null,
        },
      };
    }
    case 'continueEndless': {
      if (state.phase !== 'won') return reject(state, 'The Contract is not won');
      return { state: enterWorkshop(state) };
    }
  }
}
