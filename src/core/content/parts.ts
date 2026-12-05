/**
 * Parts ("triggers") a player installs on pegs. Section 6 of the design document.
 *
 * This is data only. Behaviour lives in the rules engine, which reads `params` so balance
 * changes stay in this file. Multipliers are in thousandths.
 */

export interface PartDef {
  readonly name: string;
  readonly price: number;
  /** One sentence for cards and the accessible socket list. */
  readonly summary: string;
  readonly params: Readonly<Record<string, number>>;
}

export const PARTS = {
  mint: {
    name: 'Mint Peg',
    price: 4,
    summary: '+35 chips. A direct cobalt hit also mints 2 run cash.',
    params: { chips: 35, cobaltCash: 2 },
  },
  furnace: {
    name: 'Furnace Peg',
    price: 4,
    summary: '+0.60 multiplier. Direct vermilion contact pulses adjacent pegs at half strength.',
    params: { multMilli: 600, vermilionPulseStrengthMilli: 500 },
  },
  seamMagnet: {
    name: 'Seam Magnet',
    price: 5,
    summary: '+0.30 multiplier and an outward kick toward the nearer rail on direct contact.',
    params: { multMilli: 300, kickSpeed: 340, liftSpeed: 40 },
  },
  parityAmplifier: {
    name: 'Parity Amplifier',
    price: 6,
    summary:
      'No flip: +10 chips. One face change: multiplier ×1.5. Two or more: ×2. Pulsed: +10 chips.',
    params: { noFlipChips: 10, oneFlipFactorMilli: 1500, twoFlipFactorMilli: 2000 },
  },
  splitterPrism: {
    name: 'Splitter Prism',
    price: 6,
    summary: '+15 chips. First direct contact per prism per drop creates an opposite-face twin.',
    params: { chips: 15 },
  },
  brassBumper: {
    name: 'Brass Bumper',
    price: 4,
    summary: '+20 chips and an upward rebound on direct contact.',
    params: { chips: 20, reboundSpeed: 310, jitter: 140 },
  },
  chiralBumper: {
    name: 'Chiral Bumper',
    price: 5,
    summary:
      '+25 chips and a sideways kick on direct contact: cobalt goes left, vermilion goes right.',
    params: { chips: 25, kickSpeed: 320, liftSpeed: 40 },
  },
  inverterGate: {
    name: 'Inverter Gate',
    price: 5,
    summary: 'Flips the disc in place for +15 chips and +0.25 multiplier. Not a seam crossing.',
    params: { chips: 15, multMilli: 250 },
  },
  oneSidedPeg: {
    name: 'One-Sided Peg',
    price: 5,
    summary:
      'Cobalt discs pass straight through it for +40 chips. Vermilion discs bounce off for +0.60 multiplier.',
    // openFace: the face that passes through (0 cobalt, 1 vermilion).
    params: { openFace: 0, passChips: 40, multMilli: 600 },
  },
  chainBell: {
    name: 'Chain Bell',
    price: 5,
    summary: '+15 chips and one full-strength pulse to adjacent pegs on a direct strike.',
    params: { chips: 15, pulseStrengthMilli: 1000 },
  },
  ledgerPeg: {
    name: 'Ledger Peg',
    price: 5,
    summary: 'Chips equal to 4× your wallet before the hit, then +3 cash on a direct hit.',
    params: { chipsPerCash: 4, cash: 3 },
  },
  scalingCore: {
    name: 'Scaling Core',
    price: 6,
    summary: '+40 chips and +0.40 multiplier, plus 15 chips per round cleared this run.',
    params: { chips: 40, multMilli: 400, chipsPerClearedRound: 15 },
  },
  stitchPair: {
    name: 'Stitch Pair',
    price: 6,
    summary:
      'Two linked sockets on opposite edges of one row. Charge on cobalt, cross, strike the partner on vermilion: +80 chips, +0.50 multiplier.',
    params: { chips: 80, multMilli: 500 },
  },
  vaneMagnet: {
    name: 'Vane Magnet',
    price: 5,
    summary:
      '+20 chips. Pushes passing discs the way its arrow points. Tap it between drops to turn it.',
    // The field pushes along the arrow, strongest at the peg and fading to nothing at its edge.
    params: { chips: 20, fieldRadius: 62, pushAccel: 1300, kickSpeed: 300 },
  },
  blackHole: {
    name: 'Black Hole',
    price: 6,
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
    summary: 'Kicks left, then right on its next hit. Remembers its direction between drops.',
    params: { speed: 340 },
  },
  springCup: {
    name: 'Spring Cup',
    price: 5,
    summary:
      'Catches a disc briefly, then fires it straight against gravity. Once per disc per cup.',
    params: { holdTicks: 24, speed: 500 },
  },
  escrowPeg: {
    name: 'Escrow Peg',
    price: 5,
    summary: 'Banks 15 chips per hit. An opposite-face hit collects the pot, including that hit.',
    params: { chips: 15 },
  },
  bankShot: {
    name: 'Bank Shot',
    price: 4,
    summary: 'Cross a rail within the next three peg contacts for +50 chips.',
    params: { contacts: 3, chips: 50 },
  },
} as const satisfies Record<string, PartDef>;

export type PartId = keyof typeof PARTS;

export const PART_IDS = Object.keys(PARTS) as PartId[];
