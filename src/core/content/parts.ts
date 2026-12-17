/**
 * Parts ("triggers") a player installs on pegs. Section 6 of the design document.
 *
 * This is data only. Behaviour lives in the rules engine, which reads `params` so balance
 * changes stay in this file. Multipliers are in thousandths.
 */

/**
 * How often a part turns up in the draft and the shop (RARITY_WEIGHTS). Multiplying parts are
 * rare: if they were common, every build would converge on them.
 */
export type Rarity = 'common' | 'uncommon' | 'rare';

/** Relative odds of each rarity in the draft and the shop. */
export const RARITY_WEIGHTS: Readonly<Record<Rarity, number>> = { common: 6, uncommon: 3, rare: 1 };

export interface PartDef {
  readonly name: string;
  readonly price: number;
  readonly rarity: Rarity;
  /** One sentence for cards and the accessible socket list. */
  readonly summary: string;
  readonly params: Readonly<Record<string, number>>;
}

export const PARTS = {
  mint: {
    name: 'Mint Peg',
    price: 4,
    rarity: 'common',
    summary: 'Each direct hit pays $2 and adds 35 PLONKS.',
    params: { chips: 35, cash: 2 },
  },
  furnace: {
    name: 'Furnace Peg',
    price: 4,
    rarity: 'common',
    summary: 'Hit → +0.60 mult. Direct red hit → half-strength neighbor pulse.',
    params: { multMilli: 600, vermilionPulseStrengthMilli: 500 },
  },
  seamMagnet: {
    name: 'Seam Magnet',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Pulls from the center and kicks toward the nearer rail. Hit → +0.30 mult. Add 35 PLONKS before this chip’s first rail crossing.',
    params: {
      multMilli: 300,
      beforeRailChips: 35,
      kickSpeed: 340,
      liftSpeed: 40,
      fieldRadius: 125,
      pullAccel: 4200,
      coneMinDot: 0.58,
      innerRadius: 34,
    },
  },
  parityAmplifier: {
    name: 'Parity Amplifier',
    price: 6,
    rarity: 'rare',
    summary: 'Hit after 1 flip → ×1.5 mult. After 2+ → ×2. No flip or pulse → +10 PLONKS.',
    params: { noFlipChips: 10, oneFlipFactorMilli: 1500, twoFlipFactorMilli: 2000 },
  },
  splitterPrism: {
    name: 'Splitter Prism',
    price: 6,
    rarity: 'uncommon',
    summary: 'Hit → +15 PLONKS. First direct hit each drop → opposite-face twin.',
    params: { chips: 15 },
  },
  brassBumper: {
    name: 'Brass Bumper',
    price: 4,
    rarity: 'common',
    summary: 'Direct hit → +20 PLONKS and upward rebound.',
    params: { chips: 20, reboundSpeed: 310, jitter: 140 },
  },
  chiralBumper: {
    name: 'Chiral Bumper',
    price: 5,
    rarity: 'uncommon',
    summary: 'Direct hit → +25 PLONKS. Blue kicks left, red right.',
    params: { chips: 25, kickSpeed: 320, liftSpeed: 40 },
  },
  inverterGate: {
    name: 'Inverter Gate',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Flip in place for +15 PLONKS and +0.25 mult. Flip on the first contact of the drop for an extra +100 PLONKS and +1 mult.',
    params: { chips: 15, multMilli: 250, openingChips: 100, openingMultMilli: 1000 },
  },
  oneSidedPeg: {
    name: 'One-Sided Peg',
    price: 5,
    rarity: 'uncommon',
    summary: 'Blue passes through → +40 PLONKS. Red bounces → +0.60 mult.',
    // openFace: the face that passes through (0 blue, 1 red).
    params: { openFace: 0, passChips: 40, multMilli: 600 },
  },
  chainBell: {
    name: 'Chain Bell',
    price: 5,
    rarity: 'common',
    summary: 'Direct hit → +15 PLONKS and full-strength neighbor pulse.',
    params: { chips: 15, pulseStrengthMilli: 1000 },
  },
  ledgerPeg: {
    name: 'Ledger Peg',
    price: 6,
    rarity: 'common',
    summary: 'Hit → +4 PLONKS per $ held. Direct hit also pays +$3.',
    params: { chipsPerCash: 4, cash: 3 },
  },
  scalingCore: {
    name: 'Scaling Core',
    price: 6,
    rarity: 'rare',
    summary: 'Hit → +40 PLONKS, +0.40 mult, and +15 PLONKS per round cleared.',
    params: { chips: 40, multMilli: 400, chipsPerClearedRound: 15 },
  },
  stitchPair: {
    name: 'Stitch Pair',
    price: 6,
    rarity: 'uncommon',
    summary:
      'Blue charges +12 PLONKS. Cross a rail, then hit the partner on red for +80 PLONKS and +0.50 mult. Other hits pay as plain.',
    params: { charge: 12, chips: 80, multMilli: 500 },
  },
  vaneMagnet: {
    name: 'Vane Magnet',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Pulls hard from ahead of the arrow. Hit → +20 PLONKS. First hit each pass kicks along the arrow. Tap to turn.',
    // The cone opens ahead of the arrow (cos of its half-angle is coneMinDot); inside innerRadius
    // the pull acts all round the peg.
    params: {
      chips: 20,
      fieldRadius: 112,
      pullAccel: 3720,
      coneMinDot: 0.52,
      innerRadius: 46,
      kickSpeed: 300,
    },
  },
  blackHole: {
    name: 'Black Hole',
    price: 6,
    rarity: 'rare',
    summary:
      'Nearby PLONK → pull. First catch per PLONK → orbit, fling, +0.75 mult. Later hits → +10 PLONKS.',
    // A disc is slung once per hole per drop: it orbits for `orbitTicks`, turning by an angle
    // whose half-tangent is `orbitHalfTan` each tick (10°, so 54 ticks is one and a half turns),
    // then leaves along its orbit at `flingSpeed`. Later touches give `touchChips`.
    params: {
      multMilli: 750,
      touchChips: 10,
      fieldRadius: 90,
      pullAccel: 2200,
      orbitTicks: 54,
      orbitHalfTan: 0.08748866352592401,
      flingSpeed: 560,
    },
  },
  turnstile: {
    name: 'Turnstile',
    price: 5,
    rarity: 'common',
    summary: 'Left kick → +24 PLONKS. Right kick → +0.40 mult. Alternates across hits and drops.',
    params: { speed: 340, leftChips: 24, rightMultMilli: 400 },
  },
  springCup: {
    name: 'Spring Cup',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Keep the plain hit. First catch per PLONK → pulse neighbors at half strength, then fire against gravity.',
    params: { holdTicks: 24, speed: 500, pulseStrengthMilli: 500 },
  },
  escrowPeg: {
    name: 'Escrow Peg',
    price: 5,
    rarity: 'common',
    summary: 'Keep the plain hit and bank 15 PLONKS. Opposite face → collect the whole pot.',
    params: { chips: 15 },
  },
  bankShot: {
    name: 'Bank Shot',
    price: 4,
    rarity: 'common',
    summary: 'Hit → +12 PLONKS. Cross a rail before 3 more contacts → +50.',
    params: { arm: 12, contacts: 3, chips: 50 },
  },
  // Chips engines -------------------------------------------------------------------------------
  abacusPeg: {
    name: 'Abacus Peg',
    price: 5,
    rarity: 'common',
    summary:
      'Bank +4 per direct hit, up to 48 for the run. Hits and pulses pay the bank. Hit it full for +50% at landing once per chip.',
    params: { growth: 4, bankCap: 48, landingMilli: 500 },
  },
  tallyPeg: {
    name: 'Tally Peg',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Hit → +10 PLONKS plus stored growth. Blue adds 5 to the next hit. Red collects the growth before resetting it.',
    params: { chips: 10, growth: 5 },
  },
  plumbBob: {
    name: 'Plumb Bob',
    price: 4,
    rarity: 'common',
    summary: 'Hit → +60 PLONKS if no face change; +10 otherwise.',
    params: { pureChips: 60, chips: 10 },
  },
  keystone: {
    name: 'Keystone',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Hit → +15 base plus 15 per neighboring part. With 4+ neighbors installed, add +50% at landing once per chip.',
    params: { chipsPerNeighbour: 15, cluster: 4, landingMilli: 500 },
  },
  ballast: {
    name: 'Ballast',
    price: 5,
    rarity: 'common',
    summary: 'Hit → +100 PLONKS and 25% stronger gravity for that PLONK.',
    params: { chips: 100, gravityMilli: 1250 },
  },

  // Multiplier engines --------------------------------------------------------------------------
  emberPeg: {
    name: 'Ember Peg',
    price: 5,
    rarity: 'uncommon',
    summary: 'Hit → +0.20 mult plus heat. Hit this drop → +0.10 heat; miss → −0.30.',
    params: { multMilli: 200, growMilli: 100, coolMilli: 300 },
  },
  climber: {
    name: 'Climber',
    price: 5,
    rarity: 'uncommon',
    summary: 'Hit → +10 PLONKS and +0.15 mult per row climbed while rising.',
    params: { base: 10, multPerRowMilli: 150 },
  },
  lantern: {
    name: 'Lantern',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Keep the plain hit and add +0.10 mult per distinct catcher reached since installation.',
    params: { multPerSlabMilli: 100 },
  },
  evenPeg: {
    name: 'Even Peg',
    price: 4,
    rarity: 'common',
    summary: 'Even-numbered contact → +0.50 mult. Odd hits pay as plain.',
    params: { multMilli: 500 },
  },
  oddPeg: {
    name: 'Odd Peg',
    price: 4,
    rarity: 'common',
    summary: 'Odd-numbered contact → +30 PLONKS. Even hits pay as plain.',
    params: { chips: 30 },
  },

  // Multiplying parts ---------------------------------------------------------------------------
  mobiusKnot: {
    name: 'Möbius Knot',
    price: 7,
    rarity: 'rare',
    summary: 'Hit → ×1.25 mult per prior rail crossing, up to 3. No crossing → +10 PLONKS.',
    params: { factorMilli: 1250, chips: 10, maxCrossings: 3 },
  },
  antipode: {
    name: 'Antipode',
    price: 6,
    rarity: 'rare',
    summary: 'Hit on opposite face’s side → ×1.5 mult. Otherwise → +0.20 mult.',
    params: { factorMilli: 1500, multMilli: 200 },
  },
  glassPeg: {
    name: 'Glass Peg',
    price: 5,
    rarity: 'rare',
    summary: 'Hit → ×2 mult and a 1-in-6 chance to shatter.',
    params: { factorMilli: 2000, sides: 6 },
  },
  duskLamp: {
    name: 'Curfew Lamp',
    price: 6,
    rarity: 'rare',
    summary: 'Hit on last drop → ×3 mult. Earlier drops → +10 PLONKS.',
    params: { factorMilli: 3000, chips: 10 },
  },
  fusePeg: {
    name: 'Fuse Peg',
    price: 4,
    rarity: 'uncommon',
    summary: 'Hit → ×2 mult. Burns out after 3 drops.',
    params: { factorMilli: 2000, drops: 3 },
  },

  // Echoes --------------------------------------------------------------------------------------
  echoChamber: {
    name: 'Echo Chamber',
    price: 6,
    rarity: 'rare',
    summary: 'Hit → +10 PLONKS. The next part hit scores twice.',
    params: { chips: 10 },
  },
  relay: {
    name: 'Relay',
    price: 5,
    rarity: 'uncommon',
    summary: 'Hit → +10 PLONKS and trigger the peg ahead at full strength.',
    params: { chips: 10 },
  },

  // Copies --------------------------------------------------------------------------------------
  tracingPeg: {
    name: 'Tracing Peg',
    price: 7,
    rarity: 'rare',
    summary:
      'Hit → copy the part to its right, wrapping at the rail. No copy → plain hit plus 5 PLONKS.',
    params: { chips: 5 },
  },
  mirrorPeg: {
    name: 'Mirror Peg',
    price: 6,
    rarity: 'rare',
    summary:
      'Hit → copy the mirrored part with the opposite face. No copy → plain hit plus 5 PLONKS.',
    params: { chips: 5 },
  },

  // Burn-outs and sacrifices --------------------------------------------------------------------
  crucible: {
    name: 'Crucible',
    price: 6,
    rarity: 'rare',
    summary:
      'Round clear → melt the part on its left. Each $ of its price permanently adds +12 PLONKS and +0.10 mult per hit.',
    params: { chips: 10, chipsPerCash: 12, multPerCashMilli: 100 },
  },
  sugarPeg: {
    name: 'Sugar Peg',
    price: 3,
    rarity: 'common',
    summary: 'Hit → +120 PLONKS at first. Loses 15 per drop and dissolves at zero.',
    params: { chips: 120, meltPerDrop: 15 },
  },
  tollPeg: {
    name: 'Toll Peg',
    price: 3,
    rarity: 'common',
    summary: 'Direct hit → −20 PLONKS and +$3. After this chip crosses a rail, collect $4 instead.',
    params: { chips: -20, cash: 3, crossingBonus: 1 },
  },

  // Rule-benders --------------------------------------------------------------------------------
  twoFacedPeg: {
    name: 'Two-Faced Peg',
    price: 5,
    rarity: 'uncommon',
    summary: 'Hit on either face → +32 PLONKS and +0.60 mult.',
    params: { times: 4 },
  },
  wormholePair: {
    name: 'Wormhole Pair',
    price: 6,
    rarity: 'rare',
    summary: 'Hit → +20 PLONKS. First hit per PLONK → warp to its mirrored partner.',
    params: { chips: 20 },
  },
  quotientPeg: {
    name: 'Quotient Peg',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Hit → +25 PLONKS. Adjacent Rust and Leech pay up to +80 PLONKS or +1 mult per hit. Adjacent Rifts skip corruption.',
    params: { chips: 25, rustCap: 80, leechCapMilli: 1000 },
  },
  jackpotPeg: {
    name: 'Jackpot Peg',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Keep the plain hit and bank 10 PLONKS in the nearest bottom catcher. Each landing pays the bank without draining it. Cap 200, or 350 with a max-rank feeder.',
    params: { charge: 10, cap: 200, plonkCap: 350 },
  },
  shadowPeg: {
    name: 'Shadow Peg',
    price: 6,
    rarity: 'rare',
    summary: 'Hit → +0.30 mult. Rift-darkened hit → ×2 mult instead.',
    params: { multMilli: 300, darkFactorMilli: 2000 },
  },
  monolith: {
    name: 'Monolith',
    price: 7,
    rarity: 'rare',
    summary:
      'Starts at +10 PLONKS. After peg work, earn ×1.15 mult instead. Each further install, upgrade or peg motif adds 0.15 to the factor, up to ×1.75 (×2.25 at max rank).',
    params: { baseChips: 10, gainMilli: 150, capMilli: 1750, plonkCapMilli: 2250 },
  },
  ouroboros: {
    name: 'Ouroboros',
    price: 7,
    rarity: 'rare',
    summary:
      'Starts at +10 PLONKS. After 5 rail crossings, earn ×1.10 mult instead. Every 5 more adds 0.10 to the factor, up to ×1.75 (×2.25 at max rank).',
    params: {
      baseChips: 10,
      gainMilli: 100,
      crossingsPerStack: 5,
      capMilli: 1750,
      plonkCapMilli: 2250,
    },
  },
  bellows: {
    name: 'Bellows',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Hit → +15 PLONKS plus stack. Permanently gains +12 PLONKS whenever two PLONKS collide.',
    params: { baseChips: 15, chipsPerCollision: 12 },
  },
  debtCollector: {
    name: 'Debt Collector',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Hit → +0.20 mult plus stack. Permanently gains +0.15 mult whenever a nega-PLONK or Rust/Leech takes score.',
    params: { baseMultMilli: 200, multPerDebtMilli: 150 },
  },
  pendulumWeight: {
    name: 'Pendulum Weight',
    price: 4,
    rarity: 'common',
    summary:
      'Hit → +15 PLONKS. Later non-hazard pegs gain +4 permanent PLONKS each hit, up to +32 per peg.',
    params: { chips: 15, paintChips: 4, paintCap: 32 },
  },
  inheritancePeg: {
    name: 'Inheritance Peg',
    price: 6,
    rarity: 'rare',
    summary:
      'Hit → +16 PLONKS. Your next split gives the new chip half your score as bonus base, up to 500. One charge at a time.',
    params: { chips: 16, shareMilli: 500, limit: 500 },
  },
  equalizerPeg: {
    name: 'Equalizer Peg',
    price: 6,
    rarity: 'rare',
    summary:
      'Hit → +24 PLONKS, then divide all active chips’ base points evenly. Each keeps its own mult.',
    params: { chips: 24 },
  },
  vampirePeg: {
    name: 'Vampire Peg',
    price: 6,
    rarity: 'rare',
    summary: 'Hit → +16 PLONKS. Steal 20% of the largest other active base, up to 200 PLONKS.',
    params: { chips: 16, shareMilli: 200, limit: 200 },
  },
  conductorPeg: {
    name: 'Conductor Peg',
    price: 6,
    rarity: 'rare',
    summary:
      'Hit → +0.40 mult for this chip and each other active chip within two peg rows of the peg.',
    params: { multMilli: 400, rows: 2 },
  },
  compoundPeg: {
    name: 'Compound Peg',
    price: 7,
    rarity: 'rare',
    summary:
      'First hit above ×1 per chip → turn its score into base points and reset mult to ×1. Every hit adds 12 PLONKS.',
    params: { chips: 12 },
  },
  rubberBandPeg: {
    name: 'Rubber Band',
    rarity: 'rare',
    price: 6,
    summary:
      'Links two adjacent sockets. Each rebound adds +25% at landing. Three rebounds per pair each drop. Anchors pay +16 base.',
    params: { chips: 16, landingMilli: 250, rebounds: 3 },
  },
  stencilPeg: {
    name: 'Stencil',
    rarity: 'rare',
    price: 6,
    summary:
      'Hit for +12 base. Once per drop, copy the strongest direct special peg score from the last drop and add +60% at landing.',
    params: { chips: 12, landingMilli: 600 },
  },
  badPressPeg: {
    name: 'Bad Press',
    rarity: 'rare',
    price: 6,
    summary:
      'Banks lost base and mult from drains. Hit for +20 base and cash out the shared bank at double, with +100% at landing on a payout.',
    params: { chips: 20, refundMilli: 2000, landingMilli: 1000 },
  },
  vanishingPointPeg: {
    name: 'Vanishing Point',
    rarity: 'rare',
    price: 6,
    summary:
      'Both faces pass through for +32 base. Each chip’s first pass here pulses neighbors and adds +25% at landing.',
    params: { chips: 32, landingMilli: 250, pulseMilli: 1000 },
  },
  supernovaPeg: {
    name: 'Supernova',
    rarity: 'rare',
    price: 7,
    summary:
      'Hit for +24 base. Incoming scores charge this peg to 400. At full charge, pulse every neighbor and add +50% at landing. Once per drop.',
    params: { chips: 24, threshold: 400, landingMilli: 500, pulseMilli: 1000 },
  },
  wetPaintPeg: {
    name: 'Wet Paint',
    rarity: 'uncommon',
    price: 5,
    summary:
      'Hit for +16 base. Once per drop, coat neighbors for future drops. First hit per chip on each painted peg adds +10% per coat at landing, up to +30% per peg.',
    params: { chips: 16, coatMilli: 100, maxCoatMilli: 300 },
  },
  aegisPeg: {
    name: 'Aegis',
    price: 4,
    rarity: 'common',
    summary:
      'Hit → +16 base and +0.40 mult. Carry one shield against the next uncovered Rust or Leech hit. Hit again to recharge. First save per PLONK → +50% at landing.',
    params: { chips: 16, multMilli: 400, landingMilli: 500 },
  },
  fastPassPeg: {
    name: 'Fast Pass',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Hit → +16 base and +0.40 mult. Beside Turnstile Toll or Crowd Control, keep rail bonuses and skip the fee and hold. First save per PLONK → +50% at landing.',
    params: { chips: 16, multMilli: 400, landingMilli: 500 },
  },
  skeletonKeyPeg: {
    name: 'Skeleton Key',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Hit → +16 base and +0.40 mult. Beside Wet Ink or The Shutter, keep all marked pegs and the catcher open for repeats. First save per PLONK → +50% at landing.',
    params: { chips: 16, multMilli: 400, landingMilli: 500 },
  },
  gyroscopePeg: {
    name: 'Gyroscope',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Hit → +16 base and +0.40 mult. Beside Counterweight or Rift, stop both pans from kicking or make the Rift bounce normally. First save per PLONK → +50% at landing.',
    params: { chips: 16, multMilli: 400, landingMilli: 500 },
  },
} as const satisfies Record<string, PartDef>;

export type PartId = keyof typeof PARTS;

/** Rank III abilities supplement the original direct-hit amounts. */
export const EVOLUTION = {
  splitterShareMilli: 350,
  tallyStackMilli: 250,
  tallyMaxMilli: 2000,
  escrowMilli: 1000,
  plumbMilli: 750,
  compoundLimit: 2,
  traceLimit: 2,
} as const;

export function isPairedPart(part: PartId): boolean {
  return part === 'rubberBandPeg' || part === 'stitchPair' || part === 'wormholePair';
}

export const PART_IDS = Object.keys(PARTS) as PartId[];
