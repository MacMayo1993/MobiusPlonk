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
      'First landing adds +16 base. Shift the prizes in opposite directions before release to earn +48 instead. Tap Reset to realign.',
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
      'Land after a clean wrap for +0.30 mult. Count right exits as +1 and left as −1. Two or three net wraps in either direction pay double or triple.',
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
      'Pick a column at either end. The first exact landing adds +60 base. The first landing one column away adds +15. You can score both.',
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
      'First bump gives both chips +16 base. Swap mult only if the pair scores more. No bump before landing? Earn +8 each if another chip is flying.',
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
      'Link the first two chips flying together. Each receives 25% of the other’s positive base from direct peg hits, rounded down. The link ends on landing or fusion.',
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
      'Pull the first pair within two rows of your mark together for 0.6 seconds. Each gets +24 base and ×1.25 mult. Bump during the pull for +0.50 mult each.',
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
      'Reach 400 points in flight to pulse the two nearest special pegs at half strength from anywhere on the board. Once per drop.',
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
      'Mark the first six different plain pegs for the next drop. Revisit a mark for +8 base, or match it with the opposite face for +16 base and +0.30 mult. Once per mark.',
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
      'Your first plain hit copies the best of the last drop’s 12 latest special base gains, up to 40. Aim at a socket for +12 extra base there.',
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
      'The first plain hit refunds the last Rust or Leech loss, up to 60 base or 0.60 mult. Choose a loss and mark a socket for +12 extra base there.',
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
      'Stake up to $8 once per stage. Spend it on release for +0.12 mult per dollar on the lead chip. Dark launches cancel the bet.',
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
      'Reverse the first exposed Rust or Leech hit for up to 40 base or 0.40 mult. That chip’s next plain hit pays half. Pick a specific drain to skip the penalty.',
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
      'Block the first exposed Rust or Leech hit each stage for +12 base. Move a drain before Preview’s first drop to protect that socket for +24 instead.',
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
      'Earn +16 base on each anchor’s first hit. Each rebound adds +16 base and +0.20 mult. The band snaps after three rebounds and resets next drop.',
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
      'First plain hit adds +16 base and pulses neighbors at half strength. Or phase up to two plain pegs for +32 base, ×1.20 mult and a full pulse on first passage through each.',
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
      'Mirror your lead chip across the board center. Its shadow pulses the first two distinct specials it touches at 65% strength for the real chip.',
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
      'Choose a rail. Each chip’s first clean exit there adds +40 base and ×1.25 mult. Return on the other side at the reflected height.',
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
