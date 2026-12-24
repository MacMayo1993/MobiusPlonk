import { PART_TABLES, PLONK_RANK, slabCount, type PartId } from '../core/index.ts';

/** What a part mostly does. It picks the shape and ink of the part's head on the board. */
export type PegJob = 'score' | 'mult' | 'cash' | 'move';
export const PEG_JOB: Record<PartId, PegJob> = {
  mint: 'cash',
  furnace: 'mult',
  seamMagnet: 'move',
  parityAmplifier: 'mult',
  splitterPrism: 'move',
  brassBumper: 'move',
  chiralBumper: 'move',
  inverterGate: 'move',
  oneSidedPeg: 'mult',
  chainBell: 'score',
  ledgerPeg: 'cash',
  scalingCore: 'score',
  stitchPair: 'score',
  vaneMagnet: 'move',
  blackHole: 'move',
  turnstile: 'move',
  springCup: 'move',
  escrowPeg: 'score',
  bankShot: 'score',
  abacusPeg: 'score',
  tallyPeg: 'score',
  plumbBob: 'score',
  keystone: 'score',
  ballast: 'score',
  emberPeg: 'mult',
  climber: 'mult',
  lantern: 'mult',
  evenPeg: 'mult',
  oddPeg: 'score',
  mobiusKnot: 'mult',
  antipode: 'mult',
  glassPeg: 'mult',
  duskLamp: 'mult',
  fusePeg: 'mult',
  echoChamber: 'score',
  relay: 'score',
  tracingPeg: 'score',
  mirrorPeg: 'score',
  crucible: 'score',
  sugarPeg: 'score',
  tollPeg: 'cash',
  twoFacedPeg: 'mult',
  wormholePair: 'move',
  aegisPeg: 'mult',
  fastPassPeg: 'mult',
  skeletonKeyPeg: 'mult',
  gyroscopePeg: 'mult',
  quotientPeg: 'score',
  jackpotPeg: 'score',
  shadowPeg: 'mult',
  monolith: 'mult',
  ouroboros: 'mult',
  bellows: 'score',
  debtCollector: 'mult',
  pendulumWeight: 'score',
  inheritancePeg: 'score',
  equalizerPeg: 'score',
  vampirePeg: 'score',
  conductorPeg: 'mult',
  rubberBandPeg: 'move',
  stencilPeg: 'score',
  badPressPeg: 'score',
  supernovaPeg: 'score',
  wetPaintPeg: 'score',
  vanishingPointPeg: 'move',
  compoundPeg: 'score',
};

export const HEAD_IVORY = '#f7edd4';

/** Euclid's figures. `reach` is the largest circle its picture may fill, `lift` moves it up. */
export const PEG_HEADS: Record<
  PegJob,
  {
    readonly sides: number;
    readonly radius: number;
    readonly turn: number;
    readonly ink: string;
    readonly reach: number;
    readonly lift: number;
    /** Where the rarity dots sit. */
    readonly dots: number;
  }
> = {
  score: { sides: 0, radius: 0.86, turn: 0, ink: '#1f63a8', reach: 0.66, lift: 0, dots: -0.66 },
  mult: { sides: 3, radius: 1.14, turn: 0, ink: '#c93a26', reach: 0.43, lift: -0.08, dots: -0.44 },
  cash: {
    sides: 4,
    radius: 1.14,
    turn: Math.PI / 4,
    ink: '#eeb11e',
    reach: 0.64,
    lift: 0,
    dots: -0.68,
  },
  move: { sides: 4, radius: 1.14, turn: 0, ink: '#22242c', reach: 0.6, lift: 0, dots: -0.72 },
};
/** Width of the ivory border outside a head's ink. */
export const HEAD_BORDER = 0.16;

/** The head's outline as points round the origin, y up, corners rounded, grown by `grow`. */
export function headOutline(job: PegJob, grow = 0): [number, number][] {
  const { sides, radius, turn } = PEG_HEADS[job];
  if (!sides)
    return Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2;
      return [Math.cos(a) * (radius + grow), Math.sin(a) * (radius + grow)];
    });
  // Growing an outline by its border moves each corner out along its own axis by more.
  const r = radius + grow / Math.cos(Math.PI / sides);
  const corner = (i: number): [number, number] => {
    const a = turn + (i / sides) * Math.PI * 2;
    return [-Math.sin(a) * r, Math.cos(a) * r];
  };
  const round = 0.15;
  const points: [number, number][] = [];
  for (let i = 0; i < sides; i++) {
    const [x, y] = corner(i);
    const [ax, ay] = corner(i - 1);
    const [bx, by] = corner(i + 1);
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const from = round * (1 - t) ** 2;
      const to = round * t ** 2;
      points.push([x + (ax - x) * from + (bx - x) * to, y + (ay - y) * from + (by - y) * to]);
    }
  }
  return points;
}
/** Fraction of the jewel exposed. Unbounded stacks approach the lip without outgrowing the socket. */
export function crystalCharge(part: PartId | undefined, memory: number, rank = 0): number {
  if (!part || memory <= 0) return 0;
  const table = PART_TABLES[rank]!;
  switch (part) {
    case 'supernovaPeg':
      return Math.min(1, memory / table.supernovaPeg.params.threshold);
    case 'scalingCore':
      return memory / (memory + 4);
    case 'abacusPeg':
      return Math.min(1, memory / table.abacusPeg.params.bankCap);
    case 'monolith':
    case 'ouroboros': {
      const p = table[part].params;
      const steps =
        part === 'monolith'
          ? memory
          : Math.floor(memory / table.ouroboros.params.crossingsPerStack);
      return Math.min(
        1,
        (steps * p.gainMilli) / ((rank === PLONK_RANK ? p.plonkCapMilli : p.capMilli) - 1000),
      );
    }
    case 'lantern':
      return Math.min(1, slabCount(memory) / 12);
    case 'tallyPeg':
      return memory / (memory + 4 * table.tallyPeg.params.growth);
    case 'emberPeg':
      return memory / (memory + 4 * table.emberPeg.params.growMilli);
    case 'bellows':
    case 'debtCollector':
      return memory / (memory + 5);
    default:
      return 0;
  }
}
