import { describe, expect, it } from 'vitest';
import { buildPegs, STARTER_CABINET } from '../cabinet.ts';
import { PARTS, PART_IDS, type PartId } from '../content/parts.ts';
import { PLAIN_PEG } from '../content/rules.ts';
import type { Face } from '../events.ts';
import type { ContactContext, DiscFacts } from './contexts.ts';
import { crucibleOps, PART_BEHAVIOURS, slabCount, sugarChips } from './parts.ts';

interface Done {
  chips: number;
  mult: number;
  factors: number[];
  cash: number;
  velocity: number[];
  memory: number | null;
  calls: string[];
}

/** A direct contact on `part`; returns what the part did. */
function hit(
  part: PartId,
  disc: Partial<DiscFacts> = {},
  more: Partial<ContactContext> = {},
): Done {
  const done: Done = {
    chips: 0,
    mult: 0,
    factors: [],
    cash: 0,
    velocity: [],
    memory: null,
    calls: [],
  };
  const face: Face = disc.face ?? 0;
  const ctx: ContactContext = {
    cabinet: STARTER_CABINET,
    disc: {
      id: 0,
      face,
      physicalCrossings: 0,
      gateFlips: 0,
      faceChanges: (disc.physicalCrossings ?? 0) + (disc.gateFlips ?? 0),
      x: 400,
      y: 300,
      vx: 0,
      vy: 0,
      gravityDir: face === 0 ? 1 : -1,
      risen: 0,
      ...disc,
    },
    peg: buildPegs(STARTER_CABINET)[0]!,
    captured: false,
    pegMemory: 0,
    setPegMemory: (value) => (done.memory = value),
    chargeJackpot: () => done.calls.push('jackpot'),
    chargeBankShot: () => {},
    holdSpring: () => true,
    facing: { x: 0, y: 0 },
    wallet: 0,
    roundsCleared: 0,
    contacts: 1,
    neighbourParts: 0,
    lastDrop: false,
    weigh: (g) => done.calls.push(`weigh ${g}`),
    echoNext: () => done.calls.push('echo'),
    relay: () => done.calls.push('relay'),
    warp: () => done.calls.push('warp'),
    shatter: () => done.calls.push('shatter'),
    random: () => 0.5,
    addChips: (n) => (done.chips += n),
    addMult: (n) => (done.mult += n),
    mulMult: (n) => done.factors.push(n),
    addCash: (n) => (done.cash += n),
    setVelocity: (x, y) => (done.velocity = [x, y]),
    flipFace: () => true,
    spawnTwin: () => {},
    pulseNeighbours: () => {},
    plainHit: (effectiveFace) => {
      if (effectiveFace === 0) done.chips += PLAIN_PEG.cobaltChips;
      else done.mult += PLAIN_PEG.vermilionMultMilli;
    },
    stitchCharge: () => true,
    stitchRelease: () => false,
    ...more,
  };
  PART_BEHAVIOURS[part].onContact(ctx);
  return done;
}

describe('earned hits', () => {
  it('pays the opening bonus only for a real flip on the very first contact', () => {
    expect(hit('inverterGate')).toMatchObject({ chips: 115, mult: 1250 });
    expect(hit('inverterGate', {}, { contacts: 2 })).toMatchObject({ chips: 15, mult: 250 });
    expect(hit('inverterGate', {}, { flipFace: () => false })).toMatchObject({
      chips: 15,
      mult: 250,
    });
    expect(hit('seamMagnet', { gateFlips: 1 })).toMatchObject({ chips: 35, mult: 300 });
    expect(hit('seamMagnet', { physicalCrossings: 1 })).toMatchObject({ chips: 0, mult: 300 });
  });
  it('keeps the face payout on missing copies, unpaired stitch hits and bank deposits', () => {
    for (const id of ['tracingPeg', 'mirrorPeg'] as const) {
      expect(hit(id)).toMatchObject({ chips: 13, mult: 0 });
      expect(hit(id, { face: 1 })).toMatchObject({ chips: 5, mult: 150 });
    }
    expect(hit('stitchPair', {}, { stitchCharge: () => false })).toMatchObject({
      chips: 8,
      mult: 0,
    });
    expect(hit('stitchPair', { face: 1 })).toMatchObject({ chips: 0, mult: 150 });
    expect(hit('stitchPair', { face: 1 }, { stitchRelease: () => true })).toMatchObject({
      chips: 80,
      mult: 500,
    });
    expect(hit('jackpotPeg')).toMatchObject({ chips: 8, calls: ['jackpot'] });
    expect(hit('lantern', { face: 1 }, { pegMemory: 0b101 })).toMatchObject({
      chips: 0,
      mult: 350,
    });
  });
  it('pulses a Spring Cup only on the first catch, keeping every direct face payout', () => {
    const pulses: number[] = [];
    const options = { pulseNeighbours: (power: number) => pulses.push(power) };
    expect(hit('springCup', {}, options).chips).toBe(8);
    expect(hit('springCup', { face: 1 }, { ...options, holdSpring: () => false }).mult).toBe(150);
    expect(pulses).toEqual([500]);
  });
});

describe('orientation parts', () => {
  const { chips, kickSpeed, liftSpeed } = PARTS.chiralBumper.params;

  it('pays $2 for each direct Mint Peg hit on either face', () => {
    for (const face of [0, 1] as const) {
      expect(hit('mint', { face })).toMatchObject({ cash: 2, chips: 35 });
    }
  });

  it('Chiral Bumper kicks cobalt left and vermilion right, whichever way the disc was going', () => {
    // A falling cobalt disc moving right still goes left, lifted a little against its gravity.
    const cobalt = hit('chiralBumper', { face: 0, physicalCrossings: 0, vx: 120, vy: 200 });
    expect([cobalt.chips, cobalt.velocity]).toEqual([chips, [-kickSpeed, -liftSpeed]]);
    // A rising vermilion disc moving left goes right, nudged back down.
    const vermilion = hit('chiralBumper', { face: 1, physicalCrossings: 1, vx: -120, vy: -200 });
    expect([vermilion.chips, vermilion.velocity]).toEqual([chips, [kickSpeed, liftSpeed]]);
    // A disc already moving against its gravity keeps that speed.
    expect(hit('chiralBumper', { face: 0, vy: -300 }).velocity).toEqual([-kickSpeed, -300]);
  });

  it('One-Sided Peg lets cobalt through and no other part does', () => {
    expect(PART_BEHAVIOURS.oneSidedPeg.openTo).toBe(0);
    const open = Object.entries(PART_BEHAVIOURS).filter(([, b]) => b.openTo !== undefined);
    expect(open.map(([id]) => id)).toEqual(['oneSidedPeg']);
  });
});

describe('chips engines', () => {
  it('Abacus grows by a fixed amount on either face and caps old oversized banks', () => {
    const first = hit('abacusPeg', {}, { contacts: 7 });
    expect(first).toMatchObject({ chips: 4, memory: 4 });
    const next = hit('abacusPeg', { face: 1 }, { contacts: 2, pegMemory: first.memory! });
    expect(next).toMatchObject({ chips: 8, memory: 8 });
    expect(hit('abacusPeg', {}, { pegMemory: 2_000, contacts: 80 })).toMatchObject({
      chips: 48,
      memory: 48,
    });
  });

  it('Tally Peg grows on cobalt and pays its bank before vermilion resets it', () => {
    const cobalt = hit('tallyPeg', { face: 0 }, { pegMemory: 15 });
    expect([cobalt.chips, cobalt.memory]).toEqual([25, 20]);
    const vermilion = hit('tallyPeg', { face: 1 }, { pegMemory: 15 });
    expect([vermilion.chips, vermilion.memory]).toEqual([25, 0]);
  });

  it('Plumb Bob pays a disc that has never changed face', () => {
    expect(hit('plumbBob').chips).toBe(60);
    expect(hit('plumbBob', { gateFlips: 1 }).chips).toBe(10);
  });

  it('Keystone pays per neighbouring part, and Ballast weighs the disc down', () => {
    expect(hit('keystone').chips).toBe(15);
    expect(hit('keystone', {}, { neighbourParts: 3 }).chips).toBe(60);
    expect(hit('ballast').calls).toEqual([`weigh ${PARTS.ballast.params.gravityMilli}`]);
  });
});

describe('multiplier engines', () => {
  it('Ember Peg grows after a drop it was hit in and cools after one it was not', () => {
    const after = PART_BEHAVIOURS.emberPeg.afterDrop!;
    expect(after({ memory: 200, hit: true, slabs: 0 })).toEqual({ memory: 300 });
    expect(after({ memory: 200, hit: false, slabs: 0 })).toEqual({ memory: 0 });
    expect(hit('emberPeg', {}, { pegMemory: 300 }).mult).toBe(500);
  });

  it('Climber pays per row climbed; Lantern per slab it has seen lit', () => {
    expect(hit('climber', { face: 1, risen: 3 }).mult).toBe(450);
    expect(PART_BEHAVIOURS.lantern.afterDrop!({ memory: 0b101, hit: false, slabs: 0b110 })).toEqual(
      { memory: 0b111 },
    );
    expect(slabCount(0b1011)).toBe(3);
    expect(hit('lantern', {}, { pegMemory: 0b1011 }).mult).toBe(300);
  });

  it('Even and Odd Pegs read the contact count', () => {
    expect(hit('evenPeg', {}, { contacts: 4 }).mult).toBe(500);
    expect(hit('evenPeg', {}, { contacts: 5 }).mult).toBe(0);
    expect(hit('oddPeg', {}, { contacts: 5 }).chips).toBe(30);
    expect(hit('oddPeg', {}, { contacts: 4 }).chips).toBe(8);
    expect(hit('evenPeg', {}, { contacts: 5 }).chips).toBe(8);
    expect(hit('evenPeg', { face: 1 }, { contacts: 5 }).mult).toBe(150);
    expect(hit('oddPeg', { face: 1 }, { contacts: 4 }).mult).toBe(150);
  });
});

describe('multiplying parts', () => {
  it('Möbius Knot multiplies once per crossing, counting up to three', () => {
    expect(hit('mobiusKnot', { physicalCrossings: 3 }).factors).toEqual([1250, 1250, 1250]);
    expect(hit('mobiusKnot', { physicalCrossings: 64 }).factors).toEqual([1250, 1250, 1250]);
    expect(hit('mobiusKnot').chips).toBe(10);
  });

  it('Antipode multiplies a disc on the other face’s half', () => {
    expect(hit('antipode', { face: 0, x: 450 }).factors).toEqual([1500]);
    expect(hit('antipode', { face: 0, x: 150 }).mult).toBe(200);
    expect(hit('antipode', { face: 1, x: 150 }).factors).toEqual([1500]);
  });

  it('Glass Peg multiplies and shatters on a one-in-six roll', () => {
    expect(hit('glassPeg', {}, { random: () => 0.5 })).toMatchObject({
      factors: [2000],
      calls: [],
    });
    expect(hit('glassPeg', {}, { random: () => 0.1 }).calls).toEqual(['shatter']);
  });

  it('Curfew Lamp triples the last drop; Fuse Peg burns out after three drops', () => {
    expect(hit('duskLamp', {}, { lastDrop: true }).factors).toEqual([3000]);
    expect(hit('duskLamp').chips).toBe(10);
    const after = PART_BEHAVIOURS.fusePeg.afterDrop!;
    expect(after({ memory: 1, hit: false, slabs: 0 })).toEqual({ memory: 2, spent: false });
    expect(after({ memory: 2, hit: false, slabs: 0 })).toEqual({ memory: 3, spent: true });
  });
});

describe('burn-outs, sacrifices and rule-benders', () => {
  it('Sugar Peg melts 15 a drop and is spent at nothing', () => {
    expect(sugarChips(0)).toBe(120);
    expect(sugarChips(3)).toBe(75);
    const after = PART_BEHAVIOURS.sugarPeg.afterDrop!;
    expect(after({ memory: 6, hit: true, slabs: 0 })).toEqual({ memory: 7, spent: false });
    expect(after({ memory: 7, hit: true, slabs: 0 })).toEqual({ memory: 8, spent: true });
  });

  it('Crucible pays for the price of what it melted', () => {
    expect(crucibleOps(9)).toEqual({ chips: 118, multMilli: 900 });
    expect(hit('crucible', {}, { pegMemory: 9 })).toMatchObject({ chips: 118, mult: 900 });
  });

  it('Toll Peg costs chips and pays cash; Two-Faced Peg pays both faces four times', () => {
    expect(hit('tollPeg')).toMatchObject({ chips: -20, cash: 3 });
    expect(hit('tollPeg', { gateFlips: 1 }).cash).toBe(3);
    expect(hit('tollPeg', { physicalCrossings: 2 }).cash).toBe(4);
    expect(hit('twoFacedPeg')).toMatchObject({
      chips: PLAIN_PEG.cobaltChips * 4,
      mult: PLAIN_PEG.vermilionMultMilli * 4,
    });
  });

  it('Echo Chamber, Relay and Wormhole Pair ask the simulation to act', () => {
    expect(hit('echoChamber').calls).toEqual(['echo']);
    expect(hit('relay').calls).toEqual(['relay']);
    expect(hit('wormholePair').calls).toEqual(['warp']);
  });

  it('only copiers copy, and pairs and copiers are never copied', () => {
    const copiers = PART_IDS.filter((id) => PART_BEHAVIOURS[id].copies);
    expect(copiers).toEqual(['tracingPeg', 'mirrorPeg']);
    const uncopyable = PART_IDS.filter((id) => PART_BEHAVIOURS[id].uncopyable);
    expect(uncopyable.sort()).toEqual([
      'aegisPeg',
      'badPressPeg',
      'compoundPeg',
      'conductorPeg',
      'equalizerPeg',
      'fastPassPeg',
      'gyroscopePeg',
      'inheritancePeg',
      'mirrorPeg',
      'rubberBandPeg',
      'skeletonKeyPeg',
      'stencilPeg',
      'stitchPair',
      'supernovaPeg',
      'tracingPeg',
      'vampirePeg',
      'vanishingPointPeg',
      'wetPaintPeg',
      'wormholePair',
    ]);
  });

  it('every part has a rarity, and only rare parts multiply on a hit', () => {
    for (const id of PART_IDS) {
      const multiplies = hit(id, { physicalCrossings: 2, x: 450 }, { lastDrop: true }).factors;
      if (multiplies.length > 0 && id !== 'fusePeg') expect(PARTS[id].rarity).toBe('rare');
    }
  });
});
