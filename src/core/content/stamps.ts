/**
 * Stamps: finishes struck onto a peg, bought in the workshop shop. Parts are the machine's
 * engine; stamps upgrade the pegs themselves, plain or not. One stamp per peg (a new one replaces
 * the old). A stamp on a peg the house plants a hazard on sleeps for that round: the hazard wins.
 * Data only; behaviour is in sim/simulateDrop.ts. Multipliers are in thousandths.
 */

export interface StampDef {
  readonly name: string;
  readonly price: number;
  /** One sentence for cards and the socket list. */
  readonly summary: string;
  readonly params: Readonly<Record<string, number>>;
}

export const STAMPS = {
  negative: {
    name: 'Negative',
    price: 9,
    summary: 'Card only. Opens a seventh gallery frame while held.',
    params: {},
  },
  foil: {
    name: 'Foil',
    price: 3,
    summary: '+30 chips every time the peg is hit.',
    params: { chips: 30 },
  },
  lacquer: {
    name: 'Lacquer',
    price: 3,
    summary: '+0.40 multiplier every time the peg is hit.',
    params: { multMilli: 400 },
  },
  gilt: {
    name: 'Gilt',
    price: 5,
    summary: 'Multiplier ×1.25 every time the peg is hit.',
    params: { factorMilli: 1250 },
  },
  goldLeaf: {
    name: 'Gold Leaf',
    price: 3,
    summary: '+$1 every time the peg is hit.',
    params: { cash: 1 },
  },
  echoSeal: {
    name: 'Echo Seal',
    price: 4,
    summary: 'The peg scores twice, part and all.',
    params: {},
  },
  steel: {
    name: 'Steel',
    price: 4,
    summary: 'Multiplier ×1.2 at the end of every drop that does not touch the peg.',
    params: { factorMilli: 1200 },
  },
} as const satisfies Record<string, StampDef>;

export type StampId = keyof typeof STAMPS;

export const STAMP_IDS = Object.keys(STAMPS) as StampId[];

export const PEG_STAMP_IDS = STAMP_IDS.filter((id) => id !== 'negative');

export const CARD_STAMP_EFFECT: Record<StampId, string> = {
  foil: '+30 chips per drop.',
  lacquer: '+0.40 mult per drop.',
  gilt: '×1.25 mult per drop.',
  goldLeaf: '+$1 per drop.',
  echoSeal: 'Repeat this card’s first scored bonus once at settlement.',
  steel: '×1.20 mult if this card had no scored bonus this drop.',
  negative: 'Opens a seventh gallery frame while held. One per gallery.',
};

/** Stamps on sale in each workshop. */
export const SHOP_STAMPS = 2;
