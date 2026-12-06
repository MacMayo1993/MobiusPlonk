/**
 * Workshop stock: the free draft and the shop. Each comes from its own seeded stream
 * (docs/architecture.md §4.2), so rerolling never changes the draft or the next drop.
 */

import { DRAFT, ECONOMY } from '../content/contract.ts';
import { PARTS, PART_IDS, RARITY_WEIGHTS, type PartId } from '../content/parts.ts';
import { RELIC_IDS, type RelicId } from '../content/relics.ts';
import { SHOP_STAMPS, STAMP_IDS, type StampId } from '../content/stamps.ts';
import { createRng, deriveSeed, type Rng } from '../rng.ts';
import { roundInfo, type Placement } from './state.ts';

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

/** Two different unowned relics (while any are left), one part by rarity, and two stamps. */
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
