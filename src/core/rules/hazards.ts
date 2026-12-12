/**
 * What each hazard does when a disc touches it. Numbers come from content/hazards.ts. Hazards
 * have no base points, so a pulse from a neighbour passes them by.
 */

import { mulMilli } from '../fixed.ts';
import type { Tally } from '../scoring.ts';
import { HAZARD_DRAIN, hazardDrainMilli, HAZARDS, type HazardId } from '../content/hazards.ts';
import type { ContactContext } from './contexts.ts';
import type { FieldSpec } from './parts.ts';

export interface HazardBehaviour {
  onContact(ctx: ContactContext, tally: Tally): void;
  readonly field?: FieldSpec;
  /** Reaching the peg ejects this disc into a negadisc dive. */
  readonly ejects?: boolean;
}

const { rift, rustPeg, leechPeg } = HAZARDS;

// Both portions use the same pre-hit tally. Crossing the threshold never taxes the
// amount below it a second time, and each portion rounds independently.
export function hazardDrain(amount: number, threshold: number, round: number): number {
  return (
    mulMilli(Math.max(0, amount), hazardDrainMilli(round)) +
    mulMilli(Math.max(0, amount - threshold), HAZARD_DRAIN.excessMilli)
  );
}

export const HAZARD_BEHAVIOURS: Record<HazardId, HazardBehaviour> = {
  // These mechanisms act on shared board events in the simulator.
  toll: { onContact() {} },
  wetInk: { onContact() {} },
  crowdGate: { onContact() {} },
  shutter: { onContact() {} },
  counterweight: { onContact() {} },
  rift: {
    field: { kind: 'pull', radius: rift.params.fieldRadius, accel: rift.params.pullAccel },
    ejects: true,
    // The touch itself costs nothing: the price is the dark spell after the dive (simulateDrop).
    onContact() {},
  },

  rustPeg: {
    onContact(ctx, tally) {
      ctx.addChips(
        rustPeg.params.chips -
          hazardDrain(tally.chips, rustPeg.params.threshold, ctx.roundsCleared + 1),
      );
      const keep = rustPeg.params.bounceMilli / 1000;
      ctx.setVelocity(ctx.disc.vx * keep, ctx.disc.vy * keep);
    },
  },

  leechPeg: {
    onContact(ctx, tally) {
      ctx.addMult(
        leechPeg.params.multMilli -
          hazardDrain(tally.multMilli, leechPeg.params.threshold, ctx.roundsCleared + 1),
      );
    },
  },
};
