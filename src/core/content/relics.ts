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
    summary: 'Seam crossings add +0.60 multiplier instead of +0.25.',
    params: { seamMultMilli: 600 },
  },
  twinHopper: {
    name: 'Twin Hopper',
    price: 8,
    summary: 'The last drop of each round launches two discs.',
    params: { discs: 2 },
  },
  brassResonance: {
    name: 'Brass Resonance',
    price: 7,
    summary: 'Every sixth direct peg hit in a drop adds +0.80 multiplier.',
    params: { every: 6, multMilli: 800 },
  },
  polarityPolish: {
    name: 'Polarity Polish',
    price: 6,
    summary: 'Plain cobalt hits give 15 chips; plain vermilion hits give +0.30 multiplier.',
    params: { cobaltChips: 15, vermilionMultMilli: 300 },
  },
  pocketMagnet: {
    name: 'Pocket Magnet',
    price: 7,
    summary: '+2 cash for each disc that lands vermilion side up.',
    params: { cash: 2 },
  },
  extraToken: {
    name: 'Extra Token',
    price: 9,
    summary: '+1 drop in each later round.',
    params: { drops: 1 },
  },
} as const satisfies Record<string, RelicDef>;

export type RelicId = keyof typeof RELICS;

export const RELIC_IDS = Object.keys(RELICS) as RelicId[];
