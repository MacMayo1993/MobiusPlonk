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
    summary: 'The first three peg hits add 15 chips each and kick the wheel farther sideways.',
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
    summary: 'Starts on one. Each bounce advances a pip. Land for 10 chips per pip, or 80 on six.',
    sides: 6,
    perPip: 10,
    jackpot: 80,
  },
} as const;
export type DiscId = keyof typeof DISCS;
export const DISC_IDS = Object.keys(DISCS) as DiscId[];
