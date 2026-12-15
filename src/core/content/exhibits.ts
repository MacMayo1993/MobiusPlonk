/** Contract gallery additions. Amounts use integer base, ticks or thousandths. */
export const EXHIBITS = {
  trapdoor: {
    name: 'Trapdoor',
    price: 7,
    summary:
      'Trade the first +40 catcher for a return flight with +24 base on the opposite face. Pick any catcher to override Auto. Once per drop.',
    params: {},
    tuning: [24, 36, 48, 64],
    measure: 'Return bonus in base points',
    role: 'catcher',
    mode: 'slab',
    partner: 'Bin Echo',
  },
  carousel: {
    name: 'Carousel',
    price: 6,
    summary:
      'First landing pays +16 base and ×1.20. Shift the rows in opposite directions before launch for +48 base and ×1.50 instead.',
    params: {},
    tuning: [48, 60, 72, 96],
    measure: 'Bonus on the first shifted landing',
    role: 'catcher',
    mode: 'shift',
    partner: 'Jackpot Peg',
  },
  windingNumber: {
    name: 'Winding Number',
    price: 6,
    summary:
      'Each net rail wrap adds +0.30 mult and +25% at landing. Opposite exits cancel. After a clean wrap, count at least one and at most three.',
    params: {},
    tuning: [300, 400, 500, 600],
    measure: 'Mult per net wrap, minimum one after crossing',
    role: 'seam',
    mode: 'auto',
    partner: 'Seam Magnet',
  },
  glassCannon: {
    name: 'Glass Cannon',
    price: 5,
    summary:
      'Each launch chip starts with +2 mult. Plain hits chip away 0.25 at a time. Keep the last quarter of the bonus even on long paths.',
    params: {},
    tuning: [2000, 2250, 2500, 3000],
    measure: 'Opening bonus',
    role: 'launch',
    mode: 'auto',
    partner: 'Furnace Peg',
  },
  calledShot: {
    name: 'Called Shot',
    price: 5,
    summary:
      'Pick a column. First bullseye at either end pays +60 base and ×1.75. First adjacent landing pays +15 base and ×1.20. Both can pay.',
    params: {},
    tuning: [60, 80, 100, 120],
    measure: 'Base on target · adjacent pays ¼',
    role: 'catcher',
    mode: 'column',
    partner: 'Deadeye',
  },
  tradingPlaces: {
    name: 'Trading Places',
    price: 7,
    summary:
      'First bump gives both chips +16 base and +50% at landing. Swap mult if it helps. If one lands before a bump with a partner in flight, pay half.',
    params: {},
    tuning: [16, 24, 32, 48],
    measure: 'Base per chip on first bump · half without a bump',
    role: 'collision',
    mode: 'toggle',
    partner: 'Sidecar',
  },
  quantumEntanglement: {
    name: 'Quantum Entanglement',
    price: 7,
    summary:
      'Link the first two flying chips until landing or fusion. Share 25% of direct peg base, up to 60 each. Each recipient earns +25% at landing once.',
    params: {},
    tuning: [60, 80, 100, 120],
    measure: 'Shared base cap per recipient',
    role: 'pair',
    mode: 'auto',
    partner: 'Twin Hopper',
  },
  hotPotato: {
    name: 'Hot Potato',
    price: 6,
    summary:
      'The second chip of the first flying pair starts with the token. Bumps pass it between chips. Whoever lands with it earns ×1.5 mult, once per drop.',
    params: {},
    tuning: [1500, 1600, 1700, 1850],
    measure: 'Landing factor',
    role: 'collision',
    mode: 'auto',
    partner: 'Billiard Resonance',
  },
  binaryStar: {
    name: 'Binary Star',
    price: 8,
    summary:
      'Pull the first pair near your row together for 0.6s. Each gets +24 base, ×1.25 mult and +50% at landing. Bump during the pull for +0.50 mult.',
    params: {},
    tuning: [1250, 1350, 1450, 1600],
    measure: 'Mult factor per chip',
    role: 'pair',
    mode: 'row',
    partner: 'Violet Fusion',
  },
  supernova: {
    name: 'Supernova',
    price: 8,
    summary:
      'First chip to reach 400 in flight pulses the two nearest specials at half strength. That chip earns +25% at landing per special targeted.',
    params: {},
    tuning: [500, 650, 800, 1000],
    measure: 'Pulse strength',
    role: 'pulse',
    mode: 'auto',
    partner: 'Conductor Peg',
  },
  wetPaint: {
    name: 'Wet Paint',
    price: 5,
    summary:
      'Revisit up to six plain pegs marked last drop. Each pays +8 base and +10% at landing. Opposite face pays +16, +0.30 mult and +20% instead.',
    params: {},
    tuning: [6, 7, 8, 10],
    measure: 'Maximum marks',
    role: 'path',
    mode: 'auto',
    partner: 'Antipode Launcher',
  },
  afterimage: {
    name: 'Afterimage',
    price: 7,
    summary:
      'Follow the last drop’s top chip. Touch three of its marked pegs in different rows with one chip to earn +20 base, then +0.30 mult, then ×1.25 mult.',
    params: {},
    tuning: [20, 30, 40, 50],
    measure: 'First reward in base points',
    role: 'path',
    mode: 'auto',
    partner: 'Ghost Reel',
  },
  bookmark: {
    name: 'Bookmark',
    price: 8,
    summary:
      'Pick a hit from the last path. Launch an extra chip from that peg on the opposite face with +12 base. Keep your normal launch. Once per stage.',
    params: {},
    tuning: [12, 20, 30, 45],
    measure: 'Extra chip’s base bonus',
    role: 'launch',
    mode: 'bookmark',
    partner: 'Redshift',
  },
  stencil: {
    name: 'Stencil',
    price: 6,
    summary:
      'First plain hit copies the best recent special hit (up to 40 base) and earns +30% at landing. Aim at a socket for +12 extra base and +60% instead.',
    params: {},
    tuning: [40, 55, 70, 90],
    measure: 'Copy limit in base points',
    role: 'imprint',
    mode: 'print',
    partner: 'Mint Peg',
  },
  badPress: {
    name: 'Bad Press',
    price: 6,
    summary:
      'First plain hit refunds the last drain (up to 60 base or 0.60 mult) and earns +50% at landing. Aim for +12 extra base and +100% instead.',
    params: {},
    tuning: [1000, 1250, 1500, 2000],
    measure: 'Refund before cap',
    role: 'imprint',
    mode: 'refund',
    partner: 'Debt Collector',
  },
  pawnShop: {
    name: 'The Pawn Shop',
    price: 6,
    summary:
      'Once per Workshop, pawn one unpaired peg for $4. It plays as plain through the next Closing, then returns with its rank and growth.',
    params: {},
    tuning: [4, 5, 6, 7],
    measure: 'Advance',
    role: 'credit',
    mode: 'pawn',
    partner: 'Ledger Peg',
  },
  allIn: {
    name: 'All In',
    price: 7,
    summary:
      'Stake up to $8 once per stage. Each dollar adds +0.12 mult on launch and +12.5% at landing to your lead chip. Dark releases cancel the bet.',
    params: {},
    tuning: [120, 140, 160, 180],
    measure: 'Mult per dollar',
    role: 'stake',
    mode: 'stake',
    partner: 'Mint Peg',
  },
  layaway: {
    name: 'Layaway',
    price: 5,
    summary:
      'Reserve a shelf item through rerolls. Pay $1 toward its price now and save up to $2 more next Workshop. Collect then or lose the deposit.',
    params: {},
    tuning: [2, 3, 4, 5],
    measure: 'Maximum extra discount on collection',
    role: 'credit',
    mode: 'reserve',
    partner: 'Pocket Magnet',
  },
  forbiddenFruit: {
    name: 'Forbidden Fruit',
    price: 7,
    summary:
      'Reverse the first exposed drain (up to 40 base or 0.40 mult) for +50% at landing. Next plain hit pays half. Target a drain for +100% and no penalty.',
    params: {},
    tuning: [40, 50, 60, 80],
    measure: 'Conversion cap in base or mult',
    role: 'hazard',
    mode: 'fruit',
    partner: 'Vanishing Point',
  },
  safetyPin: {
    name: 'Safety Pin',
    price: 7,
    summary:
      'Block the first exposed drain each stage for +12 base and +50% at landing. Move a drain before Preview starts for +24 base and +100% there instead.',
    params: {},
    tuning: [24, 36, 48, 60],
    measure: 'Base at pinned socket · half on Auto',
    role: 'hazard',
    mode: 'pin',
    partner: 'Quotient Peg',
  },
  rubberBand: {
    name: 'Rubber Band',
    price: 7,
    summary:
      'First hit on each anchor adds +16 base. Each rebound gives +16 base, +0.20 mult and +25% at landing. Three rebounds per drop.',
    params: {},
    tuning: [3, 4, 5, 6],
    measure: 'Impacts per drop',
    role: 'surface',
    mode: 'band',
    partner: 'Bank Shot',
  },
  vanishingPoint: {
    name: 'Vanishing Point',
    price: 6,
    summary:
      'First plain hit gives +16 base, a half pulse and +15% at landing. Phase up to two pegs for +32 base, ×1.20 mult, a full pulse and +25% per passage.',
    params: {},
    tuning: [32, 44, 56, 72],
    measure: 'Base per phased socket · half on Auto',
    role: 'surface',
    mode: 'hide',
    partner: 'Glass Cannon',
  },
  mobiusScissors: {
    name: 'Möbius Scissors',
    price: 8,
    summary:
      'The first chip across your cut keeps its score. Its opposite-face twin copies half the base, up to 120, then adds +16 base. The twin starts at ×1 mult.',
    params: {},
    tuning: [16, 24, 36, 48],
    measure: 'Extra base for the new chip',
    role: 'split',
    mode: 'cut',
    partner: 'Inheritance Peg',
  },
  antipodalTwins: {
    name: 'Antipodal Twins',
    price: 8,
    summary:
      'Your lead chip casts a mirrored shadow. Its first two distinct specials pulse at 65% strength and each add +30% to the lead chip at landing.',
    params: {},
    tuning: [650, 750, 850, 1000],
    measure: 'Pulse strength',
    role: 'pulse',
    mode: 'auto',
    partner: 'Chain Bell',
  },
  kleinBottle: {
    name: 'Klein Bottle',
    price: 8,
    summary:
      'Each chip’s first clean exit on your chosen rail gives +40 base, ×1.25 mult and +75% at landing. Return at the reflected height on the other side.',
    params: {},
    tuning: [40, 55, 70, 90],
    measure: 'Base on the redirected exit',
    role: 'seam',
    mode: 'side',
    partner: 'Aperture Shift',
  },
} as const;
export type Exhibit = keyof typeof EXHIBITS;
export function isExhibit(id: string): id is Exhibit {
  return Object.hasOwn(EXHIBITS, id);
}
export function strength(id: Exhibit, rank = 0): number {
  return EXHIBITS[id].tuning[rank] ?? EXHIBITS[id].tuning[0];
}
export function tuningText(id: Exhibit, rank: number) {
  const n = strength(id, rank);
  if (id === 'stencil' || id === 'forbiddenFruit') {
    const percent = (100 * n) / strength(id);
    return id === 'stencil'
      ? 'Copy ' + percent + '% · up to ' + n + ' base'
      : 'Convert ' + percent + '% · up to ' + n + ' base or ' + (n / 100).toFixed(2) + ' mult';
  }
  const value =
    id === 'pawnShop' || id === 'layaway'
      ? '$' + n
      : id === 'binaryStar'
        ? '×' + (n / 1000).toFixed(2)
        : ['supernova', 'badPress', 'antipodalTwins'].includes(id)
          ? n / 10 + '%'
          : ['allIn', 'glassCannon', 'hotPotato', 'windingNumber'].includes(id)
            ? (n / 1000).toFixed(2)
            : String(n);
  return EXHIBITS[id].measure + ' · ' + value;
}
// Additional share of the earning chip's landing score, in thousandths.
// Hits on one card add together, then distinct cards multiply in gallery order.
export const LANDING_BONUS = {
  calledShot: { exact: 750, adjacent: 200 },
  carousel: { aligned: 200, shifted: 500 },
  binaryStar: { pull: 500 },
  kleinBottle: { exit: 750 },
  windingNumber: { wrap: 250 },
  tradingPlaces: { bump: 500, miss: 250 },
  quantumEntanglement: { firstShare: 250 },
  supernova: { special: 250 },
  antipodalTwins: { special: 300 },
  wetPaint: { same: 100, opposite: 200 },
  stencil: { auto: 300, aimed: 600 },
  badPress: { auto: 500, aimed: 1000 },
  allIn: { dollar: 125 },
  forbiddenFruit: { auto: 500, aimed: 1000 },
  safetyPin: { auto: 500, aimed: 1000 },
  rubberBand: { bounce: 250 },
  vanishingPoint: { auto: 150, aimed: 250 },
} as const;

export const EXHIBIT_RULES = {
  trapSpeed: 260,
  maxWraps: 3,
  decay: 250,
  glassKeepMilli: 250,
  alignedBase: 16,
  nearMissMilli: 250,
  pullBase: 24,
  pullTicks: 72,
  passageFactor: 1200,
  reflectionFactor: 1250,
  pullCollisionMult: 500,
  bandBase: 16,
  bandMult: 200,
  autoPulse: 500,
  splitCopyCap: 120,
  aimedPrintBase: 12,
  sourMilli: 500,
  shareDivisor: 4,
  tokenTicks: 24,
  pull: 1150,
  maxPullSpeed: 210,
  novaThreshold: 400,
  paintSameBase: 8,
  paintBase: 16,
  paintMult: 300,
  trailMult: 300,
  trailFactor: 1250,
  historyLimit: 12,
  maxStake: 8,
  refundBase: 60,
  refundMult: 600,
  bandRestitution: 0.92,
  bandKick: 175,
};
