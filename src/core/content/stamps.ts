/**
 * Motifs are card and peg finishes bought in the workshop. Parts are the machine's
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
  nonEuclidean: {
    name: 'Non-Euclidean',
    price: 9,
    summary: 'Card only. Opens a seventh gallery frame while held.',
    params: {},
  },
  euclidean: {
    name: 'Euclidean',
    price: 3,
    summary: '+30 PLONKS every time the peg is hit.',
    params: { chips: 30 },
  },
  surreal: {
    name: 'Surreal',
    price: 3,
    summary: '+0.40 multiplier every time the peg is hit.',
    params: { multMilli: 400 },
  },
  abstract: {
    name: 'Abstract',
    price: 5,
    summary:
      'First activation of this peg each drop gives ×1.25 mult. Later activations add +0.25 mult.',
    params: { factorMilli: 1250 },
  },
  renaissance: {
    name: 'Renaissance',
    price: 3,
    summary: '+$1 every time the peg is hit.',
    params: { cash: 1 },
  },
  fractal: {
    name: 'Fractal',
    price: 4,
    summary: 'The peg scores twice, part and all.',
    params: {},
  },
  minimalist: {
    name: 'Minimalist',
    price: 4,
    summary: 'Multiplier ×1.2 at the end of every drop that does not touch the peg.',
    params: { factorMilli: 1200 },
  },
} as const satisfies Record<string, StampDef>;

export type StampId = keyof typeof STAMPS;

export const STAMP_IDS = Object.keys(STAMPS) as StampId[];

export const PEG_STAMP_IDS = STAMP_IDS.filter((id) => id !== 'nonEuclidean');

export const CARD_STAMP_EFFECT: Record<StampId, string> = {
  euclidean: '+30 PLONKS per drop.',
  surreal: '+0.40 mult per drop.',
  abstract: '×1.25 mult per drop.',
  renaissance: '+$1 per drop.',
  fractal: 'Repeat this card’s first direct reward, including payout factors, at settlement.',
  minimalist:
    '×1.20 mult if this card gave no direct reward this drop. Movement and extra chips alone still qualify.',
  nonEuclidean: 'Opens a seventh gallery frame while held. One per gallery.',
};

/** Old saves name the styles' predecessors. */
export const RENAMED_STAMPS: Readonly<Record<string, StampId>> = {
  negative: 'nonEuclidean',
  foil: 'euclidean',
  lacquer: 'surreal',
  gilt: 'abstract',
  goldLeaf: 'renaissance',
  echoSeal: 'fractal',
  steel: 'minimalist',
};

/** Stamps on sale in each workshop. */
export const SHOP_STAMPS = 2;
