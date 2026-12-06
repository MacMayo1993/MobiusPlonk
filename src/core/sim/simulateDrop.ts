/**
 * Runs one drop to completion and returns its ledger, disc paths and settlement.
 * Deterministic: the same input always gives the same result, on every engine.
 * See docs/architecture.md §4.4.
 */

import {
  binIndexAt,
  buildPegs,
  seamExit,
  type BinSpec,
  type Cabinet,
  type Peg,
  type Side,
} from '../cabinet.ts';
import type { RoundRuleId } from '../content/contract.ts';
import { HAZARDS, type HazardId } from '../content/hazards.ts';
import { DISCS, type DiscId } from '../content/discs.ts';
import { EMPTY_BOARD, type BoardMemory } from '../run/state.ts';
import { PARTS, PART_IDS, type PartId } from '../content/parts.ts';
import { PHYSICS } from '../content/physics.ts';
import { RELICS, type RelicId } from '../content/relics.ts';
import { CENTRE_BIN_CROSSING_BONUS, RESOLUTION } from '../content/rules.ts';
import type { BinRow, DiscTrack, DropResult, Face, LedgerEvent, Scored } from '../events.ts';
import { defaultFacing, FACING_VECTORS, type Facing } from '../facing.ts';
import { mulMilli } from '../fixed.ts';
import { createRng } from '../rng.ts';
import type { ContactContext, DiscFacts, PulseContext, RelicContext } from '../rules/contexts.ts';
import { HAZARD_BEHAVIOURS } from '../rules/hazards.ts';
import { buildModifiers, type RelicHook } from '../rules/modifiers.ts';
import { PART_BEHAVIOURS, type FieldSpec, type SlingshotSpec } from '../rules/parts.ts';
import { applyOps, darken, settle, START_TALLY, type ScoreOp, type DropTally } from '../scoring.ts';

export interface DropInput {
  readonly memory?: BoardMemory;
  readonly special?: DiscId | null;
  readonly cabinet: Cabinet;
  /** Peg id -> installed part. */
  readonly placements: ReadonlyMap<number, PartId>;
  /** Peg id -> the way a Vane Magnet points. A magnet missing here takes its default. */
  readonly facing?: ReadonlyMap<number, Facing>;
  /** Peg id -> a hazard the house planted. Hazards only stand on pegs without a part. */
  readonly hazards?: ReadonlyMap<number, HazardId>;
  /** A negadisc: every disc dives through the twist before it plays (PHYSICS.dive). */
  readonly dive?: boolean;
  /** Owned relics in purchase order. */
  readonly relics?: readonly RelicId[];
  readonly roundRule?: RoundRuleId | null;
  /** Launch point on the launch line, in cabinet units (`chuteX`, or the Contract's meter). */
  readonly x: number;
  /** Discs launched side by side (Twin Hopper, a crit on the drop meter). Default 1. */
  readonly discs?: number;
  /** From the drop or practice stream (core/rng.ts deriveSeed). */
  readonly seed: number;
  /** Run cash before the drop (Ledger Peg reads it). */
  readonly wallet?: number;
  readonly roundsCleared?: number;
}

interface Disc {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: Face;
  physicalCrossings: number;
  gateFlips: number;
  stallTicks: number;
  alive: boolean;
  /** Diving to a rail (a negadisc): straight along its velocity, touching nothing. */
  diving: boolean;
  /**
   * A Rift's negadisc is dark until this tick: from the eject, through the dive, and for
   * HAZARDS.rift negaTicks after it comes back in. -1 when it has never been dark.
   */
  darkUntil: number;
  /** Each dark spell, for playback. */
  readonly negaSpans: { from: number; until: number }[];
  groundedAt?: number;
  bankChanges: { tick: number; active: boolean }[];
  spring: { peg: Peg; release: number } | null;
  bankContacts: number;
  washerPeg: number | null;
  hits: number;
  copied: readonly ScoreOp[] | null;
  marks: { tick: number; value: number }[];
  /** While a Black Hole holds the disc: the hole, ticks left and the turning sense. */
  orbit: { peg: Peg; ticksLeft: number; sense: 1 | -1; spec: SlingshotSpec } | null;
  /** Black Holes and Rifts that released this disc. Their fields cannot capture it again. */
  readonly slungBy: Set<number>;
  /** Per peg: first tick a new scoring contact is allowed. */
  readonly cooldownUntil: Int32Array;
  /** Per peg: 1 while the disc is passing through an open peg, so a pass scores once. */
  readonly passing: Uint8Array;
  /** Stitch row -> charged socket and crossings at charge time. */
  readonly stitchCharges: Map<number, { pegId: number; crossings: number }>;
  readonly stitchReleased: Set<number>;
  readonly startTick: number;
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
    const pegs = buildPegs(cabinet);
    const r2 = RESOLUTION.adjacencyRadius * RESOLUTION.adjacencyRadius;
    const neighbours = pegs.map((a) =>
      pegs.filter((b) => {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        return b.id !== a.id && dx * dx + dy * dy < r2;
      }),
    );
    cached = { pegs, neighbours };
    cabinetCache.set(cabinet, cached);
  }
  return cached;
}

/** Collects one event's score operations and cash. */
class Collector {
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
    return this.ops.length === 0 && this.cash === 0;
  }
}

export function simulateDrop(input: DropInput): DropResult {
  const cab = input.cabinet;
  if (cab.gravityFollowsFace && !cab.topBins) {
    throw new Error(`Cabinet ${cab.id}: gravityFollowsFace needs topBins`);
  }
  const { pegs, neighbours } = cacheFor(cab);
  const mods = buildModifiers(input.relics ?? [], input.roundRule ?? null);
  const rng = createRng(input.seed);
  const dt = 1 / PHYSICS.tickHz;
  const maxTicks = RESOLUTION.maxDropSeconds * PHYSICS.tickHz;
  const minDist = cab.discRadius + cab.pegRadius;
  const minDist2 = minDist * minDist;
  const stallSpeed2 = PHYSICS.stallSpeed * PHYSICS.stallSpeed;
  const startWallet = input.wallet ?? 0;
  const roundsCleared = input.roundsCleared ?? 0;

  const memory = input.memory ?? EMPTY_BOARD;
  const pegMemory = { ...memory.pegs };
  let grounded = memory.grounded;
  let groundDisc: number | null = null;
  let lastSlab = memory.lastSlab;
  const lit = new Set(memory.lit);
  const target = lastSlab === null ? null : 2 * cab.bins.length - 1 - lastSlab;
  let mirrored = false;
  let ordinaryRows = 0;
  const has = (id: RelicId) => input.relics?.includes(id) === true;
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
  let tally: DropTally = START_TALLY;
  let cashEarned = 0;
  let tick = 0;
  let contacts = 0;
  let physicalCrossings = 0;
  let gateFlips = 0;
  let landedTop = 0;
  let landedBottom = 0;
  let capped: 'contacts' | 'time' | null = null;
  const usedPrisms = new Set<number>();
  // Per peg, the face that passes through it (One-Sided Peg), or -1 for a solid peg.
  const openTo = new Int8Array(pegs.length).fill(-1);
  for (const [pegId, part] of input.placements) {
    const face = PART_BEHAVIOURS[part].openTo;
    if (face !== undefined && pegId < pegs.length) openTo[pegId] = face;
  }
  const partPegsHit = new Set<number>();
  // Per peg: the hazard on it, its arrow (a Vane Magnet), and its slingshot (a Black Hole).
  const hazardAt: (HazardId | undefined)[] = pegs.map((peg) =>
    input.placements.has(peg.id) ? undefined : input.hazards?.get(peg.id),
  );
  const facingAt = pegs.map((peg) =>
    input.placements.get(peg.id) === 'vaneMagnet'
      ? FACING_VECTORS[input.facing?.get(peg.id) ?? defaultFacing(cab, peg)]!
      : NO_FACING,
  );
  const slingAt = pegs.map((peg) => {
    const part = input.placements.get(peg.id);
    return part ? PART_BEHAVIOURS[part].slingshot : undefined;
  });
  const fields: Field[] = [];
  for (const peg of pegs) {
    const part = input.placements.get(peg.id);
    const hazard = hazardAt[peg.id];
    const spec = part ? PART_BEHAVIOURS[part].field : hazard && HAZARD_BEHAVIOURS[hazard].field;
    if (!spec) continue;
    const arrow = facingAt[peg.id]!;
    fields.push({ peg, spec, radius2: spec.radius * spec.radius, x: arrow.x, y: arrow.y });
  }

  const gravityDir = (disc: Disc): 1 | -1 => (cab.gravityFollowsFace && disc.face === 1 ? -1 : 1);

  const facts = (disc: Disc): DiscFacts => ({
    id: disc.id,
    face: disc.face,
    physicalCrossings: disc.physicalCrossings,
    gateFlips: disc.gateFlips,
    x: disc.x,
    y: disc.y,
    vx: disc.vx,
    vy: disc.vy,
    gravityDir: gravityDir(disc),
  });

  const commit = (collector: Collector, disc: Disc, ordinaryReward = false): Scored => {
    const ops =
      !ordinaryReward && negative(disc) && !input.dive ? collector.ops.map(darken) : collector.ops;
    tally = applyOps(tally, ops);
    if (mirrored) tally = { ...tally, mirrorFactor: RELICS.lookingGlass.params.factor };
    cashEarned += collector.cash;
    return { ops, cash: collector.cash, after: tally };
  };

  const record = (disc: Disc): void => {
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
      physicalCrossings: 0,
      gateFlips: 0,
      stallTicks: 0,
      alive: true,
      diving: false,
      darkUntil: -1,
      negaSpans: [],
      spring: null,
      bankContacts: 0,
      bankChanges: [],
      washerPeg: null,
      hits: 0,
      copied: null,
      marks: [],
      orbit: null,
      slungBy: new Set(),
      cooldownUntil: new Int32Array(pegs.length),
      passing: new Uint8Array(pegs.length),
      stitchCharges: new Map(),
      stitchReleased: new Set(),
      startTick: tick,
      xs: [],
      ys: [],
      faces: [],
    };
    discs.push(disc);
    record(disc);
    return disc;
  };

  const liveCount = (): number => discs.reduce((n, d) => n + (d.alive ? 1 : 0), 0);

  const runRelics = (hooks: readonly RelicHook[], disc: Disc): void => {
    for (const hook of hooks) {
      const collector = new Collector();
      const ctx: RelicContext = {
        disc: facts(disc),
        contacts,
        addChips: (n) => collector.addChips(n),
        addMult: (n) => collector.addMult(n),
        mulMult: (n) => collector.mulMult(n),
        addCash: (n) => collector.addCash(n),
      };
      hook.apply(ctx);
      if (!collector.empty) {
        ledger.push({
          kind: 'relic',
          tick,
          discId: disc.id,
          relic: hook.relic,
          ...commit(collector, disc),
        });
      }
    }
  };

  const land = (disc: Disc): void => {
    const row: BinRow = gravityDir(disc) > 0 ? 'bottom' : 'top';
    const bins: readonly BinSpec[] = row === 'bottom' ? cab.bins : cab.topBins!.bins;
    const index = binIndexAt(cab, disc.x);
    const bin = bins[index]!;
    const collector = new Collector();
    if (bin.effect.kind === 'mult') collector.mulMult(bin.effect.factorMilli);
    else if (bin.effect.kind === 'chips') collector.addChips(bin.effect.chips);
    else collector.addCash(bin.effect.cash);
    if (bin.centre && disc.physicalCrossings >= 1) {
      collector.addChips(CENTRE_BIN_CROSSING_BONUS.chips);
      collector.addMult(CENTRE_BIN_CROSSING_BONUS.multMilli);
    }
    if (disc.copied) collector.ops.push(...disc.copied);
    if (design(disc) === 'loadedDie') {
      const die = DISCS.loadedDie;
      const pips = 1 + (disc.hits % die.sides);
      collector.addChips(pips === die.sides ? die.jackpot : pips * die.perPip);
    }
    ledger.push({
      kind: 'bin',
      tick,
      discId: disc.id,
      row,
      bin: index,
      ...(disc.copied ? { copyStamp: true as const } : {}),
      face: disc.face,
      ...commit(collector, disc),
    });
    lastSlab = index + (row === 'top' ? cab.bins.length : 0);
    const oldRows = ordinaryRows;
    if (!negative(disc)) ordinaryRows |= row === 'top' ? 2 : 1;
    for (const relic of input.relics ?? []) {
      const reward = new Collector();
      if (relic === 'lookingGlass' && target === lastSlab && !mirrored) mirrored = true;
      else if (relic === 'fullHouse' && !lit.has(lastSlab)) {
        lit.add(lastSlab);
        if (lit.size !== RELICS.fullHouse.params.count) continue;
        reward.addChips(RELICS.fullHouse.params.chips);
        reward.addCash(RELICS.fullHouse.params.cash);
      } else if (relic === 'bookends' && oldRows !== 3 && ordinaryRows === 3) {
        reward.addMult(RELICS.bookends.params.mult);
      } else continue;
      ledger.push({
        kind: 'relic',
        relic,
        tick,
        discId: disc.id,
        ...commit(reward, disc, relic === 'fullHouse'),
      });
    }
    runRelics(mods.onLand, disc);
    disc.alive = false;
    if (row === 'top') landedTop++;
    else landedBottom++;
  };

  const cross = (disc: Disc, from: Side): void => {
    const exit = seamExit(cab, from, disc.y);
    disc.x =
      exit.side === 'right' ? cab.railRight - PHYSICS.seamInset : cab.railLeft + PHYSICS.seamInset;
    disc.y = exit.y;
    disc.face = disc.face === 0 ? 1 : 0;
    disc.physicalCrossings++;
    physicalCrossings++;
    const collector = new Collector();
    const cleanse = groundDisc === disc.id;
    if (cleanse) {
      disc.groundedAt = tick;
      darkenUntil(disc, tick);
      groundDisc = null;
    }
    const banked = disc.bankContacts > 0;
    if (banked) {
      collector.addChips(PARTS.bankShot.params.chips);
      disc.bankContacts = 0;
      disc.bankChanges.push({ tick, active: false });
    }
    collector.addChips(mods.base.seamChips);
    collector.addMult(mods.base.seamMultMilli);
    ledger.push({
      kind: 'cross',
      ...(design(disc)
        ? {
            special: design(disc)!,
            mark:
              disc.marks.at(-1)?.value ??
              (design(disc) === 'flywheel' ? 3 : design(disc) === 'loadedDie' ? 1 : 0),
          }
        : {}),
      ...(banked ? { bankShot: true as const } : {}),
      ...(cleanse || negative(disc) ? { negadisc: true as const } : {}),
      tick,
      discId: disc.id,
      from,
      y: disc.y,
      face: disc.face,
      ...commit(collector, disc),
    });
    if (cleanse)
      ledger.push({
        kind: 'relic',
        relic: 'groundingStrap',
        discId: disc.id,
        tick,
        ...commit(new Collector(), disc),
      });
  };

  const pulse = (disc: Disc, source: Peg, strengthMilli: number): void => {
    for (const peg of neighbours[source.id]!) {
      // A hazard has no points to give.
      if (hazardAt[peg.id]) continue;
      const part = input.placements.get(peg.id) ?? null;
      const collector = new Collector();
      const ctx: PulseContext = {
        disc: facts(disc),
        peg,
        strengthMilli,
        wallet: startWallet + cashEarned,
        roundsCleared,
        addChips: (n) => collector.addChips(n),
        addMult: (n) => collector.addMult(n),
        mulMult: (n) => collector.mulMult(n),
      };
      if (part) {
        PART_BEHAVIOURS[part].onPulse(ctx);
      } else if (disc.face === 0) {
        ctx.addChips(mulMilli(mods.base.plainCobaltChips, strengthMilli));
      } else {
        ctx.addMult(mulMilli(mods.base.plainVermilionMultMilli, strengthMilli));
      }
      ledger.push({
        kind: 'pulse',
        tick,
        discId: disc.id,
        sourcePegId: source.id,
        pegId: peg.id,
        part,
        strengthMilli,
        ...commit(collector, disc),
      });
    }
  };

  const scoreContact = (disc: Disc, peg: Peg, passed = false, captured = false): void => {
    contacts++;
    const part = input.placements.get(peg.id) ?? null;
    const hazard = hazardAt[peg.id] ?? null;
    const faceAtContact = disc.face;
    const collector = new Collector();
    const markers: LedgerEvent[] = [];
    const pulses: number[] = [];
    let twinRequested = false;
    const wasBanked = disc.bankContacts > 0;
    if (wasBanked) disc.bankContacts--;
    const oldMemory = pegMemory[peg.id];

    if (part || hazard) {
      if (part) partPegsHit.add(peg.id);
      const ctx: ContactContext = {
        cabinet: cab,
        disc: facts(disc),
        peg,
        captured,
        pegMemory: oldMemory ?? 0,
        setPegMemory(value) {
          pegMemory[peg.id] = value;
        },
        chargeBankShot() {
          disc.bankContacts = PARTS.bankShot.params.contacts;
        },
        holdSpring() {
          if (passed || disc.slungBy.has(peg.id)) return;
          disc.slungBy.add(peg.id);
          disc.spring = { peg, release: tick + PARTS.springCup.params.holdTicks };
          disc.x = peg.x;
          disc.y = peg.y;
          disc.vx = 0;
          disc.vy = 0;
        },
        facing: facingAt[peg.id]!,
        wallet: startWallet + cashEarned,
        roundsCleared,
        random: () => rng.next(),
        addChips: (n) => collector.addChips(n),
        addMult: (n) => collector.addMult(n),
        mulMult: (n) => collector.mulMult(n),
        addCash: (n) => collector.addCash(n),
        setVelocity: (vx, vy) => {
          disc.vx = vx;
          disc.vy = vy;
        },
        flipFace: () => {
          disc.face = disc.face === 0 ? 1 : 0;
          disc.gateFlips++;
          gateFlips++;
          markers.push({ kind: 'gateFlip', tick, discId: disc.id, pegId: peg.id, face: disc.face });
        },
        spawnTwin: () => {
          twinRequested = true;
        },
        pulseNeighbours: (strength) => {
          pulses.push(strength);
        },
        stitchCharge: () => {
          if (disc.stitchCharges.has(peg.row) || disc.stitchReleased.has(peg.row)) return;
          disc.stitchCharges.set(peg.row, { pegId: peg.id, crossings: disc.physicalCrossings });
          markers.push({ kind: 'stitchCharge', tick, discId: disc.id, pegId: peg.id });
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
      if (part) PART_BEHAVIOURS[part].onContact(ctx);
      else if (hazard) HAZARD_BEHAVIOURS[hazard].onContact(ctx);
    } else if (disc.face === 0) {
      collector.addChips(mods.base.plainCobaltChips);
    } else {
      collector.addMult(mods.base.plainVermilionMultMilli);
    }

    if (wasBanked !== disc.bankContacts > 0) disc.bankChanges.push({ tick, active: !wasBanked });
    const kind = design(disc);
    if (kind === 'carbonCopy' && !disc.copied && collector.ops.length) {
      disc.copied = [...collector.ops];
      disc.marks.push({ tick, value: part ? PART_IDS.indexOf(part) + 2 : 1 });
    }
    if (kind === 'flywheel' && disc.hits < DISCS.flywheel.charges) {
      disc.hits++;
      collector.addChips(DISCS.flywheel.chips);
      const direction = disc.vx === 0 ? (disc.x * 2 < cab.width ? -1 : 1) : Math.sign(disc.vx);
      disc.vx += direction * DISCS.flywheel.kick;
      disc.marks.push({ tick, value: DISCS.flywheel.charges - disc.hits });
    }
    ledger.push({
      kind: 'contact',
      tick,
      discId: disc.id,
      pegId: peg.id,
      part,
      ...(hazard ? { hazard } : {}),
      ...(disc.spring ? { held: true as const } : {}),
      ...(oldMemory !== pegMemory[peg.id] ? { pegMemory: pegMemory[peg.id]! } : {}),
      face: faceAtContact,
      passed,
      ...commit(collector, disc),
    });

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
        tick,
        discId: disc.id,
        twinId: twin.id,
        pegId: peg.id,
        twinFace: face,
      });
    }

    ledger.push(...markers);
    for (const strength of pulses) pulse(disc, peg, strength);
    runRelics(mods.afterContact, disc);

    if (contacts >= RESOLUTION.maxScoringContactsPerDrop) capped = 'contacts';
  };

  // A dive heads for the rail nearer the launch point, halfway between the two middle rows of
  // pegs: level with a row, it would come back in against that row's end peg and bounce
  // straight back out through the rail, again and again.
  const middle = (cab.rows.length - 2) >> 1;
  const diveY = (cab.rows[middle]!.y + cab.rows[middle + 1]!.y) / 2;
  function startDive(disc: Disc, originX: number, targetY: number): void {
    const rail = originX * 2 < cab.width ? cab.railLeft - 1 : cab.railRight + 1;
    const dx = rail - disc.x;
    const dy = targetY - disc.y;
    const length = Math.sqrt(dx * dx + dy * dy);
    disc.vx = (dx / length) * PHYSICS.dive.speed;
    disc.vy = (dy / length) * PHYSICS.dive.speed;
    disc.diving = true;
  }

  /** A negadisc's dive: straight on to the rail, then through the twist and back in. */
  const dive = (disc: Disc): void => {
    disc.x += disc.vx * dt;
    disc.y += disc.vy * dt;
    const from: Side | null =
      disc.x < cab.railLeft ? 'left' : disc.x > cab.railRight ? 'right' : null;
    if (!from) return;
    // A Rift's negadisc stays dark for a fixed spell from here, wherever the dive began, so the
    // distance to the rail never eats into it. The crossing back in is its first dark score.
    if (tick < disc.darkUntil) darkenUntil(disc, tick + HAZARDS.rift.params.negaTicks);
    cross(disc, from);
    disc.diving = false;
    // Leaving through the left rail brings it in at the right, heading inward (and vice versa).
    disc.vx = (from === 'left' ? -1 : 1) * PHYSICS.dive.exitSpeed;
    disc.vy = 0;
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

  /** Fields act before gravity: pushes along their arrow, pulls toward their peg. */
  const applyFields = (disc: Disc): void => {
    for (const field of fields) {
      const dx = disc.x - field.peg.x;
      const dy = disc.y - field.peg.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= field.radius2) continue;
      const d = Math.sqrt(d2);
      const a = field.spec.accel * (1 - d / field.spec.radius) * dt;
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

  const step = (disc: Disc): void => {
    if (disc.spring) {
      const { peg, release } = disc.spring;
      if (tick < release) return;
      disc.spring = null;
      const dir = gravityDir(disc);
      disc.y = peg.y - dir * (minDist + PHYSICS.separationSlop);
      disc.vx = 0;
      disc.vy = -dir * PARTS.springCup.params.speed;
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
    const g = gravityDir(disc);
    disc.vy += PHYSICS.gravity * g * dt;
    disc.vx *= PHYSICS.dampingPerTick;
    disc.x += disc.vx * dt;
    disc.y += disc.vy * dt;

    if (disc.x < cab.railLeft) cross(disc, 'left');
    else if (disc.x > cab.railRight) cross(disc, 'right');

    for (const peg of pegs) {
      const dx = disc.x - peg.x;
      const dy = disc.y - peg.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minDist2) {
        disc.passing[peg.id] = 0;
        continue;
      }
      const washer = design(disc) === 'washer' && disc.washerPeg === null && !hazardAt[peg.id];
      if (washer) disc.washerPeg = peg.id;
      if (
        washer ||
        (disc.washerPeg === peg.id && disc.passing[peg.id]) ||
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
      if (hazard && HAZARD_BEHAVIOURS[hazard].ejects) {
        if (disc.slungBy.has(peg.id)) continue;
        disc.x = peg.x;
        disc.y = peg.y;
        scoreContact(disc, peg);
        disc.slungBy.add(peg.id);
        // Dark through the dive; the spell's real length is set when it comes back in.
        darkenUntil(disc, Number.MAX_SAFE_INTEGER);
        if (!grounded && has('groundingStrap') && !input.dive) {
          grounded = true;
          groundDisc = disc.id;
        }
        disc.stallTicks = 0;
        startDive(disc, disc.x, diveY);
        ledger.push({ kind: 'eject', tick, discId: disc.id, pegId: peg.id });
        return;
      }
      if (d2 <= 1e-6) continue;
      const dist = Math.sqrt(d2);
      const nx = dx / dist;
      const ny = dy / dist;
      disc.x = peg.x + nx * (minDist + PHYSICS.separationSlop);
      disc.y = peg.y + ny * (minDist + PHYSICS.separationSlop);
      const vn = disc.vx * nx + disc.vy * ny;
      if (vn < 0) {
        if (design(disc) === 'loadedDie') {
          disc.hits++;
          disc.marks.push({ tick, value: 1 + (disc.hits % DISCS.loadedDie.sides) });
        }
        disc.vx -= (1 + PHYSICS.restitution) * vn * nx;
        disc.vy -= (1 + PHYSICS.restitution) * vn * ny;
        disc.vx += (rng.next() - 0.5) * PHYSICS.scatterSpeed;
      }
      if (tick >= disc.cooldownUntil[peg.id]!) {
        disc.cooldownUntil[peg.id] = tick + PHYSICS.rehitCooldownTicks;
        scoreContact(disc, peg);
        if (capped || disc.spring) return;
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
    if (dir > 0 && disc.y >= cab.binTop + PHYSICS.landingDepth) land(disc);
    else if (dir < 0 && disc.y <= cab.topBins!.bottom - PHYSICS.landingDepth) land(disc);
  };

  // Launch.
  // Several discs start side by side, `2 × hopperOffset` apart, centred on the launch point.
  const count = Math.max(1, Math.min(RESOLUTION.maxLiveDiscs, Math.trunc(input.discs ?? 1)));
  for (let i = 0; i < count; i++) {
    const offset = (2 * i - (count - 1)) * PHYSICS.hopperOffset;
    const vx = (rng.next() - 0.5) * PHYSICS.launchJitter + offset * PHYSICS.hopperSpeedPerOffset;
    const disc = spawn(input.x + offset, cab.launchY, vx, PHYSICS.launchSpeed, 0);
    if (input.dive) startDive(disc, input.x, diveY + offset);
    ledger.push({
      kind: 'launch',
      tick,
      discId: disc.id,
      x: disc.x,
      face: disc.face,
      ...(input.dive ? { dive: true } : {}),
    });
  }

  // Run.
  while (!capped && liveCount() > 0) {
    tick++;
    if (tick > maxTicks) {
      capped = 'time';
      break;
    }
    const current = discs.slice();
    for (const disc of current) {
      if (!disc.alive) continue;
      step(disc);
      record(disc);
      if (capped) break;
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

  const settlement = settle(tally, mods.taxMilli(physicalCrossings));
  ledger.push({ kind: 'settle', tick, physicalCrossings, ...settlement });

  const tracks: DiscTrack[] = discs.map((d) => ({
    discId: d.id,
    startTick: d.startTick,
    ...(design(d) ? { special: design(d)!, marks: d.marks } : {}),
    ...(d.bankChanges.length ? { bankChanges: d.bankChanges } : {}),
    ...(d.groundedAt !== undefined ? { groundedAt: d.groundedAt } : {}),
    ...(d.negaSpans.length ? { negadisc: d.negaSpans } : {}),
    xs: Float32Array.from(d.xs),
    ys: Float32Array.from(d.ys),
    faces: Uint8Array.from(d.faces),
  }));

  return {
    ledger,
    tracks,
    settlement,
    memory: { pegs: pegMemory, grounded, lastSlab, lit: [...lit] },
    finalTally: tally,
    cashEarned,
    ticks: tick,
    stats: {
      discs: discs.length,
      contacts,
      physicalCrossings,
      gateFlips,
      partsHit: partPegsHit.size,
      landedTop,
      landedBottom,
    },
  };
}
