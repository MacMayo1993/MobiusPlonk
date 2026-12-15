export const RACK_SIZE = 3;
/** Extra personal landing rate, in thousandths, when a design triggers. */
export const DISC_RANK_BONUS = [0, 150, 300, 300] as const;
/** One copy can be armed for the lead chip. Ranks belong to the design. */
export const DISCS = {
  carbonCopy: {
    name: 'Carbon Copy',
    price: 3,
    symbol: '▣',
    landingMilli: 500,
    summary: 'Repeat the first scoring hit at landing and gain +50%.',
  },
  flywheel: {
    name: 'Flywheel',
    price: 3,
    symbol: '✳',
    summary: 'First 3 hits kick sideways. Each earns +15 base and +20% at landing.',
    charges: 3,
    landingMilli: 200,
    chips: 15,
    kick: 105,
  },
  washer: {
    name: 'Washer',
    price: 4,
    symbol: '◎',
    landingMilli: 1500,
    summary:
      'Pass through the first peg, score it and pulse its neighbors. +150% at landing per pass.',
  },
  loadedDie: {
    name: 'Loaded Die',
    price: 4,
    symbol: '⚄',
    summary:
      'Each bounce advances a pip. Land for +10 base and +15% per pip. Six pays +80 and +150%.',
    sides: 6,
    landingMilli: 150,
    jackpotMilli: 1500,
    perPip: 10,
    jackpot: 80,
  },
  seamTwin: {
    name: 'Split PLONK',
    price: 5,
    symbol: '⑂',
    summary:
      'First blue-to-red crossing splits the chip. Both gain +75% at landing. Stay whole for +35%.',
    riseSpeed: 175,
    landingMilli: 750,
    intactMilli: 350,
    leadSpeed: 185,
    twinSpeed: 85,
  },
  switchback: {
    name: 'Switchback',
    price: 4,
    symbol: '↔',
    summary:
      'Kick toward the rail for +50%. First crossing adds +0.75 mult. First 3 add +150% each.',
    kick: 240,
    landingMilli: 1500,
    kickMilli: 500,
    limit: 3,
    multMilli: 750,
  },
  honeycomb: {
    name: 'Honeycomb',
    price: 3,
    symbol: '⬡',
    summary: 'Each different peg hit adds +8 base and +10% at landing. Counts 6 pegs.',
    chips: 8,
    cells: 6,
    landingMilli: 100,
  },
  deadeye: {
    name: 'Deadeye',
    price: 3,
    symbol: '⊙',
    summary:
      'Land in your starting column at either end for +75 base and +200%. One column off pays +50%.',
    chips: 75,
    landingMilli: 2000,
    nearMilli: 500,
  },
} as const;

export type DiscId = keyof typeof DISCS;
export const DISC_IDS = Object.keys(DISCS) as DiscId[];
