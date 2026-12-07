/**
 * What each hazard does when a disc touches it. Numbers come from content/hazards.ts. Hazards
 * have no base points, so a pulse from a neighbour passes them by.
 */

import { mulMilli } from '../fixed.ts';
import type { Tally } from '../scoring.ts';
import { hazardDrainMilli, HAZARDS, type HazardId } from '../content/hazards.ts';
import type { ContactContext } from './contexts.ts';
import type { FieldSpec } from './parts.ts';

export interface HazardBehaviour {
  onContact(ctx: ContactContext, tally: Tally): void;
  readonly field?: FieldSpec;
  /** Reaching the peg ejects this disc into a negadisc dive. */
  readonly ejects?: boolean;
}

const { rift, rustPeg, leechPeg } = HAZARDS;

function drain(amount: number, cleared: number): number {
  return mulMilli(Math.max(0, amount), hazardDrainMilli(cleared + 1));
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
      ctx.addChips(rustPeg.params.chips - drain(tally.chips, ctx.roundsCleared));
      const keep = rustPeg.params.bounceMilli / 1000;
      ctx.setVelocity(ctx.disc.vx * keep, ctx.disc.vy * keep);
    },
  },

  leechPeg: {
    onContact(ctx, tally) {
      ctx.addMult(leechPeg.params.multMilli - drain(tally.multMilli, ctx.roundsCleared));
    },
  },
};
