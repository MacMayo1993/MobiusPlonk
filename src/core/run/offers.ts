/**
 * Workshop stock: the free draft and the unified rerollable shop. Each comes from its own seeded
 * stream (docs/architecture.md §4.2), so rerolling never changes the draft or the next drop.
 */

import { DRAFT, ECONOMY } from '../content/contract.ts';
import { DISCS, DISC_IDS, type DiscId } from '../content/discs.ts';
import { PARTS, PART_IDS, RARITY_WEIGHTS, type PartId } from '../content/parts.ts';
import { RELICS, RELIC_IDS, type RelicId } from '../content/relics.ts';
import { SHOP_STAMPS, STAMPS, STAMP_IDS, type StampId } from '../content/stamps.ts';
import { createRng, deriveSeed, type Rng } from '../rng.ts';
import { roundInfo, type Placement, type ShopOffer } from './state.ts';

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

/** Every part in a rarity-weighted order: commoner parts tend to come first. */
function weightedOrder(rng: Rng): PartId[] {
  const left = [...PART_IDS];
  const order: PartId[] = [];
  while (left.length > 0) {
    const part = weightedPick(rng, left);
    order.push(part);
    left.splice(left.indexOf(part), 1);
  }
  return order;
}

/**
 * Unified shop category rarity weights:
 * Stamps ("seals") are rarest (10%), then Relics (20%), Discs (24%), and Parts (46%) with their
 * own internal rarity distribution.
 */
export const SHOP_CATEGORY_WEIGHTS = {
  part: 46,
  disc: 24,
  relic: 20,
  stamp: 10,
} as const;

/** Chance a Part rolled in the shop arrives with a pre-attached Balatro-style stamp edition. */
export const STAMPED_PART_CHANCE = 0.28;

const STAMP_WEIGHTS: Record<StampId, number> = {
  foil: 26,
  lacquer: 24,
  goldLeaf: 20,
  steel: 14,
  echoSeal: 10,
  gilt: 6,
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
export function shopOfferPrice(offer: ShopOffer): number {
  switch (offer.kind) {
    case 'part':
      return shopPartPrice(offer.part, offer.stamp);
    case 'relic':
      return RELICS[offer.relic].price;
    case 'disc':
      return DISCS[offer.disc].price;
    case 'stamp':
      return STAMPS[offer.stamp].price;
  }
}

/**
 * Three distinct parts, by rarity. The first standard workshop always offers a routing part, and the one
 * before the audit round offers physical routing if the board has none (GDD §5).
 */
export function draftOffers(
  seed: number,
  nextRound: number,
  placements: readonly Placement[],
): PartId[] {
  const pool = weightedOrder(createRng(deriveSeed(seed, 'draft', nextRound)));
  const picks = pool.slice(0, ECONOMY.draftChoices);
  const guarantee = (list: readonly PartId[]): void => {
    if (picks.some(isIn(list))) return;
    const fallback = pool.find(isIn(list));
    if (fallback) picks[picks.length - 1] = fallback;
  };
  if (nextRound === DRAFT.routingRound) guarantee(DRAFT.routing);
  const hasPhysical = placements.some((p) => isIn(DRAFT.physicalRouting)(p.part));
  if (roundInfo(nextRound).rule === 'parityAudit' && !hasPhysical) guarantee(DRAFT.physicalRouting);
  return picks;
}

/**
 * Unified rerollable shop shelf (`ECONOMY.shopSlots` offers): stamps are rarest, then relics,
 * then discs, then parts (weighted by part rarity). Parts have a chance to arrive with a
 * Balatro-style pre-attached stamp edition.
 */
export function shopOffers(
  seed: number,
  nextRound: number,
  rerolls: number,
  owned: readonly RelicId[],
): ShopOffer[] {
  const rng = createRng(deriveSeed(seed, 'shopOffers', nextRound, rerolls));
  const usedParts = new Set<PartId>();
  const usedRelics = new Set<RelicId>(owned);
  const usedDiscs = new Set<DiscId>();
  const usedStamps = new Set<StampId>();
  const offers: ShopOffer[] = [];

  for (let i = 0; i < ECONOMY.shopSlots; i++) {
    const availParts = PART_IDS.filter((id) => !usedParts.has(id));
    const availRelics = RELIC_IDS.filter((id) => !usedRelics.has(id));
    const availDiscs = DISC_IDS.filter((id) => !usedDiscs.has(id));
    const availStamps = STAMP_IDS.filter((id) => !usedStamps.has(id));

    const buckets: { kind: ShopOffer['kind']; w: number }[] = [];
    if (availParts.length > 0) buckets.push({ kind: 'part', w: SHOP_CATEGORY_WEIGHTS.part });
    if (availDiscs.length > 0) buckets.push({ kind: 'disc', w: SHOP_CATEGORY_WEIGHTS.disc });
    if (availRelics.length > 0) buckets.push({ kind: 'relic', w: SHOP_CATEGORY_WEIGHTS.relic });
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
      const stamp = rng.next() < STAMPED_PART_CHANCE ? pickStamp(rng, STAMP_IDS) : undefined;
      offers.push(stamp ? { kind: 'part', part, stamp } : { kind: 'part', part });
    } else if (kind === 'relic') {
      const relic = availRelics[Math.floor(rng.next() * availRelics.length)]!;
      usedRelics.add(relic);
      offers.push({ kind: 'relic', relic });
    } else if (kind === 'disc') {
      const disc = availDiscs[Math.floor(rng.next() * availDiscs.length)]!;
      usedDiscs.add(disc);
      offers.push({ kind: 'disc', disc });
    } else {
      const stamp = pickStamp(rng, availStamps);
      usedStamps.add(stamp);
      offers.push({ kind: 'stamp', stamp });
    }
  }
  return offers;
}

/** Legacy split-shelf stock helper (preserved for backwards-compatible commands and tests). */
export function shopStock(
  seed: number,
  nextRound: number,
  rerolls: number,
  owned: readonly RelicId[],
): { relics: RelicId[]; part: PartId; stamps: StampId[] } {
  const rng = createRng(deriveSeed(seed, 'shop', nextRound, rerolls));
  const relics = rng
    .shuffle(RELIC_IDS.filter((relic) => !owned.includes(relic)))
    .slice(0, ECONOMY.shopRelics);
  const part = weightedPick(rng, PART_IDS);
  // Drawn last, so stamps leave the relics and part a seed gave before them unchanged.
  const stamps = rng.shuffle([...STAMP_IDS]).slice(0, SHOP_STAMPS);
  return { relics, part, stamps };
}
