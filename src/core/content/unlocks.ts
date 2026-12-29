import { BOARDS, type BoardId } from './boards.ts';
import type { DiscId } from './discs.ts';
import type { PartId } from './parts.ts';
import type { RelicId } from './relics.ts';
import type { StampId } from './stamps.ts';

/** How a card is earned: clear this level on any board, or win this ladder step on this board. */
export type Earn = { readonly level: number } | { readonly board: BoardId; readonly rung: number };

export interface UnlockRule {
  /** Base cards available from the very first Contract. */
  readonly starter?: boolean;
  /** Human-readable unlock condition shown in the Card Index. */
  readonly requirement: string;
  /** Checked by the game. A card with a requirement but no `earn` is open until its rule is built. */
  readonly earn?: Earn;
}

const level = (n: number): UnlockRule => ({
  requirement: `Clear Level ${n}.`,
  earn: { level: n },
});
const win = (board: BoardId, rung: number): UnlockRule => ({
  requirement: `Win step ${rung} on ${BOARDS[board].name}.`,
  earn: { board, rung },
});

export type CollectibleId = PartId | RelicId | DiscId | StampId;

/**
 * Progression unlock table for every Part, Relic, Disc, and Stamp.
 * Ordered in escalating difficulty by rarity:
 * - Base / Starter: unlocked from Run 1
 * - Common: quick early milestones (1–2 runs)
 * - Uncommon: tactical mid-run feats (Round 3–6)
 * - Rare: high-leverage combo feats & Contract clears
 * - Epic: capstone build feats & Contract wins
 * - Legendary (Savants): signature mastery & win conditions
 */
export const CARD_UNLOCKS: Readonly<Record<CollectibleId, UnlockRule>> = {
  trapdoor: { starter: true, requirement: 'Available from the start.' },
  carousel: { starter: true, requirement: 'Available from the start.' },
  windingNumber: { starter: true, requirement: 'Available from the start.' },
  glassCannon: { starter: true, requirement: 'Available from the start.' },
  calledShot: { starter: true, requirement: 'Available from the start.' },
  tradingPlaces: { starter: true, requirement: 'Available from the start.' },
  quantumEntanglement: { starter: true, requirement: 'Available from the start.' },
  hotPotato: { starter: true, requirement: 'Available from the start.' },
  binaryStar: { starter: true, requirement: 'Available from the start.' },
  supernova: { starter: true, requirement: 'Available from the start.' },
  wetPaint: { starter: true, requirement: 'Available from the start.' },
  afterimage: { starter: true, requirement: 'Available from the start.' },
  bookmark: { starter: true, requirement: 'Available from the start.' },
  stencil: { starter: true, requirement: 'Available from the start.' },
  badPress: { starter: true, requirement: 'Available from the start.' },
  pawnShop: { starter: true, requirement: 'Available from the start.' },
  allIn: { starter: true, requirement: 'Available from the start.' },
  layaway: { starter: true, requirement: 'Available from the start.' },
  forbiddenFruit: { starter: true, requirement: 'Available from the start.' },
  safetyPin: { starter: true, requirement: 'Available from the start.' },
  rubberBand: { starter: true, requirement: 'Available from the start.' },
  vanishingPoint: { starter: true, requirement: 'Available from the start.' },
  mobiusScissors: { starter: true, requirement: 'Available from the start.' },
  antipodalTwins: { starter: true, requirement: 'Available from the start.' },
  kleinBottle: { starter: true, requirement: 'Available from the start.' },
  // --- Parts (Common / Base & Early Unlocks) ---
  mint: { starter: true, requirement: 'Base card — unlocked from the start.' },
  furnace: { starter: true, requirement: 'Base card — unlocked from the start.' },
  brassBumper: { starter: true, requirement: 'Base card — unlocked from the start.' },
  chainBell: { starter: true, requirement: 'Base card — unlocked from the start.' },
  ledgerPeg: { starter: true, requirement: 'Base card — unlocked from the start.' },
  tallyPeg: { starter: true, requirement: 'Base card — unlocked from the start.' },
  plumbBob: { starter: true, requirement: 'Base card — unlocked from the start.' },
  oddPeg: { starter: true, requirement: 'Base card — unlocked from the start.' },
  evenPeg: { starter: true, requirement: 'Base card — unlocked from the start.' },
  inheritancePeg: { starter: true, requirement: 'Available from the start.' },
  equalizerPeg: { starter: true, requirement: 'Available from the start.' },
  vampirePeg: { starter: true, requirement: 'Available from the start.' },
  conductorPeg: { starter: true, requirement: 'Available from the start.' },
  rubberBandPeg: { starter: true, requirement: 'Available from the start.' },
  stencilPeg: { starter: true, requirement: 'Available from the start.' },
  badPressPeg: { starter: true, requirement: 'Available from the start.' },
  vanishingPointPeg: { starter: true, requirement: 'Available from the start.' },
  supernovaPeg: { starter: true, requirement: 'Available from the start.' },
  aegisPeg: { starter: true, requirement: 'Available from the start.' },
  fastPassPeg: { starter: true, requirement: 'Available from the start.' },
  skeletonKeyPeg: { starter: true, requirement: 'Available from the start.' },
  gyroscopePeg: { starter: true, requirement: 'Available from the start.' },
  wetPaintPeg: { starter: true, requirement: 'Available from the start.' },
  compoundPeg: { starter: true, requirement: 'Available from the start.' },
  kickStart: { starter: true, requirement: 'Available from the start.' },
  moonDust: { requirement: 'Keep a PLONK in play for 5 seconds.' },
  ironHeart: { starter: true, requirement: 'Available from the start.' },
  springRim: { requirement: 'Hit 15 pegs with a single PLONK.' },
  velvetRim: { starter: true, requirement: 'Available from the start.' },
  railJet: { requirement: 'Cross both rails with one PLONK.' },
  redshift: { starter: true, requirement: 'Available from the start.' },
  skippingStone: { requirement: 'Bounce off 3 plain pegs in one drop.' },
  wishbone: { requirement: 'Land a red PLONK and a blue PLONK in the same drop.' },
  sidecar: { requirement: 'Clear a round on its opening drop.' },
  kingmaker: { starter: true, requirement: 'Available from the start.' },
  pendulumWeight: { starter: true, requirement: 'Base card — unlocked from the start.' },
  seamMagnet: { starter: true, requirement: 'Base card — unlocked from the start.' },
  chiralBumper: { requirement: 'Cross a Möbius rail 3 times in one Contract.' },
  inverterGate: { requirement: 'Flip a PLONK from blue to red and land in a top bin.' },
  oneSidedPeg: { requirement: 'Score 400+ in a single drop.' },
  turnstile: level(2),
  springCup: { requirement: 'Rebound a PLONK upward 3 times in a single drop.' },
  escrowPeg: level(3),
  bankShot: { requirement: 'Cross a rail within 3 peg hits of launching.' },
  keystone: { requirement: 'Install 4 adjacent parts on the board.' },
  ballast: { requirement: 'Land in a ×4.0 bin.' },
  sugarPeg: { requirement: 'Spend $15 in the Workshop in a single Contract.' },
  tollPeg: { requirement: 'Hold $20 or more cash at once.' },

  // --- Parts (Uncommon) ---
  splitterPrism: { requirement: 'Have 3 PLONKS on the board at the same time.' },
  vaneMagnet: level(4),
  abacusPeg: { requirement: 'Hit 12 pegs in a single drop.' },
  emberPeg: { requirement: 'Hit the same part peg 3 drops in a row.' },
  climber: { requirement: 'Have a red PLONK climb all the way to a top bin.' },
  lantern: { requirement: 'Land in 4 different bins during a single round.' },
  echoChamber: { requirement: 'Trigger a neighbor pulse 3 times in one drop.' },
  relay: { requirement: 'Chain 2 part effects in a single drop.' },
  tracingPeg: { requirement: 'Install 6 parts in a single Contract.' },
  mirrorPeg: { requirement: 'Cross both the left and right rails in one drop.' },
  quotientPeg: { requirement: 'Clear a round with 2+ hazards on the board.' },
  jackpotPeg: { requirement: 'Earn 1,500+ PLONKS in a single drop.' },
  bellows: { requirement: 'Trigger 4 mid-air PLONK collisions in one Contract.' },
  debtCollector: {
    requirement: 'Lose score to a Non-Orientable Dead Zone or hazard and still clear the round.',
  },

  // --- Parts (Rare) ---
  parityAmplifier: { requirement: 'Cross the Möbius band twice with a single PLONK.' },
  scalingCore: level(6),
  stitchPair: { requirement: 'Hit both edge sockets of a row in a single drop.' },
  blackHole: level(7),
  mobiusKnot: win('starter', 3),
  antipode: { requirement: 'Score 2,500+ on a red-face landing.' },
  glassPeg: { requirement: 'Reach ×8.0 multiplier in a single drop.' },
  duskLamp: { requirement: 'Clear a Closing round on the very last drop.' },
  fusePeg: { requirement: 'Clear 3 rounds in a row with 1 drop to spare.' },
  crucible: { requirement: 'Replace 3 installed parts in a single Contract.' },
  twoFacedPeg: { requirement: 'Score both blue and red hits on the same peg in one drop.' },
  wormholePair: win('starter', 1),
  shadowPeg: win('cylinder', 4),

  // --- Parts (Epic — $7+) ---
  monolith: win('klein', 5),
  ouroboros: win('cylinder', 5),

  // --- Discs ---
  carbonCopy: { starter: true, requirement: 'Base PLONK — unlocked from the start.' },
  flywheel: { starter: true, requirement: 'Base PLONK — unlocked from the start.' },
  washer: level(2),
  loadedDie: level(3),
  switchback: { requirement: 'Cross a rail on 2 consecutive drops.' },
  seamTwin: win('klein', 3),
  honeycomb: { requirement: 'Hit 10 distinct pegs in a single drop.' },
  deadeye: { requirement: 'Hit the gold Crit torus 3 times in a single Contract.' },

  // --- Stamps ---
  euclidean: { starter: true, requirement: 'Base motif — unlocked from the start.' },
  surreal: { starter: true, requirement: 'Base motif — unlocked from the start.' },
  minimalist: level(3),
  renaissance: { requirement: 'Earn $30 total cash in a single Contract.' },
  abstract: { requirement: 'Score 3,000+ in a single drop.' },
  fractal: { requirement: 'Give 3 pegs a motif in a single Contract.' },
  nonEuclidean: { requirement: 'Win a Contract with a full 6-slot Relic gallery.' },

  // --- Relics (Common) ---
  twistedRibbon: { starter: true, requirement: 'Base relic — unlocked from the start.' },
  extraToken: { starter: true, requirement: 'Base relic — unlocked from the start.' },
  steadyHand: { starter: true, requirement: 'Base relic — unlocked from the start.' },
  pocketMagnet: { requirement: 'Cross a rail once.' },
  polarityPolish: level(2),
  rowLedger: { starter: true, requirement: 'Base relic - unlocked from the start.' },
  columnLedger: { starter: true, requirement: 'Base relic - unlocked from the start.' },
  pendulumDrop: { requirement: 'Land in a top bin and a bottom bin in the same round.' },
  frontispiece: { requirement: 'Hang 3 cards in the gallery at once.' },

  // --- Relics (Uncommon) ---
  brassResonance: { requirement: 'Hit 8 pegs in a single drop.' },
  gildedNotch: { requirement: 'Hit the gold Crit torus 2 times in a single round.' },
  groundingStrap: { requirement: 'Hit a Rift or Non-Orientable Dead Zone once.' },
  bookends: { requirement: 'Land PLONKS in both top and bottom rows on the same drop.' },
  antipodeLauncher: level(4),
  apertureShift: { requirement: 'Install a Wormhole Pair or Stitch Pair.' },
  ghostReel: { requirement: 'Drop from the same half of the board 4 times in a row.' },
  billiardResonance: { requirement: 'Cause 2 PLONKS to collide in mid-air.' },
  hinge: { requirement: 'Hang 4 cards in the gallery at once.' },
  heavyCoin: { requirement: 'Hit 12 pegs in a single drop.' },

  // --- Relics (Rare) ---
  twinHopper: level(5),
  lookingGlass: { requirement: 'Score 4,000+ in a single drop.' },
  fullHouse: win('starter', 2),
  solarInversion: { requirement: 'Have both a blue and a red PLONK airborne simultaneously.' },
  euclidsChord: level(6),
  goldNotchMitosis: { requirement: 'Hit the gold Crit torus 5 times in a single Contract.' },
  binEcho: win('klein', 2),
  chorusEffect: { requirement: 'Have 4+ PLONKS active on the board at once.' },
  sympatheticBins: win('cylinder', 2),
  dittoMark: { requirement: 'Rearrange the gallery between two drops of one round.' },
  lodestone: { requirement: 'Install 5 special pegs at once.' },
  returnTrip: win('cylinder', 1),

  // --- Relics (Epic) ---
  turnabout: win('starter', 4),
  violetFusion: win('starter', 5),
  kleinLoop: win('klein', 1),
  prismCascade: win('klein', 4),
  colophon: { requirement: 'Win a Contract with a full gallery.' },
  tallyStick: win('cylinder', 3),

  // --- Legendary Savants ---
  savantMagritte: { requirement: 'Win a Contract with 20+ physical rail crossings.' },
  savantDali: { requirement: 'Land in 8+ distinct bins across a single Contract.' },
  savantEscher: win('klein', 6),
  savantChirico: { requirement: 'Score 15,000+ in a single drop.' },
  savantMiro: { requirement: 'Strike 10+ distinct pegs in a single drop.' },
  savantMobius: win('starter', 6),
  savantEuclid: { requirement: 'Win a Contract where every round includes a rail crossing.' },
  savantGalton: win('cylinder', 6),
};

/** What a player has done that can earn cards. */
export interface Feats {
  /** The highest level cleared on any board. */
  readonly cleared: number;
  /** The highest ladder step won on each board. */
  readonly ladder: Readonly<Partial<Record<BoardId, number>>>;
}

/** Every card that has to be earned, in table order. */
export const EARNED_CARDS = (Object.keys(CARD_UNLOCKS) as CollectibleId[]).filter(
  (id) => CARD_UNLOCKS[id].earn,
);

/** The cards this player has still to earn. */
export const lockedCards = ({ cleared, ladder }: Feats): CollectibleId[] =>
  EARNED_CARDS.filter((id) => {
    const earn = CARD_UNLOCKS[id].earn!;
    return 'level' in earn ? cleared < earn.level : (ladder[earn.board] ?? 0) < earn.rung;
  });

/** The card for winning a step of a board's ladder. */
export const stepCard = (board: BoardId, rung: number): CollectibleId | undefined =>
  EARNED_CARDS.find((id) => {
    const earn = CARD_UNLOCKS[id].earn!;
    return 'board' in earn && earn.board === board && earn.rung === rung;
  });
