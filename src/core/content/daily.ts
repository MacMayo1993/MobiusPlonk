/** The daily board: one shared cabinet a day, three drops and one try. */
import type { PartId } from './parts.ts';
import type { RelicId } from './relics.ts';

export const DAILY = {
  /** Root of every daily seed. Changing it changes every past and future board. */
  root: 0x504c4f4e,
  /** Gala: three drops. */
  stage: 2,
  drops: 3,
  /** Levels with no boss or house visitor, for the board's rule, hazards and painting. */
  rounds: [2, 3, 6, 7, 9],
  /** Special pegs besides the day's combination. */
  pegs: 7,
  relics: 2,
  /** The goal: a middling score from unsteered runs of the same board. */
  goalRuns: 12,
  goalRank: 8,
  goalSteps: [
    { from: 10_000, by: 500 },
    { from: 2_000, by: 100 },
    { from: 0, by: 50 },
  ],
} as const;

/**
 * Pegs that show what they do inside three drops. Anything that pays cash, grows between levels,
 * needs setting up or can only be sold is left to the Contract.
 */
export const DAILY_PEGS: readonly PartId[] = [
  'furnace',
  'seamMagnet',
  'parityAmplifier',
  'splitterPrism',
  'brassBumper',
  'chiralBumper',
  'inverterGate',
  'oneSidedPeg',
  'springCup',
  'bankShot',
  'keystone',
  'ballast',
  'emberPeg',
  'climber',
  'evenPeg',
  'oddPeg',
  'mobiusKnot',
  'antipode',
  'duskLamp',
  'fusePeg',
  'echoChamber',
  'relay',
  'tracingPeg',
  'mirrorPeg',
  'sugarPeg',
  'twoFacedPeg',
  'plumbBob',
  'pendulumWeight',
  'conductorPeg',
];

/** Cards that play themselves: no cash, no setup and no change to the number of drops. */
export const DAILY_RELICS: readonly RelicId[] = [
  'twistedRibbon',
  'twinHopper',
  'brassResonance',
  'polarityPolish',
  'gildedNotch',
  'bookends',
  'pendulumDrop',
  'solarInversion',
  'kleinLoop',
  'apertureShift',
  'goldNotchMitosis',
  'prismCascade',
  'binEcho',
  'billiardResonance',
  'chorusEffect',
  'returnTrip',
  'kickStart',
  'moonDust',
  'springRim',
  'redshift',
  'skippingStone',
  'wishbone',
  'sidecar',
];

/** Galton counts toward a clear, and a daily board has none. */
export const DAILY_SAVANTS: readonly RelicId[] = [
  'savantMagritte',
  'savantDali',
  'savantEscher',
  'savantChirico',
  'savantMiro',
  'savantMobius',
  'savantEuclid',
];
