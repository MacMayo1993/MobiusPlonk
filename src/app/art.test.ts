import { describe, expect, it } from 'vitest';
import { DISC_IDS, PART_IDS, RELIC_IDS, STAMP_IDS } from '../core/index.ts';
import { PART_COLORS } from '../render/palette.ts';
import { itemArtMarkup, PART_JEWELS, type WorkshopItem } from '../ui/workshopArt.ts';

describe('workshop item pictures', () => {
  it('give each part the jewel it has on the board', () => {
    for (const id of PART_IDS) {
      expect(PART_JEWELS[id], id).toBe(`#${PART_COLORS[id].toString(16).padStart(6, '0')}`);
    }
  });

  it('draw every part, relic, disc and motif with finite numbers', () => {
    const items: WorkshopItem[] = [...PART_IDS, ...RELIC_IDS, ...DISC_IDS, ...STAMP_IDS];
    for (const id of items) {
      const markup = itemArtMarkup(id);
      expect(markup.length, id).toBeGreaterThan(100);
      expect(markup, id).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});
