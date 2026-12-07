import { DISCS, type DiscId } from './discs.ts';
import { PARTS, type PartId } from './parts.ts';
import { RELICS, isSavant, type RelicId } from './relics.ts';
import { STAMPS, type StampId } from './stamps.ts';

export type CardRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export const RARITY_LABEL: Readonly<Record<CardRarity, string>> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

/**
 * Unified 5-tier rarity across all purchasable cards:
 * - Common (Gray): foundational workhorses
 * - Uncommon (Green): tactical mid-tier upgrades
 * - Rare (Blue): high-leverage combo pieces
 * - Epic (Orange): capstone build-around pieces
 * - Legendary (Purple): the 6 Savants
 */
export function itemRarity(
  kind: 'part' | 'relic' | 'disc' | 'stamp',
  id: PartId | RelicId | DiscId | StampId,
): CardRarity {
  if (kind === 'relic') {
    const relicId = id as RelicId;
    if (isSavant(relicId)) return 'legendary';
    const price = RELICS[relicId].price;
    if (price <= 5) return 'common';
    if (price === 6) return 'uncommon';
    if (price === 7) return 'rare';
    return 'epic';
  }
  if (kind === 'part') {
    const price = PARTS[id as PartId].price;
    if (price <= 4) return 'common';
    if (price === 5) return 'uncommon';
    if (price === 6) return 'rare';
    return 'epic';
  }
  if (kind === 'disc') {
    const price = DISCS[id as DiscId].price;
    if (price <= 3) return 'common';
    if (price === 4) return 'uncommon';
    return 'rare';
  }
  const price = STAMPS[id as StampId].price;
  if (price <= 3) return 'common';
  if (price === 4) return 'uncommon';
  return 'rare';
}
