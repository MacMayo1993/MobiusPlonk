/** Workshop consumables. One purchase loads the lead disc of the next drop. */
export const DISCS = {
  carbonCopy: {
    name: 'Carbon Copy',
    price: 3,
    symbol: '▣',
    summary: 'Copies the first peg’s scoring operations and pays them once more on landing.',
  },
  flywheel: {
    name: 'Flywheel',
    price: 3,
    symbol: '✳',
    summary: 'The first three peg hits add 15 PLONKS each and kick the wheel farther sideways.',
    charges: 3,
    chips: 15,
    kick: 105,
  },
  washer: {
    name: 'Washer',
    price: 4,
    symbol: '◎',
    summary: 'Passes straight through the first peg and collects its contact reward.',
  },
  loadedDie: {
    name: 'Loaded Die',
    price: 4,
    symbol: '⚄',
    summary: 'Starts on one. Each bounce advances a pip. Land for 10 PLONKS per pip, or 80 on six.',
    sides: 6,
    perPip: 10,
    jackpot: 80,
  },
  seamTwin: {
    name: 'Split PLONK',
    price: 5,
    symbol: '⑂',
    summary: 'Cross from blue to red to split. Both PLONKS rise and score. Once per drop.',
    riseSpeed: 175,
    leadSpeed: 185,
    twinSpeed: 85,
  },
  switchback: {
    name: 'Switchback',
    price: 4,
    symbol: '↔',
    summary: 'First peg kicks toward the nearer rail. Cross and land for +0.75 mult.',
    kick: 240,
    multMilli: 750,
  },
  honeycomb: {
    name: 'Honeycomb',
    price: 3,
    symbol: '⬡',
    summary: 'Land for +8 PLONKS per different peg hit, up to +48.',
    chips: 8,
    cells: 6,
  },
  deadeye: {
    name: 'Deadeye',
    price: 3,
    symbol: '⊙',
    summary: 'Land in your starting column for +75 PLONKS. Either end counts.',
    chips: 75,
  },
} as const;

export type DiscId = keyof typeof DISCS;
export const DISC_IDS = Object.keys(DISCS) as DiscId[];
