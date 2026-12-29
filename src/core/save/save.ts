import { isExhibit, EXHIBIT_RULES } from '../content/exhibits.ts';
import { visitorFor } from '../run/visitors.ts';
import { PART_TABLES, PLONK_RANK, validRank } from '../content/upgrades.ts';
import { clearRewards, MAX_ENDLESS_BONUS } from '../run/endless.ts';
import { prizePegs } from '../run/overkill.ts';
import { migrateLegacyCardRanks } from './cardRanks.ts';
/**
 * Save files: a run as JSON with a schema number (docs/architecture.md §4.9). Pure: the app
 * decides where the text is stored. Decoding checks the shape and every id against the
 * content tables, so a corrupt or outdated save is dropped instead of crashing the game.
 */

import { buildPegs, type Peg } from '../cabinet.ts';
import { savedCabinet } from './cabinet.ts';
import { ROUNDS } from '../content/contract.ts';
import { isRung, LADDER_RULES, termsOf } from '../content/ladder.ts';
import { CARD_UNLOCKS } from '../content/unlocks.ts';
import { DISCS, RACK_SIZE } from '../content/discs.ts';
import { HAZARDS, type HazardId } from '../content/hazards.ts';
import { PARTS, EVOLUTION, type PartId } from '../content/parts.ts';
import { galleryCapacity, RELICS, relicSaleValue, type RelicId } from '../content/relics.ts';
import { AIM } from '../content/aim.ts';
import { PHYSICS } from '../content/physics.ts';
import { MAX_TILT } from '../sim/simulateDrop.ts';
import { RESOLUTION, RULES_VERSION, TALLY_CAP } from '../content/rules.ts';
import { RENAMED_STAMPS, STAMPS, type StampId } from '../content/stamps.ts';
import { isFacing } from '../facing.ts';
import type { Phase, RunState } from '../run/state.ts';

export const SAVE_SCHEMA = 2;

/** The five rounds added before Endless in schema 2 shift legacy winners and Endless depths. */
export const ADDED_CONTRACT_ROUNDS = 5;

/** The run is frozen at launch. Store only accepted nonzero intervals (from, to],
 * never device angles, timestamps or partially applied rewards. */
export interface TiltJournal {
  readonly at: number;
  readonly intervals: readonly [from: number, to: number, force: number][];
}

export function decodeTilt(text: string): TiltJournal | undefined {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return;
  }
  if (!isRecord(file) || !isRecord(file.tilt)) return;
  const { at, intervals } = file.tilt;
  const limit = RESOLUTION.maxDropSeconds * PHYSICS.tickHz;
  if (!isCount(at) || at > AIM.span || !Array.isArray(intervals) || intervals.length > limit)
    return;
  let cursor = 0;
  for (const interval of intervals) {
    if (!Array.isArray(interval) || interval.length !== 3) return;
    const [from, to, force] = interval;
    if (
      !isCount(from) ||
      from < cursor ||
      !isCount(to) ||
      to <= from ||
      to > limit ||
      !Number.isInteger(force) ||
      Math.abs(force) > MAX_TILT
    )
      return;
    cursor = to;
  }
  return { at, intervals };
}

export interface SaveFile {
  readonly tilt?: TiltJournal;
  readonly schema: number;
  readonly rulesVersion: string;
  readonly run: RunState | null;
  readonly mintBrassEarned: number;
  readonly sealsEarned: number;
}

export function encodeRun(
  run: RunState | null,
  mintBrassEarned = 0,
  sealsEarned = 0,
  tilt?: TiltJournal,
): string {
  const file: SaveFile = {
    ...(tilt && { tilt }),
    schema: SAVE_SCHEMA,
    rulesVersion: RULES_VERSION,
    run,
    mintBrassEarned,
    sealsEarned,
  };
  return JSON.stringify(file);
}

const PHASES: readonly Phase[] = ['aiming', 'workshop', 'placing', 'won', 'lost'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;
// Own keys only: `in` would also accept inherited names such as "constructor".
const isPart = (value: unknown): value is PartId =>
  typeof value === 'string' && Object.hasOwn(PARTS, value);
const isStamp = (value: unknown): value is StampId =>
  typeof value === 'string' && Object.hasOwn(STAMPS, value);
const isHazard = (value: unknown): value is HazardId =>
  typeof value === 'string' && Object.hasOwn(HAZARDS, value);
const isRelic = (value: unknown): value is RelicId =>
  typeof value === 'string' && Object.hasOwn(RELICS, value);
const everyIs = (value: unknown, check: (item: unknown) => boolean): boolean =>
  Array.isArray(value) && value.every(check);

// The Mint and Contract share the same restricted, non-recursive print format.
export function pegCarryOk(mem: Record<string, unknown>, pegCount: number): boolean {
  return (
    (mem.stencilPrint === undefined ||
      (isRecord(mem.stencilPrint) &&
        isPart(mem.stencilPrint.part) &&
        mem.stencilPrint.part !== 'stencilPeg' &&
        Array.isArray(mem.stencilPrint.ops) &&
        mem.stencilPrint.ops.length > 0 &&
        // A double copy can add base before two sets of Möbius Knot factors.
        mem.stencilPrint.ops.length <=
          1 + EVOLUTION.traceLimit * PART_TABLES[PLONK_RANK]!.mobiusKnot.params.maxCrossings &&
        mem.stencilPrint.ops.every(
          (op: unknown) =>
            isRecord(op) &&
            ((op.kind === 'addChips' && isCount(op.chips) && op.chips <= TALLY_CAP.chips) ||
              (op.kind === 'addMult' && isCount(op.milli) && op.milli <= TALLY_CAP.multMilli) ||
              (op.kind === 'mulMult' &&
                isCount(op.factorMilli) &&
                op.factorMilli >= 1000 &&
                op.factorMilli <= TALLY_CAP.multMilli)),
        ))) &&
    (mem.coats === undefined ||
      (isRecord(mem.coats) &&
        Object.entries(mem.coats).every(
          ([key, n]) =>
            isCount(Number(key)) &&
            String(Number(key)) === key &&
            Number(key) < pegCount &&
            isCount(n) &&
            n <= PARTS.wetPaintPeg.params.maxCoatMilli,
        )))
  );
}

/** Cumulative Contract rewards survive the end of the run. Missing counters start at zero. */
export function decodeRewardEarned(
  text: string | null,
  field: 'mintBrassEarned' | 'sealsEarned',
): number {
  try {
    const file: unknown = JSON.parse(text ?? 'null');
    if (isRecord(file) && isCount(file[field]) && Number.isSafeInteger(file[field]))
      return file[field];
  } catch {
    // An unreadable save carries no reward.
  }
  return 0;
}

export const decodeMintBrassEarned = (text: string | null): number =>
  decodeRewardEarned(text, 'mintBrassEarned');

// Last Workshop prices before Constructions were retired in rules 0.67.0.
const planPrices = new Map([
  ['incline', 3],
  ['spiral', 5],
  ['parallel', 4],
  ['parabola', 4],
  ['vesica', 4],
  ['bisector', 4],
  ['tangent', 3],
  ['strip', 6],
]);

/** Credit active plans once on the parsed save. Return the old slot count to identify
 * purchases in the undo stack, or null for an invalid legacy plan. */
function refundPlans(state: Record<string, unknown>, pegs: readonly Peg[]): number | null {
  const plans = state.drawings;
  if (plans === undefined) return 0;
  if (!Array.isArray(plans) || plans.length > 2 || !isCount(state.cash)) return null;
  const used = new Set<number>();
  let refund = 0;
  for (const plan of plans) {
    if (!isRecord(plan)) return null;
    const { kind, from, to, left } = plan;
    if (
      typeof kind !== 'string' ||
      !isCount(left) ||
      left < 1 ||
      left > 3 ||
      !isCount(from) ||
      !isCount(to) ||
      from === to ||
      used.has(from) ||
      used.has(to)
    )
      return null;
    const price = planPrices.get(kind);
    const a = pegs[from],
      b = pegs[to];
    if (!price || !a || !b || (kind === 'incline' && a.y >= b.y)) return null;
    const reach = kind === 'vesica' ? 155 : 340;
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    if (dx * dx + dy * dy > reach * reach) return null;
    used.add(from);
    used.add(to);
    refund += price;
  }
  state.cash += refund;
  delete state.drawings;
  return plans.length;
}

/** Older shops could sell cards beyond the visible frames. Credit their resale value once. */
function fitGallery<T extends Pick<RunState, 'cash' | 'relics' | 'relicRanks' | 'cardStamps'>>(
  state: T,
): T {
  const kept = new Set<RelicId>();
  let refund = 0;
  for (const id of state.relics) {
    if (kept.size < galleryCapacity(state.cardStamps) && !kept.has(id)) kept.add(id);
    else refund += relicSaleValue(id);
  }
  if (kept.size === state.relics.length) return state;
  const ranks = { ...state.relicRanks };
  const stamps = { ...state.cardStamps };
  for (const id of state.relics)
    if (!kept.has(id)) {
      delete ranks[id];
      delete stamps[id];
    }
  return {
    ...state,
    relics: [...kept],
    cash: state.cash + refund,
    relicRanks: ranks,
    ...(state.cardStamps && { cardStamps: stamps }),
  };
}

/**
 * Stamps became styles (rules 0.36.0): rename the old ids wherever a run, or an undo snapshot
 * inside it, holds one. A stamp id only ever sits under `stamp`, in `cardStamps` or in
 * `shopStamps`.
 */
function migrateStampIds(node: unknown): void {
  const renamed = (value: unknown) =>
    typeof value === 'string' && Object.hasOwn(RENAMED_STAMPS, value)
      ? RENAMED_STAMPS[value]
      : value;
  if (Array.isArray(node)) {
    for (const item of node) migrateStampIds(item);
    return;
  }
  if (!isRecord(node)) return;
  for (const [key, value] of Object.entries(node)) {
    if (key === 'stamp') node[key] = renamed(value);
    else if (key === 'shopStamps' && Array.isArray(value)) node[key] = value.map(renamed);
    else if (key === 'cardStamps' && isRecord(value)) {
      for (const [relic, stamp] of Object.entries(value)) value[relic] = renamed(stamp);
    } else migrateStampIds(value);
  }
}

/** The run in `text`, or null if it is not a save this version can continue. */
export function decodeRun(text: string): RunState | null {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(file) || (file.schema !== 1 && file.schema !== SAVE_SCHEMA) || !isRecord(file.run))
    return null;
  const run = file.run;
  migrateStampIds(run);
  if (file.rulesVersion === '0.25.0') {
    migrateLegacyCardRanks(run);
    if (isRecord(run.workshop) && Array.isArray(run.workshop.undo)) {
      for (const snapshot of run.workshop.undo) {
        if (isRecord(snapshot)) migrateLegacyCardRanks(snapshot);
      }
    }
  }
  const cabinet = savedCabinet(run.cabinetId, file.rulesVersion);
  if (!cabinet) return null;
  run.cabinetId = cabinet.id;
  const pegs = buildPegs(cabinet);
  const pegCount = pegs.length;
  if (run.launchTop !== undefined && typeof run.launchTop !== 'boolean') return null;
  if (
    run.chord !== undefined &&
    (!Array.isArray(run.chord) ||
      run.chord.length !== 2 ||
      run.chord[0] === run.chord[1] ||
      !run.chord.every((p) => Number.isInteger(p) && pegs[p]))
  )
    return null;
  const laneHitsOk = (
    hits: unknown,
    relic: 'rowLedger' | 'columnLedger',
    laneOf: (peg: (typeof pegs)[number]) => number,
  ) => {
    if (hits === undefined) return true;
    const lanes = new Set(pegs.map((peg) => String(laneOf(peg))));
    return (
      isRecord(hits) &&
      Object.entries(hits).every(
        ([lane, count]) =>
          lanes.has(lane) && isCount(count) && count <= RELICS[relic].params.maxHits,
      )
    );
  };
  const slabOk = (s: unknown) => isCount(s) && s < cabinet.bins.length * 2;
  const stampOk = (s: unknown): boolean =>
    isRecord(s) &&
    isCount(s.pegId) &&
    s.pegId < pegCount &&
    s.stamp !== 'nonEuclidean' &&
    isStamp(s.stamp) &&
    validRank(s.rank);
  const isDisc = (value: unknown): boolean =>
    typeof value === 'string' && Object.hasOwn(DISCS, value);
  const offerOk = (o: unknown): boolean =>
    o === null ||
    (isRecord(o) &&
      ((o.kind === 'part' &&
        isPart(o.part) &&
        (o.stamp === undefined || (o.stamp !== 'nonEuclidean' && isStamp(o.stamp)))) ||
        (o.kind === 'relic' && isRelic(o.relic)) ||
        (o.kind === 'disc' && isDisc(o.disc)) ||
        (o.kind === 'stamp' && isStamp(o.stamp))));

  const exhibitOk = (value: unknown) => {
    if (value === undefined) return true;
    if (!isRecord(value)) return false;
    const { pawn, hold, used, trace, choices } = value;
    const peg = (n: unknown) => isCount(n) && n < pegCount;
    if (pawn !== undefined && !peg(pawn)) return false;
    if (
      hold !== undefined &&
      (!isRecord(hold) ||
        !isCount(hold.due) ||
        !hold.offer ||
        !offerOk(hold.offer) ||
        !isCount(hold.price) ||
        hold.price < 1)
    )
      return false;
    if (
      used !== undefined &&
      (!isRecord(used) ||
        !Object.entries(used).every(
          ([k, v]) => ['allIn', 'bookmark', 'safetyPin'].includes(k) && v === true,
        ))
    )
      return false;
    if (
      choices !== undefined &&
      (!isRecord(choices) ||
        !Object.entries(choices).every(
          ([k, v]) =>
            isExhibit(k) &&
            Array.isArray(v) &&
            v.length <= 2 &&
            v.every((n) => isCount(n) && Number.isSafeInteger(n)),
        ))
    )
      return false;
    if (trace === undefined) return true;
    const hit = (h: unknown) =>
      isRecord(h) &&
      peg(h.peg) &&
      (h.face === 0 || h.face === 1) &&
      isCount(h.event) &&
      isCount(h.chip) &&
      isCount(h.base) &&
      isCount(h.loss) &&
      isCount(h.drain);
    return (
      isRecord(trace) &&
      isCount(trace.peak) &&
      Array.isArray(trace.trail) &&
      trace.trail.length <= EXHIBIT_RULES.historyLimit &&
      trace.trail.every(peg) &&
      ['paint', 'stops', 'refunds', 'prints'].every((key) => {
        const list = trace[key];
        return Array.isArray(list) && list.length <= EXHIBIT_RULES.historyLimit && list.every(hit);
      })
    );
  };
  const newFieldsOk = (value: Record<string, unknown>) => {
    if (!exhibitOk(value.exhibits)) return false;
    if (
      value.loadedDisc != null &&
      (typeof value.loadedDisc !== 'string' || !Object.hasOwn(DISCS, value.loadedDisc))
    )
      return false;
    // Stamps (rules 0.12.0) are optional: older saves have none.
    if (
      !validRank(value.discRank) ||
      (value.discRack !== undefined &&
        (!Array.isArray(value.discRack) ||
          value.discRack.length > RACK_SIZE ||
          !value.discRack.every(isDisc) ||
          (value.loadedDisc != null && !value.discRack.includes(value.loadedDisc)))) ||
      (value.discRanks !== undefined &&
        (!isRecord(value.discRanks) ||
          !Object.entries(value.discRanks).every(([id, r]) => isDisc(id) && validRank(r)) ||
          (value.discRank ?? 0) !==
            (typeof value.loadedDisc === 'string'
              ? (value.discRanks[value.loadedDisc] ?? 0)
              : 0))) ||
      (value.relicRanks !== undefined &&
        (!isRecord(value.relicRanks) ||
          !Object.entries(value.relicRanks).every(([id, r]) => isRelic(id) && validRank(r))))
    )
      return false;
    if (
      value.cardStamps !== undefined &&
      (!isRecord(value.cardStamps) ||
        Object.values(value.cardStamps).filter((s) => s === 'nonEuclidean').length > 1 ||
        !Object.entries(value.cardStamps).every(
          ([id, s]) =>
            isRelic(id) && Array.isArray(value.relics) && value.relics.includes(id) && isStamp(s),
        ))
    )
      return false;
    if (value.stamps !== undefined && !everyIs(value.stamps, stampOk)) return false;
    if (value.shopStamps !== undefined && !everyIs(value.shopStamps, isStamp)) return false;
    const mem = value.boardMemory;
    if (mem === undefined) return true;
    return (
      isRecord(mem) &&
      (mem.lastSlab === null || slabOk(mem.lastSlab)) &&
      typeof mem.grounded === 'boolean' &&
      everyIs(mem.lit, slabOk) &&
      (mem.hazardStacks === undefined ||
        (isRecord(mem.hazardStacks) &&
          Object.entries(mem.hazardStacks).every(
            ([id, n]) =>
              isCount(Number(id)) &&
              String(Number(id)) === id &&
              Number(id) < pegCount &&
              typeof n === 'number' &&
              Number.isSafeInteger(n) &&
              n >= -3 &&
              n <= 4,
          ))) &&
      (mem.pressBank === undefined ||
        (isRecord(mem.pressBank) &&
          isCount(mem.pressBank.chips) &&
          mem.pressBank.chips <= TALLY_CAP.chips &&
          isCount(mem.pressBank.multMilli) &&
          mem.pressBank.multMilli <= TALLY_CAP.multMilli)) &&
      pegCarryOk(mem, pegCount) &&
      (mem.columnLandings === undefined ||
        (isRecord(mem.columnLandings) &&
          Object.entries(mem.columnLandings).every(
            ([key, count]) =>
              String(Number(key)) === key &&
              isCount(Number(key)) &&
              Number(key) < cabinet.bins.length &&
              isCount(count) &&
              count <= RELICS.sympatheticBins.params.maxLandings,
          ))) &&
      (mem.jackpots === undefined ||
        (isRecord(mem.jackpots) &&
          Object.entries(mem.jackpots).every(
            ([key, amount]) =>
              String(Number(key)) === key &&
              cabinet.bins[Number(key)]?.effect.kind === 'chips' &&
              isCount(amount) &&
              amount <= TALLY_CAP.chips,
          ))) &&
      (mem.dropParity === undefined || mem.dropParity === 0 || mem.dropParity === 1) &&
      (mem.magnetCash === undefined || isCount(mem.magnetCash)) &&
      (mem.tallyNotches === undefined || (isCount(mem.tallyNotches) && mem.tallyNotches > 0)) &&
      (mem.lastLaunchX === undefined ||
        (typeof mem.lastLaunchX === 'number' && Number.isFinite(mem.lastLaunchX))) &&
      laneHitsOk(mem.rowLedgerHits, 'rowLedger', (peg) => peg.row) &&
      laneHitsOk(mem.columnLedgerHits, 'columnLedger', (peg) => Math.round(peg.x)) &&
      (mem.painted === undefined ||
        (isRecord(mem.painted) &&
          Object.entries(mem.painted).every(
            ([key, n]) =>
              isCount(Number(key)) &&
              String(Number(key)) === key &&
              Number(key) < pegCount &&
              isCount(n) &&
              n <= TALLY_CAP.chips,
          ))) &&
      isRecord(mem.pegs) &&
      Object.entries(mem.pegs).every(
        ([key, n]) =>
          isCount(Number(key)) &&
          String(Number(key)) === key &&
          Number(key) < pegCount &&
          Number.isSafeInteger(n),
      )
    );
  };
  if (
    (run.mintOpening !== undefined && typeof run.mintOpening !== 'boolean') ||
    (run.mintDelivered !== undefined &&
      (run.mintDelivered !== true || run.mintOpening === undefined))
  )
    return null;
  if (!newFieldsOk(run)) return null;
  const h = run.house;
  if (
    h !== undefined &&
    (!isRecord(h) ||
      !isCount(h.progress) ||
      h.progress > 2 ||
      !isCount(h.column) ||
      h.column >= cabinet.bins.length ||
      !isCount(h.gain) ||
      (h.peg !== null && (!isCount(h.peg) || h.peg >= pegCount)))
  )
    return null;
  if (
    run.bid !== undefined &&
    ((run.bid !== 'pass' && run.bid !== 'premium') ||
      run.phase !== 'aiming' ||
      !isCount(run.seed) ||
      !isCount(run.round) ||
      visitorFor(run.seed, run.round) !== 'auctioneer')
  )
    return null;
  if (run.stage !== undefined && run.stage !== 1 && run.stage !== 2 && run.stage !== 3) return null;
  if (
    run.daily !== undefined &&
    (!isRecord(run.daily) || !isCount(run.daily.day) || !isCount(run.daily.goal))
  )
    return null;
  // Hard Closing was a switch of its own before it became the ladder's second step.
  if (run.hardClosing !== undefined) {
    if (run.hardClosing !== true) return null;
    run.rung ??= LADDER_RULES.columns.from;
    delete run.hardClosing;
  }
  if (run.rung !== undefined && !isRung(run.rung)) return null;
  // Any known card will do, so changing which cards are earned never costs a run.
  if (
    run.locked !== undefined &&
    !everyIs(run.locked, (id) => typeof id === 'string' && Object.hasOwn(CARD_UNLOCKS, id))
  )
    return null;
  if (
    run.closingColumns !== undefined &&
    (!termsOf(run.rung as number | undefined).columns ||
      run.round !== ROUNDS.length ||
      run.stage !== 3 ||
      !Array.isArray(run.closingColumns) ||
      !run.closingColumns.every((bin: unknown) => isCount(bin) && bin < cabinet.bins.length) ||
      new Set(run.closingColumns).size !== run.closingColumns.length)
  )
    return null;
  if (run.extraSockets !== undefined && (!isCount(run.extraSockets) || run.extraSockets > pegCount))
    return null;
  if (
    run.galtonCenterChips !== undefined &&
    (!isCount(run.galtonCenterChips) || !Number.isSafeInteger(run.galtonCenterChips))
  )
    return null;
  const picksOk = (n: unknown) => n === undefined || isCount(n);
  const counts = ['seed', 'round', 'roundScore', 'dropsLeft', 'dropIndex', 'cash', 'roundsCleared'];
  if (!counts.every((key) => isCount(run[key]))) return null;
  if (!PHASES.includes(run.phase as Phase) || typeof run.won !== 'boolean') return null;
  if ((run.round as number) < 1) return null;
  // Saves from before the drop meter (rules 0.4.0) also kept the chosen chute.
  delete run.chute;
  const placementOk = (p: unknown): boolean =>
    isRecord(p) &&
    validRank(p.rank) &&
    isCount(p.pegId) &&
    p.pegId < pegCount &&
    isPart(p.part) &&
    (p.facing === undefined || isFacing(p.facing));
  if (!everyIs(run.placements, placementOk) || !everyIs(run.relics, isRelic)) return null;
  // Saves from before hazards (rules 0.5.0) have none.
  run.hazards ??= [];
  const hazardOk = (h: unknown): boolean =>
    isRecord(h) && isCount(h.pegId) && h.pegId < pegCount && isHazard(h.hazard);
  if (!everyIs(run.hazards, hazardOk)) return null;
  const stats = run.stats;
  const statKeys = ['drops', 'bestDrop', 'totalScore', 'crossings', 'partsInstalled', 'cashEarned'];
  if (!isRecord(stats) || !statKeys.every((key) => isCount(stats[key]))) return null;

  if (
    stats.overkillSeals !== undefined &&
    (!isCount(stats.overkillSeals) || stats.overkillSeals > 3 * Number(run.roundsCleared))
  )
    return null;
  if (
    stats.endlessSeals !== undefined &&
    (!isCount(stats.endlessSeals) ||
      stats.endlessSeals > MAX_ENDLESS_BONUS * Number(run.roundsCleared))
  )
    return null;
  const inWorkshop = run.phase === 'workshop' || run.phase === 'placing';
  const workshop = run.workshop;
  const roundOffset = file.schema === 1 && run.won ? ADDED_CONTRACT_ROUNDS : 0;
  run.round = (run.round as number) + roundOffset;
  let planCount = refundPlans(run, pegs);
  if (planCount === null) return null;
  if (!inWorkshop) return workshop === null ? fitGallery(run as unknown as RunState) : null;
  if (!isRecord(workshop)) return null;
  const openedOk = (pack: unknown, cardOk: (id: unknown) => boolean): boolean =>
    pack === undefined ||
    (isRecord(pack) && typeof pack.done === 'boolean' && everyIs(pack.cards, cardOk));
  const packsOk = (packs: unknown): boolean =>
    packs === undefined ||
    (isRecord(packs) && openedOk(packs.relic, isRelic) && openedOk(packs.plonk, isDisc));
  const current = run as unknown as RunState;
  const earned = clearRewards(current).prizes;
  // Prizes were earned under the rules the run was saved with. A later quota, threshold
  // or peg-list change must not delete the Contract, so a prize the current rules would
  // not grant is cleared instead. Only a malformed record makes the save unreadable.
  const fitPrizes = (holder: Record<string, unknown>): boolean => {
    const prizes = holder.prizes;
    if (prizes === undefined) return true;
    if (!isRecord(prizes)) return false;
    for (const [k, v] of Object.entries(prizes)) {
      if (!Object.hasOwn(earned, k) || typeof v !== 'boolean') return false;
      if (v && !earned[k as keyof typeof earned]) prizes[k] = false;
    }
    return true;
  };
  if (!fitPrizes(workshop)) return null;
  // A prize peg the current rules no longer offer goes back to the Workshop, as
  // Cancel would. The pack stays claimable if it is still earned.
  const held = workshop.pending;
  if (
    isRecord(held) &&
    held.source === 'prize' &&
    held.price === 0 &&
    held.shopIndex === undefined &&
    held.stamp === undefined &&
    isPart(held.part) &&
    (!current.workshop?.prizes?.pack || !prizePegs(current).includes(held.part))
  ) {
    workshop.pending = null;
    run.phase = 'workshop';
  }
  const pending = workshop.pending;
  const pendingOk =
    pending === null ||
    (isRecord(pending) &&
      isCount(pending.price) &&
      (pending.shopIndex === undefined || isCount(pending.shopIndex)) &&
      (pending.source === 'stamp'
        ? isStamp(pending.stamp) && isCount(pending.index)
        : (pending.source === 'draft' ||
            pending.source === 'shop' ||
            (pending.source === 'prize' &&
              current.workshop?.prizes?.pack &&
              pending.price === 0 &&
              pending.shopIndex === undefined &&
              pending.stamp === undefined &&
              isPart(pending.part) &&
              prizePegs(current).includes(pending.part))) &&
          isPart(pending.part) &&
          (pending.stamp === undefined ||
            (pending.stamp !== 'nonEuclidean' && isStamp(pending.stamp)))));
  if ((run.phase === 'placing') !== (pending !== null)) return null;
  // Undo copies a snapshot straight back into the run, so each one must be a valid workshop.
  const snapshotOk = (snapshot: unknown): boolean =>
    isRecord(snapshot) &&
    newFieldsOk(snapshot) &&
    picksOk(snapshot.purchases) &&
    isCount(snapshot.cash) &&
    everyIs(snapshot.placements, placementOk) &&
    everyIs(snapshot.relics, isRelic) &&
    fitPrizes(snapshot) &&
    typeof snapshot.draftTaken === 'boolean' &&
    (snapshot.shopOffers === undefined || everyIs(snapshot.shopOffers, offerOk)) &&
    everyIs(snapshot.shopRelics, isRelic) &&
    (snapshot.shopPart === null || isPart(snapshot.shopPart)) &&
    isCount(snapshot.partsInstalled) &&
    packsOk(snapshot.packs);
  const ok =
    isCount(workshop.nextRound) &&
    isCount(workshop.pay) &&
    picksOk(workshop.purchases) &&
    isCount(workshop.rerolls) &&
    everyIs(workshop.draft, isPart) &&
    typeof workshop.draftTaken === 'boolean' &&
    (workshop.shopOffers === undefined || everyIs(workshop.shopOffers, offerOk)) &&
    everyIs(workshop.shopRelics, isRelic) &&
    (workshop.shopPart === null || isPart(workshop.shopPart)) &&
    (workshop.shopStamps === undefined || everyIs(workshop.shopStamps, isStamp)) &&
    packsOk(workshop.packs) &&
    pendingOk &&
    everyIs(workshop.undo, snapshotOk);
  if (!ok) return null;
  // Plans only accumulated within a Workshop. A change in count identifies the
  // old purchase itself, so Undo goes straight to the preceding real action.
  const undo = workshop.undo as Record<string, unknown>[];
  for (let i = undo.length - 1; i >= 0; i--) {
    const before = refundPlans(undo[i]!, pegs);
    if (before === null) return null;
    if (before < planCount) undo.splice(i, 1);
    planCount = before;
  }
  workshop.nextRound = (workshop.nextRound as number) + roundOffset;
  const state = fitGallery(run as unknown as RunState);
  return { ...state, workshop: { ...state.workshop!, undo: state.workshop!.undo.map(fitGallery) } };
}
