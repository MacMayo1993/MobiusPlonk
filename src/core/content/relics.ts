/**
 * Relics: run-wide modifiers bought in the workshop. Section 6 of the design document.
 * Data only; the rules engine applies them. Multipliers are in thousandths.
 */

export interface RelicDef {
  readonly name: string;
  readonly price: number;
  readonly summary: string;
  readonly params: Readonly<Record<string, number>>;
}

export const RELICS = {
  twistedRibbon: {
    name: 'Twisted Ribbon',
    price: 6,
    summary: 'Rail crossing → +0.60 mult instead of +0.25.',
    params: { seamMultMilli: 600 },
  },
  twinHopper: {
    name: 'Twin Hopper',
    price: 8,
    summary: 'Last drop of each stage → launch 2 discs.',
    params: { discs: 2 },
  },
  brassResonance: {
    name: 'Brass Resonance',
    price: 7,
    summary: 'Every sixth direct hit per drop → +0.80 mult.',
    params: { every: 6, multMilli: 800 },
  },
  polarityPolish: {
    name: 'Polarity Polish',
    price: 6,
    summary: 'Plain peg hit → +15 chips on blue, +0.30 mult on red.',
    params: { cobaltChips: 15, vermilionMultMilli: 300 },
  },
  pocketMagnet: {
    name: 'Pocket Magnet',
    price: 7,
    summary: 'Red disc lands → +$2.',
    params: { cash: 2 },
  },
  extraToken: {
    name: 'Extra Token',
    price: 9,
    summary: 'Each later stage → +1 drop.',
    params: { drops: 1 },
  },
  steadyHand: {
    name: 'Steady Hand',
    price: 5,
    summary: 'Drop meter → 30% slower.',
    params: { meterSpeedMilli: 700 },
  },
  gildedNotch: {
    name: 'Gilded Notch',
    price: 6,
    summary: 'Gold notch → twice as wide.',
    params: { critWidthMilli: 2000 },
  },
  groundingStrap: {
    name: 'Grounding Strap',
    price: 6,
    summary: 'First Rift negadisc each round → cleansed on return.',
    params: {},
  },
  lookingGlass: {
    name: 'Looking Glass',
    price: 7,
    summary: 'Land in the mirror of the previous drop’s last bin → ×1.5 payout, once per drop.',
    params: { factor: 1500 },
  },
  fullHouse: {
    name: 'Full House',
    price: 7,
    summary: 'Fourth distinct bin in a round → +$5 and +60 chips.',
    params: { count: 4, cash: 5, chips: 60 },
  },
  bookends: {
    name: 'Bookends',
    price: 7,
    summary: 'Ordinary discs land in both rows in one drop → +1.00 mult.',
    params: { mult: 1000 },
  },
} as const satisfies Record<string, RelicDef>;

export type RelicId = keyof typeof RELICS;

export const RELIC_IDS = Object.keys(RELICS) as RelicId[];
