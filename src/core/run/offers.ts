/**
 * Workshop stock: the free draft and the shop. Each comes from its own seeded stream
 * (docs/architecture.md §4.2), so rerolling never changes the draft or the next drop.
 */

import { DRAFT, ECONOMY } from '../content/contract.ts';
import { PART_IDS, type PartId } from '../content/parts.ts';
import { RELIC_IDS, SHELVED_RELICS, type RelicId } from '../content/relics.ts';
import { createRng, deriveSeed } from '../rng.ts';
import { roundInfo, type Placement } from './state.ts';

const isIn =
  (list: readonly PartId[]) =>
  (part: PartId): boolean =>
    list.includes(part);

/**
 * Three distinct parts. The first standard workshop always offers a routing part, and the one
 * before the audit round offers physical routing if the board has none (GDD §5).
 */
export function draftOffers(
  seed: number,
  nextRound: number,
  placements: readonly Placement[],
): PartId[] {
  const pool = createRng(deriveSeed(seed, 'draft', nextRound)).shuffle(PART_IDS);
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

/** Two different unowned relics (while any are left, and none that are shelved) and one part. */
export function shopStock(
  seed: number,
  nextRound: number,
  rerolls: number,
  owned: readonly RelicId[],
): { relics: RelicId[]; part: PartId } {
  const rng = createRng(deriveSeed(seed, 'shop', nextRound, rerolls));
  const relics = rng
    .shuffle(RELIC_IDS.filter((relic) => !owned.includes(relic) && !SHELVED_RELICS.includes(relic)))
    .slice(0, ECONOMY.shopRelics);
  return { relics, part: rng.pick(PART_IDS) };
}
