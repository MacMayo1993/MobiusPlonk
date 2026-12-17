import { EXHIBITS, isExhibit, strength } from './exhibits.ts';
/**
 * Relics: run-wide modifiers bought in the workshop. Section 6 of the design document.
 * Data only; the rules engine applies them. Multipliers are in thousandths.
 */

import type { StampId } from './stamps.ts';
import type { Rarity } from './parts.ts';

export interface RelicDef {
  readonly name: string;
  readonly price: number;
  readonly summary: string;
  readonly params: Readonly<Record<string, number>>;
  /** Legendary Savant master cards mounted in the top 6-frame Gallery Vitrine. */
  readonly tier?: 'savant';
  readonly rarity?: Rarity | 'legendary';
  /** Artistic movement / rule-modifier style shown under the Savant's name. */
  readonly style?: string;
  /** Short plain-English perk line shown on the front of portrait Savant cards. */
  readonly shortPerk?: string;
  /** Brief callout popped above the vitrine frame when this Savant fires. */
  readonly callout?: string;
  readonly era?: string;
  /** Physical value at base, I, II and PLONK. Upgrading these cards changes the path itself. */
  readonly motion?: readonly [number, number, number, number];
}

/** Maximum Relic & Savant frames in the top-of-board Gallery Vitrine. */
export const GALLERY_SLOTS = 6;

/** Simulation time between successful uses of Möbius or Euclid, shared by all chips per card. */
export const FLIP_SAVANT_COOLDOWN_SECONDS = 2;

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
    summary: 'Last drop of each round → launch 2 PLONKS.',
    params: { discs: 2 },
  },
  brassResonance: {
    name: 'Brass Resonance',
    price: 7,
    summary: 'Every sixth direct hit in a drop → +0.80 mult.',
    params: { every: 6, multMilli: 800 },
  },
  polarityPolish: {
    name: 'Polarity Polish',
    price: 6,
    summary:
      'Plain pegs pay +15 base on blue or +0.30 mult on red. Hit plain pegs on both faces for +25% at landing once per chip.',
    params: { cobaltChips: 15, vermilionMultMilli: 300, landingMilli: 250 },
  },
  pocketMagnet: {
    name: 'Pocket Magnet',
    price: 7,
    summary: 'Red PLONK lands → +$2.',
    params: { cash: 2 },
  },
  extraToken: {
    name: 'Extra Token',
    price: 9,
    summary: 'Each later round → +1 drop.',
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
    summary:
      'Cleanse the first unshielded Rift return each level. A Quotient Peg saves the charge.',
    params: {},
  },
  lookingGlass: {
    name: 'Looking Glass',
    price: 7,
    summary:
      'Land in the mirror of the previous drop’s last bin → ×1.5 to the whole payout, once per drop.',
    params: { factor: 1500 },
  },
  fullHouse: {
    name: 'Full House',
    price: 7,
    summary: 'Fourth distinct bin in a level → +$5 and +60 PLONKS.',
    params: { count: 4, cash: 5, chips: 60 },
  },
  bookends: {
    name: 'Bookends',
    price: 7,
    summary: 'Ordinary landings in both rows in one drop → +1 mult, then ×1.15 once.',
    params: { mult: 1000, factor: 1150 },
  },
  antipodeLauncher: {
    name: 'Antipode Launcher',
    price: 7,
    summary: 'Choose your launch end in the frame. Starting red grants +45 PLONKS.',
    params: { startChips: 45, plonkChips: 30 },
  },
  pendulumDrop: {
    name: 'Pendulum Drop',
    price: 6,
    summary:
      'Alternate launch face each drop. First landing in the other row from the last drop → +55 PLONKS and +0.55 mult.',
    params: { chips: 55, multMilli: 550, plonkMultMilli: 400 },
  },
  solarInversion: {
    name: 'Solar Inversion',
    price: 9,
    summary: 'Every drop also launches a mirrored opposite-face PLONK from the opposite end.',
    params: { plonkChips: 40 },
  },
  euclidsChord: {
    name: 'Euclid’s Chord',
    price: 7,
    summary:
      'Choose two portals in this frame. Warp once per chip for +0.40 mult and +10 PLONKS per row traveled with gravity.',
    params: { multMilli: 400, chipsPerRow: 10 },
  },
  kleinLoop: {
    name: 'Klein Loop',
    price: 8,
    summary:
      'Links the 1st and 4th distinct pegs hit each drop into a velocity-preserving wormhole → +30 PLONKS.',
    params: { chips: 30, firstIndex: 0, secondIndex: 3, plonkMultMilli: 350 },
  },
  apertureShift: {
    name: 'Aperture Shift',
    price: 6,
    summary:
      'Rail crossings shift the PLONK 2 rows against gravity at the same angle → +20 PLONKS.',
    params: { rows: 2, chips: 20, plonkMultMilli: 250 },
  },
  goldNotchMitosis: {
    name: 'Gold-Notch Mitosis',
    price: 6,
    summary: 'Gold-notch critical drops launch 1 extra fanned PLONK.',
    params: { extraDiscs: 1 },
  },
  prismCascade: {
    name: 'Prism Cascade',
    price: 8,
    summary: 'Every 12th solid hit by a launch chip → same-face copy. Up to 3 per drop.',
    params: { every: 12, maxCopies: 3, plonkEvery: 6, plonkMaxCopies: 5 },
  },
  binEcho: {
    name: 'Bin Echo',
    price: 8,
    summary: 'First bin landing each drop rebounds an opposite-face copy back across the board.',
    params: { maxSpawns: 1, plonkMaxSpawns: 2 },
  },
  ghostReel: {
    name: 'Ghost Reel',
    price: 7,
    summary: 'Each drop also releases a phantom copy at your previous drop’s launch position.',
    params: { plonkMultMilli: 500 },
  },
  billiardResonance: {
    name: 'Billiard Resonance',
    price: 6,
    summary: 'Mid-air PLONK collisions award +40 PLONKS and +0.35 mult.',
    params: { chips: 40, multMilli: 350, cooldownTicks: 12 },
  },
  violetFusion: {
    name: 'Violet Fusion',
    price: 8,
    summary:
      'Blue + red → Purple. Combine both scores at ×1, then add 50 PLONKS and +0.50 mult. Non-hazard hits add the other plain face. Landing also credits the mirrored catcher.',
    params: { chips: 50, multMilli: 500, plonkLandingFactorMilli: 1500 },
  },
  chorusEffect: {
    name: 'Chorus Effect',
    price: 7,
    summary:
      'While 2+ PLONKS are active, every peg contact gains +0.20 mult per extra active PLONK.',
    params: { multPerExtraMilli: 200, plonkChipsPerExtra: 25 },
  },
  sympatheticBins: {
    name: 'Sympathetic Bins',
    price: 8,
    summary:
      'Land at either end to add +10% for the run to that column, up to ×2. In one drop, pair ends for +35 base or repeat a bin for its reward (+0.50 mult on mult bins).',
    params: { sharedChips: 35, plonkMultMilli: 750, stepMilli: 100, maxLandings: 10 },
  },
  // Positional cards: they read the gallery itself (rules/gallery.ts). Blue reads left to right,
  // red right to left, so where a card hangs decides which chips it answers.
  frontispiece: {
    name: 'Frontispiece',
    price: 5,
    summary: 'Read first on a landing → +0.40 mult. Leftmost frame for blue, rightmost for red.',
    params: { multMilli: 400, plonkChips: 30 },
  },
  hinge: {
    name: 'Hinge',
    price: 6,
    summary: '+0.15 mult for each card that paid before it on the same event.',
    params: { multPerCardMilli: 150, plonkMultMilli: 300 },
  },
  dittoMark: {
    name: 'Ditto Mark',
    price: 7,
    summary:
      'Repeats what the card read just before it paid: its left neighbour on blue, its right on red.',
    params: { plonkMultMilli: 250 },
  },
  colophon: {
    name: 'Colophon',
    price: 8,
    summary: 'Read last on a landing → ×1.25 mult. Rightmost frame for blue, leftmost for red.',
    params: { factorMilli: 1250, plonkFactorMilli: 1150 },
  },
  savantMagritte: {
    name: 'René Magritte',
    price: 10,
    tier: 'savant',
    style: 'Surrealism',
    shortPerk: 'Flip or 16 hits → ×2 twins',
    callout: 'TWIN!',
    era: '1898–1967',
    summary:
      'Flip at a rail or gate, or hit pegs 16 times. An opposite-color twin copies base and mult. Both land for ×2. No repeat or negative splits. Max 2 pairs per drop.',
    params: { hits: 16, maxTwins: 2, pairBonusMilli: 1000 },
  },
  savantDali: {
    name: 'Salvador Dalí',
    price: 10,
    tier: 'savant',
    style: 'Oneiric',
    shortPerk: 'Catch both neighbors, even at edges',
    callout: 'SPLASH!',
    era: '1904–1989',
    summary:
      'Splash both neighbors, wrapping at the edges. Each slot can multiply a launch chip once per drop. Repeats and copies add only the mult above ×1.',
    params: {},
  },
  savantEscher: {
    name: 'M.C. Escher',
    price: 10,
    tier: 'savant',
    style: 'Tessellation',
    shortPerk: 'Warp once with up to ×5 mult',
    callout: 'WARP!',
    era: '1898–1972',
    summary:
      'Once per drop, the first catch pays and sends a blue PLONK back to the top. It keeps the mult (×1 to ×5) and any used Magritte split.',
    params: { maxMultMilli: 5000 },
  },
  savantChirico: {
    name: 'G. de Chirico',
    price: 10,
    tier: 'savant',
    style: 'Metaphysical',
    shortPerk: 'Hit both mirrors for both rewards',
    callout: 'MIRROR!',
    era: '1888–1978',
    summary:
      'A mirrored peg pays +24 base on blue or +0.40 mult on red. Hit its reflection to earn both on that pair for the rest of the drop.',
    params: { blueChips: 24, redMultMilli: 400 },
  },
  savantMiro: {
    name: 'Joan Miró',
    price: 10,
    tier: 'savant',
    style: 'Abstract',
    shortPerk: 'Link 6 pegs. Revisit for double.',
    callout: '★ WEB!',
    era: '1893–1983',
    summary:
      'Link the first 6 different pegs each drop. From link 3, a new link pays +15 base and +0.15 mult per link. The first revisit to each linked peg from then on pays double.',
    params: { minLinks: 3, maxLinks: 6, revisitFactor: 2, chipsPerLink: 15, multPerLinkMilli: 150 },
  },
  savantMobius: {
    name: 'August Möbius',
    price: 11,
    tier: 'savant',
    style: 'Topology',
    shortPerk: 'Flip → +30% mult, at least +2',
    callout: 'MULT UP!',
    era: '1790–1868',
    summary: `A rail or Inverter Gate flip adds 30% of that chip’s mult, at least +2 and at most +20. All chips share a ${FLIP_SAVANT_COOLDOWN_SECONDS}s recharge.`,
    params: { growthMilli: 300, minimum: 2000, maxMultAddMilli: 20000 },
  },
  savantEuclid: {
    name: 'Euclid',
    price: 10,
    tier: 'savant',
    style: 'Geometry',
    shortPerk: 'Replay the route, skip drains',
    callout: 'Q.E.D.!',
    era: 'c. 300 BC',
    summary: `Rail flip → replay the last stretch backward on the new face, skipping drains. Add +20 base and +0.25 mult per replayed hit, up to 10 hits. Shared ${FLIP_SAVANT_COOLDOWN_SECONDS}s recharge.`,
    params: { maxSteps: 10, chipsPerStep: 20, multPerStepMilli: 250 },
  },
  savantGalton: {
    name: 'Francis Galton',
    price: 10,
    tier: 'savant',
    style: 'Probability',
    shortPerk: '2 forks · Center pays ×1.25',
    callout: 'CENTER COUNT',
    era: '1822–1911',
    summary:
      'Fork twice per drop. Park in slot 3 or 4 for ×1.25 on that chip. On the last try or a drop that already clears, multiply by this round’s center count, up to ×4.',
    params: { maxForks: 2, firstSlot: 3, lastSlot: 4, maxClosingFactor: 4, centerBonusMilli: 250 },
  },
  rowLedger: {
    name: 'Row Ledger',
    price: 7,
    summary:
      'Direct hits pay +1 base. Every 5 hits in a row raise it by 1, up to +7. Hit a full row for +25% at landing once per chip.',
    params: { chips: 1, every: 5, maxHits: 30, landingMilli: 250 },
  },
  columnLedger: {
    name: 'Column Ledger',
    price: 7,
    summary:
      'Direct hits pay +2 base. Every 9 hits in a column raise it by 2, up to +6. Hit a full column for +25% at landing once per chip.',
    params: { chips: 2, every: 9, maxHits: 18, landingMilli: 250 },
  },
  // Cards that change the board itself (design log: "Four relics that change the board").
  heavyCoin: {
    name: 'Heavy Coin',
    price: 6,
    summary: 'PLONKS are 20% wider: they strike more pegs and slip through fewer gaps.',
    /** Disc radius in thousandths of the cabinet's. */
    params: { radiusMilli: 1200, plonkRadiusMilli: 1300 },
  },
  lodestone: {
    name: 'Lodestone',
    price: 7,
    summary: 'Every special peg pulls passing PLONKS toward it.',
    /** Pull in cabinet units per second², falling to nothing at `reach` units from the peg. */
    params: { pull: 900, reach: 70, plonkReach: 105 },
  },
  returnTrip: {
    name: 'Return Trip',
    price: 7,
    summary:
      'Second rail crossing → +30 PLONKS. Land on the original face after exactly two crossings → ×1.5 mult.',
    params: { factorMilli: 1500, crossingChips: 30, crossings: 2 },
  },
  tallyStick: {
    name: 'Tally Stick',
    price: 8,
    summary:
      'Each rail crossing carves a notch worth +0.05 mult, kept for the run. The first landing of every drop pays all notches. Lose one notch after a drop with no crossing. Max 60.',
    params: { limit: 60, notchMilli: 50, plonkNotchMilli: 80 },
  },
  kingmaker: {
    name: 'Kingmaker',
    price: 8,
    summary:
      'After all landings, double the highest-scoring PLONK once. Ties go to the first launched.',
    params: { factorMilli: 2000, plonkFactorMilli: 2250 },
  },
  kickStart: {
    name: 'Kickstart',
    price: 5,
    summary: 'Launch at 8× speed. Aim just off a peg’s centre for a hard sideways kick.',
    params: {},
    motion: [8, 9, 10, 12],
  },
  moonDust: {
    name: 'Moon Dust',
    price: 6,
    summary: '35% less gravity on both faces. PLONKS drift farther between hits.',
    params: {},
    motion: [35, 40, 45, 50],
  },
  ironHeart: {
    name: 'Iron Heart',
    price: 5,
    summary:
      'Each solid hit adds 10% gravity to that PLONK. The fifth pays +20 PLONKS and stops the growth.',
    params: { maxHits: 5, chips: 20 },
    motion: [10, 12, 14, 16],
  },
  springRim: {
    name: 'Spring Rim',
    price: 7,
    summary: 'Keep 80% of head-on speed after a peg hit, up from 62%.',
    params: {},
    motion: [80, 82, 84, 86],
  },
  velvetRim: {
    name: 'Velvet Rim',
    price: 5,
    summary:
      'Hard hits rebound at 38% and pay +8 base. Every pair adds +0.60 mult, up to 3 pairs per PLONK.',
    params: { minImpact: 180, chips: 8, pairMilli: 600, maxPairs: 3 },
    motion: [38, 34, 30, 24],
  },
  sidecar: {
    name: 'Sidecar',
    price: 8,
    summary:
      'First drop of each round → launch an extra PLONK one lane toward the centre, on the same face.',
    params: { extra: 1, plonkExtra: 2 },
  },
  railJet: {
    name: 'Rail Jet',
    price: 6,
    summary:
      'Boost up to 2 slow rail exits per PLONK for +20 then +40 base. Extra boosts from upgrades pay +60 each. Tolls skip the boost.',
    params: { speed: 340, chipsPerBoost: 20, cap: 60 },
    motion: [2, 3, 4, 5],
  },
  redshift: {
    name: 'Redshift',
    price: 5,
    summary:
      'Red PLONKS get 40% stronger gravity. Each PLONK earns +6 base on its first solid red hit in each row. Hazards don’t count.',
    params: { rowChips: 6 },
    motion: [40, 50, 60, 80],
  },
  skippingStone: {
    name: 'Skipping Stone',
    price: 6,
    summary: 'Turn the first 3 light taps on plain pegs into strong rebounds for each PLONK.',
    params: { speed: 155 },
    motion: [3, 4, 5, 7],
  },
  wishbone: {
    name: 'Wishbone',
    price: 8,
    summary:
      'Hit a middle-row peg solidly with a launch PLONK to split off an opposite-face twin. Once per drop.',
    params: { splits: 1, plonkSplits: 2 },
  },
  ...EXHIBITS,
  turnabout: {
    name: 'Turnabout',
    price: 8,
    summary:
      'All hazards reverse. Drains and fees pay you, Rifts return clean, repeats stay open and kicks stop. +25% at landing per different hazard type reversed by this PLONK.',
    params: { landingMilli: 250, rankStepMilli: 50, plonkMilli: 750 },
  },
} as const satisfies Record<string, RelicDef>;

export type RelicId = keyof typeof RELICS;

export type MotionRelic = {
  [Id in RelicId]: (typeof RELICS)[Id] extends { motion: readonly number[] } ? Id : never;
}[RelicId];

export function isMotionRelic(id: string): id is MotionRelic {
  return Object.hasOwn(RELICS, id) && 'motion' in RELICS[id as RelicId];
}

export function motionValue(id: MotionRelic, rank = 0): number {
  return RELICS[id].motion[rank] ?? RELICS[id].motion[0];
}

export type LedgerRelic = 'rowLedger' | 'columnLedger';
export function isLedger(id: string | undefined): id is LedgerRelic {
  return id === 'rowLedger' || id === 'columnLedger';
}

/** Legacy commands and installed cards keep their original orientation. */
export function orientLedger(id: RelicId, axis?: 'row' | 'column'): RelicId {
  if (!axis || !isLedger(id)) return id;
  return axis === 'row' ? 'rowLedger' : 'columnLedger';
}

export function relicSaleValue(id: RelicId): number {
  return Math.floor(RELICS[id].price / 2);
}

export type CardStamps = Partial<Record<RelicId, StampId>>;
export function galleryCapacity(stamps: CardStamps = {}): number {
  return GALLERY_SLOTS + Number(Object.values(stamps).includes('nonEuclidean'));
}
/** An upgrade paid separately from a card is not a repeatable gallery payment. */
export function fractalBlock(id: RelicId, rank = 0): string | undefined {
  if (
    isExhibit(id) &&
    ([
      'pawnShop',
      'layaway',
      'tradingPlaces',
      'quantumEntanglement',
      'supernova',
      'antipodalTwins',
      'mobiusScissors',
      'allIn',
    ].includes(id) ||
      strength(id, rank) === 0)
  )
    return 'No direct bonus to repeat';
  switch (id) {
    case 'solarInversion':
    case 'ghostReel':
      return rank === 3 ? undefined : 'Requires max rank for a repeatable launch bonus';
    case 'kickStart':
    case 'moonDust':
    case 'springRim':
    case 'skippingStone':
    case 'wishbone':
    case 'sidecar':
    case 'twinHopper':
    case 'extraToken':
    case 'steadyHand':
    case 'gildedNotch':
    case 'groundingStrap':
    case 'goldNotchMitosis':
    case 'prismCascade':
    case 'binEcho':
    case 'savantMagritte':
    case 'savantEscher':
    case 'heavyCoin':
    case 'lodestone':
      return 'No direct bonus to repeat';
  }
}
export function cardStampBlock(
  owned: readonly RelicId[],
  stamps: CardStamps = {},
  id: RelicId,
  stamp: StampId,
  rank = 0,
): string | undefined {
  if (!owned.includes(id)) return 'Card not owned';
  if (stamp === 'fractal') {
    const blocked = fractalBlock(id, rank);
    if (blocked) return blocked;
  }
  if (stamps[id] === stamp) return 'Already has that motif';
  if (stamp === 'nonEuclidean' && galleryCapacity(stamps) > GALLERY_SLOTS)
    return 'Non-Euclidean already fitted';
  if (stamps[id] === 'nonEuclidean' && owned.length > GALLERY_SLOTS)
    return 'Sell a card before replacing Non-Euclidean';
  return undefined;
}
export function relicPurchaseBlock(
  owned: readonly RelicId[],
  id: RelicId,
  stamps?: CardStamps,
): string | undefined {
  if (owned.includes(id) || (isLedger(id) && owned.some(isLedger))) return 'Already owned';
  if (owned.length >= galleryCapacity(stamps)) return 'Gallery full';
  return undefined;
}

// Old saves may still own, stamp or hold these frames. They remain playable
// but cannot be drawn in a new shop, catalog, pack or title gallery.
const legacyFrames = new Set<RelicId>([
  'rubberBand',
  'stencil',
  'badPress',
  'vanishingPoint',
  'supernova',
  'wetPaint',
]);
export const ALL_RELIC_IDS = (Object.keys(RELICS) as RelicId[]).filter(
  (id) => !legacyFrames.has(id),
);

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
