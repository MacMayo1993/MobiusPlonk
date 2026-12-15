import { PART_TABLES, PLONK_RANK, slabCount, type PartId } from '../core/index.ts';

/** The die identifies a part's job. The original pictogram, silhouette and stamp stay independent. */
export type PegFinish = 'enamel' | 'ruby' | 'gold' | 'steel' | 'crystal';
export const PEG_FINISH: Record<PartId, PegFinish> = {
  mint: 'gold',
  furnace: 'ruby',
  seamMagnet: 'steel',
  parityAmplifier: 'ruby',
  splitterPrism: 'steel',
  brassBumper: 'steel',
  chiralBumper: 'steel',
  inverterGate: 'steel',
  oneSidedPeg: 'ruby',
  chainBell: 'enamel',
  ledgerPeg: 'gold',
  scalingCore: 'crystal',
  stitchPair: 'enamel',
  vaneMagnet: 'steel',
  blackHole: 'steel',
  turnstile: 'steel',
  springCup: 'steel',
  escrowPeg: 'gold',
  bankShot: 'steel',
  abacusPeg: 'crystal',
  tallyPeg: 'crystal',
  plumbBob: 'enamel',
  keystone: 'enamel',
  ballast: 'steel',
  emberPeg: 'crystal',
  climber: 'ruby',
  lantern: 'crystal',
  evenPeg: 'ruby',
  oddPeg: 'enamel',
  mobiusKnot: 'ruby',
  antipode: 'ruby',
  glassPeg: 'ruby',
  duskLamp: 'ruby',
  fusePeg: 'ruby',
  echoChamber: 'enamel',
  relay: 'enamel',
  tracingPeg: 'enamel',
  mirrorPeg: 'enamel',
  crucible: 'gold',
  sugarPeg: 'enamel',
  tollPeg: 'gold',
  twoFacedPeg: 'ruby',
  wormholePair: 'steel',
  aegisPeg: 'enamel',
  fastPassPeg: 'steel',
  skeletonKeyPeg: 'gold',
  gyroscopePeg: 'crystal',
  quotientPeg: 'enamel',
  jackpotPeg: 'gold',
  shadowPeg: 'ruby',
  monolith: 'crystal',
  ouroboros: 'crystal',
  bellows: 'crystal',
  debtCollector: 'crystal',
  pendulumWeight: 'enamel',
  inheritancePeg: 'enamel',
  equalizerPeg: 'enamel',
  vampirePeg: 'enamel',
  conductorPeg: 'ruby',
  rubberBandPeg: 'steel',
  stencilPeg: 'enamel',
  badPressPeg: 'gold',
  supernovaPeg: 'crystal',
  wetPaintPeg: 'enamel',
  vanishingPointPeg: 'steel',
  compoundPeg: 'ruby',
};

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
