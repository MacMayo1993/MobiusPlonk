/**
 * What each hazard does when a disc touches it. Numbers come from content/hazards.ts. Hazards
 * have no base points, so a pulse from a neighbour passes them by.
 */

import { HAZARDS, type HazardId } from '../content/hazards.ts';
import type { ContactContext } from './contexts.ts';
import type { FieldSpec } from './parts.ts';

export interface HazardBehaviour {
  onContact(ctx: ContactContext): void;
  readonly field?: FieldSpec;
  /** Reaching the peg ejects this disc into a negadisc dive. */
  readonly ejects?: boolean;
}

const { rift, rustPeg, leechPeg } = HAZARDS;

export const HAZARD_BEHAVIOURS: Record<HazardId, HazardBehaviour> = {
  rift: {
    field: { kind: 'pull', radius: rift.params.fieldRadius, accel: rift.params.pullAccel },
    ejects: true,
    // The touch itself costs nothing: the price is the dark spell after the dive (simulateDrop).
    onContact() {},
  },

  rustPeg: {
    onContact(ctx) {
      ctx.addChips(rustPeg.params.chips);
      const keep = rustPeg.params.bounceMilli / 1000;
      ctx.setVelocity(ctx.disc.vx * keep, ctx.disc.vy * keep);
    },
  },

  leechPeg: {
    onContact(ctx) {
      ctx.addMult(leechPeg.params.multMilli);
    },
  },
};
