/** Contract gallery additions. Amounts use integer base, ticks or thousandths. */
export const EXHIBITS = {
  trapdoor: {
    name: 'Trapdoor',
    price: 7,
    summary:
      'Mark one catcher. The first eligible chip there gives up the reward, flips and flies back with its score intact. Once per drop.',
    params: {},
    tuning: [0, 10, 20, 30],
    measure: 'Return bonus in base points',
    role: 'catcher',
    mode: 'slab',
    partner: 'Bin Echo',
  },
  carousel: {
    name: 'Carousel',
    price: 6,
    summary:
      'Before release, shift the top rewards one column and the bottom rewards the other way. Tap again to reverse or reset. The sockets stay put.',
    params: {},
    tuning: [0, 8, 16, 24],
    measure: 'Bonus on the first shifted landing',
    role: 'catcher',
    mode: 'shift',
    partner: 'Jackpot Peg',
  },
  windingNumber: {
    name: 'Winding Number',
    price: 6,
    summary:
      'Count right exits as +1 and left exits as −1 for each chip. At landing, add 0.20 mult per net wrap in either direction, up to three.',
    params: {},
    tuning: [200, 250, 300, 400],
    measure: 'Mult per net wrap',
    role: 'seam',
    mode: 'auto',
    partner: 'Seam Magnet',
  },
  glassCannon: {
    name: 'Glass Cannon',
    price: 5,
    summary:
      'Each launch chip starts with +2 mult. Each direct hit on a plain peg removes 0.25 of that bonus. Aim for short paths through special pegs.',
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
      'Mark any column before release. The first chip to land there earns +40 base. Use either end. Keep or move the mark between attempts.',
    params: {},
    tuning: [40, 50, 60, 80],
    measure: 'Base on a hit',
    role: 'catcher',
    mode: 'column',
    partner: 'Deadeye',
  },
  tradingPlaces: {
    name: 'Trading Places',
    price: 7,
    summary:
      'Arm before launch to swap two chips’ multipliers on their first collision. Each keeps its base. Leave it off when the leader has the higher mult.',
    params: {},
    tuning: [0, 5, 10, 15],
    measure: 'Base for each participant after swap',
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
      'The first collision puts a token on the lower-scoring chip. Further bumps pass it to the other chip. Its holder must land to collect ×1.5 mult.',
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
      'Choose a meeting row. When the first pair is within two rows of it, draw them together for 0.6 seconds. Release both on contact or timeout. Once per drop.',
    params: {},
    tuning: [72, 84, 96, 120],
    measure: 'Pull time in seconds',
    role: 'pair',
    mode: 'row',
    partner: 'Violet Fusion',
  },
  supernova: {
    name: 'Supernova',
    price: 8,
    summary:
      'The first chip to reach 1,000 points in flight sends a shockwave two rows in every direction. The nearest two special pegs in range pulse at half strength.',
    params: {},
    tuning: [500, 600, 700, 800],
    measure: 'Pulse strength',
    role: 'pulse',
    mode: 'auto',
    partner: 'Conductor Peg',
  },
  wetPaint: {
    name: 'Wet Paint',
    price: 5,
    summary:
      'Your first six different plain pegs keep the hitting chip’s color for the next drop. Hit one with the opposite face for +16 base and +0.30 mult, once per mark.',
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
      'Tap a direct hit in the last replay. Start your next lead chip beside that peg on the opposite face, with a fresh score. Once per stage.',
    params: {},
    tuning: [0, 10, 20, 30],
    measure: 'Starting base bonus',
    role: 'launch',
    mode: 'bookmark',
    partner: 'Redshift',
  },
  stencil: {
    name: 'Stencil',
    price: 6,
    summary:
      'Pick one special peg from your last path. Stamp its last positive base gain onto a plain peg for the next drop. The first direct hit collects it.',
    params: {},
    tuning: [35, 45, 55, 70],
    measure: 'Maximum stamped base',
    role: 'imprint',
    mode: 'print',
    partner: 'Mint Peg',
  },
  badPress: {
    name: 'Bad Press',
    price: 6,
    summary:
      'Pick one Rust or Leech loss on the last receipt. Mark a plain peg. Its first direct hit next drop refunds half that loss to the chip that hit it.',
    params: {},
    tuning: [500, 600, 700, 800],
    measure: 'Refund fraction',
    role: 'imprint',
    mode: 'refund',
    partner: 'Debt Collector',
  },
  pawnShop: {
    name: 'The Pawn Shop',
    price: 6,
    summary:
      'Once per Workshop, pawn an installed single peg for $3. It plays as plain through the next Closing, then returns with its rank and stored growth.',
    params: {},
    tuning: [3, 4, 5, 6],
    measure: 'Advance',
    role: 'credit',
    mode: 'pawn',
    partner: 'Ledger Peg',
  },
  allIn: {
    name: 'All In',
    price: 7,
    summary:
      'Stake all your cash up to $8 before release. Each dollar adds +0.12 mult to the lead chip. You spend the stake whether you win or lose. Once per stage.',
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
      'Reserve one shelf item for the next Workshop. Pay $1 now toward its locked price. Buy it then or lose the deposit. The hold survives rerolls.',
    params: {},
    tuning: [0, 1, 2, 3],
    measure: 'Extra discount on collection',
    role: 'credit',
    mode: 'reserve',
    partner: 'Pocket Magnet',
  },
  forbiddenFruit: {
    name: 'Forbidden Fruit',
    price: 7,
    summary:
      'Choose one exposed Rust or Leech. Its first direct hit each drop pays back the drain as a gain instead. Plain hits on that chip then pay half for the drop.',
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
      'Move one Rust or Leech to a plain, unstamped socket before Preview. It stays pinned for that round. Put it beside a Quotient Peg or out of a busy lane.',
    params: {},
    tuning: [0, 10, 20, 30],
    measure: 'On first direct hit per stage',
    role: 'hazard',
    mode: 'pin',
    partner: 'Quotient Peg',
  },
  rubberBand: {
    name: 'Rubber Band',
    price: 7,
    summary:
      'Stretch a band between two nearby pegs before release. It rebounds the first three impacts, then snaps. Set the angle to feed a favorite special.',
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
      'Choose up to two plain pegs to phase out for the next drop. Open a straight lane through a crowded row. Tap again to restore them before launch.',
    params: {},
    tuning: [0, 10, 20, 30],
    measure: 'First passage bonus',
    role: 'surface',
    mode: 'hide',
    partner: 'Glass Cannon',
  },
  mobiusScissors: {
    name: 'Möbius Scissors',
    price: 8,
    summary:
      'Mark a horizontal cut. The first chip across it splits into two opposite faces. The new chip takes half the base, rounded down, and starts at ×1 mult.',
    params: {},
    tuning: [0, 8, 16, 24],
    measure: 'Extra base for the new chip',
    role: 'split',
    mode: 'cut',
    partner: 'Inheritance Peg',
  },
  antipodalTwins: {
    name: 'Antipodal Twins',
    price: 8,
    summary:
      'A shadow mirrors your lead chip across the board center. The first two distinct special pegs it touches pay half-strength pulses to the real chip.',
    params: {},
    tuning: [500, 600, 700, 800],
    measure: 'Pulse strength',
    role: 'pulse',
    mode: 'auto',
    partner: 'Chain Bell',
  },
  kleinBottle: {
    name: 'Klein Bottle',
    price: 8,
    summary:
      'Choose a side rail. On the first clean exit through it per chip, return on the opposite side at the reflected height. Gravity still flips once.',
    params: {},
    tuning: [0, 10, 20, 30],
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
  const value =
    id === 'binaryStar'
      ? n / 120 + ' s'
      : ['supernova', 'badPress', 'antipodalTwins'].includes(id)
        ? n / 10 + '%'
        : id === 'forbiddenFruit'
          ? n + ' / ' + (n / 100).toFixed(2)
          : ['allIn', 'glassCannon', 'hotPotato', 'windingNumber'].includes(id)
            ? (n / 1000).toFixed(2)
            : String(n);
  return EXHIBITS[id].measure + ' · ' + value;
}
export const EXHIBIT_RULES = {
  trapSpeed: 260,
  maxWraps: 3,
  decay: 250,
  shareDivisor: 4,
  tokenTicks: 24,
  pull: 1150,
  maxPullSpeed: 210,
  novaThreshold: 1000,
  novaOffer: 750,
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
