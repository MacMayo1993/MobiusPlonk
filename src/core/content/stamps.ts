/**
 * Stamps (Motif cards on screen): a style set on a peg or a gallery card, bought in the workshop
 * shop. Each is a school of art or mathematics, and pays the way that school sees the board.
 * Parts are the machine's engine; styles change how the pegs themselves pay, plain or not. One
 * style per peg (a new one replaces the old). A style on a peg the house plants a hazard on
 * sleeps for that round: the hazard wins. Data only; behaviour is in sim/simulateDrop.ts.
 * Multipliers are in thousandths.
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
    summary: 'Card only. The gallery holds more inside than out: a seventh frame while held.',
    params: {},
  },
  euclidean: {
    name: 'Euclidean',
    price: 3,
    summary: 'Hit → +40 PLONKS while the PLONK has never crossed a rail; +20 once it has.',
    params: { flatChips: 40, chips: 20 },
  },
  surreal: {
    name: 'Surreal',
    price: 3,
    summary:
      'Hit → the reverse of a plain peg: a blue PLONK adds +0.40 mult, a red one +40 PLONKS.',
    params: { multMilli: 400, chips: 40 },
  },
  abstract: {
    name: 'Abstract',
    price: 5,
    summary: 'Hit → ×1.35 mult on a bare peg; ×1.15 if a part is on it.',
    params: { plainFactorMilli: 1350, factorMilli: 1150, cardFactorMilli: 1250 },
  },
  renaissance: {
    name: 'Renaissance',
    price: 3,
    summary: 'Hit → +$1, or +$2 from a red PLONK, reborn through the twist.',
    params: { cash: 1, rebornCash: 2 },
  },
  fractal: {
    name: 'Fractal',
    price: 4,
    summary: 'Hit → the peg scores again at half size, then again at quarter size.',
    params: { firstMilli: 500, secondMilli: 250 },
  },
  minimalist: {
    name: 'Minimalist',
    price: 4,
    summary: 'Drop end → ×1.3 mult if PLONKS struck a neighbouring peg but never this one.',
    params: { factorMilli: 1300, cardFactorMilli: 1200 },
  },
} as const satisfies Record<string, StampDef>;

export type StampId = keyof typeof STAMPS;

export const STAMP_IDS = Object.keys(STAMPS) as StampId[];

export const PEG_STAMP_IDS = STAMP_IDS.filter((id) => id !== 'nonEuclidean');

/** What each style does on a gallery card, once per drop at settlement. */
export const CARD_STAMP_EFFECT: Record<StampId, string> = {
  euclidean: '+40 PLONKS per drop if no PLONK crossed a rail; +20 if one did.',
  surreal: 'Reverses the last PLONK to land: +0.40 mult if it was blue, +40 PLONKS if red.',
  abstract: '×1.25 mult per drop.',
  renaissance: '+$1 per drop, or +$2 if the last PLONK to land was red.',
  fractal: 'Repeats this card’s first bonus at half size, then at quarter size.',
  minimalist: '×1.20 mult if this card earned nothing of its own this drop.',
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
