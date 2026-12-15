import { PART_TABLES, PLONK_RANK } from '../content/upgrades.ts';
/**
 * What each part does on direct contact and when pulsed. Numbers come from content/parts.ts.
 * A pulsed part awards its base points only (GDD §6), scaled by pulse strength.
 */

import { PARTS, type PartId } from '../content/parts.ts';
import { PLAIN_PEG, RESOLUTION, TALLY_CAP } from '../content/rules.ts';
import type { Face } from '../events.ts';
import { mulMilli } from '../fixed.ts';
import type { ContactContext, PulseContext } from './contexts.ts';

/**
 * A field acting on discs within `radius` of the peg, every tick: an acceleration of `accel` at
 * the peg's centre, fading linearly to nothing at the edge. A push points along the peg's facing;
 * a pull points at the peg. When `coneMinDot` is set, discs past `innerRadius` only feel the
 * field inside the directional cone where `dot(dirToDisc, fieldDir) >= coneMinDot`.
 */
export interface FieldSpec {
  readonly kind: 'push' | 'pull';
  readonly radius: number;
  readonly accel: number;
  readonly coneMinDot?: number;
  readonly innerRadius?: number;
}

/** Reaching the peg catches the disc in an orbit and flings it out (once per disc and peg). */
export interface SlingshotSpec {
  readonly ticks: number;
  /** tan(θ/2) for the angle θ turned each tick: the rotation needs no trigonometry. */
  readonly halfTan: number;
  readonly speed: number;
}

/** What a part sees once a drop is over: its memory, whether a disc hit it, the slabs landed in. */
export interface DropEnd {
  readonly memory: number;
  readonly hit: boolean;
  /** Slabs landed in this drop, as bits (bottom row 0–5, top row 6–11). */
  readonly slabs: number;
  /** Total physical rail crossings during the drop (for Ouroboros). */
  readonly crossings?: number;
}

export interface PartBehaviour {
  onContact(ctx: ContactContext): void;
  onPulse(ctx: PulseContext): void;
  /** Runs once after every drop: the part's new memory, and whether it is used up. */
  afterDrop?(end: DropEnd): { readonly memory: number; readonly spent?: boolean };
  /**
   * Copies another part's contact (the simulation resolves which): the part to its right, or
   * the one in the mirrored socket, read as the other face.
   */
  readonly copies?: 'right' | 'mirror';
  /** Never copied: pairs live in their own sockets, and a copier copying a copier would loop. */
  readonly uncopyable?: true;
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

/** Set bits in a slab mask. */
export function slabCount(mask: number): number {
  let count = 0;
  for (let m = mask; m > 0; m = Math.floor(m / 2)) count += m % 2;
  return count;
}

/** What a Sugar Peg pays after drops drops (0 once it has dissolved). */
export function sugarChips(drops: number, params = PARTS.sugarPeg.params): number {
  return Math.max(0, params.chips - params.meltPerDrop * drops);
}

/** What a Crucible pays for the price of everything it has melted. */
export function crucibleOps(
  melted: number,
  p = PARTS.crucible.params,
): { chips: number; multMilli: number } {
  return { chips: p.chips + p.chipsPerCash * melted, multMilli: p.multPerCashMilli * melted };
}

/** A disc is on the other face's half of the board: cobalt on the right, vermilion on the left. */
export function onFarHalf(face: Face, x: number, width: number): boolean {
  return face === 0 ? x * 2 > width : x * 2 < width;
}

function personal(chips: number): PartBehaviour {
  return {
    uncopyable: true,
    onContact(ctx) {
      ctx.addChips(chips);
    },
    onPulse(ctx) {
      ctx.addChips(scaled(chips, ctx));
    },
  };
}

/** The first rescue bonus is awarded by the simulation, never by copies or pulses. */
function guardPeg({ chips, multMilli }: { chips: number; multMilli: number }): PartBehaviour {
  return {
    ...personal(chips),
    onContact(ctx) {
      ctx.addChips(chips);
      ctx.addMult(multMilli);
    },
  };
}

function buildBehaviours(parts: typeof PARTS, rank: number): Record<PartId, PartBehaviour> {
  const { mint, furnace, seamMagnet, parityAmplifier, splitterPrism, brassBumper } = parts;
  const { chiralBumper, inverterGate, oneSidedPeg, chainBell, ledgerPeg, scalingCore } = parts;
  const { stitchPair, vaneMagnet, blackHole } = parts;
  const { abacusPeg, tallyPeg, plumbBob, keystone, ballast } = parts;
  const { emberPeg, climber, lantern, evenPeg, oddPeg } = parts;
  const { mobiusKnot, antipode, glassPeg, duskLamp, fusePeg } = parts;
  const { echoChamber, relay, tracingPeg, mirrorPeg, crucible, sugarPeg, tollPeg } = parts;
  const { twoFacedPeg, wormholePair, quotientPeg, shadowPeg } = parts;
  const { monolith, ouroboros, bellows, debtCollector, pendulumWeight } = parts;
  const monolithCap =
    rank === PLONK_RANK ? monolith.params.plonkCapMilli : monolith.params.capMilli;
  const ouroborosCap =
    rank === PLONK_RANK ? ouroboros.params.plonkCapMilli : ouroboros.params.capMilli;
  const monolithFactor = (actions: number) =>
    Math.min(monolithCap, 1000 + actions * monolith.params.gainMilli);
  const ouroborosFactor = (crossings: number) =>
    Math.min(
      ouroborosCap,
      1000 +
        Math.floor(crossings / ouroboros.params.crossingsPerStack) * ouroboros.params.gainMilli,
    );

  const openFace: Face = oneSidedPeg.params.openFace === 0 ? 0 : 1;

  return {
    mint: {
      onContact(ctx) {
        ctx.addChips(mint.params.chips);
        ctx.addCash(mint.params.cash);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(mint.params.chips, ctx));
      },
    },

    furnace: {
      onContact(ctx) {
        ctx.addMult(furnace.params.multMilli);
        if (ctx.disc.face === 1 || rank === PLONK_RANK)
          ctx.pulseNeighbours(furnace.params.vermilionPulseStrengthMilli);
      },
      onPulse: pulsedBellOrFurnace,
    },

    seamMagnet: {
      field: {
        kind: 'pull',
        radius: seamMagnet.params.fieldRadius,
        accel: seamMagnet.params.pullAccel,
        coneMinDot: seamMagnet.params.coneMinDot,
        innerRadius: seamMagnet.params.innerRadius,
      },
      onContact(ctx) {
        ctx.addMult(seamMagnet.params.multMilli);
        const { cabinet, disc } = ctx;
        if (disc.physicalCrossings === 0) ctx.addChips(seamMagnet.params.beforeRailChips);
        const towardLeft = disc.x - cabinet.railLeft < cabinet.railRight - disc.x;
        const lift = seamMagnet.params.liftSpeed;
        // Always leave with at least a little speed against the disc's own gravity.
        const vy = disc.gravityDir > 0 ? Math.min(disc.vy, -lift) : Math.max(disc.vy, lift);
        ctx.setVelocity(
          towardLeft ? -seamMagnet.params.kickSpeed : seamMagnet.params.kickSpeed,
          vy,
        );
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
        const kick =
          disc.face === 0 ? -chiralBumper.params.kickSpeed : chiralBumper.params.kickSpeed;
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
        const opening = ctx.flipFace() && ctx.contacts === 1;
        const p = inverterGate.params;
        ctx.addChips(p.chips + (opening ? p.openingChips : 0));
        ctx.addMult(p.multMilli + (opening ? p.openingMultMilli : 0));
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
      uncopyable: true,
      onContact(ctx) {
        if (ctx.disc.face === 0 && ctx.stitchCharge()) ctx.addChips(stitchPair.params.charge);
        else if (ctx.disc.face === 1 && ctx.stitchRelease()) {
          ctx.addChips(stitchPair.params.chips);
          ctx.addMult(stitchPair.params.multMilli);
        } else ctx.plainHit(ctx.disc.face);
      },
      onPulse() {
        // A socket has no base points.
      },
    },

    vaneMagnet: {
      // Pulls discs inside the cone ahead of its arrow in toward the peg; a touch kicks them along it.
      field: {
        kind: 'pull',
        radius: vaneMagnet.params.fieldRadius,
        accel: vaneMagnet.params.pullAccel,
        coneMinDot: vaneMagnet.params.coneMinDot,
        innerRadius: vaneMagnet.params.innerRadius,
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
        if (right) ctx.addMult(parts.turnstile.params.rightMultMilli);
        else ctx.addChips(parts.turnstile.params.leftChips);
        ctx.setVelocity((right ? 1 : -1) * parts.turnstile.params.speed, ctx.disc.vy);
        ctx.setPegMemory(right ? 0 : 1);
      },
      onPulse() {},
    },
    springCup: {
      onContact(ctx) {
        ctx.plainHit(ctx.disc.face);
        if (ctx.holdSpring()) ctx.pulseNeighbours(parts.springCup.params.pulseStrengthMilli);
      },
      onPulse() {},
    },
    escrowPeg: {
      onContact(ctx) {
        ctx.plainHit(ctx.disc.face);
        const sign = ctx.disc.face === 0 ? 1 : -1;
        const pot = Math.abs(ctx.pegMemory) + parts.escrowPeg.params.chips;
        if (ctx.pegMemory * sign < 0) {
          ctx.addChips(pot);
          ctx.setPegMemory(0);
        } else ctx.setPegMemory(sign * pot);
      },
      onPulse() {},
    },
    bankShot: {
      onContact(ctx) {
        ctx.addChips(parts.bankShot.params.arm);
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
    abacusPeg: {
      onContact(ctx) {
        const value = Math.min(abacusPeg.params.bankCap, ctx.pegMemory + abacusPeg.params.growth);
        ctx.setPegMemory(value);
        ctx.addChips(value);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(Math.min(abacusPeg.params.bankCap, ctx.pegMemory), ctx));
      },
    },
    tallyPeg: {
      // Memory: the chips it has grown.
      onContact(ctx) {
        ctx.addChips(tallyPeg.params.chips + ctx.pegMemory);
        ctx.setPegMemory(ctx.disc.face === 0 ? ctx.pegMemory + tallyPeg.params.growth : 0);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(tallyPeg.params.chips + ctx.pegMemory, ctx));
      },
    },
    plumbBob: {
      onContact(ctx) {
        const pure = ctx.disc.physicalCrossings + ctx.disc.gateFlips === 0;
        ctx.addChips(pure ? plumbBob.params.pureChips : plumbBob.params.chips);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(plumbBob.params.chips, ctx));
      },
    },
    keystone: {
      onContact(ctx) {
        ctx.addChips(keystone.params.chipsPerNeighbour * (1 + ctx.neighbourParts));
      },
      onPulse(ctx) {
        ctx.addChips(scaled(keystone.params.chipsPerNeighbour * (1 + ctx.neighbourParts), ctx));
      },
    },
    ballast: {
      onContact(ctx) {
        ctx.addChips(ballast.params.chips);
        ctx.weigh(ballast.params.gravityMilli);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(ballast.params.chips, ctx));
      },
    },

    emberPeg: {
      // Memory: the multiplier it has grown, in thousandths.
      onContact(ctx) {
        ctx.addMult(emberPeg.params.multMilli + ctx.pegMemory);
      },
      onPulse(ctx) {
        ctx.addMult(scaled(emberPeg.params.multMilli + ctx.pegMemory, ctx));
      },
      afterDrop({ memory, hit }) {
        const p = emberPeg.params;
        return { memory: hit ? memory + p.growMilli : Math.max(0, memory - p.coolMilli) };
      },
    },
    climber: {
      onContact(ctx) {
        ctx.addChips(climber.params.base);
        ctx.addMult(climber.params.multPerRowMilli * ctx.disc.risen);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(climber.params.base, ctx));
        ctx.addMult(scaled(climber.params.multPerRowMilli * ctx.disc.risen, ctx));
      },
    },
    lantern: {
      // Memory: the slabs landed in while it has been installed, as bits.
      onContact(ctx) {
        ctx.plainHit(ctx.disc.face);
        ctx.addMult(lantern.params.multPerSlabMilli * slabCount(ctx.pegMemory));
      },
      onPulse(ctx) {
        ctx.addMult(scaled(lantern.params.multPerSlabMilli * slabCount(ctx.pegMemory), ctx));
      },
      afterDrop({ memory, slabs }) {
        return { memory: memory | slabs };
      },
    },
    evenPeg: {
      onContact(ctx) {
        if (ctx.contacts % 2 === 0) ctx.addMult(evenPeg.params.multMilli);
        else ctx.plainHit(ctx.disc.face);
      },
      onPulse(ctx) {
        if (ctx.contacts % 2 === 0) ctx.addMult(scaled(evenPeg.params.multMilli, ctx));
      },
    },
    oddPeg: {
      onContact(ctx) {
        if (ctx.contacts % 2 === 1) ctx.addChips(oddPeg.params.chips);
        else ctx.plainHit(ctx.disc.face);
      },
      onPulse(ctx) {
        if (ctx.contacts % 2 === 1) ctx.addChips(scaled(oddPeg.params.chips, ctx));
      },
    },

    // Multiplying parts never multiply when pulsed (like the Parity Amplifier): base points only.
    mobiusKnot: {
      onContact(ctx) {
        // Capped: uncapped, a knot hit compounded once per crossing and ran past exact arithmetic.
        const crossings = Math.min(ctx.disc.physicalCrossings, mobiusKnot.params.maxCrossings);
        if (crossings === 0) ctx.addChips(mobiusKnot.params.chips);
        for (let i = 0; i < crossings; i++) ctx.mulMult(mobiusKnot.params.factorMilli);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(mobiusKnot.params.chips, ctx));
      },
    },
    antipode: {
      onContact(ctx) {
        if (onFarHalf(ctx.disc.face, ctx.disc.x, ctx.cabinet.width)) {
          ctx.mulMult(antipode.params.factorMilli);
        } else ctx.addMult(antipode.params.multMilli);
      },
      onPulse(ctx) {
        ctx.addMult(scaled(antipode.params.multMilli, ctx));
      },
    },
    glassPeg: {
      onContact(ctx) {
        ctx.mulMult(glassPeg.params.factorMilli);
        if (rank !== PLONK_RANK && ctx.random() * glassPeg.params.sides < 1) ctx.shatter();
      },
      onPulse() {},
    },
    duskLamp: {
      onContact(ctx) {
        if (ctx.lastDrop) ctx.mulMult(duskLamp.params.factorMilli);
        else ctx.addChips(duskLamp.params.chips);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(duskLamp.params.chips, ctx));
      },
    },
    fusePeg: {
      // Memory: drops played since it was installed.
      onContact(ctx) {
        ctx.mulMult(fusePeg.params.factorMilli);
      },
      onPulse() {},
      afterDrop({ memory }) {
        return { memory: memory + 1, spent: memory + 1 >= fusePeg.params.drops };
      },
    },

    echoChamber: {
      onContact(ctx) {
        ctx.addChips(echoChamber.params.chips);
        ctx.echoNext();
        if (rank === PLONK_RANK) ctx.pulseNeighbours(1000);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(echoChamber.params.chips, ctx));
      },
    },
    relay: {
      onContact(ctx) {
        ctx.addChips(relay.params.chips);
        ctx.relay();
      },
      onPulse(ctx) {
        ctx.addChips(scaled(relay.params.chips, ctx));
      },
    },
    tracingPeg: {
      // The simulation runs the copied part's contact in its place; this is the fallback.
      copies: 'right',
      uncopyable: true,
      onContact(ctx) {
        ctx.plainHit(ctx.disc.face);
        ctx.addChips(tracingPeg.params.chips);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(tracingPeg.params.chips, ctx));
      },
    },
    mirrorPeg: {
      copies: 'mirror',
      uncopyable: true,
      onContact(ctx) {
        ctx.plainHit(ctx.disc.face);
        ctx.addChips(mirrorPeg.params.chips);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(mirrorPeg.params.chips, ctx));
      },
    },

    crucible: {
      // Memory: the price of everything it has melted (the run melts, in step.ts).
      onContact(ctx) {
        const ops = crucibleOps(ctx.pegMemory, crucible.params);
        ctx.addChips(ops.chips);
        ctx.addMult(ops.multMilli);
      },
      onPulse(ctx) {
        const ops = crucibleOps(ctx.pegMemory, crucible.params);
        ctx.addChips(scaled(ops.chips, ctx));
        ctx.addMult(scaled(ops.multMilli, ctx));
      },
    },
    sugarPeg: {
      // Memory: drops played since it was installed.
      onContact(ctx) {
        ctx.addChips(sugarChips(ctx.pegMemory, sugarPeg.params));
      },
      onPulse(ctx) {
        ctx.addChips(scaled(sugarChips(ctx.pegMemory, sugarPeg.params), ctx));
      },
      afterDrop({ memory }) {
        return { memory: memory + 1, spent: sugarChips(memory + 1, sugarPeg.params) === 0 };
      },
    },
    tollPeg: {
      onContact(ctx) {
        ctx.addChips(tollPeg.params.chips);
        ctx.addCash(
          tollPeg.params.cash + (ctx.disc.physicalCrossings > 0 ? tollPeg.params.crossingBonus : 0),
        );
      },
      // A pulse pays no cash, and a toll with no cash is just a cost: it gives nothing.
      onPulse() {},
    },

    twoFacedPeg: {
      onContact(ctx) {
        ctx.addChips(PLAIN_PEG.cobaltChips * twoFacedPeg.params.times);
        ctx.addMult(PLAIN_PEG.vermilionMultMilli * twoFacedPeg.params.times);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(PLAIN_PEG.cobaltChips * twoFacedPeg.params.times, ctx));
        ctx.addMult(scaled(PLAIN_PEG.vermilionMultMilli * twoFacedPeg.params.times, ctx));
      },
    },
    wormholePair: {
      uncopyable: true,
      onContact(ctx) {
        ctx.addChips(wormholePair.params.chips);
        ctx.warp();
      },
      onPulse(ctx) {
        ctx.addChips(scaled(wormholePair.params.chips, ctx));
      },
    },
    quotientPeg: {
      // Its effect on hazards is in the simulation (simulateDrop's hazard contacts and Rifts).
      onContact(ctx) {
        ctx.addChips(quotientPeg.params.chips);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(quotientPeg.params.chips, ctx));
      },
    },
    jackpotPeg: {
      onContact(ctx) {
        ctx.plainHit(ctx.disc.face);
        ctx.chargeJackpot();
      },
      onPulse() {},
    },
    shadowPeg: {
      // A dark disc's ×2 is in the simulation, which knows the disc is dark.
      onContact(ctx) {
        ctx.addMult(shadowPeg.params.multMilli);
      },
      onPulse(ctx) {
        ctx.addMult(scaled(shadowPeg.params.multMilli, ctx));
      },
    },
    monolith: {
      onContact(ctx) {
        const factor = monolithFactor(ctx.pegMemory);
        if (factor > 1000) ctx.mulMult(factor);
        else ctx.addChips(monolith.params.baseChips);
      },
      onPulse(ctx) {
        const factor = monolithFactor(ctx.pegMemory);
        if (factor > 1000) ctx.mulMult(1000 + scaled(factor - 1000, ctx));
        else ctx.addChips(scaled(monolith.params.baseChips, ctx));
      },
    },
    ouroboros: {
      onContact(ctx) {
        const factor = ouroborosFactor(ctx.pegMemory);
        if (factor > 1000) ctx.mulMult(factor);
        else ctx.addChips(ouroboros.params.baseChips);
      },
      onPulse(ctx) {
        const factor = ouroborosFactor(ctx.pegMemory);
        if (factor > 1000) ctx.mulMult(1000 + scaled(factor - 1000, ctx));
        else ctx.addChips(scaled(ouroboros.params.baseChips, ctx));
      },
      afterDrop({ memory, crossings = 0 }) {
        return { memory: memory + crossings };
      },
    },
    bellows: {
      onContact(ctx) {
        ctx.addChips(
          Math.min(
            TALLY_CAP.chips,
            bellows.params.baseChips + ctx.pegMemory * bellows.params.chipsPerCollision,
          ),
        );
      },
      onPulse(ctx) {
        ctx.addChips(
          scaled(
            Math.min(
              TALLY_CAP.chips,
              bellows.params.baseChips + ctx.pegMemory * bellows.params.chipsPerCollision,
            ),
            ctx,
          ),
        );
      },
    },
    debtCollector: {
      onContact(ctx) {
        ctx.addMult(
          debtCollector.params.baseMultMilli +
            ctx.pegMemory * debtCollector.params.multPerDebtMilli,
        );
      },
      onPulse(ctx) {
        ctx.addMult(
          scaled(
            debtCollector.params.baseMultMilli +
              ctx.pegMemory * debtCollector.params.multPerDebtMilli,
            ctx,
          ),
        );
      },
    },
    // These effects change real disc accounts on direct hits. Pulses and proofs
    // only collect the base payment. The extra interaction cannot be copied.
    aegisPeg: guardPeg(parts.aegisPeg.params),
    fastPassPeg: guardPeg(parts.fastPassPeg.params),
    skeletonKeyPeg: guardPeg(parts.skeletonKeyPeg.params),
    gyroscopePeg: guardPeg(parts.gyroscopePeg.params),
    inheritancePeg: personal(parts.inheritancePeg.params.chips),
    equalizerPeg: personal(parts.equalizerPeg.params.chips),
    vampirePeg: personal(parts.vampirePeg.params.chips),
    rubberBandPeg: personal(parts.rubberBandPeg.params.chips),
    stencilPeg: personal(parts.stencilPeg.params.chips),
    badPressPeg: personal(parts.badPressPeg.params.chips),
    vanishingPointPeg: personal(parts.vanishingPointPeg.params.chips),
    supernovaPeg: personal(parts.supernovaPeg.params.chips),
    wetPaintPeg: personal(parts.wetPaintPeg.params.chips),
    compoundPeg: personal(parts.compoundPeg.params.chips),
    conductorPeg: {
      uncopyable: true,
      onContact(ctx) {
        ctx.addMult(parts.conductorPeg.params.multMilli);
      },
      onPulse(ctx) {
        ctx.addMult(scaled(parts.conductorPeg.params.multMilli, ctx));
      },
    },
    pendulumWeight: {
      // Painting permanent chips onto subsequent pegs is handled in simulateDrop.ts.
      onContact(ctx) {
        ctx.addChips(pendulumWeight.params.chips);
      },
      onPulse(ctx) {
        ctx.addChips(scaled(pendulumWeight.params.chips, ctx));
      },
    },
  };
}
export const RANKED_BEHAVIOURS = PART_TABLES.map(buildBehaviours);
export const PART_BEHAVIOURS = RANKED_BEHAVIOURS[0]!;
