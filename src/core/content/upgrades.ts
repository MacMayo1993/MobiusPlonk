import { isExhibit, tuningText, type Exhibit } from './exhibits.ts';
import { PARTS, type PartId } from './parts.ts';
import { RELICS, isMotionRelic, motionValue, type MotionRelic, type RelicId } from './relics.ts';
import { DISCS, DISC_RANK_BONUS, type DiscId } from './discs.ts';
import { STAMPS, type StampId } from './stamps.ts';

export const BRASS_COSTS = [25_000, 2_500_000, 150_000_000] as const;
/** Run-cash prices to upgrade an installed part in the Avante Carde Shoppe (Rank 0->1->2->PLONK). */
export const SHOP_UPGRADE_COSTS = [4, 7, 11] as const;
export const partUpgradeCost = (rank: number): number => SHOP_UPGRADE_COSTS[rank] ?? 11;
export const CASH_COSTS = [2, 4, 9] as const;
export const PLONK_RANK = CASH_COSTS.length;
// Both regular purchases together deliver the original five increments. PLONK adds the capstone.
const RANK_STRENGTH = [0, 2, 5, 5] as const;
export const rankStrength = (rank: number): number => RANK_STRENGTH[rank] ?? 0;
export type Ability = PartId | RelicId | DiscId | StampId;
export const ABILITIES = { ...PARTS, ...RELICS, ...DISCS, ...STAMPS };
export interface UpgradeTarget {
  readonly ability: Ability;
  readonly pegId?: number;
  readonly rank: number;
}
export function runUpgradeCost(ability: Ability, rank: number): number | undefined {
  if (Object.hasOwn(PARTS, ability)) return SHOP_UPGRADE_COSTS[rank];
  if (Object.hasOwn(STAMPS, ability) || !isUpgradeableCard(ability)) return undefined;
  return CASH_COSTS[rank];
}

export const validRank = (r: unknown): boolean =>
  r === undefined || (typeof r === 'number' && Number.isInteger(r) && r >= 0 && r <= PLONK_RANK);

type PartTuning = {
  [K in PartId]: readonly [
    keyof (typeof PARTS)[K]['params'],
    number,
    keyof (typeof PARTS)[K]['params'],
    number,
  ];
};
export const PART_TUNING = {
  mint: ['chips', 5, 'cash', 2],
  furnace: ['multMilli', 80, 'vermilionPulseStrengthMilli', 500],
  seamMagnet: ['pullAccel', 300, 'fieldRadius', 40],
  parityAmplifier: ['oneFlipFactorMilli', 70, 'twoFlipFactorMilli', 500],
  splitterPrism: ['chips', 4, 'chips', 35],
  brassBumper: ['reboundSpeed', 18, 'chips', 45],
  chiralBumper: ['kickSpeed', 20, 'liftSpeed', 90],
  inverterGate: ['chips', 4, 'multMilli', 650],
  oneSidedPeg: ['passChips', 7, 'multMilli', 600],
  chainBell: ['pulseStrengthMilli', 70, 'pulseStrengthMilli', 450],
  ledgerPeg: ['chipsPerCash', 1, 'cash', 2],
  scalingCore: ['chipsPerClearedRound', 2, 'multMilli', 600],
  stitchPair: ['chips', 15, 'multMilli', 800],
  vaneMagnet: ['pullAccel', 250, 'fieldRadius', 45],
  blackHole: ['orbitHalfTan', 0.0043744331762962, 'orbitTicks', 54],
  turnstile: ['speed', 19, 'speed', 130],
  springCup: ['speed', 25, 'holdTicks', -16],
  escrowPeg: ['chips', 3, 'chips', 20],
  bankShot: ['chips', 8, 'contacts', 4],
  abacusPeg: ['growth', 1, 'bankCap', 16],
  tallyPeg: ['growth', 2, 'chips', 40],
  plumbBob: ['pureChips', 10, 'chips', 45],
  keystone: ['chipsPerNeighbour', 3, 'chipsPerNeighbour', 18],
  ballast: ['chips', 12, 'gravityMilli', 500],
  emberPeg: ['growMilli', 15, 'coolMilli', -300],
  climber: ['multPerRowMilli', 30, 'multPerRowMilli', 120],
  lantern: ['multPerSlabMilli', 25, 'multPerSlabMilli', 100],
  evenPeg: ['multMilli', 80, 'multMilli', 500],
  oddPeg: ['chips', 5, 'chips', 40],
  mobiusKnot: ['factorMilli', 20, 'maxCrossings', 1],
  antipode: ['multMilli', 50, 'factorMilli', 400],
  glassPeg: ['factorMilli', 80, 'sides', 0],
  duskLamp: ['chips', 5, 'factorMilli', 1000],
  fusePeg: ['factorMilli', 70, 'drops', 3],
  echoChamber: ['chips', 5, 'chips', 40],
  relay: ['chips', 5, 'chips', 40],
  tracingPeg: ['chips', 5, 'chips', 40],
  mirrorPeg: ['chips', 5, 'chips', 40],
  crucible: ['chipsPerCash', 2, 'multPerCashMilli', 150],
  sugarPeg: ['chips', 15, 'meltPerDrop', -15],
  tollPeg: ['chips', 3, 'cash', 3],
  twoFacedPeg: ['times', 1, 'times', 3],
  wormholePair: ['chips', 5, 'chips', 0],
  quotientPeg: ['chips', 5, 'chips', 50],
  jackpotPeg: ['charge', 3, 'charge', 30],
  shadowPeg: ['multMilli', 60, 'darkFactorMilli', 500],
  monolith: ['gainMilli', 25, 'gainMilli', 150],
  ouroboros: ['gainMilli', 15, 'crossingsPerStack', -2],
  bellows: ['chipsPerCollision', 3, 'chipsPerCollision', 12],
  debtCollector: ['multPerDebtMilli', 30, 'multPerDebtMilli', 150],
  pendulumWeight: ['paintChips', 1, 'paintChips', 4],
  inheritancePeg: ['chips', 4, 'limit', 500],
  equalizerPeg: ['chips', 6, 'chips', 40],
  vampirePeg: ['chips', 4, 'limit', 200],
  conductorPeg: ['multMilli', 50, 'rows', 1],
  compoundPeg: ['chips', 4, 'chips', 36],
  rubberBandPeg: ['landingMilli', 20, 'rebounds', 2],
  stencilPeg: ['landingMilli', 40, 'landingMilli', 200],
  badPressPeg: ['refundMilli', 100, 'refundMilli', 500],
  vanishingPointPeg: ['landingMilli', 30, 'pulseMilli', 500],
  supernovaPeg: ['landingMilli', 50, 'pulseMilli', 1000],
  wetPaintPeg: ['chips', 6, 'chips', 40],
  aegisPeg: ['landingMilli', 50, 'landingMilli', 250],
  fastPassPeg: ['landingMilli', 50, 'landingMilli', 250],
  skeletonKeyPeg: ['landingMilli', 50, 'landingMilli', 250],
  gyroscopePeg: ['landingMilli', 50, 'landingMilli', 250],
} as const satisfies PartTuning;

// Each rank table is immutable after construction. A socket selects its own table.
export function tuneParts(rank: number): typeof PARTS {
  if (!rank) return PARTS;
  return Object.fromEntries(
    Object.entries(PARTS).map(([id, part]) => {
      const [key, gain, cap, finish] = PART_TUNING[id as PartId];
      const params: Record<string, number> = { ...part.params };
      params[key] = params[key]! + rankStrength(rank) * gain;
      if (rank === PLONK_RANK) params[cap] = params[cap]! + finish;
      return [id, { ...part, params }];
    }),
  ) as typeof PARTS;
}

export const PART_TABLES = Array.from({ length: PLONK_RANK + 1 }, (_, rank) => tuneParts(rank));

/** Non-peg cards earn their rank bonus on a specific drop event. */
export type Bonus = 'chips' | 'mult' | 'cash';
export const CARD_BONUSES = {
  carbonCopy: ['chips', 8, 'Copied drop lands'],
  flywheel: ['chips', 6, 'Flywheel lands'],
  washer: ['mult', 80, 'Washer lands'],
  loadedDie: ['chips', 10, 'Die lands'],
  seamTwin: ['mult', 150, 'Split PLONK crosses'],
  switchback: ['mult', 100, 'Switchback crosses'],
  honeycomb: ['chips', 7, 'Honeycomb lands'],
  deadeye: ['chips', 15, 'Hit the starting column'],
  euclidean: ['chips', 5, 'Styled peg hit'],
  surreal: ['mult', 60, 'Styled peg hit'],
  abstract: ['mult', 100, 'Styled peg hit'],
  renaissance: ['chips', 8, 'Styled peg hit'],
  fractal: ['chips', 6, 'Styled peg hit'],
  minimalist: ['mult', 100, 'Minimalist pays'],
  twistedRibbon: ['mult', 100, 'Rail crossed'],
  polarityPolish: ['chips', 4, 'Plain peg hit'],
  brassResonance: ['mult', 100, 'Resonance fires'],
  rowLedger: ['chips', 1, 'Direct peg hit'],
  columnLedger: ['chips', 1, 'Direct peg hit'],
  pocketMagnet: ['chips', 12, 'Magnet pays'],
  twinHopper: ['chips', 12, 'PLONK lands on final drop'],
  extraToken: ['mult', 100, 'PLONK lands on final drop'],
  steadyHand: ['chips', 6, 'PLONK lands'],
  gildedNotch: ['mult', 100, 'PLONK lands on a critical drop'],
  groundingStrap: ['chips', 18, 'Strap cleanses'],
  lookingGlass: ['mult', 150, 'Mirror target hit'],
  fullHouse: ['cash', 1, 'Full House pays'],
  bookends: ['chips', 15, 'Both rows filled'],
  antipodeLauncher: ['mult', 100, 'Red launch lands'],
  pendulumDrop: ['chips', 10, 'Alternated drop lands'],
  solarInversion: ['mult', 120, 'Inverted twin lands'],
  euclidsChord: ['mult', 100, 'Chord warps a PLONK'],
  kleinLoop: ['chips', 12, 'Loop warps a PLONK'],
  apertureShift: ['chips', 8, 'Aperture shifts a PLONK'],
  goldNotchMitosis: ['chips', 10, 'Mitosis launches'],
  prismCascade: ['chips', 12, 'Cascade spawns a copy'],
  binEcho: ['mult', 120, 'Bin Echo rebounds'],
  ghostReel: ['chips', 12, 'Ghost PLONK launches'],
  kingmaker: ['chips', 10, 'Highest scoring PLONK'],
  billiardResonance: ['chips', 12, 'PLONKS collide'],
  violetFusion: ['chips', 20, 'PLONKS fuse into Purple'],
  chorusEffect: ['mult', 80, 'Chorus contact'],
  sympatheticBins: ['mult', 150, 'Sympathetic bin fires'],
  frontispiece: ['chips', 10, 'Read first on a landing'],
  hinge: ['mult', 60, 'Hinge pays'],
  dittoMark: ['chips', 8, 'Ditto repeats a card'],
  colophon: ['mult', 100, 'Read last on a landing'],
  wishbone: ['chips', 8, 'New Wishbone twin starts'],
  sidecar: ['chips', 10, 'Sidecar PLONK launches'],
  heavyCoin: ['chips', 8, 'PLONK lands'],
  lodestone: ['chips', 8, 'PLONK lands'],
  returnTrip: ['mult', 150, 'Return Trip pays'],
  tallyStick: ['mult', 100, 'Tally Stick pays'],
} as const satisfies Record<
  Exclude<
    Ability,
    Exhibit | PartId | MotionRelic | `savant${string}` | 'nonEuclidean' | 'turnabout'
  >,
  readonly [Bonus, number, string]
>;

/** A PLONK's radius in thousandths of the cabinet's: Heavy Coin widens it. */
export function discRadiusMilli(
  relics: readonly RelicId[] | undefined,
  ranks: Partial<Record<RelicId, number>> | undefined,
): number {
  if (!relics?.includes('heavyCoin')) return 1000;
  return ranks?.heavyCoin === PLONK_RANK
    ? RELICS.heavyCoin.params.plonkRadiusMilli
    : RELICS.heavyCoin.params.radiusMilli;
}

export function hasRankBonus(id: Ability): id is keyof typeof CARD_BONUSES {
  return Object.hasOwn(CARD_BONUSES, id);
}
export function isUpgradeableCard(id: Ability): boolean {
  return id === 'turnabout' || isExhibit(id) || isMotionRelic(id) || hasRankBonus(id);
}

export function motionText(id: MotionRelic, rank = 0): string {
  const n = motionValue(id, rank);
  switch (id) {
    case 'railJet':
      return `Boost up to ${n} slow rail exits per PLONK`;
    case 'redshift':
      return `+${n}% gravity on red`;
    case 'skippingStone':
      return `Boost ${n} light taps on plain pegs per PLONK`;
    case 'kickStart':
      return `${n}× launch speed`;
    case 'moonDust':
      return `${n}% less gravity`;
    case 'ironHeart':
      return `+${n}% gravity per solid hit (max +${n * RELICS.ironHeart.params.maxHits}%)`;
    case 'springRim':
      return `${n}% peg rebound`;
    case 'velvetRim':
      return `${n}% rebound on hard hits`;
  }
}
export const CAPSTONES = {
  carbonCopy: 'Replay the first scoring hit twice at landing and gain +100%.',
  flywheel: 'First 6 hits kick sideways. Each earns +15 base and +20% at landing.',
  washer: 'Pass through the first 3 pegs, score them and pulse their neighbors. +150% per pass.',
  loadedDie: 'Always land the six-pip jackpot (+80 base and +150%).',
  seamTwin:
    'Split on up to 2 blue-to-red crossings. +75% for each twin and per split for the lead. +35% if whole.',
  switchback:
    'Kick toward the rail for +50%. Each crossing adds +0.75 mult. The first 3 add +150% each.',
  honeycomb: 'Every different peg hit adds +8 base and +10% at landing. No peg limit.',
  deadeye: 'Land in or beside your starting column at either end for +75 base and +200%.',
  euclidean: 'Add +0.50 mult on a styled hit.',
  surreal: 'Add 40 PLONKS on a styled hit.',
  abstract:
    'First 3 max-rank Abstract hits per drop give an extra ×1.15 mult. Later hits add +0.15.',
  renaissance: 'Earn another $1 on a styled hit.',
  fractal: 'Repeat the first scoring operation once more.',
  minimalist: 'A Minimalist that pays also earns $2.',
  twistedRibbon: 'Crossings pay another +0.50 mult.',
  polarityPolish: 'Plain blue hits also earn +0.15 mult; red hits also earn 8 PLONKS.',
  rowLedger: 'Add another base PLONK on every qualifying row hit.',
  columnLedger: 'Add another base PLONK on every qualifying column hit.',
  brassResonance:
    'First 3 resonance triggers per drop give an extra ×1.15 mult. Later triggers add +0.15.',
  pocketMagnet: 'A paying landing collects another $2.',
  twinHopper: 'Launch three PLONKS on the final drop.',
  extraToken: 'Gain two extra drops in later rounds.',
  steadyHand: 'Slow the meter to half normal speed.',
  gildedNotch: 'Triple the normal critical zone width.',
  groundingStrap: 'Recharge the strap before every drop.',
  lookingGlass: 'The mirror target doubles the payout.',
  fullHouse: 'Complete the house with three distinct catchers.',
  bookends: 'Filling both rows also multiplies mult by 1.5.',
  antipodeLauncher: 'Starting red PLONKS also gain +30 PLONKS on launch.',
  pendulumDrop: 'Every alternated launch adds +0.40 mult.',
  solarInversion: 'The inverted twin also adds +40 PLONKS on launch.',
  euclidsChord: 'Portals stay open for a second warp per PLONK.',
  kleinLoop: 'Each Klein Loop warp also adds +0.35 mult.',
  apertureShift: 'Rail crossings shift 3 rows and add +0.25 mult.',
  goldNotchMitosis: 'Critical drops launch 2 extra fanned PLONKS instead of 1.',
  prismCascade: 'Every 6th launch-chip contact, up to 5 copies.',
  binEcho: 'First two bin landings each drop rebound a copy.',
  ghostReel: 'Phantom copy starts with +0.50 mult.',
  kingmaker: 'The highest scoring PLONK gets ×2.25 instead.',
  billiardResonance: 'Mid-air collisions also multiply mult by 1.15.',
  violetFusion: 'Purple PLONK landings also multiply mult by 1.5.',
  chorusEffect: 'Also adds +25 PLONKS per extra active PLONK.',
  sympatheticBins: 'Also adds +0.75 mult whenever a bin repeats.',
  frontispiece: 'Each opening also adds +30 PLONKS.',
  hinge: 'Each payment also adds +0.30 mult.',
  dittoMark: 'Each repeat also adds +0.25 mult.',
  colophon: 'Each closing also multiplies mult by 1.15.',
  wishbone: 'Split on two solid middle-row hits per drop.',
  sidecar: 'Launch two extra PLONKS on the first drop of each round.',
  heavyCoin: 'PLONKS are 30% wider.',
  lodestone: 'The pull reaches half as far again.',
  returnTrip: 'Any even number of crossings pays.',
  tallyStick: 'Each notch is worth +0.08 mult.',
} as const satisfies Record<keyof typeof CARD_BONUSES, string>;
const bonusNames = { chips: 'chips', mult: 'mult', cash: 'cash' };
const pegFinishes: Partial<Record<PartId, string>> = {
  aegisPeg: 'First save doubles the PLONK’s landing score.',
  fastPassPeg: 'First save doubles the PLONK’s landing score.',
  skeletonKeyPeg: 'First save doubles the PLONK’s landing score.',
  gyroscopePeg: 'First save doubles the PLONK’s landing score.',
  brassBumper: 'Rebounds pulse neighboring pegs at full strength. +45 base.',
  escrowPeg: 'Cash out on the opposite face for +100% at landing. Bank 20 more per hit.',
  plumbBob: 'Hit before a flip and finish unflipped for +75% at landing. +45 base on flipped hits.',
  oddPeg: 'Odd hits prime the next special hit to score twice. +40 base on odd hits.',
  wetPaintPeg: 'Hit a dry coat to spread paint one step per drop. +40 base.',
  compoundPeg: 'Bank a second time without resetting mult. +36 base.',
  quotientPeg: 'Reversing Rust or Leech pulses the drain’s neighbors. +50 base.',
  mirrorPeg: 'Play the reflected part on both faces. +40 base.',
  tracingPeg: 'Copy the next two eligible parts to the right in this row. +40 base.',
  splitterPrism: 'Twin inherits 35% of its parent’s score. +35 base.',
  equalizerPeg: 'Share base only if the combined score improves. +40 base.',
  tallyPeg: 'Red collects +25% at landing per stored stack, up to +200% per collection. +40 base.',
  rubberBandPeg: 'Five rebounds per pair each drop.',
  stencilPeg: 'A successful print doubles the landing score.',
  badPressPeg: 'Refunds three times the lost base and mult.',
  vanishingPointPeg: 'Pulse neighbors at 150% strength.',
  supernovaPeg: 'Detonate at double pulse strength.',
  jackpotPeg: '+30 charge per hit. Raises the shared catcher cap to +350 PLONKS.',
  monolith: '+0.15 multiplier growth per workshop action. Cap rises to ×2.25.',
  ouroboros: 'Gains a stack every 3 crossings. Cap rises to ×2.25.',
  abacusPeg: 'Holds up to 64 banked PLONKS.',
  furnace: 'Both faces pulse adjacent pegs at full strength.',
  glassPeg: 'Stops shattering.',
  sugarPeg: 'Stops melting between drops.',
  echoChamber: 'Pulse the neighbours as well as priming the next echo. +40 PLONKS on hit.',
  relay: 'Pulse every receiver in the next row. +40 PLONKS on hit.',
  emberPeg: 'Keeps its heat when missed.',
  fusePeg: 'Burns for six drops instead of three.',
  blackHole: 'Spin twice as long. Catch returning PLONKS again.',
  wormholePair: 'Reopen after each transit.',
};
const pretty = (s: string) => s.replace(/([A-Z])/g, ' $1').toLowerCase();
function stat(key: string, n: number): string {
  if (key === 'landingMilli') return '+' + n / 10 + '% at landing';
  if (key === 'refundMilli') return '+' + n / 10 + '% of banked losses';
  if (key === 'orbitHalfTan')
    return `+${Math.round((100 * n) / PARTS.blackHole.params.orbitHalfTan)}% orbit speed`;
  const milli = key.endsWith('Milli');
  const name = pretty(key.replace(/Milli$/, ''));
  return `${n >= 0 ? '+' : ''}${milli ? (n / 1000).toFixed(2) : n} ${name}`;
}
export function turnaboutRate(rank = 0) {
  const p = RELICS.turnabout.params;
  return rank === PLONK_RANK ? p.plonkMilli : p.landingMilli + rankStrength(rank) * p.rankStepMilli;
}
export function upgradeText(id: Ability, rank: number): [string, string] {
  if (id === 'turnabout') {
    const rate = (n: number) =>
      '+' + turnaboutRate(n) / 10 + '% at landing per different hazard type.';
    return [rank < PLONK_RANK - 1 ? rate(rank + 1) : '', rate(PLONK_RANK)];
  }
  if (isExhibit(id)) return [rank < 2 ? tuningText(id, rank + 1) : '', tuningText(id, 3)];
  if (isMotionRelic(id)) {
    const next = rank < PLONK_RANK - 1 ? motionText(id, rank + 1) : '';
    return [next, motionText(id, PLONK_RANK)];
  }
  const gainUnits = rankStrength(rank + 1) - rankStrength(rank);
  if (Object.hasOwn(PART_TUNING, id)) {
    const [k, n, c, v] = PART_TUNING[id as PartId];
    return [
      rank < PLONK_RANK - 1 ? stat(k, n * gainUnits) : '',
      pegFinishes[id as PartId] ?? stat(c, v),
    ];
  }
  const [kind, n, trigger] = CARD_BONUSES[id as keyof typeof CARD_BONUSES];
  const amount = n * gainUnits;
  const gain = kind === 'mult' ? (amount / 1000).toFixed(2) : amount;
  const cap = CAPSTONES[id as keyof typeof CARD_BONUSES];
  const extra =
    Object.hasOwn(DISCS, id) && rank < PLONK_RANK - 1
      ? ' · +' +
        (DISC_RANK_BONUS[rank + 1]! - DISC_RANK_BONUS[rank]!) / 10 +
        '% on a paying landing'
      : '';
  return [rank < PLONK_RANK - 1 ? `${trigger}: +${gain} ${bonusNames[kind]}` + extra : '', cap];
}
