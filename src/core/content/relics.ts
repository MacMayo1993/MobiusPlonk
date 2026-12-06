/**
 * Relics: run-wide modifiers bought in the workshop. Section 6 of the design document.
 * Data only; the rules engine applies them. Multipliers are in thousandths.
 */

import { PHYSICS } from './physics.ts';

export interface RelicDef {
  readonly name: string;
  readonly price: number;
  readonly summary: string;
  readonly params: Readonly<Record<string, number>>;
  /** Legendary Savant master cards mounted in the top 6-frame Gallery Vitrine. */
  readonly tier?: 'savant';
  /** Artistic movement / rule-modifier style shown under the Savant's name. */
  readonly style?: string;
  /** Short plain-English perk line shown on the front of portrait Savant cards. */
  readonly shortPerk?: string;
  /** Brief callout popped above the vitrine frame when this Savant fires. */
  readonly callout?: string;
  readonly era?: string;
}

/** Maximum Relic & Savant frames in the top-of-board Gallery Vitrine. */
export const GALLERY_SLOTS = 6;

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
  savantMagritte: {
    name: 'René Magritte',
    price: 10,
    tier: 'savant',
    style: 'Surrealism',
    shortPerk: 'Any flip makes twins · 10 per 10s',
    callout: 'TWIN!',
    era: '1898–1967',
    summary:
      'Flip at a rail or gate to make a blue and a red chip. Twins can split again. All chips share 10 copies per 10 seconds of play.',
    params: { maxCopies: 10, windowTicks: 10 * PHYSICS.tickHz },
  },
  savantDali: {
    name: 'Salvador Dalí',
    price: 10,
    tier: 'savant',
    style: 'Oneiric',
    shortPerk: 'Slot hits splash to side slots',
    callout: 'SPLASH!',
    era: '1904–1989',
    summary:
      'ONEIRIC: Landing in any slot also triggers the left and right neighbor slots at full value.',
    params: {},
  },
  savantEscher: {
    name: 'M.C. Escher',
    price: 10,
    tier: 'savant',
    style: 'Tessellation',
    shortPerk: '1st slot hit warps back to top',
    callout: 'WARP!',
    era: '1898–1972',
    summary:
      'TESSELLATION: The first time a chip lands in a slot, it warps back to the top for a second full drop.',
    params: {},
  },
  savantChirico: {
    name: 'G. de Chirico',
    price: 10,
    tier: 'savant',
    style: 'Metaphysical',
    shortPerk: 'Every peg hit fires its mirror',
    callout: 'MIRROR!',
    era: '1888–1978',
    summary:
      'METAPHYSICAL: Every peg a chip hits also fires the mirror peg on the opposite side of the board.',
    params: { blueChips: 24, redMultMilli: 400 },
  },
  savantMiro: {
    name: 'Joan Miró',
    price: 10,
    tier: 'savant',
    style: 'Abstract',
    shortPerk: '3 struck pegs link & chain-fire',
    callout: '★ WEB!',
    era: '1893–1983',
    summary:
      'ABSTRACT: Every 3 pegs hit in a drop link together for the round; hitting any one fires them all.',
    params: { minLinks: 3, maxLinks: 6, chipsPerLink: 25, multPerLinkMilli: 250 },
  },
  savantMobius: {
    name: 'August Möbius',
    price: 11,
    tier: 'savant',
    style: 'Topology',
    shortPerk: 'Every flip doubles (×2) score',
    callout: '×2 FLIP!',
    era: '1790–1868',
    summary: 'TOPOLOGY: Every time a chip flips on the band, double (×2) its chips and mult.',
    params: { maxChipsAdd: 100000, maxMultAddMilli: 20000 },
  },
} as const satisfies Record<string, RelicDef>;

export type RelicId = keyof typeof RELICS;

export const ALL_RELIC_IDS = Object.keys(RELICS) as RelicId[];

export const SAVANT_IDS = ALL_RELIC_IDS.filter(
  (id) => (RELICS[id] as RelicDef).tier === 'savant',
) as RelicId[];

/** Standard (non-Savant) relic ids; preserved for deterministic golden fixtures and standard pools. */
export const RELIC_IDS = ALL_RELIC_IDS.filter(
  (id) => (RELICS[id] as RelicDef).tier !== 'savant',
) as RelicId[];

export function isSavant(id: RelicId): boolean {
  return (RELICS[id] as RelicDef).tier === 'savant';
}
