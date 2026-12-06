import type { RelicDef } from '../core/content/relics.ts';

export function relicLabel(def: RelicDef): string {
  if (def.tier === 'savant') return 'Savant';
  const rarity = def.rarity;
  return rarity ? `${rarity[0]!.toUpperCase()}${rarity.slice(1)} Relic` : 'Relic';
}
