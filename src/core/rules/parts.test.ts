import { describe, expect, it } from 'vitest';
import { buildPegs, STARTER_CABINET } from '../cabinet.ts';
import { PARTS } from '../content/parts.ts';
import type { Face } from '../events.ts';
import type { ContactContext } from './contexts.ts';
import { PART_BEHAVIOURS } from './parts.ts';

/** A direct contact on a Chiral Bumper; returns what the part did. */
function chiralHit(face: Face, vx: number, vy: number) {
  const done = { chips: 0, velocity: [0, 0] };
  const ctx: ContactContext = {
    cabinet: STARTER_CABINET,
    disc: {
      id: 0,
      face,
      physicalCrossings: face,
      gateFlips: 0,
      x: 400,
      y: 300,
      vx,
      vy,
      gravityDir: face === 0 ? 1 : -1,
    },
    peg: buildPegs(STARTER_CABINET)[0]!,
    captured: false,
    pegMemory: 0,
    setPegMemory: () => {},
    chargeBankShot: () => {},
    holdSpring: () => {},
    facing: { x: 0, y: 0 },
    wallet: 0,
    roundsCleared: 0,
    random: () => 0.5,
    addChips: (n) => (done.chips += n),
    addMult: () => {},
    mulMult: () => {},
    addCash: () => {},
    setVelocity: (x, y) => (done.velocity = [x, y]),
    flipFace: () => {},
    spawnTwin: () => {},
    pulseNeighbours: () => {},
    stitchCharge: () => {},
    stitchRelease: () => false,
  };
  PART_BEHAVIOURS.chiralBumper.onContact(ctx);
  return done;
}

describe('orientation parts', () => {
  const { chips, kickSpeed, liftSpeed } = PARTS.chiralBumper.params;

  it('Chiral Bumper kicks cobalt left and vermilion right, whichever way the disc was going', () => {
    // A falling cobalt disc moving right still goes left, lifted a little against its gravity.
    expect(chiralHit(0, 120, 200)).toEqual({ chips, velocity: [-kickSpeed, -liftSpeed] });
    // A rising vermilion disc moving left goes right, nudged back down.
    expect(chiralHit(1, -120, -200)).toEqual({ chips, velocity: [kickSpeed, liftSpeed] });
    // A disc already moving against its gravity keeps that speed.
    expect(chiralHit(0, 0, -300).velocity).toEqual([-kickSpeed, -300]);
  });

  it('One-Sided Peg lets cobalt through and no other part does', () => {
    expect(PART_BEHAVIOURS.oneSidedPeg.openTo).toBe(0);
    const open = Object.entries(PART_BEHAVIOURS).filter(([, b]) => b.openTo !== undefined);
    expect(open.map(([id]) => id)).toEqual(['oneSidedPeg']);
  });
});
