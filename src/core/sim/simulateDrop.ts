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
import type { PartId } from '../content/parts.ts';
import { PHYSICS } from '../content/physics.ts';
import type { RelicId } from '../content/relics.ts';
import { CENTRE_BIN_CROSSING_BONUS, RESOLUTION } from '../content/rules.ts';
import type { BinRow, DiscTrack, DropResult, Face, LedgerEvent, Scored } from '../events.ts';
import { mulMilli } from '../fixed.ts';
import { createRng } from '../rng.ts';
import type { ContactContext, DiscFacts, PulseContext, RelicContext } from '../rules/contexts.ts';
import { buildModifiers, type RelicHook } from '../rules/modifiers.ts';
import { PART_BEHAVIOURS } from '../rules/parts.ts';
import { applyOps, settle, START_TALLY, type ScoreOp, type Tally } from '../scoring.ts';

export interface DropInput {
  readonly cabinet: Cabinet;
  /** Peg id -> installed part. */
  readonly placements: ReadonlyMap<number, PartId>;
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

  const ledger: LedgerEvent[] = [];
  const discs: Disc[] = [];
  let tally: Tally = START_TALLY;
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

  const commit = (collector: Collector): Scored => {
    tally = applyOps(tally, collector.ops);
    cashEarned += collector.cash;
    return { ops: collector.ops, cash: collector.cash, after: tally };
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
          ...commit(collector),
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
    ledger.push({
      kind: 'bin',
      tick,
      discId: disc.id,
      row,
      bin: index,
      face: disc.face,
      ...commit(collector),
    });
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
    collector.addChips(mods.base.seamChips);
    collector.addMult(mods.base.seamMultMilli);
    ledger.push({
      kind: 'cross',
      tick,
      discId: disc.id,
      from,
      y: disc.y,
      face: disc.face,
      ...commit(collector),
    });
  };

  const pulse = (disc: Disc, source: Peg, strengthMilli: number): void => {
    for (const peg of neighbours[source.id]!) {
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
        ...commit(collector),
      });
    }
  };

  const scoreContact = (disc: Disc, peg: Peg, passed = false): void => {
    contacts++;
    const part = input.placements.get(peg.id) ?? null;
    const faceAtContact = disc.face;
    const collector = new Collector();
    const markers: LedgerEvent[] = [];
    const pulses: number[] = [];
    let twinRequested = false;

    if (part) {
      partPegsHit.add(peg.id);
      const ctx: ContactContext = {
        cabinet: cab,
        disc: facts(disc),
        peg,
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
      PART_BEHAVIOURS[part].onContact(ctx);
    } else if (disc.face === 0) {
      collector.addChips(mods.base.plainCobaltChips);
    } else {
      collector.addMult(mods.base.plainVermilionMultMilli);
    }

    ledger.push({
      kind: 'contact',
      tick,
      discId: disc.id,
      pegId: peg.id,
      part,
      face: faceAtContact,
      passed,
      ...commit(collector),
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

  const step = (disc: Disc): void => {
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
      if (openTo[peg.id] === disc.face) {
        // An open peg: the disc passes straight through and scores once on the way in.
        if (disc.passing[peg.id]) continue;
        disc.passing[peg.id] = 1;
        disc.cooldownUntil[peg.id] = tick + PHYSICS.rehitCooldownTicks;
        scoreContact(disc, peg, true);
        if (capped) return;
        continue;
      }
      disc.passing[peg.id] = 0;
      if (d2 <= 1e-6) continue;
      const dist = Math.sqrt(d2);
      const nx = dx / dist;
      const ny = dy / dist;
      disc.x = peg.x + nx * (minDist + PHYSICS.separationSlop);
      disc.y = peg.y + ny * (minDist + PHYSICS.separationSlop);
      const vn = disc.vx * nx + disc.vy * ny;
      if (vn < 0) {
        disc.vx -= (1 + PHYSICS.restitution) * vn * nx;
        disc.vy -= (1 + PHYSICS.restitution) * vn * ny;
        disc.vx += (rng.next() - 0.5) * PHYSICS.scatterSpeed;
      }
      if (tick >= disc.cooldownUntil[peg.id]!) {
        disc.cooldownUntil[peg.id] = tick + PHYSICS.rehitCooldownTicks;
        scoreContact(disc, peg);
        if (capped) return;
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
    ledger.push({ kind: 'launch', tick, discId: disc.id, x: disc.x, face: disc.face });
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
    xs: Float32Array.from(d.xs),
    ys: Float32Array.from(d.ys),
    faces: Uint8Array.from(d.faces),
  }));

  return {
    ledger,
    tracks,
    settlement,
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
