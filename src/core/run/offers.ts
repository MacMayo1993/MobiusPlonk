import { isExhibit, EXHIBITS, EXHIBIT_RULES } from '../content/exhibits.ts';
import { neighbourSockets } from '../rules/links.ts';
/**
 * Workshop stock: the free draft and the unified rerollable shop. Each comes from its own seeded
 * stream (docs/architecture.md §4.2), so rerolling the offers never changes the next drop.
 */

import { DRAFT, ECONOMY } from '../content/contract.ts';
import { DISCS, DISC_IDS } from '../content/discs.ts';
import { PARTS, PART_IDS, RARITY_WEIGHTS, type PartId } from '../content/parts.ts';
import {
  RELICS,
  RELIC_IDS,
  SAVANT_IDS,
  fractalBlock,
  isLedger,
  type RelicId,
} from '../content/relics.ts';
import { SHOP_STAMPS, PEG_STAMP_IDS, STAMPS, STAMP_IDS, type StampId } from '../content/stamps.ts';
import { PACKS, PACK_ODDS, type PaidPackKind } from '../content/packs.ts';
import { itemRarity, type CardRarity } from '../content/rarity.ts';
import { createRng, deriveSeed, type Rng } from '../rng.ts';
import { buildPegs, cabinetById, STARTER_CABINET } from '../cabinet.ts';
import { planHazards, unshieldedRift } from './hazards.ts';
import { bossFor, type RunState, roundInfo, type Placement, type ShopOffer } from './state.ts';

// A Ledger is offered once. The player chooses its orientation when framing it.
function unownedRelics(owned: readonly RelicId[]): RelicId[] {
  return RELIC_IDS.filter(
    (id) => id !== 'columnLedger' && !owned.includes(id) && !(isLedger(id) && owned.some(isLedger)),
  );
}

type OfferBoard = Pick<
  RunState,
  'cabinetId' | 'placements' | 'relicRanks' | 'cardStamps' | 'workshop' | 'exhibits' | 'stamps'
>;
function relicPool(
  seed: number,
  round: number,
  owned: readonly RelicId[],
  board?: OfferBoard,
): RelicId[] {
  const cab = board ? cabinetById(board.cabinetId)! : STARTER_CABINET;
  const parts = board?.placements ?? [];
  const { hazards } = planHazards(round, cab, parts);
  const blocked = new Set<RelicId>();
  const trace = board?.exhibits?.trace;
  const hold = board?.exhibits?.hold?.offer;
  if (hold?.kind === 'relic') blocked.add(hold.relic);
  const pegs = buildPegs(cab);
  const active = parts.filter((p) => p.pegId !== board?.exhibits?.pawn);
  const plain = pegs.some(
    (p) =>
      !parts.some((x) => x.pegId === p.id) &&
      !hazards.some((h) => h.pegId === p.id) &&
      !board?.stamps?.some((s) => s.pegId === p.id),
  );
  const drains = hazards.filter((h) => h.hazard === 'rustPeg' || h.hazard === 'leechPeg');
  const unprotected = drains.some(
    (h) =>
      !neighbourSockets(cab, h.pegId).some((q) =>
        active.some((p) => p.pegId === q.id && p.part === 'quotientPeg'),
      ),
  );
  if (!unprotected) blocked.add('forbiddenFruit');
  if (!plain || !drains.length) blocked.add('safetyPin');
  if (!plain || !trace?.refunds.length || !unprotected) blocked.add('badPress');
  if (!plain || !trace?.prints.length) blocked.add('stencil');
  if (!plain) {
    blocked.add('wetPaint');
    blocked.add('vanishingPoint');
  }
  if (!trace?.stops.length) blocked.add('bookmark');
  if (new Set(trace?.trail.map((i) => pegs[i]?.row)).size < 3) blocked.add('afterimage');
  if (active.length < 2) blocked.add('antipodalTwins');
  if (active.length < 2 || (trace?.peak ?? 0) < EXHIBIT_RULES.novaOffer) blocked.add('supernova');
  if (!active.some((p) => p.part !== 'wormholePair' && p.part !== 'stitchPair'))
    blocked.add('pawnShop');
  if (
    !owned.some((id) =>
      [
        'sidecar',
        'solarInversion',
        'twinHopper',
        'ghostReel',
        'wishbone',
        'prismCascade',
        'savantGalton',
        'savantMagritte',
      ].includes(id),
    ) &&
    !active.some((p) => p.part === 'splitterPrism')
  ) {
    blocked.add('tradingPlaces');
    blocked.add('binaryStar');
    blocked.add('hotPotato');
    blocked.add('quantumEntanglement');
  }
  if (!unshieldedRift(cab, parts, hazards)) blocked.add('groundingStrap');
  const deadSeam = bossFor(seed, round) === 'seamstress';
  if (deadSeam) {
    blocked.add('twistedRibbon');
    blocked.add('windingNumber');
  }
  if (board && !parts.length) blocked.add('lodestone');
  if (
    parts.length + hazards.length >= buildPegs(cab).length &&
    !parts.some((p) => p.part === 'glassPeg')
  )
    blocked.add('skippingStone');
  // Kingmaker pays outside gallery order. A paying motif can still trigger a listener.
  const payer = owned.some((id) => {
    const stamp = board?.cardStamps?.[id];
    if (stamp && stamp !== 'nonEuclidean' && stamp !== 'fractal') return true;
    if (id === 'hinge' || id === 'dittoMark') return false;
    if (id === 'kingmaker') return stamp === 'fractal';
    if (id === 'twistedRibbon' && deadSeam) return false;
    return !fractalBlock(id, board?.relicRanks?.[id]);
  });
  if (!payer) {
    blocked.add('hinge');
    blocked.add('dittoMark');
  }
  return unownedRelics(owned).filter((id) => !blocked.has(id));
}
function role(id: RelicId) {
  if (isExhibit(id)) return EXHIBITS[id].role;
  switch (id) {
    case 'sidecar':
    case 'twinHopper':
    case 'solarInversion':
    case 'ghostReel':
    case 'goldNotchMitosis':
      return 'launch';
    case 'moonDust':
    case 'ironHeart':
    case 'redshift':
      return 'gravity';
    case 'springRim':
    case 'velvetRim':
    case 'skippingStone':
      return 'bounce';
    case 'hinge':
    case 'dittoMark':
      return 'listener';
    case 'frontispiece':
    case 'colophon':
      return 'edge';
    default:
      return id;
  }
}
// Swap redundant roles only after drawing the whole set, preserving rarity and the other rolls.
function varyRelics(cards: RelicId[], pool: readonly RelicId[], rng: Rng): RelicId[] {
  const seen = new Set(cards.map(role));
  const used = new Set<ReturnType<typeof role>>();
  return cards.map((id) => {
    if (used.has(role(id))) {
      const rarity = itemRarity('relic', id);
      const choices = pool.filter(
        (other) => !seen.has(role(other)) && itemRarity('relic', other) === rarity,
      );
      if (choices.length) {
        id = choices[rng.int(choices.length)]!;
        seen.add(role(id));
      }
    }
    used.add(role(id));
    return id;
  });
}

const isIn =
  (list: readonly PartId[]) =>
  (part: PartId): boolean =>
    list.includes(part);

const weight = (part: PartId): number => RARITY_WEIGHTS[PARTS[part].rarity];

/** One part, drawn by rarity weight. */
function weightedPick(rng: Rng, parts: readonly PartId[]): PartId {
  const total = parts.reduce((sum, part) => sum + weight(part), 0);
  let roll = rng.next() * total;
  for (const part of parts) {
    roll -= weight(part);
    if (roll < 0) return part;
  }
  return parts[parts.length - 1]!;
}

/** Percent weight of each rarity in a pack; a Savant share comes out of Common. */
export function packRarityWeights(legendary: number): Readonly<Record<CardRarity, number>> {
  return { ...PACK_ODDS, common: PACK_ODDS.common - legendary, legendary };
}

/**
 * Cards in pack order: each draw rolls a rarity from the pack odds (rarities with nothing left
 * share out their weight), then takes a card of that rarity uniformly.
 */
function packOrder<T>(
  rng: Rng,
  pool: readonly T[],
  rarityOf: (id: T) => CardRarity,
  legendary: number,
  count = pool.length,
): T[] {
  const weights = packRarityWeights(legendary);
  const left = [...pool];
  const order: T[] = [];
  while (left.length > 0 && order.length < count) {
    const present = (Object.keys(weights) as CardRarity[]).filter(
      (r) => weights[r] > 0 && left.some((id) => rarityOf(id) === r),
    );
    if (present.length === 0) break;
    const total = present.reduce((sum, r) => sum + weights[r], 0);
    let roll = rng.next() * total;
    let rarity = present[present.length - 1]!;
    for (const r of present) {
      roll -= weights[r];
      if (roll < 0) {
        rarity = r;
        break;
      }
    }
    const bucket = left.filter((id) => rarityOf(id) === rarity);
    const card = bucket[Math.floor(rng.next() * bucket.length)]!;
    order.push(card);
    left.splice(left.indexOf(card), 1);
  }
  return order;
}

const partRarity = (part: PartId): CardRarity => itemRarity('part', part);

/**
 * The cards a paid pack reveals: relics not already owned (Savants at the pack's Legendary
 * share) or PLONKS. Drawn from its own stream, so buying a pack never moves the shop or a drop.
 */
export function packCards(
  seed: number,
  pack: PaidPackKind,
  nextRound: number,
  rerolls: number,
  owned: readonly RelicId[],
  board?: OfferBoard,
): string[] {
  const rng = createRng(deriveSeed(seed, 'pack', pack, nextRound, rerolls));
  const def = PACKS[pack];
  if (pack === 'plonk')
    return packOrder(rng, DISC_IDS, (id) => itemRarity('disc', id), 0, def.cards);
  const shop = board?.workshop;
  const shelf =
    shop?.shopOffers?.flatMap((o) => (o?.kind === 'relic' ? [o.relic] : [])) ??
    shop?.shopRelics ??
    [];
  const held = board?.exhibits?.hold?.offer;
  const pool = [
    ...relicPool(seed, nextRound, owned, board),
    ...SAVANT_IDS.filter(
      (id) => !owned.includes(id) && !(held?.kind === 'relic' && held.relic === id),
    ),
  ].filter((id) => !shelf.includes(id) && !(isLedger(id) && shelf.some(isLedger)));
  return varyRelics(
    packOrder(rng, pool, (id) => itemRarity('relic', id), def.legendary, def.cards),
    pool,
    rng,
  );
}

/**
 * Unified shop category rarity weights:
 * Relative weights for the gear slots. The remaining slots offer distinct discs.
 */
export const SHOP_CATEGORY_WEIGHTS = {
  part: 46,
  relic: 20,
  stamp: 10,
} as const;

/** Chance a Part rolled in the shop arrives with a pre-attached stamp. */
export const STAMPED_PART_CHANCE = 0.28;

const STAMP_WEIGHTS: Record<StampId, number> = {
  nonEuclidean: 4,
  euclidean: 26,
  surreal: 24,
  renaissance: 20,
  minimalist: 14,
  fractal: 10,
  abstract: 6,
};

function pickStamp(rng: Rng, pool: readonly StampId[]): StampId {
  const total = pool.reduce((sum, id) => sum + STAMP_WEIGHTS[id], 0);
  let roll = rng.next() * total;
  for (const id of pool) {
    roll -= STAMP_WEIGHTS[id];
    if (roll < 0) return id;
  }
  return pool[pool.length - 1]!;
}

/** Price of a shop Part, including a bundled discount when it comes pre-stamped. */
export function shopPartPrice(part: PartId, stamp?: StampId): number {
  const base = PARTS[part].price;
  return stamp ? base + Math.ceil(STAMPS[stamp].price / 2) : base;
}

/** Price of any unified ShopOffer. */
export function shopOfferPrice(offer: ShopOffer, purchases = 0): number {
  const markup = purchases * ECONOMY.shelfMarkupPerPurchase;
  switch (offer.kind) {
    case 'part':
      return markup + shopPartPrice(offer.part, offer.stamp);
    case 'relic':
      return markup + RELICS[offer.relic].price;
    case 'disc':
      return markup + DISCS[offer.disc].price;
    case 'stamp':
      return markup + STAMPS[offer.stamp].price;
  }
}

/**
 * The free Peg Pack: three distinct parts, by pack odds. The first standard workshop always offers a routing part, and the one
 * before the audit round offers physical routing if the board has none (GDD §5).
 */
export function draftOffers(
  seed: number,
  nextRound: number,
  placements: readonly Placement[],
  rerolls = 0,
): PartId[] {
  // Reroll 0 keeps the original stream, so a workshop's first draft is unchanged.
  const stream = rerolls
    ? deriveSeed(seed, 'draft', nextRound, rerolls)
    : deriveSeed(seed, 'draft', nextRound);
  const pool = packOrder(createRng(stream), PART_IDS, partRarity, PACKS.peg.legendary);
  const picks = pool.slice(0, ECONOMY.draftChoices);
  const guarantee = (list: readonly PartId[]): void => {
    if (picks.some(isIn(list))) return;
    const fallback = pool.find(isIn(list));
    if (fallback) picks[picks.length - 1] = fallback;
  };
  if (nextRound === DRAFT.routingRound) guarantee(DRAFT.routing);
  const hasPhysical = placements.some((p) => isIn(DRAFT.physicalRouting)(p.part));
  if (roundInfo(nextRound, seed).rule === 'parityAudit' && !hasPhysical)
    guarantee(DRAFT.physicalRouting);
  return picks;
}

/**
 * Unified rerollable shop shelf (`ECONOMY.shopSlots` offers): stamps are rarest, then relics,
 * then parts (weighted by part rarity). Parts have a chance to arrive with a
 * pre-attached stamp.
 */
export function shopOffers(
  seed: number,
  nextRound: number,
  rerolls: number,
  owned: readonly RelicId[],
  board?: OfferBoard,
): ShopOffer[] {
  const rng = createRng(deriveSeed(seed, 'shopOffers', nextRound, rerolls));
  const usedParts = new Set<PartId>();
  const standardRelics = relicPool(seed, nextRound, owned, board);
  const usedRelics = new Set<RelicId>(owned);
  const usedStamps = new Set<StampId>();
  const held = board?.exhibits?.hold?.offer;
  if (held?.kind === 'part') usedParts.add(held.part);
  if (held?.kind === 'stamp') usedStamps.add(held.stamp);
  if (held?.kind === 'relic') usedRelics.add(held.relic);
  const offers: ShopOffer[] = [];

  for (let i = 0; i < ECONOMY.shopSlots - ECONOMY.shopDiscSlots; i++) {
    const availParts = PART_IDS.filter((id) => !usedParts.has(id));
    const availRelics = standardRelics.filter((id) => !usedRelics.has(id));
    const availSavants = SAVANT_IDS.filter((id) => !usedRelics.has(id));
    const availStamps = STAMP_IDS.filter((id) => !usedStamps.has(id));

    const buckets: { kind: ShopOffer['kind']; w: number }[] = [];
    if (availParts.length > 0) buckets.push({ kind: 'part', w: SHOP_CATEGORY_WEIGHTS.part });
    if (availRelics.length > 0 || availSavants.length > 0)
      buckets.push({ kind: 'relic', w: SHOP_CATEGORY_WEIGHTS.relic });
    if (availStamps.length > 0) buckets.push({ kind: 'stamp', w: SHOP_CATEGORY_WEIGHTS.stamp });
    if (buckets.length === 0) break;

    const total = buckets.reduce((sum, b) => sum + b.w, 0);
    let roll = rng.next() * total;
    let kind = buckets[buckets.length - 1]!.kind;
    for (const b of buckets) {
      roll -= b.w;
      if (roll < 0) {
        kind = b.kind;
        break;
      }
    }

    if (kind === 'part') {
      const part = weightedPick(rng, availParts);
      usedParts.add(part);
      const stamp = rng.next() < STAMPED_PART_CHANCE ? pickStamp(rng, PEG_STAMP_IDS) : undefined;
      offers.push(stamp ? { kind: 'part', part, stamp } : { kind: 'part', part });
    } else if (kind === 'relic') {
      const useSavant = availSavants.length > 0 && (availRelics.length === 0 || rng.next() < 0.28);
      const pool = useSavant ? availSavants : availRelics;
      const relic = pool[Math.floor(rng.next() * pool.length)]!;
      usedRelics.add(relic);
      offers.push({ kind: 'relic', relic });
    } else {
      const stamp = pickStamp(rng, availStamps);
      usedStamps.add(stamp);
      offers.push({ kind: 'stamp', stamp });
    }
  }
  for (const disc of rng
    .shuffle([...DISC_IDS])
    .filter((d) => held?.kind !== 'disc' || d !== held.disc)
    .slice(0, ECONOMY.shopDiscSlots))
    offers.push({ kind: 'disc', disc });
  const cards = varyRelics(
    offers.flatMap((o) => (o.kind === 'relic' ? [o.relic] : [])),
    standardRelics,
    rng,
  );
  let index = 0;
  return offers.map((o) => (o.kind === 'relic' ? { kind: 'relic', relic: cards[index++]! } : o));
}

/** Legacy split-shelf stock helper (preserved for backwards-compatible commands and tests). */
export function shopStock(
  seed: number,
  nextRound: number,
  rerolls: number,
  owned: readonly RelicId[],
  board?: OfferBoard,
): { relics: RelicId[]; part: PartId; stamps: StampId[] } {
  const rng = createRng(deriveSeed(seed, 'shop', nextRound, rerolls));
  const pool = relicPool(seed, nextRound, owned, board);
  const relics = rng
    .shuffle(unownedRelics(owned))
    .filter((id) => pool.includes(id))
    .slice(0, ECONOMY.shopRelics);
  const part = weightedPick(rng, PART_IDS);
  // Drawn last, so stamps leave the relics and part a seed gave before them unchanged.
  const stamps = rng.shuffle([...STAMP_IDS]).slice(0, SHOP_STAMPS);
  return { relics: varyRelics(relics, pool, rng), part, stamps };
}
