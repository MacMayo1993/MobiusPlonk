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
    summary: '+35 chips. A direct cobalt hit also mints 2 run cash.',
    params: { chips: 35, cobaltCash: 2 },
  },
  furnace: {
    name: 'Furnace Peg',
    price: 4,
    rarity: 'common',
    summary: '+0.60 multiplier. Direct vermilion contact pulses adjacent pegs at half strength.',
    params: { multMilli: 600, vermilionPulseStrengthMilli: 500 },
  },
  seamMagnet: {
    name: 'Seam Magnet',
    price: 5,
    rarity: 'uncommon',
    summary: '+0.30 multiplier and an outward kick toward the nearer rail on direct contact.',
    params: { multMilli: 300, kickSpeed: 340, liftSpeed: 40 },
  },
  parityAmplifier: {
    name: 'Parity Amplifier',
    price: 6,
    rarity: 'rare',
    summary:
      'No flip: +10 chips. One face change: multiplier ×1.5. Two or more: ×2. Pulsed: +10 chips.',
    params: { noFlipChips: 10, oneFlipFactorMilli: 1500, twoFlipFactorMilli: 2000 },
  },
  splitterPrism: {
    name: 'Splitter Prism',
    price: 6,
    rarity: 'uncommon',
    summary: '+15 chips. First direct contact per prism per drop creates an opposite-face twin.',
    params: { chips: 15 },
  },
  brassBumper: {
    name: 'Brass Bumper',
    price: 4,
    rarity: 'common',
    summary: '+20 chips and an upward rebound on direct contact.',
    params: { chips: 20, reboundSpeed: 310, jitter: 140 },
  },
  chiralBumper: {
    name: 'Chiral Bumper',
    price: 5,
    rarity: 'uncommon',
    summary:
      '+25 chips and a sideways kick on direct contact: cobalt goes left, vermilion goes right.',
    params: { chips: 25, kickSpeed: 320, liftSpeed: 40 },
  },
  inverterGate: {
    name: 'Inverter Gate',
    price: 5,
    rarity: 'uncommon',
    summary: 'Flips the disc in place for +15 chips and +0.25 multiplier. Not a seam crossing.',
    params: { chips: 15, multMilli: 250 },
  },
  oneSidedPeg: {
    name: 'One-Sided Peg',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Cobalt discs pass straight through it for +40 chips. Vermilion discs bounce off for +0.60 multiplier.',
    // openFace: the face that passes through (0 cobalt, 1 vermilion).
    params: { openFace: 0, passChips: 40, multMilli: 600 },
  },
  chainBell: {
    name: 'Chain Bell',
    price: 5,
    rarity: 'common',
    summary: '+15 chips and one full-strength pulse to adjacent pegs on a direct strike.',
    params: { chips: 15, pulseStrengthMilli: 1000 },
  },
  ledgerPeg: {
    name: 'Ledger Peg',
    price: 5,
    rarity: 'common',
    summary: 'Chips equal to 4× your wallet before the hit, then +3 cash on a direct hit.',
    params: { chipsPerCash: 4, cash: 3 },
  },
  scalingCore: {
    name: 'Scaling Core',
    price: 6,
    rarity: 'rare',
    summary: '+40 chips and +0.40 multiplier, plus 15 chips per round cleared this run.',
    params: { chips: 40, multMilli: 400, chipsPerClearedRound: 15 },
  },
  stitchPair: {
    name: 'Stitch Pair',
    price: 6,
    rarity: 'uncommon',
    summary:
      'Two linked sockets on opposite edges of one row. Charge on cobalt, cross, strike the partner on vermilion: +80 chips, +0.50 multiplier.',
    params: { chips: 80, multMilli: 500 },
  },
  vaneMagnet: {
    name: 'Vane Magnet',
    price: 5,
    rarity: 'uncommon',
    summary:
      '+20 chips. Pushes passing discs the way its arrow points. Tap it between drops to turn it.',
    // The field pushes along the arrow, strongest at the peg and fading to nothing at its edge.
    params: { chips: 20, fieldRadius: 62, pushAccel: 1300, kickSpeed: 300 },
  },
  blackHole: {
    name: 'Black Hole',
    price: 6,
    rarity: 'rare',
    summary:
      'Pulls passing discs in. A disc that reaches it is whipped round and flung out: +0.75 multiplier.',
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
    summary: 'Kicks left, then right on its next hit. Remembers its direction between drops.',
    params: { speed: 340 },
  },
  springCup: {
    name: 'Spring Cup',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Catches a disc briefly, then fires it straight against gravity. Once per disc per cup.',
    params: { holdTicks: 24, speed: 500 },
  },
  escrowPeg: {
    name: 'Escrow Peg',
    price: 5,
    rarity: 'common',
    summary: 'Banks 15 chips per hit. An opposite-face hit collects the pot, including that hit.',
    params: { chips: 15 },
  },
  bankShot: {
    name: 'Bank Shot',
    price: 4,
    rarity: 'common',
    summary: 'Cross a rail within the next three peg contacts for +50 chips.',
    params: { contacts: 3, chips: 50 },
  },
  // Chips engines -------------------------------------------------------------------------------
  abacusPeg: {
    name: 'Abacus Peg',
    price: 5,
    rarity: 'common',
    summary: '+3 chips for every scoring contact so far this drop, this one included.',
    params: { chipsPerContact: 3 },
  },
  tallyPeg: {
    name: 'Tally Peg',
    price: 5,
    rarity: 'uncommon',
    summary:
      '+10 chips, and 5 more for good after every cobalt hit. A vermilion hit wipes what it has grown.',
    params: { chips: 10, growth: 5 },
  },
  plumbBob: {
    name: 'Plumb Bob',
    price: 4,
    rarity: 'common',
    summary: '+60 chips if the disc has not changed face since launch; +10 if it has.',
    params: { pureChips: 60, chips: 10 },
  },
  keystone: {
    name: 'Keystone',
    price: 5,
    rarity: 'uncommon',
    summary: '+15 chips for every part installed next to it.',
    params: { chipsPerNeighbour: 15 },
  },
  ballast: {
    name: 'Ballast',
    price: 4,
    rarity: 'common',
    summary: '+100 chips, but its gravity pulls the disc 25% harder for the rest of the drop.',
    params: { chips: 100, gravityMilli: 1250 },
  },

  // Multiplier engines --------------------------------------------------------------------------
  emberPeg: {
    name: 'Ember Peg',
    price: 5,
    rarity: 'uncommon',
    summary:
      '+0.20 multiplier, and 0.10 more for good after every drop it is hit. A drop that misses it cools it by 0.30.',
    params: { multMilli: 200, growMilli: 100, coolMilli: 300 },
  },
  climber: {
    name: 'Climber',
    price: 5,
    rarity: 'uncommon',
    summary: '+0.15 multiplier for every row a rising disc has climbed before it hits.',
    params: { multPerRowMilli: 150 },
  },
  lantern: {
    name: 'Lantern',
    price: 5,
    rarity: 'uncommon',
    summary: '+0.10 multiplier for every slab a disc has landed in while it is installed.',
    params: { multPerSlabMilli: 100 },
  },
  evenPeg: {
    name: 'Even Peg',
    price: 4,
    rarity: 'common',
    summary: '+0.50 multiplier when it is an even-numbered contact of the drop.',
    params: { multMilli: 500 },
  },
  oddPeg: {
    name: 'Odd Peg',
    price: 4,
    rarity: 'common',
    summary: '+30 chips when it is an odd-numbered contact of the drop.',
    params: { chips: 30 },
  },

  // Multiplying parts ---------------------------------------------------------------------------
  mobiusKnot: {
    name: 'Möbius Knot',
    price: 7,
    rarity: 'rare',
    summary:
      'Multiplier ×1.25 for each rail crossing the disc has made this drop, counting up to 3; +10 chips if none.',
    params: { factorMilli: 1250, chips: 10, maxCrossings: 3 },
  },
  antipode: {
    name: 'Antipode',
    price: 6,
    rarity: 'rare',
    summary:
      'Multiplier ×1.5 when a disc meets it on the other face’s half of the board (cobalt on the vermilion half, or the reverse); +0.20 otherwise.',
    params: { factorMilli: 1500, multMilli: 200 },
  },
  glassPeg: {
    name: 'Glass Peg',
    price: 5,
    rarity: 'rare',
    summary: 'Multiplier ×2. Every hit has a 1 in 6 chance to shatter it.',
    params: { factorMilli: 2000, sides: 6 },
  },
  duskLamp: {
    name: 'Dusk Lamp',
    price: 6,
    rarity: 'rare',
    summary: 'Multiplier ×3 on the last drop of a round; +10 chips on the others.',
    params: { factorMilli: 3000, chips: 10 },
  },
  fusePeg: {
    name: 'Fuse Peg',
    price: 4,
    rarity: 'uncommon',
    summary: 'Multiplier ×2 for the next 3 drops, then it burns out.',
    params: { factorMilli: 2000, drops: 3 },
  },

  // Echoes --------------------------------------------------------------------------------------
  echoChamber: {
    name: 'Echo Chamber',
    price: 6,
    rarity: 'rare',
    summary: '+10 chips. The next part the disc hits scores twice.',
    params: { chips: 10 },
  },
  relay: {
    name: 'Relay',
    price: 5,
    rarity: 'uncommon',
    summary:
      '+10 chips, and fires the peg just past it, the way the disc is going, at full strength.',
    params: { chips: 10 },
  },

  // Copies --------------------------------------------------------------------------------------
  tracingPeg: {
    name: 'Tracing Peg',
    price: 7,
    rarity: 'rare',
    summary:
      'Does what the part to its right does on a hit. At the end of a row it reaches through the seam to the row’s first peg.',
    params: { chips: 5 },
  },
  mirrorPeg: {
    name: 'Mirror Peg',
    price: 6,
    rarity: 'rare',
    summary:
      'Does what the part in the mirrored socket across the board does, as if the disc showed its other face.',
    params: { chips: 5 },
  },

  // Burn-outs and sacrifices --------------------------------------------------------------------
  crucible: {
    name: 'Crucible',
    price: 6,
    rarity: 'rare',
    summary:
      'Each time a round is cleared, melts the part to its left and keeps it: +12 chips and +0.10 multiplier for every $ that part cost, for good.',
    params: { chips: 10, chipsPerCash: 12, multPerCashMilli: 100 },
  },
  sugarPeg: {
    name: 'Sugar Peg',
    price: 3,
    rarity: 'common',
    summary: '+120 chips, 15 fewer after every drop. It dissolves when it reaches nothing.',
    params: { chips: 120, meltPerDrop: 15 },
  },
  tollPeg: {
    name: 'Toll Peg',
    price: 3,
    rarity: 'common',
    summary: '−20 chips and +$2 on every hit.',
    params: { chips: -20, cash: 2 },
  },

  // Rule-benders --------------------------------------------------------------------------------
  twoFacedPeg: {
    name: 'Two-Faced Peg',
    price: 5,
    rarity: 'uncommon',
    summary:
      'Pays both faces at once, four times over: a plain cobalt hit’s chips and a plain vermilion hit’s multiplier.',
    params: { times: 4 },
  },
  wormholePair: {
    name: 'Wormhole Pair',
    price: 6,
    rarity: 'rare',
    summary:
      'Two linked sockets mirrored across one row. A disc that hits one comes out of the other, once per disc: +20 chips.',
    params: { chips: 20 },
  },
  quotientPeg: {
    name: 'Quotient Peg',
    price: 5,
    rarity: 'uncommon',
    summary:
      '+25 chips. Rust and Leech Pegs next to it pay instead of taking, and a Rift next to it spits out a disc that is not dark.',
    params: { chips: 25 },
  },
  shadowPeg: {
    name: 'Shadow Peg',
    price: 6,
    rarity: 'rare',
    summary:
      '+0.30 multiplier. A dark negadisc gets multiplier ×2 from it instead, untouched by the dark.',
    params: { multMilli: 300, darkFactorMilli: 2000 },
  },
} as const satisfies Record<string, PartDef>;

export type PartId = keyof typeof PARTS;

export const PART_IDS = Object.keys(PARTS) as PartId[];
