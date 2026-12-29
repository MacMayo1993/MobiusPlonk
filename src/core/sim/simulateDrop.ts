import {
  EXHIBIT_RULES as limits,
  LANDING_BONUS as boost,
  strength,
  type Exhibit,
} from '../content/exhibits.ts';
import {
  catcherBins,
  trapdoorCatches,
  bandAllowed,
  bandAnchors,
  imprintFor,
  scaledCredit,
  type ExhibitState,
} from '../run/exhibits.ts';
import { bounceBand } from './band.ts';
import {
  PART_TABLES,
  PLONK_RANK,
  CARD_BONUSES,
  discRadiusMilli,
  hasRankBonus,
  rankStrength,
  turnaboutRate,
} from '../content/upgrades.ts';
/**
 * Runs one drop to completion and returns its ledger, disc paths and settlement.
 * Deterministic: the same input always gives the same result, on every engine.
 * See docs/architecture.md §4.4.
 */

import {
  pegContactDistance,
  playWidth,
  binIndexAt,
  jackpotBin,
  launchHeight,
  buildPegs,
  socketsFor,
  mirrorSocket,
  seamExit,
  twistedRails,
  type BinSpec,
  type Cabinet,
  type Peg,
  type Side,
} from '../cabinet.ts';
import { BOSSES, CATCHER_RULES, catcherRule, type BossId } from '../content/bosses.ts';
import { HARD_CLOSING_COLUMNS, type RoundRuleId } from '../content/contract.ts';
import { HitScaling, SCALING_RELICS } from '../rules/hitScaling.ts';
import { createHouse, houseLayout } from './house.ts';
import { HAZARDS, HAZARD_COUNTER, isGuardPeg, type HazardId } from '../content/hazards.ts';
import { pegPairs, type PegPair } from '../rules/synergies.ts';
import { PAIR_EFFECT, type Synergy } from '../content/synergies.ts';
import { DISCS, DISC_RANK_BONUS, type DiscId } from '../content/discs.ts';
import { EMPTY_BOARD, sidecarCount, lightColumn, type BoardMemory } from '../run/state.ts';
import { PARTS, PART_IDS, EVOLUTION, type PartId } from '../content/parts.ts';
import { PHYSICS, discPhysics } from '../content/physics.ts';
import {
  FLIP_SAVANT_COOLDOWN_SECONDS,
  RELICS,
  type CardStamps,
  type RelicId,
} from '../content/relics.ts';
import { STAMPS, type StampId } from '../content/stamps.ts';
import {
  CENTRE_BIN_CROSSING_BONUS,
  REPEAT_BIN_MULT_MILLI,
  RESOLUTION,
  TALLY_CAP,
} from '../content/rules.ts';
import type {
  BinRow,
  DiscTrack,
  DropResult,
  Face,
  LedgerEvent,
  NovaBurst,
  QuotientLink,
  Scored,
} from '../events.ts';
import { defaultFacing, FACING_VECTORS, type Facing } from '../facing.ts';
import { MILLI, mulMilli, roundHalfUp } from '../fixed.ts';
import { createRng } from '../rng.ts';
import type { ContactContext, DiscFacts, PulseContext, RelicContext } from '../rules/contexts.ts';
import { fieldStrength, seamMagnetArrow } from '../rules/fields.ts';
import {
  chordEndpoints,
  hazardGuards,
  neighbourTable,
  relayReceivers,
  traceSources,
} from '../rules/links.ts';
import { HAZARD_BEHAVIOURS } from '../rules/hazards.ts';
import { readFirst, readLast, readStep, behind, type Reading } from '../rules/gallery.ts';
import { buildModifiers, type RelicHook } from '../rules/modifiers.ts';
import { RANKED_BEHAVIOURS, type FieldSpec, type SlingshotSpec } from '../rules/parts.ts';
import {
  applyScore,
  landingOps,
  DiscScores,
  brighten,
  payoutProduct,
  darken,
  settle,
  START_TALLY,
  type ScoreOp,
  type DropTally,
} from '../scoring.ts';

import { verdict, type Encounter, type Bid } from '../run/visitors.ts';
import { VISITORS } from '../content/expansion.ts';
export interface DropInput {
  readonly exhibits?: ExhibitState;
  readonly launchTop?: boolean;
  readonly chord?: readonly [number, number];
  readonly encounter?: Encounter;
  readonly bid?: Bid;
  readonly closingColumns?: readonly number[];
  readonly galtonRound?: { readonly centerChips: number; readonly pointsToClear: number };
  readonly memory?: BoardMemory;
  readonly special?: DiscId | null;
  readonly ranks?: readonly { readonly pegId: number; readonly rank?: number }[];
  readonly stampRanks?: readonly { readonly pegId: number; readonly rank?: number }[];
  readonly cardStamps?: CardStamps;
  readonly relicRanks?: Partial<Record<RelicId, number>>;
  readonly discRank?: number;
  readonly crit?: boolean;
  readonly cabinet: Cabinet;
  /** Peg id -> installed part. */
  readonly placements: ReadonlyMap<number, PartId>;
  /** Peg id -> the way a Vane Magnet points. A magnet missing here takes its default. */
  readonly facing?: ReadonlyMap<number, Facing>;
  /** Peg id -> a hazard the house planted. Hazards only stand on pegs without a part. */
  readonly hazards?: ReadonlyMap<number, HazardId>;
  /** A negadisc: every disc dives through the twist before it plays (PHYSICS.dive). */
  readonly dive?: boolean;
  /**
   * The gallery: owned cards in the order they hang, left to right (rules/gallery.ts). When an
   * event wakes several cards, a blue chip reads them left to right and a red chip right to left.
   */
  readonly relics?: readonly RelicId[];
  readonly roundRule?: RoundRuleId | null;
  /** The boss ruling the round, if any (content/bosses.ts). */
  readonly boss?: BossId | null;
  /** The Pendulum's lean for this drop: -1 pulls discs left, 1 right. */
  readonly lean?: -1 | 1;
  /** Launch point on the launch line, in cabinet units (`chuteX`, or the Contract's meter). */
  readonly x: number;
  /** Offline calibration needs the outcome, without allocating replay samples. */
  readonly recordTracks?: boolean;
  /** Base launch count including Twin Hopper, before the crit bonus and Mitosis. Default 1. */
  readonly discs?: number;
  /** Distance between launch centers. The demo spaces them one chute apart. */
  readonly launchSpacing?: number;
  /** From the drop or practice stream (core/rng.ts deriveSeed). */
  readonly seed: number;
  /** Run cash before the drop (Ledger Peg reads it). */
  readonly wallet?: number;
  readonly roundsCleared?: number;
  /** The last drop of the round (Curfew Lamp). */
  readonly lastDrop?: boolean;
  /** First attempt of this stage. Standalone drops with no previous launch open a stage. */
  readonly stageOpener?: boolean;
  /** Peg id -> the stamp struck on it (content/stamps.ts). */
  readonly stamps?: ReadonlyMap<number, StampId>;
}

type LandingRelic =
  | keyof typeof boost
  | 'rowLedger'
  | 'columnLedger'
  | 'polarityPolish'
  | 'sympatheticBins'
  | 'turnabout'
  | 'savantGalton'
  | 'savantMagritte';

interface Disc {
  /** Socket that charged this chip. A second hit refreshes the one shield. */
  aegis?: number;
  reversed?: Set<HazardId>;
  bonuses?: Map<LandingRelic, number>;
  novaBursts?: NovaBurst[];
  pegBonuses?: Map<PartId, { pegId: number; amount: number }>;
  paintedHits?: Set<number>;
  passages?: Set<number>;
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: Face;
  /** The face it was launched or spawned on (Return Trip checks it came home). */
  readonly launchFace: Face;
  readonly flipTicks: number[];
  flipsLocked: boolean;
  physicalCrossings: number;
  /**
   * Rail crossings this disc made itself since it spawned. physicalCrossings also carries the
   * scoring credit a Seam Twin or rail-split Magritte copy inherits at birth; Return Trip counts
   * only the trip measured from launchFace.
   */
  ownCrossings: number;
  gateFlips: number;
  /** Already been through the open column. */
  wrapped: boolean;
  stallTicks: number;
  alive: boolean;
  /** Diving to a rail (a negadisc): straight along its velocity, touching nothing. */
  diving: boolean;
  /** Dead-zone slow drop from the top into the side Möbius tunnel before crossing. */
  tunnelDrop: {
    readonly side: Side;
    tick: number;
    readonly duration: number;
    readonly startX: number;
    readonly startY: number;
    readonly targetY: number;
  } | null;
  /**
   * A Rift's negadisc is dark until this tick: from the eject, through the dive, and for
   * HAZARDS.rift negaTicks after it comes back in. -1 when it has never been dark.
   */
  darkUntil: number;
  /** Each dark spell, for playback. */
  readonly negaSpans: { from: number; until: number }[];
  /** Gravity on this disc in thousandths of normal (Ballast makes it heavier). */
  gravityMilli: number;
  /** Personal Iron Heart stacks. Ballast and special-disc charges are independent. */
  ironHits: number;
  jetCharges: number;
  cushionedHits: number;
  redRows?: Set<number>;
  skips: number;
  /** The next part this disc hits scores twice (Echo Chamber). */
  echo: boolean;
  /** The largest y the disc has reached: where a rising disc started climbing (Climber). */
  maxY: number;
  /** Tick of the disc's last warp through a Wormhole Pair, or -1. */
  warpedAt: number;
  groundedAt?: number;
  /** Tick when this disc fused with an opposite-face PLONK into a Purple PLONK. */
  purpleAt?: number;
  bankChanges: { tick: number; active: boolean }[];
  spring: { peg: Peg; release: number; sideways?: number } | null;
  bankContacts: number;
  bankChips: number;
  washerPeg: number | null;
  /** Permanent bonus chips painted onto subsequent pegs struck by this disc (Pendulum Weight). */
  pendulumPaint: number;
  hits: number;
  magritteHits: number;
  scaling?: HitScaling;
  polishedFaces?: number;
  copied: readonly ScoreOp[] | null;
  marks: { tick: number; value: number }[];
  /** While a Black Hole holds the disc: the hole, ticks left and the turning sense. */
  orbit: { peg: Peg; ticksLeft: number; sense: 1 | -1; spec: SlingshotSpec } | null;
  /** Black Holes and Rifts that released this disc. Their fields cannot capture it again. */
  readonly slungBy: Set<number>;
  /** Magnets that have kicked this disc and will pull it again once it leaves their reach. */
  readonly releasedByMagnets: Set<number>;
  /** Per peg: first tick a new scoring contact is allowed. */
  readonly cooldownUntil: Int32Array;
  /** Per peg: 1 while the disc is passing through an open peg, so a pass scores once. */
  readonly passing: Uint8Array;
  /** Stitch row -> charged socket and crossings at charge time. */
  readonly stitchCharges: Map<number, { pegId: number; crossings: number }>;
  readonly stitchReleased: Set<number>;
  readonly startTick: number;
  readonly routePegs: Peg[];
  readonly xs: number[];
  readonly ys: number[];
  readonly faces: number[];
}

interface CabinetCache {
  readonly pegs: readonly Peg[];
  /** Pegs within the adjacency radius of each peg, in id order. */
  readonly neighbours: readonly (readonly Peg[])[];
}

const cabinetCache = new WeakMap<Cabinet, CabinetCache>();

/** A field on the board: a part's or a hazard's (rules/parts.ts FieldSpec). */
interface Field {
  readonly peg: Peg;
  readonly spec: FieldSpec;
  readonly radius2: number;
  /** For a push: the way it pushes. */
  readonly x: number;
  readonly y: number;
}

const NO_FACING = { x: 0, y: 0 } as const;

function cacheFor(cabinet: Cabinet): CabinetCache {
  let cached = cabinetCache.get(cabinet);
  if (!cached) {
    cached = { pegs: buildPegs(cabinet), neighbours: neighbourTable(cabinet) };

    cabinetCache.set(cabinet, cached);
  }
  return cached;
}

/** A card's turn when the gallery reads one event (rules/gallery.ts). */
interface Turn extends Reading {
  /** What the card in the frame read just before this one paid on this event, as committed. */
  readonly behindPaid: readonly Scored[];
  /** Cards that have already paid on this event. */
  readonly paidBefore: number;
}

/** A card woken by an event, and what it does when the gallery reads its frame. */
interface Call {
  readonly relic: RelicId;
  readonly answer: (turn: Turn, disc: Disc) => void;
}

/** Collects one event's score operations and cash. */
class Collector {
  scaled = false;
  repeatReduced = false;
  payoutFactor = 0;
  credits?: { index: number; relic: RelicId; op: ScoreOp }[];
  /** Split an additive operation for credit without changing peg copies or rounding. */
  credit(relic: RelicId, amount: number) {
    const index = this.ops.length - 1,
      op = this.ops[index];
    if (!amount || !op || op.kind === 'mulMult') return;
    (this.credits ??= []).push({
      index,
      relic,
      op:
        op.kind === 'addChips'
          ? { kind: 'addChips', chips: amount }
          : { kind: 'addMult', milli: amount },
    });
  }
  readonly ops: ScoreOp[] = [];
  cash = 0;
  addChips(chips: number): void {
    if (chips !== 0) this.ops.push({ kind: 'addChips', chips });
  }
  addMult(milli: number): void {
    if (milli !== 0) this.ops.push({ kind: 'addMult', milli });
  }
  mulMult(factorMilli: number): void {
    this.ops.push({ kind: 'mulMult', factorMilli });
  }
  addCash(cash: number): void {
    this.cash += cash;
  }
  get empty(): boolean {
    return !this.payoutFactor && this.ops.length === 0 && this.cash === 0;
  }
}

/** Signed thousandths of normal gravity, independent of the face and vertical field. */
export const MAX_TILT = 120;
export function tiltForce(milli: number): number {
  return Number.isFinite(milli) ? Math.max(-MAX_TILT, Math.min(MAX_TILT, Math.round(milli))) : 0;
}

export type DropFrame = Pick<DropResult, 'ledger' | 'tracks' | 'ticks'>;

export function simulateDrop(input: DropInput): DropResult {
  const result = runDrop(input).next();
  if (!result.done) throw new Error('Unexpected pause during an automatic drop');
  return result.value;
}

/** Pull just enough physics for the next displayed frame. Only future ticks accept input.
 * The frame is a borrowed view. Settlement and the immutable tracks are returned once. */
export function startLiveDrop(input: DropInput) {
  const control = { until: 0, force: 0 };
  const simulation = runDrop(input, control);
  const launch = simulation.next();
  const frame = {
    ledger: launch.value.ledger,
    tracks: launch.value.tracks,
    ticks: launch.value.ticks,
  };
  let finished = launch.done ? launch.value : undefined;
  return {
    frame: frame as DropFrame,
    advance(until: number, milli = 0): DropResult | undefined {
      if (finished || !(until > frame.ticks)) return finished;
      control.until = Math.ceil(until);
      control.force = tiltForce(milli);
      const next = simulation.next();
      frame.ticks = next.value.ticks;
      frame.tracks = next.value.tracks;
      if (next.done) finished = next.value;
      return finished;
    },
  };
}

// Extend the renderer's typed buffers by the new samples only. Never recopy a whole
// trajectory on every frame, including during long multiball drops.
function trackBuffer() {
  let xs = new Float32Array(0),
    ys = new Float32Array(0),
    faces = new Uint8Array(0);
  let length = 0;
  return (d: Disc) => {
    const n = d.xs.length;
    if (n > xs.length) {
      const size = Math.max(64, n, xs.length * 2);
      xs = new Float32Array(size);
      ys = new Float32Array(size);
      faces = new Uint8Array(size);
      length = 0;
    }
    for (; length < n; length++) {
      xs[length] = d.xs[length]!;
      ys[length] = d.ys[length]!;
      faces[length] = d.faces[length]!;
    }
    return { xs: xs.subarray(0, n), ys: ys.subarray(0, n), faces: faces.subarray(0, n) };
  };
}

function* runDrop(
  input: DropInput,
  control?: { until: number; force: number },
): Generator<DropFrame, DropResult> {
  let tilt = 0;
  // A covered card leaves its frame occupied. Only exposed cards can answer, but
  // reading direction, edges and adjacency always use the original frame numbers.
  const gallery = input.relics ?? [];
  const slotOf = new Map<RelicId, number>();
  gallery.forEach((relic, slot) => {
    if (!input.encounter?.covered.includes(slot)) slotOf.set(relic, slot);
  });
  const activeRelics = [...slotOf.keys()];
  // Never inflate a deliberately negative launch. A covered frame has no effect.
  const turnabout = slotOf.has('turnabout') && !input.dive;
  const motion = discPhysics(activeRelics, input.relicRanks);
  // Heavy Coin widens every PLONK; pegs and their neighbour tables stay the cabinet's own.
  const heavy = discRadiusMilli(activeRelics, input.relicRanks);
  const cab =
    heavy === MILLI
      ? input.cabinet
      : { ...input.cabinet, discRadius: (input.cabinet.discRadius * heavy) / MILLI };
  if (cab.openColumn !== undefined && !cab.topBins) {
    throw new Error(`Cabinet ${cab.id}: openColumn needs topBins`);
  }
  if (cab.gravityFollowsFace && !cab.topBins) {
    throw new Error(`Cabinet ${cab.id}: gravityFollowsFace needs topBins`);
  }
  const { pegs, neighbours } = cacheFor(input.cabinet);
  const ranks = new Map(input.ranks?.map((p) => [p.pegId, p.rank ?? 0]));
  const stampRanks = new Map(input.stampRanks?.map((p) => [p.pegId, p.rank ?? 0]));
  const rankOf = (id: number) => ranks.get(id) ?? 0;
  const behaviourAt = (id: number, part: PartId) => RANKED_BEHAVIOURS[rankOf(id)]![part];
  const paramsAt = (id: number) => PART_TABLES[rankOf(id)]!;
  const discPlonked = input.discRank === PLONK_RANK;
  const flyCharges = discPlonked ? DISCS.flywheel.charges * 2 : DISCS.flywheel.charges;
  const mods = buildModifiers(activeRelics, input.roundRule ?? null, input.boss ?? null);
  const unmodified = buildModifiers([], input.roundRule ?? null, input.boss ?? null).base;
  const plainReward = (c: Collector, face: Face, strength = MILLI) => {
    const blue = face === 0;
    const amount = mulMilli(
      blue ? mods.base.plainCobaltChips : mods.base.plainVermilionMultMilli,
      strength,
    );
    if (blue) c.addChips(amount);
    else c.addMult(amount);
    if (slotOf.has('polarityPolish'))
      c.credit(
        'polarityPolish',
        amount -
          mulMilli(
            blue ? unmodified.plainCobaltChips : unmodified.plainVermilionMultMilli,
            strength,
          ),
      );
  };
  // The Pendulum's sideways pull, per second; the Leech King's hazards take this many times over.
  const lean =
    input.boss === 'pendulum'
      ? (PHYSICS.gravity * BOSSES.pendulum.params.leanMilli * (input.lean ?? -1)) / MILLI
      : 0;
  const hazardTimes = input.boss === 'leechKing' ? BOSSES.leechKing.params.factor : 1;
  const rng = createRng(input.seed);
  const dt = 1 / PHYSICS.tickHz;
  const maxTicks = RESOLUTION.maxDropSeconds * PHYSICS.tickHz;
  const minDist = pegContactDistance(cab);
  const minDist2 = minDist * minDist;
  const stallSpeed2 = PHYSICS.stallSpeed * PHYSICS.stallSpeed;
  const startWallet = input.wallet ?? 0;
  const roundsCleared = input.roundsCleared ?? 0;

  const memory = input.memory ?? EMPTY_BOARD;
  /** Tally Stick: notches carved by earlier drops, and whether this drop has paid them. */
  let tallyNotches = Math.min(RELICS.tallyStick.params.limit, memory.tallyNotches ?? 0);
  let tallyPaid = false;
  const columnLandings = { ...memory.columnLandings };
  const jackpots = { ...memory.jackpots };
  const { cap: defaultJackpotCap, plonkCap: upgradedJackpotCap } = PARTS.jackpotPeg.params;
  const upgradedJackpots = new Set<number>();
  for (const [pegId, part] of input.placements) {
    const peg = pegs[pegId];
    if (!peg || part !== 'jackpotPeg' || rankOf(pegId) !== PLONK_RANK) continue;
    const bin = jackpotBin(cab, peg.x);
    if (bin !== null) upgradedJackpots.add(bin);
  }
  const jackpotCap = (bin: number) =>
    upgradedJackpots.has(bin) ? upgradedJackpotCap : defaultJackpotCap;
  for (const [key, amount] of Object.entries(jackpots)) {
    const bin = Number(key);
    jackpots[bin] = Math.min(amount, jackpotCap(bin));
  }
  const pegMemory = { ...memory.pegs };
  const rowLedgerHits = { ...memory.rowLedgerHits };
  const columnLedgerHits = { ...memory.columnLedgerHits };
  const painted = { ...memory.painted };
  const coats = { ...memory.coats };
  const fired = new Set<number>();
  const bank = { chips: memory.pressBank?.chips ?? 0, multMilli: memory.pressBank?.multMilli ?? 0 };
  let hasPress = false;
  let spreadPaint = false;
  const spreadFrom = new Set<number>();
  function coatNeighbors(origin: number) {
    const { coatMilli, maxCoatMilli } = PARTS.wetPaintPeg.params;
    for (const target of neighbours[origin]!)
      if (!hazardAt[target.id])
        coats[target.id] = Math.min(maxCoatMilli, (coats[target.id] ?? 0) + coatMilli);
  }
  let stencilPrint: BoardMemory['stencilPrint'];
  let bestGain = 0;
  const bellowsCooldown = new Map<string, number>();
  let grounded =
    slotOf.has('groundingStrap') && input.relicRanks?.groundingStrap === PLONK_RANK
      ? false
      : memory.grounded;
  let groundDisc: number | null = null;
  let lastSlab = memory.lastSlab;
  const lit = new Set(memory.lit);
  const target = lastSlab === null ? null : 2 * cab.bins.length - 1 - lastSlab;
  let mirrored = false;
  let ordinaryRows = 0;
  const rowLedger = slotOf.has('rowLedger');
  const columnLedger = slotOf.has('columnLedger');

  function scoreLedgerHit(
    collector: Collector,
    disc: Disc,
    relic: 'rowLedger' | 'columnLedger',
    counts: Record<number, number>,
    lane: number,
  ): void {
    const { maxHits, every, chips } = RELICS[relic].params;
    const hits = Math.min(maxHits, (counts[lane] ?? 0) + 1);
    counts[lane] = hits;
    const rank = input.relicRanks?.[relic] ?? 0;
    const rankChips = CARD_BONUSES[relic][1] * rankStrength(rank) + Number(rank === PLONK_RANK);
    const amount = chips * (1 + Math.floor(hits / every)) + rankChips;
    collector.addChips(amount);
    collector.credit(relic, amount);
    if (hits === maxHits && !disc.bonuses?.has(relic))
      earn(disc, relic, RELICS[relic].params.landingMilli);
  }
  const rowPitch = cab.rows.length > 1 ? cab.rows[1]!.y - cab.rows[0]!.y : cab.height;
  /** Glass Pegs that broke this drop: plain pegs for the rest of it, then removed. */
  const shattered = new Set<number>();
  /** The part on a peg, as it plays now. */
  const partAt = (pegId: number): PartId | null =>
    shattered.has(pegId) ? null : (input.placements.get(pegId) ?? null);
  const neighbourParts = (peg: Peg): number =>
    neighbours[peg.id]!.reduce((n, p) => n + (partAt(p.id) ? 1 : 0), 0);
  function quotientLink(peg: Peg, hazard: QuotientLink['hazard']): QuotientLink | undefined {
    const sources = neighbours[peg.id]!.filter((p) => partAt(p.id) === 'quotientPeg');
    const source = sources.find((p) => rankOf(p.id) === PLONK_RANK) ?? sources[0];
    if (source) return { source: source.id, target: peg.id, hazard };
  }
  /** Direct contacts and Euclid use the same pre-hit loss. Quotient protects the full
   * amount, but a large tally or Double Drain cannot lift its per-hit reward ceiling. */
  function resolveDrain(collector: Collector, protectedPeg: boolean): number | undefined {
    const loss = collector.ops[0];
    if (!loss) return;
    if (turnabout) {
      const gain = brighten(loss);
      if (gain.kind === 'addChips')
        collector.ops[0] = { kind: 'addChips', chips: gain.chips * hazardTimes };
      if (gain.kind === 'addMult')
        collector.ops[0] = { kind: 'addMult', milli: gain.milli * hazardTimes };
      const op = collector.ops[0]!;
      if (op.kind !== 'mulMult')
        collector.credit('turnabout', op.kind === 'addChips' ? op.chips : op.milli);
      return;
    }
    if (protectedPeg) {
      const reward = brighten(loss);
      const cap = PARTS.quotientPeg.params;
      if (reward.kind === 'addChips')
        collector.ops[0] = {
          kind: 'addChips',
          chips: Math.min(cap.rustCap, reward.chips * hazardTimes),
        };
      if (reward.kind === 'addMult')
        collector.ops[0] = {
          kind: 'addMult',
          milli: Math.min(cap.leechCapMilli, reward.milli * hazardTimes),
        };
    } else if (hazardTimes > 1) {
      for (let i = 1; i < hazardTimes; i++) collector.ops.push(loss);
      return 1;
    }
  }
  /** Same row, mirrored across the board. */
  const mirrorOf = (peg: Peg): Peg =>
    pegs[peg.id - peg.col + cab.rows[peg.row]!.count - 1 - peg.col]!;
  /** Same row, one to the right; past the end, through the seam to the row's first peg. */
  const rightOf = (peg: Peg): Peg =>
    pegs[peg.id - peg.col + ((peg.col + 1) % cab.rows[peg.row]!.count)]!;
  /** Slabs landed in this drop, as bits (bottom row 0–5, top row 6–11). */
  let slabsLanded = 0;
  let closingColumns = input.closingColumns;
  /** Pegs any disc touched this drop, used to settle Minimalist. */
  const touched = new Set<number>();
  const honeycombPegs = new Set<number>();
  const negative = (disc: Disc) => !!input.dive || tick < disc.darkUntil;
  /** Start or move the end of the disc's dark spell. */
  const darkenUntil = (disc: Disc, until: number): void => {
    if (tick >= disc.darkUntil) disc.negaSpans.push({ from: tick, until });
    else disc.negaSpans.at(-1)!.until = until;
    disc.darkUntil = until;
  };
  const design = (disc: Disc) => (disc.id === 0 ? input.special : null);
  const ledger: LedgerEvent[] = [];
  const discs: Disc[] = [];
  const scores = new DiscScores();
  let global = false;
  let tally: DropTally = START_TALLY;
  let cashEarned = 0;
  let tick = 0;
  let contacts = 0;
  let collisions = 0;
  let sharedContacts = 0;
  let magnetCash = memory.magnetCash ?? 0;
  let physicalCrossings = 0;
  let gateFlips = 0;
  let galtonForks = 0;
  let landedTop = 0;
  let landedBottom = 0;
  let capped: 'contacts' | 'time' | null = null;
  const usedPrisms = new Set<number>();
  // Per peg, the face that passes through it (One-Sided Peg), 2 for both, or -1 for a solid peg.
  const openTo = new Int8Array(pegs.length).fill(-1);
  for (const [pegId, part] of input.placements) {
    const face = behaviourAt(pegId, part).openTo;
    if (part === 'vanishingPointPeg') openTo[pegId] = 2;
    if (part === 'badPressPeg') hasPress = true;
    if (part === 'wetPaintPeg' && rankOf(pegId) === PLONK_RANK) spreadPaint = true;
    if (face !== undefined && pegId < pegs.length) openTo[pegId] = face;
  }
  const partPegsHit = new Set<number>();
  // Per peg: the hazard on it, its arrow (a Vane Magnet), and its slingshot (a Black Hole).
  const hazardAt: (HazardId | undefined)[] = pegs.map((peg) =>
    input.placements.has(peg.id) ? undefined : input.hazards?.get(peg.id),
  );
  const catcher = catcherRule(input.boss ?? null, input.placements.size === pegs.length, hazardAt);
  const activeHazards = new Map([...(input.hazards ?? [])].filter(([id]) => hazardAt[id]));
  const layout = houseLayout(cab, pegs, activeHazards);
  const guards = hazardGuards(input.cabinet, input.placements, activeHazards, ranks);
  function recordGuard(discId: number, hazardId: number, pegId: number) {
    const disc = discs[discId]!;
    const hazard = hazardAt[hazardId]!;
    const part = HAZARD_COUNTER[hazard];
    // A second rescue still works, even if the landing bonus is already banked.
    const bonusMilli =
      negative(disc) || disc.pegBonuses?.has(part) ? 0 : paramsAt(pegId)[part].params.landingMilli;
    if (bonusMilli) earnPeg(disc, part, pegId, bonusMilli);
    ledger.push({ kind: 'guard', tick, discId, pegId, part, hazardId, hazard, bonusMilli });
  }
  const house = createHouse(
    layout,
    memory.hazardStacks,
    (discId, pegId, targetId, hazard, value, action) => {
      ledger.push({ kind: 'house', tick, discId, pegId, targetId, hazard, value, action });
    },
    {
      covers: (id) => turnabout || guards.has(id),
      save: (disc, id) => {
        const source = guards.get(id);
        if (source !== undefined) recordGuard(disc, id, source);
        if (turnabout) reverseHazard(discs[disc]!, id);
      },
    },
  );
  const facingAt = pegs.map((peg) =>
    input.placements.get(peg.id) === 'vaneMagnet'
      ? FACING_VECTORS[input.facing?.get(peg.id) ?? defaultFacing(cab, peg)]!
      : NO_FACING,
  );
  const slingAt = pegs.map((peg) => {
    const part = input.placements.get(peg.id);
    return part ? behaviourAt(peg.id, part).slingshot : undefined;
  });
  const fields: Field[] = [];
  for (const peg of pegs) {
    const part = input.placements.get(peg.id);
    const hazard = hazardAt[peg.id];
    if (hazard === 'rift' && guards.has(peg.id)) continue;
    const spec = part ? behaviourAt(peg.id, part).field : hazard && HAZARD_BEHAVIOURS[hazard].field;
    if (!spec) continue;
    const arrow = part === 'seamMagnet' ? seamMagnetArrow(cab, peg) : facingAt[peg.id]!;
    fields.push({ peg, spec, radius2: spec.radius * spec.radius, x: arrow.x, y: arrow.y });
  }

  const gravityDir = (disc: Disc): 1 | -1 => (cab.gravityFollowsFace && disc.face === 1 ? -1 : 1);

  const twisted = twistedRails(cab);
  const faceChanges = (disc: Disc): number =>
    (twisted ? disc.physicalCrossings : 0) + disc.gateFlips;

  const facts = (disc: Disc): DiscFacts => ({
    id: disc.id,
    face: disc.face,
    physicalCrossings: disc.physicalCrossings,
    gateFlips: disc.gateFlips,
    faceChanges: faceChanges(disc),
    x: disc.x,
    y: disc.y,
    vx: disc.vx,
    vy: disc.vy,
    gravityDir: gravityDir(disc),
    risen: gravityDir(disc) < 0 ? Math.floor((disc.maxY - disc.y) / rowPitch) : 0,
  });

  // Looking Glass already earned on a landing must stay visible when a return
  // spawns before its first scored event.
  const liveTotal = (): DropTally =>
    tally.mirrorFactor ? { ...scores.total(), mirrorFactor: tally.mirrorFactor } : scores.total();
  // Capture the first qualifying payment, including brief threshold crossings.
  // Dispatch the pulses only after the source event has entered the ledger.
  let novaReady = slotOf.has('supernova');
  let nova: { disc: Disc; x: number; y: number } | undefined;
  let landing = false;
  const commit = (collector: Collector, disc: Disc, ordinaryReward = false): Scored => {
    const ops =
      !ordinaryReward && negative(disc) && !input.dive ? collector.ops.map(darken) : collector.ops;
    const factor = tally.mirrorFactor ?? MILLI;
    const dark = negative(disc) && !ordinaryReward && !input.dive;
    const credits = collector.credits?.map((c) => ({
      ...c,
      slot: slotOf.get(c.relic)!,
      read: readStep(disc.face),
      op: dark ? darken(c.op) : c.op,
    }));
    const after = applyScore(global ? tally : scores.get(disc.id), ops);
    if (
      novaReady &&
      !landing &&
      !global &&
      !negative(disc) &&
      settle(after).raw >= limits.novaThreshold
    ) {
      novaReady = false;
      nova = { disc, x: disc.x, y: disc.y };
    }
    if (!global) scores.accounts.set(disc.id, after);
    tally = global ? after : scores.total();
    if (collector.payoutFactor || factor !== MILLI)
      tally = { ...tally, mirrorFactor: payoutProduct(factor, collector.payoutFactor || MILLI) };
    cashEarned += collector.cash;
    return {
      ops,
      cash: collector.cash,
      ...(collector.scaled && { scaled: true as const }),
      ...(collector.repeatReduced && { repeatReduced: true as const }),
      after,
      ...(global && { global: true as const }),
      ...(after !== tally && { dropAfter: tally }),
      ...(credits && { credits }),
      ...(collector.payoutFactor && { payoutFactor: collector.payoutFactor }),
    };
  };

  function scaleHit(reward: Collector, disc: Disc, source: number | RelicId, start = 0) {
    if (reward.ops.length <= start || negative(disc) || global) return;
    (disc.scaling ??= new HitScaling()).apply(reward, scores.get(disc.id), source, start);
  }

  // For personal landing factors only, rescue the part that would clip.
  // Keep negative hits on the ordinary path so darken() still divides them.
  const landingFactor = (reward: Collector, disc: Disc, factor: number) => {
    if (negative(disc)) return reward.mulMult(factor);
    const score = applyScore(scores.get(disc.id), reward.ops);
    reward.ops.push(...landingOps(score, factor - MILLI));
  };

  const pairs = pegPairs(input.cabinet, input.placements);
  const partnerAt = new Map<number, PegPair>();
  const quasars = new Map<number, PegPair[]>();
  const screens = pairs.filter((p) => p.effect === 'screenPrint');
  const printed = new Set<number>();
  const nextCopy = new Map<number, number>();
  const stolen = new Map<number, { pegId: number; amount: number }>();
  for (const p of pairs) {
    partnerAt.set(p.a, p);
    partnerAt.set(p.b, p);
    if (p.effect === 'quasar') {
      for (const id of [p.b, ...neighbours[p.b]!.map((q) => q.id)])
        quasars.set(id, [...(quasars.get(id) ?? []), p]);
    }
  }
  function sling(d: Disc) {
    const direction = d.x * 2 < cab.width ? 1 : -1;
    d.vx = direction * Math.max(Math.abs(d.vx), PAIR_EFFECT.launch);
  }
  const compounded = new Map<number, number>();
  const inheritance = new Map<number, number>();
  const transfer = (
    part: PartId,
    pegId: number,
    from: Disc,
    to: Disc,
    chips: number,
    mult = 0,
    synergy?: Synergy,
  ): void => {
    if (!chips && !mult) return;
    const reward = new Collector();
    if (chips) reward.addChips(chips);
    if (mult) reward.addMult(mult);
    ledger.push({
      kind: 'transfer',
      ...(synergy && { synergy }),
      part,
      pegId,
      tick,
      discId: to.id,
      fromId: from.id,
      ...commit(reward, to, true),
    });
  };
  // Fit a large inheritance into the child's personal base and mult. A pure
  // base transfer clips at a billion even when the parent's payout is trillions.
  function prismShare(pegId: number, parent: Disc, child: Disc) {
    const gift = mulMilli(settle(scores.get(parent.id)).raw, EVOLUTION.splitterShareMilli);
    if (!gift) return;
    const current = scores.get(child.id);
    const target = current.chips + gift;
    const milli = Math.max(MILLI, Math.ceil(target / (TALLY_CAP.chips / MILLI)));
    const base = roundHalfUp(target / (milli / MILLI));
    transfer(
      'splitterPrism',
      pegId,
      parent,
      child,
      base - current.chips,
      milli - current.multMilli,
    );
  }
  function inherit(parent: Disc, child: Disc): void {
    const blood = stolen.get(parent.id);
    if (blood) transfer('inheritancePeg', blood.pegId, parent, child, blood.amount, 0, 'bloodline');
    const pegId = inheritance.get(parent.id);
    if (pegId === undefined) return;
    inheritance.delete(parent.id);
    const params = paramsAt(pegId).inheritancePeg.params;
    const bonus = Math.min(
      params.limit,
      mulMilli(settle(scores.get(parent.id)).raw, params.shareMilli),
    );
    transfer('inheritancePeg', pegId, parent, child, bonus);
  }
  function shareHit(part: PartId, peg: Peg, disc: Disc): void {
    if (part === 'inheritancePeg') inheritance.set(disc.id, peg.id);
    if (part === 'conductorPeg') {
      const { multMilli, rows } = paramsAt(peg.id).conductorPeg.params;
      const reach = rows * rowPitch;
      for (const other of discs) {
        if (other === disc || !other.alive) continue;
        const dx = other.x - peg.x,
          dy = other.y - peg.y;
        if (dx * dx + dy * dy <= reach * reach) transfer(part, peg.id, disc, other, 0, multMilli);
      }
    }
    if (part === 'vampirePeg') {
      const { shareMilli, limit } = paramsAt(peg.id).vampirePeg.params;
      let donor: Disc | undefined;
      for (const other of discs)
        if (
          other !== disc &&
          other.alive &&
          (!donor || scores.get(other.id).chips > scores.get(donor.id).chips)
        )
          donor = other;
      if (!donor) return;
      const amount = Math.min(
        limit,
        TALLY_CAP.chips - scores.get(disc.id).chips,
        mulMilli(scores.get(donor.id).chips, shareMilli),
      );
      transfer(part, peg.id, disc, donor, -amount);
      transfer(part, peg.id, disc, disc, amount);
      const pair = partnerAt.get(peg.id);
      if (pair?.effect === 'bloodline' && amount > 0)
        stolen.set(disc.id, {
          pegId: pair.b,
          amount: Math.min(TALLY_CAP.chips, amount + (stolen.get(disc.id)?.amount ?? 0)),
        });
    }
    if (part === 'equalizerPeg') {
      const active = discs.filter((d) => d.alive);
      if (active.length < 2) return;
      const sum = active.reduce((n, d) => n + scores.get(d.id).chips, 0);
      // Compare the same rounded accounts and exact remainders we would pay.
      const share = (i: number) =>
        Math.floor(sum / active.length) + Number(i < sum % active.length);
      if (rankOf(peg.id) === PLONK_RANK) {
        const after = new Map(active.map((d, i) => [d.id, share(i)]));
        let pooled = 0;
        for (const [id, score] of scores.accounts) {
          pooled = Math.min(
            TALLY_CAP.subtotal,
            pooled + settle({ ...score, chips: after.get(id) ?? score.chips }).raw,
          );
        }
        if (pooled <= settle(scores.total()).raw) return;
      }
      for (const [i, other] of active.entries()) {
        const base = share(i);
        transfer(part, peg.id, disc, other, base - scores.get(other.id).chips);
      }
    }
  }

  const record = (disc: Disc): void => {
    if (disc.y > disc.maxY) disc.maxY = disc.y;
    if (input.recordTracks === false) return;
    disc.xs.push(disc.x);
    disc.ys.push(disc.y);
    disc.faces.push(disc.face);
  };

  const spawn = (x: number, y: number, vx: number, vy: number, face: Face): Disc => {
    const disc: Disc = {
      id: discs.length,
      x,
      y,
      vx,
      vy,
      face,
      launchFace: face,
      flipTicks: [],
      flipsLocked: false,
      physicalCrossings: 0,
      ownCrossings: 0,
      gateFlips: 0,
      wrapped: false,
      stallTicks: 0,
      alive: true,
      diving: false,
      tunnelDrop: null,
      darkUntil: -1,
      negaSpans: [],
      gravityMilli: 1000,
      ironHits: 0,
      jetCharges: motion.jetCharges,
      cushionedHits: 0,
      skips: motion.skips,
      echo: false,
      maxY: y,
      warpedAt: -1,
      spring: null,
      bankContacts: 0,
      bankChips: PARTS.bankShot.params.chips,
      bankChanges: [],
      washerPeg: null,
      pendulumPaint: 0,
      hits: 0,
      magritteHits: 0,
      copied: null,
      marks: [],
      orbit: null,
      slungBy: new Set(),
      releasedByMagnets: new Set(),
      cooldownUntil: new Int32Array(pegs.length),
      passing: new Uint8Array(pegs.length),
      stitchCharges: new Map(),
      stitchReleased: new Set(),
      startTick: tick,
      routePegs: [],
      xs: [],
      ys: [],
      faces: [],
    };
    scores.open(disc.id);
    discs.push(disc);
    record(disc);
    return disc;
  };

  const liveCount = (): number => discs.reduce((n, d) => n + (d.alive ? 1 : 0), 0);

  const abstractPegs = new Set<number>();
  const splashedMultipliers = new Set<number>();
  const capstoneUses = { abstract: 0, brassResonance: 0 };

  function scorePegMotif(stamp: StampId | undefined, collector: Collector, pegId: number): void {
    if (stamp === 'fractal') {
      collector.ops.push(...collector.ops);
      collector.cash *= 2;
    } else if (stamp === 'euclidean') collector.addChips(STAMPS.euclidean.params.chips);
    else if (stamp === 'surreal') collector.addMult(STAMPS.surreal.params.multMilli);
    else if (stamp === 'abstract') {
      const factor = STAMPS.abstract.params.factorMilli;
      if (abstractPegs.has(pegId)) collector.addMult(factor - MILLI);
      else collector.mulMult(factor);
      abstractPegs.add(pegId);
    } else if (stamp === 'renaissance') collector.addCash(STAMPS.renaissance.params.cash);
  }

  function bonus(
    id: keyof typeof CARD_BONUSES,
    rank: number | undefined,
    disc: Disc,
    echo?: ScoreOp,
  ) {
    if (!rank) return;
    const [kind, amount] = CARD_BONUSES[id];
    const reward = new Collector();
    const value = amount * rankStrength(rank);
    if (kind === 'chips') reward.addChips(value);
    else if (kind === 'cash') reward.addCash(value);
    else reward.addMult(value);
    if (rank === PLONK_RANK) {
      switch (id) {
        case 'euclidean':
        case 'twistedRibbon':
          reward.addMult(500);
          break;
        case 'surreal':
          reward.addChips(40);
          break;
        case 'abstract':
        case 'brassResonance':
          capstoneUses[id]++;
          if (capstoneUses[id] <= 3) reward.mulMult(1150);
          else reward.addMult(150);
          break;
        case 'renaissance':
          reward.addCash(1);
          break;
        case 'fractal':
          if (echo) reward.ops.push(echo);
          break;
        case 'pocketMagnet':
        case 'minimalist':
          reward.addCash(2);
          break;
        case 'polarityPolish':
          if (disc.face === 0) reward.addMult(150);
          else reward.addChips(8);
          break;
        case 'bookends':
          landingFactor(reward, disc, 1500);
          break;
        case 'frontispiece':
          reward.addChips(RELICS.frontispiece.params.plonkChips);
          break;
        case 'hinge':
          reward.addMult(RELICS.hinge.params.plonkMultMilli);
          break;
        case 'dittoMark':
          reward.addMult(RELICS.dittoMark.params.plonkMultMilli);
          break;
        case 'colophon':
          landingFactor(reward, disc, RELICS.colophon.params.plonkFactorMilli);
          break;
      }
    }
    const scored = commit(reward, disc);
    if (id === 'pocketMagnet') magnetCash += scored.cash;
    ledger.push({ kind: 'upgrade', ability: id, discId: disc.id, tick, ...scored });
  }
  function relicBonus(id: RelicId, disc: Disc) {
    if (slotOf.has(id) && hasRankBonus(id)) bonus(id, input.relicRanks?.[id], disc);
  }
  /** What a card has paid on this drop's events, for a card that repeats it (Ditto Mark). */
  const paidOn = (since: number, relic: RelicId): Scored[] => {
    const paid: Scored[] = [];
    for (let i = since; i < ledger.length; i++) {
      const e = ledger[i]!;
      if (
        e.kind === 'relic' &&
        e.relic === relic &&
        !e.structural &&
        (e.ops.length > 0 || e.cash !== 0 || e.payoutFactor)
      )
        paid.push(e);
    }
    return paid;
  };
  const relicEvent = (
    relic: RelicId,
    disc: Disc,
    reward: Collector,
    ordinary = false,
    audit?: Scored['audit'],
    splashes?: readonly number[],
  ): void => {
    // Return Trip converts a large landing factor into base when mult clips.
    if (SCALING_RELICS.has(relic) && !(landing && relic === 'returnTrip'))
      scaleHit(reward, disc, relic);
    const scored = commit(reward, disc, ordinary);
    if (relic === 'pocketMagnet') magnetCash += scored.cash;
    ledger.push({
      ...(splashes && { splashes }),
      kind: 'relic',
      relic,
      tick,
      discId: disc.id,
      ...scored,
      ...(audit && { audit }),
    });
  };

  /**
   * Cards that answer every event the gallery reads, because they read the gallery itself: what
   * the card behind them paid (Ditto Mark), or how many cards paid before them (Hinge).
   */
  const listeners: Call[] = [];
  if (slotOf.has('dittoMark'))
    listeners.push({
      relic: 'dittoMark',
      answer: (turn, disc) => {
        if (turn.behindPaid.length === 0) return;
        const repeat = new Collector();
        for (const paid of turn.behindPaid) {
          if (paid.payoutFactor)
            repeat.payoutFactor = mulMilli(repeat.payoutFactor || MILLI, paid.payoutFactor);
          repeat.ops.push(...paid.ops);
          repeat.addCash(paid.cash);
        }
        // Already darkened (or not) when the card behind paid it: repeat it exactly.
        relicEvent('dittoMark', disc, repeat, true);
        relicBonus('dittoMark', disc);
      },
    });
  if (slotOf.has('hinge'))
    listeners.push({
      relic: 'hinge',
      answer: (turn, disc) => {
        if (turn.paidBefore === 0) return;
        const reward = new Collector();
        reward.addMult(turn.paidBefore * RELICS.hinge.params.multPerCardMilli);
        relicEvent('hinge', disc, reward);
        relicBonus('hinge', disc);
      },
    });

  /**
   * Read the cards an event woke, one at a time, in the order this face reads the vitrine: left
   * to right for blue, right to left for red (rules/gallery.ts). Each card's answer commits
   * before the next card reads the tally, so +mult then ×mult differs from ×mult then +mult.
   * Every relic event a card records is tagged with its frame and the reading direction.
   */
  const readGallery = (face: Face, disc: Disc, woken: readonly Call[], embedded?: Scored): void => {
    if (woken.length === 0) return;
    const step = readStep(face);
    const calls = [...woken, ...listeners.filter((l) => !woken.some((c) => c.relic === l.relic))];
    calls.sort((a, b) => (slotOf.get(a.relic)! - slotOf.get(b.relic)!) * step);
    const paid = new Map<number, readonly Scored[]>();
    for (const call of calls) {
      const slot = slotOf.get(call.relic)!;
      const reading: Reading = { slot, step, count: gallery.length };
      const back = behind(reading);
      const start = ledger.length;
      call.answer(
        {
          ...reading,
          behindPaid: back === null ? [] : (paid.get(back) ?? []),
          paidBefore: paid.size,
        },
        disc,
      );
      for (let i = start; i < ledger.length; i++) {
        const e = ledger[i]!;
        if (e.kind === 'relic' && e.relic === call.relic && e.slot === undefined)
          ledger[i] = { ...e, slot, read: step };
      }
      const payments = paidOn(start, call.relic);
      if (embedded?.credits) {
        const ops = embedded.credits.filter((c) => c.relic === call.relic).map((c) => c.op);
        if (ops.length) payments.unshift({ ops, cash: 0, after: embedded.after });
      }
      if (payments.length > 0) paid.set(slot, payments);
    }
  };

  /** A relic hook from rules/modifiers.ts (Brass Resonance, Pocket Magnet), as a gallery call. */
  const hookCall = (hook: RelicHook): Call => ({
    relic: hook.relic,
    answer: (turn, disc) => {
      const collector = new Collector();
      const ctx: RelicContext = {
        disc: facts(disc),
        contacts,
        slot: turn.slot,
        step: turn.step,
        addChips: (n) => collector.addChips(n),
        addMult: (n) => collector.addMult(n),
        mulMult: (n) => collector.mulMult(n),
        addCash: (n) => collector.addCash(n),
      };
      hook.apply(ctx);
      if (!collector.empty) {
        relicEvent(hook.relic, disc, collector);
        relicBonus(hook.relic, disc);
      }
    },
  });
  /** A card whose only answer to this event is its upgrade bonus. */
  const bonusCall = (relic: RelicId): Call => ({
    relic,
    answer: (_, disc) => relicBonus(relic, disc),
  });
  /** Calls for the cards this drop owns, in any order: readGallery sorts them. */
  const wake = (...calls: readonly (Call | false | null | undefined)[]): Call[] =>
    calls.filter((c): c is Call => !!c && slotOf.has(c.relic));
  /** The face of the last chip to land: the settlement is read its way. */
  let lastLandFace: Face = 0;
  const config = input.exhibits;
  const power = (id: Exhibit) => strength(id, input.relicRanks?.[id]);
  const choice = (id: Exhibit, defaultIndex = -1) =>
    slotOf.has(id) ? (config?.choices?.[id]?.[0] ?? defaultIndex) : -1;
  const trace = config?.trace;
  const used = new Set<Exhibit>();
  const reflected = new Set<number>();
  const winding = new Map<number, number>();
  let nearMissPaid = false;
  const glass = new Map<number, number>();
  const sharedBase = new Map<number, number>();
  const sour = new Set<number>();
  const paint = new Map(
    slotOf.has('wetPaint')
      ? trace?.paint.slice(0, power('wetPaint')).map((hit) => [hit.peg, hit.face] as const)
      : undefined,
  );
  const trailRows = new Map<number, Set<number>>();
  let trailTier = 0;
  let holder: number | undefined,
    passTick = -1;
  let linked: [Disc, Disc] | undefined;
  let orbitPair: [Disc, Disc] | undefined;
  let pullUntil = 0;
  const rewardCard = (
    id: Exhibit | 'turnabout',
    d: Disc,
    base = 0,
    mult = 0,
    factor = 0,
    detail: {
      structural?: true;
      partnerId?: number;
      targetPeg?: number;
      note?: string;
    } = {},
  ) => {
    const reward = new Collector();
    reward.addChips(base);
    reward.addMult(mult);
    if (SCALING_RELICS.has(id)) scaleHit(reward, d, id);
    if (factor && landing) landingFactor(reward, d, factor);
    else if (factor) reward.mulMult(factor);
    ledger.push({
      kind: 'relic',
      tick,
      discId: d.id,
      relic: id,
      slot: slotOf.get(id)!,
      read: readStep(d.face),
      ...detail,
      ...commit(reward, d, !!detail.structural),
    });
  };
  const shift = choice('carousel', 0) === 1 ? 1 : choice('carousel') === 2 ? -1 : 0;
  const rowsFor = (row: BinRow) => catcherBins(cab, row === 'top', shift, input.encounter?.swapped);
  const plainSocket = (n: number) =>
    !!pegs[n] && !input.placements.has(n) && !hazardAt[n] && !input.stamps?.has(n);
  const hidden = new Set(
    slotOf.has('vanishingPoint')
      ? config?.choices?.vanishingPoint?.filter(plainSocket).slice(0, 2)
      : [],
  );
  const pinned = slotOf.has('safetyPin') ? config?.choices?.safetyPin?.[1] : undefined;
  const print =
    slotOf.has('stencil') &&
    imprintFor('stencil', trace, input.relicRanks?.stencil, config?.choices?.stencil?.[0]);
  const refund =
    slotOf.has('badPress') &&
    imprintFor('badPress', trace, input.relicRanks?.badPress, config?.choices?.badPress?.[0]);
  const markedColumn = choice('calledShot', Math.floor(cab.bins.length / 2));
  const fruit = config?.choices?.forbiddenFruit?.[0];

  // Bank the rate, not a snapshot of a small in-flight score. The original
  // payment still participates in gallery reads and copies exactly once.
  const earn = (disc: Disc, relic: LandingRelic, amount: number) => {
    if (negative(disc) || amount <= 0) return;
    const bonuses = (disc.bonuses ??= new Map());
    bonuses.set(relic, (bonuses.get(relic) ?? 0) + amount);
  };
  /** Only a real penalty earns a new type. Repeated fees still pay back their full value. */
  function reverseHazard(disc: Disc, id: number) {
    const hazard = hazardAt[id]!;
    const first = !disc.reversed?.has(hazard);
    if (first) {
      (disc.reversed ??= new Set()).add(hazard);
      earn(disc, 'turnabout', turnaboutRate(input.relicRanks?.turnabout));
    }
    const fee =
      hazard === 'toll' || hazard === 'crowdGate'
        ? mulMilli(Math.max(0, scores.get(disc.id).multMilli), HAZARDS[hazard].params.drainMilli)
        : 0;
    if (first || fee)
      rewardCard('turnabout', disc, 0, fee, 0, {
        targetPeg: id,
        structural: true,
        note:
          HAZARDS[hazard].name +
          (first
            ? ' · +' + turnaboutRate(input.relicRanks?.turnabout) / 10 + '% at landing'
            : ' · fee reversed'),
      });
  }
  // Each peg type banks one additive rate per chip. A peg can pay even
  // with an empty gallery and never enters the gallery copy/read sequence.
  const earnPeg = (disc: Disc, part: PartId, pegId: number, amount: number) => {
    const bonuses = (disc.pegBonuses ??= new Map());
    bonuses.set(part, { pegId, amount: (bonuses.get(part)?.amount ?? 0) + amount });
  };
  // Use each chip's own bank after the catch. Only actual Seam Twins share
  // their design's landing reward. A crit's second launch remains standard.
  const seamTwins = new Set<number>();
  function specialLanding(disc: Disc, column: number) {
    const id = seamTwins.has(disc.id) ? 'seamTwin' : design(disc);
    if (!id || negative(disc)) return;
    const rate = DISCS[id].landingMilli;
    let amount = 0;
    switch (id) {
      case 'carbonCopy':
        if (disc.copied) amount = rate * (discPlonked ? 2 : 1);
        break;
      case 'flywheel':
      case 'washer':
        amount = rate * disc.hits;
        break;
      case 'loadedDie': {
        const pips = 1 + (disc.hits % DISCS.loadedDie.sides);
        amount =
          discPlonked || pips === DISCS.loadedDie.sides
            ? DISCS.loadedDie.jackpotMilli
            : rate * pips;
        break;
      }
      case 'seamTwin':
        amount = splits ? rate * (disc.id === 0 ? splits : 1) : DISCS.seamTwin.intactMilli;
        break;
      case 'switchback':
        amount =
          (disc.hits ? DISCS.switchback.kickMilli : 0) +
          rate * Math.min(disc.physicalCrossings, DISCS.switchback.limit);
        break;
      case 'honeycomb':
        amount = rate * honeycombPegs.size;
        break;
      case 'deadeye': {
        const gap = Math.abs(column - binIndexAt(cab, input.x));
        amount =
          gap === 0 || (gap === 1 && discPlonked) ? rate : gap === 1 ? DISCS.deadeye.nearMilli : 0;
        break;
      }
    }
    if (!amount) return;
    amount += DISC_RANK_BONUS[input.discRank ?? 0] ?? 0;
    const reward = new Collector();
    reward.ops.push(...landingOps(scores.get(disc.id), amount));
    ledger.push({
      kind: 'upgrade',
      ability: id,
      discId: disc.id,
      tick,
      landingBonus: amount,
      ...commit(reward, disc, true),
    });
  }
  const payLanding = (disc: Disc) => {
    for (const [part, { pegId, amount }] of disc.pegBonuses ?? []) {
      if (part === 'plumbBob' && faceChanges(disc)) continue;
      const reward = new Collector();
      reward.ops.push(...landingOps(scores.get(disc.id), amount));
      const sources = part === 'supernovaPeg' ? disc.novaBursts : undefined;
      const before = sources ? settle(scores.total()).raw : 0;
      const payment = commit(reward, disc, true);
      // The chip receives a single additive bonus. Allocate the actual gain by
      // rank, rounding cumulative shares so every point is accounted for.
      const gain = sources ? settle(scores.total()).raw - before : 0;
      let rate = 0,
        allocated = 0;
      const novaBursts = sources?.map((burst) => {
        rate += burst.bonusMilli;
        const through = Math.round(gain * (rate / amount));
        const points = through - allocated;
        allocated = through;
        return { ...burst, points };
      });
      ledger.push({
        kind: 'transfer',
        part,
        pegId,
        tick,
        discId: disc.id,
        fromId: disc.id,
        ...(novaBursts && { novaBursts }),
        landingBonus: amount,
        ...payment,
      });
    }
    if (!disc.bonuses) return;
    const read = readStep(disc.face);
    const entries = [...disc.bonuses].sort(([a], [b]) => read * (slotOf.get(a)! - slotOf.get(b)!));
    for (const [relic, amount] of entries) {
      const reward = new Collector();
      reward.ops.push(...landingOps(scores.get(disc.id), amount));
      ledger.push({
        kind: 'relic',
        relic,
        discId: disc.id,
        tick,
        slot: slotOf.get(relic)!,
        read,
        structural: true,
        landingBonus: amount,
        note: 'Landing +' + amount / 10 + '%',
        ...commit(reward, disc, true),
      });
    }
  };
  /**
   * Out through the open column and in at its other end. The ends join without a twist, so the
   * disc keeps its column, its face and its velocity.
   */
  const wrap = (disc: Disc): void => {
    const from: BinRow = gravityDir(disc) > 0 ? 'bottom' : 'top';
    const exitY = disc.y;
    disc.wrapped = true;
    disc.y = launchHeight(cab, disc.face);
    disc.maxY = disc.y;
    ledger.push({
      kind: 'wrap',
      tick,
      discId: disc.id,
      from,
      column: cab.openColumn!,
      x: disc.x,
      exitY,
      y: disc.y,
      face: disc.face,
    });
  };

  const land = (disc: Disc): void => {
    if (nova) releaseNova();
    const row: BinRow = gravityDir(disc) > 0 ? 'bottom' : 'top';
    const bins: readonly BinSpec[] = rowsFor(row);
    const index = binIndexAt(cab, disc.x);
    const bin = bins[index]!;
    const spawnedInFlight = disc.id >= launchGroupSize;
    const slabOffset = row === 'top' ? cab.bins.length : 0;
    if (
      !capped &&
      cab.topBins &&
      cab.gravityFollowsFace &&
      !disc.flipsLocked &&
      !used.has('trapdoor') &&
      slotOf.has('trapdoor') &&
      trapdoorCatches(bin, slabOffset + index, config?.choices?.trapdoor?.[0])
    ) {
      used.add('trapdoor');
      flipDisc(disc);
      disc.y = row === 'bottom' ? cab.binTop - cab.discRadius : cab.topBins.bottom + cab.discRadius;
      disc.vy = gravityDir(disc) * limits.trapSpeed;
      disc.maxY = disc.y;
      rewardCard('trapdoor', disc, power('trapdoor'), 0, 0, { note: 'Returned · catcher skipped' });
      return;
    }
    if (linked?.includes(disc)) linked = undefined;
    if (orbitPair?.includes(disc)) orbitPair = undefined;
    landing = true;
    house.land(slabOffset + index, disc.id);
    const collector = new Collector();
    if (bin.effect.kind === 'mult') {
      const keep = catcher === 'blank' ? CATCHER_RULES.blank.keepMilli : MILLI;
      collector.mulMult(MILLI + mulMilli(bin.effect.factorMilli - MILLI, keep));
    } else if (bin.effect.kind === 'chips') collector.addChips(bin.effect.chips);
    else collector.addCash(bin.effect.cash);
    if (bin.centre && disc.physicalCrossings >= 1) {
      collector.addChips(CENTRE_BIN_CROSSING_BONUS.chips);
      collector.addMult(CENTRE_BIN_CROSSING_BONUS.multMilli);
    }
    // Keep the boss adjustment in the landing ledger so live score and receipts agree.
    if (
      catcher === 'leechKing' ||
      (catcher === 'customsHouse' && (index === 0 || index === bins.length - 1))
    ) {
      collector.mulMult(CATCHER_RULES[catcher].keepMilli);
    }
    const binOps = collector.ops.length;
    if (disc.copied) {
      collector.ops.push(...disc.copied);
      if (discPlonked) collector.ops.push(...disc.copied);
    }
    let discBonus: DiscId | undefined;
    if (design(disc) === 'loadedDie') {
      discBonus = 'loadedDie';
      const die = DISCS.loadedDie;
      const pips = 1 + (disc.hits % die.sides);
      collector.addChips(discPlonked || pips === die.sides ? die.jackpot : pips * die.perPip);
    }
    const special = design(disc);
    if (special === 'honeycomb' && honeycombPegs.size) {
      collector.addChips(honeycombPegs.size * DISCS.honeycomb.chips);
      discBonus = special;
    } else if (
      special === 'deadeye' &&
      Math.abs(index - binIndexAt(cab, input.x)) <= (discPlonked ? 1 : 0)
    ) {
      collector.addChips(DISCS.deadeye.chips);
      discBonus = special;
    } else if (special === 'switchback' && disc.physicalCrossings > 0) {
      collector.addMult(DISCS.switchback.multMilli * (discPlonked ? disc.physicalCrossings : 1));
      discBonus = special;
    }
    const pot = row === 'bottom' ? (jackpots[index] ?? 0) : 0;
    if (pot) collector.addChips(pot);
    ledger.push({
      kind: 'bin',
      binOps,
      ...(pot ? { jackpotCollected: pot } : {}),
      ...(discBonus ? { discBonus } : {}),
      tick,
      discId: disc.id,
      row,
      bin: index,
      ...(disc.copied && {
        copyStamp: true as const,
        audit: { copiedOps: disc.copied.length * (discPlonked ? 2 : 1) },
      }),
      face: disc.face,
      ...commit(collector, disc),
    });
    if (
      special &&
      special !== 'seamTwin' &&
      special !== 'switchback' &&
      (special !== 'deadeye' || discBonus) &&
      (special !== 'carbonCopy' || disc.copied)
    )
      bonus(special, input.discRank, disc);
    lastSlab = index + (row === 'top' ? cab.bins.length : 0);
    slabsLanded |= 1 << lastSlab;
    if (closingColumns) closingColumns = lightColumn(closingColumns, index);
    lastLandFace = disc.face;
    const across = lastSlab + (row === 'top' ? -cab.bins.length : cab.bins.length);
    const seenInBin = (binLandCounts.get(lastSlab) ?? 0) + 1;
    binLandCounts.set(lastSlab, seenInBin);
    const firstLanding = binLandCounts.size === 1 && seenInBin === 1;
    const oldRows = ordinaryRows;
    if (!negative(disc)) ordinaryRows |= row === 'top' ? 2 : 1;
    const landedSlab = lastSlab;
    let escherWarped = false;
    readGallery(
      disc.face,
      disc,
      wake(
        !used.has('tradingPlaces') &&
          choice('tradingPlaces', 1) === 1 &&
          !negative(disc) && {
            relic: 'tradingPlaces',
            answer: () => {
              const other = discs.find((d) => d !== disc && d.alive && !negative(d));
              if (!other) return;
              used.add('tradingPlaces');
              const half = Math.floor(power('tradingPlaces') / 2);
              for (const [chip, partner] of [
                [disc, other],
                [other, disc],
              ] as const) {
                earn(chip, 'tradingPlaces', boost.tradingPlaces.miss);
                rewardCard('tradingPlaces', chip, half, 0, 0, {
                  partnerId: partner.id,
                  structural: true,
                  note: 'No bump',
                });
              }
            },
          },
        !used.has('carousel') && {
          relic: 'carousel',
          answer: () => {
            used.add('carousel');
            earn(disc, 'carousel', shift ? boost.carousel.shifted : boost.carousel.aligned);
            rewardCard('carousel', disc, shift ? power('carousel') : limits.alignedBase, 0, 0, {
              note: shift ? 'Shifted' : 'Aligned',
            });
          },
        },
        ((index === markedColumn && !used.has('calledShot')) ||
          (Math.abs(index - markedColumn) === 1 && !nearMissPaid)) && {
          relic: 'calledShot',
          answer: () => {
            if (index === markedColumn) {
              used.add('calledShot');
              earn(disc, 'calledShot', boost.calledShot.exact);
              rewardCard('calledShot', disc, power('calledShot'));
            } else {
              nearMissPaid = true;
              earn(disc, 'calledShot', boost.calledShot.adjacent);
              rewardCard(
                'calledShot',
                disc,
                mulMilli(power('calledShot'), limits.nearMissMilli),
                0,
                0,
                { note: 'Adjacent' },
              );
            }
          },
        },
        winding.has(disc.id) && {
          relic: 'windingNumber',
          answer: () => {
            const net = winding.get(disc.id)!;
            const wraps = Math.max(1, Math.min(limits.maxWraps, Math.abs(net)));
            earn(disc, 'windingNumber', wraps * boost.windingNumber.wrap);
            rewardCard('windingNumber', disc, 0, wraps * power('windingNumber'), 0, {
              note: 'Net wraps ' + net,
            });
          },
        },
        holder === disc.id && {
          relic: 'hotPotato',
          answer: () => {
            holder = undefined;
            used.add('hotPotato');
            rewardCard('hotPotato', disc, 0, 0, power('hotPotato'));
          },
        },
        bonusCall('steadyHand'),
        bonusCall('heavyCoin'),
        bonusCall('lodestone'),
        input.crit && bonusCall('gildedNotch'),
        {
          relic: 'tallyStick',
          answer: () => {
            if (tallyPaid) return;
            tallyPaid = true;
            if (tallyNotches === 0) return;
            const notch =
              input.relicRanks?.tallyStick === PLONK_RANK
                ? RELICS.tallyStick.params.plonkNotchMilli
                : RELICS.tallyStick.params.notchMilli;
            const pay = new Collector();
            pay.addMult(tallyNotches * notch);
            relicEvent('tallyStick', disc, pay);
            relicBonus('tallyStick', disc);
          },
        },
        {
          relic: 'returnTrip',
          answer: () => {
            const n = disc.ownCrossings;
            const home =
              disc.face === disc.launchFace &&
              (input.relicRanks?.returnTrip === PLONK_RANK
                ? n > 0 && n % 2 === 0
                : n === RELICS.returnTrip.params.crossings);
            if (!home) return;
            const pay = new Collector();
            landingFactor(pay, disc, RELICS.returnTrip.params.factorMilli);
            relicEvent('returnTrip', disc, pay);
            relicBonus('returnTrip', disc);
          },
        },
        input.lastDrop && bonusCall('twinHopper'),
        input.lastDrop && bonusCall('extraToken'),
        primaryFace === 1 && disc.id === 0 && bonusCall('antipodeLauncher'),
        firstLanding &&
          memory.lastSlab !== null &&
          memory.lastSlab >= cab.bins.length !== (row === 'top') && {
            relic: 'pendulumDrop',
            answer: () => {
              const reward = new Collector();
              reward.addChips(RELICS.pendulumDrop.params.chips);
              reward.addMult(RELICS.pendulumDrop.params.multMilli);
              relicEvent('pendulumDrop', disc, reward);
            },
          },
        flippedByPendulum && disc.id === 0 && bonusCall('pendulumDrop'),
        {
          relic: 'sympatheticBins',
          answer: () => {
            if (!negative(disc)) {
              const { maxLandings, stepMilli } = RELICS.sympatheticBins.params;
              const hits = Math.min(maxLandings, (columnLandings[index] ?? 0) + 1);
              columnLandings[index] = hits;
              earn(disc, 'sympatheticBins', hits * stepMilli);
            }
            if ((seenInBin < 2 && !binLandCounts.has(across)) || !house.extra(landedSlab, disc.id))
              return;
            const symp = new Collector();
            if (seenInBin === 1) symp.addChips(RELICS.sympatheticBins.params.sharedChips);
            else if (bin.effect.kind === 'mult') symp.addMult(REPEAT_BIN_MULT_MILLI);
            else if (bin.effect.kind === 'chips') symp.addChips(bin.effect.chips);
            else symp.addCash(bin.effect.cash);
            if (input.relicRanks?.sympatheticBins === PLONK_RANK) {
              symp.addMult(RELICS.sympatheticBins.params.plonkMultMilli);
            }
            relicEvent('sympatheticBins', disc, symp);
            relicBonus('sympatheticBins', disc);
          },
        },
        {
          relic: 'lookingGlass',
          answer: () => {
            if (target !== landedSlab || mirrored) return;
            mirrored = true;
            const reward = new Collector();
            reward.payoutFactor =
              input.relicRanks?.lookingGlass === PLONK_RANK
                ? 2000
                : RELICS.lookingGlass.params.factor;
            relicEvent('lookingGlass', disc, reward);
            relicBonus('lookingGlass', disc);
          },
        },
        {
          relic: 'fullHouse',
          answer: () => {
            if (lit.has(landedSlab)) return;
            lit.add(landedSlab);
            const plonked = input.relicRanks?.fullHouse === PLONK_RANK;
            if (lit.size !== RELICS.fullHouse.params.count - (plonked ? 1 : 0)) return;
            const reward = new Collector();
            reward.addChips(RELICS.fullHouse.params.chips);
            reward.addCash(RELICS.fullHouse.params.cash);
            relicEvent('fullHouse', disc, reward, true);
            relicBonus('fullHouse', disc);
          },
        },
        {
          relic: 'bookends',
          answer: () => {
            if (oldRows === 3 || ordinaryRows !== 3) return;
            const reward = new Collector();
            reward.addMult(RELICS.bookends.params.mult);
            landingFactor(reward, disc, RELICS.bookends.params.factor);
            relicEvent('bookends', disc, reward);
            relicBonus('bookends', disc);
          },
        },
        ...mods.onLand.map(hookCall),
        {
          relic: 'frontispiece',
          answer: (turn) => {
            if (!readFirst(turn)) return;
            const reward = new Collector();
            reward.addMult(RELICS.frontispiece.params.multMilli);
            relicEvent('frontispiece', disc, reward);
            relicBonus('frontispiece', disc);
          },
        },
        {
          relic: 'colophon',
          answer: (turn) => {
            if (!readLast(turn)) return;
            const reward = new Collector();
            landingFactor(reward, disc, RELICS.colophon.params.factorMilli);
            relicEvent('colophon', disc, reward);
            relicBonus('colophon', disc);
          },
        },
        {
          relic: 'savantDali',
          answer: () => {
            const splash = new Collector();
            const splashes: number[] = [];
            const left = (index + bins.length - 1) % bins.length;
            const right = (index + 1) % bins.length;
            for (const adj of left === right ? [left] : [left, right]) {
              if (adj === index) continue;
              const neighbor = bins[adj];
              if (!neighbor || !house.extra(slabOffset + adj, disc.id)) continue;
              splashes.push(slabOffset + adj);
              if (neighbor.effect.kind === 'mult') {
                const slab = slabOffset + adj;
                if (spawnedInFlight || splashedMultipliers.has(slab)) {
                  splash.addMult(neighbor.effect.factorMilli - MILLI);
                } else {
                  splash.mulMult(neighbor.effect.factorMilli);
                  splashedMultipliers.add(slab);
                }
              } else if (neighbor.effect.kind === 'chips') splash.addChips(neighbor.effect.chips);
              else splash.addCash(neighbor.effect.cash);
            }
            if (!splash.empty) relicEvent('savantDali', disc, splash, false, undefined, splashes);
          },
        },
        {
          relic: 'savantEscher',
          answer: () => {
            if (escherUsed || liveCount() >= RESOLUTION.maxLiveDiscs) return;
            escherUsed = true;
            escherWarped = true;
            const warpX = Math.max(
              cab.railLeft + cab.discRadius * 2,
              Math.min(cab.railRight - cab.discRadius * 2, disc.x),
            );
            const warped = spawn(
              warpX,
              cab.launchY,
              (rng.next() - 0.5) * 40,
              motion.launchSpeed,
              0,
            );
            if (magritteSplitDiscs.has(disc.id)) magritteSplitDiscs.add(warped.id);
            ledger.push({
              kind: 'split',
              dropAfter: liveTotal(),
              sourceRelic: 'savantEscher',
              tick,
              discId: disc.id,
              twinId: warped.id,
              pegId: 0,
              twinFace: 0,
            });
            // Only the multiplier travels. The first catch remains banked on the parent.
            const carried = Math.min(
              scores.get(disc.id).multMilli,
              RELICS.savantEscher.params.maxMultMilli,
            );
            startCopy(
              'savantEscher',
              disc,
              warped,
              scores.get(warped.id).chips,
              Math.max(MILLI, carried),
            );
            inherit(disc, warped);
          },
        },
        {
          relic: 'binEcho',
          answer: () => {
            const most =
              input.relicRanks?.binEcho === PLONK_RANK
                ? RELICS.binEcho.params.plonkMaxSpawns
                : RELICS.binEcho.params.maxSpawns;
            if (!canLaunchRed || binEchoSpawns >= most || liveCount() >= RESOLUTION.maxLiveDiscs)
              return;
            binEchoSpawns++;
            const echoFace: Face = disc.face === 0 ? 1 : 0;
            const echoX = Math.max(
              cab.railLeft + cab.discRadius * 2,
              Math.min(cab.railRight - cab.discRadius * 2, disc.x),
            );
            const echo = spawn(
              echoX,
              launchYFor(echoFace),
              (rng.next() - 0.5) * 40,
              launchVyFor(echoFace),
              echoFace,
            );
            ledger.push({
              kind: 'split',
              dropAfter: liveTotal(),
              sourceRelic: 'binEcho',
              tick,
              discId: disc.id,
              twinId: echo.id,
              pegId: 0,
              twinFace: echoFace,
            });
            inherit(disc, echo);
            relicEvent('binEcho', disc, new Collector());
            relicBonus('binEcho', disc);
          },
        },
        disc.purpleAt !== undefined && {
          relic: 'violetFusion',
          answer: () => {
            const reward = new Collector();
            // A phantom catch contributes to coverage, but never recursively spawns chips.
            const otherIndex = cab.bins.length - 1 - index;
            const other = rowsFor(row === 'bottom' ? 'top' : 'bottom')[otherIndex];
            const otherSlab = across - index + otherIndex;
            const credited = other && house.extra(otherSlab, disc.id);
            if (credited && other) {
              if (closingColumns) closingColumns = lightColumn(closingColumns, otherIndex);
              if (other.effect.kind === 'mult') reward.addMult(other.effect.factorMilli - MILLI);
              else if (other.effect.kind === 'chips') reward.addChips(other.effect.chips);
              else reward.addCash(other.effect.cash);
            }
            if (input.relicRanks?.violetFusion === PLONK_RANK)
              landingFactor(reward, disc, RELICS.violetFusion.params.plonkLandingFactorMilli);
            relicEvent(
              'violetFusion',
              disc,
              reward,
              false,
              undefined,
              credited ? [otherSlab] : undefined,
            );
          },
        },
      ),
    );
    // Galton counts a chip that stays in a centre catcher; one Escher warps away does not stay.
    if (slotOf.has('savantGalton') && !escherWarped) {
      const { firstSlot, lastSlot } = RELICS.savantGalton.params;
      if (index + 1 >= firstSlot && index + 1 <= lastSlot) {
        galtonCenterChips++;
        earn(disc, 'savantGalton', RELICS.savantGalton.params.centerBonusMilli);
      }
    }
    specialLanding(disc, index);
    payLanding(disc);
    landing = false;
    disc.alive = false;
    if (row === 'top') landedTop++;
    else landedBottom++;
  };

  const canLaunchRed = cab.gravityFollowsFace && !!cab.topBins;
  const dropParity: 0 | 1 = memory.dropParity ?? 0;
  const nextDropParity: 0 | 1 = dropParity === 0 ? 1 : 0;
  const redFromAntipode = canLaunchRed && slotOf.has('antipodeLauncher') && !input.launchTop;
  const flippedByPendulum = canLaunchRed && slotOf.has('pendulumDrop') && dropParity === 1;
  const selected =
    slotOf.has('bookmark') && !input.dive && !config?.used?.bookmark
      ? trace?.stops.find((h) => h.event === choice('bookmark'))
      : undefined;
  const mark = selected && pegs[selected.peg];
  const reversed: Face = selected?.face === 0 ? 1 : 0;
  const markY = mark ? mark.y + (reversed === 1 ? -1 : 1) * (minDist + PHYSICS.separationSlop) : 0;
  const bookmark =
    mark &&
    canLaunchRed &&
    markY > cab.topBins!.bottom + cab.discRadius &&
    markY < cab.binTop - cab.discRadius &&
    pegs.every((p) => {
      const dx = p.x - mark.x,
        dy = p.y - markY;
      return dx * dx + dy * dy >= minDist2;
    })
      ? mark
      : undefined;
  const primaryFace: Face = redFromAntipode !== flippedByPendulum ? 1 : 0;
  const launchYFor = (face: Face): number => launchHeight(cab, face);
  const launchVyFor = (face: Face): number =>
    face === 1 && canLaunchRed ? -motion.launchSpeed : motion.launchSpeed;

  const chordPair = slotOf.has('euclidsChord') ? chordEndpoints(cab, pegs, input.chord) : null;
  const chordWarpsByDisc = new Map<number, number>();
  const kleinPegs: Peg[] = [];
  const kleinSeen = new Set<number>();
  const kleinWarpsByDisc = new Map<number, number>();
  let galtonCenterChips = input.galtonRound?.centerChips ?? 0;
  const binLandCounts = new Map<number, number>();
  const billiardCooldown = new Map<string, number>();
  let prismCascadeCount = 0;
  const middleRow = Math.floor(cab.rows.length / 2);
  let wishbones =
    input.relicRanks?.wishbone === PLONK_RANK
      ? RELICS.wishbone.params.plonkSplits
      : RELICS.wishbone.params.splits;
  let launchContacts = 0;
  let binEchoSpawns = 0;

  const portalWarp = (
    disc: Disc,
    fromPeg: Peg,
    toPeg: Peg,
    preVx: number,
    preVy: number,
    relic: 'euclidsChord' | 'kleinLoop',
    reward: Collector,
  ): void => {
    const speed = Math.sqrt(preVx * preVx + preVy * preVy);
    const ux = speed > 1e-3 ? preVx / speed : 0;
    const uy = speed > 1e-3 ? preVy / speed : gravityDir(disc);
    const exitR = minDist + PHYSICS.separationSlop * 2;
    const minY = (cab.topBins ? cab.topBins.bottom : cab.launchY) + cab.discRadius;
    const maxY = cab.binTop - cab.discRadius;
    disc.x = Math.max(
      cab.railLeft + PHYSICS.seamInset,
      Math.min(cab.railRight - PHYSICS.seamInset, toPeg.x + ux * exitR),
    );
    disc.y = Math.max(minY, Math.min(maxY, toPeg.y + uy * exitR));
    disc.vx = preVx;
    disc.vy = preVy;
    disc.cooldownUntil[fromPeg.id] = tick + PHYSICS.rehitCooldownTicks;
    disc.cooldownUntil[toPeg.id] = tick + PHYSICS.rehitCooldownTicks;
    disc.warpedAt = tick;
    scaleHit(reward, disc, relic);
    ledger.push({ kind: 'warp', tick, discId: disc.id, pegId: fromPeg.id, toPegId: toPeg.id });
    ledger.push({
      kind: 'relic',
      relic,
      tick,
      discId: disc.id,
      ...commit(reward, disc),
    });
    relicBonus(relic, disc);
  };

  const flipCooldownTicks = FLIP_SAVANT_COOLDOWN_SECONDS * PHYSICS.tickHz;
  const readyAt = { savantMobius: 0, savantEuclid: 0 };
  let magritteTwins = 0;
  const magritteSplitDiscs = new Set<number>();
  let escherUsed = false;
  const mirrorHits = new Set<number>();
  const miroWeb = new Set<number>();
  const miroRevisits = new Set<number>();
  let splits = 0;
  // Count this chip's actual flips. A newborn twin can inherit crossing credit for rules
  // like Switchback, but that credit did not send the twin through the band.
  const flipDisc = (disc: Disc): void => {
    disc.face = disc.face === 0 ? 1 : 0;
    spendFlip(disc);
  };
  // A straight crossing spends the same allowance: Aperture Shift could otherwise lift one
  // PLONK round the rails for the whole drop.
  const spendFlip = (disc: Disc): void => {
    disc.flipTicks.push(tick);
    const firstInBurst = disc.flipTicks.at(-RESOLUTION.rapidFlipCount);
    disc.flipsLocked =
      disc.flipTicks.length >= RESOLUTION.maxFlipsPerDisc ||
      (firstInBurst !== undefined &&
        tick - firstInBurst <= RESOLUTION.rapidFlipSeconds * PHYSICS.tickHz);
  };

  // Apply the copy to the new account as replayable deltas, before any inheritance gifts.
  // A copy is structural: neither Ditto Mark nor Fractal may paste it onto another score.
  function startCopy(
    relic: 'savantMagritte' | 'savantEscher',
    parent: Disc,
    child: Disc,
    chips: number,
    multMilli: number,
  ) {
    const start = scores.get(child.id);
    const copy = new Collector();
    copy.addChips(chips - start.chips);
    copy.addMult(multMilli - start.multMilli);
    ledger.push({
      kind: 'relic',
      relic,
      tick,
      discId: child.id,
      partnerId: parent.id,
      structural: true,
      ...commit(copy, child, true),
    });
  }

  function magritteTwin(disc: Disc, inward: number, pegId: number, crossed: boolean): void {
    const { maxTwins, pairBonusMilli } = RELICS.savantMagritte.params;
    if (
      negative(disc) ||
      magritteTwins >= maxTwins ||
      magritteSplitDiscs.has(disc.id) ||
      liveCount() >= RESOLUTION.maxLiveDiscs
    )
      return;
    magritteTwins++;
    magritteSplitDiscs.add(disc.id);
    const twinFace: Face = disc.face === 0 ? 1 : 0;
    const twin = spawn(
      disc.x + inward * (2 * cab.discRadius + PHYSICS.separationSlop),
      disc.y,
      inward * Math.max(60, Math.abs(disc.vx) * 0.85),
      twinFace === 1 ? -Math.max(80, Math.abs(disc.vy)) : Math.max(80, Math.abs(disc.vy)),
      twinFace,
    );
    magritteSplitDiscs.add(twin.id);
    twin.physicalCrossings = crossed ? 1 : 0;
    if (!crossed) twin.cooldownUntil[pegId] = tick + PHYSICS.rehitCooldownTicks;
    ledger.push({
      kind: 'split',
      dropAfter: liveTotal(),
      sourceRelic: 'savantMagritte',
      tick,
      discId: disc.id,
      twinId: twin.id,
      pegId,
      twinFace,
    });
    const parent = scores.get(disc.id);
    startCopy('savantMagritte', disc, twin, parent.chips, parent.multMilli);
    earn(disc, 'savantMagritte', pairBonusMilli);
    earn(twin, 'savantMagritte', pairBonusMilli);
    inherit(disc, twin);
  }

  // Read the chip's current mult in gallery order, including earlier card payments.
  const mobiusFlip = (disc: Disc): Call => ({
    relic: 'savantMobius',
    answer: () => {
      if (tick < readyAt.savantMobius) return;
      const { growthMilli, minimum, maxMultAddMilli } = RELICS.savantMobius.params;
      const gain = Math.min(
        maxMultAddMilli,
        Math.max(minimum, mulMilli(scores.get(disc.id).multMilli, growthMilli)),
      );
      readyAt.savantMobius = tick + flipCooldownTicks;
      const flip = new Collector();
      flip.addMult(gain);
      relicEvent('savantMobius', disc, flip);
    },
  });

  const cross = (disc: Disc, from: Side): void => {
    if (disc.flipsLocked) {
      const left = from === 'left';
      disc.x = left ? cab.railLeft + PHYSICS.seamInset : cab.railRight - PHYSICS.seamInset;
      disc.vx =
        (left ? 1 : -1) * Math.max(PHYSICS.reboundSpeed, Math.abs(disc.vx) * PHYSICS.restitution);
      // Modified gravity can strand a chip in the pocket between two edge pegs
      // and a locked rail. Kick diagonally back into play, on its current face.
      if (
        (motion.modifiedBounce || (motion.redGravity && disc.face === 1)) &&
        Math.abs(disc.vy) < PHYSICS.reboundSpeed
      )
        disc.vy = -gravityDir(disc) * PHYSICS.reboundSpeed;
      return;
    }
    if (orbitPair?.includes(disc)) orbitPair = undefined;
    const exit = seamExit(cab, from, disc.y);
    disc.x =
      exit.side === 'right' ? cab.railRight - PHYSICS.seamInset : cab.railLeft + PHYSICS.seamInset;
    disc.y = exit.y;
    if (twisted) flipDisc(disc);
    else spendFlip(disc);
    const straight = twisted ? {} : { straight: true as const };
    if (house.cross(from, disc.id)) {
      disc.physicalCrossings++;
      disc.ownCrossings++;
      physicalCrossings++;
      disc.routePegs.length = 0;
      if (disc.bankContacts) {
        disc.bankContacts = 0;
        disc.bankChanges.push({ tick, active: false });
      }
      if (groundDisc === disc.id) groundDisc = null;
      const fee = new Collector();
      fee.addMult(
        -mulMilli(Math.max(0, scores.get(disc.id).multMilli), HAZARDS.toll.params.drainMilli),
      );
      ledger.push({
        kind: 'cross',
        tolled: true,
        ...straight,
        tick,
        discId: disc.id,
        from,
        y: disc.y,
        face: disc.face,
        ...commit(fee, disc),
      });
      return;
    }
    const reflect =
      choice('kleinBottle', 0) === (from === 'left' ? 0 : 1) &&
      !reflected.has(disc.id) &&
      !!cab.topBins;
    if (reflect) {
      reflected.add(disc.id);
      const top = cab.topBins!.bottom + cab.discRadius,
        bottom = cab.binTop - cab.discRadius;
      disc.y = Math.max(top, Math.min(bottom, top + bottom - disc.y));
    }
    if (slotOf.has('windingNumber') && input.boss !== 'seamstress')
      winding.set(disc.id, (winding.get(disc.id) ?? 0) + (from === 'left' ? -1 : 1));
    if (slotOf.has('apertureShift')) {
      const shiftRows =
        input.relicRanks?.apertureShift === PLONK_RANK ? 3 : RELICS.apertureShift.params.rows;
      const minY = (cab.topBins ? cab.topBins.bottom : cab.launchY) + cab.discRadius;
      const maxY = cab.binTop - cab.discRadius;
      disc.y = Math.max(minY, Math.min(maxY, disc.y - gravityDir(disc) * shiftRows * rowPitch));
    }
    disc.physicalCrossings++;
    disc.ownCrossings++;
    physicalCrossings++;
    if (slotOf.has('tallyStick'))
      tallyNotches = Math.min(tallyNotches + 1, RELICS.tallyStick.params.limit);
    const collector = new Collector();
    const cleanse = groundDisc === disc.id;
    if (cleanse) {
      disc.groundedAt = tick;
      darkenUntil(disc, tick);
      groundDisc = null;
    }
    const banked = disc.bankContacts > 0;
    if (banked) {
      collector.addChips(disc.bankChips);
      disc.bankContacts = 0;
      disc.bankChanges.push({ tick, active: false });
    }
    collector.addChips(mods.base.seamChips);
    collector.addMult(mods.base.seamMultMilli);
    collector.credit('twistedRibbon', mods.base.seamMultMilli - unmodified.seamMultMilli);
    let twinId: number | undefined;
    if (
      design(disc) === 'seamTwin' &&
      twisted &&
      disc.face === 1 &&
      splits < (discPlonked ? 2 : 1) &&
      liveCount() < RESOLUTION.maxLiveDiscs
    ) {
      splits++;
      const inward = exit.side === 'right' ? -1 : 1;
      const split = DISCS.seamTwin;
      disc.vy = -split.riseSpeed;
      disc.vx = inward * split.leadSpeed;
      const twin = spawn(
        disc.x + inward * (2 * cab.discRadius + PHYSICS.separationSlop),
        disc.y,
        inward * split.twinSpeed,
        disc.vy,
        disc.face,
      );
      if (tick < disc.darkUntil) darkenUntil(twin, disc.darkUntil);
      twin.physicalCrossings = 1;
      seamTwins.add(twin.id);
      twinId = twin.id;
    }
    const scoredCross = commit(collector, disc);
    ledger.push({
      kind: 'cross',
      ...straight,
      ...(twinId !== undefined ? { twinId } : {}),
      ...(design(disc)
        ? {
            special: design(disc)!,
            mark:
              disc.marks.at(-1)?.value ??
              (design(disc) === 'flywheel' ? flyCharges : design(disc) === 'loadedDie' ? 1 : 0),
          }
        : {}),
      ...(banked ? { bankShot: true as const } : {}),
      ...(cleanse || negative(disc) ? { negadisc: true as const } : {}),
      tick,
      discId: disc.id,
      from,
      y: disc.y,
      face: disc.face,
      ...scoredCross,
    });
    if (twinId !== undefined) inherit(disc, discs[twinId]!);
    const crossingDesign = design(disc);
    if (crossingDesign === 'seamTwin' || crossingDesign === 'switchback')
      bonus(crossingDesign, input.discRank, disc);
    // The gallery reads the crossing on the chip's new face.
    const proof = disc.routePegs.splice(0).reverse();
    readGallery(
      disc.face,
      disc,
      wake(
        reflect && {
          relic: 'kleinBottle',
          answer: () => {
            earn(disc, 'kleinBottle', boost.kleinBottle.exit);
            rewardCard('kleinBottle', disc, power('kleinBottle'), 0, limits.reflectionFactor, {
              note: 'Reflected exit',
            });
          },
        },

        bonusCall('twistedRibbon'),
        disc.jetCharges > 0 &&
          Math.abs(disc.vx) < RELICS.railJet.params.speed && {
            relic: 'railJet',
            answer: () => {
              disc.jetCharges--;
              disc.vx = (exit.side === 'right' ? -1 : 1) * RELICS.railJet.params.speed;
              const jet = new Collector();
              const { chipsPerBoost, cap } = RELICS.railJet.params;
              jet.addChips(Math.min(cap, (motion.jetCharges - disc.jetCharges) * chipsPerBoost));
              relicEvent('railJet', disc, jet);
            },
          },
        disc.ownCrossings === RELICS.returnTrip.params.crossings && {
          relic: 'returnTrip',
          answer: () => {
            const reward = new Collector();
            reward.addChips(RELICS.returnTrip.params.crossingChips);
            relicEvent('returnTrip', disc, reward);
          },
        },
        cleanse && {
          relic: 'groundingStrap',
          answer: () => {
            relicBonus('groundingStrap', disc);
            relicEvent('groundingStrap', disc, new Collector());
          },
        },
        {
          relic: 'apertureShift',
          answer: () => {
            const ap = new Collector();
            ap.addChips(RELICS.apertureShift.params.chips);
            if (input.relicRanks?.apertureShift === PLONK_RANK) {
              ap.addMult(RELICS.apertureShift.params.plonkMultMilli);
            }
            relicEvent('apertureShift', disc, ap);
            relicBonus('apertureShift', disc);
          },
        },
        twisted && {
          relic: 'savantMagritte',
          answer: () => magritteTwin(disc, exit.side === 'right' ? -1 : 1, 0, true),
        },
        twisted && mobiusFlip(disc),
        twisted &&
          proof.length > 0 && {
            relic: 'savantEuclid',
            answer: () => {
              if (tick < readyAt.savantEuclid) return;
              const proofCollector = new Collector();
              const discFacts = facts(disc);
              const scoredProof: number[] = [];
              const quotientLinks: QuotientLink[] = [];
              const proofPayments: { pegId: number; ops: number; cash: number }[] = [];
              for (const p of proof) {
                if (house.wet(p.id, disc.id)) continue;
                scoredProof.push(p.id);
                const stepCol = new Collector();
                const part = partAt(p.id);
                const hazard = hazardAt[p.id] ?? null;
                if (part || hazard) {
                  const noop = () => {};
                  const proofCtx: ContactContext = {
                    cabinet: cab,
                    disc: discFacts,
                    peg: p,
                    captured: false,
                    pegMemory: pegMemory[p.id] ?? 0,
                    setPegMemory: noop,
                    chargeJackpot: noop,
                    chargeBankShot: noop,
                    holdSpring: () => false,
                    facing: facingAt[p.id]!,
                    wallet: startWallet + cashEarned,
                    roundsCleared,
                    contacts,
                    neighbourParts: neighbourParts(p),
                    lastDrop: !!input.lastDrop,
                    weigh: noop,
                    echoNext: noop,
                    relay: noop,
                    warp: noop,
                    shatter: noop,
                    random: () => rng.next(),
                    addChips: (n) => stepCol.addChips(n),
                    addMult: (n) => stepCol.addMult(n),
                    mulMult: (n) => stepCol.mulMult(n),
                    addCash: (n) => stepCol.addCash(n),
                    setVelocity: noop,
                    flipFace: () => false,
                    spawnTwin: noop,
                    pulseNeighbours: noop,
                    stitchCharge: () => false,
                    plainHit: (face) => plainReward(stepCol, face),
                    stitchRelease: () => false,
                  };
                  if (part) {
                    behaviourAt(p.id, part).onContact(proofCtx);
                  } else if (hazard) {
                    HAZARD_BEHAVIOURS[hazard].onContact(proofCtx, scores.get(disc.id));
                    if (hazard === 'rustPeg' || hazard === 'leechPeg') {
                      const link = quotientLink(p, hazard);
                      // A proof can't drain a second time. Keep genuine counter rewards and their links.
                      if (link || turnabout) resolveDrain(stepCol, !!link);
                      else stepCol.ops.length = 0;
                      if (link) quotientLinks.push(link);
                    }
                  }
                } else if (disc.face === 0) {
                  stepCol.addChips(mods.base.plainCobaltChips);
                } else {
                  stepCol.addMult(mods.base.plainVermilionMultMilli);
                }
                const stamp = hazard ? undefined : input.stamps?.get(p.id);
                scorePegMotif(stamp, stepCol, p.id);
                proofPayments.push({ pegId: p.id, ops: stepCol.ops.length, cash: stepCol.cash });
                proofCollector.ops.push(...stepCol.ops);
                proofCollector.cash += stepCol.cash;
              }
              if (scoredProof.length === 0) return;
              // Append the route bonus after the per-peg audit ranges. Motifs only repeat the peg.
              const { maxSteps, chipsPerStep, multPerStepMilli } = RELICS.savantEuclid.params;
              const steps = Math.min(maxSteps, scoredProof.length);
              proofCollector.addChips(steps * chipsPerStep);
              proofCollector.addMult(steps * multPerStepMilli);
              readyAt.savantEuclid = tick + flipCooldownTicks;
              ledger.push({
                kind: 'relic',
                relic: 'savantEuclid',
                tick,
                discId: disc.id,
                proofPegs: scoredProof,
                ...(quotientLinks.length && { quotientLinks }),
                audit: { proof: proofPayments },
                proofFace: disc.face,
                ...commit(proofCollector, disc),
              });
            },
          },
      ),
      scoredCross,
    );
  };

  const pulse = (
    disc: Disc,
    source: Peg,
    strengthMilli: number,
    targets: readonly Peg[] = neighbours[source.id]!,
    pulseRelic?: 'antipodalTwins' | 'supernova' | 'vanishingPoint',
  ): void => {
    for (const peg of targets) {
      // A hazard has no points to give.
      if (hidden.has(peg.id) || hazardAt[peg.id] || house.wet(peg.id, disc.id)) continue;
      const part = partAt(peg.id);
      const collector = new Collector();
      const ctx: PulseContext = {
        disc: facts(disc),
        peg,
        strengthMilli,
        pegMemory: pegMemory[peg.id] ?? 0,
        wallet: startWallet + cashEarned,
        roundsCleared,
        contacts,
        neighbourParts: neighbourParts(peg),
        lastDrop: !!input.lastDrop,
        addChips: (n) => collector.addChips(n),
        addMult: (n) => collector.addMult(n),
        mulMult: (n) => collector.mulMult(n),
      };
      if (part) {
        behaviourAt(peg.id, part).onPulse(ctx);
      } else plainReward(collector, disc.face, strengthMilli);
      // An effect-only special still carries the chip's face reward on an exhibit pulse.
      if (pulseRelic && collector.empty) plainReward(collector, disc.face, strengthMilli);
      ledger.push({
        kind: 'pulse',
        ...(pulseRelic && { pulseRelic }),
        tick,
        discId: disc.id,
        sourcePegId: source.id,
        pegId: peg.id,
        part,
        strengthMilli,
        ...(!part && slotOf.has('polarityPolish') && { polished: true as const }),
        ...commit(collector, disc),
      });
    }
  };

  const scoreContact = (
    disc: Disc,
    peg: Peg,
    passed = false,
    captured = false,
    preVx = disc.vx,
    preVy = disc.vy,
    softened = false,
    skipped = false,
  ): QuotientLink | undefined => {
    contacts++;
    if (discs.length > 1 && liveCount() > 1) sharedContacts++;
    if (disc.id < launchGroupSize && !passed) launchContacts++;
    const canGainWeight = disc.ironHits < RELICS.ironHeart.params.maxHits;
    const weighted = !passed && motion.ironStep > 0 && canGainWeight;
    if (weighted) disc.ironHits++;
    const part = partAt(peg.id);
    const hazard = hazardAt[peg.id] ?? null;
    const dry = house.wet(peg.id, disc.id);
    const faceAtContact = disc.face;
    const beforeHit = scores.get(disc.id);
    const real = !passed && !dry && !negative(disc);
    const pair = partnerAt.get(peg.id);
    let synergy: Synergy | undefined;
    let screen: { id: number; ops: ScoreOp[] } | undefined;
    let bursts: PegPair[] | undefined;
    // An empty peg can fire and reset on one hit. Memory alone can't show that transition.
    let novaBursts: NovaBurst[] | undefined;
    function fireNova(pegId: number, bonusMilli: number) {
      fired.add(pegId);
      pegMemory[pegId] = 0;
      const burst = { pegId, bonusMilli };
      (novaBursts ??= []).push(burst);
      (disc.novaBursts ??= []).push(burst);
      earnPeg(disc, 'supernovaPeg', pegId, bonusMilli);
    }
    let quasarCharges: { pegId: number; amount: number }[] | undefined;
    let pinHit = false;
    let guarded = false;
    let fruitGain = 0,
      fruitMult = 0;
    const collector = new Collector();
    const markers: LedgerEvent[] = [];
    const pulses: number[] = [];
    let jackpot: { bin: number; total: number } | undefined;
    let twinRequested = false;
    let echoAfter = false;
    let echo: NonNullable<Scored['audit']>['echo'];
    let hazardOps: number | undefined;
    let protection: QuotientLink | undefined;
    let relayTo: Peg | null = null;
    const wasBanked = disc.bankContacts > 0;
    if (wasBanked) disc.bankContacts--;
    const oldMemory = pegMemory[peg.id];

    if (part || hazard) {
      if (part) partPegsHit.add(peg.id);
      const ctx: ContactContext = {
        chargeJackpot() {
          const bin = jackpotBin(cab, peg.x);
          if (dry || bin === null) return;
          const { charge } = paramsAt(peg.id).jackpotPeg.params;
          const total = Math.min(jackpotCap(bin), (jackpots[bin] ?? 0) + charge);
          jackpots[bin] = total;
          jackpot = { bin, total };
        },
        cabinet: cab,
        disc: facts(disc),
        peg,
        captured,
        pegMemory: oldMemory ?? 0,
        setPegMemory(value) {
          if (part === 'abacusPeg' && dry) return;
          pegMemory[peg.id] = value;
        },
        chargeBankShot() {
          if (dry) return;
          disc.bankContacts = paramsAt(peg.id).bankShot.params.contacts;
          disc.bankChips = paramsAt(peg.id).bankShot.params.chips;
        },
        holdSpring() {
          if (passed || disc.slungBy.has(peg.id)) return false;
          disc.slungBy.add(peg.id);
          if (pair?.effect === 'slingshot') synergy = 'slingshot';
          disc.spring = { peg, release: tick + paramsAt(peg.id).springCup.params.holdTicks };
          disc.x = peg.x;
          disc.y = peg.y;
          disc.vx = 0;
          disc.vy = 0;
          return true;
        },
        facing: facingAt[peg.id]!,
        wallet: startWallet + cashEarned,
        roundsCleared,
        contacts,
        neighbourParts: neighbourParts(peg),
        lastDrop: !!input.lastDrop,
        weigh(gravityMilli) {
          if (gravityMilli > disc.gravityMilli) disc.gravityMilli = gravityMilli;
        },
        echoNext() {
          if (dry) return;
          echoAfter = true;
        },
        relay() {
          if (dry) return;
          // The peg just past this one along the disc's gravity: the nearer of the two below (or
          // above), and on a tie the one the disc is heading for.
          const receivers = relayReceivers(cab, peg, gravityDir(disc));
          relayTo =
            receivers.find((next) => (next.x - peg.x) * disc.vx > 0) ?? receivers[0] ?? null;
        },
        warp() {
          const partner = mirrorOf(peg);
          if (partner.id === peg.id || partAt(partner.id) !== 'wormholePair') return;
          if (rankOf(peg.id) !== PLONK_RANK && disc.slungBy.has(peg.id)) return;
          disc.slungBy.add(peg.id);
          disc.slungBy.add(partner.id);
          disc.x = partner.x + (disc.x - peg.x);
          disc.y = partner.y + (disc.y - peg.y);
          disc.cooldownUntil[partner.id] = tick + PHYSICS.rehitCooldownTicks;
          disc.warpedAt = tick;
          markers.push({ kind: 'warp', tick, discId: disc.id, pegId: peg.id, toPegId: partner.id });
        },
        shatter() {
          if (shattered.has(peg.id)) return;
          shattered.add(peg.id);
          if (real && part === 'glassPeg' && pair?.effect === 'molten') {
            pulses.push(PAIR_EFFECT.moltenPulseMilli);
            synergy = 'molten';
          }
          markers.push({ kind: 'shatter', tick, discId: disc.id, pegId: peg.id });
        },
        random: () => rng.next(),
        addChips: (n) => collector.addChips(n),
        addMult: (n) => collector.addMult(n),
        mulMult: (n) => collector.mulMult(n),
        addCash: (n) => collector.addCash(n),
        setVelocity: (vx, vy) => {
          if (!passed && (part === 'seamMagnet' || part === 'vaneMagnet')) {
            if (disc.releasedByMagnets.has(peg.id)) return;
            disc.releasedByMagnets.add(peg.id);
          }
          disc.vx = vx;
          disc.vy = vy;
        },
        flipFace: () => {
          if (disc.flipsLocked) return false;
          flipDisc(disc);
          disc.gateFlips++;
          gateFlips++;
          markers.push({ kind: 'gateFlip', tick, discId: disc.id, pegId: peg.id, face: disc.face });
          return true;
        },
        spawnTwin: () => {
          twinRequested = true;
        },
        pulseNeighbours: (strength) => {
          if (!dry) pulses.push(strength);
        },
        plainHit: (face) => plainReward(collector, face),
        stitchCharge: () => {
          if (disc.stitchCharges.has(peg.row) || disc.stitchReleased.has(peg.row)) return false;
          disc.stitchCharges.set(peg.row, { pegId: peg.id, crossings: disc.physicalCrossings });
          markers.push({ kind: 'stitchCharge', tick, discId: disc.id, pegId: peg.id });
          return true;
        },
        stitchRelease: () => {
          const charge = disc.stitchCharges.get(peg.row);
          if (
            !charge ||
            charge.pegId === peg.id ||
            disc.stitchReleased.has(peg.row) ||
            disc.physicalCrossings <= charge.crossings ||
            disc.face !== 1
          ) {
            return false;
          }
          disc.stitchReleased.add(peg.row);
          disc.stitchCharges.delete(peg.row);
          markers.push({
            kind: 'stitchRelease',
            tick,
            discId: disc.id,
            pegId: peg.id,
            partnerPegId: charge.pegId,
          });
          return true;
        },
      };
      if (part) {
        const behaviour = behaviourAt(peg.id, part);
        // A copier runs the copied part's contact as its own, reading (not changing) that
        // part's memory; the Mirror Peg reads the disc as its other face.
        if (!behaviour.copies) behaviour.onContact(ctx);
        else {
          let origin = peg;
          if (real && pair?.effect === 'hall') {
            origin = pegs[nextCopy.get(pair.a) ?? peg.id]!;
            nextCopy.set(pair.a, origin.id === pair.a ? pair.b : pair.a);
            synergy = 'hall';
          }
          const max = rankOf(origin.id) === PLONK_RANK;
          const mirrored = partAt(origin.id) === 'mirrorPeg';
          const sources =
            max && !mirrored
              ? traceSources(cab, origin, partAt)
              : [(mirrored ? mirrorOf(origin) : rightOf(origin)).id];
          let played = false;
          for (const id of sources) {
            const copied = partAt(id);
            if (!copied || id === peg.id || behaviourAt(id, copied).uncopyable) continue;
            if (!played && rankOf(peg.id))
              collector.addChips(
                paramsAt(peg.id)[part as 'tracingPeg' | 'mirrorPeg'].params.chips -
                  PARTS.tracingPeg.params.chips,
              );
            played = true;
            const runCopy = (facts: DiscFacts) =>
              behaviourAt(id, copied).onContact({
                ...ctx,
                disc: facts,
                pegMemory: pegMemory[id] ?? 0,
                setPegMemory() {},
              });
            if (mirrored)
              runCopy({
                ...ctx.disc,
                face: ctx.disc.face === 0 ? 1 : 0,
                gravityDir: cab.gravityFollowsFace
                  ? ctx.disc.gravityDir === 1
                    ? -1
                    : 1
                  : ctx.disc.gravityDir,
              });
            if (!mirrored || max) runCopy(ctx.disc);
          }
          if (!played) behaviour.onContact(ctx);
        }
      } else if (hazard) {
        if (hazard === 'crowdGate' && !passed) {
          // The gate charges only a held visitor. Passing through and replaying cost nothing.
          collector.addMult(
            -mulMilli(
              Math.max(0, scores.get(disc.id).multMilli),
              HAZARDS.crowdGate.params.drainMilli,
            ),
          );
        } else if (hazard === 'rustPeg' || hazard === 'leechPeg') {
          protection = quotientLink(peg, hazard);
          const reverse =
            real &&
            !protection &&
            !turnabout &&
            slotOf.has('forbiddenFruit') &&
            (fruit === undefined || fruit === peg.id) &&
            !used.has('forbiddenFruit');
          // Auto saves the pin for the next drain if a conversion already covers this one.
          // A manually placed pin still pays its socket bonus beside a Quotient Peg.
          pinHit =
            real &&
            slotOf.has('safetyPin') &&
            !config?.used?.safetyPin &&
            !used.has('safetyPin') &&
            (pinned === undefined ? !protection && !reverse && !turnabout : pinned === peg.id);
          // Resolve before applying Rust's velocity change. An existing conversion or
          // Pin saves the portable shield for the next otherwise unprotected drain.
          const shielded = real && !protection && !reverse && !pinHit && disc.aegis !== undefined;
          if (shielded) {
            guarded = true;
            recordGuard(disc.id, peg.id, disc.aegis!);
            delete disc.aegis;
          }
          if (turnabout) {
            reverseHazard(disc, peg.id);
            HAZARD_BEHAVIOURS[hazard].onContact({ ...ctx, setVelocity() {} }, beforeHit);
          } else if (!shielded) HAZARD_BEHAVIOURS[hazard].onContact(ctx, beforeHit);
          if (reverse) {
            const loss = collector.ops.shift();
            const rank = input.relicRanks?.forbiddenFruit;
            if (loss?.kind === 'addChips')
              fruitGain = scaledCredit('forbiddenFruit', -loss.chips * hazardTimes, rank);
            if (loss?.kind === 'addMult')
              fruitMult = scaledCredit('forbiddenFruit', -loss.milli * hazardTimes, rank, 10);
            used.add('forbiddenFruit');
            if (fruit === undefined) sour.add(disc.id);
          } else if (pinHit && !protection && !turnabout) collector.ops.length = 0;
          else hazardOps = resolveDrain(collector, !!protection);
          if (!turnabout && !shielded && !protection && !pinHit && !fruitGain && !fruitMult) {
            for (const [id, p] of input.placements) {
              if (p === 'debtCollector') pegMemory[id] = (pegMemory[id] ?? 0) + 1;
            }
          }
        } else if (hazard === 'rift') {
          if (turnabout) reverseHazard(disc, peg.id);
          const source = guards.get(peg.id);
          if (source !== undefined) {
            guarded = true;
            recordGuard(disc.id, peg.id, source);
          } else protection = quotientLink(peg, hazard);
        } else HAZARD_BEHAVIOURS[hazard].onContact(ctx, beforeHit);
      }
      if (real && part) {
        scaleHit(collector, disc, peg.id);
        if (part === 'abacusPeg' && !disc.pegBonuses?.has(part)) {
          const abacus = paramsAt(peg.id).abacusPeg.params;
          if (pegMemory[peg.id] === abacus.bankCap)
            earnPeg(disc, part, peg.id, abacus.landingMilli);
        }
        if (part === 'keystone' && !disc.pegBonuses?.has(part)) {
          const stone = paramsAt(peg.id).keystone.params;
          if (ctx.neighbourParts >= stone.cluster) earnPeg(disc, part, peg.id, stone.landingMilli);
        }
      }
      // Screen Print repeats only direct score operations. Do not recurse through stamps, echo, cash or last drop's print.
      if (real && screens.length && memory.coats?.[peg.id] && part && part !== 'stencilPeg') {
        const press = screens.find((p) => !printed.has(p.b));
        if (press) {
          const ops = collector.ops.filter((op) =>
            op.kind === 'addChips'
              ? op.chips > 0
              : op.kind === 'addMult'
                ? op.milli > 0
                : op.factorMilli > MILLI,
          );
          if (ops.length) {
            printed.add(press.b);
            screen = { id: press.b, ops };
          }
        }
      }
      // A print is the best single direct scoring hit, measured on the
      // chip that earned it. Never print a print, cash, stamps or refunds.
      if (part && part !== 'stencilPeg' && !dry && !negative(disc) && collector.ops.length) {
        const direct = applyScore(beforeHit, collector.ops);
        const gain = settle(direct).raw - settle(beforeHit).raw;
        if (gain > bestGain) {
          // A ranked copier can add base and then pay a toll. Keep the
          // realized net base once, never a negative cost or extra cash.
          const ops: ScoreOp[] = [];
          if (direct.chips > beforeHit.chips)
            ops.push({ kind: 'addChips', chips: direct.chips - beforeHit.chips });
          for (const op of collector.ops) {
            if (op.kind === 'mulMult') ops.push(op);
            if (op.kind === 'addMult' && op.milli > 0)
              ops.push({ kind: 'addMult', milli: Math.min(op.milli, TALLY_CAP.multMilli) });
          }
          bestGain = gain;
          stencilPrint = { part, ops };
        }
      }
      if (!dry && !negative(disc) && part === 'vanishingPointPeg' && !disc.passages?.has(peg.id)) {
        (disc.passages ??= new Set()).add(peg.id);
        const params = paramsAt(peg.id).vanishingPointPeg.params;
        earnPeg(disc, part, peg.id, params.landingMilli);
        pulses.push(params.pulseMilli);
      }
      if (real && part === 'aegisPeg') disc.aegis = peg.id;
      if (real && part && !fired.has(peg.id)) {
        const table = paramsAt(peg.id);
        if (part === 'stencilPeg' && memory.stencilPrint) {
          fired.add(peg.id);
          collector.ops.push(...memory.stencilPrint.ops);
          earnPeg(disc, part, peg.id, table.stencilPeg.params.landingMilli);
        } else if (part === 'badPressPeg' && (bank.chips || bank.multMilli)) {
          const params = table.badPressPeg.params;
          collector.addChips(mulMilli(bank.chips, params.refundMilli));
          collector.addMult(mulMilli(bank.multMilli, params.refundMilli));
          bank.chips = bank.multMilli = 0;
          earnPeg(disc, part, peg.id, params.landingMilli);
        } else if (part === 'supernovaPeg' && pair?.effect !== 'quasar') {
          const params = table.supernovaPeg.params;
          const charge = (oldMemory ?? 0) + settle(beforeHit).raw;
          if (charge >= params.threshold) {
            fireNova(peg.id, params.landingMilli);
            pulses.push(params.pulseMilli);
          } else pegMemory[peg.id] = charge;
        } else if (part === 'wetPaintPeg') {
          fired.add(peg.id);
          coatNeighbors(peg.id);
        }
      }
      if (real && rankOf(peg.id) === PLONK_RANK) {
        if (part === 'brassBumper') pulses.push(MILLI);
        if (part === 'oddPeg' && contacts % 2 === 1) echoAfter = true;
        if (part === 'escrowPeg' && oldMemory && pegMemory[peg.id] === 0)
          earnPeg(disc, part, peg.id, EVOLUTION.escrowMilli);
        if (part === 'plumbBob' && !faceChanges(disc) && !disc.pegBonuses?.has(part))
          earnPeg(disc, part, peg.id, EVOLUTION.plumbMilli);
        if (part === 'tallyPeg' && faceAtContact === 1 && oldMemory && oldMemory > 0) {
          const stacks = Math.ceil(oldMemory / paramsAt(peg.id).tallyPeg.params.growth);
          earnPeg(
            disc,
            part,
            peg.id,
            Math.min(EVOLUTION.tallyMaxMilli, stacks * EVOLUTION.tallyStackMilli),
          );
        }
      }
      // The Echo Chamber's echo: the next part on another peg scores twice.
      if (!dry && part && part !== 'echoChamber' && disc.echo && collector.ops.length > 0) {
        const count = collector.ops.length;
        echo = { start: count, count, cash: collector.cash };
        collector.ops.push(...collector.ops);
        collector.cash *= 2;
        disc.echo = false;
      }
      if (echoAfter) disc.echo = true;
      // A Shadow Peg answers a dark disc with ×2, untouched by the dark (see commit).
      if (part === 'shadowPeg' && negative(disc) && !input.dive) {
        if (echo) echo = { ...echo, start: 1, count: 0 };
        collector.ops.splice(0, Infinity, {
          kind: 'mulMult',
          factorMilli: paramsAt(peg.id).shadowPeg.params.darkFactorMilli,
        });
      }
    } else {
      plainReward(collector, disc.face, real && sour.delete(disc.id) ? limits.sourMilli : MILLI);
      if (real) scaleHit(collector, disc, peg.id);
    }
    // Charge from actual contacts only. Never feed a pulse into another Quasar.
    if (real && !hazard)
      for (const q of quasars.get(peg.id) ?? []) {
        if (
          fired.has(q.a) ||
          (q.a !== peg.id && house.spentInk(q.a)) ||
          (q.b !== peg.id && house.spentInk(q.b))
        )
          continue;
        const nova = paramsAt(q.a).supernovaPeg.params;
        const charge = (pegMemory[q.a] ?? 0) + settle(beforeHit).raw;
        if (q.a !== peg.id)
          (quasarCharges ??= []).push({ pegId: q.a, amount: charge < nova.threshold ? charge : 0 });
        if (charge < nova.threshold) {
          pegMemory[q.a] = charge;
          continue;
        }
        fireNova(q.a, nova.landingMilli);
        (bursts ??= []).push(q);
        synergy = 'quasar';
      }
    // Only paint that dried before this drop qualifies.
    const coat = memory.coats?.[peg.id];
    if (coat && !hazard && !dry && !negative(disc) && !disc.paintedHits?.has(peg.id)) {
      (disc.paintedHits ??= new Set()).add(peg.id);
      earnPeg(disc, 'wetPaintPeg', peg.id, coat);
      if (spreadPaint && !spreadFrom.has(peg.id)) {
        spreadFrom.add(peg.id);
        coatNeighbors(peg.id);
      }
    }
    // Only direct base, before gallery, stamps, painted bonuses or echo repeats.
    const needBase = real && !hazard && (part || slotOf.has('quantumEntanglement'));
    const directBase = needBase
      ? Math.max(
          0,
          applyScore(beforeHit, echo ? collector.ops.slice(0, echo.start) : collector.ops).chips -
            beforeHit.chips,
        )
      : 0;

    const extraStart = collector.ops.length;
    if (!passed && !dry && !hazard) {
      if (rowLedger) scoreLedgerHit(collector, disc, 'rowLedger', rowLedgerHits, peg.row);
      if (columnLedger)
        scoreLedgerHit(collector, disc, 'columnLedger', columnLedgerHits, Math.round(peg.x));
    }

    // Pendulum Weight paints permanent bonus chips onto every subsequent peg struck by this disc.
    if (disc.pendulumPaint > 0 && part !== 'pendulumWeight' && !hazard) {
      painted[peg.id] = Math.max(
        painted[peg.id] ?? 0,
        Math.min(PARTS.pendulumWeight.params.paintCap, (painted[peg.id] ?? 0) + disc.pendulumPaint),
      );
    }
    if (!hazard && (painted[peg.id] ?? 0) > 0) {
      collector.addChips(painted[peg.id]!);
    }
    if (part === 'pendulumWeight') {
      disc.pendulumPaint += paramsAt(peg.id).pendulumWeight.params.paintChips;
    }
    // A fused Purple PLONK carries both faces at once, adding the opposite face's plain score too.
    if (disc.purpleAt !== undefined && !hazard) {
      plainReward(collector, faceAtContact === 0 ? 1 : 0);
    }

    if (real && !hazard) {
      scaleHit(collector, disc, peg.id, extraStart);
      if (!part && slotOf.has('polarityPolish') && !disc.bonuses?.has('polarityPolish')) {
        disc.polishedFaces = (disc.polishedFaces ?? 0) | (1 << faceAtContact);
        if (disc.polishedFaces === 3)
          earn(disc, 'polarityPolish', RELICS.polarityPolish.params.landingMilli);
      }
    }
    if (wasBanked !== disc.bankContacts > 0) disc.bankChanges.push({ tick, active: !wasBanked });
    if (dry) {
      collector.ops.length = 0;
      delete collector.credits;
      collector.cash = 0;
    }
    const kind = design(disc);
    if (kind === 'washer' && passed && disc.washerPeg === peg.id && !dry && !negative(disc))
      pulses.push(MILLI);
    if (kind === 'honeycomb' && (discPlonked || honeycombPegs.size < DISCS.honeycomb.cells))
      honeycombPegs.add(peg.id);
    if (kind === 'switchback' && disc.hits === 0) {
      disc.hits++;
      disc.vx += (disc.x * 2 < cab.width ? -1 : 1) * DISCS.switchback.kick;
    }
    if (kind === 'carbonCopy' && !disc.copied && collector.ops.length) {
      disc.copied = [...collector.ops];
      disc.marks.push({ tick, value: part ? PART_IDS.indexOf(part) + 2 : 1 });
    }
    if (kind === 'flywheel' && disc.hits < flyCharges) {
      disc.hits++;
      collector.addChips(DISCS.flywheel.chips);
      const direction = disc.vx === 0 ? (disc.x * 2 < cab.width ? -1 : 1) : Math.sign(disc.vx);
      disc.vx += direction * DISCS.flywheel.kick;
      disc.marks.push({ tick, value: flyCharges - disc.hits });
    }

    // The peg's stamp, asleep under a hazard, goes last, so its share of the contact is the tail of
    // its ops (the receipt relies on this): one op, or for Fractal a repeat of all of them.
    const stamp = hazard || dry ? undefined : input.stamps?.get(peg.id);
    scorePegMotif(stamp, collector, peg.id);
    touched.add(peg.id);
    if (!passed) disc.routePegs.push(peg);
    const miroLink =
      !passed &&
      slotOf.has('savantMiro') &&
      miroWeb.size < RELICS.savantMiro.params.maxLinks &&
      !miroWeb.has(peg.id);
    if (miroLink) miroWeb.add(peg.id);
    const activePart = part && !passed && !dry && !negative(disc);
    const compound =
      activePart &&
      part === 'compoundPeg' &&
      scores.get(disc.id).multMilli > MILLI &&
      (compounded.get(disc.id) ?? 0) <
        (rankOf(peg.id) === PLONK_RANK ? EVOLUTION.compoundLimit : 1) &&
      settle(scores.get(disc.id)).raw <= TALLY_CAP.chips;
    const keptMult = !!compound && compounded.has(disc.id);
    if (compound) {
      scores.compound(disc.id, keptMult);
      compounded.set(disc.id, (compounded.get(disc.id) ?? 0) + 1);
      if (!keptMult) glass.delete(disc.id);
    }
    const scoredContact = commit(collector, disc, part === 'shadowPeg' && negative(disc));
    if (hasPress && real && hazard && !protection) {
      bank.chips = Math.min(
        TALLY_CAP.chips,
        bank.chips + Math.max(0, beforeHit.chips - scoredContact.after.chips),
      );
      bank.multMilli = Math.min(
        TALLY_CAP.multMilli,
        bank.multMilli + Math.max(0, beforeHit.multMilli - scoredContact.after.multMilli),
      );
    }
    ledger.push({
      kind: 'contact',
      ...(quasarCharges && { quasarCharges }),
      ...(novaBursts && { novaBursts }),
      ...(synergy && { synergy }),
      ...(part && directBase > 0 && { directBase }),
      ...(real &&
        !protection &&
        hazard === 'rustPeg' &&
        beforeHit.chips > scoredContact.after.chips && {
          lostBase: beforeHit.chips - scoredContact.after.chips,
        }),
      ...(real &&
        !protection &&
        hazard === 'leechPeg' &&
        beforeHit.multMilli > scoredContact.after.multMilli && {
          lostMult: beforeHit.multMilli - scoredContact.after.multMilli,
        }),
      ...(scoredContact.credits?.some((c) => c.relic === 'polarityPolish') && {
        polished: true as const,
      }),
      ...(miroLink ? { miroLink: true } : {}),
      ...(protection && { quotientLinks: [protection] }),
      ...(guarded && { guarded: true as const }),
      ...(turnabout &&
        (hazard === 'rift' || hazard === 'rustPeg' || hazard === 'leechPeg') && {
          reversed: true as const,
        }),
      ...(part === 'climber' && !dry && { rowsClimbed: facts(disc).risen }),
      ...((wasBanked || disc.bankContacts > 0) && { bankRemaining: disc.bankContacts }),
      ...(!part && !hazard && !passed ? { rim: { x: disc.x - peg.x, y: disc.y - peg.y } } : {}),
      ...(jackpot ? { jackpot } : {}),
      tick,
      discId: disc.id,
      pegId: peg.id,
      part,
      ...(hazard ? { hazard } : {}),
      ...(disc.spring ? { held: true as const } : {}),
      ...(oldMemory !== pegMemory[peg.id] ? { pegMemory: pegMemory[peg.id]! } : {}),
      face: faceAtContact,
      passed,
      ...(echo && { echoed: true as const }),
      ...((echo || (hazardOps && !dry)) && {
        audit: { ...(echo && { echo }), ...(hazardOps && !dry && { hazardOps }) },
      }),
      ...(stamp && stamp !== 'minimalist' && stamp !== 'nonEuclidean' ? { stamp } : {}),
      ...scoredContact,
      ...(compound && { compounded: true as const }),
      ...(keptMult && { keptMult: true as const }),
    });
    if (screen) {
      const copy = new Collector();
      copy.ops.push(...screen.ops);
      ledger.push({
        kind: 'transfer',
        part: 'stencilPeg',
        pegId: screen.id,
        synergy: 'screenPrint',
        tick,
        fromId: disc.id,
        discId: disc.id,
        ...commit(copy, disc, true),
      });
    }
    if (activePart) shareHit(part, peg, disc);

    if (stamp && stamp !== 'minimalist' && stamp !== 'nonEuclidean')
      bonus(stamp, stampRanks.get(peg.id), disc, collector.ops[0]);
    if (twinRequested && !usedPrisms.has(peg.id) && liveCount() < RESOLUTION.maxLiveDiscs) {
      usedPrisms.add(peg.id);
      const face: Face = disc.face === 0 ? 1 : 0;
      const twinGravity = cab.gravityFollowsFace && face === 1 ? -1 : 1;
      const t = PHYSICS.twin;
      const twin = spawn(
        peg.x + (disc.vx >= 0 ? -t.offsetX : t.offsetX),
        peg.y - t.offsetY * twinGravity,
        -disc.vx * t.reflect + (rng.next() - 0.5) * t.jitter,
        -t.speed * twinGravity,
        face,
      );
      if (tick < disc.darkUntil) darkenUntil(twin, disc.darkUntil);
      markers.push({
        kind: 'split',
        dropAfter: liveTotal(),
        tick,
        discId: disc.id,
        twinId: twin.id,
        pegId: peg.id,
        twinFace: face,
      });
    }

    ledger.push(...markers);
    for (const marker of markers)
      if (marker.kind === 'split') {
        const twin = discs[marker.twinId]!;
        if (real && part === 'splitterPrism' && rankOf(peg.id) === PLONK_RANK)
          prismShare(peg.id, disc, twin);
        inherit(disc, twin);
      }
    if (
      real &&
      protection &&
      protection.hazard !== 'rift' &&
      rankOf(protection.source) === PLONK_RANK
    )
      pulse(disc, peg, MILLI);
    for (const q of bursts ?? []) {
      const strength = paramsAt(q.a).supernovaPeg.params.pulseMilli;
      pulse(disc, pegs[q.a]!, strength);
      pulse(disc, pegs[q.b]!, strength);
    }
    for (const strength of pulses) pulse(disc, peg, strength);
    if (relayTo)
      pulse(
        disc,
        peg,
        MILLI,
        rankOf(peg.id) === PLONK_RANK ? relayReceivers(cab, peg, gravityDir(disc)) : [relayTo],
      );
    const gateFlip = markers.some((marker) => marker.kind === 'gateFlip');
    const countForMagritte =
      real &&
      slotOf.has('savantMagritte') &&
      magritteTwins < RELICS.savantMagritte.params.maxTwins &&
      !magritteSplitDiscs.has(disc.id);
    if (countForMagritte) disc.magritteHits++;
    // The gallery reads the hit the way the chip's face was when it struck.
    readGallery(
      faceAtContact,
      disc,
      wake(
        (fruitGain > 0 || fruitMult > 0) && {
          relic: 'forbiddenFruit',
          answer: () => {
            earn(
              disc,
              'forbiddenFruit',
              fruit === undefined ? boost.forbiddenFruit.auto : boost.forbiddenFruit.aimed,
            );
            rewardCard('forbiddenFruit', disc, fruitGain, fruitMult, 0, { targetPeg: peg.id });
          },
        },
        pinHit && {
          relic: 'safetyPin',
          answer: () => {
            used.add('safetyPin');
            earn(
              disc,
              'safetyPin',
              pinned === undefined ? boost.safetyPin.auto : boost.safetyPin.aimed,
            );
            const base = power('safetyPin');
            rewardCard(
              'safetyPin',
              disc,
              pinned === undefined ? Math.floor(base / 2) : base,
              0,
              0,
              { targetPeg: peg.id },
            );
          },
        },
        real &&
          bounces > 0 &&
          (peg.id === anchorA || peg.id === anchorB) &&
          !paidAnchors.has(peg.id) && {
            relic: 'rubberBand',
            answer: () => {
              paidAnchors.add(peg.id);
              rewardCard('rubberBand', disc, limits.bandBase, 0, 0, {
                targetPeg: peg.id,
                note: 'Anchor',
              });
            },
          },
        real &&
          slotOf.has('vanishingPoint') &&
          !hidden.size &&
          !used.has('vanishingPoint') &&
          plainSocket(peg.id) && {
            relic: 'vanishingPoint',
            answer: () => {
              used.add('vanishingPoint');
              earn(disc, 'vanishingPoint', boost.vanishingPoint.auto);
              rewardCard('vanishingPoint', disc, Math.floor(power('vanishingPoint') / 2), 0, 0, {
                targetPeg: peg.id,
                note: 'Half pulse',
              });
              pulse(disc, peg, limits.autoPulse, neighbours[peg.id], 'vanishingPoint');
            },
          },
        real &&
          !part &&
          !hazard &&
          glass.has(disc.id) && {
            relic: 'glassCannon',
            answer: () => {
              const remaining = glass.get(disc.id)!;
              const lost = Math.min(remaining, limits.decay, scores.get(disc.id).multMilli);
              if (remaining <= limits.decay) glass.delete(disc.id);
              else glass.set(disc.id, remaining - limits.decay);
              rewardCard('glassCannon', disc, 0, -lost, 0, { structural: true, note: 'Plain hit' });
            },
          },
        real &&
          directBase > 0 &&
          linked?.includes(disc) && {
            relic: 'quantumEntanglement',
            answer: () => {
              if (!linked) return;
              const other = linked[0] === disc ? linked[1] : linked[0];
              const previous = sharedBase.get(other.id) ?? 0;
              const gain = Math.min(
                power('quantumEntanglement') - previous,
                Math.floor(directBase / limits.shareDivisor),
              );
              if (gain > 0 && !negative(other)) {
                if (!previous)
                  earn(other, 'quantumEntanglement', boost.quantumEntanglement.firstShare);
                sharedBase.set(other.id, previous + gain);
                rewardCard('quantumEntanglement', other, gain, 0, 0, {
                  partnerId: disc.id,
                  structural: true,
                });
              }
            },
          },
        real &&
          plainSocket(peg.id) &&
          paint.has(peg.id) && {
            relic: 'wetPaint',
            answer: () => {
              const opposite = paint.get(peg.id) !== faceAtContact;
              paint.delete(peg.id);
              earn(disc, 'wetPaint', opposite ? boost.wetPaint.opposite : boost.wetPaint.same);
              rewardCard(
                'wetPaint',
                disc,
                opposite ? limits.paintBase : limits.paintSameBase,
                opposite ? limits.paintMult : 0,
                0,
                {
                  targetPeg: peg.id,
                },
              );
            },
          },
        real &&
          slotOf.has('afterimage') &&
          trace?.trail.includes(peg.id) &&
          trailTier < 3 && {
            relic: 'afterimage',
            answer: () => {
              const rows = trailRows.get(disc.id) ?? new Set<number>();
              rows.add(peg.row);
              trailRows.set(disc.id, rows);
              if (rows.size <= trailTier) return;
              trailTier++;
              rewardCard(
                'afterimage',
                disc,
                trailTier === 1 ? power('afterimage') : 0,
                trailTier === 2 ? limits.trailMult : 0,
                trailTier === 3 ? limits.trailFactor : 0,
                { targetPeg: peg.id, note: 'Row ' + trailTier + ' / 3' },
              );
            },
          },
        real &&
          print &&
          (!config?.choices?.stencil?.length || config.choices.stencil[1] === peg.id) &&
          plainSocket(peg.id) &&
          !used.has('stencil') && {
            relic: 'stencil',
            answer: () => {
              used.add('stencil');
              earn(
                disc,
                'stencil',
                config?.choices?.stencil?.length ? boost.stencil.aimed : boost.stencil.auto,
              );
              rewardCard('stencil', disc, print.base, print.mult, 0, { targetPeg: peg.id });
            },
          },
        real &&
          refund &&
          (!config?.choices?.badPress?.length || config.choices.badPress[1] === peg.id) &&
          plainSocket(peg.id) &&
          !used.has('badPress') && {
            relic: 'badPress',
            answer: () => {
              used.add('badPress');
              earn(
                disc,
                'badPress',
                config?.choices?.badPress?.length ? boost.badPress.aimed : boost.badPress.auto,
              );
              rewardCard('badPress', disc, refund.base, refund.mult, 0, { targetPeg: peg.id });
            },
          },
        gateFlip && mobiusFlip(disc),
        (gateFlip ||
          (countForMagritte && disc.magritteHits >= RELICS.savantMagritte.params.hits)) && {
          relic: 'savantMagritte',
          answer: () => magritteTwin(disc, peg.x < cab.width / 2 ? 1 : -1, peg.id, false),
        },
        !dry &&
          !hazard &&
          (scoredContact.credits?.some((c) => c.relic === 'polarityPolish') ?? false) &&
          bonusCall('polarityPolish'),
        scoredContact.credits?.some((c) => c.relic === 'turnabout') && {
          relic: 'turnabout',
          answer: () => {},
        },
        rowLedger && { relic: 'rowLedger', answer: () => {} },
        columnLedger && { relic: 'columnLedger', answer: () => {} },
        ...mods.afterContact.map(hookCall),
        weighted &&
          disc.ironHits === RELICS.ironHeart.params.maxHits && {
            relic: 'ironHeart',
            answer: () => {
              const weight = new Collector();
              weight.addChips(RELICS.ironHeart.params.chips);
              relicEvent('ironHeart', disc, weight);
            },
          },
        skipped && {
          relic: 'skippingStone',
          answer: () => relicEvent('skippingStone', disc, new Collector()),
        },
        motion.redGravity > 0 &&
          faceAtContact === 1 &&
          !passed &&
          !dry &&
          !hazard &&
          !disc.redRows?.has(peg.row) && {
            relic: 'redshift',
            answer: () => {
              (disc.redRows ??= new Set()).add(peg.row);
              const row = new Collector();
              row.addChips(RELICS.redshift.params.rowChips);
              relicEvent('redshift', disc, row);
            },
          },
        softened && {
          relic: 'velvetRim',
          answer: () => {
            const cushion = new Collector();
            const { chips, pairMilli, maxPairs } = RELICS.velvetRim.params;
            cushion.addChips(chips);
            disc.cushionedHits++;
            if (disc.cushionedHits % 2 === 0 && disc.cushionedHits <= 2 * maxPairs)
              cushion.addMult(pairMilli);
            relicEvent('velvetRim', disc, cushion);
          },
        },
        {
          relic: 'chorusEffect',
          answer: () => {
            const extra = liveCount() - 1;
            if (extra <= 0) return;
            const chorus = new Collector();
            chorus.addMult(extra * RELICS.chorusEffect.params.multPerExtraMilli);
            if (input.relicRanks?.chorusEffect === PLONK_RANK) {
              chorus.addChips(extra * RELICS.chorusEffect.params.plonkChipsPerExtra);
            }
            relicEvent('chorusEffect', disc, chorus);
            relicBonus('chorusEffect', disc);
          },
        },
        !passed &&
          peg.row === middleRow &&
          disc.id < launchGroupSize &&
          wishbones > 0 && {
            relic: 'wishbone',
            answer: () => {
              if (liveCount() >= RESOLUTION.maxLiveDiscs) return;
              wishbones--;
              // Leave on the opposite side of the socket. Start clear of the peg
              // and keep the twin from scoring the same impact a second time.
              // An Inverter Gate has already flipped the parent at this point.
              const face = disc.face === 0 ? 1 : 0;
              const side = disc.x < peg.x ? 1 : -1;
              const offset = minDist + PHYSICS.separationSlop;
              const x = Math.max(
                cab.railLeft + PHYSICS.seamInset,
                Math.min(cab.railRight - PHYSICS.seamInset, peg.x + side * offset),
              );
              const twin = spawn(
                x,
                peg.y,
                side * PHYSICS.twin.speed,
                (cab.gravityFollowsFace && face === 1 ? -1 : 1) * PHYSICS.twin.speed,
                face,
              );
              twin.cooldownUntil[peg.id] = tick + PHYSICS.rehitCooldownTicks;
              if (tick < disc.darkUntil) darkenUntil(twin, disc.darkUntil);
              ledger.push({
                kind: 'split',
                dropAfter: liveTotal(),
                sourceRelic: 'wishbone',
                tick,
                discId: disc.id,
                twinId: twin.id,
                pegId: peg.id,
                twinFace: face,
              });
              inherit(disc, twin);
              relicEvent('wishbone', disc, new Collector());
              relicBonus('wishbone', twin);
            },
          },
        !passed && {
          relic: 'prismCascade',
          answer: () => {
            const plonked = input.relicRanks?.prismCascade === PLONK_RANK;
            const { every, maxCopies, plonkEvery, plonkMaxCopies } = RELICS.prismCascade.params;
            if (
              disc.id >= launchGroupSize ||
              launchContacts % (plonked ? plonkEvery : every) !== 0 ||
              prismCascadeCount >= (plonked ? plonkMaxCopies : maxCopies) ||
              liveCount() >= RESOLUTION.maxLiveDiscs
            )
              return;
            prismCascadeCount++;
            const dir = gravityDir(disc);
            const t = PHYSICS.twin;
            const copy = spawn(
              peg.x + (disc.vx >= 0 ? -t.offsetX : t.offsetX),
              peg.y - t.offsetY * dir,
              -disc.vx * t.reflect + (rng.next() - 0.5) * t.jitter,
              -t.speed * dir,
              disc.face,
            );
            if (tick < disc.darkUntil) darkenUntil(copy, disc.darkUntil);
            ledger.push({
              kind: 'split',
              dropAfter: liveTotal(),
              sourceRelic: 'prismCascade',
              tick,
              discId: disc.id,
              twinId: copy.id,
              pegId: peg.id,
              twinFace: disc.face,
            });
            inherit(disc, copy);
            relicEvent('prismCascade', disc, new Collector());
            relicBonus('prismCascade', disc);
          },
        },
        !passed &&
          chordPair && {
            relic: 'euclidsChord',
            answer: () => {
              if (disc.warpedAt === tick) return;
              const [portalA, portalB] = chordPair;
              const partner =
                peg.id === portalA.id ? portalB : peg.id === portalB.id ? portalA : null;
              const maxWarps = input.relicRanks?.euclidsChord === PLONK_RANK ? 2 : 1;
              const used = chordWarpsByDisc.get(disc.id) ?? 0;
              if (!partner || used >= maxWarps) return;
              chordWarpsByDisc.set(disc.id, used + 1);
              const reward = new Collector();
              reward.addMult(RELICS.euclidsChord.params.multMilli);
              reward.addChips(
                Math.max(0, gravityDir(disc) * (partner.row - peg.row)) *
                  RELICS.euclidsChord.params.chipsPerRow,
              );
              portalWarp(disc, peg, partner, preVx, preVy, 'euclidsChord', reward);
            },
          },
        !passed && {
          relic: 'kleinLoop',
          answer: () => {
            if (kleinPegs.length < 4 && !kleinSeen.has(peg.id)) {
              kleinSeen.add(peg.id);
              kleinPegs.push(peg);
              return;
            }
            if (kleinPegs.length !== 4 || disc.warpedAt === tick) return;
            const kA = kleinPegs[RELICS.kleinLoop.params.firstIndex]!;
            const kB = kleinPegs[RELICS.kleinLoop.params.secondIndex]!;
            const partner = peg.id === kA.id ? kB : peg.id === kB.id ? kA : null;
            const used = kleinWarpsByDisc.get(disc.id) ?? 0;
            if (!partner || used >= 1) return;
            kleinWarpsByDisc.set(disc.id, used + 1);
            const reward = new Collector();
            reward.addChips(RELICS.kleinLoop.params.chips);
            if (input.relicRanks?.kleinLoop === PLONK_RANK) {
              reward.addMult(RELICS.kleinLoop.params.plonkMultMilli);
            }
            portalWarp(disc, peg, partner, preVx, preVy, 'kleinLoop', reward);
          },
        },
        !dry &&
          !passed && {
            relic: 'savantChirico',
            answer: () => {
              const mirror = mirrorSocket(cab, peg);
              if (mirror.id === peg.id || house.wet(mirror.id, disc.id)) return;
              const mirrorReward = new Collector();
              mirrorHits.add(peg.id);
              const paired = mirrorHits.has(mirror.id);
              if (paired || faceAtContact === 0)
                mirrorReward.addChips(RELICS.savantChirico.params.blueChips);
              if (paired || faceAtContact === 1)
                mirrorReward.addMult(RELICS.savantChirico.params.redMultMilli);
              relicEvent('savantChirico', disc, mirrorReward);
            },
          },
        !dry &&
          !passed &&
          miroWeb.has(peg.id) && {
            relic: 'savantMiro',
            answer: () => {
              const { minLinks, chipsPerLink, multPerLinkMilli, revisitFactor } =
                RELICS.savantMiro.params;
              if (miroWeb.size < minLinks || miroRevisits.has(peg.id)) return;
              if (!miroLink) miroRevisits.add(peg.id);
              const weight = miroWeb.size * (miroLink ? 1 : revisitFactor);
              const webReward = new Collector();
              webReward.addChips(weight * chipsPerLink);
              webReward.addMult(weight * multPerLinkMilli);
              ledger.push({
                kind: 'relic',
                relic: 'savantMiro',
                webPeg: peg.id,
                tick,
                discId: disc.id,
                ...commit(webReward, disc),
              });
            },
          },
        !passed && {
          relic: 'savantGalton',
          answer: () => {
            if (
              galtonForks >= RELICS.savantGalton.params.maxForks ||
              liveCount() >= RESOLUTION.maxLiveDiscs
            )
              return;
            galtonForks++;
            const dir = gravityDir(disc);
            const speedX = Math.max(85, Math.abs(disc.vx));
            const side = disc.vx >= 0 ? 1 : -1;
            disc.vx = side * speedX;
            const branch = spawn(
              peg.x - side * (minDist + PHYSICS.separationSlop),
              peg.y - dir * 2,
              -side * speedX,
              disc.vy,
              disc.face,
            );
            branch.routePegs.push(...disc.routePegs);
            branch.cooldownUntil[peg.id] = tick + PHYSICS.rehitCooldownTicks;
            if (tick < disc.darkUntil) darkenUntil(branch, disc.darkUntil);
            ledger.push({
              kind: 'split',
              dropAfter: liveTotal(),
              sourceRelic: 'savantGalton',
              tick,
              discId: disc.id,
              twinId: branch.id,
              pegId: peg.id,
              twinFace: disc.face,
            });
            inherit(disc, branch);
          },
        },
      ),
      scoredContact,
    );

    if (!passed) {
      const kick = house.pan(peg, cab.width / 2, disc.id);
      if (kick) disc.vx = kick;
    }
    if (contacts >= RESOLUTION.maxScoringContactsPerDrop) capped = 'contacts';
    return protection;
  };

  // A dive heads for the rail nearer the launch point, halfway between the two middle rows of
  // pegs: level with a row, it would come back in against that row's end peg and bounce
  // straight back out through the rail, again and again.
  const middle = (cab.rows.length - 2) >> 1;
  const diveY = (cab.rows[middle]!.y + cab.rows[middle + 1]!.y) / 2;
  function startDive(disc: Disc, originX: number, targetY: number): void {
    if (disc.x <= cab.railLeft || disc.x >= cab.railRight) {
      const side: Side = originX * 2 < cab.width ? 'left' : 'right';
      disc.tunnelDrop = {
        side,
        tick: 0,
        duration: 54,
        startX: disc.x,
        startY: disc.y,
        targetY,
      };
      disc.vx = 0;
      disc.vy = 0;
      disc.diving = true;
      return;
    }
    const rail = originX * 2 < cab.width ? cab.railLeft - 1 : cab.railRight + 1;
    const dx = rail - disc.x;
    const dy = targetY - disc.y;
    const length = Math.sqrt(dx * dx + dy * dy);
    disc.vx = (dx / length) * PHYSICS.dive.speed;
    disc.vy = (dy / length) * PHYSICS.dive.speed;
    disc.diving = true;
  }

  /** A negadisc's dive: straight on to the rail (or slow-dropped & sucked into a side tunnel). */
  const dive = (disc: Disc): void => {
    if (disc.tunnelDrop) {
      const td = disc.tunnelDrop;
      td.tick++;
      const p = td.tick / td.duration;
      const rail = td.side === 'left' ? cab.railLeft : cab.railRight;
      const outward = td.side === 'left' ? -1 : 1;
      const q = (p - 0.52) / 0.48;
      const yEase = p < 0.52 ? 0.36 * (p / 0.52) * (p / 0.52) : 0.36 + 0.64 * q * q;
      const r = (p - 0.46) / 0.54;
      const pull = p < 0.46 ? 0 : r * r * r;
      const b = Math.min(1, p / 0.68);
      const bulge = 4 * b * (1 - b) * 12 * outward;
      const nextX = td.startX + (rail - td.startX) * pull + bulge * (1 - pull);
      const nextY = td.startY + (td.targetY - td.startY) * yEase;
      disc.vx = (nextX - disc.x) / dt;
      disc.vy = (nextY - disc.y) / dt;
      disc.x = nextX;
      disc.y = nextY;
      if (td.tick < td.duration) return;
      disc.tunnelDrop = null;
      if (tick < disc.darkUntil) darkenUntil(disc, tick + HAZARDS.rift.params.negaTicks);
      disc.diving = false;
      disc.vx = (td.side === 'left' ? -1 : 1) * PHYSICS.dive.exitSpeed;
      disc.vy = 0;
      cross(disc, td.side);
      return;
    }
    disc.x += disc.vx * dt;
    disc.y += disc.vy * dt;
    const from: Side | null =
      disc.x < cab.railLeft ? 'left' : disc.x > cab.railRight ? 'right' : null;
    if (!from) return;
    // A Rift's negadisc stays dark for a fixed spell from here, wherever the dive began, so the
    // distance to the rail never eats into it. The crossing back in is its first dark score.
    if (tick < disc.darkUntil) darkenUntil(disc, tick + HAZARDS.rift.params.negaTicks);
    disc.diving = false;
    // Leaving through the left rail brings it in at the right, heading inward (and vice versa).
    disc.vx = (from === 'left' ? -1 : 1) * PHYSICS.dive.exitSpeed;
    disc.vy = 0;
    cross(disc, from);
  };

  /** One tick round a Black Hole; the last one lets go along the orbit. */
  const orbit = (disc: Disc): void => {
    const held = disc.orbit!;
    const { peg, spec, sense } = held;
    const t2 = spec.halfTan * spec.halfTan;
    const c = (1 - t2) / (1 + t2);
    const s = ((2 * spec.halfTan) / (1 + t2)) * sense;
    const ox = disc.x - peg.x;
    const oy = disc.y - peg.y;
    const rx = c * ox - s * oy;
    const ry = s * ox + c * oy;
    disc.x = peg.x + rx;
    disc.y = peg.y + ry;
    if (--held.ticksLeft > 0) return;
    const r = Math.sqrt(rx * rx + ry * ry);
    disc.vx = ((-ry * sense) / r) * spec.speed;
    disc.vy = ((rx * sense) / r) * spec.speed;
    disc.orbit = null;
    disc.stallTicks = 0;
    disc.cooldownUntil[peg.id] = tick + PHYSICS.rehitCooldownTicks;
    ledger.push({ kind: 'fling', tick, discId: disc.id, pegId: peg.id });
  };

  /** Lodestone: every special peg pulls a passing PLONK, strongest close in, nothing at reach. */
  const lodeReach =
    input.relicRanks?.lodestone === PLONK_RANK
      ? RELICS.lodestone.params.plonkReach
      : RELICS.lodestone.params.reach;
  const lodePegs: Peg[] = slotOf.has('lodestone')
    ? [...input.placements.keys()]
        .sort((a, b) => a - b)
        .map((id) => pegs[id])
        .filter((p): p is Peg => p !== undefined)
    : [];
  const applyLodestone = (disc: Disc): void => {
    for (const peg of lodePegs) {
      if (!partAt(peg.id)) continue;
      const dx = disc.x - peg.x;
      const dy = disc.y - peg.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= lodeReach * lodeReach || d2 <= 1e-6) continue;
      const d = Math.sqrt(d2);
      const a = RELICS.lodestone.params.pull * (1 - d / lodeReach) * dt;
      disc.vx -= (dx / d) * a;
      disc.vy -= (dy / d) * a;
    }
  };

  /** Fields act before gravity: pushes along their arrow, pulls toward their peg (optionally in a cone). */
  const applyFields = (disc: Disc): void => {
    for (const field of fields) {
      const dx = disc.x - field.peg.x;
      const dy = disc.y - field.peg.y;
      if (disc.releasedByMagnets.has(field.peg.id)) {
        if (dx * dx + dy * dy >= field.radius2) disc.releasedByMagnets.delete(field.peg.id);
        continue;
      }
      if (
        disc.slungBy.has(field.peg.id) &&
        rankOf(field.peg.id) === PLONK_RANK &&
        partAt(field.peg.id) === 'blackHole' &&
        dx * dx + dy * dy >= field.radius2
      )
        disc.slungBy.delete(field.peg.id);
      const strength = fieldStrength(field.spec, field, dx, dy);
      if (strength === 0) continue;
      const d = Math.sqrt(dx * dx + dy * dy);
      const a = strength * dt;
      if (field.spec.kind === 'push') {
        disc.vx += field.x * a;
        disc.vy += field.y * a;
      } else if (d > 1e-6 && !disc.slungBy.has(field.peg.id)) {
        disc.vx -= (dx / d) * a;
        disc.vy -= (dy / d) * a;
      }
    }
  };

  /** A Black Hole catches the disc: onto the orbit, turning the way it was already going. */
  const capture = (disc: Disc, peg: Peg, spec: SlingshotSpec, d2: number): void => {
    disc.slungBy.add(peg.id);
    const dist = Math.sqrt(d2);
    const nx = dist > 1e-6 ? (disc.x - peg.x) / dist : 0;
    const ny = dist > 1e-6 ? (disc.y - peg.y) / dist : -1;
    const r = minDist + PHYSICS.separationSlop;
    disc.x = peg.x + nx * r;
    disc.y = peg.y + ny * r;
    const turn = nx * disc.vy - ny * disc.vx;
    const sense: 1 | -1 = turn > 0 ? 1 : turn < 0 ? -1 : disc.face === 0 ? 1 : -1;
    disc.orbit = { peg, ticksLeft: spec.ticks, sense, spec };
    disc.cooldownUntil[peg.id] = tick + PHYSICS.rehitCooldownTicks;
    scoreContact(disc, peg, false, true);
  };

  // A band is installed as a pair. Never infer a link from a lone anchor.
  const bands: { a: Peg; b: Peg; left: number; bonus: number }[] = [];
  for (const p of pegs) {
    if (partAt(p.id) !== 'rubberBandPeg') continue;
    const pair = socketsFor(cab, 'rubberBandPeg', p.id);
    if (!pair || pair[0] !== p.id || partAt(pair[1]!) !== 'rubberBandPeg') continue;
    const q = pegs[pair[1]!]!;
    const params = PART_TABLES[Math.max(rankOf(p.id), rankOf(q.id))]!.rubberBandPeg.params;
    bands.push({ a: p, b: q, left: params.rebounds, bonus: params.landingMilli });
  }
  const paidAnchors = new Set<number>();
  const [anchorA = -1, anchorB = -1] = slotOf.has('rubberBand')
    ? bandAnchors(cab, pegs, hidden, config?.choices?.rubberBand)
    : [];
  let bounces =
    slotOf.has('rubberBand') && bandAllowed(cab, pegs, anchorA, anchorB) ? power('rubberBand') : 0;
  const cut = choice('mobiusScissors', Math.floor((cab.rows.length - 1) / 2));
  const cutY =
    cab.rows[cut] && cab.rows[cut + 1] ? (cab.rows[cut]!.y + cab.rows[cut + 1]!.y) / 2 : undefined;
  const phased = new Set<number>();
  const shadowHits = new Set<number>();
  const shadowParts = slotOf.has('antipodalTwins') ? pegs.filter((p) => partAt(p.id)) : [];

  function geometry(d: Disc, x: number, y: number) {
    for (const band of bands) {
      if (!band.left || !bounceBand(d, x, y, band.a, band.b, cab.discRadius)) continue;
      band.left--;
      const slingshot = partnerAt.has(band.a.id) || partnerAt.has(band.b.id);
      if (slingshot) sling(d);
      if (!negative(d)) earnPeg(d, 'rubberBandPeg', band.a.id, band.bonus);
      ledger.push({
        kind: 'bandBounce',
        ...(slingshot && { synergy: 'slingshot' as const }),
        tick,
        discId: d.id,
        pegId: band.a.id,
        partnerPegId: band.b.id,
        left: band.left,
      });
      break;
    }
    if (bounces > 0 && bounceBand(d, x, y, pegs[anchorA]!, pegs[anchorB]!, cab.discRadius)) {
      bounces--;
      earn(d, 'rubberBand', boost.rubberBand.bounce);
      rewardCard('rubberBand', d, limits.bandBase, limits.bandMult, 0, {
        note: bounces ? bounces + ' bounces left' : 'Band snapped',
      });
    }
    if (
      cutY !== undefined &&
      !used.has('mobiusScissors') &&
      !d.flipsLocked &&
      !negative(d) &&
      d.y < cutY !== y < cutY &&
      liveCount() < RESOLUTION.maxLiveDiscs
    ) {
      used.add('mobiusScissors');
      const face = d.face === 0 ? 1 : 0;
      const copied = Math.min(limits.splitCopyCap, Math.floor(scores.get(d.id).chips / 2));
      const twin = spawn(d.x, d.y, -d.vx, -d.vy, face);
      const source = pegs.reduce((a, b) =>
        Math.abs(a.y - cutY) + Math.abs(a.x - d.x) < Math.abs(b.y - cutY) + Math.abs(b.x - d.x)
          ? a
          : b,
      );
      splits++;
      ledger.push({
        kind: 'split',
        tick,
        discId: d.id,
        pegId: source.id,
        twinFace: face,
        twinId: twin.id,
        sourceRelic: 'mobiusScissors',
        dropAfter: liveTotal(),
      });
      rewardCard(
        'mobiusScissors',
        twin,
        copied + power('mobiusScissors') - scores.get(twin.id).chips,
        0,
        0,
        { partnerId: d.id, structural: true },
      );
      inherit(d, twin);
    }
    if (d.id === 0 && shadowHits.size < 2) {
      const sx = cab.railLeft + cab.railRight - d.x,
        sy = (cab.topBins?.bottom ?? cab.launchY) + cab.binTop - d.y;
      for (const p of shadowParts) {
        if (shadowHits.size >= 2) break;
        const dx = p.x - sx,
          dy = p.y - sy;
        if (
          dx * dx + dy * dy >= minDist2 ||
          shadowHits.has(p.id) ||
          !partAt(p.id) ||
          house.spentInk(p.id)
        )
          continue;
        shadowHits.add(p.id);
        earn(d, 'antipodalTwins', boost.antipodalTwins.special);
        rewardCard('antipodalTwins', d, 0, 0, 0, {
          targetPeg: p.id,
          structural: true,
          note: 'Shadow pulse',
        });
        pulse(d, p, power('antipodalTwins'), [p], 'antipodalTwins');
      }
    }
  }

  function pairChips() {
    if (discs.length < 2) return;
    if (
      (holder === undefined && !used.has('hotPotato') && slotOf.has('hotPotato')) ||
      (!used.has('quantumEntanglement') && slotOf.has('quantumEntanglement')) ||
      (!used.has('binaryStar') && slotOf.has('binaryStar'))
    ) {
      const eligible = discs.filter((d) => free(d) && !negative(d));
      const [a, b] = eligible;
      if (a && b && holder === undefined && !used.has('hotPotato') && slotOf.has('hotPotato')) {
        holder = b.id;
        rewardCard('hotPotato', b, 0, 0, 0, { note: 'Token', structural: true });
      }
      if (a && b && !used.has('quantumEntanglement') && slotOf.has('quantumEntanglement')) {
        used.add('quantumEntanglement');
        linked = [a, b];
        rewardCard('quantumEntanglement', a, 0, 0, 0, {
          partnerId: b.id,
          note: 'Linked',
          structural: true,
        });
      }
      const row = cab.rows[choice('binaryStar', Math.floor(cab.rows.length / 2))];
      if (row && !used.has('binaryStar')) {
        const [p, q] = eligible.filter((d) => Math.abs(d.y - row.y) <= 2 * rowPitch);
        if (p && q) {
          orbitPair = [p, q];
          pullUntil = tick + limits.pullTicks;
          used.add('binaryStar');
          earn(p, 'binaryStar', boost.binaryStar.pull);
          earn(q, 'binaryStar', boost.binaryStar.pull);
          rewardCard('binaryStar', p, limits.pullBase, 0, power('binaryStar'), {
            partnerId: q.id,
            note: 'Pull',
          });
          rewardCard('binaryStar', q, limits.pullBase, 0, power('binaryStar'), {
            partnerId: p.id,
            note: 'Pull',
          });
        }
      }
    }
    if (!orbitPair) return;
    const [a, b] = orbitPair;
    if (tick >= pullUntil || !free(a) || !free(b) || negative(a) || negative(b)) {
      orbitPair = undefined;
      return;
    }
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist <= diameter) return;
    const approach = ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / dist;
    const amount =
      Math.max(0, Math.min(limits.pull * dt, (limits.maxPullSpeed - approach) / 2)) / dist;
    a.vx += dx * amount;
    a.vy += dy * amount;
    b.vx -= dx * amount;
    b.vy -= dy * amount;
  }
  const step = (disc: Disc): void => {
    if (disc.spring) {
      const { peg, release, sideways } = disc.spring;
      if (tick < release) return;
      disc.spring = null;
      if (sideways) {
        disc.x = peg.x + Math.sign(sideways) * (minDist + PHYSICS.separationSlop);
        disc.vx = sideways;
        disc.vy = 0;
        disc.cooldownUntil[peg.id] = tick + PHYSICS.rehitCooldownTicks;
        ledger.push({
          kind: 'house',
          tick,
          discId: disc.id,
          pegId: peg.id,
          targetId: peg.id,
          hazard: 'crowdGate',
          value: 0,
          action: 'release',
        });
        return;
      }
      const dir = gravityDir(disc);
      disc.y = peg.y - dir * (minDist + PHYSICS.separationSlop);
      disc.vx = 0;
      disc.vy = -dir * paramsAt(peg.id).springCup.params.speed;
      if (partnerAt.get(peg.id)?.effect === 'slingshot') sling(disc);
      ledger.push({ kind: 'fling', spring: true, tick, discId: disc.id, pegId: peg.id });
      return;
    }
    if (disc.diving) {
      dive(disc);
      return;
    }
    if (disc.orbit) {
      orbit(disc);
      return;
    }
    if (fields.length > 0) applyFields(disc);
    if (lodePegs.length > 0) applyLodestone(disc);
    const g = gravityDir(disc);
    let pull = motion.gravity;
    if (motion.redGravity && disc.face === 1) pull = (pull * (100 + motion.redGravity)) / 100;
    if (disc.ironHits) pull = (pull * (100 + disc.ironHits * motion.ironStep)) / 100;
    if (disc.gravityMilli !== MILLI) pull = (pull * disc.gravityMilli) / MILLI;
    disc.vy += pull * g * dt;
    if (lean !== 0) disc.vx += lean * dt;
    if (tilt !== 0) disc.vx += tilt * dt;
    const oldX = disc.x,
      oldY = disc.y;
    disc.vx *= PHYSICS.dampingPerTick;
    disc.x += disc.vx * dt;
    disc.y += disc.vy * dt;

    if (disc.x < cab.railLeft) cross(disc, 'left');
    else if (disc.x > cab.railRight) cross(disc, 'right');
    else if (bands.length || bounces || cutY !== undefined || shadowParts.length)
      geometry(disc, oldX, oldY);

    for (const peg of pegs) {
      const dx = disc.x - peg.x;
      const dy = disc.y - peg.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minDist2) {
        disc.passing[peg.id] = 0;
        continue;
      }
      if (hidden.has(peg.id)) {
        if (!phased.has(peg.id)) {
          phased.add(peg.id);
          earn(disc, 'vanishingPoint', boost.vanishingPoint.aimed);
          rewardCard('vanishingPoint', disc, power('vanishingPoint'), 0, limits.passageFactor, {
            targetPeg: peg.id,
            note: 'Open lane',
          });
          pulse(disc, peg, MILLI, neighbours[peg.id], 'vanishingPoint');
        }
        continue;
      }
      if (hazardAt[peg.id] === 'crowdGate') {
        if (!disc.passing[peg.id]) {
          disc.passing[peg.id] = 1;
          const hold = house.gate(peg.id, disc.id);
          if (hold) {
            const { holdSeconds, releaseSpeed } = HAZARDS.crowdGate.params;
            disc.spring = {
              peg,
              release: tick + holdSeconds * PHYSICS.tickHz,
              sideways: (disc.vx < 0 ? -1 : 1) * releaseSpeed,
            };
            disc.x = peg.x;
            disc.y = peg.y;
            disc.vx = disc.vy = 0;
          }
          scoreContact(disc, peg, !hold);
          if (hold || capped) return;
        }
        continue;
      }
      const washer =
        design(disc) === 'washer' &&
        !disc.passing[peg.id] &&
        disc.hits < (discPlonked ? 3 : 1) &&
        !hazardAt[peg.id];
      if (washer) {
        disc.washerPeg = peg.id;
        disc.hits++;
      }
      if (
        washer ||
        (disc.washerPeg === peg.id && disc.passing[peg.id]) ||
        openTo[peg.id] === 2 ||
        openTo[peg.id] === disc.face
      ) {
        // An open peg: the disc passes straight through and scores once on the way in.
        if (disc.passing[peg.id]) continue;
        disc.passing[peg.id] = 1;
        disc.cooldownUntil[peg.id] = tick + PHYSICS.rehitCooldownTicks;
        const vx = disc.vx,
          vy = disc.vy;
        scoreContact(disc, peg, true);
        if (washer) {
          disc.vx = vx;
          disc.vy = vy;
        }
        if (capped) return;
        continue;
      }
      disc.passing[peg.id] = 0;
      const sling = slingAt[peg.id];
      if (sling && !disc.slungBy.has(peg.id)) {
        capture(disc, peg, sling, d2);
        // Held: nothing else touches it this tick.
        return;
      }
      const hazard = hazardAt[peg.id];
      if (hazard && HAZARD_BEHAVIOURS[hazard].ejects && !guards.has(peg.id)) {
        if (disc.slungBy.has(peg.id)) continue;
        disc.x = peg.x;
        disc.y = peg.y;
        const protection = scoreContact(disc, peg);
        disc.slungBy.add(peg.id);
        // Dark through the dive; the spell's real length is set when it comes back in. Beside a
        // Quotient Peg the Rift still throws the disc, but it comes back clean.
        if (!protection && !turnabout) darkenUntil(disc, Number.MAX_SAFE_INTEGER);
        if (!protection && !turnabout && !grounded && slotOf.has('groundingStrap') && !input.dive) {
          grounded = true;
          groundDisc = disc.id;
        }
        disc.stallTicks = 0;
        startDive(disc, disc.x, diveY);
        ledger.push({
          kind: 'eject',
          tick,
          discId: disc.id,
          pegId: peg.id,
          ...(protection && { protectedByQuotient: true }),
          ...(turnabout && { protectedByTurnabout: true }),
        });
        return;
      }
      if (d2 <= 1e-6) continue;
      const dist = Math.sqrt(d2);
      const nx = dx / dist;
      const ny = dy / dist;
      disc.x = peg.x + nx * (minDist + PHYSICS.separationSlop);
      disc.y = peg.y + ny * (minDist + PHYSICS.separationSlop);
      const preVx = disc.vx;
      const preVy = disc.vy;
      const vn = disc.vx * nx + disc.vy * ny;
      let softened = false;
      let skipped = false;
      if (vn < 0) {
        if (design(disc) === 'loadedDie') {
          disc.hits++;
          disc.marks.push({ tick, value: 1 + (disc.hits % DISCS.loadedDie.sides) });
        }
        // A locked rail and its outer peg can trap a softened PLONK in the
        // corner. Keep the stock bounce inside that narrow gap.
        const nearRail = disc.x < cab.railLeft + minDist || disc.x > cab.railRight - minDist;
        const pinned = disc.flipsLocked && nearRail;
        const hard = -vn >= RELICS.velvetRim.params.minImpact;
        softened = !pinned && hard && motion.rebound < motion.lightRebound;
        const normal = softened ? motion.rebound : motion.lightRebound;
        const rebound = pinned ? PHYSICS.restitution : normal;
        // Only spend charges on fresh, scored bounces. A cooldown overlap,
        // pass-through, special socket or locked-rail pocket keeps its own response.
        skipped =
          disc.skips > 0 &&
          !hard &&
          !pinned &&
          tick >= disc.cooldownUntil[peg.id]! &&
          !partAt(peg.id) &&
          !hazard;
        if (skipped) disc.skips--;
        const impulse = skipped ? RELICS.skippingStone.params.speed - vn : -(1 + rebound) * vn;
        disc.vx += impulse * nx;
        disc.vy += impulse * ny;
        disc.vx += (rng.next() - 0.5) * PHYSICS.scatterSpeed;
      }
      if (tick >= disc.cooldownUntil[peg.id]!) {
        disc.cooldownUntil[peg.id] = tick + PHYSICS.rehitCooldownTicks;
        scoreContact(disc, peg, false, false, preVx, preVy, softened, skipped);
        if (capped || disc.spring || disc.warpedAt === tick) return;
      }
    }

    if (disc.vx * disc.vx + disc.vy * disc.vy < stallSpeed2) {
      if (++disc.stallTicks > PHYSICS.stallTicks) {
        disc.vx += (rng.next() < 0.5 ? -1 : 1) * PHYSICS.stallKickX;
        disc.vy -= PHYSICS.stallKickUp * gravityDir(disc);
        disc.stallTicks = 0;
      }
    } else {
      disc.stallTicks = 0;
    }

    const dir = gravityDir(disc);
    const arrived =
      dir > 0
        ? disc.y >= cab.binTop + PHYSICS.landingDepth
        : disc.y <= cab.topBins!.bottom - PHYSICS.landingDepth;
    if (!arrived) return;
    if (!disc.wrapped && binIndexAt(cab, disc.x) === cab.openColumn) wrap(disc);
    else land(disc);
  };

  // Launch.
  // The ordinary fan remains centred on the aim. A crit anchors its pair to the exact column.
  const mitosisExtra =
    input.crit && slotOf.has('goldNotchMitosis')
      ? input.relicRanks?.goldNotchMitosis === PLONK_RANK
        ? 2
        : RELICS.goldNotchMitosis.params.extraDiscs
      : 0;
  const count = Math.max(
    1,
    Math.min(
      RESOLUTION.maxLiveDiscs,
      Math.trunc(input.discs ?? 1) + Number(!!input.crit) + mitosisExtra,
    ),
  );
  const startY = launchYFor(primaryFace);
  const startVy = launchVyFor(primaryFace);
  const paired = input.crit && canLaunchRed && !input.dive;
  const spacing = input.launchSpacing ?? 2 * PHYSICS.hopperOffset;
  const towardCentre = input.x <= cab.width / 2 ? 1 : -1;
  for (let i = 0; i < count; i++) {
    // The primary keeps its loaded finish. Extra hopper and Mitosis chips fan inboard on its side.
    const slot = paired ? Math.max(0, i - 1) * towardCentre : i - (count - 1) / 2;
    const offset = 2 * slot * PHYSICS.hopperOffset;
    const vx = (rng.next() - 0.5) * PHYSICS.launchJitter + offset * PHYSICS.hopperSpeedPerOffset;
    const face = paired && i === 1 ? (primaryFace === 0 ? 1 : 0) : primaryFace;
    const x = input.x + slot * spacing;
    const disc = spawn(x, launchYFor(face), vx, launchVyFor(face), face);
    if (input.dive) startDive(disc, input.x, diveY + offset);
    ledger.push({
      kind: 'launch',
      dropAfter: liveTotal(),
      tick,
      discId: disc.id,
      x: disc.x,
      face: disc.face,
      ...(mitosisExtra && i >= Math.max(1, Math.trunc(input.discs ?? 1) + 1)
        ? { sourceRelic: 'goldNotchMitosis' as const }
        : {}),
      ...(paired && i < 2 ? { critPair: true as const } : {}),
      ...(input.dive ? { dive: true } : {}),
    });
  }
  // The gallery reads the launch on the launching face.
  const noHistory = memory.lastLaunchX === undefined;
  const opening = input.stageOpener ?? noHistory;
  readGallery(
    primaryFace,
    discs[0]!,
    wake(
      bookmark && {
        relic: 'bookmark',
        answer: () => {
          if (liveCount() >= RESOLUTION.maxLiveDiscs) return;
          const extra = spawn(
            bookmark.x,
            markY,
            (rng.next() - 0.5) * PHYSICS.launchJitter,
            launchVyFor(reversed),
            reversed,
          );
          ledger.push({
            kind: 'launch',
            dropAfter: liveTotal(),
            sourceRelic: 'bookmark',
            tick,
            discId: extra.id,
            x: extra.x,
            face: extra.face,
          });
          rewardCard('bookmark', extra, power('bookmark'), 0, 0, {
            targetPeg: bookmark.id,
            note: 'Extra launch',
          });
        },
      },
      !input.dive &&
        !config?.used?.allIn &&
        choice('allIn') > 0 && {
          relic: 'allIn',
          answer: (_, d) => {
            const stake = Math.min(choice('allIn'), limits.maxStake, startWallet);
            const payment = new Collector();
            earn(d, 'allIn', stake * boost.allIn.dollar);
            payment.addCash(-stake);
            payment.addMult(stake * power('allIn'));
            ledger.push({
              kind: 'relic',
              relic: 'allIn',
              tick,
              discId: d.id,
              structural: true,
              note: 'Stake $' + stake,
              ...commit(payment, d),
            });
          },
        },
      primaryFace === 1 && {
        relic: 'antipodeLauncher',
        answer: (_, disc) => {
          const reward = new Collector();
          reward.addChips(
            RELICS.antipodeLauncher.params.startChips +
              (input.relicRanks?.antipodeLauncher === PLONK_RANK
                ? RELICS.antipodeLauncher.params.plonkChips
                : 0),
          );
          relicEvent('antipodeLauncher', disc, reward);
        },
      },
      flippedByPendulum &&
        input.relicRanks?.pendulumDrop === PLONK_RANK && {
          relic: 'pendulumDrop',
          answer: (_, disc) => {
            const reward = new Collector();
            reward.addMult(RELICS.pendulumDrop.params.plonkMultMilli);
            relicEvent('pendulumDrop', disc, reward);
          },
        },
      mitosisExtra > 0 && {
        relic: 'goldNotchMitosis',
        answer: (_, disc) => {
          relicEvent('goldNotchMitosis', disc, new Collector());
          relicBonus('goldNotchMitosis', disc);
        },
      },
      opening && {
        relic: 'sidecar',
        answer: () => {
          const extra = sidecarCount(input.relicRanks?.sidecar);
          const lane = playWidth(cab) / cab.chutes;
          for (let i = 1; i <= extra && liveCount() < RESOLUTION.maxLiveDiscs; i++) {
            const x = Math.max(
              cab.railLeft + cab.discRadius,
              Math.min(cab.railRight - cab.discRadius, input.x + i * towardCentre * lane),
            );
            const rider = spawn(
              x,
              startY,
              (rng.next() - 0.5) * PHYSICS.launchJitter,
              startVy,
              primaryFace,
            );
            if (input.dive) startDive(rider, x, diveY);
            ledger.push({
              kind: 'launch',
              dropAfter: liveTotal(),
              sourceRelic: 'sidecar',
              tick,
              discId: rider.id,
              x: rider.x,
              face: rider.face,
              ...(input.dive ? { dive: true } : {}),
            });
            relicEvent('sidecar', rider, new Collector());
            relicBonus('sidecar', rider);
          }
        },
      },
      canLaunchRed && {
        relic: 'solarInversion',
        answer: () => {
          if (liveCount() >= RESOLUTION.maxLiveDiscs) return;
          const invFace: Face = primaryFace === 0 ? 1 : 0;
          const invX = Math.max(
            cab.railLeft + cab.discRadius * 2,
            Math.min(cab.railRight - cab.discRadius * 2, cab.width - input.x),
          );
          const inv = spawn(
            invX,
            launchYFor(invFace),
            (rng.next() - 0.5) * PHYSICS.launchJitter,
            launchVyFor(invFace),
            invFace,
          );
          if (input.dive) startDive(inv, invX, diveY);
          ledger.push({
            kind: 'launch',
            dropAfter: liveTotal(),
            sourceRelic: 'solarInversion',
            tick,
            discId: inv.id,
            x: inv.x,
            face: inv.face,
            ...(input.dive ? { dive: true } : {}),
          });
          const invReward = new Collector();
          if (input.relicRanks?.solarInversion === PLONK_RANK) {
            invReward.addChips(RELICS.solarInversion.params.plonkChips);
          }
          relicEvent('solarInversion', inv, invReward);
          relicBonus('solarInversion', inv);
        },
      },
      memory.lastLaunchX !== undefined && {
        relic: 'ghostReel',
        answer: () => {
          if (liveCount() >= RESOLUTION.maxLiveDiscs) return;
          const gx = Math.max(
            cab.railLeft + cab.discRadius * 2,
            Math.min(cab.railRight - cab.discRadius * 2, memory.lastLaunchX!),
          );
          const ghost = spawn(
            gx,
            startY,
            (rng.next() - 0.5) * PHYSICS.launchJitter,
            startVy,
            primaryFace,
          );
          if (input.dive) startDive(ghost, gx, diveY);
          ledger.push({
            kind: 'launch',
            dropAfter: liveTotal(),
            sourceRelic: 'ghostReel',
            tick,
            discId: ghost.id,
            x: ghost.x,
            face: ghost.face,
            ...(input.dive ? { dive: true } : {}),
          });
          const ghostReward = new Collector();
          if (input.relicRanks?.ghostReel === PLONK_RANK) {
            ghostReward.addMult(RELICS.ghostReel.params.plonkMultMilli);
          }
          relicEvent('ghostReel', ghost, ghostReward);
          relicBonus('ghostReel', ghost);
        },
      },
    ),
  );

  // Bookmark joins the launch group at its selected peg. Later IDs are forks, copies or returns.
  const launchGroupSize = discs.length;
  if (slotOf.has('glassCannon'))
    for (const d of discs) {
      const bonus = power('glassCannon');
      glass.set(d.id, bonus - mulMilli(bonus, limits.glassKeepMilli));
      readGallery(d.face, d, [
        {
          relic: 'glassCannon',
          answer: () => rewardCard('glassCannon', d, 0, power('glassCannon')),
        },
      ]);
    }

  // Equal-mass discs exchange the normal component of velocity. Solve in stable id order.
  const free = (d: Disc) => d.alive && !d.spring && !d.orbit && !d.diving;
  const diameter = 2 * cab.discRadius;
  function collide(a: Disc, b: Disc): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= diameter * diameter) return;
    const d = Math.sqrt(d2);
    const nx = d > 0 ? dx / d : 1;
    const ny = d > 0 ? dy / d : 0;
    const push = (diameter - d + PHYSICS.separationSlop) / 2;
    a.x -= push * nx;
    a.y -= push * ny;
    b.x += push * nx;
    b.y += push * ny;
    const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (relative >= 0) return;
    if (orbitPair?.includes(a) && orbitPair.includes(b)) {
      orbitPair = undefined;
      rewardCard('binaryStar', a, 0, limits.pullCollisionMult, 0, { partnerId: b.id, note: 'Met' });
      rewardCard('binaryStar', b, 0, limits.pullCollisionMult, 0, { partnerId: a.id, note: 'Met' });
    }
    const impulse = (-(1 + PHYSICS.discRestitution) * relative) / 2;
    a.vx -= impulse * nx;
    a.vy -= impulse * ny;
    b.vx += impulse * nx;
    b.vy += impulse * ny;
    const pairKey = `${a.id}:${b.id}`;
    if (tick >= (bellowsCooldown.get(pairKey) ?? 0)) {
      collisions++;
      bellowsCooldown.set(pairKey, tick + 12);
      for (const [id, p] of input.placements) {
        if (p === 'bellows') pegMemory[id] = (pegMemory[id] ?? 0) + 1;
      }
    }
    // Two discs meet: the gallery reads it the way the lower-numbered disc's face does.
    readGallery(
      a.face,
      a,
      wake(
        {
          relic: 'tradingPlaces',
          answer: () => {
            if (
              used.has('tradingPlaces') ||
              choice('tradingPlaces', 1) === 0 ||
              !b.alive ||
              negative(a) ||
              negative(b)
            )
              return;
            used.add('tradingPlaces');
            // Compare the two rounded, capped personal payouts, including the bump bonus.
            const bonus = power('tradingPlaces');
            const left = scores.get(a.id),
              right = scores.get(b.id);
            const pairValue = (ma: number, mb: number) =>
              settle({ chips: Math.min(TALLY_CAP.chips, left.chips + bonus), multMilli: ma }).raw +
              settle({ chips: Math.min(TALLY_CAP.chips, right.chips + bonus), multMilli: mb }).raw;
            const swap =
              pairValue(right.multMilli, left.multMilli) >
              pairValue(left.multMilli, right.multMilli);
            const delta = swap ? right.multMilli - left.multMilli : 0;
            if (swap) {
              glass.delete(a.id);
              glass.delete(b.id);
            }
            earn(a, 'tradingPlaces', boost.tradingPlaces.bump);
            earn(b, 'tradingPlaces', boost.tradingPlaces.bump);
            const note = swap ? 'Swapped' : 'Kept';
            rewardCard('tradingPlaces', a, bonus, delta, 0, {
              partnerId: b.id,
              structural: true,
              note,
            });
            rewardCard('tradingPlaces', b, bonus, -delta, 0, {
              partnerId: a.id,
              structural: true,
              note,
            });
          },
        },
        {
          relic: 'hotPotato',
          answer: () => {
            if (used.has('hotPotato') || tick < passTick || !b.alive || negative(a) || negative(b))
              return;
            if (holder === undefined)
              holder = settle(scores.get(a.id)).raw <= settle(scores.get(b.id)).raw ? a.id : b.id;
            else if (holder === a.id) holder = b.id;
            else if (holder === b.id) holder = a.id;
            else return;
            passTick = tick + limits.tokenTicks;
            rewardCard('hotPotato', discs[holder]!, 0, 0, 0, { note: 'Token', structural: true });
          },
        },
        {
          relic: 'billiardResonance',
          answer: () => {
            const key = `${a.id}:${b.id}`;
            if (tick < (billiardCooldown.get(key) ?? 0)) return;
            billiardCooldown.set(key, tick + RELICS.billiardResonance.params.cooldownTicks);
            const reward = new Collector();
            reward.addChips(RELICS.billiardResonance.params.chips);
            reward.addMult(RELICS.billiardResonance.params.multMilli);
            if (input.relicRanks?.billiardResonance === PLONK_RANK) reward.mulMult(1150);
            relicEvent('billiardResonance', a, reward);
            relicBonus('billiardResonance', a);
          },
        },
        a.face !== b.face &&
          a.purpleAt === undefined &&
          b.purpleAt === undefined && {
            relic: 'violetFusion',
            answer: () => {
              a.x = (a.x + b.x) / 2;
              a.y = (a.y + b.y) / 2;
              a.vx = (a.vx + b.vx) * 0.6;
              a.vy = (a.vy + b.vy) * 0.6;
              a.purpleAt = tick;
              b.alive = false;
              if (holder === b.id) holder = a.id;
              // The threshold can be crossed earlier in this same collision.
              // The queued pulses belong to the surviving account after fusion.
              if (nova?.disc === b) nova.disc = a;
              if (linked?.includes(a) || linked?.includes(b)) linked = undefined;
              if (orbitPair?.includes(a) || orbitPair?.includes(b)) orbitPair = undefined;
              glass.delete(a.id);
              glass.delete(b.id);
              // The purple chip inherits both routes, but a pair bonus
              // already awarded to each partner applies to their sum once.
              for (const [id, amount] of b.bonuses ?? []) {
                if (id === 'turnabout') continue;
                if (
                  (id === 'tradingPlaces' || id === 'quantumEntanglement' || id === 'binaryStar') &&
                  a.bonuses?.has(id)
                )
                  continue;
                earn(a, id, amount);
              }
              for (const [part, value] of b.pegBonuses ?? []) {
                if (isGuardPeg(part) && a.pegBonuses?.has(part)) continue;
                earnPeg(a, part, value.pegId, value.amount);
              }
              if (b.novaBursts) (a.novaBursts ??= []).push(...b.novaBursts);
              if (b.aegis !== undefined) a.aegis ??= b.aegis;
              for (const hazard of b.reversed ?? []) {
                if (a.reversed?.has(hazard)) continue;
                (a.reversed ??= new Set()).add(hazard);
                earn(a, 'turnabout', turnaboutRate(input.relicRanks?.turnabout));
              }
              for (const peg of b.passages ?? []) (a.passages ??= new Set()).add(peg);
              for (const peg of b.paintedHits ?? []) (a.paintedHits ??= new Set()).add(peg);
              scores.fuse(a.id, b.id);
              const reward = new Collector();
              reward.addChips(RELICS.violetFusion.params.chips);
              reward.addMult(RELICS.violetFusion.params.multMilli);
              ledger.push({
                kind: 'relic',
                relic: 'violetFusion',
                tick,
                discId: a.id,
                fusion: { otherId: b.id, face: a.face, x: a.x, y: a.y },
                ...commit(reward, a, false),
              });
              relicBonus('violetFusion', a);
            },
          },
      ),
    );
  }

  function releaseNova() {
    if (!nova || capped) return;
    const { disc, x, y } = nova;
    nova = undefined;
    const dist = (p: Peg) => (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    const near = pegs
      .filter((p) => partAt(p.id) && !hazardAt[p.id] && !house.spentInk(p.id))
      .sort((a, b) => dist(a) - dist(b) || a.id - b.id)
      .slice(0, 2);
    if (!near.length) return;
    earn(disc, 'supernova', near.length * boost.supernova.special);
    rewardCard('supernova', disc, 0, 0, 0, { note: 'Pulse ×' + near.length, structural: true });
    for (const p of near) pulse(disc, p, power('supernova'), [p], 'supernova');
  }
  const trackInfo = (d: Disc) => ({
    discId: d.id,
    startTick: d.startTick,
    ...(design(d) ? { special: design(d)!, marks: d.marks } : {}),
    ...(d.bankChanges.length ? { bankChanges: d.bankChanges } : {}),
    ...(d.groundedAt !== undefined ? { groundedAt: d.groundedAt } : {}),
    ...(d.purpleAt !== undefined ? { purpleAt: d.purpleAt } : {}),
    ...(d.negaSpans.length ? { negadisc: d.negaSpans } : {}),
  });
  const buffers: ReturnType<typeof trackBuffer>[] = [];

  // Run.
  if (nova) releaseNova();
  while (!capped && liveCount() > 0) {
    if (control && tick >= control.until) {
      const tracks =
        input.recordTracks === false
          ? []
          : discs.map((d) => {
              const samples = (buffers[d.id] ??= trackBuffer())(d);
              return { ...trackInfo(d), ...samples };
            });
      yield { ledger, tracks, ticks: tick };
      tilt = (PHYSICS.gravity * control.force) / MILLI;
    }
    tick++;
    if (tick > maxTicks) {
      capped = 'time';
      break;
    }
    if (slotOf.has('binaryStar') || slotOf.has('quantumEntanglement') || slotOf.has('hotPotato'))
      pairChips();
    const moving = discs.filter((disc) => disc.alive);
    let stepped = 0;
    for (const disc of moving) {
      const couldFlip = !disc.flipsLocked;
      step(disc);
      if (nova) releaseNova();
      if (couldFlip && disc.flipsLocked && disc.alive) {
        disc.vx =
          (disc.x < cab.width / 2 ? 1 : -1) * Math.max(Math.abs(disc.vx), PHYSICS.reboundSpeed);
        ledger.push({
          kind: 'loopRelease',
          tick,
          discId: disc.id,
          x: disc.x,
          y: disc.y,
          face: disc.face,
        });
      }
      stepped++;
      if (capped) break;
    }
    for (let i = 0; i < stepped; i++) {
      const disc = moving[i]!;
      if (free(disc)) {
        for (let j = i + 1; j < stepped; j++) {
          const other = moving[j]!;
          if (free(other)) collide(disc, other);
          if (nova) releaseNova();
        }
      }
      record(disc);
    }
  }

  if (capped) {
    ledger.push({ kind: 'cap', tick, reason: capped });
    for (const disc of discs) {
      if (!disc.alive) continue;
      land(disc);
      record(disc);
    }
  }

  if (slotOf.has('kingmaker')) {
    let winner = 0;
    for (const [id, score] of scores.accounts)
      if (settle(score).raw > settle(scores.get(winner)).raw) winner = id;
    const reward = new Collector();
    const params = RELICS.kingmaker.params;
    const factor =
      input.relicRanks?.kingmaker === PLONK_RANK ? params.plonkFactorMilli : params.factorMilli;
    landingFactor(reward, discs[winner]!, factor);
    relicEvent('kingmaker', discs[winner]!, reward, true);
    relicBonus('kingmaker', discs[winner]!);
  }
  const discScores = Array.from(scores.accounts, ([discId, score]) => ({
    discId,
    ...score,
    points: settle(score).raw,
  }));
  global = true;

  // Minimalist: every stamped peg no disc touched multiplies the drop.
  for (const [pegId, stamp] of input.stamps ?? []) {
    if (stamp !== 'minimalist' || touched.has(pegId) || hazardAt[pegId] || pegId >= pegs.length)
      continue;
    const collector = new Collector();
    collector.mulMult(STAMPS.minimalist.params.factorMilli);
    ledger.push({
      kind: 'stamp',
      tick,
      discId: discs[0]!.id,
      pegId,
      stamp,
      ...commit(collector, discs[0]!, true),
    });
    bonus(stamp, stampRanks.get(pegId), discs[0]!);
  }

  // Parts that change between drops (growing, cooling, burning down), and those used up.
  const spent = new Set(shattered);
  for (const [pegId, part] of input.placements) {
    const afterDrop = behaviourAt(pegId, part).afterDrop;
    if (!afterDrop || spent.has(pegId)) continue;
    const next = afterDrop({
      memory: pegMemory[pegId] ?? 0,
      hit: partPegsHit.has(pegId),
      slabs: slabsLanded,
      crossings: physicalCrossings,
    });
    pegMemory[pegId] = next.memory;
    if (next.spent) spent.add(pegId);
  }
  for (const pegId of spent) delete pegMemory[pegId];

  if (slotOf.has('tallyStick') && !physicalCrossings) tallyNotches = Math.max(0, tallyNotches - 1);
  const tax = mods.taxMilli(physicalCrossings);

  // Settlement: each card's edition, read the way the last chip to land reads the gallery.
  // Echo and Minimalist read only the card's own scored events.
  const scoreEdition = (relic: RelicId, disc: Disc): void => {
    const stamp = input.cardStamps?.[relic];
    if (!stamp || stamp === 'nonEuclidean') return;
    const reward = new Collector();
    if (stamp === 'fractal' || stamp === 'minimalist') {
      let first: Scored | undefined;
      for (const e of ledger) {
        if (
          e.kind === 'relic' &&
          e.relic === relic &&
          !e.structural &&
          !e.cardStamp &&
          (e.ops.length || e.cash || e.payoutFactor)
        ) {
          first = e;
          break;
        }
        if ('credits' in e && e.credits?.some((c) => c.relic === relic)) {
          first = {
            ops: e.credits.filter((c) => c.relic === relic).map((c) => c.op),
            cash: 0,
            after: e.after,
          };
          break;
        }
      }
      if (stamp === 'fractal' && first) {
        reward.payoutFactor = first.payoutFactor ?? 0;
        reward.ops.push(...first.ops);
        reward.addCash(first.cash);
      } else if (stamp === 'minimalist' && !first)
        reward.mulMult(STAMPS.minimalist.params.factorMilli);
    } else if (stamp === 'euclidean') reward.addChips(STAMPS.euclidean.params.chips);
    else if (stamp === 'surreal') reward.addMult(STAMPS.surreal.params.multMilli);
    else if (stamp === 'abstract') reward.mulMult(STAMPS.abstract.params.factorMilli);
    else if (stamp === 'renaissance') reward.addCash(STAMPS.renaissance.params.cash);
    if (!reward.empty)
      ledger.push({
        kind: 'relic',
        cardStamp: stamp,
        relic,
        tick,
        discId: disc.id,
        ...commit(reward, disc, true),
      });
  };
  const galtonCloses = (disc: Disc): void => {
    const reward = new Collector();
    reward.mulMult(
      Math.min(galtonCenterChips, RELICS.savantGalton.params.maxClosingFactor) * MILLI,
    );
    relicEvent('savantGalton', disc, reward, true, { galtonClosing: true });
  };
  /** Galton's closing multiplier goes before his own edition, so Fractal repeats it. */
  const readSettlement = (closes: boolean): void =>
    readGallery(
      lastLandFace,
      discs[0]!,
      activeRelics.flatMap((relic): Call[] => {
        const edition = input.cardStamps?.[relic];
        const scores = !!edition && edition !== 'nonEuclidean';
        if (relic === 'savantGalton' && closes)
          return [
            {
              relic,
              answer: (_, disc) => {
                galtonCloses(disc);
                scoreEdition(relic, disc);
              },
            },
          ];
        return scores ? [{ relic, answer: (_, disc) => scoreEdition(relic, disc) }] : [];
      }),
    );
  const resolveVisitor = () => {
    const plan = input.encounter;
    if (!plan?.visitor || input.dive) return;
    const { factor, cash } = verdict(plan, ledger, tally, input.bid, discScores);
    if (factor === MILLI && !cash) return;
    const reward = new Collector();
    if (factor !== MILLI) reward.mulMult(factor);
    reward.addCash(cash);
    ledger.push({
      kind: 'verdict',
      label: VISITORS[plan.visitor].name,
      tick,
      discId: discs[0]!.id,
      ...commit(reward, discs[0]!, true),
    });
  };
  let closes = false;
  if (input.galtonRound && galtonCenterChips > 1 && slotOf.has('savantGalton')) {
    closes = !!input.lastDrop;
    // Banking the score alone may leave a Hard Closing in progress.
    if (
      !closes &&
      !input.dive &&
      (!closingColumns || closingColumns.length >= HARD_CLOSING_COLUMNS)
    ) {
      // Galton closes a drop that clears the quota without him: read the settlement once
      // without his multiplier (a dormant Minimalist edition included), then put everything back.
      const mark = { tally, cashEarned, length: ledger.length };
      readSettlement(false);
      resolveVisitor();
      closes = settle(tally, tax).payout >= input.galtonRound.pointsToClear;
      tally = mark.tally;
      cashEarned = mark.cashEarned;
      ledger.length = mark.length;
    }
  }
  readSettlement(closes);
  resolveVisitor();
  const settlement = settle(tally, tax);
  ledger.push({
    kind: 'settle',
    tick,
    physicalCrossings,
    read: readStep(lastLandFace),
    ...settlement,
  });

  const tracks: DiscTrack[] =
    input.recordTracks === false
      ? []
      : discs.map((d) => ({
          ...trackInfo(d),
          xs: Float32Array.from(d.xs),
          ys: Float32Array.from(d.ys),
          faces: Uint8Array.from(d.faces),
        }));

  return {
    ledger,
    ...(input.galtonRound && { galtonCenterChips }),
    ...(closingColumns && { closingColumns }),
    tracks,
    settlement,
    memory: {
      ...(Object.keys(house.stacks).length ? { hazardStacks: house.stacks } : {}),
      ...(Object.keys(jackpots).length ? { jackpots } : {}),
      ...(stencilPrint && { stencilPrint }),
      ...(Object.keys(coats).length && { coats }),
      ...((bank.chips || bank.multMilli) && { pressBank: bank }),
      ...(Object.keys(painted).length ? { painted } : {}),
      pegs: pegMemory,
      grounded,
      lastSlab,
      lit: [...lit],
      dropParity: nextDropParity,
      lastLaunchX: input.x,
      ...(magnetCash > 0 && { magnetCash }),
      ...(gallery.includes('tallyStick') && tallyNotches > 0 ? { tallyNotches } : {}),
      ...(Object.keys(columnLandings).length ? { columnLandings } : {}),
      ...(Object.keys(rowLedgerHits).length ? { rowLedgerHits } : {}),
      ...(Object.keys(columnLedgerHits).length ? { columnLedgerHits } : {}),
    },
    finalTally: tally,
    discScores,
    cashEarned,
    spent: [...spent].sort((a, b) => a - b),
    ticks: tick,
    stats: {
      discs: discs.length,
      contacts,
      collisions,
      sharedContacts,
      physicalCrossings,
      gateFlips,
      partsHit: partPegsHit.size,
      landedTop,
      landedBottom,
    },
  };
}
