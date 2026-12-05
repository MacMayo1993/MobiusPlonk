/**
 * What each part does on direct contact and when pulsed. Numbers come from content/parts.ts.
 * A pulsed part awards its base points only (GDD §6), scaled by pulse strength.
 */

import { PARTS, type PartId } from '../content/parts.ts';
import { RESOLUTION } from '../content/rules.ts';
import type { Face } from '../events.ts';
import { mulMilli } from '../fixed.ts';
import type { ContactContext, PulseContext } from './contexts.ts';

/**
 * A field acting on every disc within `radius` of the peg, every tick: an acceleration of
 * `accel` at the peg's centre, fading linearly to nothing at the edge. A push points along the
 * peg's facing; a pull points at the peg.
 */
export interface FieldSpec {
  readonly kind: 'push' | 'pull';
  readonly radius: number;
  readonly accel: number;
}

/** Reaching the peg catches the disc in an orbit and flings it out (once per disc and peg). */
export interface SlingshotSpec {
  readonly ticks: number;
  /** tan(θ/2) for the angle θ turned each tick: the rotation needs no trigonometry. */
  readonly halfTan: number;
  readonly speed: number;
}

export interface PartBehaviour {
  onContact(ctx: ContactContext): void;
  onPulse(ctx: PulseContext): void;
  /** Discs showing this face pass through the peg without bouncing; a pass scores once. */
  readonly openTo?: Face;
  readonly field?: FieldSpec;
  readonly slingshot?: SlingshotSpec;
}

const scaled = (value: number, ctx: PulseContext): number => mulMilli(value, ctx.strengthMilli);

/** Bells and Furnaces pulsed by a neighbour give a fixed fallback (GDD §6). */
const pulsedBellOrFurnace = (ctx: PulseContext): void => {
  ctx.addChips(scaled(RESOLUTION.pulsedBellOrFurnace.chips, ctx));
  ctx.addMult(scaled(RESOLUTION.pulsedBellOrFurnace.multMilli, ctx));
};

const { mint, furnace, seamMagnet, parityAmplifier, splitterPrism, brassBumper } = PARTS;
const { chiralBumper, inverterGate, oneSidedPeg, chainBell, ledgerPeg, scalingCore } = PARTS;
const { stitchPair, vaneMagnet, blackHole } = PARTS;

const openFace: Face = oneSidedPeg.params.openFace === 0 ? 0 : 1;

export const PART_BEHAVIOURS: Record<PartId, PartBehaviour> = {
  mint: {
    onContact(ctx) {
      ctx.addChips(mint.params.chips);
      if (ctx.disc.face === 0) ctx.addCash(mint.params.cobaltCash);
    },
    onPulse(ctx) {
      ctx.addChips(scaled(mint.params.chips, ctx));
    },
  },

  furnace: {
    onContact(ctx) {
      ctx.addMult(furnace.params.multMilli);
      if (ctx.disc.face === 1) ctx.pulseNeighbours(furnace.params.vermilionPulseStrengthMilli);
    },
    onPulse: pulsedBellOrFurnace,
  },

  seamMagnet: {
    onContact(ctx) {
      ctx.addMult(seamMagnet.params.multMilli);
      const { cabinet, disc } = ctx;
      const towardLeft = disc.x - cabinet.railLeft < cabinet.railRight - disc.x;
      const lift = seamMagnet.params.liftSpeed;
      // Always leave with at least a little speed against the disc's own gravity.
      const vy = disc.gravityDir > 0 ? Math.min(disc.vy, -lift) : Math.max(disc.vy, lift);
      ctx.setVelocity(towardLeft ? -seamMagnet.params.kickSpeed : seamMagnet.params.kickSpeed, vy);
    },
    onPulse(ctx) {
      ctx.addMult(scaled(seamMagnet.params.multMilli, ctx));
    },
  },

  parityAmplifier: {
    onContact(ctx) {
      const faceChanges = ctx.disc.physicalCrossings + ctx.disc.gateFlips;
      if (faceChanges >= 2) ctx.mulMult(parityAmplifier.params.twoFlipFactorMilli);
      else if (faceChanges === 1) ctx.mulMult(parityAmplifier.params.oneFlipFactorMilli);
      else ctx.addChips(parityAmplifier.params.noFlipChips);
    },
    onPulse(ctx) {
      // Base points only: never multiplies when pulsed.
      ctx.addChips(scaled(parityAmplifier.params.noFlipChips, ctx));
    },
  },

  splitterPrism: {
    onContact(ctx) {
      ctx.addChips(splitterPrism.params.chips);
      ctx.spawnTwin();
    },
    onPulse(ctx) {
      ctx.addChips(scaled(splitterPrism.params.chips, ctx));
    },
  },

  brassBumper: {
    onContact(ctx) {
      ctx.addChips(brassBumper.params.chips);
      const { disc } = ctx;
      const jitter = (ctx.random() - 0.5) * brassBumper.params.jitter;
      ctx.setVelocity(disc.vx + jitter, -disc.gravityDir * brassBumper.params.reboundSpeed);
    },
    onPulse(ctx) {
      ctx.addChips(scaled(brassBumper.params.chips, ctx));
    },
  },

  chiralBumper: {
    onContact(ctx) {
      ctx.addChips(chiralBumper.params.chips);
      const { disc } = ctx;
      // Handed: the same bumper sends a disc the other way once it has turned over.
      const kick = disc.face === 0 ? -chiralBumper.params.kickSpeed : chiralBumper.params.kickSpeed;
      const lift = chiralBumper.params.liftSpeed;
      // Always leave with at least a little speed against the disc's own gravity.
      const vy = disc.gravityDir > 0 ? Math.min(disc.vy, -lift) : Math.max(disc.vy, lift);
      ctx.setVelocity(kick, vy);
    },
    onPulse(ctx) {
      ctx.addChips(scaled(chiralBumper.params.chips, ctx));
    },
  },

  inverterGate: {
    onContact(ctx) {
      ctx.flipFace();
      ctx.addChips(inverterGate.params.chips);
      ctx.addMult(inverterGate.params.multMilli);
    },
    onPulse(ctx) {
      ctx.addChips(scaled(inverterGate.params.chips, ctx));
      ctx.addMult(scaled(inverterGate.params.multMilli, ctx));
    },
  },

  oneSidedPeg: {
    openTo: openFace,
    onContact(ctx) {
      // The open face passes through; the other bounces off.
      if (ctx.disc.face === openFace) ctx.addChips(oneSidedPeg.params.passChips);
      else ctx.addMult(oneSidedPeg.params.multMilli);
    },
    onPulse(ctx) {
      ctx.addMult(scaled(oneSidedPeg.params.multMilli, ctx));
    },
  },

  chainBell: {
    onContact(ctx) {
      ctx.addChips(chainBell.params.chips);
      ctx.pulseNeighbours(chainBell.params.pulseStrengthMilli);
    },
    onPulse: pulsedBellOrFurnace,
  },

  ledgerPeg: {
    onContact(ctx) {
      ctx.addChips(ledgerPeg.params.chipsPerCash * ctx.wallet);
      ctx.addCash(ledgerPeg.params.cash);
    },
    onPulse(ctx) {
      ctx.addChips(scaled(ledgerPeg.params.chipsPerCash * ctx.wallet, ctx));
    },
  },

  scalingCore: {
    onContact(ctx) {
      const p = scalingCore.params;
      ctx.addChips(p.chips + p.chipsPerClearedRound * ctx.roundsCleared);
      ctx.addMult(p.multMilli);
    },
    onPulse(ctx) {
      const p = scalingCore.params;
      ctx.addChips(scaled(p.chips + p.chipsPerClearedRound * ctx.roundsCleared, ctx));
      ctx.addMult(scaled(p.multMilli, ctx));
    },
  },

  stitchPair: {
    onContact(ctx) {
      if (ctx.disc.face === 0) {
        ctx.stitchCharge();
      } else if (ctx.stitchRelease()) {
        ctx.addChips(stitchPair.params.chips);
        ctx.addMult(stitchPair.params.multMilli);
      }
    },
    onPulse() {
      // A socket has no base points.
    },
  },

  vaneMagnet: {
    field: {
      kind: 'push',
      radius: vaneMagnet.params.fieldRadius,
      accel: vaneMagnet.params.pushAccel,
    },
    onContact(ctx) {
      ctx.addChips(vaneMagnet.params.chips);
      const kick = vaneMagnet.params.kickSpeed;
      ctx.setVelocity(ctx.facing.x * kick, ctx.facing.y * kick);
    },
    onPulse(ctx) {
      ctx.addChips(scaled(vaneMagnet.params.chips, ctx));
    },
  },

  turnstile: {
    onContact(ctx) {
      const right = ctx.pegMemory === 1;
      ctx.setVelocity((right ? 1 : -1) * PARTS.turnstile.params.speed, ctx.disc.vy);
      ctx.setPegMemory(right ? 0 : 1);
    },
    onPulse() {},
  },
  springCup: {
    onContact(ctx) {
      ctx.holdSpring();
    },
    onPulse() {},
  },
  escrowPeg: {
    onContact(ctx) {
      const sign = ctx.disc.face === 0 ? 1 : -1;
      const pot = Math.abs(ctx.pegMemory) + PARTS.escrowPeg.params.chips;
      if (ctx.pegMemory * sign < 0) {
        ctx.addChips(pot);
        ctx.setPegMemory(0);
      } else ctx.setPegMemory(sign * pot);
    },
    onPulse() {},
  },
  bankShot: {
    onContact(ctx) {
      ctx.chargeBankShot();
    },
    onPulse() {},
  },
  blackHole: {
    field: {
      kind: 'pull',
      radius: blackHole.params.fieldRadius,
      accel: blackHole.params.pullAccel,
    },
    slingshot: {
      ticks: blackHole.params.orbitTicks,
      halfTan: blackHole.params.orbitHalfTan,
      speed: blackHole.params.flingSpeed,
    },
    onContact(ctx) {
      if (ctx.captured) ctx.addMult(blackHole.params.multMilli);
      else ctx.addChips(blackHole.params.touchChips);
    },
    onPulse(ctx) {
      ctx.addMult(scaled(blackHole.params.multMilli, ctx));
    },
  },
};
