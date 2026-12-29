import type { ScoreOp } from '../scoring.ts';
import type { ExhibitState } from './exhibits.ts';
/**
 * Run state: one serialisable value describing a Contract in progress. Only `step` changes it.
 * docs/architecture.md §4.7.
 */

import type { HouseMemory, Bid } from './visitors.ts';
import { buildPegs, STARTER_CABINET, type Cabinet } from '../cabinet.ts';
import { BOSS_IDS, BOSS_PLAN, BOSSES, type BossDef, type BossId } from '../content/bosses.ts';
import {
  ECONOMY,
  nextEndlessQuota,
  levelQuota,
  stageQuota,
  ROUNDS,
  STAGES,
  type Stage,
  type RoundRuleId,
} from '../content/contract.ts';
import { termsOf } from '../content/ladder.ts';
import { planHazards } from './hazards.ts';
import type { DiscId } from '../content/discs.ts';
import type { HazardId } from '../content/hazards.ts';
import type { Prizes } from './overkill.ts';
import type { PaidPackKind } from '../content/packs.ts';
import type { PartId } from '../content/parts.ts';
import { RELICS, type CardStamps, type RelicId } from '../content/relics.ts';
import type { StampId } from '../content/stamps.ts';
import type { CollectibleId } from '../content/unlocks.ts';
import { PLONK_RANK } from '../content/upgrades.ts';
import type { Facing } from '../facing.ts';
import { createRng, deriveSeed } from '../rng.ts';

export type Phase = 'aiming' | 'workshop' | 'placing' | 'won' | 'lost';

export interface Placement {
  readonly rank?: number;
  readonly pegId: number;
  readonly part: PartId;
  /** The way a Vane Magnet's arrow points (core/facing.ts); other parts have none. */
  readonly facing?: Facing;
}

/** A hazard the house planted for this round (content/hazards.ts). */
export interface HazardPlacement {
  readonly pegId: number;
  readonly hazard: HazardId;
}

/** A stamp struck on a peg (content/stamps.ts). It stays when parts come and go. */
export interface StampPlacement {
  readonly rank?: number;
  readonly pegId: number;
  readonly stamp: StampId;
}

/** One offer on the unified rerollable Workshop shop shelf. */
export type ShopOffer =
  | { readonly kind: 'part'; readonly part: PartId; readonly stamp?: StampId }
  | { readonly kind: 'relic'; readonly relic: RelicId }
  | { readonly kind: 'disc'; readonly disc: DiscId }
  | { readonly kind: 'stamp'; readonly stamp: StampId };

/**
 * Something waiting for a peg: a part drafted (free) or bought (optionally carrying a
 * pre-attached stamp), or a standalone stamp bought from the shop. Paid when placed.
 */
export type Pending =
  | {
      readonly source: 'draft' | 'shop' | 'prize';
      readonly part: PartId;
      readonly price: number;
      readonly stamp?: StampId;
      readonly shopIndex?: number;
    }
  | {
      readonly source: 'stamp';
      readonly stamp: StampId;
      readonly index: number;
      readonly price: number;
      readonly shopIndex?: number;
    };

/** A paid pack opened this restock: the cards it revealed, and whether one was kept or skipped. */
export interface OpenedPack {
  /** Relic ids for a Relic Pack, PLONK (disc) ids for a PLONK Pack. */
  readonly cards: readonly string[];
  readonly done: boolean;
}

/** Paid packs opened since the last restock; an absent pack is still on the shelf. */
export type WorkshopPacks = Partial<Record<PaidPackKind, OpenedPack>>;

/** What undo restores: everything a workshop action can change. */
export interface WorkshopSnapshot {
  readonly prizes?: Prizes;
  readonly exhibits?: ExhibitState;
  readonly discRank?: number;
  readonly discRack?: readonly DiscId[];
  readonly discRanks?: Partial<Record<DiscId, number>>;
  readonly cardStamps?: CardStamps;
  readonly relicRanks?: Partial<Record<RelicId, number>>;
  readonly purchases?: number;
  readonly loadedDisc?: DiscId | null;
  readonly boardMemory?: BoardMemory;
  readonly cash: number;
  readonly placements: readonly Placement[];
  readonly relics: readonly RelicId[];
  readonly draftTaken: boolean;
  readonly shopOffers?: readonly (ShopOffer | null)[];
  readonly shopRelics: readonly RelicId[];
  readonly shopPart: PartId | null;
  readonly partsInstalled: number;
  readonly stamps?: readonly StampPlacement[];
  readonly shopStamps?: readonly StampId[];
  readonly packs?: WorkshopPacks;
}

export interface Workshop {
  readonly prizes?: Prizes;
  readonly purchases?: number;
  /** The round this workshop leads into. */
  readonly nextRound: number;
  /** Cash paid for clearing the round (already in the wallet). */
  readonly pay: number;
  /** Three distinct parts; one may be taken for free. */
  readonly draft: readonly PartId[];
  readonly draftTaken: boolean;
  /** Unified rerollable shop shelf mixing parts (some pre-stamped), discs, relics, and stamps. */
  readonly shopOffers?: readonly (ShopOffer | null)[];
  /** Legacy split shelves (kept populated for save & command compatibility). */
  readonly shopRelics: readonly RelicId[];
  readonly shopPart: PartId | null;
  readonly shopStamps?: readonly StampId[];
  /** Relic and PLONK packs opened since the last restock (absent in older saves: none). */
  readonly packs?: WorkshopPacks;
  readonly rerolls: number;
  readonly pending: Pending | null;
  readonly undo: readonly WorkshopSnapshot[];
}

export interface RunStats {
  readonly overkillSeals?: number;
  /** Only the additional Seals actually awarded, including on migrated runs. */
  readonly endlessSeals?: number;
  readonly drops: number;
  readonly bestDrop: number;
  readonly totalScore: number;
  readonly crossings: number;
  readonly partsInstalled: number;
  readonly cashEarned: number;
}

export interface BoardMemory {
  /** Highest realized direct special score last drop, without motifs or repeats. */
  readonly stencilPrint?: { readonly part: PartId; readonly ops: readonly ScoreOp[] };
  /** One shared pot of uncompensated hazard losses, paid to the next press hit. */
  readonly pressBank?: { readonly chips: number; readonly multMilli: number };
  /** Landing percentages in thousandths, painted onto socket IDs for future drops. */
  readonly coats?: Readonly<Record<number, number>>;

  readonly magnetCash?: number;
  /** Round-local toll notches, shutter slats and signed pan weights by hazard socket. */
  readonly hazardStacks?: Readonly<Record<number, number>>;
  readonly jackpots?: Readonly<Record<number, number>>;
  /** Turnstile direction (0/1) or Escrow chips, signed by the depositing face. */
  readonly pegs: Readonly<Record<number, number>>;
  /** Permanent bonus chips painted onto pegs by Pendulum Weight. */
  readonly painted?: Readonly<Record<number, number>>;
  readonly lastSlab: number | null;
  readonly lit: readonly number[];
  readonly grounded: boolean;
  /** Alternated each drop for Pendulum Drop (0 = blue, 1 = red). */
  readonly dropParity?: 0 | 1;
  /** Previous drop's launch X coordinate for Ghost Reel. */
  readonly lastLaunchX?: number;
  /** Tally Stick notches carried between drops; lose one on a crossing-free drop. */
  readonly tallyNotches?: number;
  /** Both ends share their column's Sympathetic Bins charge across the run. */
  readonly columnLandings?: Readonly<Record<number, number>>;
  readonly rowLedgerHits?: Readonly<Record<number, number>>;
  readonly columnLedgerHits?: Readonly<Record<number, number>>;
}
export const EMPTY_BOARD: BoardMemory = { pegs: {}, lastSlab: null, lit: [], grounded: false };

export interface RunState {
  /** The shared daily board: its day number and goal. It ends after its drops and never clears. */
  readonly daily?: { readonly day: number; readonly goal: number };
  readonly exhibits?: ExhibitState;
  readonly launchTop?: boolean;
  readonly chord?: readonly [number, number];
  readonly house?: HouseMemory;
  readonly bid?: Bid;
  /** The step of the difficulty ladder (content/ladder.ts); absent on the first. */
  readonly rung?: number;
  /**
   * Cards the player had not earned when this run began (content/unlocks.ts). Kept for the whole
   * run, so earning one cannot change what the seed offers. Absent when nothing was locked.
   */
  readonly locked?: readonly CollectibleId[];
  readonly closingColumns?: readonly number[];
  /** Absent on legacy full-board Contracts. True if a Mint invention was selected at start. */
  readonly mintOpening?: boolean;
  readonly mintDelivered?: true;
  readonly discRank?: number;
  readonly discRack?: readonly DiscId[];
  readonly discRanks?: Partial<Record<DiscId, number>>;
  readonly cardStamps?: CardStamps;
  readonly relicRanks?: Partial<Record<RelicId, number>>;
  /** Absent while finishing a round from a pre-stage save. */
  readonly stage?: Stage;
  /** Opening Mint sockets above the cabinet's starter count, locked in at launch. */
  readonly extraSockets?: number;
  readonly boardMemory?: BoardMemory;
  readonly loadedDisc?: DiscId | null;
  readonly seed: number;
  readonly cabinetId: string;
  readonly phase: Phase;
  /** 1-based. Rounds past the last standard round are Endless. */
  readonly round: number;
  readonly roundScore: number;
  readonly galtonCenterChips?: number;
  readonly dropsLeft: number;
  /** Drops launched this round; part of each drop's seed path. */
  readonly dropIndex: number;
  readonly cash: number;
  readonly roundsCleared: number;
  /** Installed parts, ordered by peg id. */
  readonly placements: readonly Placement[];
  /** Stamped pegs, ordered by peg id (absent in saves from before stamps). */
  readonly stamps?: readonly StampPlacement[];
  /** This round's hazards, ordered by peg id; none in the workshop. */
  readonly hazards: readonly HazardPlacement[];
  /**
   * The gallery: owned cards in the order they hang, left to right. New cards hang at the right
   * end; `reorderGallery` rearranges them (rules/gallery.ts).
   */
  readonly relics: readonly RelicId[];
  readonly workshop: Workshop | null;
  /** True once the Contract is beaten; stays true through Endless. */
  readonly won: boolean;
  readonly stats: RunStats;
}

/** The score this round asks for. */
export function runQuota(run: RunState): number {
  return (
    run.daily?.goal ??
    stageQuota(
      roundInfo(run.round, run.seed).quota,
      run.round,
      run.stage,
      run.extraSockets,
      run.rung,
    )
  );
}

export function isHardClosing(run: RunState): boolean {
  return (
    termsOf(run.rung).columns && run.round === ROUNDS.length && run.stage === 3 && !run.workshop
  );
}

/** A physical catcher column counts once, from either row, including replay landings. */
export function lightColumn(columns: readonly number[], bin: number): readonly number[] {
  return columns.includes(bin) ? columns : [...columns, bin];
}

export interface RoundInfo {
  readonly number: number;
  readonly name: string;
  readonly quota: number;
  readonly rule: RoundRuleId | null;
  readonly brief: string;
  readonly endless: boolean;
  /** The boss ruling this round, or null on an ordinary round. */
  readonly boss: BossId | null;
}

/** Boss rounds: 5 and 10, then every fifth Endless round. */
export function isBossRound(round: number): boolean {
  if (round <= ROUNDS.length) return ROUNDS[round - 1]?.boss === true;
  return (round - ROUNDS.length) % BOSS_PLAN.endlessEvery === 0;
}

/**
 * The boss of a boss round, drawn from the run's ('boss', round) stream, never the same as the
 * boss before it; null on other rounds.
 */
export function bossFor(seed: number, round: number): BossId | null {
  if (!isBossRound(round)) return null;
  let previous: BossId | null = null;
  for (let r = round - 1; r >= 1; r--) {
    if (isBossRound(r)) {
      previous = bossFor(seed, r);
      break;
    }
  }
  const pool = BOSS_IDS.filter((id) => id !== previous);
  return pool[createRng(deriveSeed(seed, 'boss', round)).int(pool.length)]!;
}

export { nextEndlessQuota };

/** A round's name, quota and rule for the run with this seed (the seed picks its bosses). */
export function roundInfo(round: number, seed: number): RoundInfo {
  const boss = bossFor(seed, round);
  const standard = ROUNDS[round - 1];
  let info: RoundInfo;
  if (standard) {
    info = {
      name: standard.name,
      quota: standard.quota,
      rule: standard.rule,
      brief: standard.brief,
      number: round,
      endless: false,
      boss: null,
    };
  } else {
    const depth = round - ROUNDS.length;
    const quota = levelQuota(round);
    info = {
      number: round,
      name: `Endless ${depth}`,
      quota,
      rule: null,
      brief: 'Each Endless quota is 2.15× the last. How far can the board go?',
      endless: true,
      boss: null,
    };
  }
  if (!boss) return info;
  const def: BossDef = BOSSES[boss];
  return {
    ...info,
    name: info.endless ? `${info.name} · ${def.name}` : def.name,
    rule: def.rule ?? null,
    brief: `Boss round. ${def.summary}`,
    boss,
  };
}

/** Drops for this stage, including Extra Token. Unstaged legacy rounds use their original budget. */
export function dropsForRound(
  relics: readonly RelicId[],
  stage?: Stage,
  extraRank = 0,
  rung = 1,
): number {
  return (
    (stage ? STAGES[stage].drops : ECONOMY.dropsPerRound) -
    (stage === 3 ? termsOf(rung).closingCut : 0) +
    (relics.includes('extraToken')
      ? RELICS.extraToken.params.drops + (extraRank === PLONK_RANK ? 1 : 0)
      : 0)
  );
}

/** This run's allowance for its current stage, or for another. */
export const stageDrops = (run: RunState, stage = run.stage): number =>
  dropsForRound(run.relics, stage, run.relicRanks?.extraToken, run.rung);

export function stageOpener(state: RunState): boolean {
  // The stage allowance includes Extra Token even when the Curator covers it mid-stage.
  return state.dropsLeft === stageDrops(state);
}

export function sidecarCount(rank?: number): number {
  const { extra, plonkExtra } = RELICS.sidecar.params;
  return rank === PLONK_RANK ? plonkExtra : extra;
}

/**
 * Discs the next drop launches before the meter: Twin Hopper doubles the last drop of a
 * round. A crit on the meter adds one more.
 */
export function discsForDrop(state: RunState): 1 | 2 | 3 {
  return state.relics.includes('twinHopper') && state.dropsLeft === 1
    ? state.relicRanks?.twinHopper === PLONK_RANK
      ? 3
      : 2
    : 1;
}

export function placementMap(placements: readonly Placement[]): Map<number, PartId> {
  return new Map(placements.map((p) => [p.pegId, p.part]));
}

/** Peg id -> facing, for the placed Vane Magnets. */
export function facingMap(placements: readonly Placement[]): Map<number, Facing> {
  const map = new Map<number, Facing>();
  for (const p of placements) if (p.facing !== undefined) map.set(p.pegId, p.facing);
  return map;
}

export function stampMap(stamps: readonly StampPlacement[] = []): Map<number, StampId> {
  return new Map(stamps.map((s) => [s.pegId, s.stamp]));
}

export function hazardMap(hazards: readonly HazardPlacement[]): Map<number, HazardId> {
  return new Map(hazards.map((h) => [h.pegId, h.hazard]));
}

/** Placements in peg order; Vane Magnets keep their facing from `facing`. */
export function sortPlacements(
  map: ReadonlyMap<number, PartId>,
  facing: ReadonlyMap<number, Facing> = new Map(),
  previous: readonly Placement[] = [],
  fresh: readonly number[] = [],
): Placement[] {
  return [...map]
    .sort((a, b) => a[0] - b[0])
    .map(([pegId, part]) => {
      const turned = part === 'vaneMagnet' ? facing.get(pegId) : undefined;
      const rank = fresh.includes(pegId)
        ? 0
        : previous.find((p) => p.pegId === pegId && p.part === part)?.rank;
      return {
        pegId,
        part,
        ...(turned !== undefined ? { facing: turned } : {}),
        ...(rank ? { rank } : {}),
      };
    });
}

export const EMPTY_STATS: RunStats = {
  drops: 0,
  bestDrop: 0,
  totalScore: 0,
  crossings: 0,
  partsInstalled: 0,
  cashEarned: 0,
};

/** A fresh Contract: round one, starting cash, and either the Mint's forged board or starter parts. */
export function startContract(
  seed: number,
  cabinet: Cabinet = STARTER_CABINET,
  initialPlacements?: readonly Placement[],
  rung = 1,
): RunState {
  const pegs = buildPegs(cabinet);
  const map = new Map<number, PartId>();
  const facings = new Map<number, Facing>();
  if (initialPlacements) {
    for (const entry of initialPlacements) {
      if (entry.pegId < 0 || entry.pegId >= pegs.length) continue;
      map.set(entry.pegId, entry.part);
      if (entry.part === 'vaneMagnet' && entry.facing !== undefined)
        facings.set(entry.pegId, entry.facing);
    }
  } else {
    for (const { row, col, part } of cabinet.starterParts) {
      const peg = pegs.find((p) => p.row === row && p.col === col);
      if (peg) map.set(peg.id, part);
    }
  }
  const placements = sortPlacements(map, facings, initialPlacements);
  return {
    ...(rung > 1 && { rung }),
    seed: seed >>> 0,
    cabinetId: cabinet.id,
    phase: 'aiming',
    round: 1,
    roundScore: 0,
    stage: 1,
    extraSockets: Math.max(0, map.size - cabinet.starterParts.length),
    dropsLeft: dropsForRound([], 1),
    dropIndex: 0,
    cash: ECONOMY.startingCash,
    roundsCleared: 0,
    placements,
    // Level one is learnt on a clean board, until the ladder brings hazards forward.
    hazards: planHazards(1, cabinet, placements, termsOf(rung).hazardsEarly).hazards,
    relics: [],
    workshop: null,
    won: false,
    stats: EMPTY_STATS,
  };
}

/** Old saves store only a loaded chip and its rank. Keep those usable until spent. */
export function rackOf(run: Pick<RunState, 'discRack' | 'loadedDisc'>): readonly DiscId[] {
  return run.discRack ?? (run.loadedDisc ? [run.loadedDisc] : []);
}
export function designRanks(
  run: Pick<RunState, 'discRanks' | 'discRank' | 'loadedDisc'>,
): Partial<Record<DiscId, number>> {
  return (
    run.discRanks ?? (run.loadedDisc && run.discRank ? { [run.loadedDisc]: run.discRank } : {})
  );
}
