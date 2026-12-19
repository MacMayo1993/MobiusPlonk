import { attacks } from './accents.ts';
import { itemRarity, type LedgerEvent } from '../core/index.ts';

/** One choice for both channels. A paid stamp keeps its separate coin cue. */
export function materialOf(event: LedgerEvent) {
  if (event.kind === 'relic') {
    const rarity = itemRarity('relic', event.relic);
    return rarity === 'rare' || rarity === 'epic' || rarity === 'legendary' ? 'relic' : null;
  }
  if (event.kind !== 'contact' || event.passed || event.hazard) return null;
  switch (event.part) {
    case 'splitterPrism':
    case 'glassPeg':
    case 'mirrorPeg':
      return 'glass';
    case 'mint':
    case 'brassBumper':
      return 'brass';
    case 'seamMagnet':
    case 'vaneMagnet':
      return 'magnet';
    case 'springCup':
      return 'spring';
    default:
      return null;
  }
}
export const vibrations = {
  glass: [7, 14, 5],
  brass: [20, 26, 8],
  magnet: [9, 13, 15, 13, 22],
  spring: [24, 40, 11],
  relic: [12, 22, 16, 28, 30],
};

export const materialAttacks = {
  glass: attacks(vibrations.glass),
  brass: attacks(vibrations.brass),
  magnet: attacks(vibrations.magnet),
  spring: attacks(vibrations.spring),
  relic: attacks(vibrations.relic),
};
